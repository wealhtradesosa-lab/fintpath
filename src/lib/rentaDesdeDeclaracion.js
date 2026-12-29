// ═══════════════════════════════════════════════════════════════════════════
// Renta anclada en la declaración del año anterior (Colombia)
// ─────────────────────────────────────────────────────────────────────────
// 29-oct-2026 (Santiago): "FINPATHIA me muestra pagos enormes frente a lo que
// hace mi contador… si uno carga la declaración del año anterior y la
// plataforma pregunta qué cambió, ¿no logramos más acertividad?".
//
// En vez de reconstruir la renta desde cero con lo registrado en la app, este
// motor parte del impuesto que el contador YA declaró y le aplica los cambios
// del año, uno por uno, para poder explicar cada salto. Así conserva todo lo
// que el contador aplicó (costos, exentas, deducciones) aunque no lo veamos.
//
// Todo es puro: sin React, sin estado. Lo usan EstimadoRenta.jsx (lo que viene)
// e HistorialDeclaraciones.jsx (lo que pasó). Validado primero como prototipo.
//
// Normas: Art. 241 (tabla personas), Art. 240 (35% sociedades), Art. 336
// (tope 40% / 1.340 UVT; dependientes 72 UVT y 1% factura electrónica por
// fuera del tope, Ley 2277 de 2022), Art. 807 (anticipo), Art. 809 (reducción
// del anticipo), Arts. 292-3 a 297-3 (impuesto al patrimonio, umbral 72.000
// UVT), Art. 242 y 254-1 (dividendos: se suman a la cédula general y se
// descuenta el 19% de lo que exceda 1.090 UVT), Arts. 257-258 (donaciones).
// ═══════════════════════════════════════════════════════════════════════════

import { claveGasto, deducibleDe, factorDeducible, CATS_OPERATIVAS, NO_DED } from "./reglasDeducible.js";
import { autorretencionAnual } from "./normaRetencion.js";
import { calcImpRenta, tarifaMarginalArt241, AG_DESDE_LEY_2646 } from "./tablaArt241.js";
import { uvtForYear, topeExenta25UVT, topeArt336UVT } from "./taxCO.js";
import { totalAnualItem } from "./flowHelpers.js";
import { calcularRetencionIngreso } from "./retencionesTax.js";

import { fmtPlataEs } from "./formato.js";
export const TARIFA_SOCIEDADES = 0.35;
export const MAX_DECLARACIONES = 4;
export const UMBRAL_PATRIMONIO_UVT = 72000;
export const EXCLUSION_CASA_UVT = 12000;
export const UMBRAL_PATRIMONIO_EXTRAORDINARIO_UVT = 200000; // Decreto 173 de 2026 (sociedades, en revisión de la Corte)

/** Tipos de ingreso nuevo: cada uno tributa distinto. */
export const TIPOS_INGRESO = [
  ["laboral", "Salario, comisiones u honorarios"], ["arriendo", "Arriendo"], ["capital", "Intereses o rendimientos"],
  ["dividendos", "Utilidades o dividendos de una empresa"], ["otro", "Otro"],
  ["noRenta", "No paga renta (préstamo, reembolso, aporte)"],
];
export const tipoDeCategoria = (cat = "") => {
  const c = String(cat).toLowerCase();
  if (/pr[eé]stam|reembols|devoluci|aporte de capital|abono a capital/.test(c)) return "noRenta";
  if (/salari|honorari|comisi|prima|bonific|cesant|laboral/.test(c)) return "laboral";
  if (/arriendo|arrend|alquiler/.test(c)) return "arriendo";
  if (/dividend|utilidad|participaci/.test(c)) return "dividendos";
  if (/inter|rendim|cdt|fondo/.test(c)) return "capital";
  return "otro";
};

/** De dónde vinieron los ingresos de una declaración F-210, por cédula (si el lector los trajo). */
export const CEDULAS_F210 = [
  // [renglón, cómo lo entiende cualquiera, tipo para el cálculo, cómo lo llama la declaración]
  ["ingresosTrabajo", "Salario y pagos de tu empleo (incluye comisiones y bonos)", "laboral", "rentas de trabajo"],
  ["ingresosHonorarios", "Honorarios: lo que cobras por servicios, sin contrato laboral", "laboral", "rentas de trabajo no laborales"],
  ["ingresosCapital", "Arriendos, intereses y rendimientos de tus inversiones", "capital", "rentas de capital"],
  ["ingresosNoLaborales", "Otros ingresos: ventas, negocios propios, premios", "otro", "rentas no laborales"],
  ["ingresosPensiones", "Pensión", "otro", "rentas de pensiones"],
  ["ingresosDividendos", "Utilidades y dividendos que te pagaron tus empresas", "dividendos", "dividendos y participaciones"],
];
export function origenIngresos(d) {
  if (!d || d.tipo === "F110") return [];
  const R = d.renglones || {};
  return CEDULAS_F210.map(([k, nombre, tipo, formal]) => ({ id: k, nombre, tipo, formal, monto: num(R[k]) })).filter((x) => x.monto > 0);
}

/**
 * Ingresos del año en curso, traídos de lo que el titular tiene registrado en FINPATHIA
 * (29-oct-2026, Santiago: "no tiene sentido inventar los 418 MM que ya fueron declarados;
 * que uno calcule cada cosa de este año"). Punto de partida editable de «¿qué recibes este año?».
 */
export function lista2026DesdeIngresos(u, ownerId) {
  return (u?.ingresos || u?.ing || []).filter((i) => i && i.owner === ownerId && i.sim !== false).map((i) => ({
    id: "r" + String(i.id || i.nombre || Math.random().toString(36).slice(2, 7)),
    nombre: i.nombre || i.n || i.categoria || "Ingreso",
    tipo: /^DIV_.*NO_GRAV/.test(String(i.fiscalCode || "")) ? "noRenta" : tipoDeCategoria(`${i.categoria || ""} ${i.nombre || ""}`),
    monto: Math.round((Number(totalAnualItem(i)) || 0) * (i.moneda === "USD" ? (Number(u?.trm) || 4200) : 1)),
    desde: String(i.id || ""),
  })).filter((x) => x.monto > 0);
}

/**
 * 14-dic-2026 (Santiago: «Lagoon sí tiene costos asociados, por ejemplo Puerto Madero, que renta 39 MM, tiene unos
 * costos asociados»). Gastos de cada ingreso de la lista que salen de lo que ya está en Gastos: los gastos
 * encendidos conectados al mismo activo que el ingreso (gasto.activoId === ingreso.activoId), en pesos al año.
 * Si varios ingresos salen del mismo activo, sus gastos se reparten en proporción a lo que entra.
 * Devuelve { [idDeLaFila]: { monto, activo, gastos: [{ nombre, anual }] } }.
 */
export const claveGastoMD = claveGasto;
export function costosConectados(u, lista, nombreActivo = {}, noDeducibles = {}) {
  const trm = Number(u?.trm) || 4200;
  const ingresos = u?.ingresos || u?.ing || [];
  const activoDeFila = (it) => {
    const i = ingresos.find((x) => x && String(x.id || "") === String(it?.desde || "") && String(it?.desde || "") !== "");
    return i && i.activoId ? i.activoId : null;
  };
  const gastosDe = {};
  Object.entries(u?.gastos || u?.gas || {}).forEach(([cat, items]) => (items || []).forEach((g) => {
    if (!g || g.sim === false || !g.activoId) return;
    const anual = (Number(totalAnualItem(g)) || 0) * (g.moneda === "USD" ? trm : 1);
    // Una sola regla (reglasDeducible.js): la marca del gasto manda; si no tiene, lo que se marcó antes en la calculadora;
    // si no, deducible por ser de un activo con renta.
    const key = claveGastoMD(cat, g), d = deducibleDe(g, cat, { legacy: { noDeducibles }, modo: "activo" });
    if (anual > 0) (gastosDe[g.activoId] = gastosDe[g.activoId] || []).push({ key, nombre: g.c || g.n || g.nombre || cat, anual: Math.round(anual), deducible: d.deducible === true, origen: d.origen });
  }));
  const porActivo = {};
  (lista || []).forEach((it) => { const a = activoDeFila(it); if (a && gastosDe[a]) (porActivo[a] = porActivo[a] || []).push(it); });
  const out = {};
  Object.entries(porActivo).forEach(([a, filas]) => {
    const total = gastosDe[a].reduce((t, g) => t + (g.deducible ? g.anual : 0), 0);
    const suma = filas.reduce((t, it) => t + Math.max(0, num(it.monto)), 0);
    filas.forEach((it) => {
      const parte = suma > 0 ? Math.max(0, num(it.monto)) / suma : 1 / filas.length;
      out[it.id] = { monto: Math.round(total * parte), activo: nombreActivo[a] || "", gastos: gastosDe[a], compartido: filas.length > 1 };
    });
  });
  return out;
}

