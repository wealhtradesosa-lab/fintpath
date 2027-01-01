// 29-dic-2026 — Nómina de un empleado (lib/nomina.js): salario básico + aportes del
// empleador, primas en junio y diciembre y la liquidación que escribe el usuario.
import { describe, it, expect } from "vitest";
import { costoNomina, smmlvDe, auxilioTransporteDe, topeExoneracionSMMLV } from "../../src/lib/nomina.js";
import { montoDelMes, totalAnualItem, getFrecuencia } from "../../src/lib/flowHelpers.js";
import { normasPendientes } from "../../src/lib/vigenciaNormas.js";

describe("Salario mínimo y auxilio de transporte", () => {
  it("2026 (Decretos 1469 y 1470 de 2025) y 2027 (decretos del 23-dic-2026)", () => {
    expect(smmlvDe(2026)).toBe(1750905);
    expect(auxilioTransporteDe(2026)).toBe(249095);
    expect(smmlvDe(2027)).toBe(1927746);
    expect(auxilioTransporteDe(2027)).toBe(294254);
  });
  it("exoneración de salud, SENA e ICBF: 10 mínimos hasta 2026, 3 desde 2027 (Ley 2646)", () => {
    expect(topeExoneracionSMMLV(2026)).toBe(10);
    expect(topeExoneracionSMMLV(2027)).toBe(3);
  });
});

describe("costoNomina", () => {
  it("mayordomo con salario mínimo 2027, riesgo III, exonerado", () => {
    const c = costoNomina({ salarioBasico: 1927746, claseRiesgo: 3 }, 2027);
    expect(c.auxilio).toBe(294254);
    expect(c.exonerado).toBe(true);
    const aportes = 1927746 * (0.12 + 0.04 + 0.02436);
    expect(c.mensual).toBeCloseTo(1927746 + 294254 + aportes, 0);
    expect(c.prima).toBeCloseTo((1927746 + 294254) / 2, 0);
    expect(c.montos[0]).toBe(Math.round(c.mensual));
    expect(c.montos[5]).toBe(Math.round(c.mensual + c.prima));
    expect(c.montos[11]).toBe(Math.round(c.mensual + c.prima));
    expect(c.neto).toBeCloseTo(1927746 * 0.92 + 294254, 0);
  });
  it("la liquidación anual que escribe el usuario cae en su mes (diciembre por defecto)", () => {
    const sin = costoNomina({ salarioBasico: 3000000 }, 2027);
    const con = costoNomina({ salarioBasico: 3000000, liquidacionAnual: 4000000 }, 2027);
    expect(con.montos[11] - sin.montos[11]).toBe(4000000);
    expect(con.montos.slice(0, 11)).toEqual(sin.montos.slice(0, 11));
    const feb = costoNomina({ salarioBasico: 3000000, liquidacionAnual: 4000000, mesLiquidacion: 2 }, 2027);
    expect(feb.montos[1] - sin.montos[1]).toBe(4000000);
  });
  it("más de 2 mínimos no lleva auxilio; más de 3 mínimos en 2027 paga salud, SENA e ICBF", () => {
    const c = costoNomina({ salarioBasico: 6000000 }, 2027);
    expect(c.auxilio).toBe(0);
    expect(c.exonerado).toBe(false);
    expect(c.aportes.salud + c.aportes.sena + c.aportes.icbf).toBeCloseTo(6000000 * 0.135, 0);
    // En 2026 el mismo salario (menos de 10 mínimos) sí estaba exonerado.
    expect(costoNomina({ salarioBasico: 6000000 }, 2026).exonerado).toBe(true);
  });
  it("sin la exoneración (persona natural con un solo empleado) paga los tres aportes", () => {
    const c = costoNomina({ salarioBasico: 1927746, exonerado: false }, 2027);
    expect(c.exonerado).toBe(false);
    expect(c.aportes.salud).toBeCloseTo(1927746 * 0.085, 0);
  });
});

describe("El gasto de nómina entra al flujo mes a mes", () => {
  const item = { c: "Mayordomo", cat: "Nómina", frecuencia: "variable", nomina: { salarioBasico: 2000000, liquidacionAnual: 3500000 } };
  it("cada año con su salario mínimo; primas en junio y diciembre; liquidación en diciembre", () => {
    expect(getFrecuencia(item)).toBe("variable");
    const c27 = costoNomina(item.nomina, 2027);
    expect(montoDelMes(item, 2027, 1)).toBe(c27.montos[0]);
    expect(montoDelMes(item, 2027, 6)).toBe(c27.montos[5]);
    expect(montoDelMes(item, 2027, 12)).toBe(c27.montos[11]);
    expect(montoDelMes(item, 2027, 12) - montoDelMes(item, 2027, 11)).toBe(Math.round(c27.mensual + c27.prima + 3500000) - Math.round(c27.mensual));
    // 2026: $2.000.000 es menos de 2 mínimos de 2026 ($3.501.810): lleva el auxilio de 2026.
    expect(costoNomina(item.nomina, 2026).auxilio).toBe(249095);
    expect(montoDelMes(item, 2026, 1)).toBe(costoNomina(item.nomina, 2026).montos[0]);
  });
  it("el total anual es la suma de los 12 meses", () => {
    const sum = Array.from({ length: 12 }, (_, i) => montoDelMes(item, new Date().getFullYear(), i + 1)).reduce((a, b) => a + b, 0);
    expect(totalAnualItem(item)).toBe(sum);
  });
});

describe("Guardia del salario mínimo", () => {
  it("con el mínimo 2027 cargado no avisa en diciembre de 2026; en 2028 sin el de 2028 es alta", () => {
    expect(normasPendientes(new Date("2026-12-29T12:00:00")).map((p) => p.id)).not.toContain("smmlv");
    expect(normasPendientes(new Date("2027-12-28T12:00:00")).find((p) => p.id === "smmlv")?.gravedad).toBe("media");
    expect(normasPendientes(new Date("2028-01-05T12:00:00")).find((p) => p.id === "smmlv")?.gravedad).toBe("alta");
  });
});

describe("Fondo de Solidaridad en el neto (Codex #257)", () => {
  it("usa la tabla graduada: 1 % desde 4 mínimos, 2 % por encima de 20", () => {
    expect(costoNomina({ salarioBasico: 5 * 1750905 }, 2026).fsp).toBe(0.01);
    expect(costoNomina({ salarioBasico: 21 * 1750905 }, 2026).fsp).toBe(0.02);
    expect(costoNomina({ salarioBasico: 16 * 1750905 }, 2026).fsp).toBe(0.012);
  });
});

describe("Auxilio de transporte: automático, sí o no", () => {
  it("automático hasta 2 mínimos; «no» lo quita; «sí» lo pone aunque gane más", () => {
    expect(costoNomina({ salarioBasico: 1927746 }, 2027).auxilio).toBe(294254);
    expect(costoNomina({ salarioBasico: 1927746, auxilio: "no" }, 2027).auxilio).toBe(0);
    expect(costoNomina({ salarioBasico: 5000000 }, 2027).auxilio).toBe(0);
    expect(costoNomina({ salarioBasico: 5000000, auxilio: "si" }, 2027).auxilio).toBe(294254);
  });
  it("sin auxilio, la prima se calcula solo sobre el salario", () => {
    expect(costoNomina({ salarioBasico: 1927746, auxilio: "no" }, 2027).prima).toBeCloseTo(1927746 / 2, 0);
  });
});
