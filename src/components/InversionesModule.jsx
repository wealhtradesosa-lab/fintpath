import { avisar, confirmar } from "../lib/dialogos.js";
import YaLoVendiModal from "./YaLoVendiModal.jsx";
import { confirmarVenta, deshacerVenta, sePuedeDeshacer, yaPasoDelAnio } from "../lib/yaLoVendi.js";
import DosFormasCargar from "./DosFormasCargar.jsx";
import { useState, useMemo, useEffect } from "react";
import AporteInversionModal from "./AporteInversionModal";
import { Interruptor, Pencil, Trash2, MenuFila } from "./Iconos.jsx";
import { fmtTasaEs } from "../lib/formato.js";
import { opcionesAnio, anioEscrito } from "../lib/opcionesAnio.js";
import { fmtPctEs, inflacionGlobal } from "../lib/metrics.js";
import { rentabilidadActivos, rentaBrutaAnual, rentaBrutaPct, tasaDesdeRenta } from "../lib/rentabilidadActivo.js";
import RentabilidadActivos from "./RentabilidadActivos";
import MapaPatrimonio from "./infografia/MapaPatrimonio";
import ConcentracionActivos from "./infografia/ConcentracionActivos";
import { calcularMetricas } from "../lib/metrics.js";
import Disclaimer from "./Disclaimer";
import { separarPorLimite } from "../lib/limitePlan.js";
import BloqueadosPorPlan from "./BloqueadosPorPlan";
import NumberInput from "./NumberInput";
import { C } from "../lib/designTokens.js";
import SimToggleInfo from "./SimToggleInfo";
import PageHeader from "./PageHeader";
import { fiscalCodeParaTipo } from "../lib/invFiscalCode.js";
import { CLASIFICACIONES, clasificacionIngreso, clasificacionPorTipo } from "../lib/clasificacionIngreso.js";
import FechaFin, { FechaInicio, inicioParaGuardar, finParaGuardar } from "./FechaFin.jsx";
import { planParaGuardar, claveUnidad, aplicarAportesDelAnio } from "../lib/planActivo.js";
import { conexionesActivo, disponiblesParaConectar } from "../lib/conexionesActivo.js";
import { exportInversionesExcel } from "../lib/excelExport.js";
import { exportPatrimonioPDF } from "../lib/pdfSectionExport.js";
import { useRole, guardEdit } from "../lib/RoleContext.jsx";
import { vaCOP, vcCOP, totalAnualItem, montoPromedioMensual, MESES as MESES_FLUJO, getMesActual } from "../lib/flowHelpers.js";
import { gastosDelUsuario, columnasPortafolio, estiloEncabezadoGrupo, estiloTablaPortafolio, estiloSeccionPortafolio, estiloFilaPortafolio, estiloCeldaCompleta, deudasSinActivo, ANCHO_ANGOSTO } from "../lib/patrimonioUI.js";

const T = {
  bg2: C.surface, bg3: "var(--fp-raised)",
  card: "var(--fp-card)", border: C.border,
  txt: "var(--fp-txt)", txt2: "var(--fp-txt2)", txt3: "var(--fp-txt3)",
  green: "#00c805", greenDim: "rgba(0,200,5,0.1)",
  red: "#ff5000", redDim: "rgba(255,80,0,0.08)",
  blue: "#3b82f6", orange: "#f59e0b", purple: "#3b82f6",
};
const _fm = (n) => "$" + Math.round(n||0).toLocaleString("es-CO");
const pc = (n) => fmtPctEs(n);

// Get name from item (handles multiple field formats)
const getName = (i) => i.n || i.nombre || i.name || "Sin nombre";
const getLoc = (i) => i.ub || i.ubicacion || i.location || "";
const getType = (i) => {
  let tp = String(i.tp || i.tipo || i.type || "").trim();
  if (!tp || !isNaN(Number(tp))) tp = "";
  const typeMap = {"Other":"Otro","Investment":"Fondo de Inversión","Income":"Otro","Trading":"Acciones","Renta Fija":"CDT","Lote":"Real Estate"};
  if (tp && typeMap[tp]) return typeMap[tp];
  const valid = ["Real Estate","Fondo de Inversión","CDT","Acciones","Crypto","Bodega","Vehículo","Local Comercial","Renta Fija","Negocio","Cash","Otro"];
  if (tp && valid.includes(tp)) return tp;
  const nm = ((i.n||i.nombre||"")+" "+(i.ub||"")).toLowerCase();
  if (/apart|apto|casa|lote|terreno|oficina|inmueble|propiedad|house|condo/i.test(nm)) return "Real Estate";
  if (/bodega/i.test(nm)) return "Bodega";
  if (/local/i.test(nm)) return "Local Comercial";
  if (/fondo|fiduci|fund/i.test(nm)) return "Fondo de Inversión";
  if (/cdt|renta fija|bonos/i.test(nm)) return "CDT";
  if (/accion|etf|portafolio|vti|spy|stock/i.test(nm)) return "Acciones";
  if (/btc|bitcoin|crypto|eth/i.test(nm)) return "Crypto";
  if (/vehic|carro|moto|auto/i.test(nm)) return "Vehículo";
  if (/negocio|empresa|sas/i.test(nm)) return "Negocio";
  if (/cash|ahorro|cuenta/i.test(nm)) return "Cash";
  if (/green|puerto|orlando|miami|backswing|district/i.test(nm)) return "Real Estate";
  return "Otro";
};
// 31-oct-2026 (Santiago: "el listado de patrimonio es difícil encontrar los ítems; ¿por qué
// no clasificar por tipo de inversión? inmobiliaria, acciones…"). Los tipos finos (Real
// Estate, Local, Bodega…) se agrupan en clases que se entienden de un vistazo.
const CLASES = [
  { id: "inmuebles", nombre: "Inmuebles", icono: "", tipos: ["Real Estate", "Local Comercial", "Bodega"] },
  { id: "fondos", nombre: "Fondos y renta fija", icono: "", tipos: ["Fondo de Inversión", "CDT", "Renta Fija"] },
  { id: "bolsa", nombre: "Acciones y bolsa", icono: "", tipos: ["Acciones"] },
  { id: "cripto", nombre: "Cripto", icono: "₿", tipos: ["Crypto"] },
  { id: "liquidez", nombre: "Efectivo y cuentas", icono: "", tipos: ["Cash"] },
  { id: "negocios", nombre: "Negocios y participaciones", icono: "", tipos: ["Negocio"] },
  { id: "vehiculos", nombre: "Vehículos", icono: "", tipos: ["Vehículo"] },
  { id: "otros", nombre: "Otros", icono: "", tipos: [] },
];
const claseDe = (i) => CLASES.find((c) => c.tipos.includes(getType(i))) || CLASES[CLASES.length - 1];

// 26-jul-2026: getVA devolvía el valor CRUDO, sin convertir moneda. Un activo
// cargado en USD se mostraba y se sumaba como si fueran pesos: el portafolio
// de USD 33.266 aparecía como $33.266 COP junto a inmuebles de miles de
// millones. La conversión ahora usa el mismo helper que el resto del motor.
// 26-jul-2026 — CRASH EN PRODUCCIÓN. Al agregar la conversión de moneda,
// getVA quedó usando `trm`, que es una PROP del componente — pero esta
// función vive a nivel de módulo, fuera de él. En ejecución lanzaba
// "trm is not defined" y la página de Patrimonio no cargaba.
// El build no lo detecta: es un error de runtime, no de sintaxis.
// Ahora la TRM se pasa como argumento, que es lo correcto para una función
// que no está dentro del componente.
const getVA = (i, trm) => vaCOP({ ...i, va: i.va ?? i.valor_actual ?? i.valor ?? 0 }, trm || 4200);
// 12-ago-2026 (Santiago): "si uno pone valor en dólares lo pasa a pesos en
// valor actual pero no en el de compra". Exacto: el 26-jul se arregló getVA
// para convertir moneda y getVC quedó devolviendo el número crudo. En un
// activo en USD el valor actual salía ×TRM y el de compra en dólares, así que
// la ganancia era el disparate de restar dólares a pesos (un activo de
// 460k→575k USD mostraba una "ganancia" de ~2.415 millones de pesos).
const getVC = (i, trm) => vcCOP({ ...i, vc: i.vc ?? i.valor_compra ?? i.costo ?? 0 }, trm || 4200);

// Valores SIN convertir, en la moneda en que el usuario los cargó. Son los
// que van al formulario: el form tiene su propio selector de moneda, así que
// prellenarlo con pesos convertidos y dejar el selector en USD hacía que al
// guardar se escribiera el monto en pesos con moneda USD — y al volver a
// abrirlo se multiplicaba por la TRM otra vez. Cada edición inflaba el activo
// ~4.200×, de forma silenciosa y permanente.
const getVArw = (i) => Number(i.va ?? i.valor_actual ?? i.valor ?? 0);
const getVCrw = (i) => Number(i.vc ?? i.valor_compra ?? i.costo ?? 0);

// 14-sep-2026 — `rentaVinculadaMes` es el ingreso que llega desde la LISTA
// GLOBAL de ingresos vía activoId, en pesos y ya mensualizado.
// Hallazgo del día: la plataforma tenía DOS representaciones del mismo hecho
// -- ingreso anidado dentro del activo (15 activos lo usan) e ingreso en la
// lista global (160 registros) -- sin relación entre ellas. En vez de sumar
// una tercera, el vínculo nuevo alimenta este mismo cálculo: cap rate y
// cash-on-cash ya existían y se quedaban cortos porque solo veían una mitad.
function calcMetrics(inv, deudas, trm, rentaVinculadaMes = 0, gastoVinculadoMes = 0) {
  let ig = rentaVinculadaMes, gs = gastoVinculadoMes;
  if (inv.unidades || inv.un) {
    (inv.unidades || inv.un || []).forEach((u) => {
      (u.ingresos || u.ig || []).forEach((i) => { ig += i.m || 0; });
      (u.gastos || u.gs || []).forEach((g) => { gs += g.m || 0; });
    });
  } else {
    (inv.ingresos || inv.ig || []).forEach((i) => { ig += i.m || 0; });
    (inv.gastos || inv.gs || []).forEach((g) => { gs += g.m || 0; });
  }
  const va = getVA(inv, trm), vc = getVC(inv, trm);
  const noi = ig - gs;
  // 27-sep-2026 — Sin filtrar por saldo ni por sim, una deuda ya saldada
  // (mt: 0, que es lo que deja "Marcar pagada") o apagada seguia restando su
  // cuota vieja del cash-on-cash del activo. Mismo criterio que usa el resto
  // del motor para decidir si una deuda existe: activa y con saldo.
  const linkedDebt = (deudas || []).filter((d) =>
    (d.la || d.link) === inv.id && d.sim !== false && (Number(d.mt || d.monto) || 0) > 0);
  const debtTotal = linkedDebt.reduce((s, d) => s + (d.mt || d.monto || 0), 0);
  const debtPayment = linkedDebt.reduce((s, d) => s + (d.pg || d.pago || 0), 0);
  const equity = va - debtTotal;
  const roi = vc > 0 ? ((va - vc) / vc) * 100 : 0;
  const cap = va > 0 ? ((noi * 12) / va) * 100 : 0;
  const coc = equity > 0 ? (((noi - debtPayment) * 12) / equity) * 100 : 0;
  return { ig, gs, noi, roi, cap, coc, debtTotal, debtPayment, equity };
}

// Inversiones que suelen tener plazo (vencen y devuelven el capital).
const TIPOS_CON_PLAZO = ["Fondo de Inversión", "CDT", "Renta Fija", "Negocio", "Otro"];
const MESES_VENTA = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
/**
 * 1-ene-2027 (Santiago: «no respetó fechas acordadas»): la venta estimada se dice en la lista, debajo del nombre, para revisar
 * todas las fechas sin abrir cada ficha: «se vende en jun 2027» (o «se vende en 2027» si no tiene mes). Lo que tiene
 * vencimiento ya dice «vence…».
 */
export function textoVenta(inv = {}) {
  const a = anioEscrito(inv.ventaAnio), m = Math.round(Number(inv.ventaMes));
  if (a == null || Number(inv.venceAnio) > 0) return "";
  return `se vende en ${m >= 1 && m <= 12 ? MESES_VENTA[m - 1].slice(0, 3).toLowerCase() + " " : ""}${a}`;
}
/**
 * 29-dic-2026: lo que se guarda de «¿Piensas venderlo?». Sin venta (o con vencimiento), las claves van vacías.
 * 1-ene-2027 (Santiago: «quiero vender un activo en el mismo año 2027 y solo me deja elegir a partir del año que viene»; «si yo
 * dije en 2026 que en 2027 vendía [un activo], ahora me sale que no se vende en 2027 sino en 2028»). Antes solo valía un año
 * posterior al año en curso: al cambiar de año, guardar la ficha BORRABA la venta que ya estaba escrita para ese año. Ahora el
 * año escrito se guarda tal cual, también si es el año en curso o uno que ya pasó: solo la persona lo cambia o lo quita.
 */
export function ventaParaGuardar(form = {}) {
  const conPlazo = TIPOS_CON_PLAZO.includes(form.tipo) && form.plazo === "si";
  const a = anioEscrito(form.ventaAnio);
  if (conPlazo || form.vende !== "si" || a == null) return { ventaAnio: undefined, ventaMes: undefined, ventaPrecio: undefined };
  const precio = Number(String(form.ventaPrecio || "").replace(/\D/g, "")) || 0;
  // 1-ene-2027 (Santiago: «no sé por qué no deja la opción [de] vender activos el mismo año en un mes específico»). El mes
  // se guarda solo si la persona lo escogió; sin mes, la venta cuenta desde enero de ese año, como antes.
  const m = Math.round(Number(form.ventaMes));
  return { ventaAnio: a, ventaMes: m >= 1 && m <= 12 ? m : undefined, ventaPrecio: precio > 0 ? precio : undefined };
}
const MES_CORTO = ["", "ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
// Qué parte de lo que rinde le llega a la persona: vacío = 100; 0 es 0 (antes `parseFloat(x) || 100` convertía el 0 en 100).
export const parteRecibe = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? x : 100; };

const In = ({ l, value, onChange, type, placeholder, options }) => (
    <div style={{ marginBottom: 12 }}>
      <label style={{ fontSize: 12, fontWeight: 600, color: T.txt3, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>{l}</label>
      {options
        ? <select value={value || ""} onChange={(e) => onChange(e.target.value)} style={{ width: "100%", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.txt, fontSize: 14, outline: "none" }}>{options.map((o) => <option key={o.v!=null?o.v:o} value={o.v!=null?o.v:o}>{o.l!=null?o.l:o}</option>)}</select>
        : type === "number"
          ? <NumberInput value={value ?? ""} onChange={(v) => onChange(v === "" ? "" : String(v))} placeholder={placeholder} style={{ width: "100%", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.txt, fontSize: 14, outline: "none" }} />
          : <input type={type || "text"} value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} style={{ width: "100%", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.txt, fontSize: 14, outline: "none" }} />
      }
    </div>
  );

// 22-nov-2026 — Unidades que rentan por separado dentro de un mismo inmueble.
const MESES_U = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
function UnidadesRenta({ form, setForm, trm, gastosMes = 0, cuotasMes = 0 }) {
  const us = form.unidades || [];
  const up = (i, k, v) => setForm((p) => ({ ...p, unidades: (p.unidades || []).map((u, j) => (j === i ? { ...u, [k]: v, ...(k === "valor" ? { variable: false } : {}) } : u)) }));
  const fx = (m) => (String(m || "COP").toUpperCase() === "USD" ? (trm || 0) : 1);
  const prom = (u) => { const d = Math.max(1, Math.min(12, parseInt(u.desde) || 1)), h = Math.max(d, Math.min(12, parseInt(u.hasta) || 12)); return (parseFloat(u.valor) || 0) * fx(u.moneda) * (h - d + 1) / 12; };
  const total = us.reduce((t, u) => t + prom(u), 0);
  const sel = { width: "100%", background: T.bg3, border: "1px solid " + T.border, color: T.txt, padding: "8px 8px", borderRadius: 8, fontSize: 12.5, outline: "none" };
  const lbl = { fontSize: 11, color: T.txt3, display: "block", marginBottom: 3 };
  return <div style={{ marginBottom: 10 }}>
    <div style={{ fontSize: 11, color: T.txt3, lineHeight: 1.5, marginBottom: 8 }}>Una fila por cada casa, apartamento o local. Escribe lo que paga cada arrendatario, sin deducciones, y en qué meses del año. Cada unidad queda como un ingreso ligado a este activo.</div>
    <style>{`.fp-unidad { grid-template-columns: minmax(0,1.6fr) minmax(0,1.4fr) minmax(0,0.8fr) minmax(0,0.8fr) minmax(0,0.8fr) auto; } @media (max-width: 560px) { .fp-unidad { grid-template-columns: 1fr 1fr; } }`}</style>
    {us.map((u, i) => <div key={i} className="fp-unidad" style={{ display: "grid", gap: 6, alignItems: "end", padding: "6px 0", borderTop: i ? `1px solid ${T.border}` : "none" }}>
      <label><span style={lbl}>Unidad</span><input style={sel} value={u.nombre} placeholder={`Unidad ${i + 1}`} onChange={(e) => up(i, "nombre", e.target.value)} /></label>
      <label><span style={lbl}>Renta al mes</span><input style={sel} type="number" value={u.valor} placeholder="0" onChange={(e) => up(i, "valor", e.target.value)} /></label>
      <label><span style={lbl}>Moneda</span><select style={sel} value={u.moneda || "COP"} onChange={(e) => up(i, "moneda", e.target.value)}><option value="COP">Pesos</option><option value="USD">USD</option></select></label>
      <label><span style={lbl}>Desde</span><select style={sel} value={u.desde || "1"} onChange={(e) => up(i, "desde", e.target.value)}>{MESES_U.map((m, k) => <option key={m} value={k + 1}>{m}</option>)}</select></label>
      <label><span style={lbl}>Hasta</span><select style={sel} value={u.hasta || "12"} onChange={(e) => up(i, "hasta", e.target.value)}>{MESES_U.map((m, k) => <option key={m} value={k + 1}>{m}</option>)}</select></label>
      <button type="button" aria-label="Quitar unidad" onClick={() => setForm((p) => ({ ...p, unidades: (p.unidades || []).filter((_, j) => j !== i) }))} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.txt3, borderRadius: 8, padding: "7px 9px", cursor: "pointer", fontSize: 12 }}>Quitar</button>
      {u.variable && <div style={{ gridColumn: "1/-1", fontSize: 11, color: "#f59e0b" }}>Esta renta varía mes a mes (la cargaste en Ingresos). Si cambias el valor aquí, queda fija en esos meses.</div>}
    </div>)}
    <button type="button" onClick={() => setForm((p) => ({ ...p, unidades: [...(p.unidades || []), { nombre: `Unidad ${(p.unidades || []).length + 1}`, valor: "", moneda: (p.unidades || [])[0]?.moneda || "COP", desde: "1", hasta: "12" }] }))} style={{ marginTop: 6, width: "100%", padding: "8px", borderRadius: 8, border: `1px dashed ${T.border}`, background: "transparent", color: T.green, cursor: "pointer", fontSize: 12.5, fontWeight: 600 }}>+ Agregar unidad</button>
    <div style={{ display: "flex", justifyContent: "space-between", marginTop: 8, fontSize: 13, fontWeight: 700 }}><span>{us.length} unidad{us.length === 1 ? "" : "es"} · promedio al mes</span><span style={{ fontVariantNumeric: "tabular-nums" }}>${Math.round(total).toLocaleString("es-CO")}</span></div>
    <div style={{ fontSize: 11, color: T.txt3 }}>Promedio del año: una unidad que renta 6 meses cuenta la mitad.</div>
    {total > 0 && (gastosMes > 0 || cuotasMes > 0) && <div style={{ fontSize: 12.5, lineHeight: 1.7, marginTop: 8, background: T.bg2, borderRadius: 10, padding: "8px 12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: T.txt2 }}>− Gastos ligados (administración, predial, seguro…)</span><span>−${Math.round(gastosMes).toLocaleString("es-CO")}</span></div>
      <div style={{ display: "flex", justifyContent: "space-between" }}><span style={{ color: T.txt2 }}>− Cuota de la deuda de este activo</span><span>−${Math.round(cuotasMes).toLocaleString("es-CO")}</span></div>
      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, borderTop: `1px solid ${T.border}`, marginTop: 4, paddingTop: 4 }}><span>Te queda al mes</span><span style={{ color: total - gastosMes - cuotasMes >= 0 ? T.green : T.red }}>${Math.round(total - gastosMes - cuotasMes).toLocaleString("es-CO")}</span></div>
    </div>}
  </div>;
}

