import { describe, it, expect } from "vitest";
import { proyectarFuturo10, cuentaPorAnio } from "../../src/lib/futuro10.js";
// 6-dic-2026 (Santiago: "pagar una deuda no necesariamente es completa: puede ser un abono, un parcial").
const user = { trm: 4200, inflacionPct: 4, inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 900e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }],
  gas: { Hogar: [{ n: "Gastos", m: 15e6 }] }, deu: [{ id: "hip", n: "Hipoteca", mt: 500e6, pg: 5e6, ts: 0, tipoInteres: "sin_interes" }] };
describe("abono a una deuda con la plata de un año", () => {
  it("baja lo que debes y sale como compromiso en rojo de ese año", () => {
    const base = proyectarFuturo10(user, {}), cfg = { abonosDeuda: { hip: { 1: 100e6 } } }, r = proyectarFuturo10(user, cfg);
    expect(r.abonosCapital[0].monto).toBeCloseTo(100e6, -3);
    expect(r.filas[1].deuda).toBeLessThan(base.filas[1].deuda - 99e6);
    const c = cuentaPorAnio(r, cfg)[0];
    expect(c.compromisos.some((x) => x.abono === "hip" && /Abonas a Hipoteca/.test(x.nombre))).toBe(true);
  });
  it("si el abono cubre todo lo que queda, la termina de pagar", () => {
    const r = proyectarFuturo10(user, { abonosDeuda: { hip: { 1: 900e6 } } });
    expect(r.abonosCapital[0].termina).toBe(true);
    expect(r.abonosCapital[0].monto).toBeLessThan(500e6 + 1);
  });
});
