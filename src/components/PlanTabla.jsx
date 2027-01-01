// FINPATHIA · Mi futuro a 10 años · Tu plan en una pantalla.
// 26-nov-2026 (Santiago: "muevo como un ecualizador y todo se adapta"; "lo bueno de este modelo es que todo es muy
// visible y no tiene uno que pasar diligenciando datos"; "que ya sea la sección donde se arman los escenarios futuros").
// Una tabla con todo lo cargado, año por año. Se toca un año para vender, cambiar lo que paga o invertirle más dinero;
// la plata de una venta llega al capital disponible de ese año y ahí se reparte. No tiene cuentas propias: lee
// proyectarFuturo10 y cuentaPorAnio, y escribe el mismo `cfg` del escenario (decisiones, nuevas, reinversiones,
// pagarDeudas, gastosTerminan, ingresosTerminan, rentasAnio). Los pasos de antes siguen como «detalle».
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { mapaConexiones, cuentaDeActivo } from "../lib/conexiones.js";
import { trmUsable } from "../lib/trm.js";
import { montoPromedioMensual } from "../lib/flowHelpers.js";
import { tx, miles } from "../lib/region.js";
import { TARIFA_GO } from "../lib/normaGananciaOcasional.js";
import { esSimple, sumarAporte, nuevasQueEmpiezanDespues, ponerEnNueva, mismaInversion, nuevasRepetidas, unirNuevas, dejarDistintas, estaCompleta } from "../lib/unaInversion.js";
import { conVencimientos, vencimientosPatrimonio, finalesDeDatos, claveIngreso, claveGasto, supuestosF10, nombreSup, retornoNominalPreset, leerPropiedadRaiz, indexacionDe, anioCal, primerAnioEsHoy, conHoyDeEscenarios, patrimonioFinalHoy, inflacionDe } from "../lib/futuro10.js";

const C = { bg: "var(--fp-card)", bg2: "var(--fp-raised)", bd: "rgba(var(--fp-ink),0.1)", bd2: "rgba(var(--fp-ink),0.2)", tx: "var(--fp-txt)", tx2: "var(--fp-txt2)", gn: "#00c805", rd: "#ff5000", am: "#f59e0b" };
const plata = (v) => (v < -0.5 ? "−" : "") + "$" + miles(Math.abs(Math.round(v)));
const dec0 = (c) => Object.fromEntries(Object.entries((c && c.decisiones) || {}).filter(([, d]) => d && d.accion && d.accion !== "continua"));
const BIENES = new Set(["inmueble", "vivienda", "vehiculo"]);
const leer = (s) => Number(String(s == null ? "" : s).replace(/\D/g, "")) || 0;
const conPuntos = (s) => { const d = String(s == null ? "" : s).replace(/\D/g, ""); return d ? miles(Number(d)) : ""; };
const pct = (v) => (v === "" || v == null ? undefined : parseFloat(String(v).replace(",", ".")));
const GRID = { display: "grid", gridTemplateColumns: "var(--f10-cols, 250px repeat(10, minmax(0, 1fr)))", gap: 6, alignItems: "center" };
const inp = { boxSizing: "border-box", background: C.bg, color: C.tx, border: `1px solid ${C.bd2}`, borderRadius: 8, padding: "0 10px", height: 40, fontSize: 13, fontVariantNumeric: "tabular-nums" };
const btn1 = { background: C.gn, color: "#000", border: `1px solid ${C.gn}`, borderRadius: 8, padding: "0 18px", minHeight: 44, fontSize: 14, fontWeight: 600, cursor: "pointer" };
const btn2 = { background: "transparent", color: C.tx, border: `1px solid ${C.bd2}`, borderRadius: 8, padding: "0 14px", minHeight: 44, fontSize: 13, cursor: "pointer" };
const lnk = { background: "transparent", border: "none", color: C.tx2, textDecoration: "underline", cursor: "pointer", fontSize: 13, padding: "8px 4px" };
const tarjeta = { background: C.bg2, border: `1px solid ${C.bd}`, borderRadius: 12, padding: "18px 20px" };
const FORM0 = { tipo: "nueva", nombre: "", esOtra: false, preset: "rfLargo", rend: "", recibe: "100", monto: "", montoT: false, activo: "", deuda: "", rentaNueva: "", retiro: "", rinde: "", ligaA: "", ligaI: "", invMonto: "", invRenta: "", invDesde: "", invHasta: "", prTipo: "simple", prValor: "", prCuota: "30", prLote: "", prM2: "", prCostoM2: "", prPlazo: "2", prMeses: "12", prValE: "20", prValA: "", prFinal: "usa", prVendeEn: "0", prRenta: "", prRepite: "no", prDestino: "reinvierte" };
const presetsLista = () => { const P = supuestosF10().presets; return ["rfCorto", "rfLargo", "fincaRaiz", "sp500"].filter((k) => P[k]).map((k) => [k, nombreSup(P[k])]).concat([["custom", tx("Otra: yo escribo cuánto rinde", "Other: I enter the return")]]); };
const prTipos = () => [["simple", tx("Comprar una propiedad ya hecha", "Buy a finished property")], ["planos", tx("Compra en planos", "Off-plan purchase")], ["lote", tx("Lote y construcción", "Lot and build")], ["asociativo", tx("Proyecto asociativo", "Joint development")], ["rentar", tx("Construir para rentar (locales, bodegas)", "Build to rent (shops, warehouses)")]];

/** Junta, fila por fila, lo que el motor da cada año: una fila por cosa, con su valor al mes en cada año. */
export function filasDelPlan(r) {
  const F = (r.filas || []).slice(1), N = F.length;
  // Cada fila se reconoce por su llave (no por su nombre: dos ingresos pueden llamarse igual).
  const junta = (lista) => { const m = new Map(); F.forEach((f, j) => (lista(f) || []).forEach((x) => { if (!m.has(x.id)) m.set(x.id, { id: x.id, key: x.key || null, nombre: x.nombre, v: Array(N).fill(0), val: Array(N).fill(0), cr: Array(N).fill(0), co: Array(N).fill(0), ent: Array.from({ length: N }, () => []) }); const o = m.get(x.id); if (x.entradas && x.entradas.length) o.ent[j] = x.entradas; if (x.dato) { o.dato = x.dato; o.hoyMes = x.hoyMes; } o.v[j] += (x.m || 0) / 12; o.co[j] += (x.costo || 0) / 12; if (x.activoId) o.activoId = x.activoId; if (x.clase) o.clase = x.clase; if (x.valor != null) { o.val[j] = x.valor; o.cr[j] = x.crece || 0; } if (x.crecPct != null && o.crecPct == null) o.crecPct = x.crecPct; if (x.crecOrigen && !o.crecOrigen) o.crecOrigen = x.crecOrigen; })); return [...m.values()]; };
  // 26-nov-2026 (Santiago: "solo agarró cesantías; ¿dónde quedó salario Sosa, salario Ana, honorarios?"). Los ingresos que marcaste como
  // «siguen llegando aunque dejes de trabajar» el motor los lleva con las rentas (rentasSueltas). Aquí van todos juntos en «Ingresos»:
  // los de trabajo y los que no vienen de una inversión. 9-dic-2026: las rentas de los activos también van en «Ingresos» (rentasB).
  const ing = junta((f) => (f.ingresosLab || []).map((x) => ({ id: "ing_" + (x.key || x.nombre), key: x.key, nombre: x.nombre, m: x.anual }))
    .concat((f.rentasSueltas || []).map((x) => ({ id: x.id, key: String(x.id).startsWith("ing_") ? String(x.id).slice(4) : null, nombre: x.nombre, m: x.renta, activoId: x.activoId || null, dato: x.dato || null, hoyMes: x.hoyMes }))));
  const act = junta((f) => (f.porActivo || []).map((x) => ({ id: x.id, nombre: x.nombre, clase: x.clase, m: x.renta, costo: x.costoNeteado || 0, valor: x.valor, crece: x.crece, crecPct: x.crecPct, crecOrigen: x.crecOrigen, entradas: x.entradas })));
  const gas = junta((f) => (f.gastosItems || []).filter((g) => !g.seFue).map((x) => ({ id: "gas_" + (x.key || x.nombre), key: x.key, nombre: x.nombre, m: x.anual }))
    .concat((f.gastosFut || []).map((x) => ({ id: "gfut_" + (x.idx != null ? x.idx : x.nombre) + "_" + x.nombre, nombre: x.nombre, m: x.anual, dato: x.dato || null, hoyMes: x.hoyMes }))));
  const deu = junta((f) => (f.cuotasItems || []).map((x) => ({ id: "deu_" + x.nombre, nombre: x.nombre, m: x.anual })));
  // 6-dic-2026 (Santiago: "en deudas solo muestra las que tienen cuota mensual; esta deuda contraentrega no está; es cuota cero pero se
  // debe pagar"). Una deuda con saldo y sin cuota también va en la tabla, para poder tocar el año en que se paga.
  (r.deudas || []).forEach((d) => { if (d && (d.saldo || 0) > 0.5 && (d.unica || !((d.cuotaMes || 0) > 0.5)) && !deu.some((x) => x.nombre === d.nombre)) deu.push({ id: "deu_" + d.nombre, nombre: d.nombre, sinCuota: true, v: Array(N).fill(0), val: Array(N).fill(0), cr: Array(N).fill(0), ent: Array.from({ length: N }, () => []) }); });
  (r.activos || []).forEach((a) => { if (!act.some((x) => x.id === a.id)) act.push({ id: a.id, nombre: a.nombre, v: Array(N).fill(0), val: Array(N).fill(0), cr: Array(N).fill(0), ent: Array.from({ length: N }, () => []) }); });
  // 28-nov-2026 (Santiago: "veo la Volvo encendida en Patrimonio y aquí no la muestra… si la tengo encendida debería verla"). Lo que el
  // escenario vende este mismo año salía del cálculo y también de la tabla: no se veía ni se podía deshacer. Ahora conserva su renglón.
  (r.vendidos || []).forEach((a) => { if (a && a.id && !act.some((x) => x.id === a.id)) act.push({ id: a.id, nombre: a.nombre, vendidaHoy: true, clase: a.clase, pagaba: (Number(a.rentaAnual) || 0) > 0.5, valorVenta: Number(a.valor) || 0, v: Array(N).fill(0), val: Array(N).fill(0), cr: Array(N).fill(0), ent: Array.from({ length: N }, () => []) }); });
  const hoy = (r.activos || []).map((a) => a.id);
  const orden = (x) => { const i = hoy.indexOf(x.id); return i >= 0 ? i : String(x.id).startsWith("nueva_") ? 100 + Number(String(x.id).slice(6)) : String(x.id).startsWith("c_") ? 900 : 500; };
  act.sort((a, b) => orden(a) - orden(b));
  // 9-dic-2026 (Santiago: "la renta sería un ingreso… los gastos se van para gastos"). La renta de un activo se muestra bruta en Ingresos
  // y los gastos conectados que el motor descuenta dentro de ella van en Gastos, con el nombre del activo. El flujo de caja no cambia.
  const coT = Array.from({ length: N }, (_, j) => act.reduce((t0, x) => t0 + ((x.co && x.co[j]) || 0), 0));
  const gasAct = act.filter((x) => x.co && x.co.some((v) => v > 0.5)).map((x) => ({ id: "gact_" + x.id, nombre: tx(`Gastos conectados — ${x.nombre}`, `Linked expenses — ${x.nombre}`), v: x.co.slice(), val: Array(N).fill(0), cr: Array(N).fill(0), ent: Array.from({ length: N }, () => []), deActivo: x.id }));
  return { N, ing, act, gas, deu, gasAct, entra: F.map((f, j) => f.ingresos / 12 + coT[j]), sale: F.map((f, j) => f.gastos / 12 + coT[j]), imp: F.map((f) => (f.impuesto || 0) / 12), queda: F.map((f) => f.cf / 12), falta: F.map((f) => f.faltaSinCubrir || 0), pat: F.map((f) => f.patrimonio), deuda: F.map((f) => f.deuda || 0), activos: F.map((f) => f.activos || 0), deflFin: F.map((f) => f.deflactor || 1), defl: F.map((f) => f.deflactorFlujo || 1) };
}

/** 10-dic-2026 (Santiago: "en 2029 no me da para vivir y no es claro identificar por qué"; "me dice que genero −32 MM al mes").
 *  Compara el flujo de caja del año j con el del año anterior, partida por partida (al año, con los precios de cada año):
 *  qué ingreso dejó de entrar o bajó, qué gasto, cuota o impuesto empezó o subió. `efecto` es lo que esa partida le suma (+) o
 *  le resta (−) al flujo. Las partidas pequeñas (inflación y ajustes) van juntas en «resto». */
export function porQueCambiaFlujo(M, j, defl = () => 1) {
  if (!M || !(j >= 1) || j >= M.N) return null;
  // `defl(k)`: en «pesos de hoy», cada año se lleva a pesos de hoy ANTES de comparar (Codex, PR 210).
  const anual = (v, k) => ((v && v[k]) || 0) * 12 / (defl(k) || 1);
  const partidas = [];
  const pon = (grupo, nombre, v, signo) => { const a = anual(v, j - 1), b = anual(v, j); if (Math.abs(b - a) > 0.5) partidas.push({ grupo, nombre, antes: a, ahora: b, efecto: signo * (b - a) }); };
  (M.ing || []).forEach((x) => pon("ingreso", x.nombre, x.v, 1));
  (M.act || []).forEach((x) => { const v = (x.v || []).map((q, k) => q + ((x.co && x.co[k]) || 0)); if (v.some((q) => q > 0.5)) pon("ingreso", tx(`Renta — ${x.nombre}`, `Income — ${x.nombre}`), v, 1); });
  (M.gas || []).forEach((x) => pon("gasto", x.nombre, x.v, -1));
  (M.gasAct || []).forEach((x) => pon("gasto", x.nombre, x.v, -1));
  (M.deu || []).forEach((x) => pon("deuda", x.nombre, x.v, -1));
  pon("impuesto", tx("Impuestos (estimado)", "Taxes (estimate)"), M.imp, -1);
  const antes = anual(M.queda, j - 1), ahora = anual(M.queda, j), cambio = ahora - antes;
  partidas.sort((a, b) => Math.abs(b.efecto) - Math.abs(a.efecto));
  const umbral = Math.max(1, Math.abs(cambio) * 0.03);
  const grandes = partidas.filter((q) => Math.abs(q.efecto) >= umbral).slice(0, 8);
  const explicado = grandes.reduce((t0, q) => t0 + q.efecto, 0);
  return { antes, ahora, cambio, partidas: grandes, resto: cambio - explicado };
}

/** La propiedad raíz del formulario, en lo que entiende el motor (plata en pesos de hoy). */
export function armarPropiedadRaiz(f, anio, fac = 1) {
  const pr = { tipo: f.prTipo, plazo: Number(f.prPlazo) || 0, valEntregaPct: pct(f.prValE) || 0, rentaMensual: f.prFinal === "usa" ? 0 : leer(f.prRenta) / fac, final: f.prTipo === "asociativo" || f.prFinal === "vende" ? "vende" : "queda", vendeEn: Number(f.prVendeEn) || 0, repite: f.prRepite === "si", destino: f.prDestino, ventaModo: "pct" };
  if (pct(f.prValA) !== undefined) pr.valAnualPct = pct(f.prValA);
  if (f.prTipo === "planos") { pr.valor = leer(f.prValor) / fac; pr.cuotaPct = pct(f.prCuota) || 0; }
  else if (f.prTipo === "asociativo") { pr.valor = leer(f.prValor) / fac; pr.meses = Number(f.prMeses) || 12; }
  else { pr.lote = leer(f.prLote) / fac; pr.m2 = leer(f.prM2); pr.costoM2 = leer(f.prCostoM2) / fac; }
  return { nombre: String(f.nombre || "").trim(), preset: "fincaRaiz", anio, fuente: "venta", pr };
}

// 6-dic-2026 (Santiago: "una pensión de 24 MM me sale en 35 MM"; "seamos claros con esa información"). La tabla se puede ver con los
// precios de cada año (lo que de verdad llega ese año) o en pesos de hoy (÷ la inflación acumulada, para compararlo con lo que vives hoy).
const DefCtx = createContext(null);
function Celda({ j, ...p }) {
  const dv = useContext(DefCtx), d = dv && j != null ? dv[j] || 1 : 1;
  return d === 1 ? <CeldaV {...p} /> : <CeldaV {...p} v={(p.v || 0) / d} vale={(p.vale || 0) / d} monto={(p.monto || 0) / d} />;
}
function CeldaV({ v, sel, caja, fuerte, res, alto = 40, tag, tagColor = C.gn, onClick, aria, vale = 0, monto = 0, valeTxt }) {
  const hay = Math.abs(v) > 0.5, soloVale = !hay && vale > 0.5 && !tag, st = { height: monto > 0.5 ? "auto" : alto, minHeight: alto, boxSizing: "border-box", borderRadius: 6, fontSize: 11, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", lineHeight: 1.25, width: "100%", padding: 0, fontFamily: "inherit", fontVariantNumeric: "tabular-nums", fontWeight: fuerte || res ? 600 : 400,
    color: res ? (v >= 0 ? C.gn : C.rd) : hay ? C.tx : C.tx2, background: res ? (v >= 0 ? "rgba(0,200,5,0.12)" : "rgba(255,80,0,0.14)") : sel ? "rgba(var(--fp-ink),0.07)" : caja ? "rgba(var(--fp-ink),0.03)" : "transparent",
    border: `1px solid ${res ? (v >= 0 ? "rgba(0,200,5,0.45)" : "rgba(255,80,0,0.6)") : tag ? tagColor : caja ? C.bd : "transparent"}`, cursor: onClick ? "pointer" : "default" };
  const dentro = soloVale ? <><span style={{ fontSize: 10, color: C.tx2 }}>{valeTxt || tx("Al terminar el año", "At year end")}</span><span style={{ color: C.tx2 }}>{plata(vale)}</span></>
    : monto > 0.5 ? <><span style={{ fontSize: 10, fontWeight: 700, color: tagColor }}>{tag}</span><span style={{ color: tagColor, fontWeight: 600 }}>{plata(monto)}</span><span style={{ fontSize: 10, color: C.tx2, marginTop: 2 }}>{hay ? tx("Te paga al mes", "Pays you monthly") : vale > 0.5 ? (valeTxt || tx("Al terminar el año", "At year end")) : tx("No te paga", "No income")}</span>{hay || vale > 0.5 ? <span style={hay ? undefined : { color: C.tx2 }}>{plata(hay ? v : vale)}</span> : null}</>
    : <>{tag ? <span style={{ fontSize: 10, fontWeight: 700, color: tagColor }}>{tag}</span> : null}<span style={!hay && vale > 0.5 ? { color: C.tx2 } : undefined}>{hay ? plata(v) : vale > 0.5 ? plata(vale) : "—"}</span></>;
  return onClick ? <button type="button" onClick={onClick} aria-label={aria} style={st}>{dentro}</button> : <div style={st}>{dentro}</div>;
}
function Fila({ nombre, sub, celdas, hijo, fuerte, grande, linea, pill }) {
  return <div style={{ ...GRID, ...(linea ? { borderTop: `1px solid ${C.bd2}`, paddingTop: 8, marginTop: 4 } : {}) }}>
    <div style={{ paddingLeft: hijo ? 14 : 0, paddingRight: 8, fontSize: grande ? 16 : 14, fontWeight: fuerte ? 600 : 400, color: C.tx, ...(pill ? { borderLeft: `3px solid ${C.am}`, background: "rgba(245,158,11,0.08)", borderRadius: 6, paddingTop: 6, paddingBottom: 6 } : {}) }}>
      <div>{nombre}{pill ? <span style={{ fontSize: 11, fontWeight: 700, color: "#000", background: C.am, borderRadius: 999, padding: "2px 8px", marginLeft: 6 }}>{pill}</span> : null}</div>
      {sub ? <div style={{ fontSize: 12, color: C.tx2, fontWeight: 400, lineHeight: 1.4 }}>{sub}</div> : null}
    </div>{celdas}</div>;
}
function Bloque({ abierto, alternar, nombre, sub, totales, children }) {
  return <>
    <div style={{ ...GRID, borderTop: `1px solid ${C.bd}`, paddingTop: 4 }}>
      <button type="button" onClick={alternar} aria-expanded={!!abierto} style={{ background: "none", border: "none", color: C.tx, textAlign: "left", padding: 0, minHeight: 44, cursor: "pointer", display: "flex", flexDirection: "column", justifyContent: "center", gap: 2 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{abierto ? "▾ " : "▸ "}{nombre}</span><span style={{ fontSize: 12, color: C.tx2 }}>{sub}</span></button>
      {totales}</div>
    {abierto ? children : null}</>;
}
const Op = ({ letra, titulo, txt, children }) => <div style={{ flex: "1 1 250px", minWidth: 0, border: `1px solid ${C.bd2}`, borderRadius: 10, padding: 14, display: "flex", flexDirection: "column", gap: 8, background: C.bg }}>
  <div style={{ fontSize: 14, fontWeight: 600, color: C.tx }}>{letra} · {titulo}</div><div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5, flex: 1 }}>{txt}</div>{children}</div>;