/**
 * 14-dic-2026 (Santiago: «qué más gastos le podemos asociar a Lagoon… eso está altísimo»). Gastos generales deducibles de
 * una sociedad: los que están a su nombre, encendidos y marcados como deducibles en Gastos (Art. 107, nómina, honorarios,
 * operativos, predial, depreciación, gastos de inmueble; el vehículo al 50 %), que no se restaron ya como gastos de un
 * ingreso (los conectados a un activo con ingreso en la lista). Solo sociedades: en personas naturales no aplica así.
 */
const FACTOR_DEDUCIBLE = factorDeducible;
export { CATS_OPERATIVAS };
export function gastosGeneralesSociedad(u, owner, activosYaUsados = new Set(), generalesOn = null) {
  if (!owner || owner.type !== "juridica") return { total: 0, items: [] };
  const trm = Number(u?.trm) || 4200, items = [];
  Object.entries(u?.gastos || u?.gas || {}).forEach(([cat, l]) => (l || []).forEach((g) => {
    if (!g || g.sim === false || g.owner !== owner.id) return;
    if (g.activoId && activosYaUsados.has(g.activoId)) return;
    const f = FACTOR_DEDUCIBLE(g.fiscalCode);
    // Sin generalesOn (llamadas viejas) cuenta todo lo que su código fiscal deja restar, como antes.
    // Con él (armado desde Mi dinero) manda la regla única (reglasDeducible.js); lo marcado «no deducible» en el gasto se
    // lista apagado, para poder prenderlo desde aquí.
    // 25-dic-2026: armado desde Mi dinero, un gasto de la sociedad sin código fiscal (o con uno que no resta) ya no se
    // esconde: se lista y decide la regla única (operativo → prendido; personal o por confirmar → apagado, se prende aquí).
    if (!f && !generalesOn) return;
    const anual = Math.round((Number(totalAnualItem(g)) || 0) * (g.moneda === "USD" ? trm : 1) * (f || 1));
    const key = claveGastoMD(cat, g);
    let d = generalesOn ? deducibleDe(g, cat, { legacy: { generalesOn }, modo: "general", titular: owner }) : { deducible: true, origen: "codigo" };
    // Un código fiscal que no deja restar (p. ej. GAS_NAT_PERSONAL, IMP_VEHICULAR_PERSONAL) queda apagado aunque la
    // categoría sea operativa: solo se prende si lo confirmas (en el gasto o aquí en la calculadora). Revisión Codex #243.
    if (generalesOn && g.fiscalCode && !f && d.deducible && d.origen !== "gasto" && d.origen !== "calculadora") d = { deducible: false, origen: "codigo" };
    if (anual > 0) items.push({ key, cat, nombre: g.c || g.n || g.nombre || cat, anual, parcial: f > 0 && f < 1, on: d.deducible === true, origen: d.origen });
  }));
  return { total: items.reduce((t, x) => t + (x.on ? x.anual : 0), 0), items };
}

/** Opciones del motor con los gastos conectados del usuario (nombres de activos incluidos) y, en sociedades, sus gastos generales deducibles. */
export function opcionesCostos(u, resp, owner) {
  const nombres = Object.fromEntries((u?.inv || []).filter((a) => a && a.id).map((a) => [a.id, a.n || a.nombre || ""]));
  const costosAuto = costosConectados(u, resp?.lista2026, nombres, resp?.gastosNoDeducibles || {});
  const ingresos = u?.ingresos || u?.ing || [];
  const usados = new Set((resp?.lista2026 || []).map((it) => ingresos.find((x) => x && String(x.id || "") === String(it?.desde || "") && String(it?.desde || "") !== "")?.activoId).filter(Boolean));
  const retTasas = {};
  if (owner) (resp?.lista2026 || []).forEach((it) => {
    if (owner.type !== "juridica" && it?.tipo === "laboral") return; // la del salario la estima el motor (Art. 383)
    const ing = ingresos.find((x) => x && String(x.id || "") === String(it?.desde || "") && String(it?.desde || "") !== "");
    if (ing) { const r = calcularRetencionIngreso(ing, owner.type === "juridica" ? "juridica" : "natural", u?.trm); if (r && r.tasa != null && (owner.type === "juridica" || String(r.fuente || "").startsWith("override"))) retTasas[it.id] = { tasa: r.tasa, fuente: r.fuente }; }
  });
  const desdeMiDinero = !!(owner && owner.type === "juridica" && resp && resp.manual !== true && (resp.lista2026 || []).some((it) => it && it.desde));
  // Autorretención especial de la sociedad sobre sus ingresos gravados del año que se estima (normaRetencion.js).
  const ultima = Number(ultimaDeclaracion(owner)?.anoGravable) || 0;
  const anoAuto = (ultima || new Date().getFullYear() - 1) + 1;
  const gravLista = (resp?.lista2026 || []).reduce((t, it) => t + (it && it.tipo !== "noRenta" ? Math.max(0, num(it.monto)) : 0), 0);
  const autorretencion = owner?.type === "juridica" ? autorretencionAnual(owner, gravLista, anoAuto) : { anual: 0, tramos: [], origen: "ninguna" };
  return { costosAuto, gastosGenerales: gastosGeneralesSociedad(u, owner, usados, desdeMiDinero ? (resp.generalesOn || {}) : null), retTasas, desdeMiDinero, autorretencion };
}

/**
 * 14-dic-2026 (Santiago: «a mí me hacen retención de lo que me pagan de arriendo… y de Rapicredit»). Retención en la fuente
 * que le practican a una sociedad sobre cada ingreso de la lista: lo que escriba el usuario; si no escribe, la tarifa típica
 * (arriendo de inmuebles 3,5 %, rendimientos e intereses 7 %). Se resta del impuesto al declarar y baja el anticipo.
 */
export const RETENCION_TIPICA = { arriendo: 0.035, capital: 0.07 };
/**
 * 14-dic-2026 (Santiago: «el sistema no será capaz de estimar la retención… que diga que según la ley tal sobre arriendo
 * es x %, que se valide con el contador, y si uno quiere cambiarla, que lo haga»). Tarifas de ley por tipo de ingreso.
 * Solo retiene quien es agente retenedor (empresas, plataformas, el Estado): un huésped o una persona no retiene nada.
 */
export const RETENCION_LEY = {
  arriendo: { tasa: 0.035, que: "arriendo de inmuebles", norma: "DUR 1625 de 2016, art. 1.2.4.10.6" },
  hospedaje: { tasa: 0.035, que: "servicios de hotelería y hospedaje", norma: "DUR 1625 de 2016" },
  capital: { tasa: 0.07, que: "intereses y rendimientos financieros", norma: "DUR 1625 de 2016" },
};
export const esHospedaje = (it) => /renta\s*corta|airbnb|booking|hu[eé]sped|hosped|hotel/i.test(String(it?.nombre || ""));
export const pagadorDe = (it) => it?.pagador || (esHospedaje(it) ? "personas" : "empresa");
/** De dónde sale la retención de un renglón: la tuya > personas (0) > la configurada en Ingresos > la de ley. */
export function fuenteRetencion(it, nat, desdeIngresos, ctx = {}) {
  if (!it || it.tipo === "noRenta") return { valor: 0, origen: "ninguna" };
  if (it.retencion != null && it.retencion !== "") return { valor: num(it.retencion), origen: "tuya" };
  if (nat && it.tipo === "dividendos") return { valor: 0, origen: "dividendos" }; // el motor la calcula aparte (Art. 242)
  if (nat && it.tipo === "laboral") {
    // La del salario la calcula el empleador cada mes (Art. 383, procedimiento 1 o 2): se estima con la proporción que
    // te retuvieron sobre tus ingresos en la última declaración.
    const tasa = num(ctx.tasaLaboral);
    return tasa > 0 ? { valor: num(it.monto) * tasa, origen: "empleador", tasa } : { valor: 0, origen: "ninguna" };
  }
  if (nat && it.tipo !== "arriendo" && it.tipo !== "capital" && !esHospedaje(it)) return { valor: 0, origen: "ninguna" };
  if (pagadorDe(it) === "personas") return { valor: 0, origen: "personas" };
  if (desdeIngresos && desdeIngresos.tasa != null) return { valor: num(it.monto) * num(desdeIngresos.tasa), origen: "ingresos", tasa: num(desdeIngresos.tasa) };
  const ley = RETENCION_LEY[esHospedaje(it) ? "hospedaje" : it.tipo];
  return ley ? { valor: num(it.monto) * ley.tasa, origen: "ley", ...ley } : { valor: 0, origen: "ninguna" };
}
export const retencionDeFila = (it, nat, desdeIngresos, ctx) => fuenteRetencion(it, nat, desdeIngresos, ctx).valor;
/** El porqué de una retención, en una línea. */
export function textoRetencion(f) {
  const p = (t) => `${(t * 100).toLocaleString("es-CO", { maximumFractionDigits: 2 })} %`;
  if (f.origen === "tuya") return "La que escribiste.";
  if (f.origen === "personas") return "Te pagan personas o huéspedes: no te retienen.";
  if (f.origen === "ingresos") return `${p(f.tasa)}, la que tiene este ingreso en Ingresos. Valídala con tu contador.`;
  if (f.origen === "empleador") return `Estimada con lo que te retuvieron en tu última declaración (${p(f.tasa)} de tus ingresos). La calcula tu empleador cada mes (Art. 383): confírmala con tu certificado de ingresos y retenciones.`;
  if (f.origen === "dividendos") return "La de dividendos se calcula aparte (Art. 242) y está incluida en el total.";
  if (f.origen === "ley") return `Estimada por ley: ${p(f.tasa)} sobre ${f.que} (${f.norma}). Valídala con tu contador o tus certificados.`;
  return "Sin retención.";
}

