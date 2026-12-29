// 29-dic-2026 (Santiago: «en Patrimonio puse que un activo lo vendo en 2027; si me voy a Año entrante debía mostrarme que
// tengo un saldo a favor de x plata y con ese saldo definir qué hacer ese año: pagar deudas, invertir, etc.»).
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { construirBase, aplicarCambios } from "../../src/components/SimuladorFuturo.jsx";
import { ventasDelAnio, aplicarVentas, resumenUsos } from "../../src/lib/ventaEnAnio.js";
import VentaEnAnio from "../../src/components/VentaEnAnio.jsx";

const Y = new Date().getFullYear() + 1;
const user = {
  trm: 4200,
  inv: [{ id: "cac", n: "Cacadas", tp: "Real Estate", va: 700e6, vc: 300e6, ventaAnio: Y, ventaPrecio: 800e6 }, { id: "pm", n: "Puerto Madero", va: 1e9, ventaAnio: Y + 1 }],
  deudas: [
    { id: "h", n: "Hipoteca Cacadas", mt: 100e6, pg: 3e6, la: "cac" },
    { id: "lc", n: "Crédito local", mt: 437e6, pg: 9e6 },
  ],
  ingresos: [
    { id: "ar", nombre: "Arriendo Cacadas", categoria: "Arriendo", m: 5e6, frecuencia: "mensual", activoId: "cac" },
    { id: "sal", nombre: "Salario", categoria: "Salario", m: 40e6, frecuencia: "mensual" },
  ],
  gastos: { Hogar: [{ id: "adm", c: "Administración Cacadas", m: 1e6, frecuencia: "mensual", activoId: "cac" }] },
};
const base = construirBase(user);
const filas0 = aplicarCambios(base, [], Y);
const total = (fs, k) => fs.filter((f) => f.kind === k).reduce((s, f) => s + f.meses.reduce((a, v) => a + v, 0), 0);

describe("Venta estimada en el Año entrante", () => {
  it("solo trae lo que vendes ese año, con su precio, la deuda conectada y lo disponible", () => {
    const v = ventasDelAnio(user, Y, base);
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ id: "cac", precio: 800e6, pagoDeudas: 100e6, disponible: 700e6, mes: 1 });
    expect(v[0].impuestoGO).toBeCloseTo(500e6 * 0.15, 0);
    expect(v[0].ligados.map((l) => l.nombre).sort()).toEqual(["Administración Cacadas", "Arriendo Cacadas"]);
  });
  it("desde el mes de la venta dejan de contar su renta, sus gastos y la cuota de su deuda", () => {
    const v = ventasDelAnio(user, Y, base);
    const f = aplicarVentas(filas0, v, {});
    expect(total(f, "ing")).toBe(40e6 * 12);
    expect(total(f, "gas")).toBe(0);
    expect(f.find((x) => x.nombre === "Hipoteca Cacadas").meses.every((m) => m === 0)).toBe(true);
    expect(f.find((x) => x.nombre === "Crédito local").meses.every((m) => m > 0)).toBe(true);
  });
  it("con la plata pagas otra deuda e inviertes con renta; se ve lo que queda libre", () => {
    const v = ventasDelAnio(user, Y, base);
    const lc = base.find((b) => b.nombre === "Crédito local").key;
    const cfg = { cac: { usos: [{ id: "u1", tipo: "deuda", ref: lc, monto: 437e6 }, { id: "u2", tipo: "invierte", nombre: "Bodega", monto: 250e6, renta: 4e6, cat: "Arriendo", rentaDesde: 7 }] } };
    const f = aplicarVentas(filas0, v, cfg);
    expect(f.find((x) => x.key === lc).meses.every((m) => m === 0)).toBe(true);
    const bodega = f.find((x) => x.key === "u2");
    expect(bodega.meses.slice(0, 6)).toEqual(Array(6).fill(0));
    expect(bodega.meses.slice(6)).toEqual(Array(6).fill(4e6));
    expect(resumenUsos(v[0], cfg.cac)).toEqual({ usado: 687e6, libre: 13e6 });
  });
  it("un escenario puede decir que no la vende: todo sigue como hoy", () => {
    const v = ventasDelAnio(user, Y, base);
    const f = aplicarVentas(filas0, v, { cac: { noVende: true } });
    expect(total(f, "ing")).toBe(total(filas0, "ing"));
    expect(total(f, "deu")).toBe(total(filas0, "deu"));
  });
  it("Codex #262: si la venta no alcanza para la deuda conectada, la cuota sigue; un abono parcial tampoco la acaba", () => {
    const u2 = { ...user, inv: [{ ...user.inv[0], ventaPrecio: 80e6 }] };
    const b2 = construirBase(u2);
    const v = ventasDelAnio(u2, Y, b2);
    expect(v[0].deudas[0].pagada).toBe(false);
    expect(v[0].disponible).toBe(80e6);
    const f0 = aplicarCambios(b2, [], Y);
    const lc = b2.find((b) => b.nombre === "Crédito local").key;
    const f = aplicarVentas(f0, v, { cac: { usos: [{ id: "a", tipo: "deuda", ref: lc, monto: 50e6, saldo: 437e6 }] } });
    expect(f.find((x) => x.nombre === "Hipoteca Cacadas").meses.every((m) => m > 0)).toBe(true);
    expect(f.find((x) => x.key === lc).meses.every((m) => m > 0)).toBe(true);
  });
  it("Codex #262: el costo fiscal escrito en Patrimonio manda sobre el valor de compra", () => {
    const u3 = { ...user, inv: [{ ...user.inv[0], costoFiscal: 700e6 }] };
    expect(ventasDelAnio(u3, Y, construirBase(u3))[0].impuestoGO).toBeCloseTo(15e6, 0);
  });
  it("la tarjeta muestra lo disponible, la ganancia ocasional estimada y qué hacer con la plata", () => {
    const v = ventasDelAnio(user, Y, base);
    const html = renderToStaticMarkup(React.createElement(VentaEnAnio, { ventas: v, cfg: {}, año: Y, deudas: [], onChange: () => {} }));
    expect(html).toContain("Vendes Cacadas en enero de " + Y);
    expect(html).toContain("Te queda disponible");
    expect(html).toContain("$700.000.000");
    expect(html).toContain("Pagar una deuda");
    expect(html).toContain("Invertir, comprar o construir");
    expect(html).toContain("En este escenario no la vendo");
    expect(html).toContain("valídalo con tu contador");
    const resumen = renderToStaticMarkup(React.createElement(VentaEnAnio, { ventas: v, cfg: { cac: { usos: [{ id: "u", tipo: "invierte", nombre: "Bodega", monto: 350e6 }] } }, año: Y, deudas: [], soloResumen: true }));
    expect(resumen).toContain("Queda libre en tus cuentas");
    expect(resumen).toContain("$350.000.000");
    expect(resumen).not.toContain("Pagar una deuda");
  });
});
