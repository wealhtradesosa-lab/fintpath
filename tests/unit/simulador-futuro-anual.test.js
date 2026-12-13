import { describe, it, expect } from "vitest";
import { montoTipicoDe, proyectarPorMes, aplicarCambios } from "../../src/components/SimuladorFuturo.jsx";

const vacOct = { c: "VACACIONES OCTUBRE", m: 4200, moneda: "USD", frecuencia: "anual", mesPago: 10, pagos: { 2026: true } };
const salud = { c: "Plan Salud Global Familiar", m: 26456390, frecuencia: "anual", mesPago: 6, pagos: { 2026: true } };
const anio = new Date().getFullYear() + 1;

describe("Año entrante: un pago anual no es un gasto mensual", () => {
  it("el valor al mes es el promedio: el pago anual ÷ 12", () => {
    expect(montoTipicoDe(vacOct, 3500)).toBeCloseTo(4200 * 3500 / 12, 0);
    expect(montoTipicoDe(salud, 1)).toBeCloseTo(26456390 / 12, 0);
  });
  it("el pago sigue cayendo en su mes el año entrante", () => {
    const m = proyectarPorMes(vacOct, anio, 3500);
    expect(m[9]).toBeCloseTo(4200 * 3500, 0);
    expect(m.reduce((a, b) => a + b, 0)).toBeCloseTo(4200 * 3500, 0);
    expect(proyectarPorMes(salud, anio, 1)[5]).toBeCloseTo(26456390, 0);
  });
  it("cambiar un pago anual lo escala en su mes; no lo vuelve mensual", () => {
    const base = [{ key: "v", kind: "gas", nombre: "VACACIONES OCTUBRE", ref: vacOct, montoTipico: montoTipicoDe(vacOct, 3500), porMes: (a) => proyectarPorMes(vacOct, a, 3500), vig: {} }];
    const [f] = aplicarCambios(base, [{ id: "c1", tipo: "cambia", ref: "v", desdeMes: 1, monto: 4200 * 3500 / 12 / 2 }], anio);
    expect(f.meses[9]).toBeCloseTo(4200 * 3500 / 2, 0);
    expect(f.meses[0]).toBe(0);
  });
});

import { pagoDe, sufijoPago } from "../../src/components/SimuladorFuturo.jsx";
describe("Año entrante: se muestra como un solo pago en su mes", () => {
  it("anual → 1 pago en octubre, factor 12", () => {
    const f = { kind: "gas", ref: vacOct, porMes: (a) => proyectarPorMes(vacOct, a, 3500) };
    const p = pagoDe(f, anio);
    expect(p).toMatchObject({ n: 1, factor: 12, mes: 10 });
    expect(sufijoPago(p).toLowerCase()).toContain("octubre");
    expect(sufijoPago(null)).toBe("/mes");
  });
  it("mensual → sin pago especial", () => {
    const m = { c: "Luz", m: 500000, frecuencia: "mensual" };
    expect(pagoDe({ kind: "gas", ref: m, porMes: () => Array(12).fill(500000) }, anio)).toBeNull();
  });
});
