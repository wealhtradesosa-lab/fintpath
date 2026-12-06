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

import { createElement } from "react";
import { renderToString } from "react-dom/server";
import PlanTabla from "../../src/components/PlanTabla.jsx";
import { proyectarFuturo10, cuentaPorAnio } from "../../src/lib/futuro10.js";
describe("ganancia ocasional en el año de la venta", () => {
  it("dice cuánto y que se paga al año siguiente", () => {
    const u = { trm: 4200, inflacionPct: 4, inv: [{ id: "pm", n: "Puerto Madero", tp: "Real Estate", va: 9000e6, vc: 4000e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Hogar: [{ n: "Gastos", m: 15e6 }] }, deu: [] };
    const cfg = { decisiones: { pm: { accion: "vende" } } }, r = proyectarFuturo10(u, cfg), cuenta = cuentaPorAnio(r, cfg);
    const imp = { porAnio: {}, porAnioVentas: {}, calibrado: false, detalle: [{ t: 1, ventas: [{ id: "pm", nombre: "Puerto Madero", venta: 9000e6, impuesto: 750e6 }], impuestoVentas: 750e6, titulares: [] }] };
    const h = renderToString(createElement(PlanTabla, { user: u, cfg, setCfg: () => {}, r, cuenta, imp, todoAbierto: true })).replace(/<!-- -->/g, "");
    expect(h).toContain("Ganancia ocasional de estas ventas:");
    expect(h).toMatch(/se paga en \d{4}/);
  });
});

import { impuestosPorAnio } from "../../src/lib/impuestosFuturo.js";
describe("impuesto por ventas escrito por la persona", () => {
  it("manda sobre el sugerido y deja el sugerido a la vista; sin él vuelve al sugerido", () => {
    const u = { trm: 4200, inflacionPct: 4, inv: [{ id: "pm", n: "Puerto Madero", tp: "Real Estate", va: 9000e6, vc: 4000e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Hogar: [{ n: "Gastos", m: 15e6 }] }, deu: [] };
    const cfg = { decisiones: { pm: { accion: "vende" } } }, r = proyectarFuturo10(u, cfg), r0 = proyectarFuturo10(u, {});
    const est = () => ({ detalle: [] });
    const a = impuestosPorAnio(u, r, r0, { estimar: est, cfg });
    const b = impuestosPorAnio(u, r, r0, { estimar: est, cfg: { ...cfg, impuestoVentasAnio: { 2: 350e6 } } });
    expect(a.porAnioVentas[2]).toBeGreaterThan(0);
    expect(b.porAnioVentas[2]).toBe(350e6);
    expect(b.detalle[1].ventasManual).toBe(true); expect(b.detalle[1].pagaVentasCalc).toBe(a.porAnioVentas[2]);
  });
});
