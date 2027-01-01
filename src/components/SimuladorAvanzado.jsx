import { avisoNoAsesoria } from "../lib/avisoLegal.js";
import { useState, useMemo, useCallback } from "react";
import { partesObligacion } from "../lib/desgloseLibertad.js";
import { fmtNumEs, fmtTasaEs, fmtPlataEs } from "../lib/formato.js";
import { FACTORES_ESCENARIO, gastosEscenario } from "../lib/escenarios.js";
import { calcularMetricas, NIVELES, umbralNivel, fmtPctEs, tipoIngreso, grupoIngreso, GRUPOS_INGRESO, PREGUNTA_RENTA } from "../lib/metrics.js";
import ConfirmarIngresos from "./ConfirmarIngresos";
import Disclaimer from "./Disclaimer";
import { metricasReales, metricasPromedioAño, impuestoBase, pistaEsenciales, etiquetaEscenario, vistaNivel, estadoNivel, llevaCheck, pctPiso, TOPE_BARRA, metaNivel, ingresosOcultos, sumaOcultos, leerConfirmados, confirmarRenta } from "../lib/nivelVista.js";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { estimarImpuestoReferente, mesesDePago, saldoImpuestoAnual } from "../lib/impuestoReferente";
import SankeyFlujo from "./SankeyFlujo";
import FlujoMesVsPromedio, { promedioFilas } from "./FlujoMesVsPromedio";
import { cuotaDeudaDelMes, retencionDelMes, deudaViva } from "../lib/flujoMes.js";
import { pagadaAntesDe } from "../lib/deudaPagada.js";
import { aportesInversionDelMes } from "../lib/aportesInversion.js";
import { extrasCajaDelMes } from "../lib/gastosExtra.js";
import { extrasIngresoDelMes } from "../lib/ingresosExtra.js";
import ProyeccionPatrimonio from "./ProyeccionPatrimonio";
import CtaUnaAccion from "./CtaUnaAccion";
import { montoPromedioMensual, montoDelMes, MESES, getMesActual, getFrecuencia, getMonto, getMontosMensuales, estaPagadoEnAño, FRECUENCIAS, getRangoMeses, rangoEfectivo, totalAnualItem, ultimoMesPorFin, textoFechaFin } from "../lib/flowHelpers.js";
import { sinMarcasDeLectura } from "../lib/lecturaDelAnio.js";
import PageHeader from "./PageHeader";
import { ChartGradients, ChartTooltip, axisProps, gridProps, CHART } from "../lib/chartTheme.jsx";
import { TRM_PROVISIONAL, trmUsable } from "../lib/trm.js";

// 27-10-2026 — El 4200 estaba escrito 14 veces en este archivo. Es el respaldo
// histórico, no una tasa (ver src/lib/trm.js). Mismo valor que antes: esto solo
// le pone nombre y lo deja en un solo lugar.
const tasa = (u) => trmUsable(u?.trm) ?? TRM_PROVISIONAL;

const T = {
  bg2: "var(--fp-card)", bg3: "var(--fp-raised)", bg4: "var(--fp-raised)",
  card: "var(--fp-card)", border: "rgba(var(--fp-ink),0.06)",
  txt: "var(--fp-txt)", txt2: "var(--fp-txt2)", txt3: "var(--fp-txt3)",
  gn: "#00c805", gnD: "rgba(0,200,5,0.1)",
  rd: "#ff5000", rdD: "rgba(255,80,0,0.08)",
  bl: "#3b82f6", pr: "#3b82f6", or: "#f59e0b", gd: "#f59e0b", cy: "#94a3b8",
};
// El signo va ANTES del peso: un flujo negativo salía "$-35.114.710".
const fmPesos = (n) => { const v = Math.round(Number(n) || 0); return (v < 0 ? "-$" : "$") + Math.abs(v).toLocaleString("es-CO"); };
// 6-dic-2026 (Santiago: "puedo ingresar una inversión en pesos o dólares, pero
// en los simuladores todo se debe ver en una sola moneda, la que uno elija").
// Todo lo que se pinta aquí entra en PESOS y sale con el formato de la app
// (fmt de App.jsx: respeta el botón COP/USD y el modo oculto). Los montos que
// el usuario guardó en dólares se pasan a pesos antes de pintarlos (fxDe).
let _fmVista = null;
const fm = (n) => (_fmVista ? _fmVista(n) : fmPesos(n));

// Vigencia de deudas (20-jul-2026): ¿la cuota aplica en este mes?
// ═══════════════════════════════════════════════════════════════════════════
// CRITERIO ÚNICO CON EL DASHBOARD (27-sep-2026)
// ─────────────────────────────────────────────────────────────────────────
// Esta pantalla y AñoEnCurso daban cifras distintas para el mismo período:
// ene–sep salía $947,6M de egresos en el dashboard y $919,1M acá. Dos criterios
// conviviendo sobre el mismo hecho. Se adopta el del dashboard, correcto en los
// dos puntos, y vive en estos dos helpers para que no se vuelva a bifurcar: el
// cálculo estaba copiado en tres lugares de este archivo.
//
// CUOTA — por montoDelMes, que respeta frecuencia Y vigencia. El chequeo previo
// (cuotaDeudaEnMes, abajo) solo miraba el rango de meses, así que una deuda con
// frecuencia no mensual se cobraba los 12. El override del slider entra como
// monto base, así que se conserva.
// 26-oct-2026 (Santiago: "si bajo el crédito de Sufi a cero no se mueve el cash flow; la otra sí").
// Una deuda con cuotas distintas por mes (frecuencia variable / montosMensuales) ignoraba el `mensual`
// que trae el slider: montoDelMes lee el mes cargado. Ahora el slider escala la cuota del mes en la
// misma proporción (0 % → 0, 50 % → la mitad), para cualquier frecuencia.
// 14-nov-2026: viven en lib/flujoMes.js (también los usa FlujoAnual).
export { cuotaDeudaDelMes, retencionDelMes };
// ═══════════════════════════════════════════════════════════════════════════

// 1-ene-2027: la cuota de una deuda que la venta planeada de su activo paga (lib/lecturaDelAnio.js) sale hasta el mes
// anterior a esa venta. Sin esa marca, ultimoMesPorFin devuelve 12 y todo queda como antes.
const hastaDeDeuda = (d) => Math.min(Number(d?.hastaMes) || 12, ultimoMesPorFin(d, getMesActual().año));
const cuotaDeudaEnMes = (d, mes) => {
  const desde = Number(d?.desdeMes) || 1;
  const hasta = hastaDeDeuda(d);
  return mes >= desde && mes <= hasta;
};
// Fracción del año en que la deuda está activa (para el promedio prospectivo)
const fraccionAñoDeuda = (d) => {
  const desde = Number(d?.desdeMes) || 1;
  const hasta = hastaDeDeuda(d);
  return Math.max(0, hasta - desde + 1) / 12;
};

// Razón por la que un item vale $0 en un mes dado (mes-céntrico, 20-jul-2026)
// LÍNEA DE TIEMPO (fix Santiago): el pago es un EVENTO que ocurre en mesPago.
// Parado en un mes ANTERIOR, el pago aún no existía → "paga en X", no "pagado".
// Parado DESPUÉS del mesPago → ahí sí "pagado".
const razonMonto0 = (item, año, mes) => {
  // 1-ene-2027: si tiene fecha de fin y ese mes ya pasó, esa es la razón (antes el renglón quedaba en $0 sin decir por qué).
  const fin = textoFechaFin(item, año);
  if (fin && mes > ultimoMesPorFin(item, año)) return fin.texto;
  const freq = getFrecuencia(item);
  const desde = Number(item?.desdeMes) || 1;
  const hasta = Number(item?.hastaMes) || 12;
  if ((freq === "mensual" || freq === "variable") && (mes < desde || mes > hasta)) return "fuera de vigencia";
  if (freq !== "mensual" && freq !== "variable") {
    const mp = Number(item?.mesPago) || 1;
    const pagado = estaPagadoEnAño(item, año);
    if (freq === "anual" || freq === "unico") {
      if (mes < mp) return `paga en ${MESES.find(m => m.v === mp)?.l || mp}`;
      if (mes > mp) return pagado ? `pagado ${año}` : `paga en ${MESES.find(m => m.v === mp)?.l || mp}`;
    } else {
      if (pagado && mes > mp) return `pagado ${año}`;
      return "no cae este mes";
    }
  }
  if (freq === "variable") return "sin monto este mes";
  return "";
};
const pc = (n) => fmtPctEs(n);
const TT = { background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 10, color: T.txt, fontSize: 12 };

// ─── 5 niveles de libertad ───
// Misma fuente que el Dashboard (metrics.js, spec Finanzas): cobertura pasiva
// = ingreso pasivo neto ÷ (gastos + cuotas). `factor` = umbral de cobertura;
// `pos` = posición visual en la barra (N1 y N2 comparten umbral 0).
// 21-oct-2026 — La cifra de cada nivel es el INGRESO PASIVO que hace falta
// para alcanzarlo (factor x gastos+cuotas), NO el dinero con el que se vive en
// ese nivel. Se leia al reves: "Seguridad $20.700.963/m" parecia decir que uno
// vive en seguridad con 20,7M cuando sus gastos son 82,8M. Ademas Deficit y
// Estabilidad no tienen umbral de ingreso pasivo (dependen del flujo del mes) y
// mostraban "$0/m", que era falso. `porCobertura` distingue los dos casos y
// `requisito` guarda el criterio real de los dos primeros.
// Cada escalón trae su propio umbral en plata (metrics.js → umbralNivel):
// Seguridad se mide contra lo ESENCIAL, Independencia y Abundancia contra el
// total. Déficit y Estabilidad no se miden con ingreso pasivo sino con el flujo
// del mes: ahí va `requisito` en vez de una cifra.
const REQUISITO = {
  deficit: "Si gastas más de lo que entra",
  estabilidad: "Te alcanza, pero trabajando",
};
const LEVELS = NIVELES.map((n) => ({
  id: n.id, name: n.nombre, icon: n.icon, color: n.color, def: n,
  porCobertura: !!n.umbral, desc: n.desc, detail: n.detail,
  requisito: REQUISITO[n.clave] || null,
}));

const fadeStyle = typeof document !== "undefined" ? (() => { const s = document.createElement("style"); s.textContent = "@keyframes fadeIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:translateY(0)}}"; if (!document.querySelector("[data-finpath-anim]")) { s.setAttribute("data-finpath-anim","1"); document.head.appendChild(s); } return null; })() : null;