const Campo = ({ etiqueta, children }) => <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, color: C.tx2 }}>{etiqueta}{children}</label>;
const Sel = ({ value, on, ops, id }) => <select id={id} value={value} onChange={(e) => on(e.target.value)} style={inp}>{ops.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>;
const Txt = ({ value, on, ph, w = 150, plataIn, id }) => <input id={id} type="text" inputMode={plataIn ? "numeric" : "decimal"} value={value} placeholder={ph} onChange={(e) => on(plataIn ? conPuntos(e.target.value) : e.target.value)} style={{ ...inp, width: w, textAlign: plataIn ? "right" : "left" }} />;

export default function PlanTabla({ user = {}, cfg = {}, setCfg, r, cuenta = [], demo = false, onVerPasos, onDatos, onIrPatrimonio, onIrDeudas, cfgLimpio, imp = null, anioInicial = 1, cuentaAbierta = false, todoAbierto = false, enHoyInicial = false }) {
  const M = useMemo(() => filasDelPlan(r), [r]);
  const N = M.N, anio1 = anioCal(1), AN = useMemo(() => Array.from({ length: N }, (_, j) => anio1 + j), [N, anio1]); // anio1: el año base del escenario (si cambia, cambian los rótulos)
  const [sel, setSel] = useState(Math.max(0, (Number(anioInicial) || 1) - 1));
  const [abre, setAbre] = useState({ ing: undefined, inv: true, rei: true, bie: true, gas: undefined, deu: undefined, val: true }); // gas sin decidir: se abre solo si hay gastos que vienen // deu sin decidir: se abre solo si hay una deuda sin cuota ni año de pago
  const [act, setAct] = useState(null); // { id, j }: la inversión y el año que se están cambiando
  const [f, setF] = useState(FORM0);
  const [aviso, setAviso] = useState(null); // { ok, txt }
  const up = (cambio) => setF((p) => ({ ...p, ...cambio }));
  // 26-nov-2026 (Santiago: "estoy en el cel"; en su captura la tabla mostraba un solo año con las cifras cortadas). En pantallas
  // angostas la tabla muestra un año a la vez: el nombre y la cifra del año elegido. Los años se cambian con los botones de arriba.
  const [movil, setMovil] = useState(false);
  useEffect(() => { const mq = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(max-width: 760px)") : null; if (!mq) return undefined;
    const ver = () => setMovil(mq.matches); ver(); mq.addEventListener?.("change", ver); return () => mq.removeEventListener?.("change", ver); }, []);
  const soloSel = (lista) => (movil ? lista.filter((_, j) => j === sel) : lista);
  const cajaTabla = movil ? { "--f10-cols": "minmax(0, 1fr) 132px", display: "flex", flexDirection: "column", gap: 6 } : { minWidth: 1320, display: "flex", flexDirection: "column", gap: 6 };
  // 26-nov-2026 (Santiago: "uno debería poder en cualquier momento o sección actualizar la ficha de cada inversión"; District salía
  // en dos renglones porque su ingreso estaba suelto). Desde la tabla se liga un ingreso a su inversión. Esto sí cambia los datos.
  const [fic, setFic] = useState(null); // { tipo: "ing" | "inv", id }
  const [hecho, setHecho] = useState("");
  // 6-dic-2026 (Santiago: "le di vender a Casa Orlando y me lleva abajo a un formulario grande"). Vender o retirar ya no salta al
  // paso 2: la venta queda marcada en su renglón, con una nota de cuánto llega a tu capital de ese año. Se reparte cuando quieras.
  const [notaVenta, setNotaVenta] = useState(null);
  // 6-dic-2026 (Santiago: "la tabla de qué hacer con la plata en el año es un despelote… complicada, difícil de navegar"). El paso 2 se
  // lee en orden: 1) tu plata del año en dos cifras, 2) escoges con cuál trabajas (la que ya tienes o lo que te sobra cada mes) y solo
  // se ve esa, 3) lo que pasa al año siguiente. La cuenta completa queda a un toque («Ver la cuenta completa»).
  const [vista2, setVista2] = useState(todoAbierto ? "ambas" : null);
  // 6-dic-2026 (Santiago: "¿por qué no veo en gastos las pensiones y la universidad de mis hijos? ¿dónde se crean esos gastos futuros?").
  // En la tabla no había dónde crear lo que viene. Ahora, arriba de los bloques: «+ Un gasto que viene» y «+ Un ingreso que viene».
  const [lqv, setLqv] = useState(null);
  const [lqvErr, setLqvErr] = useState("");
  const [enHoy, setEnHoy] = useState(!!enHoyInicial);
  // 6-dic-2026 (Santiago: "agregué gastos e ingresos proyectados y no se ven en la tabla"): estaban, pero con el bloque cerrado. Si hay
  // gastos que vienen, el bloque Gastos se abre solo; al agregar uno, se abre su bloque.
  const hayIngFut = ((cfg.futuros || {}).ingresos || []).some((x) => x && Number(x.mensual) > 0);
  const hayGastoFut = ((cfg.futuros || {}).gastos || []).some((x) => x && Number(x.anual) > 0); // { tipo: "gasto" | "ingreso", nombre, mensual, desde, hasta } // "capital" | "mes" | null (se escoge sola)
  const [verCuenta, setVerCuenta] = useState(!!cuentaAbierta || !!todoAbierto); // { id, j, tipo: "venta" | "retiro" }
  const [verSobra, setVerSobra] = useState(false);
  const [rm, setRm] = useState(null); // parte de «lo que te sobra cada mes» que se está escribiendo: { i, tipo, id, monto, nombre }
  const [verImp, setVerImp] = useState(false);
  const [vtaEd, setVtaEd] = useState(null), [vtaTxt, setVtaTxt] = useState("");
  const [edF, setEdF] = useState(null); // panel «Editar» de un ingreso o egreso de tus páginas
  const [porQue, setPorQue] = useState(null); // 10-dic-2026: año cuyo cambio de flujo se explica (índice de la tabla)
  const [vgDesde, setVgDesde] = useState("1");
  const [edita, setEdita] = useState(null);
  const [editaR, setEditaR] = useState(null); // aporte («Invertirle más dinero») que se está editando   // 28-nov-2026 (Santiago: "lo que uno cree nuevo en las tablas… debe poder editarse, borrarse")
  const ingL = user.ingresos || [], invL = (user.inv || []).filter((a) => a && a.id), puedeDatos = !!onDatos && !demo && invL.length > 0;
  // Qué está conectado a qué (ingresos, gastos y deudas de cada inversión) y qué está suelto por error.
  const mapa = useMemo(() => conHoyDeEscenarios(() => mapaConexiones(user, cfg)), [user, cfg, anio1]); // con el «hoy» del escenario, igual que la tabla
  const finD = useMemo(() => finalesDeDatos(user, N), [user, N]); // fechas de fin puestas en Ingresos/Egresos
  const nomInv = (id) => mapa.nombreActivo(id) || tx("tu inversión", "your investment");
  const TIPO = { ingreso: tx("Ingreso", "Income"), gasto: tx("Gasto", "Expense"), deuda: tx("Deuda", "Debt") };
  // Conecta o desconecta (activoId "") un ingreso, un gasto o una deuda. Cambia los datos de todas las páginas.
  const conectar = (tipo, it, activoId) => { if (!onDatos || !it) return;
    if (tipo === "ingreso") onDatos("ingresos", ingL.map((q, j) => (j === it.k ? { ...q, activoId: activoId || "" } : q)));
    else if (tipo === "gasto") { const todo = user.gastos || user.gas || {}; onDatos(user.gastos ? "gastos" : "gas", { ...todo, [it.cat]: (todo[it.cat] || []).map((g, j) => (j === it.idx ? { ...g, activoId: activoId || "" } : g)) }); }
    else onDatos("deu", (user.deu || []).map((d, j) => (j === it.k ? { ...d, la: activoId || "", link: undefined } : d)));
    up({ ligaA: "", ligaI: "" });
    setHecho(activoId ? tx(`Listo: «${it.nombre}» quedó conectado a ${nomInv(activoId)}, en tus datos de todas las páginas.`, `Done: "${it.nombre}" is now connected to ${nomInv(activoId)}, in your data on every page.`) : tx(`Listo: «${it.nombre}» ya no está conectado a una inversión.`, `Done: "${it.nombre}" is no longer connected to an investment.`)); };
  // 6-dic-2026 (Santiago: "si una inversión no sale de nada, eso ya se preguntó al crearla; se ve como pendiente que está suelta todo el
  // tiempo"; "PACAMANA es una herencia, no sale de nada, cada mes pagan"; "que se reitere que no está asociado a nada, que se dé esa opción").
  const marcarSinActivo = (tipo, it, val) => { if (!onDatos || !it) return;
    if (tipo === "ingreso") onDatos("ingresos", ingL.map((q, j) => (j === it.k ? { ...q, sinActivo: val || undefined } : q)));
    else if (tipo === "gasto") { const todo = user.gastos || user.gas || {}; onDatos(user.gastos ? "gastos" : "gas", { ...todo, [it.cat]: (todo[it.cat] || []).map((g, j) => (j === it.idx ? { ...g, sinActivo: val || undefined } : g)) }); }
    else onDatos("deu", (user.deu || []).map((d, j) => (j === it.k ? { ...d, sinActivo: val || undefined } : d)));
    setFic(null);
    setHecho(val ? tx(`Listo: «${it.nombre}» no sale de ninguna inversión. No te lo volvemos a preguntar.`, `Done: "${it.nombre}" doesn't come from any investment. We won't ask again.`) : tx(`Listo: «${it.nombre}» se puede volver a conectar a una inversión.`, `Done: "${it.nombre}" can be linked again.`)); };
  const avisoDatos = <div style={{ fontSize: 12, color: C.am }}>{tx("Esto cambia tus datos en todas las páginas, no solo este escenario.", "This changes your data on every page, not just this scenario.")}</div>;
  const cajaFic = { margin: "0 0 8px 14px", maxWidth: 760, border: `1px solid ${C.am}`, borderRadius: 12, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 10, background: "rgba(245,158,11,0.05)" };
  const cabFic = (titulo) => <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}><div style={{ fontSize: 15, fontWeight: 600, color: C.tx }}>{titulo}</div><button type="button" style={lnk} onClick={() => setFic(null)}>{tx("Cerrar", "Close")}</button></div>;
  const lin = (a, b, o = {}) => <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", fontSize: 13, color: o.fuerte ? C.tx : C.tx2, fontWeight: o.fuerte ? 600 : 400, fontVariantNumeric: "tabular-nums", ...(o.linea ? { borderTop: `1px solid ${C.bd2}`, paddingTop: 8 } : {}) }}><span>{a}</span><span style={{ color: o.color || C.tx, whiteSpace: "nowrap" }}>{b}</span></div>;
  const abreFic = (tipo, id) => setFic(fic && fic.tipo === tipo && fic.id === id ? null : { tipo, id });
  // El nombre de un renglón abre su ficha; debajo, una sola línea dice a qué está conectado (o que está suelto por revisar).
  const nombreFic = (nombre, tipo, id) => (puedeDatos ? <button type="button" aria-label={`${tx("Abrir la ficha de", "Open the record of")} ${nombre}`} onClick={() => abreFic(tipo, id)} style={{ background: "none", border: "none", padding: 0, margin: 0, font: "inherit", color: "inherit", textAlign: "left", cursor: "pointer" }}>{nombre}</button> : nombre);
  const marca = (it, tipo, id) => (!it || !puedeDatos ? null : it.estado === "revisar" ? <> · <button type="button" style={{ ...lnk, padding: "4px 2px", fontSize: 12, color: C.am }} onClick={() => abreFic(tipo, id)}>{tipo === "deuda" ? tx("Sin conectar a una inversión · conéctala si es de una", "Not linked to an investment · link it if it belongs to one") : tipo === "gasto" ? tx("Sin conectar a una inversión · conéctalo si es de una", "Not linked to an investment · link it if it belongs to one") : tx("Sin conectar a una inversión · conéctalo si sale de una", "Not linked to an investment · link it if it comes from one")}</button></> : it.estado === "conectado" ? ` · ${tipo === "deuda" ? tx("Conectada a", "Connected to") : tx("Conectado a", "Connected to")} ${nomInv(it.activoId)}` : null);
  // Ficha de un ingreso, un gasto o una deuda: a qué inversión pertenece.
  function fichaItem(tipo, it) {
    const a = invL.some((q) => q.id === f.ligaA) ? f.ligaA : "";
    return <div style={cajaFic}>
      {cabFic(`${TIPO[tipo]}: ${it.nombre}`)}
      {it.activoId ? <>{lin(tipo === "deuda" ? tx("Conectada a", "Connected to") : tx("Conectado a", "Connected to"), nomInv(it.activoId), { fuerte: true })}
          {tipo === "ingreso" && it.desdePatrimonio ? <div style={{ fontSize: 12, color: C.tx2 }}>{tx("Nació en la ficha de esa inversión: se cambia en Patrimonio.", "Created on that investment's record: edit it in Net worth.")}</div> : <div><button type="button" style={lnk} onClick={() => { conectar(tipo, it, ""); setFic(null); }}>{tx("Desconectar", "Disconnect")}</button></div>}</>
        : <>
          <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>{it.estado === "revisar" ? (tipo === "ingreso" ? tx("Este ingreso no está conectado a ninguna inversión. Si es el arriendo o la renta de una inversión tuya, conéctalo: queda en su renglón y, cuando la vendas, deja de llegar. Si no sale de ninguna (una herencia, una pensión, una ayuda), márcalo y no te lo volvemos a preguntar.", "This income isn't linked to any investment. If it comes from one, link it; if not (an inheritance, a pension), mark it and we won't ask again.") : tipo === "gasto" ? tx("Este gasto no está conectado a ninguna inversión, y parece de una tuya. Si lo conectas, se descuenta de lo que esa inversión te deja y, cuando la vendas, deja de salir.", "It looks like a cost of an investment of yours and it is loose today. Connect it: it is deducted from what that investment leaves you and, if you sell it, it goes with it.") : tx("Esta deuda no está conectada a ninguna inversión, y parece de una tuya. Si la conectas y vendes esa inversión, la deuda se paga con la venta.", "It looks like the debt of an investment of yours and it is loose today. Connect it: if you sell that investment, the debt is paid with the sale."))
            : tx("No está conectado a ninguna inversión, y puede estar bien así: un salario, el mercado o una tarjeta no salen de una inversión.", "It is not connected to any investment, and that may be fine: a salary, groceries or a credit card do not come from an investment.")}</div>
          {it.sinActivo ? <div style={{ fontSize: 13, color: C.tx, lineHeight: 1.5 }}>{tx("Marcaste que no sale de ninguna inversión.", "You marked it as not coming from any investment.")} <button type="button" style={lnk} onClick={() => marcarSinActivo(tipo, it, false)}>{tx("Deshacer", "Undo")}</button></div>
            : <div><button type="button" style={btn2} onClick={() => marcarSinActivo(tipo, it, true)}>{tipo === "ingreso" ? tx("No sale de ninguna inversión (ej.: una herencia, una pensión)", "It doesn't come from an investment") : tipo === "gasto" ? tx("No es de ninguna inversión", "It isn't from an investment") : tx("No es de ninguna inversión", "It isn't from an investment")}</button></div>}
          {it.sugiere ? <div><button type="button" style={btn1} onClick={() => { conectar(tipo, it, it.sugiere); setFic(null); }}>{tx(`Conectar a ${nomInv(it.sugiere)}`, `Connect to ${nomInv(it.sugiere)}`)}</button></div> : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
            <Campo etiqueta={it.sugiere ? tx("O conéctalo a otra inversión", "Or connect it to another investment") : tx("Conéctalo a esta inversión", "Connect it to this investment")}><Sel id="f10-liga-activo" value={a} on={(v) => up({ ligaA: v })} ops={[["", tx("Escoge la inversión…", "Pick the investment…")], ...invL.map((q) => [q.id, q.n || q.nombre || q.id])]} /></Campo>
            <button type="button" style={{ ...(it.sugiere ? btn2 : btn1), opacity: a ? 1 : 0.5 }} disabled={!a} onClick={() => { if (a) { conectar(tipo, it, a); setFic(null); } }}>{tx("Conectar", "Connect")}</button></div></>}
      {avisoDatos}</div>;
  }
  // Ficha de una inversión: lo que tiene conectado y la cuenta de lo que te deja al mes.
  function fichaInversion(x) {
    const c = cuentaDeActivo(mapa, x.id, valorHoy(x.id));
    const sueltos = [...mapa.ingresos.map((q) => ["ingreso", q]), ...mapa.gastos.map((q) => ["gasto", q]), ...mapa.deudas.map((q) => ["deuda", q])].filter(([t, q]) => !q.activoId && q.sugiere !== x.id && (q.key != null || q.k != null));
    const el = sueltos.some(([t, q]) => `${t}:${q.key || q.k}` === f.ligaI) ? f.ligaI : "", fila = (tipo, q, signo, monto) => <div key={tipo + (q.key || q.k)} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
      <span style={{ color: C.tx2 }}>{signo} {tipo === "deuda" ? tx("Cuota", "Payment") : TIPO[tipo]}: {q.nombre} {tipo === "ingreso" && q.desdePatrimonio ? null : <button type="button" style={{ ...lnk, fontSize: 12, padding: "4px 2px" }} aria-label={`${tx("Desconectar", "Disconnect")} ${q.nombre}`} onClick={() => conectar(tipo, q, "")}>{tx("Desconectar", "Disconnect")}</button>}</span><span style={{ color: C.tx, whiteSpace: "nowrap" }}>{plata(monto)}</span></div>;
    return <div style={cajaFic} id="f10-ficha">
      {cabFic(tx(`Ficha de ${x.nombre}: lo que tiene conectado`, `${x.nombre}: what is connected to it`))}
      {lin(tx("Vale hoy", "Worth today"), plata(c.valor), { fuerte: true })}
      {c.pendienteTasa || (String(((user.inv || []).find((q) => q && q.id === x.id) || {}).moneda || "").toUpperCase() === "USD" && !trmUsable(user.trm)) ? <div style={{ fontSize: 12, color: C.am }}>{tx("Pendiente de tasa: hay montos en dólares y todavía no tenemos la tasa del día. Esos montos quedan fuera de esta cuenta, no los pasamos con una tasa inventada.", "Exchange rate pending: some amounts are in dollars and we don't have today's rate yet. Those amounts are left out of this account.")}</div> : null}
      {c.conexiones ? <>
        <div style={{ fontSize: 12, color: C.tx2 }}>{tx("Al mes, con las cifras de hoy:", "Per month, at today's figures:")}</div>
        {c.ingresos.map((q) => fila("ingreso", q, "+", q.mensual))}{c.gastos.map((q) => fila("gasto", q, "−", q.mensual))}{c.deudas.map((q) => fila("deuda", q, "−", q.cuota))}
        {lin(tx("= Te deja al mes", "= Leaves you per month"), plata(c.deja), { fuerte: true, linea: true, color: c.deja >= 0 ? C.gn : C.rd })}
        {c.deudas.length ? <>{lin(tx("Debes de ella hoy", "You owe on it today"), plata(c.debes))}{lin(tx("= Es tuyo hoy", "= Yours today"), plata(c.tuyo), { fuerte: true })}</> : null}</>
        : <div style={{ fontSize: 13, color: C.tx2 }}>{tx("Hoy no tiene ningún ingreso, gasto ni deuda conectados. Si no te paga nada ni te cuesta nada, está bien así.", "It has no income, expense or debt connected today. If it pays and costs you nothing, that is fine.")}</div>}
      {c.sugeridos.length ? <div style={{ border: `1px solid ${C.am}`, borderRadius: 8, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
        <div style={{ fontSize: 12, color: C.am }}>{c.sugeridos.length === 1 ? tx("Hay 1 sin conectar que parece de esta inversión", "1 loose item looks like it belongs here") : tx(`Hay ${c.sugeridos.length} sin conectar que parecen de esta inversión`, `${c.sugeridos.length} loose items look like they belong here`)}</div>
        {c.sugeridos.map((q) => <div key={q.tipo + (q.key || q.k)} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", fontSize: 13, color: C.tx }}><span>{TIPO[q.tipo]}: {q.nombre} · {plata(q.tipo === "deuda" ? q.cuota : q.mensual)} {tx("al mes", "a month")}</span>
          <button type="button" style={{ ...btn1, minHeight: 44 }} aria-label={`${tx("Conectar", "Connect")} ${q.nombre}`} onClick={() => conectar(q.tipo, q, x.id)}>{tx("Conectar", "Connect")}</button></div>)}</div> : null}
      {sueltos.length ? <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
        <Campo etiqueta={tx("Conéctale un ingreso, un gasto o una deuda de esta inversión", "Connect an income, expense or debt of this investment")}><Sel id="f10-liga-ingreso" value={el} on={(v) => up({ ligaI: v })} ops={[["", tx("Escoge…", "Pick…")], ...sueltos.map(([t, q]) => [`${t}:${q.key || q.k}`, `${TIPO[t]}: ${q.nombre}`])]} /></Campo>
        <button type="button" style={{ ...btn2, opacity: el ? 1 : 0.5 }} disabled={!el} onClick={() => { const s0 = sueltos.find(([t, q]) => `${t}:${q.key || q.k}` === el); if (s0) conectar(s0[0], s0[1], x.id); }}>{tx("Conectar", "Connect")}</button></div> : null}
      {(() => { const ap = reinv.map((q, k) => ({ q, k })).filter((o) => o.q && o.q.activoId === x.id && (Number(o.q.monto) > 0.5 || Number(o.q.rentaMensual) > 0.5)), conRenta = ap.filter((o) => Number(o.q.rentaMensual) > 0.5);
        // 27-nov-2026 (Santiago: "no entiendo por qué sale esa renta con valores tan diferentes… ¿por qué duplicó?"). La renta de una
        // inversión puede venir de tres sitios del escenario: el cambio de renta del paso 1, un cambio por año de la tabla y la renta
        // nueva de cada aporte. Los cambios se reemplazan entre sí; la renta de cada aporte se SUMA encima. Aquí se ve todo junto.
        const dC = dec[x.id], cambio = dC && dC.accion === "cambia" && dC.mensual !== "" && dC.mensual != null && Number.isFinite(Number(dC.mensual)) ? { desde: Math.min(N, Math.max(1, Math.round(Number(dC.desde)) || 1)), mensual: Math.max(0, Number(dC.mensual)) } : null;
        const trF = Object.entries(tramos[x.id] || {}).map(([k, v]) => ({ desde: Number(k), mensual: Number(v) })).filter((o) => o.desde >= 1 && o.desde <= N && Number.isFinite(o.mensual)).sort((a, b) => a.desde - b.desde);
        const cambios = [...(cambio ? [{ ...cambio, quitar: () => pon((p) => { const o = { ...(p.decisiones || {}) }; delete o[x.id]; return { decisiones: o }; }) }] : []), ...trF.map((o) => ({ ...o, deAnio: o.mensual * ixA(o.desde - 1), quitar: () => pon((p) => { const m = { ...(p.rentasAnio || {}) }, q = { ...(m[x.id] || {}) }; delete q[o.desde]; m[x.id] = q; return { rentasAnio: m }; }) }))].sort((a, b) => a.desde - b.desde);
        // Un cambio de renta es el total de la inversión desde su año: la renta de un aporte que ya arrancó (o arranca ese año) queda incluida ahí.
        const incluida = (q) => cambios.find((c) => (Math.round(Number(q.rentaDesdeMes)) || 0) < 12 * c.desde), sueltas = conRenta.filter((o) => !incluida(o.q));
        const ultimo = cambios.length ? cambios[cambios.length - 1].mensual : 0, sumaAp = sueltas.reduce((t0, o) => t0 + Number(o.q.rentaMensual), 0), lados = (cambios.some((o) => o.mensual > 0.5) ? 1 : 0) + sueltas.length;
        return ap.length || cambios.length ? <div id="f10-ficha-escenario" style={{ borderTop: `1px solid ${C.bd2}`, paddingTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 12, color: C.tx2 }}>{tx("En este escenario, además (en plata de hoy):", "In this scenario, also (today's money):")}</div>
          {cambios.map((o) => <div key={"c" + o.desde} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", fontSize: 13, color: C.tx }}><span>{o.mensual > 0.5 ? (o.deAnio != null ? tx(`Cambio de renta: desde ${AN[o.desde - 1]} te paga ${plata(o.deAnio)} al mes, en plata de ${AN[o.desde - 1]}`, `Income change: from ${AN[o.desde - 1]} it pays ${plata(o.deAnio)} a month, in ${AN[o.desde - 1]} money`) : tx(`Cambio de renta: desde ${AN[o.desde - 1]} te paga ${plata(o.mensual)} al mes`, `Income change: from ${AN[o.desde - 1]} it pays ${plata(o.mensual)} a month`)) : tx(`Cambio de renta: desde ${AN[o.desde - 1]} deja de pagarte`, `Income change: from ${AN[o.desde - 1]} it stops paying`)}</span>
            {demo ? null : <button type="button" style={{ ...btn2, minHeight: 44 }} aria-label={`${tx("Quitar el cambio de renta de", "Remove the income change of")} ${AN[o.desde - 1]}`} onClick={() => { o.quitar(); setHecho(tx("Quitaste ese cambio de renta. Si fue un error, toca «Deshacer el último cambio».", "You removed that income change. If it was a mistake, tap \"Undo the last change\".")); }}>{tx("Quitar", "Remove")}</button>}</div>)}
          {ap.map((o) => <div key={o.k} style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", fontSize: 13, color: C.tx }}><span>{tx("Aporte: ", "Contribution: ")}{txtAporte(o.q)}{Number(o.q.rentaMensual) > 0.5 && incluida(o.q) ? tx(` · esa renta ya va dentro del cambio de renta de ${AN[incluida(o.q).desde - 1]}: no se suma`, ` · that income is already inside the ${AN[incluida(o.q).desde - 1]} income change: not added`) : ""}</span>
            {demo ? null : <button type="button" style={{ ...btn2, minHeight: 44 }} aria-label={`${tx("Eliminar aporte", "Delete contribution")} ${o.k + 1}`} onClick={() => { apagarAporte(o.k); setHecho(tx("Eliminaste ese aporte. Si fue un error, toca «Deshacer el último cambio».", "You turned off that contribution. If it was a mistake, tap \"Undo the last change\".")); }}>{tx("Eliminar", "Delete")}</button>}</div>)}
          {lados > 1 ? <div id="f10-renta-repetida" style={{ fontSize: 12, color: C.am, lineHeight: 1.5 }}>{tx(`Esta inversión recibe renta por ${lados} lados y la tabla los suma: ${plata((ultimo > 0.5 ? ultimo : 0) + sumaAp)} al mes en plata de hoy. Si es la misma renta escrita dos veces, deja solo una.`, `This investment gets income from ${lados} sources and the table adds them up: ${plata((ultimo > 0.5 ? ultimo : 0) + sumaAp)} a month. If it is the same income entered twice, keep only one.`)}</div> : null}</div> : null; })()}
      {onIrPatrimonio ? <div style={{ fontSize: 13, color: C.tx2 }}>{tx("Para cambiar cuánto vale o qué tipo de inversión es:", "To change its value or its type:")} <button type="button" style={lnk} onClick={onIrPatrimonio}>{tx("Abrir su ficha completa en Patrimonio", "Open its full record in Net worth")}</button></div> : null}
      {avisoDatos}</div>;
  }
  // 27-nov-2026 (Santiago: "quité una inversión por error y no sé cómo ponerla otra vez… debería era más bien como apagarse, por si algo").
  // Cada cambio del escenario se puede deshacer, y lo que antes se quitaba ahora se apaga: queda guardado y se puede encender.
  const pila = useRef([]); const [, setNPila] = useState(0);
  const pon = (cambio) => { setCfg((p) => { const st = pila.current; if (st[st.length - 1] !== p) { st.push(p); if (st.length > 30) st.shift(); } return { ...p, ...(typeof cambio === "function" ? cambio(p) : cambio) }; }); setNPila((q) => q + 1); };
  // 28-nov-2026 (Santiago: "usted volvió reglas cosas que no hemos puesto aquí… creo que está mezclando el anterior modelo con este";
  // "¿yo dónde le marqué en la tabla que vendía esto?"). Un escenario armado con los pasos de antes trae decisiones que él no tomó en la
  // tabla. Se puede dejar el escenario solo con los datos de hoy, sin nada heredado. Se puede deshacer.
  const [confLimpio, setConfLimpio] = useState(false);
  const empezarLimpio = () => { if (!cfgLimpio) return; setCfg((p) => { const st = pila.current; if (st[st.length - 1] !== p) st.push(p); return { ...cfgLimpio, escenario: p.escenario, ...(p.futuros ? { futuros: p.futuros } : {}) }; }); setNPila((q) => q + 1); setConfLimpio(false); setAct(null); setFic(null); setAviso(null);
    setHecho(tx("Listo: este escenario quedó solo con lo que tienes hoy en tus datos, sin ventas, aportes ni reglas de antes. Si fue un error, toca «Deshacer el último cambio».", "Done: this scenario now holds only what you have today in your data, with no earlier sales, contributions or rules. If it was a mistake, tap \"Undo the last change\".")); };
  // 28-nov-2026 (Santiago: "¿por qué pone esa frase tan confusa en amarillo, y dónde empiezo de cero?"). La acción va como botón, justo
  // donde se necesita, y dice en una frase qué quita y qué no toca.
  const botonLimpio = () => (!cfgLimpio || demo ? null : confLimpio
    ? <div style={{ display: "flex", flexDirection: "column", gap: 8, border: `1px solid ${C.am}`, borderRadius: 10, padding: 12 }}>
        <div style={{ fontSize: 13, color: C.tx, lineHeight: 1.5 }}>{tx("Se quitan las ventas, aportes, pagos de deudas, fondo de reserva y reglas que tiene este escenario. Se conserva lo que viene (pensiones, universidad, compras futuras). Tus datos no cambian. Lo puedes deshacer.", "This removes the sales, contributions, debt payoffs, reserve fund and rules in this scenario. What's coming (pensions, college, future purchases) is kept. Your data does not change. You can undo it.")}</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><button type="button" style={btn1} onClick={empezarLimpio}>{tx("Sí, empezar de cero", "Yes, start over")}</button><button type="button" style={btn2} onClick={() => setConfLimpio(false)}>{tx("No, dejarlo como está", "No, keep it")}</button></div></div>
    : <button type="button" style={{ ...btn2, alignSelf: "flex-start" }} onClick={() => setConfLimpio(true)}>{tx("Empezar de cero", "Start over")}</button>);
  const heredado = Object.keys(dec0(cfg)).length + (cfg.nuevas || []).length + (cfg.reinversiones || []).length + Object.keys(cfg.pagarDeudas || {}).length + (Array.isArray(cfg.sobraDestinos) ? cfg.sobraDestinos.length : 0) + Object.keys(cfg.rentasAnio || {}).length + Object.keys(cfg.retirosActivos || {}).length;
  const deshacer = () => { const st = pila.current; if (!st.length) return; const antes = st.pop(); setCfg(() => antes); setNPila(st.length); setAct(null); setAviso(null); setHecho(tx("Listo: deshiciste el último cambio.", "Done: you undid the last change.")); };
  const irA = (id) => setTimeout(() => document.getElementById(id)?.scrollIntoView?.({ behavior: "smooth", block: "start" }), 60);
  const elegirAnio = (j) => { setSel(j); up({ monto: "", montoT: false }); setAviso(null); setEditaR(null); setRm(null); };

  const t = sel + 1, g = cuenta[sel] || {}, fac = g.factorHoy || 1, y = AN[sel];
  // 29-dic-2026: con las ventas y vencimientos escritos en Patrimonio donde el escenario no decidió nada (lo mismo que calcula el motor).
  const dec = conVencimientos(cfg, user).decisiones || {}, nuevas = cfg.nuevas || [], reinv = cfg.reinversiones || [], pagar = cfg.pagarDeudas || {}, tramos = cfg.rentasAnio || {}, retiros = cfg.retirosActivos || {};
  const sonReinv = useMemo(() => new Set(r.reinvierten || []), [r]);
  // 14-dic-2026 (Santiago: «en escenarios futuros uno debería poder con facilidad restablecer valores originales de cualquier
  // inversión, ingreso o egreso»). Todo lo que el escenario cambió de una inversión de Patrimonio, en un solo lugar.
  const CAMPOS_INV = ["decisiones", "rentasAnio", "retirosActivos", "crecHoy", "costoVenta", "impuestoVenta", "rentaHoy"];
  const invCambiada = (id) => CAMPOS_INV.some((c) => { const v = (cfg[c] || {})[id]; return v != null && !(typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length); })
    || (cfg.reinversiones || []).some((q) => q && q.activoId === id) || ["anual", "venta"].some((c) => ((cfg.impExterior || {})[c] || {})[id] != null);
  const restablecerInv = (id, nombre) => { pon((p) => { const o = {};
      CAMPOS_INV.forEach((c) => { if (p[c] && p[c][id] != null) { const m = { ...p[c] }; delete m[id]; o[c] = m; } });
      if ((p.reinversiones || []).some((q) => q && q.activoId === id)) o.reinversiones = p.reinversiones.filter((q) => !(q && q.activoId === id));
      if (p.impExterior) { const ie = { ...p.impExterior }; ["anual", "venta"].forEach((c) => { if (ie[c] && ie[c][id] != null) { ie[c] = { ...ie[c] }; delete ie[c][id]; } }); o.impExterior = ie; }
      return o; });
    setAct(null); setHecho(tx(`Listo: ${nombre} quedó como en Patrimonio, sin cambios en este escenario. Si fue un error, toca «Deshacer».`, `Done: ${nombre} is back to your Assets values. Tap «Undo» if that was a mistake.`)); };
  const idx = indexacionDe(cfg) / 100, ixA = (j) => Math.pow(1 + idx, j);
  // 29-dic-2026: lo que vence (CDT, fondo con plazo en Patrimonio) dice «Vence»; lo demás, «Vendes».
  const venceEnPatrimonio = (id) => Number(((user.inv || []).find((a) => a && a.id === id) || {}).venceAnio) > 0;
  const tagVenta = (id) => (dec[id]?.dePatrimonio && venceEnPatrimonio(id) ? tx("Vence", "Matures") : tx("Vendes", "Sold"));
  const ventaDe = (id) => { const d = dec[id]; return d ? (d.accion === "vende" ? 1 : d.accion === "termina" ? Math.round(Number(d.desde)) || 0 : 0) : 0; };
  const deHoy = useMemo(() => new Set([...(r.activos || []).map((a) => a.id), ...(r.vendidos || []).map((a) => a && a.id)]), [r]);
  const valorHoy = (id) => { const a = (user.inv || []).find((x) => x && x.id === id); return a ? Number(a.va) * (String(a.moneda || "").toUpperCase() === "USD" ? (trmUsable(user.trm) || 0) : 1) : 0; }; // sin tasa real, los dólares no se pasan a pesos (no se inventa una): «pendiente de tasa»

  const apagarNueva = (k) => pon((p) => ({ nuevas: (p.nuevas || []).map((q, i) => (i === k && q && !q._apagada ? { preset: "_fuera", _apagada: q } : q)) }));
  // Los aportes apagados van aparte (cfg.aportesApagados): el motor junta los aportes por inversión y año, y un hueco en la lista le quitaría el puesto a otro.
  const apagarAporte = (k) => pon((p) => { const l = p.reinversiones || []; return l[k] ? { reinversiones: l.filter((_, i) => i !== k) } : {}; });
  const nomNueva = (x) => (x && (x.nombre || nombreSup(supuestosF10().presets[x.preset] || {}))) || tx("Inversión", "Investment");
  const mesTxt = (m) => { const d = new Date(2000, ((Math.round(Number(m)) || 0) % 12 + 12) % 12, 1); return `${d.toLocaleString(tx("es-CO", "en-US"), { month: "long" })} ${anioCal(1) + Math.floor((Math.round(Number(m)) || 0) / 12)}`; };
  const txtAporte = (q) => `${Number(q.monto) > 0.5 ? `${tx("le inviertes", "you invest")} ${plata(Number(q.monto) * (((cuenta[(Math.round(Number(q.anio)) || 1) - 1]) || {}).factorHoy || 1))} ${tx("en", "in")} ${AN[(Math.round(Number(q.anio)) || 1) - 1] || ""}` : tx("sin plata nueva", "no new money")}${Number(q.rentaMensual) > 0.5 ? ` · ${tx("renta nueva de", "new income of")} ${plata(Number(q.rentaMensual))} ${tx("al mes (en plata de hoy) desde", "a month (today's money) from")} ${mesTxt(q.rentaDesdeMes)}` : ""}`;
  // ── Paso 2: el capital disponible del año elegido ──
  const usable = (g.tienes || 0) - (g.comprometido || 0) - (g.faltaMes || 0), porUsar = g.porInvertir || 0;
  // 7-dic-2026 (Santiago: "¿cómo sabe uno que sacó plata de la reserva?"). Lo que usas sale primero de lo que llega ese año (ventas) y,
  // si no alcanza, de tu Reserva disponible: así se puede decir cuánto sacaste de la reserva y cuánto le queda.
  const deResLlega = (g.llegan || []).filter((l) => l.reserva).reduce((t0, l) => t0 + (Number(l.monto) || 0), 0), ventasLlega = Math.max(0, (g.llega || 0) - deResLlega);
  const resAntes = Math.max(0, g.antes || 0) + deResLlega, usadoAnio = Math.max(0, resAntes + ventasLlega - Math.max(0, porUsar)), deReserva = Math.min(resAntes, Math.max(0, usadoAnio - ventasLlega)), quedaReserva = resAntes - deReserva;
  const vivos = M.act.filter((x) => !String(x.id).startsWith("c_") && (x.val[sel] > 0.5) && !(ventaDe(x.id) && ventaDe(x.id) <= t));
  const movidas = [];
  nuevas.forEach((x, k) => { if (!x || x.preset === "_fuera" || x.alMes || (Math.round(Number(x.anio)) || 1) !== t) return; // las que se llenan cada mes (Reserva disponible) no son una compra del año
    const m = (g.movidas || []).find((q) => q.ref === "n" + k) || (g.compromisos || []).find((q) => q.ref === "n" + k);
    movidas.push({ k: "n" + k, txt: `${tx("Inversión nueva", "New investment")}: ${x.nombre || nombreSup(supuestosF10().presets[x.preset] || {}) || tx("Inversión", "Investment")}`, monto: m ? m.monto : (Number(x.monto) || 0) * fac,
      quitar: () => { apagarNueva(k); setEdita(null); }, editar: () => editarNueva(k) }); });
  reinv.forEach((x, k) => { if (!x || (Math.round(Number(x.anio)) || 1) !== t) return; const a = M.act.find((q) => q.id === x.activoId), vivo = (Number(x.monto) || 0) < 0.5 || (g.movidas || []).some((q) => q.ref === "r" + k && (q.monto || 0) > 0.5); // Codex (PR 190): lo dice el motor, no la lista
    movidas.push({ k: "r" + k, txt: `${tx("Le inviertes más dinero a", "You invest more in")} ${a ? a.nombre : tx("una inversión", "an investment")}${vivo ? "" : tx(` — ojo: esa inversión no existe en ${y}, así que este aporte no se hace ni resta de tu capital. Toca «Editar» y elige a cuál, o elimínalo.`, ` — that investment doesn't exist in ${y}, so this isn't applied. Tap "Edit" to choose one, or delete it.`)}`, monto: (Number(x.monto) || 0) * fac, quitar: () => { apagarAporte(k); setEditaR(null); }, editar: () => { setEdita(null); setEditaR(k); setF({ ...FORM0, tipo: "suma", activo: x.activoId, monto: miles(Math.round((Number(x.monto) || 0) * fac)) }); setAviso(null); } }); });
  const hayCapital = usable > 1 || movidas.length > 0 || (g.compromisos || []).length > 0;
  const montoTxt = f.tipo !== "deuda" && f.monto === "" && !f.montoT && porUsar > 1 ? miles(Math.floor(porUsar)) : f.monto;
  const esPR = f.tipo === "nueva" && f.preset === "fincaRaiz" && f.prTipo !== "simple";
  // 31-dic-2026 (Santiago, con dos renglones con el mismo nombre, uno nuevo de 2027 y otro de 2028: «deberían ser una misma… el sistema,
  // cuando crea una inversión, debería mostrarla en la opción de inversiones ya existentes»). Una inversión, un solo renglón (lib/unaInversion.js):
  //  · «Invertirle más dinero a una que ya tienes» ofrece también las que creaste en el escenario y empiezan después de este año;
  //  · al crear una con un nombre que ya existe, la plata se le suma a esa (salvo que digas que es otra);
  //  · las que ya quedaron repetidas se unen con un botón (más abajo, `repetidas`), o se dejan como distintas.
  // Solo las que están de verdad en el cálculo y completas (r.nuevasDetalle), y nunca desde el año en curso: hoy la plata sale de lo vendido o de tus
  // cuentas, y adelantar una inversión a hoy podría dejarla sin pagar.
  const existeNueva = (id) => estaCompleta(r.nuevasDetalle, nuevas, id);
  const futuras = t >= 2 ? nuevasQueEmpiezanDespues(nuevas, t).filter((q) => existeNueva(q.id) && !vivos.some((v) => v.id === q.id)) : [];
  // Al editar un aporte que ya existe solo se ofrecen las que ya están andando este año: el aporte se queda en su año.
  const opsVivos = vivos.map((x) => [x.id, x.nombre]);
  const opsSuma = editaR != null ? opsVivos : [...opsVivos, ...futuras.map((q) => [q.id, `${q.nombre || tx("Inversión nueva", "New investment")} (${tx("empieza en", "starts in")} ${AN[q.anio - 1] || ""})`])];
  // El nombre repetido solo cuenta contra las inversiones creadas en este escenario (las que rinden un % de lo que tienen): a una de
  // Patrimonio se le invierte más con «Invertirle más dinero a una que ya tienes», donde se ve cuál es.
  const candidatas = [...vivos.filter((v) => { const mk = /^nueva_(\d+)$/.exec(String(v.id)); return !!mk && esSimple(nuevas[Number(mk[1])]); }).map((x) => ({ id: x.id, nombre: x.nombre })), ...futuras];
  const mismoNombre = f.tipo === "nueva" && !esPR && edita == null ? mismaInversion(f.nombre, candidatas) : null, yaExiste = mismoNombre && !f.esOtra ? mismoNombre : null;
  const nombreDe = (id) => { const mk = /^nueva_(\d+)$/.exec(String(id)); return mk && nuevas[Number(mk[1])] ? nomNueva(nuevas[Number(mk[1])]) : (M.act.find((a) => a.id === id) || {}).nombre || nomInv(id); };
  // Ponerle `m` pesos (de este año) a una inversión en este año. Devuelve lo que pasó, para decirlo.
  const sumarEn = (id, m) => { const mk = /^nueva_(\d+)$/.exec(String(id)), k = mk ? Number(mk[1]) : -1, nombre = nombreDe(id);
    const res = k >= 0 ? ponerEnNueva(cfg, k, t, m / fac) : null; // lo que va a pasar, para decirlo
    if (res) { pon((p) => { const ahora = ponerEnNueva(p, k, t, m / fac); return ahora ? ahora.parche : {}; }); return { caso: res.caso, antes: res.antes, nombre }; }
    // Una inversión de Patrimonio (o una nueva con sus propias cuentas): es un aporte de este año, sumado al que ya hubiera.
    pon((p) => ({ reinversiones: sumarAporte(p.reinversiones || [], id, t, m / fac) })); return { caso: "aporte", nombre }; };
  const txtSumar = (res, m) => (res.caso === "adelanta" ? tx(`«${res.nombre}» ahora empieza en ${y} con ${plata(m)}. Lo que le ponías en ${AN[res.antes - 1]} sigue en su mismo renglón, como plata que le inviertes ese año.`, `"${res.nombre}" now starts in ${y} with ${plata(m)}. What you put in for ${AN[res.antes - 1]} stays in its row, as money you invest that year.`)
    : res.caso === "mismoAnio" ? tx(`«${res.nombre}» arranca en ${y} con ${plata(m)} más.`, `"${res.nombre}" starts in ${y} with ${plata(m)} more.`)
    : tx(`le invertiste ${plata(m)} más a «${res.nombre}» en ${y}.`, `you invested ${plata(m)} more in "${res.nombre}" in ${y}.`));
  // Las inversiones nuevas que ya quedaron con el mismo nombre: se dice arriba de la tabla, con el botón para unirlas.
  const repetidas = demo ? [] : nuevasRepetidas(cfg, { existe: existeNueva });
  const txtRepetidas = (gr) => { const lista = (aa) => { const an = [...new Set(aa)].map((a) => AN[a - 1] || ""); return an.length > 1 ? `${an.slice(0, -1).join(", ")} ${tx("y", "and")} ${an[an.length - 1]}` : an[0]; };
    const n = gr.todas.length, varios = new Set(gr.aniosTodas).size > 1, variosU = new Set(gr.anios).size > 1;
    const tienes = tx(`Tienes ${n} inversiones nuevas llamadas «${gr.nombre}» (${varios ? "empiezan" : `las ${n} empiezan`} en ${lista(gr.aniosTodas)}).`, `You have ${n} new investments named "${gr.nombre}" (${varios ? "starting" : "all starting"} in ${lista(gr.aniosTodas)}).`);
    // Ninguna se puede unir sin cambiar las cuentas: se dice por qué y cómo dejar una sola a mano.
    if (!gr.ks.length) return `${tienes} ${tx("No se unen con un botón porque alguna ya tiene algo propio: una venta, un retiro, otra moneda o un cambio en lo que te paga. Si son la misma, elimina una y súmale su plata a la otra en «Invertirle más dinero a una que ya tienes».", "They can't be merged with one button because one already has something of its own: a sale, a withdrawal, another currency or a change in what it pays. If they're the same, delete one and add its money to the other under \"Invest more in one you already have\".")}`;
    return `${tienes} ${tx(`Si son la misma, únelas en un solo renglón${variosU ? `: empieza en ${AN[gr.anios[0] - 1] || ""} y lo demás queda como plata que le inviertes en su año` : ""}.`, `If they're the same, merge them into one row${variosU ? `: it starts in ${AN[gr.anios[0] - 1] || ""} and the rest becomes money you invest in its year` : ""}.`)} ${gr.rindenDistinto ? tx("Rinden distinto: al unirlas queda la rentabilidad de la que empieza primero.", "They have different returns: the merged one keeps the return of the earliest.") : tx("No cambia cuánta plata usas ni en qué año.", "It doesn't change how much money you use or when.")}${gr.noSeUnen.length ? ` ${tx(`La de ${lista(gr.noSeUnen)} se queda aparte porque ya tiene algo propio (una venta, un retiro o un cambio en lo que te paga).`, `The ${lista(gr.noSeUnen)} one stays separate because it already has something of its own (a sale, a withdrawal or a change in what it pays).`)}` : ""}`; };
  // «Son inversiones distintas»: queda la primera como está y las demás marcadas como aparte, para no volver a preguntar.
  const sonDistintas = (gr) => { pon((p) => dejarDistintas(p, gr.todas.slice(1))); setAviso(null);
    setHecho(tx(`Listo: las ${gr.todas.length} «${gr.nombre}» quedan como inversiones distintas, cada una en su renglón. Si fue un error, toca «Deshacer el último cambio».`, `Done: the ${gr.todas.length} "${gr.nombre}" stay as separate investments, each in its own row. If it was a mistake, tap "Undo the last change".`)); };
  const unir = (gr) => { pon((p) => { const u = unirNuevas(p, gr.ks); return u ? u.parche : {}; }); setAbre((a) => ({ ...a, inv: true })); setAviso(null);
    setHecho(tx(`Listo: las ${gr.ks.length} «${gr.nombre}» ahora son una sola inversión, en un solo renglón desde ${AN[gr.anios[0] - 1] || ""}. Si no era lo que querías, toca «Deshacer el último cambio».`, `Done: the ${gr.ks.length} "${gr.nombre}" are now one investment, in a single row from ${AN[gr.anios[0] - 1] || ""}. If that's not what you wanted, tap "Undo the last change".`)); };
  const deudasVivas = (r.deudas || []).filter((d) => !pagar[d.id] && !d.porVenta && !d.ventaAnio && !(d.finAnio && d.finAnio <= t) && d.saldo > 0.5);
  const rendDef = f.preset === "custom" ? "" : (Math.round(retornoNominalPreset(f.preset, r.escenario) * 10) / 10).toLocaleString("es-CO");
  // 28-nov-2026 (Santiago: "el local de la Macarena tiene una deuda de 437 millones, ¿cómo marca uno en qué año la paga? Solo ve la opción de
  // invertirle capital, pero el sistema las toma como cosas distintas"). La deuda se paga desde el renglón de su inversión o desde el suyo.
  const pagarDeudaEn = (d, j) => { const yaEse = pagar[d.id] === AN[j]; pon((p) => { const o = { ...(p.pagarDeudas || {}) }; if (yaEse) delete o[d.id]; else o[d.id] = AN[j]; return { pagarDeudas: o }; }); if (!yaEse) setSel(j);
    setHecho(yaEse ? tx(`Quitaste el pago de «${d.nombre}» en ${AN[j]}: sigue con sus cuotas.`, `You removed the ${AN[j]} payoff of "${d.nombre}": its installments continue.`) : tx(`Listo: en ${AN[j]} pagas «${d.nombre}» completa. Sale de tu capital disponible de ${AN[j]} y su cuota deja de salir desde ese año.`, `Done: in ${AN[j]} you pay off "${d.nombre}". It comes out of ${AN[j]}'s available capital and its installment stops from that year.`)); };
  // 6-dic-2026 (Santiago: "esos 437 mm son una deuda que se debe pagar el año en que entregan el local"; "¿es una solución que
  // comprenda todo usuario?"). Una deuda con saldo, sin cuota y sin año de pago nunca sale de la plata en ningún año: el plan
  // mostraba que sobraba más de lo real sin decirlo. Se avisa en su renglón y en «Así queda tu año».
  const deudasSinPago = (r.deudas || []).filter((d) => d && d.id && (d.saldo || 0) > 0.5 && (d.unica || !((d.cuotaMes || 0) > 0.5)) && !d.pagaAnio && !d.pagar && !d.porVenta && !d.ventaAnio && !pagar[d.id]);
  const quitaAbono = (id) => () => pon((p) => { const o = { ...(p.abonosDeuda || {}) }, q = { ...(o[id] || {}) }; delete q[t]; if (Object.keys(q).length) o[id] = q; else delete o[id]; return { abonosDeuda: o }; });
  const quitaDeuda = (nombre) => { const d = (r.deudas || []).find((q) => pagar[q.id] === y && String(nombre).indexOf(q.nombre) >= 0); return d ? () => pon((p) => { const o = { ...(p.pagarDeudas || {}) }; delete o[d.id]; return { pagarDeudas: o }; }) : null; };

  const previa = () => {
    if (f.tipo !== "nueva") return "";
    if (esPR) { const p = leerPropiedadRaiz(armarPropiedadRaiz(f, t, fac), N);
      if (p.vacio) return tx("Escribe los valores de arriba para ver la cuenta.", "Fill in the values above to see the math.");
      if (p.final === "vende") return tx(`Pones ${plata(p.capital * fac)} en ${y}. Lo vendes en unos ${p.durAnios} ${p.durAnios === 1 ? "año" : "años"} por ${plata(p.ventaBruta * fac)}. Ganas ${plata(p.gananciaAntes * fac)} antes de impuestos y te queda de ganancia ${plata(p.gananciaCiclo * fac)} (impuesto estimado ${plata(p.impuestoCiclo * fac)}). ${p.repite ? `Se repite ${p.veces} ${p.veces === 1 ? "vez" : "veces"} hasta el final del plan. ` : ""}${f.prDestino === "flujo" ? "La ganancia te llega a tu mes." : "La ganancia se reinvierte."}`,
        `You put in ${plata(p.capital * fac)} in ${y}. You sell in about ${p.durAnios} ${p.durAnios === 1 ? "year" : "years"} for ${plata(p.ventaBruta * fac)}. You make ${plata(p.gananciaAntes * fac)} before taxes and keep ${plata(p.gananciaCiclo * fac)} (estimated tax ${plata(p.impuestoCiclo * fac)}). ${p.repite ? `It repeats ${p.veces} ${p.veces === 1 ? "time" : "times"} until the end of the plan. ` : ""}${f.prDestino === "flujo" ? "The profit goes to your monthly income." : "The profit is reinvested."}`);
      const pagos = (p.pagos || []).map((q) => `${plata(q.monto * fac)} ${tx("en", "in")} ${y + q.anio - p.anio}`).join(tx(" y ", " and "));
      return tx(`Pagas ${pagos}. Te la entregan en ${y + p.entrega - p.anio} y ahí vale ${plata(p.valorEntrega * fac)}. ${p.renta > 0.5 ? `Desde la entrega te paga ${plata(p.renta * fac)} al mes.` : f.prFinal === "usa" ? "Es para vivir: no te paga renta." : "No le pusiste renta."}`, `You pay ${pagos}. It's delivered in ${y + p.entrega - p.anio}, worth ${plata(p.valorEntrega * fac)} then. ${p.renta > 0.5 ? `From delivery it pays you ${plata(p.renta * fac)} a month.` : "No rent entered."}`); }
    const m = leer(montoTxt), rd = pct(f.rend !== "" ? f.rend : rendDef), pr = Number(f.recibe) / 100;
    if (!(m > 0)) return tx("Escribe cuánto vas a poner.", "Enter how much you'll put in.");
    if (!Number.isFinite(rd)) return tx("Escribe cuánto rinde al año.", "Enter the yearly return.");
    const anual = m * rd / 100, rdTxt = String(rd).replace(".", ",");
    return pr > 0 ? tx(`${plata(m)} al ${rdTxt} % al año rinden ${plata(anual)} al año. De eso te llegan ${plata(anual * pr)} al año, que son ${plata(anual * pr / 12)} al mes. La tabla muestra la cifra al mes.`, `${plata(m)} at ${rd}% a year earn ${plata(anual)} a year. You receive ${plata(anual * pr)} a year, which is ${plata(anual * pr / 12)} a month. The table shows the monthly figure.`)
      : tx(`${plata(m)} al ${rdTxt} % al año rinden ${plata(anual)} al año. No te llega nada al mes: todo se reinvierte.`, `${plata(m)} at ${rd}% a year earn ${plata(anual)} a year. Nothing reaches you monthly: it's all reinvested.`);
  };
  const error = (txt) => setAviso({ ok: false, txt });
  // Editar algo creado en la tabla: abre el mismo formulario del paso 2 con sus datos, en su año. Al guardar, reemplaza la misma fila.
  const formDeNueva = (q, fc) => { const mil = (v) => (Number(v) > 0.5 ? miles(Math.round(Number(v) * fc)) : ""), num = (v) => (v == null || v === "" ? "" : String(v).replace(".", ",")), pr = q.pr;
    if (!pr) return { tipo: "nueva", nombre: q.nombre || "", preset: q.preset || "custom", prTipo: "simple", monto: mil(q.monto), rend: num(q.rendimientoNomPct), recibe: String(q.pctRecibe != null ? q.pctRecibe : 100) };
    return { tipo: "nueva", nombre: q.nombre || "", preset: "fincaRaiz", prTipo: pr.tipo || "lote", prPlazo: String(pr.plazo != null ? pr.plazo : 2), prValE: num(pr.valEntregaPct), prValA: num(pr.valAnualPct), prRenta: mil(pr.rentaMensual), prFinal: pr.final === "vende" ? "vende" : Number(pr.rentaMensual) > 0.5 ? "arrienda" : "usa", prVendeEn: String(pr.vendeEn || 0), prRepite: pr.repite ? "si" : "no", prDestino: pr.destino || "reinvierte",
      prValor: mil(pr.valor), prCuota: num(pr.cuotaPct != null ? pr.cuotaPct : 30), prMeses: String(pr.meses || 12), prLote: mil(pr.lote), prM2: pr.m2 ? String(pr.m2) : "", prCostoM2: mil(pr.costoM2) }; };
  const editarNueva = (k) => { const q = nuevas[k]; if (!q || q._apagada) return; const j = Math.min(N - 1, Math.max(0, (Math.round(Number(q.anio)) || 1) - 1));
    setSel(j); setF({ ...FORM0, ...formDeNueva(q, ((cuenta[j] || {}).factorHoy) || 1) }); setEdita(k); setEditaR(null); setAviso(null);
    if (typeof document !== "undefined") setTimeout(() => { const el = document.getElementById("f10-editando"); if (el && el.scrollIntoView) el.scrollIntoView({ behavior: "smooth", block: "center" }); }, 60); };
  const ponNueva = (x) => { const k = edita; if (k != null && nuevas[k] && !nuevas[k]._apagada) { pon((p) => ({ nuevas: (p.nuevas || []).map((q, i) => (i === k ? x : q)) })); setEdita(null); return true; } pon((p) => ({ nuevas: [...(p.nuevas || []), x] })); return false; };
  const agregar = () => {
    if (f.tipo === "deuda" && f.deudaModo === "parte") { const id = deudasVivas.some((d) => d.id === f.deuda) ? f.deuda : (deudasVivas[0] || {}).id; if (!id) return error(tx(`No hay deudas por pagar en ${y}.`, `No debts to pay in ${y}.`));
      const dd = deudasVivas.find((d) => d.id === id) || {}; if (dd.unica || !((dd.cuotaMes || 0) > 0.5)) return error(tx("Esta deuda no tiene cuota: se paga de una vez. Escoge «Toda».", "This debt has no installment: pay it in full."));
      const mA = leer(f.deudaMonto); if (!(mA > 0.5)) return error(tx("Escribe cuánto abonas.", "Enter the amount."));
      pon((p) => { const o = { ...(p.abonosDeuda || {}) }, q = { ...(o[id] || {}) }; q[t] = mA / fac; o[id] = q; return { abonosDeuda: o }; }); up({ deuda: "", deudaMonto: "" });
      return setAviso({ ok: true, txt: tx(`Listo: en ${y} abonas ${plata(mA)} a ${dd.nombre}. Baja lo que debes; si con eso la terminas de pagar, su cuota deja de salir. Queda en rojo en la lista de lo que haces con tu plata.`, `Done: in ${y} you pay ${plata(mA)} toward ${dd.nombre}.`) }); }
    if (f.tipo === "deuda") { const id = deudasVivas.some((d) => d.id === f.deuda) ? f.deuda : (deudasVivas[0] || {}).id; if (!id) return error(tx(`No hay deudas por pagar en ${y}.`, `No debts to pay in ${y}.`)); pon((p) => ({ pagarDeudas: { ...(p.pagarDeudas || {}), [id]: y } })); up({ deuda: "" }); return setAviso({ ok: true, txt: tx(`Listo: pagas esa deuda en ${y} y su cuota deja de salir.`, `Done: you pay off that debt in ${y} and its installment stops.`) }); }
    if (esPR) { const xp = armarPropiedadRaiz(f, t, fac), pp = leerPropiedadRaiz(xp, N); if (pp.vacio) return error(tx("Escribe lo que cuesta para poder crearla.", "Enter what it costs to create it."));
      if (!xp.nombre) xp.nombre = pp.nombre; const eraE = ponNueva(xp); setAbre((a) => ({ ...a, inv: true })); up({ nombre: "", prValor: "", prLote: "", prM2: "", prCostoM2: "", prRenta: "" });
      return setAviso({ ok: true, txt: eraE ? tx(`Listo: guardaste los cambios de «${xp.nombre}». La tabla ya los muestra.`, `Done: changes to "${xp.nombre}" saved.`) : tx(`Listo: creaste «${xp.nombre}» en ${y}. Ya está en la tabla, marcada en amarillo.`, `Done: you created "${xp.nombre}" in ${y}. It's in the table, highlighted in yellow.`) }); }
    const m = leer(montoTxt);
    if (!(m > 0)) return error(tx("Escribe cuánto vas a poner, o toca «Usar todo lo que queda».", "Enter how much, or tap \"Use all that's left\"."));
    // 30-nov-2026 (Santiago: "si invertí 1.000 MM, ¿por qué dice que me sobran 1.129?"). La lista mostraba CIBEST, pero lo guardado
    // era lo último elegido en otro año (una inversión que ese año ya no existe): el aporte quedaba sin inversión y no restaba.
    // Si lo elegido no está en la lista de este año, se usa la que se ve (la primera).
    if (f.tipo === "suma") { const id = opsSuma.some((o) => o[0] === f.activo) ? f.activo : (opsSuma[0] || [])[0]; if (!id) return error(tx(`No hay inversiones para invertirles más en ${y}.`, `No investments to add to in ${y}.`));
      if (editaR != null && reinv[editaR]) { const kR = editaR; pon((p) => ({ reinversiones: (p.reinversiones || []).map((q, i) => (i === kR ? { ...q, activoId: id, monto: m / fac } : q)) })); setEditaR(null); up({ monto: "", montoT: false });
        return setAviso({ ok: true, txt: tx(`Listo: guardaste el cambio. Ahora le inviertes ${plata(m)} en ${y}.`, `Done: change saved. You now invest ${plata(m)} in ${y}.`) }); }
      const res = sumarEn(id, m); up({ monto: "", montoT: false }); setAbre((a) => ({ ...a, inv: true }));
      return setAviso({ ok: true, txt: `${tx("Listo:", "Done:")} ${txtSumar(res, m)}` }); }
    // Con un nombre que ya existe en el escenario no se crea otra: la plata se le suma a esa.
    if (yaExiste) { const res = sumarEn(yaExiste.id, m); up({ nombre: "", monto: "", montoT: false, rend: "", esOtra: false }); setAbre((a) => ({ ...a, inv: true }));
      return setAviso({ ok: true, txt: tx(`Listo: ya tenías «${res.nombre}» en este escenario, así que no se creó otra: ${txtSumar(res, m)}`, `Done: you already had "${res.nombre}" in this scenario, so no new one was created: ${txtSumar(res, m)}`) }); }
    const nombre = f.nombre.trim() || (f.preset === "custom" ? tx("Inversión nueva", "New investment") : (presetsLista().find((q) => q[0] === f.preset) || [])[1]);
    const x = { nombre, preset: f.preset, monto: m / fac, anio: t, fuente: "venta", pctRecibe: Number(f.recibe) };
    if ((mismoNombre && f.esOtra) || (edita != null && nuevas[edita] && nuevas[edita].distinta)) x.distinta = true; // es otra aparte con el mismo nombre: no se ofrece unirlas
    const rd = pct(f.rend); if (Number.isFinite(rd)) x.rendimientoNomPct = rd; else if (f.preset === "custom") return error(tx("Escribe cuánto esperas que rinda al año.", "Enter the yearly return you expect."));
    const eraE = ponNueva(x); setAbre((a) => ({ ...a, inv: true })); up({ nombre: "", monto: "", montoT: false, rend: "", esOtra: false });
    if (eraE) return setAviso({ ok: true, txt: tx(`Listo: guardaste los cambios de «${nombre}». La tabla ya los muestra.`, `Done: changes to "${nombre}" saved.`) });
    setAviso({ ok: true, txt: tx(`Listo: creaste «${nombre}» en ${y} con ${plata(m)}. Ya tiene su fila en «Tus inversiones», marcada en amarillo como «Nueva»${x.pctRecibe > 0 ? ", y lo que te paga ya suma en «Ingresos al mes»." : ". Como elegiste que no te llegue nada al mes, crece pero no cambia lo que te entra."}`, `Done: you created "${nombre}" in ${y} with ${plata(m)}. It has its own row under "Your investments", highlighted as "New"${x.pctRecibe > 0 ? ", and what it pays already adds to your monthly income." : ". Since nothing reaches you monthly, it grows but doesn't change your income."}`) });
  };

  // ── Paso 1: las filas ──
  const cels = (vals, o = {}) => soloSel(vals.map((v, j) => <Celda key={j} j={j} v={v} sel={j === sel} {...o} {...(o.cada ? o.cada(v, j) : {})} />));
  const suma = (rows) => AN.map((_, j) => rows.reduce((s, x) => s + x.v[j], 0));
  // 6-dic-2026 (Santiago: "en la creación de gastos o ingresos futuros eso no está bien desarrollado"; "hice esto y solo creó una lista";
  // "debería poder crear un ingreso nuevo, un gasto nuevo desde cero que no esté asociado a nada, como sí puede estar asociado a un activo
  // que empieza a rentar"). Ya no hay una lista aparte: se crea dentro del bloque Ingresos o Gastos, queda como un renglón más de la tabla
  // con su año de inicio y fin, y se edita o elimina desde ese renglón. Un ingreso puede venir de una inversión (se va si la vendes).
  const fuIng = (cfg.futuros || {}).ingresos || [], fuGas = (cfg.futuros || {}).gastos || [];
  const activosLqv = (r.activos || []).filter((a) => a && a.id && a.nombre && !String(a.id).startsWith("c_"));
  const nombreActivo = (id) => (activosLqv.find((a) => a.id === id) || (r.vendidos || []).find((a) => a && a.id === id) || {}).nombre || "";
  const futDeFila = (x, campo) => { const esI = campo === "ingresosTerminan", m = String(x.id).match(esI ? /^fut_(\d+)$/ : /^gfut_(\d+)_/); if (!m) return null;
    const k = Number(m[1]), lista = esI ? fuIng : fuGas, o = lista[k]; return k < lista.length && o ? { k, o, esI } : { deDatos: true, esI }; };
  const quitarFut = (tipo, k) => pon((p) => { const f0 = { ingresos: [], activos: [], gastos: [], ...(p.futuros || {}) }; return { futuros: { ...f0, [tipo]: (f0[tipo] || []).filter((_, z) => z !== k) } }; });
  const editarFut = (esI, k, o) => setLqv(esI ? { tipo: "ingreso", k, nombre: o.nombre || "", mensual: miles(Math.round(Number(o.mensual) || 0)), desde: String(Math.round(Number(o.desde)) || 1), hasta: o.hasta ? String(Math.round(Number(o.hasta))) : "", activoId: o.activoId || "", origen: o.activoId ? "activo" : "nuevo" }
    : { tipo: "gasto", k, nombre: o.nombre || "", mensual: miles(Math.round((Number(o.anual) || 0) / 12)), desde: String(Math.round(Number(o.desde)) || 1), hasta: o.anios ? String((Math.round(Number(o.desde)) || 1) + Math.round(Number(o.anios)) - 1) : "" });
  const pasarAlActivo = (k, o) => { const aid = o.activoId, d = Math.round(Number(o.desde)) || 1, m = Number(o.mensual) || 0, nomA = nombreActivo(aid);
    pon((p) => { const ra = { ...(p.rentasAnio || {}) }, q = { ...(ra[aid] || {}) }; q[d] = m; ra[aid] = q; const f0 = { ingresos: [], activos: [], gastos: [], ...(p.futuros || {}) };
      return { rentasAnio: ra, futuros: { ...f0, ingresos: (f0.ingresos || []).filter((_, z) => z !== k) } }; });
    setAbre((a) => ({ ...a, ing: true, inv: true, bie: true, rei: true }));
    setHecho(tx(`Listo: «${o.nombre}» quedó como la renta de ${nomA}: ${plata(m)} al mes desde ${AN[d - 1]} (pesos de hoy), en Ingresos, en «Rentas de tus activos». Si el activo ya tenía una renta, esta la reemplaza y no se suma.`, `Done: from ${AN[d - 1]} ${nomA} pays ${plata(m)}/mo in its own row.`)); };
  const guardarFut = () => { if (!lqv) return; const m = leer(lqv.mensual), d = Number(lqv.desde) || 1, h0 = lqv.hasta === "" || lqv.hasta == null ? null : Number(lqv.hasta), h = h0 && h0 >= d ? h0 : null, nom = String(lqv.nombre || "").trim();
    const esG = lqv.tipo === "gasto", k = lqv.k, aid = !esG ? lqv.activoId || "" : "";
    if (!esG && lqv.origen === "activo" && !aid) { setLqvErr(tx("Escoge de cuál inversión sale.", "Pick the investment.")); return; }
    if (!(m > 0) || (!nom && !aid)) { setLqvErr(!(m > 0) ? tx("Escribe cuánto es al mes.", "Enter the monthly amount.") : tx("Escribe un nombre.", "Enter a name.")); return; }
    // 6-dic-2026 (Santiago: "agregué un ingreso nuevo, la renta del local, y el sistema no me dejó asociarlo a un activo existente…
    // fácilmente genero duplicidad"; "dos veces me quedó el mismo ingreso"). Un ingreso que sale de una inversión no es un renglón aparte:
    // es lo que esa inversión te paga desde ese año (cfg.rentasAnio). Reemplaza lo que pagaba, no se suma, y va en el renglón del activo.
    if (aid) {
      const nomA = nombreActivo(aid) || nom;
      pon((p) => { const ra = { ...(p.rentasAnio || {}) }, q = { ...(ra[aid] || {}) }; q[d] = m; ra[aid] = q;
        const out = { rentasAnio: ra };
        if (k != null) { const f0 = { ingresos: [], activos: [], gastos: [], ...(p.futuros || {}) }; out.futuros = { ...f0, ingresos: (f0.ingresos || []).filter((_, z) => z !== k) }; }
        return out; });
      setAbre((a) => ({ ...a, ing: true, inv: true, bie: true, rei: true })); irA("f10-tabla");
      setHecho(tx(`Listo: desde ${AN[d - 1]}, ${nomA} genera una renta de ${plata(m)} al mes (pesos de hoy). Aparece en Ingresos, en «Rentas de tus activos», y se cuenta una sola vez. Si el activo ya tenía una renta, esta la reemplaza desde ese año.`, `Done: from ${AN[d - 1]} ${nomA} pays you ${plata(m)}/mo. It's in ${nomA}'s row, not a separate income.`));
      setLqv(null); setLqvErr(""); return;
    }
    pon((p) => { const f0 = { ingresos: [], activos: [], gastos: [], ...(p.futuros || {}) }, campo = esG ? "gastos" : "ingresos", lista = [...(f0[campo] || [])], prev = k != null ? lista[k] || {} : {};
      let nuevo;
      if (esG) { nuevo = { ...prev, nombre: nom, anual: m * 12, desde: d }; delete nuevo.anios; if (h) nuevo.anios = h - d + 1; }
      else { nuevo = { ...prev, nombre: nom, mensual: m, desde: d }; delete nuevo.hasta; if (h) nuevo.hasta = h; if (lqv.activoId) nuevo.activoId = lqv.activoId; else delete nuevo.activoId; }
      if (k != null && k < lista.length) lista[k] = nuevo; else lista.push(nuevo);
      return { futuros: { ...f0, [campo]: lista } }; });
    setAbre((a) => ({ ...a, [esG ? "gas" : "ing"]: true })); irA("f10-tabla");
    const cuando = `${d <= 1 && primerAnioEsHoy() ? tx("desde hoy", "from today") : tx(`desde ${AN[Math.max(1, d) - 1]}`, `from ${AN[Math.max(1, d) - 1]}`)}${h ? tx(` hasta ${AN[h - 1]}`, ` until ${AN[h - 1]}`) : ""}`;
    setHecho(tx(`Listo: «${nom}» ${esG ? "sale" : "entra"} ${cuando}. Es un renglón más del bloque ${esG ? "Gastos" : "Ingresos"} y cuenta en el resultado de cada año.`, `Done: "${nom}" ${cuando}. It's now a row in ${esG ? "Expenses" : "Income"}.`)); setLqv(null); setLqvErr(""); };
  const formFut = (tipo) => { const esG = tipo === "gasto", abierto = lqv && lqv.tipo === tipo;
    if (demo) return null;
    if (!abierto) return null;
    const editando = lqv.k != null;
    // 6-dic-2026 (Santiago: "si voy a crear un ingreso nuevo y no está asociado a nada, es nuevo, listo… si voy a invertir en una bodega o
    // pagar una deuda completa, ponerlo ahí y asociarlo a lo que es"; "demos sentido y lógica a los procesos"). Primero se decide de dónde sale.
    if (!esG && !editando && !lqv.origen) {
      const opc = (titulo, txt, origen, color) => <button type="button" onClick={() => setLqv((p) => ({ ...p, origen, activoId: "" }))} style={{ flex: "1 1 260px", textAlign: "left", minHeight: 44, border: `2px solid ${color}`, borderRadius: 10, background: "transparent", color: C.tx, padding: "12px 14px", cursor: "pointer", display: "flex", flexDirection: "column", gap: 4 }}><span style={{ fontSize: 14, fontWeight: 700 }}>{titulo}</span><span style={{ fontSize: 13, color: C.tx2, lineHeight: 1.45 }}>{txt}</span></button>;
      return <div id="f10-nuevo-ingreso" style={{ border: `2px solid ${C.gn}`, borderRadius: 12, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: C.tx }}>{tx("Un ingreso nuevo: ¿sale de algo que ya tienes?", "New income: does it come from something you have?")}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {opc(tx("No, es algo nuevo", "No, it's new"), tx("Una pensión, un trabajo, una ayuda, un negocio que empieza. Queda como un ingreso más.", "A pension, a job, help. It becomes another income."), "nuevo", C.gn)}
          {opc(tx("Sí, de una inversión que tengo", "Yes, from an investment I have"), tx("Un local o apartamento que empieza a rentar, una inversión que empieza a pagarte. Va en el renglón de esa inversión, para no contarlo dos veces.", "A property that starts renting. It goes in that investment's row."), "activo", C.am)}
        </div>
        <div><button type="button" style={lnk} onClick={() => { setLqv(null); setLqvErr(""); }}>{tx("Cancelar", "Cancel")}</button></div>
      </div>;
    }
    const conActivo = !esG && (lqv.origen === "activo" || !!lqv.activoId);
    return <div id={"f10-nuevo-" + tipo} style={{ border: `2px solid ${esG ? C.rd : C.gn}`, borderRadius: 12, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: C.tx }}>{editando ? (esG ? tx("Cambiar este gasto", "Edit this expense") : tx("Cambiar este ingreso", "Edit this income")) : esG ? tx("Un gasto nuevo en este escenario", "A new expense in this scenario") : conActivo ? tx("Una inversión que empieza a pagarte", "An investment that starts paying you") : tx("Un ingreso nuevo", "New income")}</div>
      <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>{esG ? tx("Ej.: la universidad de un hijo, un carro, un arriendo. Escoge el año en que empieza y, si tiene, en el que termina. Solo cambia este escenario: tu página Gastos no se toca.", "E.g. college, a car, rent. Pick the start and end year. Only this scenario changes.") : conActivo ? tx("Escoge la inversión, cuánto te paga al mes y desde qué año.", "Pick the investment, how much it pays and from which year.") : tx("Ej.: una pensión, un trabajo nuevo, una ayuda. Escoge el año en que empieza y, si tiene, en el que termina. Si es una inversión que ya tienes y empieza a rentar, eso es del paso 1: toca el año en su renglón. Solo cambia este escenario: tu página Ingresos no se toca.", "E.g. a pension, a new job. If it's an investment you already own that starts paying, that's step 1.")}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
        {conActivo ? <Campo etiqueta={tx("¿De cuál inversión?", "Which investment?")}><Sel id="f10-lqv-activo" value={lqv.activoId || ""} on={(v) => setLqv((p) => ({ ...p, activoId: v }))} ops={[["", tx("Escoge una", "Pick one")], ...activosLqv.map((a) => [a.id, a.nombre])]} /></Campo> : null}
        <Campo etiqueta={esG ? tx("¿Qué gasto?", "Which expense?") : conActivo ? tx("Nombre (opcional)", "Name (optional)") : tx("¿Qué ingreso?", "Which income?")}><Txt id="f10-lqv-nombre" value={lqv.nombre} on={(v) => setLqv((p) => ({ ...p, nombre: v }))} ph={esG ? tx("Ej.: Universidad de Emilio", "E.g. College") : tx("Ej.: Pensión", "E.g. Pension")} /></Campo>
        <Campo etiqueta={tx("¿Cuánto al mes? (pesos de hoy)", "How much a month? (today's money)")}><Txt id="f10-lqv-mensual" value={lqv.mensual} on={(v) => setLqv((p) => ({ ...p, mensual: v }))} ph="0" plataIn /></Campo>
        <Campo etiqueta={tx("Empieza en", "Starts in")}><Sel id="f10-lqv-desde" value={String(lqv.desde || 1)} on={(v) => setLqv((p) => ({ ...p, desde: v, hasta: p.hasta && Number(p.hasta) < Number(v) ? "" : p.hasta }))} ops={AN.map((a, q) => [String(q + 1), q === 0 && primerAnioEsHoy() ? tx(`${a} (hoy)`, `${a} (now)`) : String(a)])} /></Campo>
        {conActivo ? null : <Campo etiqueta={tx("Termina en", "Ends in")}><Sel id="f10-lqv-hasta" value={lqv.hasta == null ? "" : String(lqv.hasta)} on={(v) => setLqv((p) => ({ ...p, hasta: v }))} ops={[["", tx("Sigue siempre", "Never ends")], ...AN.map((a, q) => [String(q + 1), String(a)]).filter((_, q) => q + 1 >= (Number(lqv.desde) || 1))]} /></Campo>}
      </div>
      {!esG && lqv.activoId ? (() => { const aid = lqv.activoId, nomA = nombreActivo(aid), fila = M.act.find((x) => x.id === aid), hoyPaga = fila ? fila.v[0] || 0 : 0;
        const deIng = (user.ingresos || []).filter((i) => i && i.activoId === aid && i.sim !== false);
        return <div id="f10-lqv-activo-nota" style={{ fontSize: 13, color: C.tx, lineHeight: 1.5, background: "rgba(245,158,11,0.08)", borderLeft: `3px solid ${C.am}`, borderRadius: 6, padding: "8px 10px" }}>
          {tx(`Esto va en el renglón de ${nomA}: desde el año que escojas, ${nomA} te paga lo que escribas. No se suma a otro ingreso: reemplaza lo que pagaba. Sigue mientras lo tengas; si lo vendes en el escenario, se va con la venta.`, `This goes in ${nomA}'s row: from that year it pays what you enter. It replaces what it paid; it isn't added.`)}
          {hoyPaga > 0.5 ? <div style={{ marginTop: 4 }}>{tx(`Hoy ${nomA} ya te paga ${plata(hoyPaga)} al mes.`, `Today ${nomA} already pays ${plata(hoyPaga)}/mo.`)}</div> : null}
          {deIng.length ? <div style={{ marginTop: 4, color: C.rd }}>{tx(`Ojo: en tu página Ingresos ya tienes ${deIng.map((i) => `«${i.nombre || i.categoria}»`).join(", ")} conectado a ${nomA}. Si es el mismo ingreso, no lo crees otra vez: cambia su valor o su año allá.`, `Note: your Income page already has ${deIng.map((i) => i.nombre).join(", ")} linked to ${nomA}.`)}</div> : null}
        </div>; })() : null}
      {lqvErr ? <div role="alert" style={{ fontSize: 13, color: C.rd }}>{lqvErr}</div> : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <button type="button" style={btn1} onClick={guardarFut}>{editando ? tx("Guardar cambios", "Save changes") : esG ? tx("Agregar el gasto", "Add the expense") : tx("Agregar el ingreso", "Add the income")}</button>
        <button type="button" style={lnk} onClick={() => { setLqv(null); setLqvErr(""); }}>{tx("Cancelar", "Cancel")}</button></div>
    </div>; };
  // 14-dic-2026 (Santiago: «quiero volver a poner que renta en años futuros donde ya está en cero y no me deja»). Si la fecha de fin
  // viene de la página Ingresos/Egresos, borrarla del escenario no basta (vuelve a aplicar): hay que dejar dicho «sigue».
  const filaTerminaSimple = (x, campo, etq) => { const dato = !x.key && x.dato ? x.dato : null, key = x.key || dato, raw = key ? (cfg[campo] || {})[key] : null,
      finDato = key ? (finD[campo === "ingresosTerminan" ? "ingresos" : "gastos"] || {})[key] || null : null,
      fin = raw === "sigue" ? null : (Number(raw) || finDato || null), finDePagina = !!fin && !(Number(raw) > 0),
      pagina = campo === "ingresosTerminan" ? "Ingresos" : "Gastos";
    const quitarFin = () => pon((p) => { const o = { ...(p[campo] || {}) }; if (finDato) o[key] = "sigue"; else delete o[key]; return { [campo]: o }; });
    const tipoF = campo === "ingresosTerminan" ? "ingreso" : "gasto", itF = key ? (tipoF === "ingreso" ? mapa.ingresos : mapa.gastos).find((q) => q.key === key) : null, abiertaI = !!itF && puedeDatos && fic && fic.tipo === tipoF && fic.id === x.id;
    const fu = !x.key ? futDeFila(x, campo) : null, rangoFu = (d, h) => (h ? tx(`de ${AN[d - 1] || ""} a ${AN[h - 1] || ""}`, `${AN[d - 1] || ""}–${AN[h - 1] || ""}`) : tx(`desde ${AN[d - 1] || ""}`, `from ${AN[d - 1] || ""}`));
    const jIni = x.v.findIndex((v) => v > 0.5);
    const txtSub = dato ? (fin ? `${tx(`Empieza en ${AN[jIni] || ""}`, `Starts in ${AN[jIni] || ""}`)} · ${etq} ${AN[fin - 1]}` : tx(`Empieza en ${AN[jIni] || ""} · viene de tu página ${campo === "ingresosTerminan" ? "Ingresos" : "Egresos"} · toca un año para terminarlo en este escenario`, `Starts in ${AN[jIni] || ""} · from your ${campo === "ingresosTerminan" ? "Income" : "Expenses"} page · tap a year to end it in this scenario`))
      : !key ? (fu && fu.o ? <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}><b style={{ color: C.am }}>{tx("Nuevo en este escenario", "New in this scenario")}</b>{" · "}{tx(`${plata(fu.esI ? Number(fu.o.mensual) || 0 : (Number(fu.o.anual) || 0) / 12)} al mes en pesos de hoy`, `${plata(fu.esI ? Number(fu.o.mensual) || 0 : (Number(fu.o.anual) || 0) / 12)}/mo in today's money`)}{" · "}{fu.esI ? rangoFu(Math.round(Number(fu.o.desde)) || 1, fu.o.hasta ? Math.round(Number(fu.o.hasta)) : null) : rangoFu(Math.round(Number(fu.o.desde)) || 1, fu.o.anios ? (Math.round(Number(fu.o.desde)) || 1) + Math.round(Number(fu.o.anios)) - 1 : null)}{fu.esI ? (fu.o.activoId && nombreActivo(fu.o.activoId) ? tx(` · unido a ${nombreActivo(fu.o.activoId)}, pero en un renglón aparte`, ` · linked to ${nombreActivo(fu.o.activoId)}, in a separate row`) : tx(" · no está unido a ninguna inversión", " · not linked to any investment")) : ""}
        {!demo && fu.esI && fu.o.activoId && nombreActivo(fu.o.activoId) ? <button type="button" style={{ ...lnk, color: C.am }} onClick={() => pasarAlActivo(fu.k, fu.o)}>{tx(`Pasarlo al renglón de ${nombreActivo(fu.o.activoId)} (para no contarlo dos veces)`, `Move it to ${nombreActivo(fu.o.activoId)}'s row`)}</button> : null}
        {demo ? null : <><button type="button" style={lnk} onClick={() => { setLqvErr(""); editarFut(fu.esI, fu.k, fu.o); irA("f10-proyecta"); }}>{tx("Cambiar", "Edit")}</button><button type="button" style={lnk} onClick={() => quitarFut(fu.esI ? "ingresos" : "gastos", fu.k)}>{tx("Eliminar", "Delete")}</button></>}</span>
      : fu && fu.deDatos ? tx(`Empieza más adelante · viene de tu página ${fu.esI ? "Ingresos" : "Gastos"} (ahí lo cambias)`, `Starts later · from your ${fu.esI ? "Income" : "Expenses"} page`) : tx("Empieza más adelante", "Starts later")) : fin ? `${etq} ${AN[fin - 1]}` : tx("Toca un año para terminarlo", "Tap a year to end it");
    const sigueBtn = fin && key && !demo ? <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>{finDePagina ? tx(` · fecha puesta en tu página ${pagina}`, ` · date set on your ${pagina} page`) : ""}{" · "}
      <button type="button" style={lnk} onClick={quitarFin}>{tx(`Que siga hasta ${AN[N - 1]}`, `Keep it until ${AN[N - 1]}`)}</button></span> : null;
    // 30-nov-2026 (Santiago: "¿por qué uno no puede editar en el creador de escenarios los gastos…? solo deja terminar o eliminar";
    // "por ejemplo disminuye arriendo y no me deja"). Cambiar el valor al mes en este escenario, desde hoy o desde un año: desde hoy va
    // en cfg.gastoHoy / cfg.ingresoHoy; desde un año siguiente (solo gastos) en cfg.gastoCambia. Egresos e Ingresos no se tocan.
    const esG = campo === "gastosTerminan", hoyCampo = esG ? "gastoHoy" : "ingresoHoy", cHoy = key ? (cfg[hoyCampo] || {})[key] : null, cAn = esG && key && !dato ? (cfg.gastoCambia || {})[key] : null;
    const abiertoV = vtaEd === "vg:" + key;
    const guardarV = () => { const val = Math.max(0, leer(vtaTxt)), desde = Number(vgDesde) || 1;
      pon((p) => { const h = { ...(p[hoyCampo] || {}) }, cg = { ...(p.gastoCambia || {}) }; delete h[key]; delete cg[key];
        if (desde <= 1) h[key] = val; else cg[key] = { desde, mensual: val };
        return esG ? { [hoyCampo]: h, gastoCambia: cg } : { [hoyCampo]: h }; });
      setVtaEd(null); };
    // Restablecer: quita del escenario el valor, el cambio desde un año y el fin; vuelve a lo de la página (también su fecha de fin).
    const cambiado = !!key && (raw != null || cHoy != null || !!cAn);
    const restablecer = () => { pon((p) => { const h = { ...(p[hoyCampo] || {}) }, cg = { ...(p.gastoCambia || {}) }, te = { ...(p[campo] || {}) }; delete h[key]; delete cg[key]; delete te[key];
        return esG ? { [hoyCampo]: h, gastoCambia: cg, [campo]: te } : { [hoyCampo]: h, [campo]: te }; });
      setVtaEd(null); setHecho(tx(`Listo: ${x.nombre} quedó como en tu página ${pagina}. Si fue un error, toca «Deshacer».`, `Done: ${x.nombre} is back to your ${pagina} page values.`)); };
    const editarV = key && !demo ? <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>{" · "}
      {!abiertoV && cHoy != null ? <span style={{ color: C.am }}>{dato ? tx(`En este escenario: ${plata(Number(cHoy) || 0)} al mes en pesos de hoy`, `In this scenario: ${plata(Number(cHoy) || 0)}/mo in today's money`) : tx(`En este escenario: ${plata(Number(cHoy) || 0)} al mes desde ${AN[0]}`, `In this scenario: ${plata(Number(cHoy) || 0)}/mo from ${AN[0]}`)}{itF && itF.mensual != null ? tx(` (en tu página ${pagina}: ${plata(Math.round(Number(itF.mensual) || 0))} al mes)`, ` (on your ${pagina} page: ${plata(Math.round(Number(itF.mensual) || 0))}/mo)`) : ""}</span> : null}
      {!abiertoV && cAn ? <span style={{ color: C.am }}>{tx(`En este escenario cambia desde ${AN[(Number(cAn.desde) || 1) - 1]}`, `In this scenario it changes from ${AN[(Number(cAn.desde) || 1) - 1]}`)}</span> : null}
      {abiertoV ? <>
        <Txt id={"f10-vg-" + key} value={vtaTxt} on={setVtaTxt} ph="0" plataIn />
        <span style={{ fontSize: 12, color: C.tx2 }}>{dato ? tx("al mes en pesos de hoy (sube con la inflación hasta que empieza)", "a month in today's money") : tx("al mes en pesos de hoy, desde", "a month in today's money, from")}</span>
        {dato ? null : esG ? <Sel id={"f10-vg-desde-" + key} value={String(vgDesde)} on={(v) => setVgDesde(v)} ops={AN.map((a, k) => [String(k + 1), String(a)])} /> : <span style={{ fontSize: 12, color: C.tx2 }}>{AN[0]}</span>}
        <button type="button" style={{ ...btn2, minHeight: 44 }} onClick={guardarV}>{tx("Guardar", "Save")}</button>
        <button type="button" style={lnk} onClick={() => setVtaEd(null)}>{tx("Cancelar", "Cancel")}</button></>
        : <button type="button" style={lnk} aria-label={`${tx("Cambiar el valor al mes de", "Change the monthly amount of")} ${x.nombre}`} onClick={() => { setVtaEd("vg:" + key); setVgDesde(cAn ? String(cAn.desde) : "1"); setVtaTxt(miles(Math.round(cHoy != null ? Number(cHoy) : dato ? Number(x.hoyMes) || 0 : (x.v[0] || 0)))); }}>{tx("Cambiar el valor al mes", "Change the monthly amount")}</button>}
      {!abiertoV && cambiado ? <><b style={{ color: C.am }}>{tx("Cambiado en este escenario", "Changed in this scenario")}</b><button type="button" style={lnk} onClick={restablecer}>{tx(`Restablecer como en tu página ${pagina}`, `Reset to your ${pagina} page`)}</button></> : null}</span> : null;
    return <div key={x.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}><Fila hijo nombre={itF ? nombreFic(x.nombre, tipoF, x.id) : x.nombre} sub={<>{txtSub}{sigueBtn}{editarV}{marca(itF, tipoF, x.id)}</>}
      celdas={cels(x.v, { caja: true, cada: (v, j) => ({ tag: fin === j + 1 ? tx("Termina", "Ends") : (!key || dato) && j > 0 && v > 0.5 && x.v[j - 1] < 0.5 ? tx("Empieza", "Starts") : "", tagColor: C.rd, aria: `${tx("Terminar", "End")} ${x.nombre} ${tx("en", "in")} ${AN[j]}`,
        onClick: !key || j === 0 || demo || (dato && j <= jIni) ? undefined : fin === j + 1 ? quitarFin : () => pon((p) => ({ [campo]: { ...(p[campo] || {}), [key]: j + 1 } })) }) })} />{abiertaI ? fichaItem(tipoF, itF) : null}</div>; };

  // 14-dic-2026 (Santiago: «pésimo… botones raros con nombres raros, no es algo fácil práctico»; «si deseo prender el 2031 con esta
  // inversión no se pone el valor»). Ingresos y egresos de tus páginas: el renglón dice en una línea cómo está y tiene un solo botón,
  // «Editar». Tocar «Editar» o cualquier casilla abre el mismo panel: cuánto al mes, hasta qué año y Guardar. Nada cambia sin Guardar.
  const hoyY = anioCal(1); // el año 1 del escenario (su año base)
  const itemDe = (key, esG) => { if (!key) return null;
    if (!esG) { const l = user.ingresos || []; for (let k = 0; k < l.length; k++) if (l[k] && claveIngreso(l, k) === key) return l[k]; return null; }
    for (const [cat, items] of Object.entries(user.gastos || user.gas || {})) for (let k = 0; k < (items || []).length; k++) if (items[k] && claveGasto(cat, items, k) === key) return items[k];
    return null; };
  const mensualPagina = (it) => (it ? conHoyDeEscenarios(() => montoPromedioMensual({ ...it, desdeAnio: undefined, hastaAnio: undefined })) * (String(it.moneda || "").toUpperCase() === "USD" ? (trmUsable(user.trm) || 0) : 1) : 0);
  const filaTermina = (x, campo, etq) => { const dato = !x.key && x.dato ? x.dato : null, key = x.key || dato;
    if (!key || demo) return filaTerminaSimple(x, campo, etq);
    const esG = campo === "gastosTerminan", pagina = esG ? "Gastos" : "Ingresos", tipoF = esG ? "gasto" : "ingreso", hoyCampo = esG ? "gastoHoy" : "ingresoHoy";
    const it = itemDe(key, esG), itF = (esG ? mapa.gastos : mapa.ingresos).find((q) => q.key === key) || null, abiertaI = !!itF && puedeDatos && fic && fic.tipo === tipoF && fic.id === x.id;
    // Fin que trae la página: la fecha de fin y, en lo que empieza más adelante, «¿Hasta qué año?». t = año en que ya no está.
    const finA = (finD[esG ? "gastos" : "ingresos"] || {})[key] || null, hA = dato ? Math.round(Number(it && it.hastaAnio)) || 0 : 0;
    const finPag = [finA, hA > 0 ? hA - hoyY + 2 : null].filter((v) => v && v >= 1).reduce((m, v) => (m == null || v < m ? v : m), null);
    const raw = (cfg[campo] || {})[key], finEf = raw === "sigue" ? null : Number(raw) > 0 ? Number(raw) : finPag;
    const startJ = dato ? Math.max(0, Math.min(N - 1, Math.round(Number(it && it.desdeAnio)) - hoyY || Math.max(0, x.v.findIndex((v) => v > 0.5)))) : 0;
    const lastJ = finEf && finEf - 2 < N - 1 ? finEf - 2 : N - 1;
    const orig = mensualPagina(it) || Number(x.hoyMes) || 0, cHoy = (cfg[hoyCampo] || {})[key], cAn = esG && !dato ? (cfg.gastoCambia || {})[key] : null;
    const valEsc = cHoy != null ? Number(cHoy) || 0 : orig, cambiado = raw != null || cHoy != null || !!cAn;
    const rango = lastJ < startJ ? tx("no entra en este escenario", "not in this scenario") : startJ === 0 && lastJ === N - 1 ? tx("todos los años", "every year") : tx(`de ${AN[startJ]} a ${AN[lastJ]}`, `${AN[startJ]}–${AN[lastJ]}`);
    const linea = <>{`${plata(valEsc)} ${tx("al mes en pesos de hoy", "a month in today's money")} · ${rango}`}{cAn ? ` · ${tx(`desde ${AN[(Number(cAn.desde) || 1) - 1]}: ${plata(Number(cAn.mensual) || 0)} al mes`, `from ${AN[(Number(cAn.desde) || 1) - 1]}: ${plata(Number(cAn.mensual) || 0)}/mo`)}` : ""}
      {cambiado ? <> · <b style={{ color: C.am }}>{tx("Cambiado en este escenario", "Changed in this scenario")}</b></> : finPag && finEf === finPag ? ` · ${tx(`termina en ${AN[finPag - 2] || AN[0]} según tu página ${pagina}; para que siga en este escenario, toca Editar`, `ends in ${AN[finPag - 2] || AN[0]} as set on your ${pagina} page; tap Edit to extend it`)}` : null}</>;
    const abierto = edF && edF.key === key;
    const abrir = () => setEdF({ key, val: miles(Math.round(valEsc)), desde: cAn ? String(cAn.desde) : "1", hasta: lastJ >= N - 1 ? "fin" : String(Math.max(startJ, lastJ)) });
    const guardar = () => { const val = Math.max(0, leer(edF.val)), desde = Number(edF.desde) || 1, hasta = edF.hasta;
      pon((p) => { const h = { ...(p[hoyCampo] || {}) }, cg = { ...(p.gastoCambia || {}) }, te = { ...(p[campo] || {}) };
        delete h[key]; delete cg[key];
        if (esG && !dato && desde > 1) cg[key] = { desde, mensual: val }; else if (Math.abs(val - orig) >= 1) h[key] = val;
        const endT = hasta === "fin" ? null : Number(hasta) + 2;
        if (endT == null || endT > N) { if (finPag) te[key] = "sigue"; else delete te[key]; }
        else if (finPag && endT === finPag) delete te[key]; else te[key] = endT;
        return esG ? { [hoyCampo]: h, gastoCambia: cg, [campo]: te } : { [hoyCampo]: h, [campo]: te }; });
      setEdF(null); setHecho(tx(`Listo: guardaste ${x.nombre} en este escenario. Tu página ${pagina} no cambia.`, `Done: ${x.nombre} saved in this scenario. Your ${pagina} page doesn't change.`)); };
    const volver = () => { pon((p) => { const h = { ...(p[hoyCampo] || {}) }, cg = { ...(p.gastoCambia || {}) }, te = { ...(p[campo] || {}) }; delete h[key]; delete cg[key]; delete te[key];
        return esG ? { [hoyCampo]: h, gastoCambia: cg, [campo]: te } : { [hoyCampo]: h, [campo]: te }; });
      setEdF(null); setHecho(tx(`Listo: ${x.nombre} quedó como en tu página ${pagina}, con su valor y sus años.`, `Done: ${x.nombre} is back to your ${pagina} page.`)); };
    const anios = AN.map((a, j) => [String(j), String(a)]).filter(([j]) => Number(j) >= startJ);
    const panel = abierto ? <div id={"f10-editar-" + key} style={{ marginLeft: 14, border: `1px solid ${C.bd2}`, borderRadius: 10, padding: 14, background: C.bg, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}><div style={{ fontSize: 15, fontWeight: 600, color: C.tx }}>{x.nombre} {tx("en este escenario", "in this scenario")}</div>
        <button type="button" style={lnk} onClick={() => setEdF(null)}>{tx("Cerrar", "Close")}</button></div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end" }}>
        <Campo etiqueta={esG ? tx("¿Cuánto pagas al mes? (pesos de hoy)", "How much do you pay a month? (today's money)") : tx("¿Cuánto recibes al mes? (pesos de hoy)", "How much do you receive a month? (today's money)")}>
          <Txt id={"f10-ed-val-" + key} value={edF.val} on={(v) => setEdF((e) => ({ ...e, val: v }))} ph="0" w={180} plataIn /></Campo>
        {esG && !dato ? <Campo etiqueta={tx("¿Desde qué año aplica este valor?", "From which year does this amount apply?")}><Sel id={"f10-ed-desde-" + key} value={edF.desde} on={(v) => setEdF((e) => ({ ...e, desde: v }))} ops={AN.map((a, j) => [String(j + 1), j === 0 ? (primerAnioEsHoy() ? tx(`Desde hoy (${a})`, `From today (${a})`) : tx(`Desde ${a}`, `From ${a}`)) : String(a)])} /></Campo> : null}
      </div>
      <div style={{ fontSize: 12, color: C.tx2 }}>{tx(`En tu página ${pagina}: ${plata(orig)} al mes.`, `On your ${pagina} page: ${plata(orig)}/mo.`)}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end" }}>
        <Campo etiqueta={tx("¿Desde qué año?", "From which year?")}><div style={{ fontSize: 14, color: C.tx, minHeight: 44, display: "flex", alignItems: "center" }}>{dato ? tx(`${AN[startJ]} · lo cambias en tu página ${pagina}`, `${AN[startJ]} · change it on your ${pagina} page`) : primerAnioEsHoy() ? tx(`Desde hoy (${AN[0]})`, `From today (${AN[0]})`) : tx(`Desde ${AN[0]}`, `From ${AN[0]}`)}</div></Campo>
        <Campo etiqueta={tx("¿Hasta qué año?", "Until which year?")}><Sel id={"f10-ed-hasta-" + key} value={edF.hasta} on={(v) => setEdF((e) => ({ ...e, hasta: v }))} ops={[...anios.filter(([j]) => Number(j) < N - 1), ["fin", tx(`Hasta el final (${AN[N - 1]})`, `Until the end (${AN[N - 1]})`)]]} /></Campo>
      </div>
      {finPag ? <div style={{ fontSize: 13, color: C.tx, lineHeight: 1.5 }}>{tx(`En tu página ${pagina} termina en ${AN[finPag - 2] || AN[0]}. Lo que elijas aquí vale solo para este escenario; tus otros escenarios y tu página ${pagina} no cambian.`, `On your ${pagina} page it ends in ${AN[finPag - 2] || AN[0]}. What you choose here applies only to this scenario.`)}</div> : null}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", borderTop: `1px solid ${C.bd2}`, paddingTop: 12 }}>
        <button type="button" style={btn1} onClick={guardar}>{tx("Guardar", "Save")}</button>
        <button type="button" style={btn2} onClick={() => setEdF(null)}>{tx("Cancelar", "Cancel")}</button>
        <span style={{ flex: 1 }} />
        {cambiado ? <button type="button" style={lnk} onClick={volver}>{tx(`Volver a lo de mi página ${pagina}`, `Back to my ${pagina} page`)}</button> : null}
      </div></div> : null;
    return <div key={x.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <Fila hijo nombre={itF ? nombreFic(x.nombre, tipoF, x.id) : x.nombre}
        sub={<><span>{linea}</span>{" "}<button type="button" style={{ ...btn2, minHeight: 36, padding: "0 12px", marginTop: 4 }} aria-expanded={!!abierto} onClick={() => (abierto ? setEdF(null) : abrir())}>{tx("Editar", "Edit")}</button>{marca(itF, tipoF, x.id)}</>}
        celdas={cels(x.v, { caja: true, cada: (v, j) => ({ tag: finEf && finEf === j + 1 && j > startJ ? tx("Termina", "Ends") : dato && j === startJ && j > 0 ? tx("Empieza", "Starts") : "", tagColor: C.rd, aria: `${tx("Editar", "Edit")} ${x.nombre} ${AN[j]}`,
          onClick: () => (abierto ? setEdF(null) : abrir()) }) })} />
      {panel}{abiertaI ? fichaItem(tipoF, itF) : null}</div>; };
  const estadoInv = (id) => { const a = mapa.activos[id], p = [a.ingresos.length ? tx("ingreso", "income") : "", a.gastos.length ? tx("gasto", "expense") : "", a.deudas.length ? tx("deuda", "debt") : ""].filter(Boolean), n0 = a.ingresos.length + a.gastos.length + a.deudas.length;
    const con = n0 ? `${n0} ${n0 === 1 ? tx("conexión", "connection") : tx("conexiones", "connections")}: ${p.join(", ")}` : "";
    return a.sugeridos.length ? `${con ? con + " · " : ""}${a.sugeridos.length === 1 ? tx("hay 1 sin conectar que parece de esta inversión", "1 loose item looks like it belongs here") : tx(`hay ${a.sugeridos.length} sin conectar que parecen de esta inversión`, `${a.sugeridos.length} loose items look like they belong here`)}` : con || tx("Sin conexiones · ver su ficha", "No connections · open its record"); };
  // 28-nov-2026 (Santiago: "si en Patrimonio la Ford vale 220 millones, ¿por qué aquí la pone en 193?"; "el primer año debe tomar la realidad
  // de hoy"). Las casillas de valor muestran con cuánto EMPIEZA cada año: la primera es lo que tienes hoy, igual que en Patrimonio.
  // Lo que se crea ese mismo año (no existía al empezar) muestra cómo termina el año.
  const valeDe = (x, j) => { const ini = j === 0 ? (deHoy.has(x.id) ? valorHoy(x.id) : 0) : x.val[j - 1]; return ini > 0.5 ? { vale: ini, valeTxt: j === 0 ? tx("Hoy", "Today") : tx("Al empezar el año", "At year start") } : { vale: x.val[j], valeTxt: tx("Al terminar el año", "At year end") }; };
  const sumaVale = (rows, j) => rows.reduce((t0, x) => t0 + valeDe(x, j).vale, 0), txtVale = (rows, j) => (rows.every((x) => valeDe(x, j).valeTxt === valeDe(rows[0], j).valeTxt) ? valeDe(rows[0], j).valeTxt : tx("Al empezar el año", "At year start"));
  const filaInv = (x) => { const esHoy = deHoy.has(x.id), vt = ventaDe(x.id), refC = ((r.ciclosDetalle || []).find((c) => c.id === x.id) || {}).ref,
      // 28-nov-2026 (Santiago: "¿cómo elimino por ejemplo Lote y construcción?"). Un negocio de propiedad raíz creado sin nombre no traía «Apagar»:
      // se buscaba por nombre y el nombre lo pone el motor. Ahora se ubica por la referencia a la inversión que lo creó.
      kn = String(x.id).startsWith("nueva_") ? Number(String(x.id).slice(6)) : /^n\d+$/.test(String(refC || "")) ? Number(String(refC).slice(1)) : esHoy ? -1 : nuevas.findIndex((q) => q && q.pr && (q.nombre === x.nombre || !String(q.nombre || "").trim()));
    const nv = kn >= 0 ? nuevas[kn] : null, an = nv ? (Math.round(Number(nv.anio)) || 1) : 0, jp = x.v.findIndex((v) => v > 0.5), tr = tramos[x.id] || {}, trA = Object.keys(tr).map(Number).sort((a, b) => a - b), rt = retiros[x.id] || {}, rtA = Object.keys(rt).map(Number).filter((q) => Number(rt[q]) > 0.5).sort((a, b) => a - b), esRei = sonReinv.has(x.id);
    // 27-nov-2026 (Santiago: "le debo invertir 600 millones para construir la bodega en 2027, pero no lo veo como un aporte o gasto"). Lo que le
    // inviertes a una inversión se marca en su renglón, en el año en que lo haces: no es un gasto, es plata que pasa de tu capital a esa inversión.
    const apX = reinv.filter((q) => q && q.activoId === x.id && Number(q.monto) > 0.5), apA = (j1) => apX.filter((q) => (Math.round(Number(q.anio)) || 1) === j1).reduce((t0, q) => t0 + Number(q.monto) * (((cuenta[j1 - 1]) || {}).factorHoy || 1), 0);
    const seVende = nv && nv.pr && nv.pr.final === "vende", fin = plata(x.val[N - 1]);
    // 26-nov-2026 (Santiago: "Ledger, IBKR, Meteora rentan pero el dinero se reinvierte… aparecen las casillas vacías"). La que no paga
    // al mes muestra lo que vale cada año (así se ve crecer) y dice cuánto crece.
    const noPaga = jp < 0 && x.val.some((v) => v > 0.5), jc = x.val.findIndex((v, j) => j > 0 && v > 0.5 && x.val[j - 1] > 0.5), crecePct = jc > 0 && x.val[jc] - x.cr[jc] > 0.5 ? x.cr[jc] / (x.val[jc] - x.cr[jc]) * 100 : null;
    const esBien = BIENES.has(x.clase);
    const rentaLigada = M.ing.some((q) => q.activoId === x.id), reinvierte = noPaga ? ` · ${rentaLigada ? tx("su renta va en Ingresos, en «Rentas de tus activos»; aquí ves su valor", "its income is under Income; here you see its value") : esBien ? tx("no tiene un ingreso ligado", "no income linked to it") : tx("no te paga al mes: lo que rinde se reinvierte", "no monthly income: its return is reinvested")}${crecePct != null && Math.abs(crecePct) > 0.05 ? ` (${crecePct > 0 ? tx("crece", "grows") : tx("baja", "falls")} ${(Math.round(Math.abs(crecePct) * 10) / 10).toLocaleString("es-CO")} % ${tx("al año", "a year")})` : ""}` : "";
    const nota = esHoy ? `${tx("Vale hoy", "Worth today")} ${plata(valorHoy(x.id))}${vt ? ` · ${tx("la vendes al empezar", "you sell it at the start of")} ${AN[vt - 1]}` : ""}${trA.length ? ` · ${esRei ? tx("te paga al mes desde", "pays you monthly from") : !(x.v[0] > 0.5) ? tx("empieza a rentar en", "starts paying in") : tx("lo que paga cambia en", "its income changes in")} ${trA.map((q) => AN[q - 1]).join(", ")}${tx(" (ese ingreso está unido a esta inversión, en este renglón)", " (that income is linked to this investment, in this row)")}` : ""}${rtA.length ? ` · ${tx("retiras una parte en", "you withdraw part in")} ${rtA.map((q) => AN[q - 1]).join(", ")}` : ""}${apX.length ? ` · ${[...new Set(apX.map((q) => Math.round(Number(q.anio)) || 1))].sort((a, b) => a - b).map((j1) => `${tx("le inviertes", "you invest")} ${plata(apA(j1))} ${tx("en", "in")} ${AN[j1 - 1]}`).join(" · ")}` : ""}${esRei && !noPaga ? ` · ${tx("lo que te paga sale de la inversión", "what it pays comes out of the investment")}` : ""}${reinvierte}${!vt && !trA.length && !noPaga && !esRei ? ` · ${tx("toca un año para venderla o cambiar lo que paga", "tap a year to sell it or change what it pays")}` : ""}${vt && dec[x.id]?.dePatrimonio && !venceEnPatrimonio(x.id) ? ` · ${tx("venta estimada en Patrimonio: en este escenario la puedes mover de año o quitar", "estimated sale from Net worth: you can move or remove it in this scenario")}` : ""}`
      : nv && nv.reservaDisponible ? tx(`Tu Reserva disponible · se llena cada mes con lo que le mandas (paso 3, «Lo que te sobra cada mes») · al empezar el año siguiente pasa completa a tu capital disponible, para que decidas qué hacer; lo que no uses sigue pasando`, `Your available reserve · fills monthly · at the start of next year it moves to your available capital so you decide`)
      : an ? `${tx("Inversión nueva de", "New investment from")} ${AN[an - 1]}${seVende ? ` · ${tx("negocio que se vende", "a deal you sell")}` : jp >= 0 ? ` · ${tx("te paga", "pays you")} ${plata(x.v[jp] * 12)} ${tx("al año desde", "a year from")} ${AN[jp]}` : ` · ${tx("no paga al mes", "no monthly income")}`} · ${tx("vale", "worth")} ${fin} ${tx("al terminar", "at the end of")} ${AN[N - 1]}`
        : `${tx("Vale", "Worth")} ${fin} ${tx("al terminar", "at the end of")} ${AN[N - 1]}${reinvierte}`;
    const abierta = esHoy && act && act.id === x.id;
    return <div key={x.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <Fila hijo nombre={esHoy && mapa.activos[x.id] ? nombreFic(x.nombre, "inv", x.id) : x.nombre} sub={esHoy && puedeDatos && mapa.activos[x.id] ? <>{nota}{!demo && invCambiada(x.id) ? <>{" · "}<b style={{ color: C.am }}>{tx("Cambiada en este escenario", "Changed in this scenario")}</b>{" · "}<button type="button" style={{ ...lnk, padding: "4px 2px", fontSize: 12 }} onClick={() => restablecerInv(x.id, x.nombre)}>{tx("Restablecer como en Patrimonio", "Reset to your Assets values")}</button></> : null} · <button type="button" style={{ ...lnk, padding: "4px 2px", fontSize: 12, color: mapa.activos[x.id].sugeridos.length ? C.am : C.tx2 }} onClick={() => abreFic("inv", x.id)}>{estadoInv(x.id)}</button></> : an && !demo ? <>{nota} <button type="button" style={{ ...lnk, padding: "4px 2px", fontSize: 12 }} aria-label={`${tx("Editar", "Edit")} ${x.nombre}`} onClick={() => editarNueva(kn)}>{tx("Editar", "Edit")}</button> · <button type="button" style={{ ...lnk, padding: "4px 2px", fontSize: 12 }} aria-label={`${tx("Eliminar", "Delete")} ${x.nombre}`} onClick={() => { apagarNueva(kn); setEdita(null); setHecho(tx(`Eliminaste «${x.nombre}». Su plata vuelve a tu capital disponible de ${AN[an - 1]}. Si fue un error, toca «Deshacer el último cambio».`, `You turned off "${x.nombre}". Its money returns to your ${AN[an - 1]} available capital. If it was a mistake, tap \"Undo the last change\".`)); }}>{tx("Eliminar", "Delete")}</button></> : nota} pill={an ? `${tx("Nueva", "New")} · ${AN[an - 1]}` : ""}
        celdas={cels(x.v, { caja: true, cada: (v, j) => ({ ...(noPaga || esRei ? valeDe(x, j) : { vale: 0 }), monto: esHoy && vt === j + 1 ? 0 : Number(rt[j + 1]) > 0.5 ? Number(rt[j + 1]) * (((cuenta[j]) || {}).factorHoy || 1) : apA(j + 1) > 0.5 ? apA(j + 1) : 0, tag: esHoy && vt === j + 1 ? tagVenta(x.id) : Number(rt[j + 1]) > 0.5 ? tx("Retiras", "Withdraw") : apA(j + 1) > 0.5 ? tx("Le inviertes", "You invest") : tr[j + 1] != null ? (esRei ? tx("Recibes", "Receive") : tx("Cambia", "Changes")) : an === j + 1 ? tx("Nueva", "New") : "", tagColor: (tr[j + 1] != null || Number(rt[j + 1]) > 0.5 || apA(j + 1) > 0.5 || an === j + 1) && !(esHoy && vt === j + 1) ? C.am : C.gn, aria: esHoy ? `${tx("Abrir opciones de", "Open options for")} ${x.nombre} ${tx("en", "in")} ${AN[j]}` : undefined,
          onClick: !esHoy || demo ? undefined : () => { setAct(act && act.id === x.id && act.j === j ? null : { id: x.id, j }); up({ rentaNueva: tr[j + 1] != null ? miles(Math.round(tr[j + 1] * ixA(j) + ((x.co && x.co[j]) || 0))) : "", retiro: Number(rt[j + 1]) > 0.5 ? miles(Math.round(rt[j + 1] * ((cuenta[j] || {}).factorHoy || 1))) : "", invMonto: apA(j + 1) > 0.5 ? miles(Math.round(apA(j + 1))) : "", invRenta: "", invDesde: "", invHasta: "" }); } }) })} />
      {lineaActivo(x, noPaga)}
      {fic && fic.tipo === "inv" && fic.id === x.id && puedeDatos ? fichaInversion(x) : null}
      {abierta ? opciones({ x, j: act.j, vt, tr, rt, esRei, apA }) : null}
      {/* Solo si la venta o el retiro siguen en el escenario (Deshacer o Empezar de cero los quitan). Los ids del motor: «venta_<id>» en el
          primer año, «<id>_retiro» para un retiro y «<id>» para una venta de un año siguiente (Codex, PR 192). */}
      {notaVenta && notaVenta.id === x.id && !abierta && (notaVenta.tipo === "retiro" ? Number(rt[notaVenta.j + 1]) > 0.5 : vt === notaVenta.j + 1) ? (() => { const jn = notaVenta.j, cj = cuenta[jn] || {}, ids = notaVenta.tipo === "retiro" ? [x.id + "_retiro"] : ["venta_" + x.id, x.id], l = (cj.llegan || []).find((q) => q && ids.includes(q.id)), yv = AN[jn];
        return <div role="status" style={{ margin: "0 0 4px 14px", maxWidth: 1060, border: `1px solid ${C.gn}`, borderRadius: 10, padding: "10px 14px", background: "rgba(0,200,5,0.06)", display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontSize: 14, color: C.tx, lineHeight: 1.5 }}>{notaVenta.tipo === "retiro" ? tx(`Retiras de ${x.nombre} en ${yv}.`, `You withdraw from ${x.nombre} in ${yv}.`) : tx(`Vendes ${x.nombre} en ${yv}.`, `You sell ${x.nombre} in ${yv}.`)} {l && l.monto > 0.5 ? tx(`Te llegan ${plata(l.monto)} a tu capital disponible de ${yv}.`, `${plata(l.monto)} goes to your ${yv} available capital.`) : tx(`Lo que recibes queda en tu capital disponible de ${yv}.`, `What you get goes to your ${yv} available capital.`)} {tx("Puedes seguir vendiendo; al final repartes la plata de cada año en el paso 2.", "Keep selling if you want; at the end, allocate each year's money in step 2.")}</span>
          <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" style={btn2} onClick={() => { setNotaVenta(null); elegirAnio(jn); irA("f10-capital"); }}>{tx(`Repartir la plata de ${yv}`, `Allocate ${yv} money`)}</button>
            <button type="button" style={lnk} onClick={() => setNotaVenta(null)}>{tx("Seguir en la tabla", "Stay in the table")}</button></span>
        </div>; })() : null}</div>; };

  function opciones({ x, j, vt, tr, rt = {}, esRei, apA = () => 0 }) {
    const yy = AN[j], vendida = vt === j + 1, ya = vt && vt <= j + 1, cap = (cuenta[j] || {}).porInvertir || 0;
    // 29-dic-2026: quitar una venta que viene de Patrimonio deja «no se vende» en ESTE escenario (Patrimonio no cambia);
    // moverla de año conserva el precio estimado.
    const vender = () => { pon((p) => { const o = { ...(p.decisiones || {}) }, d0 = dec[x.id] || {}; const conPrecio = Number(d0.precio) > 0 ? { precio: d0.precio } : {}; if (vendida) { if (vencimientosPatrimonio(user)[x.id]) o[x.id] = { accion: "continua" }; else delete o[x.id]; } else o[x.id] = j === 0 ? { accion: "vende", ...conPrecio } : { accion: "termina", desde: j + 1, ...conPrecio }; return { decisiones: o }; }); setAct(null);
      setNotaVenta(vendida ? null : { id: x.id, j, tipo: "venta" }); };
    const tramo = (val) => { pon((p) => { const o = { ...(p.rentasAnio || {}) }, q = { ...(o[x.id] || {}) }; if (val == null) delete q[j + 1]; else q[j + 1] = val / ixA(j); o[x.id] = q; return { rentasAnio: o }; }); setAct(null); };
    // 26-nov-2026 (Santiago: "¿y si uno quiere disponer de esa renta en algún año o hacer un retiro?"). En una inversión que se
    // reinvierte: recibir plata de ella cada mes desde un año, o retirar una parte en un año. Las dos salen de la inversión.
    const facJ = (cuenta[j] || {}).factorHoy || 1, hayRet = Number(rt[j + 1]) > 0.5, rindeMes = (x.cr[j] || 0) / 12 + (x.v[j] || 0), valeJ = x.val[j] || 0;
    const retirar = (val) => { pon((p) => { const o = { ...(p.retirosActivos || {}) }, q = { ...(o[x.id] || {}) }; if (val == null) delete q[j + 1]; else q[j + 1] = val / facJ; o[x.id] = q; return { retirosActivos: o }; }); setAct(null);
      setNotaVenta(val != null ? { id: x.id, j, tipo: "retiro" } : null); };
    // 14-dic-2026: un cambio puesto en otro año se puede mover a este sin quitarlo primero (se guardan en pesos de hoy).
    const mover = (campo, k) => { pon((p) => { const o = { ...(p[campo] || {}) }, q = { ...(o[x.id] || {}) }; q[j + 1] = q[k]; delete q[k]; o[x.id] = q; return { [campo]: o }; }); setAct(null); };
    const otros = (obj, campo, txtDe) => Object.keys(obj).map(Number).filter((k) => k !== j + 1 && obj[k] != null).map((k) => <div key={campo + k} style={{ fontSize: 12, color: C.tx2, display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>{txtDe(k)}<button type="button" style={lnk} onClick={() => mover(campo, k)}>{tx(`Moverlo a ${yy}`, `Move it to ${yy}`)}</button></div>);
    const opB = esRei
      ? <Op letra="B" titulo={tx(`Recibir plata de ella cada mes`, `Get money from it every month`)} txt={ya ? tx("No aplica: ya está vendida ese año.", "N/A: it's already sold that year.") : tx(`Retiras dinero del valor de la inversión, como en un fondo o un CDT. Desde ${yy} recibes ese monto cada mes mientras el saldo alcance. En ${yy} rinde cerca de ${plata(rindeMes)} al mes; si retiras más, el saldo disminuye hasta agotarse. Si es un negocio o un inmueble que genera renta sin consumir su valor, registra esa renta en Patrimonio, con su año de inicio y de finalización.`, `You take money out of what the investment is worth, as from a fund or a CD. From ${yy} you receive it every month and every following year, while it lasts. In ${yy} it earns about ${plata(rindeMes)} a month: take more and the investment shrinks until it runs out. If it is a business or a rental that pays you without being used up, don't use this: enter that income in Assets, with the year it starts and ends.`)}>
          {ya ? null : <><Campo etiqueta={tx(`Desde ${yy} recibes al mes`, `From ${yy} you receive monthly`)}><Txt id="f10-renta-nueva" value={f.rentaNueva} on={(v) => up({ rentaNueva: v })} ph={tx("Ej.: 5.000.000", "E.g. 5,000,000")} w="100%" plataIn /></Campo>
            <button type="button" style={{ ...btn1, width: "100%" }} onClick={() => { if (f.rentaNueva !== "") tramo(leer(f.rentaNueva)); }}>{tx(`Recibir desde ${yy}`, `Receive from ${yy}`)}</button>
            {onIrPatrimonio ? <button type="button" style={lnk} onClick={onIrPatrimonio}>{tx("Registrar la renta en Patrimonio (negocio o inmueble)", "Enter the income in Assets (business or property)")}</button> : null}
            {tr[j + 1] != null ? <button type="button" style={lnk} onClick={() => tramo(null)}>{tx("Quitar este cambio", "Remove this change")}</button> : null}
            {otros(tr, "rentasAnio", (k) => tx(`Ya tienes un cambio desde ${AN[k - 1]}: ${plata(Number(tr[k]) * ixA(k - 1))} al mes.`, `You have a change from ${AN[k - 1]}: ${plata(Number(tr[k]) * ixA(k - 1))}/mo.`))}</>}</Op>
      : null;
    const opRet = esRei
      ? <Op letra="C" titulo={tx(`Retirar una parte en ${yy}`, `Withdraw part in ${yy}`)} txt={ya ? tx("No aplica: ya está vendida ese año.", "N/A: it's already sold that year.") : j === 0 ? tx(`Los retiros se planean desde ${AN[1]}. Toca ${AN[1]} o un año siguiente en esta misma fila.`, `Withdrawals are planned from ${AN[1]}. Tap ${AN[1]} or a later year on this row.`) : tx(`Sacas una sola vez, al empezar ${yy}. Esa plata queda como capital disponible de ${yy} y el resto sigue invertido. Al terminar ${yy} la inversión vale ${plata(valeJ)}.`, `A one-time withdrawal at the start of ${yy}. That money becomes ${yy}'s available capital and the rest stays invested. At the end of ${yy} the investment is worth ${plata(valeJ)}.`)}>
          {ya || j === 0 ? null : <><Campo etiqueta={tx(`Cuánto retiras en ${yy}`, `How much you withdraw in ${yy}`)}><Txt id="f10-retiro" value={f.retiro} on={(v) => up({ retiro: v })} ph={tx("Ej.: 200.000.000", "E.g. 200,000,000")} w="100%" plataIn /></Campo>
            <button type="button" style={{ ...btn1, width: "100%" }} onClick={() => { const m = leer(f.retiro); if (m > 0) retirar(m); }}>{tx(`Retirar en ${yy}`, `Withdraw in ${yy}`)}</button>
            {hayRet ? <button type="button" style={lnk} onClick={() => retirar(null)}>{tx("Quitar este retiro", "Remove this withdrawal")}</button> : null}
            {otros(Object.fromEntries(Object.entries(rt).filter(([, v]) => Number(v) > 0.5)), "retirosActivos", (k) => tx(`Ya tienes un retiro en ${AN[k - 1]}.`, `You have a withdrawal in ${AN[k - 1]}.`))}</>}</Op>
      : null;
    return <div style={{ margin: "0 0 8px 14px", maxWidth: esRei ? 1400 : 1060, border: `1px solid ${C.am}`, borderRadius: 12, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 12, background: "rgba(245,158,11,0.05)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}><div style={{ fontSize: 15, fontWeight: 600, color: C.tx }}>{tx(`${x.nombre} en ${yy}: qué quieres hacer. Puedes hacer más de una cosa`, `${x.nombre} in ${yy}: what do you want to do? You can do more than one`)}</div><button type="button" style={lnk} onClick={() => setAct(null)}>{tx("Cerrar", "Close")}</button></div>
      {/* 28-nov-2026 (Santiago: "aquí uno debería poder poner o saber qué capital se tiene invertido, pero calcula un valor que no sé de
          dónde viene; yo no tengo hoy 426 millones en IBKR"). Lo de hoy, lo que se supone que rinde (se puede cambiar) y lo que valdría. */}
      {esRei ? (() => { const hoyV = valorHoy(x.id), base = j > 0 ? x.val[j - 1] : hoyV, pctA = base > 0.5 ? (x.cr[j] || 0) / base * 100 : 0, puesto = (cfg.crecHoy || {})[x.id],
        // 9-dic-2026 (Santiago: "pongo 2 % y vuelve a cargar 5.000.000 %"). El % salía de dividir lo que crece entre lo que quedaba: si la
        // inversión casi no tenía plata ese año (porque le sacabas cada mes), daba −71,5 % o 5.000.000 %. Se muestra la tasa que se usa.
        crecA = ((r.activos || []).find((a) => a.id === x.id) || {}).crec, pctUsa = puesto != null && puesto !== "" && Number.isFinite(Number(puesto)) ? Number(puesto) : crecA != null ? crecA * 100 : Math.abs(pctA) <= 500 ? pctA : null,
        pctTxt = pctUsa == null ? "—" : (Math.round(pctUsa * 10) / 10).toLocaleString("es-CO"), entraJ = valeJ - base - (x.cr[j] || 0), sobraPct = (Array.isArray(cfg.sobraDestinos) ? cfg.sobraDestinos : []).filter((d) => d && d.id === x.id).reduce((t0, d) => t0 + (Number(d.pct) || 0), 0), sobraTxt = (Math.round(sobraPct * 10) / 10).toLocaleString("es-CO");
        const ponRinde = (v) => { pon((p) => { const o = { ...(p.crecHoy || {}) }; if (v == null) delete o[x.id]; else o[x.id] = v; return { crecHoy: o }; }); up({ rinde: "" }); setHecho(v == null ? tx(`Listo: ${x.nombre} vuelve al rendimiento que supone la app.`, `Done: ${x.nombre} is back to the app's assumed return.`) : tx(`Listo: ${x.nombre} ahora rinde ${String(v).replace(".", ",")} % al año en este escenario. Todas sus casillas cambiaron con eso.`, `Done: ${x.nombre} now returns ${v}% a year in this scenario. All its cells changed.`)); };
        return <div id="f10-fondo-cuenta" style={{ border: `1px solid ${C.bd2}`, borderRadius: 10, padding: 14, background: C.bg, display: "flex", flexDirection: "column", gap: 6 }}>
          {j === 0 ? lin(tx("Hoy tienes invertido", "Invested today"), plata(hoyV), { fuerte: true }) : <>{lin(tx("Hoy tienes invertido", "Invested today"), plata(hoyV))}{lin(tx(`Al empezar ${yy} valdría`, `At the start of ${yy} it would be worth`), plata(base), { fuerte: true })}</>}
          {lin(tx(`+ Lo que rinde en ${yy}: ${pctTxt} % al año${puesto != null && puesto !== "" ? " (lo escribiste tú)" : " (lo supone la app; cámbialo abajo)"}`, `+ What it returns in ${yy}: ${pctTxt}% a year${puesto != null && puesto !== "" ? " (set by you)" : " (assumed by the app; change it below)"}`), plata(x.cr[j] || 0))}
          {/* 28-nov-2026 (Santiago, viendo IBKR crecer de 338 a 24.000 millones: "¿por qué la toma así, si no tengo todo ese dinero hoy? ¿de dónde saca
              esos valores?"). Además de rendir, a la inversión le entra plata cada año: lo que te sobra (regla del escenario) y lo que le inviertes. */}
          {/* Cada peso que entra, con su origen (lo anota el motor). Lo que no tenga origen anotado se dice como «otros movimientos». */}
          {(() => { const ents = (x.ent && x.ent[j]) || [], suma = ents.reduce((t0, q) => t0 + q.monto, 0), resto = entraJ - suma;
            const nomE = (q) => q.tipo === "sobra" ? tx(`${(Math.round((q.pct || 0) * 10) / 10).toLocaleString("es-CO")} % de lo que te sobra en ${yy} (regla guardada en este escenario)`, `${q.pct}% of your ${yy} surplus (rule saved in this scenario)`)
              : q.tipo === "sobraMes" ? tx(`De lo que te sobra al mes en ${yy}, lo que este escenario le abona`, `From your monthly surplus in ${yy}, what this scenario adds to it`)
              : q.tipo === "ciclo" ? tx(`Ganancia de «${q.de}», que este escenario reinvierte aquí`, `Profit from "${q.de}", reinvested here by this scenario`)
              : q.tipo === "apartado" ? tx(`Plata de tus ventas apartada para el aporte de ${AN[(q.para || 1) - 1] || ""}`, `Sale money set aside for the ${AN[(q.para || 1) - 1] || ""} contribution`)
              : q.tipo === "apartadoRinde" ? tx("Lo que rinde esa plata apartada", "Return on that set-aside money")
              : q.tipo === "apartadoSale" ? tx("Lo que rindió lo apartado vuelve a tu reserva", "Return on the set-aside money goes back to your reserve")
              : q.tipo === "pago" ? tx(`Pago de la compra en ${yy}`, `Purchase payment in ${yy}`)
              : tx(`Lo que le inviertes en ${yy}`, `What you invest in ${yy}`);
            return <>{ents.map((q, k0) => <div key={k0}>{lin(`${q.monto >= 0 ? "+" : "−"} ${nomE(q)}`, plata(Math.abs(q.monto)))}</div>)}
              {Math.abs(resto) > 1 ? lin(resto > 0 ? tx(`+ Otros movimientos de ${yy} (retiros o lo que te paga, ya descontados)`, `+ Other ${yy} movements`) : tx(`− Lo que sale de ella en ${yy} (retiros o lo que te paga)`, `− What leaves it in ${yy} (withdrawals or payouts)`), plata(Math.abs(resto))) : null}</>; })()}
          {lin(tx(`= Al terminar ${yy} valdría`, `= At the end of ${yy} it would be worth`), plata(valeJ), { fuerte: true, linea: true })}
          {sobraPct > 0 ? <div id="f10-sobra-regla" style={{ fontSize: 12, color: C.am, lineHeight: 1.5 }}>{tx(`En este escenario le mandas ${sobraTxt} % de lo que te sobra cada año. Por eso crece tanto: no es plata que tengas hoy, es la que le irías metiendo.`, `In this scenario you send it ${sobraTxt}% of each year's surplus. That is why it grows so much: it is not money you have today, it is what you would keep adding.`)} {demo ? null : <button type="button" style={{ ...lnk, color: C.am, padding: "4px 2px", fontSize: 12 }} onClick={() => { pon((p) => ({ sobraDestinos: (Array.isArray(p.sobraDestinos) ? p.sobraDestinos : []).filter((d) => d && d.id !== x.id) })); setHecho(tx(`Listo: lo que te sobra cada año ya no se va a ${x.nombre}. Queda en tu capital disponible. Si fue un error, toca «Deshacer el último cambio».`, `Done: your yearly surplus no longer goes to ${x.nombre}. It stays in your available capital. If it was a mistake, tap "Undo the last change".`)); }}>{tx("Dejar de mandarle lo que te sobra", "Stop sending it your surplus")}</button>}</div> : null}
          <div style={{ fontSize: 12, color: C.tx2, lineHeight: 1.5 }}>{tx("La primera casilla de la tabla es lo que tienes hoy; las demás, con cuánto empezaría cada año. Lo de hoy se cambia en Patrimonio.", "The first table cell is what you have today; the rest, what each year would start with. Today's value is changed in Net worth.")}</div>
          {demo ? null : <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
            <Campo etiqueta={tx("Cuánto crees que rinde al año (%)", "What you expect it to return a year (%)")}><Txt id="f10-rinde" value={f.rinde} on={(v) => up({ rinde: v })} ph={pctTxt} w={130} /></Campo>
            <button type="button" style={btn2} onClick={() => { const v = pct(f.rinde); if (Number.isFinite(v)) ponRinde(v); }}>{tx("Usar este rendimiento", "Use this return")}</button>
            {puesto != null && puesto !== "" ? <button type="button" style={lnk} onClick={() => ponRinde(null)}>{tx("Volver al que supone la app", "Back to the app's assumption")}</button> : null}</div>}</div>; })() : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "stretch" }}>
        <Op letra="A" titulo={vendida ? tx(`Ya la vendes en ${yy}`, `Already sold in ${yy}`) : esRei ? tx("Venderla o liquidarla completa", "Sell or liquidate all of it") : tx("Venderla o liquidarla", "Sell or liquidate it")} txt={ya && !vendida ? tx(`En este escenario la vendes al empezar ${AN[vt - 1]}. Puedes mover la venta a ${yy}.`, `In this scenario you sell it at the start of ${AN[vt - 1]}. You can move the sale to ${yy}.`) : tx(`Deja de pagarte desde ${yy}. Lo que recibes por ella queda como capital disponible de ${yy}, para invertirla o pagar deudas.`, `It stops paying you from ${yy}. What you get for it becomes ${yy}'s available capital, to invest or pay debts.`)}>
          <button type="button" style={{ ...btn2, width: "100%" }} onClick={vender}>{vendida ? tx("Quitar la venta", "Undo the sale") : ya ? tx(`Mover la venta a ${yy}`, `Move the sale to ${yy}`) : tx(`Venderla al empezar ${yy}`, `Sell at the start of ${yy}`)}</button></Op>
        {esRei ? <>{opB}{opRet}</> : <Op letra="B" titulo={tx("Que empiece a rentar o cambie lo que te paga", "Start paying or change what it pays")} txt={ya ? tx("No aplica: ya está vendida ese año.", "N/A: it's already sold that year.") : tx(`Úsala si sube o baja el arriendo, o si la remodelas. En ${yy} te paga ${plata(x.v[j])} al mes. Escribe el total que te pagará al mes desde ${yy}, antes de sus gastos: eso es lo que verás en Ingresos. Sus gastos conectados siguen en Gastos. Después sube cada año como tus ingresos.`, `Use it if the rent goes up or down, or if you remodel. In ${yy} it pays ${plata(x.v[j])} a month. Enter the total it will pay monthly from ${yy}, before its expenses: that is what Income will show. Its linked expenses stay in Expenses. Then it rises yearly like your income.`)}>
          {ya ? null : <><Campo etiqueta={tx(`Desde ${yy} te pagará al mes`, `From ${yy} it will pay monthly`)}><Txt id="f10-renta-nueva" value={f.rentaNueva} on={(v) => up({ rentaNueva: v })} ph={tx("Ej.: 20.000.000", "E.g. 20,000,000")} w="100%" plataIn /></Campo>
            <button type="button" style={{ ...btn1, width: "100%" }} onClick={() => { if (f.rentaNueva !== "") { const bruta = leer(f.rentaNueva), gc = (x.co && x.co[j]) || 0; tramo(bruta > 0.5 ? Math.max(1, bruta - gc) : 0); } }}>{tx("Aplicar", "Apply")}</button>
            {tr[j + 1] != null ? <button type="button" style={lnk} onClick={() => tramo(null)}>{tx("Quitar este cambio", "Remove this change")}</button> : null}
            {otros(tr, "rentasAnio", (k) => tx(`Ya tienes un cambio desde ${AN[k - 1]}: ${plata(Number(tr[k]) * ixA(k - 1))} al mes.`, `You have a change from ${AN[k - 1]}: ${plata(Number(tr[k]) * ixA(k - 1))}/mo.`))}</>}</Op>}
        {/* 27-nov-2026 (Santiago: "le invierto 600 millones al lote para construir y desde ahí recibo 8.500.000, pero no ve uno dónde invertir";
            "puedo recibir renta y además invertirle"; "esa inversión es una sola vez o varias veces"). Una sola opción: cuánto le inviertes
            ese año y, si con eso cambia, cuánto te paga y desde cuándo. Un aporte por año; se puede repetir en otros años. */}
        <Op letra={esRei ? "D" : "C"} titulo={tx("Invertirle más dinero", "Invest more money in it")} txt={ya ? tx("No aplica: ya está vendida ese año.", "N/A: it's already sold that year.") : `${tx(`Para construir, remodelar o agregarle plata. Sale de tu capital disponible de ${yy} y la inversión vale más: no es un gasto.`, `To build, remodel or add money. It comes out of ${yy}'s available capital and the investment is worth more: it is not an expense.`)} ${cap > 1 ? tx(`Tienes ${plata(cap)} por usar ese año.`, `You have ${plata(cap)} left to use that year.`) : tx("Ese año todavía no tienes capital por usar: aparece cuando vendes algo o te sobra plata.", "You have none to use that year yet: it appears when you sell something or have money left over.")} ${tx("Si le inviertes en varios años, repite esto en cada año.", "If you invest over several years, repeat this in each year.")}`}>
          {ya ? null : <><Campo etiqueta={tx(`Cuánto le inviertes en ${yy} (pesos de ${yy})`, `How much you invest in ${yy} (${yy} money)`)}><Txt id="f10-inv-monto" value={f.invMonto} on={(v) => up({ invMonto: v })} ph={tx("Ej.: 600.000.000", "E.g. 600,000,000")} w="100%" plataIn /></Campo>
            <Campo etiqueta={tx("¿Una sola vez o varios años?", "Once or over several years?")}><Sel id="f10-inv-hasta" value={f.invHasta || String(j + 1)} on={(v) => up({ invHasta: v })} ops={AN.map((a, q) => [String(q + 1), q === j ? tx(`Una sola vez, en ${a}`, `Once, in ${a}`) : tx(`Cada año, de ${yy} a ${a}`, `Every year, ${yy} to ${a}`)]).filter((_, q) => q >= j)} /></Campo>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 150px", minWidth: 0 }}><Campo etiqueta={tx("Con eso te pagará al mes (opcional)", "With that it will pay monthly (optional)")}><Txt id="f10-inv-renta" value={f.invRenta} on={(v) => up({ invRenta: v })} ph={tx("Ej.: 8.500.000", "E.g. 8,500,000")} w="100%" plataIn /></Campo></div>
              <div style={{ flex: "0 0 110px" }}><Campo etiqueta={tx("Desde", "From")}><Sel id="f10-inv-desde" value={f.invDesde || String(j + 1)} on={(v) => up({ invDesde: v })} ops={AN.map((a, q) => [String(q + 1), String(a)]).filter((_, q) => q >= j)} /></Campo></div></div>
            <button type="button" style={{ ...btn1, width: "100%" }} onClick={() => { const m = leer(f.invMonto), rta = f.invRenta === "" ? null : leer(f.invRenta), jd = Math.max(j, (Number(f.invDesde) || j + 1) - 1), jh = Math.min(N - 1, Math.max(j, (Number(f.invHasta) || j + 1) - 1));
              if (!(m > 0)) { setHecho(tx("Escribe cuánto le inviertes.", "Enter how much you invest.")); return; }
              pon((p) => { let l = p.reinversiones || [];
                // Un aporte por año: el mismo valor de hoy cada año (sube con la inflación). Si ese año ya tenía uno, se cambia su monto.
                for (let q0 = j; q0 <= jh; q0++) { const k0 = l.findIndex((q) => q && q.activoId === x.id && (Math.round(Number(q.anio)) || 1) === q0 + 1);
                  l = k0 >= 0 ? l.map((q, i) => (i === k0 ? { ...q, monto: m / facJ } : q)) : [...l, { activoId: x.id, monto: m / facJ, anio: q0 + 1, fuente: "venta" }]; }
                const out = { reinversiones: l };
                if (rta != null) { const o = { ...(p.rentasAnio || {}) }; o[x.id] = { ...(o[x.id] || {}), [jd + 1]: rta / ixA(jd) }; out.rentasAnio = o; }
                return out; });
              setAct(null); setSel(j); up({ invMonto: "", invRenta: "", invDesde: "", invHasta: "" });
              setHecho(tx(`Listo: ${jh > j ? `cada año de ${yy} a ${AN[jh]}` : `en ${yy}`} le inviertes ${plata(m)} a ${x.nombre}${jh > j ? " (sube con la inflación)" : ""}${rta != null ? `, y desde ${AN[jd]} te paga ${plata(rta)} al mes` : ""}. ${m > cap + 1 ? `Ojo: en ${yy} solo tenías ${plata(Math.max(0, cap))} por usar; revisa el paso 2 de ese año.` : "Quedó marcado en su renglón."}`, `Done: in ${yy} you invest ${plata(m)} in ${x.nombre}${rta != null ? `, and from ${AN[jd]} it pays ${plata(rta)} a month` : ""}. ${m > cap + 1 ? `Note: in ${yy} you only had ${plata(Math.max(0, cap))} to use; check step 2 for that year.` : "It is marked on its row."}`)); }}>{apA(j + 1) > 0.5 ? tx(`Cambiar lo que le inviertes en ${yy}`, `Change what you invest in ${yy}`) : tx(`Invertirle en ${yy}`, `Invest in ${yy}`)}</button>
            {apA(j + 1) > 0.5 ? <button type="button" style={lnk} aria-label={`${tx("Quitar el aporte de", "Remove the contribution of")} ${yy}`} onClick={() => { const k0 = reinv.findIndex((q) => q && q.activoId === x.id && (Math.round(Number(q.anio)) || 1) === j + 1); if (k0 >= 0) apagarAporte(k0); setAct(null); up({ invMonto: "", invRenta: "", invDesde: "", invHasta: "" }); setHecho(tx(`Quitaste el aporte de ${yy} a ${x.nombre}: esa plata vuelve a tu capital disponible de ${yy}. Si fue un error, toca «Deshacer el último cambio».`, `You removed the ${yy} contribution to ${x.nombre}: that money returns to your ${yy} available capital. If it was a mistake, tap \"Undo the last change\".`)); }}>{tx(`Quitar este aporte (hoy le inviertes ${plata(apA(j + 1))})`, `Remove this contribution (today you invest ${plata(apA(j + 1))})`)}</button> : null}</>}</Op>
        {((mapa.activos[x.id] || {}).deudas || []).map((dq, q0) => { const d = (r.deudas || []).find((o) => o.id === dq.id); if (!d) return null; const esPago = pagar[d.id] === AN[j], otro = pagar[d.id] && !esPago ? pagar[d.id] : null, letra = String.fromCharCode((esRei ? 69 : 68) + q0);
          return <Op key={d.id} letra={letra} titulo={tx(`Pagar su deuda: ${d.nombre}`, `Pay off its debt: ${d.nombre}`)} txt={ya ? tx("Si vendes la inversión, su deuda se paga con esa venta.", "If you sell the investment, its debt is paid with the sale.") : d.porVenta || d.ventaAnio ? tx("Esta deuda ya se paga con la venta de la inversión.", "This debt is already paid with the sale of the investment.") : tx(`Hoy debes ${plata(d.saldo || 0)}${dq.cuota > 0.5 ? ` y pagas ${plata(dq.cuota)} al mes` : ", sin cuota al mes"}. Si la pagas completa en ${yy}, lo que debas ese año sale de tu capital disponible de ${yy}${dq.cuota > 0.5 ? " y la cuota deja de salir" : ""}, y tu patrimonio deja de cargar esa deuda. No es lo mismo que invertirle: invertirle sube lo que vale; esto baja lo que debes.${otro ? ` Hoy está marcada para pagarse en ${otro}.` : ""}`, `You owe ${plata(d.saldo || 0)} today and pay ${plata(dq.cuota)} a month. If you pay it off in ${yy}, what you owe that year comes out of ${yy}'s available capital and the installment stops. This is not the same as investing in it: here what you owe goes down.${otro ? ` It is currently set to be paid in ${otro}.` : ""}`)}>
            {ya || d.porVenta || d.ventaAnio ? null : <button type="button" style={{ ...(esPago ? btn2 : btn1), width: "100%" }} aria-label={`${esPago ? tx("Quitar el pago de", "Remove the payoff of") : tx("Pagar", "Pay off")} ${d.nombre} ${tx("en", "in")} ${yy}`} onClick={() => { pagarDeudaEn(d, j); setAct(null); }}>{esPago ? tx(`Quitar el pago de ${yy}`, `Remove the ${yy} payoff`) : tx(`Pagarla completa en ${yy}`, `Pay it off in ${yy}`)}</button>}</Op>; })}
      </div></div>;
  }

  const Anios = ({ id }) => (movil
    ? <div><div style={{ fontSize: 12, color: C.tx2, marginBottom: 6 }}>{tx(`Estás viendo ${AN[sel]}. Toca otro año para verlo.`, `You are viewing ${AN[sel]}. Tap another year to see it.`)}</div><div style={{ display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4 }}>{AN.map((a, j) => <button key={a} type="button" aria-pressed={j === sel} onClick={() => elegirAnio(j)} id={j === 0 ? id : undefined} style={{ minHeight: 44, flex: "0 0 64px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", border: `1px solid ${j === sel ? C.gn : C.bd}`, background: j === sel ? "rgba(0,200,5,0.16)" : "transparent", color: j === sel ? C.gn : C.tx }}>{a}</button>)}</div></div>
    : <div style={GRID}><div style={{ fontSize: 12, color: C.tx2 }}>{enHoy ? tx("Todo en pesos de hoy", "All in today's money") : tx("Plata de cada año, con sus precios", "Each year's money, at that year's prices")}</div>{AN.map((a, j) => <button key={a} type="button" aria-pressed={j === sel} onClick={() => elegirAnio(j)} id={j === 0 ? id : undefined} style={{ minHeight: 44, width: "100%", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", border: `1px solid ${j === sel ? C.gn : C.bd}`, background: j === sel ? "rgba(0,200,5,0.16)" : "transparent", color: j === sel ? C.gn : C.tx }}>{a}</button>)}</div>);
  const vendH = M.act.filter((x) => x.vendidaHoy), pagan = [...M.act.filter((x) => x.v.some((v) => v > 0.5)), ...vendH.filter((x) => x.pagaba)], kRes = nuevas.findIndex((q) => q && q.alMes && !q._apagada && q.reservaDisponible), sinPago = [...M.act.filter((x) => !(r.sinAutomaticos && x.id === "c_liquidez") && !x.vendidaHoy && !x.v.some((v) => v > 0.5) && (x.val.some((v) => v > 0.5) || (kRes >= 0 && x.id === "nueva_" + kRes))), ...vendH.filter((x) => !x.pagaba)], reinvierten = sinPago.filter((x) => !BIENES.has(x.clase)), bienes = sinPago.filter((x) => BIENES.has(x.clase));
  // 9-dic-2026: las rentas de los activos van en «Ingresos», brutas y con el nombre del activo; su valor queda en «Valor de tus activos».
  const rentasB = pagan.map((x) => ({ ...x, nombre: x.clase === "ingreso" || String(x.id).startsWith("fut_") || String(x.id).startsWith("ing_") ? x.nombre : tx(`Renta — ${x.nombre}`, `Income — ${x.nombre}`), v: x.v.map((v, j) => v + ((x.co && x.co[j]) || 0)) }));
  // 29-nov-2026 (Santiago: "cómo que no alcanza si tengo varias inversiones rentando"; y luego: "no me gusta que
  // retire o mueva fondos sin que sea una decisión que tome el usuario"). Dos cosas distintas:
  // «justos»: lo que entra no cubre el mes, pero se cubre con tu liquidez;
  // «malos»: ni con tu liquidez alcanza (faltaSinCubrir del motor). Ahí se muestra cuánto tienes en tus fondos
  // y un botón para retirar de uno, como decisión tuya (cfg.retirosActivos). El plan nunca lo hace solo.
  const justos = AN.filter((_, j) => M.queda[j] < 0 && !(M.falta[j] > 0.5));
  const malos = AN.filter((_, j) => M.falta[j] > 0.5), ok = malos.length === 0; let jm = 0; M.queda.forEach((q, j) => { if (q < M.queda[jm]) jm = j; });
  const jMalo = malos.length ? AN.indexOf(malos[0]) : -1;
  const fondosEn = (j) => M.act.filter((x) => x.clase === "nueva" && String(x.id).startsWith("nueva_") && (x.val[j] || 0) > 0.5).sort((a, b) => b.val[j] - a.val[j]);
  const fondosMalo = jMalo >= 0 ? fondosEn(Math.max(0, jMalo - 1)) : [];
  const retirarPara = (x, j, monto) => { const facJ = (cuenta[j] || {}).factorHoy || 1; pon((p) => { const o = { ...(p.retirosActivos || {}) }, q = { ...(o[x.id] || {}) }; q[j + 1] = Math.round(monto / facJ); o[x.id] = q; return { retirosActivos: o }; }); };
  const pasados = cuenta.filter((x) => x.porInvertir < -1).map((x) => AN[x.anio - 1]);
  const T2 = ({ children, sub }) => <div><h2 style={{ margin: 0, fontSize: 17, fontWeight: 600, color: C.tx }}>{children}</h2>{sub ? <div style={{ fontSize: 13, color: C.tx2, marginTop: 2 }}>{sub}</div> : null}</div>;
  // Casilla para escribir un valor de impuesto (el del contador, o el de otro país). Una sola abierta a la vez.
  const repDe = (x, f) => (x.reparto || []).filter(f).reduce((t0, q) => t0 + (q.usado || 0), 0);
  const edImp = (clave, actual, guardar, etiqueta, aria) => (vtaEd === clave
    ? <><Txt id="f10-imp-venta" value={vtaTxt} on={setVtaTxt} ph="0" plataIn /><button type="button" style={{ ...btn2, minHeight: 44 }} onClick={() => { guardar(String(clave).startsWith("cf:") && !String(vtaTxt || "").trim() ? null : leer(vtaTxt)); setVtaEd(null); }}>{tx("Guardar", "Save")}</button><button type="button" style={lnk} onClick={() => setVtaEd(null)}>{tx("Cancelar", "Cancel")}</button></>
    : <button type="button" style={lnk} aria-label={aria} onClick={() => { setVtaEd(clave); setVtaTxt(actual > 0.5 || (actual === 0 && String(clave).startsWith("cf:")) ? miles(Math.round(actual)) : ""); }}>{etiqueta}</button>);
  const Linea = ({ a, b, fuerte, color, quitar }) => <div style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 14, fontWeight: fuerte ? 600 : 400, color: color || C.tx, alignItems: "center" }}><span>{a}{quitar ? " " : null}{quitar ? <button type="button" style={lnk} onClick={quitar}>{tx("Quitar", "Remove")}</button> : null}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{b}</span></div>;
  const corte = <div style={{ flex: "1 1 100%", height: 0 }} />;
  // 10-dic-2026 (Santiago: "conservo Puerto Madero y el escenario no crece mucho; ¿no se tiene en cuenta la valorización?"). Cada activo
  // dice a qué tasa se valoriza y de dónde sale esa tasa; si es el supuesto de la app (en propiedad raíz, solo la inflación), se puede cambiar.
  // 10-dic-2026: bajo cada activo de «Tus activos», cuánto vale, cuánto se valoriza y sus gastos conectados (si las casillas muestran su renta).
  const lineaActivo = (x, noPaga) => {
    const v = subValor(x), jv = sel, dj = enHoy && M.defl ? M.defl[jv] || 1 : 1, vale = ((x.val || [])[jv] || 0) / dj, gc = (((x.co || [])[jv]) || 0) / dj; // en «pesos de hoy», igual que las casillas (Codex, PR 214)
    if (!v && !(vale > 0.5) && !(gc > 0.5)) return null;
    return <div style={{ margin: "-4px 0 4px 14px", fontSize: 12, color: C.tx2, lineHeight: 1.5 }}>
      {!noPaga && vale > 0.5 ? <>{tx(`Vale ${plata(vale)} al terminar ${AN[jv]}`, `Worth ${plata(vale)} at the end of ${AN[jv]}`)}{v || gc > 0.5 ? " · " : ""}</> : null}
      {v}{gc > 0.5 ? <>{v ? " · " : ""}{tx(`Gastos conectados ${plata(gc)} al mes (van en Gastos)`, `Linked expenses ${plata(gc)} a month`)}</> : null}
    </div>;
  };
  const subValor = (x) => {
    if (x.crecPct == null || !(x.val || []).some((v) => v > 0.5)) return undefined;
    const pct = Number(x.crecPct);
    const inv = (user.inv || []).find((i) => i && i.id === x.id);
    const inf = Number(inflacionDe(r)) || 0;
    const txt = Math.abs(pct) < 0.05 ? tx("No se valoriza", "No appreciation") : tx(`Se valoriza ${pct.toLocaleString("es-CO", { maximumFractionDigits: 1 })} % al año`, `Appreciates ${pct.toFixed(1)}% a year`);
    const o = x.crecOrigen;
    const origen = !inv ? "" : o === "escenario" ? tx(" (lo que pusiste en este escenario)", " (set in this scenario)") : o === "patrimonio" ? tx(" (lo que escribiste en Patrimonio)", " (your figure)") : o === "plano" ? tx(" (te paga su rendimiento; el capital no sube)", " (pays its return; capital stays flat)") : o === "renta" ? tx(" (lo que rinde ya te llega como renta)", " (its return already pays you as income)") : x.clase === "inmueble" || x.clase === "vivienda" ? tx(` (supuesto de la app: solo la inflación, ${inf.toLocaleString("es-CO")} %)`, " (app assumption: inflation only)") : tx(" (supuesto de la app)", " (app assumption)");
    const cambiar = inv && onIrPatrimonio && !demo && (o === "app" || o === "patrimonio");
    return <>{txt}{origen}{cambiar ? <> · <button type="button" style={{ ...lnk, padding: "4px 2px", fontSize: 12 }} onClick={onIrPatrimonio}>{tx("Cambiarla en Patrimonio", "Change it in Assets")}</button></> : null}</>;
  };
  // 10-dic-2026 (Santiago: "en 2029 no me da para vivir y no es claro identificar por qué"). Qué cambió frente al año anterior.
  const panelPorQue = (j, enAnio) => {
    const dv = enHoy && M.defl ? (k) => M.defl[k] || 1 : () => 1, y0 = AN[j - 1], y1 = AN[j];
    const d = porQueCambiaFlujo(M, j, dv); if (!d) return null;
    const A = (v) => plata(Math.abs(v));
    const estado = (v, k) => (v >= 0 ? tx(`te sobran ${A(v, k)}`, `${A(v, k)} surplus`) : tx(`te faltan ${A(v, k)}`, `${A(v, k)} short`));
    const frase = (q) => {
      const a = A(q.antes), b = A(q.ahora);
      if (q.grupo === "ingreso") return q.ahora < 0.5 ? tx(`${q.nombre}: deja de entrar (en ${y0} eran ${a} en el año)`, `${q.nombre}: stops (${a} in ${y0})`) : q.antes < 0.5 ? tx(`${q.nombre}: empieza a entrar (${b} en el año)`, `${q.nombre}: starts (${b})`) : tx(`${q.nombre}: pasa de ${a} a ${b} en el año`, `${q.nombre}: from ${a} to ${b}`);
      const que = q.grupo === "deuda" ? tx("cuota de ", "payment on ") : "";
      return q.ahora < 0.5 ? tx(`${que}${q.nombre}: deja de salir (en ${y0} eran ${a} en el año)`, `${que}${q.nombre}: ends (${a} in ${y0})`) : q.antes < 0.5 ? tx(`${que}${q.nombre}: empieza (${b} en el año)`, `${que}${q.nombre}: starts (${b})`) : tx(`${que}${q.nombre}: pasa de ${a} a ${b} en el año`, `${que}${q.nombre}: from ${a} to ${b}`);
    };
    const c = cuenta[j] || {};
    return <div role="region" aria-label={tx(`Por qué cambia tu flujo de ${y1}`, `Why your ${y1} cash flow changes`)} style={{ margin: "4px 0 10px", border: `1px solid ${d.ahora < -0.5 ? "rgba(255,80,0,0.55)" : C.bd2}`, borderRadius: 10, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 6, maxWidth: 820 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", flexWrap: "wrap" }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: C.tx }}>{tx(`¿Por qué cambia tu flujo en ${y1}?`, `Why does your cash flow change in ${y1}?`)}</div>
        <button type="button" style={lnk} onClick={() => setPorQue(null)}>{tx("Cerrar", "Close")}</button></div>
      <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>{tx(`En ${y0} ${estado(d.antes, j - 1)} en el año. En ${y1} ${estado(d.ahora, j)}. Cifras del año completo${enHoy ? ", en pesos de hoy" : ", con los precios de cada año"}.`, `In ${y0}: ${estado(d.antes, j - 1)} for the year. In ${y1}: ${estado(d.ahora, j)}.`)}</div>
      <div style={{ fontSize: 13, fontWeight: 600, color: C.tx, marginTop: 4 }}>{tx(`Lo que cambió de ${y0} a ${y1}:`, `What changed from ${y0} to ${y1}:`)}</div>
      {d.partidas.map((q, k) => <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 13, color: C.tx, lineHeight: 1.45 }}><span style={{ minWidth: 0 }}>{frase(q)}</span><span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", color: q.efecto < 0 ? C.rd : C.gn, fontWeight: 600 }}>{q.efecto < 0 ? "−" : "+"}{A(q.efecto)}</span></div>)}
      {Math.abs(d.resto) > 0.5 ? <div style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 13, color: C.tx2 }}><span>{tx("Otros cambios menores (inflación y ajustes de cada año)", "Other minor changes (inflation and yearly adjustments)")}</span><span style={{ fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{d.resto < 0 ? "−" : "+"}{A(d.resto)}</span></div> : null}
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, fontSize: 14, fontWeight: 600, color: C.tx, borderTop: `1px solid ${C.bd}`, paddingTop: 6 }}><span>{tx(`= Cambio en tu flujo del año`, `= Change in your yearly cash flow`)}</span><span style={{ fontVariantNumeric: "tabular-nums", color: d.cambio < 0 ? C.rd : C.gn }}>{d.cambio < 0 ? "−" : "+"}{A(d.cambio)}</span></div>
      {d.ahora < -0.5 ? <div style={{ fontSize: 12.5, color: C.tx2, lineHeight: 1.5 }}>{(c.faltaSinCubrir || 0) > 0.5 || (M.falta[j] || 0) > 0.5
        ? tx(`Tu capital disponible no alcanza a cubrir lo que falta en ${y1}.`, `Your available capital does not cover the ${y1} shortfall.`)
        : tx(`Lo que falta en ${y1} sale de tu capital disponible de ese año${(c.pasa || 0) > 0.5 ? `, y aun así pasan ${plata(c.pasa / dv(j))} a ${AN[j + 1] || y1 + 1}` : ""}.`, `The ${y1} shortfall comes out of that year's available capital.`)}</div> : null}
    </div>;
  };
  const T = f.prTipo, prVende = T === "asociativo" || f.prFinal === "vende";

  return <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, justifyContent: "space-between", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 520px", minWidth: 0 }}><h2 style={{ margin: 0, fontSize: 22, fontWeight: 600, color: C.tx }}>{tx("Tu plan en una pantalla", "Your plan on one screen")}</h2>
        <div style={{ fontSize: 14, color: C.tx2, lineHeight: 1.5, marginTop: 6, maxWidth: 760 }}>{tx("Aquí está todo lo que tienes cargado, año por año. Sigue estos tres pasos. Nada de esto cambia tus páginas: solo arma este escenario.", "Everything you've entered, year by year. Follow these three steps. None of this changes your pages: it only builds this scenario.")}</div></div>
      {onVerPasos ? <button type="button" style={lnk} onClick={onVerPasos}>{tx("Ver el detalle paso a paso", "See the step-by-step detail")}</button> : null}
    </div>

    <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
      <div style={{ ...tarjeta, flex: "1 1 280px", minWidth: 0, borderColor: !ok ? "rgba(255,80,0,0.55)" : justos.length ? "rgba(245,158,11,0.55)" : "rgba(0,200,5,0.45)" }}><div style={{ fontSize: 13, color: C.tx2 }}>{tx(`¿Te alcanza para vivir, de ${AN[0]} a ${AN[N - 1]}?`, `Do you have enough to live on, ${AN[0]} to ${AN[N - 1]}?`)}</div>
        <div style={{ fontSize: 24, fontWeight: 600, marginTop: 6, color: !ok ? C.rd : justos.length ? C.am : C.gn }}>{!ok ? `${tx("No alcanza en", "Short in")} ${malos.join(", ")}` : justos.length ? tx("Sí, usando tu liquidez", "Yes, using your cash") : tx("Sí, los 10 años", "Yes, all 10 years")}</div>
        <div style={{ fontSize: 13, color: C.tx2, marginTop: 4, lineHeight: 1.45 }}>
          {!ok ? <>{tx(`En ${malos[0]} faltan ${plata(M.falta[jMalo])} en el año y ya no te queda liquidez.`, `In ${malos[0]} you're short ${plata(M.falta[jMalo])} for the year and your cash has run out.`)}
              {fondosMalo.length ? <> {tx(`Tienes ${fondosMalo.map((x) => `${plata(x.val[Math.max(0, jMalo - 1)])} en ${x.nombre}`).join(", ")}. Si quieres, retira de ahí: tú decides.`, `You have ${fondosMalo.map((x) => `${plata(x.val[Math.max(0, jMalo - 1)])} in ${x.nombre}`).join(", ")}. You can withdraw from there if you choose.`)}
                {jMalo >= 1 ? <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>{fondosMalo.slice(0, 3).map((x) => <button key={x.id} type="button" style={{ ...btn2, minHeight: 44 }} onClick={() => retirarPara(x, jMalo, M.falta[jMalo])}>{tx(`Retirar ${plata(M.falta[jMalo])} de ${x.nombre} en ${malos[0]}`, `Withdraw ${plata(M.falta[jMalo])} from ${x.nombre} in ${malos[0]}`)}</button>)}</div> : null}</> : null}</>
            : justos.length ? tx(`En ${justos.join(", ")} lo que entra no cubre el mes (en ${justos[0]} faltan ${plata(-M.queda[AN.indexOf(justos[0])])} al mes). Se cubre con tu liquidez.`, `In ${justos.join(", ")} income doesn't cover the month (in ${justos[0]} ${plata(-M.queda[AN.indexOf(justos[0])])} short a month). Your cash covers it.`)
            : tx(`Tu año más justo es ${AN[jm]}: te quedan ${plata(M.queda[jm])} al mes.`, `Your tightest year is ${AN[jm]}: ${plata(M.queda[jm])} left a month.`)}</div></div>
      <div style={{ ...tarjeta, flex: "1 1 280px", minWidth: 0, borderColor: pasados.length ? "rgba(255,80,0,0.55)" : C.bd }}><div style={{ fontSize: 13, color: C.tx2 }}>{tx(`Capital disponible sin usar al terminar ${AN[N - 1]}`, `Unused available capital at the end of ${AN[N - 1]}`)}</div>
        <div style={{ fontSize: 24, fontWeight: 600, marginTop: 6, color: C.tx }}>{plata((cuenta[N - 1] || {}).pasa || 0)}</div>
        <div style={{ fontSize: 13, marginTop: 4, lineHeight: 1.45, color: pasados.length ? C.rd : C.tx2 }}>{pasados.length ? tx(`Te pasaste de tu capital en ${pasados.join(", ")}.`, `You overspent your capital in ${pasados.join(", ")}.`) : tx("Es plata que todavía puedes invertir, año por año.", "Money you can still invest, year by year.")}</div></div>
      <div style={{ ...tarjeta, flex: "1 1 280px", minWidth: 0 }}><div style={{ fontSize: 13, color: C.tx2 }}>{tx(`Patrimonio neto al terminar ${AN[N - 1]}, en pesos de hoy`, `Net worth at the end of ${AN[N - 1]}, in today's money`)}</div>
        <div id="f10-pat-hoy" style={{ fontSize: 24, fontWeight: 600, marginTop: 6, color: C.tx }}>{plata(patrimonioFinalHoy(r))}</div>
        <div style={{ fontSize: 13, color: C.tx2, marginTop: 4, lineHeight: 1.45 }}>{tx(`Ya sin la inflación, para compararlo con lo que tienes hoy. Con los precios de ${AN[N - 1]} serían ${plata(M.pat[N - 1])}.`, `Net of inflation, comparable with today. At ${AN[N - 1]} prices it would be ${plata(M.pat[N - 1])}.`)}</div></div>
    </div>

    <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexWrap: "wrap", gap: 12 }}>
      {[[tx("Revisa lo que tienes", "Review what you have"), tx("En la tabla, toca un año en cada cosa: véndela, haz que empiece a rentar o cambie lo que paga, invierte más en ella, termina un gasto o paga una deuda.", "In the table, tap a year on each item: sell it, make it start paying or change what it pays, invest more, end an expense or pay a debt.")],
        [tx("Crea lo nuevo", "Create what's new"), tx("Desde cero: un ingreso nuevo (una pensión), un gasto nuevo (la universidad) o algo nuevo que compras o donde inviertes (una bodega).", "From scratch: new income (a pension), a new expense (college) or something new you buy or invest in.")],
        [tx("Decide qué haces cada año con lo que te queda", "Decide what to do each year with what's left"), tx("Lo que te queda de ventas y lo que te sobra cada mes: invertir, pagar o abonar a deudas, o guardarlo. Abajo ves cómo queda cada año.", "What's left from sales and your monthly surplus: invest, pay debts or save. Below you see how each year ends up.")]].map(([a, b], i) =>
        <li key={i} style={{ ...tarjeta, flex: "1 1 260px", minWidth: 0, display: "flex", gap: 12, alignItems: "flex-start", padding: "14px 16px" }}><span aria-hidden="true" style={{ flex: "none", width: 28, height: 28, borderRadius: 999, background: C.gn, color: "#000", fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center" }}>{i + 1}</span>
          <span><span style={{ fontSize: 14, fontWeight: 600, display: "block", color: C.tx }}>{a}</span><span style={{ fontSize: 13, color: C.tx2, lineHeight: 1.45, display: "block", marginTop: 2 }}>{b}</span></span></li>)}
    </ol>

    <DefCtx.Provider value={enHoy ? M.defl : null}>
    <section style={tarjeta} id="f10-tabla">
      {(() => { const infP = M.defl.length > 1 ? Math.round((M.defl[1] - 1) * 1000) / 10 : 0, ult = AN[AN.length - 1];
        const op = (on, txt, val) => <button type="button" aria-pressed={on} onClick={() => setEnHoy(val)} style={{ minHeight: 44, padding: "0 14px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", border: `1px solid ${on ? C.gn : C.bd}`, background: on ? "rgba(0,200,5,0.16)" : "transparent", color: on ? C.gn : C.tx }}>{txt}</button>;
        return <div id="f10-moneda-tiempo" style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", marginBottom: 12 }}>
          <div role="group" aria-label={tx("Cómo ver la plata", "How to view money")} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{op(!enHoy, tx("Con los precios de cada año", "At each year's prices"), false)}{op(enHoy, tx("En pesos de hoy", "In today's money"), true)}</div>
          <div style={{ flex: "1 1 360px", fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>{enHoy
            ? tx(`Estás viendo todo en pesos de hoy: le quitamos la inflación (${infP} % al año) para que lo compares con lo que vives hoy. Lo que de verdad te llega en ${ult} es más alto.`, `Everything in today's money: inflation (${infP} %/yr) removed so you can compare with today.`)
            : tx(`Estás viendo la plata que de verdad te llega cada año, con sus precios. Por la inflación (${infP} % al año) todo se ve más alto con los años: una pensión de $24 millones de hoy se ve más alta en ${ult}, pero compra lo mismo.`, `You're seeing each year's actual money, at that year's prices. With inflation (${infP} %/yr) everything looks bigger over time.`)}</div>
        </div>; })()}
      <div style={{ overflowX: "auto" }}><div style={cajaTabla}>
      <Anios />
      <T2 sub={tx("Promedio al mes de cada año. Abre cada categoría con la flecha.", "Monthly average for each year. Open each category with the arrow.")}>{tx("1 · Revisa y organiza lo que tienes: ¿tus ingresos de cada mes cubren tus egresos?", "1 · Review and organize what you have: does your monthly income cover your spending?")}</T2>
      {!demo && pila.current.length ? <div style={{ position: "sticky", top: 6, zIndex: 3, display: "flex", justifyContent: "flex-end" }}><button type="button" id="f10-deshacer" style={{ ...btn2, background: C.bg }} onClick={deshacer}>{tx("↩ Deshacer el último cambio", "↩ Undo the last change")}</button></div> : null}
      {!demo && cfgLimpio && heredado > 0 ? <div id="f10-limpio" style={{ display: "flex", flexDirection: "column", gap: 8, border: `1px solid ${C.bd2}`, borderRadius: 10, padding: 12 }}>
        <div style={{ fontSize: 13, color: C.tx, lineHeight: 1.5 }}>{tx(`Este escenario ya tiene ${heredado} ${heredado === 1 ? "decisión guardada" : "decisiones guardadas"}: ventas, aportes, pagos o reglas. Las ves en la tabla. Si prefieres armarlo de nuevo solo con lo que tienes hoy:`, `This scenario already has ${heredado} saved decision(s): sales, contributions, payoffs or rules. You can see them in the table. If you would rather rebuild it from what you have today:`)}</div>
        {botonLimpio()}</div> : null}
      {hecho ? <div role="status" id="f10-hecho" style={{ fontSize: 13, lineHeight: 1.5, color: C.gn }}>{hecho}</div> : null}
      {repetidas.map((gr) => <div key={gr.todas.join("-")} role="status" data-testid="f10-repetidas" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", fontSize: 13, lineHeight: 1.5, color: C.tx, border: `1px solid ${C.am}`, borderRadius: 10, padding: 12 }}>
        <span style={{ flex: "1 1 320px" }}>{txtRepetidas(gr)}</span>
        {gr.ks.length ? <button type="button" style={btn1} aria-label={tx(`Unir las ${gr.ks.length} «${gr.nombre}» en una sola`, `Merge the ${gr.ks.length} "${gr.nombre}" into one`)} onClick={() => unir(gr)}>{tx("Unirlas en una sola", "Merge into one")}</button> : null}
        <button type="button" style={lnk} aria-label={tx(`Las ${gr.todas.length} «${gr.nombre}» son inversiones distintas`, `The ${gr.todas.length} "${gr.nombre}" are different investments`)} onClick={() => sonDistintas(gr)}>{tx("Son inversiones distintas", "They're different investments")}</button></div>)}
      {/* 10-dic-2026 (Santiago: "en escenarios uno no ve claramente los activos de patrimonio… mostrar activos con renta y sin renta, cuánto vale,
          cuánto se valoriza y cuánto renta; si se vende, se va con todo lo asociado"). Cada activo en un solo renglón, en dos grupos. */}
      {pagan.length || reinvierten.length || bienes.length || M.ing.some((x) => x.activoId) ? <Bloque abierto={abre.act ?? true} alternar={() => setAbre((a) => ({ ...a, act: !(a.act ?? true) }))} nombre={tx("Tus activos", "Your assets")} sub={`${pagan.length + reinvierten.length + bienes.length} ${tx("activos · al terminar cada año valen (ya sumado en tu patrimonio neto):", "assets · worth at the end of each year (included in net worth):")}`} totales={cels(AN.map((_, j) => M.act.reduce((t0, x) => t0 + (x.val[j] || 0), 0)), { fuerte: true })}>
        {rentasB.length || M.ing.some((x) => x.activoId) ? <Fila nombre={tx("Activos que te pagan renta", "Assets that pay you income")} sub={tx("Las casillas muestran lo que te paga cada uno al mes, antes de sus gastos. Toca un año para venderlo (se va con su renta, sus gastos y su deuda), cambiar su renta o invertirle más.", "Cells show what each pays you monthly, before its expenses. Tap a year to sell it, change its income or invest more.")} celdas={cels(AN.map((_, j) => suma(rentasB)[j] + suma(M.ing.filter((x) => x.activoId))[j]))} /> : null}
        {rentasB.map(filaInv)}{M.ing.filter((x) => x.activoId).map((x) => filaTermina(x, "ingresosTerminan", tx("Termina al empezar", "Ends at the start of")))}
        {reinvierten.length || bienes.length ? <Fila nombre={tx("Activos que no te pagan renta", "Assets that don't pay you income")} sub={tx("Las casillas muestran lo que vale cada uno. Se valorizan, o lo que rinden se queda invertido. Si alguno sí te paga (un arriendo) y no lo ves arriba, ese ingreso está suelto en Ingresos: " + (puedeDatos ? "toca el nombre del activo para abrir su ficha y conectarlo." : "conéctalo en la página Ingresos, en «Activo que genera este ingreso»."), "Cells show what each is worth. They appreciate, or their return stays invested.")} celdas={soloSel(AN.map((_, j) => <Celda key={j} j={j} v={0} sel={j === sel} vale={sumaVale([...reinvierten, ...bienes], j)} valeTxt={txtVale([...reinvierten, ...bienes], j)} />))} /> : null}
        {reinvierten.map(filaInv)}{bienes.map(filaInv)}
      </Bloque> : null}
      <Bloque abierto={abre.ing ?? hayIngFut} alternar={() => setAbre((a) => ({ ...a, ing: !(a.ing ?? hayIngFut) }))} nombre={tx("Ingresos", "Income")} sub={`${M.ing.filter((x) => !x.activoId).length} ${M.ing.filter((x) => !x.activoId).length === 1 ? tx("ingreso", "income") : tx("ingresos", "incomes")} · ${tx("salarios, honorarios y pensiones, más las rentas de tus activos", "salaries, fees and pensions, plus income from your assets")}`} totales={cels(AN.map((_, j) => suma(M.ing)[j] + suma(rentasB)[j]), { fuerte: true })}>{M.ing.filter((x) => !x.activoId).map((x) => filaTermina(x, "ingresosTerminan", tx("Termina al empezar", "Ends at the start of")))}
        {rentasB.length || M.ing.some((x) => x.activoId) ? <Fila hijo nombre={tx("+ Rentas de tus activos", "+ Income from your assets")} sub={tx("El detalle de cada una está arriba, en «Tus activos».", "Each one is detailed above, under \"Your assets\".")} celdas={cels(AN.map((_, j) => suma(rentasB)[j] + suma(M.ing.filter((x) => x.activoId))[j]), { caja: true })} /> : null}</Bloque>
      <Fila fuerte linea nombre={tx("= Ingresos al mes", "= Monthly income")} celdas={cels(M.entra, { fuerte: true })} />
      <Bloque abierto={abre.gas ?? hayGastoFut} alternar={() => setAbre((a) => ({ ...a, gas: !(a.gas ?? hayGastoFut) }))} nombre={tx("Gastos", "Expenses")} sub={`${M.gas.length + (M.gasAct || []).length} ${tx("gastos", "expenses")}`} totales={cels(AN.map((_, j) => suma(M.gas)[j] + suma(M.gasAct || [])[j]), { fuerte: true })}>{M.gas.map((x) => filaTermina(x, "gastosTerminan", tx("Ya no lo pagas desde", "No longer paid from")))}{(M.gasAct || []).length ? <Fila hijo nombre={tx("+ Gastos conectados a tus activos", "+ Expenses linked to your assets")} sub={tx("Administración, predial, seguros… El detalle de cada activo está arriba, en «Tus activos».", "Each asset is detailed above, under \"Your assets\".")} celdas={cels(AN.map((_, j) => suma(M.gasAct || [])[j]), { caja: true })} /> : null}</Bloque>
      <Bloque abierto={abre.deu ?? deudasSinPago.length > 0} alternar={() => setAbre((a) => ({ ...a, deu: !(a.deu ?? deudasSinPago.length > 0) }))} nombre={tx("Deudas: cuotas y saldos por pagar", "Debts: installments and balances due")} sub={(() => { const nT = M.deu.filter((x) => x.v.some((q, j) => j > 0 && q < 0.5 && x.v.slice(0, j).some((p) => p > 0.5))).length; return `${M.deu.length} ${M.deu.length === 1 ? tx("deuda", "debt") : tx("deudas", "debts")}${nT ? tx(` · ${nT} ${nT === 1 ? "la terminas" : "las terminas"} de pagar en el plan`, ` · ${nT} paid off in the plan`) : ""}`; })()} totales={cels(suma(M.deu), { fuerte: true })}>
        {M.deu.map((x) => { const d = (r.deudas || []).find((q) => q.nombre === x.nombre) || {}; const itD = mapa.deudas.find((q) => q.nombre === x.nombre); return <div key={x.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}><Fila hijo nombre={itD ? nombreFic(x.nombre, "deuda", x.id) : x.nombre} sub={!d.id ? <>{tx("No tiene cargado cuánto debes hoy, solo la cuota. Por eso no se puede marcar el año en que la pagas completa: falta saber cuánta plata sale.", "The balance owed is not loaded, only the installment, so a payoff year cannot be set.")} {!demo && onIrDeudas ? <button type="button" style={{ ...lnk, padding: "4px 2px", fontSize: 12 }} onClick={onIrDeudas}>{tx("Poner lo que debes en la página Deudas", "Enter the balance on the Debts page")}</button> : null}{marca(itD, "deuda", x.id)}</> : <>{`${tx("Debes hoy", "You owe today")} ${plata(d.saldo || 0)}${d.pagaAnio ? ` · ${tx("la pagas en", "you pay it off in")} ${AN[d.pagaAnio - 1]}` : d.ventaAnio || d.porVenta ? ` · ${tx("se paga con la venta de su inversión", "paid with the sale of its asset")}` : d.finAnio && d.finAnio <= N ? ` · ${tx("la terminas de pagar en", "you finish paying it in")} ${AN[d.finAnio - 1]}${d.finAnio < N ? tx(`; desde ${AN[d.finAnio]} sale como terminada`, `; shown as paid off from ${AN[d.finAnio]}`) : ""}` : ""}${!demo && d.id && !d.pagaAnio && !d.porVenta && !d.ventaAnio ? ` · ${tx("toca un año para pagarla completa", "tap a year to pay it off")}` : ""}`}{marca(itD, "deuda", x.id)}</>}
          celdas={cels(x.v, { caja: true, cada: (v, j) => { const puede = !demo && d.id && !d.porVenta && !d.ventaAnio, esPago = d.id && pagar[d.id] === AN[j];
            return { tag: esPago ? tx("Pagas", "Pay off") : j > 0 && v < 0.5 && x.v.slice(0, j).some((q) => q > 0.5) ? tx("Terminada ✓", "Paid off ✓") : "", tagColor: esPago ? C.am : C.gn, aria: puede ? `${tx("Pagar", "Pay off")} ${x.nombre} ${tx("en", "in")} ${AN[j]}` : undefined, onClick: puede && (esPago || v > 0.5 || (x.sinCuota && !(d.pagaAnio && d.pagaAnio - 1 < j && !esPago))) ? () => pagarDeudaEn(d, j) : undefined }; } })} />{d.id && deudasSinPago.some((q) => q.id === d.id) ? <div role="note" style={{ margin: "0 0 4px 14px", maxWidth: 1060, border: `1px solid ${C.am}`, borderRadius: 10, padding: "8px 12px", background: "rgba(245,158,11,0.08)", fontSize: 13.5, color: C.tx, lineHeight: 1.5 }}>{tx(`«${x.nombre}» no tiene cuota ni año de pago: así no sale de tu plata en ningún año y parece que te sobra más. Toca en esta fila el año en que la pagas (por ejemplo, el año en que te entregan lo que compraste).`, `"${x.nombre}" has no installment and no payoff year, so it never leaves your money. Tap the year you pay it on this row.`)}</div> : null}{itD && puedeDatos && fic && fic.tipo === "deuda" && fic.id === x.id ? fichaItem("deuda", itD) : null}</div>; })}</Bloque>
      {/* 28-nov-2026 (Santiago: "¿cómo se estima algo de impuestos?… lo más completo posible, que sea más adecuado a la realidad").
          Impuesto de renta de cada año con el mismo motor de la página Impuestos, por titular. Se abre para ver cómo se calculó. */}
      {imp && imp.detalle && imp.detalle.length ? <div id="f10-impuestos" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <Fila nombre={tx("Impuestos (estimado)", "Taxes (estimate)")} sub={<>{tx("Estimación con tus datos, no asesoría tributaria: confírmala con tu contador. Retención de ese año más el saldo de la declaración del año anterior, repartido al mes ·", "Estimate from your data, not tax advice. That year's withholding plus the prior year's balance due, per month ·")} <button type="button" style={{ ...lnk, padding: "4px 2px", fontSize: 12 }} aria-expanded={verImp} onClick={() => setVerImp((q) => !q)}>{verImp ? tx("Ocultar cómo se calculó", "Hide how it was calculated") : tx(`Ver cómo se calculó ${AN[sel]}`, `See how ${AN[sel]} was calculated`)}</button></>} celdas={cels(M.imp, { caja: true })} />
        {verImp ? (() => { const d = imp.detalle[sel] || {}, y0 = AN[sel];
          return <div id="f10-impuestos-detalle" style={{ border: `1px solid ${C.bd}`, borderRadius: 8, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 4, maxWidth: 640 }}>
            <Linea fuerte a={tx(`Impuesto de renta de ${y0}, por titular`, `${y0} income tax, by taxpayer`)} b={plata(d.impuesto || 0)} />
            {(d.titulares || []).filter((q) => q.impuesto > 0.5 || q.retencion > 0.5).map((q, k) => <div key={k} style={{ paddingLeft: 14, fontSize: 13, color: C.tx2 }}><Linea a={`${q.nombre}${q.ingreso > 0.5 ? ` · ${tx("ingresos del año", "year income")} ${plata(q.ingreso)}` : ""}`} b={plata(q.impuesto)} /></div>)}
            <div style={{ borderTop: `1px solid ${C.bd2}`, margin: "2px 0" }} />
            <Linea a={tx(`Te retienen durante ${y0}`, `Withheld during ${y0}`)} b={plata(d.pagaRetencion || 0)} />
            <Linea a={sel === 0 ? tx(`+ Saldo de tu declaración que pagas en ${y0}`, `+ Balance due you pay in ${y0}`) : tx(`+ Saldo de la declaración de ${y0 - 1}, que pagas en ${y0}`, `+ ${y0 - 1} balance due, paid in ${y0}`)} b={plata(d.pagaSaldo || 0)} />
            {(d.exterior || []).length || (d.exteriorVentas || 0) > 0.5 ? <>
              <Linea a={tx(`+ Impuestos en otro país en ${y0} (los escribes tú)`, `+ Foreign taxes in ${y0} (entered by you)`)} b={plata((d.exteriorAnual || 0) + (d.exteriorVentas || 0))} />
              {(d.exterior || []).map((x) => <div key={x.id} style={{ paddingLeft: 14, fontSize: 13, color: C.tx2, display: "flex", flexDirection: "column", gap: 2 }}>
                <Linea a={`${x.nombre} · ${tx("al año, mientras la tengas", "per year, while you hold it")}`} b={x.monto > 0.5 ? plata(x.monto) : tx("Sin escribir", "Not entered")} />
                {demo ? null : <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{edImp("xa:" + x.id, ((cfg.impExterior || {}).anual || {})[x.id] || 0, (val) => pon((p) => { const e = p.impExterior || {}; return { impExterior: { ...e, anual: { ...(e.anual || {}), [x.id]: val } } }; }), x.monto > 0.5 ? tx("Cambiar", "Change") : tx("Escribir lo que pagas al año en ese país (en plata de hoy)", "Enter what you pay there per year (today's money)"), `${tx("Escribir el impuesto al año en otro país de", "Enter yearly foreign tax for")} ${x.nombre}`)}</span>}
              </div>)}
              {(d.exteriorVentas || 0) > 0.5 ? <div style={{ paddingLeft: 14, fontSize: 13, color: C.tx2 }}><Linea a={tx(`Por lo que vendes en ${y0} en otro país`, `On what you sell abroad in ${y0}`)} b={plata(d.exteriorVentas)} /></div> : null}
              {(d.credito || 0) > 0.5 ? <div style={{ paddingLeft: 14, fontSize: 13, color: C.tx2 }}>{tx(`En Colombia se descuentan ${plata(d.credito)} del saldo de ${y0}, para no pagar dos veces por los mismos ingresos.`, `Colombia credits ${plata(d.credito)} against the ${y0} balance.`)}</div> : null}</> : null}
            <Linea fuerte a={d.manual ? tx(`= Pagas de impuestos en ${y0}, repartido en tus meses · valor que tú escribiste`, `= Taxes paid in ${y0} · your own figure`) : tx(`= Pagas de impuestos en ${y0}, repartido en tus meses`, `= Taxes paid in ${y0}, spread over your months`)} b={plata(d.paga || 0)} />
            {d.manual ? <div style={{ fontSize: 13, color: C.tx2 }}>{tx(`El cálculo daba ${plata(d.pagaCalculado || 0)}.`, `The calculation gave ${plata(d.pagaCalculado || 0)}.`)}</div> : null}
            {demo ? null : <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {edImp("an:" + (sel + 1), d.manual ? d.paga : 0, (val) => pon((p) => ({ impuestoManual: { ...(p.impuestoManual || {}), [sel + 1]: val } })), d.manual ? tx("Cambiar mi valor", "Change my figure") : tx(`Escribir yo lo que pago de impuestos en ${y0}`, `Enter what I pay in taxes in ${y0}`), `${tx("Escribir los impuestos de", "Enter taxes for")} ${y0}`)}
              {d.manual && vtaEd !== "an:" + (sel + 1) ? <button type="button" style={lnk} onClick={() => pon((p) => { const o = { ...(p.impuestoManual || {}) }; delete o[sel + 1]; return { impuestoManual: o }; })}>{tx("Volver al valor calculado", "Back to the calculated figure")}</button> : null}</span>}
            {(d.pagaVentas || 0) > 0.5 ? <Linea a={tx(`Aparte, en ${y0} pagas de una vez el impuesto de lo que vendiste en ${y0 - 1} (sale de tu capital disponible)`, `Separately, in ${y0} you pay the tax on what you sold in ${y0 - 1} (from available capital)`)} b={plata(d.pagaVentas)} /> : null}
            {(d.ventas || []).length ? <>
              <div style={{ borderTop: `1px solid ${C.bd2}`, margin: "2px 0" }} />
              <Linea fuerte a={tx(`Impuesto por lo que vendes en ${y0}`, `Tax on what you sell in ${y0}`)} b={plata(d.impuestoVentas || 0)} />
              <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>{tx(`Se paga de una vez en ${y0 + 1}. No se reparte en tus meses: sale de tu capital disponible de ${y0 + 1} y lo ves en el paso 2 de ese año.`, `Paid in one go in ${y0 + 1}, from your ${y0 + 1} available capital (step 2).`)}</div>
              {d.ventas.map((v) => <div key={v.id} style={{ paddingLeft: 14, fontSize: 13, color: C.tx2, display: "flex", flexDirection: "column", gap: 2 }}>
                <Linea a={v.manual ? tx(`${v.nombre} · valor que tú escribiste`, `${v.nombre} · your own figure`) : v.sinGanancia ? tx(`${v.nombre} · es plata disponible: no hay ganancia`, `${v.nombre} · cash: no gain`) : v.falta ? tx(`${v.nombre} · falta lo que te costó: no se puede calcular`, `${v.nombre} · cost missing: cannot be calculated`) : tx(`${v.nombre} · vendes en ${plata(v.venta)}, te costó ${plata(v.costo)}, ganancia ${plata(v.ganancia)} × ${v.tarifaPct} %`, `${v.nombre} · sale ${plata(v.venta)}, cost ${plata(v.costo)}, gain ${plata(v.ganancia)} × ${v.tarifaPct}%`)} b={v.falta ? tx("Sin calcular", "Not calculated") : plata(v.impuesto)} />
                {v.exterior > 0.5 ? <span>{tx(`En el otro país pagas ${plata(v.exterior)} en ${y0}.${v.credito > 0.5 ? ` En Colombia se descuentan ${plata(v.credito)} de esta venta.` : ""}`, `Abroad you pay ${plata(v.exterior)} in ${y0}.`)}</span> : null}
                {demo ? null : <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  {v.falta && onIrPatrimonio ? <button type="button" style={lnk} onClick={onIrPatrimonio}>{tx("Poner lo que te costó en Patrimonio", "Enter its cost in Net worth")}</button> : null}
                  {!v.manual && !v.sinGanancia ? edImp("cf:" + v.id, v.costoEscrito ? v.costo : null, (val) => pon((p) => { const o = { ...(p.costoVenta || {}) }; if (val == null) delete o[v.id]; else o[v.id] = val; return { costoVenta: o }; }), v.falta ? tx("Escribir lo que te costó (como está en tu declaración)", "Enter its cost (as in your tax return)") : v.costoEscrito ? tx("Cambiar lo que te costó", "Change its cost") : tx("Usar otro costo (como está en tu declaración)", "Use another cost (as in your return)"), `${tx("Escribir lo que te costó", "Enter the cost of")} ${v.nombre}`) : null}
                  {v.costoEscrito ? <button type="button" style={lnk} onClick={() => pon((p) => { const o = { ...(p.costoVenta || {}) }; delete o[v.id]; return { costoVenta: o }; })}>{tx("Volver al costo de Patrimonio", "Back to the Net worth cost")}</button> : null}
                  {edImp("co:" + v.id, v.manual ? v.impuestoAntes != null ? v.impuestoAntes : v.impuesto : 0, (val) => pon((p) => ({ impuestoVenta: { ...(p.impuestoVenta || {}), [v.id]: val } })), v.manual ? tx("Cambiar mi valor", "Change my figure") : tx("Escribir el valor que me dio mi contador", "Enter my accountant's figure"), `${tx("Escribir el impuesto de", "Enter the tax for")} ${v.nombre}`)}
                  {v.manual && vtaEd !== "co:" + v.id ? <button type="button" style={lnk} onClick={() => pon((p) => { const o = { ...(p.impuestoVenta || {}) }; delete o[v.id]; return { impuestoVenta: o }; })}>{tx("Volver al valor calculado", "Back to the calculated figure")}</button> : null}
                  {v.fuera ? edImp("xv:" + v.id, v.exterior, (val) => pon((p) => { const e = p.impExterior || {}; return { impExterior: { ...e, venta: { ...(e.venta || {}), [v.id]: val } } }; }), v.exterior > 0.5 ? tx(`Cambiar el impuesto en el otro país: ${plata(v.exterior)}`, `Change the foreign tax: ${plata(v.exterior)}`) : tx("Escribir el impuesto en el otro país por esta venta", "Enter the foreign tax on this sale"), `${tx("Escribir el impuesto en el otro país por vender", "Enter the foreign tax on selling")} ${v.nombre}`) : null}</span>}
              </div>)}</> : null}
            <Linea a={tx(`Queda un saldo de ${y0} para pagar en ${y0 + 1}`, `${y0} balance left to pay in ${y0 + 1}`)} b={plata(d.saldo || 0)} />
            <div style={{ fontSize: 12, color: C.tx2, lineHeight: 1.5, marginTop: 4 }}>{tx(`Se calcula con las reglas de hoy${imp.calibrado ? ", ajustado a lo que pagaste en tu declaración real" : ""}. Por lo que vendes: ${Math.round(TARIFA_GO * 100)} % de la ganancia (venta menos lo que te costó, según Patrimonio), suponiendo que lo tuviste dos años o más. No aplica el ajuste del costo por inflación ni beneficios como el de vivienda: con ellos puede ser menos. Los impuestos en otro país no se calculan: los escribes tú con tu contador, por cada inversión en otra moneda, y se descuentan del de Colombia hasta donde Colombia cobra por lo mismo. Es una estimación automática con los datos que cargaste, para planear: no es asesoría tributaria ni sirve para declarar. Los valores reales los debe calcular tu contador; FINPATHIA no se hace responsable por decisiones tomadas con estas cifras.`, "Calculated with today's rules. It excludes tax on asset sales and foreign taxes. A planning estimate, not for filing.")}</div>
          </div>; })() : null}</div> : null}
      <Fila fuerte linea nombre={tx("− Egresos al mes", "− Monthly outflows")} sub={tx(imp && imp.detalle && imp.detalle.length ? "Gastos, cuotas de deudas e impuestos de cada año, divididos en 12" : "Gastos y cuotas de deudas de cada año, divididos en 12", "Each year's expenses, debt payments and taxes, divided by 12")} celdas={cels(M.sale, { fuerte: true })} />
      <Fila fuerte grande nombre={tx("= Flujo de caja al mes", "= Monthly cash flow")} sub={tx("Ingresos menos egresos. En verde, te sobra; en rojo, te falta. Toca un año para ver por qué cambia frente al anterior.", "Income minus outflows. Green: surplus; red: shortfall. Tap a year to see why it changes from the previous one.")} celdas={cels(M.queda, { res: true, alto: 52, cada: (v, j) => (j > 0 ? { onClick: () => setPorQue((q) => (q === j ? null : j)), aria: tx(`Ver por qué cambia tu flujo de ${AN[j]}`, `See why your ${AN[j]} cash flow changes`) } : {}) })} />
      {porQue != null ? panelPorQue(porQue) : null}
    </div></div></section>
    </DefCtx.Provider>

    {/* 6-dic-2026 (Santiago: "primero organizar el tablero, luego cada año qué hacer con la plata de las ventas y los saldos de
        ingresos"). Paso 1 = la tabla (vender, cambiar, pagar deudas). Paso 2 = repartir año por año. Este botón separa los dos. */}
    {/* 6-dic-2026 (Santiago: "¿en el 1-2-3 falta un proceso que es proyectar o crear ingresos, inversiones y gastos futuros?"; "uno en
        cualquier escenario futuro mira lo que tiene, lo organiza y también proyecta lo nuevo"). Paso 2 propio: crear lo nuevo. */}
    {demo ? null : (() => { const jIni = cuenta.findIndex((x) => x && ((x.porInvertir || 0) > 1 || (x.llega || 0) > 0.5)), jd = jIni >= 0 ? jIni : 0;
      const nG = fuGas.filter((x) => x && Number(x.anual) > 0).length, nI = fuIng.filter((x) => x && Number(x.mensual) > 0).length;
      const boton = (txt, color, onClick, id) => <button type="button" id={id} style={{ ...btn2, borderColor: color, color: C.tx, borderWidth: 2, fontWeight: 600 }} onClick={onClick}>{txt}</button>;
      return <section id="f10-proyecta" style={{ ...tarjeta, scrollMarginTop: 12, display: "flex", flexDirection: "column", gap: 12 }}>
        <T2 sub={tx("Lo que todavía no tienes y vas a crear desde cero: un ingreso que empieza, un gasto que aparece o algo nuevo que compras. Cada ingreso o gasto nuevo queda como un renglón más en la tabla, marcado «Nuevo en este escenario», y desde ahí lo cambias o lo eliminas.", "What you don't have yet and will create from scratch. Each new item becomes a row in the table, marked \"New in this scenario\".")}>{tx("2 · Crea lo nuevo", "2 · Create what's new")}</T2>
        <div style={{ fontSize: 14, fontWeight: 600, color: C.tx }}>{tx("¿Qué es nuevo en estos años? Escoge uno:", "What's new in these years? Pick one:")}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {boton(tx("+ Un ingreso nuevo", "+ New income"), C.gn, () => { setLqvErr(""); setLqv({ tipo: "ingreso", nombre: "", mensual: "", desde: "1", hasta: "", activoId: "", origen: "nuevo" }); irA("f10-proyecta"); }, "f10-nuevo-ingreso-btn")}
          {boton(tx("+ Un gasto nuevo", "+ New expense"), C.rd, () => { setLqvErr(""); setLqv({ tipo: "gasto", nombre: "", mensual: "", desde: "1", hasta: "" }); irA("f10-proyecta"); }, "f10-nuevo-gasto-btn")}
          {boton(tx("+ Comprar o invertir en algo nuevo (ej.: una bodega)", "+ Buy or invest in something new"), C.am, () => { setLqv(null); setNotaVenta(null); elegirAnio(sel); up({ tipo: "nueva" }); setHecho(tx(`Una inversión nueva se compra con la plata de un año (lo que vendes o lo que te sobra). Escoge el año arriba de este cuadro y llena «Crear una inversión nueva».`, `A new investment is bought with a year's money. Pick the year and fill in "Create a new investment".`)); irA("f10-capital"); }, "f10-nueva-inv-btn")}
        </div>
        <div style={{ fontSize: 12.5, color: C.tx2, lineHeight: 1.5 }}>{tx("¿Algo que ya tienes empieza a rentar, cambia lo que paga o le inviertes más? ¿Pagas o abonas a una deuda? Eso no es nuevo: es del paso 1, toca el año en su renglón de la tabla. Algo nuevo que compras se paga con la plata de un año: el botón te lleva al paso 3.", "Something you already own starts paying or changes? Paying a debt? That's step 1: tap the year on its row. Something new you buy uses a year's money: the button takes you to step 3.")}</div>
        {lqv ? formFut(lqv.tipo) : null}
        {nG + nI > 0 && !lqv ? <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>{tx(`En este escenario ya proyectaste ${nI} ${nI === 1 ? "ingreso" : "ingresos"} y ${nG} ${nG === 1 ? "gasto" : "gastos"} nuevos: están en la tabla, en los bloques Ingresos y Gastos, con la marca «Nuevo en este escenario».`, `You've projected ${nI} new income items and ${nG} new expenses: they're in the table.`)}</div> : null}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", borderTop: `1px solid ${C.bd}`, paddingTop: 12 }}>
          <span style={{ fontSize: 14, color: C.tx, lineHeight: 1.5 }}>{tx("Cuando tengas lo de hoy revisado y lo nuevo creado, pasa al paso 3: qué haces cada año con lo que te queda.", "When today's items are organized and what's new is projected, go to step 3.")}</span>
          <button type="button" style={{ ...btn1 }} onClick={() => { setNotaVenta(null); elegirAnio(jd); irA("f10-capital"); }}>{tx(`Sigue: 3 · repartir la plata (empieza en ${AN[jd]})`, `Next: 3 · allocate the money (from ${AN[jd]})`)}</button>
        </div>
      </section>; })()}
    <section id="f10-capital" style={{ ...tarjeta, scrollMarginTop: 12, borderColor: hayCapital ? C.gn : C.bd, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
        <T2 sub={tx("Elige el año con los botones. Luego, en orden: qué haces con lo que vendiste y qué haces con tu flujo de caja.", "Pick the year. Then, in order: what you do with what you sold and with your cash flow.")}>{tx(`3 · ¿Qué haces con lo que te queda en ${y}?`, `3 · What do you do with what's left in ${y}?`)}</T2>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{AN.map((a, j) => <button key={a} type="button" aria-pressed={j === sel} onClick={() => elegirAnio(j)} style={{ minHeight: 44, padding: "0 10px", borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: "pointer", border: `1px solid ${j === sel ? C.gn : C.bd}`, background: j === sel ? "rgba(0,200,5,0.16)" : "transparent", color: j === sel ? C.gn : C.tx }}>{a}</button>)}</div>
      </div>
      {/* 30-nov-2026 (Santiago: "es muy confuso ver claramente cómo queda cada año"). Arriba del paso 2, la radiografía del año en una
          mirada: si al mes te sobra o te falta, y la suma del año de arriba abajo hasta lo que pasa al siguiente, con lo que tienes al
          terminar. Son las mismas cifras de la tabla del paso 3 para ese año. */}
      {(() => { const x = cuenta[sel] || {}, mesV = M.queda[sel] || 0, comp = (x.comprometido || 0) + repDe(x, (q) => q.tipo === "gasto" || q.tipo === "deuda"), inv = (x.movido || 0) + repDe(x, (q) => q.tipo === "inversion");
        const fl = x.flujo || 0, otros = (x.pasa || 0) - ((x.antes || 0) + (x.llega || 0) + fl - comp - inv), R = (v) => plata(Math.abs(v));
        const tile = { flex: "1 1 200px", border: `1px solid ${C.bd}`, borderRadius: 10, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 2 };
        if (!verCuenta) return null;
        return <div id="f10-radiografia" style={{ border: `1px solid ${C.bd}`, borderRadius: 12, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 10 }}>
          <div><div style={{ fontSize: 16, fontWeight: 700, color: C.tx }}>{tx(`Así queda tu ${y}`, `How your ${y} ends up`)}</div>
            <div style={{ fontSize: 12.5, color: C.tx2 }}>{tx(`El año en una mirada, en pesos de ${y}. Son las mismas cifras de la tabla del paso 3.`, `The year at a glance, in ${y} money.`)}</div></div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            <div style={{ ...tile, borderColor: mesV < -0.5 ? "rgba(255,80,0,0.6)" : "rgba(0,200,5,0.45)" }}>
              <span style={{ fontSize: 12, color: C.tx2 }}>{tx("Tu mes", "Your month")}</span>
              <span style={{ fontSize: 18, fontWeight: 700, color: mesV < -0.5 ? C.rd : C.gn }}>{mesV < -0.5 ? tx(`Te faltan ${R(mesV)} al mes`, `${R(mesV)} short a month`) : tx(`Te sobran ${R(mesV)} al mes`, `${R(mesV)} left a month`)}</span>
              <span style={{ fontSize: 12, color: C.tx2 }}>{mesV < -0.5 ? tx(`Lo que falta (${R(fl)} en el año) sale de tu capital de ${y}.`, `The shortfall comes out of your ${y} capital.`) : tx(`En el año: ${R(fl)}.`, `For the year: ${R(fl)}.`)}</span></div>
            <div style={tile}><span style={{ fontSize: 12, color: C.tx2 }}>{tx(`Pasa a ${y + 1} como capital disponible`, `Carries to ${y + 1}`)}</span><span style={{ fontSize: 18, fontWeight: 700, color: (x.pasa || 0) < -0.5 ? C.rd : C.tx }}>{plata(x.pasa || 0)}</span></div>
            <div style={tile}><span style={{ fontSize: 12, color: C.tx2 }}>{tx(`Patrimonio al terminar ${y}`, `Net worth at the end of ${y}`)}</span><span style={{ fontSize: 18, fontWeight: 700, color: C.tx }}>{plata(M.pat[sel] || 0)}</span></div>
          </div>
          {true ? <div style={{ display: "flex", flexDirection: "column", gap: 4, maxWidth: 640 }}>
            <Linea a={r.sinAutomaticos ? tx("De tu Reserva disponible", "From your available reserve") : sel === 0 ? tx("Traes de antes", "Carried over") : tx(`Traes de ${y - 1}`, `Carried from ${y - 1}`)} b={plata(x.antes || 0)} />
            {(x.llega || 0) > 0.5 ? <Linea a={tx("+ Te llega por ventas y retiros", "+ From sales and withdrawals")} b={plata(x.llega)} /> : null}
            {Math.abs(fl) > 0.5 ? <Linea a={fl >= 0 ? tx(`+ Te sobra en el año (${R(fl / 12)} al mes × 12)`, `+ Surplus for the year`) : tx(`− Te falta para vivir en el año (${R(fl / 12)} al mes × 12)`, `− Living shortfall for the year`)} b={R(fl)} color={fl < 0 ? C.rd : undefined} /> : null}
            {comp > 0.5 ? <Linea a={tx("− Pagas deudas, compras y gastos", "− Debts, purchases and spending")} b={plata(comp)} /> : null}
            {inv > 0.5 ? <Linea a={tx("− Inviertes", "− You invest")} b={plata(inv)} /> : null}
            {Math.abs(otros) > 1 ? <Linea a={otros > 0 ? tx("+ Otros (sale de tu fondo de reserva o vuelve a tu capital)", "+ Other (from your reserve)") : tx("− Otros (a tu fondo de reserva)", "− Other (to your reserve)")} b={R(otros)} /> : null}
            <div style={{ borderTop: `1px solid ${C.bd2}`, margin: "2px 0" }} />
            <Linea fuerte color={(x.pasa || 0) > 0.5 ? C.gn : C.tx} a={tx(`= Pasa a ${y + 1}`, `= Carries to ${y + 1}`)} b={plata(x.pasa || 0)} />
          </div> : null}

          {deudasSinPago.length ? <div role="note" style={{ fontSize: 13, color: C.am, lineHeight: 1.5 }}>{tx(`Ojo: ${deudasSinPago.map((q) => `«${q.nombre}» (${plata(q.saldo)})`).join(", ")} ${deudasSinPago.length > 1 ? "no tienen" : "no tiene"} cuota ni año de pago, así que no ${deudasSinPago.length > 1 ? "salen" : "sale"} de tu plata en ningún año. Márcalo en el bloque Deudas de la tabla, tocando el año en que la pagas.`, `Note: some debts have no installment or payoff year, so they never leave your money. Mark the year in the Debts block.`)}</div> : null}
        </div>; })()}
      {(() => { const sobraM = Math.max(0, g.mes || 0) / 12, ya = Math.max(0, usable), v2 = vista2 || (ya > 1 || movidas.length ? "capital" : "mes"), traes = (g.antes || 0) > 0.5;
        const card = (k, n, titulo, cifra, accion) => { const on = v2 === k; return <button key={k} type="button" aria-pressed={on} onClick={() => setVista2(k)} style={{ flex: "1 1 280px", textAlign: "left", minHeight: 44, cursor: "pointer", borderRadius: 12, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 6, background: on ? "rgba(0,200,5,0.12)" : "rgba(var(--fp-ink),0.03)", border: `2px solid ${on ? C.gn : C.bd}`, color: C.tx }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 26, height: 26, borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, background: on ? C.gn : "transparent", color: on ? "#000" : C.gn, border: `2px solid ${C.gn}` }}>{n}</span><span style={{ fontSize: 14, fontWeight: 600 }}>{titulo}</span></span>
          <span style={{ fontSize: 24, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{cifra}</span>
          <span style={{ fontSize: 13.5, fontWeight: 600, color: on ? C.gn : C.tx2 }}>{on ? tx("↓ Lo decides abajo", "↓ Decide below") : accion}</span></button>; };
        return <div id="f10-paso2-elige" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {deudasSinPago.length ? <div role="note" style={{ fontSize: 13.5, color: C.tx, lineHeight: 1.5, border: `1px solid ${C.am}`, background: "rgba(245,158,11,0.08)", borderRadius: 10, padding: "8px 12px" }}>{tx(`Antes de repartir: ${deudasSinPago.map((q) => `«${q.nombre}» (${plata(q.saldo)})`).join(", ")} no ${deudasSinPago.length > 1 ? "tienen" : "tiene"} año de pago. Márcalo en la tabla, bloque Deudas, para que salga de tu plata ese año.`, `Before allocating: some debts have no payoff year. Mark it in the Debts block.`)}</div> : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            {r.sinAutomaticos ? (() => {
              // 7-dic-2026 (Santiago: "en cada año uno ve lo que sobra de ventas, lo que se tiene de reserva y lo que queda de cashflow"; "todo
              // dinero que sobre de cada año pasa a reserva disponible, a una tasa que uno determine"). R = lo que no usaste antes, con lo que rindió.
              const kR = nuevas.findIndex((q) => q && q.alMes && !q._apagada && q.reservaDisponible), idR = kR >= 0 ? "nueva_" + kR : null, filaR = idR ? M.act.find((x) => x.id === idR) : null;
              const extra = filaR && sel > 0 ? filaR.val[sel - 1] || 0 : 0, yaR = idR ? Number(((retiros[idR] || {})[t])) || 0 : 0, abiertoR = vtaEd === "rva:" + t, abiertoT = vtaEd === "rvt";
              const guardaR = (v) => pon((p) => { const o = { ...(p.retirosActivos || {}) }, q = { ...(o[idR] || {}) }; if (v == null) delete q[t]; else q[t] = v / fac; if (Object.keys(q).length) o[idR] = q; else delete o[idR]; return { retirosActivos: o }; });
              const tasaP = Math.round((Number(r.tasaReserva) || 0) * 1000) / 10, onR = v2 === "reserva";
              const onCap = v2 === "capital", act = () => setVista2("capital");
              return <div key="R" id="f10-reserva-card" role="button" tabIndex={0} aria-pressed={onCap} onClick={act} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); act(); } }} style={{ flex: "1 1 280px", minHeight: 44, cursor: "pointer", borderRadius: 12, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 6, background: onCap ? "rgba(0,200,5,0.12)" : "rgba(var(--fp-ink),0.03)", border: `2px solid ${onCap ? C.gn : C.bd}`, color: C.tx }}>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}><span style={{ width: 26, height: 26, borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, background: onCap ? C.gn : "transparent", color: onCap ? "#000" : C.gn, border: `2px solid ${C.gn}` }}>A</span><span style={{ fontSize: 15, fontWeight: 700 }}>{sel === 0 ? tx("Tu Reserva disponible", "Your available reserve") : tx(`Tu Reserva disponible (traes de ${y - 1})`, `Your available reserve (from ${y - 1})`)}</span></span>
                <span style={{ fontSize: 24, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{plata(resAntes)}</span>
                <span style={{ fontSize: 12.5, color: C.tx2, lineHeight: 1.45 }}>{tx("Lo que no usaste antes, con lo que rindió.", "What you didn't use before, with its return.")}</span>
                {deReserva > 0.5 ? <span style={{ fontSize: 13, fontWeight: 600, color: C.am }}>{tx(`Este año usas ${plata(deReserva)} de aquí · quedan ${plata(quedaReserva)}`, `You use ${plata(deReserva)} this year · ${plata(quedaReserva)} left`)}</span> : resAntes > 0.5 ? <span style={{ fontSize: 13, color: C.tx2 }}>{tx("Este año no la tocas.", "Not touched this year.")}</span> : null}
                <span style={{ fontSize: 12.5, color: C.tx, lineHeight: 1.5, background: "rgba(0,200,5,0.08)", borderRadius: 6, padding: "6px 8px" }}><b>{tx("Cómo usarla:", "How to use it:")}</b> {tx("abajo, a la derecha, en «¿Qué haces?» escoge invertir o pagar una deuda y escribe cuánto. Sale de esta plata (junto con la de ventas). Lo que no uses se queda aquí y sigue rindiendo.", "below, under \"What do you do?\", choose invest or pay a debt and the amount. It comes out of this money. What you don't use stays here.")}</span>
                <span style={{ fontSize: 13.5, fontWeight: 600, color: onCap ? C.gn : C.tx2 }}>{onCap ? tx("↓ Lo decides abajo", "↓ Decide below") : tx("¿Qué haces con esto? Toca aquí", "What do you do with it? Tap here")}</span>
                <span onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()} style={{ fontSize: 12.5, color: C.tx2, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>{abiertoT ? <><Txt id="f10-rva-tasa" value={vtaTxt} on={setVtaTxt} ph={String(tasaP)} /><span>% {tx("al año", "a year")}</span><button type="button" style={{ ...btn2, minHeight: 44 }} onClick={() => { const v = pct(vtaTxt); pon({ reservaTasaPct: Number.isFinite(v) ? v : undefined }); setVtaEd(null); }}>{tx("Guardar", "Save")}</button><button type="button" style={lnk} onClick={() => setVtaEd(null)}>{tx("Cancelar", "Cancel")}</button></>
                  : <>{tx(`Rinde ${String(tasaP).replace(".", ",")} % al año`, `Earns ${tasaP}% a year`)}{cfg.reservaTasaPct == null || cfg.reservaTasaPct === "" ? tx(" (como un CDT)", " (like a CD)") : ""}{demo ? null : <button type="button" style={lnk} onClick={() => { setVtaEd("rvt"); setVtaTxt(String(tasaP).replace(".", ",")); }}>{tx("Cambiar la tasa", "Change the rate")}</button>}</>}</span>
              </div>; })() : null}
            {card("capital", r.sinAutomaticos ? "B" : "A", r.sinAutomaticos ? tx(`De ventas te llegan en ${y}`, `From sales in ${y}`) : traes ? tx(`De ventas y lo que traes de ${y - 1}`, `From sales and carried from ${y - 1}`) : tx("De ventas te quedan", "Left from sales"), plata(r.sinAutomaticos ? ventasLlega : ya), r.sinAutomaticos && !(ventasLlega > 0.5) ? tx(`En ${y} no vendes nada`, `Nothing sold in ${y}`) : tx("¿Qué haces con esto? Toca aquí", "What do you do with it? Tap here"))}
            {card("mes", r.sinAutomaticos ? "C" : "B", (g.faltaMes || 0) > 0.5 && sobraM > 0.5 ? tx("De lo apartado para vivir no usas", "Unused from the living set-aside") : tx("De flujo de caja te sobran", "Cash-flow surplus"), `${plata(sobraM)} ${tx("al mes", "a month")}`, (g.faltaMes || 0) > 0.5 && sobraM > 0.5 ? tx(`Porque lo que inviertes en ${y} te paga durante el año. ¿Qué haces con esto? Toca aquí`, "What do you do with it? Tap here") : tx("¿Qué haces con esto? Toca aquí", "What do you do with it? Tap here"))}
          </div>
        </div>; })()}
      {(vista2 || (Math.max(0, usable) > 1 || movidas.length ? "capital" : "mes")) === "mes" && edita == null && editaR == null ? null : !hayCapital && edita == null && editaR == null ? <div style={{ fontSize: 14, lineHeight: 1.55, color: C.tx }}>{tx(`En ${y} no tienes capital disponible para repartir. Aparece cuando vendes o liquidas algo en la tabla de arriba, o cuando te sobra plata de un año anterior. Elige otro año con los botones.`, `In ${y} you have no available capital to allocate. It appears when you sell something in the table above, or when money is left from an earlier year. Pick another year with the buttons.`)}</div>
        : <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
          <div style={{ flex: "1 1 380px", minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
            {/* 30-nov-2026 (Santiago: "me dice que del 2026 me sobra cada mes 7 mm y abajo que al año siguiente pasan $371.965.853,
                ¿cómo será posible?"; "cómo detallar y organizar mejor la información para tener una radiografía clara"). El año se
                lee en cuatro bloques que no se mezclan: 1) tu capital disponible (ventas, lo que traes, deudas que pagas), 2) qué
                haces con él (a la derecha), 3) lo que te sobra cada mes y cómo lo repartes, 4) con qué pasas al año siguiente, que
                suma a la vista el capital sin usar (bloque 1) y lo que te quedó del mes en el año (bloque 3). Antes la columna de
                la izquierda mezclaba capital y mes, y el renglón del mes decía que «pasaban» $7.830.488 cuando eran al mes. */}
            <div style={{ fontSize: 12, fontWeight: 700, color: C.tx2, textTransform: "uppercase", letterSpacing: 0.4 }}>{tx(`Tu capital disponible de ${y}`, `Your ${y} available capital`)}</div>
            <Linea a={r.sinAutomaticos ? tx(sel === 0 ? "De tu Reserva disponible" : `+ De tu Reserva disponible (lo que no usaste hasta ${y - 1}, con lo que rindió)`, "From your available reserve") : sel === 0 ? tx("Traes de antes", "Carried over") : tx(`Traes de ${y - 1}`, `Carried from ${y - 1}`)} b={plata(g.antes || 0)} />
            {/* 30-nov-2026 (Santiago: "aquí algo está mal, a mí no me queda todo ese saldo de Orlando; Orlando tiene mucha deuda"). Cada venta
                dice cuánto vale y cuánto de su deuda se paga con ella. Las deudas que parecen de esa inversión (llevan su nombre) pero no están
                conectadas se avisan: con la venta no se pagan y su cuota sigue; un toque las conecta en este escenario (cfg.deudaDe). */}
            {(g.llegan || []).map((l, i) => { const pd = Number(l.pagoDeuda) || 0, palabra = String(l.nombre || "").toLowerCase().split(/\s+/).filter((w) => w.length > 3 && !["casa", "apartamento", "apartamentos", "propiedad", "lote", "local"].includes(w))[0];
              const sueltas = l.id && palabra ? (r.deudas || []).filter((d) => !d.activoId && !d.pagar && !d.pagaAnio && String(d.nombre || "").toLowerCase().includes(palabra) && (!d.finAnio || d.finAnio >= (sel + 1))) : [];
              return <div key={i} style={{ display: "flex", flexDirection: "column", gap: 2 }}><Linea key={i} a={`+ ${/^(Vendes|Lo que vendes|You sell|What you sell|De tu reserva|Sacas|From|Taken)/.test(l.nombre) ? l.nombre : l.tipo === "retiro" ? `${l.parcial ? tx("Retiras una parte de", "You withdraw part of") : tx("Retiras todo de", "You withdraw all of")} ${l.nombre}` : `${tx("Vendes", "You sell")} ${l.nombre}`}`} b={plata(l.monto)} />
                {pd > 0.5 ? <div style={{ paddingLeft: 14, fontSize: 12.5, color: C.tx2 }}>{tx(`Vale ${plata(l.monto + pd)}; con la venta pagas ${plata(pd)} de su deuda y te llega lo de la derecha.`, `Worth ${plata(l.monto + pd)}; the sale pays ${plata(pd)} of its debt.`)}</div> : null}
                {sueltas.map((d) => <div key={d.id} style={{ paddingLeft: 14, fontSize: 12.5, color: C.am, lineHeight: 1.45 }}>{tx(`«${d.nombre}» (debes hoy ${plata(d.saldo || 0)}) no está conectada a ${l.nombre}: con la venta no se paga y su cuota sigue.`, `"${d.nombre}" isn't linked to ${l.nombre}: the sale doesn't pay it.`)} {demo ? null : <button type="button" style={{ ...lnk, fontSize: 12.5 }} onClick={() => pon((p) => ({ deudaDe: { ...(p.deudaDe || {}), [d.id]: l.id } }))}>{tx("Pagarla con esta venta", "Pay it with this sale")}</button>}</div>)}
              </div>; })}
            {g.faltaMes > 0.5 ? <Linea a={tx(`− Apartas para vivir en ${y}`, `− Set aside for living in ${y}`)} b={plata(g.faltaMes)} /> : null}
            {/* 10-dic-2026 (Santiago: "por un lado me dice que necesito 372 MM para cubrir gastos y después en la tabla me sigue saliendo que falta 52 MM").
                Lo apartado se calcula antes de lo que inviertes ese año; lo que esas inversiones pagan durante el año devuelve parte. */}
            {g.faltaMes > 0.5 ? (() => { const neto = Math.max(0, -(Number(g.flujo) || 0)), vuelve = Math.max(0, g.faltaMes - neto); return vuelve > 0.5 ? <div style={{ fontSize: 12.5, color: C.tx2, lineHeight: 1.5, margin: "-2px 0 4px" }}>
              {tx(`Es lo que te faltaría sin lo que inviertes en ${y}. Esa inversión te paga ${plata(vuelve)} durante el año (${plata(vuelve / 12)} al mes), así que lo que de verdad te falta para vivir es ${plata(neto)}: es el «No alcanza» de la tabla. Lo que no uses de lo apartado vuelve a tu Reserva disponible.`, `It's what you'd be short without your ${y} investment, which pays ${plata(vuelve)} during the year; your real shortfall is ${plata(neto)}.`)}
            </div> : null; })() : null}
            <div style={{ borderTop: `1px solid ${C.bd2}`, margin: "2px 0" }} />
            {/* 6-dic-2026 (Santiago: "el 437 y el 600 deberían estar con la misma jerarquía para ver fácilmente qué se hizo con la plata").
                Primero la plata del año; luego, en una sola lista numerada, lo que haces con ella: pagos de deuda en rojo, inversiones en amarillo. */}
            {/* 6-dic-2026 (Santiago: "no queda claro dónde o cuándo se puede usar la reserva disponible"). En el capital de cada año (desde el
                segundo) se dice cuánto tienes guardado ahí y se puede sacar una parte: entra a tu plata de ese año (cfg.retirosActivos). */}
            {/* 6-dic-2026 (Santiago, viendo vender Puerto Madero y Rapicredit en 2028: "¿y la ganancia ocasional de estas ventas?"). El impuesto de lo
                que vendes un año va en la declaración de ese año y se paga al siguiente: se dice aquí, en el año de la venta, con cuánto y cuándo. */}
            {(() => { const dI = imp && imp.detalle ? imp.detalle[sel] : null, vs = (dI && dI.ventas) || []; if (!vs.length) return null;
              const tot = dI.impuestoVentas || 0, sinCosto = vs.filter((v) => v.falta), liq = vs.filter((v) => v.sinGanancia);
              return <div id="f10-go-venta" role="note" style={{ fontSize: 13, lineHeight: 1.5, color: C.tx, border: `1px dashed ${C.rd}`, borderRadius: 8, padding: "8px 10px" }}>
                <b>{tx("Ganancia ocasional de estas ventas:", "Capital gains tax on these sales:")}</b>{" "}
                {tot > 0.5 ? tx(`unos ${plata(tot)}. No sale en ${y}: va en tu declaración de ${y} y se paga en ${y + 1}, por eso lo ves en ${y + 1} como «Impuesto por lo que vendiste en ${y}».`, `about ${plata(tot)}, paid in ${y + 1}.`) : tx(`con tus datos da $0.`, `$0 with your data.`)}
                {liq.length ? <div>{tx(`${liq.map((v) => v.nombre).join(", ")}: es plata que ya tenías (una cuenta o un fondo), no deja ganancia ocasional.`, `${liq.map((v) => v.nombre).join(", ")}: cash you already had, no gain.`)}</div> : null}
                {sinCosto.length ? <div style={{ color: C.am }}>{tx(`${sinCosto.map((v) => v.nombre).join(", ")}: no tiene lo que te costó en Patrimonio, así que no se calcula. Escríbelo en «Ver venta por venta».`, `${sinCosto.map((v) => v.nombre).join(", ")}: no cost recorded.`)}</div> : null}
                <div style={{ color: C.tx2 }}>{tx("Es una estimación con tus datos; el valor real lo calcula tu contador.", "An estimate; your accountant computes the real value.")} {sel + 1 < N ? <button type="button" style={lnk} onClick={() => elegirAnio(sel + 1)}>{tx(`Ver ${y + 1}`, `See ${y + 1}`)}</button> : null}</div>
              </div>; })()}
            {(g.compromisos || []).length || movidas.length ? <>
              <Linea fuerte a={tx(`= Tu plata de ${y}`, `= Your ${y} money`)} b={plata(usable + (g.comprometido || 0))} />
              <div style={{ fontSize: 12.5, color: C.tx, fontWeight: 700, marginTop: 6 }}>{tx(`Qué haces con ella en ${y}:`, `What you do with it in ${y}:`)}</div></> : null}
            {(g.compromisos || []).map((l, i) => { const qd = demo ? null : l.abono ? quitaAbono(l.abono) : quitaDeuda(l.nombre);
              return <div key={"c" + i} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, alignItems: "center", border: `1px solid ${C.rd}`, background: "rgba(255,80,0,0.10)", borderRadius: 8, padding: "6px 10px", color: C.tx }}>
                <span><b style={{ color: C.rd }}>{i + 1} ·</b> {l.nombre}{qd ? <> <button type="button" style={lnk} aria-label={`${tx("Quitar", "Remove")}: ${l.nombre}`} onClick={qd}>{tx("Quitar", "Remove")}</button></> : null}
                  {/* 6-dic-2026 (Santiago: "que se pueda editar o restablecer el valor del impuesto"). En el mismo renglón: Editar lleva a venta por
                      venta (año de la venta) y Restablecer borra lo escrito (valor del contador o costo) y vuelve al cálculo. */}
                  {l.tipo === "I" && !demo ? (() => { const vPrev = (imp && imp.detalle && imp.detalle[sel - 1] && imp.detalle[sel - 1].ventas) || [], ids = vPrev.filter((v) => v.manual || v.costoEscrito).map((v) => v.id);
                    const dA = (imp && imp.detalle && imp.detalle[sel]) || {}, man = !!dA.ventasManual, hayEscrito = man || ids.length > 0;
                    return <>{man ? <span style={{ color: C.am, fontSize: 12.5 }}> · {tx(`lo escribiste tú; el sistema sugiere ${plata(dA.pagaVentasCalc || 0)}`, `you entered it; suggested ${plata(dA.pagaVentasCalc || 0)}`)}</span> : ids.length ? <span style={{ color: C.am, fontSize: 12.5 }}> · {tx("con valores que escribiste", "with values you entered")}</span> : <span style={{ color: C.tx2, fontSize: 12.5 }}> · {tx("sugerido por el sistema", "system suggestion")}</span>}
                      {" "}{edImp("iv:" + t, l.monto, (val) => pon((p) => ({ impuestoVentasAnio: { ...(p.impuestoVentasAnio || {}), [t]: val } })), tx("Editar", "Edit"), `${tx("Editar el impuesto de", "Edit the tax of")} ${y}`)}
                      {hayEscrito ? <>{" · "}<button type="button" style={lnk} onClick={() => { pon((p) => { const iv = { ...(p.impuestoVenta || {}) }, cv = { ...(p.costoVenta || {}) }, ia = { ...(p.impuestoVentasAnio || {}) }; ids.forEach((id) => { delete iv[id]; delete cv[id]; }); delete ia[t]; return { impuestoVenta: iv, costoVenta: cv, impuestoVentasAnio: ia }; }); setHecho(tx(`Listo: el impuesto por lo que vendiste en ${y - 1} vuelve al valor que sugiere el sistema con tus datos de Patrimonio.`, `Done: back to the suggested value.`)); }}>{tx("Restablecer el valor sugerido", "Reset to suggested value")}</button></> : null}
                      {" · "}<button type="button" style={lnk} onClick={() => { elegirAnio(Math.max(0, sel - 1)); setVerImp(true); irA("f10-impuestos"); }}>{tx("Ver venta por venta", "See each sale")}</button></>; })() : null}</span>
                <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", color: C.rd }}>− {plata(l.monto)}</span></div>; })}
            {/* 6-dic-2026 (Santiago: "¿de dónde saca y con qué fórmula que por vender pago 83 mm? dejar una anotación: es un resultado de los
                datos entregados al sistema, los impuestos deben ser valorados por su contador; no quiero tener problemas por recomendar valores"). */}
            {(g.compromisos || []).some((l) => l.tipo === "I") ? <div role="note" style={{ fontSize: 12.5, color: C.tx2, lineHeight: 1.5, paddingLeft: 4 }}>
              {tx(`El impuesto por lo que vendiste en ${y - 1} es una estimación automática con los datos que cargaste: la ganancia de cada venta (lo que la vendes menos lo que te costó, según Patrimonio) × ${Math.round(TARIFA_GO * 100)} %. No es asesoría tributaria: el valor real lo debe calcular tu contador.`, `The tax on what you sold in ${y - 1} is an automatic estimate from your data: each sale's gain × ${Math.round(TARIFA_GO * 100)}%. Not tax advice: your accountant must calculate the real figure.`)}{" "}
              <button type="button" style={{ ...lnk, fontSize: 12.5 }} onClick={() => { elegirAnio(Math.max(0, sel - 1)); setVerImp(true); irA("f10-impuestos"); }}>{tx(`Ver venta por venta y escribir el valor de tu contador`, `See each sale and enter your accountant's figure`)}</button></div> : null}
            {movidas.map((m, k) => <div key={m.k} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, alignItems: "center", border: `1px solid ${C.am}`, background: "rgba(245,158,11,0.10)", borderRadius: 8, padding: "6px 10px", color: C.tx }}>
              <span><b style={{ color: C.am }}>{(g.compromisos || []).length + k + 1} ·</b> {m.txt} {demo ? null : <><button type="button" style={lnk} aria-label={`${tx("Editar", "Edit")}: ${m.txt}`} onClick={m.editar}>{tx("Editar", "Edit")}</button> · <button type="button" style={lnk} aria-label={`${tx("Eliminar", "Delete")}: ${m.txt}`} onClick={m.quitar}>{tx("Eliminar", "Delete")}</button></>}</span><span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>− {plata(m.monto)}</span></div>)}
            {/* 28-nov-2026 (Santiago: "¿cómo así que puedo usar 441 millones y qué me hizo los 41?… no le di instrucción de invertir 41 millones
                en esta tabla"). La cuenta tiene que cerrar a la vista: todo lo que el escenario ya usa de ese capital sale con su nombre, aunque
                venga de los pasos de antes. Lo que no tenga nombre se dice como tal, con la forma de quitarlo. */}
            {(() => { const otras = (g.movidas || []).filter((m) => m.cuenta && m.monto > 0.5 && !(m.ref && movidas.some((q) => q.k === m.ref))), rvaA = Math.max(0, Number(g.reservaDeAqui) || 0);
              const resto = usable - movidas.reduce((t0, m) => t0 + (m.monto || 0), 0) - otras.reduce((t0, m) => t0 + m.monto, 0) - rvaA - porUsar;
              return <div id="f10-capital-usos" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {otras.map((m, k) => <Linea key={"o" + k} a={tx(`− ${m.nombre} (ya estaba en este escenario)`, `− ${m.nombre} (already in this scenario)`)} b={plata(m.monto)} />)}
                {rvaA > 0.5 ? <Linea a={tx(`− Guardas en tu fondo de reserva en ${y} (ya estaba en este escenario)`, `− Saved to your reserve fund in ${y} (already in this scenario)`)} b={plata(rvaA)} /> : null}
                {resto > 1 ? <Linea a={tx(`− Otros usos de ${y} que ya estaban en este escenario`, `− Other ${y} uses already in this scenario`)} b={plata(resto)} /> : null}
                {(otras.length || rvaA > 0.5 || resto > 1) && !demo ? <><div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>{tx("Esa plata ya estaba usada en este escenario desde antes; no la pusiste en esta tabla.", "That money was already used in this scenario from before; you did not set it in this table.")}</div>{botonLimpio()}</> : null}</div>; })()}
            <div style={{ borderTop: `1px solid ${C.bd2}`, margin: "2px 0" }} />
            {r.sinAutomaticos && resAntes > 0.5 ? <div id="f10-uso-reserva" style={{ fontSize: 13, lineHeight: 1.5, color: C.tx, border: `1px solid ${C.bd2}`, borderRadius: 8, padding: "6px 10px" }}>{deReserva > 0.5 ? tx(`De tu Reserva disponible usas ${plata(deReserva)} este año (lo de ventas no alcanzó para lo que haces y lo que te falta para vivir). Quedan ${plata(quedaReserva)} en la reserva.`, `You use ${plata(deReserva)} of your reserve this year. ${plata(quedaReserva)} left.`) : tx(`No tocas tu Reserva disponible este año: lo que haces sale de lo de ventas. Siguen ${plata(resAntes)} en la reserva.`, `You don't touch your reserve this year.`)}</div> : null}
            {porUsar >= -1 ? <Linea fuerte color={C.gn} a={tx(`= Capital disponible por usar en ${y}`, `= ${y} available capital left to use`)} b={plata(porUsar < 2 ? 0 : porUsar)} /> : <Linea fuerte color={C.rd} a={tx("= Te pasaste por", "= Overspent by")} b={plata(-porUsar)} />}
          </div>
          <div style={{ flex: "1.3 1 460px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: C.tx }}>{demo ? tx("En modo demo no se pueden hacer cambios.", "Changes are disabled in demo mode.") : !movidas.length ? (r.sinAutomaticos ? tx(`¿Qué haces con tu plata de ${y} (tu reserva + lo de ventas)? Tienes ${plata(Math.max(0, porUsar))} para usar; puedes repartirla en varias partes.`, `What do you do with your ${y} money (reserve + sales)? You have ${plata(Math.max(0, porUsar))}.`) : tx("¿Qué haces con esa plata? Puedes repartirla en varias partes.", "What do you do with that money? You can split it into parts.")) : porUsar > 1 ? tx(r.sinAutomaticos ? `De tu plata de ${y} (reserva + ventas) te quedan ${plata(porUsar)} por usar. ¿Qué haces con eso?` : `Parte ${movidas.length + 1}: te quedan ${plata(porUsar)} por usar. ¿Qué haces con eso?`, `Part ${movidas.length + 1}: ${plata(porUsar)} left to use. What do you do with it?`) : tx(`Ya repartiste todo tu capital disponible de ${y}.`, `You've allocated all your ${y} available capital.`)}</div>
            {demo ? null : movidas.length && porUsar <= 1 && edita == null && editaR == null ? <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>{tx("Si quieres cambiar algo, toca «Editar» o «Eliminar» en la fila amarilla de la tabla. Lo que creaste ya está ahí.", "To change something, tap \"Turn off\" on the part you want to redo. What you created is in the table, highlighted in yellow.")}</div>
              : <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
                {editaR != null && reinv[editaR] ? <div id="f10-editando" style={{ flex: "1 1 100%", fontSize: 14, fontWeight: 600, color: C.am }}>{tx(`Estás editando lo que le inviertes a «${nomInv(reinv[editaR].activoId)}» en ${y}. Cambia el valor y toca «Guardar cambios».`, `You are editing what you invest in "${nomInv(reinv[editaR].activoId)}" in ${y}. Change the amount and tap "Save changes".`)}</div> : null}
                {edita != null ? <div id="f10-editando" style={{ flex: "1 1 100%", fontSize: 14, fontWeight: 600, color: C.am }}>{tx(`Estás editando «${nomNueva(nuevas[edita])}». Cambia lo que quieras y toca «Guardar cambios».`, `You are editing "${nomNueva(nuevas[edita])}". Change what you want and tap "Save changes".`)}</div> : null}
                {edita != null || editaR != null ? null : <Campo etiqueta={tx("¿Qué haces?", "What do you do?")}><Sel id="f10-tipo" value={f.tipo} on={(v) => up({ tipo: v })} ops={[["nueva", tx("Crear una inversión nueva", "Create a new investment")], ["suma", tx("Invertirle más dinero a una que ya tienes", "Invest more in one you already have")], ["deuda", tx("Pagar una deuda", "Pay off a debt")]]} /></Campo>}
                {f.tipo === "nueva" ? <><Campo etiqueta={tx("Tipo de inversión", "Investment type")}><Sel id="f10-preset" value={f.preset} on={(v) => up({ preset: v, rend: "" })} ops={presetsLista()} /></Campo>
                  {f.preset === "fincaRaiz" ? <Campo etiqueta={tx("¿Cómo es el negocio?", "What kind of deal?")}><Sel id="f10-pr-tipo" value={f.prTipo} on={(v) => up({ prTipo: v })} ops={prTipos()} /></Campo> : null}
                  <Campo etiqueta={tx("Nombre (opcional)", "Name (optional)")}><Txt id="f10-nombre" value={f.nombre} on={(v) => up({ nombre: v, esOtra: false })} ph={tx("Ej.: Bodega, CDT", "E.g. Warehouse, CD")} /></Campo></> : null}
                {mismoNombre ? <div id="f10-ya-existe" role="status" style={{ flex: "1 1 100%", fontSize: 13, lineHeight: 1.5, color: C.tx, border: `1px solid ${C.am}`, borderRadius: 8, padding: "10px 12px" }}>
                  {yaExiste ? <>{tx(`Ya tienes «${mismoNombre.nombre}» en este escenario${mismoNombre.anio ? ` (empieza en ${AN[mismoNombre.anio - 1]})` : ""}. Esta plata se le suma a esa, con la rentabilidad que ya tiene, y queda en un solo renglón.`, `You already have "${mismoNombre.nombre}" in this scenario${mismoNombre.anio ? ` (starts in ${AN[mismoNombre.anio - 1]})` : ""}. This money is added to it, at its current return, in a single row.`)}{" "}
                    <button type="button" style={lnk} onClick={() => up({ esOtra: true })}>{tx("Es otra inversión distinta", "It's a different investment")}</button></>
                    : <>{tx(`Vas a crear otra inversión aparte con el mismo nombre, «${mismoNombre.nombre}». Van a quedar dos renglones.`, `You're creating a separate investment with the same name, "${mismoNombre.nombre}". There will be two rows.`)}{" "}
                    <button type="button" style={lnk} onClick={() => up({ esOtra: false })}>{tx("Mejor sumársela a la que ya tengo", "Add it to the one I have instead")}</button></>}</div> : null}
                {f.tipo === "nueva" && !esPR && !yaExiste ? <><Campo etiqueta={tx("Rinde al año (%)", "Yearly return (%)")}><Txt id="f10-rend" value={f.rend} on={(v) => up({ rend: v })} ph={rendDef || tx("Ej.: 12", "E.g. 12")} w={86} /></Campo>
                  <Campo etiqueta={tx("De lo que rinde, te llega al mes", "Of its return, paid to you monthly")}><Sel value={f.recibe} on={(v) => up({ recibe: v })} ops={[["100", tx("Todo (te paga renta)", "All (pays income)")], ["50", tx("La mitad", "Half")], ["0", tx("Nada (se reinvierte)", "None (reinvested)")]]} /></Campo></> : null}
                {esPR ? <>{corte}<div style={{ flex: "1 1 100%", fontSize: 13, fontWeight: 600, color: C.tx }}>{tx(`1 · Lo que cuesta (con los precios de ${y})`, `1 · What it costs (at ${y} prices)`)}</div>
                  {T === "planos" ? <><Campo etiqueta={tx("Precio de la propiedad", "Property price")}><Txt id="f10-pr-valor" value={f.prValor} on={(v) => up({ prValor: v })} ph="800.000.000" w={170} plataIn /></Campo><Campo etiqueta={tx("Cuota inicial (%)", "Down payment (%)")}><Txt value={f.prCuota} on={(v) => up({ prCuota: v })} ph="30" w={80} /></Campo><Campo etiqueta={tx("Años hasta la entrega", "Years to delivery")}><Sel value={f.prPlazo} on={(v) => up({ prPlazo: v })} ops={[["0", tx("Este mismo año", "This year")], ["1", tx("1 año", "1 year")], ["2", tx("2 años", "2 years")], ["3", tx("3 años", "3 years")], ["4", tx("4 años", "4 years")]]} /></Campo></>
                    : T === "asociativo" ? <><Campo etiqueta={tx("Lo que pones", "What you put in")}><Txt id="f10-pr-valor" value={f.prValor} on={(v) => up({ prValor: v })} ph="1.350.000.000" w={170} plataIn /></Campo><Campo etiqueta={tx("Dura", "Lasts")}><Sel value={f.prMeses} on={(v) => up({ prMeses: v })} ops={["6", "12", "18", "24", "36"].map((m) => [m, `${m} ${tx("meses", "months")}`])} /></Campo></>
                      : <><Campo etiqueta={tx("Valor del lote", "Lot value")}><Txt id="f10-pr-lote" value={f.prLote} on={(v) => up({ prLote: v })} ph="430.000.000" w={160} plataIn /></Campo><Campo etiqueta={tx("Metros a construir", "Square meters to build")}><Txt id="f10-pr-m2" value={f.prM2} on={(v) => up({ prM2: v })} ph="300" w={90} plataIn /></Campo><Campo etiqueta={tx("Costo por metro", "Cost per meter")}><Txt id="f10-pr-costo" value={f.prCostoM2} on={(v) => up({ prCostoM2: v })} ph="2.000.000" w={130} plataIn /></Campo><Campo etiqueta={tx("Años de obra", "Years to build")}><Sel id="f10-pr-plazo" value={f.prPlazo} on={(v) => up({ prPlazo: v })} ops={[["0", tx("Menos de 1 año", "Under 1 year")], ["1", tx("1 año", "1 year")], ["2", tx("2 años", "2 years")], ["3", tx("3 años", "3 years")]]} /></Campo></>}
                  {corte}<div style={{ flex: "1 1 100%", fontSize: 13, fontWeight: 600, color: C.tx }}>{tx("2 · Lo que vale al terminar y qué haces con ella", "2 · What it's worth at the end and what you do with it")}</div>
                  <Campo etiqueta={T === "asociativo" ? tx("Ganancia sobre lo que pones (%)", "Profit on what you put in (%)") : tx("Al terminar vale más que lo que cuesta (%)", "Worth more than cost at the end (%)")}><Txt value={f.prValE} on={(v) => up({ prValE: v })} ph="20" w={80} /></Campo>
                  {T !== "asociativo" ? <><Campo etiqueta={tx("Después sube cada año (%)", "Then rises yearly (%)")}><Txt value={f.prValA} on={(v) => up({ prValA: v })} ph={tx("Como la inflación", "Like inflation")} w={130} /></Campo><Campo etiqueta={tx("Al terminar", "At the end")}><Sel id="f10-pr-final" value={f.prFinal === "queda" ? "arrienda" : f.prFinal} on={(v) => up({ prFinal: v })} ops={[["usa", tx("Me quedo con ella para vivir", "I keep it to live in")], ["arrienda", tx("Me quedo con ella para rentar", "I keep it to rent out")], ["vende", tx("La vendo", "I sell it")]]} /></Campo></> : null}
                  {!prVende && f.prFinal !== "usa" ? <Campo etiqueta={tx("Renta al mes desde la entrega", "Monthly rent from delivery")}><Txt id="f10-pr-renta" value={f.prRenta} on={(v) => up({ prRenta: v })} ph={tx("Ej.: 8.500.000", "E.g. 8,500,000")} plataIn /></Campo> : null}
                  {prVende && T !== "asociativo" ? <Campo etiqueta={tx("La vendo", "I sell it")}><Sel value={f.prVendeEn} on={(v) => up({ prVendeEn: v })} ops={[["0", tx("Apenas la entregan", "At delivery")], ["1", tx("1 año después", "1 year later")], ["2", tx("2 años después", "2 years later")], ["3", tx("3 años después", "3 years later")]]} /></Campo> : null}
                  {prVende ? <><Campo etiqueta={tx("¿Se repite?", "Does it repeat?")}><Sel value={f.prRepite} on={(v) => up({ prRepite: v })} ops={[["no", tx("Una sola vez", "Just once")], ["si", tx("Se repite hasta el final del plan", "Repeats until the end of the plan")]]} /></Campo><Campo etiqueta={tx("La ganancia", "The profit")}><Sel value={f.prDestino} on={(v) => up({ prDestino: v })} ops={[["reinvierte", tx("Se reinvierte", "Is reinvested")], ["flujo", tx("Me llega a mi mes", "Goes to my monthly income")]]} /></Campo></> : null}{corte}</> : null}
                {f.tipo === "suma" ? <Campo etiqueta={tx("¿A cuál?", "Which one?")}><Sel id="f10-activo" value={opsSuma.some((o) => o[0] === f.activo) ? f.activo : (opsSuma[0] || [])[0] || ""} on={(v) => up({ activo: v })} ops={opsSuma} /></Campo> : null}
                {f.tipo === "deuda" ? <Campo etiqueta={tx("¿Cuál?", "Which one?")}><Sel id="f10-deuda" value={deudasVivas.some((d) => d.id === f.deuda) ? f.deuda : (deudasVivas[0] || {}).id || ""} on={(v) => up({ deuda: v })} ops={deudasVivas.map((d) => [d.id, `${d.nombre} · ${tx("debes hoy", "you owe today")} ${plata(d.saldo)}`])} /></Campo> : null}
                {f.tipo === "deuda" ? <Campo etiqueta={tx("¿Cuánto pagas?", "How much?")}><Sel id="f10-deuda-modo" value={f.deudaModo === "parte" ? "parte" : "toda"} on={(v) => up({ deudaModo: v })} ops={[["toda", tx("Toda (lo que debes)", "All of it")], ["parte", tx("Una parte (un abono)", "Part of it (extra payment)")]]} /></Campo> : null}
                {f.tipo === "deuda" && f.deudaModo === "parte" ? <Campo etiqueta={tx(`¿Cuánto abonas? (pesos de ${y})`, `How much? (${y} money)`)}><Txt id="f10-deuda-monto" value={f.deudaMonto || ""} on={(v) => up({ deudaMonto: v })} ph="0" plataIn /></Campo> : null}
                {f.tipo !== "deuda" && !esPR ? <><Campo etiqueta={tx(`¿Cuánto? (pesos de ${y})`, `How much? (${y} money)`)}><Txt id="f10-monto" value={montoTxt} on={(v) => up({ monto: v, montoT: true })} ph="0" plataIn /></Campo>
                  <button type="button" style={{ ...btn2, borderColor: C.gn, color: C.gn }} onClick={() => up({ monto: miles(Math.max(0, Math.floor(porUsar))) })}>{tx(`Usar todo lo que queda de ${y}: ${plata(Math.max(0, Math.floor(porUsar)))}`, `Use all that's left of ${y}: ${plata(Math.max(0, Math.floor(porUsar)))}`)}</button></> : null}
                <button type="button" style={btn1} onClick={agregar}>{edita != null || editaR != null ? tx("Guardar cambios", "Save changes") : yaExiste ? tx(`Sumarle a «${yaExiste.nombre}»`, `Add to "${yaExiste.nombre}"`) : tx("Agregar", "Add")}</button>
                {edita != null || editaR != null ? <button type="button" style={lnk} onClick={() => { setEdita(null); setEditaR(null); setF(FORM0); setAviso(null); }}>{tx("Cancelar", "Cancel")}</button> : null}
                {f.tipo === "nueva" && !yaExiste ? <div id="f10-previa" style={{ flex: "1 1 100%", fontSize: 13, lineHeight: 1.5, color: C.tx, border: `1px solid ${C.bd}`, borderRadius: 8, padding: "10px 12px" }}>{previa()}</div> : null}
              </div>}
            {aviso ? <div role="status" style={{ fontSize: 13, lineHeight: 1.5, color: aviso.ok ? C.gn : C.am }}>{aviso.txt}</div> : null}
          </div>
        </div>}
      {/* 29-nov-2026 (Santiago: "en el modelo anterior era muy bueno eso de qué hacer con lo que sobra cada mes: uno podía repartir ese sobrante
          mensual en una inversión o incluso gasto; eso era bueno y fácil de entender, porque… que pase al año siguiente todo completo no es tan así").
          Vuelve a la tabla: de lo que te sobra al mes ese año, tanto a una inversión, a un gasto o a una deuda. Lo que no repartas pasa al año
          siguiente. Reemplaza la regla por porcentajes (una sola forma de hacerlo). */}
      {["mes", "ambas"].includes(vista2 || (Math.max(0, usable) > 1 || movidas.length ? "capital" : "mes")) ? (() => { const filasR = (Array.isArray((cfg.mesReparto || {})[t]) ? cfg.mesReparto[t] : []), repG = g.reparto || [], sobraMes = Math.max(0, g.mes || 0) / 12, usadoMes = repG.reduce((t0, q) => t0 + (q.usado || 0), 0) / 12, libreMes = Math.max(0, sobraMes - usadoMes);
        const nuevaViva = (id) => { const mm = /^nueva_(\d+)$/.exec(String(id)), q = mm ? nuevas[Number(mm[1])] : null; return !!q && !q._apagada && !q.pr && (Math.round(Number(q.anio)) || 1) <= t; };
        const opsInv = M.act.filter((x) => !String(x.id).startsWith("c_") && !String(x.id).startsWith("ciclo_") && !x.vendidaHoy && (x.val[sel] > 0.5 || nuevaViva(x.id)) && !(ventaDe(x.id) && ventaDe(x.id) <= t)).map((x) => [x.id, x.nombre]);
        const opsDeu = deudasVivas.map((d) => [d.id, d.nombre]);
        const ponFilas = (arr) => pon((p) => { const o = { ...(p.mesReparto || {}) }; if (arr.length) o[t] = arr; else delete o[t]; return { mesReparto: o }; });
        const okRm = rm && leer(rm.monto) > 0 && (rm.tipo === "gasto" || rm.tipo === "reserva" || rm.tipo === "nueva" || rm.id);
        const guardarRm = () => { if (!okRm) return;
          // 6-dic-2026: «A una inversión nueva» la crea sin plata en este año y le manda cada mes lo que escribas.
          // 6-dic-2026 (Santiago: "ahorrar a un fondo de reserva muy bien, pero no deja poner cuánto renta; debería llamarse Reserva disponible").
          // «Ahorrarlo» manda lo del mes a una inversión «Reserva disponible» (renta fija corta, se reinvierte) con su rendimiento; si ya existe, se reusa.
          if (rm.tipo === "reserva") { const kR = nuevas.findIndex((q) => q && q.alMes && !q._apagada && q.reservaDisponible), rd = pct(rm.rend);
            pon((p) => { const ns = [...(p.nuevas || [])]; let k = kR;
              if (k < 0) { k = ns.length; const x = { nombre: tx("Reserva disponible", "Available reserve"), preset: "rfCorto", monto: 0, anio: t, fuente: "venta", pctRecibe: 0, alMes: true, reservaDisponible: true }; if (Number.isFinite(rd)) x.rendimientoNomPct = rd; ns.push(x); }
              else { ns[k] = { ...ns[k], anio: Math.min(Math.round(Number(ns[k].anio)) || t, t) }; if (Number.isFinite(rd)) ns[k].rendimientoNomPct = rd; } // nace desde el primer año en que le ahorras (Codex, PR 193)
              const o = { ...(p.mesReparto || {}) }, act = Array.isArray(o[t]) ? o[t] : [], fila = { tipo: "inversion", id: "nueva_" + k, mensual: leer(rm.monto), nombre: "" };
              o[t] = rm.i != null ? act.map((q, z) => (z === rm.i ? fila : q)) : [...act, fila]; return { nuevas: ns, mesReparto: o }; });
            setRm(null); setHecho(tx(`Listo: cada mes de ${y} ahorras ${plata(leer(rm.monto))} en tu «Reserva disponible». Crece con lo que rinde y la ves en la tabla.`, `Done: each month of ${y} you save ${plata(leer(rm.monto))} in your "Available reserve".`)); return; }
          if (rm.tipo === "nueva") { const preset = rm.preset || "rfLargo", nom = (rm.nombre || "").trim() || (preset === "custom" ? tx("Inversión nueva", "New investment") : ((presetsLista().find((q) => q[0] === preset) || [])[1] || tx("Inversión nueva", "New investment"))), rd = pct(rm.rend);
            if (preset === "custom" && !Number.isFinite(rd)) return;
            pon((p) => { const ns = [...(p.nuevas || [])], k = ns.length, x = { nombre: nom, preset, monto: 0, anio: t, fuente: "venta", pctRecibe: Number(rm.recibe ?? 0), alMes: true }; if (Number.isFinite(rd)) x.rendimientoNomPct = rd; ns.push(x);
              const o = { ...(p.mesReparto || {}) }, act = Array.isArray(o[t]) ? o[t] : [], fila = { tipo: "inversion", id: "nueva_" + k, mensual: leer(rm.monto), nombre: "" };
              o[t] = rm.i != null ? act.map((q, z) => (z === rm.i ? fila : q)) : [...act, fila]; return { nuevas: ns, mesReparto: o }; });
            setRm(null); setHecho(tx(`Listo: creaste «${nom}» en ${y} y cada mes le mandas ${plata(leer(rm.monto))} de lo que te sobra. Ya tiene su fila en la tabla.`, `Done: you created "${nom}" in ${y} and send it ${plata(leer(rm.monto))} a month.`)); return; }
          const fila = { tipo: rm.tipo, id: rm.tipo === "gasto" || rm.tipo === "reserva" ? null : rm.id, mensual: leer(rm.monto), nombre: rm.tipo === "reserva" ? tx("Ahorro en tu fondo de reserva", "Saved to your reserve fund") : rm.tipo === "gasto" ? (rm.nombre || "").trim() || tx("Gasto", "Spending") : "" };
          ponFilas(rm.i != null ? filasR.map((q, k) => (k === rm.i ? fila : q)) : [...filasR, fila]); setRm(null); };
        const usadoAntes = (k) => repG.slice(0, k).reduce((t0, z) => t0 + (z.usado || 0), 0);
        const viejaPct = (Array.isArray(cfg.sobraDestinos) ? cfg.sobraDestinos : []).filter((q) => q && q.id && Number(q.pct) > 0);
        return <div id="f10-reparto-mes" style={{ borderTop: `1px solid ${C.bd}`, paddingTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: C.tx2, textTransform: "uppercase", letterSpacing: 0.4 }}>{(g.flujo || 0) < -0.5 || (g.faltaMes || 0) > 0.5 ? tx(`Lo que te falta cada mes en ${y}`, `Your monthly shortfall in ${y}`) : tx(`Lo que te sobra cada mes en ${y}`, `Your monthly surplus in ${y}`)}</div>
          {/* 30-nov-2026 (Santiago: "por un lado veo que me falta el año 2029 24 MM, pero abajo me dice que sobra"). Cuando al mes te falta,
              se dice primero: cuánto te falta, que lo cubre tu capital de ese año (lo apartado arriba) y, si tus inversiones de ese año
              pagan renta, cuánto de lo apartado no se usa. Antes decía «Te sobra al mes» sin explicar que salía de lo apartado. */}
          {(g.faltaMes || 0) > 0.5 || (g.flujo || 0) < -0.5 ? <div id="f10-falta-mes" style={{ fontSize: 13, lineHeight: 1.55, color: C.tx, background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.35)", borderRadius: 8, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 4 }}>
            {(g.flujo || 0) < -0.5 ? <div>{tx(`En ${y} te faltan ${plata(-(g.flujo || 0) / 12)} al mes para vivir: ${plata(-(g.flujo || 0))} en el año. Es el rojo de «Flujo de caja al mes» en la tabla.`, `In ${y} you're ${plata(-(g.flujo || 0) / 12)} a month short: ${plata(-(g.flujo || 0))} for the year.`)}</div> : null}
            {(g.faltaMes || 0) > 0.5 ? <div>{tx(`Lo cubre tu capital disponible de ${y}: arriba apartas ${plata(g.faltaMes)} («Apartas para lo que te falta para vivir»).`, `Your ${y} available capital covers it: ${plata(g.faltaMes)} is set aside above.`)}</div> : null}
            {(g.faltaMes || 0) > 0.5 && sobraMes > 0.5 ? <div>{tx(`Lo apartado se calcula antes de tus inversiones de ${y}. Como esas inversiones te pagan durante el año, de lo apartado no usas ${plata(sobraMes)} al mes. Eso es lo que ves abajo como «te sobra».`, `The set-aside is computed before your ${y} investments. Since they pay you during the year, ${plata(sobraMes)} a month of it goes unused.`)}</div> : null}
          </div> : null}
          {viejaPct.length ? <div style={{ fontSize: 13, color: C.tx }}>{tx(`Tienes una regla por porcentajes: ${viejaPct.map((q) => `${Number(q.pct).toLocaleString("es-CO")} % a ${nomInv(q.id)}`).join(", ")}. Se aplica antes que este reparto.`, "You have a percentage rule. It applies before this allocation.")} {demo ? null : <button type="button" style={lnk} onClick={() => pon({ sobraDestinos: [], sobraDesde: undefined, sobraPctAnios: {} })}>{tx("Eliminar esa regla", "Delete that rule")}</button>}</div> : null}
          {!(sobraMes > 0.5) && !filasR.length ? <div style={{ fontSize: 13, color: C.tx2 }}>{tx(`En ${y} no te sobra plata al mes: no hay qué repartir.`, `No monthly surplus in ${y}: nothing to allocate.`)}</div> : <>
            <Linea fuerte a={(g.faltaMes || 0) > 0.5 ? tx(`Te sobra al mes de lo apartado para vivir en ${y}`, `Unused monthly from the ${y} living set-aside`) : tx(`Te sobra al mes en ${y}`, `Monthly surplus in ${y}`)} b={plata(sobraMes)} />
            {(() => { const flTm = (g.flujo || 0) + M.act.reduce((t0, x) => t0 + ((x.ent && x.ent[sel]) || []).filter((q) => q.tipo === "sobra").reduce((t1, z) => t1 + z.monto, 0), 0); return <>
                {/* 28-nov-2026 (Santiago: "sigo sin entender por qué me sobra tanto dinero, ¿de dónde?… debería detallar de qué, para uno saber").
                    La cifra se abre en sus partes, con los mismos renglones del paso 1: lo que entra en el año menos lo que sale. */}
                {(() => { const an = (rows) => rows.map((x) => ({ n: x.nombre, v: (x.v[sel] || 0) * 12 })).filter((q) => q.v > 0.5), sm = (l) => l.reduce((t0, q) => t0 + q.v, 0);
                  const ings = an(M.ing), invs = an(M.act.map((x) => ({ ...x, v: x.v.map((v, j) => v + ((x.co && x.co[j]) || 0)) }))), gs = an([...M.gas, ...(M.gasAct || [])]), ds = an(M.deu), entra = (M.entra[sel] || 0) * 12, sale = (M.sale[sel] || 0) * 12, cfA = (M.queda[sel] || 0) * 12;
                  const otroE = entra - sm(ings) - sm(invs), otroS = sale - sm(gs) - sm(ds) - (M.imp[sel] || 0) * 12, ajuste = flTm - cfA, sub = { paddingLeft: 14, fontSize: 13, color: C.tx2 };
                  return <div id="f10-sobra-detalle" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    <div><button type="button" style={lnk} aria-expanded={verSobra} onClick={() => setVerSobra((q) => !q)}>{verSobra ? tx("Ocultar de dónde sale", "Hide where it comes from") : tx(`Ver de dónde sale (cifras de todo ${y})`, `See where it comes from (full ${y})`)}</button></div>
                    {verSobra ? <div style={{ display: "flex", flexDirection: "column", gap: 4, border: `1px solid ${C.bd}`, borderRadius: 8, padding: "10px 12px" }}>
                      <Linea fuerte a={tx(`Ingresos de todo ${y}`, `Coming in during ${y}`)} b={plata(entra)} />
                      {sm(ings) > 0.5 ? <div style={sub}><Linea a={tx("Ingresos (salarios, honorarios y otros)", "Income (salaries, fees and others)")} b={plata(sm(ings))} /></div> : null}
                      {invs.map((q, k) => <div key={"i" + k} style={sub}><Linea a={tx(`Te paga ${q.n}`, `${q.n} pays you`)} b={plata(q.v)} /></div>)}
                      {Math.abs(otroE) > 1 ? <div style={sub}><Linea a={tx("Otros ingresos del año", "Other income")} b={plata(otroE)} /></div> : null}
                      <Linea fuerte a={tx(`− Egresos de todo ${y}`, `− Going out during ${y}`)} b={plata(sale)} />
                      {sm(gs) > 0.5 ? <div style={sub}><Linea a={tx("Gastos", "Expenses")} b={plata(sm(gs))} /></div> : null}
                      {sm(ds) > 0.5 ? <div style={sub}><Linea a={tx("Cuotas de deudas", "Debt payments")} b={plata(sm(ds))} /></div> : null}
                      {(M.imp[sel] || 0) * 12 > 0.5 ? <div style={sub}><Linea a={tx("Impuestos (estimado)", "Taxes (estimate)")} b={plata((M.imp[sel] || 0) * 12)} /></div> : null}
                      {Math.abs(otroS) > 1 ? <div style={sub}><Linea a={tx("Otros pagos del año", "Other payments")} b={plata(otroS)} /></div> : null}
                      {Math.abs(ajuste) > 1 ? <Linea a={ajuste < 0 ? tx("− Lo que este escenario ya manda a inversiones o usa para cubrir pagos", "− What this scenario already sends to investments or uses for payments") : tx("+ Otros ajustes del año", "+ Other adjustments")} b={plata(Math.abs(ajuste))} /> : null}
                      <div style={{ borderTop: `1px solid ${C.bd2}`, margin: "2px 0" }} />
                      <Linea fuerte a={flTm >= 0 ? tx(`= Te sobra durante ${y}`, `= Your ${y} surplus`) : tx(`= Te falta durante ${y}`, `= Your ${y} shortfall`)} b={plata(Math.abs(flTm))} />
                      {flTm > 0.5 ? <div style={{ fontSize: 13, color: C.tx2 }}>{tx(`Entre 12 meses: ${plata(flTm / 12)} al mes.`, `Divided by 12: ${plata(flTm / 12)} a month.`)}</div> : null}
                    </div> : null}</div>; })()}
            </>; })()}
            {/* 6-dic-2026 (Santiago: "¿por qué si pongo valores en gasto queda en cero, y lo mismo en reserva?"). Se reparte en orden, de arriba
                hacia abajo, hasta donde alcanza lo que sobra: si lo de arriba se lleva todo, lo de abajo queda en $0. Ahora se dice y se puede reordenar. */}
            {repG.some((q) => q.tipo !== "nada") ? (() => { const pedido = repG.reduce((t0, q) => t0 + (q.tipo === "nada" ? 0 : (q.pedido || 0) / 12), 0);
              return <div id="f10-reparto-orden" style={{ fontSize: 13, lineHeight: 1.5, color: pedido > sobraMes + 1 ? C.tx : C.tx2, ...(pedido > sobraMes + 1 ? { border: `1px solid ${C.rd}`, background: "rgba(255,80,0,0.08)", borderRadius: 8, padding: "8px 10px" } : {}) }}>
                {tx(`Se reparte en orden, de arriba hacia abajo, hasta donde alcanza lo que te sobra (${plata(sobraMes)} al mes). Usa ↑ ↓ para cambiar el orden.`, `Allocated top to bottom until your surplus (${plata(sobraMes)}/mo) runs out. Use ↑ ↓ to reorder.`)}
                {pedido > sobraMes + 1 ? <div style={{ marginTop: 4 }}><b style={{ color: C.rd }}>{tx(`Pediste ${plata(pedido)} al mes y solo te sobran ${plata(sobraMes)}.`, `You asked ${plata(pedido)}/mo but only ${plata(sobraMes)} is left.`)}</b> {tx("Lo que queda abajo sale en $0. Baja los valores de arriba o sube al primer lugar lo que más te importa.", "Lower the amounts above or move what matters most to the top.")}</div> : null}</div>; })() : null}
            {repG.map((q, k) => q.tipo === "nada" ? null : <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14, alignItems: "center", border: `1px solid ${C.am}`, background: "rgba(245,158,11,0.10)", borderRadius: 8, padding: "6px 10px", color: C.tx }}>
              <span>− {q.nombre}{(() => { const kR = nuevas.findIndex((z) => z && z.alMes && !z._apagada && z.reservaDisponible); if (kR < 0 || q.tipo !== "inversion" || q.id !== "nueva_" + kR) return null; const fr = M.act.find((x) => x.id === q.id), lleva = fr ? fr.val[sel] || 0 : 0;
                return <span style={{ color: C.gn }}> · {tx(`llevas ${plata(lleva)} guardados al terminar ${y}`, `${plata(lleva)} saved by the end of ${y}`)}</span>; })()}
                {q.usado < q.pedido - 1 ? <span style={{ color: C.am }}> · {q.usado < 1 ? (k > 0 && usadoAntes(k) / 12 >= sobraMes - 1 ? tx(`pediste ${plata(q.mensual)} al mes, pero lo de arriba ya usó todo lo que te sobra`, `you asked ${plata(q.mensual)}/mo, but the rows above already used all your surplus`) : tx(`pediste ${plata(q.mensual)} al mes, pero este año no se puede aplicar (esa deuda ya está pagada o esa inversión ya no está)`, `you asked ${plata(q.mensual)}/mo, but it can't apply this year (that debt is paid off or that investment is gone)`)) : tx(`pediste ${plata(q.mensual)} al mes; solo alcanza para ${plata(q.usado / 12)}`, `you asked ${plata(q.mensual)}/mo; only ${plata(q.usado / 12)} fits`)}</span> : null} {demo ? null : <><button type="button" style={lnk} aria-label={`${tx("Editar", "Edit")}: ${q.nombre}`} onClick={() => setRm({ i: k, tipo: q.tipo, id: q.id || "", monto: miles(Math.round(q.mensual)), nombre: q.tipo === "gasto" ? q.nombre : "" })}>{tx("Editar", "Edit")}</button> · <button type="button" style={lnk} aria-label={`${tx("Eliminar", "Delete")}: ${q.nombre}`} onClick={() => { ponFilas(filasR.filter((_, z) => z !== k)); setRm(null); }}>{tx("Eliminar", "Delete")}</button>
                {k > 0 ? <>{" · "}<button type="button" style={lnk} aria-label={`${tx("Subir", "Move up")}: ${q.nombre}`} onClick={() => { const a = [...filasR]; [a[k - 1], a[k]] = [a[k], a[k - 1]]; ponFilas(a); setRm(null); }}>↑</button></> : null}
                {k < filasR.length - 1 ? <>{" · "}<button type="button" style={lnk} aria-label={`${tx("Bajar", "Move down")}: ${q.nombre}`} onClick={() => { const a = [...filasR]; [a[k + 1], a[k]] = [a[k], a[k + 1]]; ponFilas(a); setRm(null); }}>↓</button></> : null}</>}</span>
              <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>{plata(q.usado / 12)}</span></div>)}
            <Linea fuerte color={C.gn} a={r.sinAutomaticos ? tx("= Te queda sin repartir al mes (va a tu Reserva disponible)", "= Left unallocated per month (goes to your reserve)") : tx("= Te queda sin repartir al mes", "= Left unallocated per month")} b={plata(libreMes)} />
            {libreMes > 0.5 ? (() => { const aRes = g.mesAReserva ? libreMes * 12 : 0, pasaM = libreMes * 12 - aRes;
              // Codex (PR 188): lo que va a tu fondo de reserva no pasa como capital disponible.
              return <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>{tx(`En los 12 meses son ${plata(libreMes * 12)}.`, `Over 12 months that's ${plata(libreMes * 12)}.`)}{aRes > 0.5 ? tx(` De eso, ${plata(aRes)} van a tu fondo de reserva.`, ` Of that, ${plata(aRes)} goes to your reserve fund.`) : null}{pasaM > 0.5 ? (r.sinAutomaticos ? tx(` ${aRes > 0.5 ? `Los otros ${plata(pasaM)}` : "Eso"} va a tu Reserva disponible: rinde y en ${y + 1} lo ves en «A · Tu Reserva disponible» para decidir qué haces.`, ` ${plata(pasaM)} goes to your available reserve.`) : tx(` ${aRes > 0.5 ? `Los otros ${plata(pasaM)}` : "Eso"} pasa a ${y + 1}: lo ves sumado abajo, en «Con qué pasas a ${y + 1}».`, ` ${plata(pasaM)} carries to ${y + 1}: see it added below.`)) : null}</div>; })() : null}
            {demo ? null : rm ? <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "flex-end" }}>
              <Campo etiqueta={tx("¿A dónde va?", "Where does it go?")}><Sel id="f10-rm-tipo" value={rm.tipo} on={(v) => setRm((p) => ({ ...p, tipo: v, id: "" }))} ops={[...(rm.tipo === "reserva" || !r.sinAutomaticos ? [["reserva", tx("Ahorrarlo en tu Reserva disponible", "Save it in your Available reserve")]] : []), ["nueva", tx("A una inversión nueva", "To a new investment")], ...(opsInv.length ? [["inversion", tx("A una inversión que ya tienes", "To an investment you have")]] : []), ...(opsDeu.length ? [["deuda", tx("A una deuda (abono cada mes)", "To a debt (monthly)")]] : []), ["gasto", tx("A un gasto (se gasta, no queda en tu patrimonio)", "To spending")]]} /></Campo>
              {rm.tipo === "reserva" ? <div id="f10-reserva-que-es" style={{ flex: "1 1 100%", fontSize: 13, lineHeight: 1.5, color: C.tx, background: "rgba(0,200,5,0.06)", borderLeft: `3px solid ${C.gn}`, borderRadius: 6, padding: "8px 10px" }}>{tx("La Reserva disponible es tu ahorro a la mano, como un CDT a 6 o 12 meses: plata que rinde y que puedes usar en cualquier momento, o cuando un año o una inversión necesiten un empujón. Cada año la ves en la tarjeta «R · En tu Reserva disponible tienes», y desde ahí decides cuánto usar; lo que no uses sigue ahí, rindiendo.", "Your available reserve is savings at hand, like a 6–12 month CD: it earns and you can use it any time, or when a year or an investment needs a push.")}</div> : null}
              {rm.tipo === "reserva" ? <Campo etiqueta={tx("Rinde al año (%)", "Yearly return (%)")}><Txt id="f10-rm-rend-res" value={rm.rend || ""} on={(v) => setRm((p) => ({ ...p, rend: v }))} ph={tx("Ej.: 9", "E.g. 9")} w={110} /></Campo> : null}
              {rm.tipo === "nueva" ? <><Campo etiqueta={tx("Tipo de inversión", "Investment type")}><Sel id="f10-rm-preset" value={rm.preset || "rfLargo"} on={(v) => setRm((p) => ({ ...p, preset: v }))} ops={presetsLista().filter((q) => q[0] !== "fincaRaiz")} /></Campo>
                <Campo etiqueta={tx("Nombre (opcional)", "Name (optional)")}><Txt id="f10-rm-nnombre" value={rm.nombre} on={(v) => setRm((p) => ({ ...p, nombre: v }))} ph={tx("Ej.: Ahorro mensual", "E.g. Monthly savings")} /></Campo>
                <Campo etiqueta={tx("Rinde al año (%)", "Yearly return (%)")}><Txt id="f10-rm-rend" value={rm.rend || ""} on={(v) => setRm((p) => ({ ...p, rend: v }))} ph={(rm.preset || "rfLargo") === "custom" ? tx("Ej.: 10", "E.g. 10") : tx("El de la app", "App default")} w={110} /></Campo>
                <Campo etiqueta={tx("De lo que rinde, te llega al mes", "Of its return, paid monthly")}><Sel value={String(rm.recibe ?? "0")} on={(v) => setRm((p) => ({ ...p, recibe: v }))} ops={[["0", tx("Nada (se reinvierte)", "None (reinvested)")], ["50", tx("La mitad", "Half")], ["100", tx("Todo (te paga renta)", "All (pays income)")]]} /></Campo></> : null}
              {rm.tipo === "inversion" ? <Campo etiqueta={tx("¿A cuál?", "Which one?")}><Sel id="f10-rm-id" value={rm.id} on={(v) => setRm((p) => ({ ...p, id: v }))} ops={[["", tx("Escoge…", "Pick…")], ...opsInv]} /></Campo> : null}
              {rm.tipo === "deuda" ? <Campo etiqueta={tx("¿Cuál?", "Which one?")}><Sel id="f10-rm-id" value={rm.id} on={(v) => setRm((p) => ({ ...p, id: v }))} ops={[["", tx("Escoge…", "Pick…")], ...opsDeu]} /></Campo> : null}
              {rm.tipo === "gasto" ? <Campo etiqueta={tx("¿En qué?", "On what?")}><Txt id="f10-rm-nombre" value={rm.nombre} on={(v) => setRm((p) => ({ ...p, nombre: v }))} ph={tx("Ej.: viajes", "E.g. travel")} /></Campo> : null}
              <Campo etiqueta={tx(`¿Cuánto al mes? (pesos de ${y})`, `How much per month? (${y} money)`)}><Txt id="f10-rm-monto" value={rm.monto} on={(v) => setRm((p) => ({ ...p, monto: v }))} ph="0" plataIn /></Campo>
              {libreMes > 1 && rm.i == null ? <button type="button" style={{ ...btn2, borderColor: C.gn, color: C.gn }} onClick={() => setRm((p) => ({ ...p, monto: miles(Math.floor(libreMes)) }))}>{tx(`Usar todo lo que queda: ${plata(Math.floor(libreMes))} al mes`, `Use all that's left: ${plata(Math.floor(libreMes))}/mo`)}</button> : null}
              <button type="button" id="f10-rm-guardar" style={{ ...btn1, opacity: okRm ? 1 : 0.5 }} disabled={!okRm} onClick={guardarRm}>{rm.i != null ? tx("Guardar cambios", "Save changes") : tx("Agregar", "Add")}</button><button type="button" style={lnk} onClick={() => setRm(null)}>{tx("Cancelar", "Cancel")}</button></div>
              : <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
                {sobraMes > 0.5 ? <button type="button" id="f10-rm-nuevo" style={{ ...btn2, minHeight: 44 }} onClick={() => setRm({ i: null, tipo: "nueva", id: "", monto: "", nombre: "", preset: "rfLargo", recibe: "0" })}>{filasR.length ? tx("+ Repartir otra parte", "+ Allocate another part") : tx("Repartir lo que te sobra al mes", "Allocate your monthly surplus")}</button> : null}
                {filasR.length && t < N ? <button type="button" id="f10-rm-copiar" style={lnk} onClick={() => { pon((p) => { const o = { ...(p.mesReparto || {}) }; for (let z = t + 1; z <= N; z++) o[z] = filasR.map((q) => ({ ...q })); return { mesReparto: o }; }); setHecho(tx(`Listo: copiaste este reparto de ${y} a todos los años siguientes, con los mismos valores. Puedes cambiar cualquier año.`, `Done: copied this ${y} allocation to all following years.`)); }}>{tx("Usar lo mismo en los años siguientes", "Use the same in the following years")}</button> : null}</div>}
          </>}
        </div>; })() : null}
      {(verCuenta && (hayCapital || (g.flujo || 0) !== 0)) ? (() => { const fl = g.flujo || 0, base0 = Math.max(0, porUsar), rep = (g.reparto || []).filter((q) => q.usado > 0.5), sumRep = rep.reduce((t0, q) => t0 + q.usado, 0), resto2 = base0 + fl - sumRep - (g.pasa || 0);
              // 29-nov-2026: lo que tu regla de «lo que te sobra cada año» manda a cada inversión, con su cifra de ese año.
              const porRegla = M.act.map((x) => ({ n: x.nombre, e: ((x.ent && x.ent[sel]) || []).filter((q) => q.tipo === "sobra") })).filter((q) => q.e.length).map((q) => ({ n: q.n, v: q.e.reduce((t0, z) => t0 + z.monto, 0), pct: q.e.reduce((t0, z) => t0 + (Number(z.pct) || 0), 0) })), sumRegla = porRegla.reduce((t0, q) => t0 + q.v, 0), flT = fl + sumRegla;
              const delMes = flT - sumRep, libreA = Math.max(0, (g.mes || 0) - rep.filter((q) => q.tipo !== "reserva").reduce((t0, q) => t0 + q.usado, 0)), cuadraMes = delMes > 0.5 && Math.abs(delMes - libreA) <= 12;
              return <div id="f10-capital-pasa" style={{ borderTop: `1px solid ${C.bd}`, paddingTop: 12, display: "flex", flexDirection: "column", gap: 6, maxWidth: 640 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: C.tx2, textTransform: "uppercase", letterSpacing: 0.4 }}>{tx(`Con qué pasas a ${y + 1}`, `What you carry to ${y + 1}`)}</div>
                <Linea a={tx(`Capital disponible que no usaste en ${y}`, `Available capital you didn't use in ${y}`)} b={plata(base0)} />
                <Linea a={delMes >= 0 ? (cuadraMes ? tx(`+ Lo que te queda del mes sin repartir: ${plata(libreA / 12)} × 12 meses`, `+ Monthly surplus left unallocated: ${plata(libreA / 12)} × 12 months`) : tx(`+ Te sobró en ${y}, ya sin lo que repartiste`, `+ Your ${y} surplus, after what you allocated`)) : tx(`− Te faltó en ${y}, mes a mes`, `− Your ${y} shortfall, month by month`)} b={plata(Math.abs(delMes))} />
                {porRegla.map((q, k) => <Linea key={"rg" + k} a={tx(`− Por tu regla, a ${q.n} (${(Math.round(q.pct * 10) / 10).toLocaleString("es-CO")} %)`, `− By your rule, to ${q.n} (${Math.round(q.pct * 10) / 10}%)`)} b={plata(q.v)} />)}
                {resto2 > 1 ? <Linea a={tx(`− De lo que te sobra, lo que este escenario ya manda a tu reserva o a inversiones`, `− From your surplus, what this scenario already sends to your reserve or investments`)} b={plata(resto2)} /> : null}
                <div style={{ borderTop: `1px solid ${C.bd2}`, margin: "2px 0" }} />
                <Linea fuerte color={(g.pasa || 0) > 0.5 ? C.gn : C.tx} a={tx(`= Pasa a ${y + 1} como capital disponible`, `= Carries to ${y + 1} as available capital`)} b={plata(g.pasa || 0)} />
                {base0 > 0.5 && (g.pasa || 0) > 0.5 ? <div style={{ fontSize: 13, color: C.tx2, lineHeight: 1.5 }}>{tx(`Si inviertes los ${plata(base0)} por usar (arriba, a la derecha), esa parte ya no pasa a ${y + 1}: queda en la inversión, y lo que te pague se suma a lo que te sobra al mes.`, `If you invest the ${plata(base0)} left to use, that part no longer carries to ${y + 1}: it stays in the investment, and what it pays you adds to your monthly surplus.`)}</div> : null}</div>; })() : null}
      <div id="f10-pasa-simple" style={{ borderTop: `1px solid ${C.bd}`, paddingTop: 12, maxWidth: 640, display: "flex", flexDirection: "column", gap: 6 }}>
        <Linea fuerte color={(g.pasa || 0) > 0.5 ? C.gn : C.tx} a={r.sinAutomaticos ? tx(`Lo que no uses queda en tu Reserva disponible para ${y + 1}`, `What you don't use stays in your reserve for ${y + 1}`) : tx(`C · Lo que no uses pasa a ${y + 1}`, `C · What you don't use carries to ${y + 1}`)} b={plata(g.pasa || 0)} />
        <div><button type="button" style={lnk} aria-expanded={verCuenta} onClick={() => setVerCuenta((q) => !q)}>{verCuenta ? tx("Ocultar la cuenta completa", "Hide the full breakdown") : tx(`Ver la cuenta completa de ${y}`, `See the full ${y} breakdown`)}</button></div></div>
    </section>

    <section style={tarjeta}><div style={{ overflowX: "auto" }}><div style={cajaTabla}>
      <Anios />
      <T2 sub={tx("Plata para invertir, pagar deudas o guardar. Aquí las cifras son del año completo, no del mes.", "Money to invest, pay debts or keep. These are full-year figures, not monthly.")}>{tx("Así queda cada año: tu capital disponible", "How each year ends up: your available capital")}</T2>
      <Fila nombre={tx("Traes del año anterior", "Carried from the previous year")} sub={r.sinAutomaticos && Number(r.tasaReserva) > 0 ? tx(`Lo que pasó del año anterior, más lo que rindió tu capital sin usar en tu Reserva disponible (${(Number(r.tasaReserva) * 100).toLocaleString("es-CO", { maximumFractionDigits: 1 })} % al año). Lo que te sobró ese año empieza a rendir al siguiente.`, `What carried over, plus what your unused capital earned in your available reserve. That year's surplus starts earning the following year.`) : undefined} celdas={cels(cuenta.map((x) => x.antes), { caja: true })} />
      <Fila nombre={tx("+ Te llega por ventas y retiros", "+ From sales and withdrawals")} celdas={cels(cuenta.map((x) => x.llega), { caja: true })} />
      <Fila nombre={tx("+ Lo que te sobra de tus ingresos, o − lo que no alcanzan a cubrir", "+ What your income leaves over, or − what it doesn't cover")} sub={tx("Tus ingresos del año menos tus gastos, cuotas e impuestos. Si no alcanzan, la diferencia sale de tu capital disponible. Toca un año para ver por qué cambia.", "Your yearly income minus spending, payments and taxes. Any shortfall comes out of your available capital. Tap a year to see why it changes.")} celdas={cels(cuenta.map((x) => x.flujo), { caja: true, cada: (v, j) => ({ ...(v < -0.5 ? { tag: tx("No alcanza", "Short"), tagColor: C.rd } : {}), ...(j > 0 ? { onClick: () => setPorQue((q) => (q === j ? null : j)), aria: tx(`Ver por qué cambia tu flujo de ${AN[j]}`, `See why your ${AN[j]} cash flow changes`) } : {}) }) })} />
      {porQue != null ? panelPorQue(porQue, true) : null}
      <Fila nombre={tx("− Pagos, deudas y gastos que haces", "− Payments, debts and spending")} sub={tx("Lo que pagas de tu capital, más lo que gastas o abonas de lo que te sobra al mes", "Paid from capital, plus spending or debt payments from your monthly surplus")} celdas={cels(cuenta.map((x) => (x.comprometido || 0) + repDe(x, (q) => q.tipo === "gasto" || q.tipo === "deuda")), { caja: true })} />
      <Fila nombre={tx("− Inviertes ese año", "− Invested that year")} sub={tx("De tu capital, más lo que mandas a inversiones de lo que te sobra al mes", "From capital, plus what you send to investments from your monthly surplus")} celdas={cels(cuenta.map((x) => (x.movido || 0) + repDe(x, (q) => q.tipo === "inversion")), { caja: true })} />
      <Fila fuerte grande linea nombre={tx("= Pasa al año siguiente", "= Carries to next year")} sub={tx("Como capital disponible", "As available capital")} celdas={cels(cuenta.map((x) => x.pasa), { res: true, alto: 52 })} />
      {(() => { const c = cuenta[sel] || {}, y = AN[sel], fl = Number(c.flujo) || 0; if (!(fl < -0.5)) return null;
        // 10-dic-2026 (Santiago: "me dice que me faltan 360 MM pero que me sobran 308 MM"). Una sola frase que une las dos cifras.
        const cubre = !((Number(c.faltaSinCubrir) || 0) > 0.5) && (Number(c.pasa) || 0) > -0.5;
        return <div role="note" style={{ fontSize: 13.5, color: C.tx, lineHeight: 1.55, border: `1px solid ${cubre ? C.bd2 : "rgba(255,80,0,0.55)"}`, borderRadius: 10, padding: "10px 14px", margin: "8px 0 4px", maxWidth: 820 }}>
          {tx(`En ${y} tus ingresos no alcanzan a cubrir tus gastos, cuotas e impuestos: faltan ${plata(-fl)} en el año (${plata(-fl / 12)} al mes). `, `In ${y} your income doesn't cover spending, payments and taxes: ${plata(-fl)} short for the year. `)}
          {cubre
            ? tx(`Lo cubres con tu capital disponible (${[(Number(c.antes) || 0) > 0.5 ? "lo que traías" : "", (Number(c.llega) || 0) > 0.5 ? "lo que te llega por ventas y retiros" : ""].filter(Boolean).join(" y ") || "lo que tienes"}) y te quedan ${plata(Number(c.pasa) || 0)} para ${AN[sel + 1] || y + 1}.`, `Your available capital covers it, and ${plata(Number(c.pasa) || 0)} carries to next year.`)
            : tx(`Tu capital disponible no alcanza a cubrirlo: faltan ${plata(Number(c.faltaSinCubrir) || 0)}.`, `Your available capital doesn't cover it.`)}
        </div>; })()}
      <div style={{ marginTop: 16, paddingTop: 14, borderTop: `2px solid ${C.bd2}` }}><T2 sub={tx("Lo que valen tus inversiones menos lo que debes.", "What your investments are worth minus what you owe.")}>{tx("Lo que tienes al terminar cada año", "What you have at the end of each year")}</T2></div>
      <Fila nombre={tx("Valor de tus activos", "Value of your assets")} sub={tx("Al terminar cada año, con su valorización. El detalle de cada uno está arriba, en «Tus activos».", "At the end of each year, with appreciation. Each one is detailed above.")} celdas={cels(AN.map((_, j) => M.act.reduce((t0, x) => t0 + x.val[j], 0)), { fuerte: true })} />
      <Fila fuerte nombre={tx("− Tus deudas", "− Your debts")} celdas={cels(AN.map((_, j) => M.act.reduce((s, x) => s + x.val[j], 0) - M.pat[j]).map((v) => (Math.abs(v) < 2 ? 0 : v)), { fuerte: true })} />
      <Fila fuerte grande linea nombre={tx("= Patrimonio neto", "= Net worth")} celdas={cels(M.pat, { fuerte: true, caja: true, alto: 52 })} />
    </div></div></section>
  </div>;
}