// 9-dic-2026 (Santiago: "un lote, en 1 año le invierto 600 mm, luego un año después empiezo a recibir 8,5 mm de renta";
// "al registrar ese activo dejar muy organizado lo que pasa para que el sistema ya lo cargue en el resto de secciones";
// "y qué gastos asociados, administración"). Lo que le vas a invertir (año y monto) queda en el activo (aportesPlan) y Mi
// futuro lo carga en todos los escenarios; los gastos se crean en Gastos, ligados al activo, cada uno desde su año.
function PlanDelActivo({ form, setForm }) {
  const hoy = new Date().getFullYear();
  const ap = form.aportesPlan || [], gs = form.gastosActivo || [], is = form.ingresosActivo || [];
  const lista = (k) => (fn) => setForm((p) => ({ ...p, [k]: fn(p[k] || []) }));
  const setAp = lista("aportesPlan"), setGs = lista("gastosActivo"), setIs = lista("ingresosActivo");
  const quitar = (on) => <button type="button" aria-label="Quitar" onClick={on} style={{ background: "none", border: `1px solid ${T.border}`, color: T.txt3, borderRadius: 8, padding: "10px 12px", cursor: "pointer", marginBottom: 12 }}>✕</button>;
  const mas = (txt, on) => <button type="button" onClick={on} style={{ background: "none", border: `1px dashed ${T.border}`, color: T.green, borderRadius: 8, padding: "8px 12px", cursor: "pointer", fontSize: 12, fontWeight: 600, marginBottom: 12 }}>{txt}</button>;
  const sub = { fontSize: 12, fontWeight: 700, color: T.txt2, margin: "4px 0 8px" };
  return (
    <div id="inv-plan-activo" style={{ marginTop: 10, padding: "11px 13px", borderRadius: 10, background: T.bg3, border: "1px solid " + T.border }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: T.txt3, letterSpacing: 0.3, marginBottom: 4 }}>Plan de este activo</div>
      <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.5, marginBottom: 10 }}>Registra las inversiones adicionales, los ingresos y los gastos de este activo, con su año de inicio y de finalización. Mi futuro a 10 años los incluye en todos tus escenarios, y las páginas de Ingresos y Gastos los muestran vinculados a este activo.</div>
      <div style={sub}>¿Le vas a invertir más dinero a este activo?</div>
      <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.5, marginBottom: 8 }}>Si la inversión es de este año, indica el mes: se registra en el flujo de caja de ese mes como inversión, no como gasto, y aumenta el valor del activo. Si es de un año futuro, Mi futuro a 10 años la incluye en ese año.</div>
      {ap.map((x, i) => (
        <div key={"ap" + i}>
        {/* 1-ene-2027: en renglón mientras quepa; en el celular el monto baja a su propio renglón (antes el año y el mes no se leían). */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
          <div style={{ flex: "1 1 96px", minWidth: 0 }}><In l="Año" value={String(x.anio || hoy + 1)} onChange={(v) => setAp((l) => l.map((y, j) => (j === i ? { ...y, anio: v } : y)))} options={opcionesAnio(hoy, 10, x.anio).map((a) => ({ v: String(a), l: String(a) }))} /></div>
          {/* 9-dic-2026 (Codex, PR 205): la plata de este año lleva su mes y sale en Mes a mes (inv.aportes); la de años futuros va a Mi futuro. */}
          {/* 1-ene-2027: lo que venía anotado de antes (delPlan) no se registra solo: sin mes sigue anotado. */}
          {Number(x.anio) === hoy ? <div style={{ flex: "1 1 96px", minWidth: 0 }}><In l="Mes" value={x.delPlan ? String(x.mes || "") : String(x.mes || new Date().getMonth() + 1)} onChange={(v) => setAp((l) => l.map((y, j) => (j === i ? { ...y, mes: v } : y)))} options={[...(x.delPlan ? [{ v: "", l: "Aún no" }] : []), ...MESES_U.map((m, k) => ({ v: String(k + 1), l: m }))]} /></div> : null}
          <div style={{ flex: "2 1 170px", minWidth: 0 }}><In l="Monto (pesos de hoy)" type="number" value={x.monto} onChange={(v) => setAp((l) => l.map((y, j) => (j === i ? { ...y, monto: v } : y)))} placeholder="Ej. 600000000" /></div>
          {quitar(() => setAp((l) => l.filter((_, j) => j !== i)))}
        </div>
        {x.delPlan && Number(x.anio) <= hoy ? <div data-testid="aporte-anotado" style={{ fontSize: 12, color: T.txt3, lineHeight: 1.5, margin: "-6px 0 12px" }}>{Number(x.anio) === hoy
          ? (x.mes ? `La anotaste para ${x.anio}. Al guardar se registra en ese mes y sube el valor del activo.` : `La anotaste para ${x.anio} y sigue anotada. Cuando la hagas, elige el mes: se registra en ese mes y sube el valor del activo.`)
          : `La anotaste para ${x.anio} y ese año ya pasó. Cámbiale el año o quítala.`}</div> : null}
        </div>
      ))}
      {mas("+ Agregar inversión", () => setAp((l) => [...l, { anio: String(hoy + 1), monto: "" }]))}
      {/* 9-dic-2026 (Santiago: "el activo deja registrar un gasto y una deuda pero no deja registrar ingreso ni poner desde cuándo y hasta cuándo"). */}
      <div style={sub}>Ingresos de este activo</div>
      {form.genera === "si" ? <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.5, marginBottom: 8 }}>La renta principal se registra arriba, en «¿Este activo genera o generará ingresos?». Aquí se registran ingresos adicionales.</div> : null}
      {is.map((x, i) => (
        <div key={"is" + i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.8fr) minmax(0,1.3fr) minmax(0,1.1fr) minmax(0,1.2fr) auto", gap: 8, alignItems: "end" }}>
          <In l="Concepto" value={x.nombre} onChange={(v) => setIs((l) => l.map((y, j) => (j === i ? { ...y, nombre: v } : y)))} placeholder="Renta" />
          <In l="Al mes" type="number" value={x.monto} onChange={(v) => setIs((l) => l.map((y, j) => (j === i ? { ...y, monto: v } : y)))} placeholder="Ej. 5000000" />
          <In l="Desde" value={x.desdeAnio || ""} onChange={(v) => setIs((l) => l.map((y, j) => (j === i ? { ...y, desdeAnio: v } : y)))} options={[{ v: "", l: "Este año" }, ...opcionesAnio(hoy + 1, 9, x.desdeAnio).map((a) => ({ v: String(a), l: String(a) }))]} />
          <In l="Hasta" value={x.hastaAnio || ""} onChange={(v) => setIs((l) => l.map((y, j) => (j === i ? { ...y, hastaAnio: v } : y)))} options={[{ v: "", l: "No termina" }, ...opcionesAnio(hoy, 16, x.hastaAnio).map((a) => ({ v: String(a), l: `Hasta ${a}` }))]} />
          {quitar(() => setIs((l) => l.filter((_, j) => j !== i)))}
        </div>
      ))}
      {mas("+ Agregar un ingreso", () => setIs((l) => [...l, { nombre: "", monto: "", desdeAnio: "", hastaAnio: "" }]))}
      <div style={sub}>Gastos de este activo (administración, predial, mantenimiento…)</div>
      {gs.map((x, i) => (
        <div key={"gs" + i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.8fr) minmax(0,1.3fr) minmax(0,1.1fr) minmax(0,1.2fr) auto", gap: 8, alignItems: "end" }}>
          <In l="Concepto" value={x.nombre} onChange={(v) => setGs((l) => l.map((y, j) => (j === i ? { ...y, nombre: v } : y)))} placeholder="Administración" />
          <In l="Al mes" type="number" value={x.monto} onChange={(v) => setGs((l) => l.map((y, j) => (j === i ? { ...y, monto: v } : y)))} placeholder="Ej. 1000000" />
          <In l="Desde" value={x.desdeAnio || ""} onChange={(v) => setGs((l) => l.map((y, j) => (j === i ? { ...y, desdeAnio: v } : y)))} options={[{ v: "", l: "Este año" }, ...opcionesAnio(hoy + 1, 9, x.desdeAnio).map((a) => ({ v: String(a), l: String(a) }))]} />
          <In l="Hasta" value={x.hastaAnio || ""} onChange={(v) => setGs((l) => l.map((y, j) => (j === i ? { ...y, hastaAnio: v } : y)))} options={[{ v: "", l: "No termina" }, ...opcionesAnio(hoy, 16, x.hastaAnio).map((a) => ({ v: String(a), l: `Hasta ${a}` }))]} />
          {quitar(() => setGs((l) => l.filter((_, j) => j !== i)))}
        </div>
      ))}
      {mas("+ Agregar un gasto", () => setGs((l) => [...l, { nombre: "", monto: "", desdeAnio: "" }]))}
    </div>
  );
}

