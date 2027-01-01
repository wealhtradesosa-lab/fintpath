import { describe, it, expect } from "vitest";
import { rentabilidadActivos, tasaDesdeRenta, rentaBrutaAnual, rentaBrutaPct } from "../../src/lib/rentabilidadActivo.js";
const valor = (i) => i.va;
describe("rentabilidadActivos", () => {
  const act = [
    { id: "a", va: 1000, valorizacionPct: 4 },        // renta 100, gastos 20 → 8 % + 4 % = 12 %
    { id: "b", va: 1000 },                             // sin dato
    { id: "c", va: 1000, tasa: 3 },                    // 3 % < inflación
    { id: "d", va: 1000 },                             // gastos 50, sin renta → pierde
  ];
  const r = rentabilidadActivos(act, { valor, rentaAnual: { a: 100 }, gastoAnual: { a: 20, d: 50 }, inflacion: 5 });
  it("ordena y clasifica", () => {
    expect(r.conDato.map((f) => [f.id, f.estado, Math.round(f.pct)])).toEqual([["a", "gana", 12], ["c", "bajo_inflacion", 3], ["d", "pierde", -5]]);
    expect(r.sinDato.map((f) => f.id)).toEqual(["b"]);
    expect(r.nPierden).toBe(1);
    expect(r.nBajoInflacion).toBe(1);
  });
  it("la renta vinculada manda sobre la tasa escrita", () => {
    const x = rentabilidadActivos([{ id: "z", va: 1000, tasa: 50 }], { valor, rentaAnual: { z: 60 }, inflacion: 5 });
    expect(Math.round(x.conDato[0].pct)).toBe(6);
  });
  it("la renta bruta de un activo es una sola regla: lo conectado; sin nada conectado, la tasa de su ficha", () => {
    expect(rentaBrutaAnual({ tasa: 10 }, 1000, 0)).toBe(100);
    expect(rentaBrutaAnual({ tasa: 10 }, 1000, 60)).toBe(60);   // lo conectado manda
    expect(rentaBrutaAnual({}, 1000)).toBe(0);                  // sin dato no se inventa
    expect(rentaBrutaPct({ tasa: 10 }, 1000, 60)).toBe(6);
    // Lo conectado manda aunque hoy sume cero (una renta que empieza en un año futuro): la tasa no se toma como rendimiento de hoy.
    expect(rentaBrutaAnual({ tasa: 10 }, 1000, 0, true)).toBe(0);
    expect(rentaBrutaPct({ tasa: 10 }, 1000, 0, true)).toBe(0);
    const lote = [{ id: "lote", tasa: 24.9, valorizacionPct: 6 }];
    const hoy = rentabilidadActivos(lote, { valor: () => 410_000_000, rentaAnual: { lote: 0 }, gastoAnual: {}, conIngreso: { lote: true }, inflacion: 5 });
    expect(hoy.conDato[0]).toMatchObject({ renta: 0, valorizacion: 24_600_000 });
    expect(rentabilidadActivos(lote, { valor: () => 410_000_000, rentaAnual: {}, gastoAnual: {}, inflacion: 5 }).conDato[0].renta).toBeCloseTo(102_090_000, 3); // sin nada conectado, la tasa de la ficha
    expect(rentaBrutaPct({ tasa: 10 }, 0, 60)).toBe(0);
    // La casa de Orlando: vale US$562.000, renta $20.250.000 al mes en pesos, y quedó guardada con 43.238,4 % por la cuenta vieja.
    const trm = 3502.5, casa = { tasa: 43238.4, moneda: "USD", va: 562_000 };
    const pesos = casa.va * trm;
    expect(rentaBrutaAnual(casa, pesos, 243_000_000)).toBe(243_000_000);      // no $851.000 millones
    expect(rentaBrutaPct(casa, pesos, 243_000_000)).toBeCloseTo(12.35, 1);
  });
});

describe("tasaDesdeRenta: el % de un monto fijo, con el monto y el valor en la misma moneda", () => {
  it("misma moneda: no necesita tasa de cambio", () => {
    expect(tasaDesdeRenta({ rentaMensual: 1_000_000, valor: 120_000_000 })).toBeCloseTo(10, 9);
    expect(tasaDesdeRenta({ rentaMensual: 2_000, rentaMoneda: "USD", valor: 240_000, valorMoneda: "USD" })).toBeCloseTo(10, 9);
  });
  it("valor en dólares y arriendo en pesos: convierte antes de dividir", () => {
    const t = tasaDesdeRenta({ rentaMensual: 20_250_000, rentaMoneda: "COP", valor: 562_000, valorMoneda: "USD", trm: 3502.5 });
    expect(t).toBeCloseTo((243_000_000 / (562_000 * 3502.5)) * 100, 9);
    expect(t).toBeLessThan(13);                                    // no 43.238 %
    expect((20_250_000 * 12 / 562_000) * 100).toBeCloseTo(43238.4, 1); // la cuenta vieja, para que no vuelva
  });
  it("valor en pesos y renta en dólares", () => {
    expect(tasaDesdeRenta({ rentaMensual: 1_000, rentaMoneda: "USD", valor: 480_000_000, valorMoneda: "COP", trm: 4000 })).toBeCloseTo(10, 9);
  });
  it("monedas distintas sin una tasa de cambio real: no se inventa", () => {
    expect(tasaDesdeRenta({ rentaMensual: 20_250_000, valor: 562_000, valorMoneda: "USD" })).toBe(null);
    expect(tasaDesdeRenta({ rentaMensual: 20_250_000, valor: 562_000, valorMoneda: "USD", trm: 0 })).toBe(null);
  });
  it("sin monto o sin valor no hay %", () => {
    expect(tasaDesdeRenta({ rentaMensual: 0, valor: 100 })).toBe(null);
    expect(tasaDesdeRenta({ rentaMensual: 100, valor: "" })).toBe(null);
    expect(tasaDesdeRenta()).toBe(null);
  });
});
