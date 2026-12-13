// 7-dic-2026 — Revisor de normas: el IRS subió el millaje a mitad de 2026
// (Announcement 2026-11, IR-2026-29, desde el 1-jul-2026). La app pide millas
// del año completo: se usa el promedio ponderado por días.
// https://www.irs.gov/tax-professionals/standard-mileage-rates
import { describe, it, expect } from "vitest";
import { MILLAJE_POR_AÑO, tarifaMillajeAnual, textoMillaje, MILLAJE_CARIDAD } from "../../src/lib/jurisdictions/usMileage.js";

describe("Millaje IRS", () => {
  it("2026 tiene dos tramos oficiales", () => {
    const [h1, h2] = MILLAJE_POR_AÑO[2026];
    expect([h1.negocios, h1.medico, h1.hasta]).toEqual([0.725, 0.205, "2026-06-30"]);
    expect([h2.negocios, h2.medico, h2.desde]).toEqual([0.76, 0.235, "2026-07-01"]);
    expect(MILLAJE_CARIDAD).toBe(0.14);
  });
  it("promedio 2026 ponderado por días (181 + 184)", () => {
    expect(tarifaMillajeAnual(2026)).toBeCloseTo((0.725 * 181 + 0.76 * 184) / 365, 6);
    expect(tarifaMillajeAnual(2026, "medico")).toBeCloseTo((0.205 * 181 + 0.235 * 184) / 365, 6);
    // 10.000 millas de negocio: $7.426 (antes la app daba $7.250)
    expect(Math.round(10000 * tarifaMillajeAnual(2026))).toBe(7426);
  });
  it("2027 usa la última tarifa oficial y queda por confirmar", () => {
    expect(tarifaMillajeAnual(2027)).toBe(0.76);
    expect(MILLAJE_POR_AÑO[2027][0].porConfirmar).toBe(true);
    expect(textoMillaje(2027)).toContain("pending");
    expect(textoMillaje(2026)).toContain("Announcement 2026-11");
  });
});