/** Gastos de una fila: lo que escribió el usuario manda; si no escribió nada, los gastos conectados a su activo. */
export const costosDeFila = (it, auto) => (it && it.costos != null && it.costos !== "" ? num(it.costos) : num(auto?.[it?.id]?.monto));

/**
 * 14-dic-2026: la lista de ingresos del año de un titular. En sociedades, salvo que el usuario pida editarla a mano
 * (resp.manual), se arma siempre desde Mi dinero (sus Ingresos registrados, unidos a sus activos), conservando lo que
 * haya escrito en cada renglón (retención, gastos). En lo demás, como antes: la guardada o, si no hay, la de Ingresos.
 */
export function listaVigente(u, owner, resp = {}) {
  const guardada = Array.isArray(resp.lista2026) ? resp.lista2026 : null;
  const desdeIngresos = lista2026DesdeIngresos(u, owner?.id);
  if (owner?.type === "juridica" && resp.manual !== true && desdeIngresos.length) {
    const previo = Object.fromEntries((guardada || []).filter((x) => x && x.id).map((x) => [x.id, x]));
    return desdeIngresos.map((x) => { const p = previo[x.id]; if (!p) return x;
      const y = { ...x };
      if (p.retencion != null && p.retencion !== "") y.retencion = p.retencion;
      if (p.pagador) y.pagador = p.pagador;
      // 25-dic-2026 (Santiago: «le puse a los impuestos de Lagoon unos gastos como de 650 MM… no se ve aplicado»). Los
      // gastos escritos en «Gastos de este ingreso» se borraban al rearmar la lista: el campo se veía pero no restaba, y
      // la proyección 2027 tampoco los tomaba. Se conservan: se ven en el campo, con «Usar esos» para volver a los de Gastos.
      if (p.costos != null && p.costos !== "") { y.costos = p.costos; if (p.perCostos) y.perCostos = p.perCostos; }
      return y;
    });
  }
  return guardada || (desdeIngresos.length ? desdeIngresos : null);
}

/** Respuestas por defecto a «¿qué cambió este año?». */
export const RESPUESTAS_DEFAULT = Object.freeze({
  g: 0.05, sigue: null, lista2026: null, filas: [], nuevos: [], perdidos: [], nuevo: 0, nuevoGastos: 0, perdido: 0, aportes: 0, dep: 0, goSel: "", go: 0, ant: null, casa: 0, estr: {}, off: {},
});

const num = (v) => Number(v) || 0;

/** Declaraciones del titular, de la más vieja a la más nueva. */
export function declaracionesOrdenadas(owner) {
  return (Array.isArray(owner?.declaraciones) ? owner.declaraciones : [])
    .filter((d) => d && d.renglones && Number(d.anoGravable))
    .slice()
    .sort((a, b) => Number(a.anoGravable) - Number(b.anoGravable));
}
export const ultimaDeclaracion = (owner) => declaracionesOrdenadas(owner).at(-1) || null;

export const esF110 = (d) => d?.tipo === "F110";

/**
 * Saldo de la declaración: + a pagar, − a favor. 29-oct-2026 (Santiago: "¿por qué en el simulador
 * con la empresa Lagoon pago 171 MM?"). El lector guardaba el «saldo a favor» del F-110 sin signo y
 * el simulador lo cobraba como pago. Regla: nadie paga al declarar más que su impuesto + el anticipo
 * del año siguiente; si lo leído no cabe ahí, era un saldo a favor.
 */
export function saldoDeclarado(d) {
  const R = d?.renglones || {};
  const imp = impuestoDeclarado(d), antSig = num(R.anticipoAnoSiguiente);
  const esperado = imp + antSig - retencionDeclarada(d) - num(R.anticipoAnoAnterior);
  if (R.saldoPagar == null || R.saldoPagar === "") return { valor: esperado, ajustado: false, calculado: true };
  const leido = num(R.saldoPagar);
  if (leido > 0 && leido > imp + antSig + Math.max(1e6, 0.05 * leido)) return { valor: -leido, ajustado: true, leido };
  return { valor: leido, ajustado: false };
}
/** Impuesto de renta declarado: F-210 el calculado; F-110 el neto (después de descuentos). */
export const impuestoDeclarado = (d) => {
  const r = d?.renglones || {};
  return esF110(d) ? num(r.impuestoNeto) || num(r.impuestoCalculado) : num(r.impuestoCalculado);
};
export const retencionDeclarada = (d) => num(esF110(d) ? d?.renglones?.autorretencion : d?.renglones?.retefuente);

/** Base gravable que corresponde a un impuesto de la tabla del Art. 241 (inversa por bisección). */
// `ag` (año gravable) elige la tabla: desde 2027 la de la Ley 2646 de 2026
// (tramo del 9 % entre 720 y 1.090 UVT). Sin año, la tabla de hasta 2026.
export function baseDesdeImpuesto241(imp, uvt, ag) {
  if (!(imp > 0)) return 0;
  let lo = 0, hi = 1e13;
  for (let i = 0; i < 90; i++) {
    const m = (lo + hi) / 2;
    if (calcImpRenta(m / uvt, uvt, ag) < imp) lo = m; else hi = m;
  }
  return lo;
}
export const impuesto241 = (base, uvt, ag) => Math.max(0, calcImpRenta(Math.max(0, base) / uvt, uvt, ag));
// Deducción por dependiente (Art. 336 num. 3): 72 UVT hasta AG 2026; 40 UVT desde
// AG 2027 (Ley 2646 de 2026, art. 52), hasta 4 dependientes, por fuera del tope.
export const uvtDependiente = (ag) => (Number(ag) >= AG_DESDE_LEY_2646 ? 40 : 72);
export function tarifaMarginal241(base, uvt, ag) {
  return tarifaMarginalArt241(base / uvt, ag);
}

// ─── Anticipo (Art. 807) ──────────────────────────────────────────────────
/** 25% el primer año que declara, 50% el segundo, 75% del tercero en adelante. */
export const pctAnticipo = (declaracionesPrevias) => declaracionesPrevias >= 2 ? 0.75 : declaracionesPrevias === 1 ? 0.5 : 0.25;
/** El menor de los dos procedimientos, menos las retenciones del año. Nunca negativo. */
export function anticipoArt807(impAno, impPrev, ret, pct) {
  const p1 = impAno * pct;
  const p2 = impPrev != null ? ((impAno + impPrev) / 2) * pct : Infinity;
  return Math.max(0, Math.min(p1, p2) - num(ret));
}
/** Anticipo que el titular ya pagó para el año en curso: el renglón si se leyó; si no, estimado. */
export function anticipoPagado(owner) {
  const ds = declaracionesOrdenadas(owner); const u = ds.at(-1); if (!u) return { valor: 0, leido: false };
  const leido = num(u.renglones.anticipoAnoSiguiente);
  if (leido > 0) return { valor: leido, leido: true };
  const prev = ds.at(-2);
  const v = anticipoArt807(impuestoDeclarado(u), prev ? impuestoDeclarado(prev) : null, retencionDeclarada(u), pctAnticipo(ds.length - 1));
  return { valor: Math.round(v / 1e5) * 1e5, leido: false };
}

