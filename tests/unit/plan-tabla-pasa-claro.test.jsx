// 30-nov-2026 (Santiago: "me dice que del 2026 me sobra cada mes 7 mm y abajo me dice que al año siguiente pasan
// $371.965.853, ¿cómo será posible?"). Lo que pasa al año siguiente se suma a la vista en su propio bloque:
// el capital disponible que no usaste + lo que te queda del mes sin repartir × 12. El renglón del mes ya no dice
// que eso «pasa» (era una cifra al mes).
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import PlanTabla from "../../src/components/PlanTabla.jsx";
import { proyectarFuturo10, cuentaPorAnio } from "../../src/lib/futuro10.js";

const Y = new Date().getFullYear();
const user = { trm: 4200, inflacionPct: 4,
  inv: [{ id: "or", n: "Casa Orlando", tp: "Real Estate", va: 1950e6 }, { id: "ib", n: "Acciones", tp: "ETF", va: 900e6 }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 60e6 }],
  gas: { Hogar: [{ n: "Gastos del hogar", m: 30e6 }] }, deu: [] };
const plano = (h) => h.replace(/<!-- -->/g, "").replace(/&nbsp;/g, " ").replace(/<[^>]+>/g, "|").replace(/&#x27;/g, "'");
const num = (s) => Number(String(s).replace(/[^\d-]/g, ""));
const valorDe = (txt, etiqueta) => { const i = txt.indexOf(etiqueta); expect(i).toBeGreaterThan(-1); const m = /\|+\s*\$([\d.]+)/.exec(txt.slice(i + etiqueta.length)); return num(m[1]); };

describe("Paso 2: con qué pasas al año siguiente, sumado a la vista", () => {
  const cfg = { decisiones: { or: { accion: "vende" } }, mesReparto: { 1: [{ tipo: "inversion", id: "ib", mensual: 10e6 }, { tipo: "gasto", nombre: "Viajes", mensual: 5e6 }] } };
  const r = proyectarFuturo10(user, cfg), cuenta = cuentaPorAnio(r, cfg), g = cuenta[0];
  const txt = plano(renderToString(createElement(PlanTabla, { user, cfg, setCfg: () => {}, r, cuenta, todoAbierto: true })));

  it("hay un bloque «Con qué pasas a» el año siguiente, después del bloque del mes", () => {
    expect(txt).toContain(`Con qué pasas a ${Y + 1}`);
    expect(txt.indexOf(`Lo que te sobra cada mes en ${Y}`)).toBeLessThan(txt.indexOf(`Con qué pasas a ${Y + 1}`));
  });
  it("capital sin usar + lo del mes × 12 = lo que pasa", () => {
    const cap = valorDe(txt, `Capital disponible que no usaste en ${Y}`);
    const mes = valorDe(txt, "× 12 meses");
    const pasa = valorDe(txt, `= Pasa a ${Y + 1} como capital disponible`);
    expect(Math.abs(cap + mes - pasa)).toBeLessThanOrEqual(2);
    expect(Math.abs(pasa - Math.round(g.pasa))).toBeLessThanOrEqual(1);
    expect(txt).toContain("× 12 meses");
  });
  it("el renglón del mes ya no dice que la cifra al mes «pasa» al año siguiente, y da el total del año", () => {
    expect(txt).not.toContain("Te queda sin repartir al mes · pasa a");
    expect(txt).toContain("= Te queda sin repartir al mes");
    expect(txt).toContain("En los 12 meses son");
  });
  it("la columna del capital ya no mezcla lo del mes", () => {
    const iCap = txt.indexOf(`Tu capital disponible de ${Y}`), iForm = txt.indexOf("¿Qué haces con esa plata?");
    expect(iCap).toBeGreaterThan(-1);
    expect(txt.slice(iCap, iForm)).not.toContain("mes a mes");
  });
});

describe("Lo que va a tu fondo de reserva no se anuncia como capital que pasa (Codex, PR 188)", () => {
  it("con lo del mes a la reserva, la nota lo dice y no promete que pasa", () => {
    const cfg = { decisiones: { or: { accion: "vende" } }, mesAReserva: { 1: true } };
    const r = proyectarFuturo10(user, cfg), cuenta = cuentaPorAnio(r, cfg);
    const txt = plano(renderToString(createElement(PlanTabla, { user, cfg, setCfg: () => {}, r, cuenta, todoAbierto: true })));
    expect(txt).toContain("En los 12 meses son");
    expect(txt).toContain("van a tu fondo de reserva");
    expect(txt).not.toMatch(/Eso pasa a \d{4}/);
  });
  it("ya no promete una cifra exacta si inviertes lo por usar (la inversión cambia lo que te sobra)", () => {
    const cfg = { decisiones: { or: { accion: "vende" } } };
    const r = proyectarFuturo10(user, cfg), cuenta = cuentaPorAnio(r, cfg);
    const txt = plano(renderToString(createElement(PlanTabla, { user, cfg, setCfg: () => {}, r, cuenta, todoAbierto: true })));
    expect(txt).toContain("esa parte ya no pasa a");
    expect(txt).not.toMatch(/a \d{4} pasan \$/);
  });
});

// 30-nov-2026 (Santiago: "por un lado veo que me falta el año 2029 24 MM, pero abajo me dice que sobra").
describe("Cuando al mes te falta, el paso 2 lo dice primero y explica de dónde sale", () => {
  const u2 = { ...user, ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 20e6 }], gas: { Hogar: [{ n: "Gastos del hogar", m: 30e6 }] } };
  const cfg = { decisiones: { or: { accion: "vende" } }, nuevas: [{ nombre: "CDT", preset: "rfLargo", monto: 1000e6, anio: 1, fuente: "venta", pctRecibe: 100 }] };
  const r = proyectarFuturo10(u2, cfg), cuenta = cuentaPorAnio(r, cfg), g = cuenta[0];
  const txt = plano(renderToString(createElement(PlanTabla, { user: u2, cfg, setCfg: () => {}, r, cuenta, todoAbierto: true })));
  it("título «Lo que te falta cada mes», cuánto falta y que lo cubre el capital", () => {
    expect(g.faltaMes).toBeGreaterThan(0);
    expect(txt).toContain(`Lo que te falta cada mes en ${Y}`);
    expect(txt).toContain("Lo cubre tu capital disponible de");
    expect(txt).not.toContain(`Lo que te sobra cada mes en ${Y}`);
  });
  it("si de lo apartado sobra, lo dice como «de lo apartado», no como sobra del mes", () => {
    if ((g.mes || 0) > 0.5) { expect(txt).toContain("Te sobra al mes de lo apartado para vivir"); expect(txt).toContain("de lo apartado no usas"); }
    expect(txt).toContain("+ Lo que te sobra de tus ingresos, o − lo que no alcanzan a cubrir");
  });
});

