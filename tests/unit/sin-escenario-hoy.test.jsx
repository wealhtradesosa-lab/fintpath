import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import EscenariosCreados from "../../src/components/infografia/EscenariosCreados";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";
// 7-dic-2026 (Santiago: "quitemos el escenario de si me quedo como estoy; que no se cree").
const u = { trm: 4200, inflacionPct: 4, inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 100e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Hogar: [{ n: "Gastos", m: 15e6 }] }, deu: [] };
describe("Escenarios creados sin «Si me quedo como estoy»", () => {
  it("lista solo los escenarios guardados", () => {
    const h = renderToString(createElement(EscenariosCreados, { planes: [{ id: "a", nombre: "Vendo y compro BTG", r: proyectarFuturo10(u, {}) }], inflacionPct: 4 })).replace(/<!-- -->/g, "");
    expect(h).toContain("Vendo y compro BTG"); expect(h).not.toContain("Si me quedo como estoy");
  });
  it("sin escenarios no se rompe", () => { expect(() => renderToString(createElement(EscenariosCreados, { planes: [], inflacionPct: 4 }))).not.toThrow(); });
});
