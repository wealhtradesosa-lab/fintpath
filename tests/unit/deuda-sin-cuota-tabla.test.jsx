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
    expect(h).toContain("2 · Crea lo nuevo");
  });
});

describe("Proyectar lo nuevo (paso 2)", () => {
  const html2 = (user, cfg) => { const r = proyectarFuturo10(user, cfg), cuenta = cuentaPorAnio(r, cfg); return { r, h: renderToString(createElement(PlanTabla, { user, cfg, setCfg: () => {}, r, cuenta, todoAbierto: true })).replace(/<!-- -->/g, "") }; };
  it("lo creado en el escenario es un renglón de la tabla, marcado y con Cambiar / Eliminar", () => {
    const cfg = { futuros: { ingresos: [{ nombre: "Pensión Ana", mensual: 24e6, desde: 3 }], activos: [], gastos: [{ nombre: "Universidad de Emilio", anual: 120e6, desde: 3, anios: 4 }] } };
    const { r, h } = html2({ ...base, deu: [] }, cfg);
    const i = filasDelPlan(r).ing.find((x) => x.nombre === "Pensión Ana");
    expect(i.id).toBe("fut_0");
    expect(i.v[1]).toBe(0); expect(i.v[2]).toBeGreaterThan(20e6);
    expect(h).toContain("Nuevo en este escenario");
    expect(h).toContain("+ Un ingreso nuevo"); expect(h).toContain("+ Un gasto nuevo"); expect(h).toContain("+ Comprar o invertir en algo nuevo");
    expect(h).not.toContain("¿Viene algo nuevo en estos años?");
  });
  it("un ingreso nuevo puede salir de una inversión y lo dice en su renglón", () => {
    const cfg = { futuros: { ingresos: [{ nombre: "Arriendo local", mensual: 5e6, desde: 3, activoId: "lo" }], activos: [], gastos: [] } };
    const { h } = html2({ ...base, deu: [] }, cfg);
    expect(h).toContain("sale de Local Macarena");
  });
});

describe("Pesos de hoy o precios de cada año", () => {
  const cfg = { futuros: { ingresos: [{ nombre: "Pensión Ana", mensual: 24e6, desde: 6 }], activos: [], gastos: [] } };
  const pinta = (enHoyInicial) => { const user = { ...base, deu: [] }, r = proyectarFuturo10(user, cfg), cuenta = cuentaPorAnio(r, cfg); return renderToString(createElement(PlanTabla, { user, cfg, setCfg: () => {}, r, cuenta, todoAbierto: true, enHoyInicial })).replace(/<!-- -->/g, ""); };
  it("con los precios de cada año la pensión se ve más alta; en pesos de hoy, cerca de lo que escribiste", () => {
    const r = proyectarFuturo10({ ...base, deu: [] }, cfg), i = filasDelPlan(r).ing.find((x) => x.nombre === "Pensión Ana"), M = filasDelPlan(r);
    expect(i.v[5]).toBeGreaterThan(24e6 * 1.1);
    expect(Math.abs(i.v[5] / M.defl[5] - 24e6) / 24e6).toBeLessThan(0.06);
    expect(pinta(false)).toContain("Estás viendo la plata que de verdad te llega cada año");
    expect(pinta(true)).toContain("Estás viendo todo en pesos de hoy");
    expect(pinta(true)).toContain("$24.000.000 al mes en pesos de hoy");
  });
});

describe("Ingreso que sale de una inversión", () => {
  it("va en el renglón del activo (rentasAnio), no como ingreso aparte", () => {
    const r = proyectarFuturo10({ ...base, deu: [] }, { rentasAnio: { lo: { 3: 5e6 } } }), M = filasDelPlan(r);
    const a = M.act.find((x) => x.id === "lo");
    expect(a.v[1]).toBe(0); expect(a.v[2]).toBeGreaterThan(5e6 * 0.99);
    expect(M.ing.some((x) => /local/i.test(x.nombre))).toBe(false);
  });
  it("el que ya estaba como ingreso aparte ofrece pasarlo al renglón del activo", () => {
    const cfg = { futuros: { ingresos: [{ nombre: "renta local", mensual: 8.5e6, desde: 1, activoId: "lo" }], activos: [], gastos: [] } };
    const user = { ...base, deu: [] }, r = proyectarFuturo10(user, cfg), cuenta = cuentaPorAnio(r, cfg);
    const h = renderToString(createElement(PlanTabla, { user, cfg, setCfg: () => {}, r, cuenta, todoAbierto: true })).replace(/<!-- -->/g, "");
    expect(h).toContain("Pasarlo al renglón de Local Macarena");
  });
});
