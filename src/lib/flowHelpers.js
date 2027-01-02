import { esUS } from "./region.js";
import { costoNomina, nominaActiva } from "./nomina.js";
// ═══════════════════════════════════════════════════════════════════════════
// flowHelpers.js — Motor de flujo de caja con frecuencia y estado por año
//
// PROBLEMA que resuelve:
//   Santiago (family office) señaló que asumir todos los ingresos/gastos
//   como flujo mensual constante desalinea el cash flow real. Ejemplos:
//     • Impuesto carro anual pagado en junio → 11 meses no pesa nada
//     • Seguro salud mamá pagado por año en abril → resto del año sin costo
//     • Dividendos trimestrales de empresa → 4 picos por año
//     • Matrícula colegio en enero → un pico anual
//
// NUEVO MODELO MENTAL:
//   Cada item (ingreso/gasto/deuda) tiene:
//     - frecuencia: "mensual" | "trimestral" | "semestral" | "anual" | "unico"
//     - mesPago: 1-12 (mes de pago, si no es mensual)
//     - pagos: {2026: true, 2027: false} (por año fiscal)
//
//   Motor calcula 2 versiones del cash flow:
//     - montoPromedioMensual(item): pago anual dividido en 12 meses
//     - montoDelMes(item, año, mes): lo que realmente pesa este mes,
//                                    excluyendo lo ya marcado como pagado
//
// RETROCOMPAT:
//   Items existentes sin `frecuencia` → asume "mensual" (comportamiento
//   idéntico al actual). Nada se rompe hasta que el usuario edite el item.
//
// El campo `mensual` (ingresos) / `m` (gastos) mantiene su nombre por
// retrocompat, pero su SEMÁNTICA cambia según la frecuencia:
//   - Si frecuencia === "mensual" → es el monto mensual (como siempre)
//   - Si frecuencia === "anual"   → es el pago anual completo
//   - Si frecuencia === "trimestral" → es el pago trimestral (uno de 4)
//   - Si frecuencia === "semestral" → es el pago semestral (uno de 2)
//   - Si frecuencia === "unico"   → es el pago único
// El motor hace la conversión al promedio mensual internamente.
// ═══════════════════════════════════════════════════════════════════════════

// ── Constantes ───────────────────────────────────────────────────────────
// 25-jul-2026 (Santiago: "eso de trimestral y semestral quítelo, eso confunde,
// además con las otras opciones uno puede moverse bien"). Verificado en la
// base: CERO usuarios usaban trimestral, semestral o pago único.
// `oculta: true` las saca de los selectores pero MANTIENE el cálculo: si algún
// registro viejo las trae, sigue computando bien. Borrarlas del todo habría
// hecho que esos ítems cayeran al default "mensual" y multiplicaran su valor.
export const FRECUENCIAS = [
  { v: "mensual",    l: "Mensual",    emoji: "", n: 12 },
  { v: "variable",   l: "Variable",   emoji: "", n: 12 },
  { v: "anual",      l: "Anual",      emoji: "", n: 1 },
  { v: "trimestral", l: "Trimestral", emoji: "", n: 4,  oculta: true },
  { v: "semestral",  l: "Semestral",  emoji: "", n: 2,  oculta: true },
  { v: "unico",      l: "Pago único", emoji: "", n: 1,  oculta: true },
];

// Las que se ofrecen al usuario en los selectores.
export const FRECUENCIAS_VISIBLES = FRECUENCIAS.filter(f => !f.oculta);

export const MESES = [
  { v: 1,  l: "Enero" },     { v: 2,  l: "Febrero" },  { v: 3,  l: "Marzo" },
  { v: 4,  l: "Abril" },     { v: 5,  l: "Mayo" },     { v: 6,  l: "Junio" },
  { v: 7,  l: "Julio" },     { v: 8,  l: "Agosto" },   { v: 9,  l: "Septiembre" },
  { v: 10, l: "Octubre" },   { v: 11, l: "Noviembre" },{ v: 12, l: "Diciembre" },
];

// ── Helpers básicos ──────────────────────────────────────────────────────

// Extrae el monto base del item, sin importar si es ingreso (mensual) o
// gasto (m) — soporta ambas keys.
// 27-sep-2026 (Santiago, sobre el modo "capital × tasa" de Ingresos y Gastos):
// "el monto deja de ser una foto y pasa a derivarse del capital vigente".
//
// Antes, ese modo era solo una calculadora de formulario: multiplicaba una vez,
// escribía el resultado en `m`/`mensual` y ahí quedaba. Si el capital cambiaba,
// el monto seguía congelado hasta que alguien reabriera el formulario. Mismo
// patrón del campo residual que ya nos costó caro en los gastos variables: un
// número que parece vivo y no lo es.
//
// Ahora la derivación vive acá, que es el único punto por donde pasan
// montoDelMes y montoPromedioMensual, así que todo el motor la hereda.
//
// DOS GUARDAS, y las dos importan:
//
// 1. Solo frecuencia "mensual". La fórmula produce un valor POR MES. Para las
//    demás frecuencias `getMonto` significa "monto por período" (el pago anual,
//    el semestral), así que devolver un mensual ahí lo multiplicaría por el
//    factor de frecuencia y saldría disparado. El formulario solo produce esta
//    combinación, pero un dato viejo o importado podría traer otra.
//
// 2. Solo moneda local. Los llamadores convierten USD ANTES de llamar al motor,
//    sobrescribiendo `mensual` con el valor ya pasado a COP:
//       montoDelMes({ ...ing, mensual: ing.mensual * trm }, año, mes)
//    El spread conserva capital y tasa, así que derivar a ciegas ignoraría esa
//    conversión y devolvería dólares donde se esperan pesos. Para USD se respeta
//    el valor que el llamador ya calculó.
//
// Si falta capital o tasa, cae al valor guardado. Nunca devuelve 0 por derivar.
export const getMonto = (item) => {
  const guardado = Number(item?.mensual ?? item?.m ?? 0) || 0;
  if (item?.montoModo !== "tasa") return guardado;
  if ((item?.frecuencia || "mensual") !== "mensual") return guardado;
  if (item?.moneda === "USD") return guardado;
  const capital = Number(item?.capital) || 0;
  const tasa = Number(item?.tasa) || 0;
  if (capital <= 0 || tasa <= 0) return guardado;
  const bruto = capital * tasa / 100;
  return Math.round(item?.tasaModo === "anual" ? bruto / 12 : bruto);
};

