import { avisar, confirmar } from "../lib/dialogos.js";
import DosFormasCargar from "./DosFormasCargar.jsx";
import FechaFin, { finParaGuardar, FechaInicio, inicioParaGuardar } from "./FechaFin.jsx";
import { useState } from "react";
import ExtraGastoModal from "./ExtraGastoModal";
import { TRM_PROVISIONAL, trmUsable } from "../lib/trm.js";
import { extraEnPesos, extrasCajaDelMes } from "../lib/gastosExtra.js";
import { Interruptor, Pencil, Trash2, MenuFila } from "./Iconos.jsx";
import FiltroListado from "./FiltroListado";
import { CLASES_GASTO, claseGasto, esDelTitular } from "../lib/clasesListado.js";
import { mesVsPromedio } from "../lib/lecturasListado.js";
import { MesVsPromedio } from "./LecturasListado";
import { fmtPctEs, fmtTasaEs } from "../lib/formato.js";
import { valorOpcion, etiquetaOpcion } from "../lib/patrimonioUI.js";
import { fetchAuth } from "../lib/apiFetch";
import Disclaimer from "./Disclaimer";
import BuscadorLista, { filtrarPorTexto } from "./BuscadorLista";
import BarraComposicion from "./BarraComposicion";
import { separarPorLimite } from "../lib/limitePlan.js";
import BloqueadosPorPlan from "./BloqueadosPorPlan";
import { montoPromedioMensual , montoDelMes} from "../lib/flowHelpers.js";
import NumberInput from "./NumberInput";
import { C } from "../lib/designTokens.js";
import SimToggleInfo from "./SimToggleInfo";
import PageHeader from "./PageHeader";
import { exportGastosExcel } from "../lib/excelExport.js";
import { exportGastosPDF } from "../lib/pdfSectionExport.js";
import FrecuenciaSelector, { labelMontoSegunFrecuencia } from "./FrecuenciaSelector";
import NominaCampos from "./NominaCampos";
import { costoNomina, nominaActiva } from "../lib/nomina.js";
import TemplateSelector, { detectarTemplate } from "./TemplateSelector";
import TablaMensual from "./TablaMensual";
import PagoGuiado, { patchDeGuiado, totalAnualDe } from "./PagoGuiado";
import { aplicarFinanciado, deudasParaFinanciar } from "../lib/financiado.js";
import { getMesActual, togglePagado, getFrecuencia, estaPagadoEnAño, factorDeFrecuencia, labelVigenciaBadge, ultimoMesPorFin, totalAnualItem, getMontosMensuales, promedioMesActivo } from "../lib/flowHelpers.js";
import { useRole, guardEdit } from "../lib/RoleContext.jsx";
import { getFiscalWarnings } from "../lib/normalize.js";
import PreguntaActivo from "./PreguntaActivo.jsx";
import { red as redDe, titularDe, deducibleDe, marcarDeducible, factorDeducible, NO_DED } from "../lib/reglasDeducible.js";
import { camposDeVinculo, categoriaSugeridaGasto } from "../lib/sugerenciaActivo.js";

const T = {
  bg2: C.surface, bg3: "var(--fp-raised)",
  card: "var(--fp-card)", border: C.border,
  txt: "var(--fp-txt)", txt2: "var(--fp-txt2)", txt3: "var(--fp-txt3)",
  green: "#00c805", greenDim: "rgba(0,200,5,0.1)",
  red: "#ff5000", redDim: "rgba(255,80,0,0.08)",
  blue: "#3b82f6", orange: "#f59e0b",
};
const _fm = (n) => "$" + Math.round(n||0).toLocaleString("es-CO");

