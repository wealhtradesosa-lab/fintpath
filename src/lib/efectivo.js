// ═══════════════════════════════════════════════════════════════════════════
// 10-dic-2026 — Efectivo y cuentas: para qué es el dinero y de dónde sale cada pago
// (Santiago: "puse en patrimonio 80 mm de una herencia, al tiempo marqué en deudas
// que pagaba la deuda de Sufi, y sigue apareciendo los 80 mm como activo";
// "que tenga lógica, que sea claro").
//
// Una cuenta de efectivo dice para qué es (inv.uso):
//   · "disponible" (por defecto): dinero libre para pagar deudas, invertir o gastar.
//   · "reserva": fondo de reserva para emergencias; el plan lo usa de último.
//   · "destinado": apartado para pagar una deuda concreta (inv.destinoDeudaId).
//   · "gastos": para cubrir gastos.
// Cada pago que sale de una cuenta baja su valor y queda en inv.movimientos.
// ═══════════════════════════════════════════════════════════════════════════

import { tipoActivo } from "./metrics.js";

export const esEfectivo = (i) => !!i && tipoActivo(i) === "Cash";
export const usoDe = (i) => (i && ["reserva", "destinado", "gastos"].includes(i.uso) ? i.uso : "disponible");

// 10-dic-2026 (Santiago: "más bien qué voy a hacer: pagar deuda, gastar o dejar en disponible").
export const USOS = [
  { v: "disponible", l: "Dejarlo disponible", d: "Queda libre para lo que decidas después: pagar deudas, invertir o cubrir gastos." },
  { v: "destinado", l: "Pagar una deuda", d: "Queda apartado para esa deuda. Al pagarla, el dinero sale de aquí." },
  { v: "gastos", l: "Cubrir gastos", d: "Es para tus gastos. Si un mes tus ingresos no alcanzan, el faltante sale de aquí." },
  { v: "reserva", l: "Fondo de reserva", d: "Guardado para emergencias. El plan lo usa solo si no queda otro dinero." },
];

const nombre = (x) => (x && (x.n || x.nombre || x.name)) || "";

/** Texto corto del uso: «Disponible», «Fondo de reserva», «Para pagar Crédito Sufi». */
export function textoUso(inv, deudas = []) {
  const u = usoDe(inv);
  if (u === "reserva") return "Fondo de reserva";
  if (u === "gastos") return "Para gastos";
  if (u === "destinado") { const d = (deudas || []).find((x) => x && x.id === inv.destinoDeudaId); return d ? `Para pagar ${nombre(d)}` : "Para pagar una deuda"; }
  return "Disponible";
}

/** Cuentas de efectivo con saldo, en el orden en que conviene ofrecerlas para pagar `deudaId`:
 *  primero las destinadas a esa deuda, luego las disponibles, de último el fondo de reserva. */
export function cuentasParaPagar(inv = [], deudaId) {
  const peso = (i) => (usoDe(i) === "destinado" && i.destinoDeudaId === deudaId ? 0 : usoDe(i) === "reserva" ? 2 : usoDe(i) === "destinado" || usoDe(i) === "gastos" ? 1.5 : 1);
  return (inv || []).filter((i) => i && esEfectivo(i) && (Number(i.va) || 0) > 0.5).sort((a, b) => peso(a) - peso(b));
}

/** Pasa un monto de la moneda de la deuda a la de la cuenta (trm = pesos por dólar). */
export function convertir(monto, deMoneda, aMoneda, trm) {
  const de = deMoneda === "USD" ? "USD" : "COP", a = aMoneda === "USD" ? "USD" : "COP", t = Number(trm) || 0;
  if (de === a || !(t > 0)) return monto;
  return de === "USD" ? monto * t : monto / t;
}

/** Descuenta un pago de la cuenta `cuentaId`. `monto` va en la moneda `moneda`. Devuelve { inv, usado, falta }
 *  (usado y falta en la moneda de la cuenta). La cuenta nunca queda negativa. */
export function descontarPago(inv = [], cuentaId, { monto, moneda = "COP", trm, concepto, fecha } = {}) {
  let usado = 0, falta = 0;
  const lista = (inv || []).map((i) => {
    if (!i || i.id !== cuentaId) return i;
    const pedido = Math.max(0, convertir(Number(monto) || 0, moneda, i.moneda, trm));
    const saldo = Math.max(0, Number(i.va) || 0);
    usado = Math.min(saldo, pedido); falta = Math.max(0, pedido - saldo);
    const mov = { fecha: fecha || new Date().toISOString().slice(0, 10), concepto: concepto || "Pago", monto: -Math.round(usado) };
    return { ...i, va: Math.round(saldo - usado), movimientos: [...(Array.isArray(i.movimientos) ? i.movimientos : []), mov] };
  });
  return { inv: lista, usado, falta };
}
