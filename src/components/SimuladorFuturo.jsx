import { confirmar } from "../lib/dialogos.js";
// ═══════════════════════════════════════════════════════════════════════════
// FINPATHIA · SimuladorFuturo — "¿Me alcanza con la vida que viene?"
//
// 4-oct-2026, Santiago: "este año como está simulado está bien, pero voy a
// tener unos cambios muy grandes el año entrante; quisiera poder simular un
// mes futuro según esos cambios para saber si soy capaz de sostenerme o no".
//
// El simulador de año actual solo mueve lo que ya existe (sliders) dentro de
// este año. Este responde otra pregunta y por eso es otra pantalla:
//
//   AÑO FUTURO = vida de hoy − lo que termina + lo que entra, con lo que cambia
//
// 1. BASE: cada ingreso, gasto y deuda con sim !== false, proyectado a los 12
//    meses del año elegido con su frecuencia (un predial anual cae en su mes).
//    Los pagos únicos de este año no se repiten. Los variables entran por su
//    promedio de mes activo. Todo se convierte a COP de una vez.
// 2. CAMBIOS: tres verbos. termina (desde mes X vale 0), cambia (desde mes X
//    vale otro monto), nuevo (entra algo entre mes X y mes Y).
// 3. IMPUESTO: estimarImpuesto sobre el usuario futuro, no copiado del de hoy.
//    Retención proporcional al ingreso de cada mes; impuesto neto parejo.
// 4. VEREDICTO: mes típico = promedio de los meses en que ya aplican todos los
//    cambios. Al lado, el mes típico de hoy. Las 12 barras son clicables para
//    pararse en un mes concreto.
//
// Los datos reales NO se tocan. Los escenarios viven en user.escenarios y se
// guardan con la cuenta.
// ═══════════════════════════════════════════════════════════════════════════
import { tx, esUS, esEN, plata, plataCorta, pct, nombreMes, monedaBase, localeCifras } from "../lib/region.js";
import { extrasIngresoDelMes } from "../lib/ingresosExtra.js";
import { useState, useMemo, useEffect, useRef } from "react";
import PageHeader from "./PageHeader";
import { estimarImpuestoReferente, pagosDeclaracion } from "../lib/impuestoReferente";
import { C, Cα, F, R } from "../lib/designTokens";
import SankeyFlujo from "./SankeyFlujo";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine, Legend } from "recharts";
import { ChartGradients, ChartTooltip, axisProps, gridProps, CHART } from "../lib/chartTheme.jsx";
import { snapshotPatrimonio, estimarAmortizacionAnual } from "../lib/proyeccionPatrimonio.js";
import { montoDelMes, promedioMesActivo, getFrecuencia, getMonto, MESES, getMesActual, rangoEfectivo } from "../lib/flowHelpers.js";
import { cuotaDeudaDelMes, retencionDelMes, Slider, FreedomBarLive } from "./SimuladorAvanzado";
import { metricasPromedioAño } from "../lib/nivelVista.js";
import { nivelLibertad } from "../lib/metrics.js";
import { activosDelAnio, aplicarVentas } from "../lib/ventaEnAnio.js";
import VentaEnAnio from "./VentaEnAnio";

