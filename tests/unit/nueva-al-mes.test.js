import { describe, it, expect } from "vitest";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";

// 6-dic-2026: una inversión nueva que se alimenta cada mes con lo que te sobra.
const u = { trm: 4200, inflacionPct: 4, inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 300e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Hogar: [{ n: "G", m: 15e6 }] } };
const valorDe = (f, id) => ((f.porActivo || []).find((x) => x.id === id) || {}).valor || 0;

describe("Inversión nueva que se alimenta con lo que sobra al mes", () => {
  it("nace sin plata y crece con el reparto mensual", () => {
    const cfg = { nuevas: [{ nombre: "Ahorro mensual", preset: "custom", monto: 0, anio: 1, fuente: "venta", pctRecibe: 0, rendimientoNomPct: 8, alMes: true }], mesReparto: { 1: [{ tipo: "inversion", id: "nueva_0", mensual: 5e6 }] } };
    const r = proyectarFuturo10(u, cfg);
    expect(valorDe(r.filas[1], "nueva_0")).toBeGreaterThan(59e6);
    expect(valorDe(r.filas[1], "nueva_0")).toBeLessThan(70e6);
  });
  it("de un año siguiente aparece ese año", () => {
    const cfg = { nuevas: [{ nombre: "Ahorro 2", preset: "custom", monto: 0, anio: 2, fuente: "venta", pctRecibe: 0, rendimientoNomPct: 8, alMes: true }], mesReparto: { 2: [{ tipo: "inversion", id: "nueva_0", mensual: 5e6 }] } };
    const r = proyectarFuturo10(u, cfg);
    expect(valorDe(r.filas[1], "nueva_0")).toBe(0);
    expect(valorDe(r.filas[2], "nueva_0")).toBeGreaterThan(59e6);
  });
});