// 9-dic-2026 (Santiago: "uno casi que debería poder abrir el activo y ver qué conexiones tiene con ingresos, deudas o gastos;
// así el sistema asocia y entiende"). Lo unido al activo, cuándo cuenta, y lo suelto que parece suyo para conectarlo con un toque.
export function ConexionesDelActivo({ user, deudas, activoId, onConectar, onInicio }) {
  const c = conexionesActivo(user || {}, deudas || [], activoId);
  // 9-dic-2026 (Santiago: "donde sea uno esté, por ejemplo en activos, me permita relacionar un gasto existente o un ingreso
  // existente, y poner fechas de inicio"). Conectar cualquier cosa que ya tienes (no solo lo que se parece por el nombre) y
  // decir desde qué año cuenta.
  const dispTodo = disponiblesParaConectar(user || {}, deudas || [], activoId);
  const [elige, setElige] = useState(""); const [empieza, setEmpieza] = useState("");
  // 14-dic-2026 (Santiago: «muy difícil en un listado tan grande ubicar los ítems… a medida que se van asociando a activos la
  // lista debería ir disminuyendo… solo se ven los que faltan por asociar»). Por defecto solo lo que no está en ningún activo;
  // lo que está en otro activo se ve a pedido (y se puede mover). Buscador por nombre o categoría.
  const [verOtros, setVerOtros] = useState(false); const [busca, setBusca] = useState("");
  const sinTilde = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const coincide = (x) => !busca.trim() || sinTilde(`${x.nombre} ${x.cat || ""}`).includes(sinTilde(busca.trim()));
  const filtra = (l) => l.filter((x) => (verOtros || !x.donde) && coincide(x));
  const disp = { ingresos: filtra(dispTodo.ingresos), gastos: filtra(dispTodo.gastos), deudas: filtra(dispTodo.deudas) };
  const nEnOtro = [...dispTodo.ingresos, ...dispTodo.gastos, ...dispTodo.deudas].filter((x) => x.donde).length;
  const nTodo = dispTodo.ingresos.length + dispTodo.gastos.length + dispTodo.deudas.length;
  const nDisp = disp.ingresos.length + disp.gastos.length + disp.deudas.length;
  const hoyA = new Date().getFullYear(), aniosIni = Array.from({ length: 11 }, (_, k) => hoyA + k);
  const selIni = (v, on, id) => <select id={id} value={v || ""} onChange={(e) => on(e.target.value)} aria-label="Empieza" style={{ background: T.bg2 || T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, color: T.txt, fontSize: 12, padding: "4px 6px" }}>
    {aniosIni.map((a) => <option key={a} value={a === hoyA ? "" : String(a)}>{a === hoyA ? "Desde hoy" : `Desde ${a}`}</option>)}</select>;
  const conectarElegido = () => { if (!elige || !onConectar) return; const [t, a, b] = elige.split("|");
    const tipo = t === "i" ? "ingreso" : t === "g" ? "gasto" : "deuda", ref = t === "g" ? { cat: a, idx: Number(b) } : { k: Number(a) };
    onConectar(tipo, ref, activoId, tipo === "deuda" ? undefined : empieza); setElige(""); setEmpieza(""); };
  const plata = (v, mon) => (String(mon).toUpperCase() === "USD" ? "US$" : "$") + Math.round(Number(v) || 0).toLocaleString("es-CO");
  const lnk = { background: "none", border: "none", color: T.txt3, textDecoration: "underline", cursor: "pointer", fontSize: 12, padding: "2px 0", whiteSpace: "nowrap" };
  const btnC = { background: "none", border: `1px solid ${T.green}`, color: T.green, borderRadius: 8, cursor: "pointer", fontSize: 12, fontWeight: 600, padding: "4px 10px", whiteSpace: "nowrap" };
  const fila = (key, izq, der, accion) => (
    <div key={key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "6px 0", borderBottom: `1px solid ${T.border}` }}>
      <div style={{ minWidth: 0 }}>{izq}</div><div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>{der}{accion}</div>
    </div>
  );
  const nom = (txt, sub, apagado) => <><div style={{ fontSize: 13, color: apagado ? T.txt3 : T.txt }}>{txt}{apagado ? " (inactivo)" : ""}</div>{sub ? <div style={{ fontSize: 12, color: T.txt3 }}>{sub}</div> : null}</>;
  const quitar = (tipo, ref, dePat) => (dePat ? <span style={{ fontSize: 12, color: T.txt3, whiteSpace: "nowrap" }}>se edita en esta ficha</span> : onConectar ? <button type="button" style={lnk} onClick={() => onConectar(tipo, ref, null)}>Desvincular</button> : null);
  const grupo = (titulo, filas, vacio) => (<div style={{ marginBottom: 10 }}><div style={{ fontSize: 12, fontWeight: 700, color: T.txt2, marginBottom: 2 }}>{titulo}</div>{filas.length ? filas : <div style={{ fontSize: 12, color: T.txt3, padding: "4px 0" }}>{vacio}</div>}</div>);
  const nSueltos = c.sueltos.ingresos.length + c.sueltos.gastos.length + c.sueltos.deudas.length;
  return (
    <div id="inv-conexiones" style={{ gridColumn: "1/-1", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 12, padding: "14px 16px" }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: T.txt3, letterSpacing: 0.3, marginBottom: 4 }}>Conexiones de este activo</div>
      <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.5, marginBottom: 10 }}>Ingresos, gastos y deudas vinculados a este activo. Con estos vínculos, FINPATHIA calcula su rentabilidad y lo que deja de contar si lo vendes.</div>
      {grupo("Ingresos", c.ingresos.map((x) => fila("i" + x.k, nom(x.nombre, x.cuando, x.apagado), <><span style={{ fontSize: 13, color: T.green }}>{plata(x.mensual, x.moneda)}/mes</span>{!x.dePatrimonio && onInicio ? selIni(x.desdeAnio, (v) => onInicio("ingreso", { k: x.k }, v)) : null}</>, quitar("ingreso", { k: x.k }, x.dePatrimonio))), "Ninguno.")}
      {grupo("Gastos", c.gastos.map((x) => fila("g" + x.cat + x.idx, nom(x.nombre, x.cuando, x.apagado), <><span style={{ fontSize: 13, color: T.red }}>−{plata(x.mensual, x.moneda)}/mes</span>{!x.dePatrimonio && onInicio ? selIni(x.desdeAnio, (v) => onInicio("gasto", { cat: x.cat, idx: x.idx }, v)) : null}</>, quitar("gasto", { cat: x.cat, idx: x.idx }, x.dePatrimonio))), "Ninguno.")}
      {grupo("Deudas", c.deudas.map((x) => fila("d" + x.k, nom(x.nombre, `saldo ${plata(x.saldo, x.moneda)}`), <span style={{ fontSize: 13, color: T.red }}>−{plata(x.cuota, x.moneda)}/mes</span>, quitar("deuda", { k: x.k }, false))), "Ninguna.")}
      {onConectar && nTodo > 0 ? (
        <div id="inv-vincular" style={{ marginTop: 6, paddingTop: 8, borderTop: `1px dashed ${T.border}` }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: T.txt2, marginBottom: 4 }}>Vincular un ingreso, gasto o deuda que ya tienes registrado</div>
          {(c.ingresos.length + c.gastos.length + c.deudas.length) > 0 && <div data-testid="inv-ya-vinculados" style={{ fontSize: 12, color: T.txt3, marginBottom: 6, lineHeight: 1.5 }}>
            Ya vinculados a este activo: {[...c.ingresos, ...c.gastos, ...c.deudas].map((x) => x.nombre).join(" · ")}</div>}
          <input id="inv-conectar-busca" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nombre o categoría (ej. macarena, predial)" aria-label="Buscar qué vincular"
            style={{ width: "100%", boxSizing: "border-box", marginBottom: 8, background: T.bg2 || T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, color: T.txt, fontSize: 13, padding: "8px 10px" }} />
          {nDisp === 0 ? <div style={{ fontSize: 12, color: T.txt3, padding: "2px 0 6px" }}>{busca.trim() ? "Nada coincide con lo que buscas" : "No queda nada suelto por asociar"}{!verOtros && nEnOtro > 0 ? " entre lo que no está en ningún activo." : "."}</div> : null}
          <div style={{ display: nDisp ? "flex" : "none", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <select id="inv-conectar-elige" value={elige} onChange={(e) => setElige(e.target.value)} style={{ flex: "1 1 220px", minWidth: 0, background: T.bg2 || T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, color: T.txt, fontSize: 13, padding: "8px 10px" }}>
              <option value="">{verOtros ? `Elige (${nDisp})…` : `Elige entre los ${nDisp} que faltan por asociar…`}</option>
              {disp.ingresos.length ? <optgroup label="Ingresos">{disp.ingresos.map((x) => <option key={"i" + x.k} value={`i|${x.k}`} style={x.donde ? { color: "#888" } : undefined}>{x.nombre} · {plata(x.mensual, x.moneda)}/mes{x.donde ? ` · ${x.donde}` : ""}{x.apagado ? " · inactivo" : ""}</option>)}</optgroup> : null}
              {disp.gastos.length ? <optgroup label="Gastos">{disp.gastos.map((x) => <option key={"g" + x.cat + x.idx} value={`g|${x.cat}|${x.idx}`} style={x.donde ? { color: "#888" } : undefined}>{x.nombre} ({x.cat}) · {plata(x.mensual, x.moneda)}/mes{x.donde ? ` · ${x.donde}` : ""}{x.apagado ? " · inactivo" : ""}</option>)}</optgroup> : null}
              {disp.deudas.length ? <optgroup label="Deudas">{disp.deudas.map((x) => <option key={"d" + x.k} value={`d|${x.k}`} style={x.donde ? { color: "#888" } : undefined}>{x.nombre} · cuota {plata(x.cuota, x.moneda)}{x.donde ? ` · ${x.donde}` : ""}</option>)}</optgroup> : null}
            </select>
            {elige && !elige.startsWith("d|") ? selIni(empieza, setEmpieza, "inv-conectar-empieza") : null}
            <button type="button" disabled={!elige} onClick={conectarElegido} style={{ background: elige ? T.green : "transparent", color: elige ? "#000" : T.txt3, border: `1px solid ${elige ? T.green : T.border}`, borderRadius: 8, minHeight: 36, padding: "0 14px", fontSize: 13, fontWeight: 600, cursor: elige ? "pointer" : "default" }}>Vincular</button>
          </div>
          {elige && disp[elige[0] === "i" ? "ingresos" : elige[0] === "g" ? "gastos" : "deudas"].find((x) => (elige[0] === "g" ? `g|${x.cat}|${x.idx}` : `${elige[0]}|${x.k}`) === elige)?.donde ? <div style={{ fontSize: 12, color: T.txt3, marginTop: 4 }}>Se vincula a este activo y deja de estar vinculado al otro.</div> : null}
          {nEnOtro > 0 && <button type="button" id="inv-ver-otros" onClick={() => { setVerOtros((v) => !v); setElige(""); }} style={{ ...lnk, marginTop: 6 }}>
            {verOtros ? "Ocultar los que ya están en otro activo" : (nEnOtro === 1 ? "Ver también el que ya está en otro activo (para moverlo)" : `Ver también los ${nEnOtro} que ya están en otro activo (para moverlos)`)}</button>}
        </div>
      ) : null}
      {nSueltos > 0 && onConectar ? (
        <div style={{ marginTop: 6, paddingTop: 8, borderTop: `1px dashed ${T.border}` }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: T.txt2, marginBottom: 2 }}>Posibles vínculos: por su nombre parecen de este activo y no tienen activo asignado</div>
          {c.sueltos.ingresos.map((x) => fila("si" + x.k, nom(x.nombre, "Ingreso"), <span style={{ fontSize: 13, color: T.txt2 }}>{plata(x.mensual, x.moneda)}/mes</span>, <button type="button" style={btnC} onClick={() => onConectar("ingreso", { k: x.k }, activoId)}>Vincular</button>))}
          {c.sueltos.gastos.map((x) => fila("sg" + x.cat + x.idx, nom(x.nombre, "Gasto"), <span style={{ fontSize: 13, color: T.txt2 }}>{plata(x.mensual, x.moneda)}/mes</span>, <button type="button" style={btnC} onClick={() => onConectar("gasto", { cat: x.cat, idx: x.idx }, activoId)}>Vincular</button>))}
          {c.sueltos.deudas.map((x) => fila("sd" + x.k, nom(x.nombre, `Deuda · saldo ${plata(x.saldo, x.moneda)}`), <span style={{ fontSize: 13, color: T.txt2 }}>{plata(x.cuota, x.moneda)}/mes</span>, <button type="button" style={btnC} onClick={() => onConectar("deuda", { k: x.k }, activoId)}>Vincular</button>))}
        </div>
      ) : null}
    </div>
  );
}

