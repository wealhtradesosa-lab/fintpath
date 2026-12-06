import { describe, it, expect } from "vitest";
import { repararMonedaRentasTasa } from "../../src/lib/monedaRentas.js";

// 6-dic-2026: dividendo de un portafolio en dólares (US$40.000 al 22 %) guardado como pesos.
const ibkr = { id: "a1", n: "PORTAFOLIO IBKR", moneda: "USD", va: 40000 };
const div = { id: "i1", nombre: "Dividendos — PORTAFOLIO IBKR", activoId: "a1", desdePatrimonio: true, moneda: "COP", mensual: 733, capital: 40000, tasa: 22 };

describe("repararMonedaRentasTasa", () => {
  it("una renta por tasa toma la moneda de su activo", () => {
    const [r] = repararMonedaRentasTasa([div], [ibkr]);
    expect(r.moneda).toBe("USD");
    expect(r.mensual).toBe(733);
  });
  it("no toca rentas fijas (la moneda la eligió el usuario)", () => {
    const fija = { ...div, capital: undefined, tasa: undefined };
    const lst = [fija];
    expect(repararMonedaRentasTasa(lst, [ibkr])).toBe(lst);
  });
  it("no toca si el capital no es el valor del activo", () => {
    const otra = { ...div, capital: 150000000 };
    expect(repararMonedaRentasTasa([otra], [ibkr])[0].moneda).toBe("COP");
  });
  it("no toca ingresos que no vienen de Patrimonio ni los que ya coinciden", () => {
    const manual = { ...div, desdePatrimonio: false };
    const ok = { ...div, moneda: "USD" };
    const lst = [manual, ok];
    expect(repararMonedaRentasTasa(lst, [ibkr])).toBe(lst);
  });
  it("activo en pesos con renta marcada en dólares vuelve a pesos", () => {
    const cdt = { id: "a2", moneda: "COP", va: 100000000 };
    const r = { id: "i2", activoId: "a2", desdePatrimonio: true, moneda: "USD", mensual: 1000000, capital: 100000000, tasa: 12 };
    expect(repararMonedaRentasTasa([r], [cdt])[0].moneda).toBe("COP");
  });
});
