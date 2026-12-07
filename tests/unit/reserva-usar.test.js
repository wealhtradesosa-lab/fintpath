import { describe, it, expect } from "vitest";
import { proyectarFuturo10, cuentaPorAnio } from "../../src/lib/futuro10.js";
// 6-dic-2026 (Santiago: "no queda claro dónde o cuándo se puede usar la reserva disponible").
const user = { trm: 4200, inflacionPct: 4, inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 100e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Hogar: [{ n: "Gastos", m: 15e6 }] }, deu: [] };
const base = { nuevas: [{ nombre: "Reserva disponible", preset: "rfCorto", monto: 0, anio: 1, fuente: "venta", pctRecibe: 0, alMes: true, reservaDisponible: true }], mesReparto: { 1: [{ tipo: "inversion", id: "nueva_0", mensual: 10e6 }] } };
describe("usar la Reserva disponible", () => {
  it("sacar una parte en un año la suma al capital de ese año", () => {
    const r0 = proyectarFuturo10(user, base), c0 = cuentaPorAnio(r0, base);
    const cfg = { ...base, retirosActivos: { nueva_0: { 2: 50e6 } } }, r = proyectarFuturo10(user, cfg), c = cuentaPorAnio(r, cfg);
    expect((c[1].llega || 0) - (c0[1].llega || 0)).toBeGreaterThan(49e6);
  });
});
