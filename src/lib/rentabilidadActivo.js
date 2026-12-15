// 31-oct-2026 — ¿Cuánto te rinde cada activo?
// Rendimiento anual = renta neta (lo que entra menos los gastos propios del
// activo) + valorización anual declarada, sobre el valor de hoy. Se compara
// con la inflación: por debajo, el activo pierde poder de compra aunque suba.
// Un activo sin renta ni valorización cargadas NO rinde 0 %: no se sabe, y se
// dice así (estado "sin_dato") en vez de inventarlo.

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const esUSD = (m) => String(m || "COP").toUpperCase() === "USD";

/**
 * % al año que representa un ingreso fijo al mes sobre lo que vale el activo, con los dos en la misma moneda.
 * 15-dic-2026 (Santiago vio en Patrimonio «Renta bruta al mes $71.044.940.793» y una casa con «renta 43.238,4 % anual»):
 * la tasa se sacaba dividiendo el arriendo, escrito en pesos, entre el valor, escrito en dólares, sin convertir.
 * Si las monedas son distintas y no hay una tasa de cambio real, no se inventa: devuelve null.
 */
export function tasaDesdeRenta({ rentaMensual, rentaMoneda = "COP", valor, valorMoneda = "COP", trm } = {}) {
  const r = num(rentaMensual), v = num(valor);
  if (!(r > 0) || !(v > 0)) return null;
  if (esUSD(rentaMoneda) === esUSD(valorMoneda)) return ((r * 12) / v) * 100;
  const t = num(trm);
  if (!(t > 0)) return null;
  return (((esUSD(rentaMoneda) ? r * t : r) * 12) / (esUSD(valorMoneda) ? v * t : v)) * 100;
}

/**
 * Renta bruta de un activo al año, en pesos. Una sola regla para toda la app: lo que tiene conectado en Ingresos;
 * si no tiene nada conectado, la tasa de su ficha sobre lo que vale.
 * «Conectado» manda aunque hoy sume cero (Santiago, 15-dic-2026, por un lote que rentará cuando tenga bodega: «el
 * ecosistema debería mostrar flujo hoy, no lo proyectado»): si la renta del activo empieza en un año futuro, o ya
 * terminó, hoy no renta. La tasa de la ficha es solo el % de esa misma renta: no se toma como si ya estuviera rindiendo.
 */
export const rentaBrutaAnual = (activo, valorPesos, conectadaAnual = 0, hayConectado = false) => (num(conectadaAnual) > 0 || hayConectado ? num(conectadaAnual) : num(valorPesos) * (num(activo?.tasa) / 100));

/** La misma renta, en % al año sobre lo que vale el activo (0 si no vale nada o no renta). */
export const rentaBrutaPct = (activo, valorPesos, conectadaAnual = 0, hayConectado = false) => (num(valorPesos) > 0 ? (rentaBrutaAnual(activo, valorPesos, conectadaAnual, hayConectado) / num(valorPesos)) * 100 : 0);

export function rentabilidadActivos(activos, { valor, rentaAnual = {}, gastoAnual = {}, conIngreso = {}, inflacion = 5 }) {
  const filas = (activos || []).map((i) => {
    const va = num(valor(i));
    // Lo conectado en Ingresos; sin nada conectado, la tasa de renta escrita en el activo (si la hay).
    const renta = rentaBrutaAnual(i, va, rentaAnual[i.id], !!conIngreso[i.id]);
    const gastos = num(gastoAnual[i.id]);
    const rentaNeta = renta - gastos;
    const valPct = num(i.valorizacionPct);
    const valorizacion = va * (valPct / 100);
    const sinDato = renta === 0 && gastos === 0 && valPct === 0;
    const pct = va > 0 ? ((rentaNeta + valorizacion) / va) * 100 : 0;
    const real = pct - inflacion;
    const estado = sinDato ? "sin_dato"
      : rentaNeta < 0 && rentaNeta + valorizacion < 0 ? "pierde"
      : real < 0 ? "bajo_inflacion"
      : "gana";
    return { id: i.id, item: i, va, renta, gastos, rentaNeta, valorizacion, pct, real, estado };
  });
  const conDato = filas.filter((f) => f.estado !== "sin_dato").sort((a, b) => b.pct - a.pct);
  const sinDato = filas.filter((f) => f.estado === "sin_dato").sort((a, b) => b.va - a.va);
  const vConDato = conDato.reduce((s, f) => s + f.va, 0);
  const promedio = vConDato > 0 ? conDato.reduce((s, f) => s + f.pct * f.va, 0) / vConDato : null;
  return {
    conDato, sinDato, promedio, inflacion,
    valorSinDato: sinDato.reduce((s, f) => s + f.va, 0),
    nPierden: conDato.filter((f) => f.estado === "pierde").length,
    nBajoInflacion: conDato.filter((f) => f.estado === "bajo_inflacion").length,
  };
}
