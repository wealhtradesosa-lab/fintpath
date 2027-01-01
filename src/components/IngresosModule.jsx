import { avisar, confirmar } from "../lib/dialogos.js";
import DosFormasCargar from "./DosFormasCargar.jsx";
import FechaFin, { finParaGuardar, FechaInicio, inicioParaGuardar } from "./FechaFin.jsx";
import { useState } from "react";
import { Interruptor, Trash2, MenuFila } from "./Iconos.jsx";
import ExtraIngresoModal from "./ExtraIngresoModal";
import { extrasIngresoDelMes, extrasIngresoDelAño } from "../lib/ingresosExtra.js";
import { fmtPctEs, fmtTasaEs } from "../lib/formato.js";
import { fetchAuth } from "../lib/apiFetch";
import Disclaimer from "./Disclaimer";
import BuscadorLista, { filtrarPorTexto } from "./BuscadorLista";
import BarraComposicion from "./BarraComposicion";
import { separarPorLimite } from "../lib/limitePlan.js";
import BloqueadosPorPlan from "./BloqueadosPorPlan";
import NumberInput from "./NumberInput";
import SimToggleInfo from "./SimToggleInfo";
import PageHeader from "./PageHeader";
import { exportIngresosExcel } from "../lib/excelExport.js";
import { exportIngresosPDF } from "../lib/pdfSectionExport.js";
import FrecuenciaSelector, { labelMontoSegunFrecuencia } from "./FrecuenciaSelector";
import { aplicarModoMonto, cambiarModoGuardado, esNeto, netoEscrito, puedeSerNeto, tasaParaNeto, factorBruto, esSalario, desgloseSalario, brutoDeNeto } from "../lib/ingresoNeto.js";
import { detectarTemplate, TEMPLATES } from "./TemplateSelector";
import TablaMensual from "./TablaMensual";
import FiltroListado from "./FiltroListado";
import { CLASES_INGRESO, claseIngreso, esDelTitular } from "../lib/clasesListado.js";
import { corteTrabajo } from "../lib/lecturasListado.js";
import { grupoIngreso, GRUPOS_INGRESO, PREGUNTA_RENTA } from "../lib/metrics.js";
import ConfirmarIngresos from "./ConfirmarIngresos";
import { CorteTrabajo } from "./LecturasListado";
import { textoRevisarPrima, MARCA_REVISAR_PRIMA, MARCA_SUGERIR_PRIMA, debeSugerirPrimaBono, descartarSugerenciaPrimaBono, esPrimaBono, normalizarPrimaBono, mensualPrimaBono, notaPrimaBono, ayudaPrimaBono, labelCategoria } from "../lib/primaBono.js";
import { togglePagado, getFrecuencia, estaPagadoEnAño, factorDeFrecuencia, labelVigenciaBadge, ultimoMesPorFin, totalAnualItem, getMontosMensuales, promedioMesActivo, mesesVaciosFuturos, montoPromedioMensual, montoDelMes } from "../lib/flowHelpers.js";
import { useRole, guardEdit } from "../lib/RoleContext.jsx";
import { getFiscalWarnings } from "../lib/normalize.js";
import { obtenerInfoRetencion } from "../lib/retencionesTax.js";

import { C } from "../lib/designTokens.js";
import PreguntaActivo from "./PreguntaActivo.jsx";

// ─── Aportes obligatorios por SMMLV (Colombia, Ley 100) ────────────────────
// SMMLV 2026 = $1.750.905. Tope IBC = 25 SMMLV (Art. 18 Ley 100).
// Fondo de Solidaridad Pensional adicional al 4% trabajador (Art. 27 Ley 100):
//   IBC < 4 SMMLV     → +0%
//   IBC 4-16 SMMLV    → +1%
//   IBC 16-17 SMMLV   → +1.2%
//   IBC 17-18 SMMLV   → +1.4%
//   IBC 18-19 SMMLV   → +1.6%
//   IBC 19-20 SMMLV   → +1.8%
//   IBC ≥ 20 SMMLV    → +2.0%
const SMMLV_2026 = 1_750_905;
const TOPE_IBC_SMMLV = 25;
function fondoSolidaridadPct(nSmmlv) {
  if (nSmmlv < 4) return 0;
  if (nSmmlv < 16) return 0.01;
  if (nSmmlv < 17) return 0.012;
  if (nSmmlv < 18) return 0.014;
  if (nSmmlv < 19) return 0.016;
  if (nSmmlv < 20) return 0.018;
  return 0.02;
}
function aportePensionPorSmmlv(nSmmlv) {
  if (!nSmmlv || nSmmlv <= 0) return 0;
  const ibc = nSmmlv * SMMLV_2026;
  const tasa = 0.04 + fondoSolidaridadPct(nSmmlv);
  return Math.round(ibc * tasa);
}
function aporteSaludPorSmmlv(nSmmlv) {
  if (!nSmmlv || nSmmlv <= 0) return 0;
  return Math.round(nSmmlv * SMMLV_2026 * 0.04);
}

// Commit 9.9: tokens unificados. Antes bg2 era var(--fp-card) (distinto del resto del app
// que usa var(--fp-card)). Esa diferencia de 4 pixeles en luminosidad creaba la sensación
// de "diseño inconsistente" entre módulos.
const T = {
  bg2: C.surface, bg3: C.raised,
  card: "var(--fp-card)", border: C.border,
  txt: C.text, txt2: C.muted, txt3: C.subtle,
  green: C.ok, greenDim: "rgba(0,200,5,0.1)",
  red: C.danger, redDim: "rgba(255,80,0,0.08)",
  blue: C.accent, orange: C.warn,
  ch: [C.ok, C.accent, C.warn, C.purple, "#64748b", "#94a3b8", "#f59e0b"],
};
const _fm = (n) => "$" + Math.round(n||0).toLocaleString("es-CO");
export const CATS = [{v:"Salario",l:"Salario / Nómina"},{v:"Cesantías",l:"Cesantías / Intereses cesantías"},{v:"Prima/Bono",l:"Prima o bonificación laboral"},{v:"Honorarios",l:"Honorarios / Servicios"},{v:"Arriendo",l:"Arrendamiento"},{v:"Intereses bancarios",l:"Intereses bancarios / CDT"},{v:"Utilidad FIC",l:"Utilidad de fondo (FIC)"},{v:"Rendimiento",l:"Rendimientos financieros (otros)"},{v:"Dividendos",l:"Dividendos"},{v:"Inversión",l:"Inversión / Venta activos"},{v:"Pensión",l:"Pensión"},{v:"Negocio",l:"Ingresos de negocio"},{v:"Otro",l:"Otros ingresos"}];

// Sub-opciones de fiscalCode por categoría ambigua. Si la categoría no está
// aquí, el fiscalCode se deriva automáticamente vía normalize.js (no pregunta).
const FISCAL_SUBOPTIONS = {
  "Honorarios": {
    question: "¿Tienes 2+ empleados contratados ≥ 83% del año? (Art. 206 #10 ET)",
    help: "Define si aplica renta exenta 25%. Consulta con tu contador si tienes duda.",
    options: [
      { v: "LAB_HONORARIOS_SIN_EMPLEADOS", l: "No — tributo como cédula de trabajo SIN exenta 25%" },
      { v: "LAB_HONORARIOS_CON_EMPLEADOS", l: "Sí — aplico renta exenta 25% (Art. 206 #10)" },
    ],
  },
  "Arriendo": {
    question: "¿Qué arriendas?",
    help: "Inmueble (casa, bodega, local) va a cédula NO laboral con gastos deducibles. Mueble (equipos, maquinaria) va a cédula de capital.",
    options: [
      { v: "NOL_ARRIENDO_INMUEBLE", l: "Inmueble (casa, bodega, local, oficina)" },
      { v: "CAP_ARRIENDO_MUEBLE", l: "Mueble o equipo (maquinaria, vehículo, etc.)" },
    ],
  },
  "Dividendos": {
    question: "¿Qué tipo de dividendos?",
    help: "Cada tipo tributa diferente según Art. 48/49/242/254 ET.",
    options: [
      { v: "DIV_ART49_GRAVADOS", l: "Sociedad nacional — parte gravada (Art. 49)" },
      { v: "DIV_ART49_NO_GRAVADOS", l: "Sociedad nacional — parte no gravada (Art. 49)" },
      { v: "DIV_EXTERIOR", l: "Sociedad extranjera (Art. 254)" },
      { v: "DIV_INTERSOCIETARIOS", l: "Inter-societario (Art. 48, solo persona jurídica)" },
    ],
  },
  "Inversión": {
    question: "¿La venta del activo cumple >2 años de tenencia?",
    help: "Activos >2 años van a ganancia ocasional (tarifa 15%). <2 años son renta ordinaria.",
    options: [
      { v: "CAP_VENTA_ACTIVOS", l: "No, <2 años — renta ordinaria" },
      { v: "GO_VENTA_ACTIVO_MAS_2A", l: "Sí, >2 años — ganancia ocasional 15%" },
    ],
  },
};

// Default fiscalCode por categoría para items nuevos (antes de que el usuario
// aclare en el sub-select). Replica el comportamiento conservador del normalizer.
// Plantilla con la que se entra al formulario desde el nuevo selector de
// categoria. Es la unica cuyos camposVisibles incluyen "frecuencia": ahora que
// el primer paso pregunta QUE es el ingreso y no cada cuanto, la frecuencia se
// decide dentro del formulario y el selector tiene que estar visible.
const TEMPLATE_COMPLETO =
  TEMPLATES.find((t) => t.id === "avanzado") || TEMPLATES[TEMPLATES.length - 1];

// Las 6 categorias que cubren la mayoria de los ingresos, al frente. El resto
// queda detras de "Otros" para no abrir con doce opciones: la primera pantalla
// tiene que dejar decidir rapido, no obligar a leer un catalogo.
const CATS_DESTACADAS = ["Salario", "Arriendo", "Honorarios", "Dividendos", "Intereses bancarios", "Pensión"];

function CategoriaSelector({ tokens: T, cats, onSelect, onCancel, onUnico, editando = false }) {
  const [verTodas, setVerTodas] = useState(false);
  const destacadas = cats.filter((c) => CATS_DESTACADAS.includes(c.v));
  const resto = cats.filter((c) => !CATS_DESTACADAS.includes(c.v));
  const visibles = verTodas ? [...destacadas, ...resto] : destacadas;

  return (
    <div>
      {/* 14-nov-2026 (Santiago): primero «¿se repite o pasa una sola vez?». */}
      {onUnico && (
        <button type="button" onClick={onUnico}
          style={{ width: "100%", textAlign: "left", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 12, padding: "14px 16px", cursor: "pointer", color: T.txt, marginBottom: 18 }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.6, color: T.txt3, textTransform: "uppercase", marginBottom: 4 }}>Pasa una sola vez</div>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{editando ? "Era de una sola vez: pasarlo a ingreso único →" : "Un solo ingreso (no se repite) →"}</div>
          <div style={{ fontSize: 12, color: T.txt2, marginTop: 2 }}>{editando ? "Deja de repetirse y queda solo en el mes en que entró. No hay que volver a digitarlo." : "Una herencia, la venta de un activo, un bono extra: cuenta solo en el mes en que entra."}</div>
        </button>
      )}
      <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.6, color: T.txt3, textTransform: "uppercase", marginBottom: 6 }}>Se repite</div>
      <div style={{ fontSize: 13, color: T.txt2, marginBottom: 14, lineHeight: 1.5 }}>
        ¿Qué tipo de ingreso vas a registrar? Según lo que elijas te pedimos
        solo los datos que aplican.
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 10 }}>
        {visibles.map((c) => (
          <button
            key={c.v}
            onClick={() => onSelect(c.v)}
            style={{
              background: T.bg3, border: "1px solid " + T.border, borderRadius: 12,
              padding: "16px 14px", cursor: "pointer", textAlign: "left",
              color: T.txt, fontSize: 14, fontWeight: 600, lineHeight: 1.35,
            }}
          >
            {c.l}
          </button>
        ))}
      </div>
      {!verTodas && resto.length > 0 && (
        <button
          onClick={() => setVerTodas(true)}
          style={{
            marginTop: 12, background: "none", border: "none", color: T.txt3,
            cursor: "pointer", fontSize: 13, textDecoration: "underline", padding: 0,
          }}
        >
          Ver las {resto.length} categorías restantes
        </button>
      )}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 20 }}>
        <button
          onClick={onCancel}
          style={{
            background: "none", border: "1px solid " + T.border, color: T.txt2,
            padding: "10px 20px", borderRadius: 999, cursor: "pointer", fontWeight: 600, fontSize: 13,
          }}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

// 9-oct-2026 (Santiago: "si pongo la inversión y el 14% no es capaz de calcular
// el ingreso mensual"). La derivación capital × tasa llenaba solo `mensual`;
// con frecuencia "monto de cada mes" la tabla quedaba en cero. Ahora, si el
// ingreso es variable, los meses vigentes se llenan con la renta derivada y
// los demás quedan en cero. El usuario puede sobreescribir cualquier mes.
const rentaMensualDesdeTasa = (cap, tas, tasaModo) =>
  tasaModo === "mensual" ? Math.round(cap * tas / 100) : Math.round((cap * tas / 100) / 12);
const mesesDesdeTasa = (form, renta) => {
  const desde = Number(form.desdeMes) || 1, hasta = Number(form.hastaMes) || 12;
  return new Array(12).fill(0).map((_, i) => (i + 1 >= desde && i + 1 <= hasta ? renta : 0));
};
const aplicarTasaSiVariable = (nf, form, cap, tas, tasaModo) => {
  if ((form.frecuencia || "mensual") === "variable" && cap > 0 && tas > 0) {
    nf.montosMensuales = mesesDesdeTasa(form, rentaMensualDesdeTasa(cap, tas, tasaModo));
  }
  return nf;
};

export const DEFAULT_FISCAL_CODE = {
  "Salario": "LAB_SALARIO",
  "Cesantías": "LAB_PRESTACIONES_CESANTIAS",
  // Laboral siempre: renta de trabajo en taxCO (Art. 206-10) y nunca pasivo.
  "Prima/Bono": "LAB_PRESTACIONES_PRIMA",
  "Honorarios": "LAB_HONORARIOS_SIN_EMPLEADOS",
  "Arriendo": "NOL_ARRIENDO_INMUEBLE",
  "Intereses bancarios": "CAP_INTERESES_BANCARIOS",
  "Utilidad FIC": "CAP_FIC",
  "Rendimiento": "CAP_RENDIMIENTO_GENERICO",
  "Dividendos": "DIV_ART49_GRAVADOS",
  "Inversión": "CAP_VENTA_ACTIVOS",
  "Pensión": "PEN_JUBILACION",
  "Negocio": "NOL_NEGOCIO",
  "Otro": "NOL_OTROS",
};

// Estado inicial del form (centralizado para evitar repetición y drift)
const INITIAL_FORM = {
  nombre: "", categoria: "Salario", fiscalCode: "LAB_SALARIO", rentaPasiva: "",
  mensual: "", tipo: "fijo", fuente: "",
  capital: "", tasa: "", tasaModo: "anual", moneda: "COP", owner: "",
  // 14-sep-2026 — Vínculo ingreso → activo.
  // Hasta hoy la plataforma tenía 160 ingresos y 0 ligados a un activo. En los
  // datos reales de Santiago conviven el activo "orlando" y el ingreso
  // "K ORLANDO", o "Puerto madero" y "LAKE VILLA PUERTO MADERO & DOME", sin
  // que nada los relacione. Eso deja al modelo sin poder responder preguntas
  // básicas de patrimonio: qué rinde cada activo, cuáles no producen nada, y
  // qué ingreso desaparece si uno se vende.
  // Es opcional: un salario no viene de ningún activo.
  activoId: "",
  // 6-dic-2026: «No, es independiente» (no sale de ningún activo); se guarda para no volver a preguntar.
  sinActivo: false,
  // Commit 1.5: aportes obligatorios (sólo aplican a Salario)
  aportePension: "", aporteSalud: "",
  // Commit IBC: modo y # SMMLV (alternativa al valor en pesos)
  aportePensionModo: "valor", aportePensionSmmlv: "",
  aporteSaludModo: "valor", aporteSaludSmmlv: "",
  // Commit 4 Tarea 3: tipo de vinculación (define si auto-crear cesantías)
  // "ordinario" = salario regular con cesantías por separado (default)
  // "integral"  = salario integral Art. 132 CST (cesantías ya incluidas)
  // "no_aplica" = honorarios, pensión, etc. (no hay cesantías)
  tipoVinculacion: "ordinario",
  // Sesión 28-abr-2026 noche: configuración de retención en la fuente.
  // - retencionAplica: true (default) → motor estima vía tabla retencionesTax.js
  //                    false → user marca "no aplica" (ej: inquilino persona natural)
  // - retencionTasaCustom: "" (default) → usa tasa de la tabla
  //                        "0.05" → user override (5% custom)
  retencionAplica: true,
  retencionTasaCustom: "",
  // NUEVO (18-jul-2026): Frecuencia y mes de pago para flujo anual.
  // Default "mensual" mantiene comportamiento actual. Retrocompat total.
  frecuencia: "mensual",
  mesPago: 1,
  // Fase 4 flujo anual (18-jul-2026): rango de vigencia (solo mensual).
  // Ej: Rapicredit paga cada mes desde julio a diciembre → desdeMes=7, hastaMes=12
  desdeMes: 1,
  hastaMes: 12,
  // Fase Variable (18-jul-2026 noche): array de 12 montos mensuales.
  // Solo se usa cuando frecuencia === "variable". Cada posición corresponde
  // a un mes (0=enero, 11=diciembre). Default: 12 ceros.
  montosMensuales: new Array(12).fill(0),
};

