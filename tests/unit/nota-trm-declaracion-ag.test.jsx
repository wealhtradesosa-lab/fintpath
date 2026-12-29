// 24-nov-2026 — La nota de TRM de Impuestos (taxcalc/taxdet) usa el año gravable
// fijo de la app (DEFAULT_AG, el del borrador F-210), no el año calendario.
// Con el reloj en marzo del año siguiente a la última UVT cargada, el AG sigue en
// el último con UVT. 29-dic-2026: ya está la UVT 2027, así que se prueba en 2028.
// Datos de prueba inventados.
import { describe, it, expect, vi, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";

const conUSD = { trm: 4100, deu: [{ id: "d1", mt: 1000, moneda: "USD" }] };

describe("nota TRM de la declaración con el reloj en 2028", () => {
  afterEach(() => { vi.useRealTimers(); vi.resetModules(); });
  it("2028-03-15 → sigue AG 2027 / 31-dic-2027 y «pendiente de tasa»", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2028-03-15T12:00:00-05:00"));
    vi.resetModules();
    const A = await import("../../src/App.jsx");
    const { DEFAULT_AG } = await import("../../src/lib/taxCO.js");
    expect(new Date().getFullYear()).toBe(2028);
    expect(DEFAULT_AG).toBe(2027);
    const html = renderToStaticMarkup(React.createElement(A.NotaTrmDeclaracion, { u: conUSD }));
    expect(html).toContain("TRM del 31-dic-2027 (pendiente de tasa)");
    expect(html).not.toContain("31-dic-2028");
    expect(A.notaTrmDeclaracion(conUSD)).toContain("31-dic-2027");
  });
});