// ─── Ganancia ocasional desde el solucionador ─────────────────────────────
/** Cálculos guardados del solucionador que corresponden al tipo de titular. */
export function calculosGODelTitular(calculosGO, owner) {
  const tipo = owner?.type === "juridica" ? "juridica" : "natural";
  return (Array.isArray(calculosGO) ? calculosGO : []).filter((c) => {
    if (c?.ownerId) return c.ownerId === owner?.id;
    const t = c?.datos?.titular === "juridica" ? "juridica" : "natural";
    return t === tipo;
  });
}

// ─── Estimado del año ─────────────────────────────────────────────────────
/**
 * Estima la renta del año siguiente a la última declaración.
 * @param {object} owner  titular con declaraciones
 * @param {object} resp   respuestas a «¿qué cambió?» (ver RESPUESTAS_DEFAULT)
 * @param {object} [opt]  { calculosGO }
 */
/** Si lo ordinario del año crece más que esto frente a lo declarado, los costos no crecen en la misma proporción. */
export const UMBRAL_CRECIMIENTO_COSTOS = 0.3;

export function estimarDesdeDeclaracion(owner, resp = {}, opt = {}) {
  const d = ultimaDeclaracion(owner); if (!d) return null;
  const r = { ...RESPUESTAS_DEFAULT, ...resp };
  const R = d.renglones, nat = !esF110(d) && owner?.type !== "juridica";
  const ano = Number(d.anoGravable), anoEst = ano + 1;
  const uvtBase = uvtForYear(ano), uvt = uvtForYear(anoEst);
  const brutos = num(R.ingresosBrutos) || 1;
  // «Lo de siempre»: si escribió cuánto va a recibir (r.sigue), manda eso; si no, el % (r.g).
  const g = r.sigue != null && r.sigue !== "" ? Math.max(-1, num(r.sigue) / brutos - 1) : num(r.g);
  const impBase = impuestoDeclarado(d);
  let base0 = nat ? baseDesdeImpuesto241(num(R.impuestoCalculado), uvtBase, ano)
    : (num(R.rentaLiquidaGravable) || num(R.impuestoCalculado) / TARIFA_SOCIEDADES);
  // Al cruzar a la Ley 2646 (declaración ≤ 2026 → estimado ≥ 2027) los beneficios que
  // ya restaron en la declaración se vuelven a topar: exenta del 25 % en 630 UVT y tope
  // conjunto del Art. 336 en 1.180 UVT. Lo que deja de restar vuelve a la base (en
  // pesos del año declarado, como base0). Codex #252.
  const CLAVES_336 = ["rentaExenta25", "deducIntereses", "deducMedicina", "deducDependientes", "pvAFC"];
  const usadoDecl = nat ? CLAVES_336.reduce((a, k) => a + num(R[k]), 0) : 0;
  let usadoAjustado = usadoDecl, ajusteLey2646 = 0;
  if (nat && ano < AG_DESDE_LEY_2646 && anoEst >= AG_DESDE_LEY_2646 && usadoDecl > 0) {
    const neto336 = Math.max(0, num(R.ingresosBrutos) - num(R.ingresosNoConstitutivos)) * 0.4;
    const aplicadoAntes = Math.min(usadoDecl, neto336, topeArt336UVT(ano) * uvtBase);
    const recorte25 = Math.max(0, num(R.rentaExenta25) - topeExenta25UVT(anoEst) * uvtBase);
    usadoAjustado = Math.min(usadoDecl - recorte25, neto336, topeArt336UVT(anoEst) * uvtBase);
    ajusteLey2646 = Math.max(0, aplicadoAntes - usadoAjustado);
    base0 += ajusteLey2646;
  }
  const descuentos = nat ? 0 : Math.max(0, num(R.impuestoCalculado) - impBase);
  const pct = base0 / brutos; // qué parte de cada peso facturado terminó gravado
  let descDiv = 0; // descuento del 19% de dividendos (Art. 254-1) que se va acumulando
  let retNuevos = 0; // retenciones que traen los ingresos nuevos
  // Desde AG 2027 (Ley 2646 de 2026) los dividendos van en cédula aparte: 0 % hasta
  // 300 UVT y 10 % sobre el exceso, sin descuento del Art. 254-1. `divSep` guarda
  // cuánto de la base son dividendos para liquidarlos por fuera de la tabla.
  const ley2646 = anoEst >= AG_DESDE_LEY_2646;
  let divSep = 0;
  // `dvEnBase`: dividendos dentro de `b` (por defecto los acumulados en divSep).
  const tax = (b, dvEnBase = divSep) => {
    if (!nat) return Math.max(0, Math.max(0, b) * TARIFA_SOCIEDADES - descuentos);
    if (ley2646) { const dv = Math.min(Math.max(0, dvEnBase), Math.max(0, b)); return impuesto241(b - dv, uvt, anoEst) + 0.10 * Math.max(0, dv - 300 * uvt); }
    return Math.max(0, impuesto241(b, uvt, anoEst) - descDiv);
  };

  const pasos = []; let b = base0 - ajusteLey2646, prev = impBase;
  // Cada cambio se puede apagar (r.off[clave]) para simular sin él: queda en la lista, sin efecto.
  const off = r.off || {};
  const paso = (clave, texto, nb) => {
    if (off[clave]) { pasos.push({ clave, texto, delta: 0, off: true }); return; }
    b = Math.max(0, nb); const t = tax(b); pasos.push({ clave, texto, delta: t - prev }); prev = t;
  };
  const cruzaLey2646 = nat && ano < AG_DESDE_LEY_2646 && ley2646;
  if (nat) paso("uvt", cruzaLey2646
    ? `UVT nueva (${uvt.toLocaleString("es-CO")}) y tabla de la Ley 2646 de 2026 (nuevo tramo del 9 % entre 720 y 1.090 UVT)`
    : `UVT nueva (${uvt.toLocaleString("es-CO")}): la tabla sube con la inflación`, b);
  if (cruzaLey2646 && ajusteLey2646 > 0) paso("ley2646", `Ley 2646: la exenta del 25 % baja a 630 UVT y el tope del Art. 336 a 1.180 UVT; ${mm(ajusteLey2646)} de beneficios dejan de restar`, b + ajusteLey2646);
  // Tabla de ingresos (29-oct-2026): cada línea del año pasado dice si sigue, cambia o ya no; más las nuevas.
  // Se traduce a «perdidos» (lo que baja) y «nuevos» (lo que sube o llega, con su tipo).
  const lista = Array.isArray(r.lista2026) ? r.lista2026 : null;
  const filas = !lista && Array.isArray(r.filas) && r.filas.length ? r.filas : null;
  let perdidosL = !lista && Array.isArray(r.perdidos) ? r.perdidos : [], nuevosL = !lista && Array.isArray(r.nuevos) ? r.nuevos : [];
  let restoBase = null, objetivoFilas = 0, sumAntesFilas = 0;
  if (filas) {
    perdidosL = []; nuevosL = [];
    let sumAntes = 0;
    for (const f of filas) {
      const antes = num(f.antes); sumAntes += antes;
      const ahora = f.estado === "no" ? 0 : f.estado === "cambia" ? num(f.ahora) : antes * (1 + g);
      objetivoFilas += ahora;
      const nombre = (f.nombre || "").trim() || "Ingreso";
      if (ahora < antes) perdidosL.push({ id: f.id, monto: antes - ahora, etiqueta: ahora ? `${nombre}: ${mm(antes)} → ${mm(ahora)}` : `Ya no recibes: ${nombre} (${mm(antes)})` });
      else if (ahora > antes) nuevosL.push({ id: f.id, tipo: f.tipo, costos: f.costos, monto: ahora - antes,
        etiqueta: antes ? (f.estado === "cambia" ? `${nombre}: ${mm(antes)} → ${mm(ahora)}` : `${nombre}: ajuste por inflación`) : `Nuevo: ${nombre} (${mm(ahora)})` });
    }
    restoBase = Math.max(0, brutos - sumAntes); // lo declarado que no quedó en ninguna línea
    sumAntesFilas = sumAntes;
  }
  // Ingresos que dejan de recibirse, uno por uno (antes del ajuste por inflación de lo que sigue)
  let perdidoTotal = 0;
  for (const p of perdidosL) {
    const m = num(p.monto); if (!m) continue;
    const clave = "p_" + p.id, etiqueta = p.etiqueta || `Ya no recibes: ${(p.nombre || "").trim() || "un ingreso"} (${mm(m)})`;
    if (off[clave]) { paso(clave, etiqueta, b); continue; }
    const quita = Math.min(m, Math.max(0, brutos - perdidoTotal)); // no se puede perder más de lo declarado
    perdidoTotal += quita;
    paso(clave, etiqueta, b - quita * pct);
  }
  const sigueBase = Math.max(0, brutos - perdidoTotal);
  // ── Modo «¿qué recibes este año?»: lo declarado queda fijo como referencia y el año se arma ítem por ítem.
  let ingresosLista = null, aportesLista = [], ordLista = 0, noRentaLista = 0;
  // 14-dic-2026 (Santiago, caso Lagoon): declaró $92,9 M con costos del 99,6 % y en 2026 recibe $1.236 M, casi todo
  // intereses sin costos. Con la proporción, la base quedaba en $5,5 M y el impuesto en $1,9 M. Regla: si lo ordinario
  // del año supera en más del 30 % lo declarado, los costos y deducciones de la declaración NO crecen en la misma
  // proporción: se toman en pesos (ajustados por la UVT) y cada ingreso resta sus propios costos. Si se parece o baja,
  // se usa la proporción como siempre.
  let costosModo = "proporcion", costosFijos = 0, crecimiento = 0;
  if (lista) {
    let ord = 0, div = 0;
    for (const it of lista) {
      if (off["l_" + it.id] || it.tipo === "noRenta") continue; // un préstamo o reembolso no es renta
      const m = num(it.monto); if (!m) continue;
      // En una sociedad la renta líquida es una sola: lo que un renglón gasta de más resta de los demás (25-dic-2026).
      if (nat && it.tipo === "dividendos") div += m; else ord += nat ? Math.max(0, m - costosDeFila(it, opt.costosAuto)) : m - costosDeFila(it, opt.costosAuto);
    }
    if (!nat) ord = Math.max(0, ord);
    ingresosLista = lista.reduce((a, it) => a + (off["l_" + it.id] || it.tipo === "noRenta" ? 0 : num(it.monto)), 0);
    noRentaLista = lista.reduce((a, it) => a + (it.tipo === "noRenta" && !off["l_" + it.id] ? num(it.monto) : 0), 0);
    ordLista = ord;
    const ordBruto = lista.reduce((a, it) => a + (off["l_" + it.id] || it.tipo === "noRenta" || (nat && it.tipo === "dividendos") ? 0 : num(it.monto)), 0);
    crecimiento = ordBruto / brutos - 1;
    if (opt.desdeMiDinero && !nat) {
      // 14-dic-2026 (Santiago: «FINPATHIA tiene todos los datos… arme el borrador desde Mi dinero»). Los costos son los
      // reales registrados: los conectados a cada activo (en cada renglón) y los generales prendidos de la sociedad.
      // La declaración anterior queda solo para comparar y para el anticipo.
      costosModo = "mi-dinero"; costosFijos = num(opt.gastosGenerales?.total);
    } else if (crecimiento > UMBRAL_CRECIMIENTO_COSTOS) {
      costosModo = "fijos"; costosFijos = Math.max(0, brutos - base0) * (uvt / uvtBase);
      // Si los gastos generales deducibles que tiene registrados la sociedad son mayores que los de la declaración, mandan esos
      // (no se suman: los costos declarados ya eran sus gastos generales de ese año).
      const gg = num(opt.gastosGenerales?.total);
      if (!nat && gg > costosFijos) { costosFijos = gg; costosModo = "fijos-registrados"; }
    }
    // Base del año: lo ordinario con la misma proporción gravable que tuvo la declaración (o, si creció mucho, menos
    // los costos declarados en pesos); los dividendos aparte.
    const baseOrd = (o) => (costosModo !== "proporcion" ? Math.max(0, o - costosFijos) : o * pct);
    const nb = baseOrd(ord) + div;
    if (nat && ley2646) divSep += div; else descDiv += nat ? 0.19 * Math.max(0, div - 1090 * uvt) : 0;
    retNuevos += nat ? 0.15 * Math.max(0, div - 1090 * uvt) : 0;
    paso("lista", `Tus ingresos de ${anoEst}: ${mm(ingresosLista)} (en ${ano} declaraste ${mm(brutos)})`, nb);
    // Cuánto pesa cada ingreso en el impuesto: se quita uno a la vez.
    for (const it of lista) {
      const m = num(it.monto); if (!m || off["l_" + it.id] || it.tipo === "noRenta") { aportesLista.push({ id: it.id, impuesto: 0 }); continue; }
      const sinB = it.tipo === "dividendos" && nat ? nb - m : baseOrd(Math.max(0, ord - (nat ? Math.max(0, m - costosDeFila(it, opt.costosAuto)) : m - costosDeFila(it, opt.costosAuto)))) + div;
      // Sin un dividendo también sale de los dividendos aparte (Ley 2646), no de lo ordinario.
      const dvSin = it.tipo === "dividendos" && nat ? Math.max(0, divSep - m) : divSep;
      aportesLista.push({ id: it.id, impuesto: Math.max(0, tax(nb) - tax(Math.max(0, sinB), dvSin)) });
    }
  }
  if (lista) { /* ya se armó arriba */ }
  else if (filas) { if (g && restoBase > 0) paso("ingresos", `El resto de lo declarado (${mm(restoBase)}) sube con la inflación`, b + restoBase * g * pct); }
  else if (g && r.sigue == null) paso("ingresos", `Lo que sigue igual se ajusta por inflación (+${Math.round(g * 100)}%)`, b + sigueBase * g * pct);
  else if (g) paso("ingresos", r.sigue != null && r.sigue !== ""
    ? `Lo de siempre pasa de ${mm(brutos)} a ${mm(brutos * (1 + g))} (${g > 0 ? "+" : "−"}${Math.round(Math.abs(g) * 100)}%)`
    : `Ingresos de siempre ${g > 0 ? "suben" : "bajan"} ~${Math.round(Math.abs(g) * 100)}%`, b + brutos * g * pct);
  if (num(r.nuevo)) paso("nuevo", "Ingreso nuevo" + (num(r.nuevoGastos) ? " menos sus costos" : ""), b + Math.max(0, num(r.nuevo) - num(r.nuevoGastos)));
  // Ingresos nuevos, uno por uno, según su tipo
  const usado = usadoAjustado; // con los topes de la Ley 2646 si el estimado ya es 2027+
  let espacio = Math.max(0, Math.min(0.4 * (brutos - num(R.ingresosNoConstitutivos)), topeArt336UVT(anoEst) * uvt) - usado * (uvt / uvtBase));
  for (const n of nuevosL) {
    const m = num(n.monto); if (!m) continue;
    const clave = "n_" + n.id, tipo = n.tipo || "otro";
    const nombre = (n.nombre || "").trim() || (TIPOS_INGRESO.find(([k]) => k === tipo)?.[1] ?? "Ingreso nuevo");
    const etiqueta = n.etiqueta || `Nuevo: ${nombre} (${mm(m)})`;
    if (off[clave]) { paso(clave, etiqueta, b); continue; }
    if (!nat) { paso(clave, etiqueta, b + Math.max(0, m - num(n.costos))); continue; }
    if (tipo === "laboral") {
      const noConst = m * 0.08; // aportes obligatorios a salud y pensión
      const exenta = Math.min((m - noConst) * 0.25, topeExenta25UVT(anoEst) * uvt, espacio); espacio -= exenta;
      const antes = prev; paso(clave, etiqueta, b + m - noConst - exenta); retNuevos += Math.max(0, prev - antes);
    } else if (tipo === "dividendos") {
      if (ley2646) divSep += m; else descDiv += 0.19 * Math.max(0, m - 1090 * uvt);
      retNuevos += 0.15 * Math.max(0, m - 1090 * uvt);
      paso(clave, etiqueta, b + m);
    } else {
      if (tipo === "arriendo") retNuevos += 0.035 * m; else if (tipo === "capital") retNuevos += 0.07 * m;
      paso(clave, etiqueta, b + Math.max(0, m - num(n.costos)));
    }
  }
  if (num(r.perdido)) paso("perdido", "Ingreso que deja de recibirse", b - num(r.perdido) * pct);
  if (nat && num(r.aportes)) paso("aportes", "Aportes voluntarios a pensión o AFC", b - Math.min(num(r.aportes), 0.3 * brutos));
  if (nat && num(r.dep)) paso("dep", num(r.dep) > 0 ? `${num(r.dep)} dependiente(s) más` : "Un dependiente menos", b - 72 * uvt * num(r.dep));
  const renta = tax(b);

  const gc = (opt.calculosGO || []).find((c) => c.id === r.goSel) || null;
  const goBruto = gc ? num(gc.resumen?.final) : r.goSel === "manual" ? num(r.go) : 0;
  const go = off.go ? 0 : goBruto;
  if (goBruto) pasos.push({ clave: "go", texto: gc ? `Venta: ${gc.nombre} (ganancia ocasional ya optimizada en el solucionador)` : "Venta de un activo (ganancia ocasional)", delta: go, off: !!off.go });
  const total = renta + go;

  const gEf = off.ingresos ? 0 : g;
  // Sociedad con ingresos en lista: las retenciones salen de cada ingreso (las del F-110 solo traen la autorretención).
  // 14-dic-2026: en personas naturales también, renglón por renglón (salario con la proporción declarada; arriendos e
  // intereses por ley o por Ingresos), para que cada ingreso muestre su retención.
  const retCtx = { tasaLaboral: nat && brutos > 0 ? retencionDeclarada(d) / brutos : 0 };
  const retLista = lista ? lista.reduce((a, it) => a + (off["l_" + it.id] ? 0 : retencionDeFila(it, nat, opt.retTasas?.[it.id], retCtx)), 0) : 0;
  const autorret = !nat ? num(opt.autorretencion?.anual) : 0;
  const ret = autorret + (lista && retLista > 0 ? retLista + retNuevos
    : lista ? retencionDeclarada(d) * Math.min(1.5, ordLista / brutos) + retNuevos
    : filas ? retencionDeclarada(d) * (sigueBase / brutos) + retNuevos : retencionDeclarada(d) * (sigueBase / brutos) * (1 + gEf) + retNuevos);
  const ingNuevos = nuevosL.reduce((a, n) => a + (off["n_" + n.id] ? 0 : num(n.monto)), 0);
  const ingresosEst = lista ? ingresosLista : filas
    ? objetivoFilas + restoBase * (1 + gEf) + perdidosL.reduce((a, p) => a + (off["p_" + p.id] ? num(p.monto) : 0), 0) - nuevosL.reduce((a, n) => a + (off["n_" + n.id] ? num(n.monto) : 0), 0)
    : (r.sigue != null && r.sigue !== "" ? brutos * (1 + gEf) : sigueBase * (1 + gEf)) + ingNuevos;
  const ap = anticipoPagado(owner);
  const antPagado = r.ant == null ? ap.valor : num(r.ant);
  const saldo = total - ret - antPagado;
  const nDecl = declaracionesOrdenadas(owner).length;
  const pctA = pctAnticipo(nDecl);
  const anticipoSiguiente = anticipoArt807(renta, impBase, ret, pctA);
  const totalAlDeclarar = Math.max(0, saldo + anticipoSiguiente);

  return {
    d, nat, ano, anoEst, uvt, uvtBase, impBase, base0, base: b, brutos, renta, go, gc, total,
    rango: [total * 0.9, total * 1.1], perdidoTotal, ingNuevos, ingresosEst,
    // Piso de comparación: con la tabla, lo que el usuario repartió (más lo declarado sin repartir).
    ingresosAntes: filas ? sumAntesFilas + restoBase : brutos, aportesLista, modoLista: !!lista, noRentaLista, ret, antPagado, antLeido: r.ant == null && ap.leido, saldo,
    pctA, anticipoSiguiente, totalAlDeclarar, pasos, costosAuto: opt.costosAuto || {}, desdeMiDinero: !!opt.desdeMiDinero, gastosGenerales: opt.gastosGenerales || { total: 0, items: [] }, retLista, retCtx, autorretencion: !nat ? (opt.autorretencion || null) : null, retTasas: opt.retTasas || {}, costosModo, costosFijos, crecimiento, marginal: nat ? tarifaMarginal241(Math.max(0, b - (ley2646 ? Math.min(divSep, b) : 0)), uvt, anoEst) : TARIFA_SOCIEDADES, ajusteLey2646, usadoAjustado,
  };
}