const In = ({ l, value, onChange, type, placeholder, options }) => (
    <div style={{ marginBottom: 12 }}>
      <label style={{ fontSize: 12, fontWeight: 600, color: T.txt3, letterSpacing: "0.06em", display: "block", marginBottom: 4 }}>{l}</label>
      {options
        ? <select value={value} onChange={(e) => onChange(e.target.value)} style={{ width: "100%", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.txt, fontSize: 14, outline: "none" }}>{options.map((o) => <option key={o.v!=null?o.v:o} value={o.v!=null?o.v:o}>{o.l!=null?o.l:o}</option>)}</select>
        : type === "number"
          ? <NumberInput value={value} onChange={(v) => onChange(v === "" ? "" : String(v))} placeholder={placeholder} style={{ width: "100%", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.txt, fontSize: 14, outline: "none" }} />
          : <input type={type || "text"} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} style={{ width: "100%", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.txt, fontSize: 14, outline: "none" }} />}
    </div>
  );

/** 14-dic-2026: revisión rápida, una sola vez: ¿cada ingreso está escrito como lo que gano o como lo que me llega? */
function RevisarBrutoNeto({ items, owners, fm, onUpdate, puedeEditar }) {
  const lista = (items || []).filter((i) => puedeSerNeto(i) && i.sim !== false && !i.soloExtras && !/^Cesant[ií]as/i.test(String(i.nombre || "")) && i.categoria !== "Cesantías");
  const [abierta, setAbierta] = useState(() => { try { return localStorage.getItem("fp_revision_bruto_neto") !== "vista"; } catch { return true; } });
  if (!lista.length) return null;
  const tipoDe = (i) => ((owners || []).find((o) => o.id === i.owner)?.type) || "natural";
  const cerrar = () => { setAbierta(false); try { localStorage.setItem("fp_revision_bruto_neto", "vista"); } catch { /* noop */ } };
  const cambiar = (i, modo) => { if (!puedeEditar()) return; onUpdate(items.map((x) => (x.id === i.id ? cambiarModoGuardado(x, modo, tipoDe(x)) : x))); };
  const seg = (on) => ({ minHeight: 30, padding: "0 10px", borderRadius: 999, border: "none", background: on ? "var(--fp-txt)" : "transparent", color: on ? "var(--fp-bg)" : "var(--fp-txt2)", fontWeight: 600, fontSize: 12, cursor: "pointer" });
  if (!abierta) return <button type="button" onClick={() => setAbierta(true)} style={{ background: "none", border: "none", padding: 0, margin: "4px 0 12px", color: "var(--fp-txt2)", textDecoration: "underline", cursor: "pointer", fontSize: 13 }}>Revisar si escribiste lo que ganas o lo que te llega</button>;
  return (
    <div data-testid="revisar-bruto-neto" style={{ border: "1px solid var(--fp-border, #333)", borderRadius: 12, padding: "14px 16px", margin: "4px 0 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
        <div style={{ fontSize: 16, fontWeight: 700 }}>Revisa cómo escribiste tus ingresos</div>
        <button type="button" onClick={cerrar} style={{ background: "none", border: "none", color: "var(--fp-txt2)", cursor: "pointer", fontSize: 13, textDecoration: "underline" }}>Listo</button>
      </div>
      <div style={{ fontSize: 13, color: "var(--fp-txt2)", lineHeight: 1.5, margin: "4px 0 8px" }}>Marca cada uno. Si escribiste lo que te llega a la cuenta, la app calcula lo que ganas para el impuesto y no vuelve a restar la retención en tu flujo. Los que no toques quedan como «lo que gano».</div>
      {lista.map((i) => {
        const neto = esNeto(i), escrito = neto ? netoEscrito(i) : Number(i.mensual) || 0;
        return (
          <div key={i.id} style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", padding: "8px 0", borderTop: "1px solid var(--fp-border, #222)" }}>
            <div style={{ flex: "1 1 200px", minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{i.nombre}</div>
              <div style={{ fontSize: 12, color: "var(--fp-txt2)" }}>{fm(escrito)} al mes escrito{neto ? ` · ganas ${fm(brutoDeNeto(i))}` : ""}</div>
            </div>
            <div style={{ display: "flex", gap: 2, padding: 2, border: "1px solid var(--fp-border, #333)", borderRadius: 999 }}>
              <button type="button" aria-pressed={!neto} onClick={() => cambiar(i, "bruto")} style={seg(!neto)}>Lo que gano</button>
              <button type="button" aria-pressed={neto} onClick={() => cambiar(i, "neto")} style={seg(neto)}>Lo que me llega</button>
            </div>
          </div>);
      })}
    </div>
  );
}

export default function IngresosModule({ ingresos, owners, onUpdate, trm, fmt, onImport, user, authUser, plan, onUpgrade, onIrAPatrimonio, onIrACapital, monedaVista = "COP" }) {
  const [verRevisar, setVerRevisar] = useState(false);
  const fm = fmt || _fm;
  // Fase 3 commit 5 — gating reader: si role==='reader', los handlers
  // de escritura abortan vía guardEdit() y emiten 'fp3-reader-blocked'.
  // App.jsx muestra el toast unificado. Los readers pueden ver y abrir
  // los modales pero no persisten cambios (RLS también bloquea en BD).
  const { role } = useRole();
  const [showForm, setShowForm] = useState(false);
  const [extraIng, setExtraIng] = useState(null); // 14-nov-2026: "nuevo" | id — ingreso único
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
            body: JSON.stringify({ image: base64, type: "ingreso", mediaType, userId: authUser?.id ?? user?.id })
          });
          const data = await res.json();
          if (data.success && data.data) {
            const d = data.data;
            setForm(p => ({
              ...p,
              nombre: d.nombre || p.nombre,
              mensual: d.mensual || p.mensual,
              categoria: d.categoria || p.categoria,
              fuente: d.fuente || p.fuente,
              capital: d.capital ? String(d.capital) : p.capital,
              tasa: d.tasa ? String(d.tasa) : p.tasa,
            }));
            setShowForm(true);
            avisar("Documento leído" + (d.confianza === "alta" ? "" : " (revisa los datos)") + "\n\n" + (d.nombre || "") + ": $" + (d.mensual || 0).toLocaleString("es-CO") + " — " + (d.categoria || ""));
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
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  // UX flujo anual (18-jul-2026): modo de captura del monto.
  // 'porPago' = user ingresa el monto de cada pago (semestre, trimestre, etc)
  // 'anual'   = user ingresa el total anual, sistema divide por N
  const [modoIngreso, setModoIngreso] = useState("porPago");
  // UX simplificación: plantilla elegida.
  const [templateElegido, setTemplateElegido] = useState(null);

  // Helper: decide si un campo se muestra según el template elegido.
  // UX iter 4 (18-jul-2026 noche): al editar, respetar el template DETECTADO
  // del item existente. Antes forzaba mostrar todo, causando redundancia con
  // los chips de frecuencia. Ahora si es un ingreso mensual todo el año,
  // NO se muestran los chips (no aporta valor). Si es un caso complejo
  // (trimestral, semestral, único), el template detectado será "avanzado"
  // y se mostrará todo.
  const mostrarCampo = (campo) => {
    // 13-ago-2026: la tabla de 12 meses se alcanzaba SOLO eligiendo la
    // plantilla "Cambia mes a mes" en el paso previo. Al reemplazar ese paso
    // por el de categoría, la tabla quedaba inalcanzable. Ahora se activa
    // desde el selector de frecuencia que ya vive dentro del formulario, que
    // es donde el usuario espera encontrarla.
    if (campo === "tablaMensual" && form.frecuencia === "variable") return true;
    if (!templateElegido) return false;
    return templateElegido.camposVisibles.includes(campo);
  };
  const [busqueda, setBusqueda] = useState("");
  const [titularFiltro, setTitularFiltro] = useState("");
  const [cerrados, setCerrados] = useState({}); // 31-oct-2026: grupos colapsables
  // Commit 11 Tarea 3: feedback visible para el usuario sobre lo que paso
  // con la auto-creacion de cesantias (creada / saltada / no aplica). El silencio
  // del Commit 4 confundia a usuarios que no veian si el sistema actuo o no.
  // Estructura: { tipo: "creada"|"saltada"|null, mensaje: "..." }
  const [cesantiasNotif, setCesantiasNotif] = useState(null);

  const items = ingresos || [];
  
  // 26-jul-2026 (Santiago): buscador por nombre y categoría.
  // `activos` y los totales usan la lista COMPLETA: el buscador filtra lo que
  // se ve, no lo que se calcula. Si al buscar cambiaran los totales, el
  // usuario podría leer un total parcial como si fuera el suyo.
  const allItems = filtrarPorTexto(items, busqueda, ["nombre", "tipo", "categoria"]).filter((i) => esDelTitular(i, titularFiltro, owners));
  // 26-jul-2026 (Santiago: "quedó muy bien organizado los gastos pero
  // necesitamos también ordenar ingresos y deudas"). Mismo patrón que
  // GastosModule: se intercalan marcadores {__cat} en la lista de datos y el
  // render los dibuja como fila de encabezado, sin tocar el árbol de filas.
  // Acá se agrupa por CATEGORÍA DIAN, que es como el motor fiscal piensa los
  // ingresos y lo que determina cómo tributan.
  const conEncabezados = (lista) => {
    const mes = (i) => montoPromedioMensual(i) * (i.moneda === "USD" ? (trm || 4200) : 1);
    const porCat = {};
    lista.forEach(it => { const c = claseIngreso(it); (porCat[c.id] = porCat[c.id] || { c, items: [] }).items.push(it); });
    const grupos = Object.values(porCat)
      .map(({ c, items: its }) => ({ cat: `${c.icono} ${c.nombre}`, id: c.id, items: [...its].sort((a, b) => mes(b) - mes(a)),
        sub: its.filter(i => i.sim !== false).reduce((s, i) => s + mes(i), 0),
        // 3-nov-2026: lo que entra ESTE mes en el grupo, junto al promedio.
        subMes: its.filter(i => i.sim !== false).reduce((s, i) => s + montoDelMes(i, _añoHoy, _mesHoy) * (i.moneda === "USD" ? (trm || 4200) : 1) + extrasIngresoDelMes(i, _añoHoy, _mesHoy, trm), 0),
        extrasAño: its.filter(i => i.sim !== false).reduce((s, i) => s + extrasIngresoDelAño(i, _añoHoy, trm), 0) }))
      .sort((a, b) => b.sub - a.sub);
    const tot = grupos.reduce((s, g) => s + g.sub, 0);
    return grupos.flatMap(gr => [
      { __cat: gr.cat, __sub: gr.sub, __subMes: gr.subMes, __extrasAño: gr.extrasAño, __n: gr.items.length,
        __pct: tot > 0 ? (gr.sub / tot) * 100 : 0, id: "__h_" + gr.id },
      ...((!!(busqueda || "").trim()) || !cerrados["__h_" + gr.id] ? gr.items : []),
    ]);
  };
  const activos = items.filter((i) => i.sim !== false);
  // 14-nov-2026 (Santiago: "cada sección debería tener un identificador de color… para
  // diferenciar el título del ítem"). Cada clase lleva el mismo color que en la barra de
  // distribución (orden por monto): franja a la izquierda y fondo tenue en su encabezado.
  const colorClase = (() => {
    const gr = {};
    activos.forEach((x) => { const c = claseIngreso(x); const k = c.icono + " " + c.nombre; gr[k] = (gr[k] || 0) + montoPromedioMensual(x) * (x.moneda === "USD" ? (trm || 4200) : 1); });
    const PAL = ["#00c805","#3b82f6","#64748b","#94a3b8","#475569","#b4bfcc","#334155","#7a8699"]; const out = {};
    Object.entries(gr).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).forEach(([k], i) => { out[k] = PAL[i % PAL.length]; });
    return out;
  })();

  // 26-jul-2026 — AUDITORÍA DE VARIABLES. "Total mensual" y "Total anual" —los
  // indicadores que se ven al abrir la sección— sumaban `mensual` CRUDO: un
  // ingreso con vigencia oct-dic contaba su valor pleno los 12 meses, y uno
  // con tabla variable ignoraba la tabla. El dashboard sí usaba el promedio
  // correcto, así que las dos pantallas mostraban totales distintos del mismo
  // dato. Mismo criterio que el resto del motor: montoPromedioMensual.
  const totalMes = activos.reduce((s, i) => s + (montoPromedioMensual(i) * (i.moneda === "USD" ? (trm || 4200) : 1)), 0);
  // 26-jul-2026 (Santiago: "si uno pone ingreso de octubre a dic, el ingreso
  // mensual en esos meses no es promedio, es el valor completo, para uno ver la
  // realidad de ese mes").
  // Tenía razón en la lectura: el rótulo decía "Total Mensual" y mostraba un
  // PROMEDIO ANUAL, lo que invita a leerlo como "lo que entra este mes". Son
  // dos preguntas distintas y ahora se muestran las dos, cada una con su nombre.
  const _mesHoy = new Date().getMonth() + 1;
  const _añoHoy = new Date().getFullYear();
  const totalEsteMes = activos.reduce((s, i) => s + (montoDelMes(i, _añoHoy, _mesHoy) * (i.moneda === "USD" ? (trm || 4200) : 1)) + extrasIngresoDelMes(i, _añoHoy, _mesHoy, trm), 0);
  const totalExtrasAño = activos.reduce((s, i) => s + extrasIngresoDelAño(i, _añoHoy, trm), 0);
  const _MESES_L = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  const fijos = activos.filter((i) => i.tipo === "fijo").reduce((s, i) => s + (montoPromedioMensual(i) * (i.moneda === "USD" ? (trm || 4200) : 1)), 0);
  const variables = totalMes - fijos;

  // Fase 2 flujo anual (18-jul-2026): toggle pagado/pendiente por año.
  const añoActual = new Date().getFullYear();
  const descartarSugerenciaPrima = (item) => {
    if (!guardEdit(role)) return;
    onUpdate(descartarSugerenciaPrimaBono(items, item.id));
  };
  const togglePagoItem = (item) => {
    if (!guardEdit(role)) return;
    if (esPrimaBono(item)) return; // ya viene cobrado: marcarlo "pagado" lo dejaría en $0
    onUpdate(items.map(i => i.id === item.id ? togglePagado(i, añoActual) : i));
  };

  // 27-sep-2026 (Santiago: "no le veo uso a seleccionar todos los items").
  // Se quitó la selección múltiple: servía solo para borrar en lote, la app
  // no tiene deshacer ni papelera, y marcar todo de un clic pegado a un botón
  // de eliminar era riesgo sin beneficio. Queda el borrado fila por fila.
  const handleSave = () => {
    if (!guardEdit(role)) return;
    const isSalario = form.categoria === "Salario";
    // Fix: derivar mensual desde capital × tasa si mensual quedó en 0 pero hay capital y tasa.
    // Cubre el caso donde el usuario edita un ingreso, actualiza la tasa, pero los
    // onChange encadenados no recalcularon mensual por race condition o porque mensual
    // estaba vacío al cargar. Net de seguridad final antes de persistir.
    let mensualFinal = Number(form.mensual) || 0;
    const capitalFinal = Number(form.capital) || 0;
    const tasaFinal = Number(form.tasa) || 0;
    if (mensualFinal === 0 && capitalFinal > 0 && tasaFinal > 0) {
      const tm = form.tasaModo || "anual";
      mensualFinal = tm === "anual" ? Math.round((capitalFinal * tasaFinal / 100) / 12) : Math.round(capitalFinal * tasaFinal / 100);
    }
    // UX flujo anual (18-jul-2026): si modoIngreso === 'anual', el user ingresó
    // el TOTAL ANUAL. Convertir a "monto por período" según el caso:
    //   - Frecuencia NO mensual: dividir por factor (trimestral=4, semestral=2, anual=1)
    //   - Frecuencia mensual (con o sin vigencia limitada): dividir por # meses activos
    // Para salarios y honorarios este flag no aplica (siempre bruto mensual).
    const frecuenciaFinal = form.frecuencia || "mensual";
    // Fase Variable (18-jul-2026 noche): si el ingreso es variable, el
    // `mensual` guardado es el PROMEDIO de los 12 meses (para retrocompat
    // con lugares que usan item.mensual como métrica global).
    let montosFinales = Array.isArray(form.montosMensuales) ? form.montosMensuales : new Array(12).fill(0);
    if (frecuenciaFinal === "variable") {
      // 9-oct-2026: tabla vacía pero capital y tasa llenos → derivar los meses vigentes.
      if (montosFinales.every((m) => !(Number(m) > 0)) && capitalFinal > 0 && tasaFinal > 0) {
        montosFinales = mesesDesdeTasa(form, rentaMensualDesdeTasa(capitalFinal, tasaFinal, form.tasaModo || "anual"));
      }
      const total = montosFinales.reduce((s, m) => s + (Number(m) || 0), 0);
      mensualFinal = Math.round(total / 12);
    }
    if (!isSalario && modoIngreso === "anual" && form.categoria !== "Prima/Bono") {
      if (frecuenciaFinal !== "mensual") {
        const factor = factorDeFrecuencia(frecuenciaFinal);
        mensualFinal = Math.round(mensualFinal / factor);
      } else {
        // Mensual: dividir por # meses activos
        const activos = (Number(form.hastaMes) || 12) - (Number(form.desdeMes) || 1) + 1;
        mensualFinal = Math.round(mensualFinal / Math.max(1, activos));
      }
    }
    // 21-oct-2026 — Si el ingreso NO es variable, el arreglo de 12 meses se
    // borra. Gastos (GastosModule) y Deudas (DeudasModule) ya lo hacían;
    // Ingresos era el único que lo dejaba puesto, y por eso los renglones
    // terminaban cargando DOS verdades que no coinciden. En la cuenta real hay
    // uno con monto fijo $122,5M y vigencia solo diciembre cuyo arreglo trae
    // $122,5M en los 12 meses: hoy vale $122,5M una vez porque el motor lee el
    // fijo, pero un clic en "Variable" lo pasa a $1.470M al año. Y
    // migrarAlCambiar no puede defenderlo: su guarda es "si ya hay montos,
    // respétalos", creyendo que el arreglo es un dato bueno.
    // `undefined` desaparece al serializar a JSON, así que el dato queda limpio.
    const item = { ...form, mensual: mensualFinal, capital: capitalFinal, tasa: tasaFinal, montosMensuales: frecuenciaFinal === "variable" ? montosFinales : undefined, ...finParaGuardar(form), ...inicioParaGuardar(form) };
    // 6-dic-2026: el vínculo manda; «No, es independiente» solo queda si no hay vínculo. activoId conserva su forma de siempre ("" sin vínculo).
    item.activoId = form.activoId || "";
    if (!form.activoId && form.sinActivo === true) item.sinActivo = true; else delete item.sinActivo;
    // 5-nov-2026: "¿cuenta para tu libertad financiera?" — automático no se guarda.
    if (form.rentaPasiva === "si") item.rentaPasiva = true;
    else if (form.rentaPasiva === "no") item.rentaPasiva = false;
    else delete item.rentaPasiva;
    // Prima/Bono: siempre total anual (taxCO lo toma una sola vez; el flujo ÷ 12).
    if (esPrimaBono(item)) { Object.assign(item, normalizarPrimaBono(item)); delete item.pagos; delete item.desdeMes; delete item.hastaMes; item.migPrimaBonoAnual = true; item.revisarFrecuencia = false; item.mesSupuesto = false; }
    // Commit 1.5: persistir aportes obligatorios en shape anidado, sólo para Salario
    if (isSalario) {
      item.aportes = {
        pension: Number(form.aportePension) || 0,
        salud: Number(form.aporteSalud) || 0,
        // Commit IBC: persistir modo y # SMMLV para reconstruir UI al editar
        pensionModo: form.aportePensionModo || "valor",
        pensionSmmlv: Number(form.aportePensionSmmlv) || 0,
        saludModo: form.aporteSaludModo || "valor",
        saludSmmlv: Number(form.aporteSaludSmmlv) || 0,
      };
    }
    // Los campos del form no se persisten como top-level (viven dentro de item.aportes)
    delete item.aportePension;
    delete item.aporteSalud;
    delete item.aportePensionModo;
    delete item.aportePensionSmmlv;
    delete item.aporteSaludModo;
    delete item.aporteSaludSmmlv;

    // Commit 4 Tarea 3 (REVISADO Commit 11): persistir tipoVinculacion en el item del salario.
    // Solo si es Salario. Si NO es salario, NO debe existir tipoVinculacion en el item.
    if (isSalario) {
      item.tipoVinculacion = form.tipoVinculacion || "ordinario";
    } else {
      // Para no-salario: limpiar el campo si vino del spread de form
      delete item.tipoVinculacion;
    }

    // Sesión 28-abr-2026 noche: persistir retencionConfig si difiere del default.
    // Si está en default (aplica=true + sin tasaCustom), NO guardamos nada para
    // mantener limpio el item. El motor usa default automáticamente.
    const retencionAplica = form.retencionAplica !== false; // default true
    const retencionTasaCustom = form.retencionTasaCustom !== "" && form.retencionTasaCustom != null
      ? Number(form.retencionTasaCustom) / 100  // user pone 7 → guardamos 0.07
      : null;
    if (!retencionAplica || retencionTasaCustom != null) {
      item.retencionConfig = {
        ...(retencionAplica ? {} : { aplica: false }),
        ...(retencionTasaCustom != null ? { tasaCustom: retencionTasaCustom } : {}),
      };
    } else {
      delete item.retencionConfig;
    }
    // Limpiar campos del form que no se persisten como top-level
    delete item.retencionAplica;
    delete item.retencionTasaCustom;
    // 14-dic-2026: «lo que me llega a la cuenta» → se guarda el bruto (lo que usa la app) y el factor para volver a mostrarlo.
    Object.assign(item, aplicarModoMonto(item, form.montoEs, ((owners || []).find((o) => o.id === item.owner)?.type) || "natural"));
    if (form.montoEs !== "neto") { delete item.montoEs; delete item.brutoFactor; delete item.tasaNeto; delete item.factorImpuesto; }


    let updated;
    if (editId) {
      updated = items.map((i) => (i.id === editId ? { ...item, id: editId } : i));
    } else {
      item.id = "ing_" + Date.now();
      updated = [...items, item];

      // Commit 4 Tarea 3 (mejorado en Commit 11): AUTO-CREACIÓN DE CESANTÍAS.
      // Solo en CREACIÓN (no en edición) y solo si:
      //   - categoría = "Salario"
      //   - tipoVinculacion = "ordinario"
      //   - hay un monto mensual válido
      //   - el owner aún NO tiene cesantías cargadas (evitar duplicar)
      // Commit 11: agregar feedback visible al usuario sobre lo que paso.
      const debeAutoCrearCesantias =
        isSalario &&
        form.tipoVinculacion === "ordinario" &&
        mensualFinal > 0 &&
        item.owner;
      if (debeAutoCrearCesantias) {
        const yaTieneCesantias = items.some(
          (i) => i.owner === item.owner && i.fiscalCode === "LAB_PRESTACIONES_CESANTIAS"
        );
        if (!yaTieneCesantias) {
          // Cesantías + intereses: ~1 mes de salario al año + 12% sobre cesantías
          // = 1.12 meses de salario al año = mensual × 1.12 / 12 (porque el motor multiplica × 12)
          const cesantiasMensual = Math.round((mensualFinal * 1.12) / 12);
          const cesantiasItem = {
            id: "ing_" + (Date.now() + 1),
            nombre: `Cesantías + intereses (estimadas, ${item.nombre || "salario"})`,
            categoria: "Cesantías",
            fiscalCode: "LAB_PRESTACIONES_CESANTIAS",
            mensual: cesantiasMensual,
            tipo: "fijo",
            fuente: "Auto-generado al crear salario ordinario",
            moneda: "COP",
            owner: item.owner,
            // Flags de trazabilidad
            autoGenerado: true,
            salarioOrigenId: item.id,
          };
          updated = [...updated, cesantiasItem];
          // Feedback visible: confirmar al usuario que se creo
          setCesantiasNotif({
            tipo: "creada",
            mensaje: `Se creó automáticamente "Cesantías + intereses (estimadas)" por ${fm(cesantiasMensual)}/mes para que la exenta del Art. 206 #4 ET se aplique.`
          });
        } else {
          // Feedback visible: explicar por que NO se creo (evita confusion del usuario)
          setCesantiasNotif({
            tipo: "saltada",
            mensaje: `No se creó cesantía nueva: el owner ya tiene una cargada. Si quieres actualizar el monto, edita manualmente el item de cesantías existente.`
          });
        }
      } else if (isSalario && form.tipoVinculacion === "integral") {
        setCesantiasNotif({
          tipo: "saltada",
          mensaje: `Salario integral: no se cargan cesantías por separado (Art. 132 CST — ya están incluidas en el monto pactado).`
        });
      } else if (isSalario && form.tipoVinculacion === "no_aplica") {
        setCesantiasNotif({
          tipo: "saltada",
          mensaje: `Sin cesantías: este caso no genera prestaciones laborales. Recuerda que si tu vinculación cambia, puedes agregar cesantías manualmente como ingreso aparte.`
        });
      }
    }

    onUpdate(updated);
    setShowForm(false); setEditId(null);
    setForm(INITIAL_FORM);
    setModoIngreso("porPago");
    setTemplateElegido(null); // reset para próxima creación
  };
  const handleEdit = (item) => {
    // 1-ene-2027: la renta de lo que inviertes con el capital de una venta (`_delCapital`, lib/lecturaDelAnio.js) no es un
    // ingreso guardado: existe solo en la lectura del año. Se cambia donde se decidió, en «Resultado» del año.
    if (item._delCapital) { if (onIrACapital) onIrACapital(item._delCapital.anio); return; }
    // 14-nov-2026: un ingreso que solo existe como ingreso único se abre en su
    // propio formulario (lista, agregar otro, quitar), no en el de recurrentes.
    if (item.soloExtras) { setExtraIng(item.id); return; }
    // Commit 1.5: migración silenciosa para salarios viejos sin item.aportes:
    //   si categoria=Salario y no hay aportes guardados, prefill 4%+4% sobre el bruto.
    //   Nunca mutamos item directamente; sólo el form. El usuario decide si guardar.
    const isSalario = item.categoria === "Salario";
    const mensualNum = Number(item.mensual) || 0;
    const aportePensionGuardado = item.aportes?.pension;
    const aporteSaludGuardado   = item.aportes?.salud;
    const aportePensionForm =
      aportePensionGuardado != null ? String(aportePensionGuardado)
      : (isSalario && mensualNum > 0) ? String(Math.round(mensualNum * 0.04))
      : "";
    const aporteSaludForm =
      aporteSaludGuardado != null ? String(aporteSaludGuardado)
      : (isSalario && mensualNum > 0) ? String(Math.round(mensualNum * 0.04))
      : "";
    setForm({
      // 17-sep-2026 — Sin esta línea, editar un ingreso BORRABA su vínculo al
      // activo. openEdit reconstruye el form campo por campo y al guardar se
      // hace {...form}, así que cualquier campo que no se cargue acá se pierde
      // en silencio. Es el mismo patrón que ya había causado el bug de julio
      // donde editar un gasto en USD lo devolvía a COP.
      // En GastosModule sí lo cubrí al implementarlo; acá se me pasó.
      activoId: item.activoId || "",
      sinActivo: item.sinActivo === true,
      rentaPasiva: item.rentaPasiva === true ? "si" : item.rentaPasiva === false ? "no" : "",
      nombre: item.nombre,
      categoria: item.categoria,
      fiscalCode: item.fiscalCode || DEFAULT_FISCAL_CODE[item.categoria] || "NOL_OTROS",
      mensual: esNeto(item) ? netoEscrito(item) : item.mensual,
      montoEs: esNeto(item) ? "neto" : "bruto",
      tipo: item.tipo,
      fuente: item.fuente || "",
      capital: item.capital || "",
      tasa: item.tasa || "",
      tasaModo: item.tasaModo || "anual",
      moneda: item.moneda || "COP",
      owner: item.owner || "",
      aportePension: aportePensionForm,
      aporteSalud: aporteSaludForm,
      // Commit IBC: leer modo persistido (default "valor" para items legacy)
      aportePensionModo: item.aportes?.pensionModo || "valor",
      aportePensionSmmlv: item.aportes?.pensionSmmlv ? String(item.aportes.pensionSmmlv) : "",
      aporteSaludModo: item.aportes?.saludModo || "valor",
      aporteSaludSmmlv: item.aportes?.saludSmmlv ? String(item.aportes.saludSmmlv) : "",
      // Commit 4 Tarea 3: leer tipoVinculacion (default "ordinario" para items legacy
      // que no tenían el campo). Solo aplica a Salario.
      tipoVinculacion: item.tipoVinculacion || "ordinario",
      // Sesión 28-abr-2026: leer retencionConfig (default = aplica:true sin tasa custom)
      retencionAplica: item.retencionConfig?.aplica !== false,
      retencionTasaCustom: item.retencionConfig?.tasaCustom != null
        ? String(item.retencionConfig.tasaCustom * 100)  // 0.07 → "7"
        : "",
      // Fase 2 flujo anual (18-jul-2026): preservar frecuencia y mes de pago
      frecuencia: item.frecuencia || "mensual",
      mesPago: Number(item.mesPago) || 1,
      // Fase 4 flujo anual (18-jul-2026): preservar rango de vigencia
      desdeMes: Number(item.desdeMes) || 1,
      hastaMes: Number(item.hastaMes) || 12,
      // UX FIX 2 (19-jul-2026): flag persistido del modo de vigencia
      vigenciaModo: item.vigenciaModo,
      desdeAnio: item.desdeAnio ? String(item.desdeAnio) : "", finAnio: item.finAnio ? String(item.finAnio) : "", finMes: item.finMes ? String(item.finMes) : "",
      // Fase Variable (18-jul-2026 noche): preservar array de montos mensuales
      montosMensuales: esNeto(item) ? getMontosMensuales(item).map((v) => Math.round(v / (Number(item.brutoFactor) || 1))) : getMontosMensuales(item),
    });
    setEditId(item.id); setShowForm(true);
    // UX iter 4 (18-jul-2026 noche): detectar el template correcto según el
    // tipo del item existente. Antes forzaba modo "avanzado" que mostraba
    // TODOS los chips redundantes. Ahora respeta el tipo original.
    const tplDetectado = detectarTemplate(item);
    setTemplateElegido(tplDetectado);
    // UX iter 5 (18-jul-2026 noche): estado inicial de los accordions al editar:
    //   • Aportes: abierto para Salarios (donde suelen personalizar), cerrado para el resto
    //   • Tributaria: abierto si el user tiene propietario fiscal o categoría no-default
    // Si es un salario/honorarios, mantener modo simple para no confundir
    // (ellos siempre son mensuales, sin modoIngreso ni vigencia).
  };

  

  // Banner contextual de warnings fiscales para esta sección.
  // Lista los items específicos sin clasificación o con problemas, con CTA "Editar →"
  // que abre el modal del item directamente.
  const _rawWarnings = user ? getFiscalWarnings(user) : [];
  const _itemWarnings = _rawWarnings.filter(w => w.itemType === "ingreso" && w.itemId);
  // INGRESO_SIN_PROPIETARIO viene como warning agregado sin itemId — lo expandimos
  // a un warning por item para que cada ingreso sin owner aparezca en la lista.
  const _ingresosSinOwner = (ingresos || []).filter(i => !i._delCapital && (!i.owner || i.owner === ""));
  const _sinOwnerWarnings = _ingresosSinOwner.map(i => ({
    itemId: i.id,
    itemConcepto: i.nombre,
    severity: "error",
    code: "INGRESO_SIN_PROPIETARIO",
    message: "Ingreso sin propietario asignado — no se incluye en el cálculo de Impuestos",
    accionSugerida: "Asigna un propietario",
  }));
  const fiscalWarnings = [..._sinOwnerWarnings, ..._itemWarnings];
  const ingresoItemsById = Object.fromEntries((ingresos || []).map(i => [i.id, i]));
  // Map para badges en rows: itemId → array de warnings (color por max severity)
  const warningsByItemId = new Map();
  fiscalWarnings.forEach(w => {
    if (!w.itemId) return;
    if (!warningsByItemId.has(w.itemId)) warningsByItemId.set(w.itemId, []);
    warningsByItemId.get(w.itemId).push(w);
  });

  return (
    <div>
      <PageHeader
        label="Ingresos"
        title="Tus fuentes"
        subtitle={`${activos.length}${activos.length !== allItems.length ? ` de ${allItems.length}` : ""} fuente${activos.length !== 1 ? "s" : ""} activa${activos.length !== 1 ? "s" : ""} · Total: ${fm(totalMes)}/mes${totalExtrasAño > 0 ? ` · más ${fm(totalExtrasAño)} de ingresos únicos este año` : ""}`}
        rightSlot={<>
          {onImport && <button onClick={onImport}
            title="Cargar ingresos desde una tabla de Excel"
            style={{ background: "rgba(59,130,246,0.12)", color: "#3b82f6", border: "1px solid rgba(59,130,246,0.25)", padding: "10px 18px", borderRadius: 999, cursor: "pointer", fontWeight: 700, fontSize: 13 }}>
            Subir Excel
          </button>}
          <button onClick={() => exportIngresosExcel(activos, owners, trm)}
            title="Bajar Excel: detalle + resumen por categoría"
            style={{ background: "transparent", color: "var(--fp-txt)", border: "1px solid rgba(var(--fp-ink),0.15)", padding: "10px 18px", borderRadius: 999, cursor: "pointer", fontWeight: 600, fontSize: 13 }}>
            Bajar Excel
          </button>
          <button onClick={() => exportIngresosPDF(activos, owners, trm)}
            title="Bajar PDF: resumen, detalle y desglose por categoría"
            style={{ background: "transparent", color: "var(--fp-txt)", border: "1px solid rgba(var(--fp-ink),0.15)", padding: "10px 18px", borderRadius: 999, cursor: "pointer", fontWeight: 600, fontSize: 13 }}>
            Bajar PDF
          </button>
          <button onClick={() => { setEditId(null); setForm(INITIAL_FORM); setModoIngreso("porPago"); setTemplateElegido(null); setShowForm(true); }}
            style={{ background: T.green, color: "#000", border: "none", padding: "10px 22px", borderRadius: 999, cursor: "pointer", fontWeight: 700, fontSize: 13 }}>
            + Agregar
          </button>
        </>}
      />
      <ConfirmarIngresos ingresos={items} fmt={fm} onMarcar={(idx, v) => onUpdate(items.map((x, n) => (n === idx ? { ...x, rentaPasiva: v } : x)))} />
      <RevisarBrutoNeto items={items.filter((i) => !i._delCapital)} owners={owners} fm={fm} onUpdate={onUpdate} puedeEditar={() => guardEdit(role)} />

      {/* Banner contextual: warnings fiscales de esta sección con lista navegable */}
      {fiscalWarnings.length > 0 && (
        <div style={{ marginBottom: 16, padding: "12px 16px", border: "1px solid " + T.border, borderRadius: 12 }}>
          {/* 31-oct-2026 (crítica de diseño): una sola línea con «Revisar»; la lista se abre al pedirla. */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ width: 8, height: 8, borderRadius: 999, background: "#f59e0b", flexShrink: 0 }} />
            <div style={{ fontSize: 14, fontWeight: 500, color: T.txt, flex: 1 }}>
              {fiscalWarnings.length} ingreso{fiscalWarnings.length !== 1 ? "s" : ""} por revisar para que tu impuesto quede bien calculado
            </div>
            <button type="button" onClick={() => setVerRevisar((v) => !v)} style={{ background: "transparent", border: "1px solid " + T.border, borderRadius: 8, padding: "6px 12px", color: T.txt, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{verRevisar ? "Cerrar" : "Revisar"}</button>
          </div>
          {verRevisar && <>
          <div style={{ fontSize: 13, color: T.txt3, margin: "10px 0", lineHeight: 1.5 }}>
            Estos ítems afectan el cálculo de Impuestos. Revísalos y edítalos para mayor precisión.
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {fiscalWarnings.slice(0, 6).map((w, idx) => {
              const item = ingresoItemsById[w.itemId];
              if (!item) return null;
              const colorBySev = w.severity === "error" ? "#ff5000" : (w.severity === "warning" ? "#f59e0b" : "#3b82f6");
              return (
                <div key={"fw_" + idx} style={{ display: "flex", alignItems: "center", gap: 8, padding: "8px 10px", background: "rgba(var(--fp-hundir),0.2)", border: "1px solid " + T.border, borderRadius: 8 }}>
                  <span style={{ width: 6, height: 6, borderRadius: 3, background: colorBySev, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 12, color: T.txt, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {item.nombre || w.itemConcepto || "(sin nombre)"} {item.mensual > 0 && <span style={{ color: T.txt3, fontWeight: 400, fontFamily: "monospace" }}>· {fm(item.mensual)}/mes</span>}
                    </div>
                    <div style={{ fontSize: 11, color: T.txt3, lineHeight: 1.4, marginTop: 2 }}>{w.message || w.accionSugerida}</div>
                  </div>
                  <button onClick={() => handleEdit(item)} style={{ padding: "5px 10px", background: T.bg3, border: "1px solid " + T.border, borderRadius: 6, color: T.green, cursor: "pointer", fontSize: 11, fontWeight: 600, flexShrink: 0 }}>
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
      <SimToggleInfo total={allItems.length} activos={activos.length} moduloNombre="un ingreso" />

      {/* Commit 11 Tarea 3: Notificacion visible sobre auto-creacion de cesantias.
          Aparece despues de guardar un salario y se cierra con la X. Resuelve el
          reporte: 'agrego un salario y no agrego cesantias por defecto' — el sistema
          si actua, pero el usuario no veia feedback. Ahora el feedback es explicito. */}
      {cesantiasNotif && (
        <div style={{
          background: cesantiasNotif.tipo === "creada" ? "rgba(0,200,5,0.08)" : "rgba(59,130,246,0.06)",
          border: `1.5px solid ${cesantiasNotif.tipo === "creada" ? "rgba(0,200,5,0.3)" : "rgba(59,130,246,0.25)"}`,
          borderRadius: 10,
          padding: "12px 14px",
          marginBottom: 16,
          position: "relative",
          fontSize: 12,
          color: cesantiasNotif.tipo === "creada" ? T.green : T.txt2,
          lineHeight: 1.5,
        }}>
          <button onClick={() => setCesantiasNotif(null)} aria-label="Cerrar"
            style={{ position: "absolute", top: 8, right: 10, background: "transparent", border: "none", color: T.txt3, fontSize: 18, cursor: "pointer", lineHeight: 1, padding: 4 }}>×</button>
          <div style={{ paddingRight: 24 }}>{cesantiasNotif.mensaje}</div>
        </div>
      )}

      {/* KPIs */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginBottom: 20 }}>
        {[{ l: `Entra en ${_MESES_L[_mesHoy - 1]}`, v: fm(totalEsteMes), c: T.green },
          { l: "Promedio mensual del año", v: fm(totalMes), c: T.blue },
          { l: "Total del año", v: fm(totalMes * 12 + totalExtrasAño), c: T.blue },
          { l: "Fijos", v: fm(fijos), c: T.txt }].map((m) => (
          <div key={m.l} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: "16px 20px" }}>
            <div style={{ fontSize: 11, color: T.txt3, fontWeight: 600 }}>{m.l}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: m.c, marginTop: 4 }}>{m.v}</div>
          </div>
        ))}
      </div>

      {/* 31-oct-2026 — Lo que depende de tu trabajo contra lo que no. */}
      <CorteTrabajo T={T} fm={fm} r={corteTrabajo(activos, trm)} />

      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 16 }}>
        {/* Table with checkboxes */}
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, overflow: "hidden" }}>
          <div style={{ overflowX: "auto" }}>
            {/* 26-jul-2026 (Santiago): misma barra del dashboard, agrupando por
                categoría DIAN — que es como el motor fiscal ya piensa los
                ingresos, y lo que determina cómo tributan. */}
            {(() => {
              const grupos = {};
              activos.forEach(i => {
                const c = claseIngreso(i); const k = c.icono + " " + c.nombre; // misma agrupación que la lista
                grupos[k] = (grupos[k] || 0) + montoPromedioMensual(i) * (i.moneda === "USD" ? (trm || 4200) : 1);
              });
              const datos = Object.entries(grupos).map(([name, value]) => ({ name, value })).filter(d => d.value > 0);
              if (datos.length < 2) return null;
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
              total={items.length} filtrados={allItems.length} />
            <FiltroListado owners={owners || []} titular={titularFiltro} onTitular={setTitularFiltro} T={T}
              hayCerrados={Object.values(cerrados).some(Boolean)} onAlternar={() => setCerrados(Object.values(cerrados).some(Boolean) ? {} : Object.fromEntries(CLASES_INGRESO.map((c) => ["__h_" + c.id, true])))} />
            <table className="fp-tm fp-tm-ing" style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, color: T.txt }}>
              <thead><tr>
                {/* 3-nov-2026: lo que entra este mes y el promedio del año, como en Egresos. */}
                {["Nombre", "Categoría", "Tipo", `Este mes (${_MESES_L[_mesHoy - 1]})`, "Promedio del año", "Capital / Fuente", "On/Off"].map((h, k) => (
                  <th key={h || k} style={{ padding: "12px 14px", textAlign: k === 3 || k === 4 ? "right" : "left", whiteSpace: "nowrap", color: T.txt3, fontWeight: 600, fontSize: 11, borderBottom: `1px solid ${T.border}` }}>{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {allItems.length === 0 ? (
                  <tr><td colSpan={8} style={{ padding: 0 }}>
                    <div style={{padding:"40px 32px",textAlign:"center"}}>
                      <div style={{fontSize:40,marginBottom:12}}></div>
                      <h3 style={{fontSize:18,fontWeight:700,margin:"0 0 8px",color:T.txt}}>Agrega tus ingresos mensuales</h3>
                      <p style={{fontSize:13,color:T.txt3,maxWidth:420,margin:"0 auto 20px",lineHeight:1.6}}>Registra todo lo que recibes cada mes: salario, arriendos, rendimientos, dividendos, freelance. <strong style={{color:T.txt2}}>No incluyas cuotas de créditos</strong> — esas van en Deudas.</p>
                      <DosFormasCargar singular="ingreso" plural="ingresos" onManual={()=>{setEditId(null); setForm(INITIAL_FORM); setModoIngreso("porPago"); setTemplateElegido(null); setShowForm(true);}} onExcel={onImport||null} />
                      <div style={{background:T.bg3,borderRadius:12,padding:"16px 20px",maxWidth:400,margin:"0 auto",textAlign:"left"}}>
                        <div style={{fontSize:12,fontWeight:700,color:T.txt3,marginBottom:8,letterSpacing:1}}>Así puede verse tu Excel (es solo un ejemplo)</div>
                        <table style={{width:"100%",fontSize:12,color:T.txt2}}>
                          <thead><tr style={{borderBottom:"1px solid "+T.border}}><th style={{padding:"4px 8px",textAlign:"left",color:T.txt3}}>Nombre</th><th style={{textAlign:"right",padding:"4px 8px",color:T.txt3}}>Monto/mes</th><th style={{padding:"4px 8px",color:T.txt3}}>Categoría</th></tr></thead>
                          <tbody>
                            <tr><td style={{padding:"4px 8px"}}>Salario empresa</td><td style={{textAlign:"right",padding:"4px 8px"}}>$8,500,000</td><td style={{padding:"4px 8px"}}>Salario</td></tr>
                            <tr><td style={{padding:"4px 8px"}}>Arriendo apto</td><td style={{textAlign:"right",padding:"4px 8px"}}>$3,200,000</td><td style={{padding:"4px 8px"}}>Arriendo</td></tr>
                            <tr><td style={{padding:"4px 8px"}}>Dividendos ETF</td><td style={{textAlign:"right",padding:"4px 8px"}}>$850,000</td><td style={{padding:"4px 8px"}}>Dividendos</td></tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </td></tr>
                ) : conEncabezados(separarPorLimite(allItems, plan).visibles).map((item) => (
                  item.__cat ? (
                    <tr key={item.id} onClick={() => setCerrados((c) => ({ ...c, [item.id]: !c[item.id] }))} title={cerrados[item.id] ? "Ver los ítems" : "Ocultar los ítems"} style={{ background: (colorClase[item.__cat] || "#64748b") + "1f", cursor: "pointer" }}>
                      <td colSpan={9} style={{ padding: "11px 14px", borderLeft: `4px solid ${colorClase[item.__cat] || "#64748b"}`, borderTop: `1px solid ${T.border}`, borderBottom: `1px solid ${T.border}` }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: T.txt }}>
                            <span style={{ color: T.txt3, marginRight: 6, display: "inline-block", width: 10 }}>{cerrados[item.id] ? "▸" : "▾"}</span>{item.__cat} <span style={{ color: T.txt3, fontWeight: 500 }}>· {item.__n}</span>
                          </span>
                          <span style={{ fontSize: 13, fontWeight: 700, color: T.green, fontFamily: "monospace" }}>
                            {item.__sub > 0 ? <>
                            {fm(item.__subMes)} <span style={{ color: T.txt3, fontWeight: 500 }}>este mes · prom. {fm(item.__sub)}</span>
                            <span style={{ color: T.txt3, fontWeight: 500, marginLeft: 6 }}>{fmtPctEs(item.__pct, 0)}</span>
                            </> : <>{fm(item.__extrasAño)} <span style={{ color: T.txt3, fontWeight: 500 }}>en el año · no se repite</span></>}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : (
                  <tr key={item.id} style={{ borderBottom: `1px solid ${T.border}`, background: "transparent" }}>
                    <td style={{ padding: "10px 14px" }}>
                      <div style={{fontWeight: 600, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap"}}>
                        {warningsByItemId.has(item.id) && (() => {
                          const ws = warningsByItemId.get(item.id);
                          const hasError = ws.some(w => w.severity === "error");
                          return (
                            <span
                              onClick={() => handleEdit(item)}
                              title={ws.map(w => "• " + (w.message || w.accionSugerida)).join("\n")}
                              style={{ fontSize: 13, cursor: "pointer", color: hasError ? "#ff5000" : "#f59e0b", flexShrink: 0 }}
                            ></span>
                          );
                        })()}
                        <span>{item.nombre}</span>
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
                                flexWrap: "wrap", // 1-ene-2027: en el celular, «termina en abril de 2027» baja a una segunda línea en vez de partir el rango
                                gap: 3,
                              }}
                            >
                              <span style={{ whiteSpace: "nowrap" }}>{badge.label}</span>
                              {badge.sub && <span style={{ opacity: 0.7, fontWeight: 500 }}>· {badge.sub}</span>}
                            </span>
                          );
                        })()}
                        {/* Chip Recibido/Pendiente: SOLO para pagos puntuales
                            (anual, único, semestral, trimestral). Los mensuales
                            son recurrentes y los VARIABLES se gestionan mes a
                            mes en su tabla (18-jul-2026 noche, Santiago: el
                            chip en variables confundía y no hacía nada). */}
                        {getFrecuencia(item) !== "mensual" && getFrecuencia(item) !== "variable" && (
                          <span
                            onClick={(e) => { e.stopPropagation(); togglePagoItem(item); }}
                            title={estaPagadoEnAño(item, añoActual) ? `Ya recibido en ${añoActual} — click para desmarcar` : `Aún no recibido en ${añoActual} — click para marcar como recibido`}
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
                            {/* 1-ene-2027: si su fecha de fin es antes del mes en que entra, este año ya no entra. */}
                            {estaPagadoEnAño(item, añoActual) ? `Recibido ${añoActual}` : ultimoMesPorFin(item, añoActual) < 12 && !(totalAnualItem(item) > 0) ? "Este año ya no entra" : `Pendiente ${añoActual}`}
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
                    <td style={{ padding: "10px 14px" }}><span style={{ background: T.greenDim, color: T.green, fontSize: 12, fontWeight: 600, padding: "2px 10px", borderRadius: 999 }}>{item.categoria}</span></td>
                    <td style={{ padding: "10px 14px" }}>{item.soloExtras ? <span style={{ background: "rgba(var(--fp-ink),0.06)", color: T.txt2, fontSize: 12, fontWeight: 600, padding: "2px 10px", borderRadius: 999 }}>único</span> : <span style={{ background: (item.tipo === "fijo" ? T.blue : T.orange) + "15", color: item.tipo === "fijo" ? T.blue : T.orange, fontSize: 12, fontWeight: 600, padding: "2px 10px", borderRadius: 999 }}>{item.tipo}</span>}</td>
                    {(() => {
                      // Este mes: lo que de verdad entra en el mes en curso (vigencia, variables,
                      // primas y bonos en su mes). Si no entra nada este mes, se dice.
                      const fx = item.moneda === "USD" ? (trm || 4200) : 1;
                      const exI = extrasIngresoDelMes(item, _añoHoy, _mesHoy, trm);
                      const hoy = montoDelMes(item, _añoHoy, _mesHoy) * fx + exI, prom = (esPrimaBono(item) ? mensualPrimaBono(item) : promedioMesActivo(item)) * fx;
                      const distinto = prom > 0 && Math.abs(hoy - prom) / prom >= 0.03;
                      return (
                        <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "monospace" }}>
                          {hoy > 0
                            ? <div style={{ fontWeight: 700, color: T.txt }}>{fm(hoy)}{exI > 0 && <div style={{ fontSize: 11, color: T.txt3, fontWeight: 500 }}>ingreso único</div>}</div>
                            : <div style={{ fontSize: 12, color: T.txt3, fontFamily: "inherit" }}>{item.soloExtras ? (() => { const ms = []; for (let k = 1; k <= 12; k++) if (extrasIngresoDelMes(item, _añoHoy, k, trm) > 0) ms.push(k); const fut = ms.find((k) => k > _mesHoy); return fut ? `entra en ${_MESES_L[fut - 1]}` : ms.length ? `entró en ${_MESES_L[ms[ms.length - 1] - 1]}` : "no entra este año"; })() : "no entra este mes"}</div>}
                          {distinto && hoy > 0 && <div style={{ fontSize: 11, fontWeight: 500, marginTop: 2, color: hoy > prom ? T.green : T.orange }}>{hoy > prom ? "▲" : "▼"} {fmtPctEs(Math.abs(hoy - prom) / prom * 100, 0)} vs. promedio</div>}
                        </td>
                      );
                    })()}
                    <td style={{ padding: "10px 14px", textAlign: "right", fontFamily: "monospace" }}>
                      {item.soloExtras ? <div style={{ fontWeight: 600, color: T.txt2 }}>{fm(extrasIngresoDelAño(item, _añoHoy, trm))}<div style={{ fontSize: 11, color: T.txt3, fontWeight: 500 }}>{(() => { const ms = []; for (let k = 1; k <= 12; k++) if (extrasIngresoDelMes(item, _añoHoy, k, trm) > 0) ms.push(k); return ms.length === 1 ? `una vez, en ${_MESES_L[ms[0] - 1]}` : `en ${ms.length} meses · no se repite`; })()}</div></div> :
                      <div style={{ fontWeight: 600, color: T.txt2 }}>
                        {/* 25-jul-2026: en variables usamos el promedio de meses
                            ACTIVOS, no item.mensual (que el motor ignora para
                            esa frecuencia y confundía la lectura). */}
                        {esPrimaBono(item) ? fm(item.moneda==="USD" ? mensualPrimaBono(item)*(trm||4200) : mensualPrimaBono(item)) : fm(item.moneda==="USD" ? promedioMesActivo(item)*(trm||4200) : promedioMesActivo(item))}
                        {esPrimaBono(item) && <div data-testid="nota-prima-bono" style={{ fontSize: 11, color: T.txt3, fontWeight: 500 }}>{notaPrimaBono(item)}</div>}
                        {esPrimaBono(item) && item.revisarFrecuencia && <div data-testid="revisar-prima-bono" style={{ fontSize: 11, color: "#f59e0b", fontWeight: 600 }}>{textoRevisarPrima(item)}</div>}
                        {debeSugerirPrimaBono(item) && <div data-testid="sugerir-prima-bono" style={{ fontSize: 11, color: "#f59e0b", fontWeight: 600, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                          <span>{MARCA_SUGERIR_PRIMA}</span>
                          <button type="button" data-testid="sugerir-prima-editar" onClick={(e) => { e.stopPropagation(); handleEdit(item); }} style={{ fontSize: 11, padding: "2px 8px", borderRadius: 6, border: "1px solid #f59e0b", background: "transparent", color: "#f59e0b", cursor: "pointer" }}>Revisar</button>
                          <button type="button" data-testid="sugerir-prima-descartar" onClick={(e) => { e.stopPropagation(); descartarSugerenciaPrima(item); }} style={{ fontSize: 11, padding: "2px 8px", borderRadius: 6, border: "1px solid rgba(var(--fp-ink),0.15)", background: "transparent", color: "var(--fp-txt2)", cursor: "pointer" }}>Es mensual, dejarlo así</button>
                        </div>}
                        {item.moneda==="USD" && <span style={{fontSize:11,color:T.txt3,marginLeft:4}}>USD ${Math.round(promedioMesActivo(item)).toLocaleString("es-CO")}</span>}
                      </div>}
                      {!item.soloExtras && extrasIngresoDelAño(item, _añoHoy, trm) > 0 && <button type="button" title="Ver, corregir o quitar" onClick={(e) => { e.stopPropagation(); setExtraIng(item.id); }} style={{ display: "block", marginLeft: "auto", background: "none", border: "none", padding: 0, fontSize: 11, color: T.txt3, fontWeight: 500, marginTop: 2, cursor: "pointer", textDecoration: "underline dotted", fontFamily: "inherit" }}>+ {fm(extrasIngresoDelAño(item, _añoHoy, trm))} único este año</button>}
                      {/* Subtítulo con total anual solo si NO es mensual todo el año */}
                      {(() => {
                        if (item.soloExtras) return null;
                        const badge = labelVigenciaBadge(item);
                        if (!badge || badge.soloFin) return null;
                        const total = totalAnualItem(item);
                        const vacios = mesesVaciosFuturos(item);
                        const totalCop = item.moneda === "USD" ? total * (trm || 4200) : total;
                        return (
                          <div style={{ fontSize: 11, color: T.txt3, fontWeight: 500, marginTop: 2 }}>
                            {fm(totalCop)}/año
                            {/* 20-sep-2026 (Santiago: "cuando prendo o apago un item
                                en ingresos no cambia el valor de lo que ingresaría en
                                el mes de sept"). No era un bug: el ítem que probaba
                                tenía vigencia Oct-Dic, así que septiembre no podía
                                cambiar.
                                El problema es que el monto mensual se muestra igual de
                                grande para todos, así que un ingreso que NO entra este
                                mes parece que sí. La etiqueta de vigencia estaba, pero
                                obliga a hacer la cuenta mental de si el mes en curso
                                cae dentro del rango.
                                Ahora se dice directo. */}
                            {(() => {
                              const desde = Number(item.desdeMes) || 1;
                              // 1-ene-2027: si tiene fecha de fin este año, después de ese mes tampoco entra.
                              const hasta = Math.min(Number(item.hastaMes) || 12, ultimoMesPorFin(item, _añoHoy));
                              if (_mesHoy >= desde && _mesHoy <= hasta) return null;
                              return (
                                <span style={{ color: "#f59e0b", marginLeft: 6 }}>
                                  · no entra en {_MESES_L[_mesHoy - 1]}
                                </span>
                              );
                            })()}
                            {/* 25-jul-2026: antes el motor rellenaba solo los meses
                                futuros vacíos con un promedio inventado. Ahora van
                                en $0 — y se avisa, para que sea decisión y no sorpresa. */}
                            {vacios > 0 && (
                              <div style={{ color: "#f59e0b", marginTop: 1 }}>
                                {vacios} {vacios === 1 ? "mes sin monto va" : "meses sin monto van"} en $0
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td style={{ padding: "10px 14px", color: T.txt3, fontSize: 12 }}>{item._delCapital ? <span data-testid="ing-del-capital">{item._delCapital.tipo === "aporta" ? "lo que le inviertes" : "inversión nueva"} con tu capital de {item._delCapital.anio}</span> : item.desdePatrimonio ? <span style={{ color: T.blue }}>viene de Patrimonio</span> : item.capital > 0 ? "$" + Math.round(item.capital).toLocaleString("es-CO") + (item.tasa ? " • " +fmtTasaEs(item.tasa)+"" : "") : item.fuente || "—"}</td>
                    {/* 1-ene-2027: la renta de lo que inviertes con tu capital no se prende, edita ni borra aquí: se cambia donde se decidió. */}
                    {item._delCapital ? <td style={{ padding: "10px 14px", whiteSpace: "nowrap" }}><button type="button" data-testid="ing-ir-a-capital" onClick={() => onIrACapital && onIrACapital(item._delCapital.anio)} style={{ background: "none", border: "none", padding: 0, color: T.txt2, fontSize: 12, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit" }}>Cambiar en Resultado {item._delCapital.anio}</button></td> :
                    <td style={{ padding: "10px 14px", whiteSpace: "nowrap" }}><div style={{display:"flex",alignItems:"center",gap:4}}>
                      <button onClick={() => { if (!guardEdit(role)) return; const upd = items.map(x => x.id === item.id ? {...x, sim: !(item.sim!==false)} : x); onUpdate(upd); }} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 14, padding: "2px 6px" }} title={item.sim===false?"Mostrar en simulador":"Ocultar del simulador"}><Interruptor on={item.sim!==false} /></button>
                      <MenuFila onEditar={() => { if (item.desdePatrimonio) { if (onIrAPatrimonio) { onIrAPatrimonio(item.activoId); return; } avisar("Este ingreso nace de un activo: edítalo en Patrimonio (cuánto vale, cuánto paga y cuándo)."); return; } handleEdit(item); }} onEliminar={() => { if (!guardEdit(role)) return; confirmar("¿Eliminar este registro?").then((ok) => { if (ok) onUpdate(items.filter((i) => i.id !== item.id)); }); }} editarTitulo={item.desdePatrimonio ? "Editar en Patrimonio" : "Editar"} /></div>
                    </td>}
                  </tr>
                  )
                ))}
              </tbody>
            </table>
          {/* 26-jul-2026 — Límite del plan gratuito (10 por sección).
              Los bloqueados NO se excluyen de ningún total: se quita el acceso al
              detalle, no se falsea el número. Ver src/lib/limitePlan.js. */}
          {(() => {
            const b = separarPorLimite(allItems, plan).bloqueados;
            if (!b.length) return null;
            return <BloqueadosPorPlan cantidad={b.length} monto={b.reduce((s,i)=>s+promedioMesActivo(i),0)}
              fmt={fm} T={T} onUpgrade={onUpgrade} que="ingresos" />;
          })()}
          </div>
        </div>

      </div>

      {/* Form Modal */}
      {showForm && (
        <div onClick={() => setShowForm(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", backdropFilter: "blur(8px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 12, width: "100%", maxWidth: 520, maxHeight: "90vh", overflowY: "auto", padding: 32 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
              <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{editId ? "Editar Ingreso" : "Agregar Ingreso"}</h3>
              <button onClick={() => setShowForm(false)} style={{ background: "none", border: "none", color: T.txt3, cursor: "pointer", fontSize: 18 }}>✕</button>
            </div>
            {/* 13-ago-2026 (Santiago): "uno deberia poder elegir la categoria
                para que de acuerdo a eso se muestre el respectivo formulario;
                voy a registrar un arriendo y ya esta todo en modo salario".
                El primer paso preguntaba por FRECUENCIA ("cada mes", "una vez
                al ano") y el formulario arrancaba con categoria "Salario" fija
                por defecto, asi que quien iba a cargar un arriendo entraba en
                modo nomina sin haberlo pedido nunca. Ahora la primera pregunta
                es QUE es el ingreso, que es la que gobierna el resto del
                formulario. La frecuencia se elige adentro, donde corresponde. */}
            {!templateElegido ? (
              <CategoriaSelector
                tokens={T}
                cats={CATS}
                onSelect={(catValue) => {
                  setForm((p) => {
                    const nf = { ...p, categoria: catValue,
                      fiscalCode: DEFAULT_FISCAL_CODE[catValue] || "NOL_OTROS" };
                    if (catValue === "Prima/Bono") { nf.frecuencia = "anual"; nf.mesPago = new Date().getMonth() + 1; }
                    // Mismo prefill de aportes que ya hacia el selector de
                    // Categoria DIAN del formulario, para no perder la ayuda.
                    const m = Number(p.mensual) || 0;
                    if (catValue === "Salario" && m > 0) {
                      if (!p.aportePension) nf.aportePension = String(Math.round(m * 0.04));
                      if (!p.aporteSalud)   nf.aporteSalud   = String(Math.round(m * 0.04));
                    }
                    return nf;
                  });
                  setModoIngreso("porPago");
                  // Se entra con la plantilla mas completa: es la unica cuyos
                  // camposVisibles incluyen el selector de frecuencia, que es
                  // justamente lo que ahora se decide dentro del formulario.
                  setTemplateElegido(TEMPLATE_COMPLETO);
                }}
                onCancel={() => setShowForm(false)}
                onUnico={() => { setShowForm(false); setExtraIng(editId ? { convertir: editId } : "nuevo"); }}
                editando={!!editId}
              />
            ) : (
              <>
                {/* Badge del template elegido + link para cambiar */}
                {/* UX iter 4: badge del template visible también al editar
                    (para que el user pueda cambiar el tipo si quiere). */}
                {templateElegido && templateElegido.id !== "avanzado" && (
                  <div style={{ background: T.bg3, borderRadius: 10, padding: "10px 14px", marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                      <span style={{ fontSize: 20 }}>{templateElegido.emoji}</span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 11, color: T.txt3, letterSpacing: 0.5, fontWeight: 700 }}>Tipo elegido</div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: T.txt, marginTop: 1 }}>{templateElegido.titulo("ingreso")}</div>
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
              {/* Photo scan option */}
              <div style={{gridColumn:"1/-1",background:"rgba(59,130,246,0.06)",border:"1px dashed rgba(59,130,246,0.3)",borderRadius:10,padding:"12px 14px",marginBottom:4,textAlign:"center",cursor:"pointer"}} onClick={()=>{if(!scanning)scanImage()}}>
                {scanning ? <div style={{fontSize:12,color:"#3b82f6"}}>Leyendo documento...</div> : <>
                  <div style={{fontSize:12,fontWeight:600,color:"#3b82f6"}}>¿Tienes un extracto, certificado o recibo?</div>
                  <div style={{fontSize:11,color:"var(--fp-txt3)",marginTop:2}}>Sube una foto o PDF y los campos se llenan automáticamente</div>
                </>}
              </div>
              <div style={{ gridColumn: "1/-1" }}><In l="Nombre" value={form.nombre} onChange={(v) => setForm((p) => ({ ...p, nombre: v }))} placeholder="Ej: Rapicredit fondeo, Salario, Arriendo casa" /></div>
              {/* 6-dic-2026 (Luis: «que la app lleve de la mano»). Origen patrimonial del ingreso (antes un desplegable al final, solo con activos cargados
                  y con «No proviene de un activo» como respuesta por defecto). Ahora es una pregunta arriba, con sugerencia por nombre (nunca conecta sola);
                  en un arriendo pregunta «¿De qué propiedad sale?» en vez de dar por hecho que no sale de un activo. Es opcional. */}
              <PreguntaActivo tipo="ingreso" activos={user?.inv || []} activoId={form.activoId || ""} sinActivo={form.sinActivo === true}
                nombre={form.nombre} categoria={form.categoria} esArriendo={form.categoria === "Arriendo" || /^NOL_ARRIENDO/.test(String(form.fiscalCode || ""))}
                T={T} onChange={(patch) => setForm((p) => ({ ...p, ...patch }))} onCrearActivo={onIrAPatrimonio ? () => onIrAPatrimonio() : undefined} />

              {/* UX Opción A (18-jul-2026 noche): Clasificación tributaria PLANA
                  y compacta al pie. Sin accordion, separador discreto arriba,
                  campos directos, sin explicación redundante. */}
              <div style={{ gridColumn: "1/-1", borderTop: "1px solid rgba(var(--fp-ink),0.06)", paddingTop: 10, marginTop: 6 }}>
                <div style={{fontSize:12,fontWeight:600,color:T.txt3,marginBottom:8,letterSpacing:"0.03em"}}>
                  Clasificación tributaria <span style={{color:T.txt3,fontWeight:400,opacity:0.7}}>(opcional)</span>
                </div>
              </div>

              <div style={{ gridColumn: "1/-1" }}><In l="Categoría DIAN" value={form.categoria} onChange={(v) => setForm((p) => {
                const nf = { ...p, categoria: v, fiscalCode: DEFAULT_FISCAL_CODE[v] || "NOL_OTROS" };
                if (v === "Prima/Bono") { nf.frecuencia = "anual"; nf.mesPago = new Date().getMonth() + 1; }
                // Commit 1.5: si cambia a Salario y ya hay bruto pero no aportes, prefill 4%+4%
                const m = Number(p.mensual) || 0;
                if (v === "Salario" && m > 0) {
                  if (!p.aportePension) nf.aportePension = String(Math.round(m * 0.04));
                  if (!p.aporteSalud)   nf.aporteSalud   = String(Math.round(m * 0.04));
                }
                return nf;
              })} options={CATS} /></div>

              {FISCAL_SUBOPTIONS[form.categoria] && (
                <div style={{ gridColumn: "1/-1", background: "rgba(245,158,11,0.04)", border: "1px solid rgba(245,158,11,0.2)", borderRadius: 10, padding: "12px 14px", marginTop: 4 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: "#f59e0b", marginBottom: 8 }}>{FISCAL_SUBOPTIONS[form.categoria].question}</div>
                  <select
                    value={form.fiscalCode}
                    onChange={(e) => setForm((p) => ({ ...p, fiscalCode: e.target.value }))}
                    style={{ width: "100%", background: T.bg3, border: "1px solid " + T.border, color: T.txt, padding: "10px 12px", borderRadius: 8, fontSize: 13, outline: "none", cursor: "pointer" }}
                  >
                    {FISCAL_SUBOPTIONS[form.categoria].options.map(o => <option key={o.v} value={o.v}>{o.l}</option>)}
                  </select>
                  <div style={{ fontSize: 11, color: "var(--fp-txt2)", marginTop: 6, lineHeight: 1.5 }}>{FISCAL_SUBOPTIONS[form.categoria].help}</div>
                </div>
              )}


              <div style={{ gridColumn: "1/-1" }}>
                {(() => {
                  // 5-nov-2026: la pregunta universal. Salario de empleado y lo de una
                  // sola vez se responden solos; lo dudoso queda sin responder.
                  const auto = grupoIngreso({ ...form, rentaPasiva: undefined });
                  const actual = grupoIngreso({ ...form, rentaPasiva: form.rentaPasiva === "si" ? true : form.rentaPasiva === "no" ? false : undefined });
                  const textoAuto = auto === "renta" ? "Sí, sigue llegando (según la categoría)"
                    : auto === "trabajo" ? "No: es salario de empleado"
                    : auto === "unica" ? "No: es de una sola vez"
                    : "Sin responder";
                  return (<>
                    <In l={PREGUNTA_RENTA.es} value={form.rentaPasiva || ""} onChange={(v) => setForm((p) => ({ ...p, rentaPasiva: v }))}
                      options={[
                        { v: "", l: textoAuto },
                        { v: "si", l: "Sí, sigue llegando aunque yo no trabaje" },
                        { v: "no", l: "No, depende de mi trabajo" },
                      ]} />
                    <div style={{ fontSize: 12, color: actual === "renta" ? T.green : actual === "pregunta" ? "#f59e0b" : T.txt3, marginTop: 6, lineHeight: 1.5 }}>{GRUPOS_INGRESO[actual].es}</div>
                  </>);
                })()}
              </div>
              <div style={{ gridColumn: "1/-1" }}><In l="Propietario fiscal" value={form.owner} onChange={(v) => setForm((p) => ({ ...p, owner: v }))} options={[{v:"",l:"— Sin asignar (no calcula impuesto)"},{v:"own_1",l:"Personal"},{v:"na",l:"N/A — No aplica (exterior)"},...(owners||[]).filter(o=>o.id!=="own_1").map(o=>({v:o.id,l:(o.type==="juridica"?"":"")+o.name}))]} /></div>
              <In l="Moneda" value={form.moneda} onChange={(v)=>setForm(p=>({...p,moneda:v}))} options={["COP","USD"]} />

              {/* Fase Variable (18-jul-2026 noche): tabla de 12 meses cuando el
                  template es "Cambia mes a mes". Reemplaza al input MONTO normal. */}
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
                  "Mensual" = lo que llega cada mes / "Total del año" = suma anual.
                  Solo aparece si el template pide 'modoIngresoSimple' Y no es Salario. */}
              {mostrarCampo("modoIngresoSimple") && !["Salario","Honorarios","Prima/Bono"].includes(form.categoria) && (
                <div style={{gridColumn:"1/-1", marginBottom: 4}}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: T.txt3, letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
                    ¿El monto que vas a poner es...?
                  </label>
                  <div style={{ background: T.bg3, borderRadius: 10, padding: 5, display: "flex", gap: 5 }}>
                    <button type="button"
                      onClick={() => {
                        // Si viene de anual, dividir por meses activos para volver a mensual
                        if (modoIngreso === "anual") {
                          const activos = (form.hastaMes || 12) - (form.desdeMes || 1) + 1;
                          const nuevoM = Math.round((+form.mensual || 0) / activos);
                          setForm(p => ({ ...p, mensual: String(nuevoM) }));
                        }
                        setModoIngreso("porPago");
                      }}
                      style={{ flex: 1, padding: "10px 12px", borderRadius: 6, border: modoIngreso === "porPago" ? "1.5px solid #00c805" : "1px solid rgba(var(--fp-ink),0.06)", background: modoIngreso === "porPago" ? "rgba(0,200,5,0.08)" : "transparent", color: modoIngreso === "porPago" ? "#00c805" : T.txt3, fontSize: 12, fontWeight: modoIngreso === "porPago" ? 700 : 500, cursor: "pointer", lineHeight: 1.3 }}>
                      Mensual<br/>
                      <span style={{fontSize:11,opacity:0.7,fontWeight:500}}>Lo que llega cada mes</span>
                    </button>
                    <button type="button"
                      onClick={() => {
                        // Si viene de porPago, multiplicar por meses activos
                        if (modoIngreso === "porPago") {
                          const activos = (form.hastaMes || 12) - (form.desdeMes || 1) + 1;
                          const nuevoM = Math.round((+form.mensual || 0) * activos);
                          setForm(p => ({ ...p, mensual: String(nuevoM) }));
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

              {/* Toggle avanzado (por pago vs anual) — solo cuando el template es "avanzado" con frecuencia distinta a mensual */}
              {mostrarCampo("modoIngreso") && form.frecuencia !== "mensual" && !["Salario","Honorarios","Prima/Bono"].includes(form.categoria) && (
                <div style={{gridColumn:"1/-1", marginBottom: 4}}>
                  <label style={{ fontSize: 12, fontWeight: 600, color: T.txt3, letterSpacing: "0.06em", display: "block", marginBottom: 6 }}>
                    ¿Cómo conoces el monto?
                  </label>
                  <div style={{ background: T.bg3, borderRadius: 10, padding: 5, display: "flex", gap: 5 }}>
                    <button type="button"
                      onClick={() => {
                        if (modoIngreso === "anual") {
                          const factor = factorDeFrecuencia(form.frecuencia);
                          const nuevoM = Math.round((+form.mensual || 0) / factor);
                          setForm(p => ({ ...p, mensual: String(nuevoM) }));
                        }
                        setModoIngreso("porPago");
                      }}
                      style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: modoIngreso === "porPago" ? "1.5px solid #00c805" : "1px solid rgba(var(--fp-ink),0.06)", background: modoIngreso === "porPago" ? "rgba(0,200,5,0.08)" : "transparent", color: modoIngreso === "porPago" ? "#00c805" : T.txt3, fontSize: 12, fontWeight: modoIngreso === "porPago" ? 700 : 500, cursor: "pointer", lineHeight: 1.3 }}>
                      Por pago<br/>
                      <span style={{fontSize:11,opacity:0.7,fontWeight:500}}>(lo que llega cada vez)</span>
                    </button>
                    <button type="button"
                      onClick={() => {
                        if (modoIngreso === "porPago") {
                          const factor = factorDeFrecuencia(form.frecuencia);
                          const nuevoM = Math.round((+form.mensual || 0) * factor);
                          setForm(p => ({ ...p, mensual: String(nuevoM) }));
                        }
                        setModoIngreso("anual");
                      }}
                      style={{ flex: 1, padding: "8px 10px", borderRadius: 6, border: modoIngreso === "anual" ? "1.5px solid #00c805" : "1px solid rgba(var(--fp-ink),0.06)", background: modoIngreso === "anual" ? "rgba(0,200,5,0.08)" : "transparent", color: modoIngreso === "anual" ? "#00c805" : T.txt3, fontSize: 12, fontWeight: modoIngreso === "anual" ? 700 : 500, cursor: "pointer", lineHeight: 1.3 }}>
                      Total anual<br/>
                      <span style={{fontSize:11,opacity:0.7,fontWeight:500}}>(ingreso del año)</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Ocultar input MONTO cuando el template es variable (la tabla lo reemplaza) */}
              {!mostrarCampo("tablaMensual") && (
              <In l={(() => {
                // Label del input MONTO simplificado (18-jul-2026 noche):
                // Santiago: "deberia decir monto no monto mensual?" — tiene razón,
                // el template + toggle ya explican el modo. El label solo dice "Monto".
                // Excepciones:
                //  - Salario/Honorarios: preserva label BRUTO (fiscal crítico)
                //  - Modo avanzado con freq no-mensual: mantiene labelMontoSegunFrecuencia
                const isSalarioLike = ["Salario","Honorarios"].includes(form.categoria);
                if (isSalarioLike) return "Monto BRUTO mensual (antes de descuentos)";
                if (form.categoria === "Prima/Bono") return "Total que recibes en el año";
                const freq = form.frecuencia || "mensual";
                // Modo avanzado con freq no-mensual: mostrar label específico
                const esAvanzado = templateElegido?.id === "avanzado";
                if (esAvanzado && freq !== "mensual") {
                  if (modoIngreso === "anual") return "Total del año";
                  return `${labelMontoSegunFrecuencia(freq)}`;
                }
                // Templates simples: solo "Monto" (el toggle explica el modo)
                return "Monto";
              })()} value={form.mensual} onChange={(v) => {
                const nf = { mensual: v };
                const m = Number(v) || 0;
                const cap = Number(form.capital) || 0;
                const tas = Number(form.tasa) || 0;
                if (m > 0 && cap > 0) nf.tasa = String(Math.round((m * 12 / cap) * 1000) / 10);
                else if (m > 0 && tas > 0) {
                  // Fix: solo derivar capital si el resultado es razonable (> $10K).
                  // Si mensual es tan pequeño que el capital calculado sale < $10K,
                  // probablemente el usuario está tipeando y no quiere derivar nada.
                  const capCalc = Math.round((m * 12) / (tas / 100));
                  if (capCalc >= 10_000) nf.capital = String(capCalc);
                }
                // Commit 1.5: auto-prefill aportes obligatorios (4%+4%) para Salario.
                // Sólo rellena si el campo está vacío → no pisa valores editados por el usuario.
                if (form.categoria === "Salario" && m > 0) {
                  if (!form.aportePension) nf.aportePension = String(Math.round(m * 0.04));
                  if (!form.aporteSalud)   nf.aporteSalud   = String(Math.round(m * 0.04));
                }
                setForm(p => ({ ...p, ...nf }));
              }} type="number" placeholder={(() => {
                if (["Salario","Honorarios"].includes(form.categoria)) return "Monto en contrato, antes de retención y aportes";
                const freq = form.frecuencia || "mensual";
                if (freq === "mensual") return "¿Cuánto recibes al mes?";
                if (freq === "trimestral") return "¿Cuánto en cada trimestre?";
                if (freq === "semestral") return "¿Cuánto en cada semestre?";
                if (freq === "anual") return "¿Cuánto en total al año?";
                return "¿Monto del pago único?";
              })()} />
              )}
              {puedeSerNeto(form) && (() => {
                const neto = form.montoEs === "neto", ret = form.retencionAplica !== false;
                const ownerType = ((owners || []).find((o) => o.id === form.owner)?.type) || "natural";
                const m = Number(form.mensual) || 0;
                const seg = (on) => ({ flex: 1, minHeight: 36, borderRadius: 999, border: "none", background: on ? "var(--fp-txt)" : "transparent", color: on ? "var(--fp-bg)" : "var(--fp-txt2)", fontWeight: 600, fontSize: 13, cursor: "pointer" });
                const pct = (t) => (t * 100).toLocaleString("es-CO", { maximumFractionDigits: 2 }) + " %";
                const fila = (k, v, fuerte) => <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontWeight: fuerte ? 700 : 400 }}><span>{k}</span><span style={{ fontVariantNumeric: "tabular-nums" }}>{v}</span></div>;
                let cuenta = null;
                if (m > 0 && esSalario(form)) {
                  const d = desgloseSalario(neto ? { neto: m, retiene: ret } : { bruto: m, retiene: ret });
                  cuenta = (<>{fila("Salario (lo que ganas)", fm(d.bruto), !neto)}{fila("− Salud", fm(d.salud))}{fila("− Pensión" + (d.pension > d.salud + 1 ? " y solidaridad" : ""), fm(d.pension))}{fila(`− Retención${d.tasaRet ? ` (${pct(d.tasaRet)})` : ""}`, fm(d.retencion))}{fila("= Te consignan", fm(d.neto), neto)}</>);
                } else if (m > 0) {
                  const t = ret ? tasaParaNeto(form, ownerType, m) : 0, bruto = neto ? m * factorBruto(t) : m;
                  cuenta = (<>{fila("Lo que ganas", fm(bruto), !neto)}{fila(`− Retención${t ? ` (${pct(t)})` : ""}`, fm(bruto * t))}{fila("= Te llega", fm(bruto * (1 - t)), neto)}</>);
                }
                return (
                  <div data-testid="ing-monto-es" style={{ gridColumn: "1/-1", display: "flex", flexDirection: "column", gap: 8 }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                      <div style={{ flex: "2 1 300px", display: "flex", flexDirection: "column", gap: 6 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--fp-txt2)" }}>Este valor es</div>
                        <div style={{ display: "flex", gap: 3, padding: 3, border: "1px solid var(--fp-border, #333)", borderRadius: 999 }}>
                          <button type="button" aria-pressed={!neto} onClick={() => setForm((p) => ({ ...p, montoEs: "bruto" }))} style={seg(!neto)}>Lo que gano</button>
                          <button type="button" aria-pressed={neto} onClick={() => setForm((p) => ({ ...p, montoEs: "neto" }))} style={seg(neto)}>Lo que me llega a la cuenta</button>
                        </div>
                      </div>
                      <div style={{ flex: "1 1 180px", display: "flex", flexDirection: "column", gap: 6 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--fp-txt2)" }}>¿Te retienen?</div>
                        <div style={{ display: "flex", gap: 3, padding: 3, border: "1px solid var(--fp-border, #333)", borderRadius: 999 }}>
                          <button type="button" aria-pressed={ret} onClick={() => setForm((p) => ({ ...p, retencionAplica: true }))} style={seg(ret)}>Sí</button>
                          <button type="button" aria-pressed={!ret} onClick={() => setForm((p) => ({ ...p, retencionAplica: false }))} style={seg(!ret)}>No</button>
                        </div>
                      </div>
                    </div>
                    {cuenta && <div data-testid="ing-desglose" style={{ fontSize: 13, color: "var(--fp-txt)", lineHeight: 1.6, padding: "10px 12px", borderRadius: 10, background: "var(--fp-bg3, rgba(255,255,255,0.04))" }}>
                      {cuenta}
                      <div style={{ fontSize: 12, color: "var(--fp-txt2)", marginTop: 4 }}>Compáralo con tu desprendible o tu extracto: si «te llega» coincide con el banco, vas bien. Valores aproximados; tu certificado manda.</div>
                    </div>}
                  </div>);
              })()}
              {form.categoria === "Prima/Bono" && (
                <div data-testid="ayuda-prima-bono" style={{ gridColumn: "1/-1", width: "100%", display: "block", fontSize: 12, color: "var(--fp-txt2)", marginTop: 4, lineHeight: 1.4 }}>{ayudaPrimaBono(form.mensual, fm)}</div>
              )}
              {/* Fix 25-may-2026: el campo Capital invertido aparecía solo para
                  Rendimiento/Dividendos/Arriendo/Inversión. Pero CDT (Intereses
                  bancarios) y fondos FIC TAMBIÉN tienen capital invertido —
                  Santiago no podía editarlo. Lista ampliada a las 6 categorías
                  de inversión que generan renta sobre un capital. */}
              {["Rendimiento","Dividendos","Arriendo","Inversión","Intereses bancarios","Utilidad FIC"].includes(form.categoria) && (
                <div style={{gridColumn:"1/-1",background:T.bg3,borderRadius:12,padding:"14px 16px"}}>
                  {/* 21-oct-2026 — Un solo origen: la inversión se registra en Patrimonio
                      (qué es, cuánto vale, cuánto paga y cuándo) y el ingreso nace allá.
                      Este bloque queda para arriendos sueltos y casos viejos. */}
                  <div style={{fontSize:12,color:T.blue,marginBottom:8,lineHeight:1.5}}>¿Este ingreso sale de una inversión tuya (CDT, fondo, préstamo, inmueble)? Regístrala en <strong>Patrimonio</strong>: allá dices cuánto vale, cuánto te paga y cuándo, y el ingreso se crea solo y queda vinculado.{onIrAPatrimonio && <> <button type="button" onClick={() => onIrAPatrimonio(null)} style={{ marginLeft: 6, background: "transparent", border: `1px solid ${T.blue}`, color: T.blue, borderRadius: 999, padding: "2px 10px", fontSize: 12, cursor: "pointer" }}>Ir a Patrimonio</button></>}</div>
                  <div style={{fontSize:12,color:T.txt3,marginBottom:10}}>Con 2 de 3 valores se calcula el tercero automáticamente</div>
                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
                    <In l="Capital invertido" value={form.capital} onChange={(v) => {
                      const nf = { capital: v };
                      const cap = Number(v) || 0;
                      const m = Number(form.mensual) || 0;
                      const tas = Number(form.tasa) || 0;
                      const tm = form.tasaModo || "anual";
                      // Fix: si hay tasa, SIEMPRE recalcular mensual al cambiar capital.
                      // Sin tasa pero con mensual, derivar tasa.
                      if (cap > 0 && tas > 0) {
                        nf.mensual = String(tm === "anual" ? Math.round((cap * tas / 100) / 12) : Math.round(cap * tas / 100));
                        aplicarTasaSiVariable(nf, form, cap, tas, tm);
                      } else if (cap > 0 && m > 0 && tas === 0) {
                        // derivar tasa: si modo mensual, m/cap*100; si anual, m*12/cap*100
                        nf.tasa = String(tm === "anual" ? Math.round((m * 12 / cap) * 1000) / 10 : Math.round((m / cap) * 1000) / 10);
                      }
                      setForm(p => ({ ...p, ...nf }));
                    }} type="number" placeholder="Valor del activo" />
                    <In l={form.tasaModo === "mensual" ? "% Rentabilidad mensual" : "% Rentabilidad anual"} value={form.tasa} onChange={(v) => {
                      const nf = { tasa: v };
                      const tas = Number(v) || 0;
                      const cap = Number(form.capital) || 0;
                      const m = Number(form.mensual) || 0;
                      const tm = form.tasaModo || "anual";
                      if (tas > 0 && cap > 0) {
                        nf.mensual = String(tm === "anual" ? Math.round((cap * tas / 100) / 12) : Math.round(cap * tas / 100));
                        aplicarTasaSiVariable(nf, form, cap, tas, tm);
                      } else if (tas > 0 && m > 0 && cap === 0) {
                        const capCalc = tm === "anual" ? Math.round((m * 12) / (tas / 100)) : Math.round(m / (tas / 100));
                        if (capCalc >= 10_000) nf.capital = String(capCalc);
                      } else if (tas === 0) {
                        // Si limpia la tasa, dejar mensual y capital como estaban (no pisar).
                      }
                      setForm(p => ({ ...p, ...nf }));
                    }} type="number" placeholder={form.tasaModo === "mensual" ? "Ej: 1" : "Ej: 24"} />
                  </div>
                  <In l="Periodicidad de la tasa" value={form.tasaModo || "anual"} onChange={(v) => {
                    // Al cambiar la periodicidad, recalculamos mensual en base a la nueva interpretación
                    const cap = Number(form.capital) || 0;
                    const tas = Number(form.tasa) || 0;
                    const nf = { tasaModo: v };
                    if (cap > 0 && tas > 0) {
                      nf.mensual = String(v === "anual" ? Math.round((cap * tas / 100) / 12) : Math.round(cap * tas / 100));
                      aplicarTasaSiVariable(nf, form, cap, tas, v);
                    }
                    setForm(p => ({ ...p, ...nf }));
                  }} options={[{ v: "anual", l: "Anual (ej: 24% al año)" }, { v: "mensual", l: "Mensual (ej: 1% al mes)" }]} />
                  {Number(form.capital) > 0 && Number(form.tasa) > 0 && Number(form.mensual) > 0 && (
                    <div style={{marginTop:4,padding:"10px 12px",background:"rgba(0,200,5,0.06)",borderRadius:8,fontSize:12,color:T.green,lineHeight:1.6}}>
                      Capital {"$" + Math.round(Number(form.capital)).toLocaleString("es-CO")} × {fmtTasaEs(form.tasa)} {form.tasaModo === "mensual" ? "mensual" : "anual"} = {"$" + Math.round(form.tasaModo === "mensual" ? Number(form.capital) * Number(form.tasa) / 100 : Number(form.capital) * Number(form.tasa) / 100 / 12).toLocaleString("es-CO")}/mes
                    </div>
                  )}
                  {/* Fix: warning si el capital guardado es sospechosamente bajo (<$10K) */}
                  {Number(form.capital) > 0 && Number(form.capital) < 10_000 && (
                    <div style={{marginTop:10,padding:"10px 12px",background:"rgba(255,80,0,0.08)",border:"1px solid rgba(255,80,0,0.3)",borderRadius:8,fontSize:12,color:T.red,lineHeight:1.5}}>
                      El capital invertido es muy bajo ({"$" + Math.round(Number(form.capital)).toLocaleString("es-CO")}). ¿Faltan ceros? Un capital típico de inversión es &gt;$100.000. Si el valor es correcto, ignora este aviso.
                    </div>
                  )}
                  {/* Commit E: validacion de tasa absurda (warning, no bloqueo) */}
                  {(() => {
                    const tas = Number(form.tasa) || 0;
                    if (tas <= 0) return null;
                    const tm = form.tasaModo || "anual";
                    // Umbrales: anual > 100% o mensual > 10% = error probable (rojo)
                    //          anual > 50%  o mensual > 5%  = revisar (naranja)
                    const altoRojo = tm === "mensual" ? tas > 10 : tas > 100;
                    const altoNaranja = tm === "mensual" ? tas > 5 : tas > 50;
                    if (altoRojo) {
                      return (
                        <div style={{marginTop:10,padding:"10px 12px",background:"rgba(255,80,0,0.08)",border:"1px solid rgba(255,80,0,0.3)",borderRadius:8,fontSize:12,color:T.red,lineHeight:1.5}}>
                          Tasa muy alta: {fmtTasaEs(tas)} {tm}. {tm === "mensual" ? "10% mensual ya es ~214% anual." : "100% anual es excepcional."} ¿Querias decir {tm === "anual" ? "tasa mensual" : "tasa anual"}? Cambia la periodicidad arriba si es el caso.
                        </div>
                      );
                    }
                    if (altoNaranja) {
                      return (
                        <div style={{marginTop:10,padding:"10px 12px",background:"rgba(245,158,11,0.06)",border:"1px solid rgba(245,158,11,0.25)",borderRadius:8,fontSize:12,color:T.orange,lineHeight:1.5}}>
                          Rentabilidad alta: {fmtTasaEs(tas)} {tm}. Verifica que la periodicidad ({tm}) sea correcta. Rentabilidades de mercado típicas: 8-20% anual.
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>
              )}

              {/* UX iter 5 (18-jul-2026 noche): eliminado el bloque azul redundante
                  "Ingresa el monto BRUTO" — el label del input ya dice "BRUTO mensual
                  (antes de descuentos)". Repetirlo era innecesario. */}

              {/* UX iter 3 (18-jul-2026 noche): FrecuenciaSelector con props
                  específicas según template. Elimina redundancia — si el user
                  ya eligió "Cada mes durante todo el año", NO le mostramos
                  chips de frecuencia otra vez. Solo lo esencial. */}
              {(mostrarCampo("frecuencia") || mostrarCampo("vigencia") || mostrarCampo("mesPago")) && (
              <div style={{gridColumn:"1/-1"}}>
                <FrecuenciaSelector tipo="ingreso"
                  frecuencia={form.frecuencia}
                  mesPago={form.mesPago}
                  desdeMes={form.desdeMes}
                  hastaMes={form.hastaMes}
                  vigenciaModo={form.vigenciaModo}
                  onChange={(patch) => setForm(p => ({ ...p, ...patch }))}
                  monto={form.mensual}
                  montosMensuales={form.montosMensuales}
                  tokens={T}
                  // Solo mostrar chips de frecuencia en modo AVANZADO
                  mostrarChipsFrecuencia={mostrarCampo("frecuencia")}
                  // Selector de mes: solo si el template lo pide (Anual, Único, Avanzado)
                  mostrarSelectorMes={mostrarCampo("mesPago") || mostrarCampo("frecuencia")}
                  // Vigencia: solo si el template lo pide (Mensual limitado, Avanzado)
                  mostrarVigencia={mostrarCampo("vigencia")}
                />
              </div>
              )}
              <FechaInicio que="ingreso" desdeAnio={form.desdeAnio} tokens={T} onChange={(patch) => setForm((p) => ({ ...p, ...patch }))} />
              <FechaFin que="ingreso" finAnio={form.finAnio} finMes={form.finMes} tokens={T} onChange={(patch) => setForm((p) => ({ ...p, ...patch }))} />

              <In l="Tipo" value={form.tipo} onChange={(v) => setForm((p) => ({ ...p, tipo: v }))} options={["fijo", "variable"]} />
              <In l="Fuente" value={form.fuente} onChange={(v) => setForm((p) => ({ ...p, fuente: v }))} placeholder="Empresa, propiedad, fondo..." />

              {/* Commit 4 Tarea 3: selector de tipo de vinculación. Solo aparece para Salario.
                  Define si auto-creamos cesantías al guardar (caso ordinario) o no (integral/no aplica).
                  CRÍTICO: cesantías son renta exenta Art. 206 #4 ET — los usuarios suelen olvidarlas. */}
              {form.categoria === "Salario" && !editId && (
                <div style={{gridColumn:"1/-1",background:"rgba(0,200,5,0.04)",border:"1px solid rgba(0,200,5,0.2)",borderRadius:10,padding:"14px 16px",marginTop:4,marginBottom:4}}>
                  <div style={{fontSize:12,fontWeight:700,color:"#00c805",marginBottom:6,display:"flex",alignItems:"center",gap:6}}>
                    ¿Tu vinculación incluye cesantías por separado?
                  </div>
                  <div style={{fontSize:11,color:T.txt3,lineHeight:1.5,marginBottom:10}}>
                    Las cesantías son <strong>renta exenta Art. 206 #4 ET</strong> con tope variable según salario. Muchos usuarios las olvidan y pagan más impuesto del que deben.
                  </div>
                  <div style={{display:"flex",flexDirection:"column",gap:6}}>
                    <label style={{display:"flex",alignItems:"flex-start",gap:8,padding:"8px 10px",background:form.tipoVinculacion==="ordinario"?"rgba(0,200,5,0.08)":"transparent",border:`1.5px solid ${form.tipoVinculacion==="ordinario"?"#00c805":T.border}`,borderRadius:8,cursor:"pointer"}}>
                      <input type="radio" name="tipoVinc" value="ordinario" checked={form.tipoVinculacion==="ordinario"} onChange={() => setForm(p => ({ ...p, tipoVinculacion: "ordinario" }))} style={{marginTop:3,flexShrink:0}} />
                      <div style={{flex:1}}>
                        <div style={{fontSize:12,fontWeight:700,color:form.tipoVinculacion==="ordinario"?"#00c805":T.txt2}}>Sí — salario ordinario</div>
                        <div style={{fontSize:11,color:T.txt3,marginTop:2,lineHeight:1.4}}>Tu empresa consigna ~1 mes de salario al año al Fondo de Cesantías. <strong style={{color:T.txt2}}>El sistema te creará automáticamente un ingreso de "Cesantías + intereses" estimado para que la exenta del Art. 206 #4 se aplique.</strong></div>
                      </div>
                    </label>
                    <label style={{display:"flex",alignItems:"flex-start",gap:8,padding:"8px 10px",background:form.tipoVinculacion==="integral"?"rgba(168,85,247,0.08)":"transparent",border:`1.5px solid ${form.tipoVinculacion==="integral"?"#a855f7":T.border}`,borderRadius:8,cursor:"pointer"}}>
                      <input type="radio" name="tipoVinc" value="integral" checked={form.tipoVinculacion==="integral"} onChange={() => setForm(p => ({ ...p, tipoVinculacion: "integral" }))} style={{marginTop:3,flexShrink:0}} />
                      <div style={{flex:1}}>
                        <div style={{fontSize:12,fontWeight:700,color:form.tipoVinculacion==="integral"?"#a855f7":T.txt2}}>No — salario integral (Art. 132 CST)</div>
                        <div style={{fontSize:11,color:T.txt3,marginTop:2,lineHeight:1.4}}>Aplica a salarios pactados ≥ 13 SMMLV. Cesantías y prestaciones <strong style={{color:T.txt2}}>ya están incluidas</strong> en el monto. NO se cargan por separado.</div>
                      </div>
                    </label>
                    <label style={{display:"flex",alignItems:"flex-start",gap:8,padding:"8px 10px",background:form.tipoVinculacion==="no_aplica"?"rgba(59,130,246,0.08)":"transparent",border:`1.5px solid ${form.tipoVinculacion==="no_aplica"?"#3b82f6":T.border}`,borderRadius:8,cursor:"pointer"}}>
                      <input type="radio" name="tipoVinc" value="no_aplica" checked={form.tipoVinculacion==="no_aplica"} onChange={() => setForm(p => ({ ...p, tipoVinculacion: "no_aplica" }))} style={{marginTop:3,flexShrink:0}} />
                      <div style={{flex:1}}>
                        <div style={{fontSize:12,fontWeight:700,color:form.tipoVinculacion==="no_aplica"?"#3b82f6":T.txt2}}>No aplica</div>
                        <div style={{fontSize:11,color:T.txt3,marginTop:2,lineHeight:1.4}}>Caso atípico: contrato de prestación de servicios, exterior, o que no genera cesantías. No se cargan.</div>
                      </div>
                    </label>
                  </div>
                  {form.tipoVinculacion === "ordinario" && Number(form.mensual) > 0 && (() => {
                    const mens = Number(form.mensual);
                    const cesAnual = mens * 1.12;
                    return (
                      <div style={{marginTop:10,padding:"8px 10px",background:T.bg2,borderRadius:6,fontSize:11,color:T.txt2,lineHeight:1.5}}>
                        Al guardar se creará: <strong style={{color:"#00c805"}}>"Cesantías + intereses (estimadas)"</strong> = {fm(Math.round(mens * 1.12 / 12))}/mes (≈ {fm(Math.round(cesAnual))}/año, equivalente a 1.12 sueldos). Puedes modificar o eliminar el item después.
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* UX Opción A (18-jul-2026 noche): Aportes obligatorios PLANOS
                  y compactos. Sin accordion, sin explicación larga, todo visible. */}
              {form.categoria === "Salario" && (
                <div style={{gridColumn:"1/-1",background:"rgba(168,85,247,0.04)",border:"1px solid rgba(168,85,247,0.2)",borderRadius:10,padding:"12px 14px",marginTop:4,marginBottom:4}}>
                  <div style={{fontSize:12,fontWeight:700,color:"#a855f7",marginBottom:2,display:"flex",alignItems:"center",gap:6}}>
                    Aportes obligatorios · Pensión y Salud
                  </div>
                  <div style={{fontSize:11,color:T.txt3,lineHeight:1.4,marginBottom:10}}>
                    Por defecto 4%+4% del bruto. Cambia a "# SMMLV" si cotizas sobre IBC distinto.
                  </div>

                  {/* Pensión: toggle + input */}
                  <div style={{marginBottom:14}}>
                    <div style={{fontSize:11,fontWeight:600,color:T.txt3,letterSpacing:"0.06em",marginBottom:6}}>Aporte pensión / mes</div>
                    <div style={{background:T.bg3,borderRadius:8,padding:6,display:"flex",gap:4,marginBottom:8}}>
                      <button type="button" onClick={() => setForm(p => ({ ...p, aportePensionModo: "valor" }))}
                        style={{flex:1,padding:"6px 8px",borderRadius:6,border:form.aportePensionModo!=="smmlv"?"1.5px solid #a855f7":"1px solid transparent",background:form.aportePensionModo!=="smmlv"?"rgba(168,85,247,0.1)":"transparent",color:form.aportePensionModo!=="smmlv"?"#a855f7":T.txt3,fontSize:12,fontWeight:form.aportePensionModo!=="smmlv"?700:500,cursor:"pointer"}}>
                        Valor fijo
                      </button>
                      <button type="button" onClick={() => {
                        // Al cambiar a SMMLV: si no hay # cargado, sugiere uno equivalente al valor actual
                        setForm(p => {
                          const next = { ...p, aportePensionModo: "smmlv" };
                          if (!p.aportePensionSmmlv) {
                            const ap = Number(p.aportePension) || 0;
                            const ibc = ap > 0 ? ap / 0.04 : 0;
                            const nApprox = ibc > 0 ? Math.round(ibc / SMMLV_2026) : 0;
                            if (nApprox >= 1 && nApprox <= TOPE_IBC_SMMLV) next.aportePensionSmmlv = String(nApprox);
                          }
                          return next;
                        });
                      }}
                        style={{flex:1,padding:"6px 8px",borderRadius:6,border:form.aportePensionModo==="smmlv"?"1.5px solid #a855f7":"1px solid transparent",background:form.aportePensionModo==="smmlv"?"rgba(168,85,247,0.1)":"transparent",color:form.aportePensionModo==="smmlv"?"#a855f7":T.txt3,fontSize:12,fontWeight:form.aportePensionModo==="smmlv"?700:500,cursor:"pointer"}}>
                        # SMMLV
                      </button>
                    </div>
                    {form.aportePensionModo === "smmlv" ? (
                      <>
                        <input type="number" min="1" max="25" step="0.5" value={form.aportePensionSmmlv}
                          onChange={(e) => {
                            const n = e.target.value;
                            const nNum = Number(n) || 0;
                            const valor = aportePensionPorSmmlv(nNum);
                            setForm(p => ({ ...p, aportePensionSmmlv: n, aportePension: valor > 0 ? String(valor) : "" }));
                          }}
                          placeholder="Ej: 25 (tope IBC)"
                          style={{width:"100%",background:T.bg3,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px 12px",color:T.txt,fontSize:14,outline:"none"}} />
                        {Number(form.aportePensionSmmlv) > 0 && (() => {
                          const n = Number(form.aportePensionSmmlv);
                          const ibc = n * SMMLV_2026;
                          const fs = fondoSolidaridadPct(n);
                          const valor = aportePensionPorSmmlv(n);
                          const supera = n > TOPE_IBC_SMMLV;
                          return (
                            <div style={{marginTop:6,padding:"8px 10px",background:supera?"rgba(255,80,0,0.06)":"rgba(168,85,247,0.06)",borderRadius:6,fontSize:11,color:supera?T.red:T.txt2,lineHeight:1.5}}>
                              {supera ? <strong>Excede tope IBC (25 SMMLV — Art. 18 Ley 100). El sistema lo cuenta como ingresaste pero verifica que sea correcto.</strong> : <>
                                {n} SMMLV × {fm(SMMLV_2026)} = IBC <strong>{fm(ibc)}</strong>/mes<br/>
                                Aporte: 4% {fs > 0 && `+ ${fmtPctEs((fs*100), 1)} (Fondo Solidaridad)`} = <strong style={{color:"#a855f7"}}>{fm(valor)}</strong>/mes
                              </>}
                            </div>
                          );
                        })()}
                      </>
                    ) : (
                      <In l="" value={form.aportePension} onChange={(v) => setForm(p => ({ ...p, aportePension: v }))} type="number" placeholder="4% del bruto" />
                    )}
                  </div>

                  {/* Salud: toggle + input */}
                  <div style={{marginBottom:6}}>
                    <div style={{fontSize:11,fontWeight:600,color:T.txt3,letterSpacing:"0.06em",marginBottom:6}}>Aporte salud / mes</div>
                    <div style={{background:T.bg3,borderRadius:8,padding:6,display:"flex",gap:4,marginBottom:8}}>
                      <button type="button" onClick={() => setForm(p => ({ ...p, aporteSaludModo: "valor" }))}
                        style={{flex:1,padding:"6px 8px",borderRadius:6,border:form.aporteSaludModo!=="smmlv"?"1.5px solid #a855f7":"1px solid transparent",background:form.aporteSaludModo!=="smmlv"?"rgba(168,85,247,0.1)":"transparent",color:form.aporteSaludModo!=="smmlv"?"#a855f7":T.txt3,fontSize:12,fontWeight:form.aporteSaludModo!=="smmlv"?700:500,cursor:"pointer"}}>
                        Valor fijo
                      </button>
                      <button type="button" onClick={() => {
                        setForm(p => {
                          const next = { ...p, aporteSaludModo: "smmlv" };
                          if (!p.aporteSaludSmmlv) {
                            const asl = Number(p.aporteSalud) || 0;
                            const ibc = asl > 0 ? asl / 0.04 : 0;
                            const nApprox = ibc > 0 ? Math.round(ibc / SMMLV_2026) : 0;
                            if (nApprox >= 1 && nApprox <= TOPE_IBC_SMMLV) next.aporteSaludSmmlv = String(nApprox);
                          }
                          return next;
                        });
                      }}
                        style={{flex:1,padding:"6px 8px",borderRadius:6,border:form.aporteSaludModo==="smmlv"?"1.5px solid #a855f7":"1px solid transparent",background:form.aporteSaludModo==="smmlv"?"rgba(168,85,247,0.1)":"transparent",color:form.aporteSaludModo==="smmlv"?"#a855f7":T.txt3,fontSize:12,fontWeight:form.aporteSaludModo==="smmlv"?700:500,cursor:"pointer"}}>
                        # SMMLV
                      </button>
                    </div>
                    {form.aporteSaludModo === "smmlv" ? (
                      <>
                        <input type="number" min="1" max="25" step="0.5" value={form.aporteSaludSmmlv}
                          onChange={(e) => {
                            const n = e.target.value;
                            const nNum = Number(n) || 0;
                            const valor = aporteSaludPorSmmlv(nNum);
                            setForm(p => ({ ...p, aporteSaludSmmlv: n, aporteSalud: valor > 0 ? String(valor) : "" }));
                          }}
                          placeholder="Ej: 25 (tope IBC)"
                          style={{width:"100%",background:T.bg3,border:`1px solid ${T.border}`,borderRadius:8,padding:"10px 12px",color:T.txt,fontSize:14,outline:"none"}} />
                        {Number(form.aporteSaludSmmlv) > 0 && (() => {
                          const n = Number(form.aporteSaludSmmlv);
                          const ibc = n * SMMLV_2026;
                          const valor = aporteSaludPorSmmlv(n);
                          const supera = n > TOPE_IBC_SMMLV;
                          return (
                            <div style={{marginTop:6,padding:"8px 10px",background:supera?"rgba(255,80,0,0.06)":"rgba(168,85,247,0.06)",borderRadius:6,fontSize:11,color:supera?T.red:T.txt2,lineHeight:1.5}}>
                              {supera ? <strong>Excede tope IBC (25 SMMLV — Art. 18 Ley 100).</strong> : <>
                                {n} SMMLV × {fm(SMMLV_2026)} = IBC <strong>{fm(ibc)}</strong>/mes<br/>
                                Aporte: 4% = <strong style={{color:"#a855f7"}}>{fm(valor)}</strong>/mes
                              </>}
                            </div>
                          );
                        })()}
                      </>
                    ) : (
                      <In l="" value={form.aporteSalud} onChange={(v) => setForm(p => ({ ...p, aporteSalud: v }))} type="number" placeholder="4% del bruto" />
                    )}
                  </div>

                  {/* Resumen salario gravable */}
                  {(() => {
                    const bruto = Number(form.mensual) || 0;
                    const ap = Number(form.aportePension) || 0;
                    const asl = Number(form.aporteSalud) || 0;
                    if (bruto <= 0) return null;
                    const gravable = Math.max(0, bruto - ap - asl);
                    return (
                      <div style={{marginTop:10,padding:"10px 12px",background:"rgba(0,200,5,0.06)",borderRadius:8,fontSize:12,color:T.green,lineHeight:1.5}}>
                        Salario gravable = <strong>{fm(gravable)}</strong> / mes · <span style={{color:T.txt2}}>{fm(gravable * 12)}</span> anual
                        <div style={{fontSize:11,color:T.txt3,marginTop:4,fontWeight:400}}>
                          Bruto {fm(bruto)} − aportes {fm(ap + asl)}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}


              {/* Sesión 28-abr-2026: Bloque de configuración de retención en
                  la fuente. Aparece SIEMPRE (excepto Salario que usa tabla
                  progresiva separada). Por default: estimación automática vía
                  tabla retencionesTax.js. El user puede:
                  - Marcar "no aplica" (toggle)
                  - Override con tasa custom (input %) */}
              {form.categoria !== "Salario" && form.categoria !== "Pensión" && form.fiscalCode && (() => {
                // Buscar info de la retención default según fiscalCode + tipo de owner
                const ownerObj = (owners || []).find(o => o.id === form.owner);
                const ownerType = ownerObj?.type || "natural";
                const info = obtenerInfoRetencion(form.fiscalCode, ownerType);
                const monto = Number(form.mensual) || 0;
                const tasaUsada = form.retencionAplica === false ? 0
                  : (form.retencionTasaCustom !== "" && form.retencionTasaCustom != null)
                    ? Number(form.retencionTasaCustom) / 100
                    : (info?.tasa || 0);
                const retencionAnual = monto * 12 * tasaUsada;
                return (
                  <div style={{ gridColumn: "1/-1", marginTop: 4, padding: "14px 16px", background: "rgba(168,85,247,0.05)", border: "1px solid rgba(168,85,247,0.18)", borderRadius: 10 }}>
                    <div style={{ fontSize: 12, fontWeight: 700, color: "#3b82f6", letterSpacing: "0.06em", marginBottom: 8 }}>
                      Retención en la fuente
                    </div>
                    {!info ? (
                      <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.5 }}>
                        No hay retención automática configurada para este tipo de ingreso{ownerType === "juridica" ? "" : " a personas naturales"}.
                      </div>
                    ) : (
                      <>
                        <div style={{ fontSize: 12, color: T.txt2, lineHeight: 1.6, marginBottom: 10 }}>
                          <strong style={{ color: T.txt }}>Tasa default: {fmtPctEs((info.tasa * 100), 1)}</strong> ({info.articulo})
                          {info.retenedor && <span style={{ color: T.txt3 }}> · Retiene: {info.retenedor}</span>}
                        </div>
                        {info.advertencia && (
                          <div style={{ fontSize: 12, color: "#f59e0b", marginBottom: 10, lineHeight: 1.5 }}>
                            {info.advertencia}
                          </div>
                        )}
                        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
                          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.txt2, cursor: "pointer" }}>
                            <input
                              type="checkbox"
                              checked={form.retencionAplica !== false}
                              onChange={(e) => setForm(p => ({ ...p, retencionAplica: e.target.checked }))}
                              style={{ cursor: "pointer" }}
                            />
                            Aplicar retención automática
                          </label>
                          {form.retencionAplica !== false && (
                            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.txt3 }}>
                              <span>Tasa custom:</span>
                              <input
                                type="number"
                                step="0.1"
                                min="0"
                                max="100"
                                value={form.retencionTasaCustom}
                                onChange={(e) => setForm(p => ({ ...p, retencionTasaCustom: e.target.value }))}
                                placeholder={(info.tasa * 100).toFixed(1)}
                                style={{ width: 70, background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 6, padding: "4px 8px", color: T.txt, fontSize: 12 }}
                              />
                              <span>%</span>
                              {form.retencionTasaCustom !== "" && (
                                <button
                                  type="button"
                                  onClick={() => setForm(p => ({ ...p, retencionTasaCustom: "" }))}
                                  style={{ background: "transparent", border: "none", color: T.txt3, cursor: "pointer", fontSize: 12, textDecoration: "underline" }}
                                >
                                  Reset
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        {monto > 0 && (
                          <div style={{ fontSize: 12, color: form.retencionAplica === false ? T.txt3 : "#00c805", fontWeight: 600, marginTop: 4 }}>
                            {form.retencionAplica === false
                              ? "No se calculará retención para este ingreso."
                              : `Retención estimada: ${"$" + Math.round(retencionAnual).toLocaleString("es-CO")}/año (${fmtPctEs((tasaUsada * 100), 1)} de ${"$" + Math.round(monto * 12).toLocaleString("es-CO")})`}
                          </div>
                        )}
                        <div style={{ fontSize: 11, color: T.txt3, marginTop: 8, lineHeight: 1.4, fontStyle: "italic" }}>
                          Marca "No aplicar" si quien te paga NO retiene (ej: inquilino persona natural no declarante). Usa tasa custom si tu certificado de retención muestra una tasa distinta.
                        </div>
                      </>
                    )}
                  </div>
                );
              })()}
            </div>
            <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", marginTop: 20 }}>
              <button onClick={() => setShowForm(false)} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.txt2, padding: "10px 20px", borderRadius: 10, cursor: "pointer", fontWeight: 600 }}>Cancelar</button>
              <button onClick={handleSave} style={{ background: T.green, color: "#000", border: "none", padding: "10px 24px", borderRadius: 10, cursor: "pointer", fontWeight: 700 }}>{editId ? "Guardar" : "Agregar"}</button>
            </div>
              </>
            )}
          </div>
        </div>
      )}
    
    <Disclaimer variante="general" idioma="es" T={T} compacto />
    {extraIng && (
      <ExtraIngresoModal ingresos={items} inicialId={typeof extraIng === "string" && extraIng !== "nuevo" ? extraIng : null} convertirId={extraIng?.convertir || null} fm={fm} T={T} trm={trm} monedaVista={monedaVista} owners={owners || []}
        onCerrar={() => setExtraIng(null)}
        onGuardar={(nuevo, seguir) => { onUpdate(nuevo); if (!seguir) setExtraIng(null); }} />
    )}
  </div>
  );
}
