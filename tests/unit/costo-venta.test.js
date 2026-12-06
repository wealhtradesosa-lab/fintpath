import { describe, it, expect } from "vitest";
import { ventasDelAnio } from "../../src/lib/impuestosFuturo.js";

// 6-dic-2026: el impuesto por vender usa el costo que escribas en el escenario, si no el costo fiscal de Patrimonio, si no el de compra.
const user = { inv: [{ id: "pm", n: "Puerto Madero", tp: "Real Estate", va: 9000e6, vc: 4000e6 }] };
const r = { vendidos: [{ id: "pm", nombre: "Puerto Madero", valor: 9000e6 }] };
describe("costo para el impuesto por vender", () => {
  it("usa el de compra si no hay otro", () => { expect(ventasDelAnio(user, r, 1, {})[0].ganancia).toBe(5000e6); });
  it("usa el costo fiscal de Patrimonio si está", () => { expect(ventasDelAnio({ inv: [{ ...user.inv[0], costoFiscal: 6000e6 }] }, r, 1, {})[0].ganancia).toBe(3000e6); });
  it("usa el que escribiste en el escenario antes que todo", () => {
    const v = ventasDelAnio({ inv: [{ ...user.inv[0], costoFiscal: 6000e6 }] }, r, 1, { costoVenta: { pm: 8000e6 } })[0];
    expect(v.ganancia).toBe(1000e6); expect(v.costoEscrito).toBe(true);
  });
  it("un 0 escrito vale como costo cero (escenario y Patrimonio)", () => {
    expect(ventasDelAnio(user, r, 1, { costoVenta: { pm: 0 } })[0].ganancia).toBe(9000e6);
    expect(ventasDelAnio({ inv: [{ ...user.inv[0], costoFiscal: 0 }] }, r, 1, {})[0].ganancia).toBe(9000e6);
  });
});