// ─── Revisión de titular ──────────────────────────────────────────────────
/** Avisa si lo registrado a nombre del titular es mucho más de lo que declaró (señal de ingresos de una sociedad a nombre de la persona). */
export function revisarTitular(ingresosApp, e) {
  if (ingresosApp == null || !e) return null;
  const esperado = e.brutos * (1 + Math.max(0, num(RESPUESTAS_DEFAULT.g)));
  return { alerta: ingresosApp > esperado * 1.3, ingresosApp, declarado: e.brutos };
}

// ─── Oportunidades ────────────────────────────────────────────────────────
/** Lista de oportunidades que aplican. Las que no son acción (info) explican algo; las demás tienen ahorro(v). */
export function oportunidades(owner, e) {
  if (!e) return [];
  const R = e.d.renglones, ops = [], t = e.marginal, uvt = e.uvt;
  if (e.nat) {
    const usado = e.usadoAjustado != null ? e.usadoAjustado : ["rentaExenta25", "deducIntereses", "deducMedicina", "deducDependientes", "pvAFC"].reduce((a, k) => a + num(R[k]), 0);
    const tope = Math.min(0.4 * (num(R.ingresosBrutos) - num(R.ingresosNoConstitutivos)), topeArt336UVT(e.anoEst) * uvt);
    const espacio = Math.max(0, tope - usado * (uvt / e.uvtBase));
    if (espacio > 3e6) ops.push({ id: "afc", titulo: "Aportes voluntarios a pensión o cuenta AFC", campo: "Cuánto aportarías antes del 31 de diciembre",
      sugerido: Math.round(Math.min(espacio, 0.3 * num(R.ingresosBrutos)) / 1e6) * 1e6,
      ahorro: (v) => Math.min(num(v), espacio, 0.3 * num(R.ingresosBrutos)) * t,
      porque: `Aún te quedan unos ${mm(espacio)} de espacio en el tope de exentas y deducciones (40% o ${topeArt336UVT(e.anoEst).toLocaleString("es-CO")} UVT). Lo que aportes ahí deja de pagar renta a tu tarifa marginal del ${Math.round(t * 100)}%.`,
      norma: "Arts. 126-1, 126-4 y 336 del Estatuto Tributario", ojo: "La plata tiene reglas de permanencia: si la retiras antes, se devuelve el beneficio." });
    else ops.push({ id: "afc_info", info: true, titulo: "Aportes voluntarios a pensión o AFC: ya usas el tope",
      porque: `En ${e.ano} usaste ${mm(usado)} en exentas y deducciones y el tope de este año es ${mm(tope)}. Aportar más no te bajaría la renta: mira los beneficios que van por fuera del tope.`,
      norma: "Art. 336 del Estatuto Tributario" });
    ops.push({ id: "fe", titulo: "Deducción del 1% de compras con factura electrónica", campo: "Compras del año con factura electrónica a tu nombre",
      ahorro: (v) => Math.min(0.01 * num(v), 240 * uvt) * t,
      porque: `Va por fuera del tope. El 1% de lo que compres con factura electrónica a tu nombre (hasta 240 UVT, ${mm(240 * uvt)}) se resta de la base.`,
      norma: "Art. 336, numeral 5 (Ley 2277 de 2022)", ojo: "Pagadas con tarjeta, transferencia u otro medio electrónico, y que no las hayas restado ya como costo." });
    ops.push({ id: "dep", titulo: "Dependientes adicionales", campo: "Dependientes que no declaraste el año pasado (máx. 4)", entero: true,
      ahorro: (v) => Math.min(4, num(v)) * uvtDependiente(e.anoEst) * uvt * t,
      porque: `Cada dependiente resta ${uvtDependiente(e.anoEst)} UVT (${mm(uvtDependiente(e.anoEst) * uvt)}) por fuera del tope, además del 10% que ya pudiste tomar.`,
      norma: e.anoEst >= AG_DESDE_LEY_2646 ? "Art. 336, numeral 3 (Ley 2646 de 2026)" : "Art. 336, numeral 3 (Ley 2277 de 2022)", ojo: "Hijos menores o estudiando, padres o cónyuge que dependan económicamente de ti, con certificado." });
    ops.push({ id: "arr", titulo: "Costos de los arriendos o rentas de capital", campo: "Costos que no se restaron (predial, administración, intereses, mantenimiento)",
      ahorro: (v) => num(v) * t,
      porque: "Si recibes arriendos, sus costos se restan del ingreso. Suelen quedarse por fuera cuando los paga otra persona o no se guardan los soportes.",
      norma: "Arts. 107 y 338 del Estatuto Tributario", ojo: "Solo los que no estaban ya en la declaración, con factura a tu nombre." });
  } else {
    ops.push({ id: "gastos", titulo: "Gastos e inversiones causados antes del 31 de diciembre", campo: "Gastos necesarios que vas a causar y soportar este año",
      ahorro: (v) => num(v) * TARIFA_SOCIEDADES,
      porque: "Cada peso de gasto necesario del negocio, causado y con factura en el año, baja la renta al 35%.",
      norma: "Art. 107 del Estatuto Tributario", ojo: "Tiene que ser necesario para el negocio: no sirve gastar por gastar." });
    ops.push({ id: "don", titulo: "Donaciones a entidades del régimen especial", campo: "Donación que harías este año",
      ahorro: (v) => Math.min(0.25 * num(v), 0.25 * e.renta),
      porque: "El 25% de lo donado a entidades sin ánimo de lucro calificadas se descuenta directamente del impuesto.",
      norma: "Arts. 257 y 258 del Estatuto Tributario", ojo: "La entidad debe estar en el régimen tributario especial y certificar la donación." });
  }
  if (e.anticipoSiguiente > 0) ops.push({ id: "ant_info", info: true, titulo: `Anticipo de ${e.anoEst + 1}: ${mm(e.anticipoSiguiente)}`,
    porque: `Al declarar, además del saldo, se paga por adelantado el ${Math.round(e.pctA * 100)}% del impuesto del año siguiente. Si tus ingresos de ${e.anoEst + 1} van a bajar (vendes un activo que da renta, te jubilas, termina un contrato), puedes pedir a la DIAN que te lo reduzcan.`,
    norma: "Arts. 807 y 809 del Estatuto Tributario" });
  if (e.gc) ops.push({ id: "go_ok", info: true, irA: "gocasional", titulo: `Venta ya optimizada: ${e.gc.nombre}`,
    porque: `La ganancia ocasional pasó de ${mm(e.gc.resumen?.hoy)} a ${mm(e.gc.resumen?.final)} con las estrategias que marcaste en el solucionador. Ese valor ya está en el estimado.`,
    norma: "Arts. 69, 70, 72, 73 y 311-1 del Estatuto Tributario", link: "Ver o ajustar en el solucionador" });
  else ops.push({ id: "go_info", info: true, irA: "gocasional", titulo: "¿Vas a vender un inmueble o un activo?",
    porque: "La venta paga ganancia ocasional (15%) aparte de la renta. El solucionador te muestra cómo bajarla: reajuste fiscal, avalúo catastral, mejoras, la fecha de la escritura y más.",
    norma: "Arts. 69, 70, 72, 73 y 311-1 del Estatuto Tributario", link: "Abrir el solucionador de ganancia ocasional" });
  return ops;
}
/** Suma lo que ahorran las estrategias marcadas. */
export function ahorroMarcado(ops, estr = {}) {
  return ops.reduce((a, op) => a + (!op.info && estr[op.id]?.on ? op.ahorro(estr[op.id].v) : 0), 0);
}