const In = ({ l, value, onChange, type, placeholder, options }) => (
    <div style={{ marginBottom: 12 }}>
      <label style={{ fontSize: 12, fontWeight: 600, color: T.txt3, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>{l}</label>
      {options
        ? <select value={value ?? ""} onChange={(e) => onChange(e.target.value)} style={{ width: "100%", boxSizing: "border-box", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.txt, fontSize: 14, outline: "none" }}>{options.map((o) => <option key={valorOpcion(o)} value={valorOpcion(o)}>{etiquetaOpcion(o)}</option>)}</select>
        : type === "number"
          ? <NumberInput value={value} onChange={(v) => onChange(v === "" ? "" : String(v))} placeholder={placeholder} style={{ width: "100%", boxSizing: "border-box", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.txt, fontSize: 14, outline: "none" }} />
          : <input type={type || "text"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} style={{ width: "100%", boxSizing: "border-box", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.txt, fontSize: 14, outline: "none" }} />
      }
    </div>
  );

// Commit 14 Tarea 3 (BUG REPORTADO):
// 'clasifique el soat del deepal como de vehiculo en una parte me dice no
//  deducible pero en la tabla de egresos sale dian 50% NO ENTIENDO'
//
// Problema: la tabla DIAN_REGLAS legacy estaba hardcoded por CATEGORÍA
// (ej: "Seguros" → "50%") cuando la realidad fiscal depende del
// fiscalCode REAL del item, no de la categoría visual. Resultado:
//   - Item con fiscalCode SEG_VEHICULO (NO deducible) mostraba "50%" 
//   - Item con fiscalCode AP_TRIB_PV (detracción fiscal) mostraba "50%" 
//   - Item con GAS_HON_VEHICULO (sí 50% Art. 107) mostraba "50%" por casualidad
//
// Solución: leer el fiscalCode del item y mapear a la regla legal real.
// Fallback al comportamiento legacy si no hay fiscalCode (items pre-1.5).
const REGLA_POR_FISCAL_CODE = {
  // Aporte tributario (detracción de la base, Arts. 126-1, 126-4, 387)
  "AP_TRIB_PV":                 { txt: "Detracción fiscal", color: "#00c805", help: "Pensión voluntaria — detrae base hasta tope conjunto Art. 126-1 ET" },
  "AP_TRIB_AFC":                { txt: "Detracción fiscal", color: "#00c805", help: "AFC — detrae base hasta tope conjunto Art. 126-4 ET" },
  "AP_TRIB_SALUD_PREPAGADA":    { txt: "Hasta 16 UVT/mes", color: "#00c805", help: "Salud prepagada — Art. 387 #2 ET, tope 16 UVT mensuales" },
  // Vivienda
  "DEU_NAT_VIVIENDA_HABITACIONAL": { txt: "Intereses 1.200 UVT", color: "#00c805", help: "Intereses vivienda habitacional — Art. 119 ET, tope 1.200 UVT/año" },
  // Inmueble (depende del uso)
  "GAS_INMUEBLE_ADMINISTRACION":   { txt: "100% (renta capital)", color: "#00c805", help: "Gasto del inmueble arrendado — deducible 100% de la renta de capital" },
  "GAS_INMUEBLE_SERVICIOS":        { txt: "100% (renta capital)", color: "#00c805", help: "Servicios del inmueble arrendado" },
  "GAS_INMUEBLE_REPARACION":       { txt: "100% (renta capital)", color: "#00c805", help: "Reparación del inmueble arrendado" },
  "GAS_INMUEBLE_MANTENIMIENTO":    { txt: "100% (renta capital)", color: "#00c805", help: "Mantenimiento del inmueble arrendado" },
  "GAS_INMUEBLE_PREDIAL":          { txt: "100% (renta capital)", color: "#00c805", help: "Predial del inmueble arrendado" },
  "GAS_INMUEBLE_SEGUROS":          { txt: "100% (renta capital)", color: "#00c805", help: "Seguros del inmueble arrendado" },
  // Commit 15 Tarea 3: impuesto vehicular (rodamiento)
  "IMP_VEHICULAR_PERSONAL":        { txt: "No deducible", color: "var(--fp-txt3)", help: "Rodamiento vehículo personal — no cumple Art. 107 ET" },
  "IMP_VEHICULAR_PROFESIONAL":     { txt: "50% Art. 107", color: "#f59e0b", help: "Rodamiento vehículo profesional — 50% conservador (uso mixto), máx 1" },
  // Honorarios (Art. 107 ET — actividad independiente)
  "GAS_HON_SEG_SOCIAL":          { txt: "100% Art. 126-1", color: "#00c805", help: "Seguridad social independiente — deducible 100%" },
  "GAS_HON_NOMINA_TERCEROS":     { txt: "100% Art. 107", color: "#00c805", help: "Nómina/honorarios a terceros — deducible 100%" },
  "GAS_HON_OFICINA":             { txt: "100% Art. 107", color: "#00c805", help: "Arriendo oficina — deducible 100%" },
  "GAS_HON_SERVICIOS_OFICINA":   { txt: "100% Art. 107", color: "#00c805", help: "Servicios oficina — deducible 100%" },
  "GAS_HON_INTERNET_TELEFONIA":  { txt: "100% Art. 107", color: "#00c805", help: "Internet/telefonía profesional" },
  "GAS_HON_MATERIALES":          { txt: "100% Art. 107", color: "#00c805", help: "Materiales y suministros profesionales" },
  "GAS_HON_VEHICULO":            { txt: "50% Art. 107", color: "#f59e0b", help: "Vehículo profesional — 50% conservador (uso mixto), máx 1" },
  "GAS_HON_VIAJES":              { txt: "100% Art. 107", color: "#00c805", help: "Viajes con propósito profesional documentado" },
  "GAS_HON_REPRESENTACION":      { txt: "Tope 10%", color: "#f59e0b", help: "Representación — tope 10% Art. 107-1 ET" },
  "GAS_HON_CAPACITACION":        { txt: "100% Art. 107", color: "#00c805", help: "Capacitación profesional" },
  "GAS_HON_OTROS":               { txt: "Con causalidad", color: "#00c805", help: "Otros con causalidad documentada" },
  // Seguros (persona natural — la mayoría NO deducibles)
  "SEG_SALUD":                   { txt: "Hasta 16 UVT/mes", color: "#00c805", help: "Seguro de salud — Art. 387 #2 ET, tope 16 UVT mensuales" },
  "SEG_VIDA":                    { txt: "No deducible", color: "var(--fp-txt3)", help: "Seguro de vida personal — no cumple Art. 107 ET" },
  "SEG_VEHICULO":                { txt: "No deducible", color: "var(--fp-txt3)", help: "Seguro de vehículo personal — no cumple Art. 107 ET" },
  "SEG_HOGAR":                   { txt: "No deducible", color: "var(--fp-txt3)", help: "Seguro de hogar personal — no cumple Art. 107 ET" },
  // Gastos juridica
  "GAS_JUR_DEDUCIBLE":           { txt: "100% Art. 107", color: "#00c805", help: "Gasto deducible con causalidad" },
  "GAS_JUR_NO_DEDUCIBLE":        { txt: "No deducible", color: "var(--fp-txt3)", help: "Gasto sin causalidad probada" },
  // Commit 17 Tarea 3: fiscalCodes de juridica con sus reglas reales
  "GAS_JUR_NOMINA":              { txt: "100% Art. 107", color: "#00c805", help: "Nómina + prestaciones de empleados — deducible 100%" },
  "GAS_JUR_PARAFISCALES":        { txt: "100% Art. 107", color: "#00c805", help: "Parafiscales (SENA, ICBF, Cajas) — deducible 100%" },
  "GAS_JUR_HONORARIOS_PROF":     { txt: "100% Art. 107", color: "#00c805", help: "Honorarios profesionales (contador, abogado, etc.) — deducible 100%" },
  "GAS_JUR_OPERATIVO":           { txt: "100% Art. 107", color: "#00c805", help: "Gasto operativo con causalidad — deducible 100%" },
  "GAS_JUR_PREDIAL":             { txt: "100% Art. 115", color: "#00c805", help: "Predial pagado por la empresa — deducible 100% (Art. 115 ET)" },
  "GAS_JUR_DEPRECIACION":        { txt: "100% Art. 128-141", color: "#00c805", help: "Depreciación de activos productivos — deducible según vida útil fiscal" },
  "GAS_JUR_CAPACITACION":        { txt: "100% Art. 107", color: "#00c805", help: "Capacitación de empleados — deducible 100%" },
  // Personal
  "GAS_NAT_PERSONAL":            { txt: "No deducible", color: "var(--fp-txt3)", help: "Gasto personal — no cumple Art. 107 ET" },
};

function reglaItem(item, owners) {
  if (!item.owner || item.owner === "" || item.owner === "na") return null;
  const ow = (owners || []).find(o => o.id === item.owner);
  // Prioridad 1: leer fiscalCode REAL del item
  let fc = item.fiscalCode;
  // Commit 16 Tarea 3: items legacy sin fiscalCode → derivar de la categoria
  // usando defaultFiscalCode (asume natural por defecto si no hay owner).
  // Esto evita que la tabla muestre "— sin clasificar" para items que tienen
  // categoria valida pero fueron creados antes del Commit 14 que persistia
  // fiscalCode al guardar.
  if (!fc && item.cat) {
    const ownerType = ow?.type === "juridica" ? "juridica" : "natural";
    fc = defaultFiscalCode(ownerType, item.cat);
  }
  if (fc && REGLA_POR_FISCAL_CODE[fc]) return REGLA_POR_FISCAL_CODE[fc];
  // Fallback final: solo cuando no hay forma de derivar
  return { txt: "— sin clasificar", color: "var(--fp-txt3)", help: "Edita este item y elige la clasificación fiscal correspondiente" };
}

// Sub-opciones de fiscalCode según (owner type, categoría). Si la combinación
// no aparece aquí, no hay ambigüedad y el fiscalCode se infiere automático.
// Devuelve null si no hay sub-selector.
function fiscalSubOptions(ownerType, cat) {
  // Commit 1.6: "Aporte tributario" es agnóstico al ownerType a nivel UI.
  // El motor sólo procesa estos fiscalCodes en el cálculo de persona natural;
  // si se asigna a jurídica, no genera deducción (tampoco daña).
  if (cat === "Aporte tributario") {
    return {
      question: "¿Qué tipo de aporte tributario?",
      help: "PV y AFC comparten tope: 30% del ingreso, máximo 3.800 UVT al año (Arts. 126-1 y 126-4 ET). Salud prepagada entra al tope de 16 UVT mensuales junto con gastos médicos (Art. 387 #2 ET). Reducen la base gravable del impuesto de renta de persona natural.",
      options: [
        { v: "AP_TRIB_PV", l: "Pensión Voluntaria (Art. 126-1 ET)" },
        { v: "AP_TRIB_AFC", l: "AFC — Ahorro Fomento Construcción (Art. 126-4 ET)" },
        { v: "AP_TRIB_SALUD_PREPAGADA", l: "Salud prepagada (Art. 387 #2 ET)" },
      ],
    };
  }
  if (ownerType === "natural") {
    // Commit 15 Tarea 3: categoría Impuesto (legacy: "Predial") cubre TODOS los
    // impuestos territoriales (predial inmuebles + rodamiento vehículos + ICA).
    // Sub-selector con 5 opciones que mapean al fiscalCode correcto.
    // Compat legacy: gastos viejos guardados como "Predial" siguen funcionando.
    if (cat === "Impuesto" || cat === "Predial") {
      return {
        question: "¿Qué tipo de impuesto?",
        help: "El predial de tu vivienda personal y el rodamiento de tu vehículo personal NO son deducibles para persona natural (no cumplen Art. 107 ET). Los relacionados con inmuebles arrendados o actividad profesional sí.",
        options: [
          { v: "GAS_NAT_PERSONAL",            l: "Predial vivienda personal (no deducible)" },
          { v: "GAS_INMUEBLE_PREDIAL",        l: "Predial inmueble arrendado (100% renta capital)" },
          { v: "IMP_VEHICULAR_PERSONAL",      l: "Impuesto vehicular personal — rodamiento (no deducible)" },
          { v: "IMP_VEHICULAR_PROFESIONAL",   l: "Impuesto vehicular profesional — actividad independiente (50% Art. 107)" },
          { v: "GAS_NAT_PERSONAL",            l: "Otro impuesto local sin causalidad (no deducible)" },
        ],
      };
    }
    // 26-jul-2026 (Santiago: "¿dónde iría un gasto de administración de
    // propiedad?"). No había categoría para eso: "Vivienda / Arriendo oficina"
    // mezclaba dónde vives con los costos de los inmuebles que RENTÁS, que
    // tienen tratamiento fiscal opuesto —unos deducen 100% contra la renta no
    // laboral (Art. 107 ET) y otros no deducen nada—.
    // El motor YA tenía los códigos (GAS_INMUEBLE_ADMINISTRACION, _PREDIAL,
    // _MANTENIMIENTO, _SERVICIOS, _SEGUROS, _DEPRECIACION); lo que faltaba era
    // una categoría en el formulario que los activara.
    // "Inmueble arrendado" no pregunta si es personal: ya lo dice su nombre.
    if (cat === "Inmueble arrendado") {
      return {
        question: "¿Qué tipo de costo del inmueble es?",
        help: "Todos se deducen 100% de la renta de arrendamiento (Art. 107 ET).",
        options: [
          { v: "GAS_INMUEBLE_ADMINISTRACION", l: "Administración / cuota de copropiedad" },
          { v: "GAS_INMUEBLE_PREDIAL",        l: "Predial" },
          { v: "GAS_INMUEBLE_MANTENIMIENTO",  l: "Mantenimiento y reparaciones" },
          { v: "GAS_INMUEBLE_SERVICIOS",      l: "Servicios públicos del inmueble" },
          { v: "GAS_INMUEBLE_SEGUROS",        l: "Seguros y pólizas del inmueble" },
        ],
      };
    }
    // Gastos que pueden ser del inmueble arrendado o personales
    if (["Vivienda", "Mantenimiento", "Servicios", "Seguros", "Arrendamiento"].includes(cat)) {
      return {
        question: "¿Es del inmueble arrendado o de tu vivienda personal?",
        help: "Si es del inmueble que arriendas a terceros, se deduce 100% de la renta no laboral (Art. 107 ET). Si es personal, no deduce.",
        options: [
          { v: "GAS_NAT_PERSONAL", l: "Personal — mi vivienda (no deducible)" },
          { v: cat === "Mantenimiento" ? "GAS_INMUEBLE_MANTENIMIENTO"
              : cat === "Servicios" ? "GAS_INMUEBLE_SERVICIOS"
              : cat === "Seguros" ? "GAS_INMUEBLE_SEGUROS"
              : "GAS_INMUEBLE_ADMINISTRACION", l: "Del inmueble arrendado (deducible 100%)" },
        ],
      };
    }
    return null;
  }
  if (ownerType === "juridica") {
    // Gastos donde la causalidad con la actividad productora de renta (Art. 107) es clave
    if (["Educación", "Vivienda", "Alimentación", "Entretenimiento", "Transporte", "Representación"].includes(cat)) {
      const opDeducible = cat === "Educación" ? "GAS_JUR_CAPACITACION" : "GAS_JUR_OPERATIVO";
      return {
        question: "¿Está relacionado con la actividad productora de renta? (Art. 107 ET)",
        help: "Art. 107 ET exige causalidad, necesidad y proporcionalidad con la actividad. Ej. Educación de empleados sí deduce; colegio de hijos del socio no.",
        options: [
          { v: opDeducible, l: "Sí — relacionado con la actividad (deducible)" },
          { v: "GAS_JUR_NO_DEDUCIBLE", l: "No — gasto personal o sin nexo (NO deducible)" },
        ],
      };
    }
    return null;
  }
  return null;
}

// Default fiscalCode conservador según (owner type, categoría) — replica el
// normalizer cuando el usuario no ha elegido explícitamente.
// 6-dic-2026: se exporta solo para probarla (no cambió): los gastos guardados conservan el código que tienen y los nuevos usan esta tabla.
export function defaultFiscalCode(ownerType, cat) {
  // Commit 1.6: default para "Aporte tributario" es PV (más común en usuarios
  // de clase media-alta asalariada). El usuario ajusta al subtipo real en el sub-selector.
  if (cat === "Aporte tributario") return "AP_TRIB_PV";
  if (ownerType === "juridica") {
    if (cat === "Nómina") return "GAS_JUR_NOMINA";
    if (cat === "Honorarios") return "GAS_JUR_HONORARIOS_PROF";
    if (cat === "Impuesto" || cat === "Predial") return "GAS_JUR_PREDIAL";
    if (cat === "Depreciación") return "GAS_JUR_DEPRECIACION";
    if (["Educación"].includes(cat)) return "GAS_JUR_CAPACITACION";
    if (["Alimentación", "Entretenimiento", "Personal", "Vestimenta", "Mascotas", "Deporte", "Ahorro"].includes(cat)) return "GAS_JUR_NO_DEDUCIBLE";
    return "GAS_JUR_OPERATIVO";
  }
  // natural
  if (cat === "Salud") return "GAS_NAT_SALUD_MEDICINA";
  // Commit 16 Tarea 3 (BUG REPORTADO): default conservador para gastos que pueden
  // ser personales O del inmueble arrendado. Antes el default asumia "del inmueble"
  // (deducible 100%) lo cual es DEMASIADO OPTIMISTA — la mayoria de usuarios
  // categoriza "Vivienda" o "Arrendamiento" para SU vivienda donde viven (no
  // deducible), no para administrar un inmueble arrendado a terceros. El usuario
  // que SI tiene inmueble arrendado puede cambiarlo en el sub-selector.
  if (cat === "Vivienda" || cat === "Arrendamiento") return "GAS_NAT_PERSONAL";
  if (cat === "Mantenimiento") return "GAS_NAT_PERSONAL";
  if (cat === "Servicios") return "GAS_NAT_PERSONAL";
  if (cat === "Seguros") return "SEG_GENERICO"; // sin clasificar el subtipo
  // Impuesto (legacy: Predial) sigue mostrando sub-selector (tiene 5 opciones), default conservador
  if (cat === "Impuesto" || cat === "Predial") return "GAS_NAT_PERSONAL";
  if (cat === "Depreciación") return "GAS_INMUEBLE_DEPRECIACION";
  if (cat === "Ahorro") return "GAS_NAT_AHORRO";
  return "GAS_NAT_PERSONAL";
}

export default function GastosModule({ gastos, onUpdate, fmt, onImport, owners, ingresos, plan, onUpgrade, user, trm, monedaVista = "COP", onIrAPatrimonio }) {
  // Fase 3 commit 6: gating reader. Mismo patrón que IngresosModule.
  const { role } = useRole();
  const [verRevisar, setVerRevisar] = useState(false);
  const [extraDe, setExtraDe] = useState(null); // 14-nov-2026: { cat, idx } | "nuevo" — formulario de gasto extraordinario
  const [scanning, setScanning] = useState(false);

  const scanImage = async () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    input.capture = "environment";
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      setScanning(true);
      try {
        const reader = new FileReader();
        reader.onload = async (ev) => {
          const base64 = ev.target.result.split(",")[1];
          const mediaType = file.type || "image/jpeg";
          const res = await fetchAuth("/.netlify/functions/analyze-image", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ image: base64, type: "gasto", mediaType, userId: user?.id })
          });
          const data = await res.json();
          if (data.success && data.data) {
            const d = data.data;
            setForm(p => ({
              ...p,
              c: d.concepto || p.c,
              m: d.monto || p.m,
              cat: d.categoria || p.cat,
              t: d.tipo === "variable" ? "v" : "f",
              freq: d.frecuencia === "año" ? "año" : "mes",
            }));
            setShowForm(true);
            avisar("Factura leída" + (d.confianza === "alta" ? "" : " (revisa los datos)") + "\n\n" + (d.concepto || "") + ": $" + (d.monto || 0).toLocaleString("es-CO") + " — " + (d.categoria || ""));
          } else {
            avisar("No se pudo leer la imagen. Intenta con una foto más clara.");
          }
          setScanning(false);
        };
        reader.readAsDataURL(file);
      } catch (err) {
        avisar("Error: " + err.message);
        setScanning(false);
      }
    };
    input.click();
  };
  const fm = fmt || _fm;
  // 14-nov-2026 (Santiago: "pongo el valor en dólares y en la sección unos valores
  // salen en pesos y otros en dólares; eso es un bug"). fm recibe PESOS y los muestra
  // en la moneda del botón general. Los gastos en USD se pasan a pesos antes de
  // mostrarlos o sumarlos; antes se mostraba el número en dólares como si fueran pesos.
  const fxG = (g) => (g && g.moneda === "USD" ? (trmUsable(trm) ?? TRM_PROVISIONAL) : 1);
  // 14-nov-2026: los pagos únicos (g.extras) salen en su mes y suman al año, aunque no al promedio
  // recurrente. Antes la fila decía "no sale" y los totales de arriba no los contaban.
  const _añoX = new Date().getFullYear();
  const extrasMes = (g, mes) => extrasCajaDelMes(g, _añoX, mes, trm);
  const extrasAño = (g) => { let t = 0; for (let k = 1; k <= 12; k++) t += extrasMes(g, k); return t; };
  // 14-nov-2026 (Santiago: "porque en unos sale… eso no debería pasar"; "mire, no sale valores"). En
  // esta lista el promedio mensual es SIEMPRE el total del año ÷ 12, esté pagado o no: la fila decía
  // el valor anual completo como "promedio" y el encabezado excluía lo pagado. (El motor no cambia.)
  const promLista = (g) => (totalAnualItem(g) || 0) / 12;
  // 1-ene-2027: un pago que no es mensual y cuya fecha de fin llega antes del mes en que se paga: este año ya no sale.
  const yaNoEsteAño = (g) => getFrecuencia(g) !== "mensual" && getFrecuencia(g) !== "variable" && ultimoMesPorFin(g, getMesActual().año) < 12 && !(totalAnualItem(g) > 0);
  const [showForm, setShowForm] = useState(false);
  const [editKey, setEditKey] = useState(null); // "cat|idx"
  const [form, setForm] = useState({ cat: "", c: "", m: "", t: "f", freq: "mes", frecuencia: "mensual", mesPago: 1, desdeMes: 1, hastaMes: 12, montosMensuales: new Array(12).fill(0), activoId: "", sinActivo: false, owner: "", fiscalCode: "", causalidad: "", montoModo: "fijo", capital: "", tasa: "", tasaModo: "mensual" });
  // UX flujo anual (18-jul-2026): modo de captura del monto.
  // 'porPago' = el user ingresa el monto de cada pago (semestre, trimestre, etc)
  // 'anual'   = el user ingresa el total anual, el sistema divide por N
  // No se persiste — solo controla la UI del input MONTO. form.m siempre
  // guarda "monto por período" internamente (contrato del motor).
  const [modoIngreso, setModoIngreso] = useState("porPago");
  // UX simplificación (18-jul-2026 tarde): plantilla elegida.
  const [templateElegido, setTemplateElegido] = useState(null);
  // 29-dic-2026 (Codex #257): con la nómina activa el monto, la moneda y las partes los pone el cálculo.
  const nominaOn = form.cat === "Nómina" && !!form.nomina?.activa;
  const mostrarCampo = (campo) => {
    // 29-dic-2026: con «Es el salario de un empleado» el monto sale de la nómina (lib/nomina.js).
    if (form.cat === "Nómina" && form.nomina?.activa && ["monto", "frecuencia", "mesPago", "tablaMensual", "modoIngreso", "guiado"].includes(campo)) return false;
    // UX iter 4: respetar template detectado al editar (antes forzaba todo)
    if (!templateElegido) return false;
    return templateElegido.camposVisibles.includes(campo);
  };
  const [busqueda, setBusqueda] = useState(""); // "cat|idx"
  const [titularFiltro, setTitularFiltro] = useState("");
  const [cerrados, setCerrados] = useState({}); // 31-oct-2026: grupos colapsables

  const gas = gastos || {};
  const cats = Object.entries(gas);
  const allItems = [];
  cats.forEach(([cat, its]) => its.forEach((g, i) => allItems.push({ ...g, cat, idx: i, key: cat + "|" + i })));
  // 26-jul-2026: los totales usan la lista completa; el buscador filtra sólo
  // lo que se ve. Ver BuscadorLista.jsx.
  const activos = allItems.filter((g) => g.sim !== false);
  const itemsFiltrados = filtrarPorTexto(allItems, busqueda, ["c", "cat"]).filter((g) => esDelTitular(g, titularFiltro, owners));
  // 26-jul-2026 (Santiago: "en los listados es muy difícil encontrar algún ítem
  // porque hay muchos; qué bueno que organizara por tipologías y con
  // subtotales"). Con 53 gastos en lista plana no se ve en qué se va la plata.
  // Se arma una lista intercalada: {__cat} marca un encabezado de categoría con
  // su subtotal, y detrás vienen sus ítems. Insertar los marcadores ACÁ —y no
  // reestructurar el JSX de la tabla— evita tocar el árbol de filas, que tiene
  // varios bloques anidados y es frágil.
  // Orden por MONTO, no alfabético: lo que más pesa va primero.
  const conEncabezados = (lista) => {
    const porCat = {};
    lista.forEach(it => { const c = claseGasto(it); (porCat[c.id] = porCat[c.id] || { c, items: [] }).items.push(it); });
    const grupos = Object.values(porCat)
      .map(({ c, items }) => ({ cat: `${c.icono} ${c.nombre}`, id: c.id, items: [...items].sort((a, b) => promLista(b) * fxG(b) - promLista(a) * fxG(a)),
        sub: items.filter(g => g.sim !== false).reduce((s, g) => s + promLista(g) * fxG(g), 0),
        // 3-nov-2026: lo que sale ESTE mes en el grupo, junto al promedio.
        subMes: items.filter(g => g.sim !== false).reduce((s, g) => s + montoDelMes(g, _añoHoy, _mesHoy) * fxG(g) + extrasMes(g, _mesHoy), 0) }))
      .sort((a, b) => b.sub - a.sub);
    const tot = grupos.reduce((s, g) => s + g.sub, 0);
    return grupos.flatMap(gr => [
      { __cat: gr.cat, __sub: gr.sub, __subMes: gr.subMes, __n: gr.items.length,
        __pct: tot > 0 ? (gr.sub / tot) * 100 : 0, key: "__h_" + gr.id },
      ...((!!(busqueda || "").trim()) || !cerrados["__h_" + gr.id] ? gr.items : []),
    ]);
  };
  const totalMes = activos.reduce((s, g) => s + promLista(g) * fxG(g), 0)
  // 26-jul-2026 — mismo caso que Ingresos: "Total Mensual" mostraba un PROMEDIO
  // ANUAL. Un gasto que solo cae de oct a dic aparecía prorrateado, cuando lo
  // que se quiere saber al abrir la sección es qué sale ESTE mes.
  const _mesHoy = new Date().getMonth() + 1;
  const _añoHoy = new Date().getFullYear();
  const _MESES_L = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  const totalEsteMes = activos.reduce((s, g) => s + montoDelMes(g, _añoHoy, _mesHoy) * fxG(g) + extrasMes(g, _mesHoy), 0);
  const totalExtrasAño = activos.reduce((s, g) => s + extrasAño(g), 0);
  // 14-nov-2026 (Santiago: "cada sección debería tener un identificador de color… para
  // diferenciar el título del ítem"). Cada clase lleva el mismo color que en la barra de
  // distribución (orden por monto): franja a la izquierda y fondo tenue en su encabezado.
  const colorClase = (() => {
    const gr = {};
    activos.forEach((x) => { const c = claseGasto(x); const k = c.icono + " " + c.nombre; gr[k] = (gr[k] || 0) + promLista(x) * (fxG(x)); });
    const PAL = ["#00c805","#3b82f6","#64748b","#94a3b8","#475569","#b4bfcc","#334155","#7a8699"]; const out = {};
    Object.entries(gr).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).forEach(([k], i) => { out[k] = PAL[i % PAL.length]; });
    return out;
  })();

  // Fase 2 flujo anual (18-jul-2026): toggle pagado/pendiente por año.
  // El user hace click en el chip "Pendiente" y pasa a "Pagado".
  // Se guarda en `item.pagos[año] = true` (persistente en Supabase).
  const añoActual = new Date().getFullYear();
  const togglePagoItem = (item) => {
    if (!guardEdit(role)) return;
    const newGas = { ...gas };
    const itemsCat = newGas[item.cat] || [];
    newGas[item.cat] = itemsCat.map((g, i) => i === item.idx ? togglePagado(g, añoActual) : g);
    onUpdate(newGas);
  };

  // 27-sep-2026 (Santiago: "no le veo uso a seleccionar todos los items").
  // Se quitó la selección múltiple: servía solo para borrar en lote, la app
  // no tiene deshacer ni papelera, y marcar todo de un clic pegado a un botón
  // de eliminar era riesgo sin beneficio. Queda el borrado fila por fila.

  // 14-dic-2026: ¿deducible? del gasto que se está escribiendo, con la regla única y lo marcado antes en la calculadora.
  // sinMarca (gasto nuevo, o que cambia de dueño, sin tocar el botón): manda la regla, no el código por defecto de la categoría.
  const deducibleDeForm = (f, r, t, sinMarca = !editKey && !f.dedTocado) => {
    const resp = (user?.estimadoRenta || {})[t.id] || {};
    const g = sinMarca ? { ...f, fiscalCode: f.fiscalCode === NO_DED ? "" : f.fiscalCode, causalOk: undefined } : f;
    return deducibleDe(g, f.cat, { r, titular: t.titular, legacy: { generalesOn: resp.generalesOn, noDeducibles: resp.gastosNoDeducibles } });
  };
  const redForm = () => redDe({ owners, inv: user?.inv || [], ingresos: ingresos || [] });
  const tipoTitular = (id) => (((owners || []).find((o) => o.id === id) || {}).type === "juridica" ? "juridica" : "natural");
  const elegirTitular = (v) => setForm((p) => ({ ...p, owner: v, fiscalCode: defaultFiscalCode(tipoTitular(v), p.cat), causalOk: undefined, fiscalCodeAntes: undefined, dedTocado: false }));
  // Cambiar la categoría recalcula el código fiscal por defecto. Sin categoría elegida no hay código por defecto (queda vacío, como al abrir el formulario).
  const elegirCategoria = (v) => {
    const ow = (owners || []).find(o => o.id === form.owner);
    const ownerType = ow ? ow.type : "natural";
    setForm((p) => ({ ...p, cat: v, fiscalCode: v ? defaultFiscalCode(ownerType, v) : "", causalOk: undefined, fiscalCodeAntes: undefined, dedTocado: false }));
  };

  const handleSave = () => {
    if (!guardEdit(role)) return;
    const newGas = { ...gas };
    const buildItem = () => {
      // NUEVO (18-jul-2026): si el user selecciona frecuencia !== mensual con el nuevo
      // FrecuenciaSelector, guardar m como el monto POR PERÍODO completo (no dividir).
      // Si es mensual, mantener comportamiento viejo (freq="año" divide por 12).
      const frecuencia = form.frecuencia || "mensual";
      // UX (18-jul-2026): si modoIngreso === 'anual', el user ingresó el TOTAL
      // ANUAL. Convertir a "monto por período":
      //   - Frecuencia NO mensual: dividir por factor
      //   - Frecuencia mensual (con vigencia): dividir por # meses activos
      let mPorPeriodo;
      if (frecuencia === "mensual") {
        if (modoIngreso === "anual") {
          // Dividir por meses activos (vigencia)
          const activos = (Number(form.hastaMes) || 12) - (Number(form.desdeMes) || 1) + 1;
          mPorPeriodo = Math.round((+form.m || 0) / Math.max(1, activos));
        } else {
          // Legacy retrocompat con freq="año" viejo
          mPorPeriodo = (form.freq === "año" ? Math.round((+form.m || 0) / 12) : (+form.m || 0));
        }
      } else if (modoIngreso === "anual") {
        // Frecuencia trimestral/semestral/anual con total anual → dividir por factor
        const factor = factorDeFrecuencia(frecuencia);
        mPorPeriodo = Math.round((+form.m || 0) / factor);
      } else {
        // modoIngreso === "porPago" → guardar tal cual
        mPorPeriodo = (+form.m || 0);
      }
      const base = {
        c: form.c || "",
        m: mPorPeriodo,
        // 14-sep-2026 (Santiago: "ese tema de los gastos en un activo mejor
        // déjemoslo para la sección de gastos, que ahí al crearse se pueda
        // decir a qué activo pertenecen"). Es el simétrico del vínculo del
        // ingreso, y por el mismo motivo: el gasto es un hecho propio que
        // PERTENECE a un activo, no una propiedad del activo. Tenerlo adentro
        // duplicaba la representación -- el predial de un inmueble podía vivir
        // en dos lugares que no se hablaban.
        // undefined cuando está vacío para no ensuciar los gastos que no
        // corresponden a ningún activo, que son la mayoría.
        // 6-dic-2026: el vínculo manda; «No, es independiente» deja sinActivo (y antes se perdía al editar, porque el ítem se reescribe entero).
        ...camposDeVinculo(form),
        // Sin `moneda` se asume COP, así que nada de lo ya cargado cambia.
        moneda: form.moneda || undefined,
        t: form.t || "f",
        freq: form.freq || "mes",  // legacy, mantenido por retrocompat
        frecuencia,                 // nuevo campo
        mesPago: Number(form.mesPago) || 1,
        // Fase 4 flujo anual (18-jul-2026): persistir rango de vigencia.
        // 25-jul-2026: mismo bug que en DeudasModule. Con spread condicional,
        // volver al valor por defecto NO incluía la clave, y al editar se hace
        // {...gastoViejo, ...item}: el valor anterior sobrevivía y la vigencia
        // era imposible de quitar. Las claves van SIEMPRE; undefined las borra
        // al serializar a JSON, así que el dato queda igual de limpio.
        desdeMes: (Number(form.desdeMes) || 1) !== 1 ? Number(form.desdeMes) : undefined,
        hastaMes: (Number(form.hastaMes) || 12) !== 12 ? Number(form.hastaMes) : undefined,
        vigenciaModo: form.vigenciaModo || undefined,
        ...finParaGuardar(form),
        ...inicioParaGuardar(form),
        montosMensuales: frecuencia === "variable" ? (form.montosMensuales || new Array(12).fill(0)) : undefined,
        // 9-dic-2026: cómo se llenó con «Sé cuánto vale en el año», para reabrirlo igual.
        guiado: templateElegido?.id === "por-ano" && form.guiado ? form.guiado : undefined,
        owner: form.owner || "",
        fiscalCode: form.fiscalCode || undefined,
        causalOk: form.causalOk === true ? true : undefined,
        fiscalCodeAntes: form.fiscalCodeAntes || undefined,
        causalidad: form.causalidad || undefined,
        // 14-nov-2026 (Santiago: "cada año hay vacaciones, no las mismas, pero sí un presupuesto;
        // poder poner tiquetes, hotel o viáticos, separado o todo junto"). El monto es la suma.
        prepago: form.prepago && Number(form.prepago.monto) > 0
          ? { año: Number(form.prepago.año), mes: Number(form.prepago.mes), hastaMes: Math.max(Number(form.prepago.mes), Number(form.prepago.hastaMes)), monto: Number(form.prepago.monto), incluyeMes: form.prepago.incluyeMes !== false }
          : undefined,
        partes: Array.isArray(form.partes) && form.partes.some((x) => Number(x.monto) > 0)
          ? form.partes.filter((x) => Number(x.monto) > 0).map((x) => ({ nota: (x.nota || "").trim() || "Parte", monto: Number(x.monto) }))
          : undefined,
      };
      // 29-dic-2026: nómina de un empleado. Se guarda la configuración y, como respaldo, los 12 montos del año
      // en curso; el motor los recalcula para cada año con su salario mínimo (getMontosMensuales).
      if (form.cat === "Nómina" && form.nomina?.activa && Number(form.nomina.salarioBasico) > 0) {
        const nom = { salarioBasico: Number(form.nomina.salarioBasico), claseRiesgo: Number(form.nomina.claseRiesgo) || 1,
          exonerado: form.nomina.exonerado !== false, auxilio: ["si", "no"].includes(form.nomina.auxilio) ? form.nomina.auxilio : undefined, liquidacionAnual: Number(form.nomina.liquidacionAnual) || 0, mesLiquidacion: Number(form.nomina.mesLiquidacion) || 12 };
        const cn = costoNomina(nom, getMesActual().año);
        Object.assign(base, { nomina: nom, frecuencia: "variable", montosMensuales: cn.montos, m: Math.round(cn.mensual), moneda: undefined, partes: undefined, prepago: undefined, guiado: undefined });
      } else {
        base.nomina = undefined;
      }
      // 14-dic-2026 (ontología): un gasto NUEVO de una sociedad se guarda como se vio en «¿Se resta del impuesto…?», para que
      // la calculadora y el motor lean lo mismo. Uno que ya existía solo cambia si la persona tocó la marca.
      {
        const r = redForm(), t = titularDe(form, r);
        // El titular es el de su activo (se vio así en el formulario).
        const cambiaDueño = !!(t.heredado && t.titular && (base.owner || "") !== t.id);
        if (cambiaDueño) {
          if (tipoTitular(base.owner) !== tipoTitular(t.id) || !base.owner) { base.fiscalCode = defaultFiscalCode(tipoTitular(t.id), form.cat); base.causalOk = undefined; base.fiscalCodeAntes = undefined; }
          base.owner = t.id;
        }
        if ((!editKey || cambiaDueño) && !form.dedTocado && t.titular && t.titular.type === "juridica") {
          const d = deducibleDeForm({ ...form, ...base, cat: form.cat }, r, t, true), resta = factorDeducible(base.fiscalCode) > 0;
          if (d.deducible === false && resta) Object.assign(base, marcarDeducible(base, form.cat, false));
          else if (d.deducible === true && (!resta || d.origen === "calculadora")) Object.assign(base, marcarDeducible(base, form.cat, true));
        }
      }
      if (form.montoModo === "tasa") {
        base.montoModo = "tasa";
        base.capital = Number(form.capital) || 0;
        base.tasa = Number(form.tasa) || 0;
        base.tasaModo = form.tasaModo || "mensual";
      }
      // 9-dic-2026 (Santiago: «que no cuente doble»): si lo pagas con un crédito, cuenta la cuota de la deuda y el gasto
      // sale del flujo (lib/financiado.js). Al editar se conserva cómo estaba antes de conectarlo.
      const prev = editKey ? ((gas[editKey.split("|")[0]] || [])[parseInt(editKey.split("|")[1])] || null) : null;
      const conPrev = prev && prev.financiadoPor ? { ...base, sim: prev.sim, simAntes: prev.simAntes, financiadoPor: prev.financiadoPor } : base;
      return aplicarFinanciado(conPrev, form.financiadoPor || "");
    };
    if (editKey) {
      const [eCat, eIdx] = editKey.split("|");
      const idx = parseInt(eIdx);
      if (form.cat !== eCat) {
        // Category changed: remove from old, add to new
        newGas[eCat] = newGas[eCat].filter((_, i) => i !== idx);
        if (newGas[eCat].length === 0) delete newGas[eCat];
        if (!newGas[form.cat]) newGas[form.cat] = [];
        newGas[form.cat].push(buildItem());
      } else {
        newGas[eCat][idx] = buildItem();
      }
    } else {
      const cat = form.cat || "Otro";
      if (!newGas[cat]) newGas[cat] = [];
      newGas[cat].push(buildItem());
    }
    onUpdate(newGas);
    setShowForm(false);
    setEditKey(null);
    setTemplateElegido(null); // reset para próxima creación
    setForm({ cat: "", c: "", m: "", t: "f", freq: "mes", frecuencia: "mensual", mesPago: 1, desdeMes: 1, hastaMes: 12, montosMensuales: new Array(12).fill(0), activoId: "", sinActivo: false, owner: "", fiscalCode: "", causalidad: "", montoModo: "fijo", capital: "", tasa: "", tasaModo: "mensual" });
  };

  // 14-nov-2026 (Santiago: "¿cómo marcamos fácilmente que un gasto ya se pagó todo el año?"): atajo
  // del menú … que abre el gasto con el pago por adelantado ya marcado y valores sugeridos.
  const abrirPagadoAño = (item) => {
    openEdit(item);
    const año = new Date().getFullYear(), mesH = new Date().getMonth() + 1;
    const fq = item.frecuencia || "mensual";
    const sugerido = fq === "mensual" ? (Number(item.m) || 0) * (12 - mesH + 1) : (Number(item.m) || 0);
    setForm((p) => ({ ...p, prepago: p.prepago || { año, mes: mesH, hastaMes: 12, incluyeMes: true, monto: sugerido ? String(Math.round(sugerido)) : "" } }));
  };
  const openEdit = (item) => {
    // 14-nov-2026: un gasto que solo existe como pago único se abre en su propio
    // formulario (lista de pagos, agregar otro, quitar), no en el de recurrentes.
    if (item.soloExtras) { setExtraDe({ cat: item.cat, idx: item.idx }); return; }
    // NUEVO (18-jul-2026): preservar frecuencia y mesPago si existen.
    // Retrocompat: items viejos con freq="año" mantienen su comportamiento
    // (m ya está mensualizado, se multiplica × 12 para mostrar como anual
    // en el input), pero se les asigna frecuencia="mensual" por default para
    // evitar sumas dobles con el nuevo motor.
    const freqLegacy = item.freq || "mes";
    const frecuencia = item.frecuencia || "mensual";
    const mesPago = Number(item.mesPago) || 1;
    // Fase 4 flujo anual (18-jul-2026): preservar rango de vigencia
    const desdeMes = Number(item.desdeMes) || 1;
    const hastaMes = Number(item.hastaMes) || 12;
    // Si tiene frecuencia nueva (anual/trimestral/etc), el m ya es el monto por período completo
    // Si es viejo con freq=año, mostrar como × 12 (comportamiento heredado)
    // Si es mensual (nuevo o viejo), mostrar tal cual
    const mDisplay = (frecuencia !== "mensual")
      ? item.m
      : (freqLegacy === "año" ? (item.m * 12) : item.m);
    setForm({ cat: item.cat, c: item.c, m: mDisplay, t: item.t, guiado: item.guiado || undefined, financiadoPor: item.financiadoPor || "",
      // 26-jul-2026: sin esto, editar un gasto cargado en USD lo devolvía a
      // COP en silencio — el formulario arrancaba con el valor por defecto y
      // al guardar pisaba la moneda original.
      partes: Array.isArray(item.partes) && item.partes.length ? item.partes.map((x) => ({ nota: x.nota, monto: String(x.monto) })) : null,
      prepago: item.prepago && Number(item.prepago.año) === new Date().getFullYear() ? { ...item.prepago, monto: String(item.prepago.monto) } : null,
      activoId: item.activoId || "", sinActivo: item.sinActivo === true, causalOk: item.causalOk === true ? true : undefined, fiscalCodeAntes: item.fiscalCodeAntes || undefined, dedTocado: false, moneda: item.moneda || "COP", freq: freqLegacy, frecuencia, mesPago, desdeMes, hastaMes, vigenciaModo: item.vigenciaModo, desdeAnio: item.desdeAnio ? String(item.desdeAnio) : "", finAnio: item.finAnio ? String(item.finAnio) : "", finMes: item.finMes ? String(item.finMes) : "", montosMensuales: getMontosMensuales(item), nomina: nominaActiva(item.nomina) ? { ...item.nomina, activa: true } : undefined, owner: item.owner||"", fiscalCode: item.fiscalCode || "", causalidad: item.causalidad || "", montoModo: item.montoModo || "fijo", capital: item.capital ? String(item.capital) : "", tasa: item.tasa ? String(item.tasa) : "", tasaModo: item.tasaModo || "mensual" });
    setModoIngreso("porPago"); // default al editar: mostrar el monto por pago
    // UX iter 4 (18-jul-2026 noche): detectar template correcto del item existente
    setTemplateElegido(detectarTemplate(item));
    setEditKey(item.key);
    setShowForm(true);
  };

  const openAdd = () => {
    setForm({ cat: "", c: "", m: "", t: "f", freq: "mes", frecuencia: "mensual", mesPago: 1, desdeMes: 1, hastaMes: 12, montosMensuales: new Array(12).fill(0), activoId: "", sinActivo: false, owner: "", fiscalCode: "", causalidad: "", montoModo: "fijo", capital: "", tasa: "", tasaModo: "mensual", moneda: monedaVista === "USD" ? "USD" : "COP" }); // 14-nov-2026: la moneda arranca en la del botón general
    setModoIngreso("porPago"); // default al crear
    setTemplateElegido(null); // resetear plantilla
    setEditKey(null);
    setShowForm(true);
  };

  const delCat = async (cat) => {
    if (!guardEdit(role)) return;
    if (!(await confirmar("¿Eliminar la categoría " + cat + "?", { peligro: true, si: "Eliminar" }))) return;
    const newGas = { ...gas };
    delete newGas[cat];
    onUpdate(newGas);
  };

  

  // Banner contextual: warnings fiscales de gastos. Cada warning tiene
  // itemGastoCat e itemGastoIdx que reconstruyen el `key` que usa openEdit.
  const _rawWarnings = user ? getFiscalWarnings(user) : [];
  const fiscalWarnings = _rawWarnings.filter(w => w.itemType === "gasto" && w.itemId);
  // Map para badges en rows: itemKey (cat|idx) → array de warnings
  const warningsByItemKey = new Map();
  fiscalWarnings.forEach(w => {
    const key = w.itemGastoCat + "|" + w.itemGastoIdx;
    if (!warningsByItemKey.has(key)) warningsByItemKey.set(key, []);
    warningsByItemKey.get(key).push(w);
  });

  return (
    <div>
      <PageHeader
        label="Gastos"
        title="Tus gastos"
        subtitle={`${activos.length}${activos.length !== allItems.length ? ` de ${allItems.length}` : ""} gasto${activos.length !== 1 ? "s" : ""} en ${cats.length} categorías · Total: ${fm(totalMes)}/mes · ${fm(totalMes * 12 + totalExtrasAño)}/año`}
        rightSlot={<>
          {onImport && <button onClick={onImport}
            title="Cargar gastos desde una tabla de Excel"
            style={{ background: "rgba(59,130,246,0.12)", color: "#3b82f6", border: "1px solid rgba(59,130,246,0.25)", padding: "10px 18px", borderRadius: 999, cursor: "pointer", fontWeight: 700, fontSize: 13 }}>
            Subir Excel
          </button>}
          <button onClick={() => exportGastosExcel(gastos, trm)}
            title="Bajar Excel: detalle + resumen por categoría (Fijos vs Variables)"
            style={{ background: "transparent", color: "var(--fp-txt)", border: "1px solid rgba(var(--fp-ink),0.15)", padding: "10px 18px", borderRadius: 999, cursor: "pointer", fontWeight: 600, fontSize: 13 }}>
            Bajar Excel
          </button>
          <button onClick={() => exportGastosPDF(gastos, trm)}
            title="Bajar PDF: fijos vs variables y desglose por categoría"
            style={{ background: "transparent", color: "var(--fp-txt)", border: "1px solid rgba(var(--fp-ink),0.15)", padding: "10px 18px", borderRadius: 999, cursor: "pointer", fontWeight: 600, fontSize: 13 }}>
            Bajar PDF
          </button>
{/* 14-nov-2026: «+ Extraordinario» pasó al formulario como «Un solo pago (no se repite)». */}
          <button onClick={openAdd} style={{ background: "#00c805", color: "#000", border: "none", padding: "10px 22px", borderRadius: 999, cursor: "pointer", fontWeight: 700, fontSize: 13 }}>+ Agregar</button>
        </>}
      />

      {/* Banner contextual: warnings fiscales de gastos */}
      {fiscalWarnings.length > 0 && (
        <div style={{ marginBottom: 16, padding: "12px 16px", border: "1px solid " + T.border, borderRadius: 12 }}>
          {/* 31-oct-2026 (crítica de diseño): una sola línea con «Revisar»; la lista se abre al pedirla. */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 8, height: 8, borderRadius: 999, background: "#f59e0b", flexShrink: 0 }} />
            <div style={{ fontSize: 14, fontWeight: 500, color: T.txt, flex: 1 }}>
              {fiscalWarnings.length} egreso{fiscalWarnings.length !== 1 ? "s" : ""} por revisar para que tu impuesto quede bien calculado
            </div>
            <button type="button" onClick={() => setVerRevisar((v) => !v)} style={{ background: "transparent", border: "1px solid " + T.border, borderRadius: 8, padding: "6px 12px", color: T.txt, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{verRevisar ? "Cerrar" : "Revisar"}</button>
          </div>
          {verRevisar && <>
          <div style={{ fontSize: 13, color: T.txt3, margin: "10px 0", lineHeight: 1.5 }}>
            Estos ítems requieren confirmación de causalidad o tipo fiscal. Afectan tu cálculo de Impuestos.
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {fiscalWarnings.slice(0, 6).map((w, idx) => {
              // Reconstruir key del item: cat|idx (mismo patrón que línea 269)
              const key = w.itemGastoCat + "|" + w.itemGastoIdx;
              const item = allItems.find(it => it.key === key);
              if (!item) return null;
              const colorBySev = w.severity === "error" ? "#ff5000" : (w.severity === "warning" ? "#f59e0b" : "#3b82f6");
              return (
                <div key={"fw_" + idx} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", background: "rgba(var(--fp-hundir),0.2)", border: "1px solid " + T.border, borderRadius: 8 }}>
                  <span style={{ width: 6, height: 6, borderRadius: 3, background: colorBySev, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: T.txt, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {item.c || w.itemConcepto || w.itemCategoria || "(sin descripción)"} <span style={{ color: T.txt3, fontWeight: 400, fontFamily: "monospace" }}>· {fm((item.m || 0) * fxG(item))}/mes · {item.cat}</span>
                    </div>
                    <div style={{ fontSize: 11, color: T.txt3, lineHeight: 1.4, marginTop: 2 }}>{w.message || w.accionSugerida}</div>
                  </div>
                  <button onClick={() => openEdit(item)} style={{ padding: "5px 10px", background: T.bg3, border: "1px solid " + T.border, borderRadius: 6, color: "#00c805", cursor: "pointer", fontSize: 11, fontWeight: 600, flexShrink: 0 }}>
                    Editar →
                  </button>
                </div>
              );
            })}
            {fiscalWarnings.length > 6 && (
              <div style={{ fontSize: 11, color: T.txt3, textAlign: "center", padding: "4px 0" }}>
                + {fiscalWarnings.length - 6} más
              </div>
            )}
          </div>
          </>}
        </div>
      )}

      {/* Banner explicando toggle sim (Commit 8.8) */}
      <SimToggleInfo total={allItems.length} activos={activos.length} moduloNombre="un gasto" />

      {/* KPIs */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginBottom: 20 }}>
        {[
          { l: `Sale en ${_MESES_L[_mesHoy - 1]}`, v: fm(totalEsteMes), c: T.red },
          { l: "Promedio mensual del año", v: fm(totalMes), c: T.orange },
          { l: "Total del año", v: fm(totalMes * 12 + totalExtrasAño), c: T.orange },
          { l: "Fijos", v: fm(activos.filter((g) => g.t === "f").reduce((s, g) => s + promLista(g) * fxG(g), 0)), c: T.blue },
          { l: "Variables", v: fm(activos.filter((g) => g.t !== "f").reduce((s, g) => s + promLista(g) * fxG(g), 0)), c: T.orange },
        ].map((m) => (
          <div key={m.l} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: "16px 20px" }}>
            <div style={{ fontSize: 11, color: T.txt3, fontWeight: 600 }}>{m.l}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: m.c, marginTop: 4 }}>{m.v}</div>
          </div>
        ))}
      </div>

      {/* 31-oct-2026 — Este mes contra el promedio, por la misma clase de la lista. */}
      <MesVsPromedio T={T} fm={fm} mesNombre={_MESES_L[_mesHoy - 1]}
        r={mesVsPromedio(activos, claseGasto, { trm, año: _añoHoy, mes: _mesHoy })} />

      {/* Table with checkboxes */}
      <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }}>
        {/* 26-jul-2026 (Santiago: "sería muy genial una barra o gráfico que
            muestre por tipologías cómo están esos gastos o ingresos en cada
            sección"). Se reutiliza BarraComposicion, el mismo componente del
            dashboard: una sola lectura de proporción para toda la app en vez
            de inventar un gráfico distinto por pantalla.
            Usa la MISMA agrupación que la lista de abajo, así que lo que se ve
            en la barra es exactamente lo que se lee en la tabla. */}
        {(() => {
          const grupos = {};
          activos.forEach(g => { const c = claseGasto(g); const k = c.icono + " " + c.nombre; grupos[k] = (grupos[k] || 0) + promLista(g) * fxG(g); });
          const datos = Object.entries(grupos).map(([name, value]) => ({ name, value })).filter(d => d.value > 0);
          if (datos.length < 2) return null;   // con una sola categoría no dice nada
          const tot = datos.reduce((s, d) => s + d.value, 0);
          const PAL = ["#00c805","#3b82f6","#64748b","#94a3b8","#475569","#b4bfcc","#334155","#7a8699"];
          return (
            <div style={{ marginBottom: 16 }}>
              <BarraComposicion datos={datos} total={tot} paleta={PAL} T={T} altura={44} />
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", marginTop: 8 }}>
                {[...datos].sort((a,b)=>b.value-a.value).map((d, i) => (
                  <span key={d.name} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, color: T.txt2 }}>
                    <span style={{ width: 10, height: 10, borderRadius: 3, background: PAL[i % PAL.length], flexShrink: 0 }} />
                    {d.name} <strong style={{ color: T.txt2, fontFamily: "monospace" }}>{fmtPctEs(((d.value/tot)*100), 0)}</strong>
                  </span>
                ))}
              </div>
            </div>
          );
        })()}
        <BuscadorLista valor={busqueda} onChange={setBusqueda} T={T}
          total={allItems.length} filtrados={itemsFiltrados.length} />
        <FiltroListado owners={owners || []} titular={titularFiltro} onTitular={setTitularFiltro} T={T}
          hayCerrados={Object.values(cerrados).some(Boolean)} onAlternar={() => setCerrados(Object.values(cerrados).some(Boolean) ? {} : Object.fromEntries(CLASES_GASTO.map((c) => ["__h_" + c.id, true])))} />
        <div style={{ overflowX: "auto" }}><table className="fp-tm fp-tm-gas" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, minWidth: 600, color: T.txt }}>
          <thead>
            <tr>
              {/* 3-nov-2026 (Santiago: "uno debería tener promedio año y valor mes actual: el
                  arriendo promedia 16 MM pero hoy pago 10 MM"). Dos columnas: lo que sale este
                  mes y el promedio del año. */}
              {["Concepto", "Categoría", "DIAN", "Tipo", `Este mes (${_MESES_L[_mesHoy - 1]})`, "Promedio mensual", "On/Off"].map((h, k) => (
                <th key={h || k} style={{ padding: "12px 14px", textAlign: k === 4 || k === 5 ? "right" : "left", color: T.txt3, fontWeight: 600, fontSize: 11, borderBottom: `1px solid ${T.border}`, whiteSpace: "nowrap" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {allItems.length === 0 ? (
              <tr><td colSpan={7} style={{ padding: 0 }}>
                    <div style={{padding:"40px 32px",textAlign:"center"}}>
                      <div style={{fontSize:40,marginBottom:12}}></div>
                      <h3 style={{fontSize:18,fontWeight:700,margin:"0 0 8px",color:"var(--fp-txt)"}}>Registra tus gastos mensuales</h3>
                      <p style={{fontSize:13,color:"var(--fp-txt3)",maxWidth:420,margin:"0 auto 20px",lineHeight:1.6}}>Vivienda, alimentación, transporte, educación, seguros, entretenimiento. <strong style={{color:"var(--fp-txt2)"}}>Solo gastos — no incluyas cuotas de créditos ni hipotecas</strong>, esas van en la sección Deudas.</p>
                      <DosFormasCargar singular="gasto" plural="gastos" onManual={()=>setShowForm(true)} onExcel={onImport||null} />
                      <div style={{background:"var(--fp-raised)",borderRadius:12,padding:"16px 20px",maxWidth:400,margin:"0 auto",textAlign:"left"}}>
                        <div style={{fontSize:12,fontWeight:700,color:"var(--fp-txt3)",marginBottom:8,letterSpacing:1}}>Así puede verse tu Excel (es solo un ejemplo)</div>
                        <table style={{width:"100%",fontSize:12,color:"var(--fp-txt2)"}}>
                          <thead><tr style={{borderBottom:"1px solid rgba(var(--fp-ink),0.06)"}}><th style={{padding:"4px 8px",textAlign:"left",color:"var(--fp-txt3)"}}>Concepto</th><th style={{textAlign:"right",padding:"4px 8px",color:"var(--fp-txt3)"}}>Monto/mes</th><th style={{padding:"4px 8px",color:"var(--fp-txt3)"}}>Categoría</th></tr></thead>
                          <tbody>
                            <tr><td style={{padding:"4px 8px"}}>Arriendo vivienda</td><td style={{textAlign:"right",padding:"4px 8px"}}>$4,500,000</td><td style={{padding:"4px 8px"}}>Vivienda</td></tr>
                            <tr><td style={{padding:"4px 8px"}}>Mercado semanal</td><td style={{textAlign:"right",padding:"4px 8px"}}>$1,800,000</td><td style={{padding:"4px 8px"}}>Alimentación</td></tr>
                            <tr><td style={{padding:"4px 8px"}}>Colegio hijo</td><td style={{textAlign:"right",padding:"4px 8px"}}>$2,300,000</td><td style={{padding:"4px 8px"}}>Educación</td></tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </td></tr>
            ) : conEncabezados(separarPorLimite(itemsFiltrados, plan).visibles).map((item) => (
                  item.__cat ? (
                    <tr key={item.key} onClick={() => setCerrados((c) => ({ ...c, [item.key]: !c[item.key] }))} title={cerrados[item.key] ? "Ver los ítems" : "Ocultar los ítems"} style={{ background: (colorClase[item.__cat] || "#64748b") + "1f", cursor: "pointer" }}>
                      <td colSpan={7} style={{ padding: "11px 14px", borderLeft: `4px solid ${colorClase[item.__cat] || "#64748b"}`, borderTop: `1px solid ${T.border}`, borderBottom: `1px solid ${T.border}` }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: T.txt }}>
                            <span style={{ color: T.txt3, marginRight: 6, display: "inline-block", width: 10 }}>{cerrados[item.key] ? "▸" : "▾"}</span>{item.__cat} <span style={{ color: T.txt3, fontWeight: 500 }}>· {item.__n}</span>
                          </span>
                          <span style={{ fontSize: 13, fontWeight: 700, color: T.txt, fontFamily: "monospace" }}>
                            {fm(item.__subMes)} <span style={{ color: T.txt3, fontWeight: 500 }}>este mes · prom. {fm(item.__sub)}</span>
                            <span style={{ color: T.txt3, fontWeight: 500, marginLeft: 6 }}>{fmtPctEs(item.__pct, 0)}</span>
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
              <tr key={item.key} style={{ borderBottom: `1px solid ${T.border}`, background: "transparent" }}>
                <td style={{ padding: "10px 14px" }}>
                  <div style={{fontWeight: 600, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap"}}>
                    {warningsByItemKey.has(item.key) && (() => {
                      const ws = warningsByItemKey.get(item.key);
                      const hasError = ws.some(w => w.severity === "error");
                      return (
                        <span
                          onClick={() => openEdit(item)}
                          title={ws.map(w => "• " + (w.message || w.accionSugerida)).join("\n")}
                          style={{ fontSize: 13, cursor: "pointer", color: hasError ? "#ff5000" : "#f59e0b", flexShrink: 0 }}
                        ></span>
                      );
                    })()}
                    <span>{item.c || "—"}</span>
                    {Array.isArray(item.partes) && item.partes.length > 0 && <span title={item.partes.map((x) => `${x.nota}: ${fm(x.monto * fxG(item))}`).join(" · ")} style={{ fontSize: 11, color: T.txt3 }}>· {item.partes.map((x) => x.nota).join(", ")}</span>}
                    {(() => {
                      const ex = (item.extras || []).filter((x) => Number(x.año) === añoActual);
                      if (!ex.length) return null;
                      const tot = ex.reduce((t, x) => t + extraEnPesos(x, item, trm), 0);
                      return (
                        <button type="button" onClick={() => setExtraDe({ cat: item.cat, idx: item.idx })}
                          title={ex.map((x) => `${x.nota || "Extra"}: ${fm(extraEnPesos(x, item, trm))}`).join(" · ")}
                          style={{ background: "rgba(245,158,11,0.12)", color: "#f59e0b", border: "none", cursor: "pointer", fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 999, whiteSpace: "nowrap" }}>
                          Extras {añoActual}: {fm(tot)}
                        </button>
                      );
                    })()}
                    {/* Badge de vigencia/frecuencia (18-jul-2026): visible cuando NO es mensual todo el año */}
                    {(() => {
                      const badge = labelVigenciaBadge(item);
                      if (!badge) return null;
                      return (
                        <span
                          title={badge.sub ? `${badge.label} — ${badge.sub}` : badge.label}
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: 10,
                            background: badge.color + "20",
                            color: badge.color,
                            letterSpacing: 0.3,
                            display: "inline-flex",
                            alignItems: "center",
                            flexWrap: "wrap", // 1-ene-2027: en el celular, «termina en junio de 2027» baja a una segunda línea en vez de partir el rango
                            gap: 3,
                          }}
                        >
                          <span style={{ whiteSpace: "nowrap" }}>{badge.label}</span>
                          {badge.sub && <span style={{ opacity: 0.7, fontWeight: 500 }}>· {badge.sub}</span>}
                        </span>
                      );
                    })()}
                    {item.prepago && Number(item.prepago.año) === añoActual && (
                      <span title={`Pagaste ${fm(Number(item.prepago.monto) * fxG(item))} en ${_MESES_L[Number(item.prepago.mes) - 1]}`} style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 10, background: "rgba(0,200,5,0.15)", color: "#00c805" }}>
                        {Number(item.prepago.hastaMes) > Number(item.prepago.mes) ? `Pagado hasta ${_MESES_L[Number(item.prepago.hastaMes) - 1]}` : `Abono en ${_MESES_L[Number(item.prepago.mes) - 1]}`}
                      </span>
                    )}
                    {/* Fase 2 flujo anual: chip "Pagado" solo aparece si frecuencia != mensual */}
                    {getFrecuencia(item) !== "mensual" && getFrecuencia(item) !== "variable" && (
                      <span
                        onClick={(e) => { e.stopPropagation(); togglePagoItem(item); }}
                        title={estaPagadoEnAño(item, añoActual) ? `Ya pagado en ${añoActual} — click para desmarcar` : `Aún no pagado en ${añoActual} — click para marcar como pagado`}
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: "pointer",
                          padding: "2px 8px",
                          borderRadius: 10,
                          background: estaPagadoEnAño(item, añoActual) ? "rgba(0,200,5,0.15)" : "rgba(245,158,11,0.15)",
                          color: estaPagadoEnAño(item, añoActual) ? "#00c805" : "#f59e0b",
                          letterSpacing: 0.3,
                          userSelect: "none",
                        }}
                      >
                        {/* 14-nov-2026 (Santiago: "¿por qué sale pendiente si ya fue pagado?"). «Pendiente»
                            no decía nada: si el mes ya pasó se pregunta; si no ha llegado, se dice cuándo sale. */}
                        {/* 1-ene-2027: si su fecha de fin es antes del mes en que se paga, este año ya no sale. */}
                        {estaPagadoEnAño(item, añoActual)
                          ? `Pagado ${añoActual}`
                          : yaNoEsteAño(item) ? "Este año ya no sale"
                          : (getFrecuencia(item) === "anual" && Number(item.mesPago || 1) < _mesHoy)
                            ? "¿Ya lo pagaste? Toca para marcarlo"
                            : getFrecuencia(item) === "anual"
                              ? `Sale en ${_MESES_L[Number(item.mesPago || 1) - 1]}`
                              : `Pendiente ${añoActual}`}
                      </span>
                    )}
                  </div>
                  {(()=>{
                    if(!item.owner || item.owner==="") return null;
                    if(item.owner==="na") return <div style={{fontSize:11,color:"var(--fp-txt3)",marginTop:2}}>N/A</div>;
                    if(item.owner==="own_1") return <div style={{fontSize:11,color:"var(--fp-txt3)",marginTop:2}}>Personal</div>;
                    const ow=(owners||[]).find(o=>o.id===item.owner);
                    return ow ? <div style={{fontSize:11,color:"var(--fp-txt3)",marginTop:2}}>{ow.type==="juridica"?"":""} {ow.name}</div> : null;
                  })()}
                </td>
                <td style={{ padding: "10px 14px" }}>
                  <span style={{ background: T.redDim, color: T.red, fontSize: 12, fontWeight: 600, padding: "2px 10px", borderRadius: 999 }}>{item.cat}</span>
                </td>
                <td style={{ padding: "10px 14px", fontSize: 11 }}>
                  {(()=>{
                    if(!item.owner || item.owner==="" || item.owner==="na") return <span style={{color:"var(--fp-txt3)"}}>—</span>;
                    // Commit 17 Tarea 3: jurídica también usa reglaItem para coherencia
                    // total. La migración silenciosa interna deriva fiscalCode si falta.
                    // 14-dic-2026 (ontología): en sociedades, la misma regla de la calculadora. Lo que no es de un activo con renta
                    // ni típico de la operación no se resta hasta confirmarlo: se dice aquí, en vez de mostrarlo como deducible.
                    const ow = (owners || []).find((o) => o.id === item.owner);
                    if (ow && ow.type === "juridica" && item.fiscalCode !== NO_DED) {
                      const resp = (user?.estimadoRenta || {})[ow.id] || {};
                      const d = deducibleDe(item, item.cat, { r: redForm(), titular: ow, legacy: { generalesOn: resp.generalesOn, noDeducibles: resp.gastosNoDeducibles } });
                      if (d.deducible === false) return <span data-testid="gasto-por-confirmar" style={{ color: "#f59e0b", fontWeight: 600 }} title={d.porque}>Por confirmar</span>;
                    }
                    const r = reglaItem(item, owners);
                    if (!r) return <span style={{color:"var(--fp-txt3)"}}>—</span>;
                    return <span style={{color: r.color, fontWeight: 600}} title={r.help}>{r.txt}</span>;
                  })()}
                </td>
                <td style={{ padding: "10px 14px" }}>
                  {item.soloExtras
                    ? <span style={{ background: "rgba(var(--fp-ink),0.06)", color: T.txt2, fontSize: 12, fontWeight: 600, padding: "2px 10px", borderRadius: 999 }}>único</span>
                    : <span style={{ background: (item.t === "f" ? T.blue : T.orange) + "15", color: item.t === "f" ? T.blue : T.orange, fontSize: 12, fontWeight: 600, padding: "2px 10px", borderRadius: 999 }}>{item.t === "f" ? "fijo" : "variable"}</span>}
                </td>
                {(() => {
                  // Este mes: lo que de verdad sale en el mes en curso (vigencia, variables,
                  // pagos anuales). Si no sale nada este mes, se dice en vez de poner $0.
                  const exMes = extrasMes(item, _mesHoy) / fxG(item); // en la moneda del gasto, para comparar con prom
                  const hoy = montoDelMes(item, _añoHoy, _mesHoy) + exMes, prom = promLista(item);
                  const distinto = false; // el % vs promedio no aporta en un gasto anual y confundía
                  const fq = getFrecuencia(item), mp = Number(item.mesPago) || 1;
                  const cuando = yaNoEsteAño(item) ? "este año ya no sale"
                    : fq === "anual" ? (mp < _mesHoy ? `salió en ${_MESES_L[mp - 1]}` : `sale en ${_MESES_L[mp - 1]}`)
                    : item.prepago && Number(item.prepago.año) === _añoHoy ? "pagado por adelantado"
                    : item.soloExtras ? (() => { const ms = []; for (let k = 1; k <= 12; k++) if (extrasMes(item, k) > 0) ms.push(k); const fut = ms.find((k) => k > _mesHoy); return fut ? `sale en ${_MESES_L[fut - 1]}` : ms.length ? `salió en ${_MESES_L[ms[ms.length - 1] - 1]}` : "no sale este año"; })()
                    : "no sale este mes";
                  return (
                    <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "monospace" }}>
                      {hoy > 0
                        ? <div style={{ fontWeight: 700, color: T.txt }}>{fm(hoy * fxG(item))}{exMes > 0 && <div style={{ fontSize: 11, color: T.txt3, fontWeight: 500 }}>pago único</div>}</div>
                        : <div style={{ fontFamily: "inherit" }}>
                            {fq === "anual" && <div style={{ fontWeight: 600, color: T.txt2, fontFamily: "monospace" }}>{fm(totalAnualItem(item) * fxG(item))}</div>}
                            <div style={{ fontSize: 12, color: T.txt3 }}>{cuando}</div>
                          </div>}
                      {distinto && hoy > 0 && <div style={{ fontSize: 11, fontWeight: 500, marginTop: 2, whiteSpace: "nowrap", color: hoy < prom ? T.green : T.orange }}>{hoy < prom ? "▼" : "▲"} {fmtPctEs(Math.abs(hoy - prom) / prom * 100, 0)} vs. promedio</div>}
                    </td>
                  );
                })()}
                <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "monospace" }}>
                  {item.soloExtras
                    ? <div style={{ fontWeight: 600, color: T.txt }}>{fm(extrasAño(item))}<div style={{ fontSize: 11, color: T.txt3, fontWeight: 500 }}>{(() => { const ms = []; for (let k = 1; k <= 12; k++) if (extrasMes(item, k) > 0) ms.push(k); return ms.length === 1 ? `una vez, en ${_MESES_L[ms[0] - 1]}` : `en ${ms.length} meses · no se repite`; })()}</div></div>
                    : <div style={{ fontWeight: 600, color: T.txt }}>{fm(promLista(item) * fxG(item))}<span style={{ fontSize: 11, color: T.txt3, fontWeight: 500 }}>/mes</span></div>}
                  {!item.soloExtras && extrasAño(item) > 0 && <div style={{ fontSize: 11, color: T.txt3, fontWeight: 500, marginTop: 2 }}>+ {fm(extrasAño(item))} pago único este año</div>}
                  {/* Subtítulo con total anual solo si NO es mensual todo el año */}
                  {(() => {
                    const badge = labelVigenciaBadge(item);
                    if (!badge || badge.soloFin) return null; // mensual todo año: no hace falta
                    const total = totalAnualItem(item);
                    return (
                      <div style={{ fontSize: 11, color: T.txt3, fontWeight: 500, marginTop: 2 }}>
                        {fm(total * fxG(item))}/año
                      </div>
                    );
                  })()}
                </td>
                <td style={{ padding: "10px 14px" }}>
                  {item.financiadoPor ? <span title="Lo pagas con un crédito: cuenta la cuota de la deuda, no este gasto" style={{ fontSize: 11, color: T.txt3, whiteSpace: "nowrap" }}>Lo paga {((user?.deu || []).find((d) => d && d.id === item.financiadoPor) || {}).n || "un crédito"}</span> : <button onClick={() => { if (!guardEdit(role)) return; const upd = {...gastos}; upd[item.cat] = upd[item.cat].map((g,i) => i===item.idx ? {...g, sim: !(item.sim!==false)} : g); onUpdate(upd); }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 14, padding: "2px 6px" }} title={item.sim===false?"Mostrar":"Ocultar"}><Interruptor on={item.sim!==false} /></button>}
                  <MenuFila extra={item.soloExtras ? [] : [{ label: "Ya lo pagué todo el año", icono: "pagado", onClick: () => { if (!guardEdit(role)) return; abrirPagadoAño(item); } }]} /* 14-nov-2026 (Santiago: "el registro de extra aquí no es, quitarlo"): el pago único va por "+ Agregar". */ onEditar={() => openEdit(item)} onEliminar={() => { if (!guardEdit(role)) return; const g = { ...gas }; g[item.cat] = g[item.cat].filter((_, i) => i !== item.idx); if (g[item.cat].length === 0) delete g[item.cat]; onUpdate(g); }} />
                </td>
              </tr>
              )
            ))}
          </tbody>
        </table></div>
        {/* 26-jul-2026 — Límite del plan gratuito (10 por sección). Los
            bloqueados siguen contando en todos los totales: se quita el acceso
            al detalle, no se falsea el número. Ver src/lib/limitePlan.js. */}
        {(() => {
          const b = separarPorLimite(allItems, plan).bloqueados;
          if (!b.length) return null;
          return <BloqueadosPorPlan cantidad={b.length} monto={b.reduce((s,g)=>s+promedioMesActivo(g),0)}
            fmt={fm} T={T} onUpgrade={onUpgrade} que="gastos" />;
        })()}
      </div>

      {/* Form Modal */}
      {showForm && (
        <div onClick={() => setShowForm(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12, width: "100%", maxWidth: 520, maxHeight: "90vh", overflowY: "auto", padding: 32 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{editKey ? "Editar Gasto" : "Agregar Gasto"}</h3>
              <button onClick={() => setShowForm(false)} style={{ background: "none", border: "none", color: T.txt3, cursor: "pointer", fontSize: 18 }}>✕</button>
            </div>

            {/* Mostrar selector cuando NO hay template elegido — aplica tanto
                a items nuevos como a edición (click en "Cambiar" tipo). */}
            {!templateElegido ? (
              <TemplateSelector
                tipo="gasto"
                tokens={T}
                onSelect={(tpl) => {
                  // 14-nov-2026: «Un solo pago» abre el formulario de pago único.
                  if (tpl.id === "unico") { setShowForm(false); setTemplateElegido(null); setExtraDe("nuevo"); return; }
                  // UX FIX crítico (18-jul-2026 noche): al cambiar template,
                  // NO perder datos que el user ya llenó. Mismo patrón que Ingresos.
                  setForm(p => {
                    // 14-nov-2026: fijo/variable ya no se pregunta; sale del tipo de pago.
                    const nuevoForm = { ...p, ...tpl.preset, t: tpl.id === "variable-mensual" ? "v" : "f" };

                    // Caso especial 1: cambiar A "variable-mensual"
                    if (tpl.id === "variable-mensual") {
                      const montoActual = Number(p.m) || 0;
                      if (montoActual > 0) {
                        nuevoForm.montosMensuales = new Array(12).fill(montoActual);
                      }
                    }

                    // Caso especial 2: salir DE "variable-mensual" a otro tipo
                    if (p.frecuencia === "variable" && tpl.id !== "variable-mensual") {
                      const montos = Array.isArray(p.montosMensuales) ? p.montosMensuales : [];
                      const cargados = montos.filter(m => Number(m) > 0);
                      if (cargados.length > 0) {
                        const promedio = cargados.reduce((s, m) => s + Number(m), 0) / cargados.length;
                        nuevoForm.m = String(Math.round(promedio));
                      }
                    }

                    return nuevoForm;
                  });
                  // 9-dic-2026: «Sé cuánto vale en el año» parte del total de lo que ya estaba escrito.
                  if (tpl.id === "por-ano") setForm((p) => ({ ...p, ...patchDeGuiado(p.guiado || { total: totalAnualDe(p), modo: "unaVez", mes: Number(p.mesPago) || 1 }) }));
                  else setForm((p) => ({ ...p, guiado: undefined }));
                  setModoIngreso(tpl.modoIngresoDefault || "porPago");
                  setTemplateElegido(tpl);
                }}
                onCancel={() => setShowForm(false)}
              />
            ) : (
              <>
                {/* Badge del template + link cambiar */}
                {templateElegido && templateElegido.id !== "avanzado" && (
                  <div style={{ background: T.bg3, borderRadius: 10, padding: "10px 14px", marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <span style={{ fontSize: 20 }}>{templateElegido.emoji}</span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 11, color: T.txt3, letterSpacing: 0.5, fontWeight: 700 }}>Tipo elegido</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: T.txt, marginTop: 1 }}>{templateElegido.titulo("gasto")}</div>
                      </div>
                    </div>
                    <button type="button"
                      onClick={() => { setTemplateElegido(null); }}
                      style={{ background: "transparent", border: `1px solid ${T.border}`, borderRadius: 8, padding: "5px 12px", color: T.txt3, fontSize: 12, cursor: "pointer", whiteSpace: "nowrap" }}>
                      Cambiar
                    </button>
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {/* Photo scan option — Básico+ */}
              {plan==="free" ? (
                <div style={{background:"rgba(245,158,11,0.06)",border:"1px dashed rgba(245,158,11,0.3)",borderRadius:10,padding:"12px 14px",marginBottom:12,textAlign:"center",cursor:"pointer"}} onClick={()=>onUpgrade&&onUpgrade()}>
                  <div style={{fontSize:12,fontWeight:600,color:"#f59e0b"}}>Lectura de facturas con IA</div>
                  <div style={{fontSize:11,color:"var(--fp-txt3)",marginTop:2}}>Disponible desde el plan Básico · click para ver planes</div>
                </div>
              ) : (
                <div style={{background:"rgba(59,130,246,0.06)",border:"1px dashed rgba(59,130,246,0.3)",borderRadius:10,padding:"12px 14px",marginBottom:12,textAlign:"center",cursor:"pointer"}} onClick={()=>{if(!scanning)scanImage()}}>
                  {scanning ? <div style={{fontSize:12,color:"#3b82f6"}}>Leyendo factura...</div> : <>
                    <div style={{fontSize:12,fontWeight:600,color:"#3b82f6"}}>¿Tienes la factura o recibo?</div>
                    <div style={{fontSize:11,color:"var(--fp-txt3)",marginTop:2}}>Sube una foto o PDF y los campos se llenan automáticamente</div>
                  </>}
                </div>
              )}
              <In l="Categoría" value={form.cat} onChange={elegirCategoria} options={[{v:"",l:"Elige una categoría…"},{v:"Aporte tributario",l:"Aporte tributario (PV, AFC, Salud prepagada)"},{v:"Nómina",l:"Nómina y empleados"},{v:"Honorarios",l:"Honorarios profesionales (contador, abogado)"},{v:"Vivienda",l:"Vivienda / Arriendo oficina"},{v:"Inmueble arrendado",l:"Costos de inmueble arrendado (admón, predial, mantenimiento)"},{v:"Servicios",l:"Servicios (luz, agua, internet, gas)"},{v:"Mantenimiento",l:"Mantenimiento y reparaciones"},{v:"Seguros",l:"Seguros y pólizas"},{v:"Transporte",l:"Transporte y combustible"},{v:"Arrendamiento",l:"Arrendamiento operativo (renting, leasing)"},{v:"Impuesto",l:"Impuesto (predial, rodamiento, ICA, otros)"},{v:"Representación",l:"Gastos de representación"},{v:"Tecnología",l:"Tecnología y software"},{v:"Depreciación",l:"Depreciación (Art. 128-141 ET, solo jurídica)"},{v:"Alimentación",l:"Alimentación y mercado"},{v:"Educación",l:"Educación y capacitación"},{v:"Salud",l:"Salud / Medicina prepagada"},{v:"Seguridad Social",l:"Seguridad social (pensión, EPS, ARL) — se deduce automáticamente"},{v:"Entretenimiento",l:"Entretenimiento y ocio"},{v:"Viajes",l:"Viajes y vacaciones"},{v:"Vestimenta",l:"Vestimenta"},{v:"Mascotas",l:"Mascotas"},{v:"Deporte",l:"Deporte y bienestar"},{v:"Personal",l:"Gastos personales"},{v:"Ahorro",l:"Ahorro e inversión"},{v:"Otro",l:"Otro"}]} />
              {/* 6-dic-2026: la lista no tenía «sin elegir»: mostraba «Aporte tributario» (la primera) como si estuviera elegida, aunque no lo estaba. Ahora dice «Elige una categoría…» y, si el concepto suena a predial, administración, mantenimiento o seguro, la sugiere con un botón (no la pone sola). */}
              {!form.cat && categoriaSugeridaGasto(form.c) && (
                <div style={{ marginTop: -6, marginBottom: 10, fontSize: 12, color: T.txt3 }}>
                  ¿Es de la categoría «{categoriaSugeridaGasto(form.c)}»?{" "}
                  <button type="button" onClick={() => elegirCategoria(categoriaSugeridaGasto(form.c))} style={{ background: "none", border: "none", padding: 0, color: "#00c805", cursor: "pointer", fontSize: 12, textDecoration: "underline" }}>Usarla</button>
                </div>
              )}
              {form.cat === "Nómina" && <NominaCampos nomina={form.nomina} onChange={(nomina) => setForm((p) => ({ ...p, nomina }))} año={getMesActual().año} T={T} />}
              <In l="Concepto" value={form.c} onChange={(v) => setForm((p) => ({ ...p, c: v }))} placeholder="Arriendo" />

              {/* Vínculo al activo (6-dic-2026, Luis: «que la app lleve de la mano»). Antes era un desplegable que solo aparecía si ya había activos,
                  sin sugerencia. Ahora la pregunta siempre está: sugiere el activo por el concepto (nunca lo conecta sola), deja marcar «No, es
                  independiente» y, sin activos, ofrece crearlos. Es opcional: el mercado o el colegio no pertenecen a ningún activo. */}
              <PreguntaActivo tipo="gasto" activos={user?.inv || []} activoId={form.activoId || ""} sinActivo={form.sinActivo === true}
                nombre={form.c} categoria={form.cat} T={T} onChange={(patch) => setForm((p) => {
                  // 14-dic-2026 (ontología, fase 2): el gasto toma el titular de su activo.
                  const a = patch.activoId ? (user?.inv || []).find((x) => x && x.id === patch.activoId) : null;
                  const ow = a && a.owner ? (owners || []).find((o) => o.id === a.owner) : null;
                  if (!ow || p.owner === ow.id) return { ...p, ...patch };
                  return { ...p, ...patch, owner: ow.id, fiscalCode: defaultFiscalCode(tipoTitular(ow.id), p.cat), causalOk: undefined, fiscalCodeAntes: undefined, dedTocado: false };
                })}
                onCrearActivo={onIrAPatrimonio ? () => onIrAPatrimonio() : undefined} />
              {(() => {
                // 14-dic-2026 (ontología, fase 2). ¿De quién es? —heredado del activo, o se escoge aquí (antes era «Propietario
                // fiscal», al final del formulario)— y, en sociedades, ¿se resta del impuesto?, con UNA sola regla
                // (reglasDeducible.js), la misma de la calculadora de Impuestos. La marca se guarda en el gasto.
                const r = redForm(), t = titularDe(form, r);
                const act = form.activoId ? (user?.inv || []).find((x) => x && x.id === form.activoId) : null;
                const esJ = !!t.titular && t.titular.type === "juridica";
                const porActivo = !!(t.heredado && t.titular && (form.owner || "") !== t.id); // al guardar toma el titular de su activo
                const anterior = porActivo && form.owner ? (owners || []).find((o) => o.id === form.owner) : null;
                const d = t.titular ? deducibleDeForm(form, r, t, (!editKey || porActivo) && !form.dedTocado) : null;
                const seg = (on) => ({ minHeight: 30, padding: "0 14px", borderRadius: 999, border: "none", background: on ? "var(--fp-txt)" : "transparent", color: on ? "var(--fp-bg, #000)" : "var(--fp-txt2)", fontWeight: 600, fontSize: 12, cursor: "pointer" });
                const marcar = (on) => setForm((p) => ({ ...p, ...marcarDeducible(p, p.cat, on), dedTocado: true }));
                return (
                  <div data-testid="gasto-red" style={{ gridColumn: "1/-1", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: 13, color: T.txt, flexWrap: "wrap" }}>
                      <span>¿De quién es?</span>
                      {t.heredado && t.titular && act
                        ? <span data-testid="gasto-titular" style={{ fontWeight: 700, textAlign: "right" }}>{t.titular.name}<span style={{ fontWeight: 400, color: T.txt3 }}> · por ser de {act.n || act.nombre}</span></span>
                        : <select data-testid="gasto-titular-sel" aria-label="¿De quién es?" value={form.owner || ""} onChange={(e) => elegirTitular(e.target.value)}
                            style={{ background: "var(--fp-raised)", border: "1px solid rgba(var(--fp-ink),0.08)", color: "var(--fp-txt)", padding: "8px 10px", borderRadius: 8, fontSize: 13, outline: "none", cursor: "pointer", maxWidth: "60%" }}>
                            {[{ v: "", l: "— Sin asignar (no calcula impuesto)" }, { v: "own_1", l: "Personal" }, { v: "na", l: "N/A — No aplica (exterior)" }, ...(owners || []).filter((o) => o.id !== "own_1").map((o) => ({ v: o.id, l: o.name }))].map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
                          </select>}
                    </div>
                    {anterior && <div style={{ fontSize: 12, color: "#f59e0b", lineHeight: 1.5 }}>Estaba a nombre de {anterior.name}. Al guardar queda a nombre de {t.titular?.name}, como su activo.</div>}
                    {esJ && d && <>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, fontSize: 13, color: T.txt }}>
                        <span>¿Se resta del impuesto de {t.titular.name}?</span>
                        <div role="group" aria-label="¿Deducible?" style={{ display: "flex", gap: 2, padding: 2, border: `1px solid ${T.border}`, borderRadius: 999 }}>
                          <button type="button" aria-pressed={d.deducible === true} onClick={() => marcar(true)} style={seg(d.deducible === true)}>Sí</button>
                          <button type="button" aria-pressed={d.deducible === false} onClick={() => marcar(false)} style={seg(d.deducible === false)}>No</button>
                        </div>
                      </div>
                      <div data-testid="gasto-red-porque" style={{ fontSize: 12, color: T.txt3, lineHeight: 1.5 }}>
                        {d.porque}{d.deducible === true ? " Cada peso baja 35 centavos de impuesto." : ""}
                      </div>
                    </>}
                  </div>);
              })()}
              {/* 9-dic-2026: ¿lo pagas con un crédito? Así no cuenta doble: cuenta la cuota de la deuda. */}
              {deudasParaFinanciar(user?.deu).length > 0 && (
                <div style={{ gridColumn: "1/-1", marginBottom: 4 }}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: T.txt2, display: "block", marginBottom: 6 }}>¿Lo pagas con un crédito?</label>
                  <select id="gas-financiado" value={form.financiadoPor || ""} onChange={(e) => setForm((p) => ({ ...p, financiadoPor: e.target.value }))}
                    style={{ width: "100%", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 12px", color: T.txt, fontSize: 13, outline: "none" }}>
                    <option value="">No, lo pago con mi plata</option>
                    {deudasParaFinanciar(user?.deu).map((d) => <option key={d.id} value={d.id}>Sí, con {d.n || d.nombre || "una deuda"}</option>)}
                  </select>
                  {form.financiadoPor ? <div style={{ fontSize: 12, color: T.txt3, marginTop: 6, lineHeight: 1.5 }}>Este gasto no se suma aparte: lo que sale de tu bolsillo es la cuota de la deuda. Así no se cuenta dos veces. Si la deuda se paga o se borra, el gasto vuelve a contar.</div> : null}
                </div>
              )}

            {/* 26-jul-2026 (Santiago): "que pueda ingresarlo en la moneda que
                tenga el valor". Gastos era el único de los cuatro módulos sin
                selector. Ayer se agregó la conversión en el motor pero no el
                campo, así que quedaba el mismo problema que tenía Deudas: el
                código listo y nadie podía usarlo.
                El valor se guarda en la moneda elegida; lo que se VE depende
                del selector global de la barra superior. */}
            {/* 14-nov-2026: la moneda pasó al lado del monto (ver abajo). */}

              {/* Commit 1.6: sub-selector para Aporte tributario (PV, AFC, Salud prepagada) */}
              {form.cat === "Aporte tributario" && (() => {
                const opts = fiscalSubOptions(null, "Aporte tributario");
                const currentFC = form.fiscalCode || "AP_TRIB_PV";
                return (
                  <div style={{gridColumn:"1/-1",background:"rgba(168,85,247,0.04)",border:"1px solid rgba(168,85,247,0.2)",borderRadius:10,padding:"14px 16px",marginTop:4}}>
                    <div style={{fontSize:12,fontWeight:700,color:"#a855f7",marginBottom:8}}>{opts.question}</div>
                    <select value={currentFC} onChange={(e) => setForm((p) => ({ ...p, fiscalCode: e.target.value }))}
                      style={{width:"100%",background:"var(--fp-raised)",border:"1px solid rgba(var(--fp-ink),0.06)",color:"var(--fp-txt)",padding:"10px 12px",borderRadius:8,fontSize:13,outline:"none",cursor:"pointer"}}>
                      {opts.options.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
                    </select>
                    <div style={{fontSize:11,color:"var(--fp-txt2)",marginTop:8,lineHeight:1.5}}>{opts.help}</div>
                    <div style={{fontSize:11,color:"var(--fp-txt3)",marginTop:6,lineHeight:1.5,fontStyle:"italic"}}>
                      Esta categoría sólo reduce impuestos si la asignas a un propietario fiscal de tipo <strong>persona natural</strong> con ingresos laborales.
                    </div>
                  </div>
                );
              })()}

              {/* Commit B2: sub-selector cuando categoría = "Seguros". Discrimina tipos
                  de seguro porque NO todos son deducibles (Art. 387 #2 ET salud y vida sí;
                  vehículo y hogar NO para persona natural). */}
              {form.cat === "Seguros" && (() => {
                const currentFC = form.fiscalCode || "SEG_GENERICO";
                const opts = [
                  { v: "SEG_SALUD", l: "Seguro de salud — deducible (Art. 387 #2)" },
                  { v: "SEG_VIDA", l: "Seguro de vida — deducible (Art. 387 #2)" },
                  { v: "GAS_INMUEBLE_SEGUROS", l: "Seguro del inmueble arrendado — deducible si tienes arriendos" },
                  { v: "SEG_VEHICULO", l: "Seguro de vehículo — NO deducible (persona natural)" },
                  { v: "SEG_HOGAR", l: "Seguro de hogar — NO deducible (persona natural)" },
                  { v: "SEG_GENERICO", l: "Otro / Sin clasificar — NO deducible por defecto" },
                ];
                const help = currentFC === "SEG_SALUD" || currentFC === "SEG_VIDA"
                  ? "Entra al tope de 16 UVT/mes (~$839K) compartido con medicina prepagada y gastos médicos."
                  : currentFC === "GAS_INMUEBLE_SEGUROS"
                  ? "Solo se deduce si el owner tiene ingresos por arriendo de inmueble. Cae al 100% sobre la renta no laboral."
                  : currentFC === "SEG_VEHICULO" || currentFC === "SEG_HOGAR"
                  ? "Para persona natural NO es deducible. Sólo en jurídica con causalidad probada (Art. 107 ET)."
                  : "Default conservador. Si tienes un seguro deducible, especifica el tipo correcto.";
                return (
                  <div style={{gridColumn:"1/-1",background:"rgba(0,200,5,0.04)",border:"1px solid rgba(0,200,5,0.2)",borderRadius:10,padding:"14px 16px",marginTop:4}}>
                    <div style={{fontSize:12,fontWeight:700,color:"#00c805",marginBottom:8}}>¿Qué tipo de seguro es?</div>
                    <select value={currentFC} onChange={(e) => setForm((p) => ({ ...p, fiscalCode: e.target.value }))}
                      style={{width:"100%",background:"var(--fp-raised)",border:"1px solid rgba(var(--fp-ink),0.06)",color:"var(--fp-txt)",padding:"10px 12px",borderRadius:8,fontSize:13,outline:"none",cursor:"pointer"}}>
                      {opts.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
                    </select>
                    <div style={{fontSize:11,color:"var(--fp-txt2)",marginTop:8,lineHeight:1.5}}>{help}</div>
                  </div>
                );
              })()}

              {/* Toggle modo: valor fijo vs capital × tasa (no aplica a «Sé cuánto vale en el año») */}
              {!mostrarCampo("guiado") && <div style={{ gridColumn: "1/-1", background: T.bg3, borderRadius: 10, padding: "8px", display: "flex", gap: 6, marginTop: 4, marginBottom: 4 }}>
                <button type="button" onClick={() => setForm(p => ({ ...p, montoModo: "fijo" }))}
                  style={{ flex: 1, padding: "8px 10px", borderRadius: 8, border: form.montoModo !== "tasa" ? "1.5px solid #00c805" : "1px solid rgba(var(--fp-ink),0.06)", background: form.montoModo !== "tasa" ? "rgba(0,200,5,0.08)" : "transparent", color: form.montoModo !== "tasa" ? "#00c805" : T.txt3, fontSize: 12, fontWeight: form.montoModo !== "tasa" ? 700 : 500, cursor: "pointer" }}>
                  Valor fijo
                </button>
                <button type="button" onClick={() => setForm(p => ({ ...p, montoModo: "tasa" }))}
                  style={{ flex: 1, padding: "8px 10px", borderRadius: 8, border: form.montoModo === "tasa" ? "1.5px solid #3b82f6" : "1px solid rgba(var(--fp-ink),0.06)", background: form.montoModo === "tasa" ? "rgba(59,130,246,0.08)" : "transparent", color: form.montoModo === "tasa" ? "#3b82f6" : T.txt3, fontSize: 12, fontWeight: form.montoModo === "tasa" ? 700 : 500, cursor: "pointer" }}>
                  Capital × tasa
                </button>
              </div>}

              {form.montoModo !== "tasa" ? (
                <>
                  {mostrarCampo("guiado") && <PagoGuiado form={form} setForm={setForm} T={T} />}
                  {/* Fase Variable (18-jul-2026 noche): tabla mensual */}
                  {mostrarCampo("tablaMensual") && (
                    <div style={{gridColumn:"1/-1"}}>
                      <TablaMensual
                        values={form.montosMensuales}
                        onChange={(nuevoArray) => setForm(p => ({ ...p, montosMensuales: nuevoArray, frecuencia: "variable" }))}
                        tokens={T}
                        desdeMes={Number(form.desdeMes) || 1}
                        hastaMes={Number(form.hastaMes) || 12}
                      />
                    </div>
                  )}

                  {/* UX iter 2 (18-jul-2026 tarde): toggle simple "El monto es"
                      para templates mensuales. Reformulación clara del modoIngreso:
                      "Mensual" = lo que sale cada mes / "Total del año" = suma anual. */}
                  {mostrarCampo("modoIngresoSimple") && (
                    <div style={{gridColumn:"1/-1", marginBottom: 4}}>
                      <label style={{ fontSize: 12, fontWeight: 600, color: T.txt3, letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
                        ¿El monto que vas a poner es...?
                      </label>
                      <div style={{ background: T.bg3, borderRadius: 10, padding: 5, display: "flex", gap: 5 }}>
                        <button type="button"
                          onClick={() => {
                            if (modoIngreso === "anual") {
                              const activos = (form.hastaMes || 12) - (form.desdeMes || 1) + 1;
                              const nuevoM = Math.round((+form.m || 0) / activos);
                              setForm(p => ({ ...p, m: String(nuevoM) }));
                            }
                            setModoIngreso("porPago");
                          }}
                          style={{ flex: 1, padding: "10px 12px", borderRadius: 6, border: modoIngreso === "porPago" ? "1.5px solid #00c805" : "1px solid rgba(var(--fp-ink),0.06)", background: modoIngreso === "porPago" ? "rgba(0,200,5,0.08)" : "transparent", color: modoIngreso === "porPago" ? "#00c805" : T.txt3, fontSize: 12, fontWeight: modoIngreso === "porPago" ? 700 : 500, cursor: "pointer", lineHeight: 1.3 }}>
                          Mensual<br/>
                          <span style={{fontSize:11,opacity:0.7,fontWeight:500}}>Lo que sale cada mes</span>
                        </button>
                        <button type="button"
                          onClick={() => {
                            if (modoIngreso === "porPago") {
                              const activos = (form.hastaMes || 12) - (form.desdeMes || 1) + 1;
                              const nuevoM = Math.round((+form.m || 0) * activos);
                              setForm(p => ({ ...p, m: String(nuevoM) }));
                            }
                            setModoIngreso("anual");
                          }}
                          style={{ flex: 1, padding: "10px 12px", borderRadius: 6, border: modoIngreso === "anual" ? "1.5px solid #00c805" : "1px solid rgba(var(--fp-ink),0.06)", background: modoIngreso === "anual" ? "rgba(0,200,5,0.08)" : "transparent", color: modoIngreso === "anual" ? "#00c805" : T.txt3, fontSize: 12, fontWeight: modoIngreso === "anual" ? 700 : 500, cursor: "pointer", lineHeight: 1.3 }}>
                          Total del año<br/>
                          <span style={{fontSize:11,opacity:0.7,fontWeight:500}}>La suma anual</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Toggle avanzado (por pago vs anual) — solo para frecuencia distinta a mensual */}
                  {mostrarCampo("modoIngreso") && form.frecuencia !== "mensual" && (
                    <div style={{gridColumn:"1/-1", marginBottom: 4}}>
                      <label style={{ fontSize: 12, fontWeight: 600, color: T.txt3, letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
                        ¿Cómo conoces el monto?
                      </label>
                      <div style={{ background: T.bg3, borderRadius: 10, padding: 5, display: "flex", gap: 5 }}>
                        <button type="button"
                          onClick={() => {
                            // Si viene de 'anual', convertir el monto mostrado a por-pago
                            if (modoIngreso === "anual") {
                              const factor = factorDeFrecuencia(form.frecuencia);
                              const nuevoM = Math.round((+form.m || 0) / factor);
                              setForm(p => ({ ...p, m: String(nuevoM) }));
                            }
                            setModoIngreso("porPago");
                          }}
                          style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: modoIngreso === "porPago" ? "1.5px solid #00c805" : "1px solid rgba(var(--fp-ink),0.06)", background: modoIngreso === "porPago" ? "rgba(0,200,5,0.08)" : "transparent", color: modoIngreso === "porPago" ? "#00c805" : T.txt3, fontSize: 12, fontWeight: modoIngreso === "porPago" ? 700 : 500, cursor: "pointer", lineHeight: 1.3 }}>
                          Por pago<br/>
                          <span style={{fontSize:11,opacity:0.7,fontWeight:500}}>(lo que sale cada vez)</span>
                        </button>
                        <button type="button"
                          onClick={() => {
                            // Si viene de 'porPago', convertir el monto mostrado a anual
                            if (modoIngreso === "porPago") {
                              const factor = factorDeFrecuencia(form.frecuencia);
                              const nuevoM = Math.round((+form.m || 0) * factor);
                              setForm(p => ({ ...p, m: String(nuevoM) }));
                            }
                            setModoIngreso("anual");
                          }}
                          style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: modoIngreso === "anual" ? "1.5px solid #00c805" : "1px solid rgba(var(--fp-ink),0.06)", background: modoIngreso === "anual" ? "rgba(0,200,5,0.08)" : "transparent", color: modoIngreso === "anual" ? "#00c805" : T.txt3, fontSize: 12, fontWeight: modoIngreso === "anual" ? 700 : 500, cursor: "pointer", lineHeight: 1.3 }}>
                          Total anual<br/>
                          <span style={{fontSize:11,opacity:0.7,fontWeight:500}}>(gasto del año)</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Ocultar input MONTO cuando el template es variable (la tabla lo reemplaza) o la nómina lo calcula (29-dic-2026) */}
                  {!nominaOn && !mostrarCampo("tablaMensual") && !mostrarCampo("guiado") && (
                  <div style={{gridColumn:"1/-1"}}>
                    <In
                      l={(() => {
                        // Label del input MONTO simplificado (18-jul-2026 noche):
                        // El template + toggle ya explican el modo. Label solo dice "Monto".
                        const freq = form.frecuencia || "mensual";
                        const esAvanzado = templateElegido?.id === "avanzado";
                        if (esAvanzado && freq !== "mensual") {
                          if (modoIngreso === "anual") return "Total del año";
                          return labelMontoSegunFrecuencia(freq);
                        }
                        // 14-nov-2026: decir de qué es el valor, no solo "Monto".
                        return freq === "mensual" ? "Valor de cada mes" : labelMontoSegunFrecuencia(freq);
                      })() + ((form.moneda || "COP") === "USD" ? " (US$)" : " ($ pesos)")}
                      value={form.m}
                      onChange={(v) => setForm((p) => ({ ...p, m: v, partes: null }))}
                      type="number"
                      placeholder="0"
                    />
                    {/* 14-nov-2026 (Santiago: "pongo el valor de las vacaciones en dólares porque así las
                        pagué y al presionar el botón dólares cambia a otro valor menor"). El campo Moneda
                        estaba lejos del monto: escribía 8.200 pensando en dólares y se guardaba en pesos.
                        Ahora la moneda va pegada al monto, con la conversión y un aviso si el valor en
                        pesos es tan bajo que seguramente eran dólares. */}
                    {(() => {
                      const mon = form.moneda || "COP";
                      const v = Number(form.m) || 0;
                      const tasa = trmUsable(trm) ?? TRM_PROVISIONAL;
                      const seg = (on) => ({ padding: "6px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", border: "none",
                        background: on ? "#00c805" : "transparent", color: on ? "#000" : "var(--fp-txt2)" });
                      return (
                        <div style={{ marginTop: 8 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                            <span style={{ fontSize: 12, color: T.txt3 }}>¿En qué moneda escribiste el valor?</span>
                            <div style={{ display: "inline-flex", border: `1px solid ${T.border}`, borderRadius: 999, overflow: "hidden" }}>
                              <button type="button" style={seg(mon === "COP")} onClick={() => setForm((p) => ({ ...p, moneda: "COP" }))}>Pesos (COP)</button>
                              <button type="button" style={seg(mon === "USD")} onClick={() => setForm((p) => ({ ...p, moneda: "USD" }))}>Dólares (USD)</button>
                            </div>
                          </div>
                          {v > 0 && mon === "USD" && <div style={{ fontSize: 12, color: T.txt2, marginTop: 6 }}>US${Math.round(v).toLocaleString("es-CO")} = <strong style={{ color: T.txt }}>${Math.round(v * tasa).toLocaleString("es-CO")}</strong> con la TRM de ${Math.round(tasa).toLocaleString("es-CO")}. Se guarda en dólares y se ve en la moneda que elijas arriba.</div>}
                          {v > 0 && mon === "COP" && v < 100000 && (
                            <div style={{ fontSize: 12, color: T.orange, background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.25)", borderRadius: 8, padding: "8px 10px", marginTop: 6, lineHeight: 1.5 }}>
                              ${Math.round(v).toLocaleString("es-CO")} pesos es muy poco. ¿Lo escribiste en dólares?{" "}
                              <button type="button" onClick={() => setForm((p) => ({ ...p, moneda: "USD" }))} style={{ background: "none", border: "none", padding: 0, color: "#3b82f6", fontWeight: 700, cursor: "pointer", textDecoration: "underline", fontSize: 12 }}>Sí, son US${Math.round(v).toLocaleString("es-CO")}</button>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  )}
                  {/* Partes del presupuesto (tiquetes, hotel, viáticos…): opcional; el monto es la suma. */}
                  {!nominaOn && !mostrarCampo("tablaMensual") && !mostrarCampo("guiado") && form.montoModo !== "tasa" && (() => {
                    const partes = Array.isArray(form.partes) ? form.partes : null;
                    const sumar = (ps) => String(ps.reduce((t, x) => t + (Number(x.monto) || 0), 0) || "");
                    const setPartes = (ps) => setForm((p) => ({ ...p, partes: ps, m: ps ? sumar(ps) : p.m }));
                    const sugeridas = form.cat === "Viajes" ? ["Tiquetes", "Hotel", "Viáticos"] : ["Parte 1", "Parte 2"];
                    if (!partes) return (
                      <div style={{ gridColumn: "1/-1" }}>
                        <button type="button" onClick={() => setPartes(sugeridas.map((n, i) => ({ nota: n, monto: i === 0 && form.m ? String(form.m) : "" })))}
                          style={{ background: "transparent", border: `1px dashed ${T.border}`, color: T.txt2, borderRadius: 8, padding: "7px 12px", fontSize: 12, cursor: "pointer" }}>
                          {form.cat === "Viajes" ? "Separar en tiquetes, hotel y viáticos" : "Separar en partes"} · opcional
                        </button>
                      </div>
                    );
                    return (
                      <div style={{ gridColumn: "1/-1", minWidth: 0, border: `1px solid ${T.border}`, borderRadius: 10, padding: 10 }}>
                        <div style={{ fontSize: 12, color: T.txt3, marginBottom: 8 }}>Partes del valor. La que no aplique, déjala vacía.</div>
                        {partes.map((x, i) => (
                          <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr) auto", gap: 8, marginBottom: 6, alignItems: "center" }}>
                            <input value={x.nota} onChange={(e) => setPartes(partes.map((y, k) => (k === i ? { ...y, nota: e.target.value } : y)))}
                              style={{ width: "100%", minWidth: 0, boxSizing: "border-box", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 10px", color: T.txt, fontSize: 13 }} />
                            <input inputMode="decimal" placeholder="0" value={x.monto ? Number(x.monto).toLocaleString("es-CO") : ""} onChange={(e) => setPartes(partes.map((y, k) => (k === i ? { ...y, monto: e.target.value.replace(/[^0-9]/g, "") } : y)))}
                              style={{ width: "100%", minWidth: 0, boxSizing: "border-box", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 10px", color: T.txt, fontSize: 13, textAlign: "right" }} />
                            <button type="button" onClick={() => setPartes(partes.filter((_, k) => k !== i))} style={{ background: "none", border: "none", color: T.txt3, cursor: "pointer", fontSize: 12 }}>Quitar</button>
                          </div>
                        ))}
                        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
                          <button type="button" onClick={() => setPartes([...partes, { nota: "Otra", monto: "" }])} style={{ background: "none", border: "none", color: "#3b82f6", cursor: "pointer", fontSize: 12, padding: 0 }}>+ Otra parte</button>
                          <button type="button" onClick={() => setPartes(null)} style={{ background: "none", border: "none", color: T.txt3, cursor: "pointer", fontSize: 12, padding: 0, textDecoration: "underline" }}>Poner todo junto</button>
                          <span style={{ marginLeft: "auto", fontSize: 13, color: T.txt2 }}>Total: <strong style={{ color: T.txt }}>{(form.moneda === "USD" ? "US$" : "$") + (Number(form.m) || 0).toLocaleString("es-CO")}</strong></span>
                        </div>
                      </div>
                    );
                  })()}
                  {/* UX iter 3 (18-jul-2026 noche): FrecuenciaSelector muestra
                      solo lo que el template pide — cero redundancia. */}
                  {(mostrarCampo("frecuencia") || mostrarCampo("vigencia") || mostrarCampo("mesPago")) && (
                  <div style={{gridColumn:"1/-1"}}>
                    <FrecuenciaSelector
                      moneda={form.moneda || "COP"}
                      frecuencia={form.frecuencia}
                      mesPago={form.mesPago}
                      desdeMes={form.desdeMes}
                      hastaMes={form.hastaMes}
                      vigenciaModo={form.vigenciaModo}
                      onChange={(patch) => {
                        setForm(p => ({ ...p, ...patch }));
                      }}
                      monto={modoIngreso === "anual"
                        ? Math.round((+form.m || 0) / factorDeFrecuencia(form.frecuencia))
                        : form.m
                      }
                      montosMensuales={form.montosMensuales}
                      tokens={T}
                      mostrarChipsFrecuencia={mostrarCampo("frecuencia")}
                      mostrarSelectorMes={mostrarCampo("mesPago") || mostrarCampo("frecuencia")}
                      mostrarVigencia={mostrarCampo("vigencia")}
                    />
                  </div>
                  )}
                  <FechaInicio que="gasto" desdeAnio={form.desdeAnio} tokens={T} onChange={(patch) => setForm((p) => ({ ...p, ...patch }))} />
                  <FechaFin que="gasto" finAnio={form.finAnio} finMes={form.finMes} tokens={T} onChange={(patch) => setForm((p) => ({ ...p, ...patch }))} />
                </>
              ) : (
                <div style={{ gridColumn: "1/-1", background: "rgba(59,130,246,0.04)", border: "1px solid rgba(59,130,246,0.2)", borderRadius: 10, padding: "12px 14px" }}>
                  <div style={{ fontSize: 12, color: "#3b82f6", marginBottom: 8, fontWeight: 600 }}>Cálculo automático: capital × tasa = monto mensual</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                    <In l="Capital" value={form.capital} onChange={(v) => {
                      const cap = Number(v) || 0;
                      const tas = Number(form.tasa) || 0;
                      const tm = form.tasaModo || "mensual";
                      const mensual = tm === "anual" ? Math.round((cap * tas / 100) / 12) : Math.round(cap * tas / 100);
                      setForm(p => ({ ...p, capital: v, m: (cap > 0 && tas > 0) ? String(mensual) : p.m, freq: "mes" }));
                    }} type="number" placeholder="500000000" />
                    <In l="Tasa %" value={form.tasa} onChange={(v) => {
                      const tas = Number(v) || 0;
                      const cap = Number(form.capital) || 0;
                      const tm = form.tasaModo || "mensual";
                      const mensual = tm === "anual" ? Math.round((cap * tas / 100) / 12) : Math.round(cap * tas / 100);
                      setForm(p => ({ ...p, tasa: v, m: (cap > 0 && tas > 0) ? String(mensual) : p.m, freq: "mes" }));
                    }} type="number" placeholder="1" />
                  </div>
                  <In l="Periodicidad de la tasa" value={form.tasaModo} onChange={(v) => {
                    const cap = Number(form.capital) || 0;
                    const tas = Number(form.tasa) || 0;
                    const mensual = v === "anual" ? Math.round((cap * tas / 100) / 12) : Math.round(cap * tas / 100);
                    setForm(p => ({ ...p, tasaModo: v, m: (cap > 0 && tas > 0) ? String(mensual) : p.m, freq: "mes" }));
                  }} options={[{ v: "mensual", l: "Mensual (ej: 1% mensual)" }, { v: "anual", l: "Anual (ej: 12% anual)" }]} />
                  {Number(form.capital) > 0 && Number(form.tasa) > 0 && (
                    <div style={{ marginTop: 4, padding: "10px 12px", background: "rgba(0,200,5,0.08)", borderRadius: 8, fontSize: 13, fontWeight: 700, color: "#00c805" }}>
                      Monto calculado: {fm(form.tasaModo === "anual" ? (Number(form.capital) * Number(form.tasa) / 100) / 12 : Number(form.capital) * Number(form.tasa) / 100)} / mes
                    </div>
                  )}
                  {/* Commit E: warning si capital muy bajo (<$10K) */}
                  {Number(form.capital) > 0 && Number(form.capital) < 10_000 && (
                    <div style={{ marginTop: 8, padding: "10px 12px", background: "rgba(255,80,0,0.08)", border: "1px solid rgba(255,80,0,0.3)", borderRadius: 8, fontSize: 12, color: T.red, lineHeight: 1.5 }}>
                      El capital es muy bajo ({"$" + Math.round(Number(form.capital)).toLocaleString("es-CO")}). ¿Faltan ceros? Si el valor es correcto, ignora este aviso.
                    </div>
                  )}
                  {/* Commit E: validacion de tasa absurda */}
                  {(() => {
                    const tas = Number(form.tasa) || 0;
                    if (tas <= 0) return null;
                    const tm = form.tasaModo || "mensual";
                    const altoRojo = tm === "mensual" ? tas > 10 : tas > 100;
                    const altoNaranja = tm === "mensual" ? tas > 5 : tas > 50;
                    if (altoRojo) {
                      return (
                        <div style={{ marginTop: 8, padding: "10px 12px", background: "rgba(255,80,0,0.08)", border: "1px solid rgba(255,80,0,0.3)", borderRadius: 8, fontSize: 12, color: T.red, lineHeight: 1.5 }}>
                          Tasa muy alta: {fmtTasaEs(tas)} {tm}. {tm === "mensual" ? "10% mensual ya es ~214% anual." : "100% anual es excepcional."} ¿Querias decir {tm === "anual" ? "tasa mensual" : "tasa anual"}? Cambia la periodicidad arriba si es el caso.
                        </div>
                      );
                    }
                    if (altoNaranja) {
                      return (
                        <div style={{ marginTop: 8, padding: "10px 12px", background: "rgba(245,158,11,0.06)", border: "1px solid rgba(245,158,11,0.25)", borderRadius: 8, fontSize: 12, color: "#f59e0b", lineHeight: 1.5 }}>
                          Tasa alta: {fmtTasaEs(tas)} {tm}. Verifica que la periodicidad ({tm}) sea correcta.
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>
              )}
              {/* 14-nov-2026 — Abono o pago extraordinario (Santiago: "eso debe tener los
                  pagos mensuales y la casilla de abono o pago extraordinario"; "cada mes pago
                  3 MM y este mes pagué 25 MM, incluida la cuota o no"; "ahí mismo puede uno
                  marcar se pagó todo lo pendiente, y por tanto deja de cobrarse la cuota").
                  Vive en form.prepago = { año, mes, monto, incluyeMes, hastaMes } y lo aplica
                  montoDelMes (flowHelpers): solo cambia la caja de ese año. */}
              {templateElegido?.id !== "variable-mensual" && (() => {
                const año = new Date().getFullYear(), mesH = new Date().getMonth() + 1;
                const pp = form.prepago;
                const MES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
                const sel = { width: "100%", boxSizing: "border-box", minWidth: 0, background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 10px", color: T.txt, fontSize: 14 };
                const chipS = (on) => ({ padding: "7px 12px", borderRadius: 999, fontSize: 13, fontWeight: 600, cursor: "pointer", border: `1px solid ${on ? "#00c805" : T.border}`, background: on ? "rgba(0,200,5,0.12)" : "transparent", color: on ? T.txt : T.txt2 });
                const lblS = { fontSize: 12, fontWeight: 600, color: T.txt2, marginBottom: 6, display: "block" };
                const mensualFq = (form.frecuencia || "mensual") === "mensual";
                const cuota = mensualFq ? (Number(form.m) || 0) : 0;
                const hastaVig = Number(form.hastaMes) || 12;
                const moneda = (form.moneda || "COP") === "USD" ? "US$" : "$";
                const fmtM = (v) => moneda + Math.round(Number(v) || 0).toLocaleString("es-CO");
                // Lo que falta por pagar del año desde el mes del pago (incluido).
                const pendiente = (desde) => (mensualFq ? cuota * Math.max(0, hastaVig - desde + 1) : (Number(form.m) || 0));
                const activar = (on) => setForm((p) => (on ? { ...p, prepago: { año, mes: mesH, monto: "", incluyeMes: true, hastaMes: mesH } } : { ...p, prepago: null }));
                const upd = (patch) => setForm((p) => ({ ...p, prepago: { ...p.prepago, ...patch } }));
                const mes = Number(pp?.mes) || mesH, hasta = Math.max(mes, Number(pp?.hastaMes) || mes);
                const cubre = !pp ? "" : hasta <= mes ? "abono" : hasta >= hastaVig ? "todo" : "hasta";
                const elegirCubre = (c) => {
                  if (c === "abono") upd({ hastaMes: mes });
                  else if (c === "todo") upd({ hastaMes: 12, incluyeMes: true, monto: String(Math.round(pendiente(mes)) || "") });
                  else upd({ hastaMes: Math.min(12, mes + 1) });
                };
                const montoN = Number(pp?.monto) || 0;
                const saleMes = pp ? (pp.incluyeMes !== false ? montoN : montoN + cuota) : 0;
                return (
                  <div style={{ gridColumn: "1/-1", border: `1px solid ${T.border}`, borderRadius: 10, padding: "12px 14px" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, fontWeight: 600, color: T.txt, cursor: "pointer" }}>
                      <input type="checkbox" checked={!!pp} onChange={(e) => activar(e.target.checked)} style={{ width: 16, height: 16 }} />
                      Hice un abono o pago extraordinario
                    </label>
                    {!pp && <div style={{ fontSize: 12, color: T.txt3, marginTop: 4, marginLeft: 26 }}>Por ejemplo, pagaste más de la cuota, o pagaste de una vez lo que faltaba del año.</div>}
                    {pp && (
                      <div style={{ marginTop: 12, display: "grid", gap: 14 }}>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10 }}>
                          <div><span style={lblS}>¿Cuánto pagaste? ({moneda})</span>
                            <input inputMode="decimal" value={pp.monto ? Number(pp.monto).toLocaleString("es-CO") : ""} onChange={(e) => upd({ monto: e.target.value.replace(/[^0-9]/g, "") })} placeholder="0" style={{ ...sel, textAlign: "right", fontWeight: 600 }} /></div>
                          <div><span style={lblS}>¿En qué mes?</span>
                            <select value={mes} onChange={(e) => { const m2 = Number(e.target.value); upd({ mes: m2, hastaMes: cubre === "abono" ? m2 : Math.max(m2, hasta) }); }} style={sel}>{MES.map((n, i) => <option key={i} value={i + 1}>{n}{i + 1 === mesH ? " (este mes)" : ""}</option>)}</select></div>
                        </div>
                        {cuota > 0 && (
                          <div><span style={lblS}>¿Incluye la cuota de {MES[mes - 1]} ({fmtM(cuota)})?</span>
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                              <button type="button" style={chipS(pp.incluyeMes !== false)} onClick={() => upd({ incluyeMes: true })}>Sí, la incluye</button>
                              <button type="button" style={chipS(pp.incluyeMes === false)} onClick={() => upd({ incluyeMes: false })}>No, la pagué aparte</button>
                            </div></div>
                        )}
                        <div><span style={lblS}>¿Qué cubre ese pago?</span>
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            <button type="button" style={chipS(cubre === "abono")} onClick={() => elegirCubre("abono")}>Sigo pagando la cuota normal</button>
                            <button type="button" style={chipS(cubre === "todo")} onClick={() => elegirCubre("todo")}>Pagué todo lo pendiente del año</button>
                            <button type="button" style={chipS(cubre === "hasta")} onClick={() => elegirCubre("hasta")}>Cubre hasta otro mes</button>
                          </div>
                          {cubre === "hasta" && (
                            <select value={hasta} onChange={(e) => upd({ hastaMes: Number(e.target.value) })} style={{ ...sel, marginTop: 8 }}>
                              {MES.map((n, i) => i + 1 > mes && <option key={i} value={i + 1}>Hasta {n}</option>)}
                            </select>
                          )}
                          {cubre === "todo" && mensualFq && cuota > 0 && <div style={{ fontSize: 12, color: T.txt3, marginTop: 6 }}>Lo pendiente de {MES[mes - 1]} a {MES[hastaVig - 1]}: {fmtM(pendiente(mes))}. Puedes cambiar el valor si pagaste otro.</div>}
                        </div>
                        {montoN > 0 && (
                          <div style={{ background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", fontSize: 13, color: T.txt, lineHeight: 1.6 }}>
                            En {MES[mes - 1]} sale <strong>{fmtM(saleMes)}</strong>{cuota > 0 ? (pp.incluyeMes !== false ? " (ya incluye la cuota)" : ` (cuota ${fmtM(cuota)} + pago ${fmtM(montoN)})`) : ""}.{" "}
                            {hasta > mes ? <>{hasta === mes + 1 ? `En ${MES[mes]}` : `De ${MES[mes]} a ${MES[hasta - 1]}`} <strong>no se cobra la cuota</strong>.</> : <>Los meses siguientes sigues pagando la cuota normal.</>}
                            <div style={{ fontSize: 12, color: T.txt3, marginTop: 2 }}>En {año + 1} vuelve a lo normal. Tu promedio y tu nivel de libertad no cambian: el gasto sigue existiendo.</div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
              {/* 14-dic-2026: «Propietario fiscal» pasó arriba, junto al activo: «¿De quién es?». */}
              {/* 14-dic-2026: la pregunta de causalidad (Art. 107) de las sociedades vive arriba, junto al activo: «¿Se resta del impuesto…?». */}

              {/* Commit A Fase 2: toggle "gasto de actividad por honorarios" para naturales */}
              {(() => {
                const ow = (owners || []).find(o => o.id === form.owner);
                if (!ow || ow.type !== "natural") return null;
                // ¿El owner tiene ingresos por honorarios?
                const tieneHonorarios = (ingresos || []).some(i =>
                  i.owner === ow.id &&
                  (i.fiscalCode === "LAB_HONORARIOS_CON_EMPLEADOS" ||
                   i.fiscalCode === "LAB_HONORARIOS_SIN_EMPLEADOS" ||
                   i.fiscalCode === "NOL_HONORARIOS_INDEP")
                );
                if (!tieneHonorarios) return null;

                // Categorías que típicamente pueden ser de actividad por honorarios
                const catsApp = ["Vivienda", "Servicios", "Mantenimiento", "Transporte", "Representación",
                                 "Tecnología", "Educación", "Honorarios", "Nómina", "Arrendamiento",
                                 "Seguridad Social", "Otro"];
                if (!catsApp.includes(form.cat)) return null;

                const isHon = String(form.fiscalCode || "").startsWith("GAS_HON_");
                // Mapping de categoría → fiscalCode honorarios sugerido
                const sugeridoPorCat = {
                  "Seguridad Social": "GAS_HON_SEG_SOCIAL",
                  "Nómina": "GAS_HON_NOMINA_TERCEROS",
                  "Honorarios": "GAS_HON_NOMINA_TERCEROS",
                  "Vivienda": "GAS_HON_OFICINA",
                  "Arrendamiento": "GAS_HON_OFICINA",
                  "Servicios": "GAS_HON_SERVICIOS_OFICINA",
                  "Mantenimiento": "GAS_HON_OFICINA",
                  "Tecnología": "GAS_HON_INTERNET_TELEFONIA",
                  "Transporte": "GAS_HON_VEHICULO",
                  "Representación": "GAS_HON_REPRESENTACION",
                  "Educación": "GAS_HON_CAPACITACION",
                  "Otro": "GAS_HON_OTROS",
                };

                return (
                  <div style={{gridColumn:"1/-1",background:"rgba(59,130,246,0.04)",border:`1px solid ${isHon?"#3b82f6":"rgba(59,130,246,0.2)"}`,borderRadius:10,padding:"12px 14px",marginTop:4}}>
                    <label style={{display:"flex",alignItems:"center",gap:10,cursor:"pointer"}}>
                      <input
                        type="checkbox"
                        checked={isHon}
                        onChange={(e) => {
                          if (e.target.checked) {
                            const fc = sugeridoPorCat[form.cat] || "GAS_HON_OTROS";
                            setForm(p => ({ ...p, fiscalCode: fc }));
                          } else {
                            // volver al default según owner type + categoría
                            setForm(p => ({ ...p, fiscalCode: defaultFiscalCode("natural", p.cat), causalidad: "" }));
                          }
                        }}
                        style={{width:16,height:16,accentColor:"#3b82f6",cursor:"pointer"}}
                      />
                      <div style={{flex:1}}>
                        <div style={{fontSize:12,fontWeight:700,color:isHon?"#3b82f6":T.txt}}>
                          ¿Es gasto de tu actividad por honorarios? (Art. 107 ET)
                        </div>
                        <div style={{fontSize:11,color:T.txt3,marginTop:2,lineHeight:1.4}}>
                          Márcalo si este gasto cumple causalidad, necesidad y proporcionalidad con tu actividad independiente. Reduce la base gravable de tus honorarios antes de aplicar la cédula laboral.
                        </div>
                      </div>
                    </label>

                    {isHon && (
                      <div style={{marginTop:12,paddingTop:12,borderTop:"1px solid rgba(59,130,246,0.15)"}}>
                        <div style={{fontSize:12,fontWeight:700,color:"#3b82f6",marginBottom:6}}>Tipo de gasto deducible</div>
                        <select
                          value={form.fiscalCode}
                          onChange={(e) => setForm(p => ({ ...p, fiscalCode: e.target.value }))}
                          style={{width:"100%",background:"var(--fp-raised)",border:"1px solid rgba(var(--fp-ink),0.06)",color:"var(--fp-txt)",padding:"10px 12px",borderRadius:8,fontSize:13,outline:"none",cursor:"pointer"}}
                        >
                          <option value="GAS_HON_SEG_SOCIAL">Seguridad social independiente (100%, Art. 126-1)</option>
                          <option value="GAS_HON_NOMINA_TERCEROS">Nómina/honorarios a terceros (con retención)</option>
                          <option value="GAS_HON_OFICINA">Arriendo oficina/coworking</option>
                          <option value="GAS_HON_SERVICIOS_OFICINA">Servicios públicos del lugar de trabajo</option>
                          <option value="GAS_HON_INTERNET_TELEFONIA">Internet/telefonía profesional</option>
                          <option value="GAS_HON_MATERIALES">Materiales y suministros profesionales</option>
                          <option value="GAS_HON_VEHICULO">Vehículo (50% conservador, máx 1)</option>
                          <option value="GAS_HON_VIAJES">Viajes con propósito documentado</option>
                          <option value="GAS_HON_REPRESENTACION">Representación (tope 10% Art. 107-1)</option>
                          <option value="GAS_HON_CAPACITACION">Capacitación profesional</option>
                          <option value="GAS_HON_OTROS">Otros con causalidad documentada</option>
                        </select>

                        <div style={{marginTop:10}}>
                          <label style={{fontSize:12,fontWeight:700,color:"#3b82f6",display:"block",marginBottom:4}}>
                            Nota de causalidad (opcional pero recomendado)
                          </label>
                          <input
                            type="text"
                            value={form.causalidad || ""}
                            onChange={(e) => setForm(p => ({ ...p, causalidad: e.target.value }))}
                            placeholder="Ej: Internet de oficina usado para reuniones con clientes"
                            style={{width:"100%",background:"var(--fp-raised)",border:"1px solid rgba(var(--fp-ink),0.06)",color:"var(--fp-txt)",padding:"10px 12px",borderRadius:8,fontSize:12,outline:"none"}}
                          />
                          <div style={{fontSize:11,color:T.txt3,marginTop:4,lineHeight:1.4}}>
                            Si la DIAN cuestiona la deducción, esta nota ayuda a justificar la causalidad. No es obligatorio.
                          </div>
                        </div>

                        {form.fiscalCode === "GAS_HON_VEHICULO" && (
                          <div style={{marginTop:10,padding:"8px 10px",background:"rgba(245,158,11,0.06)",border:"1px solid rgba(245,158,11,0.2)",borderRadius:6,fontSize:11,color:T.orange,lineHeight:1.4}}>
                            El motor aplica solo el 50% del gasto del vehículo (uso mixto). Solo se permite UN vehículo deducible por persona.
                          </div>
                        )}
                        {form.fiscalCode === "GAS_HON_REPRESENTACION" && (
                          <div style={{marginTop:10,padding:"8px 10px",background:"rgba(245,158,11,0.06)",border:"1px solid rgba(245,158,11,0.2)",borderRadius:6,fontSize:11,color:T.orange,lineHeight:1.4}}>
                            Los gastos de representación tienen tope rígido del 10% del honorario bruto (Art. 107-1 ET). El motor lo aplica automáticamente.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {templateElegido?.id === "avanzado" && <In l="Tipo" value={form.t} onChange={(v) => setForm((p) => ({ ...p, t: v }))} options={[{ v: "f", l: "Fijo" }, { v: "v", l: "Variable" }]} />}
            </div>
            <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", marginTop: 20 }}>
              <button onClick={() => setShowForm(false)} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.txt2, padding: "10px 20px", borderRadius: 10, cursor: "pointer", fontWeight: 600 }}>Cancelar</button>
              <button onClick={handleSave} style={{ background: "#00c805", color: "#000", border: "none", padding: "10px 24px", borderRadius: 10, cursor: "pointer", fontWeight: 700 }}>{editKey ? "Guardar" : "Agregar"}</button>
            </div>
              </>
            )}
          </div>
        </div>
      )}
    
    {extraDe && (
      <ExtraGastoModal gastos={gas} inicial={extraDe === "nuevo" ? null : extraDe} fm={fm} T={T} trm={trm} monedaVista={monedaVista}
        onCerrar={() => setExtraDe(null)}
        onGuardar={(nuevo, seguir) => { onUpdate(nuevo); if (!seguir) setExtraDe(null); }} />
    )}
    <Disclaimer variante="general" idioma="es" T={T} compacto />
  </div>
  );
}
