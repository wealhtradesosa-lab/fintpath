import { describe, it, expect } from "vitest";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";

// 29-nov-2026 (Santiago, en «Escenarios creados», viendo el gráfico del mes de 2026: "pero si en 2026 no hay BTG, ¿por qué lo pone en el gráfico?").
describe("lo que entra en el año 1 no incluye inversiones creadas para años siguientes", () => {
  const user = { inflacionPct: 4, trm: 4200, inv: [{ id: "ca", n: "Lote", tp: "Lote", va: 6000e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 30e6 }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] }, deu: [] };
  it("BTG creado en 2027 no aparece en la lista de 2026, y la lista suma lo mismo que la proyección", () => {
    const r = proyectarFuturo10(user, { sinAutomaticos: true, decisiones: { ca: { accion: "termina", desde: 2 } }, nuevas: [{ nombre: "BTG", preset: "custom", monto: 5000e6, anio: 2, fuente: "venta", pctRecibe: 100, rendimientoNomPct: 11 }] });
    expect(r.desglose.entra.some((x) => /BTG/.test(x.nombre))).toBe(false);
    expect(r.desglose.entra.reduce((s, x) => s + x.mensual, 0)).toBeCloseTo(r.filas[1].ingresos / 12, -2);
    expect(r.filas[2].porActivo.find((x) => x.id === "nueva_0").renta).toBeGreaterThan(0); // en 2027 sí paga
  });
  it("una creada en 2026 aparece con lo que paga en 2026", () => {
    const r = proyectarFuturo10(user, { sinAutomaticos: true, decisiones: { ca: { accion: "vende" } }, nuevas: [{ nombre: "BTG", preset: "custom", monto: 5000e6, anio: 1, fuente: "venta", pctRecibe: 100, rendimientoNomPct: 11 }] });
    const x = r.desglose.entra.find((q) => /BTG/.test(q.nombre));
    expect(x.mensual).toBeCloseTo(r.filas[1].porActivo.find((q) => q.id === "nueva_0").renta / 12, 0);
    expect(r.desglose.entra.reduce((s, q) => s + q.mensual, 0)).toBeCloseTo(r.filas[1].ingresos / 12, -2);
  });
});
