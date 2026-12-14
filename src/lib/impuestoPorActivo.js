// ═══════════════════════════════════════════════════════════════════════════
// impuestoPorActivo.js — El impuesto de un titular, contado por activo.
//
// 14-dic-2026 (Santiago: «está Puerto Madero como propiedad o activo, está la renta de esa
// propiedad y están los gastos de ese ingreso o activo»; «cómo poner a hablar las cosas…
// aprovechar las conexiones de la data, no tener que llenar otra vez lo que ya se conectó»).
// Lee lo que ya está conectado: cada ingreso y cada gasto con su activo (activoId). Por
// activo: lo que renta, lo que cuesta (gastos conectados y encendidos) y lo que deja. Aparte,
// los ingresos que no salen de un activo y, en sociedades, los gastos generales deducibles.
// Solo lee: no escribe datos.
// ═══════════════════════════════════════════════════════════════════════════
import { calcularRetencionIngreso } from "./retencionesTax.js";

export const TARIFA_SOCIEDADES = 0.35;
export const TASA_MINIMA = 0.15;

const n = (v) => Number(v) || 0;
const anualDe = (f) => (f?.meses || []).reduce((a, v) => a + n(v), 0);

// Mismos criterios que la calculadora (rentaDesdeDeclaracion.js): deducible para una sociedad.
export const factorDeducible = (code) => {
  const c = String(code || "");
  if (!c || c === "GAS_JUR_NO_DEDUCIBLE" || c === "GAS_NAT_PERSONAL") return 0;
  if (c === "GAS_HON_VEHICULO" || c === "IMP_VEHICULAR_PROFESIONAL") return 0.5;
  if (c.startsWith("GAS_JUR_") || c.startsWith("GAS_INMUEBLE_")) return 1;
  if (c.startsWith("GAS_HON_") && c !== "GAS_HON_REPRESENTACION") return 1;
  return 0;
};

// 14-dic-2026 (revisado con los datos de Lagoon): un ingreso solo queda fuera de la renta si su código fiscal dice
// que no es gravado (dividendos de utilidades que ya pagaron impuesto). Un «Dividendos» gravado suma, como en el
// motor: RAPICREDTI FONDEO (intereses) estaba como «Fondo de Inversión» y salía como dividendo.
const esDividendo = (ref) => /^DIV_/.test(String(ref?.fiscalCode || "")) && /NO_GRAV/.test(String(ref?.fiscalCode || ""));

// Gastos de la sociedad que no son de un activo: solo cuentan solos los que suelen ser de la operación. Los de
// categorías que suelen ser de la familia (vivienda, colegios, servicios del hogar, transporte…) se listan apagados:
// el usuario prende los que de verdad son de la sociedad. Así el impuesto no baja con gastos que la DIAN rechaza.
export const CATS_OPERATIVAS = ["Honorarios", "Impuesto", "Inmueble arrendado", "Bancos", "Contabilidad", "Software", "Publicidad"];

/**
 * @param {object} p
 * @param {Array}  p.filas  filas del simulador ({ kind: ing|gas|deu, nombre, cat, meses[12], ref })
 * @param {Array}  p.inv    activos del usuario
 * @param {object} p.owner  titular { id, name, type }
 * @param {number} p.trm
 * @param {Function} p.dueño (f) → id del titular de la fila
 */
