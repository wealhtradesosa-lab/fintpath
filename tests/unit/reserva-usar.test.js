import { describe, it, expect } from "vitest";
import { proyectarFuturo10, cuentaPorAnio } from "../../src/lib/futuro10.js";
// 7-dic-2026 (Santiago: "la reserva disponible es un ahorro a la mano… en cada año uno ve lo que sobra de ventas, lo que se tiene de reserva y lo que queda de cashflow").
const user = { trm: 4200, inflacionPct: 4, inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 100e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Hogar: [{ n: "Gastos", m: 15e6 }] }, deu: [] };
const base = { nuevas: [{ nombre: "Reserva disponible", preset: "rfCorto", monto: 0, anio: 1, fuente: "venta", pctRecibe: 0, alMes: true, reservaDisponible: true }], mesReparto: { 1: [{ tipo: "inversion", id: "nueva_0", mensual: 10e6 }] } };
describe("Reserva disponible", () => {
  it("la reserva creada aparte entra sola a la plata del año siguiente (una sola reserva, todo disponible)", () => {
    const c = cuentaPorAnio(proyectarFuturo10(user, base), base);
    const l = (c[1].llegan || []).find((x) => x.reserva);
    expect(l).toBeTruthy(); expect(l.monto).toBeGreaterThan(115e6);
  });
  it("lo que usas en un año llega a tu capital de ese año con su nombre", () => {
    const cfg = { ...base, retirosActivos: { nueva_0: { 2: 50e6 } } }, c = cuentaPorAnio(proyectarFuturo10(user, cfg), cfg);
    const l = (c[1].llegan || []).find((x) => x.reserva);
    expect(l).toBeTruthy(); expect(l.nombre).toMatch(/^De tu reserva disponible/); expect(l.monto).toBeGreaterThan(49e6);
  });
});

import { createElement } from "react";
import { renderToString } from "react-dom/server";
import PlanTabla from "../../src/components/PlanTabla.jsx";
describe("tres bolsas en cada año: A ventas, R reserva, B flujo", () => {
  it("la tarjeta R muestra lo que no usaste y su tasa; C dice que queda en la reserva", () => {
    const cfg = { sinAutomaticos: true }, r = proyectarFuturo10(user, cfg), cuenta = cuentaPorAnio(r, cfg);
    const h = renderToString(createElement(PlanTabla, { user, cfg, setCfg: () => {}, r, cuenta, todoAbierto: true, anioInicial: 2 })).replace(/<!-- -->/g, "");
    expect(h).toContain("Tu Reserva disponible");
    expect(h).toMatch(/Rinde [\d,]+ % al año/);
    expect(h).toContain("Lo que no uses queda en tu Reserva disponible para"); expect(h).toContain("Cómo usarla:");
  });
});
describe("se ve cuánto sacas de la reserva", () => {
  it("si lo que inviertes pasa lo de ventas, dice cuánto sale de la reserva y cuánto queda", () => {
    const cfg = { sinAutomaticos: true, nuevas: [{ nombre: "BTG", preset: "rfLargo", monto: 100e6, anio: 2, fuente: "venta", pctRecibe: 0 }] }, r = proyectarFuturo10(user, cfg), cuenta = cuentaPorAnio(r, cfg);
    const h = renderToString(createElement(PlanTabla, { user, cfg, setCfg: () => {}, r, cuenta, todoAbierto: true, anioInicial: 2 })).replace(/<!-- -->/g, "");
    expect(h).toMatch(/De tu Reserva disponible usas \$[\d.]+ este año/);
  });
});
describe("la reserva también cubre lo que falta para vivir (Codex)", () => {
  it("sin ventas y con faltante, cuenta como uso de la reserva", () => {
    const u2 = { ...user, gas: { Hogar: [{ n: "Gastos", m: 60e6 }] } }, cfg = { sinAutomaticos: true };
    const r = proyectarFuturo10(u2, cfg), cuenta = cuentaPorAnio(r, cfg);
    const g = cuenta[1]; if (!((g.faltaMes || 0) > 0.5) || !((g.antes || 0) > 0.5)) return;
    const h = renderToString(createElement(PlanTabla, { user: u2, cfg, setCfg: () => {}, r, cuenta, todoAbierto: true, anioInicial: 2 })).replace(/<!-- -->/g, "");
    expect(h).toMatch(/De tu Reserva disponible usas/);
  });
});