export function Slider({ label, value, base, max, color, onChange, sub, fx = 1, fmt }) {
  // 10-dic-2026: quien lo use fuera de este simulador pasa su propio formato (no hereda la moneda de vista).
  const fm_ = fmt || fm;
  // fx: el slider trabaja en la moneda del dato; se muestra en pesos (y en la moneda elegida).
  // Commit 7 Tarea 3 (BUG FIX reportado): cuando base=0 (escenario tipico:
  // owner cuyo Optimizado real es \$0 porque el cap 40% Art. 336 satura
  // todas las palancas), el codigo legacy forzaba perc=100, sugiriendo
  // visualmente que "el slider sigue cobrando como el actual" cuando en
  // realidad value=0 era correcto. Ahora:
  //   - base > 0: porcentaje relativo al baseline (caso normal)
  //   - base = 0 y value = 0: 0% (slider esta en cero, mostrar cero)
  //   - base = 0 y value > 0: porcentaje relativo a max (excedente sobre cero)
  const perc = base > 0
    ? Math.round((value / base) * 100)
    : (value === 0 ? 0 : (max > 0 ? Math.round((value / max) * 100) : 0));
  const diff = value - base;
  return (
    <div style={{ marginBottom: 4, background: color + "08", padding: "8px 12px", borderRadius: 8, borderLeft: "3px solid " + color }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
        <span style={{ fontSize: 12, color: T.txt2, fontWeight: 500 }}>
          {label} {sub && <span style={{ fontSize: 11, color: T.txt3 }}>{sub}</span>}
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {diff !== 0 && <span style={{ fontSize: 11, color: diff > 0 ? T.gn : T.rd, fontWeight: 600 }}>{diff > 0 ? "+" : ""}{fm_(diff * fx)}</span>}
          <span style={{ fontSize: 12, fontWeight: 700, color }}>{fm_(value * fx)}</span>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <input type="range" min="0" max={max} step={base > 0 ? base / 100 : Math.max(Math.round(max * 0.01), 5)} /* 5-nov-2026: pasos del 1 % del valor real, para que el slider arranque EXACTO en tu valor (antes mostraba 99 % y al tocarlo bajaba) */ value={value}
          onChange={(e) => onChange(Number(e.target.value))} className="fp-range"
          style={{ flex: 1, "--fp-r-c": color, "--fp-r-p": (max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0) + "%" }} />
        <span style={{ fontSize: 11, color: T.txt3, minWidth: 32, textAlign: "right" }}>{perc}%</span>
      </div>
    </div>
  );
}

const fmCorto = (n) => fm(Math.abs(Number(n) || 0)); // 6-dic-2026: en la moneda elegida

// ─── FREEDOM BAR (inline, reactive) ───
// 5-nov-2026 (Santiago: "muevo los sliders y la barra de libertad parece fija,
// estática"). Dos fugas hacían que el motor ignorara el slider: getMonto lee
// `mensual` antes que `m` (los gastos con los dos campos no se movían) y, en
// ingresos en modo tasa, recalcula capital × tasa sin mirar el monto (las
// rentas de CDT, fondos, etc. no se movían). Con un valor distinto al real, el
// ítem pasa a modo monto con ese valor; los variables se escalan mes a mes.
export function conSlider(item, nuevo, base) {
  const v = Number(nuevo) || 0, b = Number(base) || 0;
  // Sin cambio: el mismo valor en las unidades que pide quien llama (los
  // ingresos en dólares llegan ya en pesos); en modo tasa, el ítem tal cual.
  if (Math.abs(v - b) <= 0.5) return item.montoModo === "tasa" && item.moneda !== "USD" ? item : { ...item, mensual: v, m: v };
  if (getFrecuencia(item) === "variable") {
    const r = b > 0 ? v / b : 1;
    return { ...item, montosMensuales: getMontosMensuales(item).map((x) => x * r) };
  }
  return { ...item, montoModo: "monto", mensual: v, m: v };
}

export function FreedomBarLive({ ip, ob, fl, nivel, anio = null, met = null, ocultos, mesMedido, nombresIngresosOcultos = [], onNavigate, escenarioTxt = null, trmPendiente = false, pistaSeguridad = null, simulado = false, nivelRealTxt = null, real = null }) {
  const [verOcultos, setVerOcultos] = useState(false);
  const [confirmados, setConfirmados] = useState(() => leerConfirmados());
  const [expandedLvl, setExpandedLvl] = useState(null);
  const te = ob, ni = ip;
  const obEsencial = nivel?.obEsencial || ob;
  const ctx = { ob, obEsencial };
  const umbral = (l) => umbralNivel(l.def, ctx);
  const ratio = ob > 0 ? ip / ob : 0;
  const currentLevel = nivel?.nivel || 0;
  // La barra llega hasta Abundancia (1,3x), no hasta Independencia: si topara en
  // 100% el último escalón no tendría dónde dibujarse.
  // 24-oct-2026 — Escala 0–150%: Abundancia (130%) queda adentro con margen.
  const TOPE = TOPE_BARRA;
  const overallProg = Math.min((ratio / TOPE) * 100, 100);
  const pos = (l) => Math.min((umbral(l) / (ob * TOPE)) * 100, 100);
  const currentData = currentLevel > 0 ? LEVELS[currentLevel - 1] : null;
  const nextData = currentLevel < 5 ? LEVELS[currentLevel] : null;
  const vista = vistaNivel({ ip, ob, nivel });
  const monthlyGap = nextData
    ? (currentLevel === 1 ? Math.max(0, -(fl || 0)) : Math.max(0, (umbral(nextData) || 0) - ni))
    : 0;

  const mesNom = MESES[(mesMedido || 1) - 1]?.l || "";
  const textoMesAño = (() => {
    if (!anio || !(anio.ob > 0) || !nivel?.nivel || !anio.nivel?.nivel) return null;
    const nM = LEVELS[nivel.nivel - 1].name, nA = LEVELS[anio.nivel.nivel - 1].name;
    const pM = `${fmtNumEs(pctPiso(ip, ob), 0)} %`, pA = `${fmtNumEs(pctPiso(anio.ip, anio.ob), 0)} %`;
    const mes = mesNom.toLowerCase();
    const pesado = (anio.meses || []).reduce((best, m, i) => (m.ob > (best?.ob ?? -1) ? { ob: m.ob, i } : best), null);
    const mesPesado = pesado ? (MESES[pesado.i]?.l || "").toLowerCase() : "";
    if (nivel.nivel === anio.nivel.nivel) return <>En el promedio anual también estás en <b>{nA}</b> ({pA}).</>;
    if (nivel.nivel > anio.nivel.nivel) return <>En el promedio anual quedas en <b>{nA}</b> ({pA}). Tus gastos e intereses promedian <b>{fm(anio.ob)}/mes</b>, más que los {fm(ob)} de {mes}, porque hay meses con gastos de una sola vez{mesPesado && pesado.i !== (mesMedido || 1) - 1 ? <>: el más alto es {mesPesado}, con {fm(pesado.ob)}</> : null}. Por eso en {mes} estás en {nM} ({pM}) y en el año, en {nA}.</>;
    return <>En el promedio anual estás en <b>{nA}</b> ({pA}). En {mes} bajas a {nM} ({pM}) porque este mes tus gastos e intereses son {fm(ob)}, más que los {fm(anio.ob)} de un mes promedio.</>;
  })();
  // 6-dic-2026 (Santiago: "tener la franja por mes y por año"). La misma franja
  // de siempre, dos veces: el mes que estás viendo y el promedio del año. Cada
  // una con sus propias cifras (rentas, gastos y nivel).
  const franja = ({ ip: niF, ob: obF, fl: flF, nivel: nivelF, titulo, sub, variante = "mes" }) => {
    // 6-dic-2026 (Santiago: "que se diferencien más visualmente"). El mes: sin
    // fondo, etiqueta blanca y marca «Tú». El año: recuadro azul punteado,
    // etiqueta azul y marca «Año».
    const esAño = variante === "anio";
    const AZUL = "#3b82f6";
    const ni = niF, fl = flF;
    const ctxF = { ob: obF, obEsencial: nivelF?.obEsencial || obF };
    const umbral = (l) => umbralNivel(l.def, ctxF);
    const currentLevel = nivelF?.nivel || 0;
    const nextData = currentLevel < 5 ? LEVELS[currentLevel] : null;
    const monthlyGap = nextData
      ? (currentLevel === 1 ? Math.max(0, -(fl || 0)) : Math.max(0, (umbral(nextData) || 0) - ni))
      : 0;
    const cab = titulo ? (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 2 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: T.txt2, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 14, fontWeight: 700, letterSpacing: 0.1, borderRadius: 999, padding: "6px 14px", background: esAño ? AZUL : T.txt, color: esAño ? "#fff" : "var(--fp-bg)" }}>
            {esAño
              ? <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2" /></svg>
              : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>}
            {titulo}
          </span>
          {currentLevel > 0 ? <span style={{ fontSize: 17, fontWeight: 700, color: esAño ? AZUL : T.txt }}>{LEVELS[currentLevel - 1].name} <span style={{ fontSize: 14, color: T.txt2, fontWeight: 600 }}>{fmtNumEs(pctPiso(niF, obF), 0)} %</span></span> : null}</div>
        {sub && <div style={{ fontSize: 12, color: T.txt2 }}>{sub}</div>}
      </div>
    ) : null;
    const banda = (() => {
        const u = (l) => (l && l.porCobertura ? umbral(l) || 0 : null);
        const frac = (() => {
          if (currentLevel >= 5) return 1;
          if (currentLevel <= 0) return 0;
          const cur = LEVELS[currentLevel - 1], nxt = LEVELS[currentLevel];
          if (cur.porCobertura && u(nxt) > u(cur)) return Math.max(0.04, Math.min(1, (ni - u(cur)) / (u(nxt) - u(cur))));
          if (!cur.porCobertura && nxt && nxt.porCobertura && u(nxt) > 0) return Math.max(0.04, Math.min(1, ni / u(nxt)));
          return 0.5;
        })();
        const cur = currentLevel > 0 ? LEVELS[currentLevel - 1] : null;
        const sobre = cur && cur.porCobertura ? ni - u(cur) : (currentLevel === 2 ? fl : null);
        const verde = "#00c805";
        const escMovil = typeof window !== "undefined" && window.innerWidth < 640; // en celular la escalera va vertical
        return (
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "grid", gridTemplateColumns: escMovil ? "minmax(0, 1fr)" : "repeat(5, minmax(0, 1fr))", gap: escMovil ? 14 : 8, paddingTop: 28 }}>
              {LEVELS.map((l, idx) => {
                // Un color por etapa (de naranja a verde intenso): se ve dónde termina cada una.
                const colEt = ["#ff6b35", "#f5b544", "#7ee08a", "#1fd15f", "#00a83a"][idx] || verde;
                const lleno = l.id < currentLevel ? 1 : l.id === currentLevel ? frac : 0;
                const actual = l.id === currentLevel, pasada = l.id < currentLevel;
                const sig = LEVELS[idx + 1];
                const rango = l.porCobertura
                  ? (sig && sig.porCobertura ? `${fmCorto(u(l))} a ${fmCorto(u(sig))}` : `${fmCorto(u(l))} o más`)
                  : l.id === 1 ? "sale más de lo que entra" : "te alcanza el mes";
                return (
                  <div key={l.id} onClick={() => setExpandedLvl(expandedLvl === l.id ? null : l.id)} title="Toca para ver qué significa" style={{ minWidth: 0, cursor: "pointer" }}>
                    {/* nodo numerado + tramo */}
                    <div style={{ display: "flex", alignItems: "center", gap: 6, position: "relative" }}>
                      <span style={{ width: 24, height: 24, borderRadius: 999, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700,
                        background: pasada || actual ? colEt : "transparent", color: pasada || actual ? "#000" : colEt,
                        border: "2px solid " + colEt }}>{pasada ? "✓" : l.id}</span>
                      <div style={{ position: "relative", flex: 1, height: 10, borderRadius: 6, background: colEt + "26" }}>
                        <div style={{ width: lleno * 100 + "%", height: "100%", borderRadius: 6, background: colEt, transition: "width .3s" }} />
                        {actual && <div style={{ position: "absolute", top: -6, left: `calc(${lleno * 100}% - 2px)`, width: 4, height: 22, borderRadius: 999, background: T.txt }} />}
                        {actual && <div style={{ position: "absolute", top: -26, left: `calc(${lleno * 100}% - 12px)`, fontSize: 11, fontWeight: 700, color: esAño ? "#fff" : "var(--fp-bg)", background: esAño ? AZUL : T.txt, borderRadius: 6, padding: "1px 6px" }}>{esAño ? "Año" : "Tú"}</div>}
                      </div>
                    </div>
                    <div style={{ marginTop: 10, paddingLeft: 2 }}>
                      <div style={{ fontSize: 13, fontWeight: actual ? 700 : 600, color: actual ? T.txt : pasada ? T.txt2 : T.txt3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l.name}</div>
                      <div style={{ fontSize: 11, color: T.txt3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l.porCobertura ? "rentas de " : ""}{rango}{l.porCobertura ? " al mes" : ""}</div>
                      {actual && <div style={{ fontSize: 12, fontWeight: 700, color: verde, marginTop: 4 }}>{sobre != null && sobre >= 0 ? `+${fmCorto(sobre)}/mes sobre la meta` : "Estás aquí"}</div>}
                      {nextData && l.id === nextData.id && <div style={{ fontSize: 12, fontWeight: 700, color: T.txt, marginTop: 4 }}>{`te faltan ${fmCorto(monthlyGap)}/mes`}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
            {currentLevel >= 5 && <div style={{ marginTop: 12, fontSize: 13, fontWeight: 700, color: verde }}>Llegaste al nivel más alto</div>}
          </div>
        );
    })();
    if (!titulo) return <div>{banda}</div>;
    return (
      <div style={esAño
        ? { background: "rgba(59,130,246,0.07)", border: "1.5px dashed rgba(59,130,246,0.55)", borderRadius: 12, padding: "14px 16px 4px", marginBottom: 14 }
        : { border: "1px solid " + T.border, borderRadius: 12, padding: "14px 16px 4px", marginBottom: 12 }}>
        {cab}{banda}
      </div>
    );
  };
  return (
    <div style={{ background: T.card, border: "1px solid " + T.border, borderRadius: 12, padding: 24, marginBottom: 20 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <div>
          <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Tu Nivel de Libertad Financiera</h3>
          <p style={{ fontSize: 12, color: T.txt3, margin: "3px 0 0" }}>
            {te > 0
              ? <>Cuánto de los <b style={{ color: T.txt2 }}>{fm(te)}</b> que pagas en {MESES[(mesMedido || 1) - 1]?.l?.toLowerCase() || "el mes"} cubren tus activos</>
              : "5 niveles de libertad • Reacciona en tiempo real"}
          </p>
        </div>
        {currentData && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(var(--fp-ink),0.04)", border: "1px solid " + T.border, borderRadius: 12, padding: "8px 16px" }}>
            <span style={{ fontSize: 20 }}>{currentData.icon}</span>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: T.txt }}>{currentData.name}</div>
              <div style={{ fontSize: 11, color: T.txt3 }}>Nivel {currentLevel}/5</div>
            </div>
          </div>
        )}
        {!currentData && (
          <div style={{ background: T.bg3, borderRadius: 12, padding: "8px 16px" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: T.txt3 }}>Sin nivel aún</div>
            <div style={{ fontSize: 11, color: T.txt3 }}>Agrega ingresos y gastos</div>
          </div>
        )}
      </div>

      {/* 24-oct-2026 — Un solo titular con el nivel. Antes el badge decía
          Abundancia y el cuadro de abajo «¡Independencia!». */}
      {vista && (
        <div style={{ marginBottom: 14 }}>
          {simulado
            ? <div style={{ fontSize: 12, color: T.txt2, marginBottom: 4 }}><b style={{ color: T.txt }}>Con los cambios que hiciste en el simulador.</b>{nivelRealTxt ? <> {nivelRealTxt}</> : null}</div>
            : <div style={{ fontSize: 11, color: T.txt3, marginBottom: 4 }}>Tu nivel real, con tus datos guardados. Mueve los sliders o elige un escenario y la barra se mueve con ellos.</div>}
          {trmPendiente && <div style={{ fontSize: 11, color: T.gd, marginBottom: 4 }}>Tus montos en dólares quedan fuera de este nivel: pendiente de tasa. Se suman cuando cargue la TRM.</div>}
          <div style={{ fontSize: 15, fontWeight: 700, color: T.txt, lineHeight: 1.4, overflowWrap: "anywhere" }}>{anio && mesNom ? vista.titular.replace(/^Estás/, `En ${mesNom.toLowerCase()} estás`) : vista.titular}</div>
          {/* 6-dic-2026 (Santiago: "el texto debe explicar que estoy en Abundancia
              en el mes y en el año en Independencia; solo explica uno"). */}
          {textoMesAño && <div data-testid="nivel-mes-anio" style={{ fontSize: 13, color: T.txt, lineHeight: 1.5, marginTop: 6, overflowWrap: "anywhere" }}>{textoMesAño}</div>}
          <div style={{ fontSize: 12, color: T.txt2, marginTop: 4, overflowWrap: "anywhere" }}>
            Tus rentas (netas de los costos de cada activo): <b style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{fm(ni)}/mes</b> · Tus gastos e intereses: <b style={{ whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{fm(te)}/mes</b>
          </div>
          {met && partesObligacion(met).length > 0 && (
            <div style={{ fontSize: 11, color: T.txt3, marginTop: 2, lineHeight: 1.6 }}>
              Se compone de: {partesObligacion(met).map((pt, i) => <span key={pt.clave}>{i > 0 ? " · " : ""}{pt.es} <b style={{ color: T.txt2, fontVariantNumeric: "tabular-nums" }}>{fm(pt.monto)}</b></span>)}
            </div>
          )}
          {met && met.capitalDeuda > 0 && (
            <div style={{ fontSize: 12, color: T.txt2, marginTop: 4 }}>Además abonas <b style={{ fontVariantNumeric: "tabular-nums" }}>{fm(met.capitalDeuda)}/mes</b> a capital de tus deudas: eso es ahorro (tu deuda baja y tu patrimonio sube), por eso no entra al nivel. Sí entra al flujo del mes.</div>
          )}
          <div style={{ fontSize: 12, color: T.txt2, marginTop: 6 }}>Tu nivel de libertad financiera = lo que te pagan tus rentas ÷ (tus gastos + los intereses de tus deudas + el impuesto de renta). El salario paga el mes; las rentas compran tu libertad.</div>
          {/* 5-nov-2026 (Santiago: "si subo o bajo ingresos o gastos esto debería
              moverse en consecuencia"; "debería moverse con el cash flow"). Con
              cambios, se ve qué movió cada slider: cobertura, rentas, gastos y el
              flujo del mes, contra el real. El sueldo mueve el flujo; el nivel
              mide lo que pagan tus activos sin trabajar. */}
          {simulado && real && (() => {
            const cobR = pctPiso(real.ip, real.ob), cobS = pctPiso(ip, ob); // mismo redondeo que el titular
            const filas = [
              { l: "Cobertura de tus rentas", a: `${fmtNumEs(cobR, 0)} %`, b: `${fmtNumEs(cobS, 0)} %`, d: cobS - cobR, pos: true, pct: true },
              { l: "Rentas de tus activos al mes", a: fm(real.ip), b: fm(ip), d: ip - real.ip, pos: true },
              { l: "Gastos e intereses al mes", a: fm(real.ob), b: fm(ob), d: ob - real.ob, pos: false },
              { l: "Flujo del mes (lo que entra menos lo que sale, sueldo incluido; impuesto como el real)", a: fm(real.fl || 0), b: fm(fl || 0), d: (fl || 0) - (real.fl || 0), pos: true },
            ];
            return (
              <div data-testid="nivel-comparado" style={{ marginTop: 10, border: "1px solid " + T.border, borderRadius: 10, overflow: "hidden" }}>
                <div style={{ display: "grid", gridTemplateColumns: "minmax(0,2fr) 1fr 1fr", gap: 8, padding: "6px 12px", fontSize: 11, color: T.txt3, background: "rgba(var(--fp-ink),0.03)" }}>
                  <span></span><span style={{ textAlign: "right" }}>Real hoy</span><span style={{ textAlign: "right" }}>Con tus cambios</span>
                </div>
                {filas.map((f) => {
                  const bueno = f.pos ? f.d > 0 : f.d < 0;
                  const igual = Math.abs(f.d) < (f.pct ? 0.5 : 1);
                  return (
                    <div key={f.l} style={{ display: "grid", gridTemplateColumns: "minmax(0,2fr) 1fr 1fr", gap: 8, padding: "6px 12px", fontSize: 12, borderTop: "1px solid " + T.border, fontVariantNumeric: "tabular-nums" }}>
                      <span style={{ color: T.txt2 }}>{f.l}</span>
                      <span style={{ textAlign: "right", color: T.txt3 }}>{f.a}</span>
                      <span style={{ textAlign: "right", fontWeight: 700, color: igual ? T.txt : bueno ? T.gn : T.rd }}>{f.b}</span>
                    </div>
                  );
                })}
                <div style={{ padding: "6px 12px", fontSize: 11, color: T.txt3, borderTop: "1px solid " + T.border, lineHeight: 1.5 }}>
                  La barra se mueve con tus rentas, tus gastos y tus cuotas. El salario no se tiene en cuenta en tu nivel de libertad financiera (el objetivo es no depender de él): mueve tu flujo del mes, y lo que te sobre e inviertas se vuelve renta.
                </div>
              </div>
            );
          })()}
          {escenarioTxt && (
            <div data-testid="nivel-escenario" style={{ marginTop: 8, fontSize: 12, color: T.txt2, border: "1px dashed " + T.border, borderRadius: 8, padding: "6px 8px" }}>{escenarioTxt}</div>
          )}
          {/* «Te faltan $X/mes» va solo en el cuadro «Siguiente» (QA #58). */}
        </div>
      )}

      {/* 21-oct-2026 — El flujo negativo ya no borra el escalón que los activos
          se ganaron (metrics.js → nivelLibertad). Pero tampoco se puede callar:
          se dice acá, encima de la barra. Si el nivel YA es Déficit, el badge
          lo dice y repetirlo sería ruido. */}

      {/* 31-oct-2026 (Santiago: «es bueno ver en la franja las otras etapas,
          dónde estoy, cuánto falta para la siguiente y qué tan lejos estoy de
          la que acabo de pasar»). Cinco tramos iguales, cada uno con su
          nombre y su meta debajo (no se montan); el tramo actual se llena
          según lo recorrido hacia el siguiente. */}
      {franja({ ip, ob, fl, nivel, titulo: anio ? `${(mesMedido || 1) === new Date().getMonth() + 1 ? "Mes actual" : "Mes"} · ${MESES[(mesMedido || 1) - 1]?.l || ""}` : null, sub: anio ? "sube y baja con los gastos de una sola vez" : null })}
      {anio && anio.ob > 0 && franja({ ...anio, variante: "anio", titulo: "Promedio anual", sub: `rentas ${fm(anio.ip)}/mes · gastos e intereses ${fm(anio.ob)}/mes${simulado ? " · con tus datos guardados" : ""}` })}
      {nivel?.deficitFlujo && currentLevel > 1 && (
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start", background: T.rd + "12", border: "1px solid " + T.rd + "30", borderRadius: 12, padding: "10px 14px", marginBottom: 14 }}>
          <span style={{ fontSize: 15, lineHeight: 1.3 }}></span>
          <div style={{ fontSize: 12, color: T.txt2, lineHeight: 1.5 }}>
            Este mes sale <b style={{ color: T.rd }}>{fm(Math.abs(fl))}</b> más de lo que entra. Tu escalón lo ganan tus activos y no se toca, pero ese hueco lo estás tapando con capital o con deuda.
          </div>
        </div>
      )}

      {/* Lo que el ojo de Gastos/Ingresos dejó fuera de esta cuenta. Ocultar
          es un botón de VER (dice "Ocultar"/"Mostrar"), pero la plata oculta
          desaparecía del nivel sin que nada lo dijera. */}
      {ocultos && (ocultos.nGastos > 0 || ocultos.nIngresos > 0) && (
        <div style={{ borderTop: "1px solid " + T.border, padding: "10px 0 0", marginBottom: 12, fontSize: 12, color: T.txt3, lineHeight: 1.5 }}>
          Esta cuenta <b>no incluye</b> lo que tienes oculto:
          {ocultos.nGastos > 0 && <> {ocultos.nGastos} gasto{ocultos.nGastos > 1 ? "s" : ""} por <b>{fm(ocultos.gastos)}/mes</b></>}
          {ocultos.nGastos > 0 && ocultos.nIngresos > 0 && " y"}
          {ocultos.nIngresos > 0 && <> {ocultos.nIngresos} ingreso{ocultos.nIngresos > 1 ? "s" : ""} por <b>{fm(nombresIngresosOcultos.length ? sumaOcultos(nombresIngresosOcultos) : ocultos.ingresos)}/mes</b>{nombresIngresosOcultos.length > 0 && " en promedio"}</>}
          . Si eso lo sigues pagando o cobrando, vuelve a mostrarlo en su sección para que el nivel sea real.
          {nombresIngresosOcultos.length > 0 && (
            <div style={{ marginTop: 6 }}>
              <button onClick={() => setVerOcultos(!verOcultos)} style={{ background: "none", border: "none", padding: 0, color: T.gd, cursor: "pointer", fontSize: 12, fontWeight: 600 }}>
                {verOcultos ? "Ocultar la lista ▴" : `Ver cuáles son los ${nombresIngresosOcultos.length} ingresos ▾`}
              </button>
              {verOcultos && (
                <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                  {nombresIngresosOcultos.map((n, i) => <li key={i}>{n.nombre}: {n.pendienteTasa ? <b>pendiente de tasa</b> : <b>{fm(n.mensual)}/mes</b>}{n.nota && <span style={{ color: T.txt3 }}> ({n.nota})</span>}
                    {n.revisar && !confirmados.has(n.nombre) && (
                      <div style={{ marginTop: 3, color: T.gd }}>
                        Revisa: ¿es renta de una inversión?{" "}
                        <button onClick={() => setConfirmados(new Set(confirmarRenta(n.nombre)))} style={{ background: "none", border: "1px solid " + T.border, borderRadius: 6, color: T.txt2, cursor: "pointer", fontSize: 11, padding: "1px 6px" }}>Sí, es renta</button>{" "}
                        <button onClick={() => onNavigate && onNavigate("flujo")} style={{ background: "none", border: "1px solid " + T.border, borderRadius: 6, color: T.txt2, cursor: "pointer", fontSize: 11, padding: "1px 6px" }}>No, cambiar categoría</button>
                      </div>
                    )}
                    {n.revisar && confirmados.has(n.nombre) && <span style={{ color: T.txt3 }}> · confirmado como renta</span>}
                  </li>)}
                </ul>
              )}
            </div>
          )}
        </div>
      )}

      {/* 31-oct-2026: las 5 tarjetas se quitaron; la escalera de arriba ya dice lo mismo y cada tramo abre su explicación. */}
      {/* Expanded level explanation */}
      {expandedLvl && (() => {
        const l = LEVELS.find(x => x.id === expandedLvl);
        if (!l) return null;
        const needed = umbral(l);
        const reached = currentLevel >= l.id;
        return (
          <div style={{ background: l.color + "08", border: "1px solid " + l.color + "20", borderRadius: 12, padding: "16px 20px", marginBottom: 16, animation: "fadeIn 0.2s ease" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontSize: 24 }}>{l.icon}</span>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: l.color }}>{l.name}</div>
                  <div style={{ fontSize: 12, color: T.txt3 }}>
                    Nivel {l.id}/5 — {l.porCobertura
                      ? <>Necesitas {fm(needed)}/mes de ingreso pasivo — {l.def.umbral === "esencial"
                          ? <>lo esencial de tu mes, dentro de {fm(te)} de gastos e intereses</>
                          : l.def.factor > 1
                          ? <>tus {fm(te)}/mes de gastos e intereses, dos veces</>
                          : <>tus {fm(te)}/mes de gastos e intereses completos</>}</>
                      : l.requisito}
                  </div>
                </div>
              </div>
              <button onClick={() => setExpandedLvl(null)} style={{ background: "none", border: "none", color: T.txt3, cursor: "pointer", fontSize: 14 }}>✕</button>
            </div>
            <div style={{ fontSize: 13, color: T.txt2, lineHeight: 1.7 }}>{l.detail}</div>
            <div style={{ marginTop: 12, padding: "10px 14px", background: "rgba(var(--fp-ink),0.03)", borderRadius: 10, fontSize: 12 }}>
              {!l.porCobertura
                ? <span style={{ color: T.txt3 }}>Este nivel no se mide con ingreso pasivo sino con tu flujo del mes. Tu ingreso pasivo actual: {fm(ni)}/mes.</span>
                : reached
                ? <span style={{ color: l.color, fontWeight: 700 }}>¡Ya alcanzaste este nivel! Tu ingreso pasivo ({fm(ni)}/mes) supera los {fm(needed)}/mes necesarios.</span>
                : <span style={{ color: T.txt3 }}>Te faltan <strong style={{ color: l.color }}>{fm(needed - ni)}/mes</strong> para alcanzar este nivel. Tu ingreso pasivo actual: {fm(ni)}/mes.</span>
              }
            </div>
          </div>
        );
      })()}

      {/* 31-oct-2026: «Siguiente» ya va en la línea bajo la escalera. */}
      {currentLevel >= 5 && (
        <div style={{ background: "linear-gradient(135deg, rgba(245,158,11,0.1), rgba(245,158,11,0.04))", border: "1px solid rgba(245,158,11,0.25)", borderRadius: 12, padding: 20, textAlign: "center" }}>
          <div style={{ fontSize: 32 }}></div>
          {/* 24-oct-2026 (Santiago: "arriba muestra Abundancia y abajo
              Independencia: ¿en cuál estoy?"). El cartel decía siempre
              "¡Independencia!"; ahora dice el nombre del nivel en que está.
              26-oct-2026 — Se conserva ese nombre dinámico: el #58 lo volvía a
              fijar en "¡Abundancia!". De ahí se toma la segunda línea, que es
              la que evita repetir el porcentaje del titular de arriba. */}
          <div style={{ fontSize: 18, fontWeight: 700, color: T.gd }}>¡{currentData?.name || "Abundancia"}!</div>
          <div style={{ fontSize: 13, color: T.txt2 }}>{anio && mesNom ? `En ${mesNom.toLowerCase()} estás` : "Estás"} en el último nivel{vista?.desborde ? `: ${vista.desborde} de tus gastos e intereses` : ""}.</div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════
// MAIN SIMULATOR
// ═══════════════════════════════════════
export default function SimuladorAvanzado({ user, impuestoData, totals, fmt, onNavigate, onInflacionChange, trmReal, onMarcarRenta }) {

  // 30-ago-2026 — CAUSA RAIZ de "algo salió mal" al abrir el simulador:
  // ReferenceError: trm is not defined.
  // El Sankey (línea ~1878) convertía ingresos en USD usando `trm`, pero esa
  // variable solo existía DENTRO de cuatro useMemo distintos (líneas 370, 511,
  // 593 y 648), cada uno con su propio `const trm = tasa(user)`. En el
  // JSX, fuera de esos bloques, `trm` no existe y el render entero reventaba.
  // El bug es preexistente y no tenía relación con el cambio de expT que se
  // revirtió el 25-ago buscando esta misma falla.
  // Se declara una sola vez acá: los useMemo pueden seguir usando su copia
  // local sin conflicto, y el JSX ya tiene de dónde leerla.
  const trm = tasa(user);
  _fmVista = typeof fmt === "function" ? fmt : null;
  const fxDe = (moneda) => (moneda === "USD" ? trm : 1);

  const [simVals, setSimVals] = useState({});
  // Per-owner toggle: { "<ti>": true/false } keyed by tax detail index.
  // A missing key means "Actual" (default) for that owner.
  const [taxOptimizado, setTaxOptimizado] = useState({});

  // Reset sliders when underlying data changes
  const dataHash = JSON.stringify([
    (user.ingresos||[]).map(i=>i.mensual),
    Object.values(user.gastos||{}).flat().map(g=>g.m),
    (user.deudas||[]).map(d=>d.pg||d.pago)
  ]);
  const [lastHash, setLastHash] = useState(dataHash);
  if(dataHash !== lastHash) { setSimVals({}); setLastHash(dataHash); }
  const [scenario, setScenario] = useState("actual");
  const [simName, setSimName] = useState("");
  // Descripción libre del escenario para que el user detalle contexto ("Que
  // pasa si en 6 meses vendo el AP de Chapinero y bajo la deuda 30%?"). Se
  // exporta tanto al PDF como al Excel para poder compartir con contador o
  // socios de negocio con full contexto del planteo.
  const [simDescripcion, setSimDescripcion] = useState("");
  // Fase 5 flujo anual (18-jul-2026): mes que el user está visualizando en el
  // simulador. Default = mes actual del sistema. Le permite explorar qué
  // pasa en meses futuros con picos de gastos (impuestos, colegios, primas).
  const [mesVisualizado, setMesVisualizado] = useState(() => getMesActual().mes);

  const setVal = useCallback((key, val) => {
    setSimVals((prev) => ({ ...prev, [key]: val }));
  }, []);

  const getVal = useCallback((key, def) => {
    return simVals[key] !== undefined ? simVals[key] : def;
  }, [simVals]);

  const applyScenario = (id) => {
    setScenario(id);
    if (id === "actual") { setSimVals({}); return; }
    const f = FACTORES_ESCENARIO[id] || { i: 1, g: 1 };
    const nv = {};


    (user.ingresos || []).forEach((ing, ii) => {
      const base = getMonto(ing) * (ing.moneda === "USD" ? (tasa(user)) : 1);
      nv[`ing_${ii}`] = Math.round(base * f.i);
    });
    // Conservador "gas +10%": el factor de gastos (f.g) se calculaba y nunca se
    // aplicaba, así que el escenario solo bajaba ingresos. Aportes de Seguridad
    // Social quedan fijos (son por ley sobre el ingreso, no gasto discrecional).
    Object.assign(nv, gastosEscenario(user.gastos, f.g));
    (user.deudas || []).forEach((d, di) => { if ((d.mt||0) > 0) nv[`debt_${di}`] = (d.pago||d.pg||0); });
    // Tax per owner - NOT initialized here, uses getVal fallback to stay fresh
    // Standalone ingresos
    // Dedup ingresos in scenario too
    setSimVals(nv);
  };

  // ── Simulated totals (reactive) ──
  // Tax se recalcula DINÁMICAMENTE usando estimarImpuesto(userSim) donde
  // userSim refleja los overrides de sliders (ingresos/gastos/deudas) +
  // el flag sim=false respetado. Si el usuario sube ingresos con el slider,
  // el impuesto estimado también sube.
  // Toggle Actual/Optimizado por owner (keyed by td.name) elige entre
  // td.impuesto y td.impOptimizado del detalle dinámico.
  // ═══════════════════════════════════════════════════════════════════════════
  // MOTOR DE CÁLCULO — Modelo family office (rediseño 4-jul-2026)
  //
  // Contrato explícito del nuevo modelo mental de FINPATHIA:
  //
  //   INGRESOS:
  //     brutoTotal          = suma de ingresos activos (COP)
  //     retencionMensual    = suma de retenciones (crédito recuperable)
  //     disponibleCuenta    = brutoTotal − retencionMensual
  //                           ← lo que efectivamente entra al banco
  //
  //   EGRESOS (desglose 4-líneas):
  //     A. aportesObligatorios = categoría "Seguridad Social" del gasto
  //     B. gastosFamiliares    = resto de gastos activos
  //     C. cuotasDeudas        = pagos mensuales de deudas
  //     D. impuestoNeto        = max(0, bruto anual − retención) / 12
  //                              ← saldo a pagar en declaración
  //     egresosTotales = A + B + C + D
  //
  //   CASH FLOW:
  //     cashFlow = disponibleCuenta − egresosTotales
  //     independencia = (disponibleCuenta / egresosTotales) × 100
  //
  // Verificación matemática: el nuevo cashFlow es idéntico al viejo
  // (solo estamos reorganizando cómo se muestra, no cambiando la aritmética).
  //   Caso A (bruto≥retención): CF_nuevo = tI − retención − aportes − gastos
  //                             − cuotas − (bruto − retención) = tI − te_viejo ✓
  //   Caso B (bruto<retención): CF_nuevo = tI − retención − aportes − gastos
  //                             − cuotas − 0 = tI − te_viejo ✓ (retención=max)
  //
  // Aliases legacy: ni/tI/gfm/te/cf/ind/tTax preservados para no romper
  // el resto del código que aún los consume. El significado de `ni` cambia
  // de "Bruto" a "Disponible" — intencional, es lo que el user pidió ver.
  // ═══════════════════════════════════════════════════════════════════════════
  const simT = useMemo(() => {
    const trm = tasa(user);
    // 24-oct-2026 (QA #58) — ¿El escenario cambia algo de verdad? Tocar un
    // slider y dejarlo en su valor no es un escenario: en ese caso el nivel del
    // escenario es EXACTAMENTE el real (mismo impuesto, misma TRM).
    let cambio = false;
    const gv = (k, def) => {
      const v = getVal(k, def);
      if (Math.abs((Number(v) || 0) - (Number(def) || 0)) > 0.5) cambio = true;
      return v;
    };

    // ─── PASO 1: Ingresos con overrides de sliders + moneda ──────────────
    const ingSim = (user.ingresos || []).map((ing, ii) => {
      if (ing.sim === false) return ing;
      const baseCop = getMonto(ing) * (ing.moneda === "USD" ? trm : 1);
      const overrideCop = gv(`ing_${ii}`, baseCop);
      const newMensual = ing.moneda === "USD" ? (overrideCop / trm) : overrideCop;
      const it = conSlider(ing, newMensual, getMonto(ing));
      // 5-nov-2026: «Cuenta en tu nivel» probado en el simulador (pas_<idx>).
      const pas = getVal(`pas_${ii}`, null);
      if (pas != null && (pas === "si") !== (tipoIngreso(ing) === "pasivo")) { cambio = true; return { ...it, rentaPasiva: pas === "si" }; }
      return it;
    });
    let brutoTotal = 0;
    ingSim.forEach(ing => {
      if (ing.sim === false) return;
      // NUEVO (18-jul-2026): usa promedio mensualizado según frecuencia
      // Ej: dividendo trimestral $3M → cuenta como $1M/mes en el promedio
      // Retrocompat: ing sin `frecuencia` se asume "mensual" (idéntico al viejo)
      const montoBase = getMonto(ing) * (ing.moneda === "USD" ? trm : 1);
      brutoTotal += montoPromedioMensual({ ...ing, mensual: montoBase });
    });

    // ─── PASO 2: Gastos separados en aportes obligatorios vs familiares ──
    // Los aportes obligatorios (pensión, EPS, ARL) van en la categoría
    // "Seguridad Social" — se muestran en su propia línea del desglose.
    // El independiente los paga de su bolsillo → quedan en Egresos.
    const gasSim = {};
    let aportesObligatorios = 0;
    let gastosFamiliares = 0;
    Object.entries(user.gastos || {}).forEach(([cat, items]) => {
      gasSim[cat] = (items || []).map((g, gi) => {
        if (g.sim === false) return g;
        const newM = gv(`gf_${cat}_${gi}`, getMonto(g));
        return conSlider(g, newM, getMonto(g));
      });
      gasSim[cat].forEach(g => {
        if (g.sim === false) return;
        // NUEVO: promedio mensualizado según frecuencia
        // Ej: impuesto anual $12M → cuenta como $1M/mes en el promedio
        const monto = montoPromedioMensual(g) * (g.moneda === "USD" ? trm : 1); // gastos en dólares, a pesos (como el Dashboard)
        if (cat === "Seguridad Social") aportesObligatorios += monto;
        else gastosFamiliares += monto;
      });
    });
    const tGF = aportesObligatorios + gastosFamiliares; // legacy alias

    // ─── PASO 3: Cuotas de deudas ───────────────────────────────────────
    const deuSim = (user.deudas || []).map((d, di) => {
      if (d.sim === false) return d;
      if ((d.mt || 0) > 0) {
        const newPago = gv(`debt_${di}`, (d.pago || d.pg || 0));
        return { ...d, pago: newPago, pg: newPago };
      }
      return d;
    });
    let cuotasDeudas = 0;
    deuSim.forEach(d => {
      if (d.sim === false) return;
      if ((d.mt || 0) > 0) cuotasDeudas += (d.pago || d.pg || 0) * fraccionAñoDeuda(d);
    });

    // ─── PASO 4: Impuesto + Retención (por owner fiscal) ────────────────
    // impuestoBrutoAnual = lo que la DIAN calcula sobre tu renta gravable
    // retencionAnual     = lo que ya te descontaron del flujo mensual
    // impuestoNeto       = saldo a pagar en la declaración (max 0)
    const userSim = {
      owners: user.owners || [],
      ingresos: ingSim,
      gas: gasSim,
      deu: deuSim,
      inv: user.inv || [],
      trm,
    };
    // 29-oct-2026: escalado al impuesto referente (declaración) — ver lib/impuestoReferente.js
    // 1-ene-2027: sin las marcas de la lectura del año, como en el Dashboard: si no mueves nada, el impuesto es el mismo.
    const dynTax = estimarImpuestoReferente(sinMarcasDeLectura(userSim), user._calRef || {});

    let impuestoBrutoAnual = 0;
    let retencionAnual = 0;
    const saldoPorMes = Array(12).fill(0);
    let deltaImpuestoManual = 0; // lo que el usuario movió a mano en impuestos (slider u optimización)
    (dynTax.detalle || []).forEach(td => {
      const isOpt = !!taxOptimizado[td.name];
      const anualBase = isOpt
        ? (td.impOptBruto != null ? td.impOptBruto : (td.impBruto || 0))
        : (td.impBruto != null ? td.impBruto : (td.impuesto || 0));
      const mesBase = Math.round(anualBase / 12);
      const simImpBrutoMes = gv(`tax_${td.name}`, mesBase);
      const mesSinOpt = Math.round((td.impBruto != null ? td.impBruto : (td.impuesto || 0)) / 12);
      deltaImpuestoManual += simImpBrutoMes - mesSinOpt;
      impuestoBrutoAnual += simImpBrutoMes * 12;
      retencionAnual += (td.reteN || 0);
      // El saldo sale en el mes de la declaración de ese titular, no repartido en 12.
      const saldoOwner = Math.max(0, simImpBrutoMes * 12 - (td.reteN || 0));
      const ow = (user.owners || []).find((o) => o.name === td.name) || { type: td.type };
      for (const p of mesesDePago(ow)) saldoPorMes[p.mes - 1] += saldoOwner * p.fraccion;
    });

    const retencionMensual = Math.round(retencionAnual / 12);
    const impuestoBrutoMensual = Math.round(impuestoBrutoAnual / 12);
    // Promedio mensual para las cifras del año; el detalle mes a mes (saldoPorMes) dice en qué
    // mes sale de verdad el saldo de cada declaración (29-oct-2026).
    // 14-nov-2026 — Por titular: es la suma de saldoPorMes ÷ 12, la misma cifra
    // que pagan las barras del año. Ver saldoImpuestoAnual.
    const impuestoNeto = Math.round(saldoPorMes.reduce((t, x) => t + x, 0) / 12);

    // ─── PASO 5: Consolidación (Disponible → Cash Flow) ─────────────────
    const disponibleCuenta = brutoTotal - retencionMensual;
    const egresosTotales = aportesObligatorios + gastosFamiliares + cuotasDeudas + impuestoNeto;
    const cashFlow = disponibleCuenta - egresosTotales;
    // Índice de independencia = COBERTURA PASIVA (metrics.js), no ingreso total ÷ egresos.
    // Antes un salario que cubría los gastos aparecía como "Independencia 101%".
    const argsMet = { ingresos: ingSim, gastos: gasSim, deudas: deuSim, inv: user.inv || [], trm, retencionMensual, impuestoNeto };
    const met = calcularMetricas(argsMet);
    // 21-oct-2026 — El nivel de libertad se mide contra lo que se paga ESTE mes,
    // no contra el promedio del año. Santiago: "según su información mi
    // independencia financiera se logra con 82 mm, eso no cubre ni mis gastos".
    // No cubría: su Seguridad Social ($27,6M, que arranca en octubre) entraba
    // promediada como $6,9M, y la cuota de una deuda sin saldo cargado ($2,5M)
    // no entraba. Ver metrics.js → calcularBase({ base: "mes" }).
    // 21-oct-2026 — …y contra el mes que el usuario TIENE SELECCIONADO, no
    // contra el del reloj. Sin `mes`, calcularBase cae en getMesActual() y la
    // tarjeta medía octubre mientras la pantalla mostraba otro mes. Es el mismo
    // reclamo del 10-oct sobre el PDF ("si estoy analizando dic por qué me sale
    // arriendo hasta sept"), en la tarjeta.
    const sinCambios = !cambio && !Object.values(taxOptimizado || {}).some(Boolean);
    // 5-nov-2026 (Santiago: "subí un gasto y antes subió; subí un ingreso y
    // antes bajó: está súper loco"). Con cualquier cambio el nivel pasaba a otro
    // cálculo: otra TRM (tasa(user) en vez de la real) y el impuesto re-estimado
    // desde cero, en vez del de tus datos. Ese salto de impuesto pesaba más que
    // el slider y movía la barra al revés. Ahora el escenario usa EXACTAMENTE el
    // cálculo del nivel real con los montos de los sliders; el impuesto queda el
    // real más lo que muevas a mano en impuestos.
    const impReal = impuestoBase(impuestoData);
    const metMes = metricasReales(sinCambios ? user : { ...user, ingresos: ingSim, gastos: gasSim, deudas: deuSim }, {
      retencionMensual: impReal.retencionMensual,
      impuestoNeto: sinCambios ? impReal.impuestoNeto : Math.max(0, impReal.impuestoNeto + deltaImpuestoManual),
      mes: mesVisualizado, trm: trmReal,
    });
    // La cobertura sale de la MISMA base que el nivel. Quedaba en el promedio
    // del año mientras el nivel ya era del mes, así que el KPI "Independencia"
    // de esta misma pantalla contradecía a la tarjeta de abajo.
    const independencia = metMes.coberturaPasiva;

    return {
      // ip/ob/fl son las cifras de la cuenta de libertad: van en la base del
      // nivel (el mes). El flujo del AÑO tiene sus propios campos más abajo
      // (brutoTotal, egresosTotales, cashFlow, ni, te, cf) y sigue en promedio.
      met, metMes, sinCambios, nivel: metMes.nivel, ip: metMes.ip, ob: metMes.ob, fl: metMes.fl,
      // ═══ NUEVO MODELO EXPLÍCITO ═══
      brutoTotal,
      retencionMensual,
      disponibleCuenta,
      aportesObligatorios,
      gastosFamiliares,
      cuotasDeudas,
      impuestoBrutoMensual,
      impuestoNeto,
      saldoPorMes: saldoPorMes.map((x) => Math.round(x)),
      egresosTotales,
      cashFlow,
      independencia,

      // ═══ ALIASES LEGACY (compatibilidad — no romper resto del código) ═══
      // Nota: `ni` ahora significa Disponible (no Bruto). Intencional —
      //  el user pidió ver lo que efectivamente entra a la cuenta.
      tI: brutoTotal,
      ni: disponibleCuenta,
      tGF,
      gfm: tGF,
      tD: cuotasDeudas + impuestoNeto,
      te: egresosTotales,
      cf: cashFlow,
      ind: independencia,
      tTax: impuestoNeto,
      dynTax,
    };
  }, [user, simVals, getVal, taxOptimizado, mesVisualizado, impuestoData, trmReal]);

  // ═══════════════════════════════════════════════════════════════════════
  // FASE 5 (18-jul-2026): simTMes — motor del cash flow DEL MES visualizado.
  //
  // A diferencia de simT (que promedia todo en 12 meses), este motor calcula
  // exactamente lo que pesa el mes seleccionado, considerando:
  //   • Ingresos: mensuales siempre + no-mensuales solo si cae en este mes
  //     (respetando estado pagado/pendiente por año)
  //   • Aportes obligatorios: siempre pesan (son mensuales por diseño)
  //   • Gastos familiares: mensuales siempre + no-mensuales solo si toca
  //   • Cuotas deudas: siempre (mensuales por diseño)
  //   • Impuesto neto y retención: siempre (anualizado ÷ 12, prorrateado)
  //
  // Reutiliza los overrides de sliders y toggles del simT (mismo estado).
  // ═══════════════════════════════════════════════════════════════════════
  const getValEsc = getVal;
  const simTMes = useMemo(() => {
    const trm = tasa(user);
    const { año: añoActual, mes: mesHoy } = getMesActual();
    const mes = mesVisualizado;
    // 14-nov-2026 — Misma regla que las barras y el cierre (cashFlowPorMes): los
    // meses ya cumplidos son datos reales; el escenario solo mueve los que faltan.
    // Sin esto, con un escenario puesto, septiembre decía una cifra en la tabla
    // y otra en su barra.
    const getVal = (k, base) => (mes > mesHoy ? getValEsc(k, base) : base);

    // Ingresos del mes: aplicar overrides de sliders y frecuencia
    const ingSim = (user.ingresos || []).map((ing, ii) => {
      if (ing.sim === false) return ing;
      const baseCop = getMonto(ing) * (ing.moneda === "USD" ? trm : 1);
      const overrideCop = getVal(`ing_${ii}`, baseCop);
      const newMensual = ing.moneda === "USD" ? (overrideCop / trm) : overrideCop;
      return conSlider(ing, newMensual, getMonto(ing));
    });
    let brutoDelMes = 0;
    ingSim.forEach(ing => {
      if (ing.sim === false) return;
      const montoBase = getMonto(ing) * (ing.moneda === "USD" ? trm : 1);
      brutoDelMes += montoDelMes(conSlider(ing, montoBase, getMonto(ing)), añoActual, mes) + extrasIngresoDelMes(ing, añoActual, mes, trm);
    });

    // Gastos del mes: aportes obligatorios vs familiares
    let aportesObligatoriosMes = 0;
    let gastosFamiliaresMes = 0;
    Object.entries(user.gastos || {}).forEach(([cat, items]) => {
      const gasWithOverrides = (items || []).map((g, gi) => {
        if (g.sim === false) return g;
        const newM = getVal(`gf_${cat}_${gi}`, getMonto(g));
        return conSlider(g, newM, getMonto(g));
      });
      gasWithOverrides.forEach(g => {
        if (g.sim === false) return;
        const monto = montoDelMes(g, añoActual, mes) * (g.moneda === "USD" ? trm : 1)
          + extrasCajaDelMes(g, añoActual, mes, trm); // 14-nov-2026: gastos extraordinarios del mes
        if (cat === "Seguridad Social") aportesObligatoriosMes += monto;
        else gastosFamiliaresMes += monto;
      });
    });

    // Cuotas deudas: siempre mensuales por diseño (retrocompat con simT)
    // Cuotas del MES: solo deudas cuyo rango de vigencia incluye este mes
    // (20-jul-2026, Santiago: "las deudas también pueden ser hasta X mes").
    let cuotasDeudasMes = 0;
    (user.deudas || []).forEach((d, di) => {
      if (!deudaViva(d)) return;
      cuotasDeudasMes += cuotaDeudaDelMes(d, getVal(`debt_${di}`, d.pago || d.pg || 0),
                                          añoActual, mes, user?.trm);
    });

    // Retención proporcional al ingreso del mes; impuesto de renta parejo.
    const retencionMes = retencionDelMes(brutoDelMes, simT.brutoTotal || 0, simT.retencionMensual || 0);
    // El saldo de la declaración sale en su mes (29-oct-2026), no 1/12 cada mes.
    const impuestoNetoMes = simT.saldoPorMes ? (simT.saldoPorMes[mes - 1] || 0) : (simT.impuestoNeto || 0);

    // Consolidación
    const disponibleMes = brutoDelMes - retencionMes;
    const inversionesMes = aportesInversionDelMes(user, añoActual, mes, trm).total;
    const egresosMes = aportesObligatoriosMes + gastosFamiliaresMes + cuotasDeudasMes + impuestoNetoMes + inversionesMes;
    const cashFlowMes = disponibleMes - egresosMes;

    return {
      mes,
      añoActual,
      brutoDelMes,
      retencionMes,
      disponibleMes,
      aportesObligatoriosMes,
      gastosFamiliaresMes,
      cuotasDeudasMes,
      impuestoNetoMes,
      egresosMes,
      cashFlowMes,
      // Delta vs promedio (para mostrar en color)
      deltaVsPromedio: cashFlowMes - (simT.cashFlow || 0),
    };
  }, [user, simVals, mesVisualizado, getVal, simT.cuotasDeudas, simT.retencionMensual, simT.impuestoNeto, simT.saldoPorMes, simT.cashFlow]);

  // ═══════════════════════════════════════════════════════════════════════
  // expT — LO QUE SE EXPORTA (rehecho 01-sep-2026)
  //
  // Santiago, 12-ago: "uno debería ver lo que está en el simulador, es decir
  // el mes que se está revisando". La pantalla muestra simTMes (el mes
  // seleccionado) pero el PDF y el Excel leían simT (el mes PROMEDIO). Con un
  // pico de predial la diferencia era de trece veces: la pantalla decía
  // $200.000 de cash flow y el documento exportado $2.700.000.
  //
  // Esto ya se había hecho el 12-ago y se revirtió el 25-ago buscando la causa
  // de que el simulador no abriera. Esa hipótesis era equivocada: el culpable
  // era un ReferenceError de `trm` en el Sankey, corregido aparte. Se rehace
  // ahora sabiendo que este código nunca fue el problema.
  //
  // expT traduce el mes visualizado a las MISMAS claves que usa simT, para que
  // los exports cambien su fuente de datos y no su estructura.
  // Los ratios se RECALCULAN con las cifras del mes: la independencia de un mes
  // con prima no es la del promedio, y copiarla sería mezclar dos periodos.
  const expT = useMemo(() => {
    const disponible = simTMes.disponibleMes || 0;
    const egresos = simTMes.egresosMes || 0;
    return {
      ...simT,
      brutoTotal: simTMes.brutoDelMes || 0,
      retencionMensual: simTMes.retencionMes || 0,
      disponibleCuenta: disponible,
      aportesObligatorios: simTMes.aportesObligatoriosMes || 0,
      gastosFamiliares: simTMes.gastosFamiliaresMes || 0,
      gfm: simTMes.gastosFamiliaresMes || 0,
      cuotasDeudas: simTMes.cuotasDeudasMes || 0,
      impuestoNeto: simTMes.impuestoNetoMes || 0,
      egresosTotales: egresos,
      te: egresos,
      ni: disponible,
      cf: simTMes.cashFlowMes || 0,
      // ind / independencia: se heredan de simT (cobertura pasiva, metrics.js)
    };
  }, [simT, simTMes]);

  // Nombre del mes exportado, para rotular los documentos.
  const mesLabel = (MESES.find((m) => m.v === mesVisualizado)?.l) || "";

  // ═══════════════════════════════════════════════════════════════════════
  // DRIVERS DEL MES (20-jul-2026, Santiago): "sería espectacular poder
  // saber qué fue lo que más afectó positiva o negativamente el cash flow
  // del mes elegido". Comparamos cada item contra su comportamiento TÍPICO
  // (promedio mensualizado): la diferencia es su "efecto" sobre este mes.
  //   · Ingreso anual que cae este mes → efecto POSITIVO grande
  //   · Impuesto/seguro que se paga este mes → efecto NEGATIVO grande
  //   · Variable con pico/valle → efecto según se aleje de su promedio
  // ═══════════════════════════════════════════════════════════════════════
  const driversDelMes = useMemo(() => {
    const trm = tasa(user);
    const { año: añoD } = getMesActual();
    const mes = mesVisualizado;
    const drivers = [];

    // 05-sep-2026 (Santiago: "en mayo no había renta de Frank y me dice que
    // tuve menos 9mm en ingresos Frank; si Frank apenas empieza en octubre
    // esto no debería pasar").
    //
    // El caso real: RENTA LAKE VILLA FRANK son $39.000.000 vigentes de octubre
    // a diciembre. El promedio anual reparte eso entre 12 meses = $9.750.000.
    // En mayo el monto real es 0, así que la resta contra el promedio daba
    // -$9,75M y el análisis lo reportaba como algo que "afectó a mayo en
    // negativo".
    //
    // Es un error conceptual, no de cálculo: un ingreso que todavía no empieza
    // no le quitó plata a mayo. Simplemente no existía. Esta lista responde
    // "qué movió ESTE mes respecto a lo típico", y un concepto fuera de su
    // vigencia no movió nada -- no es un faltante, es una ausencia esperada.
    // Mostrarlo además hace desconfiar de toda la lista.
    //
    // 27-sep-2026 — El guard usaba getRangoMeses, la vigencia DECLARADA, y eso
    // dejaba pasar los items variables: su rango suele quedar en enero-diciembre
    // aunque los montos cubran solo unos meses. Un ingreso que arranca en
    // septiembre seguia reportandose como faltante de mayo. rangoEfectivo acota
    // el rango a los meses con monto cargado. Mismo error del caso Frank,
    // entrando por otra puerta.
    const fueraDeVigencia = (item, mes) => {
      const { desde, hasta } = rangoEfectivo(item);
      return mes < desde || mes > hasta;
    };

    // Ingresos: delta positivo = empuja el cash flow ARRIBA
    (user.ingresos || []).forEach(ing => {
      if (ing.sim === false) return;
      if (fueraDeVigencia(ing, mes)) return;   // no empezó todavía, o ya terminó
      const base = { ...ing, mensual: (Number(ing.mensual) || 0) * (ing.moneda === "USD" ? trm : 1) };
      const montoMes = montoDelMes(base, añoD, mes);
      const delta = montoMes - montoPromedioMensual(base);
      if (delta !== 0) drivers.push({ nombre: ing.nombre || ing.fuente || "Ingreso", efecto: delta, monto: montoMes, tipo: "ingreso" });
    });
    // Gastos: MÁS gasto que lo típico = empuja ABAJO (signo invertido)
    Object.entries(user.gastos || {}).forEach(([cat, items]) => {
      (items || []).forEach(g => {
        if (g.sim === false) return;
        if (fueraDeVigencia(g, mes)) return;   // no empezó todavía, o ya terminó
        const montoMesG = montoDelMes(g, añoD, mes);
        const delta = montoMesG - montoPromedioMensual(g);
        if (delta !== 0) drivers.push({ nombre: g.c || cat, efecto: -delta, monto: montoMesG, tipo: "gasto" });
      });
    });

    // Umbral de relevancia: efectos chicos no son "nota importante"
    const umbral = Math.max(500_000, Math.abs(simT.cashFlow || 0) * 0.03);
    let relevantes = drivers.filter(d => Math.abs(d.efecto) >= umbral);

    // 26-jul-2026 (Santiago: "si algo no se paga en un mes no es un punto de
    // los más relevantes para informar").
    // Tenía razón. Un gasto que simplemente NO CAE no explica nada: no es una
    // decisión ni un cambio, es una ausencia. Aparecía en el podio solo porque
    // el orden era por valor absoluto y ese mes no había nada más grande —
    // arriba tenía movimientos de $16,7M y $8,25M, contra sus $3,4M.
    // Ahora los "no cae este mes" van al final: solo entran si no hay
    // suficientes movimientos reales que contar. Un mes tranquilo sigue
    // teniendo explicación; un mes movido no la desperdicia en una ausencia.
    const esAusencia = (d) => d.tipo === "gasto" && d.monto === 0;
    relevantes.sort((a, b) => {
      const aA = esAusencia(a), bA = esAusencia(b);
      if (aA !== bA) return aA ? 1 : -1;
      return Math.abs(b.efecto) - Math.abs(a.efecto);
    });
    return {
      positivos: relevantes.filter(d => d.efecto > 0).slice(0, 3),
      negativos: relevantes.filter(d => d.efecto < 0).slice(0, 3),
    };
  }, [user, mesVisualizado, simT.cashFlow]);

  // ═══════════════════════════════════════════════════════════════════════
  // Widget mini de flujo anual (Fase 3 - 18-jul-2026).
  // Calcula cash flow por cada uno de los 12 meses del año actual usando
  // el mismo motor que simTMes pero iterando 12 veces. Solo produce el
  // resumen visual — el módulo /flujo tiene el detalle completo.
  // ═══════════════════════════════════════════════════════════════════════
  const cashFlowPorMes = useMemo(() => {
    const trm = tasa(user);
    const { año, mes: mesHoy } = getMesActual();
    return Array.from({ length: 12 }, (_, i) => {
      const mes = i + 1;
      // Meses cumplidos = datos reales; solo los meses que faltan toman el escenario
      // (mismo criterio que la gráfica `proj`).
      const ov = (clave, base) => (mes > mesHoy ? getVal(clave, base) : base);
      let ingresosMes = 0;
      // Los sliders/escenario mueven el ingreso y el gasto: sin pasar por getVal
      // el «Cierre de {año} · con este escenario» solo reaccionaba a cuotas e
      // impuesto, y no cambiaba entre Actual / Conservador / Optimista / Crisis.
      (user.ingresos || []).forEach((ing, ii) => {
        if (ing.sim === false) return;
        const montoBase = getMonto(ing) * (ing.moneda === "USD" ? trm : 1);
        ingresosMes += montoDelMes(conSlider(ing, ov(`ing_${ii}`, montoBase), montoBase), año, mes) + extrasIngresoDelMes(ing, año, mes, trm);
      });
      let aportesObl = 0, gastosFam = 0;
      Object.entries(user.gastos || {}).forEach(([cat, items]) => {
        (items || []).forEach((g, gi) => {
          if (g.sim === false) return;
          const monto = montoDelMes(conSlider(g, ov(`gf_${cat}_${gi}`, getMonto(g)), getMonto(g)), año, mes) * (g.moneda === "USD" ? trm : 1)
            + extrasCajaDelMes(g, año, mes, trm); // 14-nov-2026: gastos extraordinarios del mes
          if (cat === "Seguridad Social") aportesObl += monto;
          else gastosFam += monto;
        });
      });
      // ═══ UNIFICACIÓN CON EL DASHBOARD (27-sep-2026) ═══════════════════
      // Esta franja y AñoEnCurso daban cifras distintas para el mismo período:
      // ene–sep salía $947,6M de egresos en el dashboard y $919,1M acá. Dos
      // criterios conviviendo sobre el mismo hecho, que es lo peor que puede
      // pasar en una herramienta patrimonial. Se adopta el del dashboard, que
      // es el correcto en los dos puntos:
      //
      //  · CUOTAS — pasan por montoDelMes, que respeta frecuencia Y vigencia.
      //    El chequeo anterior (cuotaDeudaEnMes) solo miraba el rango de meses,
      //    así que una deuda con frecuencia no mensual se cobraba los 12 meses.
      //    El override del slider se conserva: entra como monto base.
      //
      //  · RETENCIÓN — sigue al ingreso del mes. Si un mes entra menos, retienen
      //    menos. Antes se aplicaba plana e igual en los 12 meses, lo que en un
      //    año con ingresos desparejos desplaza el cash flow mes a mes aunque el
      //    total anual cuadre. El impuesto de renta sí va parejo: es una
      //    obligación anual, no un descuento sobre cada pago.
      let cuotas = 0;
      (user.deudas || []).forEach((d, di) => {
        if (!deudaViva(d)) return;
        cuotas += cuotaDeudaDelMes(d, ov(`debt_${di}`, d.pago || d.pg || 0), año, mes, trm);
      });
      const retencion = retencionDelMes(ingresosMes, simT.brutoTotal || 0, simT.retencionMensual || 0);
      // El saldo de la declaración sale en su mes, no 1/12 cada mes (29-oct-2026).
      const impNeto = simT.saldoPorMes ? (simT.saldoPorMes[mes - 1] || 0) : (simT.impuestoNeto || 0);
      // 14-nov-2026: aportes extraordinarios a inversiones del mes (salen de caja, no son gasto).
      const inversiones = aportesInversionDelMes(user, año, mes, trm).total;
      const cf = (ingresosMes - retencion) - (aportesObl + gastosFam + cuotas + impNeto + inversiones);
      // 14-sep-2026 (Santiago: "es super bueno ver cuánto ha ingresado total
      // en el año, cuánto ha salido y cuánto ha quedado"). El cálculo ya tenía
      // las dos patas; solo devolvía el neto y se perdían.
      const entra = ingresosMes;
      const sale = retencion + aportesObl + gastosFam + cuotas + impNeto + inversiones;
      // 14-nov-2026 — Desglose por mes: el promedio de la tabla "mes vs promedio"
      // sale de aquí (Σ 12 meses ÷ 12), la misma fuente de las barras y del cierre.
      return { mes, mesLabel: MESES.find(m => m.v === mes)?.l.slice(0, 3) || "", cashFlow: cf, entra, sale,
        retencion, disponible: ingresosMes - retencion, aportes: aportesObl, gastosFam, cuotas, impuesto: impNeto,
        inversiones, egresos: aportesObl + gastosFam + cuotas + impNeto + inversiones };
    });
  }, [user, getVal, trm, simT.retencionMensual, simT.impuestoNeto, simT.saldoPorMes, simT.brutoTotal]);

  // ── Baseline (sin overrides de simVals, sin toggle Optimizado) ──
  // Reproduce la misma fórmula de simT pero usando los valores de la data
  // tal cual. Esto permite comparar simulado vs. base apples-to-apples.
  // Salida sigue el mismo contrato Bruto → Disponible → Cash Flow.
  const baseT = useMemo(() => {
    // Ingresos brutos
    // 26-jul-2026 — AUDITORÍA DE VARIABLES (pedido de Santiago tras el bug de
    // RAPICREDIT en diciembre). Este baseline sumaba los valores CRUDOS de
    // ingresos, gastos y deudas: ignoraba frecuencia, vigencia y tabla mensual.
    // Un ingreso que solo entra de oct a dic contaba los 12 meses; un gasto
    // anual contaba como mensual. Es el mismo error de frecuencia que se
    // corrigió en el motor principal, sobreviviendo acá.
    // Se usa montoPromedioMensual (no montoDelMes) porque el baseline es la
    // referencia ANUAL contra la que se compara el mes simulado.
    let brutoTotal = 0;
    (user.ingresos || []).forEach((ing) => {
      if (ing.sim === false) return;
      brutoTotal += montoPromedioMensual(ing) * (ing.moneda === "USD" ? (tasa(user)) : 1);
    });

    // Gastos: aportes obligatorios vs familiares
    let aportesObligatorios = 0;
    let gastosFamiliares = 0;
    Object.entries(user.gastos || {}).forEach(([cat, items]) => {
      items.forEach((g) => {
        if (g.sim === false) return;
        const monto = montoPromedioMensual(g) * (g.moneda === "USD" ? (tasa(user)) : 1);
        if (cat === "Seguridad Social") aportesObligatorios += monto;
        else gastosFamiliares += monto;
      });
    });
    const tGF = aportesObligatorios + gastosFamiliares;

    // Cuotas de deudas
    let cuotasDeudas = 0;
    (user.deudas || []).forEach((d) => {
      if ((d.mt || 0) > 0 && d.sim !== false) cuotasDeudas += montoPromedioMensual({ ...d, mensual: (d.pago || d.pg || 0) }) * (d.moneda === "USD" ? (tasa(user)) : 1);
    });

    // Impuesto y retención
    let impuestoBrutoAnual = 0;
    let retencionAnual = 0;
    ((impuestoData && impuestoData.detalle) || []).forEach((td) => {
      const anual = td.impBruto != null ? td.impBruto : (td.impuesto || 0);
      impuestoBrutoAnual += anual;
      retencionAnual += (td.reteN || 0);
    });
    const retencionMensual = Math.round(retencionAnual / 12);
    const impuestoNeto = Math.round(saldoImpuestoAnual((impuestoData && impuestoData.detalle) || []) / 12);

    // Consolidación
    const disponibleCuenta = brutoTotal - retencionMensual;
    const egresosTotales = tGF + cuotasDeudas + impuestoNeto;
    const cashFlow = disponibleCuenta - egresosTotales;

    return {
      brutoTotal, retencionMensual, disponibleCuenta,
      aportesObligatorios, gastosFamiliares, cuotasDeudas, impuestoNeto,
      egresosTotales, cashFlow,
      // Aliases legacy
      ni: disponibleCuenta, te: egresosTotales, cf: cashFlow,
      tTax: impuestoNeto, tGF,
    };
  }, [user, impuestoData]);

  // 24-oct-2026 (QA #58) — Nivel real: solo datos guardados, sin simVals.
  const metReal = useMemo(() => metricasReales(user, {
    retencionMensual: baseT.retencionMensual, impuestoNeto: baseT.impuestoNeto, mes: mesVisualizado, trm: trmReal,
  }), [user, baseT, mesVisualizado, trmReal]);
  // 6-dic-2026: el nivel del promedio del año, para la segunda franja.
  const metAño = useMemo(() => metricasPromedioAño(user, {
    retencionMensual: baseT.retencionMensual, impuestoNeto: baseT.impuestoNeto, trm: trmReal,
  }), [user, baseT, trmReal]);

  // ── 14-sep-2026 · Gráfica del año: lo real + el escenario ────────────────
  // Santiago: "es una sola gráfica, se puede mostrar el actual de lo que va del
  // año presente más el nuevo escenario".
  //
  // Lo que había era una recta: `actual: baseT.cf * i`. El cash flow
  // multiplicado por el número de mes, o sea una línea perfecta cuya única
  // información -- la pendiente -- ya estaba en las tarjetas de abajo. Y
  // asumía que todos los meses son iguales, que es justo lo que los datos de
  // Santiago desmienten: mayo da -$10,7M por picos de gastos y otros meses son
  // positivos. La recta no solo no informaba: desinformaba.
  //
  // Ahora una sola línea acumulada: de enero al mes actual con los montos
  // REALES mes a mes, y del mes actual a diciembre con el escenario simulado.
  // El quiebre entre las dos series es "hoy".
  const cfDelMes = useCallback((mes, conOverrides) => {
    const trm = tasa(user);
    const { año: añoActual } = getMesActual();
    const vg = (clave, base) => (conOverrides ? getVal(clave, base) : base);

    let bruto = 0;
    (user?.ingresos || []).forEach((ing, ii) => {
      if (ing.sim === false) return;
      const baseCop = getMonto(ing) * (ing.moneda === "USD" ? trm : 1);
      bruto += montoDelMes(conSlider(ing, vg(`ing_${ii}`, baseCop), baseCop), añoActual, mes) + extrasIngresoDelMes(ing, añoActual, mes, trm);
    });

    let aportes = 0, gastosFam = 0;
    Object.entries(user?.gastos || {}).forEach(([cat, items]) => {
      (items || []).forEach((g, gi) => {
        if (g.sim === false) return;
        const monto = montoDelMes(conSlider(g, vg(`gf_${cat}_${gi}`, getMonto(g)), getMonto(g)), añoActual, mes);
        if (cat === "Seguridad Social") aportes += monto; else gastosFam += monto;
      });
    });

    let cuotas = 0;
    (user?.deudas || []).forEach((d, di) => {
      if (d.sim === false || (d.mt || 0) <= 0) return;
      cuotas += cuotaDeudaDelMes(d, vg(`debt_${di}`, d.pago || d.pg || 0),
                                 añoActual, mes, user?.trm);
    });

    // Mismo criterio que simTMes y que el dashboard: retención proporcional al
    // ingreso del mes, impuesto de renta parejo.
    const t = conOverrides ? simT : baseT;
    const retencion = retencionDelMes(bruto, t.brutoTotal || 0, t.retencionMensual || 0);
    const impuesto = t.impuestoNeto || 0;
    return (bruto - retencion) - (aportes + gastosFam + cuotas + impuesto);
  }, [user, simT, baseT, getVal]);

  const proj = useMemo(() => {
    const { mes: mesHoy } = getMesActual();
    const filas = [];
    let accReal = 0, accSim = 0;
    for (let m = 1; m <= 12; m++) {
      const real = cfDelMes(m, false);
      const sim = cfDelMes(m, true);
      // Hasta el mes actual mandan los datos reales; después, el escenario.
      if (m <= mesHoy) { accReal += real; accSim = accReal; }
      else { accSim += sim; }
      filas.push({
        m: MESES.find((x) => x.v === m)?.l?.slice(0, 3) || String(m),
        // La serie real corta en el mes actual; la simulada arranca ahí mismo
        // para que las dos líneas se toquen y se lea como una sola.
        real: m <= mesHoy ? accReal : null,
        simulado: m >= mesHoy ? accSim : null,
      });
    }
    return filas;
  }, [cfDelMes]);

  const scs = [
    { id: "actual", i: "", l: "Actual", d: "Valores reales", c: T.bl },
    { id: "conservador", i: "", l: "Conservador", d: "Ing -20%, gas +10%", c: T.txt2 },
    { id: "optimista", i: "", l: "Optimista", d: "Ing +30%, gas -15%", c: T.gn },
    { id: "crisis", i: "", l: "Crisis", d: "Ing -40%", c: T.rd },
  ];

  return (
    <div style={{overflowX:"hidden"}}>
      <PageHeader label={`Ajusta ${new Date().getFullYear()}`} title="Bienestar financiero" subtitle="Mueve las perillas de este mismo año —ingresos, gastos, deudas— y mira a dónde te lleva."/>

      {/* ═══ Card de escenario ═══
          Agrupa nombre + descripción + export en una card sutil bajo el header,
          alineada con la jerarquía visual del resto de la página. Antes esto
          flotaba alineado a la derecha del PageHeader lo que rompía la
          diagramación (screenshot Santiago 4-jul-2026). */}
      <div style={{ background: T.card, border: "1px solid " + T.border, borderRadius: 12, padding: 20, marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12, marginBottom: 14 }}>
          <div style={{ minWidth: 0, flex: "1 1 auto" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: T.txt3, letterSpacing: 1.2, marginBottom: 4 }}>
              Escenario
            </div>
            <div style={{ fontSize: 12, color: T.txt2, lineHeight: 1.5 }}>
              Nómbralo y descríbelo para exportarlo en PDF o Excel y compartirlo con tu contador o socios.
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexShrink: 0, alignItems: "flex-start" }}>
            <button onClick={()=>{
              const w = window.open("","_blank");
              const fecha = new Date().toLocaleDateString("es-CO",{day:"numeric",month:"long",year:"numeric"});
              const scenarioName = simName || "Simulación";
              const scenarioDesc = simDescripcion || "";
              const niveles = NIVELES.map((n) => n.nombre);
              const nivel = (simT.nivel?.nivel || 1) - 1;
              
              // Build income rows
              // BUG FIX 4-jul-2026: sesión anterior solo se arregló el PDF del
              // Dashboard (App.jsx generatePDF). Este PDF del Simulador tenía
              // el mismo bug — mostraba y sumaba items con sim===false. Los
              // KPIs de arriba (simT.ni/te/cf/ind) ya filtraban bien vía el
              // useMemo simT línea 291 pero las tablas del cuerpo del PDF
              // NO. Ahora aplican el mismo filtro sim!==false que el resto
              // del sistema (patrón DeudasModule:93 GastosModule:272 etc).
              // 26-jul-2026 — auditoría: el reporte ordenaba y mostraba por `mensual`
                // crudo, así que un ingreso de vigencia parcial se listaba con su
                // valor pleno y quedaba mal ordenado frente a los demás.
                // 10-oct-2026 (Santiago: "si estoy analizando dic por qué me sale
                // arriendo hasta sept"). El PDF decía el mes en el encabezado pero
                // listaba cada ítem con su valor fijo del año. Ahora cada fila es
                // lo del MES visualizado, con el override del slider, y los que
                // no aplican quedan marcados en vez de mostrar un monto falso.
                const { año: añoPdf } = getMesActual();
                const mesPdfL = (MESES.find(m => m.v === mesVisualizado) || {}).l || "";
                const trmPdf = tasa(user);
                const ingMes = (user.ingresos||[]).map((i, idx) => {
                  if (i.sim === false) return null;
                  const base = montoDelMes(i, añoPdf, mesVisualizado) * (i.moneda === "USD" ? trmPdf : 1);
                  return { i, v: getVal("ing_"+idx, base) };
                }).filter(Boolean).sort((a,b)=>b.v-a.v);
                // 14-dic-2026 (Santiago: «este reporte no parece estar bien»): lo que no entra este mes va en una sola línea, no como renglones vacíos.
                const noEntran = ingMes.filter(({ v }) => !(v > 0)).map(({ i }) => i.nombre || "").filter(Boolean);
                const ingRows = ingMes.filter(({ v }) => v > 0).map(({ i, v }) => {
                const cap = i.capital && i.tasa ? `<span style="color:#888;font-size:10px">Capital: ${fmtPlataEs(i.capital)} × ${fmtTasaEs(i.tasa)}</span>` : "";
                const monto = v > 0
                  ? `<span style="font-weight:600;color:#00a804">$${Math.round(v).toLocaleString("es-CO")}</span>`
                  : `<span style="color:var(--fp-txt2);font-size:10px">no aplica en ${mesPdfL.toLowerCase()}</span>`;
                return `<tr style="${v > 0 ? "" : "color:var(--fp-txt2)"}"><td>${i.nombre||""}</td><td style="color:#888">${i.categoria||""}</td><td style="text-align:right">${monto}</td><td>${cap}</td></tr>`;
              }).join("");
              
              // Build expense rows by category — filtra items apagados dentro
              // de cada categoría y elimina categorías que quedaron vacías
              // (por si todos los items estaban apagados).
              const gasCats = Object.entries(user.gastos||{}).map(([cat,items])=>{
                // Mismo criterio que ingresos: lo del mes visualizado, con slider.
                const active = (items||[]).map((g, gi) => g.sim === false ? null : ({ ...g, _v: montoDelMes(conSlider(g, getVal("gf_"+cat+"_"+gi, getMonto(g)), getMonto(g)), añoPdf, mesVisualizado) * (g.moneda === "USD" ? trmPdf : 1) })).filter(Boolean).filter(g => g._v > 0);
                return {cat,total:active.reduce((s,g)=>s+g._v,0),items:active};
              }).filter(g=>g.total>0).sort((a,b)=>b.total-a.total);
              const gasRows = gasCats.map(g => {
                const detail = g.items.slice(0,3).map(i=>i.c).join(", ");
                return `<tr><td>${g.cat === "Inmueble arrendado" ? "Gastos de tus inmuebles arrendados" : g.cat}</td><td style="color:#888;font-size:10px">${detail}</td><td style="text-align:right;font-weight:600;color:#e64800">$${Math.round(g.total).toLocaleString("es-CO")}</td></tr>`;
              }).join("");
              
              // Build debt rows — filtra apagadas y las que no tienen saldo
              const deuRows = (user.deudas||[]).map((d, di) => {
                if (d.sim === false || (d.mt||0) <= 0) return "";
                const cuota = cuotaDeudaDelMes(d, getVal("debt_"+di, d.pago || d.pg || 0), añoPdf, mesVisualizado, trmPdf);
                const cuotaTxt = cuota > 0 ? `$${Math.round(cuota).toLocaleString("es-CO")}/mes` : `<span style="color:var(--fp-txt2);font-size:10px">sin cuota en ${mesPdfL.toLowerCase()}</span>`;
                return `<tr><td>${d.n||d.nombre||""}</td><td style="text-align:right">$${Math.round(d.mt||0).toLocaleString("es-CO")}</td><td style="text-align:right">${cuotaTxt}</td><td style="text-align:right">${d.ts||0}%</td></tr>`;
              }).join("");
              
              const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>FINPATHIA — ${scenarioName}</title>
<style>
:root{--fp-bg:#ffffff;--fp-card:#ffffff;--fp-raised:#f4f4f5;--fp-txt:#18181b;--fp-txt2:#52525b;--fp-txt3:#71717a;--fp-line:#d4d4d8;--fp-ink:0,0,0} /* ventana aparte: la paleta va aquí */
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:-apple-system,system-ui,sans-serif;font-size:11px;color:#222;padding:20px 28px;max-width:800px;margin:0 auto}
h1{font-size:18px;font-weight:800;color:#00a804;margin:0 0 2px}
h2{font-size:13px;font-weight:700;color:#333;margin:16px 0 6px;border-bottom:1px solid #ddd;padding-bottom:3px}
.sub{font-size:10px;color:#888;margin-bottom:12px}
.desc{background:#f9fafb;border-left:3px solid #00a804;padding:10px 14px;margin:0 0 14px;font-size:11px;color:var(--fp-line);line-height:1.5;border-radius:0 6px 6px 0}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px}
.grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:10px}
.grid4{display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:6px;margin-bottom:10px}
.kpi{background:#f8f8f8;border:1px solid var(--fp-txt);border-radius:6px;padding:8px 10px;text-align:center}
.kpi .label{font-size:9px;color:#888;text-transform:uppercase;font-weight:600}
.kpi .val{font-size:18px;font-weight:800;margin-top:2px}
.gn{color:#00a804}.rd{color:#e64800}.bl{color:#2563eb}.or{color:#d97706}
table{width:100%;border-collapse:collapse;font-size:10px;margin-bottom:8px}
th{background:#f5f5f5;padding:4px 6px;text-align:left;font-size:9px;font-weight:600;color:#666;border-bottom:1px solid #ddd}
td{padding:4px 6px;border-bottom:1px solid #f0f0f0}
.bar-container{height:14px;background:#f0f0f0;border-radius:7px;margin:4px 0;overflow:hidden}
.bar-fill{height:100%;border-radius:7px}
.footer{margin-top:16px;padding-top:8px;border-top:1px solid #ddd;font-size:9px;color:#aaa;text-align:center}
.diag{background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;padding:10px 14px;font-size:11px;line-height:1.6}
@media print{@page{size:letter portrait;margin:12mm}}
</style></head><body>
<h1>FINPATHIA — ${scenarioName}</h1>
<div class="sub">${scenarioName} • Mes analizado: ${mesPdfL} ${añoPdf} • Generado el ${fecha}</div>
${scenarioDesc ? `<div class="desc">${scenarioDesc.replace(/</g,"&lt;").replace(/\n/g,"<br>")}</div>` : ""}

<!-- Fase 4 PDF: bloque de desglose family office reemplaza los KPIs planos.
     Muestra Bruto → Retención → Disponible del lado ingresos y las 4 líneas
     del desglose de egresos. Es el bloque protagonista del PDF. -->
<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:16px 0 20px">

  <!-- Card Ingresos -->
  <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:14px">
    <div style="font-size:9px;color:var(--fp-txt3);letter-spacing:1.2px;text-transform:uppercase;font-weight:700;margin-bottom:10px">Ingresos de ${mesPdfL} ${añoPdf}</div>
    <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px">
      <span style="color:var(--fp-line)">Ingresos brutos</span>
      <span style="font-weight:500">$${Math.round(expT.brutoTotal||0).toLocaleString("es-CO")}</span>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:10px;padding-left:8px;border-left:2px solid #e5e7eb">
      <span style="color:#3b82f6">− Retención en la fuente <span style="color:var(--fp-txt2);font-size:9px">(anticipo del impuesto de renta)</span></span>
      <span style="color:#3b82f6;font-weight:500">−$${Math.round(expT.retencionMensual||0).toLocaleString("es-CO")}</span>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:14px;font-weight:800;padding-top:8px;border-top:1px solid #d1d5db">
      <span style="color:#00a804">= DISPONIBLE</span>
      <span style="color:#00a804">$${Math.round(expT.disponibleCuenta||0).toLocaleString("es-CO")}</span>
    </div>
  </div>

  <!-- Card Egresos -->
  <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:14px">
    <div style="font-size:9px;color:var(--fp-txt3);letter-spacing:1.2px;text-transform:uppercase;font-weight:700;margin-bottom:10px">Egresos de ${mesPdfL} ${añoPdf}</div>
    <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px">
      <span style="color:#f59e0b">A. Aportes obligatorios</span>
      <span style="color:#f59e0b">$${Math.round(expT.aportesObligatorios||0).toLocaleString("es-CO")}</span>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px">
      <span style="color:var(--fp-line)">B. Gastos familiares</span>
      <span>$${Math.round(expT.gastosFamiliares||0).toLocaleString("es-CO")}</span>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:4px">
      <span style="color:var(--fp-line)">C. Cuotas de deudas</span>
      <span>$${Math.round(expT.cuotasDeudas||0).toLocaleString("es-CO")}</span>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:8px">
      <span style="color:#3b82f6">D. Impuesto de renta por pagar este mes</span>
      <span style="color:#3b82f6">$${Math.round(expT.impuestoNeto||0).toLocaleString("es-CO")}</span>
    </div>
    <div style="display:flex;justify-content:space-between;font-size:14px;font-weight:800;padding-top:8px;border-top:1px solid #d1d5db">
      <span style="color:#e64800">= EGRESOS TOTALES</span>
      <span style="color:#e64800">$${Math.round(expT.egresosTotales||expT.te||0).toLocaleString("es-CO")}</span>
    </div>
  </div>
</div>

<!-- Cash Flow protagonista -->
<div style="background:${expT.cf>=0?'#f0fdf4':'#fef2f2'};border:2px solid ${expT.cf>=0?'#00a804':'#e64800'};border-radius:10px;padding:14px 20px;margin-bottom:20px;display:flex;justify-content:space-between;align-items:center">
  <div>
    <div style="font-size:10px;color:${expT.cf>=0?'#00a804':'#e64800'};font-weight:700;letter-spacing:1.5px;text-transform:uppercase">${expT.cf>=0?'Flujo de caja de '+mesPdfL+' · para ahorrar o invertir':'Flujo de caja de '+mesPdfL+' · te falta'}</div>
    <div style="font-size:26px;font-weight:800;color:${expT.cf>=0?'#00a804':'#e64800'};margin-top:4px">$${Math.round(expT.cf).toLocaleString("es-CO")}<span style="font-size:11px;color:var(--fp-txt2);font-weight:400">/mes</span></div>
    <div style="font-size:10px;color:var(--fp-txt3);margin-top:3px">Disponible $${Math.round(expT.disponibleCuenta||0).toLocaleString("es-CO")} − Egresos $${Math.round(expT.egresosTotales||expT.te||0).toLocaleString("es-CO")}</div>
  </div>
  <div style="display:flex;gap:22px;text-align:center">
    <div><div style="font-size:9px;color:var(--fp-txt3);letter-spacing:0.6px">PROMEDIO DE ${añoPdf}</div><div style="font-size:17px;font-weight:700;color:${simT.cf>=0?'#00a804':'#e64800'}">$${Math.round(simT.cf).toLocaleString("es-CO")}<span style="font-size:10px;font-weight:400;color:var(--fp-txt2)">/mes</span></div><div style="font-size:9px;color:var(--fp-txt3)">$${Math.round(simT.cf*12).toLocaleString("es-CO")} en el año</div></div>
    <div style="border-left:1px solid #d1d5db;padding-left:22px"><div style="font-size:9px;color:var(--fp-txt3);letter-spacing:0.6px">NIVEL DE LIBERTAD</div><div style="font-size:17px;font-weight:700;color:${expT.ind>=100?'#00a804':'#f59e0b'}">${fmtPctEs((expT.ind||0), 0)}</div></div>
    <div style="border-left:1px solid #d1d5db;padding-left:22px"><div style="font-size:9px;color:var(--fp-txt3);letter-spacing:0.6px">NIVEL</div><div style="font-size:13px;font-weight:700;color:#3b82f6">${niveles[nivel]} (${nivel+1}/5)</div></div>
  </div>
</div>

<h2>Ingresos de ${mesPdfL}</h2>
<table><thead><tr><th>Fuente</th><th>Categoría</th><th style="text-align:right">Monto</th><th>Detalle</th></tr></thead>
<tbody>${ingRows}</tbody>
<tfoot><tr style="font-weight:700;border-top:2px solid #00a804"><td colspan="2">TOTAL BRUTO</td><td style="text-align:right;color:#00a804">$${Math.round(expT.brutoTotal||expT.ni||0).toLocaleString("es-CO")}</td><td></td></tr></tfoot>
</table>
${noEntran.length ? `<div style="font-size:10px;color:var(--fp-txt2);margin:-2px 0 8px">No entran en ${mesPdfL.toLowerCase()}: ${noEntran.map((x) => String(x).replace(/</g, "&lt;")).join(", ")}.</div>` : ""}

<h2>Gastos de ${mesPdfL}</h2>
<table><thead><tr><th>Categoría</th><th>Principales</th><th style="text-align:right">Total</th></tr></thead>
<tbody>${gasRows}</tbody>
<tfoot><tr style="font-weight:700;border-top:2px solid #e64800"><td colspan="2">TOTAL GASTOS</td><td style="text-align:right;color:#e64800">$${Math.round(expT.gfm).toLocaleString("es-CO")}</td></tr></tfoot>
</table>

${deuRows ? `<h2>Cuotas de ${mesPdfL}</h2>
<table><thead><tr><th>Deuda</th><th style="text-align:right">Saldo</th><th style="text-align:right">Cuota</th><th style="text-align:right">Tasa</th></tr></thead>
<tbody>${deuRows}</tbody>
<tfoot><tr style="font-weight:700;border-top:2px solid #e64800"><td>TOTAL CUOTAS</td><td></td><td style="text-align:right;color:#e64800">$${Math.round(expT.cuotasDeudas||0).toLocaleString("es-CO")}/mes</td><td></td></tr></tfoot>
</table>` : ""}

<h2>Cómo se calcula tu nivel de libertad financiera</h2>
<table><tbody>
<tr><td>Rentas que no dependen de tu trabajo, netas de sus costos (${mesPdfL})</td><td style="text-align:right;font-weight:600">$${Math.round(simT.ip||0).toLocaleString("es-CO")}/mes</td></tr>
<tr><td>÷ Gastos de vida + intereses de deudas + impuesto (${mesPdfL})</td><td style="text-align:right;font-weight:600">$${Math.round(simT.ob||0).toLocaleString("es-CO")}/mes</td></tr>
<tr style="font-weight:700"><td>= Nivel de libertad financiera</td><td style="text-align:right">${fmtPctEs((expT.ind||0), 0)}</td></tr>
</tbody></table>
<div style="font-size:10px;color:var(--fp-txt2);line-height:1.5;margin-bottom:6px">El salario no suma: el nivel mide cuánto de tu vida pagan tus activos si dejas de trabajar. Los abonos a capital de las deudas no restan, porque son ahorro.</div>
${(() => { const av = [];
  (user.deudas || []).forEach((d) => { if (d.sim !== false && (d.mt || 0) > 0 && !(Number(d.ts) > 0)) av.push(`${String(d.n || d.nombre || "Una deuda").replace(/</g, "&lt;")} (saldo $${Math.round(d.mt).toLocaleString("es-CO")}) tiene tasa 0 %: sus intereses no se cuentan. Si paga intereses, tu nivel real es menor.`); });
  (user.ingresos || []).forEach((i) => { const t = Number(i.tasa) || 0, tPct = t > 1 ? t : t * 100; if (i.sim !== false && i.capital && tPct >= 15) av.push(`${String(i.nombre || "").replace(/</g, "&lt;")} rinde ${fmtTasaEs(i.tasa)} al año sobre $${Math.round(i.capital).toLocaleString("es-CO")}: es un rendimiento alto. Si baja, tu nivel baja.`); });
  return av.length ? `<div class="diag" style="background:#fffbeb;border-color:#fde68a"><b>Revisa estos datos antes de confiar en la cifra</b><br>${av.join("<br>")}</div>` : ""; })()}

<div style="margin-top:14px;padding:8px 10px;border:1px solid #e5e7eb;border-radius:6px;font-size:10px;color:var(--fp-txt2);line-height:1.5">${avisoNoAsesoria()}</div>
<div class="footer">FINPATHIA — Informe generado el ${fecha} • finpathia.com</div>
</body></html>`;
              w.document.write(html);
              w.document.close();
              setTimeout(()=>w.print(), 500);
            }} style={{background:"#00c805",color:"#000",border:"none",padding:"9px 16px",borderRadius:10,cursor:"pointer",fontWeight:700,fontSize:13,flexShrink:0,display:"flex",alignItems:"center",gap:6}}>PDF</button>
          <button onClick={async()=>{
              // Dynamic import de SheetJS para no cargar 500KB en el bundle
              // inicial — solo se descarga cuando el user hace click en Excel.
              const XLSX = await import("xlsx");
              const fecha = new Date().toLocaleDateString("es-CO",{day:"numeric",month:"long",year:"numeric"});
              const scenarioName = simName || "Simulacion";
              const scenarioDesc = simDescripcion || "";
              const niveles = NIVELES.map((n) => n.nombre);
              const nivel = (expT.nivel?.nivel || 1) - 1;

              const wb = XLSX.utils.book_new();

              // ── HOJA 1: Resumen ejecutivo ──
              const resumenData = [
                ["FINPATHIA — Simulación de Escenario"],
                [],
                ["Escenario:", scenarioName],
                ["Fecha:", fecha],
                ["Mes simulado:", mesLabel + " " + simTMes.añoActual],
                ...(scenarioDesc ? [["Descripción:", scenarioDesc]] : []),
                [],
                ["═══ INGRESOS (Bruto → Retención → Disponible) ═══"],
                [`Bruto Total — ${mesLabel}`, Math.round(expT.brutoTotal || 0)],
                ["Bruto Total anual (promedio de los 12 meses)", Math.round((simT.brutoTotal || 0) * 12)],
                ["Retención en la fuente mensual (recuperable)", Math.round(expT.retencionMensual || 0)],
                ["Retención anual (crédito tributario, promedio 12 meses)", Math.round((simT.retencionMensual || 0) * 12)],
                [`DISPONIBLE EN CUENTA — ${mesLabel}`, Math.round(expT.disponibleCuenta || 0)],
                ["DISPONIBLE EN CUENTA anual (promedio de los 12 meses)", Math.round((simT.disponibleCuenta || 0) * 12)],
                [],
                ["═══ EGRESOS (desglose 4 líneas) ═══"],
                ["A. Aportes obligatorios (pensión + salud)", Math.round(expT.aportesObligatorios || 0)],
                ["B. Gastos familiares (vivienda, educación, etc.)", Math.round(expT.gastosFamiliares || 0)],
                ["C. Cuotas de deudas mensuales", Math.round(expT.cuotasDeudas || 0)],
                ["D. Impuesto neto (saldo tras retención)", Math.round(expT.impuestoNeto || 0)],
                ["EGRESOS TOTALES", Math.round(expT.egresosTotales || expT.te || 0)],
                [],
                ["═══ CASH FLOW ═══"],
                ["Cash flow mensual", Math.round(expT.cf)],
                ["Cash flow anual (promedio de los 12 meses)", Math.round(simT.cf*12)],
                ["Cash flow diario", Math.round(expT.cf/30)],
                [],
                ["═══ NIVEL DE LIBERTAD ═══"],
                ["Índice de independencia (%)", Number((expT.ind||0).toFixed(2))],
                ["Nivel de libertad", `${niveles[nivel]} (${nivel+1}/5)`],
                ["Estado independencia", expT.ind>=100?"Alcanzada":"En construcción"],
                ["Estado cash flow", expT.cf>=0?"Positivo":"Negativo"],
                ["Falta para independencia (mensual)", Math.max(0, Math.round((expT.egresosTotales || expT.te) - (expT.disponibleCuenta || expT.ni)))],
              ];
              const wsResumen = XLSX.utils.aoa_to_sheet(resumenData);
              wsResumen["!cols"] = [{wch:48},{wch:22}];
              XLSX.utils.book_append_sheet(wb, wsResumen, "Resumen");

              // ── HOJA 2: Ingresos ──
              const ingresosData = [["Fuente","Categoría","Monto Mensual","Moneda","Capital","Tasa Anual %","Anual"]];
              (user.ingresos||[]).filter(i=>i.sim!==false).sort((a,b)=>(b.mensual||0)-(a.mensual||0)).forEach(i => {
                ingresosData.push([
                  i.nombre || "",
                  i.categoria || "",
                  Math.round(montoPromedioMensual(i)),   // 26-jul-2026: era `mensual` crudo, ignoraba frecuencia y vigencia
                  i.moneda || "COP",
                  i.capital || 0,
                  i.tasa || 0,
                  Math.round(totalAnualItem(i)),
                ]);
              });
              ingresosData.push([]);
              ingresosData.push(["TOTAL BRUTO","",Math.round(expT.brutoTotal||expT.ni||0),"","","",Math.round((expT.brutoTotal||expT.ni||0)*12)]);
              const wsIng = XLSX.utils.aoa_to_sheet(ingresosData);
              wsIng["!cols"] = [{wch:30},{wch:20},{wch:16},{wch:8},{wch:18},{wch:12},{wch:16}];
              XLSX.utils.book_append_sheet(wb, wsIng, "Ingresos");

              // ── HOJA 3: Gastos ──
              const gastosData = [["Categoría","Ítem","Monto","Tipo"]];
              Object.entries(user.gastos||{}).forEach(([cat, items]) => {
                (items||[]).filter(g=>g.sim!==false).forEach(g => {
                  gastosData.push([cat, g.c || "", Math.round(g.m || 0), g.t === "f" ? "Fijo" : "Variable"]);
                });
              });
              gastosData.push([]);
              gastosData.push(["TOTAL","",Math.round(expT.gfm),""]);
              const wsGas = XLSX.utils.aoa_to_sheet(gastosData);
              wsGas["!cols"] = [{wch:24},{wch:32},{wch:16},{wch:12}];
              XLSX.utils.book_append_sheet(wb, wsGas, "Gastos");

              // ── HOJA 4: Deudas ──
              const deudasData = [["Deuda","Saldo","Cuota Mensual","Tasa %","Meses Restantes"]];
              (user.deudas||[]).filter(d=>d.sim!==false && (d.mt||0)>0).forEach(d => {
                deudasData.push([
                  d.n || d.nombre || "",
                  Math.round(d.mt || 0),
                  Math.round(d.pg || 0),
                  d.ts || 0,
                  d.meses || d.n_cuotas || "",
                ]);
              });
              const totalDeudas = (user.deudas||[]).filter(d=>d.sim!==false && (d.mt||0)>0).reduce((s,d)=>s+(d.mt||0),0);
              const totalCuotas = (user.deudas||[]).filter(d=>d.sim!==false && (d.mt||0)>0).reduce((s,d)=>s+(d.pg||0),0);
              deudasData.push([]);
              deudasData.push(["TOTAL", Math.round(totalDeudas), Math.round(totalCuotas), "", ""]);
              const wsDeu = XLSX.utils.aoa_to_sheet(deudasData);
              wsDeu["!cols"] = [{wch:30},{wch:18},{wch:16},{wch:10},{wch:16}];
              XLSX.utils.book_append_sheet(wb, wsDeu, "Deudas");

              // Nombre de archivo limpio (sin caracteres raros para el filesystem)
              const safeName = scenarioName.replace(/[^\w\s-]/g,"").replace(/\s+/g,"_").slice(0,40) || "simulacion";
              const fileDate = new Date().toISOString().slice(0,10);
              XLSX.writeFile(wb, `FINPATHIA_${safeName}_${fileDate}.xlsx`);
            }} style={{background:"#059669",color:"#fff",border:"none",padding:"9px 16px",borderRadius:10,cursor:"pointer",fontWeight:700,fontSize:13,flexShrink:0,display:"flex",alignItems:"center",gap:6}}>Excel</button>
          </div>
        </div>

        {/* Inputs: nombre + descripción del escenario. Grid responsivo que en
            desktop pone el nombre y la descripción en 2 columnas y en mobile
            los apila (auto-fit + minmax). */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))", gap: 10 }}>
          <input
            type="text"
            value={simName}
            onChange={e=>setSimName(e.target.value)}
            placeholder="Nombre del escenario…"
            style={{ background: T.bg3, border: "1px solid " + T.border, borderRadius: 10, padding: "10px 14px", color: T.txt, fontSize: 13, outline: "none", width: "100%" }}
          />
          <textarea
            value={simDescripcion}
            onChange={e=>setSimDescripcion(e.target.value)}
            placeholder="Descripción (opcional): contexto, supuestos, decisiones a evaluar…"
            rows={1}
            style={{ background: T.bg3, border: "1px solid " + T.border, borderRadius: 10, padding: "10px 14px", color: T.txt, fontSize: 13, outline: "none", resize: "vertical", fontFamily: "inherit", lineHeight: 1.5, minHeight: 42, width: "100%" }}
          />
        </div>
      </div>

      {/* ═══ FREEDOM BAR — reacts to simulated values ═══ */}
      {/* 21-oct-2026 — La barra mide contra la obligación del MES (met.mes),
          no contra el promedio del año (simT.ob). Ver metrics.js. */}
      {/* 24-oct-2026 (QA #58) — La barra muestra el nivel REAL (metReal, datos
          guardados). Sliders y escenarios solo aparecen como «Nivel en este
          escenario», nunca reemplazan el real. */}
      {/* 4-nov-2026 (Santiago: "si uno altera los sliders del simulador debería
          moverse también la barra de dónde está uno, Seguridad o Independencia;
          muevo los sliders y eso no se mueve"). Reemplaza la decisión del 24-oct:
          con cambios, la barra muestra el escenario y el nivel real queda escrito
          como referencia; sin cambios, es el nivel real. */}
      <ConfirmarIngresos ingresos={user.ingresos} fmt={fmPesos} /* 6-dic-2026 (Codex, PR 191): aquí cada monto va en su moneda con «USD» al lado; no se convierte */ onMarcar={onMarcarRenta} />
      <FreedomBarLive ip={(simT.sinCambios ? metReal : simT.metMes).ip} ob={(simT.sinCambios ? metReal : simT.metMes).ob}
        fl={(simT.sinCambios ? metReal : simT.metMes).fl} nivel={(simT.sinCambios ? metReal : simT.metMes).nivel}
        met={simT.sinCambios ? metReal : simT.metMes}
        anio={metAño}
        ocultos={metReal.ocultos} mesMedido={metReal.mesMedido}
        simulado={!simT.sinCambios}
        real={{ ip: metReal.ip, ob: metReal.ob, fl: metReal.fl }}
        nivelRealTxt={!simT.sinCambios && metReal.nivel?.nivel ? `Tu nivel real hoy, con tus datos guardados: ${LEVELS[metReal.nivel.nivel - 1]?.name || ""} (${fmtNumEs(pctPiso(metReal.ip, metReal.ob), 0)} %).` : null}
        escenarioTxt={null}
        trmPendiente={metReal.trmPendiente}
        pistaSeguridad={pistaEsenciales(metReal)}
        nombresIngresosOcultos={ingresosOcultos(user.ingresos, trmReal)} onNavigate={onNavigate} />

      {/* Scenario presets */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, marginBottom: 20 }}>
        {scs.map((sc) => {
          const a = scenario === sc.id;
          return (
            <button key={sc.id} onClick={() => applyScenario(sc.id)} style={{
              padding: 14, borderRadius: 12, border: "2px solid " + (a ? sc.c : T.border),
              background: a ? sc.c + "10" : T.card, cursor: "pointer", textAlign: "center",
            }}>
              <div style={{ fontSize: 20 }}>{sc.i}</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: a ? sc.c : T.txt2 }}>{sc.l}</div>
              <div style={{ fontSize: 11, color: T.txt3 }}>{sc.d}</div>
            </button>
          );
        })}
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          Widget mini de Flujo Anual (Fase 3 - 18-jul-2026).
          Muestra los 12 meses del año actual como micro-barras del cash flow
          con la línea de promedio. Click en cualquier parte lleva al módulo
          /flujo-anual completo con detalle mes a mes.
          ═══════════════════════════════════════════════════════════════════ */}
      {onNavigate && (() => {
        const maxAbs = Math.max(...cashFlowPorMes.map(m => Math.abs(m.cashFlow)), 1);
        const mesActualNum = getMesActual().mes;
        return (
          <div
            onClick={() => onNavigate("flujo")}
            style={{
              background: T.card,
              border: `1px solid ${T.border}`,
              borderRadius: 12,
              padding: "14px 18px",
              marginBottom: 14,
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = T.gd + "60"; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = T.border; }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: T.txt3, letterSpacing: 1.2 }}>Cómo se comporta tu año</div>
                <div style={{ fontSize: 12, color: T.txt2, marginTop: 2 }}>Flujo de caja mes a mes {getMesActual().año} · toca un mes para verlo en detalle</div>
              </div>
              <div style={{ fontSize: 12, color: T.gd, fontWeight: 700, whiteSpace: "nowrap" }}>Ver detalle completo →</div>
            </div>
            {/* 14-sep-2026 (Santiago: "aquí es súper bueno ver cuánto ha
                ingresado total en el año, cuánto ha salido y cuánto ha quedado,
                como se ve en el dashboard de la página inicial").
                Las barras mostraban la FORMA del año pero ningún total: se veía
                que marzo fue rojo y octubre verde, y no cuánta plata es eso.
                El cálculo ya tenía las dos patas separadas y solo devolvía el
                neto.
                Se corta en el mes actual a propósito: "ha ingresado" es lo que
                YA pasó. Mezclar meses futuros daría un total que suena a hecho
                y todavía es una proyección -- el mismo error que ya nos costó
                tres vueltas con el acumulado. */}
            {(() => {
              const { mes: mesHoy } = getMesActual();
              const hasta = cashFlowPorMes.filter((m) => m.mes <= mesHoy);
              const entra = hasta.reduce((t, m) => t + (m.entra || 0), 0);
              const sale = hasta.reduce((t, m) => t + (m.sale || 0), 0);
              const queda = entra - sale;
              const mesNom = MESES.find((x) => x.v === mesHoy)?.l || "";
              const restantes = 12 - mesHoy;
              // 27-sep-2026 (Santiago: "en el simulador que también se vea como
              // el dashboard, el actual y proyectado"). Mismo par de preguntas
              // y mismo lenguaje visual que AñoEnCurso: lo cumplido con fondo
              // neutro, el cierre con fondo verde tenue y cifras a menor
              // opacidad. Sin contorno punteado.
              //
              // Diferencia propia del simulador: acá el cierre NO es "con lo
              // que tienes cargado" sino "con este escenario" — se mueve con los
              // sliders y con el preset elegido. Decirlo evita que se lea como
              // un pronóstico fijo.
              // La etiqueta decía "Ejecutado" a secas y debajo iban las 12
              // barras del año: dos rangos distintos apilados sin separación.
              // El rango siempre fue enero–mes actual; faltaba decirlo y, sobre
              // todo, mostrar también el cierre, que es la otra mitad de la
              // pregunta.
              const entraAño = cashFlowPorMes.reduce((t, m) => t + (m.entra || 0), 0);
              const saleAño = cashFlowPorMes.reduce((t, m) => t + (m.sale || 0), 0);
              const quedaAño = entraAño - saleAño;
              const Celda = ({ etiqueta, valor, color, tenue }) => (
                <div style={{ flex: "1 1 110px", minWidth: 0 }}>
                  <div style={{ fontSize: 11, color: T.txt3, letterSpacing: 0.4, fontWeight: 700 }}>{etiqueta}</div>
                  <div style={{ fontSize: tenue ? 13.5 : 15, fontWeight: tenue ? 700 : 800,
                        color, marginTop: 2, fontFamily: "monospace",
                        opacity: tenue ? 0.82 : 1 }}>
                    {(valor < 0 ? "−$" : "$") + Math.abs(Math.round(valor)).toLocaleString("es-CO")}
                  </div>
                </div>
              );
              const Grupo = ({ titulo, sub, proyectado, children }) => (
                <div style={{ flex: "1 1 265px", minWidth: 0, padding: "10px 13px",
                      background: proyectado ? "rgba(0,200,5,0.05)" : T.bg3,
                      border: `1px solid ${proyectado ? "rgba(0,200,5,0.18)" : T.border}`,
                      borderRadius: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.9, color: T.txt3 }}>{titulo}</div>
                  <div style={{ fontSize: 11, color: T.txt3, opacity: 0.8, marginTop: 1 }}>{sub}</div>
                  <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8 }}>{children}</div>
                </div>
              );
              return (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap",
                      marginTop: 10, marginBottom: 4 }}>
                  <Grupo titulo="A la fecha"
                         sub={`Enero–${mesNom.toLowerCase()} · ${mesHoy} ${mesHoy === 1 ? "mes cumplido" : "meses cumplidos"}`}>
                    <Celda etiqueta="Ingresos" valor={entra} color={T.gn} />
                    <Celda etiqueta="Egresos" valor={sale} color={T.rd} />
                    <Celda etiqueta="Flujo neto" valor={queda} color={queda >= 0 ? T.gn : T.rd} />
                  </Grupo>
                  {restantes > 0 && (
                    <Grupo proyectado titulo={`Cierre de ${getMesActual().año}`}
                           sub="Año completo · con este escenario">
                      <Celda tenue etiqueta="Ingresos" valor={entraAño} color={T.gn} />
                      <Celda tenue etiqueta="Egresos" valor={saleAño} color={T.rd} />
                      <Celda tenue etiqueta="Flujo neto" valor={quedaAño} color={quedaAño >= 0 ? T.gn : T.rd} />
                    </Grupo>
                  )}
                </div>
              );
            })()}

            {/* Mini barras del cash flow por mes */}
            <div style={{ display: "flex", alignItems: "flex-end", height: 60, gap: 4, marginTop: 8 }}>
              {cashFlowPorMes.map((m) => {
                const heightPct = (Math.abs(m.cashFlow) / maxAbs) * 100;
                const positivo = m.cashFlow >= 0;
                const esActual = m.mes === mesActualNum;
                // 27-sep-2026 — Lo ejecutado y lo proyectado se veían idénticos:
                // solo el mes en curso estaba resaltado, así que septiembre y
                // noviembre pesaban igual a la vista.
                //
                // Primer intento: barras huecas con contorno punteado para el
                // futuro. Santiago: "no me gusta lo proyectado en línea
                // punteada, estaba mejor en el verde como tramado". Tenía
                // razón: el contorno punteado rompe la lectura de la forma del
                // año, que es justamente para lo que sirve esta franja. El
                // relleno translúcido separa igual de bien el dato del supuesto
                // y deja la silueta intacta.
                const esFuturo = m.mes > mesActualNum;
                const color = positivo ? T.gn : T.rd;
                // 14-nov-2026 — La barra elige el mes (Santiago: "y uno poder ahí
                // mismo cambiar de mes"). El contorno marca el mes que se está viendo.
                const esSel = m.mes === mesVisualizado;
                return (
                  <div key={m.mes} role="button" tabIndex={0} aria-label={`Ver ${m.mesLabel}`}
                    onClick={(e) => { e.stopPropagation(); setMesVisualizado(m.mes); }}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); setMesVisualizado(m.mes); } }}
                    style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", cursor: "pointer" }}>
                    <div style={{
                      width: "100%",
                      height: `${Math.max(heightPct, 2)}%`,
                      background: color,
                      opacity: esActual ? 1 : (esFuturo ? 0.3 : 0.85),
                      borderRadius: "3px 3px 0 0",
                      border: esSel ? `1.5px solid ${T.gd}` : "none",
                    }} title={`${m.mesLabel}: ${fm(m.cashFlow)}${esFuturo ? " (proyectado)" : ""}`} />
                    <div style={{ fontSize: 11, color: esSel ? T.gd : T.txt3, marginTop: 3,
                          fontWeight: esSel || esActual ? 700 : 500, opacity: esFuturo ? 0.6 : 1 }}>{m.mesLabel}</div>
                  </div>
                );
              })}
            </div>
            {mesActualNum < 12 && (
              <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 9, fontSize: 11, color: T.txt3 }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <span style={{ width: 13, height: 8, background: T.gn, opacity: 0.7, borderRadius: 3 }} />
                  Ejecutado
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <span style={{ width: 13, height: 8, background: T.gn, opacity: 0.3, borderRadius: 3 }} />
                  Proyectado
                </span>
              </div>
            )}
          </div>
        );
      })()}

      {/* ═══════════════════════════════════════════════════════════════════
          14-nov-2026 — FLUJO DE CAJA: mes elegido contra el promedio del año.
          Reemplaza las tarjetas "Ingresos/Egresos mensuales" (eran el promedio
          sin decirlo) y el hero con "Al año / Al día / Independencia". El mes
          y el promedio salen de cashFlowPorMes, la fuente de las barras y del
          cierre: promedio = Σ 12 meses ÷ 12. Ver FlujoMesVsPromedio.jsx.
          ═══════════════════════════════════════════════════════════════════ */}
      {(() => {
        const filas = cashFlowPorMes.map((m) => ({
          bruto: m.entra, retencion: m.retencion, disponible: m.disponible, aportes: m.aportes,
          gastosFam: m.gastosFam, cuotas: m.cuotas, impuesto: m.impuesto, inversiones: m.inversiones, egresos: m.egresos, flujo: m.cashFlow,
        }));
        const filaProm = promedioFilas(filas);
        const filaMes = filas[mesVisualizado - 1] || filaProm;
        const hayEscenario = baseT.cashFlow != null && Math.abs(filaProm.flujo - (baseT.cashFlow || 0)) >= 1
          && Math.abs((simT.cashFlow || 0) - (baseT.cashFlow || 0)) >= 1;
        return (
          <FlujoMesVsPromedio T={T} fm={fm} mes={mesVisualizado} año={getMesActual().año} mesActual={getMesActual().mes}
            onMes={(m) => setMesVisualizado(Math.min(12, Math.max(1, m)))}
            filaMes={filaMes} filaProm={filaProm}
            deltaEscenario={hayEscenario ? filaProm.flujo - (baseT.cashFlow || 0) : null}>
            {(() => {
              const todos = [...driversDelMes.positivos, ...driversDelMes.negativos]
                .sort((a, b) => Math.abs(b.efecto) - Math.abs(a.efecto));
              if (todos.length === 0) return null;
              // TOP 3 (20-jul-2026, Santiago: "consideremos el 1, 2, 3 más
              // importante") — los 3 mayores movimientos del mes, numerados.
              const top3 = todos.slice(0, 3);
              // 27-sep-2026 — El sufijo de gastos no nombraba el caso más común:
              // gastar MENOS que lo habitual. Decía "gasto que no cae este mes",
              // que solo es cierto cuando el monto es cero; si el gasto cayó
              // pero por debajo de su promedio, la frase era falsa y el signo +
              // en verde lo hacía leer como un ingreso.
              //
              // Es el reclamo de Santiago con BROOKFORT, y volvió a aparecer en
              // el desglose de FlujoAnual con ARRIENDO. Ahora cada línea dice su
              // naturaleza y por qué suma o resta, con las mismas palabras en
              // las dos pantallas.
              const sufijo = (d) => {
                if (d.tipo === "gasto") {
                  if (d.monto === 0) return " (gasto que no cae este mes)";
                  return d.efecto > 0 ? " (gasto · ahorro vs. lo habitual)" : " (gasto · por encima de lo habitual)";
                }
                return d.efecto > 0 ? " (ingreso · más que lo habitual)" : " (ingreso · menos que lo habitual)";
              };
              return (
                <div style={{ fontSize: 12, color: T.txt2, background: "rgba(var(--fp-ink),0.03)", border: `1px solid ${T.bd}`, borderRadius: 8, padding: "7px 11px", lineHeight: 1.7, marginTop: 10 }}>
                  <strong style={{ color: T.txt }}>Por qué este mes se movió</strong> <span style={{ opacity: 0.75 }}>(vs mes promedio):</span>{" "}
                  {top3.map((d, i) => {
                    const c = d.efecto > 0 ? T.gn : T.rd;
                    return (
                      <span key={i}>
                        {i > 0 && " · "}
                        {/* 25-jul-2026 (Santiago: "¿esto sí es un comentario
                            acertado? que me considere en julio pensión de Ana
                            cuando ni siquiera aplica"). El cálculo estaba bien
                            —la pensión vale $0 en julio y por eso el mes rinde
                            $3,4M más que el promedio— pero la redacción lo
                            hacía parecer un cobro: se leía
                            "PENSION ANA $0 +$3.447.094".
                            Mostrar "$0" al lado de un "+" invita a leerlo como
                            suma. Cuando el monto del mes es cero, ahora se dice
                            explícitamente que no se paga y el número aparece
                            como ahorro contra el promedio. */}
                        <strong>{i + 1}.</strong> {d.nombre}{" "}
                        {d.monto !== 0 && (
                          <span style={{ fontFamily: "monospace", opacity: 0.8 }}>{fm(d.monto)}{" "}</span>
                        )}
                        {d.monto === 0 && d.tipo === "gasto" ? (
                          <>
                            <span style={{ color: c, opacity: 0.85 }}>no se paga este mes: </span>
                            <span style={{ color: c, fontWeight: 700, fontFamily: "monospace" }}>{fm(Math.abs(d.efecto))}</span>
                            <span style={{ color: c, opacity: 0.85 }}> menos que un mes promedio</span>
                          </>
                        ) : (
                          <>
                            <span style={{ color: c, fontWeight: 700, fontFamily: "monospace" }}>{d.efecto > 0 ? "+" : ""}{fm(d.efecto)}</span>
                            <span style={{ color: c, opacity: 0.85 }}>{sufijo(d)}</span>
                          </>
                        )}
                      </span>
                    );
                  })}
                </div>
              );
            })()}
          </FlujoMesVsPromedio>
        );
      })()}


      {/* Layout de 2 columnas (25-jul-2026, Santiago: "no dejar tantos vacíos").
          La columna de sliders es mucho más alta que la de resultados, así que
          antes quedaba un hueco largo a la derecha. En vez de rellenarlo con
          contenido, la columna derecha ACOMPAÑA el scroll: mueves un slider de
          deudas abajo y sigues viendo el gráfico y el Sankey cambiar. Se apaga
          en móvil, donde el grid colapsa a una sola columna. */}
      <style>{`
        /* 14-sep-2026 (Santiago: "no me gusta que se oculte al hacer scroll").
           Esta columna era sticky con max-height de la pantalla y scroll PROPIO.
           Funcionaba cuando tenía pocas tarjetas, pero al agregarse la
           proyección de patrimonio el contenido pasó a ser más alto que la
           pantalla, y lo que sobraba quedaba cortado dentro de un scroll
           interno que casi nadie descubre -- en la captura los montos de
           3/5/10 años quedaban partidos por la mitad.
           Dos scrolls anidados es además una trampa de usabilidad: la rueda del
           mouse mueve uno u otro según dónde esté el puntero.
           Primer intento: se conservó el sticky para ventanas altas. Quedó
           corto, y Santiago lo dijo enseguida ("para que ese scroll uno baje y
           vea hasta el final"). El sticky tiene el mismo defecto por otra vía:
           si el bloque es más alto que la ventana, queda clavado arriba y su
           parte de abajo NO se alcanza nunca, por más que uno baje la página.
           Y la altura del contenido no se puede consultar desde CSS, así que no
           hay media query que lo resuelva.
           Se elimina el sticky. La columna es una columna normal: uno baja y
           ve hasta el final. */
        .fp-sim-right { display: flex; flex-direction: column; gap: 16px; }
      `}</style>
      {/* Sliders + Chart */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
        {/* LEFT: Sliders */}
        <div style={{ paddingRight: 8 }}>
          {/* ═══ SLIDERS POR PROPIETARIO ═══ */}
          {(()=>{
            const owners = (user.owners || [{id:"own_1",name:"Personal",type:"natural"}]);
            const allIng = (user.ingresos || []).map((ing, i) => ({...ing, _idx: i}));
            const allGas = user.gastos || {};
            // 30-dic-2026: una deuda que se terminó de pagar en un año anterior ya no sale en la lista (lib/deudaPagada.js): su
            // cuota tampoco cuenta en los totales. En el año en que se pagó sigue saliendo, como «Terminada».
            const allDeu = ((user&&user.deudas) || []).map((d, i) => ({...d, _idx: i})).filter((d) => !pagadaAntesDe(d, getMesActual().año));
            const gasFlat = [];
            Object.entries(allGas).forEach(([cat, items]) => (items||[]).forEach((g, gi) => gasFlat.push({...g, cat, _gkey: "gf_"+cat+"_"+gi})));
            
            // Group by owner + "sin asignar"
            const groups = [];
            owners.forEach(ow => {
              const oIng = allIng.filter(i => i.owner === ow.id);
              const oGas = gasFlat.filter(g => g.owner === ow.id);
              const oDeu = allDeu.filter(d => d.owner === ow.id);
              const taxDetail = ((simT.dynTax && simT.dynTax.detalle) || []).find(td => td.name === ow.name);
              if (oIng.length > 0 || oGas.length > 0 || oDeu.length > 0) {
                groups.push({ owner: ow, ing: oIng, gas: oGas, deu: oDeu, tax: taxDetail });
              }
            });
            // Sin asignar
            const saIng = allIng.filter(i => !i.owner || i.owner === "" || i.owner === "na");
            const saGas = gasFlat.filter(g => !g.owner || g.owner === "" || g.owner === "na");
            const saDeu = allDeu.filter(d => !d.owner || d.owner === "" || d.owner === "na");
            if (saIng.length > 0 || saGas.length > 0 || saDeu.length > 0) {
              groups.push({ owner: { id: "na", name: "Sin asignar / Exterior", type: "na" }, ing: saIng, gas: saGas, deu: saDeu, tax: null });
            }
            
            return groups.map((grp, gi) => {
              const ow = grp.owner;
              const isJ = ow.type === "juridica";
              const icon = ow.type === "juridica" ? "" : ow.type === "na" ? "" : "";
              const color = ow.type === "juridica" ? "#3b82f6" : ow.type === "na" ? "var(--fp-txt3)" : "#00c805";
              
              return (
                <div key={ow.id} style={{ marginBottom: 20, background: color + "06", borderRadius: 12, border: "1px solid " + color + "15", overflow: "hidden" }}>
                  <div style={{ padding: "12px 16px", borderBottom: "1px solid " + color + "15", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div style={{ fontSize: 14, fontWeight: 700 }}>{icon} {ow.name}</div>
                    <div style={{ fontSize: 12, color: T.txt3 }}>{isJ ? "Persona Jurídica" : ow.type === "na" ? "No calcula impuesto" : "Persona Natural"}</div>
                  </div>
                  <div style={{ padding: "12px 16px" }}>
                    {/* Ingresos */}
                    {grp.ing.length > 0 && <>
                      <div style={{ fontSize: 12, fontWeight: 700, color: "#94a3b8", margin: "4px 0 6px" }}>Ingresos ({grp.ing.length})</div>
                      {grp.ing.map((ing, ii) => {
                        if (ing.sim === false) return null;
                        const safeIdx = ing._idx != null ? ing._idx : ii;
                        // 26-jul-2026 (Santiago: "estoy parado en dic donde ya ingresa rapicredit
      // 55mm al mes y lo muestra como 39mm"). Esta lista usaba `ing.mensual`,
      // el valor base fijo, ignorando la tabla de montos por mes Y el mes que
      // el usuario tiene seleccionado arriba. El explicador de cash flow SÍ
      // mostraba los $55.816.667 correctos de diciembre, así que la app se
      // contradecía a sí misma en la misma pantalla.
      // montoDelMes respeta frecuencia, vigencia y tabla mensual.
      const baseRenta = montoDelMes(ing, new Date().getFullYear(), mesVisualizado) * (ing.moneda==="USD"?tasa(user):1);
                        const baseCap = Number(ing.capital) || 0;
                        // FIX conceptual 25-may-2026 (reportado por Santiago):
                        // El capital invertido es un HECHO — ya está invertido y
                        // sigue valiendo lo mismo. NO debe moverse con el slider.
                        // La RENTA es la protagonista: es lo que varía (vacancia,
                        // aumento de canon, cambio de rendimiento). El slider mueve
                        // la renta directamente; la tasa de retorno se recalcula
                        // como CONSECUENCIA de la renta sobre el capital fijo.
                        // 4-oct-2026 (Santiago: "si bajo el slider debería bajar el
                        // capital invertido y por ende la renta"). Las dos lecturas son
                        // válidas en situaciones distintas: vacancia o cambio de canon
                        // (capital fijo, renta varía) vs. retirar o meter plata (capital
                        // varía, renta sigue a la tasa). En vez de voltear la decisión de
                        // mayo, el usuario elige qué mueve el slider. Capital por defecto
                        // cuando hay tasa; renta cuando no.
                        const baseTasa = Number(ing.tasa) || 0;
                        const isInvType = ["Rendimiento","Dividendos","Arriendo","Inversión","Intereses bancarios","Utilidad FIC"].some(t => (ing.categoria||"").includes(t));
                        const hasCap = baseCap > 0; // tiene capital registrado → es inversión
                        const modo = getVal("ingmodo_"+safeIdx, hasCap && baseTasa > 0 ? "capital" : "renta");
                        const simCap = modo === "capital" ? getVal("ingcap_"+safeIdx, baseCap) : baseCap;
                        // El motor lee la renta en ing_<idx>; en modo capital se deriva.
                        const simRenta = getVal("ing_"+safeIdx, baseRenta);
                        const simTasa = modo === "capital"
                          ? baseTasa
                          : (simCap > 0 ? Math.round((simRenta*12/simCap)*1000)/10 : baseTasa);
                        const rentDiff = simRenta - baseRenta;
                        const capDiff = simCap - baseCap;
                        const rentaDesdeCapital = (cap) => baseCap > 0 ? baseRenta * (cap / baseCap) : baseRenta;

                        // ═══ Guard MES-CÉNTRICO (20-jul-2026): fila informativa
                        // profesional con valor y mes (mismo diseño que gastos).
                        const { año: añoNowI } = getMesActual();
                        const baseMesI = montoDelMes({ ...ing, mensual: baseRenta }, añoNowI, mesVisualizado);
                        const freqI = getFrecuencia(ing);
                        const recibidoI = freqI !== "mensual" && freqI !== "variable" && estaPagadoEnAño(ing, añoNowI);
                        const mesPagoI = Number(ing.mesPago) || 1;
                        const mesPagoIL = MESES.find(m => m.v === mesPagoI)?.l || "";

                        // Recibido (cualquier mes visible): check verde + mes + VALOR
                        if (recibidoI) {
                          const esSuMesI = mesVisualizado === mesPagoI;
                          return (
                            <div key={"ing_"+safeIdx} style={{ marginBottom: 4, background: T.gn + "0A", padding: "9px 12px", borderRadius: 8, borderLeft: "3px solid " + T.gn, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                              <span style={{ fontSize: 12, color: T.txt2, fontWeight: 500, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ing.nombre||"Ingreso"} <span style={{ fontSize: 11, color: T.txt3 }}>{ing.categoria||""}</span></span>
                              <span style={{ display: "flex", alignItems: "baseline", gap: 8, flexShrink: 0 }}>
                                <span style={{ fontSize: 11, color: T.gn, fontWeight: 700, background: T.gn + "15", padding: "2px 8px", borderRadius: 10 }}>
                                  Recibido{esSuMesI ? " este mes" : ` · ${mesPagoIL}`}
                                </span>
                                <span style={{ fontSize: 12, fontWeight: 700, color: esSuMesI ? T.txt : T.txt3, fontFamily: "monospace", textDecoration: esSuMesI ? "none" : "line-through" }}>{fm(baseRenta)}</span>
                              </span>
                            </div>
                          );
                        }

                        // Pendiente que no aplica este mes: razón + valor de referencia
                        if (baseMesI === 0) {
                          const razonI = razonMonto0(ing, añoNowI, mesVisualizado);
                          const esVigenciaI = razonI.includes("vigencia");
                          return (
                            <div key={"ing_"+safeIdx} style={{ marginBottom: 4, background: "rgba(var(--fp-ink),0.03)", padding: "9px 12px", borderRadius: 8, borderLeft: "3px solid " + T.txt3, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, opacity: 0.75 }}>
                              <span style={{ fontSize: 12, color: T.txt2, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{ing.nombre||"Ingreso"} <span style={{ fontSize: 11, color: T.txt3 }}>{ing.categoria||""}</span></span>
                              <span style={{ display: "flex", alignItems: "baseline", gap: 8, flexShrink: 0 }}>
                                <span style={{ fontSize: 11, color: T.txt3, fontWeight: 600 }}>{razonI || "$0 este mes"}</span>
                                {!esVigenciaI && baseRenta > 0 && (
                                  <span style={{ fontSize: 12, fontWeight: 600, color: T.txt3, fontFamily: "monospace" }}>{fm(baseRenta)}</span>
                                )}
                              </span>
                            </div>
                          );
                        }

                        return (
                          <div key={"ing_"+safeIdx} style={{marginBottom:10, background:"rgba(148,163,184,0.04)", borderRadius:10, padding:"10px 14px"}}>
                            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}>
                              <div>
                                <div style={{fontSize:13,fontWeight:700}}>{ing.nombre||"Ingreso"}</div>
                                <div style={{fontSize:11,color:T.txt3}}>{ing.categoria||""}{simTasa>0?" • "+fmtTasaEs(simTasa)+" anual":""}</div>
                                {/* 5-nov-2026: la pregunta universal. «Si mañana dejas de trabajar, ¿este
                                    ingreso sigue llegando?» Mismo texto que en Ingresos. */}
                                {(() => {
                                  const v = getVal("pas_"+safeIdx, null);
                                  const g = grupoIngreso(v == null ? ing : { ...ing, rentaPasiva: v === "si" });
                                  const color = g === "renta" ? T.gn : g === "pregunta" ? "#f59e0b" : T.txt3;
                                  const chip = { fontWeight: 600, border: "1px solid " + (g === "renta" ? T.gn : g === "pregunta" ? "rgba(245,158,11,0.5)" : T.border), borderRadius: 999, padding: "2px 10px", display: "inline-block", color };
                                  if (g === "pregunta" && onMarcarRenta) return (
                                    <div style={{ marginTop: 4, fontSize: 11, lineHeight: 1.4, maxWidth: 360 }}>
                                      <span style={chip}>{GRUPOS_INGRESO.pregunta.corto.es}</span>
                                      <div style={{ marginTop: 4, color: T.txt2 }}>{PREGUNTA_RENTA.es}</div>
                                      <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
                                        <button type="button" onClick={() => onMarcarRenta(safeIdx, true)} style={{ fontSize: 11, fontWeight: 600, borderRadius: 999, padding: "3px 10px", cursor: "pointer", background: "transparent", border: "1px solid " + T.border, color: T.txt }}>Sí, sigue llegando</button>
                                        <button type="button" onClick={() => onMarcarRenta(safeIdx, false)} style={{ fontSize: 11, fontWeight: 600, borderRadius: 999, padding: "3px 10px", cursor: "pointer", background: "transparent", border: "1px solid " + T.border, color: T.txt }}>No, depende de mi trabajo</button>
                                      </div>
                                    </div>
                                  );
                                  return (
                                    <div style={{ marginTop: 4, fontSize: 11, lineHeight: 1.4, maxWidth: 360 }}>
                                      <span style={chip}>{GRUPOS_INGRESO[g].corto.es}</span>
                                      {g !== "renta" && <div style={{ marginTop: 2, color: T.txt3 }}>{GRUPOS_INGRESO[g].es}</div>}
                                    </div>
                                  );
                                })()}
                              </div>
                              <div style={{textAlign:"right"}}>
                                <div style={{fontSize:16,fontWeight:700,color:"#94a3b8"}}>{fm(simRenta)}<span style={{fontSize:11,fontWeight:400,color:T.txt3}}>/mes</span></div>
                                {rentDiff!==0&&<div style={{fontSize:11,color:rentDiff>0?T.gn:T.rd,fontWeight:600}}>{rentDiff>0?"+":""}{fm(rentDiff)}</div>}
                              </div>
                            </div>
                            
                            {hasCap ? (<>
                              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:6}}>
                                <div style={{background:"rgba(var(--fp-ink),0.03)",borderRadius:8,padding:"6px 10px"}}>
                                  <div style={{fontSize:11,color:T.txt3}}>Capital invertido</div>
                                  <div style={{fontSize:14,fontWeight:700}}>{fm(simCap * fxDe(ing.moneda))}</div>
                                  {capDiff!==0&&<div style={{fontSize:11,color:capDiff>0?T.gn:T.rd,fontWeight:600}}>{capDiff>0?"+":""}{fm(capDiff * fxDe(ing.moneda))}</div>}
                                </div>
                                <div style={{background:"rgba(var(--fp-ink),0.03)",borderRadius:8,padding:"6px 10px"}}>
                                  <div style={{fontSize:11,color:T.txt3}}>Renta mensual ({fmtTasaEs(simTasa)} anual)</div>
                                  <div style={{fontSize:14,fontWeight:700,color:"#94a3b8"}}>{fm(simRenta)}</div>
                                </div>
                              </div>
                              <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:4}}>
                                <span style={{fontSize:11,color:T.txt3}}>Mover:</span>
                                {[["capital","Capital"],["renta","Renta"]].map(([k,l])=>(
                                  <button key={k} onClick={()=>{setVal("ingmodo_"+safeIdx,k);setVal("ingcap_"+safeIdx,baseCap);setVal("ing_"+safeIdx,baseRenta);}}
                                    style={{fontSize:11,fontWeight:700,padding:"2px 10px",borderRadius:999,cursor:"pointer",
                                      background:modo===k?"rgba(148,163,184,0.18)":"transparent",color:modo===k?"#94a3b8":T.txt3,
                                      border:"1px solid "+(modo===k?"#94a3b8":T.border)}}>{l}</button>
                                ))}
                              </div>
                              {modo==="capital" ? (
                                <Slider label="Capital invertido" value={simCap} base={baseCap}
                                  max={Math.max(Math.round(baseCap*2),1000)} color={T.gn} fx={fxDe(ing.moneda)}
                                  onChange={(v)=>{setVal("ingcap_"+safeIdx,v);setVal("ing_"+safeIdx,rentaDesdeCapital(v));}}
                                  sub={`la renta sigue al capital a ${fmtTasaEs(baseTasa)} anual`} />
                              ) : (
                                <Slider label="Renta mensual" value={simRenta} base={baseRenta}
                                  max={Math.max(Math.round(baseRenta*2),1000)} color={T.gn}
                                  onChange={(v)=>setVal("ing_"+safeIdx,v)}
                                  sub="el capital invertido se mantiene fijo; la tasa es consecuencia" />
                              )}
                            </>) : (
                              <Slider label={ing.nombre||"Ingreso"} value={simRenta} base={baseRenta}
                                max={Math.max(baseRenta*3,1000)} color={T.gn}
                                onChange={(v)=>setVal("ing_"+safeIdx,v)}
                                sub={isInvType?"Agrega Capital y Tasa para simular inversión":""} />
                            )}
                          </div>
                        );
                      })}
                    </>}
                    
                    {/* Gastos */}
                    {grp.gas.length > 0 && <>
                      <div style={{ fontSize: 12, fontWeight: 700, color: T.rd, margin: "10px 0 6px" }}>Gastos ({grp.gas.length})</div>
                      {grp.gas.map((g, gi) => {
                        if (g.sim === false) return null;
                        const key = g._gkey || ("gf_"+g.cat+"_"+gi);
                        // ═══ SLIDERS MES-CÉNTRICOS (20-jul-2026, Santiago):
                        // "los mismos sliders se ajustan según lo que aplica a
                        // ese mes". El slider muestra el VALOR DEL MES visible;
                        // moverlo aplica el ajuste PROPORCIONAL al item
                        // estructural (coherente: reducir 20% acá = 20% en
                        // todos los meses donde el item aplica).
                        const freqG = getFrecuencia(g);
                        const { año: añoNow } = getMesActual();
                        const baseMesG = montoDelMes(g, añoNow, mesVisualizado);
                        const pagadoG = freqG !== "mensual" && freqG !== "variable" && estaPagadoEnAño(g, añoNow);
                        const montoPeriodoG = g.m || 0;
                        const mesPagoG = Number(g.mesPago) || 1;
                        const mesPagoL = MESES.find(m => m.v === mesPagoG)?.l || "";

                        // ── PAGADO (cualquier mes visible): diseño profesional
                        // (20-jul-2026, Santiago: "no se ve casi, no pone el valor
                        // ni cuándo se pagó"). Ahora: check verde visible + mes
                        // del pago + VALOR siempre presente.
                        if (pagadoG) {
                          const esSuMes = mesVisualizado === mesPagoG;
                          return (
                            <div key={key} style={{ marginBottom: 4, background: T.gn + "0A", padding: "9px 12px", borderRadius: 8, borderLeft: "3px solid " + T.gn, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                              <span style={{ fontSize: 12, color: T.txt2, fontWeight: 500, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {g.c||g.cat} <span style={{ fontSize: 11, color: T.txt3 }}>{g.cat}</span>
                              </span>
                              <span style={{ display: "flex", alignItems: "baseline", gap: 8, flexShrink: 0 }}>
                                <span style={{ fontSize: 11, color: T.gn, fontWeight: 700, background: T.gn + "15", padding: "2px 8px", borderRadius: 10 }}>
                                  Pagado{esSuMes ? " este mes" : ` · ${mesPagoL}`}
                                </span>
                                <span style={{ fontSize: 12, fontWeight: 700, color: esSuMes ? T.txt : T.txt3, fontFamily: "monospace", textDecoration: esSuMes ? "none" : "line-through" }}>{fm(montoPeriodoG * fxDe(g.moneda))}</span>
                              </span>
                            </div>
                          );
                        }

                        // ── No aplica este mes (pendiente que cae en otro mes,
                        // fuera de vigencia): fila con razón + VALOR de referencia
                        if (baseMesG === 0) {
                          const razon = razonMonto0(g, añoNow, mesVisualizado);
                          const esVigencia = razon.includes("vigencia");
                          return (
                            <div key={key} style={{ marginBottom: 4, background: "rgba(var(--fp-ink),0.03)", padding: "9px 12px", borderRadius: 8, borderLeft: "3px solid " + T.txt3, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, opacity: 0.75 }}>
                              <span style={{ fontSize: 12, color: T.txt2, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.c||g.cat} <span style={{ fontSize: 11, color: T.txt3 }}>{g.cat}</span></span>
                              <span style={{ display: "flex", alignItems: "baseline", gap: 8, flexShrink: 0 }}>
                                <span style={{ fontSize: 11, color: T.txt3, fontWeight: 600 }}>{razon || "$0 este mes"}</span>
                                {!esVigencia && montoPeriodoG > 0 && (
                                  <span style={{ fontSize: 12, fontWeight: 600, color: T.txt3, fontFamily: "monospace" }}>{fm(montoPeriodoG * fxDe(g.moneda))}</span>
                                )}
                              </span>
                            </div>
                          );
                        }
                        // Variable: su valor mensual se edita en la tabla de Egresos
                        if (freqG === "variable") {
                          return (
                            <div key={key} style={{ marginBottom: 4, background: T.rd + "08", padding: "8px 12px", borderRadius: 8, borderLeft: "3px solid " + T.rd, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                              <span style={{ fontSize: 12, color: T.txt2, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.c||g.cat} <span style={{ fontSize: 11, color: T.txt3 }}>variable · se ajusta mes a mes en Egresos</span></span>
                              <span style={{ fontSize: 12, fontWeight: 700, color: T.rd, flexShrink: 0 }}>{fm(baseMesG * fxDe(g.moneda))}</span>
                            </div>
                          );
                        }
                        // Slider mes-céntrico: value = valor del mes con override aplicado
                        const estructural = g.m || 0;
                        const ratioActual = estructural > 0 ? (getVal(key, estructural) / estructural) : 1;
                        const valorMesG = Math.round(baseMesG * ratioActual);
                        const fLabel = freqG !== "mensual" ? (FRECUENCIAS.find(f => f.v === freqG)?.l || freqG) : null;
                        const subG = fLabel ? `${g.cat} · ${fLabel} — cae este mes` : g.cat;
                        return <Slider key={key} label={g.c||g.cat} value={valorMesG} base={baseMesG}
                          max={Math.max(baseMesG*3,500)} color={T.rd} fx={fxDe(g.moneda)}
                          onChange={(v)=>setVal(key, Math.round(estructural * (v / baseMesG)))}
                          sub={subG} />;
                      })}
                    </>}
                    
                    {/* Deudas */}
                    {grp.deu.length > 0 && <>
                      <div style={{ fontSize: 12, fontWeight: 700, color: T.pr, margin: "10px 0 6px" }}>Deudas ({grp.deu.length})</div>
                      {grp.deu.map((d, di) => {
                        if (d.sim === false) return null;
                        // 26-oct-2026 (Santiago: "si bajo el crédito de Sufi a cero no se mueve el cash flow"). Las deudas sin id
                        // caían todas en el índice 0 (undefined===undefined): el slider movía OTRA deuda. Se usa la posición real.
                        const idx = Number.isInteger(d._idx) ? d._idx : allDeu.findIndex(x=>(d.id&&x.id===d.id)||(!d.id&&x.n===d.n&&x.mt===d.mt));
                        const cuota = d.pago||d.pg||0;
                        const saldo = d.mt||0;
                        const safeDebtIdx = idx >= 0 ? idx : "d"+gi+"_"+di;
                        const simCuota = getVal("debt_"+safeDebtIdx, cuota);
                        // Vigencia de deuda (20-jul-2026): si la deuda no
                        // aplica al mes visible → fila informativa sin slider
                        if (!cuotaDeudaEnMes(d, mesVisualizado)) {
                          const desdeD = Number(d.desdeMes) || 1;
                          const hastaD = hastaDeDeuda(d);
                          const terminada = mesVisualizado > hastaD;
                          const mesRefL = MESES.find(m => m.v === (terminada ? hastaD : desdeD))?.l || "";
                          // La paga la venta planeada de su activo: se dice eso, no «última cuota».
                          const porVenta = terminada && d._seVende && hastaD < (Number(d.hastaMes) || 12) ? (textoFechaFin(d) || {}).texto : null;
                          return (
                            <div key={"d_"+idx} style={{ marginBottom: 6, background: terminada ? T.gn + "0A" : "rgba(var(--fp-ink),0.03)", padding: "9px 12px", borderRadius: 8, borderLeft: "3px solid " + (terminada ? T.gn : T.txt3), display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, opacity: terminada ? 1 : 0.75 }}>
                              <span style={{ fontSize: 12, color: T.txt2, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.nombre||d.n||"Deuda"}</span>
                              <span style={{ display: "flex", alignItems: "baseline", gap: 8, flexShrink: 0 }}>
                                <span style={{ fontSize: 11, color: terminada ? T.gn : T.txt3, fontWeight: 700, background: terminada ? T.gn + "15" : "transparent", padding: terminada ? "2px 8px" : 0, borderRadius: 10 }}>
                                  {porVenta || (terminada ? `Terminada · última cuota ${mesRefL}` : `empieza en ${mesRefL}`)}
                                </span>
                                <span style={{ fontSize: 12, fontWeight: 600, color: T.txt3, fontFamily: "monospace", textDecoration: terminada ? "line-through" : "none" }}>{fm(cuota * fxDe(d.moneda))}/mes</span>
                              </span>
                            </div>
                          );
                        }
                        return (
                          <div key={"d_"+idx} style={{marginBottom:6}}>
                            <Slider label={d.nombre||d.n||""} value={simCuota} base={cuota}
                              max={Math.max(cuota*3,500)} color={T.pr} fx={fxDe(d.moneda)}
                              onChange={(v)=>setVal("debt_"+safeDebtIdx,v)} sub="" />
                            <div style={{display:"flex",gap:8,paddingLeft:4,fontSize:11,color:T.txt3}}>
                              <span>Saldo: {fm(saldo * fxDe(d.moneda))}</span>
                              <span>Cuota: {fm(simCuota * fxDe(d.moneda))}/mes</span>
                            </div>
                          </div>
                        );
                      })}
                    </>}
                    
                    {/* Impuestos */}
                    {grp.tax && <>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "10px 0 6px" }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: "#3b82f6" }}>Impuesto de renta de {ow.name} {grp.tax.fuente === "declaracion_real" ? `· declaración ${new Date().getFullYear() - 1}` : `· falta la declaración ${new Date().getFullYear() - 1}`}</div>
                      </div>
                      {/* 29-oct-2026 (Santiago: "uno debe saber basado en qué se está calculando el impuesto") */}
                      <div style={{ fontSize: 12, color: T.txt2, background: "rgba(59,130,246,0.06)", border: "1px solid rgba(59,130,246,0.15)", borderRadius: 8, padding: "8px 10px", marginBottom: 8, lineHeight: 1.45 }}>
                        {grp.tax.fuente === "declaracion_real"
                          ? <>Basado en tu <b style={{ color: T.txt }}>declaración de renta {new Date().getFullYear() - 1}</b>, que ya presentaste: lo que te retuvieron durante el año más el saldo que pagaste al declarar. Es plata real de este año. La renta que estás ganando ahora se paga el año que viene.</>
                          : grp.tax.fuente === "declaracion"
                            ? <><b style={{ color: T.txt }}>{ow.name} no tiene cargada la declaración {new Date().getFullYear() - 1}</b>, que es la que se paga este año. Por eso este valor es solo un estimado hecho con una declaración más vieja y puede salir muy distinto de lo real. <button type="button" onClick={() => onNavigate?.("prevtax")} style={{ background: "none", border: "none", padding: 0, color: "#60a5fa", fontWeight: 700, cursor: "pointer", fontSize: 12 }}>Súbela en Impuestos › Historial</button> y aquí saldrá lo que de verdad pagaste.</>
                            : <><b style={{ color: T.txt }}>{ow.name} no tiene cargada la declaración {new Date().getFullYear() - 1}</b>. Este valor es un cálculo aproximado con los ingresos registrados. <button type="button" onClick={() => onNavigate?.("prevtax")} style={{ background: "none", border: "none", padding: 0, color: "#60a5fa", fontWeight: 700, cursor: "pointer", fontSize: 12 }}>Súbela en Impuestos › Historial</button> y aquí saldrá lo que de verdad pagaste.</>}
                      </div>
                      {(()=>{
                        const nameKey = grp.tax.name;
                        const isOpt = !!taxOptimizado[nameKey];
                        // Valores brutos (total por tabla, antes de retención)
                        const impBrutoActualMes = Math.round((grp.tax.impBruto != null ? grp.tax.impBruto : (grp.tax.impuesto||0))/12);
                        const impBrutoOptMes = Math.round((grp.tax.impOptBruto != null ? grp.tax.impOptBruto : (grp.tax.impOptimizado||grp.tax.impuesto||0))/12);
                        const reteNMes = Math.round((grp.tax.reteN || 0) / 12);
                        const baseMes = isOpt ? impBrutoOptMes : impBrutoActualMes;
                        // Slider override opera sobre el BRUTO (total)
                        const simImp = getVal(`tax_${nameKey}`, baseMes);
                        const simImpAnual = simImp * 12;
                        // Saldo en declaración = simulado bruto - retención pagada
                        const saldoMes = Math.max(0, simImp - reteNMes);
                        const saldoAnual = saldoMes * 12;
                        const ingresoAnual = grp.tax.ingreso || 0;
                        const tasaEfectiva = ingresoAnual > 0 ? (simImpAnual / ingresoAnual * 100) : 0;
                        const ahorroOpt = (impBrutoActualMes - impBrutoOptMes) * 12;
                        const ajusteExtra = baseMes - simImp;
                        const sliderMax = Math.max(Math.max(impBrutoActualMes, impBrutoOptMes) * 2, 100000);
                        const toggleActual = () => { setTaxOptimizado(p => ({ ...p, [nameKey]: false })); setSimVals(p => { const n = { ...p }; delete n[`tax_${nameKey}`]; return n; }); };
                        const toggleOpt = () => { setTaxOptimizado(p => ({ ...p, [nameKey]: true })); setSimVals(p => { const n = { ...p }; delete n[`tax_${nameKey}`]; return n; }); };
                        const isJuridica = grp.tax.type === "juridica";
                        const saldoActualAnualToggle = Math.max(0, impBrutoActualMes - reteNMes) * 12;
                        const saldoOptAnualToggle = Math.max(0, impBrutoOptMes - reteNMes) * 12;
                        // Commit 9 Tarea 3: aplicar Camino A al simulador.
                        // El motor ya aplica TODAS las deducciones legales automaticas (Art. 119,
                        // 387, 206, 336, etc). El "Optimizado" solo agrega palancas hipoteticas
                        // (PV/AFC adicional). Cuando el ahorro real entre Actual y Optimizado es
                        // <= \$100K, mostrar UN SOLO numero es mas honesto que toggles que sugieren
                        // "2 escenarios" cuando en realidad solo hay 1 escenario real (Actual) +
                        // un escenario hipotetico que no aporta nada.
                        //
                        // Coincide con la decision tomada en CalculadoraWizard.jsx (Commit 14
                        // "Camino A"). Aplicar misma logica al simulador es coherencia UX.
                        const ahorroOptAnual = (impBrutoActualMes - impBrutoOptMes) * 12;
                        // Con la declaración del año pasado ya presentada no hay nada que optimizar este año.
                        const mostrarComparativo = ahorroOptAnual > 100_000 && grp.tax.fuente !== "declaracion_real";
                        // Si NO hay ahorro real, forzar modo Actual (no Optimizado) para evitar
                        // estado inconsistente. El usuario nunca ve el toggle pero internamente
                        // estamos en modo Actual = el unico escenario real.
                        const isOptEffectivo = mostrarComparativo ? isOpt : false;
                        const baseMesEffectivo = isOptEffectivo ? impBrutoOptMes : impBrutoActualMes;
                        const simImpEffectivo = mostrarComparativo ? simImp : (getVal(`tax_${nameKey}`, impBrutoActualMes));
                        const simImpAnualEffectivo = simImpEffectivo * 12;
                        const saldoMesEffectivo = Math.max(0, simImpEffectivo - reteNMes);
                        const saldoAnualEffectivo = saldoMesEffectivo * 12;
                        const tasaEfectivaEff = ingresoAnual > 0 ? (simImpAnualEffectivo / ingresoAnual * 100) : 0;
                        return <div>
                          {/* Modo COMPARATIVO: solo cuando hay ahorro real > \$100K via PV/AFC */}
                          {mostrarComparativo && (
                            <div style={{display:"flex",gap:6,marginBottom:8}}>
                              <button onClick={toggleActual} style={{flex:1,padding:"8px",borderRadius:6,border:"1px solid "+(isOpt?"rgba(var(--fp-ink),0.06)":"#3b82f6"),background:isOpt?"transparent":"rgba(59,130,246,0.1)",color:isOpt?T.txt3:"#3b82f6",cursor:"pointer",fontSize:11,fontWeight:600,display:"flex",flexDirection:"column",alignItems:"center",gap:1}}>
                                <span>Tu impuesto hoy</span>
                                <span style={{fontWeight:700,fontSize:12}}>Saldo: {fm(saldoActualAnualToggle)}/año</span>
                                <span style={{fontSize:11,opacity:0.7,fontWeight:400}}>Bruto: {fm(impBrutoActualMes*12)}/año</span>
                              </button>
                              <button onClick={toggleOpt} style={{flex:1,padding:"8px",borderRadius:6,border:"1px solid "+(isOpt?"#00c805":"rgba(var(--fp-ink),0.06)"),background:isOpt?"rgba(0,200,5,0.1)":"transparent",color:isOpt?T.gn:T.txt3,cursor:"pointer",fontSize:11,fontWeight:600,display:"flex",flexDirection:"column",alignItems:"center",gap:1}}>
                                <span>Si aplicas PV/AFC</span>
                                <span style={{fontWeight:700,fontSize:12}}>Saldo: {fm(saldoOptAnualToggle)}/año</span>
                                <span style={{fontSize:11,opacity:0.7,fontWeight:400}}>Bruto: {fm(impBrutoOptMes*12)}/año</span>
                              </button>
                            </div>
                          )}
                          {/* Modo UNIFICADO: cuando no hay ahorro real adicional, mostrar SOLO
                              el escenario actual con texto explicativo de que ya esta optimizado. */}
                          {!mostrarComparativo && (
                            <div style={{marginBottom:8,padding:"10px 12px",background:"rgba(59,130,246,0.06)",border:"1px solid rgba(59,130,246,0.15)",borderRadius:8,fontSize:11,color:T.txt2,lineHeight:1.5}}>
                              <div style={{fontSize:12,fontWeight:700,color:"#3b82f6",marginBottom:4}}>Tu impuesto estimado</div>
                              <div style={{lineHeight:1.5}}>Ya con todas las deducciones automáticas que el motor pudo aplicar de tus datos {isJuridica ? "(35% utilidad, ICA, retenciones)" : "(Art. 119, 206, 387, 336 ET)"}. Las palancas estándar (PV/AFC) no aportan ahorro adicional en tu caso. Si quieres simular estrategias por fuera del modelo, usa el slider manual abajo.</div>
                            </div>
                          )}
                          <div style={{background:isOptEffectivo?"rgba(0,200,5,0.06)":"rgba(59,130,246,0.06)",borderRadius:10,padding:"12px 14px",border:"1px solid "+(isOptEffectivo?"rgba(0,200,5,0.15)":"rgba(59,130,246,0.15)"),marginBottom:8}}>
                            {/* 3 líneas transparentes: Total / Retención / Saldo */}
                            <div style={{display:"flex",flexDirection:"column",gap:6}}>
                              <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline"}}>
                                <div>
                                  <div style={{fontSize:11,color:T.txt2,fontWeight:600}}>{grp.tax.fuente === "declaracion_real" ? `Impuesto de la declaración ${new Date().getFullYear() - 1} (retenciones + saldo pagado)` : isJuridica ? "Impuesto corporativo bruto (35% × utilidad)" : "Impuesto total (tabla progresiva DIAN)"}</div>
                                  <div style={{fontSize:11,color:T.txt3,marginTop:1}}>{isJuridica ? "Tasa efectiva sobre ingresos: " : "Tasa efectiva sobre ingreso bruto: "}{fmtPctEs(tasaEfectivaEff, 1)}{isJuridica && grp.tax.baseGravable > 0 && grp.tax.ingreso > 0 && <span> · Utilidad/ingreso: {fmtPctEs(((grp.tax.baseGravable / grp.tax.ingreso) * 100), 0)}</span>}</div>
                                </div>
                                <div style={{fontSize:18,fontWeight:700,color:isOptEffectivo?T.gn:"#3b82f6"}}>{fm(simImpAnualEffectivo)}<span style={{fontSize:11,color:T.txt3,fontWeight:400}}>/año</span></div>
                              </div>
                              {reteNMes > 0 && <>
                                <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",paddingTop:6,borderTop:"1px dashed rgba(var(--fp-ink),0.06)"}}>
                                  <div style={{fontSize:11,color:T.txt2}}>{isJuridica ? "ICA + retenciones descontables" : "Retención en la fuente (ya pagada)"}</div>
                                  <div style={{fontSize:14,fontWeight:600,color:T.txt2}}>−{fm(reteNMes*12)}<span style={{fontSize:11,color:T.txt3,fontWeight:400}}>/año</span></div>
                                </div>
                                <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",paddingTop:6,borderTop:"1px solid rgba(var(--fp-ink),0.08)"}}>
                                  <div style={{fontSize:12,color:T.txt,fontWeight:700}}>Saldo a pagar en declaración</div>
                                  <div style={{fontSize:16,fontWeight:700,color:saldoAnualEffectivo===0?T.gn:T.txt}}>{fm(saldoAnualEffectivo)}<span style={{fontSize:11,color:T.txt3,fontWeight:400}}>/año</span></div>
                                </div>
                                {saldoAnualEffectivo === 0 && simImpAnualEffectivo > 0 && <div style={{fontSize:11,color:T.gn,fontWeight:600,marginTop:2}}>{grp.tax.fuente === "declaracion_real" ? "Tus retenciones cubrieron el impuesto: al declarar no pagaste saldo." : "Los descuentos ya cubren tu impuesto. Incluso podrías recibir devolución."}</div>}
                              </>}
                            </div>
                            {/* Hint solo aplica en modo comparativo cuando el usuario esta en Actual y hay ahorro real disponible */}
                            {mostrarComparativo && ahorroOpt > 0 && !isOpt && <div style={{marginTop:10,paddingTop:8,borderTop:"1px solid rgba(var(--fp-ink),0.05)",fontSize:11,color:T.gn,fontWeight:600}}>Aplicar PV/AFC podría bajar tu impuesto estimado en {fm(ahorroOpt)}/año (estimación, confírmalo con tu contador) → activa el toggle para ver el impacto en cash flow</div>}
                          </div>
                          {/* Commit 10 Tarea 3: el slider ahora opera sobre el SALDO A PAGAR
                              (lo que el usuario efectivamente desembolsa), no sobre el impuesto
                              bruto. Razon: el usuario piensa en lo que paga, no en lo que la
                              tabla DIAN dice. Si su saldo es \$0, el slider arranca en \$0. Si
                              quiere subir el slider para simular un escenario peor, esta en su
                              libertad. Cualquier "ajuste manual" que haga sobre el saldo se
                              traduce internamente a un ajuste equivalente sobre el bruto
                              (saldoSimulado + retencion = brutoSimulado).
                           */}
                          {(() => {
                            // Valor que muestra el slider: SALDO mensual (lo relevante)
                            const saldoMesEff = saldoMesEffectivo;
                            const saldoMesBase = Math.max(0, baseMesEffectivo - reteNMes);
                            const saldoMesMax = Math.max(saldoMesBase * 2, baseMesEffectivo + reteNMes); // permite explorar hasta el bruto si quiere
                            // Cuando el usuario mueve el slider de saldo, se traduce a bruto
                            const onChangeSaldo = (saldoNuevo) => {
                              // bruto = saldo + retencion (manteniendo retencion fija)
                              const brutoEquivalente = Math.max(0, saldoNuevo + reteNMes);
                              setVal(`tax_${nameKey}`, brutoEquivalente);
                            };
                            return (
                              <div style={{background:(isOptEffectivo?T.gn:"#3b82f6")+"08",border:"1px solid "+(isOptEffectivo?T.gn:"#3b82f6")+"20",borderRadius:10,padding:"10px 12px"}}>
                                <div style={{fontSize:11,fontWeight:700,color:isOptEffectivo?T.gn:"#3b82f6",letterSpacing:0.5,marginBottom:4}}>Ajuste manual — saldo a pagar</div>
                                <div style={{fontSize:11,color:T.txt3,marginBottom:8,lineHeight:1.5}}>
                                  El slider arranca en tu <strong>saldo real</strong>. Muévelo hacia arriba para simular escenarios más conservadores, o si logras <strong>estrategias adicionales</strong> que el sistema no modela (donaciones, depreciación agresiva, créditos fiscales especiales) que cambien el saldo final.
                                </div>
                                <Slider label="" value={saldoMesEff} base={saldoMesBase}
                                  max={saldoMesMax} color={isOptEffectivo ? T.gn : "#3b82f6"}
                                  onChange={onChangeSaldo}
                                  sub="" />
                                <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginTop:4,fontSize:12}}>
                                  <span style={{color:T.txt3}}>Saldo anual ajustado:</span>
                                  <span style={{fontWeight:700,color:isOptEffectivo?T.gn:"#3b82f6"}}>{fm(saldoMesEff*12)}<span style={{fontSize:11,color:T.txt3,fontWeight:400}}> · {fm(saldoMesEff)}/mes</span></span>
                                </div>
                                {/* Diferencia respecto al saldo real (no al bruto) */}
                                {(() => {
                                  const diffSaldoMes = saldoMesEff - saldoMesBase;
                                  if (Math.abs(diffSaldoMes) < 100) return null;
                                  return (
                                    <div style={{marginTop:6,fontSize:11,color:diffSaldoMes>0?T.or:T.gn,fontWeight:600}}>
                                      {diffSaldoMes > 0
                                        ? `Escenario más conservador: +${fm(diffSaldoMes*12)}/año de saldo`
                                        : `Ahorro adicional: ${fm(Math.abs(diffSaldoMes)*12)}/año menos de saldo`}
                                    </div>
                                  );
                                })()}
                              </div>
                            );
                          })()}
                          <div style={{marginTop:6,fontSize:11,color:T.txt3,fontStyle:"italic",paddingLeft:4,lineHeight:1.5}}>
                            {saldoAnualEffectivo === 0 && simImpAnualEffectivo > 0
                              ? "Tu saldo es $0 porque la retención ya cubre tu impuesto. Si subes el slider, simulas un escenario con menos retenciones del año (ej: cambio de empleador, freelance) o más impuesto causado."
                              : isJuridica
                                ? "El saldo a pagar es el desembolso real al presentar la declaración: impuesto bruto menos retenciones recibidas."
                                : "El saldo a pagar es lo que efectivamente desembolsas al presentar la declaración (impuesto causado menos retención del año)."}
                          </div>
                        </div>;
                      })()}
                    </>}
                  </div>
                </div>
              );
            });
          })()}

          <button onClick={() => { setSimVals({}); setScenario("actual"); setTaxOptimizado({}); }}
            style={{ padding: "10px 20px", background: T.bg3, border: "1px solid " + T.border, color: T.txt2, borderRadius: 10, cursor: "pointer", fontSize: 12, fontWeight: 600, marginTop: 12, width: "100%" }}>
            Reset Todo
          </button>
        </div>

        {/* Orden (25-jul-2026, Santiago): el Sankey va PRIMERO, arriba de la
            acumulación de cash flow. Responde "¿por dónde se va mi plata?" de
            un vistazo; la proyección a 12 meses es la consecuencia. Además es
            el gráfico que mejor aprovecha el ancho de la columna. */}
        {/* RIGHT: Chart + Summary */}
        <div className="fp-sim-right">
          {/* Sankey del MES seleccionado (25-jul-2026). Vive acá y no en el
              dashboard para que reaccione al selector de mes y a los toggles:
              así deja de ser un póster y se vuelve herramienta de decisión. */}
          {(() => {
            const fuentes = (user.ingresos || [])
              .filter((i) => i.sim !== false)
              .map((i) => {
                const base = (Number(i.mensual) || 0) * (i.moneda === "USD" ? trm : 1);
                return { nombre: i.nombre || i.fuente || "Ingreso", valor: montoDelMes({ ...i, mensual: base }, simTMes.añoActual, simTMes.mes) + extrasIngresoDelMes(i, simTMes.añoActual, simTMes.mes, trm) };
              });
            // 29-oct-2026 (Santiago: "veo el arriendo en 16 MM cuando en diciembre pago 10"):
            // los gastos en dólares no se pasaban a pesos ni se tomaban los deslizadores, y
            // «Inmueble arrendado» (gastos de los inmuebles que el usuario arrienda) se leía
            // como si fuera su arriendo. Ahora: en pesos, con deslizadores, nombre claro y detalle.
            const NOMBRE_CAT = { "Inmueble arrendado": "Gastos de inmuebles que arriendas", "Vivienda": "Vivienda (incluye tu arriendo)" };
            const itemsMes = Object.entries(user.gastos || {})
              .filter(([cat]) => cat !== "Seguridad Social")
              .map(([cat, its]) => [cat, (its || []).map((g, gi) => g.sim === false ? null : ({
                nombre: g.c || g.n || g.nombre || cat,
                valor: montoDelMes(conSlider(g, getVal(`gf_${cat}_${gi}`, getMonto(g)), getMonto(g)), simTMes.añoActual, simTMes.mes) * (g.moneda === "USD" ? trm : 1),
              })).filter((x) => x && x.valor > 0)]);
            const gastosCats = itemsMes.map(([cat, its]) => [NOMBRE_CAT[cat] || cat, its.reduce((s0, x) => s0 + x.valor, 0)]);
            return (
              <div>
                <SankeyFlujo
                  bruto={simTMes.brutoDelMes}
                  fuentes={fuentes}
                  retencion={simTMes.retencionMes}
                  baseNeta={(simTMes.brutoDelMes || 0) - (simTMes.retencionMes || 0)}
                  impuesto={simTMes.impuestoNetoMes}
                  aportes={simTMes.aportesObligatoriosMes}
                  cuotas={simTMes.cuotasDeudasMes}
                  gastosCats={gastosCats}
                  labels={{ impuesto: `Saldo declaración ${simTMes.añoActual - 1}`, impuestoNota: `renta del año anterior (${simTMes.añoActual - 1})` }}
                  cashFlow={simTMes.cashFlowMes}
                  subtitulo={`${(MESES.find((m) => m.v === simTMes.mes) || {}).l || ""} ${simTMes.añoActual}.`}
                  fmt={fmt}
                  T={{ card: T.card, border: T.border, tx: T.txt, tx2: T.txt2, tx3: T.txt3 }}
                />
                <details style={{ marginTop: 10 }}>
                  <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 700, color: "#3b82f6" }}>Ver los gastos de {(MESES.find((m) => m.v === simTMes.mes) || {}).l || "este mes"} uno por uno</summary>
                  <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
                    {itemsMes.filter(([, its]) => its.length).sort((x, y) => y[1].reduce((a2, b2) => a2 + b2.valor, 0) - x[1].reduce((a2, b2) => a2 + b2.valor, 0)).map(([cat, its]) => (
                      <div key={cat}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, fontWeight: 700, color: T.txt }}>
                          <span>{NOMBRE_CAT[cat] || cat}</span><span style={{ fontFamily: "monospace" }}>{fmt(its.reduce((a2, b2) => a2 + b2.valor, 0))}</span>
                        </div>
                        {its.map((x, k) => (
                          <div key={k} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: T.txt3, paddingLeft: 12 }}>
                            <span>{x.nombre}</span><span style={{ fontFamily: "monospace" }}>{fmt(x.valor)}</span>
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            );
          })()}
          <div style={{ background: T.card, border: "1px solid " + T.border, borderRadius: 12, padding: 20 }}>
            {/* 14-sep-2026 (Santiago: "ese valor que muestra esa gráfica qué es,
                -101MM es lo que perdería acumulado en el año? No entiendo, ponemos
                valores y no se hace alusión a qué son").
                Tenía razón: el título decía "Acumulación Cash Flow" y el eje Y
                mostraba millones sin decir de qué. Un número grande y negativo sin
                unidad ni signo explicado no se puede interpretar. */}
            <div style={{ fontSize: 13, fontWeight: 600, color: T.txt2 }}>
              Flujo de caja acumulado del año
            </div>
            <div style={{ fontSize: 12, color: T.txt3, marginTop: 4, marginBottom: 10, lineHeight: 1.55 }}>
              Cada punto es el acumulado desde enero hasta ese mes, con los montos
              reales de cada uno. Por eso puede no coincidir con el promedio
              mensual de las tarjetas de abajo: un año con ingresos concentrados
              en unos meses tiene un promedio distinto a lo que se acumula mes a mes.{" "}
              <span style={{ color: T.txt2 }}>Gris</span>: ejecutado.{" "}
              <span style={{ color: CHART.green }}>Verde</span>: proyección del escenario.
            </div>
            {(() => {
              // El cierre del año es la cifra que la gráfica responde. Estaba
              // solo como último punto de la línea, sin decirse en ninguna parte.
              const cierre = proj.length ? (proj[proj.length - 1].simulado ?? proj[proj.length - 1].real) : 0;
              if (cierre == null) return null;
              const neg = cierre < 0;
              return (
                <div style={{ fontSize: 12, color: T.txt2, marginBottom: 12,
                      padding: "8px 11px", borderRadius: 10,
                      background: neg ? "rgba(255,80,0,0.10)" : "rgba(0,200,5,0.10)",
                      border: `1px solid ${neg ? "rgba(255,80,0,0.28)" : "rgba(0,200,5,0.28)"}` }}>
                  Acumulado a diciembre:{" "}
                  <strong style={{ color: neg ? T.rd : T.gn }}>
                    {neg ? "−" : "+"}${Math.abs(Math.round(cierre)).toLocaleString("es-CO")}
                  </strong>{" "}
                  <span style={{ color: T.txt3 }}>
                    {neg
                      ? "· proyección del año completo"
                      : "· proyección del año completo"}
                  </span>
                </div>
              );
            })()}
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart data={proj}>
                <ChartGradients/>
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="m" {...axisProps} />
                <YAxis {...axisProps} width={104} tickFormatter={(v) => fm(v).replace(/ /g, "\u00A0")} />
                {/* 14-sep-2026 — Tercera pasada sobre lo mismo (Santiago:
                    "por eso explique mejor"). El encabezado del tooltip decía
                    solo "DIC", y al lado una cifra: se lee como el dato DE
                    diciembre. Ahora el encabezado dice el periodo completo que
                    ese punto representa -- "ENERO → DIC" -- que es lo que hace
                    evidente que viene sumado desde el principio del año. */}
                <Tooltip content={<ChartTooltip
                  formatter={(v) => fm(v)}
                  labelFormatter={(l) => `ACUMULADO ENE–${String(l).toUpperCase()}`}
                />} />
                {/* Lo ya transcurrido va sólido y en gris: es un hecho, no una
                    proyección. El escenario va verde. connectNulls={false} es
                    lo que mantiene cada serie en su tramo del año. */}
                <Area type="monotone" dataKey="real" stroke={CHART.txt2 || CHART.txt3} fill="transparent" strokeWidth={2} name="Ejecutado" connectNulls={false} dot={false} />
                <Area type="monotone" dataKey="simulado" stroke={CHART.green} fill="url(#gradGreen)" strokeWidth={2.5} name="Proyectado" connectNulls={false} dot={false} />
                <Legend wrapperStyle={{fontSize:12,paddingTop:8}} iconType="circle"/>
              </AreaChart>
            </ResponsiveContainer>
            <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ background: T.bg2, padding: 12, borderRadius: 10, textAlign: "center" }}>
                {/* 19-sep-2026 (Santiago: "de dónde salen estos números, no me
                    coinciden con otros de otra parte"). Tenía razón y la
                    contradicción era evidente en pantalla: la tarjeta decía
                    +$15.754.311 al mes mientras la gráfica, treinta píxeles
                    arriba, mostraba -$44.933.553 acumulados a julio. Siete meses
                    a +15,7M dan +110M, no -44M.
                    Las dos cifras son correctas y miden cosas distintas: la
                    tarjeta es el PROMEDIO de los doce meses -- que incluye los
                    ingresos grandes del último trimestre, como la renta que
                    arranca en octubre -- y la gráfica son los meses REALES ya
                    transcurridos. Sin decir cuál es cuál, parecen un error. */}
                <div style={{ fontSize: 11, color: T.txt3 }}>CF Actual · promedio del año</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: baseT.cf >= 0 ? T.gn : T.rd }}>{fm(baseT.cf)}</div>
                <div style={{ fontSize: 11, color: T.txt3, marginTop: 3, lineHeight: 1.35 }}>
                  Promedio de los 12 meses, no lo de este mes
                </div>
              </div>
              <div style={{ background: simT.cf >= 0 ? T.gnD : T.rdD, padding: 12, borderRadius: 10, textAlign: "center" }}>
                <div style={{ fontSize: 11, color: T.txt3 }}>CF Simulado · promedio del año</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: simT.cf >= 0 ? T.gn : T.rd }}>{fm(simT.cf)}</div>
                <div style={{ fontSize: 11, color: T.txt3, marginTop: 3, lineHeight: 1.35 }}>
                  Con los cambios del simulador
                </div>
              </div>
              <div style={{ background: T.bg2, padding: 12, borderRadius: 10, textAlign: "center", gridColumn: "1/-1" }}>
                <div style={{ fontSize: 11, color: T.txt3 }}>Impacto Anual</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: (simT.cf - baseT.cf) >= 0 ? T.gn : T.rd }}>
                  {(simT.cf - baseT.cf) >= 0 ? "+" : ""}{fm((simT.cf - baseT.cf) * 12)}/año
                </div>
              </div>
            </div>
          </div>
          <ProyeccionPatrimonio
            user={user}
            cfMensualSimulado={simT.cf}
            inflacionPct={user?.inflacionPct}
            onInflacionChange={onInflacionChange}
            patrimonioNeto={totals?.nw}
            activos={totals?.ab}
            deudasTotales={totals?.td}
            fmt={fm}
            T={T}
          />
          <CtaUnaAccion
            user={user}
            cfMensualSimulado={simT.cf}
            egresosMensuales={simT.egresosTotales ?? simT.te}
            impuestoData={impuestoData}
            fmt={fm}
            T={T}
          />
        </div>
      </div>
    
    <Disclaimer variante="proyeccion" idioma="es" T={T} />
  </div>
  );
}
