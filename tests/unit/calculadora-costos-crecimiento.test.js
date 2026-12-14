// 14-dic-2026 — Calculadora de declaración: los costos no crecen en la misma proporción cuando los ingresos
// se disparan. Caso real (Lagoon): F-110 2025 con ingresos $92,9 M y costos $92,5 M (99,6 %); en 2026 recibe
// $1.236 M, casi todo intereses. Con la proporción, la base era $5,5 M y el impuesto $1,9 M.
import { describe, it, expect } from "vitest";
import { estimarDesdeDeclaracion, UMBRAL_CRECIMIENTO_COSTOS } from "../../src/lib/rentaDesdeDeclaracion.js";

const sociedad = (renglones) => ({ id: "lag", name: "inversiones lagoon", type: "juridica", declaraciones: [{ tipo: "F110", anoGravable: 2025, renglones }] });
const lagoon = sociedad({ ingresosBrutos: 92_900_000, costosDeducciones: 92_489_000, rentaLiquidaGravable: 411_000, impuestoCalculado: 144_000, impuestoNeto: 144_000, saldoPagar: 198_000 });

describe("calculadora: costos cuando los ingresos crecen mucho", () => {
  it("Lagoon: con ingresos 13 veces lo declarado, los costos se toman en pesos y el impuesto deja de ser absurdo", () => {
    const lista = [
      { id: "rf", nombre: "FONDO HOY RAPICREDIT", tipo: "capital", monto: 478_800_000 },
      { id: "lh", nombre: "RENTA LAKE HOUSE", tipo: "arriendo", monto: 655_200_000 },
      { id: "dm", nombre: "RENTA DOMO", tipo: "arriendo", monto: 102_000_000 },
    ];
    const e = estimarDesdeDeclaracion(lagoon, { lista2026: lista });
    expect(e.costosModo).toBe("fijos");
    expect(e.costosFijos).toBeGreaterThan(92_000_000);
    expect(e.costosFijos).toBeLessThan(100_000_000);
    // base ≈ 1.236 M − ~97 M de costos; al 35 %: alrededor de 398 M (antes: 1,9 M).
    expect(e.base).toBeGreaterThan(1_130_000_000);
    expect(e.renta).toBeGreaterThan(390_000_000);
    expect(e.renta).toBeLessThan(410_000_000);
  });

  it("los gastos de cada ingreso se restan aparte", () => {
    const sin = estimarDesdeDeclaracion(lagoon, { lista2026: [{ id: "lh", tipo: "arriendo", monto: 655_200_000 }] });
    const con = estimarDesdeDeclaracion(lagoon, { lista2026: [{ id: "lh", tipo: "arriendo", monto: 655_200_000, costos: 100_000_000 }] });
    expect(sin.base - con.base).toBeCloseTo(100_000_000, -3);
  });

  it("si los ingresos se parecen a lo declarado, todo queda como antes (proporción)", () => {
    const estable = sociedad({ ingresosBrutos: 880e6, costosDeducciones: 310e6, rentaLiquidaGravable: 570e6, impuestoCalculado: 199.5e6, impuestoNeto: 199.5e6 });
    const e = estimarDesdeDeclaracion(estable, { lista2026: [{ id: "a", tipo: "otro", monto: 880e6 * (1 + UMBRAL_CRECIMIENTO_COSTOS - 0.05) }] });
    expect(e.costosModo).toBe("proporcion");
    expect(e.base).toBeCloseTo(570e6 * (1 + UMBRAL_CRECIMIENTO_COSTOS - 0.05), -2);
  });

  it("lo que pesa cada ingreso en el impuesto suma coherente en modo de costos fijos", () => {
    const e = estimarDesdeDeclaracion(lagoon, { lista2026: [{ id: "rf", tipo: "capital", monto: 478_800_000 }, { id: "dm", tipo: "arriendo", monto: 102_000_000 }] });
    const rf = e.aportesLista.find((x) => x.id === "rf").impuesto;
    expect(rf).toBeCloseTo(478_800_000 * 0.35, -5); // los costos fijos ya los absorbe el otro ingreso
  });
});
