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
import { opcionesAnio } from "../lib/opcionesAnio.js";
import { extrasIngresoDelMes } from "../lib/ingresosExtra.js";
import { extrasCajaDelMes } from "../lib/gastosExtra.js";
import { useLayoutEffect, useState, useMemo, useEffect, useRef } from "react";
// En el navegador, antes de pintar (para acomodar la página sin que se vea el salto); en las pruebas (sin navegador), un efecto normal.
const alPintar = typeof window !== "undefined" ? useLayoutEffect : useEffect;
import PageHeader from "./PageHeader";
import { estimarImpuestoReferente, pagosDeclaracion } from "../lib/impuestoReferente";
import { C, Cα, F, R } from "../lib/designTokens";
import SankeyFlujo from "./SankeyFlujo";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine, Legend } from "recharts";
import { ChartGradients, ChartTooltip, axisProps, gridProps, CHART } from "../lib/chartTheme.jsx";
import { snapshotPatrimonio, estimarAmortizacionAnual } from "../lib/proyeccionPatrimonio.js";
import { montoDelMes, promedioMesActivo, getFrecuencia, getMonto, MESES, getMesActual, rangoEfectivo } from "../lib/flowHelpers.js";
import { cuotaDeudaDelMes, retencionDelMes, FreedomBarLive } from "./SimuladorAvanzado";
import { metricasPromedioAño } from "../lib/nivelVista.js";
import { nivelLibertad } from "../lib/metrics.js";
import { activosDelAnio, aplicarVentas, usosDelAnio, resumenCapital, mesRenta, parecenDeActivo, pagaCompleta } from "../lib/ventaEnAnio.js";
import AjustaAnio, { TablaCapital } from "./AjustaAnio";
import { loDeAntes } from "../lib/inicioDelAnio.js";
import { paraLeerElAnio } from "../lib/lecturaDelAnio.js";
import { hayCambios, borradorValido as leerBorrador, alGuardar, alCopiar, conCambio, ventasSinUsos, cambioViejo, cuentaCambios } from "../lib/escenariosAnio.js";