// 3-nov-2026: cifras y meses según la región de la sesión (region.js). Colombia
// sale igual que antes; EE. UU. con formato $1,234 / $2.5M y meses en el idioma.
const fm = (n) => plata(n);
const mesL = (m) => (m >= 1 && m <= 12 ? nombreMes(m) : "");
// Mes dentro de una frase: en español va en minúscula ("desde marzo"); en inglés, con mayúscula.
const mesF = (m) => (esEN() ? mesL(m) : mesL(m).toLowerCase());
// Tasa con hasta 2 decimales en el formato del país: 14% · 1,5% (CO) · 1.5% (US).
const fmtTasa = (n) => { if (n === "" || n == null) return ""; const v = Number(n); if (!Number.isFinite(v)) return String(n) + "%"; return v.toLocaleString(localeCifras(), { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + "%"; };
// Ejemplo de capital para los campos: CO "Ej: 500000000" (igual que antes); EE. UU. 50000.
const ejCapital = () => tx("Ej: ", "e.g. ") + (esUS() ? "50000" : "500000000");
// Rótulos del Sankey. Colombia en español: null → los de siempre del componente.
const labelsSankey = () => {
  if (esUS()) return {
    retencion: tx("Retención de nómina", "Payroll withholding"), retencionNota: tx("no llega a tu cuenta", "never hits your account"),
    impuesto: tx("Pagos estimados", "Estimated taxes"), impuestoNota: tx("IRS y estado", "IRS & state"),
    aportes: tx("Aportes de retiro", "Retirement contributions"), aportesNota: "401(k), IRA",
    cuotas: tx("Cuotas de deuda", "Debt payments"), cuotasNota: tx("capital + interés", "principal + interest"),
    titulo: tx("¿Por dónde se va tu plata?", "Where your money goes"),
    pie: (monto) => tx(`El ancho de cada cinta es la plata: entran ${monto}.`, `Each ribbon's width is the money: ${monto} coming in.`),
  };
  if (!esEN()) return null;
  return { retencion: "Income tax withheld", retencionNota: "never hits your account", impuesto: "Income tax", impuestoNota: "balance due", aportes: "Mandatory contributions", aportesNota: "health and pension", cuotas: "Debt payments", cuotasNota: "principal + interest", titulo: "Where your money goes", pie: (monto) => `Each ribbon's width is the money: ${monto} coming in.` };
};
const anualMensualTxt = (modo) => (modo === "mensual" ? tx("mensual", "monthly") : tx("anual", "yearly"));
// Frecuencia (clave interna en español) para mostrar.
const FREC_EN = { mensual: "monthly", variable: "variable", anual: "yearly", trimestral: "quarterly", semestral: "every 6 months", unico: "one-time", bimestral: "every 2 months", cuatrimestral: "every 4 months" };
const frecTxt = (f) => tx(f, FREC_EN[f] || f);
// Moneda base: Colombia convierte dólares a pesos con la TRM (como siempre);
// EE. UU. trabaja en dólares y convierte lo que esté en pesos.
const aBase = (moneda, trm) => {
  if (!esUS()) return moneda === "USD" ? trm : 1;
  const t = Number(trm) || 0;
  return String(moneda || "").toUpperCase() === "COP" && t > 1 ? 1 / t : 1;
};
// Cuota de una deuda en un mes, en la moneda base. En EE. UU. no se deja que
// cuotaDeudaDelMes multiplique los dólares por la TRM.
const cuotaMes = (d, cuota, año, mes, trm) => (esUS()
  ? cuotaDeudaDelMes({ ...d, moneda: undefined }, cuota, año, mes, trm) * aBase(d?.moneda, trm)
  : cuotaDeudaDelMes(d, cuota, año, mes, trm));
// Patrimonio y amortización (proyeccionPatrimonio.js) convierten dólares con la
// TRM. En EE. UU. se les pasa todo ya en dólares y sin moneda.
function usuarioEnBase(user = {}) {
  if (!esUS()) return user;
  const t = Number(user?.trm) || 0;
  const k = (x) => (String(x?.moneda || "").toUpperCase() === "COP" && t > 1 ? 1 / t : 1);
  const inv = (user.inv || []).map((i) => ({ ...i, moneda: undefined, va: (Number(i.va) || 0) * k(i), vc: (Number(i.vc) || 0) * k(i) }));
  const deudas = (user.deudas || []).map((d) => ({ ...d, moneda: undefined, mt: (Number(d.mt) || 0) * k(d), pg: (Number(d.pg) || 0) * k(d), pago: d.pago != null ? (Number(d.pago) || 0) * k(d) : d.pago }));
  return { ...user, inv, deudas };
}
// Renta mensual que sale de un capital y una tasa (anual o mensual).
const rentaDe = (cap, tasa, modo) => { const c = Number(cap) || 0, t = Number(tasa) || 0; return c > 0 && t > 0 ? Math.round(modo === "mensual" ? c * t / 100 : c * t / 100 / 12) : 0; };
// Formato corto para las barras: $12,3 M · $850 K
const fmC = (n) => plataCorta(n);
const uid = () => "c_" + Math.random().toString(36).slice(2, 9);

const CATS_ING = ["Salario", "Honorarios", "Arriendo", "Dividendos", "Intereses bancarios", "Rendimiento", "Pensión", "Negocio", "Otro"];
// Las categorías se guardan con su clave en español (el motor de impuestos de cada
// país las lee así); solo cambia lo que se muestra.
const CAT_ING_EN = { "Salario": "Salary (W-2)", "Honorarios": "Freelance (1099)", "Arriendo": "Rent", "Dividendos": "Dividends", "Intereses bancarios": "Bank interest", "Rendimiento": "Investment return", "Pensión": "Pension / Social Security", "Negocio": "Business", "Otro": "Other" };
const CAT_ING_US_ES = { "Salario": "Salario (W-2)", "Honorarios": "Freelance (1099)", "Pensión": "Pensión / Seguro Social" };
const catTxt = (c) => (esEN() ? CAT_ING_EN[c] || c : esUS() ? CAT_ING_US_ES[c] || c : c);
const FISCAL_ING = {
  "Salario": "LAB_SALARIO", "Honorarios": "LAB_HONORARIOS_SIN_EMPLEADOS", "Arriendo": "NOL_ARRIENDO_INMUEBLE",
  "Dividendos": "DIV_ART49_GRAVADOS", "Intereses bancarios": "CAP_INTERESES_BANCARIOS",
  "Rendimiento": "CAP_RENDIMIENTO_GENERICO", "Pensión": "PEN_JUBILACION", "Negocio": "NOL_NEGOCIO", "Otro": "NOL_OTROS",
};

// ─── Base: la vida de hoy, por ítem ────────────────────────────────────────
// Cada entrada: { key, kind: "ing"|"gas"|"deu", nombre, cat, montoTipico, porMes(año) → [12] COP }
// 9-oct-2026 (Santiago: "carga ítems que ni siquiera tengo activados"). Lo que
// termina antes de diciembre de este año NO continúa el año entrante: "RENTA
// HASTA SEPT" o un crédito que acaba en noviembre son cosas que se acabaron,
// no cosas que se repiten cada año. Quedan listadas aparte con un botón "sí
// continúa" por si el usuario sabe que siguen. Lo que empieza a mitad de año,
// el año entrante va completo.
// 28-oct-2026 — Claves estables por ítem (id, o nombre normalizado + número si se repite). Antes era la
// posición en la lista (`gas_Vivienda_3`): al borrar o reordenar un gasto, los ajustes de un escenario
// caían en OTRO ítem. `oldKey` guarda la clave vieja para migrar escenarios guardados.
const normK = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
export function construirBase(user) {
  const trm = user?.trm || 4200;
  const out = [];
  const vistos = {};
  const claveEstable = (pref, item, nombre) => {
    if (item && item.id) return `${pref}:id:${item.id}`;
    const b = `${pref}:${normK(nombre)}`;
    vistos[b] = (vistos[b] || 0) + 1;
    return vistos[b] > 1 ? `${b}#${vistos[b]}` : b;
  };
  // 10-oct-2026: un variable sin montos en los meses que FALTAN del año no
  // "terminó" (district: montos hasta octubre porque nov y dic no han
  // pasado). Solo cuenta como terminado si su último monto es anterior al
  // mes actual. Los periódicos siguen la vigencia declarada.
  const mesHoy = getMesActual().mes;
  const vig = (item) => {
    const r = rangoEfectivo(item);
    const esVariable = getFrecuencia(item) === "variable";
    // 28-oct-2026 (Santiago: "no veo los salarios de los mayordomos ni la administración de Óscar").
    // Un variable con monto hasta el mes pasado sigue vivo: el mes en curso aún no se ha cargado.
    // 29-dic-2026 (Santiago: «tengo un ingreso que empezaría en 2027… no lo veo en el detalle del 2027»). Lo que
    // empieza en un año futuro no tiene montos este año: eso no quiere decir que termine.
    if ((Number(item?.desdeAnio) || 0) > getMesActual().año) return { ...r, desde: Number(item.desdeMes) || 1, hasta: Number(item.hastaMes) || 12, termina: false, empiezaAnio: Number(item.desdeAnio) };
    const termina = esVariable ? (r.hasta < Math.min(mesHoy, 12) - 1) : (r.hasta < 12);
    return { ...r, termina };
  };
  // 28-oct-2026 (Santiago: "deberían aparecer así sea apagados y uno los activa"). Lo apagado en el
  // simulador también aparece, sin contar, para poder llevarlo al año entrante con un toque.
  const vigA = (item) => item.sim === false ? { ...vig(item), termina: true, apagado: true } : vig(item);
  (user.ingresos || []).forEach((i, idx) => {
    const fx = aBase(i.moneda, trm);
    const v = vigA(i);
    out.push({
      key: claveEstable("ing", i, i.nombre || i.fuente), oldKey: `ing_${idx}`, kind: "ing", ref: i, vig: v,
      nombre: i.nombre || i.fuente || tx("Ingreso", "Income"), cat: i.categoria || "",
      capital: Number(i.capital) || 0, tasa: Number(i.tasa) || 0, tasaModo: i.tasaModo || "anual",
      montoTipico: montoTipicoDe(i, fx),
      supuesto: supuestoDe(i, fx),
      // 14-nov-2026: más los ingresos únicos de ese año en su mes (lib/ingresosExtra.js).
      porMes: (año) => proyectarPorMes(i, año, fx).map((v, k) => v + extrasIngresoDelMes(i, año, k + 1, trm)),
      porMesReal: (año) => MESES.map((m) => (montoDelMes(i, año, m.v) || 0) * fx + extrasIngresoDelMes(i, año, m.v, trm)),
    });
  });
  Object.entries(user.gastos || {}).forEach(([cat, items]) => {
    (items || []).forEach((g, idx) => {
      const fx = aBase(g.moneda, trm);
      const v = vigA(g);
      out.push({
        key: claveEstable(`gas:${cat}`, g, g.c), oldKey: `gas_${cat}_${idx}`, kind: "gas", ref: g, vig: v,
        nombre: g.c || tx("Gasto", "Expense"), cat,
        montoTipico: montoTipicoDe(g, fx),
        supuesto: supuestoDe(g, fx),
        porMes: (año) => proyectarPorMes(g, año, fx),
        porMesReal: (año) => MESES.map((m) => (montoDelMes(g, año, m.v) || 0) * fx),
      });
    });
  });
  (user.deudas || []).forEach((d, idx) => {
    if ((d.mt || 0) <= 0) return;
    const cuota = d.pago || d.pg || 0;
    const hasta = Number(d.hastaMes) || 12;
    const v = d.sim === false ? { desde: Number(d.desdeMes) || 1, hasta, termina: true, apagado: true } : { desde: Number(d.desdeMes) || 1, hasta, termina: hasta < 12 };
    const dFull = { ...d, desdeMes: 1, hastaMes: 12 };
    out.push({
      key: claveEstable("deu", d, d.n || d.nombre), oldKey: `deu_${idx}`, kind: "deu", ref: d, vig: v,
      nombre: d.n || d.nombre || tx("Deuda", "Debt"), cat: d.tipo || "",
      montoTipico: cuotaMes(dFull, cuota, getMesActual().año, 1, trm) || cuota * aBase(d.moneda, trm),
      porMes: (año) => MESES.map((m) => cuotaMes(dFull, cuota, año, m.v, trm)),
      porMesReal: (año) => MESES.map((m) => cuotaMes(d, cuota, año, m.v, trm)),
    });
  });
  return out;
}


// 11-oct-2026: como se lleva un VARIABLE al ano siguiente. Antes: promedio de
// mes activo, plano los 12 meses. Con RENTA TRADICIONAL (78, 39, 39 en
// sep-nov) daba 52M/mes; con BROOKFORT (4 pagos sueltos, 35M en el ano) daba
// 8,7M/mes. Regla: si viene desde comienzo de ano (primer monto en ene-mar),
// su total anual repartido en 12; si empezo despues, la mediana de los meses
// con monto (resiste un pago doble). El texto se muestra en la fila.
function supuestoVariable(item) {
  // 13-dic-2026 (Santiago: «me dice 39 MM de renta si son realmente un aprox de 20 % sobre 3.288 MM»). Un ingreso variable
  // con capital y tasa se proyecta con esa tasa (capital × tasa), no con el promedio de lo que llegó este año.
  const porTasa = rentaDe(item?.capital, item?.tasa, item?.tasaModo || "anual");
  if (porTasa > 0) return { monto: porTasa, texto: tx("capital × tasa", "capital × rate") };
  const montos = (Array.isArray(item?.montosMensuales) ? item.montosMensuales : []).map((v) => Number(v) || 0);
  const conMonto = montos.map((v, i) => ({ v, mes: i + 1 })).filter((x) => x.v > 0);
  if (!conMonto.length) return { monto: 0, texto: tx("sin montos este año", "no amounts this year") };
  const primero = conMonto[0].mes;
  if (primero <= 3) {
    const total = montos.reduce((a, v) => a + v, 0);
    return { monto: total / 12, texto: tx(`${fm(total)} de este año repartidos en 12`, `${fm(total)} from this year spread over 12 months`) };
  }
  const vals = conMonto.map((x) => x.v).sort((a, b) => a - b);
  const med = vals.length % 2 ? vals[(vals.length - 1) / 2] : (vals[vals.length / 2 - 1] + vals[vals.length / 2]) / 2;
  // 28-oct-2026 (Santiago: "son ingresos de todo 2027, ¿por qué dice desde septiembre si no di esa instrucción?").
  // El cálculo ya cuenta los 12 meses; el texto daba a entender que empezaba en septiembre. Ahora dice de dónde
  // sale el valor: lo que recibes desde ese mes de ESTE año.
  return { monto: med, texto: tx(`todo el año · valor típico de lo que recibes desde ${mesL(primero).toLowerCase()} de este año (${conMonto.length} ${conMonto.length === 1 ? "mes" : "meses"})`, `whole year · typical amount you've received since ${mesL(primero)} this year (${conMonto.length} ${conMonto.length === 1 ? "month" : "months"})`) };
}

// Un ítem de hoy, en cada mes del año futuro. "unico" no se repite; "variable"
// entra plano por su promedio de mes activo (no sabemos cómo se repartirá).
// 13-dic-2026 (Santiago: «toma los gastos de un solo pago como si fueran cada mes»; «vacaciones octubre lo tengo como un solo
// pago de 14 MM en octubre y el año entrante lo toma como un gasto mensual de 14 MM»). El valor «al mes» de un pago anual,
// semestral o trimestral es su promedio por mes (lo que suma en el año ÷ 12); el pago sigue cayendo en su mes. Un pago único
// no se repite el año entrante.
const PERIODICAS = ["anual", "semestral", "trimestral"];
export function montoTipicoDe(item, fx) {
  const f = getFrecuencia(item);
  if (f === "variable") return supuestoVariable(item).monto * fx;
  if (f === "unico") return 0;
  if (PERIODICAS.includes(f)) return proyectarPorMes(item, getMesActual().año + 1, fx).reduce((a, b) => a + b, 0) / 12;
  return promedioMesActivo(item) * fx;
}
function supuestoDe(item, fx) {
  const f = getFrecuencia(item);
  if (f === "variable") return supuestoVariable(item).texto;
  if (f === "mensual") return "";
  if (f === "unico") return tx(`pago único de ${fm(getMonto(item) * fx)}: no se repite el año entrante`, `one-time payment of ${fm(getMonto(item) * fx)}: it doesn't repeat next year`);
  const mes = Number(item.mesPago) || 1;
  return f === "anual" ? tx(`un solo pago al año, en ${nombreMes(mes).toLowerCase()} · no se cobra cada mes`, `one payment a year, in ${nombreMes(mes)} · not charged every month`)
    : tx(`${f === "semestral" ? "2 pagos" : "4 pagos"} al año · no se cobra cada mes`, `${f === "semestral" ? "2" : "4"} payments a year · not charged every month`);
}
// Un pago anual/semestral/trimestral se muestra como lo que es: un pago en su mes, no «/mes».
// factor: cuántos «promedios por mes» vale un pago (12 si es anual, 6 semestral, 3 trimestral).
export function pagoDe(f, año) {
  if (!f || !f.ref || f.kind === "deu" || !PERIODICAS.includes(getFrecuencia(f.ref))) return null;
  const meses = (f.porMes ? f.porMes(año) : []).map((v, i) => (v > 0.5 ? i + 1 : 0)).filter(Boolean);
  const n = meses.length || (getFrecuencia(f.ref) === "anual" ? 1 : getFrecuencia(f.ref) === "semestral" ? 2 : 4);
  return { n, factor: 12 / n, mes: meses[0] || Number(f.ref.mesPago) || 1 };
}
// «$14.729.694 en octubre» para un pago anual; «$X por pago» si son varios; «$X/mes» si es mensual.
export function sufijoPago(p) {
  if (!p) return tx("/mes", "/mo");
  return p.n === 1 ? tx(` en ${nombreMes(p.mes).toLowerCase()}`, ` in ${nombreMes(p.mes)}`) : tx(" por pago", " per payment");
}
export function proyectarPorMes(item, año, fx) {
  const f = getFrecuencia(item);
  if (f === "unico") return MESES.map(() => 0);
  // 29-dic-2026: si empieza (desdeAnio) o termina (hastaAnio) justo en ese año, se respetan su mes de inicio y de
  // fin; fuera de esos años no cuenta. Lo que ya venía de antes se proyecta el año completo, como siempre.
  const dA = Number(item?.desdeAnio) || 0, hA = Number(item?.hastaAnio) || Number(item?.finAnio) || 0;
  if ((dA && año < dA) || (hA && año > hA)) return MESES.map(() => 0);
  const mDesde = dA === año ? Number(item.desdeMes) || 1 : 1;
  const mHasta = hA === año ? Number(item.finMes) || Number(item.hastaMes) || 12 : 12;
  if (f === "variable") {
    return MESES.map((m) => (m.v >= mDesde && m.v <= mHasta ? supuestoVariable(item).monto * fx : 0));
  }
  // Frecuencias periódicas: montoDelMes respeta mesPago y vigencia, pero mira
  // el flag "pagado" del año — en el futuro nada está pagado, así que se limpia.
  // Año completo: lo que empezó a mitad de este año, el entrante va entero.
  const limpio = { ...item, pagados: undefined, pagado: undefined, desdeMes: mDesde, hastaMes: mHasta };
  return MESES.map((m) => (montoDelMes(limpio, año, m.v) || 0) * fx);
}

// ─── Aplicar cambios → 12 meses por ítem (base + nuevos) ───────────────────
// 13-dic-2026 (Santiago: «dice capital 3.288.000.000 × 20 % anual → 39.900.000/mes; hace mal el cálculo»). Un cambio por
// capital y tasa vale capital × tasa: el monto guardado podía venir del promedio viejo y no cuadrar con lo que dice.
export function montoPorCapital(c) {
  if (!c || c.modo !== "capital") return c;
  const r = rentaDe(c.capital, c.tasa, c.tasaModo || "anual");
  return r > 0 && Math.abs(r - (Number(c.monto) || 0)) >= 1 ? { ...c, monto: r } : c;
}
export function aplicarCambios(base, cambios, año, incluidos) {
  const continuan = new Set(cambios.filter((c) => c.tipo === "continua").map((c) => c.ref));
  // 28-oct-2026: cada escenario tiene sus propios interruptores (`incluidos`); sin ellos, regla de antes.
  const filas = base
    .filter((b) => (incluidos ? incluidos.has(b.key) : (!b.vig?.termina || continuan.has(b.key))))
    .map((b) => ({ ...b, meses: b.porMes(año), origen: "hoy", continua: b.vig?.termina ? cambios.find((c) => c.tipo === "continua" && c.ref === b.key) : null }));
  cambios.forEach((c) => {
    if (c.tipo === "nuevo") {
      const desde = Number(c.desdeMes) || 1, hasta = Number(c.hastaMes) || 12;
      filas.push({
        key: c.id, kind: c.kind, nombre: c.nombre || tx("Nuevo", "New"), cat: c.cat || "",
        capital: Number(c.capital) || 0, tasa: Number(c.tasa) || 0, tasaModo: c.tasaModo || "anual",
        montoTipico: Number(c.monto) || 0, origen: "nuevo", cambio: c,
        meses: MESES.map((m) => (m.v >= desde && m.v <= hasta ? Number(c.monto) || 0 : 0)),
      });
      return;
    }
    const fila = filas.find((f) => f.key === c.ref);
    if (!fila) return;
    const desde = Number(c.desdeMes) || 1;
    if (c.tipo === "termina") {
      fila.meses = fila.meses.map((v, i) => (i + 1 >= desde ? 0 : v));
      fila.cambio = c; fila.origen = "termina";
    } else if (c.tipo === "meses") {
      // 28-oct-2026 (Santiago: "uno debería poder marcar si es todo el año o unos meses").
      const hasta = Number(c.hastaMes) || 12;
      fila.meses = fila.meses.map((v, i) => (i + 1 >= desde && i + 1 <= hasta ? v : 0));
      fila.cambio = c; fila.origen = "meses";
    } else if (c.tipo === "unPago") {
      // 29-dic-2026 (Santiago: «en 2027 tengo un pago que es un solo pago… el de Hogar Sura lo hago una vez, cada diciembre»).
      const mes = Math.min(12, Math.max(1, Number(c.mes) || 12));
      fila.meses = fila.meses.map((_, i) => (i + 1 === mes ? Number(c.monto) || 0 : 0));
      fila.cambio = c; fila.origen = "unPago";
    } else if (c.tipo === "cambia") {
      // Un pago anual/semestral/trimestral sigue cayendo en su mes: el monto nuevo (promedio por mes) escala ese pago.
      const periodica = fila.ref && PERIODICAS.includes(getFrecuencia(fila.ref)) && fila.montoTipico > 0.5;
      fila.meses = periodica ? fila.meses.map((v, i) => (i + 1 >= desde ? v * (Number(c.monto) || 0) / fila.montoTipico : v)) : fila.meses.map((v, i) => (i + 1 >= desde ? Number(c.monto) || 0 : v));
      fila.cambio = c; fila.origen = "cambia";
      if (c.modo === "capital" && Number(c.capital) > 0) { fila.capital = Number(c.capital); fila.tasa = Number(c.tasa) || 0; fila.tasaModo = c.tasaModo || "anual"; }
    }
  });
  return filas;
}

// ─── «¿Y si…?»: ajustes temporales de los sliders ─────────────────────────
// ajustes[key] = factor sobre el monto del ítem (1 = sin cambio). Escala los 12 meses.
export function aplicarAjustes(filas, ajustes) {
  if (!ajustes || !Object.keys(ajustes).length) return filas;
  return filas.map((f) => {
    const k = ajustes[f.key];
    return k == null || k === 1 ? f : { ...f, meses: f.meses.map((v) => v * k) };
  });
}
// Monto típico de un ítem: el promedio de los meses en que tiene monto, dentro de los meses dados.
export function montoTipicoFila(f, idx) {
  const vals = idx.map((i) => f.meses[i] || 0).filter((v) => v > 0);
  return vals.length ? vals.reduce((a, v) => a + v, 0) / vals.length : 0;
}

// ─── Usuario sintético para el motor tributario ────────────────────────────
// Cada fila se vuelve un ítem "variable" con sus 12 montos en COP, que es la
// forma que el motor ya entiende (totalAnualItem suma los 12).
export function usuarioFuturo(user, filas) {
  // 11-oct-2026: un item sin propietario ("" o "na") NO se le asigna a nadie.
  // BTG PACTUAL (owner "") caia en Sosa como persona natural y tributaba
  // $1.470M/ano al 39%: impuesto 28,6M/mes cuando el simulador normal da 0.
  // Solo los NUEVOS sin eleccion toman el primer propietario.
  const owner0 = (user.owners || [])[0]?.id || "own_1";
  const dueño = (base, f) => (base.owner !== undefined ? base.owner : (f.cambio?.owner || owner0));
  const ing = [], gas = {}, deu = [];
  filas.forEach((f) => {
    const avg = f.meses.reduce((s, v) => s + v, 0) / 12;
    const base = f.ref || {};
    // Las filas ya están en la moneda base del país (pesos en Colombia, dólares en EE. UU.).
    const comun = { frecuencia: "variable", montosMensuales: f.meses, moneda: monedaBase(), sim: true, desdeMes: 1, hastaMes: 12 };
    if (f.kind === "ing") {
      ing.push({ ...base, ...comun, nombre: f.nombre, mensual: avg, capital: f.capital || base.capital, tasa: f.tasa || base.tasa,
        categoria: base.categoria || f.cat || "Otro",
        fiscalCode: base.fiscalCode || FISCAL_ING[f.cat] || "NOL_OTROS",
        owner: dueño(base, f) });
    } else if (f.kind === "gas") {
      const cat = f.cat || "Otros";
      gas[cat] = gas[cat] || [];
      gas[cat].push({ ...base, ...comun, c: f.nombre, m: avg, cat, owner: dueño(base, f) });
    } else {
      deu.push({ ...base, ...comun, n: f.nombre, pago: avg, pg: avg, mt: base.mt || Number(f.cambio?.saldo) || avg * 12,
        owner: dueño(base, f) });
    }
  });
  // taxConfig: estado civil y estado de residencia (EE. UU.); el motor de EE. UU. lo necesita.
  return { owners: user.owners || [], ingresos: ing, gas, deu, inv: user.inv || [], trm: user.trm || 4200, taxConfig: user.taxConfig, _calRef: user._calRef, _calRefHoy: user._calRefHoy };
}

export function impuestoAnual(u) {
  const t = estimarImpuestoReferente(u, u._calRef || {});
  let bruto = 0, rete = 0;
  (t.detalle || []).forEach((d) => {
    bruto += d.impBruto != null ? d.impBruto : (d.impuesto || 0);
    rete += d.reteN || 0;
  });
  return { bruto, rete, neto: Math.max(0, bruto - rete), detalle: t.detalle || [] };
}

// ─── Cuadro de un mes (o de un promedio de meses) ──────────────────────────
// 29-oct-2026 (Santiago: "la declaración de renta no se paga mensual, se paga en un solo mes").
// pagoMes[12]: lo que sale por la declaración del año anterior en cada mes. Un mes concreto
// lo lleva completo; el «mes típico» no (es un pago de una vez y se muestra aparte).
export function cuadro(filas, mesesIdx, imp, pagoMes) {
  const n = mesesIdx.length || 1;
  const suma = (kind) => filas.filter((f) => f.kind === kind).reduce((s, f) => s + mesesIdx.reduce((a, i) => a + (f.meses[i] || 0), 0), 0) / n;
  const ingresos = suma("ing"), gastos = suma("gas"), cuotas = suma("deu");
  const brutoAnual = filas.filter((f) => f.kind === "ing").reduce((s, f) => s + f.meses.reduce((a, v) => a + v, 0), 0);
  const retencion = retencionDelMes(ingresos, brutoAnual / 12, imp.rete / 12);
  // 3-nov-2026 — EE. UU.: los pagos estimados son 4 al año, todos los años: en el mes
  // típico se prorratean (sin ellos el mes típico se vería mejor de lo que es).
  // En Colombia la declaración es un pago de una vez y no entra al mes típico.
  const impuesto = pagoMes ? (mesesIdx.length === 1 ? pagoMes[mesesIdx[0]] || 0 : (esUS() ? pagoMes.reduce((a, v) => a + (v || 0), 0) / 12 : 0)) : imp.neto / 12;
  const egresos = gastos + cuotas + impuesto;
  const queda = ingresos - retencion - egresos;
  return { ingresos, retencion, gastos, cuotas, impuesto, egresos, queda };
}

// ═══════════════════════════════════════════════════════════════════════════
export default function SimuladorFuturo({ user, escenarios = [], onUpdate, onNavigate, pasoInicial = null, onCambiarPaso = null, onConectar = null }) {
  const añoHoy = getMesActual().año;
  // 10-dic-2026 (Santiago: "empieza con un escenario ya creado cuando uno ni siquiera ha prendido,
  // apagado o modificado nada… no es intuitivo"). Se abre en «tu año entrante igual que hoy», sin
  // escenario. Solo se abre uno guardado si ya tiene cambios o interruptores tuyos.
  const conTrabajo = (e) => (e?.cambios || []).length > 0 || Object.keys(e?.activos || {}).length > 0;
  const [selId, setSelId] = useState(() => [...escenarios].reverse().find(conTrabajo)?.id || null);
  const [mesFoco, setMesFoco] = useState(null); // null = mes típico
  // 4-nov-2026 (Santiago: "se ve atacada gráficamente, no hay jerarquía; todo
  // tiene la misma importancia y uno no sabe por dónde empezar"). La respuesta
  // va primero y grande; luego por qué cambia, el mes a mes y el año. La tabla
  // concepto por concepto y el detalle ítem por ítem quedan plegados.
  const [verTabla, setVerTabla] = useState(false);
  const [verDetalle, setVerDetalle] = useState(false);
  const [mesHover, setMesHover] = useState(null);
  const [form, setForm] = useState(null);       // formulario de cambio abierto


  const escVirtual = useMemo(() => ({ id: null, nombre: tx(`Mi ${añoHoy + 1}`, `My ${añoHoy + 1}`), año: añoHoy + 1, cambios: [], virtual: true }), [añoHoy]);
  const esc = escenarios.find((e) => e.id === selId) || escVirtual;
  const [editarEsc, setEditarEsc] = useState(false);
  // 10-dic-2026 (Santiago: "debería estar dividida en 2 secciones: una donde se ajustan cambios y la
  // otra donde se ve cómo quedó el escenario"). Sin cambios todavía, se abre en «Ajusta»; con un
  // escenario guardado, en «Cómo queda».
  const [paso, setPasoLocal] = useState(() => pasoInicial || ([...escenarios].reverse().find(conTrabajo) ? "resultado" : "ajustar"));
  // El menú tiene «Ajusta» y «Cómo queda» como dos entradas: el botón de arriba y el menú se mueven juntos.
  useEffect(() => { if (pasoInicial) setPasoLocal(pasoInicial); }, [pasoInicial]);
  const setPaso = (p) => { setPasoLocal(p); if (onCambiarPaso) onCambiarPaso(p); };
  const año = esc?.año || añoHoy + 1;
  const cambiosRaw = esc?.cambios || [];

  // La tira fija solo aparece cuando el veredicto salió de la vista (al editar abajo).
  const veredictoRef = useRef(null);
  const [veredictoVisible, setVeredictoVisible] = useState(true);
  useEffect(() => {
    const el = veredictoRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVeredictoVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [esc?.id]);

  const guardar = (lista) => onUpdate && onUpdate(lista);
  // Sin escenario guardado, el primer cambio lo crea (con la foto de hoy) y queda seleccionado.
  // 29-dic-2026 (Santiago: «no es muy clara la guardada del escenario año entrante»). Cada cambio se guarda solo y queda
  // la hora («Guardado a las 5:32 p. m.»); además se puede empezar uno nuevo o duplicar el que tienes para comparar.
  const ahora = () => new Date().toISOString();
  const nombreLibre = (base0) => { const usados = new Set(escenarios.map((e) => e.nombre)); if (!usados.has(base0)) return base0; let k = 2; while (usados.has(`${base0} (${k})`)) k++; return `${base0} (${k})`; };
  const escenarioNuevo = (patch = {}) => {
    const b0 = construirBase(user);
    return { id: uid(), nombre: nombreLibre(tx(`Mi ${añoHoy + 1}`, `My ${añoHoy + 1}`)), año: añoHoy + 1, cambios: [], activos: Object.fromEntries(b0.map((b) => [b.key, !b.vig?.termina])), conocidos: b0.map((b) => b.key), creado: ahora(), actualizado: ahora(), ...patch };
  };
  const actualizar = (patch) => {
    if (esc.virtual) {
      const e = escenarioNuevo({ ...patch });
      guardar([...escenarios, e]); setSelId(e.id);
      return;
    }
    guardar(escenarios.map((e) => (e.id === selId ? { ...e, ...patch, actualizado: ahora() } : e)));
  };
  const crearEscenario = () => {
    // Sin escenario guardado, lo que el slider tenía pendiente queda en el nuevo.
    const e = escenarioNuevo(esc.virtual && hayBorrador() ? { cambios: cambiosConBorrador() } : {});
    const lista = escenariosAlDia();
    setBorrador({});
    guardar([...lista, e]); setSelId(e.id); setEditarEsc(true); setPaso("ajustar");
  };
  const duplicarEscenario = () => {
    if (esc.virtual) return;
    const lista = escenariosAlDia();
    const actual = lista.find((x) => x.id === selId) || esc;
    const e = { ...JSON.parse(JSON.stringify(actual)), id: uid(), nombre: nombreLibre(tx(`${esc.nombre} (copia)`, `${esc.nombre} (copy)`)), creado: ahora(), actualizado: ahora() };
    setBorrador({});
    guardar([...lista, e]); setSelId(e.id); setEditarEsc(true);
  };
  const elegirEscenario = (id) => {
    if (hayBorrador()) { if (esc.virtual) actualizar({ cambios: cambiosConBorrador() }); else guardar(escenariosAlDia()); setBorrador({}); }
    setSelId(id); setMesFoco(null); setEditarEsc(false);
  };
  const borrarEscenario = async () => {
    if (!esc || !(await confirmar(tx(`¿Borrar el escenario «${esc.nombre}»?`, `Delete the scenario "${esc.nombre}"?`), { peligro: true, si: tx("Borrar", "Delete") }))) return;
    const resto = escenarios.filter((e) => e.id !== selId);
    guardar(resto); setSelId(null);
  };

  const base = useMemo(() => construirBase(user), [user]);
  // Escenarios guardados con claves viejas (posición) → claves estables.
  const mapaViejo = useMemo(() => { const m = {}; base.forEach((b) => { if (b.oldKey) m[b.oldKey] = b.key; }); return m; }, [base]);
  const cambios = useMemo(() => cambiosRaw.map((c) => (c.ref && mapaViejo[c.ref] && !base.some((b) => b.key === c.ref) ? { ...c, ref: mapaViejo[c.ref] } : c)).map(montoPorCapital), [cambiosRaw, mapaViejo, base]);
  // ═══ 28-oct-2026 (Santiago: "si apago y prendo un gasto en las secciones también desaparece del año
  // futuro… ¿qué pasa si quiero proyectar un futuro diferente?"). Cada escenario tiene sus interruptores:
  //   esc.activos[key] = true/false → decisión del usuario en ESTE escenario (manda sobre todo)
  //   esc.conocidos = claves que existían al crear el escenario → lo que aparezca después en tus datos
  //   no se cuela solo: queda en «Nuevos en tus datos de hoy» hasta que decidas.
  const activos = esc?.activos || {};
  const conocidos = esc?.conocidos ? new Set(esc.conocidos) : null;
  const esNuevoHoy = (b) => !!conocidos && !conocidos.has(b.key) && !(b.oldKey && conocidos.has(b.oldKey)) && activos[b.key] === undefined && (Number(b.ref?.desdeAnio) || 0) !== Number(año);
  const incluido = (b) => {
    if (activos[b.key] !== undefined) return !!activos[b.key];
    if (cambios.some((c) => c.tipo === "continua" && c.ref === b.key)) return true;
    // 29-dic-2026: lo que dijiste que empieza justo en este año (p. ej. el arriendo de un local desde marzo de 2027) entra solo.
    // Codex #260: lo que está apagado (sim: false) sigue apagado hasta que lo prendas.
    if ((Number(b.ref?.desdeAnio) || 0) === Number(año) && b.ref?.sim !== false) return true;
    if (esNuevoHoy(b)) return false;
    return !b.vig?.termina;
  };
  const incluidosSet = useMemo(() => new Set(base.filter(incluido).map((b) => b.key)), [base, esc]);
  // 29-dic-2026 (Santiago: «en Patrimonio puse que un activo lo vendo en 2027… Año entrante debía mostrarme el saldo a favor
  // y con ese saldo definir qué hacer»). Las ventas estimadas de este año y lo que el escenario decide con esa plata.
  const cfgVentas = useMemo(() => esc?.ventas || {}, [esc]);
  const activosAnio = useMemo(() => activosDelAnio(user, año, base, (m) => aBase(m, user?.trm || 4200), cfgVentas), [user, año, base, cfgVentas]);
  const ventas = useMemo(() => activosAnio.filter((a) => a.estado !== "sigue"), [activosAnio]);
  // 29-dic-2026 (Santiago: «un activo… ¿debería tener de una vez pegado a él sus deudas, gastos e ingresos?»). Lo conectado a un
  // activo se ve y se ajusta dentro de su bloque (sección A); la sección B queda con lo que no depende de un activo.
  const clavesDeActivo = useMemo(() => new Set(activosAnio.flatMap((a) => [...a.ligados.map((l) => l.key), ...a.deudas.map((d) => d.key)])), [activosAnio]);
  const filasEsc = useMemo(() => aplicarVentas(aplicarCambios(base, cambios, año, incluidosSet), ventas, cfgVentas), [base, cambios, año, incluidosSet, ventas, cfgVentas]);
  const deudasParaPagar = useMemo(() => base.filter((b) => b.kind === "deu" && incluidosSet.has(b.key)).map((b) => ({ key: b.key, nombre: b.nombre, saldo: (Number(b.ref?.mt) || 0) * aBase(b.ref?.moneda, user?.trm || 4200) })), [base, incluidosSet, user]);
  const renderLigados = (v) => {
    const keys = [...v.ligados.map((l) => l.key), ...v.deudas.map((d) => d.key)];
    const rows = keys.map((k) => filas.find((f) => f.key === k) || (() => { const b = excluidos.find((x) => x.key === k); return b ? { ...b, excluido: true, meses: MESES.map(() => 0) } : null; })()).filter(Boolean);
    if (!rows.length) return null;
    const signo = { ing: 1, gas: -1, deu: -1 };
    // Vendido o vencido: lo suyo se ve tachado desde el mes de la venta, sin controles (ya no hay nada que ajustar).
    if (v.estado !== "sigue") return (
      <div style={{ marginTop: 8, padding: "6px 12px", borderRadius: R.md, border: `1px solid ${C.border}` }}>
        {rows.map((f) => { const antes = f.meses.slice(0, v.mes - 1).reduce((a, x) => a + x, 0); return (
          <div key={f.key} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "4px 0", ...F.caption }}>
            <span><span style={{ ...F.label, color: colorK[f.kind], marginRight: 6 }}>{kindL[f.kind]}</span><span style={{ textDecoration: "line-through" }}>{f.nombre}</span> · {f.vendido?.pagada === false || (f.kind === "deu" && !f.vendido) ? tx("sigue (la venta no alcanza)", "continues") : tx(`se apaga desde ${mesL(v.mes).toLowerCase()}`, `off from ${mesL(v.mes)}`)}</span>
            <span style={F.mono}>{antes > 0.5 ? tx(`${fm(antes)} antes de la venta`, `${fm(antes)} before the sale`) : "—"}</span>
          </div>); })}
      </div>
    );
    const neto = rows.filter((f) => !f.excluido).reduce((a, f) => a + signo[f.kind] * f.meses.reduce((x, y) => x + y, 0), 0);
    return (
      <div style={{ marginTop: 8, padding: "2px 12px 8px", borderRadius: R.md, border: `1px solid ${C.border}` }}>
        {rows.map((f) => <div key={f.key}><span style={{ ...F.label, color: colorK[f.kind] }}>{kindL[f.kind]}</span>{renderFila(f)}</div>)}
        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, paddingTop: 8, borderTop: `1px solid ${C.border}` }}>
          <span style={{ ...F.body, fontWeight: 600, color: C.text }}>{neto >= 0 ? tx(`Te deja en ${año}`, `Leaves you in ${año}`) : tx(`Te cuesta en ${año}`, `Costs you in ${año}`)}</span>
          <span style={{ ...F.mono, fontWeight: 600, color: neto >= 0 ? C.ok : C.danger }}>{fm(Math.abs(neto) / 12)}{tx("/mes", "/mo")} <span style={F.caption}>· {fm(Math.abs(neto))} {tx("en el año", "for the year")}</span></span>
        </div>
      </div>
    );
  };
  const tarjetasVenta = (soloResumen) => <VentaEnAnio renderLigados={soloResumen ? null : renderLigados} activos={activosAnio} cfg={cfgVentas} año={año} deudas={deudasParaPagar} soloResumen={soloResumen} onChange={(v) => actualizar({ ventas: v, cambios })} />;
  const filas = filasEsc;
  // 10-dic-2026 (Santiago: "hacen lo mismo pero funcionan diferente; eso está confuso"). Un solo
  // mecanismo: el slider de cada fila ES «cambia desde enero» y se guarda en el escenario como un
  // cambio más. Mientras se arrastra, el valor vive en `borrador`; medio segundo después se guarda.
  const [borrador, setBorrador] = useState({});
  const [conectando, setConectando] = useState(null); // clave de la fila que se está conectando a un activo
  // Los cambios del escenario con lo que el slider aún no ha guardado (Codex #263: se usa también antes de crear,
  // duplicar o cambiar de escenario, para que el guardado diferido no borre el escenario nuevo).
  const cambiosConBorrador = () => {
    let lista = [...cambios];
    Object.keys(borrador).forEach((key) => {
      const v = Math.round(Number(borrador[key]) || 0);
      const b = base.find((x) => x.key === key);
      if (!b) return;
      const c = lista.find((x) => x.ref === key && x.tipo === "cambia");
      const igual = Math.abs(v - (b.montoTipico || 0)) < 1;
      if (c) lista = (igual && (Number(c.desdeMes) || 1) <= 1) ? lista.filter((x) => x !== c) : lista.map((x) => (x === c ? { ...x, monto: v, modo: "monto", base: Math.round(b.montoTipico || 0) } : x));
      else if (!igual) lista.push({ id: uid(), tipo: "cambia", kind: b.kind, ref: key, nombre: b.nombre, desdeMes: 1, monto: v, modo: "monto", base: Math.round(b.montoTipico || 0) });
    });
    return lista;
  };
  const hayBorrador = () => Object.keys(borrador).length > 0;
  // Lista de escenarios con lo pendiente del slider ya guardado en el escenario abierto.
  const escenariosAlDia = () => (hayBorrador() && !esc.virtual ? escenarios.map((x) => (x.id === selId ? { ...x, cambios: cambiosConBorrador(), actualizado: ahora() } : x)) : escenarios);
  useEffect(() => {
    const ks = Object.keys(borrador);
    if (!ks.length) return undefined;
    const t = setTimeout(() => {
      actualizar({ cambios: cambiosConBorrador() });
      setBorrador({});
    }, 500);
    return () => clearTimeout(t);
  }, [borrador]);
  const nuevosHoy = base.filter(esNuevoHoy);
  const excluidos = base.filter((b) => !incluidosSet.has(b.key) && !esNuevoHoy(b));
  // Al primer toque se guarda la foto completa (qué cuenta y qué no): desde ahí, apagar algo en el
  // simulador o en Egresos ya no mueve este escenario.
  const setActivo = (keys, val) => {
    const foto = Object.fromEntries(base.filter((b) => !esNuevoHoy(b)).map((b) => [b.key, incluido(b)]));
    actualizar({ activos: { ...foto, ...activos, ...Object.fromEntries(keys.map((k) => [k, val])) }, conocidos: [...new Set([...(esc?.conocidos || base.map((b) => b.key)), ...keys])], cambios });
  };
  // Escenario viejo sin «conocidos»: no se escribe nada al abrirlo; la foto de hoy se guarda con el
  // primer interruptor que toques (setActivo), y los ajustes migrados se guardan con el siguiente cambio.
  const impFut = useMemo(() => impuestoAnual(usuarioFuturo(user, filas)), [user, filas]);

  // Hoy: la misma base, en el año en curso, con el impuesto de hoy.
  // 11-oct-2026 (Santiago: "de dónde me gasto yo hoy 115M, no me da"). "Hoy"
  // usaba la proyección a 12 meses completos: las pensiones que en 2026 corren
  // oct–dic contaban como todo el año. Ahora es 2026 tal como fue.
  const filasHoy = useMemo(() => base.filter((b) => !b.vig?.apagado).map((b) => ({ ...b, meses: b.porMesReal(añoHoy), origen: "hoy" })), [base, añoHoy]);
  const impHoy = useMemo(() => impuestoAnual(usuarioFuturo(user, filasHoy)), [user, filasHoy]);
  // Renta que se paga de un golpe: en el año simulado, la de año−1 (Calculadora de declaración);
  // hoy, la de la declaración del año pasado. Por titular (persona natural y sociedades).
  // EE. UU. (3-nov-2026): lo que no retiene la nómina se paga en 4 pagos estimados
  // del MISMO año (Form 1040-ES), así que sale del impuesto del escenario, no del de hoy.
  const pagoFut = useMemo(() => (esUS()
    ? pagosDeclaracion(user.owners, {}, impFut.detalle, año)
    : pagosDeclaracion(user.owners, user._calRef || {}, impHoy.detalle, año - 1)), [user, impHoy, impFut, año]);
  const pagoHoy = useMemo(() => pagosDeclaracion(user.owners, user._calRefHoy || {}, impHoy.detalle, añoHoy - 1), [user, impHoy, añoHoy]);
  const hoy = useMemo(() => cuadro(filasHoy, MESES.map((_, i) => i), impHoy, pagoHoy.porMes), [filasHoy, impHoy, pagoHoy]);
  const porMesHoy = useMemo(() => MESES.map((_, i) => cuadro(filasHoy, [i], impHoy, pagoHoy.porMes)), [filasHoy, impHoy, pagoHoy]);

  // Mes típico futuro: desde el último cambio hasta diciembre.
  const mesRegimen = cambios.reduce((m, c) => (c.unPago || c.tipo === "unPago" ? m : Math.max(m, Number(c.desdeMes) || 1)), 1);
  const idxRegimen = MESES.map((_, i) => i).filter((i) => i + 1 >= mesRegimen);
  const tipico = useMemo(() => cuadro(filas, idxRegimen, impFut, pagoFut.porMes), [filas, idxRegimen.join(","), impFut, pagoFut]);
  const porMes = useMemo(() => MESES.map((m, i) => ({ mes: m.v, ...cuadro(filas, [i], impFut, pagoFut.porMes) })), [filas, impFut, pagoFut]);
  // 10-dic-2026 (Santiago: "no muestra la barra de bienestar financiero"). La misma barra de Este año,
  // medida con el año simulado (con cambios y sliders): la franja del mes es el mes típico y la del año,
  // el promedio de los 12 meses.
  const metFut = useMemo(() => {
    if (esUS()) return null;
    const u = usuarioFuturo(user, filas);
    const año12 = metricasPromedioAño({ ingresos: u.ingresos, gastos: u.gas, deudas: u.deu, inv: u.inv, trm: user.trm }, { retencionMensual: impFut.rete / 12, impuestoNeto: impFut.neto / 12, trm: user.trm });
    const idx = mesFoco ? [mesFoco - 1] : (idxRegimen.length ? idxRegimen : MESES.map((_, i) => i));
    const prom = (k) => idx.reduce((t, i) => t + (Number(año12.meses[i]?.[k]) || 0), 0) / idx.length;
    const ip = prom("ip"), ob = prom("ob"), fl = prom("fl"), obEsencial = prom("obEsencial") || ob;
    const mes = { ip, ob, fl, obEsencial, patrimonioNeto: año12.patrimonioNeto };
    return { mes: { ...mes, nivel: nivelLibertad(mes) }, año: año12, mesMedido: idx[0] + 1 };
  }, [user, filas, impFut, idxRegimen.join(","), mesFoco]);
  const foco = mesFoco ? porMes[mesFoco - 1] : null;
  const vista = foco || tipico;
  const maxAbs = Math.max(1, ...porMes.map((m) => Math.abs(m.queda)));
  // 14-dic-2026 (Santiago: «yo no pago cada mes… pago mis declaraciones cada año»). En Colombia la retención no es un pago
  // tuyo cada mes: te la descuentan antes de pagarte. Se muestra lo que te llega y, como impuesto, solo la declaración.
  const co = !esUS();
  const llega = (m) => (co ? m.ingresos - (m.retencion || 0) : m.ingresos);
  const sale = (m) => (co ? m.egresos : m.egresos + (m.retencion || 0));
  const maxQueda = Math.max(1, ...porMes.map((m) => Math.abs(m.queda)));
  // Qué pasa en cada mes: lo que entra, termina o cambia justo ahí.
  const eventosMes = useMemo(() => {
    const ev = MESES.map(() => []);
    const nombreDe = (c) => c.tipo === "nuevo" ? (c.nombre || tx("Nuevo", "New")) : (filas.find((f) => f.key === c.ref)?.nombre || base.find((b) => b.key === c.ref)?.nombre || "—");
    cambios.forEach((c) => {
      const d = Number(c.desdeMes) || 1;
      if (c.tipo === "nuevo" && c.unPago) {
        if (d >= 1 && d <= 12) ev[d - 1].push({ tipo: "cambia", texto: tx(`pago de una vez: ${nombreDe(c)} (${fm(c.monto)})`, `one-time payment: ${nombreDe(c)} (${fm(c.monto)})`) });
      } else if (c.tipo === "nuevo") {
        if (d >= 1 && d <= 12) ev[d - 1].push({ tipo: "entra", texto: tx(`entra ${nombreDe(c)} (${fm(c.monto)}/mes)`, `${nombreDe(c)} starts (${fm(c.monto)}/mo)`) });
        const h = Number(c.hastaMes) || 12;
        if (h < 12) ev[h].push({ tipo: "sale", texto: tx(`termina ${nombreDe(c)}`, `${nombreDe(c)} ends`) });
      } else if (c.tipo === "meses") {
        if (d >= 2 && d <= 12) ev[d - 1].push({ tipo: "entra", texto: tx(`arranca ${nombreDe(c)}`, `${nombreDe(c)} starts`) });
        const h = Number(c.hastaMes) || 12;
        if (h < 12) ev[h].push({ tipo: "sale", texto: tx(`termina ${nombreDe(c)}`, `${nombreDe(c)} ends`) });
      } else if (c.tipo === "unPago") {
        const mp = Math.min(12, Math.max(1, Number(c.mes) || 12));
        ev[mp - 1].push({ tipo: "cambia", texto: tx(`pago de una vez: ${nombreDe(c)} (${fm(c.monto)})`, `one-time payment: ${nombreDe(c)} (${fm(c.monto)})`) });
      } else if (c.tipo === "termina") {
        if (d >= 2 && d <= 12) ev[d - 1].push({ tipo: "sale", texto: tx(`termina ${nombreDe(c)}`, `${nombreDe(c)} ends`) });
      } else if (c.tipo === "cambia") {
        if (d >= 2 && d <= 12) ev[d - 1].push({ tipo: "cambia", texto: tx(`${nombreDe(c)} pasa a ${fm(c.monto)}/mes`, `${nombreDe(c)} changes to ${fm(c.monto)}/mo`) });
      }
    });
    // Ítems de hoy que se agotan dentro del año (créditos que se pagan, contratos que acaban)
    // y pagos de una sola vez, agrupados para no hacer ruido.
    const tocado = new Set(cambios.flatMap((c) => [c.ref, c.id]));
    const unaVez = MESES.map(() => []);
    filas.forEach((f) => {
      if (tocado.has(f.key)) return;
      const ms = f.meses || [];
      const activos = ms.filter((v) => v > 0).length;
      if (activos === 0) return;
      if (activos === 1) { unaVez[ms.findIndex((v) => v > 0)].push(f); return; }
      for (let i = 1; i < 12; i++) {
        if (ms[i - 1] > 0 && !(ms[i] > 0)) ev[i].push({ tipo: "sale", texto: tx(`${f.nombre} ya no cuenta (${f.kind === "deu" ? "crédito pagado" : "termina"})`, `${f.nombre} no longer counts (${f.kind === "deu" ? "loan paid off" : "ends"})`) });
        if (!(ms[i - 1] > 0) && ms[i] > 0) ev[i].push({ tipo: "entra", texto: tx(`arranca ${f.nombre} (${fm(ms[i])}/mes)`, `${f.nombre} starts (${fm(ms[i])}/mo)`) });
      }
    });
    unaVez.forEach((lista, i) => {
      if (!lista.length) return;
      const tot = lista.reduce((a, f) => a + (f.meses[i] || 0), 0);
      ev[i].push({ tipo: "cambia", texto: tx(`${lista.length === 1 ? "pago de una vez" : lista.length + " pagos de una vez"} (${fm(tot)}): ${lista.map((f) => f.nombre).join(", ")}`, `${lista.length === 1 ? "one-time payment" : lista.length + " one-time payments"} (${fm(tot)}): ${lista.map((f) => f.nombre).join(", ")}`) });
    });
    return ev;
  }, [cambios, filas, base]);
  // Acumulado del año y curva de patrimonio (12-oct-2026, Santiago: "ver el
  // acumulado de ingresos, saldo a favor y gastos por año, y la curva de
  // crecimiento del patrimonio con ese sobrante o pérdida cada mes").
  const anual = useMemo(() => {
    const sum = (k) => porMes.reduce((a, m) => a + m[k], 0);
    return { ingresos: sum("ingresos"), gastos: sum("gastos"), cuotas: sum("cuotas"), impuestos: sum("impuesto") + sum("retencion"), ret: sum("retencion"), decl: sum("impuesto"), queda: sum("queda"), positivos: porMes.filter((m) => m.queda >= 0).length };
  }, [porMes]);
  const anualHoy = useMemo(() => {
    const sum = (k) => porMesHoy.reduce((a, m) => a + m[k], 0);
    return { ingresos: sum("ingresos"), gastos: sum("gastos"), cuotas: sum("cuotas"), impuestos: sum("impuesto") + sum("retencion"), ret: sum("retencion"), decl: sum("impuesto"), queda: sum("queda") };
  }, [porMesHoy]);
  const snap = useMemo(() => snapshotPatrimonio(usuarioEnBase(user)), [user]);
  const amortMes = useMemo(() => estimarAmortizacionAnual(usuarioEnBase(user).deudas, user.trm) / 12, [user]);
  const curvaPat = useMemo(() => {
    let pat = snap.patrimonioNeto, acum = 0;
    const pts = [{ m: tx("Hoy", "Today"), pat, queda: 0, amort: 0, acum: 0 }];
    porMes.forEach((m) => {
      const amort = Math.min(amortMes, Math.max(0, m.cuotas)); // si ya no hay cuotas, no baja deuda
      pat += m.queda + amort; acum += m.queda;
      pts.push({ m: mesL(m.mes).slice(0, 3), pat: Math.round(pat), queda: Math.round(m.queda), amort: Math.round(amort), acum: Math.round(acum) });
    });
    return pts;
  }, [porMes, snap, amortMes]);
  const patFin = curvaPat[curvaPat.length - 1].pat;
  const mesesIguales = porMes.every((m) => Math.abs(m.queda - porMes[0].queda) < 1 && Math.abs(m.ingresos - porMes[0].ingresos) < 1);

  // ─── Cambios: alta / baja ─────────────────────────────────────────────
  const agregarCambio = (c) => { actualizar({ cambios: [...cambios, { id: uid(), ...c }] }); setForm(null); };
  const quitarCambio = (id) => actualizar({ cambios: cambios.filter((c) => c.id !== id) });

  const owners = user.owners || [];
  const kindL = { ing: tx("ingreso", "income"), gas: tx("gasto", "expense"), deu: tx("deuda", "debt") };
  // Plural del grupo ("ingresos · 4"). En español es kindL + "s", como antes.
  const kindPl = { ing: tx("ingresos", "income"), gas: tx("gastos", "expenses"), deu: tx("deudas", "debts") };
  const colorK = { ing: C.ok, gas: C.danger, deu: C.warn };

  // ─── UI ───────────────────────────────────────────────────────────────
  const card = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: R.lg, padding: 22, marginBottom: 16 };
  // 4-nov-2026 (Santiago: "toda esta página es muy pesada; la información está
  // bien, se trata de separarla por temas, darle títulos a cada sección"). Cada
  // tema va en su propia tarjeta con número, título-pregunta y una línea de qué
  // muestra. Arriba los resultados (1–4); abajo, aparte, lo que se edita (5–6).
  const Sec = ({ n, titulo, sub }) => (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontSize: 12, color: C.subtle, fontWeight: 600, marginBottom: 2 }}>{n}</div>
      <div style={{ fontSize: 20, fontWeight: 600, color: C.text, letterSpacing: "-0.01em" }}>{titulo}</div>
      {sub && <div style={{ ...F.caption, marginTop: 2 }}>{sub}</div>}
    </div>
  );
  const Grupo = ({ titulo, sub }) => (
    <div style={{ margin: "32px 0 12px", paddingBottom: 8, borderBottom: `1px solid ${C.border}` }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: C.muted }}>{titulo}</div>
      {sub && <div style={F.caption}>{sub}</div>}
    </div>
  );
  const input = { background: C.raised, border: `1px solid ${C.border}`, borderRadius: R.md, color: C.text, padding: "8px 10px", fontSize: 13, width: "100%", boxSizing: "border-box" };
  const btn = (primary) => ({ background: primary ? C.accent : C.raised, color: primary ? "#fff" : C.text, border: `1px solid ${primary ? C.accent : C.border}`, borderRadius: R.md, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer" });
  const Celda = ({ etiqueta, valor, color, tenue }) => (
    <div style={{ minWidth: 110 }}>
      <div style={F.label}>{etiqueta}</div>
      <div style={{ ...F.mono, color, opacity: tenue ? 0.85 : 1 }}>{fm(valor)}</div>
    </div>
  );

  // Fila individual de la base (ingreso, gasto o deuda), reutilizada por categoría.
  const Interruptor = ({ on, onClick, titulo }) => (
    <button type="button" onClick={onClick} title={titulo} aria-pressed={on}
      style={{ width: 34, height: 20, borderRadius: 999, border: "none", cursor: "pointer", padding: 2, flexShrink: 0, background: on ? C.ok : C.border, display: "flex", justifyContent: on ? "flex-end" : "flex-start", transition: "all .15s" }}>
      <span style={{ width: 16, height: 16, borderRadius: 999, background: "#fff", boxShadow: "0 1px 2px rgba(0,0,0,.3)", display: "block" }} />
    </button>
  );
  const motivoExcluido = (f) => activos[f.key] === false ? tx(`apagado en este escenario`, "turned off in this scenario")
    : f.vig?.apagado ? tx("apagado en el simulador de hoy · tócalo para contarlo en " + año, `turned off in today's simulator · tap it to count it in ${año}`)
    : f.vig?.termina ? tx(`terminó en ${mesL(f.vig.hasta).toLowerCase()} de ${añoHoy} · tócalo si sigue en ${año}`, `ended in ${mesL(f.vig.hasta)} ${añoHoy} · tap it if it continues in ${año}`) : tx("no cuenta", "doesn't count");
  // Valor y mes con que arranca «Un solo pago en el año»: lo que ya pagas en el año (o el pago único de hoy) y su mes.
  const unPagoInicial = (f) => {
    const tot = (f.meses || []).reduce((s, v) => s + v, 0);
    const conMonto = (f.meses || []).map((v, i) => (v > 0.5 ? i + 1 : 0)).filter(Boolean);
    const esUnico = f.ref && getFrecuencia(f.ref) === "unico";
    const monto = esUnico ? getMonto(f.ref) * aBase(f.ref.moneda, user?.trm || 4200) : (pagoDe(f, año) || conMonto.length === 1 ? tot : f.montoTipico * 12);
    const mes = Number(f.ref?.mesPago) || (conMonto.length === 1 ? conMonto[0] : (esUnico ? (rangoEfectivo(f.ref)?.desde || 12) : 12));
    return { monto: Math.round(monto || 0), mes };
  };
  const renderFila = (f) => { const k = f.kind;
                  if (f.excluido) return (
                    <div key={f.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: `1px solid ${C.border}`, opacity: 0.55, flexWrap: "wrap" }}>
                      <Interruptor on={false} onClick={() => setActivo([f.key], true)} titulo={tx(`Contar en ${año}`, `Count in ${año}`)} />
                      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                        <div style={{ ...F.body, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textDecoration: "line-through" }}>{f.nombre} <span style={F.caption}>· {catTxt(f.cat)}</span></div>
                        <div style={F.caption}>{motivoExcluido(f)}</div>
                      </div>
                      <div style={{ ...F.mono, color: C.muted, whiteSpace: "nowrap" }}>{(() => { const p = pagoDe(f, año); return <>{fm(f.montoTipico * (p ? p.factor : 1))}{sufijoPago(p)}</>; })()}</div>
                    </div>
                  );
                  const anual = f.meses.reduce((s, v) => s + v, 0);
                  const c = f.cambio;
                  const editando = form && form.tipo !== "nuevo" && form.ref === f.key;
                  const estado = !c ? null
                    : c.tipo === "termina" ? (Number(c.desdeMes) <= 1 ? tx("no cuenta en todo el año", "doesn't count all year") : tx(`cuenta hasta ${mesL(Number(c.desdeMes) - 1).toLowerCase()}, después termina`, `counts through ${mesL(Number(c.desdeMes) - 1)}, then ends`))
                    : c.tipo === "meses" ? tx(`cuenta solo de ${mesL(Number(c.desdeMes) || 1).toLowerCase()} a ${mesL(Number(c.hastaMes) || 12).toLowerCase()} de ${año}`, `counts only ${mesL(Number(c.desdeMes) || 1)} to ${mesL(Number(c.hastaMes) || 12)} ${año}`)
                    : c.tipo === "cambia" && pagoDe(f, año) ? tx(`lo cambiaste: ahora ${fm(Number(c.monto) * pagoDe(f, año).factor)}${sufijoPago(pagoDe(f, año))}`, `you changed it: now ${fm(Number(c.monto) * pagoDe(f, año).factor)}${sufijoPago(pagoDe(f, año))}`)
                    : c.tipo === "cambia" ? `${tx(`pasa a ${fm(c.monto)}/mes desde ${mesL(c.desdeMes).toLowerCase()}`, `changes to ${fm(c.monto)}/mo from ${mesL(c.desdeMes)}`)}${c.modo === "capital" && rentaDe(c.capital, c.tasa, c.tasaModo) > 0 ? ` (${fm(Number(c.capital))} × ${fmtTasa(c.tasa)} ${anualMensualTxt(c.tasaModo)})` : ""}`
                    : c.tipo === "unPago" ? tx(`un solo pago de ${fm(Number(c.monto) || 0)} en ${mesL(Number(c.mes) || 12).toLowerCase()} de ${año}`, `one payment of ${fm(Number(c.monto) || 0)} in ${mesL(Number(c.mes) || 12)} ${año}`)
                    : c.tipo === "continua" ? tx(`sigue en ${año}`, `continues in ${año}`) : "";
                  return (
                    <div key={f.key} style={{ padding: "8px 0", borderTop: `1px solid ${C.border}`, background: editando ? Cα.accent08 : "transparent", borderRadius: editando ? R.md : 0, paddingLeft: editando ? 8 : 0, paddingRight: editando ? 8 : 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        {f.origen !== "nuevo" && <Interruptor on onClick={() => setActivo([f.key], false)} titulo={tx(`No contar en ${año}`, `Don't count in ${año}`)} />}
                        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                          <div style={{ ...F.body, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.nombre} <span style={F.caption}>· {catTxt(f.cat)}</span></div>
                          {/* 11-oct-2026 (Santiago: "¿cuánto es entonces mi arriendo?").
                              Con un cambio aplicado, primero el valor que rige en el año
                              futuro; el supuesto anterior, tachado y en pequeño. */}
                          {c && c.tipo !== "continua" ? (
                            <div style={F.caption}>
                              {/* 21-oct-2026 (Santiago: "no vemos el capital de esa inversión").
                                  Con cambio aplicado también se ve el capital: el del cambio si
                                  se cambió por capital × tasa; si no, el del ítem con la tasa
                                  implícita del nuevo monto. */}
                              {(() => {
                                const capC = c.tipo === "cambia" && c.modo === "capital" && Number(c.capital) > 0 ? Number(c.capital) : 0;
                                const cap = capC || Number(f.capital) || 0;
                                if (!(cap > 0)) return null;
                                const mensual = anual / 12;
                                const tasaImpl = cap > 0 && mensual > 0 ? (mensual * 12 / cap) * 100 : 0;
                                const tasaTxt = capC ? `${fmtTasa(c.tasa)} ${anualMensualTxt(c.tasaModo)}` : tx(`${fmtTasa(tasaImpl)} anual implícito`, `${fmtTasa(tasaImpl)} implied yearly`);
                                return <>Capital <b style={{ color: C.text }}>{fm(cap)}</b> × {tasaTxt} → </>;
                              })()}
                              {(() => { const p = pagoDe(f, año); return p ? (<>
                                <b style={{ color: C.text }}>{fm(anual / p.n)}{sufijoPago(p)}</b> · {f.supuesto}
                                <span style={{ marginLeft: 8, textDecoration: "line-through", opacity: 0.7 }}>{tx(`antes ${fm(f.montoTipico * p.factor)}`, `was ${fm(f.montoTipico * p.factor)}`)}</span>
                              </>) : (<>
                              <b style={{ color: C.text }}>{tx(`${fm(anual / 12)}/mes en ${año}`, `${fm(anual / 12)}/mo in ${año}`)}</b> · {tx(`${fm(anual)} en el año`, `${fm(anual)} for the year`)}
                              <span style={{ marginLeft: 8, textDecoration: "line-through", opacity: 0.7 }}>{tx(`antes ${fm(f.montoTipico)}/mes`, `was ${fm(f.montoTipico)}/mo`)}</span>
                              </>); })()}
                            </div>
                          ) : (
                            <div style={F.caption}>
                              {f.capital > 0 && f.tasa > 0 ? <>Capital <b style={{ color: C.text }}>{fm(f.capital)}</b> × {fmtTasa(f.tasa)} {anualMensualTxt(f.tasaModo)} → </> : ""}
                              {pagoDe(f, año) ? f.supuesto : <>{tx(`${fm(f.montoTipico)}/mes · ${fm(anual)} en ${año}`, `${fm(f.montoTipico)}/mo · ${fm(anual)} in ${año}`)}{f.supuesto ? ` · ${f.supuesto}` : (f.meses.every((v) => v > 0) ? tx(" · todo el año", " · all year") : "")}</>}
                            </div>
                          )}
                          {/* 29-dic-2026 (Santiago, renta de Orlando: «me salió un valor muy diferente… lo tuve que deshacer»). Si el valor de
                              tus datos cambió después de guardar el cambio en el escenario, se avisa y se puede volver al de hoy. */}
                          {c && c.tipo === "cambia" && c.base != null && c.base !== "" && Number.isFinite(Number(c.base)) && Math.abs(Number(c.base) - (f.montoTipico || 0)) >= 1 && (
                            <div role="note" style={{ marginTop: 4, padding: "6px 10px", borderRadius: R.md, border: `1px solid ${C.warn}`, ...F.caption, color: C.text }}>
                              {tx(`En este escenario lo cambiaste a ${fm(Number(c.monto) || 0)}/mes cuando en tus datos era ${fm(Number(c.base))}. Hoy en tus datos es ${fm(f.montoTipico || 0)}/mes.`, `In this scenario you set it to ${fm(Number(c.monto) || 0)}/mo when your data said ${fm(Number(c.base))}. Today your data says ${fm(f.montoTipico || 0)}/mo.`)}{" "}
                              <button type="button" onClick={() => quitarCambio(c.id)} style={{ background: "none", border: "none", color: C.accent, cursor: "pointer", fontSize: 12, padding: "2px 0", fontWeight: 600 }}>{tx("Usar el de hoy", "Use today's")}</button>
                            </div>
                          )}
                          {f.ref && !clavesDeActivo.has(f.key) && (f.ref.activoId || f.ref.la || f.ref.link) && (
                            <div style={{ ...F.caption, marginTop: 2 }}>{tx("Está conectado a un activo que no aparece en Patrimonio (quizá se borró o es una compra de «Próximos 10 años»). Puedes conectarlo a otro.", "Linked to an asset that isn't in Net worth.")}</div>
                          )}
                          {/* 29-dic-2026: conectar a un activo desde aquí (se guarda en tus datos: Ingresos, Egresos o Deudas). */}
                          {onConectar && f.ref && f.origen !== "nuevo" && !clavesDeActivo.has(f.key) && activosAnio.length > 0 && (
                            conectando === f.key ? (
                              <div style={{ marginTop: 6, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                                <select style={{ ...input, width: "auto", minWidth: 200 }} defaultValue="" aria-label={tx(`Conectar ${f.nombre} a un activo`, `Link ${f.nombre} to an asset`)} onChange={(e) => { if (e.target.value) { onConectar(f.kind, f.ref, e.target.value); setConectando(null); } }}>
                                  <option value="">{tx("Elige el activo", "Choose the asset")}</option>
                                  {activosAnio.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                                </select>
                                <button type="button" onClick={() => setConectando(null)} style={{ background: "none", border: "none", color: C.accent, cursor: "pointer", fontSize: 12 }}>{tx("Cancelar", "Cancel")}</button>
                                <span style={F.caption}>{tx("Se guarda en tus datos: así lo ves pegado al activo aquí y en todo FINPATHIA.", "Saved in your data.")}</span>
                              </div>
                            ) : (
                              <div><button type="button" onClick={() => setConectando(f.key)} style={{ background: "none", border: "none", color: C.accent, cursor: "pointer", fontSize: 12, padding: "4px 0" }}>{tx("Conectar a un activo", "Link to an asset")}</button></div>
                            )
                          )}
                          {f.vendido && (
                            <div style={{ marginTop: 4, display: "inline-flex", padding: "2px 10px", borderRadius: R.pill, background: Cα.warn15, color: C.warn, fontSize: 12, fontWeight: 700 }}>
                              {f.vendido.pagada ? (f.vendido.mes <= 1 ? tx(`se paga con la venta de ${f.vendido.nombre}: no pagas cuota en ${año}`, `paid off with the sale of ${f.vendido.nombre}: no payments in ${año}`) : tx(`se paga con la venta de ${f.vendido.nombre}: su cuota sale hasta ${mesL(f.vendido.mes - 1).toLowerCase()}`, `paid off with the sale of ${f.vendido.nombre}: payments through ${mesL(f.vendido.mes - 1)}`)) : tx(`deja de contar desde ${mesL(f.vendido.mes).toLowerCase()}: vendes ${f.vendido.nombre}`, `stops from ${mesL(f.vendido.mes)}: you sell ${f.vendido.nombre}`)}
                            </div>
                          )}
                          {estado && (
                            <div style={{ marginTop: 4, display: "inline-flex", alignItems: "center", gap: 8, padding: "2px 10px", borderRadius: R.pill, background: Cα.warn15, color: C.warn, fontSize: 12, fontWeight: 700 }}>
                              {estado}
                              <button onClick={() => quitarCambio(c.id)} style={{ background: "none", border: "none", color: C.warn, cursor: "pointer", fontSize: 12, textDecoration: "underline", padding: 0 }}>{tx("deshacer", "undo")}</button>
                            </div>
                          )}
                        </div>
                        {/* 28-oct-2026 (Santiago: "es muy importante hacer más visible la renta o el gasto mensual
                            de cada ítem; solo se ve el capital y el valor mensual es el más importante"). */}
                        {(() => {
                          const mensual = c && c.tipo === "cambia" ? Number(c.monto) || 0 : f.montoTipico;
                          const col = k === "ing" ? C.ok : k === "deu" ? C.warn : C.danger;
                          const p = pagoDe(f, año);
                          return (
                            <div style={{ textAlign: "right", flexShrink: 0, minWidth: 120 }}>
                              <div style={{ ...F.mono, fontSize: 16, fontWeight: 700, color: col, lineHeight: 1.1 }}>{k === "ing" ? "+" : "−"}{fm(p ? mensual * p.factor : mensual)}<span style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>{sufijoPago(p)}</span></div>
                              <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>{tx(`${fm(anual)} en ${año}`, `${fm(anual)} in ${año}`)}</div>
                            </div>
                          );
                        })()}
                        {!c && !editando && (<>
                          <button style={{ ...btn(false), padding: "4px 10px", fontSize: 12 }} onClick={() => setForm({ tipo: "meses", kind: k, ref: f.key, nombre: f.nombre, desdeMes: 1, hastaMes: 12 })}>{tx("Unos meses", "Some months")}</button>
                          <button style={{ ...btn(false), padding: "4px 10px", fontSize: 12 }} onClick={() => setForm({ tipo: "termina", kind: k, ref: f.key, nombre: f.nombre, desdeMes: 7 })}>{tx("Termina", "Ends")}</button>
                          {k !== "deu" && <button style={{ ...btn(false), padding: "4px 10px", fontSize: 12 }} onClick={() => setForm({ tipo: "unPago", kind: k, ref: f.key, nombre: f.nombre, ...unPagoInicial(f) })}>{tx("Un solo pago en el año", "One payment a year")}</button>}
                          {!pagoDe(f, año) && <button style={{ ...btn(false), padding: "4px 10px", fontSize: 12 }} onClick={() => setForm({ tipo: "cambia", kind: k, ref: f.key, nombre: f.nombre, desdeMes: 1, monto: Math.round(f.montoTipico), base: Math.round(f.montoTipico || 0), modo: k === "ing" && f.capital > 0 ? "capital" : "monto", capital: f.capital || "", tasa: f.tasa || "", tasaModo: f.tasaModo || "anual" })}>{tx("Cambia desde un mes", "Changes from a month")}</button>}
                        </>)}
                      </div>
                      {f.origen !== "nuevo" && (!c || c.tipo === "cambia") && (() => {
                        // Pago anual/semestral/trimestral: la barra mueve el pago (en su mes); por dentro se guarda su promedio por mes.
                        const p = pagoDe(f, año); const fac = p ? p.factor : 1;
                        const baseM = Math.round((f.montoTipico || 0) * fac);
                        const actual = Math.round((borrador[f.key] ?? (c ? Number(c.monto) || 0 : f.montoTipico || 0)) * fac);
                        const tope = Math.max(baseM, actual) * 2 || 1000000;
                        const etiqueta = p ? (p.n === 1 ? tx(`Cuánto pagas en ${nombreMes(p.mes).toLowerCase()} de ${año} (un solo pago)`, `How much you pay in ${nombreMes(p.mes)} ${año} (one payment)`) : tx(`Cuánto vale cada pago en ${año}`, `How much each payment is in ${año}`))
                          : c && (Number(c.desdeMes) || 1) > 1 ? tx(`Cuánto al mes desde ${mesF(Number(c.desdeMes))}`, `How much per month from ${mesL(Number(c.desdeMes))}`) : tx(`Cuánto al mes en ${año}`, `How much per month in ${año}`);
                        return (
                          <div style={{ marginTop: 6 }}>
                            <Slider label={etiqueta}
                              base={baseM} value={actual} max={tope} color={k === "ing" ? C.ok : k === "deu" ? C.warn : C.danger} fmt={fm}
                              onChange={(v) => setBorrador((b) => ({ ...b, [f.key]: v / fac }))} />
                          </div>
                        );
                      })()}
                      {editando && (
                        <div style={{ marginTop: 8, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
                          {form.tipo === "meses" ? (<>
                            <div style={{ flex: "1 1 100%", ...F.caption }}>{tx(`¿En qué meses de ${año} cuenta? Fuera de ese rango, en cero.`, `Which months of ${año} does it count? Outside that range, zero.`)}</div>
                            <div style={{ flex: "0 1 140px" }}>
                              <div style={F.label}>{tx("Desde", "From")}</div>
                              <select style={input} value={form.desdeMes} onChange={(e) => setForm({ ...form, desdeMes: Number(e.target.value), hastaMes: Math.max(Number(e.target.value), Number(form.hastaMes) || 12) })}>
                                {MESES.map((m) => <option key={m.v} value={m.v}>{mesL(m.v)}</option>)}
                              </select>
                            </div>
                            <div style={{ flex: "0 1 140px" }}>
                              <div style={F.label}>{tx("Hasta", "To")}</div>
                              <select style={input} value={form.hastaMes} onChange={(e) => setForm({ ...form, hastaMes: Number(e.target.value) })}>
                                {MESES.filter((m) => m.v >= (Number(form.desdeMes) || 1)).map((m) => <option key={m.v} value={m.v}>{mesL(m.v)}</option>)}
                              </select>
                            </div>
                          </>) : form.tipo === "unPago" ? (<>
                            <div style={{ flex: "1 1 100%", ...F.caption }}>{tx(`Se paga una sola vez en ${año}, en el mes que elijas. Los demás meses, en cero.`, `Paid once in ${año}, in the month you choose. Other months, zero.`)}</div>
                            <div style={{ flex: "1 1 160px" }}>
                              <div style={F.label}>{tx(`Valor del pago (${monedaBase()})`, `Payment amount (${monedaBase()})`)}</div>
                              <input style={input} type="number" autoFocus value={form.monto || ""} onChange={(e) => setForm({ ...form, monto: e.target.value })} />
                            </div>
                            <div style={{ flex: "0 1 140px" }}>
                              <div style={F.label}>{tx("En qué mes", "Which month")}</div>
                              <select style={input} value={form.mes} onChange={(e) => setForm({ ...form, mes: Number(e.target.value) })}>
                                {MESES.map((m) => <option key={m.v} value={m.v}>{mesL(m.v)}</option>)}
                              </select>
                            </div>
                          </>) : form.tipo === "termina" ? (
                            <div style={{ flex: "1 1 160px" }}>
                              <div style={F.label}>{tx(`Último mes que cuenta en ${año}`, `Last month it counts in ${año}`)}</div>
                              <select style={input} value={form.desdeMes} onChange={(e) => setForm({ ...form, desdeMes: Number(e.target.value) })}>
                                <option value={1}>{tx(`Ninguno — no cuenta en ${año}`, `None — doesn't count in ${año}`)}</option>
                                {MESES.filter((m) => m.v < 12).map((m) => <option key={m.v} value={m.v + 1}>{mesL(m.v)}</option>)}
                              </select>
                            </div>
                          ) : (<>
                            {/* 11-oct-2026 (Santiago: "esto aquí debería permitir poner el
                                capital y el % de rentabilidad, o el valor"). En ingresos se
                                puede cambiar por capital × tasa o por monto directo. */}
                            {k === "ing" && (
                              <div style={{ flex: "1 1 100%", display: "flex", gap: 6 }}>
                                {[["capital", tx("Capital y % rentabilidad", "Capital and % return")], ["monto", tx("Monto directo", "Direct amount")]].map(([m, l]) => (
                                  <button key={m} type="button" onClick={() => setForm({ ...form, modo: m, monto: m === "capital" && rentaDe(form.capital, form.tasa, form.tasaModo) > 0 ? String(rentaDe(form.capital, form.tasa, form.tasaModo)) : form.monto })}
                                    style={{ ...btn(form.modo === m), padding: "4px 10px", fontSize: 12 }}>{l}</button>
                                ))}
                              </div>
                            )}
                            {k === "ing" && form.modo === "capital" ? (<>
                              <div style={{ flex: "1 1 150px" }}>
                                <div style={F.label}>{tx("Capital invertido", "Capital invested")}</div>
                                <input style={input} type="number" autoFocus value={form.capital || ""} placeholder={ejCapital()}
                                  onChange={(e) => setForm({ ...form, capital: e.target.value, monto: String(rentaDe(e.target.value, form.tasa, form.tasaModo) || form.monto) })} />
                              </div>
                              <div style={{ flex: "0 1 120px" }}>
                                <div style={F.label}>% {anualMensualTxt(form.tasaModo)}</div>
                                <input style={input} type="number" step="0.1" value={form.tasa || ""} placeholder={tx("Ej: 14", "e.g. ") + (esUS() ? "5" : "14")}
                                  onChange={(e) => setForm({ ...form, tasa: e.target.value, monto: String(rentaDe(form.capital, e.target.value, form.tasaModo) || form.monto) })} />
                              </div>
                              <div style={{ flex: "0 1 120px" }}>
                                <div style={F.label}>{tx("Tasa", "Rate")}</div>
                                <select style={input} value={form.tasaModo || "anual"} onChange={(e) => setForm({ ...form, tasaModo: e.target.value, monto: String(rentaDe(form.capital, form.tasa, e.target.value) || form.monto) })}>
                                  <option value="anual">{tx("anual", "yearly")}</option><option value="mensual">{tx("mensual", "monthly")}</option>
                                </select>
                              </div>
                              <div style={{ flex: "1 1 100%", ...F.caption }}>
                                {rentaDe(form.capital, form.tasa, form.tasaModo) > 0
                                  ? <>{fm(Number(form.capital))} × {fmtTasa(form.tasa)} {anualMensualTxt(form.tasaModo)} = <b style={{ color: C.text }}>{fm(rentaDe(form.capital, form.tasa, form.tasaModo))}{tx("/mes", "/mo")}</b> · {fm(rentaDe(form.capital, form.tasa, form.tasaModo) * 12)} {tx("al año", "a year")}{f.capital > 0 ? tx(` · hoy: ${fm(f.capital)} × ${fmtTasa(f.tasa)} = ${fm(f.montoTipico)}/mes`, ` · today: ${fm(f.capital)} × ${fmtTasa(f.tasa)} = ${fm(f.montoTipico)}/mo`) : ""}</>
                                  : tx("Pon capital y tasa y el monto mensual sale solo.", "Enter capital and rate and the monthly amount is calculated for you.")}
                              </div>
                            </>) : (
                              <div style={{ flex: "1 1 160px" }}>
                                <div style={F.label}>{k === "deu" ? tx("Nueva cuota mensual", "New monthly payment") : tx(`Nuevo monto mensual (${monedaBase()})`, `New monthly amount (${monedaBase()})`)}</div>
                                <input style={input} type="number" autoFocus value={form.monto || ""} onChange={(e) => setForm({ ...form, monto: e.target.value })} />
                              </div>
                            )}
                            <div style={{ flex: "0 1 140px" }}>
                              <div style={F.label}>{tx("Desde", "From")}</div>
                              <select style={input} value={form.desdeMes} onChange={(e) => setForm({ ...form, desdeMes: Number(e.target.value) })}>
                                {MESES.map((m) => <option key={m.v} value={m.v}>{mesL(m.v)}</option>)}
                              </select>
                            </div>
                          </>)}
                          <button style={btn(true)} onClick={() => agregarCambio(form)}>{tx("Aplicar", "Apply")}</button>
                          <button style={btn(false)} onClick={() => setForm(null)}>{tx("Cancelar", "Cancel")}</button>
                        </div>
                      )}
                    </div>
                  );
  };

  return (
    <div>
      <PageHeader label={paso === "resultado" ? tx(`Resultado ${año}`, `Result ${año}`) : tx(`Ajusta ${año}`, `Adjust ${año}`)} title={tx("¿Me alcanza con la vida que viene?", "Will my money cover the year ahead?")}
        subtitle={tx(`Tu vida de hoy proyectada a ${año}, con los cambios que sabes que vienen. Tus datos reales no se tocan.`, `Your life today projected to ${año}, with the changes you know are coming. Your real data isn't touched.`)} />

      {/* ── Tu año entrante ── */}
      <div style={card}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between" }}>
          <div style={{ flex: "1 1 320px", minWidth: 0 }}>
            <div style={{ fontSize: 12, color: C.subtle, fontWeight: 600 }}>{tx("Escenario", "Scenario")}</div>
            <div style={{ fontSize: 17, fontWeight: 600, color: C.text, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              {esc.virtual ? tx(`Tu ${año}, igual que hoy (sin guardar)`, `Your ${año}, same as today (not saved)`) : esc.nombre}
              {!esc.virtual && <span style={{ fontSize: 12, fontWeight: 700, padding: "2px 10px", borderRadius: R.pill, color: C.ok, border: `1px solid ${C.ok}` }}>
                {(() => { const t = esc.actualizado || esc.creado; const d = t ? new Date(t) : null; return d && !isNaN(d) ? tx(`✓ Guardado ${d.toDateString() === new Date().toDateString() ? "hoy" : d.toLocaleDateString("es-CO", { day: "numeric", month: "short" })} a las ${d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}`, `✓ Saved ${d.toLocaleString()}`) : tx("✓ Guardado", "✓ Saved"); })()}
              </span>}
            </div>
            <div style={{ ...F.body, marginTop: 4 }}>
              {esc.virtual
                ? tx(`Parte de lo que tienes hoy. No tienes que guardar nada: con tu primer cambio (vender un activo, mover un valor, agregar algo) se guarda solo como «${tx(`Mi ${añoHoy + 1}`, `My ${añoHoy + 1}`)}», y desde ahí cada cambio queda guardado.`, `It starts from what you have today. Your first change saves it automatically, and every change after that is saved.`)
                : (() => {
                    const nV = Object.values(esc.ventas || {}).filter((v) => v && (v.vende || v.noVende || (v.usos || []).length)).length;
                    const partes = [`${cambios.length} ${cambios.length === 1 ? "cambio" : "cambios"}`, nV ? `${nV} ${nV === 1 ? "decisión de venta" : "decisiones de venta"}` : null].filter(Boolean).join(" · ");
                    return tx(`${partes} frente a hoy · año ${esc.año}. Todo lo que cambias se guarda solo en este escenario; tus datos reales no se tocan.`, `${cambios.length} changes from today · ${esc.año}. Everything you change is saved automatically in this scenario.`);
                  })()}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>

            {!esc.virtual && <button style={btn(false)} onClick={duplicarEscenario} title={tx("Copia este escenario para probar otra opción sin perder este", "Copy this scenario to try another option")}>{tx("Duplicar", "Duplicate")}</button>}
            {!esc.virtual && <button style={btn(false)} onClick={() => setEditarEsc((v) => !v)}>{tx("Renombrar", "Rename")}</button>}
            {!esc.virtual && <button style={btn(false)} onClick={borrarEscenario}>{tx("Borrar", "Delete")}</button>}
          </div>
        </div>
        {/* 29-dic-2026 (Santiago: «no es muy claro si se pueden tener varios escenarios de año entrante y uno elegir el que quiere
            revisar»). Todos tus escenarios a la vista; tocas uno y lo revisas. */}
        <div style={{ marginTop: 14 }}>
          <div style={F.label}>{tx(`Tus escenarios (puedes tener varios y elegir cuál revisar)`, `Your scenarios (you can have several and choose which to review)`)}</div>
          <div role="tablist" aria-label={tx("Tus escenarios", "Your scenarios")} style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
            {[{ id: null, nombre: tx("Igual que hoy", "Same as today"), año: null }, ...escenarios].map((e) => {
              const on = (e.id || null) === (esc.virtual ? null : selId);
              return (
                <button key={e.id || "hoy"} type="button" role="tab" aria-selected={on} onClick={() => elegirEscenario(e.id || null)}
                  style={{ ...btn(on), padding: "6px 12px", fontSize: 13, borderRadius: R.pill }}>
                  {e.nombre}{e.año ? ` · ${e.año}` : ""}
                </button>
              );
            })}
            <button type="button" onClick={crearEscenario} style={{ ...btn(false), padding: "6px 12px", fontSize: 13, borderRadius: R.pill, borderStyle: "dashed" }}>{tx("+ Nuevo", "+ New")}</button>
          </div>
        </div>
        {!esc.virtual && editarEsc && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
            <div style={{ flex: "1 1 220px" }}>
              <div style={F.label}>{tx("Nombre", "Name")}</div>
              <input style={input} value={esc.nombre} onChange={(e) => actualizar({ nombre: e.target.value })} />
            </div>
            <div style={{ flex: "0 0 120px" }}>
              <div style={F.label}>{tx("Año", "Year")}</div>
              <select style={input} value={esc.año} onChange={(e) => actualizar({ año: Number(e.target.value) })}>
                {[1, 2, 3].map((k) => <option key={k} value={añoHoy + k}>{añoHoy + k}</option>)}
              </select>
            </div>
            <div style={{ flex: "2 1 300px" }}>
              <div style={F.label}>{tx("Qué va a pasar (para ti)", "What's going to happen (your notes)")}</div>
              <input style={input} placeholder={tx("Ej: me paso a independiente en marzo, vendo el carro en junio…", "e.g. I go freelance in March, sell the car in June…")} value={esc.descripcion || ""} onChange={(e) => actualizar({ descripcion: e.target.value })} />
            </div>
          </div>
        )}
      </div>

      {esc && (<>
        {/* ── Dos secciones: ajustar y ver cómo queda ── */}
        <div role="tablist" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10, marginBottom: 16 }}>
          {[
            ["resultado", tx(`Resultado ${año}`, `Result ${año}`), tx("La respuesta, la barra de bienestar y las gráficas", "The answer, the wellbeing bar and the charts")],
            ["ajustar", tx(`Ajusta ${año}`, `Adjust ${año}`), tx("Qué cuenta, cuánto vale y lo que cambia", "What counts, how much, and what changes")],
          ].map(([id, t, sub]) => {
            const a = paso === id;
            return (
              <button key={id} type="button" role="tab" aria-selected={a} onClick={() => setPaso(id)}
                style={{ textAlign: "left", padding: "14px 16px", borderRadius: R.lg, cursor: "pointer", background: a ? "rgba(0,200,5,0.10)" : C.surface, border: `2px solid ${a ? C.ok : C.border}`, color: C.text }}>
                <div style={{ fontSize: 16, fontWeight: 700 }}>{t}</div>
                <div style={{ ...F.caption, marginTop: 2 }}>{sub}</div>
              </button>
            );
          })}
        </div>
        {/* Tira fija: el resultado a la vista mientras se edita abajo (10-oct-2026,
            Santiago: "uno le da Terminar y como que no pasa nada"). */}
        {/* 5-nov-2026 (auditoría móvil): abajo, no arriba; arriba tapaba la barra de la app. */}{(paso === "ajustar" || !veredictoVisible) && <div role="button" tabIndex={0} onClick={() => setPaso("resultado")} onKeyDown={(e) => { if (e.key === "Enter") setPaso("resultado"); }} title={tx(`Ver Resultado ${año}`, `See Result ${año}`)} style={{ cursor: "pointer", position: "fixed", bottom: "max(12px, env(safe-area-inset-bottom))", left: "50%", transform: "translateX(-50%)", width: "min(720px, calc(100vw - 32px))", zIndex: 500, padding: "8px 12px", background: C.surface, border: `1px solid ${vista.queda >= 0 ? Cα.ok25 : "rgba(255,80,0,0.25)"}`, borderRadius: R.md, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, boxShadow: "0 6px 20px rgba(0,0,0,0.35)" }}>
          <div style={{ ...F.caption, minWidth: 0 }}>
            <b style={{ color: C.text }}>{foco ? `${mesL(foco.mes)} ${año}` : tx(`Mes típico ${año}`, `Typical month ${año}`)}</b> · {cambios.length} {cambios.length === 1 ? tx("cambio", "change") : tx("cambios", "changes")}
          </div>
          <div style={{ ...F.mono, color: vista.queda >= 0 ? C.ok : C.danger, whiteSpace: "nowrap" }}>
            {vista.queda >= 0 ? tx("quedan ", "left over ") : tx("faltan ", "short ")}{fm(Math.abs(vista.queda))}{tx("/mes", "/mo")}
            <span style={{ ...F.caption, marginLeft: 8 }}>{Math.abs(vista.queda - hoy.queda) < 1 ? tx("igual que hoy", "same as today") : `${vista.queda > hoy.queda ? "+" : "−"}${fm(Math.abs(vista.queda - hoy.queda))} ${tx("vs hoy", "vs today")}`}</span>
          </div>
        </div>}

        {paso === "resultado" && (<>
        {/* 10-dic-2026 (Santiago: "poder elegir el mes donde quiere ver cómo está ese mes en cuanto a la
            barra de bienestar y entradas y salidas, como pasa en el año presente"). */}
        <div style={{ ...card, padding: "12px 16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ ...F.h3, fontSize: 13 }}>{tx("¿Qué mes quieres ver?", "Which month do you want to see?")}</span>
            <div role="tablist" style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
              {[null, ...MESES.map((m) => m.v)].map((v) => {
                const a = (mesFoco || null) === v;
                const falta = v ? porMes[v - 1].queda < -0.5 : false;
                return (
                  <button key={v || "tip"} type="button" role="tab" aria-selected={a} onClick={() => setMesFoco(v)}
                    style={{ padding: "5px 10px", borderRadius: R.pill, cursor: "pointer", fontSize: 12, fontWeight: a ? 700 : 500,
                      background: a ? C.text : "transparent", color: a ? C.surface : falta ? C.danger : C.text,
                      border: `1px solid ${a ? C.text : falta ? "rgba(255,80,0,0.45)" : C.border}` }}>
                    {v ? mesL(v).slice(0, 3) : tx("Mes típico", "Typical month")}
                  </button>
                );
              })}
            </div>
          </div>
          <div style={{ ...F.caption, marginTop: 6 }}>{mesFoco
            ? tx(`Todo lo de abajo muestra ${mesF(mesFoco)} de ${año}: la respuesta, la barra de bienestar y por dónde se va tu dinero.`, `Everything below shows ${mesL(mesFoco)} ${año}: the answer, the wellbeing bar and where your money goes.`)
            : tx(`Todo lo de abajo muestra el mes típico de ${año}. Los meses en rojo son los que faltan.`, `Everything below shows a typical month of ${año}. Months in red are short.`)}</div>
        </div>
        {/* ── Veredicto ── */}
        <div style={card} ref={veredictoRef}>
          {/* ── 1 · La respuesta ── */}
          <Sec n={tx("1 · La respuesta", "1 · The answer")} titulo={tx(`¿Te alcanza en ${año}?`, `Does it cover ${año}?`)} />
          <div style={{ ...F.caption, marginBottom: 4 }}>{foco ? `${mesL(foco.mes)} ${año}` : tx(`Un mes típico de ${año}`, `A typical month in ${año}`)}{cambios.length ? tx(` · con ${cambios.length} ${cambios.length === 1 ? "cambio" : "cambios"}`, ` · with ${cambios.length} ${cambios.length === 1 ? "change" : "changes"}`) : ""}</div>
          <div style={{ fontSize: 15, color: C.muted }}>{vista.queda >= 0 ? tx("Cada mes te quedan", "Each month you have left") : tx("Cada mes te faltan", "Each month you're short")}</div>
          <div style={{ fontSize: 44, fontWeight: 700, letterSpacing: "-0.03em", color: vista.queda >= 0 ? C.ok : C.danger, fontVariantNumeric: "tabular-nums", lineHeight: 1.1 }}>{fm(Math.abs(vista.queda))}</div>
          <div style={{ ...F.body, marginTop: 4 }}>
            {Math.abs(vista.queda - hoy.queda) < 1 ? tx("Igual que hoy.", "Same as today.") : tx(`${vista.queda > hoy.queda ? "Mejor" : "Peor"} que hoy por ${fm(Math.abs(vista.queda - hoy.queda))} al mes`, `${vista.queda > hoy.queda ? "Better" : "Worse"} than today by ${fm(Math.abs(vista.queda - hoy.queda))} a month`)}
            {vista.ingresos > 0 && vista.queda >= 0 ? tx(` · es el ${Math.round((vista.queda / vista.ingresos) * 100)} % de lo que entra.`, ` · ${Math.round((vista.queda / vista.ingresos) * 100)}% of what comes in.`) : "."}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginTop: 16 }}>
            {[
              [co ? "Te llega al mes" : tx("Entra al mes", "Comes in per month"), llega(vista), llega(hoy), true],
              [tx("Gastos al mes", "Expenses per month"), vista.gastos, hoy.gastos, false],
              [tx("Cuotas de créditos al mes", "Loan payments per month"), vista.cuotas, hoy.cuotas, false],
              co ? ["Declaración de renta" + ((vista.impuesto || 0) > 0 ? " este mes" : ""), vista.impuesto || 0, hoy.impuesto || 0, false] : [tx("Impuestos al mes", "Taxes per month"), (vista.retencion || 0) + (vista.impuesto || 0), (hoy.retencion || 0) + (hoy.impuesto || 0), false],
            ].map(([l, v, h, sube]) => {
              const d = v - h, bueno = sube ? d >= 0 : d <= 0;
              return (
                <div key={l} style={{ background: C.raised, borderRadius: R.md, padding: "10px 12px" }}>
                  <div style={F.caption}>{l}</div>
                  <div style={{ fontSize: 18, fontWeight: 600, color: C.text, fontVariantNumeric: "tabular-nums" }}>{fm(v)}</div>
                  <div style={{ ...F.caption, color: Math.abs(d) < 1 ? C.subtle : bueno ? C.ok : C.danger }}>{Math.abs(d) < 1 ? tx("igual que hoy", "same as today") : `${d > 0 ? "+" : "−"}${fm(Math.abs(d))} ${tx("vs hoy", "vs today")}`}</div>
                </div>
              );
            })}
          </div>
          <button type="button" onClick={() => setVerTabla((v) => !v)} style={{ background: "none", border: 0, padding: 0, marginTop: 12, color: C.muted, cursor: "pointer", fontSize: 13, textDecoration: "underline", textUnderlineOffset: 2 }}>
            {verTabla ? tx("Ocultar la comparación con hoy", "Hide the comparison with today") : tx("Ver la comparación con hoy, concepto por concepto", "See the comparison with today, line by line")}
          </button>
          {verTabla && <div style={{ marginTop: 10 }}>
          {/* 11-oct-2026 (Santiago: "ingresos y cuotas no podrían estar en una sola
              franja y así liberar espacio para gráficos"). Hoy vs futuro en una
              sola tabla: una fila por año, una columna por concepto. */}
          {(() => {
            // 29-oct-2026 (Santiago: "¿esto es al mes o anual? ¿cuotas qué es, créditos?").
            // La clave interna (k) decide el color de la diferencia; el texto va en el idioma.
            const cols = [[tx("Ingresos", "Income"), (x) => x.ingresos, C.text, "ing"], [tx("Gastos", "Expenses"), (x) => x.gastos, C.text, "gas"], [tx("Cuotas de créditos", "Loan payments"), (x) => x.cuotas, C.text, "deu"], [foco ? tx("Impuestos", "Taxes") : esUS() ? tx("Impuestos (nómina y estimados)", "Taxes (payroll & estimated)") : tx("Retención de renta", "Income tax withholding"), (x) => x.impuesto + x.retencion, C.text, "imp"], [tx("Te queda", "Left over"), (x) => x.queda, null, "queda"]]; // 31-oct-2026: cifras neutras; color solo en «Te queda» y la diferencia
            const filasT = [
              { k: "hoy", titulo: tx(`Hoy · ${añoHoy}`, `Today · ${añoHoy}`), sub: tx("referencia, no cambia", "reference, doesn't change"), d: hoy },
              { k: "fut", titulo: foco ? `${mesL(foco.mes)} ${año}` : tx(`Mes típico ${año}`, `Typical month ${año}`), sub: foco ? tx("ese mes en concreto", "that specific month") : (cambios.length ? tx(`promedio ${mesL(mesRegimen).toLowerCase()}–dic, ${cambios.length} ${cambios.length === 1 ? "cambio" : "cambios"}`, `average ${mesL(mesRegimen)}–Dec, ${cambios.length} ${cambios.length === 1 ? "change" : "changes"}`) : tx("sin cambios todavía", "no changes yet")), d: vista, fuerte: true },
            ];
            const th = { ...F.label, textAlign: "right", padding: "4px 8px", whiteSpace: "nowrap" };
            const td = { ...F.mono, textAlign: "right", padding: "6px 8px", whiteSpace: "nowrap" };
            // 30-oct-2026 (Santiago: "no están bien diseñadas para mobile"): en el celular la
            // tabla de 5 columnas no cabía; se voltea (concepto por fila) con cifras cortas.
            if (typeof window !== "undefined" && window.innerWidth < 640) {
              const [h, f] = filasT;
              return (
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr>
                    <th style={{ ...th, textAlign: "left", padding: "4px 4px" }}>{tx("Al mes", "Per month")}</th>
                    <th style={{ ...th, padding: "4px 4px" }}>{h.titulo}</th>
                    <th style={{ ...th, padding: "4px 4px" }}>{f.titulo}</th>
                  </tr></thead>
                  <tbody>
                    {cols.map(([t, g, col, ck]) => {
                      const a = g(h.d), b2 = g(f.d), dif = b2 - a;
                      const bueno = ck === "ing" || ck === "queda" ? dif >= 0 : dif <= 0;
                      return (
                        <tr key={t} style={{ borderTop: `1px solid ${C.border}` }}>
                          <td style={{ ...F.body, padding: "6px 4px" }}>{t}</td>
                          <td style={{ ...td, padding: "6px 4px", color: col || (a >= 0 ? C.ok : C.danger) }}>{fmC(a)}</td>
                          <td style={{ ...td, padding: "6px 4px", fontWeight: 700, color: col || (b2 >= 0 ? C.ok : C.danger) }}>
                            {fmC(b2)}
                            {Math.abs(dif) >= 1 && <div style={{ ...F.caption, fontWeight: 400, color: bueno ? C.ok : C.danger }}>{(dif > 0 ? "+" : "−") + fmC(Math.abs(dif))}</div>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              );
            }
            return (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr><th style={{ ...th, textAlign: "left" }}>{tx("Todo es ", "Everything is ")}<b style={{ color: C.text }}>{tx("al mes", "per month")}</b></th>{cols.map(([t]) => <th key={t} style={th}>{t}</th>)}</tr></thead>
                  <tbody>
                    {filasT.map((r) => (
                      <tr key={r.k} style={{ background: r.fuerte ? Cα.ok08 : "transparent", borderTop: `1px solid ${C.border}` }}>
                        <td style={{ padding: "6px 8px", minWidth: 150 }}><div style={{ ...F.body, color: C.text, fontWeight: 600 }}>{r.titulo}</div><div style={F.caption}>{r.sub}</div></td>
                        {cols.map(([t, g, col]) => { const v = g(r.d); return <td key={t} style={{ ...td, color: col || (v >= 0 ? C.ok : C.danger), fontWeight: r.fuerte ? 700 : 400 }}>{fm(v)}</td>; })}
                      </tr>
                    ))}
                    <tr style={{ borderTop: `1px solid ${C.border}` }}>
                      <td style={{ padding: "4px 8px", ...F.caption }}>{tx("Diferencia vs hoy", "Difference vs today")}</td>
                      {cols.map(([t, g, , ck]) => { const d = g(vista) - g(hoy); const bueno = ck === "ing" || ck === "queda" ? d >= 0 : d <= 0; return <td key={t} style={{ ...td, fontSize: 12, padding: "3px 8px", color: Math.abs(d) < 1 ? C.subtle : bueno ? C.ok : C.danger }}>{Math.abs(d) < 1 ? "=" : (d > 0 ? "+" : "−") + fm(Math.abs(d))}</td>; })}
                    </tr>
                  </tbody>
                </table>
              </div>
            );
          })()}
          <div style={{ marginTop: 12, padding: "10px 13px", borderRadius: R.md, background: vista.queda >= 0 ? Cα.ok08 : Cα.danger08, border: `1px solid ${vista.queda >= 0 ? Cα.ok25 : "rgba(255,80,0,0.25)"}` }}>
            <div style={{ ...F.h3, color: vista.queda >= 0 ? C.ok : C.danger }}>
              {vista.queda >= 0
                ? tx(`Te sostienes: quedan ${fm(vista.queda)} al mes (${vista.ingresos > 0 ? Math.round((vista.queda / vista.ingresos) * 100) : 0}% de lo que entra).`, `You're covered: ${fm(vista.queda)} left over each month (${vista.ingresos > 0 ? Math.round((vista.queda / vista.ingresos) * 100) : 0}% of what comes in).`)
                : tx(`No alcanza: faltan ${fm(-vista.queda)} al mes.`, `Not enough: ${fm(-vista.queda)} short each month.`)}
              {" "}
              <span style={{ color: C.muted, fontWeight: 400 }}>
                {Math.abs(vista.queda - hoy.queda) < 1 ? tx("Igual que hoy.", "Same as today.") : tx(`${vista.queda > hoy.queda ? "Mejor" : "Peor"} que hoy por ${fm(Math.abs(vista.queda - hoy.queda))}.`, `${vista.queda > hoy.queda ? "Better" : "Worse"} than today by ${fm(Math.abs(vista.queda - hoy.queda))}.`)}
              </span>
            </div>
            <div style={{ ...F.caption, marginTop: 4 }}>
              {esUS() ? (<>
                {tx(`Gastos ${fm(vista.gastos)} + cuotas ${fm(vista.cuotas)} = lo que gastas. Aparte, lo que retiene tu nómina (federal, estatal y FICA): ${fm(vista.retencion)}${foco ? "" : "/mes"}.`, `Expenses ${fm(vista.gastos)} + loan payments ${fm(vista.cuotas)} = what you spend. Separately, what your paycheck withholds (federal, state and FICA): ${fm(vista.retencion)}${foco ? "" : "/mo"}.`)}
                {foco ? (vista.impuesto > 0 ? tx(` En ${mesL(foco.mes).toLowerCase()} además haces un pago estimado al IRS y a tu estado: ${fm(vista.impuesto)}.`, ` In ${mesL(foco.mes)} you also make an estimated tax payment to the IRS and your state: ${fm(vista.impuesto)}.`) : "") : tx(` Los pagos estimados de ${año} (4 al año: enero, abril, junio y septiembre) van prorrateados en el mes típico: ${fm(vista.impuesto)}/mes. Míralos abajo en Impuestos.`, ` ${año} estimated tax payments (4 a year: January, April, June and September) are spread across the typical month: ${fm(vista.impuesto)}/mo. See them below under Taxes.`)}
              </>) : (<>
              {tx(`Gastos ${fm(vista.gastos)} + cuotas ${fm(vista.cuotas)} = lo que gastas. Aparte, la retención en la fuente: ${fm(vista.retencion)}${foco ? "" : "/mes"}.`, `Expenses ${fm(vista.gastos)} + loan payments ${fm(vista.cuotas)} = what you spend. Separately, income tax withheld at source: ${fm(vista.retencion)}${foco ? "" : "/mo"}.`)}
              {foco ? (vista.impuesto > 0 ? tx(` En ${mesL(foco.mes).toLowerCase()} además pagas la declaración de renta ${año - 1}: ${fm(vista.impuesto)}.`, ` In ${mesL(foco.mes)} you also pay your ${año - 1} income tax return: ${fm(vista.impuesto)}.`) : "") : tx(` La declaración de renta ${año - 1} no entra en el mes típico: se paga de una vez (mírala abajo en Impuestos).`, ` The ${año - 1} income tax return isn't in the typical month: it's paid once (see it below under Taxes).`)}
              </>)}
            </div>
          </div>

          </div>}

        </div>

          {/* ── ¿Y si…? Sliders y gráfica del año, como en Este año ── */}
          <SimYSi porMes={porMes} año={año} mesFoco={mesFoco} onMes={setMesFoco} />

          {metFut && metFut.mes.ob > 0 && (
            <div style={{ marginBottom: 20 }}>
              <FreedomBarLive ip={metFut.mes.ip} ob={metFut.mes.ob} fl={metFut.mes.fl} nivel={metFut.mes.nivel} met={metFut.mes}
                anio={metFut.año} mesMedido={metFut.mesMedido} ocultos={[]} simulado={false} onNavigate={onNavigate} />
            </div>
          )}

          {/* ── 2 · Por qué cambia ── */}
          {/* 28-oct-2026 (Santiago: "no sé de dónde sale que en 2027 tengo ingresos superiores a 150 M").
              Lo que más mueve los ingresos y los gastos frente a hoy, ítem por ítem. */}
          {(() => {
            const idxF = foco ? [foco.mes - 1] : idxRegimen;
            const nF = idxF.length || 1;
            const fut = (f) => idxF.reduce((a, i) => a + (f.meses[i] || 0), 0) / nF;
            const hoyDe = (key) => { const h = filasHoy.find((x) => x.key === key); return h ? h.meses.reduce((a, v) => a + v, 0) / 12 : 0; };
            const difs = filas.filter((f) => f.kind === "ing" || f.kind === "gas").map((f) => {
              const a = hoyDe(f.key), b = fut(f);
              const h = filasHoy.find((x) => x.key === f.key);
              const mesesHoy = h ? h.meses.filter((v) => v > 0).length : 0;
              const motivo = f.origen === "nuevo" ? tx("nuevo en tu escenario", "new in your scenario")
                : f.cambio ? (f.cambio.tipo === "cambia" ? tx("lo cambiaste", "you changed it") : f.cambio.tipo === "meses" ? tx("solo unos meses", "only some months") : f.cambio.tipo === "termina" ? tx("termina", "ends") : "")
                : (mesesHoy > 0 && mesesHoy < 12 && b > a ? tx(`en ${añoHoy} solo contó ${mesesHoy} ${mesesHoy === 1 ? "mes" : "meses"}; en ${año} cuenta todo el año`, `in ${añoHoy} it only counted ${mesesHoy} ${mesesHoy === 1 ? "month" : "months"}; in ${año} it counts all year`) : "");
              return { nombre: f.nombre, kind: f.kind, a, b, d: b - a, motivo };
            }).filter((x) => Math.abs(x.d) >= 1000).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
            const top = (k) => difs.filter((x) => x.kind === k).slice(0, 5);
            const bloqueK = (k, titulo, total) => {
              const lst = top(k);
              if (!lst.length) return null;
              return (
                <div style={{ flex: "1 1 320px", minWidth: 0 }}>
                  <div style={{ ...F.label, marginBottom: 6 }}>{tx(`${titulo} ${total >= 0 ? "suben" : "bajan"} ${fm(Math.abs(total))}/mes — lo que más pesa`, `${titulo} ${total >= 0 ? "go up" : "go down"} ${fm(Math.abs(total))}/mo — biggest drivers`)}</div>
                  {lst.map((x, i) => (
                    <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "5px 0", borderTop: i ? `1px solid ${C.border}` : "none" }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ ...F.body, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.nombre}</div>
                        <div style={F.caption}>{tx(`${fm(x.a)} hoy → ${fm(x.b)} en ${año}`, `${fm(x.a)} today → ${fm(x.b)} in ${año}`)}{x.motivo ? ` · ${x.motivo}` : ""}</div>
                      </div>
                      <div style={{ ...F.mono, fontWeight: 700, color: (k === "ing") === (x.d > 0) ? C.ok : C.danger, whiteSpace: "nowrap" }}>{x.d > 0 ? "+" : "−"}{fm(Math.abs(x.d))}</div>
                    </div>
                  ))}
                </div>
              );
            };
            if (!difs.length) return null;
            return (
              <div style={card}>
                <Sec n={tx("2 · Qué cambia", "2 · What changes")} titulo={tx("¿Por qué cambia frente a hoy?", "Why is it different from today?")} sub={tx("Lo que más mueve tus ingresos y tus gastos, al mes.", "What moves your income and expenses the most, per month.")} />
                <div style={{ display: "flex", gap: 18, flexWrap: "wrap" }}>
                  {bloqueK("ing", tx("Ingresos", "Income"), vista.ingresos - hoy.ingresos)}
                  {bloqueK("gas", tx("Gastos", "Expenses"), vista.gastos - hoy.gastos)}
                </div>
              </div>
            );
          })()}

          {/* 11-oct-2026 (Santiago: "ese gráfico se ve enorme… mire esos espacios
              vacíos"). Orden: barras a todo el ancho (son bajitas), y debajo el
              Sankey y el desglose ítem por ítem lado a lado, que tienen alturas
              parecidas y se llenan mutuamente. */}
        <div style={card}>
          <div>
          {/* ── 3 · Mes a mes ── */}
          <Sec n={tx("3 · Mes a mes", "3 · Month by month")} titulo={tx(`¿Cómo te va cada mes de ${año}?`, `How does each month of ${año} go?`)} />
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 0, flexWrap: "wrap" }}>
            {mesFoco && <button style={{ ...btn(false), padding: "3px 10px", fontSize: 12, marginLeft: "auto" }} onClick={() => setMesFoco(null)}>{tx("← volver al mes típico", "← back to the typical month")}</button>}
          </div>
          <div style={{ ...F.caption, marginTop: 4 }}>
            {mesesIguales
              ? tx("Cada barra es lo que te sobra ese mes: en verde hacia arriba si sobra, en rojo hacia abajo si falta. Pásate por encima de un mes para ver ingreso, gastos y sobrante. En este escenario todos los meses salen iguales.", "The number above each month is what comes in. Hover a month to see what goes out and what's left over. Every month comes out the same in this scenario: nothing starts, ends or changes mid-year.")
              : tx("Cada barra es lo que te sobra ese mes: en verde hacia arriba si sobra, en rojo hacia abajo si falta. Pásate por encima de un mes para ver ingreso, gastos y sobrante. El punto naranja marca un mes en que algo entra, termina o cambia.", "The number above each month is what comes in. Hover a month to see what goes out and what's left over, and click so the summary above shows that month.")}
          </div>
          {/* 29-dic-2026 (Santiago: «mire las barras de resultados del 2026, eso está bueno,
              hágalo así para 2027»). Igual que «Cómo va 2026»: una barra por mes con lo que
              sobra (verde hacia arriba) o falta (rojo hacia abajo). Sin leyenda de colores. */}
          <div style={{ display: "flex", alignItems: "stretch", gap: 6, marginTop: 10, height: 128 }} onMouseLeave={() => setMesHover(null)}>
            {porMes.map((m) => {
              const alto = (Math.abs(m.queda) / maxQueda) * 100;
              const sel = mesFoco === m.mes, hov = mesHover === m.mes, pos = m.queda >= 0;
              const c = pos ? C.ok : C.danger, op = sel || hov ? 1 : 0.7;
              return (
                <div key={m.mes} onClick={() => setMesFoco(sel ? null : m.mes)} onMouseEnter={() => setMesHover(m.mes)}
                  title={`${mesL(m.mes)}: ${pos ? tx("sobran", "left over") : tx("faltan", "short")} ${fm(Math.abs(m.queda))}`}
                  style={{ flex: 1, cursor: "pointer", display: "flex", flexDirection: "column", minWidth: 0,
                    background: sel || hov ? C.raised : "transparent", borderRadius: R.md, border: `1px solid ${sel ? C.text : "transparent"}`, padding: "4px 2px 2px" }}>
                  <div style={{ flex: 1, display: "flex", alignItems: "flex-end" }}>
                    {pos && <div style={{ width: "100%", height: `${Math.max(2, alto)}%`, background: c, opacity: op, borderRadius: "3px 3px 0 0" }} />}
                  </div>
                  <div style={{ height: 1, background: C.border }} />
                  <div style={{ flex: 1, display: "flex", alignItems: "flex-start" }}>
                    {!pos && <div style={{ width: "100%", height: `${Math.max(2, alto)}%`, background: c, opacity: op, borderRadius: "0 0 3px 3px" }} />}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
            {MESES.map((m, i) => (
              <div key={m.v} style={{ flex: 1, textAlign: "center", ...F.caption, fontSize: 11, color: mesFoco === m.v ? C.text : undefined, fontWeight: mesFoco === m.v ? 700 : 400 }}>
                {mesL(m.v).slice(0, 3)}{eventosMes[i].length > 0 && <span style={{ display: "inline-block", width: 6, height: 6, background: C.warn, borderRadius: "50%", marginLeft: 3, verticalAlign: "middle" }} />}
              </div>
            ))}
          </div>
          {(() => {
            const mm = mesHover || mesFoco;
            if (!mm) return null;
            const m = porMes[mm - 1], ev = eventosMes[mm - 1];
            return (
              <div style={{ marginTop: 10, padding: "10px 12px", background: C.raised, borderRadius: R.md, border: `1px solid ${C.border}` }}>
                {/* 29-dic-2026 (Santiago: «no concuerda nada»): el detalle usa las mismas
                    tres palabras y colores de las barras: Ingreso − Gastos = Sobrante. */}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
                  <div style={{ ...F.label, minWidth: 90, paddingBottom: 2 }}>{mesL(mm)} {año}</div>
                  <Celda etiqueta={tx("Ingreso", "Income")} valor={llega(m)} color={C.ok} />
                  <div style={{ ...F.mono, color: C.muted, paddingBottom: 2 }}>−</div>
                  <Celda etiqueta={tx("Gastos", "Expenses")} valor={sale(m)} color={C.danger} />
                  <div style={{ ...F.mono, color: C.muted, paddingBottom: 2 }}>=</div>
                  <Celda etiqueta={m.queda >= 0 ? tx("Sobrante", "Left over") : tx("Faltante", "Short")} valor={Math.abs(m.queda)} color={m.queda >= 0 ? C.ok : C.danger} />
                </div>
                <div style={{ ...F.caption, marginTop: 6 }}>
                  {tx("Gastos", "Expenses")} = {tx("gastos del mes", "monthly expenses")} {fm(m.gastos)} + {tx("cuotas de deudas", "loan payments")} {fm(m.cuotas)} + {co ? "declaración de renta" : tx("impuestos", "taxes")} {fm(co ? m.impuesto : m.impuesto + m.retencion)}
                </div>
                <div style={{ ...F.caption, marginTop: 6 }}>
                  {ev.length === 0
                    ? (mm === 1 ? tx("Arranca el año con todo lo que está activo.", "The year starts with everything that's active.") : tx(`Igual que ${mesL(mm - 1).toLowerCase()}: nada entra ni termina este mes.`, `Same as ${mesL(mm - 1)}: nothing starts or ends this month.`))
                    : <>{tx("Este mes: ", "This month: ")}{ev.map((e, k) => <span key={k} style={{ color: e.tipo === "entra" ? C.ok : e.tipo === "sale" ? C.danger : C.warn }}>{k > 0 ? " · " : ""}{e.texto}</span>)}</>}
                </div>
              </div>
            );
          })()}
          </div>
          <div style={{ marginTop: 24, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
            <button type="button" onClick={() => setVerDetalle((v) => !v)} style={{ background: "none", border: 0, padding: 0, color: C.text, cursor: "pointer", fontSize: 15, fontWeight: 600 }}>
              {verDetalle ? "▾ " : "▸ "}{tx("Ver de dónde sale cada número, ítem por ítem", "See where each number comes from, item by item")}
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(380px, 100%), 1fr))", gap: 16, marginTop: 16, alignItems: "stretch" }}>
        {(() => {
          const idx = foco ? [foco.mes - 1] : idxRegimen;
          const prom = (f) => idx.reduce((a, i) => a + (f.meses[i] || 0), 0) / (idx.length || 1);
          const fuentes = filas.filter((f) => f.kind === "ing").map((f) => ({ nombre: f.nombre, valor: prom(f) }));
          const porCat = {};
          let aportes = 0;
          filas.filter((f) => f.kind === "gas").forEach((f) => {
            const v = prom(f);
            if (f.cat === "Seguridad Social") aportes += v;
            else porCat[f.cat || "Otros"] = (porCat[f.cat || "Otros"] || 0) + v;
          });
          const sub = foco ? tx(`${mesL(foco.mes)} ${año} · un solo mes del escenario.`, `${mesL(foco.mes)} ${año} · a single month of the scenario.`) : (cambios.length ? tx(`Mes típico ${año}: promedio ${mesL(mesRegimen).toLowerCase()}–dic con tus cambios aplicados.`, `Typical month ${año}: average ${mesL(mesRegimen)}–Dec with your changes applied.`) : tx(`Mes típico ${año}: tu vida de hoy llevada a todo el año.`, `Typical month ${año}: your life today carried over the whole year.`));
          return (
            <div style={{ minWidth: 0 }}>
              <SankeyFlujo
                bruto={vista.ingresos}
                fuentes={fuentes}
                retencion={vista.retencion}
                impuesto={vista.impuesto}
                aportes={aportes}
                cuotas={vista.cuotas}
                gastosCats={(() => {
                  // Máximo 3 categorías + "Otros": con más, las etiquetas de la derecha se pisan.
                  const cs = Object.entries(porCat).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
                  if (cs.length <= 4) return cs;
                  return [...cs.slice(0, 3), [tx(`Otros gastos (${cs.length - 3})`, `Other expenses (${cs.length - 3})`), cs.slice(3).reduce((a, [, v]) => a + v, 0)]];
                })()}
                cashFlow={vista.queda}
                subtitulo={sub}
                labels={labelsSankey()}
                fmt={fm}
                T={{ card: C.surface, border: C.border, tx: C.text, tx2: C.muted, tx3: C.subtle }}
              />
            </div>
          );
        })()}
          {verDetalle && (() => {
            const idx = foco ? [foco.mes - 1] : idxRegimen;
            const n = idx.length || 1;
            const valor = (f) => idx.reduce((a, i) => a + (f.meses[i] || 0), 0) / n;
            const grupos = [["ing", tx("Ingresos", "Income"), C.ok], ["gas", tx("Gastos", "Expenses"), C.danger], ["deu", tx("Cuotas", "Loan payments"), C.warn]];
            return (
              <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: R.lg, padding: 16, display: "flex", flexDirection: "column", minHeight: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{tx("De dónde sale cada número", "Where each number comes from")}</div>
                <div style={{ ...F.caption, marginBottom: 10 }}>{foco ? `${mesL(foco.mes)} ${año}` : tx(`Mes típico ${año}`, `Typical month ${año}`)} · {tx("ítem por ítem, ordenado de mayor a menor.", "item by item, largest first.")}</div>
                {/* 21-oct-2026 (Santiago, en el celular: "esta sección no se deja
                    recorrer"): el scroll interno de 400 px peleaba con el scroll de la
                    página en el móvil y la tarjeta desbordaba a lo ancho (minmax 380px
                    en una pantalla de 390). En pantallas angostas la lista va completa,
                    sin scroll propio; el límite de alto queda solo para escritorio. */}
                <div style={{ display: "flex", flexDirection: "column", gap: 10, ...(typeof window !== "undefined" && window.innerWidth >= 900 ? { overflowY: "auto", maxHeight: 400, paddingRight: 4 } : {}) }}>
                  {grupos.map(([k, titulo, color]) => {
                    const lista = filas.filter((f) => f.kind === k).map((f) => ({ ...f, v: valor(f) })).filter((f) => f.v !== 0).sort((a, b) => b.v - a.v);
                    const total = lista.reduce((a, f) => a + f.v, 0);
                    return (
                      <div key={k} style={{ background: C.raised, borderRadius: R.md, padding: "8px 10px", border: `1px solid ${C.border}` }}>
                        <div style={{ display: "flex", justifyContent: "space-between" }}>
                          <span style={{ ...F.label, color }}>{titulo} · {lista.length}</span>
                          <span style={{ ...F.mono, fontSize: 12, color }}>{fm(total)}</span>
                        </div>
                        {lista.length === 0 && <div style={{ ...F.caption, marginTop: 6 }}>{tx("Nada este mes.", "Nothing this month.")}</div>}
                        {lista.map((f) => (
                          <div key={f.key} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "5px 0", borderTop: `1px solid ${C.border}` }}>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ ...F.body, color: C.text, fontSize: 12, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {f.nombre}{f.origen === "nuevo" ? tx(" · nuevo", " · new") : f.cambio ? tx(" · con cambio", " · changed") : ""}
                              </div>
                              <div style={{ ...F.caption, fontSize: 11 }}>
                                {f.capital > 0 && f.tasa > 0 ? `${fm(f.capital)} × ${fmtTasa(f.tasa)} ${anualMensualTxt(f.tasaModo)}` : catTxt(f.cat)}
                              </div>
                            </div>
                            <span style={{ ...F.mono, fontSize: 12, color: C.text, flexShrink: 0 }}>{fm(f.v)}</span>
                          </div>
                        ))}
                      </div>
                    );
                  })}
                </div>
                {(() => {
                  // 29-oct-2026 (Santiago: "así como se ven ingresos, gastos, deudas, debería verse impuestos").
                  const decl = (pagoFut.titulares || []).filter((t) => t.total > 0).map((t) => ({ t, v: foco ? t.meses.filter((m) => m.mes === foco.mes).reduce((a, m) => a + t.total * m.fraccion, 0) : (esUS() ? t.total / 12 : 0) }));
                  const total = vista.retencion + vista.impuesto;
                  return (
                    <div style={{ background: C.raised, borderRadius: R.md, padding: "8px 10px", border: `1px solid ${C.border}`, marginTop: 10 }}>
                      <div style={{ display: "flex", justifyContent: "space-between" }}>
                        <span style={{ ...F.label, color: C.purple }}>{tx("Impuestos", "Taxes")} · {1 + decl.length}</span>
                        <span style={{ ...F.mono, fontSize: 12, color: C.purple }}>{fm(total)}</span>
                      </div>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "5px 0", borderTop: `1px solid ${C.border}` }}>
                        <div style={{ ...F.body, color: C.text, fontSize: 12 }}>{esUS() ? tx("Retenido de tu nómina", "Payroll withholding") : tx("Retención en la fuente", "Income tax withheld at source")}<div style={{ ...F.caption, fontSize: 11 }}>{esUS() ? tx("federal, estatal y FICA que te descuentan del salario", "federal, state and FICA taken out of your paycheck") : tx("adelanto de tu renta que te descuentan al pagarte", "advance on your income tax, deducted when you're paid")}</div></div>
                        <span style={{ ...F.mono, fontSize: 12, color: C.text }}>{fm(vista.retencion)}</span>
                      </div>
                      {decl.map(({ t, v }) => (
                        <div key={t.name} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "5px 0", borderTop: `1px solid ${C.border}` }}>
                          <div style={{ ...F.body, color: C.text, fontSize: 12 }}>{esUS() ? tx(`Pagos estimados ${año}`, `Estimated tax payments ${año}`) : tx(`Declaración de renta ${año - 1}`, `Income tax return ${año - 1}`)} · {t.name}
                            <div style={{ ...F.caption, fontSize: 11 }}>{fm(t.total)} {fechaPago(t)}{foco && !v ? tx(" · no cae en este mes", " · not due this month") : !foco ? (esUS() ? tx(" · prorrateado en el mes típico", " · spread across the typical month") : tx(" · no entra al mes típico", " · not in the typical month")) : ""}</div>
                          </div>
                          <span style={{ ...F.mono, fontSize: 12, color: C.text }}>{fm(v)}</span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            );
          })()}
          </div>
        </div>

        {tarjetasVenta(true)}

        {/* ── 4 · El año completo ── */}
        <div style={card}>
          <Sec n={tx("4 · El año completo", "4 · The full year")} titulo={tx(`Lo que suma ${año} y a dónde llega tu patrimonio`, `${año} totals and where your net worth ends up`)} sub={tx("Los 12 meses del escenario sumados, comparados con tu vida de hoy llevada a un año completo.", "The scenario's 12 months added up, compared with your life today over a full year.")} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10, marginTop: 12 }}>
            {[
              [tx("Ingresos del año", "Income for the year"), anual.ingresos, anualHoy.ingresos, C.ok, true],
              [tx("Gastos del año", "Expenses for the year"), anual.gastos, anualHoy.gastos, C.danger, false],
              [tx("Cuotas del año", "Loan payments for the year"), anual.cuotas, anualHoy.cuotas, C.warn, false],
              [tx("Impuestos del año", "Taxes for the year"), anual.impuestos, anualHoy.impuestos, C.purple, false, "imp"],
              [anual.queda >= 0 ? tx("Te queda en el año", "Left over for the year") : tx("Te falta en el año", "Short for the year"), anual.queda, anualHoy.queda, anual.queda >= 0 ? C.ok : C.danger, true],
            ].map(([t, v, vh, col, masEsMejor, ck]) => {
              const d = v - vh, bueno = masEsMejor ? d >= 0 : d <= 0;
              return (
                <div key={t} style={{ background: C.raised, border: `1px solid ${C.border}`, borderRadius: R.md, padding: "10px 12px" }}>
                  <div style={F.label}>{t}</div>
                  <div style={{ ...F.mono, fontSize: 18, color: col }}>{fm(v)}</div>
                  {/* 31-oct-2026 (Santiago: "me confunde… ¿120 MM?"). Son dos cosas
                      distintas: la retención ya te la descuentan al pagarte; la
                      declaración sí sale de tu bolsillo. Se dicen por separado. */}
                  {ck === "imp" && (esUS() ? (
                    <div style={{ ...F.caption, color: C.muted, margin: "2px 0 4px", lineHeight: 1.45 }}>
                      {tx(`${fm(anual.ret)} retenido de nómina (ya te lo descuentan)`, `${fm(anual.ret)} payroll withholding (already taken out)`)}<br />
                      {tx(`+ ${fm(anual.decl)} de pagos estimados (sale de tu bolsillo)`, `+ ${fm(anual.decl)} estimated payments (out of your pocket)`)}
                      <div style={{ color: C.subtle }}>{tx(`Hoy: ${fm(anualHoy.ret)} de nómina + ${fm(anualHoy.decl)} de pagos estimados`, `Today: ${fm(anualHoy.ret)} withholding + ${fm(anualHoy.decl)} estimated payments`)}</div>
                    </div>
                  ) : (
                    <div style={{ ...F.caption, color: C.muted, margin: "2px 0 4px", lineHeight: 1.45 }}>
                      {tx(`${fm(anual.ret)} de retención (ya te la descuentan al pagarte)`, `${fm(anual.ret)} withheld (already taken out when you're paid)`)}<br />
                      {tx(`+ ${fm(anual.decl)} de declaraciones (sale de tu bolsillo)`, `+ ${fm(anual.decl)} from tax returns (out of your pocket)`)}
                      <div style={{ color: C.subtle }}>{tx(`Hoy: ${fm(anualHoy.ret)} de retención + ${fm(anualHoy.decl)} de declaraciones`, `Today: ${fm(anualHoy.ret)} withheld + ${fm(anualHoy.decl)} from tax returns`)}</div>
                    </div>
                  ))}
                  <div style={{ ...F.caption, color: Math.abs(d) < 1 ? C.subtle : bueno ? C.ok : C.danger }}>
                    {Math.abs(d) < 1 ? tx("igual que hoy", "same as today") : tx(`${d > 0 ? "+" : "−"}${fm(Math.abs(d))} vs hoy (${fm(vh)})`, `${d > 0 ? "+" : "−"}${fm(Math.abs(d))} vs today (${fm(vh)})`)}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ ...F.caption, marginTop: 8 }}>
            {anual.positivos === 12 ? tx("Los 12 meses cierran en positivo.", "All 12 months end positive.") : anual.positivos === 0 ? tx("Ningún mes cierra en positivo.", "No month ends positive.") : tx(`${anual.positivos} meses cierran en positivo y ${12 - anual.positivos} en negativo.`, `${anual.positivos} months end positive and ${12 - anual.positivos} negative.`)}
            {" "}{tx("Promedio mensual: ", "Monthly average: ")}{fm(anual.queda / 12)}.
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8, marginTop: 20 }}>
            <div>
              <div style={F.h3}>{tx(`Curva del patrimonio en ${año}`, `Net worth curve in ${año}`)}</div>
              <div style={F.caption}>{tx("Arranca en tu patrimonio neto de hoy y cada mes suma lo que queda, más el capital de las cuotas que baja la deuda. Sin valorización de activos: solo tu flujo.", "Starts at your net worth today and each month adds what's left over, plus the principal your loan payments pay down. No asset appreciation: just your cash flow.")}</div>
            </div>
            <div style={{ textAlign: "right" }}>
              <div style={F.label}>{tx(`Hoy → dic ${año}`, `Today → Dec ${año}`)}</div>
              <div style={{ ...F.mono, fontSize: 15 }}>
                <span style={{ color: C.muted }}>{fm(snap.patrimonioNeto)}</span> → <span style={{ color: patFin >= snap.patrimonioNeto ? C.ok : C.danger }}>{fm(patFin)}</span>
                <span style={{ ...F.caption, marginLeft: 8, color: patFin >= snap.patrimonioNeto ? C.ok : C.danger }}>{patFin >= snap.patrimonioNeto ? "+" : "−"}{fm(Math.abs(patFin - snap.patrimonioNeto))}{snap.patrimonioNeto > 0 ? ` (${pct(((patFin - snap.patrimonioNeto) / snap.patrimonioNeto * 100), 1)})` : ""}</span>
              </div>
            </div>
          </div>
          <div style={{ height: 240, marginTop: 10 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={curvaPat} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <ChartGradients />
                <CartesianGrid {...gridProps} />
                <XAxis dataKey="m" {...axisProps} />
                <YAxis {...axisProps} width={104} domain={[(min) => min - Math.max(1, Math.abs(patFin - snap.patrimonioNeto)) * 0.6, (max) => max + Math.max(1, Math.abs(patFin - snap.patrimonioNeto)) * 0.3]} tickFormatter={(v) => fmC(v)} />
                <YAxis yAxisId="oculto" hide domain={["auto", "auto"]} />
                <Tooltip content={<ChartTooltip formatter={(v) => fm(v)} />} />
                <ReferenceLine y={snap.patrimonioNeto} stroke={CHART.txt3} strokeDasharray="4 4" />
                <Area type="monotone" dataKey="pat" name={tx("Patrimonio neto", "Net worth")} stroke={CHART.blue} strokeWidth={2} fill="url(#gradBlue)" dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
                {/* Series invisibles: solo para que el tooltip muestre el detalle del mes */}
                <Area yAxisId="oculto" type="monotone" dataKey="queda" name={tx("Queda ese mes", "Left over that month")} stroke="none" fill="none" dot={false} activeDot={false} isAnimationActive={false} />
                <Area yAxisId="oculto" type="monotone" dataKey="amort" name={tx("Deuda que baja", "Debt paid down")} stroke="none" fill="none" dot={false} activeDot={false} isAnimationActive={false} />
                <Area yAxisId="oculto" type="monotone" dataKey="acum" name={tx("Sobrante acumulado", "Cumulative surplus")} stroke="none" fill="none" dot={false} activeDot={false} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div style={{ ...F.caption, marginTop: 6 }}>
            {tx(`Patrimonio neto hoy: activos ${fm(snap.activos)} − deudas ${fm(snap.deudasTotales)} = ${fm(snap.patrimonioNeto)}.`, `Net worth today: assets ${fm(snap.activos)} − debts ${fm(snap.deudasTotales)} = ${fm(snap.patrimonioNeto)}.`)}{amortMes > 0 ? tx(` Capital que baja la deuda: ${fm(amortMes)}/mes mientras haya cuotas.`, ` Principal paid down: ${fm(amortMes)}/mo while there are payments.`) : ""}{tx(" Pásate por la curva para ver cada mes.", " Hover over the curve to see each month.")}
          </div>
        </div>

        </>)}

        {paso === "ajustar" && (<>
        {tarjetasVenta(false)}
        {/* ── Base: la vida de hoy ── */}
        <div style={card}>
          <Sec n={tx("B · Tu vida que no depende de un activo", "B · Your life apart from assets")} titulo={tx(`¿Qué cuenta en ${año} y cuánto vale?`, `What counts in ${año} and how much?`)} sub={tx(`Salario, gastos del hogar, deudas personales: lo que no está conectado a un activo (eso se ve arriba, dentro de cada activo). El interruptor dice si cuenta en ${año}. El slider dice cuánto vale al mes desde enero. Si cambia a mitad de año, usa «Cambia desde un mes», «Unos meses» o «Termina». Todo se guarda en este escenario; tus datos reales no se tocan.`, `The switch says whether it counts in ${año}. The slider says how much it is per month from January. If it changes mid-year, use "Changes from a month", "Some months" or "Ends". Everything is saved in this scenario; your real data isn't touched.`)} />
          {nuevosHoy.length > 0 && (
            <div style={{ margin: "4px 0 14px", padding: "10px 12px", borderRadius: R.md, background: Cα.accent08, border: `1px solid ${C.border}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div style={F.h3}>{tx(`¿Sumamos ${nuevosHoy.length === 1 ? "esto" : `estas ${nuevosHoy.length} cosas`} a tu ${año}?`, `Add ${nuevosHoy.length === 1 ? "this" : `these ${nuevosHoy.length} items`} to your ${año}?`)}</div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button style={{ ...btn(true), padding: "5px 12px", fontSize: 12 }} onClick={() => setActivo(nuevosHoy.map((b) => b.key), true)}>{tx("Sumar todas", "Add all")}</button>
                  <button style={{ ...btn(false), padding: "5px 12px", fontSize: 12 }} onClick={() => setActivo(nuevosHoy.map((b) => b.key), false)}>{tx("Dejar todas por fuera", "Leave all out")}</button>
                </div>
              </div>
              <div style={{ ...F.caption, margin: "4px 0 6px" }}>{tx(`Las registraste en Mi dinero después de armar tu ${año}, así que todavía no están en estas cuentas. «Sumar» las mete en la proyección de ${año}; «Dejar por fuera» no las cuenta en ${año} (en Mi dinero siguen igual).`, `You added them in My money after building your ${año}, so they aren't in these numbers yet. "Add" puts them in the ${año} projection; "Leave out" doesn't count them in ${año} (they stay the same in My money).`)}</div>
              {nuevosHoy.map((f) => (
                <div key={f.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0", borderTop: `1px solid ${C.border}`, flexWrap: "wrap" }}>
                  <span style={{ ...F.label, color: colorK[f.kind], minWidth: 56 }}>{kindL[f.kind]}</span>
                  <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                    <div style={{ ...F.body, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.nombre} <span style={F.caption}>· {catTxt(f.cat)}</span></div>
                    <div style={F.caption}>{fm(f.montoTipico)}{tx("/mes", "/mo")}</div>
                  </div>
                  <button style={{ ...btn(true), padding: "3px 10px", fontSize: 12 }} onClick={() => setActivo([f.key], true)}>{tx(`Sumar a ${año}`, `Add to ${año}`)}</button>
                  <button style={{ ...btn(false), padding: "3px 10px", fontSize: 12 }} onClick={() => setActivo([f.key], false)}>{tx("Dejar por fuera", "Leave out")}</button>
                </div>
              ))}
            </div>
          )}
          {/* 10-dic-2026 (Santiago: "no se ve la misma estructura y separación por persona natural o
              jurídica; tampoco se ven impuestos"). Igual que Este año: un bloque por titular, con su
              impuesto estimado del año al final. */}
          {(() => {
            const dueñoDe = (f) => { const o = f.ref?.owner ?? f.cambio?.owner; return o && owners.some((x) => x.id === o) ? o : "na"; };
            const titulares = [...owners, { id: "na", name: tx("Sin asignar / Exterior", "Unassigned / Abroad"), type: "na" }];
            return titulares.map((ow) => {
              const deEste = (f) => dueñoDe(f) === ow.id;
              const hay = filas.some((f) => deEste(f) && f.origen !== "nuevo" && !clavesDeActivo.has(f.key)) || excluidos.some((b) => deEste(b) && !clavesDeActivo.has(b.key));
              if (!hay) return null;
              const esJ = ow.type === "juridica", esNa = ow.type === "na";
              const colorT = esJ ? "#3b82f6" : esNa ? "#94a3b8" : C.ok;
              const imp = (impFut.detalle || []).find((d) => d.name === ow.name);
              const impBruto = imp ? (imp.impBruto != null ? Number(imp.impBruto) || 0 : Number(imp.impuesto) || 0) : 0;
              const impRet = imp ? Number(imp.reteN) || 0 : 0;
              return (
                <div key={ow.id} style={{ marginTop: 14, border: `1px solid ${colorT}33`, borderRadius: R.lg, overflow: "hidden" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px", background: `${colorT}0D`, borderBottom: `1px solid ${colorT}22`, gap: 10, flexWrap: "wrap" }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: C.text }}>{ow.name}</div>
                    <div style={F.caption}>{esJ ? tx("Persona jurídica", "Company") : esNa ? tx("No calcula impuesto", "No tax computed") : tx("Persona natural", "Individual")}</div>
                  </div>
                  <div style={{ padding: "4px 14px 12px" }}>
          {["ing", "gas", "deu"].map((k) => {
            const grupoIn = filas.filter((f) => deEste(f) && !clavesDeActivo.has(f.key) && (f.kind === k && f.origen === "hoy" || (f.kind === k && f.cambio && f.origen !== "nuevo")));
            const grupoEx = excluidos.filter((b) => deEste(b) && !clavesDeActivo.has(b.key) && b.kind === k).map((b) => ({ ...b, excluido: true, meses: MESES.map(() => 0) }));
            const grupo = [...grupoIn, ...grupoEx];
            if (!grupo.length) return null;
            return (
              <div key={k} style={{ marginTop: 10 }}>
                {/* 11-oct-2026 (Santiago: "deberían verse los totales"). */}
                {(() => {
                  const anualGrupo = grupo.reduce((a, f) => a + f.meses.reduce((x, v) => x + v, 0), 0);
                  return (
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "6px 0" }}>
                      <span style={{ ...F.label, color: colorK[k] }}>{kindPl[k]} · {grupoIn.length}{grupoEx.length ? tx(` de ${grupo.length}`, ` of ${grupo.length}`) : ""}</span>
                      <span style={{ ...F.mono, fontSize: 13, color: colorK[k] }}>{fm(anualGrupo / 12)}{tx("/mes", "/mo")} <span style={{ ...F.caption, color: C.subtle }}>· {tx(`${fm(anualGrupo)} en ${año}`, `${fm(anualGrupo)} in ${año}`)}</span></span>
                    </div>
                  );
                })()}
                {/* 11-oct-2026 (Santiago: "más separados, por categorías"). */}
                {(() => {
                  const porCat = {};
                  grupo.forEach((f) => { const cat = f.cat || tx("Sin categoría", "Uncategorized"); (porCat[cat] = porCat[cat] || []).push(f); });
                  // 21-oct-2026 (Santiago: "lo más importante, saber cuánto invertí, no se ve").
                  // Capital por categoría: el del cambio si se cambió por capital, si no el del ítem.
                  const capitalDe = (f) => { if (f.excluido) return 0; const c = f.cambio; return (c && c.tipo === "cambia" && c.modo === "capital" && Number(c.capital) > 0) ? Number(c.capital) : (Number(f.capital) || 0); };
                  const cats = Object.entries(porCat).map(([cat, fs]) => ({ cat, fs, anual: fs.reduce((a, f) => a + f.meses.reduce((x, v) => x + v, 0), 0), capital: fs.reduce((a, f) => a + capitalDe(f), 0) })).sort((a, b) => b.anual - a.anual);
                  return cats.map(({ cat, fs, anual: anualCat, capital: capCat }) => (
                    <div key={cat} style={{ marginTop: 6 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "6px 8px", background: C.raised, borderRadius: R.sm, marginBottom: 2, gap: 10, flexWrap: "wrap" }}>
                        <span style={{ ...F.h3, fontSize: 12 }}>{catTxt(cat)} <span style={F.caption}>· {fs.length}</span>{capCat > 0 && <span style={{ ...F.caption, marginLeft: 8 }}>{tx("capital invertido ", "capital invested ")}<b style={{ color: C.text }}>{fm(capCat)}</b></span>}</span>
                        <span style={{ ...F.mono, fontSize: 12, color: C.text }}>{fm(anualCat / 12)}{tx("/mes", "/mo")}{capCat > 0 && anualCat > 0 && <span style={{ ...F.caption, marginLeft: 6 }}>· {fmtTasa((anualCat / capCat) * 100)} {tx("anual", "yearly")}</span>}</span>
                      </div>
                      {fs.map((f) => renderFila(f))}
                    </div>
                  ));
                })()}
              </div>
            );
          })}
                    {/* 14-dic-2026: el impuesto de cada titular se ve, por activo, en «Impuesto de renta de AAAA» (abajo). */}
                  </div>
                </div>
              );
            });
          })()}

          <GrupoImpuestos pago={pagoFut} año={año} porMes={porMes} onNavigate={onNavigate} onVerMes={(m) => setMesFoco(m)} />

          {/* 14-dic-2026 (Santiago: «no hagamos dobles cosas… en 2027 debe quedar lo que se hizo en la tabla de impuestos»).
              El impuesto se calcula en un solo lugar: Impuestos › Próxima declaración. Aquí solo se ve lo que sale de allá. */}

          {filas.filter((f) => f.origen === "hoy").length === 0 && (
            <div style={F.body}>{tx(`No hay nada encendido para simular. Revisa los interruptores "simular" en Ingresos, Egresos y Deudas${onNavigate ? "" : "."}`, `Nothing is turned on to simulate. Check the "simulate" switches in Income, Expenses and Debts${onNavigate ? "" : "."}`)}</div>
          )}
        </div>

        {/* ── Cambios ── */}
        <div style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <Sec n={tx("C · Lo que cambia", "C · What changes")} titulo={tx(`Tus cambios de ${año} y lo nuevo que entra`, `Your ${año} changes and anything new`)} sub={tx("Todos los cambios que hiciste arriba, juntos. Aquí agregas lo que no tienes hoy, como una pensión o un arriendo nuevo.", "All the changes you made above, together. Add here what you don't have today, like a pension or a new rent.")} />
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {["ing", "gas", "deu"].map((k) => (
                <button key={k} style={btn(false)} onClick={() => setForm({ tipo: "nuevo", kind: k, desdeMes: 1, hastaMes: 12, cat: k === "ing" ? "Salario" : "" })}>
                  {tx(`+ Nuevo ${kindL[k]}`, `+ New ${kindL[k]}`)}
                </button>
              ))}
            </div>
          </div>

          {cambios.length === 0 && <div style={{ ...F.body, marginTop: 10 }}>{tx("Todavía no hay cambios. Agrega algo nuevo con los botones de arriba, o, arriba, marca en cada fila qué termina o qué cambia.", "No changes yet. Add something new with the buttons above, or scroll down to your life today and mark on each row what ends or changes.")}</div>}
          {cambios.some((c) => c.tipo === "termina" || c.tipo === "cambia" || c.tipo === "meses") && <div style={{ ...F.caption, marginTop: 8 }}>{cambios.filter((c) => c.tipo === "termina" || c.tipo === "cambia" || c.tipo === "meses").length}{tx(" ajustes sobre tu vida de hoy: se ven marcados en cada fila, abajo.", " adjustments to your life today: they're marked on each row below.")}</div>}
          {cambios.filter((c) => c.tipo === "nuevo" || c.tipo === "continua").map((c) => {
            const fila = filas.find((f) => f.key === c.ref) || filas.find((f) => f.key === c.id);
            const nombre = c.tipo === "nuevo" ? c.nombre : (fila?.nombre || "—");
            const texto = c.tipo === "continua" ? (base.find((b) => b.key === c.ref)?.vig?.apagado ? tx(`estaba apagado; cuenta en ${año}`, `was turned off; counts in ${año}`) : tx(`sigue en ${año} aunque en ${añoHoy} terminó en ${mesL(base.find((b) => b.key === c.ref)?.vig?.hasta || 12).toLowerCase()}`, `continues in ${año} even though in ${añoHoy} it ended in ${mesL(base.find((b) => b.key === c.ref)?.vig?.hasta || 12)}`))
              : c.tipo === "termina" ? (Number(c.desdeMes) <= 1 ? tx("no cuenta en todo el año", "doesn't count all year") : tx(`cuenta hasta ${mesL(Number(c.desdeMes) - 1).toLowerCase()}, después termina`, `counts through ${mesL(Number(c.desdeMes) - 1)}, then ends`))
              : c.tipo === "cambia" ? tx(`pasa a ${fm(c.monto)} desde ${mesL(c.desdeMes).toLowerCase()}`, `changes to ${fm(c.monto)} from ${mesL(c.desdeMes)}`)
              : `${tx(`entra ${fm(c.monto)}/mes de ${mesL(c.desdeMes).toLowerCase()} a ${mesL(c.hastaMes || 12).toLowerCase()}`, `${fm(c.monto)}/mo from ${mesL(c.desdeMes)} to ${mesL(c.hastaMes || 12)}`)}${Number(c.capital) > 0 && Number(c.tasa) > 0 ? ` (${fm(Number(c.capital))} × ${fmtTasa(c.tasa)} ${anualMensualTxt(c.tasaModo)})` : ""}`;
            return (
              <div key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderTop: `1px solid ${C.border}`, marginTop: 8 }}>
                <span style={{ ...F.label, color: colorK[c.kind], minWidth: 56 }}>{kindL[c.kind]}</span>
                <span style={{ ...F.body, color: C.text, flex: 1 }}><b>{nombre}</b> {texto}</span>
                <button style={{ ...btn(false), padding: "3px 10px", fontSize: 12 }} onClick={() => quitarCambio(c.id)}>{tx("Quitar", "Remove")}</button>
              </div>
            );
          })}

          {form && form.tipo === "nuevo" && (
            <div style={{ marginTop: 12, padding: 12, background: C.raised, borderRadius: R.md, border: `1px solid ${C.border}` }}>
              <div style={{ ...F.h3, marginBottom: 8 }}>
                {form.tipo === "nuevo" ? tx(`Nuevo ${kindL[form.kind]}`, `New ${kindL[form.kind]}`) : form.tipo === "termina" ? tx(`“${form.nombre}” termina`, `“${form.nombre}” ends`) : tx(`“${form.nombre}” cambia de monto`, `“${form.nombre}” changes amount`)}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8 }}>
                {form.tipo === "nuevo" && (<>
                  <div><div style={F.label}>{tx("Nombre", "Name")}</div><input style={input} value={form.nombre || ""} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder={form.kind === "ing" ? tx("Ej: Nuevo contrato", "e.g. New contract") : form.kind === "gas" ? tx("Ej: Arriendo nuevo", "e.g. New rent") : tx("Ej: Crédito carro", "e.g. Car loan")} /></div>
                  {form.kind === "ing" && <div><div style={F.label}>{tx("Tipo", "Type")}</div><select style={input} value={form.cat} onChange={(e) => setForm({ ...form, cat: e.target.value })}>{CATS_ING.map((c) => <option key={c} value={c}>{catTxt(c)}</option>)}</select></div>}
                  {form.kind === "ing" && (<>
                    {/* 11-oct-2026 (Santiago: "una inversión nueva no me deja poner
                        capital ni porcentaje y no calcula el monto"). Con capital y
                        tasa el monto mensual se deriva solo, como en Ingresos. */}
                    <div><div style={F.label}>{tx("Capital invertido (opcional)", "Capital invested (optional)")}</div>
                      <input style={input} type="number" placeholder={ejCapital()} value={form.capital || ""} onChange={(e) => {
                        const cap = Number(e.target.value) || 0, tas = Number(form.tasa) || 0;
                        const nf = { ...form, capital: e.target.value };
                        if (cap > 0 && tas > 0) nf.monto = String(Math.round(form.tasaModo === "mensual" ? cap * tas / 100 : cap * tas / 100 / 12));
                        setForm(nf);
                      }} /></div>
                    <div><div style={F.label}>{tx(`% rentabilidad ${form.tasaModo === "mensual" ? "mensual" : "anual"}`, `% return ${form.tasaModo === "mensual" ? "monthly" : "yearly"}`)}</div>
                      <input style={input} type="number" placeholder={tx("Ej: ", "e.g. ") + (form.tasaModo === "mensual" ? "1" : esUS() ? "5" : "14")} value={form.tasa || ""} onChange={(e) => {
                        const tas = Number(e.target.value) || 0, cap = Number(form.capital) || 0;
                        const nf = { ...form, tasa: e.target.value };
                        if (cap > 0 && tas > 0) nf.monto = String(Math.round(form.tasaModo === "mensual" ? cap * tas / 100 : cap * tas / 100 / 12));
                        setForm(nf);
                      }} /></div>
                    <div><div style={F.label}>{tx("Periodicidad de la tasa", "Rate period")}</div>
                      <select style={input} value={form.tasaModo || "anual"} onChange={(e) => {
                        const tm = e.target.value, cap = Number(form.capital) || 0, tas = Number(form.tasa) || 0;
                        const nf = { ...form, tasaModo: tm };
                        if (cap > 0 && tas > 0) nf.monto = String(Math.round(tm === "mensual" ? cap * tas / 100 : cap * tas / 100 / 12));
                        setForm(nf);
                      }}>
                        <option value="anual">{tx("Anual (ej: 14% al año)", "Yearly (e.g. 5% a year)")}</option>
                        <option value="mensual">{tx("Mensual (ej: 1% al mes)", "Monthly (e.g. 1% a month)")}</option>
                      </select></div>
                  </>)}
                  {form.kind === "gas" && <div><div style={F.label}>{tx("Categoría", "Category")}</div><input style={input} list="cats-gas" value={form.cat} onChange={(e) => setForm({ ...form, cat: e.target.value })} placeholder={tx("Ej: Vivienda", "e.g. Housing")} /><datalist id="cats-gas">{Object.keys(user.gastos || {}).map((c) => <option key={c} value={c} />)}</datalist></div>}
                  {form.kind === "deu" && <div><div style={F.label}>{tx("Saldo (opcional)", "Balance (optional)")}</div><input style={input} type="number" value={form.saldo || ""} onChange={(e) => setForm({ ...form, saldo: e.target.value })} /></div>}
                  {owners.length > 1 && <div><div style={F.label}>{tx("De quién", "Whose")}</div><select style={input} value={form.owner || owners[0].id} onChange={(e) => setForm({ ...form, owner: e.target.value })}>{owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></div>}
                </>)}
                {form.tipo === "nuevo" && form.kind !== "deu" && (
                  <div style={{ gridColumn: "1 / -1" }}><div style={F.label}>{tx("¿Cada cuánto?", "How often?")}</div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {[[false, tx("Cada mes", "Every month")], [true, tx("Un solo pago en el año", "One payment in the year")]].map(([v, l]) => (
                        <button key={String(v)} type="button" aria-pressed={!!form.unPago === v} onClick={() => setForm({ ...form, unPago: v, ...(v ? { desdeMes: Number(form.desdeMes) || 12, hastaMes: Number(form.desdeMes) || 12 } : { hastaMes: 12 }) })} style={{ ...btn(!!form.unPago === v), padding: "4px 10px", fontSize: 12 }}>{l}</button>
                      ))}
                    </div></div>
                )}
                {form.tipo !== "termina" && (
                  <div><div style={F.label}>{form.kind === "deu" ? tx("Cuota mensual", "Monthly payment") : form.unPago ? tx(`Valor del pago (${monedaBase()})`, `Payment amount (${monedaBase()})`) : tx(`Monto mensual (${monedaBase()})`, `Monthly amount (${monedaBase()})`)}</div><input style={input} type="number" value={form.monto || ""} onChange={(e) => setForm({ ...form, monto: e.target.value })} />
                    {form.kind === "ing" && Number(form.capital) > 0 && Number(form.tasa) > 0 && (
                      <div style={{ ...F.caption, color: C.ok, marginTop: 4 }}>
                        {fm(Number(form.capital))} × {fmtTasa(form.tasa)} {anualMensualTxt(form.tasaModo)} = {fm(Number(form.monto) || 0)}{tx("/mes", "/mo")} · {fm((Number(form.monto) || 0) * 12)} {tx("al año", "a year")}
                      </div>
                    )}
                  </div>
                )}
                <div><div style={F.label}>{form.tipo === "termina" ? tx("Último mes que cuenta", "Last month it counts") : form.unPago ? tx("En qué mes", "Which month") : tx("Desde", "From")}</div>
                  <select style={input} value={form.desdeMes} onChange={(e) => setForm({ ...form, desdeMes: Number(e.target.value), ...(form.unPago ? { hastaMes: Number(e.target.value) } : {}) })}>
                    {MESES.map((m) => <option key={m.v} value={form.tipo === "termina" ? m.v + 1 : m.v}>{mesL(m.v)}</option>)}
                  </select></div>
                {form.tipo === "nuevo" && !form.unPago && (
                  <div><div style={F.label}>{tx("Hasta", "To")}</div>
                    <select style={input} value={form.hastaMes} onChange={(e) => setForm({ ...form, hastaMes: Number(e.target.value) })}>
                      {MESES.map((m) => <option key={m.v} value={m.v}>{mesL(m.v)}</option>)}
                    </select></div>
                )}
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
                <button style={btn(true)} disabled={form.tipo === "nuevo" && !form.nombre} onClick={() => agregarCambio(form)}>{tx("Agregar", "Add")}</button>
                <button style={btn(false)} onClick={() => setForm(null)}>{tx("Cancelar", "Cancel")}</button>
              </div>
            </div>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
          <button type="button" style={btn(true)} onClick={() => { setPaso("resultado"); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" }); }}>{tx(`Ver Resultado ${año} →`, `See Result ${año} →`)}</button>
        </div>
        </>)}
      </>)}
    </div>
  );
}

// ─── Renta del año anterior que se paga en el año simulado ─────────────────
// 29-oct-2026 (Santiago: "en la proyección del año siguiente uno no ve el impuesto del 2026,
// el que se generó"; "se paga en un solo mes"; "por persona natural y por jurídica").
function fechaPago(t) {
  // EE. UU.: 4 pagos estimados (Form 1040-ES), 15 de enero, abril, junio y septiembre.
  if (esUS()) {
    const lista = t.meses.map((m) => tx(`${m.dia || 15} ${mesL(m.mes).slice(0, 3).toLowerCase()}`, `${mesL(m.mes).slice(0, 3)} ${m.dia || 15}`));
    const unir = (xs) => xs.length > 1 ? xs.slice(0, -1).join(", ") + tx(" y ", " and ") + xs[xs.length - 1] : xs[0] || "";
    return tx(`en ${t.meses.length} pagos: ${unir(lista)}`, `in ${t.meses.length} payments: ${unir(lista)}`);
  }
  const f = (m) => (m.dia ? tx(`el ${m.dia} de ${mesL(m.mes).toLowerCase()}`, `on ${mesL(m.mes)} ${m.dia}`) : tx(`en ${mesL(m.mes).toLowerCase()}`, `in ${mesL(m.mes)}`));
  return t.meses.length > 1 ? tx(`en dos cuotas: ${t.meses.map((m) => mesL(m.mes).toLowerCase()).join(" y ")}`, `in two installments: ${t.meses.map((m) => mesL(m.mes)).join(" and ")}`) : f(t.meses[0]);
}
// 29-oct-2026 (Santiago: "cómo dejar claro que la declaración es cobro y la retención no;
// así como está uno cree que también se la están cobrando"). Dos bloques separados:
// lo que ya te descuentan al pagarte (no sale aparte de tu bolsillo) y lo que pagas al declarar.
function GrupoImpuestos({ pago, año, porMes, onNavigate, onVerMes }) {
  const ret = porMes.reduce((a, m) => a + (m.retencion || 0), 0);
  const tit = (pago?.titulares || []).filter((t) => t.total > 0 || t.fuente !== "motor");
  const alDeclarar = pago?.total || 0;
  const falta = (pago?.porMes || []).map((v, i) => ({ v, i, queda: porMes[i]?.queda ?? 0 })).filter((x) => x.v > 0 && x.queda < 0);
  const link = { ...F.caption, color: C.accent, background: "none", border: "none", padding: 0, cursor: "pointer", textDecoration: "underline" };
  const bloque = (titulo, sub, valor, color, hijos) => (
    <div style={{ marginTop: 8, border: `1px solid ${C.border}`, borderRadius: R.md, overflow: "hidden" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "8px 10px", background: C.raised, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ ...F.h3, fontSize: 13, color: C.text }}>{titulo}</div>
          <div style={F.caption}>{sub}</div>
        </div>
        <span style={{ ...F.mono, fontSize: 14, fontWeight: 700, color }}>{valor}</span>
      </div>
      {hijos}
    </div>
  );
  const fila = (key, nombre, sub, derecha, colorDer = C.text) => (
    <div key={key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "8px 10px", borderTop: `1px solid ${C.border}`, flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
        <div style={{ ...F.body, color: C.text }}>{nombre}</div>
        <div style={F.caption}>{sub}</div>
      </div>
      <span style={{ ...F.mono, fontSize: 13, color: colorDer }}>{derecha}</span>
    </div>
  );
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "6px 0" }}>
        <span style={{ ...F.label, color: C.purple, whiteSpace: "nowrap" }}>{esUS() ? tx("impuestos (IRS y estado)", "taxes (IRS & state)") : tx("impuestos de renta", "income taxes")}</span>
        <span style={{ ...F.caption }}>{esUS() ? tx(`en total, tus impuestos de ${año} pesan ${fm(ret + alDeclarar)}`, `in total, your ${año} taxes come to ${fm(ret + alDeclarar)}`) : tx(`en total, tu renta de ${año} pesa ${fm(ret + alDeclarar)}`, `in total, your ${año} income tax comes to ${fm(ret + alDeclarar)}`)}</span>
      </div>
      {esUS() ? (<>
        {/* 3-nov-2026 — EE. UU.: la nómina retiene federal, estatal y FICA del W-2; lo demás
            (freelance, arriendos, inversiones) se paga en 4 pagos estimados del mismo año. */}
        {bloque(tx("1 · Ya te lo retiene tu nómina", "1 · Already withheld from your paycheck"), tx("Federal, estatal y FICA que tu empleador descuenta de tu salario (W-2). No es un cobro aparte: por eso a tu cuenta llega menos de lo que registraste como ingreso.", "Federal, state and FICA your employer takes out of your salary (W-2). It isn't a separate charge: that's why less reaches your account than the income you entered."), `${fm(ret / 12)}${tx("/mes", "/mo")}`, C.muted,
          fila("ret", tx("Retención de nómina (W-2)", "Payroll withholding (W-2)"), tx(`${fm(ret)} en ${año} · estimada con tus salarios de este escenario, tu estado civil, tu estado y las tablas vigentes del IRS.`, `${fm(ret)} in ${año} · estimated from this scenario's wages, your filing status, your state and current IRS tables.`), tx("ya descontada", "already withheld"), C.muted))}
        {bloque(tx("2 · Lo que pagas aparte: pagos estimados", "2 · What you pay separately: estimated taxes"), tx(`Lo que no cubre la nómina (freelance, arriendos, inversiones) se paga en 4 cuotas con el Form 1040-ES. Si a fin de año falta o sobra, se ajusta al declarar en abril de ${año + 1}.`, `What your paycheck doesn't cover (freelance, rentals, investments) is paid in 4 installments with Form 1040-ES. Any difference is settled when you file in April ${año + 1}.`), fm(alDeclarar), alDeclarar > 0 ? C.danger : C.ok,
          tit.length ? tit.map((t) => fila(t.name, t.name,
            <>{t.total > 0 ? tx(`Paga ${fechaPago(t)}`, `Pays ${fechaPago(t)}`) : tx("La nómina cubre su impuesto", "Payroll withholding covers the tax")}{" · "}<button type="button" onClick={() => onNavigate?.("tax")} style={link}>{tx("ver en Impuestos", "see Tax Planning")}</button>
              {t.total > 0 && <>{" · "}<button type="button" onClick={() => onVerMes(t.meses[0].mes)} style={link}>{tx("ver ese mes", "see that month")}</button></>}</>,
            t.total > 0 ? tx(`paga ${fm(t.total)}`, `pays ${fm(t.total)}`) : tx("no paga", "nothing due"), t.total > 0 ? C.danger : C.ok)) : fila("nada", tx("Sin pagos estimados", "No estimated payments"), tx("La nómina cubre tu impuesto en este escenario.", "Payroll withholding covers your tax in this scenario."), tx("no paga", "nothing due"), C.ok))}
      </>) : (<>
      {bloque(tx("1 · Ya te lo descuentan al pagarte", "1 · Already deducted when you're paid"), tx("Retención en la fuente. No es un cobro aparte: es parte de tu impuesto, pagado por adelantado. Por eso a tu cuenta llega menos de lo que registraste como ingreso.", "Income tax withheld at source. It isn't a separate charge: it's part of your tax, paid in advance. That's why less reaches your account than the income you entered."), `${fm(ret / 12)}${tx("/mes", "/mo")}`, C.muted,
        fila("ret", tx("Retención en la fuente", "Income tax withheld at source"), tx(`${fm(ret)} en ${año} · sale de cada ingreso con la tabla vigente (y la autorretención de las sociedades). Al declarar se resta del impuesto.`, `${fm(ret)} in ${año} · based on the withholding in your last tax return, adjusted to this scenario's income. It's subtracted from the tax when you file.`), tx("ya descontada", "already deducted"), C.muted))}
      {onNavigate && <button type="button" onClick={() => onNavigate("taxcalc")} style={{ ...link, display: "block", margin: "8px 0 0" }}>{tx(`Se calcula en Impuestos › Próxima declaración: ajústalo allá`, "Calculated in Taxes › Next return: adjust it there")}</button>}
      {bloque(tx("2 · Lo que pagas de tu bolsillo al declarar", "2 · What you pay out of pocket when you file"), tx(`La declaración de ${año - 1}: impuesto − lo que ya te retuvieron + anticipo. Sale de una vez, en la fecha de cada uno.`, `The ${año - 1} tax return: tax − what was already withheld + advance payment. Paid once, on each person's due date.`), fm(alDeclarar), alDeclarar > 0 ? C.danger : C.ok,
        tit.map((t) => fila(t.name, `${t.name} · ${t.type === "juridica" ? tx("sociedad", "company") : tx("persona natural", "individual")}`,
          <>{t.total > 0 ? tx(`Paga ${fechaPago(t)}`, `Pays ${fechaPago(t)}`) : tx("Lo retenido cubre su impuesto", "Withholding covers the tax")}{" · "}{t.fuente === "motor" ? tx("aproximado (sin declaración)", "approximate (no tax return)") : <button type="button" onClick={() => onNavigate?.("taxcalc")} style={link}>{tx("de la Calculadora", "from the Calculator")}</button>}
            {t.total > 0 && <>{" · "}<button type="button" onClick={() => onVerMes(t.meses[0].mes)} style={link}>{tx("ver ese mes", "see that month")}</button></>}</>,
          t.total > 0 ? tx(`paga ${fm(t.total)}`, `pays ${fm(t.total)}`) : t.saldo < 0 ? tx(`no paga · saldo a favor ${fm(-t.saldo)}`, `nothing due · refund ${fm(-t.saldo)}`) : tx("no paga", "nothing due"), t.total > 0 ? C.danger : C.ok)))}
      </>)}
      {falta.length > 0 && <div style={{ ...F.caption, color: C.danger, padding: "6px 2px" }}>{falta.map((x) => tx(`En ${mesL(x.i + 1).toLowerCase()} te faltan ${fm(-x.queda)}`, `In ${mesL(x.i + 1)} you're short ${fm(-x.queda)}`)).join("; ")}{tx(": conviene ir apartando desde antes.", ": it's worth setting money aside ahead of time.")}</div>}
    </div>
  );
}

// ─── «¿Y si…? Mueve cada valor» + «Cómo se comporta tu año» ───────────────
// 10-dic-2026: las mismas perillas y la misma lectura que el simulador de este año, para el año
// simulado. Cada ítem se mueve sobre su monto del mes típico; la gráfica muestra lo que entra y lo
// que sale cada mes, y marca los meses en que falta.
function SimYSi({ porMes, año, mesFoco = null, onMes }) {
  const datos = porMes.map((m) => ({ m: mesL(m.mes).slice(0, 3), entra: Math.round(m.ingresos - m.retencion), sale: Math.round(m.egresos) }));
  const faltan = porMes.filter((m) => m.queda < -0.5);
  const totalFalta = faltan.reduce((a, m) => a - m.queda, 0);
  return (
    <div style={{ background: C.raised, borderRadius: R.md, padding: 16, minWidth: 0, margin: "0 0 16px" }}>
      <div style={{ fontSize: 16, fontWeight: 600, color: C.text }}>{tx("Cómo se comporta tu año: lo que entra y lo que sale", "How your year behaves: what comes in and what goes out")}</div>
      <div style={{ ...F.caption, marginBottom: 8 }}>{tx(`Cada mes de ${año}, al mes`, `Each month of ${año}`)}</div>
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={datos} onClick={(e) => { const i = e && e.activeTooltipIndex; if (onMes && i != null) onMes(Number(i) + 1); }} style={{ cursor: onMes ? "pointer" : undefined }}>
          <ChartGradients />
          {mesFoco && <ReferenceLine x={datos[mesFoco - 1]?.m} stroke={C.text} strokeDasharray="4 4" />}
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="m" {...axisProps} />
          <YAxis {...axisProps} width={104} tickFormatter={(v) => fm(v).replace(/ /g, "\u00A0")} />
          <Tooltip content={<ChartTooltip formatter={(v) => fm(v)} />} />
          <Area type="monotone" dataKey="entra" name={tx("Entra", "Comes in")} stroke="#3b82f6" fill="rgba(59,130,246,0.15)" strokeWidth={2.5} dot={false} />
          <Area type="monotone" dataKey="sale" name={tx("Sale", "Goes out")} stroke="#f5a524" fill="rgba(245,165,36,0.10)" strokeWidth={2.5} dot={false} />
          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} iconType="circle" />
        </AreaChart>
      </ResponsiveContainer>
      <div style={{ fontSize: 13, marginTop: 8, padding: "8px 11px", borderRadius: 10,
            background: faltan.length ? "rgba(255,80,0,0.10)" : "rgba(0,200,5,0.10)",
            border: `1px solid ${faltan.length ? "rgba(255,80,0,0.28)" : "rgba(0,200,5,0.28)"}`, color: C.text }}>
        {faltan.length
          ? tx(`Falta en ${faltan.map((m) => mesF(m.mes)).join(", ")}: ${fm(totalFalta)} en total. En esos meses sale más de lo que entra.`, `Short in ${faltan.map((m) => mesL(m.mes)).join(", ")}: ${fm(totalFalta)} in total. Those months more goes out than comes in.`)
          : tx(`Te alcanza todos los meses de ${año}.`, `It covers every month of ${año}.`)}
      </div>
    </div>
  );
}
