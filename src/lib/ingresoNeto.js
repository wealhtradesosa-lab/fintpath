// 14-dic-2026 (Santiago: «en algunas cosas puse lo que gano, en otras lo que me llega… ¿cómo el sistema puede facilitar eso?»).
// Cada ingreso dice si su monto es «lo que gano» (bruto, como siempre) o «lo que me llega a la cuenta» (neto de retención).
// Si es neto, se guarda el bruto en `mensual` (lo que usa toda la app: impuesto y flujo, que resta la retención) y se
// recuerda el factor para volver a mostrar lo que la persona escribió. Así la retención nunca se resta dos veces.
import { RETENCIONES_DEFAULT } from "./retencionesTax.js";

const UVT_REF = 52374;
// Las mismas franjas que usa el motor para estimar la retención del salario (taxCO, Art. 383 aproximado).
const tasaSalario = (brutoMes) => { const u = brutoMes / UVT_REF; return u > 360 ? 0.19 : u > 150 ? 0.10 : u > 95 ? 0.04 : 0; };

/** Tasa de retención con la que se pasa de «lo que me llega» a «lo que gano». */
export function tasaParaNeto(item, ownerType = "natural", netoMes = 0) {
  const cfg = item?.retencionConfig || {};
  if (cfg.aplica === false) return 0;
  if (cfg.tasaCustom != null && cfg.tasaCustom !== "" && Number(cfg.tasaCustom) >= 0) return Number(cfg.tasaCustom);
  if (item?.retencionAplica === false) return 0;
  if (item?.retencionTasaCustom != null && item.retencionTasaCustom !== "" && Number(item.retencionTasaCustom) >= 0) return Number(item.retencionTasaCustom) / 100;
  const fc = item?.fiscalCode;
  if (fc === "LAB_SALARIO") {
    for (const r of [0, 0.04, 0.10, 0.19]) if (tasaSalario(netoMes / (1 - r)) === r) return r;
    return 0.19;
  }
  const def = RETENCIONES_DEFAULT[fc];
  if (def && def.tasa != null) return (ownerType === "juridica" ? def.aplicaJur : def.aplicaNat) ? def.tasa : 0;
  return 0;
}

export const factorBruto = (t) => (t > 0 && t < 0.9 ? 1 / (1 - t) : 1);
export const esNeto = (item) => item?.montoEs === "neto";
/** Lo que la persona escribió (lo que le llega), a partir del bruto guardado. */
export const netoEscrito = (item) => Math.round((Number(item?.mensual) || 0) / (Number(item?.brutoFactor) || 1));
export const puedeSerNeto = (item) => !!item && !item.desdePatrimonio && !item.desdePlan && item.montoModo !== "tasa";

/** Aplica el modo al ingreso ya armado (montos tal como se escribieron). Devuelve una copia. */
export function aplicarModoMonto(item, modo, ownerType = "natural") {
  const it = { ...item };
  if (modo !== "neto" || !puedeSerNeto(it)) { delete it.montoEs; delete it.brutoFactor; delete it.tasaNeto; return it; }
  const t = tasaParaNeto(it, ownerType, Number(it.mensual) || 0), f = factorBruto(t);
  it.montoEs = "neto"; it.tasaNeto = t; it.brutoFactor = f;
  it.mensual = Math.round((Number(it.mensual) || 0) * f);
  if (Array.isArray(it.montosMensuales)) it.montosMensuales = it.montosMensuales.map((v) => Math.round((Number(v) || 0) * f));
  return it;
}

/** Cambia el modo de un ingreso ya guardado (revisión rápida), sin cambiar lo que la persona escribió. */
export function cambiarModoGuardado(item, modo, ownerType = "natural") {
  if (!puedeSerNeto(item) || (modo === "neto") === esNeto(item)) return item;
  const f = Number(item.brutoFactor) || 1;
  const escrito = esNeto(item)
    ? { ...item, mensual: Math.round((Number(item.mensual) || 0) / f), montosMensuales: Array.isArray(item.montosMensuales) ? item.montosMensuales.map((v) => Math.round((Number(v) || 0) / f)) : item.montosMensuales }
    : item;
  return aplicarModoMonto(escrito, modo, ownerType);
}