/**
 * 25-dic-2026 (Santiago, Lagoon: «si metí 650 MM en gastos me dice que ahorro 227 MM… no lo veo reflejado, sigo viendo el
 * cobro full de los impuestos»). Lo que queda al declarar con las estrategias marcadas «Lo voy a hacer». Antes la
 * calculadora restaba el ahorro del total a pagar sin tocar el anticipo, y el Año entrante y el flujo de caja no lo
 * usaban. Aquí se recalcula todo: impuesto − ahorro → saldo → anticipo del año siguiente (Art. 807) → total al declarar.
 */
export function conEstrategias(e, ahorro) {
  if (!e) return null;
  const a = Math.min(Math.max(0, num(ahorro)), num(e.renta));
  if (!a) return { ahorro: 0, renta: e.renta, total: e.total, saldo: e.saldo, anticipoSiguiente: e.anticipoSiguiente, totalAlDeclarar: e.totalAlDeclarar };
  const renta = num(e.renta) - a, total = renta + num(e.go);
  const saldo = total - num(e.ret) - num(e.antPagado);
  const anticipoSiguiente = anticipoArt807(renta, e.impBase, e.ret, e.pctA);
  return { ahorro: a, renta, total, saldo, anticipoSiguiente, totalAlDeclarar: Math.max(0, saldo + anticipoSiguiente) };
}

