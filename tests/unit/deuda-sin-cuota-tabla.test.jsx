import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import PlanTabla, { filasDelPlan } from "../../src/components/PlanTabla.jsx";
import { proyectarFuturo10, cuentaPorAnio } from "../../src/lib/futuro10.js";

// 6-dic-2026 (Santiago: "esta deuda contraentrega no está; es cuota cero pero se debe pagar").
const base = { trm: 4200, inflacionPct: 4,
  inv: [{ id: "lo", n: "Local Macarena", tp: "Local Comercial", va: 900e6 }, { id: "cu", n: "Cuenta", tp: "Cash", va: 300e6 }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }],
  gas: { Hogar: [{ n: "Gastos", m: 15e6 }] } };
const local = { id: "sl", n: "SALDO LOCAL MACARENA", mt: 437e6, pg: 0, ts: 0, tipoInteres: "sin_interes" };
const html = (user, cfg) => { const r = proyectarFuturo10(user, cfg), cuenta = cuentaPorAnio(r, cfg); return { r, h: renderToString(createElement(PlanTabla, { user, cfg, setCfg: () => {}, r, cuenta })).replace(/<!-- -->/g, "") }; };

describe("Deuda sin cuota en la tabla de Mi futuro", () => {
  it("aparece en el bloque de deudas aunque no tenga cuota", () => {
    const { r } = html({ ...base, deu: [local] }, {});
    expect(filasDelPlan(r).deu.map((x) => x.nombre)).toContain("SALDO LOCAL MACARENA");
  });
  it("sin año de pago, avisa que no sale de la plata en ningún año", () => {
    const { h } = html({ ...base, deu: [local] }, {});
    expect(h).toContain("no tiene cuota ni año de pago");
  });
  it("con el año marcado en el escenario, ya no avisa", () => {
    const Y = new Date().getFullYear();
    const { h } = html({ ...base, deu: [local] }, { pagarDeudas: { sl: Y + 2 } });
    expect(h).not.toContain("no tiene cuota ni año de pago");
  });
  it("con el año puesto en la página Deudas, tampoco avisa", () => {
    const Y = new Date().getFullYear();
    const { h } = html({ ...base, deu: [{ ...local, pagoUnicoAnio: Y + 2 }] }, {});
    expect(h).not.toContain("no tiene cuota ni año de pago");
  });
});

describe("Lo que viene desde la tabla", () => {
  it("un gasto futuro del escenario sale en el bloque de gastos desde su año", () => {
    const cfg = { futuros: { ingresos: [], activos: [], gastos: [{ nombre: "Universidad de Emilio", anual: 120e6, desde: 3, anios: 4 }] } };
    const { r, h } = html({ ...base, deu: [] }, cfg);
    const g = filasDelPlan(r).gas.find((x) => /Universidad de Emilio/.test(x.nombre));
    expect(g).toBeTruthy();
    expect(g.v[1]).toBe(0);
    expect(g.v[2]).toBeGreaterThan(9e6);
    expect(h).toContain("¿Viene algo nuevo en estos años?");
  });
});