// Obtiene la frecuencia con default "mensual" (retrocompat con items viejos)
export const getFrecuencia = (item) => (nominaActiva(item?.nomina) ? "variable" : item?.frecuencia || "mensual");

// Obtiene el mes de pago con default enero
export const getMesPago = (item) => Number(item?.mesPago) || 1;

// Factor de conversión: cuántos pagos hay por año según la frecuencia.
// Uso: si el user ingresa el TOTAL ANUAL, dividimos por este factor para
// obtener el "monto por período" que espera el modelo interno.
// Ej: frecuencia="semestral" → factor=2 → total anual / 2 = monto por semestre
export const factorDeFrecuencia = (frecuencia) => {
  const f = FRECUENCIAS.find(x => x.v === frecuencia);
  return f?.n || 12;
};

// Rango de vigencia del item (Fase 4 flujo anual 18-jul-2026).
// Solo aplica a frecuencia MENSUAL. Un ingreso o gasto puede estar activo
// solo entre `desdeMes` y `hastaMes` (ej: Rapicredit paga de julio a
// diciembre → desdeMes=7, hastaMes=12). Default: enero-diciembre (todo el año).
export const getRangoMeses = (item) => ({
  desde: Number(item?.desdeMes) || 1,
  hasta: Number(item?.hastaMes) || 12,
});

// Rango REAL en el que un concepto tuvo vida, que no siempre es el declarado.
//
// 27-sep-2026 (Santiago: "rendimiento empieza en sept y me sale aquí en mayo",
// y en el mismo panel "RENTA PUERTO MADERO+DOME HASTA SEPT" apareciendo en
// septiembre como si faltara plata).
//
// En un item VARIABLE la vigencia declarada suele quedar en enero–diciembre
// aunque los montos cargados cubran solo unos meses: el usuario llena la tabla
// mensual y no toca el rango. getRangoMeses devuelve ese enero–diciembre, así
// que cualquier análisis que pregunte "¿este concepto existía en mayo?" recibe
// un sí falso, y un ingreso que todavía no empezaba se reporta como un faltante
// de mayo. Es el mismo error conceptual del caso Frank, que ya habíamos
// corregido para los mensuales y volvió a aparecer por esta puerta.
//
// Acá el rango se acota al primer y último mes con monto cargado. Un mes en
// CERO dentro de ese tramo sigue siendo un cero real y se conserva: un gasto
// variable que no cae en mayo pero sí en marzo y en junio sí ahorró plata en
// mayo. Lo que se descarta son los meses de antes de empezar y de después de
// terminar, que no movieron nada porque el concepto no existía.
//
// 2-ene-2027: `año` es el año que se está mirando. Sin él, el año en curso (como siempre). «Resultado» lo pasa: el detalle
// de un mes de 2026 visto en 2027 preguntaba por la vigencia de 2027 y decía de 2026 cosas que no pasaron.
export const rangoEfectivo = (item, año) => {
  const a = añoDeCuenta(año);
  // 1-ene-2027: si tiene fecha de fin este año (finAnio/finMes), el tramo termina ahí.
  const fin = ultimoMesPorFin(item, a), d0 = getRangoMeses(item);
  const declarado = fin < 12 ? { desde: d0.desde, hasta: Math.min(d0.hasta, fin) } : d0;
  if (getFrecuencia(item) !== "variable") return declarado;
  const montos = getMontosMensuales(item, a);
  let primero = null, ultimo = null;
  montos.forEach((v, idx) => {
    if ((Number(v) || 0) === 0) return;
    const mes = idx + 1;
    if (primero === null) primero = mes;
    ultimo = mes;
  });
  if (primero === null) return { desde: 1, hasta: 0 };  // nunca tuvo monto
  return {
    desde: Math.max(declarado.desde, primero),
    hasta: Math.min(declarado.hasta, ultimo),
  };
};

// Cuenta cuántos meses del año este item está activo (util para promedio).
export const mesesActivosDelAño = (item, año) => {
  const freq = getFrecuencia(item);
  if (freq !== "mensual") return null; // solo aplica a mensuales
  const { desde, hasta } = getRangoMeses(item);
  // 1-ene-2027: si tiene fecha de fin este año, los meses después del fin no cuentan.
  return Math.max(0, Math.min(hasta, ultimoMesPorFin(item, añoDeCuenta(año))) - desde + 1);
};

// Obtiene el array de 12 montos mensuales para frecuencia "variable".
// Cada posición es el monto del mes correspondiente (índice 0 = enero, 11 = diciembre).
// Ej: [15M, 15M, 8M, 8M, 40M, 15M, 15M, 40M, 8M, 8M, 15M, 15M] → variable
// Retrocompat: si no existe, retorna array de 12 ceros.
// 29-dic-2026: un gasto de nómina (item.nomina, lib/nomina.js) calcula sus 12 montos
// con el salario mínimo y el auxilio del año: salario + aportes cada mes, primas en
// junio y diciembre y la liquidación que escribió el usuario en su mes.
export const getMontosMensuales = (item, año) => {
  if (nominaActiva(item?.nomina)) return costoNomina(item.nomina, año ?? getMesActual().año).montos;
  if (Array.isArray(item?.montosMensuales) && item.montosMensuales.length === 12) {
    return item.montosMensuales.map(v => Number(v) || 0);
  }
  return new Array(12).fill(0);
};

// Devuelve el promedio de los meses con valor > 0 (los "reales" cargados).
// Uso: proyectar el valor esperado para meses futuros sin cargar.
// Ej: [15M, 15M, 8M, 0, 0, 0, ...] → promedio de reales = (15+15+8)/3 = 12.67M
export const promedioMesesReales = (montosMensuales) => {
  const reales = montosMensuales.filter(m => m > 0);
  if (reales.length === 0) return 0;
  return reales.reduce((s, m) => s + m, 0) / reales.length;
};

// Determina si un mes es FUTURO respecto al mes actual del sistema.
// Solo aplica cuando estamos analizando el año corriente. Para años pasados
// (ej: 2025) todos los meses son pasados. Para años futuros (ej: 2027) todos
// los meses son futuros.
export const esMesFuturo = (año, mes) => {
  const { año: añoActual, mes: mesActual } = getMesActual();
  if (año > añoActual) return true;
  if (año < añoActual) return false;
  return mes > mesActual;
};

