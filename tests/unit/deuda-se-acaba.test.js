// 30-nov-2026 (Santiago: "el carro de Mani se paga este año y sigue apareciendo la deuda varios años en el creador de
// escenarios"). Una deuda que se acaba este año (marcada pagada, con su cuota hasta un mes antes de diciembre, o porque
// sus cuotas la terminan) deja de cobrar cuota y de salir en la tabla desde el año siguiente, aunque haya otras deudas.
import { describe, it, expect } from "vitest";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";

const base = { trm: 4200, inflacionPct: 4,
  inv: [{ id: "ca", n: "Casa", tp: "Real Estate", va: 2000e6 }, { id: "cu", n: "Cuenta", tp: "Cash", va: 300e6 }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }],
  gas: { Hogar: [{ n: "Gastos", m: 15e6 }] } };
const hipoteca = { id: "hip", n: "Hipoteca", mt: 800e6, pg: 9e6, ts: 11, la: "ca" };
const nombres = (f) => (f.cuotasItems || []).map((x) => x.nombre);
const cuotaDe = (f, nom) => ((f.cuotasItems || []).find((x) => x.nombre === nom) || {}).anual || 0;

describe("Una deuda que se acaba este año no sigue apareciendo los años siguientes", () => {
  it("con su cuota hasta junio (vigencia de Deudas): sale este año 6 meses y desde el año 2 ya no", () => {
    const r = proyectarFuturo10({ ...base, deu: [hipoteca, { id: "car", n: "Carro de Mani", mt: 20e6, pg: 3e6, ts: 14, desdeMes: 1, hastaMes: 6 }] }, {});
    expect(nombres(r.filas[1])).toContain("Carro de Mani");
    expect(cuotaDe(r.filas[1], "Carro de Mani")).toBeCloseTo(18e6, -5); // 6 cuotas de 3 M
    for (let t = 2; t <= 10; t++) expect(nombres(r.filas[t])).not.toContain("Carro de Mani");
    expect(nombres(r.filas[2])).toContain("Hipoteca");
    expect((r.deudas.find((d) => d.id === "car") || {}).finAnio).toBe(1);
  });
  it("marcada pagada en Deudas: tampoco sale después de este año", () => {
    const r = proyectarFuturo10({ ...base, deu: [hipoteca, { id: "car", n: "Carro de Mani", mt: 0, pg: 3e6, ts: 14, pagada: true, pagadaMes: 4, hastaMes: 4 }] }, {});
    for (let t = 2; t <= 10; t++) expect(nombres(r.filas[t])).not.toContain("Carro de Mani");
  });
  it("que se acaba sola con sus cuotas en el año 2: ese año paga solo lo que le queda y desde el 3 no sale", () => {
    // 50 M al 0 %, cuota 3 M → 16,7 meses: se acaba en el año 2 con unos 4,7 meses de cuota.
    const r = proyectarFuturo10({ ...base, deu: [hipoteca, { id: "car", n: "Carro de Mani", mt: 50e6, pg: 3e6, ts: 0 }] }, {});
    expect(cuotaDe(r.filas[1], "Carro de Mani")).toBeCloseTo(36e6, -5);
    const y2 = cuotaDe(r.filas[2], "Carro de Mani");
    expect(y2).toBeGreaterThan(10e6); expect(y2).toBeLessThan(16e6);
    for (let t = 3; t <= 10; t++) expect(nombres(r.filas[t])).not.toContain("Carro de Mani");
    // La hipoteca sigue cobrando su cuota completa.
    expect(cuotaDe(r.filas[3], "Hipoteca")).toBeGreaterThan(100e6);
  });
  it("lo que sale al año baja cuando se acaba el carro (la cuota no se queda en el pozo)", () => {
    const con = proyectarFuturo10({ ...base, deu: [hipoteca, { id: "car", n: "Carro de Mani", mt: 20e6, pg: 3e6, ts: 14, hastaMes: 6 }] }, {});
    const sin = proyectarFuturo10({ ...base, deu: [hipoteca] }, {});
    const cuotas = (r, t) => (r.filas[t].cuotasItems || []).reduce((s, x) => s + x.anual, 0);
    expect(Math.abs(cuotas(con, 3) - cuotas(sin, 3))).toBeLessThan(1e6);
  });
});

import { createElement } from "react";
import { renderToString } from "react-dom/server";
import PlanTabla from "../../src/components/PlanTabla.jsx";
import { cuentaPorAnio } from "../../src/lib/futuro10.js";

describe("En la tabla, la deuda que se acaba sale como terminada los años siguientes", () => {
  it("el bloque de cuotas dice cuántas deudas terminas de pagar en el plan", () => {
    const user = { ...base, deu: [hipoteca, { id: "car", n: "Carro de Mani", mt: 20e6, pg: 3e6, ts: 14, hastaMes: 6 }] };
    const cfg = {}, r = proyectarFuturo10(user, cfg), cuenta = cuentaPorAnio(r, cfg);
    const h = renderToString(createElement(PlanTabla, { user, cfg, setCfg: () => {}, r, cuenta })).replace(/<!-- -->/g, "");
    const Y = new Date().getFullYear();
    expect(Y).toBeGreaterThan(2000);
    expect(h).toContain("2 deudas · 2 las terminas de pagar en el plan");
  });
});