export function impuestoPorActivo({ filas = [], inv = [], owner, trm, dueño, generalesOn = {} }) {
  const esJ = owner?.type === "juridica";
  const nombreActivo = Object.fromEntries((inv || []).filter((a) => a && a.id).map((a) => [a.id, a.n || a.nombre || "Activo"]));
  const tipoActivo = Object.fromEntries((inv || []).filter((a) => a && a.id).map((a) => [a.id, a.tp || a.tipo || ""]));
  const mias = filas.filter((f) => dueño(f) === owner?.id);
  const activos = {};
  const deActivo = (id) => (activos[id] = activos[id] || { id, nombre: nombreActivo[id] || "Activo", tipo: tipoActivo[id] || "", ingresos: [], gastos: [] });
  const sinActivo = [], generales = [];
  mias.forEach((f) => {
    const anual = anualDe(f);
    if (!anual) return;
    const ref = f.ref || {};
    const aid = ref.activoId && nombreActivo[ref.activoId] ? ref.activoId : null;
    if (f.kind === "ing") {
      const noGrava = esJ && esDividendo(ref);
      let ret = 0; if (esJ && !noGrava) { try { ret = n(calcularRetencionIngreso(ref, "juridica", trm).tasa); } catch { ret = 0; } }
      const x = { nombre: f.nombre, cat: f.cat || ref.categoria || "", anual, gravado: !noGrava, retencion: anual * ret, tasaRet: ret };
      if (aid) deActivo(aid).ingresos.push(x); else sinActivo.push(x);
    } else if (f.kind === "gas") {
      if (aid) deActivo(aid).gastos.push({ nombre: f.nombre, anual });
      else if (esJ) { const k = factorDeducible(ref.fiscalCode); const cat = f.cat || ref.cat || ref.categoria || ""; if (k) generales.push({ key: `${cat}::${f.nombre}`, nombre: f.nombre, cat, anual: anual * k, parcial: k < 1, porDefecto: CATS_OPERATIVAS.includes(cat) }); }
    }
  });
  const lista = Object.values(activos).map((a) => {
    const entra = a.ingresos.reduce((t, x) => t + x.anual, 0);
    const entraGravado = a.ingresos.reduce((t, x) => t + (x.gravado ? x.anual : 0), 0);
    const sale = a.gastos.reduce((t, x) => t + x.anual, 0);
    // Un activo sin ingresos gravados no resta sus gastos de otros (no hay de dónde).
    const resta = entraGravado > 0 ? Math.min(sale, entraGravado) : 0;
    return { ...a, entra, entraGravado, sale, resta, neto: entraGravado - resta };
  }).sort((a, b) => b.entra - a.entra);
  const gravSin = sinActivo.reduce((t, x) => t + (x.gravado ? x.anual : 0), 0);
  const gravados = lista.reduce((t, a) => t + a.entraGravado, 0) + gravSin;
  const costosActivos = lista.reduce((t, a) => t + a.resta, 0);
  generales.forEach((g) => { g.on = generalesOn[g.key] != null ? !!generalesOn[g.key] : g.porDefecto; });
  const generalesTot = generales.reduce((t, x) => t + (x.on ? x.anual : 0), 0);
  const retencion = [...lista.flatMap((a) => a.ingresos), ...sinActivo].reduce((t, x) => t + x.retencion, 0);
  return { esJ, activos: lista, sinActivo, generales, generalesTot, gravados, costosActivos, retencion };
}

/**
 * Estimado de renta de una sociedad a partir de lo anterior y de las palancas del escenario.
 * palancas: { extra, dep, sal (al mes), desde (mes 1-12), contador }
 */
export const FACTOR_CARGA_SALARIO = 1.52; // salario + prestaciones y aportes del empleador (aprox.)
export function estimadoSociedad(d, p = {}) {
  const salDed = n(p.sal) * Math.max(0, 13 - (n(p.desde) || 1)) * FACTOR_CARGA_SALARIO;
  const palancas = n(p.extra) + n(p.dep) + salDed;
  const baseSin = Math.max(0, d.gravados - d.costosActivos - d.generalesTot);
  const base = Math.max(0, baseSin - palancas);
  const calc = base * TARIFA_SOCIEDADES;
  const sinPalancas = baseSin * TARIFA_SOCIEDADES;
  const impuesto = n(p.contador) > 0 ? n(p.contador) : calc;
  return { salDed, palancas, baseSin, base, calc, sinPalancas, impuesto, deContador: n(p.contador) > 0,
    ahorro: (v) => Math.min(n(v), baseSin) * TARIFA_SOCIEDADES, minimo: base * TASA_MINIMA, alDeclarar: Math.max(0, impuesto - d.retencion) };
}
