// 29-dic-2026 (Santiago: «en Patrimonio puse que un activo lo vendo en 2027; si me voy a Año entrante debía mostrarme que
// tengo un saldo a favor de x plata y con ese saldo definir qué hacer ese año: pagar deudas, invertir, etc.»).
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { construirBase, aplicarCambios } from "../../src/components/SimuladorFuturo.jsx";
import { ventasDelAnio, activosDelAnio, aplicarVentas, resumenUsos } from "../../src/lib/ventaEnAnio.js";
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
  it("la hipoteca conectada con el campo viejo (link) también se paga y deja de salir ese mes", () => {
    const u4 = { ...user, inv: [{ ...user.inv[0], ventaMes: 5 }], deudas: [{ id: "h", n: "Mortgage Orlando", mt: 100e6, pg: 3e6, link: "cac" }] };
    const b4 = construirBase(u4);
    const v = ventasDelAnio(u4, Y, b4);
    expect(v[0].deudas.map((d) => d.nombre)).toEqual(["Mortgage Orlando"]);
    const f = aplicarVentas(aplicarCambios(b4, [], Y), v, {});
    const m = f.find((x) => x.nombre === "Mortgage Orlando").meses;
    expect(m.slice(0, 4).every((x) => x > 0)).toBe(true);
    expect(m.slice(4).every((x) => x === 0)).toBe(true);
  });
  it("un solo pago en el año: solo cuenta en su mes", () => {
    const g = construirBase(user).find((b) => b.kind === "gas");
    const f = aplicarCambios(base, [{ id: "c1", tipo: "unPago", ref: g.key, mes: 12, monto: 3e6 }], Y).find((x) => x.key === g.key);
    expect(f.meses.slice(0, 11)).toEqual(Array(11).fill(0));
    expect(f.meses[11]).toBe(3e6);
  });
  it("todos los activos aparecen: el que no se vende sigue; en el escenario se puede vender otro y apaga lo suyo", () => {
    const todos = activosDelAnio(user, Y, base);
    expect(todos.map((a) => [a.id, a.estado])).toEqual([["cac", "vende"], ["pm", "sigue"]]);
    const u5 = { ...user, deudas: [...user.deudas, { id: "mo", n: "Mortgage Puerto Madero", mt: 50e6, pg: 2e6, la: "pm" }] };
    const b5 = construirBase(u5);
    const cfg = { pm: { vende: true, mes: 3, precio: 900e6 } };
    const v = ventasDelAnio(u5, Y, b5, undefined, cfg);
    const pm = v.find((x) => x.id === "pm");
    expect(pm).toMatchObject({ estado: "vende", origen: "escenario", mes: 3, precio: 900e6, disponible: 850e6 });
    const m = aplicarVentas(aplicarCambios(b5, [], Y), v, cfg).find((x) => x.nombre === "Mortgage Puerto Madero").meses;
    expect(m.slice(0, 2).every((x) => x > 0)).toBe(true);
    expect(m.slice(2).every((x) => x === 0)).toBe(true);
  });
  it("un CDT que vence ese año devuelve su valor y no lleva ganancia ocasional", () => {
    const u6 = { ...user, inv: [{ id: "cdt", n: "CDT", tp: "CDT", va: 200e6, venceAnio: Y, venceMes: 6 }] };
    const [c] = ventasDelAnio(u6, Y, construirBase(u6));
    expect(c).toMatchObject({ estado: "vence", mes: 6, precio: 200e6, impuestoGO: null });
  });
  it("la tarjeta muestra lo disponible, la ganancia ocasional estimada y qué hacer con la plata", () => {
    const v = ventasDelAnio(user, Y, base);
    const html = renderToStaticMarkup(React.createElement(VentaEnAnio, { activos: v, cfg: {}, año: Y, deudas: [], onChange: () => {} }));
    expect(html).toContain("Vendes Cacadas en enero de " + Y);
    expect(html).toContain("Te queda disponible");
    expect(html).toContain("$700.000.000");
    expect(html).toContain("Pagar una deuda");
    expect(html).toContain("Invertir, comprar o construir");
    expect(html).toContain("En este escenario no lo vendo");
    expect(html).toContain("valídalo con tu contador");
    const resumen = renderToStaticMarkup(React.createElement(VentaEnAnio, { activos: v, cfg: { cac: { usos: [{ id: "u", tipo: "invierte", nombre: "Bodega", monto: 350e6 }] } }, año: Y, deudas: [], soloResumen: true }));
    expect(resumen).toContain("Queda libre en tus cuentas");
    expect(resumen).toContain("$350.000.000");
    expect(resumen).not.toContain("Pagar una deuda");
  });
});

import { montoUso, rentaUso } from "../../src/components/VentaEnAnio.jsx";
describe("Qué haces con la plata: valor o porcentaje (Santiago 29-dic: «que separe por miles y permita poner valor o porcentaje»)", () => {
  it("cuánto pones: en pesos (con puntos de miles) o en % de lo disponible", () => {
    expect(montoUso({ monto: "800.000.000" }, 814e6)).toBe(800e6);
    expect(montoUso({ montoModo: "pct", montoPct: "50" }, 814e6)).toBe(407e6);
  });
  it("la renta: valor al mes o % anual sobre lo que pones", () => {
    expect(rentaUso({ renta: "4.000.000" }, 800e6)).toBe(4e6);
    expect(rentaUso({ rentaModo: "pct", rentaPct: "12" }, 800e6)).toBe(8e6);
    expect(rentaUso({ rentaModo: "pct", rentaPct: "10,5" }, 800e6)).toBe(7e6);
  });
});