/**
 * El resultado de la calculadora con las estrategias marcadas ya aplicadas (lo que se muestra, va a la ficha del contador,
 * a las versiones y al Año entrante). Conserva el cálculo sin estrategias en `sinEstrategias` y el ahorro en
 * `ahorroEstrategias`. Si no hay estrategias marcadas devuelve el mismo objeto.
 */
export function aplicarEstrategias(owner, e, estr) {
  if (!e) return e;
  const ahorro = ahorroMarcado(oportunidades(owner, e), estr || {});
  if (!(ahorro > 0)) return e;
  const c = conEstrategias(e, ahorro);
  return { ...e, renta: c.renta, total: c.total, saldo: c.saldo, anticipoSiguiente: c.anticipoSiguiente, totalAlDeclarar: c.totalAlDeclarar,
    rango: [c.total * 0.9, c.total * 1.1], ahorroEstrategias: c.ahorro, sinEstrategias: e };
}

// ─── Impuesto al patrimonio (personas) ────────────────────────────────────
// 28-dic-2026 — La Ley 2646 de 2026 (art. 166) derogó el impuesto al
// patrimonio de personas (Arts. 292-3 a 298-8 ET) desde 2027. El causado el
// 1-ene-2026 sigue siendo exigible; el 1-ene-2027 ya no se causa.
export const ULTIMO_ANO_IMPUESTO_PATRIMONIO = 2026;
/** Impuesto en UVT para una base en UVT, causado el 1 de enero de `ano`. Desde 2027: 0 (derogado). */
export function impuestoPatrimonioUVT(baseUvt, ano) {
  if (Number(ano) > ULTIMO_ANO_IMPUESTO_PATRIMONIO) return 0;
  const b = baseUvt; if (b <= 72000) return 0;
  if (b <= 122000) return (b - 72000) * 0.005;
  if (b <= 239000) return (b - 122000) * 0.01 + 250;
  return (b - 239000) * (ano <= 2026 ? 0.015 : 0.01) + 1420;
}
export function patrimonioInfo(owner, casa = 0, patBDicho = null) {
  const ds = declaracionesOrdenadas(owner).filter((d) => d.renglones.patrimonioLiquido != null && num(d.renglones.patrimonioLiquido) > 0);
  const u = ds.at(-1); if (!u) return null;
  const anoA = Number(u.anoGravable) + 1, anoB = anoA + 1; // 1 de enero del año en curso y del siguiente
  const uvtA = uvtForYear(anoA), uvtB = uvtForYear(anoB) === uvtA ? uvtA * 1.05 : uvtForYear(anoB);
  if (owner?.type === "juridica" || esF110(u)) {
    const pl = num(u.renglones.patrimonioLiquido);
    return { sociedad: true, patrimonio: pl, extraordinario: pl >= UMBRAL_PATRIMONIO_EXTRAORDINARIO_UVT * uvtA };
  }
  const pats = ds.map((d) => num(d.renglones.patrimonioLiquido));
  const crec = pats.length > 1 ? Math.pow(pats.at(-1) / pats[0], 1 / (pats.length - 1)) - 1 : 0;
  const exc = Math.min(num(casa), EXCLUSION_CASA_UVT * uvtA);
  // patBDicho: lo que el usuario dijo que tendrá al cierre del año (bienes − deudas); si no, la tendencia.
  const patA = pats.at(-1), patB = patBDicho != null ? Math.max(0, num(patBDicho)) : patA * (1 + crec);
  const umbral = UMBRAL_PATRIMONIO_UVT * uvtA;
  const impA = impuestoPatrimonioUVT(Math.max(0, patA - exc) / uvtA, anoA) * uvtA;
  const impB = impuestoPatrimonioUVT(Math.max(0, patB - exc) / uvtB, anoB) * uvtB;
  return { sociedad: false, anoA, anoB, patA, patB, crec, exc, umbral, impA, impB, uvtA, dicho: patBDicho != null,
    aplica: anoA <= ULTIMO_ANO_IMPUESTO_PATRIMONIO && patA - exc >= umbral,
    cerca: anoB <= ULTIMO_ANO_IMPUESTO_PATRIMONIO && patA - exc < umbral && patB - exc >= umbral * 0.9,
    derogado: anoB > ULTIMO_ANO_IMPUESTO_PATRIMONIO };
}

