// 28-dic-2026: IRS Announcement 2026-11 (IRB 2026-29): desde el 1-jul-2026 el
// millaje de negocio sube de 72,5¢ a 76¢ y el médico/mudanza de 20,5¢ a 23,5¢.
import { describe, it, expect } from "vitest";
import { deduccionMillaje, MILLAJE_POR_AÑO } from "../../src/components/ExpensesModuleUS.jsx";

describe("Millaje de negocio 2026 con cambio a mitad de año", () => {
  const y26 = MILLAJE_POR_AÑO[2026];
  it("tarifas oficiales 2026", () => {
    expect(y26.MILEAGE_BUSINESS).toBe(0.725);
    expect(y26.MILEAGE_BUSINESS_H2).toBe(0.76);
    expect(y26.MILEAGE_MEDICAL_H2).toBe(0.235);
  });
  it("las millas desde el 1-jul van a 76¢", () => {
    expect(deduccionMillaje(10000, 0, y26)).toBeCloseTo(7250, 6);
    expect(deduccionMillaje(10000, 4000, y26)).toBeCloseTo(6000 * 0.725 + 4000 * 0.76, 6);
    expect(deduccionMillaje(10000, 99999, y26)).toBeCloseTo(7600, 6); // no más que el total
  });
  it("un año sin tarifa de segundo semestre usa una sola tarifa", () => {
    const y27 = MILLAJE_POR_AÑO[2027];
    expect(deduccionMillaje(1000, 500, y27)).toBeCloseTo(1000 * y27.MILEAGE_BUSINESS, 6);
  });
});
