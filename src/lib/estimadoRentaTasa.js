// Tasa del dólar en la Calculadora de renta de Colombia.
//
// 6-dic-2026 — Los arriendos de Orlando y Miami (y cualquier ingreso en USD)
// se sumaban como si fueran pesos (EstimadoRenta.jsx y lista2026DesdeIngresos).
// Los bienes y deudas en USD se convertían con `u.trm || 4200`. El 4200 no es
// una tasa real (ver src/lib/trm.js).
//
// Reglas (art. 27 ingresos, art. 269 patrimonio y deudas):
// - Ingresos: TRM de hoy, con el sello «estimado con TRM de hoy, [fecha]».
//   En un año ya cerrado, si hubiera serie mensual se usaría el promedio del
//   mes de cada pago («para la declaración usa la TRM del día de cada pago»).
//   En el repo no hay esa serie: no la inventamos; se usa la de hoy con el
//   mismo sello de estimado. Nunca la TRM del 31-dic para un ingreso.
// - Patrimonio y deudas: TRM del 31-dic del año gravable si ese año ya cerró
//   (trmCierreAno). Si el año todavía corre, TRM de hoy (estimado).
// - Sin tasa usable: el monto en USD queda fuera del total y se avisa
//   «pendiente de tasa». Nunca 4200.
//
// La conversión sigue el mismo mecanismo que el motor (taxCO.js): trmUsable
// y un fx que vale 0 cuando no hay tasa. No se toca taxCO.js.

import { trmUsable, trmCierreAno, TEXTO_PENDIENTE_TASA } from "./trm.js";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** Fecha de la TRM en forma corta, p. ej. «6 dic 2026». */
export function fechaTrmLegible(f) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(f || ""));
  if (!m) return null;
  const mes = MESES[Number(m[2]) - 1];
  if (!mes) return null;
  return `${Number(m[3])} ${mes} ${m[1]}`;
}

export function anoYaCerro(ano, hoy = new Date()) {
  const y = Number(ano);
  return Number.isFinite(y) && y < hoy.getFullYear();
}

/** TRM de hoy si es usable; el respaldo provisional no cuenta. */
export function trmHoy(user) {
  return trmUsable(user?.trm);
}

/**
 * Tasa para ingresos de la calculadora (art. 27). Siempre la de hoy: no hay
 * serie mensual en el repo. `_anoEst` queda en la firma por si un día llega.
 */
export function tasaIngresosCalculadora(user, _anoEst, _hoy) {
  return trmHoy(user);
}

/**
 * Tasa para bienes y deudas de la calculadora (art. 269).
 * Año cerrado: TRM del 31-dic (oficial o la que cargó el usuario).
 * Año en curso: TRM de hoy, como estimado. Sin tasa: null (pendiente).
 */
export function tasaPatrimonioCalculadora(user, ano, hoy = new Date()) {
  if (anoYaCerro(ano, hoy)) return trmCierreAno(user, Number(ano)) ?? null;
  return trmHoy(user);
}

/** Igual que el fx del motor: USD × tasa, o 0 si no hay tasa; COP × 1. */
export function fxTasa(item, tasa) {
  if (!item || item.moneda !== "USD") return 1;
  return tasa ?? 0;
}

export function montoCop(monto, item, tasa) {
  return Math.round((Number(monto) || 0) * fxTasa(item, tasa));
}

/** Suma ítems a pesos. Los USD sin tasa no entran y marcan pendiente. */
export function totalItemsCop(items, valorDe, tasa) {
  let total = 0;
  let pendiente = false;
  for (const it of items || []) {
    if (!it) continue;
    const v = Number(typeof valorDe === "function" ? valorDe(it) : it[valorDe]) || 0;
    if (it.moneda === "USD") {
      if (tasa == null) { pendiente = true; continue; }
      total += v * tasa;
    } else {
      total += v;
    }
  }
  return { total, pendiente };
}

export function selloTrmIngresos(user, tasa) {
  if (tasa == null) {
    return { pendiente: true, texto: TEXTO_PENDIENTE_TASA };
  }
  const fecha = fechaTrmLegible(user?.trmFecha);
  const fuente = user?.trmSrc ? ` · ${user.trmSrc}` : "";
  const cuando = fecha ? `, ${fecha}` : "";
  return { pendiente: false, texto: `estimado con TRM de hoy${cuando}${fuente}` };
}

export function selloTrmPatrimonio(user, ano, tasa, hoy = new Date()) {
  if (tasa == null) {
    return { pendiente: true, texto: TEXTO_PENDIENTE_TASA };
  }
  if (anoYaCerro(ano, hoy)) {
    return { pendiente: false, texto: `TRM del 31 dic ${Number(ano)}` };
  }
  return selloTrmIngresos(user, tasa);
}

export { TEXTO_PENDIENTE_TASA };
