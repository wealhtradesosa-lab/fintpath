// Revisión de normas 14-dic-2026: el IRS subió el millaje a mitad de 2026.
// 1-ene a 30-jun: 72,5 ¢ (IR-2025-128). 1-jul a 31-dic: 76 ¢ (IRB 2026-29).
// https://www.irs.gov/tax-professionals/standard-mileage-rates
import { describe, it, expect } from "vitest";
import { deduccionMillaje } from "../../src/components/ExpensesModuleUS.jsx";

describe("millaje de negocio EE. UU. por año", () => {
  it("2026: millas del 2.º semestre a 76 ¢, el resto a 72,5 ¢", () => {
    const r = deduccionMillaje(10000, 4000, 2026);
    expect(r.millasH1).toBe(6000);
    expect(r.millasH2).toBe(4000);
    expect(r.total).toBeCloseTo(6000 * 0.725 + 4000 * 0.76, 6); // 4.350 + 3.040 = 7.390
  });
  it("2026 sin dato del semestre (vacío): mitad y mitad", () => {
    expect(deduccionMillaje(10000, null, 2026).total).toBeCloseTo(5000 * 0.725 + 5000 * 0.76, 6); // 7.425
    expect(deduccionMillaje(10000, undefined, 2026).total).toBeCloseTo(7425, 6);
    expect(deduccionMillaje(10000, "", 2026).total).toBeCloseTo(7425, 6);
  });
  it("2026 con 0 millas en el 2.º semestre: todo a 72,5 ¢", () => {
    expect(deduccionMillaje(10000, 0, 2026).total).toBeCloseTo(7250, 6);
  });
  it("2026: las millas del 2.º semestre no pasan del total", () => {
    expect(deduccionMillaje(1000, 5000, 2026).total).toBeCloseTo(1000 * 0.76, 6);
  });
  it("2027: mientras el IRS no publique, usa la última tarifa vigente (76 ¢)", () => {
    expect(deduccionMillaje(10000, null, 2027).total).toBeCloseTo(7600, 6);
  });
});