export default function InversionesModule({ inversiones, owners, deudas, onUpdate, fmt, onImport, user, trm, plan, onUpgrade, onCrearIngreso, onSyncIngreso, onSyncUnidades, onSyncGastos, onConectar, onInicio, onSyncIngresosPlan, onYaPaso }) {
  // ── 14-sep-2026 · Rentabilidad por activo ────────────────────────────────
  // Primer uso del vínculo ingreso → activo. Antes un activo era solo un valor
  // de compra y uno actual: la plataforma no sabía si producía algo. Con el
  // vínculo se puede calcular el yield -- ingreso anual sobre valor actual --
  // y, más importante, señalar los activos que no generan ningún ingreso.
  // Un activo improductivo no es necesariamente un error (una casa de recreo,
  // un lote en valorización), pero el usuario debería verlo y decidirlo, no
  // ignorarlo por omisión del modelo.
  const rentaPorActivo = useMemo(() => {
    const mapa = {};
    const TRM = trm || 4200;
    (user?.ingresos || []).forEach((ing) => {
      const id = ing?.activoId;
      if (!id || ing.sim === false) return;
      // Se cuentan los meses de vigencia: un arriendo de 3 meses no rinde igual
      // que uno de 12, y anualizar el mensual los igualaría en falso.
      // 25-sep-2026 — totalAnualItem ya hace esa cuenta y además maneja los
      // ingresos variables, donde `mensual` queda residual.
      mapa[id] = (mapa[id] || 0) + totalAnualItem(ing) * (ing.moneda === "USD" ? TRM : 1);
    });
    return mapa;
  }, [user, trm]);
  // Qué activos tienen ingresos conectados, aunque hoy sumen cero (una renta que empieza en un año futuro): en esos la
  // tasa de la ficha no se toma como si ya estuviera rindiendo.
  const conIngreso = useMemo(() => { const m = {}; (user?.ingresos || []).forEach((ing) => { if (ing?.activoId && ing.sim !== false) m[ing.activoId] = true; }); return m; }, [user]);

  // 14-sep-2026 — Simétrico del anterior: gastos que el usuario marcó como
  // pertenecientes a un activo. Sin esto el cap rate quedaría bruto (renta sin
  // descontar predial, administración ni seguros) y sobreestimaría todo.
  const gastoPorActivo = useMemo(() => {
    const mapa = {};
    const TRM = trm || 4200;
    // 11-oct-2026 (QA): los gastos viven en u.gas; u.gastos no existe, así que
    // este mapa quedaba siempre vacío.
    Object.values(gastosDelUsuario(user)).forEach((items) => {
      (items || []).forEach((g) => {
        const id = g?.activoId;
        if (!id || g.sim === false) return;
        // 25-sep-2026 — totalAnualItem respeta frecuencia y vigencia. Leer `m`
        // crudo sobreestimaba los gastos variables (su valor real vive en
        // montosMensuales) y hundía el cap rate del activo vinculado.
        mapa[id] = (mapa[id] || 0) + totalAnualItem(g) * (g.moneda === "USD" ? TRM : 1);
      });
    });
    return mapa;
  }, [user, trm]);

  const fm = fmt || _fm;
  // 11-oct-2026 (QA): en el móvil la tabla cortaba Valor y Deuda.
  const [angosto, setAngosto] = useState(() => typeof window !== "undefined" && window.innerWidth <= ANCHO_ANGOSTO);
  useEffect(() => {
    const c = () => setAngosto(window.innerWidth <= ANCHO_ANGOSTO);
    window.addEventListener("resize", c);
    return () => window.removeEventListener("resize", c);
  }, []);
  const pad = angosto ? "10px 6px" : "12px 14px";
  // Fase 3 commit 6: gating reader.
  const { role } = useRole();
  // V4.9 - edit fix
  const [showForm, setShowForm] = useState(false);
  const [aporteDe, setAporteDe] = useState(null); // 14-nov-2026: id de la inversión con el formulario de aporte abierto
  const [ventaDe, setVentaDe] = useState(null); // 1-ene-2027: id del activo con la ventana «Ya lo vendí» abierta
  const [busca, setBusca] = useState("");
  const [titularFiltro, setTitularFiltro] = useState("");
  const [cerrados, setCerrados] = useState({});
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState({ nombre: "", ubicacion: "", tipo: "Real Estate", va: "", vc: "", tasa: "", valorizacionPct: "", owner: "", moneda: "COP" });

  const items = inversiones || [];
  const activos = items.filter((i) => i.sim !== false);
  // 21-oct-2026 — Ingresos manda aquí a editar el activo del que nace un ingreso.
  useEffect(() => {
    try { const id = sessionStorage.getItem("fp3_abrir_activo"); if (id) { sessionStorage.removeItem("fp3_abrir_activo"); const inv = items.find((i) => i.id === id); if (inv) openEdit(inv); } } catch { /* noop */ }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // 26-jul-2026 — Límite del plan gratuito (7 por sección).
  // OJO: `activos` sigue completo, así que totalValor, rendimiento y todo lo
  // que alimenta al dashboard incluye los bloqueados. El límite quita ACCESO
  // al detalle, no falsea los números. Ver src/lib/limitePlan.js.
  const { visibles: itemsVisibles, bloqueados, hayLimite } = separarPorLimite(items, plan);
  const montoBloqueado = bloqueados.reduce((s, i) => s + getVA(i, trm), 0);
  // 26-jul-2026 (Santiago: "lo mismo pasa con patrimonio, organícelo por
  // tipologías"). Mismo patrón que Gastos, Ingresos y Deudas: marcadores
  // {__cat} intercalados en los datos, que el render dibuja como encabezado.
  // Acá el criterio es el TIPO DE ACTIVO y el subtotal es el VALOR: la
  // pregunta en patrimonio es en qué está puesta la plata — la misma que
  // responde la alerta de concentración del dashboard.
  const coincide = (i) => {
    if (titularFiltro && (i.owner || "") !== titularFiltro) return false;
    const q = busca.trim().toLowerCase();
    if (!q) return true;
    return [getName(i), getLoc(i), getType(i), claseDe(i).nombre].join(" ").toLowerCase().includes(q);
  };
  const filtrando = !!busca.trim() || !!titularFiltro;
  const conEncabezados = (lista) => {
    const porClase = {};
    lista.filter(coincide).forEach(i => { const c = claseDe(i); (porClase[c.id] = porClase[c.id] || { c, items: [] }).items.push(i); });
    const grupos = Object.values(porClase)
      .map(({ c, items: its }) => ({ c, items: [...its].sort((a, b) => getVA(b, trm) - getVA(a, trm)),
        sub: its.filter(i => i.sim !== false).reduce((s, i) => s + getVA(i, trm), 0) }))
      .sort((a, b) => b.sub - a.sub);
    const tot = grupos.reduce((s, g) => s + g.sub, 0);
    return grupos.flatMap(gr => [
      { __cat: `${gr.c.icono} ${gr.c.nombre}`, __clase: gr.c.id, __sub: gr.sub, __n: gr.items.length,
        __pct: tot > 0 ? (gr.sub / tot) * 100 : 0, id: "__h_" + gr.c.id },
      // Buscando, todo abierto; si no, respeta lo que el usuario cerró.
      ...(!filtrando && cerrados[gr.c.id] ? [] : gr.items),
    ]);
  };
  const totalValor = activos.reduce((s, i) => s + getVA(i, trm), 0)
  // 26-jul-2026 (Santiago): mismo trío en los cuatro módulos de "Mi dinero" —
  // stock · flujo mensual · flujo anual — para que el ojo busque siempre en el
  // mismo lugar. Acá el flujo es lo que RINDE el patrimonio: se veía cuánto
  // vale, no cuánto produce, que es la otra mitad del dato.
  // Solo suma activos con renta: una propiedad sin rendimiento
  // declarado no rinde 0%, simplemente no se sabe, y no se inventa.
  // 15-dic-2026: salía «Renta bruta al mes $71.044.940.793» porque se multiplicaba el valor por la tasa guardada, y la de una
  // casa en dólares con arriendo en pesos estaba mal sacada (43.238 %). Ahora es la misma regla de «¿Cuánto te rinde cada
  // activo?» y del Ecosistema: lo conectado en Ingresos; sin nada conectado, la tasa de la ficha.
  const rendimientoAnual = activos.reduce((s, i) => s + rentaBrutaAnual(i, getVA(i, trm), rentaPorActivo[i.id], conIngreso[i.id]), 0);
  // En «Monto fijo», el % del activo sale del monto y del valor, cada uno en su moneda.
  const tasaDeForm = (f) => { const t = tasaDesdeRenta({ rentaMensual: parseFloat(f.renta), rentaMoneda: f.rentaMoneda || "COP", valor: parseFloat(f.va), valorMoneda: f.moneda || "COP", trm }); return t == null ? "" : t.toFixed(1); };
  const esMontoFijo = (f) => f.genera === "si" && (f.modo || "fijo") === "fijo" && !f.unidades;
  const conTasaAlDia = (f) => (esMontoFijo(f) && parseFloat(f.renta) > 0 ? { ...f, tasa: tasaDeForm(f) } : f);


  // 27-sep-2026 (Santiago: "¿cuál es el objetivo de poder elegir todos los
  // items de patrimonio?"). Se quitó la selección múltiple de esta tabla.
  //
  // Servía para UNA sola cosa: borrar en lote. El checkbox de la cabecera
  // marcaba los N activos de un clic, pegado al botón de eliminar, y la app no
  // tiene deshacer, papelera ni restaurar. El riesgo era real y el beneficio
  // ninguno: la operación en lote que sí es útil —asignar titular— vive en
  // AsignarTitularMasivo, no acá.
  //
  // Queda el borrado fila por fila, que ya existía y pide confirmación.

  // 21-oct-2026 — El ingreso que nace del activo. Hay UNO principal, marcado
  // desdePatrimonio, que este formulario crea y mantiene; otros ingresos
  // vinculados (p. ej. dos arriendos del mismo inmueble) siguen en Ingresos.
  // Unidades iniciales para «Varias unidades»: las rentas ya ligadas al activo
  // (la de Patrimonio y las de Ingresos), o la renta escrita aquí.
  const unidadesIniciales = (f) => {
    const ligadas = editId ? (user?.ingresos || []).filter((x) => x && x.activoId === editId && x.sim !== false && !x.desdePlan) : [];
    if (ligadas.length) return ligadas.map((x) => ({ id: x.id, nombre: x.nombre || "", valor: String(Math.round(Number(x.mensual) || 0)), moneda: x.moneda || "COP", desde: String(x.desdeMes || 1), hasta: String(x.hastaMes || 12), variable: x.frecuencia === "variable" }));
    const v = parseFloat(f.renta) || 0;
    return [{ nombre: f.ingresoNombre || "Unidad 1", valor: v ? String(v) : "", moneda: f.rentaMoneda || "COP", desde: "1", hasta: "12" }];
  };
  const ingresoPrincipalDe = (id) => (user?.ingresos || []).find((x) => x && x.activoId === id && x.desdePatrimonio) || null;
  // 26-oct-2026 (Santiago: "esta inversión no la tuve todo el año… arrancó en febrero y no con ese monto;
  // ¿cómo le digo al sistema que de tal mes a tal mes fue tanto?"). Tramos → 12 montos (frecuencia variable).
  const factorTasa = (f) => (parseFloat(f.tasa) || 0) / 100 / 12 * (Math.max(0, Math.min(100, parteRecibe(f.recibePct))) / 100);
  const montosDeTramos = (f) => {
    const out = new Array(12).fill(0);
    (f.tramos || []).forEach((t) => {
      const d = Math.max(1, Math.min(12, parseInt(t.desde) || 1)), h = Math.max(d, Math.min(12, parseInt(t.hasta) || 12));
      const v = parseFloat(t.valor) || 0;
      const m = (f.modo || "fijo") === "tasa" ? Math.round(v * factorTasa(f)) : Math.round(v);
      for (let i = d; i <= h; i++) out[i - 1] = m;
    });
    return out;
  };
  const tramosDeMontos = (montos, f) => {
    const fac = (f.modo || "fijo") === "tasa" ? factorTasa(f) : 0;
    const res = [];
    (montos || []).forEach((m, i) => {
      const v = Number(m) || 0; if (v <= 0) return;
      const ult = res[res.length - 1];
      if (ult && ult.m === v && ult.hasta === i) ult.hasta = i + 1;
      else res.push({ desde: i + 1, hasta: i + 1, m: v });
    });
    return res.map((t) => ({ desde: String(t.desde), hasta: String(t.hasta), valor: String(fac > 0 ? Math.round(t.m / fac) : t.m) }));
  };
  const openEdit = (inv) => {
    const ing = ingresoPrincipalDe(inv.id);
    const rentaLegacy = Number(inv.renta) || 0, tasaLegacy = Number(inv.tasa) || 0;
    setForm({
      nombre: String(getName(inv) || ""),
      ubicacion: String(getLoc(inv) || ""),
      tipo: String(getType(inv) || "Real Estate"),
      fiscalCode: fiscalCodeParaTipo(getType(inv) || "Real Estate", inv.fiscalCode, (owners || []).find((o) => o.id === inv.owner)),
      pctTerreno: inv.pctTerreno != null ? String(inv.pctTerreno) : "",
      va: String(getVArw(inv) || ""),
      vc: String(getVCrw(inv) || ""),
      costoFiscal: inv.costoFiscal != null ? String(inv.costoFiscal) : "",
      tasa: String(inv.tasa || ""),
      plazo: Number(inv.venceAnio) > 0 ? "si" : "no", venceAnio: inv.venceAnio ? String(inv.venceAnio) : "", venceMes: inv.venceMes ? String(inv.venceMes) : "",
      vende: Number(inv.ventaAnio) > 0 ? "si" : "no", ventaAnio: inv.ventaAnio ? String(inv.ventaAnio) : "", ventaMes: inv.ventaMes ? String(inv.ventaMes) : "", ventaPrecio: inv.ventaPrecio ? String(inv.ventaPrecio) : "",
      valorizacionPct: inv.valorizacionPct != null ? String(inv.valorizacionPct) : "",
      rentaOrigen: inv.rentaOrigen || "",
      tasaLegacy: !!inv.tasa && !inv.rentaOrigen,
      owner: inv.owner || "",
      moneda: inv.moneda || "COP",
      // ¿Genera ingreso? cómo y cuándo (desde el ingreso vinculado, o de los campos viejos como estimación)
      // 22-nov-2026: si ya tiene rentas ligadas en Ingresos, genera ingreso (antes salía «No»).
      genera: ing || (user?.ingresos || []).some((x) => x && x.activoId === inv.id && x.sim !== false && !x.desdePlan) ? "si" : (rentaLegacy > 0 || tasaLegacy > 0 ? "si" : "no"),
      modo: ing ? (Number(ing.capital) > 0 && Number(ing.tasa) > 0 ? "tasa" : "fijo") : (rentaLegacy > 0 ? "fijo" : "tasa"),
      renta: ing ? String(ing.mensual || "") : (rentaLegacy > 0 ? String(rentaLegacy) : ""),
      // 22-nov-2026: la renta tiene su propia moneda (antes tomaba la del valor:
      // un inmueble en USD con arriendo escrito en pesos quedaba como dólares).
      rentaMoneda: ing ? (ing.moneda || "COP") : "COP",
      _absorber: [], _rentasDistintas: !!inv.rentasDistintas,
      // Con 2 o más rentas ligadas (edificio, finca con varias casas) abre en «Varias unidades».
      _unidadesClaves: (user?.ingresos || []).filter((x) => x && x.activoId === inv.id && x.sim !== false && !x.desdePlan).map(claveUnidad),
      unidades: (() => { const lig = (user?.ingresos || []).filter((x) => x && x.activoId === inv.id && x.sim !== false && !x.desdePlan); return lig.length >= 2 ? lig.map((x) => ({ id: x.id, nombre: x.nombre || "", valor: String(Math.round(Number(x.mensual) || 0)), moneda: x.moneda || "COP", desde: String(x.desdeMes || 1), hasta: String(x.hastaMes || 12), variable: x.frecuencia === "variable" })) : null; })(),
      recibePct: ing && ing.recibePct != null ? String(ing.recibePct) : "100",
      vigencia: ing ? (ing.frecuencia === "variable" ? "tramos" : ing.frecuencia === "anual" ? "anual" : (ing.vigenciaModo === "limitada" || (ing.desdeMes && ing.hastaMes && !(Number(ing.desdeMes) === 1 && Number(ing.hastaMes) === 12)) ? "meses" : "todo")) : "todo",
      desdeMes: ing && ing.desdeMes ? String(ing.desdeMes) : "1",
      hastaMes: ing && ing.hastaMes ? String(ing.hastaMes) : "12",
      mesPago: ing && ing.mesPago ? String(ing.mesPago) : "12",
      ingresoNombre: ing ? (ing.nombre || "") : "",
      // 14-dic-2026: clasificación que escogió el usuario para el ingreso ("" = la que supone la app por el tipo).
      ingresoClasificacion: ing && ing.clasificacion ? ing.clasificacion : "",
      aportesPlan: [
        ...(inv.aportes || []).filter((a) => a && Number(a.año) === new Date().getFullYear()).map((a) => ({ anio: String(a.año), mes: String(a.mes), monto: String(a.monto), apId: a.id })),
        // 1-ene-2027: lo que se anotó para un año que ya llegó (o ya pasó) se sigue viendo; antes se escondía y al guardar se
        // borraba. Va marcado (delPlan): sigue anotado tal cual hasta que la persona le ponga mes, le cambie el año o lo quite.
        ...(Array.isArray(inv.aportesPlan) ? inv.aportesPlan : []).map((x) => ({ anio: String(x.anio), monto: String(x.monto), ...(Number(x.anio) > new Date().getFullYear() ? {} : { delPlan: true }) })),
      ],
      ingresosActivo: (user?.ingresos || []).filter((x) => x && x.desdePlan && x.activoId === inv.id).map((x) => ({ id: x.id, sim: x.sim, nombre: x.nombre || "", monto: String(x.mensual || ""), desdeAnio: x.desdeAnio ? String(x.desdeAnio) : "", hastaAnio: x.finAnio ? String(x.finAnio) : "" })),
      gastosActivo: Object.entries(user?.gas || user?.gastos || {}).flatMap(([cat, items]) => (items || []).filter((g) => g && g.desdePatrimonio && g.activoId === inv.id).map((g) => ({ id: g.id, cat, sim: g.sim, nombre: g.c || g.n || "", monto: String(g.m || ""), desdeAnio: g.desdeAnio ? String(g.desdeAnio) : "", hastaAnio: g.finAnio ? String(g.finAnio) : "" }))),
      ...(() => { const lig = ing || (user?.ingresos || []).find((x) => x && x.activoId === inv.id && x.sim !== false && !x.desdePlan); return { finAnio: lig && lig.finAnio ? String(lig.finAnio) : "", finMes: lig && lig.finMes ? String(lig.finMes) : "" }; })(),
      desdeAnio: (() => { const lig = ing || (user?.ingresos || []).find((x) => x && x.activoId === inv.id && x.sim !== false && !x.desdePlan); return lig && lig.desdeAnio ? String(lig.desdeAnio) : ""; })(),
    });
    if (ing && ing.frecuencia === "variable") setForm((p) => ({ ...p, tramos: tramosDeMontos(ing.montosMensuales, p) }));
    setEditId(inv.id);
    setShowForm(true);
  };

  const openAdd = () => {
    setForm({ nombre: "", ubicacion: "", tipo: "Real Estate", fiscalCode: "INV_INMUEBLE_HABITACIONAL", pctTerreno: "", va: "", vc: "", tasa: "", valorizacionPct: "", owner: "", moneda: "COP" });
    setEditId(null);
    setShowForm(true);
  };

  const handleSave = async () => {
    if (!guardEdit(role)) return;
    if (!form.genera) { setForm((p) => ({ ...p, _faltaGenera: true })); try { document.getElementById("inv-genera")?.scrollIntoView({ behavior: "smooth", block: "center" }); } catch {} return; }
    const va = Math.abs(parseFloat(form.va)) || 0;
    // En «Monto fijo» el % se vuelve a sacar al guardar, con el monto y el valor en la misma moneda: así un activo que
    // quedó con un % mal sacado (valor en dólares, arriendo en pesos) se corrige con solo abrirlo y guardarlo.
    const tasa = esMontoFijo(form) && parseFloat(form.renta) > 0 ? Number(tasaDeForm({ ...form, va: String(va) })) || 0 : parseFloat(form.tasa) || 0;
    // ALERTA ANTI-TYPO (20-jul-2026, Santiago): Puerto Madero quedó guardado
    // con $11.7M en vez de $11.7B → "ganancia" de −$4.5B. Si el valor actual
    // implica una pérdida >90% vs el costo, casi siempre faltan ceros.
    const vcCheck = Math.abs(parseFloat(form.vc)) || 0;
    if (va > 0 && vcCheck > 0 && va < vcCheck * 0.1) {
      const ok = await confirmar(
        `REVISA LOS CEROS\n\nValor actual: $${va.toLocaleString("es-CO")}\nCosto de compra: $${vcCheck.toLocaleString("es-CO")}\n\nEsto implica una pérdida del ${fmtPctEs((100 - (va / vcCheck) * 100), 0)}. Si el activo vale MÁS de lo que costó, probablemente faltan ceros en el Valor Actual (tip: usa el shortcut "11700m" = $11.700.000.000).\n\n¿Guardar así de todas formas?`
      );
      if (!ok) return;
    }
    const ingresoCalc = tasa > 0 ? Math.round((va * tasa / 100) / 12) : 0;
    const updated = {
      n: String(form.nombre || "").trim(),
      nombre: String(form.nombre || "").trim(),
      name: String(form.nombre || "").trim(),
      ub: String(form.ubicacion || "").trim(),
      ubicacion: String(form.ubicacion || "").trim(),
      tp: form.tipo || "Other",
      owner: form.owner || "",
      tipo: form.tipo || "Other",
      va,
      vc: Math.abs(parseFloat(form.vc)) || 0,
      costoFiscal: String(form.costoFiscal ?? "").trim() !== "" && Number.isFinite(parseFloat(form.costoFiscal)) ? Math.abs(parseFloat(form.costoFiscal)) : undefined,
      moneda: form.moneda || "COP",
      tasa,
      // Origen de la renta: manual (el usuario escribió el %) | derivada (arriendo×12÷valor). Desde el 28-nov-2026 las dos son brutas: los gastos conectados se restan siempre.
      // Un activo viejo sin indicador que se guarda sin tocar el % queda confirmado como bruta.
      rentaOrigen: tasa > 0 ? (form.rentaOrigen || "derivada") : undefined,
      valorizacionPct: form.valorizacionPct !== "" && form.valorizacionPct != null ? parseFloat(form.valorizacionPct) || 0 : undefined,
      fiscalCode: fiscalCodeParaTipo(form.tipo, form.fiscalCode, (owners || []).find((o) => o.id === form.owner)),
      revisarFiscal: undefined,
      pctTerreno: form.pctTerreno !== "" && form.pctTerreno != null ? Math.max(0, Math.min(100, parseFloat(form.pctTerreno))) : undefined,
      rentasDistintas: form._rentasDistintas ? true : undefined,
      venceAnio: TIPOS_CON_PLAZO.includes(form.tipo) && form.plazo === "si" && parseInt(form.venceAnio, 10) > 0 ? parseInt(form.venceAnio, 10) : undefined,
      aportesPlan: planParaGuardar(form).aportesPlan,
      venceMes: TIPOS_CON_PLAZO.includes(form.tipo) && form.plazo === "si" && parseInt(form.venceAnio, 10) > 0 ? Math.max(1, Math.min(12, parseInt(form.venceMes, 10) || 12)) : undefined,
      // 29-dic-2026: venta estimada (lib/futuro10.js → vencimientosPatrimonio). Cada escenario la puede cambiar.
      ...ventaParaGuardar(form),
    };
    // 9-dic-2026 (Codex, PR 205): la plata que le metes este año (con su mes) queda en inv.aportes, como hacía «Le metí más plata».
    {
      const previo = editId ? (items.find((i) => i.id === editId) || {}) : {};
      const con = aplicarAportesDelAnio({ ...previo, ...updated }, form.aportesPlan, { yaIncluido: !editId });
      updated.aportes = con.aportes; updated.va = con.va; updated.vc = con.vc;
    }
    // Store income directly on investment so coaches can read it
    let idActivo = editId;
    if (editId) {
      onUpdate(items.map((i) => {
        if (i.id !== editId) return i;
        return { ...i, ...updated };
      }));
    } else {
      updated.id = "i_" + Date.now();
      idActivo = updated.id;
      updated.ig = [];
      updated.gs = [];
      onUpdate([...items, updated]);
    }
    // 21-oct-2026 — El ingreso del activo nace aquí (Santiago: "uno al
    // ingresar algo en patrimonio debe el sistema preguntar si genera o no
    // ingreso, para que fluya bien"). Un solo origen: Patrimonio dice qué es,
    // cuánto vale, cuánto paga y cuándo; Ingresos lo refleja.
    if (form.genera === "si" && form.unidades && onSyncUnidades) {
      // Varias unidades: cada fila es un ingreso ligado al activo (reemplaza las rentas ligadas).
      const esPart = false;
      onSyncUnidades(idActivo, (form.unidades || []).filter((u) => (parseFloat(u.valor) || 0) > 0).map((u, k) => {
        const d = Math.max(1, Math.min(12, parseInt(u.desde) || 1)), h = Math.max(d, Math.min(12, parseInt(u.hasta) || 12));
        return { id: u.id, variable: !!u.variable, nombre: String(u.nombre || "").trim() || `Unidad ${k + 1}`, activoId: idActivo, desdePatrimonio: true, unidad: true, owner: form.owner || "", moneda: u.moneda || "COP", sim: true, tipo: "fijo",
          ...(() => { const c = form.ingresoClasificacion ? clasificacionIngreso(form.tipo, form.ingresoClasificacion) : { categoria: "Arriendo", fiscalCode: esPart ? "DIV_ART49_GRAVADOS" : "NOL_ARRIENDO_INMUEBLE" }; return { categoria: c.categoria, fiscalCode: c.fiscalCode, clasificacion: c.clasificacion }; })(), mensual: Math.round(parseFloat(u.valor) || 0), frecuencia: "mensual", mesPago: 1,
          desdeMes: d, hastaMes: h, vigenciaModo: d === 1 && h === 12 ? undefined : "limitada",
          // Codex (PR 202): con varias unidades, cada renta conserva su año salvo que lo cambies aquí.
          ...(form._desdeAnioTocado ? inicioParaGuardar(form) : {}), ...(form._finTocado ? finParaGuardar(form) : {}) };
      }), editId ? form._unidadesClaves : null);
    } else if (onSyncIngreso) {
      if (form.genera === "si") {
        const esInmueble = ["Real Estate", "Local Comercial", "Bodega"].includes(form.tipo);
        const esParticipacion = form.tipo === "Acciones" || form.tipo === "Fondo de Inversión";
        const recibe = form.modo === "tasa" ? Math.max(0, Math.min(100, parteRecibe(form.recibePct))) : 100;
        const vigencia = form.vigencia || "todo";
        const montosT = vigencia === "tramos" ? montosDeTramos(form) : null;
        const ultimoMes = montosT ? [...montosT].reverse().find((x) => x > 0) || 0 : 0;
        const mensual = montosT ? ultimoMes : form.modo === "tasa" ? Math.round(va * tasa / 100 / 12 * recibe / 100) : Math.round(parseFloat(form.renta) || 0);
        const desde = vigencia === "meses" ? Math.max(1, Math.min(12, parseInt(form.desdeMes) || 1)) : 1;
        const hasta = vigencia === "meses" ? Math.max(desde, Math.min(12, parseInt(form.hastaMes) || 12)) : 12;
        const nombre = form.ingresoNombre || `${esInmueble ? "Renta" : esParticipacion ? "Dividendos" : "Rendimiento"} — ${updated.n || "activo"}`;
        if (mensual > 0) onSyncIngreso(idActivo, {
          nombre, activoId: idActivo, desdePatrimonio: true, owner: form.owner || "", moneda: form.modo === "tasa" ? (form.moneda || "COP") : (form.rentaMoneda || "COP") /* 6-dic-2026: por tasa, la renta sale del valor del activo y va en su moneda */, sim: true, tipo: "fijo", _absorber: form._absorber || [],
          // 14-dic-2026: si el usuario escogió cómo se clasifica, manda eso; si no, lo de siempre según el tipo.
          ...(() => { const c = clasificacionIngreso(form.tipo, form.ingresoClasificacion); return { categoria: c.categoria, fiscalCode: c.fiscalCode, clasificacion: c.clasificacion }; })(),
          mensual, capital: form.modo === "tasa" ? va : undefined, tasa: form.modo === "tasa" ? tasa : undefined, tasaModo: form.modo === "tasa" ? "anual" : undefined, recibePct: form.modo === "tasa" ? recibe : undefined,
          frecuencia: montosT ? "variable" : vigencia === "anual" ? "anual" : "mensual", mesPago: vigencia === "anual" ? Math.max(1, Math.min(12, parseInt(form.mesPago) || 12)) : 1,
          desdeMes: montosT ? (montosT.findIndex((x) => x > 0) + 1 || 1) : desde, hastaMes: montosT ? (montosT.some((x) => x > 0) ? 12 - [...montosT].reverse().findIndex((x) => x > 0) : 12) : hasta,
          vigenciaModo: vigencia === "meses" ? "limitada" : undefined, montosMensuales: montosT || undefined,
          ...inicioParaGuardar(form),
          ...finParaGuardar(form),
        });
        else onSyncIngreso(idActivo, (form._absorber || []).length ? { _soloAbsorber: true, _absorber: form._absorber } : null);
      } else {
        onSyncIngreso(idActivo, null);
      }
    }
    if (onSyncGastos) onSyncGastos(idActivo, planParaGuardar(form, { ...updated, id: idActivo }).gastos);
    if (onSyncIngresosPlan) onSyncIngresosPlan(idActivo, planParaGuardar(form, { ...updated, id: idActivo }).ingresos);
    setShowForm(false);
    setEditId(null);
    setForm({ nombre: "", ubicacion: "", tipo: "Real Estate", fiscalCode: "INV_INMUEBLE_HABITACIONAL", pctTerreno: "", va: "", vc: "", tasa: "", valorizacionPct: "", owner: "", moneda: "COP" });
  };

  // Set de IDs de inversiones sin propietario asignado, para badges en rows.
  const inversionesSinOwnerIds = new Set((inversiones || []).filter(i => !i.owner || i.owner === "").map(i => i.id));

  return (
    <div>
      <PageHeader
        label="Inversiones"
        title="Portafolio"
        subtitle={`${activos.length}${activos.length !== items.length ? ` de ${items.length}` : ""} activo${activos.length !== 1 ? "s" : ""} · Valor total: ${fm(totalValor)}`}
        rightSlot={<>
          {onImport && <button onClick={onImport}
            title="Cargar activos desde una tabla de Excel"
            style={{ background: "rgba(59,130,246,0.12)", color: "#3b82f6", border: "1px solid rgba(59,130,246,0.25)", padding: "10px 18px", borderRadius: 999, cursor: "pointer", fontWeight: 700, fontSize: 13 }}>
            Subir Excel
          </button>}
          <button onClick={() => exportInversionesExcel(activos, owners, trm)}
            title="Descarga XLSX con activos + resumen por tipo + resumen por propietario fiscal"
            style={{ background: "transparent", color: "var(--fp-txt)", border: "1px solid rgba(var(--fp-ink),0.15)", padding: "10px 18px", borderRadius: 999, cursor: "pointer", fontWeight: 600, fontSize: 13 }}>
            Bajar Excel
          </button>
          <button onClick={() => exportPatrimonioPDF(activos, owners, trm)}
            title="Bajar PDF: valor, ganancia y concentración por tipo"
            style={{ background: "transparent", color: "var(--fp-txt)", border: "1px solid rgba(var(--fp-ink),0.15)", padding: "10px 18px", borderRadius: 999, cursor: "pointer", fontWeight: 600, fontSize: 13 }}>
            Bajar PDF
          </button>
          <button onClick={openAdd} style={{ background: T.green, color: "#000", border: "none", padding: "10px 22px", borderRadius: 999, cursor: "pointer", fontWeight: 700, fontSize: 13 }}>+ Agregar</button>
        </>}
      />

      {/* Banner contextual: inversiones sin propietario asignado.
          Sin owner las rentas/dividendos no se atribuyen a un contribuyente
          específico para el cálculo de Impuestos. */}
      {(() => {
        if (!user) return null;
        const sinOwner = (inversiones || []).filter(i => !i.owner || i.owner === "");
        if (sinOwner.length === 0) return null;
        return (
          <div style={{ marginBottom: 16, padding: "12px 14px", background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.25)", borderRadius: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <span style={{ fontSize: 14 }}></span>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#f59e0b", flex: 1 }}>
                {sinOwner.length} inversi{sinOwner.length !== 1 ? "ones" : "ón"} sin propietario asignado
              </div>
            </div>
            <div style={{ fontSize: 12, color: T.txt3, marginBottom: 10, lineHeight: 1.5 }}>
              Sin propietario, los rendimientos y dividendos no se atribuyen a un contribuyente para el cálculo de Impuestos.
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {sinOwner.slice(0, 6).map((inv, idx) => (
                <div key={"fw_" + idx} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", background: "rgba(var(--fp-hundir),0.2)", border: "1px solid " + T.border, borderRadius: 8 }}>
                  <span style={{ width: 6, height: 6, borderRadius: 3, background: "#ff5000", flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: T.txt, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {inv.n || "(sin nombre)"} <span style={{ color: T.txt3, fontWeight: 400, fontFamily: "monospace" }}>· valor {fm(getVA(inv, trm))}</span>
                    </div>
                    <div style={{ fontSize: 11, color: T.txt3, lineHeight: 1.4, marginTop: 2 }}>Asígnale un propietario para atribuir los rendimientos correctamente</div>
                  </div>
                  <button onClick={() => openEdit(inv)} style={{ padding: "5px 10px", background: T.bg3, border: "1px solid " + T.border, borderRadius: 6, color: "#00c805", cursor: "pointer", fontSize: 11, fontWeight: 600, flexShrink: 0 }}>
                    Editar →
                  </button>
                </div>
              ))}
              {sinOwner.length > 6 && (
                <div style={{ fontSize: 11, color: T.txt3, textAlign: "center", padding: "4px 0" }}>+ {sinOwner.length - 6} más</div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Banner explicando toggle sim (Commit 8.8) */}
      <SimToggleInfo total={items.length} activos={activos.length} moduloNombre="una inversión" />

      {/* 1-nov-2026 — Cifras de arriba en neutro (antes verde, azul y morado sin
          significado) y el mapa del patrimonio (treemap: área = valor, color =
          renta) en vez de la barra de composición. Skill infografia-finpathia. */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 170px), 1fr))", gap: 12, marginBottom: 16 }}>
        {[
          { l: "Patrimonio total", v: fm(totalValor), grande: true },
          { l: "Renta bruta al mes", v: rendimientoAnual > 0 ? fm(rendimientoAnual / 12) : "—" },
          { l: "Renta bruta al año", v: rendimientoAnual > 0 ? fm(rendimientoAnual) : "—" },
          { l: "Activos", v: activos.length },
        ].map((m) => (
          <div key={m.l} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: "18px 20px" }}>
            <div style={{ fontSize: 12, color: T.txt3 }}>{m.l}</div>
            <div style={{ fontSize: m.grande ? 26 : 22, fontWeight: 600, color: T.txt, marginTop: 4, fontVariantNumeric: "tabular-nums", letterSpacing: "-0.01em" }}>{m.v}</div>
          </div>
        ))}
      </div>

      {(() => {
        try {
          const met = calcularMetricas({ ingresos: user?.ingresos || [], gastos: user?.gas || {}, deudas: deudas || [], inv: activos, trm });
          return <MapaPatrimonio met={met} fm={fm} />;
        } catch { return null; }
      })()}

      {/* 31-oct-2026 — Cuánto rinde cada activo, contra la inflación. */}
      <RentabilidadActivos fm={fm} nombre={getName} onAbrir={openEdit}
        r={rentabilidadActivos(activos, { valor: (i) => getVA(i, trm), rentaAnual: rentaPorActivo, gastoAnual: gastoPorActivo, conIngreso, inflacion: inflacionGlobal(user?.inflacionPct) })} />
      <ConcentracionActivos fm={fm} activos={activos.map((i) => ({ id: i.id, nombre: getName(i), valor: getVA(i, trm) }))} />
      {(() => {
        const ds = deudasSinActivo(deudas, activos);
        if (ds.n === 0) return null;
        return (
          <div style={{ marginBottom: 12, padding: "10px 14px", borderRadius: 10, background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.25)", fontSize: 12, color: T.txt2, lineHeight: 1.5 }}>
            Tienes {ds.n} {ds.n === 1 ? "deuda" : "deudas"} por <strong style={{ fontFamily: "monospace" }}>{fm(ds.total)}</strong> que {ds.n === 1 ? "no está vinculada" : "no están vinculadas"} a ningún activo. No aparece en la columna Deuda de la tabla, pero sí cuenta en tu deuda total. Si corresponde a un activo, vincúlala desde Deudas.
          </div>
        );
      })()}
      {/* 31-oct-2026: buscar y filtrar por titular para encontrar un activo rápido */}
      {items.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 10 }}>
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar activo, ciudad o tipo…"
            style={{ flex: "1 1 220px", minWidth: 0, background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 10, color: T.txt, padding: "9px 12px", fontSize: 13, outline: "none" }} />
          {(owners || []).length > 1 && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {[{ id: "", name: "Todos" }, ...(owners || [])].map((o) => {
                const on = titularFiltro === o.id;
                return <button key={o.id || "todos"} type="button" onClick={() => setTitularFiltro(o.id)} style={{ padding: "7px 12px", borderRadius: 999, border: `1px solid ${on ? T.green : T.border}`, background: on ? "rgba(0,200,5,0.12)" : "transparent", color: on ? T.green : T.txt2, fontSize: 12, fontWeight: 600, cursor: "pointer" }}>{o.type === "juridica" ? "" : o.id ? "" : ""}{o.name}</button>;
              })}
            </div>
          )}
          {!filtrando && (
            <button type="button" onClick={() => { const todos = Object.values(cerrados).filter(Boolean).length > 0; setCerrados(todos ? {} : Object.fromEntries(CLASES.map((c) => [c.id, true]))); }}
              style={{ padding: "7px 12px", borderRadius: 999, border: `1px solid ${T.border}`, background: "transparent", color: T.txt2, fontSize: 12, cursor: "pointer" }}>
              {Object.values(cerrados).filter(Boolean).length > 0 ? "Abrir todo" : "Ver solo totales"}
            </button>
          )}
        </div>
      )}
      {/* Table */}
      <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }}>
        <div style={{ overflowX: "auto" }}>
          <table style={{ ...estiloTablaPortafolio(angosto), color: T.txt }}>
            <thead style={estiloSeccionPortafolio(angosto)}>
              <tr style={estiloFilaPortafolio(angosto)}>
                {columnasPortafolio(angosto).map((h) => (
                  <th key={h} style={{ padding: pad, textAlign: h === "Inversión" || h === "" ? "left" : "right", color: T.txt3, fontWeight: 600, fontSize: 11, borderBottom: `1px solid ${T.border}` }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody style={estiloSeccionPortafolio(angosto)}>
              {items.length === 0 ? (
                <tr style={estiloFilaPortafolio(angosto)}><td colSpan={7} style={estiloCeldaCompleta(angosto, { padding: 0 })}>
                    <div style={{padding:"40px 32px",textAlign:"center"}}>
                      <div style={{fontSize:40,marginBottom:12}}></div>
                      <h3 style={{fontSize:18,fontWeight:700,margin:"0 0 8px",color:"var(--fp-txt)"}}>Agrega tu patrimonio</h3>
                      <p style={{fontSize:13,color:"var(--fp-txt3)",maxWidth:420,margin:"0 auto 20px",lineHeight:1.6}}>Propiedades, fondos de inversión, CDTs, acciones, crypto, vehículos, cuentas de ahorro. Incluye el <strong style={{color:"var(--fp-txt2)"}}>valor actual</strong> de cada activo.</p>
                      <DosFormasCargar singular="activo" plural="activos" onManual={openAdd} onExcel={onImport||null} />
                      <div style={{background:"var(--fp-raised)",borderRadius:12,padding:"16px 20px",maxWidth:400,margin:"0 auto",textAlign:"left"}}>
                        <div style={{fontSize:12,fontWeight:700,color:"var(--fp-txt3)",marginBottom:8,letterSpacing:1}}>Así puede verse tu Excel (es solo un ejemplo)</div>
                        <table style={{width:"100%",fontSize:12,color:"var(--fp-txt2)"}}>
                          <thead><tr style={{borderBottom:"1px solid rgba(var(--fp-ink),0.06)"}}><th style={{padding:"4px 8px",textAlign:"left",color:"var(--fp-txt3)"}}>Activo</th><th style={{textAlign:"right",padding:"4px 8px",color:"var(--fp-txt3)"}}>Valor actual</th><th style={{padding:"4px 8px",color:"var(--fp-txt3)"}}>Tipo</th></tr></thead>
                          <tbody>
                            <tr><td style={{padding:"4px 8px"}}>Apto Bogotá</td><td style={{textAlign:"right",padding:"4px 8px"}}>$850,000,000</td><td style={{padding:"4px 8px"}}>Real Estate</td></tr>
                            <tr><td style={{padding:"4px 8px"}}>Fondo Bancolombia</td><td style={{textAlign:"right",padding:"4px 8px"}}>$120,000,000</td><td style={{padding:"4px 8px"}}>Fondo</td></tr>
                            <tr><td style={{padding:"4px 8px"}}>ETF VTI</td><td style={{textAlign:"right",padding:"4px 8px"}}>$45,000,000</td><td style={{padding:"4px 8px"}}>Acciones</td></tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </td></tr>
              ) : conEncabezados(itemsVisibles).map((inv) => {
                if (inv.__cat) return (
                  <tr key={inv.id} onClick={() => !filtrando && setCerrados((c) => ({ ...c, [inv.__clase]: !c[inv.__clase] }))} style={estiloFilaPortafolio(angosto, { background: T.bg2, cursor: filtrando ? "default" : "pointer" })} title={filtrando ? "" : cerrados[inv.__clase] ? "Ver los activos" : "Ocultar los activos"}>
                    <td colSpan={columnasPortafolio(angosto).length} style={estiloCeldaCompleta(angosto, { padding: angosto ? "10px 6px" : "10px 14px", borderTop: `1px solid ${T.border}`, borderBottom: `1px solid ${T.border}` })}>
                      <div style={estiloEncabezadoGrupo()}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: T.txt }}>
                          {!filtrando && <span style={{ color: T.txt3, marginRight: 6, display: "inline-block", width: 10 }}>{cerrados[inv.__clase] ? "▸" : "▾"}</span>}
                          {inv.__cat} <span style={{ color: T.txt3, fontWeight: 500 }}>· {inv.__n}</span>
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 700, color: T.txt }}>
                          {fm(inv.__sub)}
                          <span style={{ color: T.txt3, fontWeight: 500, marginLeft: 6 }}>{fmtPctEs(inv.__pct, 0)}</span>
                        </span>
                      </div>
                    </td>
                  </tr>
                );
                // La renta vinculada viene anualizada; calcMetrics trabaja en
                // mensual (multiplica por 12 para el cap rate), así que se divide.
                const m = calcMetrics(inv, deudas, trm, (rentaPorActivo[inv.id] || 0) / 12, (gastoPorActivo[inv.id] || 0) / 12);
                const name = getName(inv);
                const loc = getLoc(inv);
                const tipo = getType(inv);
                const va = getVA(inv, trm);
                return (
                  <tr key={inv.id} style={estiloFilaPortafolio(angosto, { borderBottom: `1px solid ${T.border}`, background: "transparent" })}>
                    <td style={{ padding: pad, wordBreak: angosto ? "break-word" : undefined, overflowWrap: angosto ? "anywhere" : undefined, minWidth: angosto ? 0 : undefined }}>
                      <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>
                        {inversionesSinOwnerIds.has(inv.id) && (
                          <span
                            onClick={() => openEdit(inv)}
                            title="Sin propietario asignado — los rendimientos no se atribuyen al cálculo de Impuestos"
                            style={{ fontSize: 13, cursor: "pointer", color: "#ff5000", flexShrink: 0 }}
                          ></span>
                        )}
                        <span>{name}</span>
                      </div>
                      {(() => {
                        const añoA = new Date().getFullYear();
                        const ap = (inv.aportes || []).filter((a) => Number(a.año) === añoA);
                        const tot = ap.reduce((t, a) => t + (Number(a.monto) || 0), 0);
                        if (!ap.length) return null;
                        return (
                          <button type="button" onClick={() => setAporteDe(inv.id)}
                            style={{ marginTop: 3, background: "rgba(59,130,246,0.12)", color: T.blue, border: "none", cursor: "pointer", fontSize: 11, fontWeight: 700,
                              padding: "2px 8px", borderRadius: 999, whiteSpace: "nowrap" }}>
                            {`Inversión adicional ${añoA}: ${inv.moneda === "USD" ? "US$" + Math.round(tot).toLocaleString("es-CO") : fm(tot)}`}
                          </button>
                        );
                      })()}
                      {inv.revisarFiscal && (
                        <div onClick={() => openEdit(inv)} style={{ fontSize: 11, fontWeight: 700, color: "#f59e0b", cursor: "pointer", marginBottom: 2 }}>Revisa: ¿qué tipo de inversión es? Elígelo para que tu renta quede bien calculada</div>
                      )}
                      <div style={{ fontSize: 12, color: T.txt3 }}>{[loc, tipo, (() => { const r = rentaBrutaPct(inv, getVA(inv, trm), rentaPorActivo[inv.id], conIngreso[inv.id]); return r > 0 ? "renta " + fmtTasaEs(Math.round(r * 10) / 10) + " anual" : ""; })(), inv.venceAnio ? `vence ${MES_CORTO[Number(inv.venceMes) || 12]} ${inv.venceAnio}` : "", textoVenta(inv), inv.capitalDisponible ? "lo que te queda de tus ventas" : ""].filter(Boolean).join(" • ")}</div>
                      {(()=>{
                        if(!inv.owner || inv.owner==="") return null;
                        if(inv.owner==="na") return <div style={{fontSize:11,color:"var(--fp-txt3)",marginTop:2}}>N/A</div>;
                        if(inv.owner==="own_1") return <div style={{fontSize:11,color:"var(--fp-txt3)",marginTop:2}}>Personal</div>;
                        const ow=(owners||[]).find(o=>o.id===inv.owner);
                        return ow ? <div style={{fontSize:11,color:"var(--fp-txt3)",marginTop:2}}>{ow.type==="juridica"?"":""} {ow.name}</div> : null;
                      })()}
                    </td>
                    {angosto ? (<>
                      <td style={{ padding: pad, textAlign: "right", whiteSpace: "nowrap", fontSize: 12 }}>
                        <div style={{ fontWeight: 700 }}>{fm(va)}</div>
                        <div style={{ fontSize: 11, fontWeight: 600, color: (va-getVC(inv, trm)) >= 0 ? T.green : T.red }}>{fm(va-getVC(inv, trm))}</div>
                      </td>
                      <td style={{ padding: pad, textAlign: "right", whiteSpace: "nowrap", fontSize: 12, color: m.debtTotal > 0 ? T.red : T.txt3 }}>{m.debtTotal>0?fm(m.debtTotal):"-"}</td>
                      <td style={{ padding: pad }}><div style={{display:"flex",flexDirection:"column",alignItems:"center",gap:4}}>
                      <button onClick={() => { if (!guardEdit(role)) return; onUpdate(items.map(x => x.id === inv.id ? {...x, sim: !(inv.sim!==false)} : x)); }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 14, padding: "2px 6px" }} title={inv.sim===false?"Mostrar en simulador":"Ocultar del simulador"}><Interruptor on={inv.sim!==false} /></button>
                      <MenuFila extra={onYaPaso && getType(inv) !== "Cash" ? [{ label: "Ya lo vendí", icono: "pagado", onClick: () => { if (!guardEdit(role)) return; setVentaDe(inv.id); } }] : []} onEditar={() => openEdit(inv)} onEliminar={() => { if (!guardEdit(role)) return; confirmar("¿Eliminar este activo?", { peligro: true, si: "Eliminar" }).then((ok) => { if (ok) onUpdate(items.filter((i) => i.id !== inv.id)); }); }} />
                    </div></td>
                    </>) : (<>
                      <td style={{ padding: "12px 14px", fontSize: 12, color: T.txt3 }}>{tipo}</td>
                      <td style={{ padding: "12px 14px", textAlign: "right", fontWeight: 700 }}>{fm(va)}</td>
                      <td style={{ padding: "12px 14px", textAlign: "right", fontWeight: 600, color: (va-getVC(inv, trm)) >= 0 ? T.green : T.red }}>{fm(va-getVC(inv, trm))}</td>
                      <td style={{ padding: "12px 14px", textAlign: "right", color: m.debtTotal > 0 ? T.red : T.txt3 }}>{m.debtTotal>0?fm(m.debtTotal):"-"}</td>
                      <td style={{ padding: "12px 14px", textAlign: "center" }}>
                        <button onClick={() => { if (!guardEdit(role)) return; onUpdate(items.map(x => x.id === inv.id ? {...x, sim: !(inv.sim!==false)} : x)); }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 14, padding: "2px 6px" }} title={inv.sim===false?"Mostrar en simulador":"Ocultar del simulador"}><Interruptor on={inv.sim!==false} /></button>
                      </td>
                      <td style={{ padding: "12px 14px", whiteSpace: "nowrap" }}><div style={{display:"flex",alignItems:"center",gap:4}}>
                        <MenuFila extra={onYaPaso && getType(inv) !== "Cash" ? [{ label: "Ya lo vendí", icono: "pagado", onClick: () => { if (!guardEdit(role)) return; setVentaDe(inv.id); } }] : []} onEditar={() => openEdit(inv)} onEliminar={() => { if (!guardEdit(role)) return; confirmar("¿Eliminar este activo?", { peligro: true, si: "Eliminar" }).then((ok) => { if (ok) onUpdate(items.filter((i) => i.id !== inv.id)); }); }} />
                      </div></td>
                    </>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {/* 26-jul-2026: los bloqueados van DEBAJO de la tabla, con su monto
            visible. Que se vea cuánto hay del otro lado del candado es
            deliberado: un candado que no deja ver qué protege no motiva, y
            además el usuario merece saber que sus totales incluyen algo que
            no está viendo en detalle. */}
        {hayLimite && (
          <BloqueadosPorPlan
            cantidad={bloqueados.length}
            monto={montoBloqueado}
            fmt={fm}
            T={T}
            onUpgrade={onUpgrade}
            que="activos"
          />
        )}
      </div>

      {/* Form Modal */}
      {showForm && (
        <div onClick={() => setShowForm(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12, width: "100%", maxWidth: 560, maxHeight: "90vh", overflowY: "auto", padding: 32 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{editId ? "Editar Activo" : "Agregar Activo"}</h3>
              <button onClick={() => setShowForm(false)} style={{ background: "none", border: "none", color: T.txt3, cursor: "pointer", fontSize: 18 }}>✕</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {editId ? <ConexionesDelActivo user={user} deudas={deudas} activoId={editId} onConectar={onConectar} onInicio={onInicio} /> : null}
              <div style={{ gridColumn: "1/-1" }}>
                <In l="Nombre" value={form.nombre} onChange={(v) => setForm((p) => ({ ...p, nombre: v }))} placeholder="Ej: Apartamento, Fondo, Acciones, Terreno" />
              </div>
              <In l="Ubicación" value={form.ubicacion} onChange={(v) => setForm((p) => ({ ...p, ubicacion: v }))} placeholder="Miami, FL" />
              <In l="Propietario fiscal (opcional)" value={form.owner} onChange={(v) => setForm((p) => ({ ...p, owner: v }))} options={[{v:"",l:"— Sin asignar (no calcula impuesto)"},{v:"own_1",l:"Personal"},{v:"na",l:"N/A — No aplica (exterior)"},...(owners||[]).filter(o=>o.id!=="own_1").map(o=>({v:o.id,l:(o.type==="juridica"?"":"")+o.name}))]} />
              <In l="Tipo" value={form.tipo} onChange={(v) => setForm((p) => ({ ...p, tipo: v, fiscalCode: fiscalCodeParaTipo(v, p.fiscalCode, (owners || []).find((o) => o.id === p.owner)) }))} options={["Real Estate", "Fondo de Inversión", "CDT", "Acciones", "Crypto", "Bodega", "Lote", "Vehículo", "Local Comercial", "Renta Fija", "Negocio", "Cash", "Otro"]} />
              {["Real Estate", "Bodega", "Lote", "Local Comercial"].includes(form.tipo) && (
                <details style={{ gridColumn: "1/-1", order: 99, background: "rgba(245,158,11,0.04)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: 10, padding: "10px 14px" }}>
                  {/* 22-nov-2026 (Santiago: "este formulario no es fácil de entender"): lo
                      fiscal (uso, depreciación, % terreno) va plegado al final. */}
                  <summary style={{ fontSize: 12, fontWeight: 700, color: "#f59e0b", cursor: "pointer", marginBottom: 4 }}>Datos para impuestos: cómo usas el inmueble y depreciación (opcional)</summary>
                  <select value={form.fiscalCode || "INV_INMUEBLE_HABITACIONAL"} onChange={(e) => setForm((p) => ({ ...p, fiscalCode: e.target.value }))}
                    style={{ width: "100%", background: T.bg3, border: "1px solid " + T.border, color: T.txt, padding: "10px 12px", borderRadius: 8, fontSize: 13, outline: "none", cursor: "pointer", marginBottom: 10 }}>
                    <option value="INV_INMUEBLE_HABITACIONAL">Habitacional — donde vivo (no se deprecia)</option>
                    <option value="INV_INMUEBLE_ARRENDADO">Arrendado — genera renta (deprecia construcción 2,22%/año Art. 137)</option>
                    <option value="INV_INMUEBLE_COMERCIAL_PROPIO">Uso propio comercial (deprecia construcción)</option>
                    <option value="INV_INMUEBLE_VACANTE">Vacante — sin uso productivo (no deprecia)</option>
                  </select>
                  <label style={{ fontSize: 11, fontWeight: 600, color: "var(--fp-txt2)", display: "block", marginBottom: 4 }}>% del valor que es terreno (no depreciable)</label>
                  <input type="number" min="0" max="100" value={form.pctTerreno ?? ""} onChange={(e) => setForm((p) => ({ ...p, pctTerreno: e.target.value }))} placeholder="Default: 30 (urbanos)"
                    style={{ width: "100%", background: T.bg3, border: "1px solid " + T.border, color: T.txt, padding: "8px 10px", borderRadius: 6, fontSize: 12, outline: "none" }} />
                  <div style={{ fontSize: 11, color: "var(--fp-txt3)", marginTop: 4, lineHeight: 1.5 }}>Solo la construcción se deprecia fiscalmente (Art. 131 ET). El terreno no. Típico urbano: 30%. Si es una finca o lote con poca construcción, puede ser 80%+.</div>
                </details>
              )}
              <In l="¿En qué moneda está el valor?" value={form.moneda || "COP"} onChange={(v) => setForm((p) => conTasaAlDia({ ...p, moneda: v }))} options={[{v:"COP",l:"COP (pesos)"},{v:"USD",l:"USD (se convierte a la TRM)"}]} />
              <In l="¿Cuánto vale hoy?" value={form.va} onChange={(v) => setForm((p) => conTasaAlDia({ ...p, va: v }))} type="number" placeholder="0" />
              <In l="¿Cuánto te costó?" value={form.vc} onChange={(v) => setForm((p) => ({ ...p, vc: v }))} type="number" placeholder="0" />
              {/* 6-dic-2026 (Santiago: "al poner un activo poder poner valor de compra, valor registrado en la declaración y posible valor de venta,
                  para estimar siempre la ganancia ocasional"). El costo fiscal (opcional) es el que usa el impuesto por vender; si no está, el de compra. */}
              <div>{/* 9-dic-2026 (Santiago: "sale cortado, ¿se usa lo que qué?"): la explicación no cabía en la casilla; va debajo. */}<In l="Costo fiscal: como está en tu declaración (opcional)" value={form.costoFiscal ?? ""} onChange={(v) => setForm((p) => ({ ...p, costoFiscal: v }))} type="number" placeholder="Opcional" /><div style={{fontSize:11,color:T.txt3,marginTop:-6,marginBottom:12,lineHeight:1.5}}>Si lo dejas vacío, para calcular el impuesto al vender se usa el valor de compra.</div></div>
              {/* ALERTA ANTI-TYPO (20-jul-2026, Santiago): Puerto Madero quedó
                  con valor $11.7M vs costo $4.5B → ganancia -$4.5B por ceros
                  faltantes. Si el valor actual es <10% del costo, avisamos. */}
              {(() => {
                const vaN = Math.abs(parseFloat(form.va)) || 0;
                const vcN = Math.abs(parseFloat(form.vc)) || 0;
                if (vaN > 0 && vcN > 0 && vaN < vcN * 0.1) {
                  const perdidaPct = ((1 - vaN / vcN) * 100).toFixed(0);
                  return (
                    <div style={{ gridColumn: "1/-1", background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.35)", borderRadius: 8, padding: "8px 12px", fontSize: 12, color: "#f59e0b", lineHeight: 1.5 }}>
                      <strong>Revisa los ceros:</strong> el valor actual (${vaN.toLocaleString("es-CO")}) es {perdidaPct}% menor que lo que costó (${vcN.toLocaleString("es-CO")}). Si es correcto, ignora este aviso — pero si el activo vale ${(vaN/1e6).toFixed(1)} millones y costó ${(vcN/1e9).toFixed(1)} mil millones, probablemente faltan ceros en el valor actual.
                    </div>
                  );
                }
                return null;
              })()}
              {/* 22-nov-2026 (Santiago: "los fondos, CDT… son por unos meses o unos años; que al
                  ponerlos uno pueda decir cuánto duran, para que los simuladores sepan en qué año
                  queda libre esa plata"). Opcional. Lo usa Mi futuro a 10 años. */}
              {TIPOS_CON_PLAZO.includes(form.tipo) && (
                <div style={{gridColumn:"1/-1",background:T.bg3,borderRadius:12,padding:"14px 16px"}}>
                  <div style={{fontSize:12,fontWeight:700,color:T.txt2,marginBottom:10}}>¿Esta inversión tiene fecha de vencimiento?</div>
                  <div style={{display:"flex",gap:8,marginBottom:form.plazo === "si" ? 10 : 0}}>
                    {[["no","No, es indefinida"],["si","Sí, vence"]].map(([v,l]) => <button key={v} type="button" onClick={() => setForm((p) => ({ ...p, plazo: v, venceAnio: v === "si" ? (p.venceAnio || String(new Date().getFullYear() + 1)) : p.venceAnio, venceMes: v === "si" ? (p.venceMes || "12") : p.venceMes }))} style={{flex:1,padding:"9px 10px",borderRadius:10,cursor:"pointer",fontSize:13,fontWeight:600,border:"1px solid "+((form.plazo||"no")===v?T.green:T.border),background:(form.plazo||"no")===v?"rgba(0,200,5,0.1)":"transparent",color:(form.plazo||"no")===v?T.green:T.txt2}}>{l}</button>)}
                  </div>
                  {form.plazo === "si" && (<>
                    <div style={{display:"flex",gap:8}}>
                      <div style={{flex:1}}><In l="Mes en que vence" value={form.venceMes || "12"} onChange={(v) => setForm((p) => ({ ...p, venceMes: v }))} options={["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"].map((l, k) => ({ v: String(k + 1), l }))} /></div>
                      <div style={{flex:1}}><In l="Año en que vence" value={form.venceAnio || ""} onChange={(v) => setForm((p) => ({ ...p, venceAnio: v }))} options={opcionesAnio(new Date().getFullYear(), 16, form.venceAnio).map((y) => ({ v: String(y), l: String(y) }))} /></div>
                    </div>
                    <div style={{fontSize:12,color:T.txt3,marginTop:-2}}>Ese mes se devuelve el capital y deja de generar rendimiento. En «Mi futuro a 10 años» aparece como capital disponible de ese año, para que decidas su destino.</div>
                  </>)}
                </div>
              )}
              {/* 29-dic-2026 (Santiago: «poder decir en patrimonio cuándo se estima la venta de un activo… y con esa plata pagar
                  deudas e invertir; los escenarios futuros sí deben poder cambiarlo»). Es lo que esperas hoy: cada escenario de
                  Próximos 10 años arranca con esta venta y la puede cambiar sin tocar Patrimonio. */}
              {!(TIPOS_CON_PLAZO.includes(form.tipo) && form.plazo === "si") && (
                <div style={{gridColumn:"1/-1",background:T.bg3,borderRadius:12,padding:"14px 16px"}}>
                  <div style={{fontSize:12,fontWeight:700,color:T.txt2,marginBottom:10}}>¿Piensas venderlo?</div>
                  <div style={{display:"flex",gap:8,marginBottom:form.vende === "si" ? 10 : 0}}>
                    {[["no","No por ahora"],["si","Sí, estimo venderlo"]].map(([v,l]) => <button key={v} type="button" onClick={() => setForm((p) => ({ ...p, vende: v, ventaAnio: v === "si" ? (p.ventaAnio || String(new Date().getFullYear() + 1)) : p.ventaAnio }))} style={{flex:1,padding:"9px 10px",borderRadius:10,cursor:"pointer",fontSize:13,fontWeight:600,border:"1px solid "+((form.vende||"no")===v?T.green:T.border),background:(form.vende||"no")===v?"rgba(0,200,5,0.1)":"transparent",color:(form.vende||"no")===v?T.green:T.txt2}}>{l}</button>)}
                  </div>
                  {form.vende === "si" && (<>
                    {/* Año y mes en un renglón; el precio en el suyo (con tres en fila, el rótulo largo del precio bajaba su casilla). */}
                    <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(0,1fr)",gap:8}}>
                      <In l="Año en que lo vendes" value={form.ventaAnio || ""} onChange={(v) => setForm((p) => ({ ...p, ventaAnio: v }))} options={opcionesAnio(new Date().getFullYear(), 11, form.ventaAnio).map((y) => ({ v: String(y), l: String(y) }))} />
                      <In l="Mes en que lo vendes" value={form.ventaMes || "1"} onChange={(v) => setForm((p) => ({ ...p, ventaMes: v }))} options={MESES_VENTA.map((l, k) => ({ v: String(k + 1), l }))} />
                    </div>
                    <In l="Precio estimado de venta" value={form.ventaPrecio ? Number(String(form.ventaPrecio).replace(/\D/g, "")).toLocaleString("es-CO") : ""} onChange={(v) => setForm((p) => ({ ...p, ventaPrecio: String(v).replace(/\D/g, "") }))} placeholder="Vacío: lo que valga ese año" />
                    {/* 1-ene-2027: un año que ya pasó se sigue mostrando como está escrito; solo la persona lo cambia. */}
                    {anioEscrito(form.ventaAnio) != null && anioEscrito(form.ventaAnio) < new Date().getFullYear() ? <div data-testid="venta-anio-pasado" style={{fontSize:12,color:"var(--fp-alerta)",marginTop:6,lineHeight:1.5}}>{`Tenías la venta para ${anioEscrito(form.ventaAnio)} y ese año ya pasó. Si todavía no lo vendiste, elige otro año. Si ya no piensas venderlo, marca «No por ahora».`}</div> : null}
                    <div style={{fontSize:12,color:T.txt3,marginTop:6,lineHeight:1.5}}>Es lo que esperas hoy. El <b>mes</b> lo usa tu plan de ese año (en «Año entrante»): desde ese mes se apagan su renta, sus gastos y su deuda. En <b>Próximos 10 años</b> la venta cuenta desde que empieza ese año: te llega la plata (menos la deuda conectada a este activo, que se paga con la venta) y decides si pagas deudas, compras, construyes o inviertes. En cada escenario puedes cambiar el año o quitar la venta sin tocar Patrimonio. El impuesto de la venta (ganancia ocasional) valídalo con tu contador.</div>
                  </>)}
                </div>
              )}
              <div id="inv-genera" style={{gridColumn:"1/-1",background:T.bg3,borderRadius:12,padding:"14px 16px",border:form._faltaGenera?`1px solid ${T.red}`:undefined}}>
                {/* 21-oct-2026 — Aquí nace el ingreso del activo (un solo origen).
                    Santiago: "activo Puerto Madero: cuánto vale, cuánto renta, y esa
                    renta si es todo el año o unos meses; también cuánto se valoriza". */}
                <div style={{fontSize:12,fontWeight:700,color:T.txt2,marginBottom:10}}>¿Este activo genera o generará ingresos (arriendo, dividendos, intereses)?</div>
                <div style={{display:"flex",gap:8,marginBottom:10}}>
                  {[["no","No"],["si","Sí"]].map(([v,l]) => <button key={v} type="button" onClick={() => setForm((p) => ({ ...p, genera: v, _faltaGenera: false }))} style={{flex:1,padding:"9px 12px",borderRadius:10,cursor:"pointer",fontSize:13,fontWeight:700,border:`1px solid ${form.genera===v?T.green:T.border}`,background:form.genera===v?"rgba(0,200,5,0.12)":"transparent",color:form.genera===v?T.green:T.txt2}}>{l}</button>)}
                </div>
                {/* 9-dic-2026 (Santiago: "¿genera un ingreso? se debe preguntar a cada activo que se registra"): ya no viene marcado en No; hay que responder. */}
                {form._faltaGenera && <div role="alert" style={{fontSize:12,color:T.red,marginBottom:10}}>Responde Sí o No para poder guardar.</div>}
                {/* 9-dic-2026 (Santiago: "¿dónde va el ingreso o renta?, ¿a partir de qué año?, ¿y hasta cuándo?"): con «No» no se veía que ahí está. */}
                {form.genera !== "si" && <div style={{fontSize:12,color:T.txt3,marginBottom:10,lineHeight:1.5}}>Si los ingresos empiezan más adelante (por ejemplo, en 2027), marca <b>Sí</b> e indica el monto, el año de inicio y el de finalización.</div>}
                {form.genera === "si" && (<>
                  {/* 14-dic-2026 (Santiago: «cada activo que genere un ingreso debería poder especificarse cómo se clasifica»;
                      «que al abrir la ficha uno pueda reclasificar con facilidad»). Arriba, a la vista apenas se dice que sí. */}
                  <div data-testid="inv-clasificacion">
                    <In l="¿Cómo se clasifica este ingreso?" value={form.ingresoClasificacion || ""} onChange={(v) => setForm((p) => ({ ...p, ingresoClasificacion: v }))}
                      options={[{ v: "", l: `${(CLASIFICACIONES.find((c) => c.v === clasificacionPorTipo(form.tipo).v) || {}).l || "Rendimiento"} (la que supone la app por el tipo)` }, ...CLASIFICACIONES.map((c) => ({ v: c.v, l: c.l }))]} />
                    <div style={{ fontSize: 11, color: T.txt3, marginTop: -6, marginBottom: 10, lineHeight: 1.5 }}>Define cómo se calcula el impuesto de este ingreso en toda la app. Por ejemplo, un fondeo de créditos paga intereses, no dividendos.</div>
                  </div>
                  {/* 22-nov-2026 (Santiago: "Puerto Madero tiene varias propiedades, unas rentan un valor,
                      otras otro, algunas solo unos meses; esa parte es compleja"). Un inmueble puede
                      tener varias unidades que rentan por separado: se cargan aquí mismo, cada una con
                      su valor y sus meses, y quedan como ingresos ligados al activo. */}
                  {/* 1-ene-2027 (Santiago, con captura: «no entiende uno estas preguntas… ¿una sola renta? ¿varias unidades? no se comprende eso»).
                      Los dos botones no tenían pregunta. Ahora la tienen, con sus palabras y un ejemplo. */}
                  {["Real Estate", "Bodega", "Lote", "Local Comercial"].includes(form.tipo) && <>
                  <div style={{fontSize:12,fontWeight:600,color:T.txt3,letterSpacing:"0.06em",marginBottom:6}}>¿Se arrienda completo o por partes?</div>
                  <div style={{display:"flex",gap:8,marginBottom:6}}>
                    {[[false,"Completo: una sola renta"],[true,"Por partes: varias rentas"]].map(([v,l]) => <button key={String(v)} type="button" onClick={() => setForm((p) => v ? ({ ...p, unidades: p.unidades || unidadesIniciales(p) }) : ({ ...p, unidades: null }))} style={{flex:1,padding:"8px 10px",borderRadius:10,cursor:"pointer",fontSize:12.5,fontWeight:600,border:`1px solid ${!!form.unidades === v ? T.green : T.border}`,background:!!form.unidades === v ? T.bg2 : "transparent",color:!!form.unidades === v ? T.green : T.txt}}>{l}</button>)}
                  </div>
                  <div data-testid="inv-completo-o-partes" style={{fontSize:12,color:T.txt3,lineHeight:1.5,marginBottom:10}}>Por partes: por ejemplo, una finca con tres casas o un edificio con varios apartamentos. Cada parte paga su renta y se escribe por separado.</div>
                  </>}
                  {form.unidades ? <UnidadesRenta form={form} setForm={setForm} trm={trm} gastosMes={editId ? (gastoPorActivo[editId] || 0) / 12 : 0} cuotasMes={(deudas || []).filter((d) => d && d.sim !== false && d.pagada !== true && editId && (d.la || d.link) === editId).reduce((t, d) => t + (Number(d.pg ?? d.pago) || 0) * (String(d.moneda || "COP").toUpperCase() === "USD" ? (trm || 0) : 1), 0)} /> : (<>
                  <div style={{fontSize:12,fontWeight:600,color:T.txt3,letterSpacing:"0.06em",marginBottom:6}}>¿Cómo lo recibes?</div>
                  <div style={{display:"flex",gap:8,marginBottom:10}}>
                    {[["fijo", ["Real Estate", "Bodega", "Lote", "Local Comercial"].includes(form.tipo) ? "Arriendo: $ al mes" : "Monto fijo: $ al mes"],["tasa","Rendimiento: % anual sobre el valor"]].map(([v,l]) => <button key={v} type="button" onClick={() => setForm((p) => ({ ...p, modo: v }))} style={{flex:1,padding:"8px 10px",borderRadius:10,cursor:"pointer",fontSize:12,fontWeight:600,border:`1px solid ${(form.modo||"fijo")===v?T.blue:T.border}`,background:(form.modo||"fijo")===v?"rgba(59,130,246,0.12)":"transparent",color:(form.modo||"fijo")===v?T.blue:T.txt2}}>{l}</button>)}
                  </div>
                  {(form.modo||"fijo") === "fijo" ? (
                    <><div style={{display:"grid",gridTemplateColumns:"2fr 1fr",gap:8}}><In l={["Real Estate", "Bodega", "Lote", "Local Comercial"].includes(form.tipo) ? "Valor del ingreso por renta al mes, sin deducciones" : "Valor del ingreso al mes, sin deducciones"} value={form.renta} onChange={(v) => setForm((p) => { const n = { ...p, renta: v, rentaOrigen: "derivada", tasaLegacy: false }; return { ...n, tasa: tasaDeForm(n) }; })} type="number" placeholder="Ej: 20.000.000" />
                      <In l="Moneda de la renta" value={form.rentaMoneda || "COP"} onChange={(v) => setForm((p) => conTasaAlDia({ ...p, rentaMoneda: v }))} options={[{v:"COP",l:"Pesos"},{v:"USD",l:"Dólares"}]} /></div>
                    {["Real Estate", "Bodega", "Lote", "Local Comercial"].includes(form.tipo) && <div style={{fontSize:11,color:T.txt3,marginTop:-4,marginBottom:10,lineHeight:1.5}}>Escribe el arriendo completo, antes de pagar la hipoteca y la administración. La hipoteca va en Deudas y la administración, el predial y el seguro en Gastos, ligados a este activo: el sistema los descuenta solo y abajo te muestra lo que te queda.</div>}
                    {(form.rentaMoneda || "COP") === "USD" && parseFloat(form.renta) > 0 && <div style={{fontSize:12,color:T.txt2,marginTop:-4,marginBottom:10}}>≈ ${Math.round((parseFloat(form.renta) || 0) * (trm || 0)).toLocaleString("es-CO")} pesos al mes (TRM ${Math.round(trm || 0).toLocaleString("es-CO")}). Si escribiste pesos, cambia la moneda a Pesos.</div>}
                    </>
                  ) : (
                    <div style={{display:"flex",gap:8}}>
                      <div style={{flex:1}}><In l="Tasa anual %" value={form.tasa} onChange={(v) => { const va=parseFloat(form.va)||0; const rec=Math.max(0,Math.min(100,parteRecibe(form.recibePct))); const newRenta=va>0&&v?Math.round(va*parseFloat(v)/100/12*rec/100):""; setForm((p) => ({ ...p, tasa: v, renta: String(newRenta), rentaOrigen: "manual", tasaLegacy: false })); }} type="number" placeholder="Ej: 21" /></div>
                      <div style={{flex:1}}><In l="Qué parte recibes (%)" value={form.recibePct ?? "100"} onChange={(v) => { const va=parseFloat(form.va)||0; const t=parseFloat(form.tasa)||0; const rec=Math.max(0,Math.min(100,parseFloat(v)||0)); setForm((p) => ({ ...p, recibePct: v, renta: va>0&&t>0?String(Math.round(va*t/100/12*rec/100)):p.renta })); }} type="number" placeholder="100" /></div>
                    </div>
                  )}
                  {(form.modo||"fijo") === "tasa" && parseFloat(form.va) > 0 && parseFloat(form.tasa) > 0 && (
                    <div style={{fontSize:12,color:T.green,marginTop:-4,marginBottom:10}}>≈ ${Math.round(parseFloat(form.va)*parseFloat(form.tasa)/100/12*(Math.max(0,Math.min(100,parteRecibe(form.recibePct)))/100)).toLocaleString("es-CO")} al mes{(parteRecibe(form.recibePct)) < 100 ? " · el resto se reinvierte" : ""}</div>
                  )}
                  <div style={{fontSize:12,fontWeight:600,color:T.txt3,letterSpacing:"0.06em",marginBottom:6}}>¿En qué meses lo recibes?</div>
                  <div style={{display:"flex",gap:8,marginBottom:10,flexWrap:"wrap"}}>
                    {[["todo","Todo el año"],["meses","Solo unos meses"],["tramos","Cambió durante el año"],["anual","Un pago al año"]].map(([v,l]) => <button key={v} type="button" onClick={() => setForm((p) => ({ ...p, vigencia: v, tramos: v === "tramos" && !(p.tramos && p.tramos.length) ? [{ desde: "1", hasta: "12", valor: (p.modo || "fijo") === "tasa" ? (p.va || "") : (p.renta || "") }] : p.tramos }))} style={{flex:1,minWidth:120,padding:"8px 10px",borderRadius:10,cursor:"pointer",fontSize:12,fontWeight:600,border:`1px solid ${(form.vigencia||"todo")===v?T.blue:T.border}`,background:(form.vigencia||"todo")===v?"rgba(59,130,246,0.12)":"transparent",color:(form.vigencia||"todo")===v?T.blue:T.txt2}}>{l}</button>)}
                  </div>
                  {(form.vigencia||"todo") === "meses" && <div style={{display:"flex",gap:8}}><div style={{flex:1}}><In l="Desde" value={form.desdeMes||"1"} onChange={(v) => setForm((p) => ({ ...p, desdeMes: v }))} options={[{v:1,l:"Enero"},{v:2,l:"Febrero"},{v:3,l:"Marzo"},{v:4,l:"Abril"},{v:5,l:"Mayo"},{v:6,l:"Junio"},{v:7,l:"Julio"},{v:8,l:"Agosto"},{v:9,l:"Septiembre"},{v:10,l:"Octubre"},{v:11,l:"Noviembre"},{v:12,l:"Diciembre"}].map((m) => ({ v: String(m.v), l: m.l }))} /></div><div style={{flex:1}}><In l="Hasta" value={form.hastaMes||"12"} onChange={(v) => setForm((p) => ({ ...p, hastaMes: v }))} options={[{v:1,l:"Enero"},{v:2,l:"Febrero"},{v:3,l:"Marzo"},{v:4,l:"Abril"},{v:5,l:"Mayo"},{v:6,l:"Junio"},{v:7,l:"Julio"},{v:8,l:"Agosto"},{v:9,l:"Septiembre"},{v:10,l:"Octubre"},{v:11,l:"Noviembre"},{v:12,l:"Diciembre"}].map((m) => ({ v: String(m.v), l: m.l }))} /></div></div>}
                  {(form.vigencia||"todo") === "tramos" && (() => {
                    const esTasa = (form.modo || "fijo") === "tasa";
                    const tr = form.tramos || [];
                    const setT = (i, k, v) => setForm((p) => ({ ...p, tramos: (p.tramos || []).map((t, j) => j === i ? { ...t, [k]: v } : t) }));
                    const montos = montosDeTramos(form);
                    const total = montos.reduce((a, b) => a + b, 0);
                    return <div style={{marginBottom:10}}>
                      <div style={{fontSize:12,color:T.txt2,lineHeight:1.5,marginBottom:8}}>Escribe cada periodo: de qué mes a qué mes y {esTasa ? "cuánto tenías invertido" : "cuánto te pagó al mes"}. Los meses que no pongas cuentan en cero.</div>
                      {tr.map((t, i) => <div key={i} style={{display:"flex",gap:6,alignItems:"flex-end",marginBottom:6,flexWrap:"wrap"}}>
                        <div style={{flex:"1 1 100px"}}><In l="Desde" value={t.desde} onChange={(v) => setT(i, "desde", v)} options={[{v:1,l:"Enero"},{v:2,l:"Febrero"},{v:3,l:"Marzo"},{v:4,l:"Abril"},{v:5,l:"Mayo"},{v:6,l:"Junio"},{v:7,l:"Julio"},{v:8,l:"Agosto"},{v:9,l:"Septiembre"},{v:10,l:"Octubre"},{v:11,l:"Noviembre"},{v:12,l:"Diciembre"}].map((m) => ({ v: String(m.v), l: m.l }))} /></div>
                        <div style={{flex:"1 1 100px"}}><In l="Hasta" value={t.hasta} onChange={(v) => setT(i, "hasta", v)} options={[{v:1,l:"Enero"},{v:2,l:"Febrero"},{v:3,l:"Marzo"},{v:4,l:"Abril"},{v:5,l:"Mayo"},{v:6,l:"Junio"},{v:7,l:"Julio"},{v:8,l:"Agosto"},{v:9,l:"Septiembre"},{v:10,l:"Octubre"},{v:11,l:"Noviembre"},{v:12,l:"Diciembre"}].map((m) => ({ v: String(m.v), l: m.l }))} /></div>
                        <div style={{flex:"2 1 150px"}}><In l={esTasa ? "Invertido ($)" : "Pago al mes ($)"} value={t.valor} onChange={(v) => setT(i, "valor", v)} type="number" placeholder={esTasa ? "Ej: 1.500.000.000" : "Ej: 20.000.000"} /></div>
                        {tr.length > 1 && <button type="button" onClick={() => setForm((p) => ({ ...p, tramos: (p.tramos || []).filter((_, j) => j !== i) }))} style={{background:"transparent",border:`1px solid ${T.border}`,color:T.txt3,borderRadius:8,padding:"8px 10px",cursor:"pointer",marginBottom:12}}>✕</button>}
                      </div>)}
                      <button type="button" onClick={() => setForm((p) => { const ult = (p.tramos || [])[(p.tramos || []).length - 1]; const d = ult ? Math.min(12, (parseInt(ult.hasta) || 12) + 1) : 1; return { ...p, tramos: [...(p.tramos || []), { desde: String(d), hasta: "12", valor: "" }] }; })} style={{background:"transparent",border:`1px dashed ${T.blue}`,color:T.blue,borderRadius:10,padding:"8px 12px",cursor:"pointer",fontSize:12,fontWeight:600,marginBottom:8}}>+ Agregar otro periodo</button>
                      {esTasa && !(parseFloat(form.tasa) > 0) && <div style={{fontSize:12,color:T.txt2}}>Escribe arriba la tasa anual para calcular la renta de cada periodo.</div>}
                      <div style={{display:"grid",gridTemplateColumns:"repeat(6,1fr)",gap:4,fontSize:11,color:T.txt3,marginTop:4}}>
                        {["Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"].map((m, i) => <div key={m} style={{background:T.bg2,borderRadius:6,padding:"4px 6px",textAlign:"center"}}>{m}<br/><span style={{color:montos[i]>0?T.green:T.txt3,fontWeight:700}}>{montos[i] > 0 ? "$" + Math.round(montos[i]).toLocaleString("es-CO") : "—"}</span></div>)}
                      </div>
                      <div style={{fontSize:12,color:T.green,marginTop:6,fontWeight:600}}>Total del año: ${total.toLocaleString("es-CO")}</div>
                    </div>;
                  })()}
                  {(form.vigencia||"todo") === "anual" && <In l="En qué mes" value={form.mesPago||"12"} onChange={(v) => setForm((p) => ({ ...p, mesPago: v }))} options={[{v:1,l:"Enero"},{v:2,l:"Febrero"},{v:3,l:"Marzo"},{v:4,l:"Abril"},{v:5,l:"Mayo"},{v:6,l:"Junio"},{v:7,l:"Julio"},{v:8,l:"Agosto"},{v:9,l:"Septiembre"},{v:10,l:"Octubre"},{v:11,l:"Noviembre"},{v:12,l:"Diciembre"}].map((m) => ({ v: String(m.v), l: m.l }))} />}
                  <In l="¿Cómo quieres llamar este ingreso? (opcional)" value={form.ingresoNombre||""} onChange={(v) => setForm((p) => ({ ...p, ingresoNombre: v }))} placeholder={`Renta — ${form.nombre || "activo"}`} />
                  <div style={{fontSize:11,color:T.txt3,marginTop:-6,marginBottom:8,lineHeight:1.5}}>Al guardar, este ingreso queda creado y vinculado al activo; en Ingresos aparece como "viene de Patrimonio" y se edita aquí.</div>
                  {(() => {
                    // 22-nov-2026 (Santiago: "me sale por otro lado asociado un ingreso de
                    // 20.000.000 que realmente es el mismo de 13.000.000; ¿cómo los pongo a
                    // hablar?"). Si el activo ya tiene otra renta en Ingresos, se dice que se
                    // están sumando y se elige con un toque cuál vale.
                    const otros = (user?.ingresos || []).filter((x) => x && x.activoId === editId && !x.desdePatrimonio && !x.desdePlan && x.sim !== false && !(form._absorber || []).includes(x.id));
                    if (!editId || !otros.length) return null;
                    const fm = (v) => "$" + Math.round(Number(v) || 0).toLocaleString("es-CO");
                    // Varias unidades (3 casas en una finca, 20 apartamentos en un edificio):
                    // un solo activo con varias rentas. Se listan con su total, sin preguntar.
                    if (form._rentasDistintas) {
                      const aquiD = parseFloat(form.renta) || 0;
                      return <div style={{fontSize:12.5,color:T.txt,lineHeight:1.6,margin:"4px 0 10px",background:T.bg2,borderRadius:10,padding:"10px 12px"}}>
                        <div style={{fontWeight:700,color:T.txt2,marginBottom:4}}>Rentas de este activo ({otros.length + (aquiD > 0 ? 1 : 0)})</div>
                        {aquiD > 0 && <div style={{display:"flex",justifyContent:"space-between"}}><span>{form.ingresoNombre || `Renta — ${form.nombre || "activo"}`} <span style={{color:T.txt3}}>(de aquí)</span></span><span>{fm(aquiD)}</span></div>}
                        {otros.map((x) => <div key={x.id} style={{display:"flex",justifyContent:"space-between"}}><span>{x.nombre} <span style={{color:T.txt3}}>(en Ingresos)</span></span><span>{fm(montoPromedioMensual(x))}</span></div>)}
                        <div style={{display:"flex",justifyContent:"space-between",borderTop:`1px solid ${T.border}`,marginTop:4,paddingTop:4,fontWeight:700}}><span>Total al mes</span><span>{fm(aquiD + otros.reduce((t, x) => t + montoPromedioMensual(x), 0))}</span></div>
                        <div style={{fontSize:11,color:T.txt3,marginTop:4}}>Para agregar otra unidad (casa, apartamento), créala en Ingresos y elige este activo en «Activo que genera este ingreso».</div>
                        <button type="button" onClick={() => setForm((p) => ({ ...p, _rentasDistintas: false }))} style={{marginTop:6,padding:"5px 10px",borderRadius:8,border:`1px solid ${T.border}`,background:"transparent",color:T.txt2,cursor:"pointer",fontSize:12}}>No, alguna está repetida</button>
                      </div>;
                    }
                    const aqui = parseFloat(form.renta) || 0;
                    const sumaOtros = otros.reduce((t, x) => t + montoPromedioMensual(x), 0);
                    const absorber = (extra) => setForm((p) => ({ ...p, ...extra, _absorber: [...new Set([...(p._absorber || []), ...otros.map((x) => x.id)])] }));
                    const uno = otros.length === 1 ? otros[0] : null;
                    return <div style={{fontSize:12.5,color:T.txt,lineHeight:1.55,margin:"4px 0 10px",background:"rgba(245,158,11,0.08)",border:"1px solid rgba(245,158,11,0.35)",borderRadius:10,padding:"10px 12px"}}>
                      {aqui > 0
                        ? <>Ojo: este activo tiene <b>dos rentas {ingresoPrincipalDe(editId) ? "y se están sumando" : "y al guardar se sumarían"}</b>: la de aquí ({fm(aqui)}) y en Ingresos {otros.map((x) => `«${x.nombre}» (${fm(montoPromedioMensual(x))})`).join(", ")}. En total {fm(aqui + sumaOtros)} al mes. ¿Es la misma renta?</>
                        : <>Este activo ya tiene renta en Ingresos: {otros.map((x) => `«${x.nombre}» (${fm(montoPromedioMensual(x))} al mes)`).join(", ")}. ¿La manejas desde aquí?</>}
                      <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:8}}>
                        {uno && <button type="button" onClick={() => absorber({ genera: "si", modo: "fijo", vigencia: "todo", renta: String(Math.round(Number(uno.mensual) || 0)), rentaMoneda: uno.moneda || "COP", ingresoNombre: uno.nombre || "" })} style={{padding:"7px 12px",borderRadius:8,border:`1px solid ${T.green}`,background:T.bg2,color:T.green,cursor:"pointer",fontSize:12.5,fontWeight:600}}>{aqui > 0 ? `Es la misma: dejar ${fm(uno.mensual)}` : `Sí, manejar ${fm(uno.mensual)} desde aquí`}</button>}
                        {aqui > 0 && <button type="button" onClick={() => absorber({})} style={{padding:"7px 12px",borderRadius:8,border:`1px solid ${T.border}`,background:"transparent",color:T.txt,cursor:"pointer",fontSize:12.5}}>{`Es la misma: dejar ${fm(aqui)}`}</button>}
                        <button type="button" onClick={() => setForm((p) => ({ ...p, _rentasDistintas: true }))} style={{padding:"7px 12px",borderRadius:8,border:`1px solid ${T.border}`,background:"transparent",color:T.txt2,cursor:"pointer",fontSize:12.5}}>Son rentas distintas (varias casas o apartamentos)</button>
                      </div>
                      <div style={{fontSize:11,color:T.txt3,marginTop:6}}>Al guardar, la que no elijas se borra de Ingresos. Nada cambia hasta que guardes.</div>
                    </div>;
                  })()}
                  {(() => {
                    // Lo que te queda: renta − gastos ligados − cuota de la deuda del activo.
                    if (!editId) return null;
                    const fx = (m) => (String(m || "COP").toUpperCase() === "USD" ? (trm || 0) : 1);
                    const otrosOk = (user?.ingresos || []).filter((x) => x && x.activoId === editId && !x.desdePatrimonio && !x.desdePlan && x.sim !== false && !(form._absorber || []).includes(x.id));
                    const renta = (parseFloat(form.renta) || 0) * fx(form.modo === "tasa" ? form.moneda : form.rentaMoneda) + otrosOk.reduce((t, x) => t + montoPromedioMensual(x) * fx(x.moneda), 0);
                    if (!(renta > 0)) return null;
                    const gastos = (gastoPorActivo[editId] || 0) / 12;
                    const cuotas = (deudas || []).filter((d) => d && d.sim !== false && d.pagada !== true && (d.la || d.link) === editId).reduce((t, d) => t + (Number(d.pg ?? d.pago) || 0) * fx(d.moneda), 0);
                    const queda = renta - gastos - cuotas;
                    const fm = (v) => "$" + Math.round(v).toLocaleString("es-CO");
                    const fila = (l, v, c) => <div style={{display:"flex",justifyContent:"space-between",gap:8}}><span style={{color:T.txt2}}>{l}</span><span style={{color:c||T.txt,fontVariantNumeric:"tabular-nums"}}>{v}</span></div>;
                    return <div style={{fontSize:12.5,lineHeight:1.7,margin:"2px 0 10px",background:T.bg2,borderRadius:10,padding:"10px 12px"}}>
                      <div style={{fontSize:12,fontWeight:700,color:T.txt2,marginBottom:4}}>Lo que te queda de este activo al mes</div>
                      {fila("Renta", fm(renta))}
                      {fila("− Gastos ligados (administración, predial, seguro…)", gastos > 0 ? "−" + fm(gastos) : "sin gastos ligados", gastos > 0 ? undefined : T.txt3)}
                      {fila("− Cuota de la deuda de este activo (hipoteca)", cuotas > 0 ? "−" + fm(cuotas) : "sin deuda ligada", cuotas > 0 ? undefined : T.txt3)}
                      <div style={{borderTop:`1px solid ${T.border}`,marginTop:4,paddingTop:4}}>{fila(<b>Te queda</b>, <b>{fm(queda)}</b>, queda >= 0 ? T.green : T.red)}</div>
                    </div>;
                  })()}
                </>)}
                  {/* 9-dic-2026 (Santiago: "si uno agrega algo que tiene renta también debería poder poner desde qué año empieza a rentar"). La renta ligada lleva desdeAnio: hoy no cuenta y Mi futuro la pone desde ese año. */}
                  <div style={{marginTop:4,marginBottom:10}}><FechaInicio que="renta" desdeAnio={form.desdeAnio} tokens={T} onChange={(patch) => setForm((p) => ({ ...p, ...patch, _desdeAnioTocado: true }))} /></div>
                  {/* 9-dic-2026 (Santiago: "la ficha de cada inversión debería dejar decir empieza tal año, termina tal año o no termina"). */}
                  <div style={{marginBottom:10}}><FechaFin que="ingreso" finAnio={form.finAnio} finMes={form.finMes} tokens={T} onChange={(patch) => setForm((p) => ({ ...p, ...patch, _finTocado: true }))} /></div>
                </>)}
                <div style={{marginTop:8}}>
                  <In l="¿Cuánto sube el valor de este activo al año? (%)" value={form.valorizacionPct} onChange={(v) => setForm((p) => ({ ...p, valorizacionPct: v }))} type="number" placeholder="Ej: 5" />
                  <div style={{fontSize:11,color:T.txt3,marginTop:-6,lineHeight:1.5}}>Es lo que crece y se queda invertido: no te llega a la cuenta. Lo que sí te llega va arriba, en «Tasa anual» y «Qué parte recibes».</div>
                  {(() => { const sube = parseFloat(form.valorizacionPct) || 0, llega = form.genera === "si" && form.modo === "tasa" ? (parseFloat(form.tasa) || 0) * Math.max(0, Math.min(100, parteRecibe(form.recibePct))) / 100 : 0, f1 = (x) => (Math.round(x * 10) / 10).toLocaleString("es-CO");
                    return sube > 0 || llega > 0 ? <div id="inv-rinde-total" style={{fontSize:12,color:T.txt,marginTop:4,lineHeight:1.5}}>Así queda: en total rinde <b>{f1(sube + llega)} %</b> al año: {f1(llega)} % lo recibes como ingreso y {f1(sube)} % es valorización.{sube > 0 && llega > 0 ? " Si en realidad rinde menos en total, baja uno de los dos: no pongas el mismo rendimiento en ambos." : ""}</div> : null; })()}
                </div>
                {/* 14-sep-2026 (Santiago: "poner en una sola casilla todos los
                    gastos que tiene esa propiedad es poco práctico").
                    Tenía razón, y los datos lo confirman: de 187 activos
                    cargados, UNO solo usaba este campo. Nadie puede meter
                    predial, administración, seguros y mantenimiento en una
                    casilla y después acordarse de qué se compone el número, ni
                    actualizar uno sin recalcular a mano los otros.
                    Los gastos ahora se cargan uno por uno en su sección y se
                    vinculan al activo. Acá solo se muestra el resultado. */}
                <div style={{ marginTop: 10, padding: "11px 13px", borderRadius: 10,
                      background: T.bg3, border: "1px solid " + T.border }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: T.txt3,
                        letterSpacing: 0.3, marginBottom: 6 }}>
                    Gastos de este activo
                  </div>
                  {(() => {
                    const anual = (typeof gastoPorActivo !== "undefined" && editId)
                      ? (gastoPorActivo[editId] || 0) : 0;
                    // El valor viejo del campo único se sigue mostrando si
                    // existe: es dato real del usuario y borrarlo de la vista
                    // sin avisar sería peor que la duplicación que corregimos.
                    const legacy = Number(form.gastosMes) || 0;
                    if (!anual && !legacy) {
                      return (
                        <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.55 }}>
                          Sin gastos vinculados. Agrégalos abajo, en «Plan de este activo», o en{" "}
                          <strong style={{ color: T.txt2 }}>Gastos</strong> eligiendo este activo: predial,
                          administración, seguros y mantenimiento, cada uno por separado.
                        </div>
                      );
                    }
                    return (
                      <div style={{ fontSize: 12, color: T.txt2, lineHeight: 1.6 }}>
                        {anual > 0 && (
                          <div>
                            Vinculados a este activo:{" "}
                            <strong style={{ color: T.txt }}>
                              ${Math.round(anual / 12).toLocaleString("es-CO")}/mes
                            </strong>{" "}
                            <span style={{ color: T.txt3 }}>
                              (${Math.round(anual).toLocaleString("es-CO")} al año)
                            </span>
                          </div>
                        )}
                        {legacy > 0 && (
                          <div style={{ marginTop: 5, fontSize: 12, color: "#f59e0b" }}>
                            Además hay ${legacy.toLocaleString("es-CO")}/mes cargados en el
                            campo antiguo. Conviene pasarlos a Gastos como registros
                            separados para saber de qué se componen.
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <PlanDelActivo form={form} setForm={setForm} />
              </div>
              {false && <div style={{ gridColumn: "1/-1", background: T.blue + "10", borderRadius: 10, padding: 12 }}>
                <div style={{ fontSize: 12, color: T.blue }}>Si este activo genera renta mensual (arriendo, dividendos, rendimientos), ponla en el módulo de <strong>Ingresos</strong>. Aquí solo va el valor del activo.</div>
              </div>}
            </div>
            <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", marginTop: 20 }}>
              <button onClick={() => setShowForm(false)} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.txt2, padding: "10px 20px", borderRadius: 10, cursor: "pointer", fontWeight: 600 }}>Cancelar</button>
              <button onClick={handleSave} style={{ background: T.green, color: "#000", border: "none", padding: "10px 24px", borderRadius: 10, cursor: "pointer", fontWeight: 700 }}>{editId ? "Guardar" : "Agregar"}</button>
            </div>
          </div>
        </div>
      )}
    
    {/* 1-ene-2027 (Santiago: «cada cosa tiene dos estados: pendiente y ya pasó»). Lo que ya pasó este año, con «Deshacer». */}
    {(() => {
      const añoYP = getMesActual().año, hechos = yaPasoDelAnio(user, añoYP).filter((h) => h.tipo === "venta");
      if (!hechos.length) return null;
      return (
        <div data-testid="ya-paso" style={{ background: T.bg2, borderRadius: 12, border: `1px solid ${T.border}`, padding: "14px 18px", marginTop: 16, marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: T.txt, marginBottom: 6 }}>Ya pasó en {añoYP}</div>
          {hechos.map((h) => (
            <div key={h.id} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", padding: "8px 0", borderTop: `1px solid ${T.border}` }}>
              <div style={{ minWidth: 0, flex: "1 1 260px" }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: T.txt }}>{(MESES_FLUJO[h.mes - 1]?.l || "")}: vendiste {h.nombre}</div>
                <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.5 }}>
                  {h.disponible > 0.5 ? `Te quedaron ${fm(Math.round(h.disponible))} de capital disponible.` : "No quedó capital disponible."}
                  {(h.deudasPagadas || []).length ? ` Quedó pagada: ${h.deudasPagadas.map((d) => d.nombre).join(", ")}.` : ""}
                </div>
              </div>
              <button type="button" onClick={async () => {
                if (!guardEdit(role)) return;
                const puede = sePuedeDeshacer(user, h);
                if (!puede.ok) { avisar(puede.motivo); return; }
                const ok = await confirmar(`¿Deshacer la venta de ${h.nombre}?\n\nVuelve a tu Patrimonio, con su renta, sus gastos y su deuda como estaban. La plata sale de «Capital disponible».`, { si: "Deshacer la venta" });
                if (!ok) return;
                const r = deshacerVenta(user, h.id);
                if (r && onYaPaso) onYaPaso(r.cambios);
              }} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.txt2, borderRadius: 8, padding: "8px 14px", fontSize: 13, cursor: "pointer" }}>Deshacer</button>
            </div>
          ))}
        </div>
      );
    })()}
    <Disclaimer variante="general" idioma="es" T={T} compacto />
  {ventaDe && onYaPaso ? <YaLoVendiModal user={user} activoId={ventaDe} fm={fm} T={T} onCerrar={() => setVentaDe(null)}
      onConfirmar={(v) => { const r = confirmarVenta(user, v); if (r) onYaPaso(r.cambios); setVentaDe(null); }} /> : null}
  {aporteDe && (() => {
        const iv = items.find((x) => x.id === aporteDe);
        if (!iv) return null;
        return <AporteInversionModal inv={iv} fm={fm} T={T} onCerrar={() => setAporteDe(null)}
          onGuardar={(nueva, seguir) => { onUpdate(items.map((x) => (x.id === iv.id ? nueva : x))); if (!seguir) setAporteDe(null); }} />;
      })()}
    </div>
  );
}