describe("Hallazgos de Codex (PR 189)", () => {
  const sinHip = { ...base };
  it("una cuota anual no se toma como mensual: 24 M al 0 % con 12 M al año se paga en dos años", () => {
    const r = proyectarFuturo10({ ...sinHip, deu: [{ id: "h", n: "Hipoteca", mt: 1200e6, pg: 1e6, ts: 0 }, { id: "a", n: "Anual", mt: 24e6, pg: 12e6, ts: 0, frecuencia: "anual" }] }, {});
    expect(cuotaDe(r.filas[1], "Anual")).toBeCloseTo(12e6, -5);
    expect(cuotaDe(r.filas[2], "Anual")).toBeCloseTo(12e6, -5);
    expect(nombres(r.filas[3])).not.toContain("Anual");
  });
  it("al acabarse una deuda no se borra saldo de las otras: 6 M y 1.200 M al 0 %, 1 M al mes cada una", () => {
    const r = proyectarFuturo10({ ...sinHip, deu: [{ id: "c", n: "Corta", mt: 6e6, pg: 1e6, ts: 0 }, { id: "l", n: "Larga", mt: 1200e6, pg: 1e6, ts: 0 }] }, {});
    expect(r.filas[1].deuda).toBeCloseTo(1188e6, -6);
    expect(r.filas[2].deuda).toBeCloseTo(1176e6, -6);
  });
});

describe("Venta de una propiedad con deuda (Santiago: «a mí no me queda todo ese saldo de Orlando»)", () => {
  const u = { ...base, inv: [...base.inv, { id: "or", n: "Casa Orlando", tp: "Real Estate", va: 2000e6 }], deu: [{ id: "ho", n: "Hipoteca Orlando", mt: 900e6, pg: 8e6, ts: 9 }] };
  const plano = (h) => h.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, "|");
  it("sin conectar: avisa que la deuda no se paga con la venta y ofrece pagarla", () => {
    const cfg = { decisiones: { or: { accion: "termina", desde: 2 } } }, r = proyectarFuturo10(u, cfg), cuenta = cuentaPorAnio(r, cfg);
    const t = plano(renderToString(createElement(PlanTabla, { user: u, cfg, setCfg: () => {}, r, cuenta, anioInicial: 2 })));
    expect(t).toContain("«Hipoteca Orlando»");
    expect(t).toContain("no está conectada a Casa Orlando");
    expect(t).toContain("Pagarla con esta venta");
  });
  it("conectada en el escenario: la venta la paga y dice cuánto vale y cuánto paga de su deuda", () => {
    const cfg = { decisiones: { or: { accion: "termina", desde: 2 } }, deudaDe: { ho: "or" } }, r = proyectarFuturo10(u, cfg), cuenta = cuentaPorAnio(r, cfg);
    const l = r.liberados.find((x) => x.id === "or");
    expect(l.pagoDeuda).toBeGreaterThan(700e6);
    const t = plano(renderToString(createElement(PlanTabla, { user: u, cfg, setCfg: () => {}, r, cuenta, anioInicial: 2 })));
    expect(t).toContain("con la venta pagas");
    expect(t).not.toContain("no está conectada a Casa Orlando");
  });
});

// 30-nov-2026 (Santiago: "si invertí 1.000 MM, ¿por qué dice que me sobran 1.129?").
describe("Un aporte a una inversión que no existe ese año se avisa", () => {
  it("dice que no se hace ni resta, y cómo arreglarlo", () => {
    const u = { ...base, inv: [...base.inv, { id: "or", n: "Casa Orlando", tp: "Real Estate", va: 2000e6 }], deu: [] };
    const cfg = { decisiones: { or: { accion: "termina", desde: 2 } }, reinversiones: [{ activoId: "nueva_9", anio: 2, monto: 500e6, fuente: "venta" }] };
    const r = proyectarFuturo10(u, cfg), cuenta = cuentaPorAnio(r, cfg);
    const t = renderToString(createElement(PlanTabla, { user: u, cfg, setCfg: () => {}, r, cuenta, anioInicial: 2 })).replace(/<!-- -->/g, "");
    expect(t).toContain("esa inversión no existe en");
    expect(t).toContain("no se hace ni resta de tu capital");
  });
});

describe("Codex (PR 190): el aviso solo sale si el motor no hizo el aporte", () => {
  it("un aporte a una inversión que termina ese mismo año sí se hace: no se avisa", () => {
    const u = { ...base, inv: [...base.inv, { id: "or", n: "Casa Orlando", tp: "Real Estate", va: 2000e6 }, { id: "ib", n: "Acciones", tp: "ETF", va: 900e6 }], deu: [] };
    const cfg = { decisiones: { or: { accion: "termina", desde: 2 }, ib: { accion: "termina", desde: 2 } }, reinversiones: [{ activoId: "ib", anio: 2, monto: 500e6, fuente: "venta" }] };
    const r = proyectarFuturo10(u, cfg), cuenta = cuentaPorAnio(r, cfg);
    const t = renderToString(createElement(PlanTabla, { user: u, cfg, setCfg: () => {}, r, cuenta, anioInicial: 2 })).replace(/<!-- -->/g, "");
    expect((cuenta[1].movidas || []).some((m) => m.ref === "r0" && m.monto > 0.5)).toBe(true);
    expect(t).not.toContain("esa inversión no existe en");
  });
});
