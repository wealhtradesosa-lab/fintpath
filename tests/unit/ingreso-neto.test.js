import { describe, it, expect } from "vitest";
import { tasaParaNeto, aplicarModoMonto, cambiarModoGuardado, netoEscrito } from "../../src/lib/ingresoNeto.js";

describe("ingreso escrito como lo que me llega", () => {
  it("salario: busca la franja de retención del bruto", () => {
    expect(tasaParaNeto({ fiscalCode: "LAB_SALARIO" }, "natural", 30_000_000)).toBe(0.19);
    expect(tasaParaNeto({ fiscalCode: "LAB_SALARIO" }, "natural", 3_000_000)).toBe(0);
  });
  it("arriendo: 3,5 %; tasa propia y «no aplica» mandan", () => {
    expect(tasaParaNeto({ fiscalCode: "NOL_ARRIENDO_INMUEBLE" }, "natural", 1)).toBeCloseTo(0.035);
    expect(tasaParaNeto({ fiscalCode: "NOL_ARRIENDO_INMUEBLE", retencionConfig: { tasaCustom: 0.01 } }, "juridica", 1)).toBe(0.01);
    expect(tasaParaNeto({ fiscalCode: "NOL_ARRIENDO_INMUEBLE", retencionConfig: { aplica: false } }, "natural", 1)).toBe(0);
  });
  it("guarda el bruto y recupera lo escrito", () => {
    const it0 = aplicarModoMonto({ id: "a", fiscalCode: "NOL_ARRIENDO_INMUEBLE", mensual: 9_650_000 }, "neto", "natural");
    expect(it0.mensual).toBe(10_000_000);
    expect(it0.montoEs).toBe("neto");
    expect(netoEscrito(it0)).toBe(9_650_000);
  });
  it("la revisión cambia el modo sin cambiar lo escrito, y vuelve", () => {
    const base = { id: "a", fiscalCode: "NOL_ARRIENDO_INMUEBLE", mensual: 9_650_000 };
    const neto = cambiarModoGuardado(base, "neto", "natural");
    expect(neto.mensual).toBe(10_000_000);
    const otraVez = cambiarModoGuardado(neto, "bruto", "natural");
    expect(otraVez.mensual).toBe(9_650_000);
    expect(otraVez.montoEs).toBeUndefined();
  });
  it("lo que nace de Patrimonio no se toca", () => {
    const x = { id: "p", desdePatrimonio: true, mensual: 100 };
    expect(cambiarModoGuardado(x, "neto")).toBe(x);
  });
});

import { desgloseSalario, brutoDeNeto } from "../../src/lib/ingresoNeto.js";
describe("salario escrito como lo que te consignan", () => {
  it("el desprendible cuadra: bruto − salud − pensión − retención = neto", () => {
    const d = desgloseSalario({ neto: 13_300_000 });
    expect(d.neto).toBeCloseTo(13_300_000, -2);
    expect(d.bruto - d.salud - d.pension - d.retencion).toBeCloseTo(13_300_000, -2);
    expect(d.bruto).toBeGreaterThan(16_000_000);
  });
  it("se guarda lo que te llega + la retención; el impuesto ve el salario completo", () => {
    const it0 = aplicarModoMonto({ id: "s", fiscalCode: "LAB_SALARIO", categoria: "Salario", mensual: 13_300_000 }, "neto");
    const d = desgloseSalario({ neto: 13_300_000 });
    expect(it0.mensual).toBe(Math.round(13_300_000 + d.retencion));
    expect(netoEscrito(it0)).toBe(13_300_000);
    expect(brutoDeNeto(it0)).toBeCloseTo(d.bruto, -1);
    expect(it0.aportes.salud).toBe(Math.round(d.salud));
  });
  it("si no le retienen, solo salen salud y pensión", () => {
    const d = desgloseSalario({ neto: 10_000_000, retiene: false });
    expect(d.retencion).toBe(0);
    expect(d.bruto - d.salud - d.pension).toBeCloseTo(10_000_000, -2);
  });
});