// ─── Dividendos: repartir utilidades de una sociedad a una persona ────────
// 28-dic-2026 — Desde el AG 2027 (Ley 2646 de 2026, Art. 242 ET) el dividendo
// de persona natural residente va en cédula aparte: 0 % hasta 300 UVT y 10 %
// sobre el exceso, sin el descuento del Art. 254-1 (derogado). La retención en
// la fuente sobre dividendos de 2027 sigue con la regla anterior hasta que se
// reglamente (por confirmar).
export function impuestoDividendos(basePersona, dividendo, uvt, ag) {
  const v = num(dividendo);
  const extra = Number(ag) >= AG_DESDE_LEY_2646
    ? 0.10 * Math.max(0, v - 300 * uvt)
    : Math.max(0, impuesto241(basePersona + v, uvt) - impuesto241(basePersona, uvt) - 0.19 * Math.max(0, v - 1090 * uvt));
  const retencion = 0.15 * Math.max(0, v - 1090 * uvt);
  const utilidadAntes = v / (1 - TARIFA_SOCIEDADES);
  return { extra, neto: v - extra, retencion, cargaTotal: v ? (utilidadAntes * TARIFA_SOCIEDADES + extra) / utilidadAntes : 0, empresa: utilidadAntes * TARIFA_SOCIEDADES };
}

// ─── Historial ────────────────────────────────────────────────────────────
export function serieHistorial(owner) {
  return declaracionesOrdenadas(owner).slice(-MAX_DECLARACIONES).map((d) => {
    const R = d.renglones, imp = impuestoDeclarado(d), ing = num(R.ingresosBrutos);
    return { ano: Number(d.anoGravable), ing, imp, tasa: ing ? imp / ing : 0, ret: retencionDeclarada(d),
      saldo: saldoDeclarado(d).valor,
      patBruto: R.patrimonioBruto != null ? num(R.patrimonioBruto) : null, deudas: R.deudas != null ? num(R.deudas) : null,
      pat: R.patrimonioLiquido != null ? num(R.patrimonioLiquido) : null };
  });
}
const crecimientoAnual = (a, b, n) => (a > 0 && b > 0 && n > 0 ? Math.pow(b / a, 1 / n) - 1 : null);

/** Indicadores, hallazgos y proyección «hacia dónde va». */
export function analisisHistorial(owner) {
  const s = serieHistorial(owner); if (!s.length) return null;
  const n = s.length, u = s.at(-1), p = s.at(-2) || null, d = ultimaDeclaracion(owner), R = d.renglones;
  const nat = !esF110(d) && owner?.type !== "juridica";
  const cagr = n > 1 ? crecimientoAnual(s[0].ing, u.ing, n - 1) : null;
  const usado = nat ? ["rentaExenta25", "deducIntereses", "deducMedicina", "deducDependientes", "pvAFC"].reduce((a, k) => a + num(R[k]), 0) : 0;
  const tope = nat ? Math.min(0.4 * (num(R.ingresosBrutos) - num(R.ingresosNoConstitutivos)), topeArt336UVT(u.ano) * uvtForYear(u.ano)) : 0;
  const kpis = {
    impuesto: u.imp, impuestoVar: p && p.imp ? (u.imp - p.imp) / p.imp : null,
    tasa: u.tasa, tasaVarPts: p ? (u.tasa - p.tasa) * 100 : null,
    cagr, patrimonio: u.pat, patrimonioVar: p && p.pat ? (u.pat - p.pat) / p.pat : null,
    endeudamiento: u.patBruto ? u.deudas / u.patBruto : null,
    cubierto: u.imp ? Math.min(1, u.ret / u.imp) : null,
    usado, tope, margenFiscal: !nat && num(R.ingresosBrutos) ? num(R.rentaLiquidaGravable) / num(R.ingresosBrutos) : null,
  };
  // Hacia dónde va: si los ingresos siguen la tendencia y nada más cambia
  const gT = Math.max(-0.3, Math.min(0.3, cagr ?? 0.05));
  const e = estimarDesdeDeclaracion(owner, { g: gT });
  const pats = s.map((x) => x.pat).filter((x) => x != null && x > 0);
  const gPat = pats.length > 1 ? crecimientoAnual(pats[0], pats.at(-1), pats.length - 1) : 0;
  const proy = { ano: u.ano + 1, g: gT, ing: u.ing * (1 + gT), imp: e?.renta ?? 0, tasa: e ? e.renta / (u.ing * (1 + gT) || 1) : 0, pat: u.pat != null ? u.pat * (1 + gPat) : null, gPat };

  const hallazgos = [];
  if (p && p.ing && p.imp) {
    const di = (u.ing - p.ing) / p.ing, dt = (u.imp - p.imp) / p.imp;
    hallazgos.push({ nivel: dt > di + 0.02 ? "alerta" : "bien", texto: `El impuesto ${dt >= 0 ? "subió" : "bajó"} ${pct(Math.abs(dt), 0)} mientras los ingresos ${di >= 0 ? "subieron" : "bajaron"} ${pct(Math.abs(di), 0)}${dt > di + 0.02 ? ": el impuesto creció más rápido que lo que entra, típico cuando se sube de escalón en la tabla o se agotan los beneficios." : dt < di - 0.02 ? ": pagaste proporcionalmente menos." : ", en la misma línea."}` });
  }
  if (nat && tope && usado > tope) hallazgos.push({ nivel: "alerta", texto: `Declaraste ${mm(usado)} en exentas y deducciones, pero el tope era ${mm(tope)}: ${mm(usado - tope)} no te restaron nada. En la Calculadora de declaración están los beneficios que van por fuera del tope.` });
  if (kpis.cubierto != null && kpis.cubierto < 0.6) hallazgos.push({ nivel: "alerta", texto: `Solo ${pct(kpis.cubierto, 0)} del impuesto se cubrió con retenciones: al declarar te toca un pago grande. Conviene ir separando plata durante el año.` });
  if (p && p.deudas != null && u.deudas != null && u.deudas < p.deudas) hallazgos.push({ nivel: "bien", texto: `Bajó la deuda de ${mm(p.deudas)} a ${mm(u.deudas)}: el patrimonio líquido creció también por eso.` });
  if (n > 2) hallazgos.push({ nivel: u.tasa > s[0].tasa ? "alerta" : "bien", texto: `En ${n} años la tasa efectiva pasó de ${pct(s[0].tasa)} a ${pct(u.tasa)}${u.tasa > s[0].tasa ? ": cada año se va una porción mayor de lo que entra." : "."}` });
  if (nat && u.pat != null) {
    const um = UMBRAL_PATRIMONIO_UVT * uvtForYear(u.ano + 1);
    if (u.pat >= um) hallazgos.push({ nivel: "alerta", texto: `Tu patrimonio líquido (${mm(u.pat)}) supera el umbral del impuesto al patrimonio (${mm(um)}). Míralo en la Calculadora de declaración.` });
    else if (u.pat >= um * 0.85) hallazgos.push({ nivel: "alerta", texto: `Tu patrimonio líquido (${mm(u.pat)}) se acerca al umbral del impuesto al patrimonio (${mm(um)}).` });
  }
  if (proy.imp > u.imp * 1.1) hallazgos.push({ nivel: "alerta", texto: `Si la tendencia sigue, en ${proy.ano} pagarías ${mm(proy.imp - u.imp)} más que en ${u.ano}. Revisa las oportunidades en la Calculadora de declaración.` });
  if (n < MAX_DECLARACIONES) hallazgos.push({ nivel: "info", texto: `Tienes ${n} de ${MAX_DECLARACIONES} declaraciones. Sube las que faltan para ver mejor la tendencia.` });
  return { serie: s, nat, kpis, proy, hallazgos };
}

// ─── Formato ──────────────────────────────────────────────────────────────
export function mm(v) { return fmtPlataEs(num(v)); }
export const pct = (v, d = 1) => (num(v) * 100).toLocaleString("es-CO", { maximumFractionDigits: d }) + "%";
