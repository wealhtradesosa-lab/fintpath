// ═══════════════════════════════════════════════════════════════════════════
// frenteAlPromedio.js — Los textos de un renglón del cuadro «Frente al promedio del año» (detalle de un mes, en «Resultado»).
//
// 1-ene-2027 (Santiago, con una pensión que solo se paga de mayo a diciembre: «¿por qué me genera un prorrateo con la pensión si
// es algo que solo se paga en unos meses?… ¿cuál es el objetivo de prorratear?… ¿será que lo está contabilizando prorrateado
// todo el año?»). No lo contaba así: el mes a mes cuenta cada cosa en sus meses y el «prorrateo» era solo la vara de esa
// comparación (el total del año repartido en 12). Pero el renglón no lo decía: «prorrateo» es jerga y «gasto extra» suena a que
// se pagó de más, cuando es el pago normal de un mes en que sí se paga.
//
// Ahora el renglón dice lo de ese mes, en cuántos meses del año cae y cuánto da repartido en los 12; y la cifra de la derecha
// dice contra qué se compara: más o menos que el mes promedio. Las cifras son las mismas de antes.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * En cuántos meses del año cae de verdad un concepto (con plata ese mes). No es lo mismo que los meses en que está vigente:
 * un pago anual está vigente todo el año y cae un solo mes.
 * @param montoDe  (mes 1–12) => el monto de ese mes
 */
export const mesesQueCae = (montoDe) => Array.from({ length: 12 }, (_, i) => montoDe(i + 1)).filter((x) => Math.round(Number(x) || 0) !== 0).length;

/**
 * @param m   { tipo: "ingreso"|"gasto"|"cuota", monto (lo de este mes), tipico (el total del año ÷ 12), mesesQueCae }
 * @param fm  cómo se escribe la plata
 * @param en  en inglés
 * @returns {{ detalle: string, etiqueta: string }}  el texto de debajo del nombre y el de debajo de la cifra
 */
export function textoFrenteAlPromedio(m = {}, fm = (v) => String(v), en = false) {
  const ing = m.tipo === "ingreso", cuota = m.tipo === "cuota";
  const n = Math.round(Number(m.mesesQueCae ?? m.mesesActivos) || 0), parte = n > 0 && n < 12, prom = fm(m.tipico);
  const esteMes = Math.round(Number(m.monto) || 0) === 0
    ? (ing ? (en ? "Nothing comes in this month." : "Este mes no entra.") : cuota ? (en ? "No payment this month." : "Este mes no hay cuota.") : (en ? "Nothing is paid this month." : "Este mes no se paga."))
    : (en ? `This month you ${ing ? "receive" : "pay"} ${fm(m.monto)}.` : `Este mes ${ing ? "recibes" : "pagas"} ${fm(m.monto)}.`);
  const promedio = en
    ? (parte ? `${ing ? "It comes in" : "It's paid"} ${n} ${n === 1 ? "month" : "months"} of the year; spread over all 12 it comes to ${prom} a month.` : `Spread over the 12 months of the year it comes to ${prom} a month.`)
    : (parte ? `${ing ? "Entra" : "Se paga"} ${n} ${n === 1 ? "mes" : "meses"} del año; repartido en los 12 da ${prom} al mes.` : `Repartido en los 12 meses del año da ${prom} al mes.`);
  const mas = (Number(m.monto) || 0) > (Number(m.tipico) || 0);
  return { detalle: `${esteMes} ${promedio}`, etiqueta: mas ? (en ? "more than the average month" : "más que el mes promedio") : (en ? "less than the average month" : "menos que el mes promedio") };
}