// 30-nov-2026 (Santiago: "es muy confuso ver claramente cómo queda cada año").
describe("«Así queda tu año»: la radiografía del año arriba del paso 2", () => {
  const cfg = { decisiones: { or: { accion: "vende" } }, mesReparto: { 1: [{ tipo: "inversion", id: "ib", mensual: 10e6 }] } };
  const r = proyectarFuturo10(user, cfg), cuenta = cuentaPorAnio(r, cfg), g = cuenta[0];
  const txt = plano(renderToString(createElement(PlanTabla, { user, cfg, setCfg: () => {}, r, cuenta, todoAbierto: true })));
  it("sale antes del capital y dice el mes, lo que pasa y el patrimonio", () => {
    expect(txt).toContain(`Así queda tu ${Y}`);
    expect(txt.indexOf(`Así queda tu ${Y}`)).toBeLessThan(txt.indexOf(`Tu capital disponible de ${Y}`));
    expect(txt).toContain("Tu mes"); expect(txt).toContain(`Patrimonio al terminar ${Y}`);
  });
  it("la suma de la radiografía cierra en lo que pasa al año siguiente", () => {
    const i = txt.indexOf(`Así queda tu ${Y}`), j = txt.indexOf(`Tu capital disponible de ${Y}`), bloque = txt.slice(i, j);
    const pasa = valorDe(bloque, `= Pasa a ${Y + 1}`);
    expect(Math.abs(pasa - Math.round(g.pasa))).toBeLessThanOrEqual(1);
  });
});

// 30-nov-2026 (Santiago: "¿por qué uno no puede editar en el creador de escenarios los gastos…?").
describe("Cambiar el valor de un gasto en el escenario, sin tocar Egresos", () => {
  it("con cfg.gastoHoy el gasto cambia en la tabla y la fila lo dice", () => {
    const base0 = proyectarFuturo10(user, {}), M0 = base0.filas[1].gastosItems.find((x) => x.nombre === "Gastos del hogar");
    const cfg = { gastoHoy: { [M0.key]: 20e6 } }, r = proyectarFuturo10(user, cfg);
    const M1 = r.filas[1].gastosItems.find((x) => x.nombre === "Gastos del hogar");
    expect(M1.anual).toBeCloseTo(240e6, -5);
    expect(user.gas.Hogar[0].m).toBe(30e6); // Egresos no se toca
  });
});

describe("Bajar un gasto desde un año (Santiago: «disminuye arriendo y no me deja»)", () => {
  it("con cfg.gastoCambia el arriendo baja desde ese año; antes sigue igual", () => {
    const u = { ...user, gas: { Hogar: [{ n: "Gastos del hogar", m: 30e6 }, { n: "ARRIENDO", m: 16e6 }] } };
    const key = proyectarFuturo10(u, {}).filas[1].gastosItems.find((x) => x.nombre === "ARRIENDO").key;
    const r0 = proyectarFuturo10(u, {}), r = proyectarFuturo10(u, { gastoCambia: { [key]: { desde: 3, mensual: 10e6 } } });
    const arr = (rr, t) => rr.filas[t].gastosItems.find((x) => x.nombre === "ARRIENDO").anual;
    expect(arr(r, 1)).toBeCloseTo(arr(r0, 1), 0); expect(arr(r, 2)).toBeCloseTo(arr(r0, 2), 0);
    expect(arr(r, 3)).toBeCloseTo(arr(r0, 3) * 10 / 16, 0);
    // el flujo de caja mejora en lo que baja el arriendo
    expect(r.filas[3].cf - r0.filas[3].cf).toBeCloseTo(arr(r0, 3) - arr(r, 3), -3);
    expect(r.filas[2].cf).toBeCloseTo(r0.filas[2].cf, 0);
  });
});