// Genera un label visual + color para mostrar la vigencia/frecuencia en la
// tabla de items. Devuelve null si es el caso default (mensual todo el año).
// Uso: en Ingresos/Gastos tabla, mostrar chip junto al nombre del item.
const MESES_LARGOS = ["", "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/**
 * 1-ene-2027 (Santiago, con captura de Ingresos: «puse que [un ingreso] deja de recibirse a partir de [un mes], pero no dice
 * nada en el ítem… en cambio [otro] sí muestra de qué mes a qué mes… en unos sí, en otros no»). «Hasta cuándo va» se
 * guarda de dos maneras: de qué mes a qué mes dentro del año (desdeMes/hastaMes) o con fecha de fin, mes y año
 * (finAnio/finMes, «¿tiene fecha de fin?»). El renglón solo decía la primera. Esto es la segunda, en palabras.
 * @returns {{ texto: string, estado: "termino" | "esteAño" | "despues" } | null} null si no tiene fecha de fin
 */
export function textoFechaFin(item, año = getMesActual().año) {
  const f = finDe(item);
  if (!f) return null;
  const estado = f.anio < año ? "termino" : f.anio === año ? "esteAño" : "despues";
  if (f.causa === "fin") return { texto: `${estado === "termino" ? "terminó" : "termina"} en ${MESES_LARGOS[f.mes]} de ${f.anio}`, estado, causa: "fin" };
  // La venta planeada de su activo, con el nombre del activo para que se sepa qué es lo que se vende. Sin tiempo verbal
  // («venta de… en agosto»): vale antes y después de esa fecha, y no afirma que ya pasó algo que la persona no ha dicho.
  const v = f.venta, vAnio = Math.round(Number(v.anio)), vMes = Math.min(12, Math.max(1, Math.round(Number(v.mes)) || 1));
  const nombre = String(v.activo || "su activo"), corto = nombre.length > 28 ? nombre.slice(0, 27).trimEnd() + "…" : nombre;
  const cuando = v.sinMes ? `${vAnio}, sin mes` : `${MESES_LARGOS[vMes]} de ${vAnio}`;
  // 1-ene-2027: una deuda que la persona decide pagar con el capital de sus ventas (lib/lecturaDelAnio.js, `conCapital`).
  const texto = v.conCapital ? `se paga con tu capital en ${cuando}`
    : v.paga ? `se paga ${v.tipo === "vence" ? "con el vencimiento de" : "con la venta de"} ${corto} en ${cuando}`
    : `${v.tipo === "vence" ? "vencimiento" : "venta"} de ${corto} en ${cuando}`;
  return { texto, estado, causa: "venta", ventaAnio: vAnio, sinMes: !!v.sinMes, ...(v.conCapital ? { conCapital: true } : {}) };
}

export function labelVigenciaBadge(item) {
  const hoy = getMesActual();
  // 6-dic-2026: lo que empieza en un año futuro lo dice primero (hoy no cuenta).
  const dA = Number(item && item.desdeAnio) || 0;
  if (dA > hoy.año) return { emoji: "", label: `Empieza en ${dA}`, sub: "hoy no cuenta", color: "#f59e0b" };
  // 1-ene-2027: la fecha de fin también se dice. `soloFin`: el periodo de este año es el de siempre (enero a diciembre) y lo
  // único que hay que decir es cuándo termina; las listas no le agregan el total del año.
  const fin = textoFechaFin(item, hoy.año);
  const Fin = fin ? fin.texto.charAt(0).toUpperCase() + fin.texto.slice(1) : "";
  // Terminó antes de este año: ya no cuenta. Si es por una venta de enero de este año, «este año no cuenta».
  if (fin && fin.estado === "termino") return { emoji: "", label: Fin, sub: fin.causa === "venta" && fin.ventaAnio === hoy.año ? "este año no cuenta" : "ya no cuenta", color: "#94a3b8" };
  const ultimo = ultimoMesPorFin(item, hoy.año);
  const conFin = (b) => (fin ? { ...b, sub: [b.sub, fin.texto].filter(Boolean).join(" · ") } : b);
  const freq = getFrecuencia(item);
  const MESES_CORTOS = ["", "Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

  if (freq === "variable") {
    const rango = getRangoMeses(item), desde = rango.desde, hasta = Math.min(rango.hasta, ultimo);
    const vigenciaLimitada = desde !== 1 || hasta !== 12;
    const montos = getMontosMensuales(item);
    // Meses reales EN vigencia
    const reales = montos.filter((m, idx) => {
      const mes = idx + 1;
      return mes >= desde && mes <= hasta && m > 0;
    }).length;
    const { año: añoActual } = getMesActual();
    const proyectados = montos.reduce((c, valor, idx) => {
      const mes = idx + 1;
      if (mes < desde || mes > hasta) return c;
      if (valor === 0 && esMesFuturo(añoActual, mes)) return c + 1;
      return c;
    }, 0);
    // Si tiene vigencia limitada, mostrar rango en el label
    if (vigenciaLimitada && hasta >= desde) {
      return conFin({
        emoji: "",
        label: `Var. ${MESES_CORTOS[desde]}–${MESES_CORTOS[hasta]}`,
        sub: proyectados > 0
          ? `${reales} real · ${proyectados} proy.`
          : `${reales} ${reales === 1 ? "mes" : "meses"}`,
        color: "#94a3b8",
      });
    }
    return conFin({
      emoji: "",
      label: "Variable",
      sub: proyectados > 0
        ? `${reales} real · ${proyectados} proy.`
        : `${reales} ${reales === 1 ? "mes" : "meses"}`,
      color: "#94a3b8",
    });
  }

  if (freq === "mensual") {
    const rango = getRangoMeses(item), desde = rango.desde, hasta = Math.min(rango.hasta, ultimo);
    // Mensual todo el año: no mostrar chip (es el caso default), salvo que tenga fecha de fin: se dice cuándo termina.
    if (desde === 1 && hasta === 12) return fin ? { emoji: "", label: Fin, sub: null, color: "#94a3b8", soloFin: true } : null;
    // Termina antes del mes en que empezaba a contar este año: este año no cuenta.
    if (hasta < desde) return { emoji: "", label: fin ? Fin : `${MESES_CORTOS[desde]}–${MESES_CORTOS[rango.hasta]}`, sub: "este año no cuenta", color: "#94a3b8" };
    // Mensual con vigencia limitada, o que termina este año: de qué mes a qué mes, y si termina, cuándo.
    const nMeses = hasta - desde + 1;
    return {
      emoji: "",
      label: `${MESES_CORTOS[desde]}–${MESES_CORTOS[hasta]}`,
      sub: fin ? fin.texto : `${nMeses} ${nMeses === 1 ? "mes" : "meses"}`,
      color: "#3b82f6",
    };
  }

  const mesPago = getMesPago(item);
  // mesSupuesto: el mes (dic) solo existe para el cálculo; la UI no lo afirma.
  const mesNombre = item?.mesSupuesto ? null : (MESES_CORTOS[mesPago] || "Ene");

  if (freq === "anual") {
    return conFin({ emoji: "", label: "Anual", sub: mesNombre, color: "#3b82f6" });
  }
  if (freq === "unico") {
    return conFin({ emoji: "", label: "Único", sub: mesNombre, color: "#f59e0b" });
  }
  if (freq === "semestral") {
    return conFin({ emoji: "", label: "Semestral", sub: mesNombre ? `desde ${mesNombre}` : null, color: "#94a3b8" });
  }
  if (freq === "trimestral") {
    return conFin({ emoji: "", label: "Trimestral", sub: mesNombre ? `desde ${mesNombre}` : null, color: "#94a3b8" });
  }
  return null;
}

// Calcula el total anual del item (monto por período × frecuencia N).
// Para mensual con vigencia: monto × meses activos.
// Para variable: suma directa de los 12 meses.
// Ej: Rapicredit $6.5M mensual jul-dic → devuelve $39M
// Ej: seguro semestral $2.2M → devuelve $4.4M
// Ej: variable [15M×2, 8M×2, 40M×2, ...] → suma total
//
// UX FIX (18-jul-2026 noche, Santiago): si un item NO mensual está pagado
// en el año actual, retorna 0 — enfoque prospectivo, no aparece más en el año.
/**
 * 6-dic-2026 (Santiago: "¿dónde se crean los gastos futuros? la universidad de mis hijos… no está fácil de entender").
 * Un ingreso, gasto o deuda puede empezar en un año futuro (`desdeAnio`) y terminar en otro (`hastaAnio`), años calendario.
 * Fuera de esos años no cuenta: ni en el mes, ni en el total del año, ni en el promedio. Mi futuro a 10 años lo pone en su año.
 */
export function fueraDeAnios(item, año) {
  const d = Number(item && item.desdeAnio) || 0, h = Number(item && item.hastaAnio) || 0;
  return (d > 0 && año < d) || (h > 0 && año > h) || ultimoMesPorFin(item, año) === 0;
}
/**
 * 1-ene-2027 (Santiago: «si en Mi dinero yo dije que algo deja de rentar en una fecha específica, usted no tiene por qué
 * moverla»). La fecha de fin de un ingreso o un gasto (`finAnio`/`finMes`, «¿tiene fecha de fin?») vale también en el año en
 * curso: antes solo la leían las proyecciones, y en «Este año» algo que terminaba en octubre seguía contando hasta diciembre
 * (y al año siguiente volvía a contar completo). Y lo mismo la venta planeada de su activo (ver finDe).
 * Cuenta solo para los renglones de la lectura del año (lib/lecturaDelAnio.js): los escenarios siguen leyendo el renglón
 * entero, como siempre.
 * Devuelve el último mes de `año` en que el item cuenta: 12 si no termina ese año, 0 si terminó antes, o su mes de fin.
 */
export function ultimoMesPorFin(item, año) {
  const f = finDe(item);
  if (!f) return 12;
  if (año > f.anio) return 0;
  if (año < f.anio) return 12;
  return f.mes;
}
// La fecha de fin escrita en el renglón («¿tiene fecha de fin?») cuenta solo en la lectura del año en curso: la marca
// `_delAnio` la pone lib/lecturaDelAnio.js al leer, nunca se guarda. Sin ella el renglón va completo, como siempre: los
// escenarios («Año entrante», «Próximos 10 años») arman su base con el renglón entero y deciden ellos cuándo se acaba.
const finEscrito = (item) => {
  if (!item || !item._delAnio) return null;
  const fa = Math.round(Number(item && item.finAnio)) || 0;
  if (!(fa > 0)) return null;
  const fm = Math.round(Number(item.finMes));
  return { anio: fa, mes: fm >= 1 && fm <= 12 ? fm : 12 };
};
/**
 * 1-ene-2027 (Santiago: «si [un activo] puse que se venda en agosto, ¿por qué no se ve que pare de generar ingreso en
 * agosto?… esto aquí es más a lo que viene»). La venta (o el vencimiento) que la persona escribió en Patrimonio termina lo que
 * está conectado a ese activo: su renta, sus gastos y la cuota de la deuda que esa venta paga. No se guarda en cada renglón:
 * lib/lecturaDelAnio.js lo anota solo al leer (`_seVende`: { activo, tipo, anio, mes, sinMes, paga }) para las pantallas del
 * año en curso. Los escenarios («Año entrante», «Próximos 10 años») reciben los datos sin esa marca: ahí la venta la decide
 * el escenario, que puede cambiarla o quitarla.
 * El último mes que cuenta es el anterior a la venta (lo mismo que hace «Año entrante»: desde el mes de la venta no cuenta).
 */
const finPorVentaPlaneada = (item) => {
  const v = item && item._seVende, a = Math.round(Number(v && v.anio)) || 0;
  if (!(a > 0)) return null;
  const m = Math.min(12, Math.max(1, Math.round(Number(v.mes)) || 1));
  return m > 1 ? { anio: a, mes: m - 1 } : { anio: a - 1, mes: 12 };
};
/**
 * Lo que termina un renglón, lo que llegue primero: su fecha de fin escrita o la venta planeada de su activo.
 * @returns {{ anio: number, mes: number, causa: "fin" | "venta", venta?: object } | null} `mes`: el último mes que cuenta
 */
export function finDe(item) {
  const a = finEscrito(item), b = finPorVentaPlaneada(item);
  if (!a && !b) return null;
  if (a && (!b || a.anio < b.anio || (a.anio === b.anio && a.mes <= b.mes))) return { ...a, causa: "fin" };
  return { ...b, causa: "venta", venta: item._seVende };
}
export const empiezaDespues = (item, año = getMesActual().año) => (Number(item && item.desdeAnio) || 0) > año;

export function totalAnualItem(item, año) {
  const freq = getFrecuencia(item);
  const añoActual = añoDeCuenta(año); // 2-ene-2027: el año que se pide; sin él, el año en curso
  if (fueraDeAnios(item, añoActual)) return 0;
  // 1-ene-2027: si termina este año, el total es la suma de sus meses hasta el fin (lo mismo que muestra el mes a mes).
  const fin = ultimoMesPorFin(item, añoActual);
  if (fin < 12) { let t = 0; for (let m = 1; m <= fin; m++) t += montoDelMesBase(item, añoActual, m); return t; }
  // SEMÁNTICA PAGADO v2 (20-jul-2026): el total ANUAL incluye lo pagado —
  // es plata que salió/entró este año (contable). Solo el promedio
  // PROSPECTIVO (montoPromedioMensual) excluye pagados.
  if (freq === "variable") {
    // 25-jul-2026: suma SOLO lo cargado dentro de la vigencia. Antes sumaba
    // además una proyección en los meses futuros vacíos, igual que montoDelMes.
    // Si se quitaba allá y no acá, el total anual dejaba de cuadrar con la suma
    // de los meses — dos cifras distintas para lo mismo.
    const montos = getMontosMensuales(item, añoActual);
    const { desde, hasta } = getRangoMeses(item);
    return montos.reduce((s, valor, idx) => {
      const mes = idx + 1;
      if (mes < desde || mes > hasta) return s;
      return s + (valor || 0);
    }, 0);
  }
  // 27-sep-2026 — via getMonto, para heredar la derivación capital × tasa.
  const monto = getMonto(item);
  if (monto === 0) return 0;
  if (freq === "mensual") {
    const activos = mesesActivosDelAño(item, añoActual);
    return monto * activos;
  }
  return monto * (FRECUENCIAS.find(f => f.v === freq)?.n || 1);
}

// Verifica si un item está marcado como pagado para un año dado
export const estaPagadoEnAño = (item, año) => {
  if (!item?.pagos) return false;
  return !!item.pagos[año];
};

// ── Motor principal ─────────────────────────────────────────────────────

/**
 * Devuelve el monto promedio mensualizado del item.
 * Ej: impuesto anual $12M → devuelve $1M (12M/12 meses)
 * Ej: dividendo trimestral $3M → devuelve $1M (3M × 4 trimestres / 12 meses)
 * Ej: mensual $47M activo solo 6 meses → devuelve $23.5M (47M × 6 / 12)
 * Ej: variable [15,15,8,8,40,15,15,40,8,8,15,15] → suma/12 = ~$15.67M
 *
 * UX FIX (18-jul-2026 noche, Santiago): si un item NO mensual ya está marcado
 * como pagado/recibido en el año actual, retorna 0 — no debería seguir
 * apareciendo como "gasto/ingreso recurrente" en el simulador prospectivo.
 * Los mensuales siempre pesan (son recurrentes cada mes por naturaleza).
 */
export function montoPromedioMensual(item, año) {
  const a = añoDeCuenta(año); // 2-ene-2027: el año que se pide; sin él, el año en curso
  if (fueraDeAnios(item, a)) return 0;
  if (ultimoMesPorFin(item, a) < 12) return totalAnualItem(item, a) / 12; // 1-ene-2027: termina este año
  const freq = getFrecuencia(item);
  // 14-nov-2026 (Santiago: "el hecho de que un gasto haya salido no quiere decir que no se vea").
  // Antes, un gasto no mensual marcado como pagado devolvía 0: un seguro anual pagado salía del
  // promedio, del simulador y del nivel de libertad aunque se repite cada año. El pago ya está en
  // su mes (montoDelMes); el promedio mensual es el costo real del gasto, pagado o no.
  // Variable: suma del total anual / 12 (o meses activos si vigencia limitada)
  if (freq === "variable") {
    // Reutilizamos totalAnualItem que ya considera vigencia
    return totalAnualItem(item, a) / 12;
  }
  const monto = getMonto(item);
  if (monto === 0) return 0;
  // Para mensuales con rango limitado, el promedio se ajusta por meses activos
  if (freq === "mensual") {
    const activos = mesesActivosDelAño(item, a);
    return (monto * activos) / 12;
  }
  const factor = FRECUENCIAS.find(f => f.v === freq)?.n || 12;
  return (monto * factor) / 12;
}

/**
 * Devuelve el monto que pesa en un mes específico, considerando frecuencia,
 * mes de pago, rango de vigencia y estado (pagado/pendiente).
 */
/**
 * 14-nov-2026 — Pago por adelantado (Santiago: "a veces uno paga cosas de forma
 * anticipada, un seguro, una membresía; poder poner pagado el total, por tanto
 * no sigue apareciendo el resto del año"). item.prepago = { año, mes, hastaMes, monto }:
 * en `mes` sale `monto` (lo que se pagó, en la moneda del gasto) y de mes+1 a
 * hastaMes no sale nada. Solo cambia la caja de ese año; el promedio y el nivel
 * de libertad no cambian, porque el gasto sigue existiendo.
 */
export function prepagoDelAño(item, año) {
  const p = item?.prepago;
  if (!p || Number(p.año) !== Number(año)) return null;
  const mes = Math.min(12, Math.max(1, Number(p.mes) || 1));
  const hastaMes = Math.min(12, Math.max(mes, Number(p.hastaMes) || 12));
  // 14-nov-2026 (Santiago: "cada mes pago 3 MM y este mes pagué 25 MM, incluida
  // la cuota o no"). incluyeMes: el pago extraordinario ya trae la cuota de ese
  // mes (sale solo el pago) o la cuota se pagó aparte (sale cuota + pago).
  return { mes, hastaMes, monto: Math.max(0, Number(p.monto) || 0), incluyeMes: p.incluyeMes !== false };
}

export function montoDelMes(item, año, mes) {
  if (fueraDeAnios(item, año)) return 0;
  if (mes > ultimoMesPorFin(item, año)) return 0; // 1-ene-2027: después de su fecha de fin no cuenta, con cualquier frecuencia
  const pp = prepagoDelAño(item, año);
  if (pp && mes === pp.mes) return pp.incluyeMes ? pp.monto : montoDelMesBase(item, año, mes) + pp.monto;
  if (pp && mes > pp.mes && mes <= pp.hastaMes) return 0; // meses que ese pago dejó cubiertos
  return montoDelMesBase(item, año, mes);
}

function montoDelMesBase(item, año, mes) {
  const freq = getFrecuencia(item);

  // Variable: vale EXACTAMENTE lo cargado en ese mes. Fuera de la vigencia
  // [desdeMes, hastaMes], nada.
  //
  // 25-jul-2026 — se ELIMINA la proyección de meses futuros vacíos.
  // Antes, un mes futuro sin monto devolvía el promedio de los meses
  // cargados: si alguien registraba $5M en febrero y $5M en agosto, el motor
  // inventaba $5M en sep, oct, nov y dic. Problemas:
  //   · escribía plata que el usuario nunca cargó, sin avisar ni marcarla
  //   · inflaba el flujo de caja FUTURO — el error va hacia el lado peligroso
  //   · contradecía la regla del producto: ningún valor sin respaldo en el dato
  // Quien quiera proyectar comisiones variables puede cargar el estimado en
  // esos meses: ahí el número es suyo, consciente y editable. La app avisa
  // cuántos meses quedaron vacíos (ver mesesVaciosFuturos).
  if (freq === "variable") {
    const { desde, hasta } = getRangoMeses(item);
    if (mes < desde || mes > hasta) return 0;
    const montos = getMontosMensuales(item, año);
    return montos[mes - 1] || 0;
  }

  const monto = getMonto(item);
  if (monto === 0) return 0;

  // SEMÁNTICA PAGADO v2 (20-jul-2026, Santiago): "pagué el plan en junio →
  // en junio debe VERSE el gasto con su valor; es bueno ver el valor".
  // El flag pagado ya NO borra el item de su mes natural — la realidad
  // mensual (montoDelMes) muestra el pago donde ocurrió. Lo prospectivo
  // (montoPromedioMensual, el hero del simulador) sí lo excluye.

  const mesPago = getMesPago(item);
  switch (freq) {
    case "mensual": {
      // Fase 4 flujo anual: respetar rango de vigencia [desdeMes, hastaMes]
      const { desde, hasta } = getRangoMeses(item);
      if (mes < desde || mes > hasta) return 0;
      return monto;
    }
    case "anual":
    case "unico":
      // Solo pesa en el mes de pago
      return mes === mesPago ? monto : 0;
    case "semestral": {
      // Pesa en el mesPago y 6 meses después (con wrap)
      const otro = ((mesPago - 1 + 6) % 12) + 1;
      return (mes === mesPago || mes === otro) ? monto : 0;
    }
    case "trimestral": {
      // Pesa en el mesPago y cada 3 meses (4 veces al año, con wrap)
      const m2 = ((mesPago - 1 + 3) % 12) + 1;
      const m3 = ((mesPago - 1 + 6) % 12) + 1;
      const m4 = ((mesPago - 1 + 9) % 12) + 1;
      return [mesPago, m2, m3, m4].includes(mes) ? monto : 0;
    }
    default:
      return monto;
  }
}

/**
 * Obtiene el mes actual (1-12) y el año actual.
 * Wrapper util para consistencia.
 */
// 31-dic-2026: los escenarios de Próximos 10 años se leen con su año base (lib/futuro10.js → conHoyDeEscenarios). Mientras se
// calcula un escenario de un año anterior, «hoy» para estos promedios es diciembre de ese año; al terminar el cálculo vuelve a
// ser la fecha de verdad. Nadie más debe usar esto: el resto de la app siempre trabaja con la fecha real.
let _ahoraFija = null;
/** Fija «hoy» ({ año, mes }) o lo suelta (null). Devuelve lo que había, para dejarlo como estaba al terminar. */
export function fijarAhora(v) {
  const antes = _ahoraFija;
  _ahoraFija = v && Number(v.año) > 2000 ? { año: Math.round(Number(v.año)), mes: Math.min(12, Math.max(1, Math.round(Number(v.mes)) || 12)) } : null;
  return antes;
}
export function getMesActual() {
  if (_ahoraFija) return { ..._ahoraFija };
  const now = new Date();
  return { año: now.getFullYear(), mes: now.getMonth() + 1 };
}
/**
 * 2-ene-2027: el año de una cuenta que puede pedirse para un año en particular (rangoEfectivo, totalAnualItem,
 * montoPromedioMensual, mesesActivosDelAño). Si no se pide, es el año en curso, como siempre. Solo vale un año de verdad:
 * un número suelto (el índice que pasa un `.map`, por ejemplo) no se toma por año.
 */
function añoDeCuenta(año) {
  const a = Math.round(Number(año));
  return a > 2000 && a < 2200 ? a : getMesActual().año;
}

/**
 * Suma promediada mensual de una colección de items.
 * (equivale a lo que hacía el motor viejo asumiendo todo mensual)
 */
export function sumaPromedioMensual(items) {
  return (items || []).reduce((sum, item) => {
    if (item.sim === false) return sum;
    return sum + montoPromedioMensual(item);
  }, 0);
}

/**
 * Suma del mes actual de una colección de items, respetando frecuencia
 * y estado pagado/pendiente.
 */
export function sumaDelMes(items, año, mes) {
  return (items || []).reduce((sum, item) => {
    if (item.sim === false) return sum;
    return sum + montoDelMes(item, año, mes);
  }, 0);
}

/**
 * Devuelve un array de 12 elementos con la suma de cada mes del año.
 * Útil para gráfico de barras de flujo anual.
 */
export function sumasPorMesDelAño(items, año) {
  return Array.from({ length: 12 }, (_, i) => {
    const mes = i + 1;
    return sumaDelMes(items, año, mes);
  });
}

/**
 * Marca un item como pagado (o desmarca) para un año dado.
 * Devuelve un nuevo objeto item (immutable).
 */
export function togglePagado(item, año) {
  const pagos = { ...(item.pagos || {}) };
  pagos[año] = !pagos[año];
  if (!pagos[año]) delete pagos[año]; // limpia falsy para no acumular basura
  return { ...item, pagos };
}

// ── FIRE / proyección de patrimonio ──────────────────────────────────────
// Años para alcanzar una meta de patrimonio con rendimiento real COMPUESTO
// sobre el capital actual + aportes mensuales.
//
// CAUSA RAÍZ (20-jul-2026, Santiago): la proyección era lineal
// (falta ÷ ahorro), ignoraba que el patrimonio ya invertido crece solo →
// daba ~80 años cuando con compounding son ~10. Ahora usa valor futuro:
//   FV(n) = P·(1+r)^n + A·((1+r)^n − 1)/r   →   se despeja n (meses).
// retornoRealAnual: default 0.05 (5% real, coherente con la regla del 4%).
// Devuelve AÑOS (number) o null si no se proyecta alcanzar de forma realista.
export function añosParaMeta(actual, meta, aporteMensual, retornoRealAnual = 0.05) {
  if (!(meta > 0)) return null;
  if (actual >= meta) return 0;
  const rm = retornoRealAnual / 12;
  if (rm <= 0) {
    if (aporteMensual <= 0) return null;
    return (meta - actual) / (aporteMensual * 12);
  }
  const base = actual + aporteMensual / rm;
  const num  = meta   + aporteMensual / rm;
  if (base <= 0 || num <= 0) return null; // se está descapitalizando
  const x = num / base;
  if (x <= 1) return 0;
  const n = Math.log(x) / Math.log(1 + rm);
  if (!isFinite(n) || n <= 0) return null;
  return n / 12;
}

// Ingreso ANUAL proveniente solo de INVERSIÓN (arriendo, rendimiento,
// dividendos, inversión) — NO salario/freelance. Convierte USD→COP y
// anualiza según frecuencia. Uso: yield on cost real de los activos.
// CAUSA (20-jul-2026, Santiago): yieldOnCost usaba el ingreso total (con
// salario), inflando el "qué tan bien rentan tus activos".
export function ingresoInversionAnual(ingresos, trm = 1) {
  const cats = ["Arriendo", "Rendimiento", "Dividendos", "Inversión"];
  return (ingresos || []).reduce((s, i) => {
    if (i.sim === false || !cats.includes(i.categoria)) return s;
    const base = (Number(i.mensual) || 0) * (i.moneda === "USD" ? trm : 1);
    return s + montoPromedioMensual({ ...i, mensual: base }) * 12;
  }, 0);
}

// Tasa efectiva MENSUAL equivalente a una tasa EFECTIVA ANUAL (E.A.).
// En Colombia las tasas de crédito se cotizan E.A. (así las imprime el
// extracto), y la equivalencia correcta es la raíz 12, NO dividir entre 12.
// Verificado 24-jul-2026 contra extracto real (Sufi, saldo $130.308.044 al
// 22,99% E.A.): interés cobrado $2.296.186/mes.
//   EA/12       → 1,9158% → $2.496.485  (10% de más )
//   (1+EA)^1/12 → 1,7394% → $2.266.571  (coincide )
export const tasaMensualEq = (eaPct) => {
  const ea = Number(eaPct) || 0;
  if (ea <= 0) return 0;
  // 3-nov-2026 — EE. UU.: los créditos se anuncian en APR (nominal anual que se
  // compone cada mes): la tasa mensual es APR / 12. Con E.A. una tarjeta al 24,9 %
  // daba 1,87 % al mes en vez de 2,08 %, y la fecha de quedar libre salía optimista.
  if (esUS()) return ea / 100 / 12;
  return Math.pow(1 + ea / 100, 1 / 12) - 1;
};

// Meses hasta quedar libre de deuda con AMORTIZACIÓN real (considera interés).
// CAUSA (20-jul-2026, Santiago): la fecha usaba saldo/cuota (0% interés) →
// daba una fecha demasiado optimista. Ahora resuelve n por deuda:
//   n = -ln(1 − r·B/P) / ln(1+r)   (r = tasa mensual, B = saldo, P = cuota)
// Se queda libre cuando termina la deuda más larga → max(n_i).
// Si una cuota no cubre el interés (P ≤ B·r), esa deuda no amortiza → aviso.
export function mesesLibreDeuda(deudas) {
  let maxMeses = 0, algunaNoAmortiza = false;
  for (const d of (deudas || [])) {
    const B = Number(d.mt) || 0, P = Number(d.pg) || 0;
    if (B <= 0 || P <= 0) continue;
    const r = tasaMensualEq(d.ts);
    let n;
    if (r <= 0) { n = B / P; }
    else if (P <= B * r) { algunaNoAmortiza = true; continue; }
    else { n = -Math.log(1 - (r * B) / P) / Math.log(1 + r); }
    if (n > maxMeses) maxMeses = n;
  }
  return { meses: Math.ceil(maxMeses), algunaNoAmortiza };
}

// Valor de un activo en COP (convierte si moneda==="USD"). Los activos con
// moneda ausente se asumen COP (retrocompat). Fixes 20-jul-2026 (Santiago):
// los activos no tenían campo de moneda → USD se contaba como COP.
export const vaCOP = (i, trm = 1) => (Number(i?.va) || 0) * (i?.moneda === "USD" ? trm : 1);
export const vcCOP = (i, trm = 1) => (Number(i?.vc) || 0) * (i?.moneda === "USD" ? trm : 1);

/**
 * 14-sep-2026 — Conversión genérica de cualquier campo monetario.
 *
 * Existían vaCOP y vcCOP, atados a los campos `va` y `vc` de un activo. Todo
 * lo demás — el `mensual` de un ingreso, el `m` de un gasto, el `pg` de una
 * cuota — se convertía a mano, repitiendo `x.moneda === "USD" ? trm : 1` en 81
 * lugares del código. Cada repetición es una oportunidad de olvidarse, y al
 * auditarlas aparecieron tres que efectivamente se habían olvidado, las tres
 * comparando contra topes de la DIAN en pesos.
 *
 * La moneda debería ser parte inseparable del monto, no un atributo que cada
 * consumidor decide si mirar. Migrar el modelo a un par {valor, moneda} toca
 * datos de usuarios reales; esto es el paso intermedio honesto: un único lugar
 * donde ocurre la conversión, para que los sitios nuevos no tengan excusa para
 * hacerlo a mano.
 *
 *   montoCOP(ingreso, "mensual", trm)
 *   montoCOP(gasto, "m", trm)
 *   montoCOP(deuda, "pg", trm)
 */
export const montoCOP = (item, campo = "mensual", trm = 1) =>
  (Number(item?.[campo]) || 0) * (item?.moneda === "USD" ? (Number(trm) || 1) : 1);


// Métricas de costo por crédito (23-jul-2026, idea de Santiago). NO pide
// campos nuevos: deriva todo de saldo (mt), cuota (pg) y tasa EA (ts).
//   · interesAnual   = costo corriente al saldo de hoy (mt × ts). Es lo que
//     "sangra" ese crédito al año — el número que motiva a actuar. Se rotula
//     "al saldo actual" para no prometer exactitud de amortización.
//   · meses          = cuándo se termina (misma amortización que mesesLibreDeuda).
//   · interesTotal   = interés restante hasta el final (meses×cuota − saldo).
//   · noAmortiza     = la cuota no cubre ni el interés → nunca se paga sola.
export function costoCredito(d) {
  const B = Number(d?.mt) || 0;
  const P = Number(d?.pg) || 0;
  const tsA = Number(d?.ts) || 0;
  // 26-jul-2026 (Santiago: "si es un préstamo interés simple solo veo tres
  // opciones"). El selector de tipo (hipoteca/préstamo/personal) NO cambiaba
  // ningún cálculo: eran etiquetas. Lo que sí cambia las cuentas es el TIPO DE
  // INTERÉS, y no había forma de decirlo.
  //   · COMPUESTO (bancos): la tasa E.A. se convierte con raíz doceava y el
  //     interés se calcula sobre el saldo que va bajando.
  //   · SIMPLE (préstamos entre personas): el interés se calcula siempre sobre
  //     el capital original, no sobre el saldo. La tasa mensual es tasa/12,
  //     sin capitalización, porque no la hay.
  // Sin `tipoInteres` se asume compuesto, que es lo que había: ninguna deuda
  // ya cargada cambia de valor.
  const esSimple = d?.tipoInteres === "simple";
  const r = esSimple ? (tsA / 100) / 12 : tasaMensualEq(tsA);
  const interesAnual = B * (tsA / 100);
  // Desglose de la cuota del mes en curso: cuánto se va en intereses y cuánto
  // abona capital. (24-jul-2026, Santiago: "¿cuánto es capital, cuánto interés?")
  // Es la lectura que evita el error de leer la cuota entera como si fuera costo.
  const interesMes = B * r;
  const capitalMes = P > 0 ? Math.max(0, P - interesMes) : 0;
  const pctCapital = P > 0 ? (capitalMes / P) * 100 : 0;
  let meses = null, interesTotal = null, noAmortiza = false;
  if (B > 0 && P > 0) {
    if (r <= 0) { meses = Math.ceil(B / P); interesTotal = 0; }
    else if (P <= B * r) { noAmortiza = true; }
    else if (esSimple) {
      // Interés simple: el interés mensual es constante (siempre sobre el
      // capital original), así que cada cuota abona lo mismo a capital.
      // No hay logaritmos: es una división.
      const abonoMes = P - B * r;
      meses = Math.ceil(B / abonoMes);
      interesTotal = Math.max(0, meses * P - B);
    }
    else {
      meses = Math.ceil(-Math.log(1 - (r * B) / P) / Math.log(1 + r));
      interesTotal = Math.max(0, meses * P - B);
    }
  }
  return { interesAnual, meses, interesTotal, noAmortiza, interesMes, capitalMes, pctCapital };
}

// Monto que representa UN mes activo del item — para mostrar en las listas.
// CAUSA (25-jul-2026, Santiago): en un ingreso de frecuencia VARIABLE la fila
// mostraba item.mensual, un campo que el motor NO usa para variables (queda
// del momento en que el item era mensual). Su "K Orlando a Rapicredit"
// (Oct-Dic, $9.8M por mes) se veía como $3.3M/mes, un número que ningún
// cálculo utiliza: "me genera esa duda".
// Ahora: para variables devuelve el promedio de sus meses ACTIVOS (total del
// año ÷ meses con monto o proyectados), que es lo que realmente entra cada
// mes que corre. Para el resto, el monto de siempre.
export function promedioMesActivo(item) {
  const freq = getFrecuencia(item);
  if (freq !== "variable") return getMonto(item);
  const montos = getMontosMensuales(item);
  const { año } = getMesActual();
  // 1-ene-2027: los meses después de su fecha de fin no son meses activos.
  const rango = getRangoMeses(item), desde = rango.desde, hasta = Math.min(rango.hasta, ultimoMesPorFin(item, año));
  let n = 0;
  montos.forEach((v, idx) => {
    const mes = idx + 1;
    if (mes < desde || mes > hasta) return;
    if (v > 0 || esMesFuturo(año, mes)) n++;
  });
  return n > 0 ? totalAnualItem(item) / n : 0;
}


// Meses FUTUROS dentro de la vigencia que quedaron sin monto en un item
// variable. Se usa para avisar al usuario: esos meses van como $0 en las
// proyecciones (antes se rellenaban solos con un promedio inventado).
export function mesesVaciosFuturos(item) {
  if (getFrecuencia(item) !== "variable") return 0;
  const montos = getMontosMensuales(item);
  const { año } = getMesActual();
  // 1-ene-2027: después de su fecha de fin no hay meses «sin monto»: ya terminó.
  const rango = getRangoMeses(item), desde = rango.desde, hasta = Math.min(rango.hasta, ultimoMesPorFin(item, año));
  let n = 0;
  montos.forEach((v, idx) => {
    const mes = idx + 1;
    if (mes < desde || mes > hasta) return;
    if ((v || 0) === 0 && esMesFuturo(año, mes)) n++;
  });
  return n;
}

/**
 * cuotaFija — La cuota de un crédito con amortización (sistema francés).
 *
 * 26-jul-2026 (Santiago: "antes eran inteligentes estos formularios, uno ponía
 * cuota y calculaba tasa o ponía tasa y calculaba cuota" · "si uno cambia el
 * valor del crédito pues que cambie el valor de la cuota").
 *
 * POR QUÉ VUELVE, Y POR QUÉ CON PLAZO. El autocálculo anterior se eliminó el
 * 23-jul (commit 3661ac2) porque usaba `cuota = saldo × tasa / 12`, identidad
 * que solo vale si la cuota es SOLO intereses y la deuda nunca amortiza. Con
 * los datos reales del Sufi devolvía "40,6%" en vez de 22,99%.
 * La fórmula correcta necesita un tercer dato: el PLAZO. Con saldo, tasa y
 * plazo la cuota es exacta y la relación deja de ser una adivinanza.
 *
 *   cuota = B · r / (1 − (1+r)^−n)     con r = tasa mensual equivalente
 */
export function cuotaFija(saldo, tasaEA, meses) {
  const B = Number(saldo) || 0;
  const n = Number(meses) || 0;
  const tsA = Number(tasaEA) || 0;
  if (B <= 0 || n <= 0) return null;
  const r = tasaMensualEq(tsA);
  if (r <= 0) return B / n;                    // sin interés: capital repartido
  return (B * r) / (1 - Math.pow(1 + r, -n));
}

/**
 * tasaDesdeCuota — La tasa E.A. implícita en saldo, cuota y plazo.
 * Se resuelve por bisección porque no hay despeje algebraico de r.
 * Devuelve null si la cuota no alcanza a amortizar en ese plazo — que es
 * información honesta, no un error: significa que esos tres datos no pueden
 * coexistir.
 */
export function tasaDesdeCuota(saldo, cuota, meses) {
  const B = Number(saldo) || 0;
  const P = Number(cuota) || 0;
  const n = Number(meses) || 0;
  if (B <= 0 || P <= 0 || n <= 0) return null;
  if (P * n <= B) return 0;                    // paga menos que el capital
  let lo = 0, hi = 3;                          // 0% a 300% E.A.
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const r = Math.pow(1 + mid, 1 / 12) - 1;
    const p = r <= 0 ? B / n : (B * r) / (1 - Math.pow(1 + r, -n));
    if (p > P) hi = mid; else lo = mid;
  }
  return ((lo + hi) / 2) * 100;
}
