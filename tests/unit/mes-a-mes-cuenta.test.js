// 28-dic-2026 (Santiago: «no se entiende qué es lo que sobra»): el detalle de cada
// mes muestra Te llega − Gastos − Cuotas − Declaración = Te sobra. La cuenta debe cerrar.
import { describe, it, expect } from "vitest";
import { cuadro } from "../../src/components/SimuladorFuturo.jsx";

describe("Mes a mes: la cuenta del detalle cierra", () => {
  it("te llega (sin retención) − gastos − cuotas − declaración = te sobra", () => {
    const filas = [
      { kind: "ing", meses: Array(12).fill(200e6) },
      { kind: "gas", meses: Array(12).fill(58e6) },
      { kind: "deu", meses: Array(12).fill(17.7e6) },
    ];
    const m = cuadro(filas, [0], { rete: 12 * 15e6, neto: 0 }, Array(12).fill(0));
    const llega = m.ingresos - m.retencion;
    expect(llega - m.gastos - m.cuotas - m.impuesto).toBeCloseTo(m.queda, 2);
    // Ingreso − Gastos (egresos: gastos + cuotas + renta) = Sobrante
    expect(llega - m.egresos).toBeCloseTo(m.queda, 2);
  });
});