describe("La plata de todas las ventas del año (Santiago 29-dic: «al venderse queda un saldo, ¿ahí qué pasa?»)", () => {
  it("suma lo disponible, lo usado y lo que queda libre", () => {
    const v = ventasDelAnio(user, Y, base);
    const html = renderToStaticMarkup(React.createElement(VentaEnAnio, { activos: v, cfg: { cac: { usos: [{ id: "u", tipo: "invierte", nombre: "BTG", monto: 500e6 }] } }, año: Y, deudas: [], onChange: () => {} }));
    expect(html).toContain("La plata de tus ventas de " + Y);
    expect(html).toContain("$500.000.000");
    expect(html).toContain("$200.000.000"); // 700 disponible − 500
    expect(html).toContain("Lo libre se queda en tus cuentas");
  });
  it("cada activo puede mostrar adentro su renta, gastos y deuda", () => {
    const html = renderToStaticMarkup(React.createElement(VentaEnAnio, { activos: activosDelAnio(user, Y, base), cfg: {}, año: Y, onChange: () => {}, renderLigados: (a) => React.createElement("div", null, "LIGADOS-" + a.id) }));
    expect(html).toContain("LIGADOS-cac");
  });
});

import { hiloVenta } from "../../src/lib/ventaEnAnio.js";
describe("El hilo de la plata (Santiago 29-dic: «vendí Cacadas en enero… le invierto 437 MM al local en noviembre»)", () => {
  it("cada uso va en su mes; el saldo se lleva mes a mes y lo que hace empieza ese mes", () => {
    const v = ventasDelAnio(user, Y, base);
    const lc = base.find((b) => b.nombre === "Crédito local").key;
    const cfg = { cac: { usos: [{ id: "a", tipo: "deuda", ref: lc, nombre: "Crédito local", monto: 437e6, saldo: 437e6, mes: 11 }, { id: "b", tipo: "invierte", nombre: "BTG", monto: 200e6, renta: 2e6, mes: 3 }] } };
    const h = hiloVenta(v[0], cfg.cac);
    expect(h.map((e) => [e.mes, e.saldo])).toEqual([[1, 700e6], [3, 500e6], [11, 63e6]]);
    const f = aplicarVentas(filas0, v, cfg);
    const cuota = f.find((x) => x.key === lc).meses;
    expect(cuota.slice(0, 10).every((m) => m > 0)).toBe(true);
    expect(cuota.slice(10).every((m) => m === 0)).toBe(true);
    const btg = f.find((x) => x.key === "b").meses;
    expect(btg.slice(0, 3)).toEqual([0, 0, 0]);
    expect(btg[3]).toBe(2e6);
  });
});

describe("Activo apagado del simulador (Santiago 29-dic: «local comercial… solo se le ve el ingreso, no se ve como activo»)", () => {
  it("se muestra si tiene algo conectado; si no, no", () => {
    const u = { ...user, inv: [{ id: "loc", n: "Local comercial", va: 437e6, sim: false }, { id: "x", n: "Otro apagado", va: 1, sim: false }], ingresos: [{ id: "rl", nombre: "Arriendo local", categoria: "Arriendo", m: 4e6, frecuencia: "mensual", activoId: "loc" }] };
    const a = activosDelAnio(u, Y, construirBase(u));
    expect(a.map((x) => [x.id, x.oculto])).toEqual([["loc", true]]);
    expect(a[0].ligados.map((l) => l.nombre)).toEqual(["Arriendo local"]);
  });
});

describe("Inversión nueva con la plata de una venta (Santiago 29-dic: «vendí Orlando y creé BTG… no queda como ingreso nuevo de 2027»)", () => {
  it("se ve como activo nuevo del año, con su renta y desde qué mes", () => {
    const v = ventasDelAnio(user, Y, base);
    const cfg = { cac: { usos: [{ id: "btg", tipo: "invierte", nombre: "BTG", monto: 600e6, renta: 6e6, mes: 3, rentaDesde: 4 }] } };
    const html = renderToStaticMarkup(React.createElement(VentaEnAnio, { activos: activosDelAnio(user, Y, base, undefined, cfg), cfg, año: Y, onChange: () => {} }));
    expect(html).toContain("Nueva en " + Y);
    expect(html).toContain("Renta de BTG · desde abril");
    expect(html).toContain("+$6.000.000");
    const f = aplicarVentas(filas0, v, cfg).find((x) => x.key === "btg");
    expect(f.meses.slice(0, 3)).toEqual([0, 0, 0]);
    expect(f.meses.slice(3).every((m) => m === 6e6)).toBe(true);
  });
  it("«No» en renta no suma ingreso", () => {
    expect(rentaUso({ rentaModo: "no", renta: "5.000.000" }, 1e9)).toBe(0);
    expect(rentaUso({ rentaModo: "valor", renta: "5.000.000" }, 1e9)).toBe(5e6);
  });
});