// 3-nov-2026: cifras y meses según la región de la sesión (region.js). Colombia
// sale igual que antes; EE. UU. con formato $1,234 / $2.5M y meses en el idioma.
const fm = (n) => plata(n);
const mesL = (m) => (m >= 1 && m <= 12 ? nombreMes(m) : "");
// Mes dentro de una frase: en español va en minúscula ("desde marzo"); en inglés, con mayúscula.
const mesF = (m) => (esEN() ? mesL(m) : mesL(m).toLowerCase());
// Tasa con hasta 2 decimales en el formato del país: 14% · 1,5% (CO) · 1.5% (US).
const fmtTasa = (n) => { if (n === "" || n == null) return ""; const v = Number(n); if (!Number.isFinite(v)) return String(n) + "%"; return v.toLocaleString(localeCifras(), { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + "%"; };
// Ejemplo de capital para los campos: CO "Ej: 500000000" (igual que antes); EE. UU. 50000.
// Rótulos del Sankey. Colombia en español: null → los de siempre del componente.
const labelsSankey = () => {
  if (esUS()) return {
    retencion: tx("Retención de nómina", "Payroll withholding"), retencionNota: tx("no llega a tu cuenta", "never hits your account"),
    impuesto: tx("Pagos estimados", "Estimated taxes"), impuestoNota: tx("IRS y estado", "IRS & state"),
    aportes: tx("Aportes de retiro", "Retirement contributions"), aportesNota: "401(k), IRA",
    cuotas: tx("Cuotas de deuda", "Debt payments"), cuotasNota: tx("capital + interés", "principal + interest"),
    titulo: tx("¿Por dónde se va tu plata?", "Where your money goes"), bruto: tx("Ingreso bruto", "Gross income"), nuevo: tx("nuevo", "new"), otros: (n) => tx(`Otros (${n})`, `Other (${n})`),
    pie: (monto) => tx(`El ancho de cada cinta es la plata: entran ${monto}.`, `Each ribbon's width is the money: ${monto} coming in.`),
  };
  if (!esEN()) return null;
  return { retencion: "Income tax withheld", retencionNota: "never hits your account", impuesto: "Income tax", impuestoNota: "balance due", aportes: "Mandatory contributions", aportesNota: "health and pension", cuotas: "Debt payments", cuotasNota: "principal + interest", titulo: "Where your money goes", bruto: "Gross income", nuevo: "new", otros: (n) => `Other (${n})`, pie: (monto) => `Each ribbon's width is the money: ${monto} coming in.` };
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
/**
 * Lo que pasa con tu capital en cada mes, para el detalle del mes. 30-dic-2026 (Santiago: «se crean unas inversiones nuevas…
 * cuando voy al detalle de ese mes no veo ese ingreso nuevo»): el mes dice qué vendes, qué creas, en qué
 * inviertes y qué pagas, y desde cuándo te paga cada cosa. Antes el mes de la inversión no decía nada de ella.
 * @param ventas  activos que vendes, usas o se te vencen ese año (activosDelAnio con estado distinto de «sigue»)
 * @param usos    decisiones con el capital (usosDelAnio)
 * @returns {Array<Array<{ tipo: "entra"|"sale"|"cambia", texto: string }>>} 12 listas, una por mes
 */
export function eventosDeCapital(ventas = [], usos = []) {
  const ev = MESES.map(() => []);
  const mesDe = (m) => Math.min(12, Math.max(1, Math.round(Number(m)) || 1));
  ventas.forEach((v) => {
    const que = v.estado === "vence" ? tx(`vence ${v.nombre}`, `${v.nombre} matures`) : v.liquidez ? tx(`usas ${v.nombre}`, `you use ${v.nombre}`) : tx(`vendes ${v.nombre}`, `you sell ${v.nombre}`);
    ev[mesDe(v.mes) - 1].push({ tipo: "cambia", texto: tx(`${que} y te quedan ${fm(v.disponible)} de capital disponible`, `${que}: ${fm(v.disponible)} of available capital`) });
  });
  usos.forEach((u) => {
    const m = mesDe(u.mes);
    if (u.tipo === "deuda") {
      ev[m - 1].push({ tipo: "cambia", texto: pagaCompleta(u) ? tx(`pagas ${u.nombre} con ${fm(u.monto)} de tu capital`, `you pay off ${u.nombre} with ${fm(u.monto)} of your capital`) : tx(`abonas ${fm(u.monto)} de tu capital a ${u.nombre}`, `you pay ${fm(u.monto)} of your capital towards ${u.nombre}`) });
      return;
    }
    const desde = mesRenta(u);
    // Si después vendes ese activo, lo que le inviertes solo paga hasta el mes anterior a la venta.
    const venta = u.tipo === "aporta" && u.activoId != null ? ventas.find((v) => String(v.id) === String(u.activoId)) : null;
    const paga = Number(u.renta) > 0 && !(venta && mesDe(venta.mes) <= desde);
    const cuando = !paga ? (Number(u.renta) > 0 ? tx("; no alcanza a pagarte renta antes de la venta", "; no income before the sale") : tx("; sin renta", "; no income"))
      : desde === m ? tx(`; te paga ${fm(u.renta)} al mes desde este mes`, `; pays you ${fm(u.renta)}/mo from this month`)
      : tx(`; te paga ${fm(u.renta)} al mes desde ${mesF(desde)}`, `; pays you ${fm(u.renta)}/mo from ${mesL(desde)}`);
    ev[m - 1].push({ tipo: "entra", texto: u.tipo === "aporta"
      ? tx(`inviertes ${fm(u.monto)} de tu capital en ${u.nombre}${cuando}`, `you invest ${fm(u.monto)} of your capital in ${u.nombre}${cuando}`)
      : tx(`creas la inversión ${u.nombre} con ${fm(u.monto)} de tu capital${cuando}`, `you create the investment ${u.nombre} with ${fm(u.monto)} of your capital${cuando}`) });
    if (paga && desde !== m) ev[desde - 1].push({ tipo: "entra", texto: tx(`${u.nombre} empieza a pagarte ${fm(u.renta)} al mes`, `${u.nombre} starts paying you ${fm(u.renta)}/mo`) });
  });
  return ev;
}
/**
 * Qué se muestra en «¿Por qué cambia frente a hoy?»: los `n` cambios que más pesan y, además, todo lo nuevo que creas,
 * aunque pese menos. 30-dic-2026 (Santiago, buscando su inversión nueva en esa lista: «ni aquí»): la inversión nueva
 * quedaba de sexta por tamaño, así que nunca salía.
 * @param lista  cambios ya ordenados de mayor a menor: [{ nombre, d, nuevo }]
 */
export function masPesanYLoNuevo(lista = [], n = 5) {
  return [...lista.slice(0, n), ...lista.slice(n).filter((x) => x.nuevo)];
}
/**
 * Las deudas que ya terminaste de pagar no existen el año entrante (no entran a construirBase), pero las cuotas que sí
 * pagaste este año son parte de «hoy» (el año en curso tal como fue): así la comparación muestra lo que te liberas.
 * 30-dic-2026: antes una deuda pagada con saldo 0 se perdía también de «hoy».
 * @returns renglones de deuda con sus 12 meses reales del año en curso (solo las que pagaron algo ese año)
 */
export function deudasPagadasHoy(user, añoHoy) {
  const trm = user?.trm || 4200;
  return (user?.deudas || []).filter((d) => d && d.pagada === true && d.sim !== false).map((d, k) => ({
    key: `deu:pagada:${d.id ?? k}`, kind: "deu", nombre: d.n || d.nombre || tx("Deuda", "Debt"), cat: d.tipo || "", origen: "hoy",
    // Para estimar el impuesto de hoy se usa el saldo que tenía cuando la pagaste, si se sabe.
    ref: { ...d, mt: Number(d.saldoAlPagar) || 0 },
    meses: MESES.map((m) => cuotaMes(d, d.pago || d.pg || 0, añoHoy, m.v, trm)),
  })).filter((f) => f.meses.some((v) => v > 0.5));
}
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
        // 1-ene-2027: los gastos extraordinarios que salen de caja ese año, en su mes (lib/gastosExtra.js): los fechados ese año
        // y las cuotas o el pago con tarjeta de una compra del año anterior. «Hoy» y el plan los cuentan, igual que «Resultado»
        // de cada año, en un renglón aparte (filaExtraordinarios, abajo). No son recurrentes: el impuesto y el nivel se estiman sin ellos.
        extrasReal: (año) => MESES.map((m) => extrasCajaDelMes(g, año, m.v, trm)),
      });
    });
  });
  (user.deudas || []).forEach((d, idx) => {
    // 30-dic-2026 (Santiago: «ya se pagó esa deuda… es un bug»). Una deuda marcada
    // como pagada no existe el año entrante, aunque conserve escrito un saldo: antes solo se miraba el saldo.
    if ((d.mt || 0) <= 0 || d.pagada === true) return;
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

/**
 * Lo extraordinario que sale de caja en `año` (lib/gastosExtra.js): compras ya hechas cuyo pago —la tarjeta, las cuotas— cae
 * ese año, y gastos extraordinarios fechados ese año. Va en UN renglón aparte, el mismo para el plan y para «Hoy».
 *
 * Revisión independiente del PR 280. Primero: «Resultado» de cada año contaba estos pagos y «Año entrante» no. Después (tercera
 * pasada): sumados dentro de los 12 meses de cada gasto, se perdían cuando el activo de ese gasto se vendía (antes del año o en
 * él: la venta pone el renglón en cero) y dañaban lo que se dice de ese gasto (un pago anual pasaba a verse como varios pagos).
 * Por eso van aparte:
 *   · cuenta lo de todos los gastos encendidos en Mi dinero, también los de un activo que se vende: una cuota ya comprometida
 *     no se va con la venta, y «Resultado» de ese año la cuenta;
 *   · los cambios y los interruptores del escenario no lo tocan (no es un gasto que se repite: es plata ya gastada); se cambia
 *     en Gastos, donde está escrito;
 *   · el impuesto y el nivel se estiman sin él (usuarioFuturo lo salta).
 * @param base  los renglones de construirBase (los de gasto traen `extrasReal`)
 * @returns el renglón, o null si ese año no cae ninguno. `de`: de qué gasto es cada parte, con sus 12 meses.
 */
export const CLAVE_EXTRAORDINARIOS = "extras:gas";
export function filaExtraordinarios(base, año) {
  const meses = MESES.map(() => 0), de = [];
  (base || []).forEach((b) => {
    if (!b || b.kind !== "gas" || !b.extrasReal || b.vig?.apagado) return;
    const x = b.extrasReal(año), total = x.reduce((a, v) => a + v, 0);
    if (!(total > 0.5)) return;
    x.forEach((v, i) => { meses[i] += v; });
    de.push({ nombre: b.nombre, total, meses: x });
  });
  return de.length ? { key: CLAVE_EXTRAORDINARIOS, kind: "gas", origen: "extras", nombre: tx("Pagos extraordinarios", "One-off payments"), cat: tx("Extraordinarios", "One-off"), montoTipico: 0, meses, de } : null;
}
const esExtraordinarios = (f) => !!f && f.origen === "extras";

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
      // 29-dic-2026: «solo unos meses» puede traer también cuánto vale en esos meses (c.monto).
      const hasta = Number(c.hastaMes) || 12, conMonto = c.monto != null && c.monto !== "" && Number.isFinite(Number(c.monto));
      fila.meses = fila.meses.map((v, i) => (i + 1 >= desde && i + 1 <= hasta ? (conMonto ? Number(c.monto) : v) : 0));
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
    // Sin lo extraordinario (filaExtraordinarios): no es recurrente y no cambia lo que se declara.
    if (esExtraordinarios(f)) return;
    const avg = f.meses.reduce((s, v) => s + v, 0) / 12;
    const base = f.ref || {};
    // Las filas ya están en la moneda base del país (pesos en Colombia, dólares en EE. UU.).
    // 1-ene-2027: los 12 meses de la fila YA son el año que se calcula. Las fechas del renglón original (empieza en tal año,
    // termina en tal otro, la venta de su activo) ya están en esos meses y no se vuelven a aplicar: el motor de impuestos las
    // compara con el año del reloj, y un ingreso que empieza el año del plan (un arriendo desde marzo, la renta de lo que
    // inviertes con tu capital) entraba al mes a mes pero quedaba sin impuesto.
    const comun = { frecuencia: "variable", montosMensuales: f.meses, moneda: monedaBase(), sim: true, desdeMes: 1, hastaMes: 12,
      desdeAnio: undefined, hastaAnio: undefined, finAnio: undefined, finMes: undefined, _seVende: undefined, _delAnio: undefined };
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

/**
 * La base de un plan: los renglones de Mi dinero (`construirBase`) con lo que ya está escrito que pasa ANTES del año del plan
 * (`loDeAntes`, lib/inicioDelAnio.js). 1-ene-2027.
 *   · Lo que ya no cuenta sigue en la lista con su motivo (`antes`): no se puede prender y las claves de los demás no se corren.
 *   · La deuda de un activo ya vendido que esa venta no alcanzó a pagar sigue con su cuota y dice de qué era (`deActivoIdo`).
 *   · A una deuda abonada con el capital se le baja el saldo en una COPIA (`abonadoAntes`): el renglón de Mi dinero no se toca.
 *     `originalDe` devuelve el renglón de verdad a partir de la copia (es el que se conecta a un activo).
 *   · La renta de lo invertido con el capital entra como un renglón más (`delCapital`), sin clave vieja (`oldKey` es la
 *     posición en la lista y chocaría con la de los ingresos de la persona).
 * @param baseHoy  construirBase(user)
 * @param antes    loDeAntes(user, año, …)
 * @param trm      la TRM de los datos
 * @returns {{ base: object[], originalDe: WeakMap }}
 */
export function baseConLoDeAntes(baseHoy = [], antes = { hay: false }, trm = 4200) {
  const originalDe = new WeakMap();
  if (!antes || !antes.hay) return { base: baseHoy, originalDe };
  const t = trm || 4200;
  const filas = baseHoy.map((b) => {
    if (b.kind !== "deu") { const m = antes.seFue(b.ref); return m ? { ...b, antes: m } : b; }
    const pagada = antes.deudaPagada.get(b.ref);
    if (pagada) return { ...b, antes: pagada };
    const suActivo = b.ref.la || b.ref.link, ido = suActivo != null && antes.idos.has(suActivo) ? antes.ventas.find((v) => v.activoId === suActivo) : null;
    const b2 = ido ? { ...b, deActivoIdo: { activo: ido.nombre, tipo: ido.tipo, anio: ido.anio, mes: ido.mes, ...(ido.sinMes ? { sinMes: true } : {}) } } : b;
    const abono = antes.abonado.get(b.ref) || 0;
    if (!(abono > 0)) return b2;
    const ref = { ...b.ref, mt: Math.max(0, (Number(b.ref.mt) || 0) - abono / (aBase(b.ref.moneda, t) || 1)) };
    originalDe.set(ref, b.ref);
    return { ...b2, ref, abonadoAntes: abono };
  });
  const rentas = antes.rentas.length ? construirBase({ ingresos: antes.rentas, gastos: {}, deudas: [], trm }).map((b) => ({ ...b, oldKey: undefined, delCapital: b.ref._delCapital })) : [];
  return { base: [...filas, ...rentas], originalDe };
}

// ═══════════════════════════════════════════════════════════════════════════
export default function SimuladorFuturo({ user, escenarios = [], onUpdate, onNavigate, pasoInicial = null, subInicial = 1, onCambiarPaso = null, onConectar = null, borrador = null, onBorrador = null, soloLectura = false }) {
  const añoHoy = getMesActual().año;
  // 10-dic-2026 (Santiago: "empieza con un escenario ya creado cuando uno ni siquiera ha prendido,
  // apagado o modificado nada… no es intuitivo"). Se abre en «tu año entrante igual que hoy», sin
  // escenario. Solo se abre uno guardado si ya tiene cambios o interruptores tuyos.
  const conTrabajo = (e) => (e?.cambios || []).length > 0 || Object.keys(e?.activos || {}).length > 0 || Object.keys(e?.ventas || {}).length > 0 || (e?.usosCapital || []).length > 0;
  // ═══ 29-dic-2026 · Guardar igual que en «Próximos 10 años» (Santiago, 24-nov: «debería ser guardar el actual o guardar
  // como copia»; «trabajé un modelo y se me perdió»; hoy: «no es muy clara la guardada del escenario año entrante»).
  // Lo que cambias vive en una copia de trabajo (`trabajo`): la lista de escenarios solo se toca con «Guardar» o
  // «Guardar como copia». La copia de trabajo se guarda con la cuenta (`onBorrador`) para no perderla al salir.
  const borradorValido = leerBorrador(borrador, escenarios);
  const [trabajo, setTrabajoEstado] = useState(borradorValido);
  const trabajoRef = useRef(borradorValido);
  // ¿Hay una copia de trabajo guardada con la cuenta? Si no la hay, «quitarla» no escribe nada (abrir otro escenario no
  // debe disparar un guardado).
  const borradorGuardado = useRef(!!borrador);
  const ponTrabajo = (t) => {
    trabajoRef.current = t; setTrabajoEstado(t);
    if (onBorrador && (t || borradorGuardado.current)) onBorrador(t);
    borradorGuardado.current = !!t;
  };
  // 1-ene-2027 (Santiago: «el año entrante, o sea el 2028, lo sigue tomando como si fuese el 2027»). Se abría el último
  // escenario con trabajo sin mirar su año: en enero ese era el que se armó el año pasado para el año que ya empezó. Ahora se
  // abre el último del año que sigue (o de después) y, si no hay, uno nuevo. Los de años que ya llegaron siguen en la lista,
  // con su año. Si quedó trabajo sin guardar se abre ese, sea del año que sea: no se pierde.
  const delAñoQueViene = (e) => (Number(e?.año) || añoHoy + 1) > añoHoy;
  const ultimoDelAñoQueViene = () => [...escenarios].reverse().find((e) => conTrabajo(e) && delAñoQueViene(e)) || null;
  // Una copia de trabajo idéntica a lo guardado (cambiar algo y deshacerlo) no es trabajo sin guardar: no decide cuál se abre.
  const borradorConCambios = borradorValido && hayCambios(borradorValido.esc, escenarios.find((e) => e.id === borradorValido.de) || null) ? borradorValido : null;
  const [selId, setSelId] = useState(() => (borradorConCambios ? borradorConCambios.de : ultimoDelAñoQueViene()?.id || null));
  const [mesFoco, setMesFoco] = useState(null); // null = mes típico
  // 4-nov-2026 (Santiago: "se ve atacada gráficamente, no hay jerarquía; todo
  // tiene la misma importancia y uno no sabe por dónde empezar"). La respuesta
  // va primero y grande; luego por qué cambia, el mes a mes y el año. La tabla
  // concepto por concepto y el detalle ítem por ítem quedan plegados.
  const [verTabla, setVerTabla] = useState(false);
  const [verDetalle, setVerDetalle] = useState(false);
  const [mesHover, setMesHover] = useState(null);
  const [nombreNuevo, setNombreNuevo] = useState("");

  const escVirtual = useMemo(() => ({ id: null, nombre: tx(`Mi ${añoHoy + 1}`, `My ${añoHoy + 1}`), año: añoHoy + 1, cambios: [], virtual: true }), [añoHoy]);
  const escGuardado = escenarios.find((e) => e.id === selId) || null;
  // La copia de trabajo solo vale para el escenario del que salió (o para uno nuevo, si no hay ninguno abierto).
  const enTrabajo = trabajo && (trabajo.de ?? null) === (escGuardado ? escGuardado.id : null) ? trabajo.esc : null;
  const esc = enTrabajo || escGuardado || escVirtual;
  const [editarEsc, setEditarEsc] = useState(false);
  // 10-dic-2026 (Santiago: "debería estar dividida en 2 secciones: una donde se ajustan cambios y la
  // otra donde se ve cómo quedó el escenario"). Sin cambios todavía, se abre en «Ajusta»; con un
  // escenario guardado, en «Resultado». Dentro de «Ajusta» hay tres pasos (`sub`); el cuarto es el resultado.
  const [paso, setPasoLocal] = useState(() => pasoInicial || (ultimoDelAñoQueViene() ? "resultado" : "ajustar"));
  const [sub, setSub] = useState(() => ([1, 2, 3].includes(Number(subInicial)) ? Number(subInicial) : 1));
  // El menú tiene «Resultado» y «Ajusta» como dos entradas: los pasos de arriba y el menú se mueven juntos.
  useEffect(() => { if (pasoInicial) setPasoLocal(pasoInicial); }, [pasoInicial]);
  const setPaso = (p) => { setPasoLocal(p); if (onCambiarPaso) onCambiarPaso(p); };
  const pasoActual = paso === "resultado" ? 4 : sub;
  // 29-dic-2026 (Santiago: «es un proceso que sube, baja»). Al cambiar de paso, la página queda con los pasos arriba y el
  // contenido del paso justo debajo; si los pasos ya estaban a la vista, no se mueve. Se acomoda después de pintar el paso
  // nuevo: al cambiar el contenido el navegador corre la página por su cuenta (de un paso corto a uno largo dejaba al final).
  const pasosRef = useRef(null);
  const acomodo = useRef(null);
  const [salto, setSalto] = useState(0);
  const irAPaso = (n) => {
    if (typeof window !== "undefined") {
      const el = pasosRef.current, arriba = el ? el.getBoundingClientRect().top : -1;
      acomodo.current = { quieta: el && arriba >= 64 && arriba <= window.innerHeight * 0.6 ? window.scrollY : null };
      setSalto((x) => x + 1);
    }
    if (n >= 4) setPaso("resultado"); else { setSub(n); setPaso("ajustar"); }
  };
  alPintar(() => {
    const a = acomodo.current; acomodo.current = null;
    if (!a || typeof window === "undefined" || !window.scrollTo) return;
    const el = pasosRef.current;
    window.scrollTo(0, a.quieta != null ? a.quieta : el ? Math.max(0, el.getBoundingClientRect().top + window.scrollY - 64) : 0);
  }, [salto]);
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

  // En modo consulta (plan vencido) nada se guarda: `onUpdate` muestra el aviso del plan. Devuelve si se pudo guardar, para
  // no quitar de la pantalla lo que la persona armó.
  const guardar = (lista) => { if (onUpdate) onUpdate(lista); return !soloLectura; };
  const ahora = () => new Date().toISOString();
  // Hay cambios sin guardar si la copia de trabajo es distinta de lo guardado (o si es un escenario nuevo).
  const sinGuardar = hayCambios(enTrabajo, escGuardado);
  // Un escenario nuevo arranca con la foto de hoy: qué cuenta y qué no.
  const escenarioDesdeHoy = () => {
    const b0 = construirBase(user);
    return { id: uid(), nombre: tx(`Mi ${añoHoy + 1}`, `My ${añoHoy + 1}`), año: añoHoy + 1, cambios: [], activos: Object.fromEntries(b0.map((b) => [b.key, !b.vig?.termina])), conocidos: b0.map((b) => b.key), creado: ahora() };
  };
  // Todo cambio va a la copia de trabajo. Nada toca la lista de escenarios hasta «Guardar».
  // En modo consulta (plan vencido) no se edita, igual que antes de la copia de trabajo: el primer cambio muestra el aviso
  // del plan (lo hace `onUpdate`, que ahí no guarda nada) y la pantalla queda como estaba.
  const actualizar = (patch) => {
    if (soloLectura) { if (onUpdate) onUpdate(escenarios); return; }
    const de = escGuardado ? escGuardado.id : null, t = trabajoRef.current;
    const baseEsc = (t && (t.de ?? null) === de ? t.esc : null) || escGuardado || escenarioDesdeHoy();
    ponTrabajo({ de, esc: { ...baseEsc, ...patch } });
  };
  const guardarActual = () => {
    const t = trabajoRef.current;
    if (!t || !sinGuardar) return;
    const r = alGuardar(escenarios, t.esc, escGuardado, { nombre: nombreNuevo, porDefecto: tx(`Mi ${añoHoy + 1}`, `My ${añoHoy + 1}`), ahora: ahora() });
    if (soloLectura) return void guardar(r.lista);
    // Primero se quita la copia de trabajo (sin aviso) y después se guarda la lista: así el aviso «Guardando… / Sincronizado» es el del guardado.
    ponTrabajo(null); setSelId(r.id); setNombreNuevo("");
    guardar(r.lista);
  };
  // «Guardar como copia»: otro escenario con lo que ves; el original queda como estaba guardado.
  const guardarCopia = () => {
    if (!escGuardado) return;
    const r = alCopiar(escenarios, enTrabajo || escGuardado, { id: uid(), nombre: tx(`${escGuardado.nombre} (copia)`, `${escGuardado.nombre} (copy)`), ahora: ahora() });
    if (soloLectura) return void guardar(r.lista);
    ponTrabajo(null); setSelId(r.id); setEditarEsc(true);
    guardar(r.lista);
  };
  // Descartar borra trabajo sin guardar: se pregunta antes (24-nov, Santiago: «trabajé un modelo y se me perdió»).
  const descartar = async () => {
    const pregunta = escGuardado
      ? tx(`¿Descartar los cambios sin guardar de «${escGuardado.nombre}»? Vuelve a como estaba guardado.`, `Discard the unsaved changes in "${escGuardado.nombre}"? It goes back to how it was saved.`)
      : tx("¿Descartar el escenario nuevo que estás armando? No está guardado.", "Discard the new scenario you're building? It isn't saved.");
    if (!(await confirmar(pregunta, { peligro: true, si: tx("Descartar los cambios", "Discard changes") }))) return;
    ponTrabajo(null); setNombreNuevo("");
  };
  const elegirEscenario = async (id) => {
    const destino = id ?? null;
    if (destino === (escGuardado ? escGuardado.id : null)) return;
    if (sinGuardar && !(await confirmar(tx(`Tienes cambios sin guardar en «${esc.nombre}». Si abres otro escenario, se pierden.`, `You have unsaved changes in "${esc.nombre}". Opening another scenario discards them.`), { peligro: true, si: tx("Descartar los cambios", "Discard changes") }))) return;
    ponTrabajo(null); setSelId(destino); setMesFoco(null); setEditarEsc(false); setNombreNuevo("");
  };
  // 1-ene-2027: del escenario de un año que ya llegó, al del año que sigue (el último guardado de ese año o uno nuevo). Si lo
  // abierto es un escenario nuevo sin guardar (quedó armado el año pasado), «uno nuevo» es ese mismo: hay que soltarlo, y se
  // pregunta antes.
  const irAlAñoQueViene = async () => {
    const destino = ultimoDelAñoQueViene()?.id ?? null;
    if (destino !== (escGuardado ? escGuardado.id : null)) return elegirEscenario(destino);
    if (!(await confirmar(tx(`El escenario que estás armando es de ${año} y no está guardado. Si empiezas uno de ${añoHoy + 1}, se pierde. Para conservarlo, guárdalo primero.`,
      `The scenario you're building is for ${año} and isn't saved. Starting a ${añoHoy + 1} one discards it. Save it first to keep it.`), { peligro: true, si: tx(`Descartarlo y empezar ${añoHoy + 1}`, `Discard it and start ${añoHoy + 1}`) }))) return;
    ponTrabajo(null); setMesFoco(null); setEditarEsc(false); setNombreNuevo("");
  };
  const borrarEscenario = async () => {
    if (!escGuardado || !(await confirmar(tx(`¿Borrar el escenario «${escGuardado.nombre}»?`, `Delete the scenario "${escGuardado.nombre}"?`), { peligro: true, si: tx("Borrar", "Delete") }))) return;
    if (soloLectura) return void guardar(escenarios.filter((e) => e.id !== escGuardado.id));
    ponTrabajo(null); setSelId(null); setEditarEsc(false);
    guardar(escenarios.filter((e) => e.id !== escGuardado.id));
  };

  // Tus renglones de hoy (Mi dinero tal cual): de ellos sale el plan, y las claves de cada renglón.
  const baseHoy = useMemo(() => construirBase(user), [user]);
  // «Hoy» es el año en curso tal como lo lee «Resultado» de ese año (lib/lecturaDelAnio.js): con lo que vendes este año
  // desde su mes, lo que termina en su fecha y la renta de lo que inviertes con tu capital. Antes «Hoy» contaba todo el año
  // lo de un activo que Patrimonio dice que vendes este año, y no coincidía con «Resultado».
  const baseLeida = useMemo(() => construirBase(paraLeerElAnio(user, añoHoy)), [user, añoHoy]);
  // 1-ene-2027 (Santiago, armando su 2028: «no me deja decir que un activo pienso venderlo este año, solo me deja venderlos
  // en 2028»). El plan empieza como termina el año anterior, según lo que ya está escrito en Mi dinero (lib/inicioDelAnio.js):
  // lo que Patrimonio dice que vendes antes ya no está (ni su renta, ni sus gastos, ni la deuda que esa venta paga), la deuda
  // que pagas con ese capital tampoco, y lo que inviertes con él ya existe y paga todo el año.
  //   · Los renglones que ya no cuentan siguen en la lista con su motivo (`antes`): no se pueden prender y no se pierden sus
  //     claves (las de los demás no se corren).
  //   · A una deuda abonada con el capital se le baja el saldo en una copia (`originalDe` recuerda el renglón de verdad, que
  //     es el que se conecta a un activo).
  //   · La renta de lo invertido entra como un renglón más (`delCapital`), igual que en «Resultado» del año.
  //   · El escenario decide: si ya dijo algo de un activo (venderlo en su año, o conservarlo), la venta anterior de
  //     Patrimonio no corre en este escenario (`conserva`).
  // 29-dic-2026 (Santiago: «en Patrimonio puse que un activo lo vendo en 2027… Año entrante debía mostrarme el saldo a favor
  // y con ese saldo definir qué hacer»). Las ventas del año y lo que el escenario decide con ese capital.
  const cfgVentas = useMemo(() => esc?.ventas || {}, [esc]);
  const conserva = useMemo(() => Object.keys(cfgVentas).filter((id) => cfgVentas[id] && (cfgVentas[id].vende || cfgVentas[id].noVende)), [cfgVentas]);
  const antes = useMemo(() => loDeAntes(user, año, (m) => aBase(m, user?.trm || 4200), { conserva }), [user, año, conserva]);
  const { base, originalDe } = useMemo(() => baseConLoDeAntes(baseHoy, antes, user?.trm), [baseHoy, antes, user]);
  // Para decirlo en pantalla («Antes de AAAA»): de cada venta, los ingresos y los gastos que se van con ella, por nombre
  // (los que contaban: lo apagado del simulador ya no contaba).
  const antesVista = useMemo(() => {
    if (!antes.hay) return antes;
    const de = (id, kind) => base.filter((b) => b.antes && b.kind === kind && !b.vig?.apagado && b.ref && b.ref.activoId === id).map((b) => b.nombre);
    return { ...antes, lista: antes.lista.map((e) => (e.activoId != null && !e.parte ? { ...e, ingresos: de(e.activoId, "ing"), gastos: de(e.activoId, "gas") } : e)) };
  }, [antes, base]);
  // Los activos con los que empieza el año del plan (sin los que se fueron, con las inversiones nuevas).
  // (más abajo, `yaNoAplica`: lo que este escenario había cambiado o decidido y que ya no corre por lo que pasa antes.)
  const userPlan = useMemo(() => (antes.hay && antes.inv ? { ...user, inv: antes.inv } : user), [user, antes]);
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
  const esNuevoHoy = (b) => !b.antes && !b.delCapital && !!conocidos && !conocidos.has(b.key) && !(b.oldKey && conocidos.has(b.oldKey)) && activos[b.key] === undefined && (Number(b.ref?.desdeAnio) || 0) !== Number(año);
  const incluido = (b) => {
    // Lo que era de un activo que ya se vendió antes de este año (o la deuda que ya se pagó) no cuenta, diga lo que diga el
    // interruptor guardado: ese activo ya no está. Se cambia en Mi dinero, no aquí.
    if (b.antes) return false;
    if (activos[b.key] !== undefined) return !!activos[b.key];
    // La renta de lo que invertiste con tu capital antes de este año entra sola (se puede apagar en el escenario).
    if (b.delCapital) return true;
    if (cambios.some((c) => c.tipo === "continua" && c.ref === b.key)) return true;
    // 29-dic-2026: lo que dijiste que empieza justo en este año (p. ej. el arriendo de un local desde marzo de 2027) entra solo.
    // Codex #260: lo que está apagado (sim: false) sigue apagado hasta que lo prendas.
    if ((Number(b.ref?.desdeAnio) || 0) === Number(año) && b.ref?.sim !== false) return true;
    if (esNuevoHoy(b)) return false;
    return !b.vig?.termina;
  };
  const incluidosSet = useMemo(() => new Set(base.filter(incluido).map((b) => b.key)), [base, esc]);
  // Invertirle a un activo que ya se vendió antes de este año no cuenta: ese capital vuelve a quedar por usar (lo mismo que
  // hace el año en curso con un activo que ya no está en Patrimonio).
  // Tampoco a una inversión creada con el capital de antes que en este escenario no existe (se quitó esa decisión, o el
  // escenario conserva el activo cuya venta la pagaba): revisión independiente del PR 280, seguía sumando su renta.
  const idsDelPlan = useMemo(() => new Set((userPlan.inv || []).map((a) => String(a.id))), [userPlan]);
  const aporteSinActivo = useMemo(() => (x) => !!x && x.tipo === "aporta" && x.activoId != null && (antes.idos.has(x.activoId) || (String(x.activoId).startsWith("cap:") && !idsDelPlan.has(String(x.activoId)))), [idsDelPlan, antes]);
  const usosCapital = useMemo(() => (esc?.usosCapital || []).filter((x) => !aporteSinActivo(x)), [esc, aporteSinActivo]);
  // Lo que este escenario había cambiado o decidido y que ya no corre por lo que pasa antes del año: no se aplica en
  // silencio, se dice (revisión independiente del PR 280). Sigue guardado: si eso cambia, vuelve a contar; y se puede quitar.
  const filaDeAntes = useMemo(() => { const m = new Map(base.filter((b) => b.antes).map((b) => [b.key, b])); return (key) => m.get(key) || null; }, [base]);
  /** Una decisión con el capital del escenario que hoy no cuenta por lo de antes: pagar una deuda que ya queda pagada, o invertirle a algo que ya no está. */
  const usoSinEfectoPorAntes = (x) => !!x && ((x.tipo === "deuda" && !!x.ref && !!filaDeAntes(x.ref)) || aporteSinActivo(x));
  // El saldo de cada deuda es el de hoy en tus datos (no el del día en que guardaste la decisión de pagarla).
  // Una deuda que ya quedó pagada antes de este año no tiene saldo: volver a pagarla en el escenario no cuenta.
  const saldosHoy = useMemo(() => Object.fromEntries(base.filter((b) => b.kind === "deu" && !b.antes).map((b) => [b.key, (Number(b.ref?.mt) || 0) * aBase(b.ref?.moneda, user?.trm || 4200)])), [base, user]);
  const baseViva = useMemo(() => (antes.hay ? base.filter((b) => !b.antes) : base), [base, antes]);
  const activosAnio = useMemo(() => activosDelAnio(userPlan, año, baseViva, (m) => aBase(m, user?.trm || 4200), cfgVentas, usosCapital), [userPlan, año, baseViva, cfgVentas, usosCapital, user]);
  const ventas = useMemo(() => activosAnio.filter((a) => a.estado !== "sigue"), [activosAnio]);
  const usos = useMemo(() => usosDelAnio(ventas, cfgVentas, usosCapital, saldosHoy), [ventas, cfgVentas, usosCapital, saldosHoy]);
  const capital = useMemo(() => resumenCapital(ventas, usos, cfgVentas), [ventas, usos, cfgVentas]);
  // Las decisiones con el capital guardadas con la versión anterior (dentro de cada venta; cuentan las de las ventas activas) que
  // pagan una deuda que ya queda pagada antes: tampoco cuentan, y van con las demás (segunda revisión del PR 280).
  const usosViejosSinEfecto = useMemo(() => ventas.flatMap((v) => ((cfgVentas[v.id] || {}).usos || [])).filter((x) => x && x.tipo === "deuda" && x.ref && filaDeAntes(x.ref)), [ventas, cfgVentas, filaDeAntes]);
  const yaNoAplica = useMemo(() => {
    const porCambios = cambios.filter((c) => c.tipo !== "continua" && c.tipo !== "nuevo" && c.ref && filaDeAntes(c.ref))
      .map((c) => { const b = filaDeAntes(c.ref); return { clase: "cambio", id: c.id, tipo: "cambio", nombre: b.nombre, causa: b.kind === "deu" ? "pagada" : "vendido", activo: b.antes.activo }; });
    // Vender en el escenario una inversión creada con el capital que en este escenario ya no existe: esa venta no corre.
    const nombreDeCap = (id) => { const u = Object.values(user?.usosCapital || {}).flat().find((x) => x && `cap:${x.id}` === String(id)); return (u && u.nombre) || ""; };
    const porVentas = Object.keys(cfgVentas).filter((id) => String(id).startsWith("cap:") && cfgVentas[id] && cfgVentas[id].vende && !idsDelPlan.has(String(id)))
      .map((id) => ({ clase: "venta", id, tipo: "vende", nombre: nombreDeCap(id), causa: "noExiste" }));
    const porCapital = [...usosViejosSinEfecto, ...(esc?.usosCapital || []).filter(usoSinEfectoPorAntes)].map((x) => (x.tipo === "deuda"
      ? { clase: "uso", id: x.id, tipo: "paga", nombre: x.nombre || filaDeAntes(x.ref).nombre, monto: Number(x.monto) || 0, causa: "pagada" }
      : { clase: "uso", id: x.id, tipo: "aporta", nombre: x.nombre || "", monto: Number(x.monto) || 0, causa: antes.idos.has(x.activoId) ? "vendido" : "noExiste" }));
    return [...porCambios, ...porVentas, ...porCapital];
  }, [filaDeAntes, cambios, esc, cfgVentas, idsDelPlan, usosViejosSinEfecto, aporteSinActivo, antes, user]);
  // 29-dic-2026 (Santiago: «un activo… ¿debería tener de una vez pegado a él sus deudas, gastos e ingresos?»). Lo conectado a un
  // activo se ve y se ajusta dentro de su bloque (paso 1); el paso 3 queda con lo que no depende de un activo.
  const clavesDeActivo = useMemo(() => new Set(activosAnio.flatMap((a) => [...a.ligados.map((l) => l.key), ...a.deudas.map((d) => d.key)])), [activosAnio]);
  const filasEsc = useMemo(() => aplicarVentas(aplicarCambios(base, cambios, año, incluidosSet), ventas, cfgVentas, usosCapital, saldosHoy), [base, cambios, año, incluidosSet, ventas, cfgVentas, usosCapital, saldosHoy]);
  // Lo que parece de un activo y no está conectado (la venta solo apaga lo conectado): se ofrece conectarlo en el paso 1.
  // Solo entre los activos de Patrimonio: una inversión creada con el capital existe solo al leer, y a ella no se le conecta nada.
  const sugeridos = useMemo(() => (onConectar ? parecenDeActivo({ ...userPlan, inv: (userPlan.inv || []).filter((a) => !a._delCapital) }, baseViva, activosAnio.filter((a) => !(antes.notaActivo[a.id] && antes.notaActivo[a.id].tipo === "invierte"))) : {}), [userPlan, baseViva, activosAnio, onConectar, antes]);
  const deudasParaPagar = useMemo(() => base.filter((b) => b.kind === "deu" && incluidosSet.has(b.key)).map((b) => ({ key: b.key, nombre: b.nombre, saldo: saldosHoy[b.key] || 0 })), [base, incluidosSet, saldosHoy]);
  // Lo extraordinario que cae en el año va en su propio renglón, fuera de lo que el escenario puede cambiar (`filasEsc` es lo
  // que recibe «Ajusta»); las cuentas del plan (`filas`) lo incluyen.
  const filaExtras = useMemo(() => filaExtraordinarios(base, año), [base, año]);
  const filas = useMemo(() => (filaExtras ? [...filasEsc, filaExtras] : filasEsc), [filasEsc, filaExtras]);
  // Un renglón tiene un solo cambio en el escenario: el que guarda su editor reemplaza al anterior (null = sigue igual).
  const ponCambio = (key, c) => actualizar({ cambios: conCambio(cambios, key, c, uid()) });
  const ponNuevo = (c, id) => actualizar({ cambios: id ? cambios.map((x) => (x.id === id ? { ...c, id } : x)) : [...cambios, { id: uid(), ...c }] });
  const ponVenta = (id, patch) => actualizar({ ventas: { ...cfgVentas, [id]: { ...(cfgVentas[id] || {}), ...patch } }, cambios });
  // Las decisiones con el capital quedan juntas en el escenario; las que venían dentro de una venta pasan aquí.
  // Las decisiones que hoy no cuentan por lo que pasa antes del año no están en la lista que devuelve la pantalla: se
  // conservan (guardar una cosa no borra lo que la pantalla no muestra). Se van solo si la persona las quita (`olvidar`).
  const ponUsos = (lista) => actualizar({ usosCapital: [...lista, ...[...usosViejosSinEfecto, ...(esc?.usosCapital || []).filter(usoSinEfectoPorAntes)].filter((x) => !lista.some((y) => y.id === x.id))], ventas: ventasSinUsos(cfgVentas), cambios });
  /** Quitar del escenario algo que ya no aplica por lo de antes: un cambio, una venta o una decisión con el capital (en cualquiera de sus dos formatos). */
  const olvidar = (x) => {
    if (x.clase === "cambio") return actualizar({ cambios: cambios.filter((c) => c.id !== x.id) });
    if (x.clase === "venta") { const { [x.id]: _fuera, ...resto } = cfgVentas; return actualizar({ ventas: resto, cambios }); } // eslint-disable-line no-unused-vars
    return actualizar({
      usosCapital: (esc?.usosCapital || []).filter((y) => y.id !== x.id),
      ventas: Object.fromEntries(Object.entries(cfgVentas).map(([k, c]) => [k, c && Array.isArray(c.usos) ? { ...c, usos: c.usos.filter((y) => y.id !== x.id) } : c])), cambios,
    });
  };
  /** Cómo quedaría un renglón en el año con un cambio (para mostrarlo antes de guardar). */
  const previa = (key, cambio) => { const b = base.find((x) => x.key === key); if (!b) return null; const r = aplicarCambios([b], cambio ? [{ ...cambio, ref: key }] : [], año, new Set([key])); return r[0] ? r[0].meses : null; };

  const nuevosHoy = base.filter(esNuevoHoy);
  // Lo que ya no está desde antes de este año no va con lo «apagado» (no se puede prender): se dice aparte, en «Antes de…».
  const excluidos = base.filter((b) => !incluidosSet.has(b.key) && !esNuevoHoy(b) && !b.antes);
  // Al primer toque se guarda la foto completa (qué cuenta y qué no): desde ahí, apagar algo en el
  // simulador o en Egresos ya no mueve este escenario.
  const setActivo = (keys, val) => {
    // Lo que no cuenta por una venta anterior no se anota como «apagado»: si esa venta se quita de Patrimonio, vuelve solo.
    const foto = Object.fromEntries(base.filter((b) => !esNuevoHoy(b) && !b.antes).map((b) => [b.key, incluido(b)]));
    actualizar({ activos: { ...foto, ...activos, ...Object.fromEntries(keys.map((k) => [k, val])) }, conocidos: [...new Set([...(esc?.conocidos || base.map((b) => b.key)), ...keys])], cambios });
  };
  // Escenario viejo sin «conocidos»: no se escribe nada al abrirlo; la foto de hoy se guarda con el
  // primer interruptor que toques (setActivo), y los ajustes migrados se guardan con el siguiente cambio.
  const impFut = useMemo(() => impuestoAnual(usuarioFuturo(userPlan, filas)), [userPlan, filas]);

  // Hoy: la misma base, en el año en curso, con el impuesto de hoy.
  // 11-oct-2026 (Santiago: "de dónde me gasto yo hoy 115M, no me da"). "Hoy"
  // usaba la proyección a 12 meses completos: las pensiones que en 2026 corren
  // oct–dic contaban como todo el año. Ahora es 2026 tal como fue.
  // Con los gastos extraordinarios del año en su renglón (revisión independiente del PR 280: «Resultado» los contaba y «Hoy» no).
  const filasHoy = useMemo(() => [...baseLeida.filter((b) => !b.vig?.apagado).map((b) => ({ ...b, meses: b.porMesReal(añoHoy), origen: "hoy" })), ...deudasPagadasHoy(user, añoHoy), filaExtraordinarios(baseLeida, añoHoy)].filter(Boolean), [baseLeida, añoHoy, user]);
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
  // 29-dic-2026: una venta o lo que haces con su capital también cambia el mes típico, pero solo si mueve el mes a mes:
  // vender un lote sin renta ni deuda, abonar sin terminar de pagar o invertir sin renta no cambian lo que te sobra cada mes.
  const mesRegimen = Math.max(cambios.reduce((m, c) => (c.unPago || c.tipo === "unPago" ? m : Math.max(m, Number(c.desdeMes) || 1)), 1),
    ...ventas.filter((v) => (v.apagaLoConectado !== false && v.ligados.length > 0) || v.deudas.some((d) => d.pagada)).map((v) => v.mes || 1),
    ...usos.map((u) => (u.tipo === "deuda" ? (pagaCompleta(u) ? u.mes || 1 : 1) : Number(u.renta) > 0 ? mesRenta(u) : 1)));
  const idxRegimen = MESES.map((_, i) => i).filter((i) => i + 1 >= mesRegimen);
  const tipico = useMemo(() => cuadro(filas, idxRegimen, impFut, pagoFut.porMes), [filas, idxRegimen.join(","), impFut, pagoFut]);
  const porMes = useMemo(() => MESES.map((m, i) => ({ mes: m.v, ...cuadro(filas, [i], impFut, pagoFut.porMes) })), [filas, impFut, pagoFut]);
  // 10-dic-2026 (Santiago: "no muestra la barra de bienestar financiero"). La misma barra de Este año,
  // medida con el año simulado (con cambios y sliders): la franja del mes es el mes típico y la del año,
  // el promedio de los 12 meses.
  const metFut = useMemo(() => {
    if (esUS()) return null;
    const u = usuarioFuturo(userPlan, filas);
    const año12 = metricasPromedioAño({ ingresos: u.ingresos, gastos: u.gas, deudas: u.deu, inv: u.inv, trm: user.trm }, { retencionMensual: impFut.rete / 12, impuestoNeto: impFut.neto / 12, trm: user.trm });
    const idx = mesFoco ? [mesFoco - 1] : (idxRegimen.length ? idxRegimen : MESES.map((_, i) => i));
    const prom = (k) => idx.reduce((t, i) => t + (Number(año12.meses[i]?.[k]) || 0), 0) / idx.length;
    const ip = prom("ip"), ob = prom("ob"), fl = prom("fl"), obEsencial = prom("obEsencial") || ob;
    const mes = { ip, ob, fl, obEsencial, patrimonioNeto: año12.patrimonioNeto };
    return { mes: { ...mes, nivel: nivelLibertad(mes) }, año: año12, mesMedido: idx[0] + 1 };
  }, [user, userPlan, filas, impFut, idxRegimen.join(","), mesFoco]);
  const foco = mesFoco ? porMes[mesFoco - 1] : null;
  const vista = foco || tipico;
  // En «Ajusta» la tira de abajo siempre habla del mes típico; en «Resultado», del mes que estés viendo.
  const enTira = paso === "resultado" ? vista : tipico;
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
      // Lo extraordinario no «arranca» ni «termina»: en cada mes en que cae se dice cuánto y de qué es.
      if (esExtraordinarios(f)) {
        f.meses.forEach((v, i) => {
          if (!(v > 0.5)) return;
          const deQue = f.de.filter((x) => x.meses[i] > 0.5).map((x) => x.nombre).join(", ");
          ev[i].push({ tipo: "cambia", texto: tx(`pagos extraordinarios (${fm(v)}): ${deQue}`, `one-off payments (${fm(v)}): ${deQue}`) });
        });
        return;
      }
      // La renta de lo que creas o inviertes con tu capital ya la cuenta eventosDeCapital (con su mes y desde cuándo paga).
      if (tocado.has(f.key) || f.origen === "venta") return;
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
    // Lo que pasa con tu capital ese mes va primero: qué vendes, qué creas o pagas, y desde cuándo te paga.
    return eventosDeCapital(ventas, usos).map((l, i) => [...l, ...ev[i]]);
  }, [cambios, filas, base, ventas, usos]);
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
  // Las deudas que ya están pagadas antes del año del plan (lib/inicioDelAnio.js) no bajan más capital.
  const amortMes = useMemo(() => estimarAmortizacionAnual(usuarioEnBase(antes.hay ? { ...user, deudas: (user.deudas || []).filter((d) => !antes.deudaPagada.has(d)) } : user).deudas, user.trm) / 12, [user, antes]);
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
  const quitarCambio = (id) => actualizar({ cambios: cambios.filter((c) => c.id !== id) });

  const owners = user.owners || [];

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

  // Lo elegido va con borde y relleno tenue; el blanco lleno es solo del botón principal.
  const chipEsc = (on) => ({ padding: "8px 14px", borderRadius: R.pill, fontSize: 13, cursor: "pointer", fontWeight: on ? 600 : 400, background: on ? C.borderStrong : "transparent", color: C.text, border: `1px solid ${on ? C.text : C.borderStrong}` });
  const enlaceEsc = { background: "none", border: "none", color: C.text, textDecoration: "underline", cursor: "pointer", fontSize: 13, padding: "4px 0" };
  const btnGuardar = { background: C.ok, color: "#000", border: "1px solid transparent", borderRadius: R.md, padding: "10px 18px", fontSize: 14, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" };
  const estadoEsc = escGuardado
    ? (sinGuardar ? tx(`Tienes cambios sin guardar en «${escGuardado.nombre}».`, `You have unsaved changes in "${escGuardado.nombre}".`) : tx(`«${escGuardado.nombre}» está guardado.`, `"${escGuardado.nombre}" is saved.`))
    : (sinGuardar ? tx("Estás armando un escenario nuevo. Ponle nombre y guárdalo.", "You're building a new scenario. Name it and save it.") : tx(antes.hay ? `Escenario nuevo: tu ${año} empieza como termina el año anterior. Cambia algo en los pasos y aquí lo guardas.` : `Escenario nuevo: tu ${año} igual que hoy. Cambia algo en los pasos y aquí lo guardas.`, antes.hay ? `New scenario: your ${año} starts the way the previous year ends. Change something in the steps and save it here.` : `New scenario: your ${año} same as today. Change something in the steps and save it here.`));
  const fechaGuardado = (() => { const t = escGuardado && (escGuardado.actualizado || escGuardado.creado); const d = t ? new Date(t) : null; if (!d || isNaN(d)) return ""; const hoyD = d.toDateString() === new Date().toDateString(); return tx(`Guardado ${hoyD ? "hoy" : `el ${d.toLocaleDateString("es-CO", { day: "numeric", month: "long" })}`} a las ${d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" })}`, `Saved ${d.toLocaleString("en-US")}`); })();
  // El botón dice la acción completa: qué escenario guarda (un nombre largo se recorta).
  const nombreCorto = (t) => { const x = String(t || ""); return x.length > 26 ? x.slice(0, 24).trimEnd() + "…" : x; };
  const textoGuardar = escGuardado ? tx(`Guardar «${nombreCorto(escGuardado.nombre)}»`, `Save "${nombreCorto(escGuardado.nombre)}"`) : tx("Guardar el escenario", "Save the scenario");
  // Los cambios se cuentan en el paso donde vive su renglón (lo de un activo, en el 1; lo demás y lo nuevo, en el 3) y con
  // la misma cuenta que usa el paso por dentro: el número de arriba y el del filtro del paso 3 son el mismo.
  const { deActivos: nCambios1, propios: nCambios, nuevos: nNuevos } = cuentaCambios(filasEsc, clavesDeActivo, cambios);
  // Todo lo que este escenario mueve frente a tu vida de hoy: cambios, cosas nuevas, ventas y decisiones con el capital.
  // Un cambio sobre un renglón que ya no está (era de un activo que se vende antes) no aplica: no se cuenta (los pasos tampoco lo cuentan).
  const clavesDeAntes = useMemo(() => new Set(base.filter((b) => b.antes).map((b) => b.key)), [base]);
  const nAjustes = cambios.filter((c) => c.tipo !== "continua" && !(c.ref && clavesDeAntes.has(c.ref))).length + ventas.length + usos.length;
  const txtCambios3 = [nCambios ? tx(`${nCambios} ${nCambios === 1 ? "cambio" : "cambios"}`, `${nCambios} ${nCambios === 1 ? "change" : "changes"}`) : null,
    nNuevos ? tx(`${nNuevos} ${nNuevos === 1 ? "cosa nueva" : "cosas nuevas"}`, `${nNuevos} new`) : null].filter(Boolean).join(" · ") || tx("Sin cambios", "No changes");
  // Cambios guardados que ya no coinciden con tus datos: se avisan en el paso donde vive el renglón.
  const porRevisar = filasEsc.filter(cambioViejo);
  const revisar1 = porRevisar.filter((f) => clavesDeActivo.has(f.key)).length, revisar3 = porRevisar.length - revisar1;
  const txtRevisar = (n) => (n > 0 ? tx(`${n} ${n === 1 ? "cambio" : "cambios"} por revisar`, `${n} ${n === 1 ? "change" : "changes"} to review`) : null);
  const motivoExcluido = (f) => activos[f.key] === false ? tx("Apagado en este escenario.", "Turned off in this scenario.")
    : f.vig?.apagado ? tx(`Apagado en el simulador de hoy. Prende el interruptor para contarlo en ${año}.`, `Turned off in today's simulator. Switch it on to count it in ${año}.`)
    : f.vig?.termina ? tx(`Terminó en ${mesL(f.vig.hasta).toLowerCase()} de ${añoHoy}. Prende el interruptor si sigue en ${año}.`, `Ended in ${mesL(f.vig.hasta)} ${añoHoy}. Switch it on if it continues in ${año}.`) : tx("No cuenta.", "Doesn't count.");
  // Meses del año en que no alcanza: se dicen junto a «Tu mes», que es el mes típico después del último cambio y puede esconderlos.
  const mesesCortos = porMes.filter((m) => m.queda < -0.5).length;
  const txtCortos = mesesCortos > 0 ? tx(`en ${mesesCortos} ${mesesCortos === 1 ? "mes" : "meses"} te falta plata`, `short in ${mesesCortos} ${mesesCortos === 1 ? "month" : "months"}`) : "";
  const nSugeridos = Object.values(sugeridos).reduce((t, l) => t + l.length, 0);
  // Los impuestos del año en una frase (el detalle va plegado en el paso 3): cuánto pesan y si en algún mes no alcanza para pagarlos.
  const impuestosResumen = (() => {
    const total = porMes.reduce((a, m) => a + (m.retencion || 0), 0) + (pagoFut?.total || 0);
    const cortos = (pagoFut?.porMes || []).filter((v, i) => v > 0 && (porMes[i]?.queda ?? 0) < 0).length;
    return <>{tx(`Se calculan solos: con este escenario suman ${fm(total)} en ${año}.`, `Worked out automatically: ${fm(total)} in ${año} with this scenario.`)}{cortos ? <span style={{ color: C.danger }}>{tx(` En ${cortos} ${cortos === 1 ? "mes" : "meses"} no te alcanza para pagarlos.`, ` In ${cortos} ${cortos === 1 ? "month" : "months"} you're short to pay them.`)}</span> : null}</>;
  })();
  // Valor y mes con que arranca «Un solo pago en el año»: lo que ya pagas en el año (o el pago único de hoy) y su mes.
  const unPagoInicial = (f) => {
    const tot = (f.meses || []).reduce((s, v) => s + v, 0);
    const conMonto = (f.meses || []).map((v, i) => (v > 0.5 ? i + 1 : 0)).filter(Boolean);
    const esUnico = f.ref && getFrecuencia(f.ref) === "unico";
    const monto = esUnico ? getMonto(f.ref) * aBase(f.ref.moneda, user?.trm || 4200) : (pagoDe(f, año) || conMonto.length === 1 ? tot : f.montoTipico * 12);
    const mes = Number(f.ref?.mesPago) || (conMonto.length === 1 ? conMonto[0] : (esUnico ? (rangoEfectivo(f.ref)?.desde || 12) : 12));
    return { monto: Math.round(monto || 0), mes };
  };

  return (
    <div>
      <PageHeader label={paso === "resultado" ? tx(`Proyección ${año}`, `Projection ${año}`) : tx(`Ajusta ${año}`, `Adjust ${año}`)} title={tx("¿Me alcanza con la vida que viene?", "Will my money cover the year ahead?")}
        subtitle={tx(`Tu vida de hoy proyectada a ${año}, con los cambios que sabes que vienen.`, `Your life today projected to ${año}, with the changes you know are coming.`)} />

      {/* ── Tus escenarios y su guardado: igual que en «Próximos 10 años» (29-dic-2026, Santiago: «no es muy claro si se
          pueden tener varios escenarios de año entrante y uno elegir el que quiere revisar») ── */}
      <div style={{ ...card, padding: 16 }} data-testid="barra-escenario">
        <div style={{ display: "flex", alignItems: "baseline", gap: "2px 10px", flexWrap: "wrap", marginBottom: 10 }}>
          <span style={{ fontSize: 15, fontWeight: 600, color: C.text }}>{tx("Tus escenarios", "Your scenarios")}</span>
          <span style={{ fontSize: 12, color: C.muted }}>{antes.hay ? tx("Puedes tener varios y elegir cuál ver. Uno nuevo empieza como termina el año anterior, según lo escrito en Mi dinero.", "You can keep several and pick which one to see. A new one starts the way the previous year ends, from what is written in My money.")
            : tx("Puedes tener varios y elegir cuál ver. Uno nuevo empieza igual que tu vida de hoy.", "You can keep several and pick which one to see. A new one starts the same as your life today.")}</span>
        </div>
        <div role="tablist" aria-label={tx("Escenarios", "Scenarios")} style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          {escenarios.map((e) => {
            const on = e.id === selId;
            return <button key={e.id} type="button" role="tab" aria-selected={on} onClick={() => elegirEscenario(e.id)} style={chipEsc(on)}>{e.nombre}{e.año && e.año !== añoHoy + 1 ? ` · ${e.año}` : ""}</button>;
          })}
          <button type="button" role="tab" aria-selected={!escGuardado} onClick={() => elegirEscenario(null)} style={{ ...chipEsc(!escGuardado), borderStyle: escGuardado ? "dashed" : "solid" }}>{!escGuardado ? tx("Escenario nuevo", "New scenario") : tx("+ Escenario nuevo", "+ New scenario")}</button>
        </div>
        {/* 1-ene-2027: un escenario de un año que ya llegó se puede seguir viendo, pero no es «el año entrante»: se dice. */}
        {año <= añoHoy && (
          <div data-testid="escenario-de-anio-que-ya-llego" style={{ marginTop: 12, padding: "12px 14px", borderRadius: R.md, border: `1px solid ${Cα.warn25}`, background: Cα.warn08, display: "flex", gap: "8px 16px", flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ flex: "1 1 320px", minWidth: 0, fontSize: 13, color: C.text, lineHeight: 1.5 }}>
              {año === añoHoy
                ? tx(`Este escenario es de ${año}, que ya es el año en curso. Lo que pasa en ${año} se escribe en Mi dinero y se ve en «Resultado ${año}». El año entrante es ${añoHoy + 1}.`,
                  `This scenario is for ${año}, which is already the current year. What happens in ${año} goes in My money and shows in "Result ${año}". Next year is ${añoHoy + 1}.`)
                : tx(`Este escenario es de ${año}, un año que ya pasó. El año entrante es ${añoHoy + 1}.`, `This scenario is for ${año}, a year that already passed. Next year is ${añoHoy + 1}.`)}
            </div>
            <button type="button" data-testid="ir-al-anio-que-viene" onClick={irAlAñoQueViene} style={{ ...btn(false), padding: "10px 14px", background: "rgba(var(--fp-ink),0.1)", border: "1px solid rgba(var(--fp-ink),0.28)", whiteSpace: "nowrap" }}>
              {tx(`Ver un escenario de ${añoHoy + 1}`, `See a ${añoHoy + 1} scenario`)}
            </button>
          </div>
        )}
        <div role="status" style={{ marginTop: 12, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ flex: "1 1 300px", minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: sinGuardar ? C.warn : C.text }}>{estadoEsc}</div>
            {escGuardado && !sinGuardar && fechaGuardado ? <div style={{ fontSize: 12, color: C.muted }}>{fechaGuardado}</div> : null}
          </div>
          {!escGuardado && sinGuardar && <input aria-label={tx("Nombre del escenario", "Scenario name")} style={{ ...input, flex: "1 1 220px", width: "auto", padding: "10px 12px", fontSize: 14 }} placeholder={tx(`Nombre, por ejemplo: Vendo Orlando en ${año}`, "Name, e.g. Selling the house")} value={nombreNuevo} onChange={(e) => setNombreNuevo(e.target.value)} />}
          {/* Sin nada por guardar no se pinta el botón (apagado pesaba más que «Guardar como copia»): lo dice el texto. */}
          {sinGuardar && <button type="button" onClick={guardarActual} style={btnGuardar}>{textoGuardar}</button>}
          {escGuardado && <button type="button" onClick={guardarCopia} style={{ ...btn(false), padding: "10px 14px", background: "rgba(var(--fp-ink),0.1)", border: "1px solid rgba(var(--fp-ink),0.28)" }}>{tx("Guardar como copia", "Save as a copy")}</button>}
        </div>
        {(sinGuardar || escGuardado) && (
          <div style={{ marginTop: 8, display: "flex", gap: "4px 16px", flexWrap: "wrap", alignItems: "center" }}>
            {escGuardado && sinGuardar && <span className="fp-solo-ancho" style={{ fontSize: 12, color: C.muted, flex: "1 1 300px" }}>{tx(`«Guardar» actualiza «${escGuardado.nombre}». «Guardar como copia» crea otro escenario con tus cambios y deja «${escGuardado.nombre}» como estaba.`, `"Save" updates "${escGuardado.nombre}". "Save as a copy" creates another scenario with your changes and leaves "${escGuardado.nombre}" as it was.`)}</span>}
            {sinGuardar && <button type="button" onClick={descartar} style={enlaceEsc}>{tx("Descartar los cambios", "Discard changes")}</button>}
            {escGuardado && <button type="button" onClick={() => setEditarEsc((v) => !v)} aria-expanded={editarEsc} style={enlaceEsc}>{tx("Cambiar nombre o año", "Rename or change year")}</button>}
          </div>
        )}
        {escGuardado && editarEsc && (
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 12, alignItems: "flex-end" }}>
            <label style={{ flex: "1 1 220px" }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.muted, marginBottom: 4 }}>{tx("Nombre", "Name")}</div>
              <input style={input} value={esc.nombre || ""} onChange={(e) => actualizar({ nombre: e.target.value })} />
            </label>
            <label style={{ flex: "0 0 120px" }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.muted, marginBottom: 4 }}>{tx("Año", "Year")}</div>
              <select style={input} value={esc.año} onChange={(e) => actualizar({ año: Number(e.target.value) })}>
                {/* 1-ene-2027: el año que ya tiene el escenario siempre está en la lista (un plan de 2027 no se muestra como 2028). */}
                {opcionesAnio(añoHoy + 1, 3, esc.año).map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </label>
            <label style={{ flex: "2 1 300px" }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: C.muted, marginBottom: 4 }}>{tx("Qué va a pasar (para ti)", "What's going to happen (your notes)")}</div>
              <input style={input} placeholder={tx("Por ejemplo: vendo el carro en junio y pago el crédito", "e.g. I sell the car in June and pay off the loan")} value={esc.descripcion || ""} onChange={(e) => actualizar({ descripcion: e.target.value })} />
            </label>
            {/* Borrar va aparte de «Descartar» y «Cambiar nombre», aquí adentro, y pregunta antes. */}
            <button type="button" onClick={borrarEscenario} style={{ ...enlaceEsc, marginLeft: "auto" }}>{tx("Borrar este escenario", "Delete this scenario")}</button>
          </div>
        )}
      </div>

      {esc && (<>
        {/* ── Los cuatro pasos, en el orden en que se piensa el año (29-dic-2026, Santiago: «por favor lógica»). Van como
            pestañas con una raya debajo, no como tarjetas: las tarjetas son del contenido. ── */}
        <div ref={pasosRef} role="tablist" aria-label={tx("Pasos", "Steps")} style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", columnGap: 12, margin: "4px 0 20px", borderBottom: `1px solid ${C.border}` }}>
          {[
            [1, tx("Lo que tienes", "What you have"), tx(`${activosAnio.length} ${activosAnio.length === 1 ? "activo" : "activos"} · ${ventas.length ? `vendes ${ventas.length}` : "no vendes nada"}${nCambios1 ? ` · ${nCambios1} ${nCambios1 === 1 ? "cambio" : "cambios"}` : ""}`, `${activosAnio.length} assets · ${ventas.length ? `${ventas.length} sold` : "none sold"}${nCambios1 ? ` · ${nCambios1} changes` : ""}`), null, [txtRevisar(revisar1), nSugeridos ? tx(`${nSugeridos} ${nSugeridos === 1 ? "cosa" : "cosas"} por conectar`, `${nSugeridos} to link`) : null].filter(Boolean).join(" · ") || null],
            [2, tx("Tu capital", "Your capital"), ventas.length ? (capital.porUsar >= -0.5 ? tx(`${fm(capital.porUsar)} por usar`, `${fm(capital.porUsar)} left to use`) : tx(`Te faltan ${fm(-capital.porUsar)}`, `Short ${fm(-capital.porUsar)}`)) : tx("Sin ventas", "No sales"), null],
            [3, tx("Lo demás que cambia", "What else changes"), txtCambios3, null, txtRevisar(revisar3)],
            [4, tx("Proyección", "Projection"), (tipico.queda >= 0 ? tx(`Te sobran ${fm(tipico.queda)} al mes`, `${fm(tipico.queda)}/mo left over`) : tx(`Te faltan ${fm(-tipico.queda)} al mes`, `${fm(-tipico.queda)}/mo short`)) + (mesRegimen > 1 ? tx(` desde ${mesF(mesRegimen)}`, ` from ${mesL(mesRegimen)}`) : ""), tipico.queda >= 0 ? C.ok : C.danger, txtCortos ? txtCortos.charAt(0).toUpperCase() + txtCortos.slice(1) : null],
          ].map(([n, t, resumen, col, aviso]) => {
            const a = pasoActual === n;
            return (
              <button key={n} type="button" role="tab" aria-selected={a} onClick={() => irAPaso(n)} className="fp-paso-pestana"
                style={{ textAlign: "left", padding: "8px 0 10px", cursor: "pointer", background: "none", color: C.text, minWidth: 0, display: "flex", flexDirection: "column", gap: 2, alignItems: "flex-start", justifyContent: "flex-start",
                  borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0, borderBottomWidth: 2, borderBottomStyle: "solid", borderBottomColor: a ? C.text : "transparent", marginBottom: -1 }}>
                <span style={{ fontSize: 12, color: C.muted, fontWeight: 600 }}>{tx(`Paso ${n}`, `Step ${n}`)}</span>
                <span style={{ fontSize: "clamp(13px, 3.4vw, 15px)", fontWeight: 600, color: a ? C.text : C.muted, lineHeight: 1.25 }}>{t}</span>
                <span className="fp-solo-ancho" style={{ fontSize: 12, color: col || C.muted, fontVariantNumeric: "tabular-nums" }}>{resumen}</span>
                {aviso ? <span style={{ fontSize: 12, color: n === 4 ? C.danger : C.warn, fontWeight: 600 }}>{aviso}</span> : null}
              </button>
            );
          })}
        </div>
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
          <div style={{ ...F.caption, marginBottom: 4 }}>{foco ? `${mesL(foco.mes)} ${año}` : tx(`Un mes típico de ${año}`, `A typical month in ${año}`)}{nAjustes ? tx(` · con ${nAjustes} ${nAjustes === 1 ? "cambio" : "cambios"}`, ` · with ${nAjustes} ${nAjustes === 1 ? "change" : "changes"}`) : ""}</div>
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
              { k: "fut", titulo: foco ? `${mesL(foco.mes)} ${año}` : tx(`Mes típico ${año}`, `Typical month ${año}`), sub: foco ? tx("ese mes en concreto", "that specific month") : (nAjustes ? tx(`promedio ${mesL(mesRegimen).toLowerCase()}–dic, ${nAjustes} ${nAjustes === 1 ? "cambio" : "cambios"}`, `average ${mesL(mesRegimen)}–Dec, ${nAjustes} ${nAjustes === 1 ? "change" : "changes"}`) : tx("sin cambios todavía", "no changes yet")), d: vista, fuerte: true },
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
            const difsPlan = filas.filter((f) => f.kind === "ing" || f.kind === "gas").map((f) => {
              const a = hoyDe(f.key), b = fut(f);
              const h = filasHoy.find((x) => x.key === f.key);
              const mesesHoy = h ? h.meses.filter((v) => v > 0).length : 0;
              // Lo extraordinario: cuánto cae en cada año (no se afirma que «no se repite»: las cuotas de una compra de este año
              // pueden caer el año que viene).
              const totalDe = (x) => (x ? x.meses.reduce((t, v) => t + v, 0) : 0);
              const motivo = esExtraordinarios(f) ? (totalDe(h) > 0.5 ? tx(`en ${añoHoy}, ${fm(totalDe(h))}; en ${año}, ${fm(totalDe(f))}`, `${añoHoy}: ${fm(totalDe(h))}; ${año}: ${fm(totalDe(f))}`) : tx(`en ${añoHoy} no hubo; en ${año} caen ${fm(totalDe(f))}`, `none in ${añoHoy}; ${fm(totalDe(f))} fall in ${año}`))
                : f.origen === "nuevo" ? tx("nuevo en tu escenario", "new in your scenario")
                : f.origen === "venta" ? tx("nuevo: lo inviertes con tu capital", "new: invested with your capital")
                : f.vendido ? tx(`vendes ${f.vendido.nombre}`, `you sell ${f.vendido.nombre}`)
                : f.cambio ? (f.cambio.tipo === "cambia" ? tx("lo cambiaste", "you changed it") : f.cambio.tipo === "meses" ? tx("solo unos meses", "only some months") : f.cambio.tipo === "termina" ? tx("termina", "ends") : f.cambio.tipo === "unPago" ? tx("un solo pago en el año", "one payment a year") : "")
                : (mesesHoy > 0 && mesesHoy < 12 && b > a ? tx(`en ${añoHoy} solo contó ${mesesHoy} ${mesesHoy === 1 ? "mes" : "meses"}; en ${año} cuenta todo el año`, `in ${añoHoy} it only counted ${mesesHoy} ${mesesHoy === 1 ? "month" : "months"}; in ${año} it counts all year`) : "");
              return { nombre: f.nombre, kind: f.kind, a, b, d: b - a, motivo, nuevo: f.origen === "nuevo" || f.origen === "venta" };
            });
            // 1-ene-2027: lo que hoy cuenta y en el plan ya no está porque su activo se vende ANTES de ese año (lib/inicioDelAnio.js)
            // no es una fila del plan, pero sí mueve el total: va en la lista con su motivo.
            const enPlan = new Set(filas.map((f) => f.key));
            const idos = base.filter((b) => b.antes && (b.kind === "ing" || b.kind === "gas") && !enPlan.has(b.key)).map((b) => {
              const a = hoyDe(b.key), m = b.antes;
              const cuando = m.sinMes ? tx(`en ${m.anio}`, `in ${m.anio}`) : tx(`en ${mesF(m.mes)} de ${m.anio}`, `in ${mesL(m.mes)} ${m.anio}`);
              const motivo = m.tipo === "vence" ? tx(`${m.activo} se te vence ${cuando}`, `${m.activo} matures ${cuando}`) : m.liquidez ? tx(`usas todo ${m.activo} ${cuando}`, `you use all of ${m.activo} ${cuando}`) : tx(`vendes ${m.activo} ${cuando}`, `you sell ${m.activo} ${cuando}`);
              return { nombre: b.nombre, kind: b.kind, a, b: 0, d: -a, motivo, nuevo: false };
            });
            // Lo extraordinario de este año que en el año del plan ya no cae tampoco es una fila del plan, y también mueve el total.
            const extrasHoy = filasHoy.find(esExtraordinarios);
            const soloHoy = extrasHoy && !enPlan.has(extrasHoy.key) ? [{ nombre: extrasHoy.nombre, kind: "gas", a: hoyDe(extrasHoy.key), b: 0, d: -hoyDe(extrasHoy.key), nuevo: false,
              motivo: tx(`en ${añoHoy}, ${fm(extrasHoy.meses.reduce((t, v) => t + v, 0))}; en ${año} no cae ninguno`, `${añoHoy}: ${fm(extrasHoy.meses.reduce((t, v) => t + v, 0))}; none fall in ${año}`) }] : [];
            const difs = [...difsPlan, ...idos, ...soloHoy].filter((x) => Math.abs(x.d) >= 1000).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
            const top = (k) => masPesanYLoNuevo(difs.filter((x) => x.kind === k));
            const bloqueK = (k, titulo, total) => {
              const lst = top(k);
              if (!lst.length) return null;
              return (
                <div style={{ flex: "1 1 320px", minWidth: 0 }}>
                  <div style={{ ...F.label, marginBottom: 6 }}>{tx(`${titulo} ${total >= 0 ? "suben" : "bajan"} ${fm(Math.abs(total))}/mes — lo que más pesa${lst.length > 5 ? " y lo nuevo" : ""}`, `${titulo} ${total >= 0 ? "go up" : "go down"} ${fm(Math.abs(total))}/mo — biggest drivers${lst.length > 5 ? " and what's new" : ""}`)}</div>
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
          // Lo nuevo del escenario va marcado: el diagrama lo muestra siempre con su nombre, aunque sea pequeño.
          const fuentes = filas.filter((f) => f.kind === "ing").map((f) => ({ nombre: f.nombre, valor: prom(f), nuevo: f.origen === "nuevo" || f.origen === "venta" }));
          const porCat = {};
          let aportes = 0;
          filas.filter((f) => f.kind === "gas").forEach((f) => {
            const v = prom(f);
            if (f.cat === "Seguridad Social") aportes += v;
            else porCat[f.cat || "Otros"] = (porCat[f.cat || "Otros"] || 0) + v;
          });
          const sub = foco ? tx(`${mesL(foco.mes)} ${año} · un solo mes del escenario.`, `${mesL(foco.mes)} ${año} · a single month of the scenario.`) : (nAjustes ? tx(`Mes típico ${año}: promedio ${mesL(mesRegimen).toLowerCase()}–dic con tus cambios aplicados.`, `Typical month ${año}: average ${mesL(mesRegimen)}–Dec with your changes applied.`) : tx(`Mes típico ${año}: tu vida de hoy llevada a todo el año.`, `Typical month ${año}: your life today carried over the whole year.`));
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
                                {f.nombre}{f.origen === "nuevo" || f.origen === "venta" ? tx(" · nuevo", " · new") : f.vendido ? tx(" · por la venta", " · from the sale") : f.cambio ? tx(" · con cambio", " · changed") : ""}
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

        {ventas.length > 0 && (
          <div style={card} data-testid="capital-resultado">
            <Sec n={tx("Tu capital", "Your capital")} titulo={tx(`Lo que vendes en ${año} y qué haces con ese capital`, `What you sell in ${año} and what you do with that capital`)} sub={tx("No es un ingreso del mes. Lo que pagas o inviertes con él ya está en las cuentas de arriba.", "It isn't monthly income. What you pay or invest with it is already in the numbers above.")} />
            <TablaCapital ventas={ventas} usos={usos} cfg={cfgVentas} año={año} />
            <div style={{ marginTop: 10 }}><button type="button" style={btn(false)} onClick={() => irAPaso(2)}>{tx("Cambiar lo que haces con tu capital", "Change what you do with your capital")}</button></div>
          </div>
        )}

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

        {paso === "ajustar" && (
          <AjustaAnio año={año} sub={sub} setSub={irAPaso} onVerResultado={() => irAPaso(4)}
            filas={filasEsc} extraordinarios={filaExtras} excluidos={excluidos} nuevosHoy={nuevosHoy} cambios={cambios} clavesDeActivo={clavesDeActivo}
            activosAnio={activosAnio} cfgVentas={cfgVentas} usos={usos} sugeridos={sugeridos}
            owners={owners} catsIngreso={CATS_ING} catsGasto={Object.keys(user.gastos || {})} catTxt={catTxt} deudasParaPagar={deudasParaPagar}
            pagoDe={pagoDe} previa={previa} motivoExcluido={motivoExcluido} unPagoInicial={unPagoInicial}
            onInterruptor={setActivo} onCambio={ponCambio} onNuevo={ponNuevo} onQuitarCambio={quitarCambio} onVenta={ponVenta} onUsos={ponUsos}
            // Una deuda con el saldo ya abonado es una copia para leer: lo que se conecta es el renglón de verdad.
            onConectar={onConectar ? (kind, ref, ...resto) => onConectar(kind, originalDe.get(ref) || ref, ...resto) : null}
            antes={antesVista} yaNoAplica={yaNoAplica} onOlvidar={olvidar} añoHoy={añoHoy} onNavigate={onNavigate}
            impuestosResumen={impuestosResumen}
            impuestos={<GrupoImpuestos sinEncabezado pago={pagoFut} año={año} porMes={porMes} onNavigate={onNavigate} onVerMes={(m) => { setMesFoco(m); irAPaso(4); }} />} />
        )}
        {/* Tira pegada abajo: el resultado y el guardado a la vista mientras se ajusta (10-oct-2026, Santiago: "uno le da Terminar y como que
            no pasa nada"; 29-dic: «no es muy clara la guardada»). «Tu mes» es el mes típico después del último cambio: lo dice
            («de diciembre en adelante») y avisa si en otros meses falta plata. Con cambios sin guardar, aquí mismo se guarda. */}
        {(paso === "ajustar" || !veredictoVisible || sinGuardar) && <div data-testid="tira-resultado" style={{ position: "sticky", bottom: "max(12px, env(safe-area-inset-bottom))", margin: "24px auto 0", maxWidth: 960, boxSizing: "border-box", zIndex: 20, padding: "8px 8px 8px 14px", background: C.surface, border: `1px solid ${C.borderStrong}`, borderRadius: R.md, display: "flex", alignItems: "center", gap: "6px 12px", flexWrap: "wrap", boxShadow: "0 6px 20px rgba(0,0,0,0.35)" }}>
          <button type="button" onClick={() => irAPaso(4)} title={tx(`Ver la proyección de ${año}`, `See the ${año} projection`)} style={{ flex: "1 1 240px", minWidth: 0, minHeight: 0, background: "none", border: "none", padding: "4px 0", cursor: "pointer", textAlign: "left", color: C.text, display: "flex", alignItems: "baseline", gap: "0 10px", flexWrap: "wrap" }}>
            <span style={{ fontSize: 13, color: C.muted }}>
              {paso === "ajustar" ? <span className="fp-solo-ancho">{tx(`Paso ${sub} de 4 · `, `Step ${sub} of 4 · `)}</span> : null}
              <b style={{ color: C.text }}>{paso === "resultado" && foco ? `${mesL(foco.mes)} ${año}` : tx(`Tu mes en ${año}`, `Your month in ${año}`)}</b>{!(paso === "resultado" && foco) && mesRegimen > 1 ? tx(`, de ${mesF(mesRegimen)} en adelante`, `, from ${mesL(mesRegimen)} on`) : ""}
            </span>
            <span style={{ fontSize: 15, fontWeight: 600, color: enTira.queda >= 0 ? C.ok : C.danger, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{enTira.queda >= 0 ? tx("te sobran ", "left over ") : tx("te faltan ", "short ")}{fm(Math.abs(enTira.queda))}</span>
            {txtCortos && !(paso === "resultado" && foco) ? <span style={{ fontSize: 12, fontWeight: 600, color: C.danger }}>{txtCortos}</span> : null}
          </button>
          {sinGuardar
            ? <span style={{ display: "flex", alignItems: "center", gap: 8, marginLeft: "auto" }}>
                <span className="fp-solo-ancho" style={{ fontSize: 12, color: C.warn, fontWeight: 600 }}>{tx("Sin guardar", "Unsaved")}</span>
                <button type="button" onClick={guardarActual} style={{ ...btnGuardar, padding: "8px 14px", fontSize: 13 }}>{textoGuardar}</button>
              </span>
            : escGuardado ? <span className="fp-solo-ancho" style={{ fontSize: 12, color: C.muted, marginLeft: "auto", paddingRight: 6 }}>{tx("Guardado", "Saved")}</span> : null}
        </div>}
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
function GrupoImpuestos({ pago, año, porMes, onNavigate, onVerMes, sinEncabezado = false }) {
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
      {/* Plegado en el paso 3 de «Ajusta», el título y el total ya van en el renglón que lo abre. */}
      {!sinEncabezado && <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: "6px 0" }}>
        <span style={{ ...F.label, color: C.purple, whiteSpace: "nowrap" }}>{esUS() ? tx("impuestos (IRS y estado)", "taxes (IRS & state)") : tx("impuestos de renta", "income taxes")}</span>
        <span style={{ ...F.caption }}>{esUS() ? tx(`en total, tus impuestos de ${año} pesan ${fm(ret + alDeclarar)}`, `in total, your ${año} taxes come to ${fm(ret + alDeclarar)}`) : tx(`en total, tu renta de ${año} pesa ${fm(ret + alDeclarar)}`, `in total, your ${año} income tax comes to ${fm(ret + alDeclarar)}`)}</span>
      </div>}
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
