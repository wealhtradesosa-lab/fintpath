import { describe, it, expect } from "vitest";
import { metricasReales, metricasPromedioAño } from "../../src/lib/nivelVista.js";

// 6-dic-2026: el nivel del mes sube y baja con un gasto de una sola vez; el del año es el promedio de los 12 meses.
const u = {
  trm: 4000,
  ingresos: [
    { nombre: "Salario", categoria: "Salario", mensual: 15_000_000, frecuencia: "mensual" },
    { nombre: "Arriendo", categoria: "Arriendo", mensual: 22_000_000, frecuencia: "mensual" },
  ],
  gastos: {
    Vivienda: [{ c: "Mercado", m: 10_000_000, frecuencia: "mensual" }],
    Viajes: [{ c: "Vacaciones", m: 30_000_000, frecuencia: "anual", mesPago: 11 }],
  },
  deudas: [], inv: [],
};

describe("metricasPromedioAño", () => {
  it("diciembre en Abundancia, noviembre más abajo y el año en el medio", () => {
    expect(metricasReales(u, { mes: 12 }).nivel.nivel).toBe(5);
    expect(metricasReales(u, { mes: 11 }).nivel.nivel).toBeLessThan(4);
    const a = metricasPromedioAño(u);
    expect(a.meses).toHaveLength(12);
    expect(Math.round(a.ob)).toBe(12_500_000);
    expect(Math.round(a.ip)).toBe(22_000_000);
    expect(a.nivel.nivel).toBe(4);
  });
  it("sin gastos ni rentas no inventa un nivel", () => {
    expect(metricasPromedioAño({ ingresos: [], gastos: {}, deudas: [], inv: [] }).nivel.nivel).toBeNull();
  });
});
