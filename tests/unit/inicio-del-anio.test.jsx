// 1-ene-2027 (Santiago, armando su 2028 en «Año entrante»: «el año entrante, o sea el 2028, lo sigue tomando como si fuese
// el 2027»; «no me deja decir que un activo pienso venderlo este año, solo me deja venderlos en 2028»).
// Un plan de «Año entrante» empieza como termina el año anterior, según lo que ya está escrito en Mi dinero: lo que
// Patrimonio dice que se vende ANTES del año del plan ya no está (ni su renta, ni sus gastos, ni la deuda que esa venta
// paga), y lo decidido con ese capital en «Resultado» de su año ya pasó (la deuda pagada, la inversión nueva con su renta).
// Y «Año entrante» abre el plan del año que viene, no el que se armó el año pasado para el año que ya empezó.
// Datos inventados.
import { describe, it, expect, vi, afterEach } from "vitest";
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-01-15T12:00:00")); });
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { loDeAntes, idDeInversionNueva } from "../../src/lib/inicioDelAnio.js";
import { paraLeerElAnio } from "../../src/lib/lecturaDelAnio.js";
import { sugerirActivo } from "../../src/lib/sugerenciaActivo.js";
import SimuladorFuturo, { construirBase, aplicarCambios, usuarioFuturo, impuestoAnual } from "../../src/components/SimuladorFuturo.jsx";

afterEach(() => { vi.setSystemTime(new Date("2027-01-15T12:00:00")); });

const M = 1_000_000;
const fx = (moneda) => (moneda === "USD" ? 4000 : 1);
// Una casa que se vende en enero de 2027 por 1.237.000.000 y paga su hipoteca de 437.000.000: quedan 800.000.000. Con ese
// capital: en marzo se paga el crédito del local (300.000.000), en junio se le invierten 100.000.000 al lote y en octubre se
// crea un fondo con 350.000.000 que paga 3.500.000 al mes. Quedan 50.000.000 sin decidir.
const cuenta = (cambio = {}) => ({
  trm: 4000, owners: [{ id: "own_1", name: "Personal", type: "natural" }],
  inv: [
    { id: "casa", n: "Casa de prueba", tp: "Real Estate", va: 1237 * M, vc: 900 * M, ventaAnio: 2027, ventaMes: 1, ventaPrecio: 1237 * M, owner: "own_1" },
    { id: "apto", n: "Apartamento de prueba", tp: "Real Estate", va: 1200 * M, vc: 700 * M, owner: "own_1" },
    { id: "lote", n: "Lote de prueba", tp: "Lote", va: 400 * M, vc: 300 * M, owner: "own_1" },
  ],
  ingresos: [
    { id: "sal", nombre: "Salario", mensual: 15 * M, frecuencia: "mensual", categoria: "Salario", tipo: "fijo", moneda: "COP", owner: "own_1", fiscalCode: "LAB_SALARIO" },
    { id: "arr", nombre: "Arriendo casa", mensual: 9 * M, frecuencia: "mensual", categoria: "Arriendo", tipo: "fijo", moneda: "COP", owner: "own_1", activoId: "casa", fiscalCode: "NOL_ARRIENDO_INMUEBLE" },
    { id: "arr2", nombre: "Arriendo apartamento", mensual: 4 * M, frecuencia: "mensual", categoria: "Arriendo", tipo: "fijo", moneda: "COP", owner: "own_1", activoId: "apto", fiscalCode: "NOL_ARRIENDO_INMUEBLE" },
  ],
  gastos: {
    Hogar: [{ c: "Mercado", m: 6 * M, frecuencia: "mensual", t: "f" }, { c: "Colegio", m: 3 * M, frecuencia: "mensual", t: "f" }],
    "Inmueble arrendado": [{ c: "Administracion casa", m: 900_000, frecuencia: "mensual", t: "f", activoId: "casa" }, { c: "Predial casa", m: 7 * M, frecuencia: "anual", mesPago: 3, t: "f", activoId: "casa" }],
  },
  deudas: [
    { id: "hip", n: "Hipoteca casa", tp: "mortgage", mt: 437 * M, pg: 5 * M, ts: 12, la: "casa", owner: "own_1" },
    { id: "car", n: "Credito carro", tp: "loan", mt: 40 * M, pg: 1.5 * M, ts: 15, owner: "own_1" },
    { id: "loc", n: "Credito local", tp: "loan", mt: 300 * M, pg: 4 * M, ts: 13, owner: "own_1" },
  ],
  usosCapital: {
    2027: [
      { id: "u_1", tipo: "deuda", ref: "id:loc", nombre: "Credito local", monto: 300 * M, saldo: 300 * M, mes: 3 },
      { id: "u_2", tipo: "invierte", nombre: "Fondo de prueba", monto: 350 * M, mes: 10, renta: 3.5 * M, rentaDesde: 10, cat: "Rendimiento" },
      { id: "u_3", tipo: "aporta", nombre: "Lote de prueba", activoId: "lote", monto: 100 * M, mes: 6, renta: 0 },
    ],
  },
  ...cambio,
});
const conActivo = (u, id, cambio) => ({ ...u, inv: u.inv.map((a) => (a.id === id ? { ...a, ...cambio } : a)) });

describe("loDeAntes: con qué empieza un año, según lo escrito en Mi dinero", () => {
  it("sin nada escrito para antes de ese año, no cambia nada", () => {
    const u = cuenta();
    expect(loDeAntes(u, 2027).hay).toBe(false); // la venta es de 2027: para un plan de 2027 es «de ese año», no de antes
    expect(loDeAntes(conActivo(u, "casa", { ventaAnio: 2028 }), 2028).hay).toBe(false); // la venta del mismo año la decide el plan
    expect(loDeAntes(conActivo(u, "casa", { ventaAnio: 2030 }), 2028).hay).toBe(false);
    expect(loDeAntes(conActivo(u, "casa", { ventaAnio: undefined, ventaMes: undefined }), 2028).hay).toBe(false);
    const nada = loDeAntes(null, 2028);
    expect(nada.hay).toBe(false);
    expect(nada.inv).toBeNull();
    expect(nada.seFue({ activoId: "casa" })).toBeNull();
    expect(loDeAntes(u, "no es un año").hay).toBe(false);
  });

  it("lo que vendes antes ya no está: ni el activo, ni lo conectado, ni la deuda que esa venta paga", () => {
    const u = cuenta(), a = loDeAntes(u, 2028, fx);
    expect(a.hay).toBe(true);
    expect([...a.idos]).toEqual(["casa"]);
    expect(a.inv.map((x) => x.id)).toEqual(["apto", "lote", "cap:u_2"]);
    expect(a.seFue(u.ingresos[1])).toMatchObject({ activoId: "casa", activo: "Casa de prueba", tipo: "vende", anio: 2027, mes: 1 });
    expect(a.seFue(u.gastos["Inmueble arrendado"][0])).toMatchObject({ activo: "Casa de prueba" });
    expect(a.seFue(u.ingresos[0])).toBeNull(); // el salario no es de ningún activo
    expect(a.seFue(u.ingresos[2])).toBeNull(); // el apartamento sigue
    expect(a.deudaPagada.get(u.deudas[0])).toMatchObject({ activo: "Casa de prueba", anio: 2027, mes: 1, paga: true });
    expect(a.deudaPagada.has(u.deudas[1])).toBe(false);
  });

  it("lo decidido con ese capital ya pasó: la deuda pagada, lo invertido en el lote y la inversión nueva con su renta", () => {
    const u = cuenta(), a = loDeAntes(u, 2028, fx);
    expect(a.deudaPagada.get(u.deudas[2])).toMatchObject({ conCapital: true, anio: 2027, mes: 3, paga: true });
    expect(a.inv.find((x) => x.id === "lote").va).toBe(500 * M); // 400 de hoy + 100 del capital
    expect(a.inv.find((x) => x.id === idDeInversionNueva("u_2"))).toMatchObject({ n: "Fondo de prueba", va: 350 * M, vc: 350 * M, owner: "own_1" });
    expect(a.rentas).toHaveLength(1);
    expect(a.rentas[0]).toMatchObject({ id: "cap:u_2", nombre: "Fondo de prueba", mensual: 3.5 * M, activoId: "cap:u_2", desdeMes: 1, hastaMes: 12, rentaPasiva: true });
    expect(a.rentas[0]._seVende).toBeUndefined();
    expect(a.notaActivo).toMatchObject({ lote: { tipo: "aporta", anio: 2027, mes: 6, monto: 100 * M }, "cap:u_2": { tipo: "invierte", anio: 2027, mes: 10, monto: 350 * M } });
    expect(a.porUsar).toBe(50 * M);
    expect(a.porUsarDe).toEqual([{ anio: 2027, monto: 50 * M }]);
  });

  it("lo dice en orden de fecha", () => {
    const a = loDeAntes(cuenta(), 2028, fx);
    expect(a.lista.map((e) => [e.tipo, e.nombre, e.anio, e.mes])).toEqual([
      ["vende", "Casa de prueba", 2027, 1], ["paga", "Credito local", 2027, 3], ["aporta", "Lote de prueba", 2027, 6], ["invierte", "Fondo de prueba", 2027, 10],
    ]);
    expect(a.lista[0]).toMatchObject({ activoId: "casa", deudas: ["Hipoteca casa"], deudasSiguen: [] });
    expect(a.lista[3]).toMatchObject({ monto: 350 * M, renta: 3.5 * M });
  });

  it("no cambia ni guarda nada en los datos", () => {
    const u = cuenta(), foto = JSON.stringify(u);
    loDeAntes(u, 2028, fx);
    expect(JSON.stringify(u)).toBe(foto);
  });

  it("un abono que no termina de pagar la deuda: sigue con su cuota y debe menos", () => {
    const u = cuenta();
    u.usosCapital[2027][0] = { ...u.usosCapital[2027][0], monto: 100 * M };
    const a = loDeAntes(u, 2028, fx);
    expect(a.deudaPagada.has(u.deudas[2])).toBe(false);
    expect(a.abonado.get(u.deudas[2])).toBe(100 * M);
    expect(a.lista.find((e) => e.tipo === "abona")).toMatchObject({ nombre: "Credito local", monto: 100 * M, mes: 3 });
    expect(a.porUsar).toBe(250 * M);
  });

  it("una venta que no alcanza para pagar la deuda de su activo: el activo se va y la deuda sigue", () => {
    const u = conActivo(cuenta({ usosCapital: undefined }), "casa", { ventaPrecio: 400 * M });
    const a = loDeAntes(u, 2028, fx);
    expect([...a.idos]).toEqual(["casa"]);
    expect(a.deudaPagada.has(u.deudas[0])).toBe(false);
    expect(a.lista[0]).toMatchObject({ tipo: "vende", deudas: [], deudasSiguen: ["Hipoteca casa"] });
    expect(a.porUsar).toBe(400 * M);
  });

  it("usar una parte del efectivo no apaga sus intereses: queda el resto", () => {
    const u = cuenta({ usosCapital: undefined });
    u.inv = [...u.inv.filter((x) => x.id !== "casa"), { id: "aho", n: "Cuenta de ahorros", tp: "Efectivo", va: 100 * M, ventaAnio: 2027, ventaMes: 5, ventaPrecio: 60 * M }];
    u.ingresos = [...u.ingresos, { id: "int", nombre: "Intereses cuenta", mensual: 300_000, frecuencia: "mensual", activoId: "aho" }];
    const a = loDeAntes(u, 2028, fx);
    expect(a.hay).toBe(true);
    expect(a.idos.has("aho")).toBe(false);
    expect(a.inv.find((x) => x.id === "aho").va).toBe(40 * M);
    expect(a.seFue(u.ingresos.find((i) => i.id === "int"))).toBeNull();
    expect(a.lista[0]).toMatchObject({ tipo: "usa", parte: true, monto: 60 * M, anio: 2027, mes: 5 });
    expect(a.notaActivo.aho).toMatchObject({ tipo: "usa", monto: 60 * M });
    // Usarlo todo sí lo saca, con sus intereses.
    const todo = loDeAntes(conActivo(u, "aho", { ventaPrecio: 100 * M }), 2028, fx);
    expect(todo.idos.has("aho")).toBe(true);
    expect(todo.lista[0]).toMatchObject({ tipo: "usa" });
    expect(todo.lista[0].parte).toBeUndefined();
  });

  it("lo que vence antes (un CDT) tampoco está", () => {
    const u = cuenta({ usosCapital: undefined });
    u.inv = [...u.inv, { id: "cdt", n: "CDT de prueba", tp: "CDT", va: 200 * M, vc: 200 * M, venceAnio: 2027, venceMes: 11 }];
    const a = loDeAntes(u, 2028, fx);
    expect(a.idos.has("cdt")).toBe(true);
    expect(a.lista.map((e) => e.tipo)).toEqual(["vende", "vence"]);
    expect(a.porUsar).toBe(1000 * M); // 800 de la casa + 200 del CDT
  });

  it("invertirle a un activo en dólares le sube el valor en su moneda", () => {
    const u = cuenta();
    u.inv = [...u.inv, { id: "usd", n: "Cuenta en el exterior", tp: "Acciones", va: 100_000, vc: 80_000, moneda: "USD" }];
    u.usosCapital[2027] = [{ id: "u_9", tipo: "aporta", nombre: "Cuenta en el exterior", activoId: "usd", monto: 40 * M, mes: 4, renta: 0 }];
    expect(loDeAntes(u, 2028, fx).inv.find((x) => x.id === "usd").va).toBe(110_000); // 40.000.000 ÷ 4.000
  });

  it("lo que le inviertes a un activo que después vendes (antes de ese año) no deja renta ni valor", () => {
    const u = cuenta();
    u.inv = u.inv.map((x) => (x.id === "lote" ? { ...x, ventaAnio: 2027, ventaMes: 11 } : x));
    u.usosCapital[2027] = [{ id: "u_3", tipo: "aporta", nombre: "Lote de prueba", activoId: "lote", monto: 100 * M, mes: 6, renta: 1 * M, rentaDesde: 7 }];
    const a = loDeAntes(u, 2028, fx);
    expect(a.idos.has("lote")).toBe(true);
    expect(a.inv.some((x) => x.id === "lote")).toBe(false);
    expect(a.rentas).toEqual([]);
    expect(a.lista.find((e) => e.tipo === "aporta")).toMatchObject({ yaNoEsta: true });
  });

  it("un activo apagado del simulador no cuenta como vendido (igual que en el resto de la app)", () => {
    const u = conActivo(cuenta({ usosCapital: undefined }), "casa", { sim: false });
    expect(loDeAntes(u, 2028, fx).hay).toBe(false);
  });

  it("para un plan de dos años adelante también cuenta lo del año que viene; y lo de años que ya pasaron", () => {
    const u = cuenta();
    u.inv = [...u.inv.map((x) => (x.id === "apto" ? { ...x, ventaAnio: 2028, ventaMes: 4 } : x)), { id: "finca", n: "Finca de prueba", tp: "Real Estate", va: 500 * M, vc: 400 * M, ventaAnio: 2026, ventaMes: 9 }];
    const en2028 = loDeAntes(u, 2028, fx), en2029 = loDeAntes(u, 2029, fx);
    expect([...en2028.idos].sort()).toEqual(["casa", "finca"]);
    expect([...en2029.idos].sort()).toEqual(["apto", "casa", "finca"]);
    expect(en2029.lista.map((e) => e.nombre)[0]).toBe("Finca de prueba"); // septiembre de 2026 va primero
    // El capital sin decidir se da año por año: la pantalla solo dice el del año en curso y los siguientes.
    expect(en2029.porUsarDe).toEqual([{ anio: 2026, monto: 500 * M }, { anio: 2027, monto: 50 * M }, { anio: 2028, monto: 1200 * M }]);
    expect(en2029.porUsar).toBe(1750 * M);
  });

  it("lee igual los datos con los nombres de la cuenta (gas, deu) que con los de la pantalla (gastos, deudas)", () => {
    const u = cuenta(), { gastos, deudas, ...resto } = u, deCuenta = { ...resto, gas: gastos, deu: deudas };
    const a = loDeAntes(deCuenta, 2028, fx);
    expect(a.deudaPagada.get(deudas[0])).toMatchObject({ paga: true });
    expect(a.deudaPagada.get(deudas[2])).toMatchObject({ conCapital: true });
    expect(a.porUsar).toBe(50 * M);
  });
});

describe("el escenario decide: lo que ya dijo de un activo gana sobre la venta anterior de Patrimonio", () => {
  it("si el escenario conserva el activo, esa venta no corre: sigue ahí con lo suyo, y lo decidido con su capital tampoco cuenta", () => {
    const u = cuenta(), a = loDeAntes(u, 2028, fx, { conserva: ["casa"] });
    expect(a.hay).toBe(false); // era la única venta de antes: no queda nada que aplicar
    expect(a.inv).toBeNull();
    expect(a.seFue(u.ingresos[1])).toBeNull();
    expect(a.deudaPagada.size).toBe(0);
    expect(a.conservados).toEqual([{ activoId: "casa", nombre: "Casa de prueba", tipo: "vende", anio: 2027, mes: 1 }]);
    expect(a.sinCapital.map((e) => [e.tipo, e.nombre, e.monto])).toEqual([["paga", "Credito local", 300 * M], ["aporta", "Lote de prueba", 100 * M], ["invierte", "Fondo de prueba", 350 * M]]);
  });

  it("con otra venta ese año, lo decidido sigue contando (y se dice si pasa de lo que llega); el activo conservado es el mismo objeto de Patrimonio", () => {
    const u = cuenta();
    u.inv = [...u.inv, { id: "cdt", n: "CDT de prueba", tp: "CDT", va: 200 * M, vc: 200 * M, venceAnio: 2027, venceMes: 2 }];
    const a = loDeAntes(u, 2028, fx, { conserva: ["casa"] });
    expect(a.hay).toBe(true);
    expect([...a.idos]).toEqual(["cdt"]);
    expect(a.inv.find((x) => x.id === "casa")).toBe(u.inv[0]); // con su venta escrita: la pantalla la dice
    expect(a.deudaPagada.has(u.deudas[0])).toBe(false); // la hipoteca sigue: la casa no se vende
    expect(a.deudaPagada.get(u.deudas[2])).toMatchObject({ conCapital: true });
    expect(a.sinCapital).toEqual([]);
    expect(a.porUsarDe).toEqual([]);
    expect(a.faltaDe).toEqual([{ anio: 2027, monto: 550 * M }]); // 200 del CDT − 750 decididos
    expect(a.conservados.map((v) => v.activoId)).toEqual(["casa"]);
  });

  it("no cambia nada si el activo no tiene una venta de antes (la del año del plan la maneja el plan, como siempre)", () => {
    const u = cuenta();
    const normal = loDeAntes(u, 2028, fx), conOtro = loDeAntes(u, 2028, fx, { conserva: ["apto", "cap:u_2", "no-existe"] });
    expect(conOtro.conservados).toEqual([]);
    expect(conOtro.lista).toEqual(normal.lista);
    expect([...conOtro.idos]).toEqual([...normal.idos]);
    const delAnio = conActivo(cuenta({ usosCapital: undefined }), "casa", { ventaAnio: 2028 });
    expect(loDeAntes(delAnio, 2028, fx, { conserva: ["casa"] })).toMatchObject({ hay: false, conservados: [] });
  });

  it("tampoco cambia los datos", () => {
    const u = cuenta(), foto = JSON.stringify(u);
    loDeAntes(u, 2028, fx, { conserva: ["casa"] });
    expect(JSON.stringify(u)).toBe(foto);
  });
});

// ─── La pantalla ────────────────────────────────────────────────────────────
const pinta = (props) => renderToStaticMarkup(React.createElement(SimuladorFuturo, { onUpdate: () => {}, onNavigate: () => {}, pasoInicial: "ajustar", ...props }));
const tramo = (html, desde, hasta) => { const i = html.indexOf(desde); if (i < 0) return ""; const j = hasta ? html.indexOf(hasta, i + desde.length) : -1; return html.slice(i, j < 0 ? undefined : j); };
const barra = (html) => tramo(html, 'data-testid="barra-escenario"', 'aria-label="Pasos"');
const antesDe = (html) => tramo(html, 'data-testid="antes-del-anio"', 'data-testid="seccion-activos"');
const activos = (html) => tramo(html, 'data-testid="seccion-activos"', "Paso 1 de 4 · Tu mes");
const sinEtiquetas = (html) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const conTrabajo = (año, id = "e" + año) => ({ id, nombre: "Mi " + año, año, cambios: [{ id: "c" + año, tipo: "nuevo", kind: "gas", nombre: "Gasto de prueba", monto: 1 * M }], actualizado: "2026-12-20T12:00:00.000Z" });

describe("«Año entrante» abre el plan del año que viene", () => {
  const user = cuenta({ usosCapital: undefined, inv: cuenta().inv.map((a) => ({ ...a, ventaAnio: undefined, ventaMes: undefined, ventaPrecio: undefined })) });

  it("con un plan del año que ya empezó (armado el año pasado) y ninguno del que viene: abre uno nuevo del que viene", () => {
    const html = pinta({ user, escenarios: [conTrabajo(2027)] });
    expect(html).toContain("Ajusta 2028");
    expect(html).toContain("¿Qué tienes en 2028 y qué vendes?");
    expect(html).not.toContain("¿Qué tienes en 2027 y qué vendes?");
    const b = barra(html);
    expect(b).toContain(">Mi 2027 · 2027</button>"); // sigue en la lista, con su año
    expect(b).toContain('aria-selected="true"');
    expect(b).toMatch(/aria-selected="true"[^>]*>Escenario nuevo</);
    expect(b).not.toContain('data-testid="escenario-de-anio-que-ya-llego"');
  });

  it("en el menú «Resultado»: sin plan del año que viene, no abre el del año que ya empezó", () => {
    const html = pinta({ user, escenarios: [conTrabajo(2027)], pasoInicial: "resultado" });
    expect(html).toContain("Proyección 2028");
    expect(html).not.toContain("Proyección 2027");
  });

  it("con planes de los dos años: abre el último del año que viene", () => {
    const html = pinta({ user, escenarios: [conTrabajo(2028, "a"), conTrabajo(2027, "b")] });
    expect(html).toContain("Ajusta 2028");
    expect(barra(html)).toContain("«Mi 2028» está guardado.");
  });

  it("un plan de dos años adelante también vale como «lo que viene»", () => {
    const html = pinta({ user, escenarios: [conTrabajo(2029)] });
    expect(html).toContain("Ajusta 2029");
  });

  it("si quedó trabajo sin guardar en el plan del año que ya empezó, se abre ese (no se pierde) y se avisa", () => {
    const viejo = conTrabajo(2027);
    const borrador = { de: viejo.id, esc: { ...viejo, cambios: [...viejo.cambios, { id: "z", tipo: "nuevo", kind: "gas", nombre: "Otro gasto", monto: 2 * M }] } };
    const html = pinta({ user, escenarios: [viejo], borrador });
    expect(html).toContain("Ajusta 2027");
    const b = barra(html);
    expect(b).toContain("Tienes cambios sin guardar en «Mi 2027».");
    const aviso = sinEtiquetas(tramo(b, 'data-testid="escenario-de-anio-que-ya-llego"', 'role="status"'));
    expect(aviso).toContain("Este escenario es de 2027, que ya es el año en curso. Lo que pasa en 2027 se escribe en Mi dinero y se ve en «Resultado 2027». El año entrante es 2028.");
    expect(aviso).toContain("Ver un escenario de 2028");
  });

  it("el 31 de diciembre el plan de 2027 todavía es «el año entrante»; el 2 de enero de 2028 ya es de un año que pasó", () => {
    vi.setSystemTime(new Date("2026-12-31T15:00:00"));
    const dic = pinta({ user, escenarios: [conTrabajo(2027)] });
    expect(dic).toContain("Ajusta 2027");
    expect(barra(dic)).not.toContain('data-testid="escenario-de-anio-que-ya-llego"');
    vi.setSystemTime(new Date("2028-01-02T15:00:00"));
    const ene = pinta({ user, escenarios: [conTrabajo(2027)] });
    expect(ene).toContain("Ajusta 2029");
    const viejo = conTrabajo(2027);
    const abierto = pinta({ user, escenarios: [viejo], borrador: { de: viejo.id, esc: { ...viejo, descripcion: "con un cambio" } } });
    expect(sinEtiquetas(barra(abierto))).toContain("Este escenario es de 2027, un año que ya pasó. El año entrante es 2029.");
  });
});

describe("el plan empieza como termina el año anterior", () => {
  it("dice qué pasa antes, con lo que se va con cada venta, y lo aplica a la lista de activos", () => {
    const html = pinta({ user: cuenta(), escenarios: [] });
    const a = sinEtiquetas(antesDe(html));
    expect(a).toContain("Antes de 2028");
    expect(a).toContain("según lo que tienes escrito en Mi dinero");
    expect(a).toContain("Vendes Casa de prueba en enero de 2027. En 2028 ya no está; tampoco cuentan su ingreso (Arriendo casa), sus gastos (Administracion casa y Predial casa) ni su deuda (Hipoteca casa).");
    expect(a).toContain("Pagas Credito local con tu capital en marzo de 2027. En 2028 ya no tiene cuota.");
    expect(a).toContain("Le inviertes $100.000.000 a Lote de prueba en junio de 2027.");
    expect(a).toContain("Creas la inversión Fondo de prueba con $350.000.000 en octubre de 2027. En 2028 te paga $3.500.000 al mes.");
    expect(a).toContain("Te quedan $50.000.000 de ese capital sin decidir: todavía no cuentan en 2028.");
    expect(a).toContain("Ir a Patrimonio");
    expect(a).toContain("Ir a Resultado 2027");
    const l = sinEtiquetas(activos(html));
    expect(l).not.toContain("Casa de prueba");
    expect(l).toContain("Apartamento de prueba");
    expect(l).toContain("Vale $500.000.000"); // el lote, con lo que se le invierte (no dice «hoy»: hoy vale 400)
    expect(l).toContain("Incluye $100.000.000 que le inviertes con tu capital en junio de 2027");
    expect(l).toContain("Fondo de prueba");
    expect(l).toContain("La creas con tu capital en octubre de 2027");
    expect(l).toContain("Vale hoy $1.200.000.000"); // el apartamento no cambia: sigue diciendo «hoy»
    expect(barra(html)).toContain("Escenario nuevo: tu 2028 empieza como termina el año anterior.");
  });

  it("dice dónde se escribe una venta de antes (arriba de la lista, donde está el botón de vender)", () => {
    const l = activos(pinta({ user: cuenta(), escenarios: [] }));
    const aviso = tramo(l, 'data-testid="vender-antes"');
    expect(l.indexOf('data-testid="vender-antes"')).toBeLessThan(l.indexOf("Apartamento de prueba"));
    expect(sinEtiquetas(aviso)).toContain("Aquí dices qué vendes en 2028. Lo que vendes antes se escribe en Patrimonio, con su año y su mes: en 2028 ya no aparece.");
  });

  it("sin nada escrito para antes, el paso 1 es el de siempre (más el aviso de dónde se escribe una venta de antes)", () => {
    const u = cuenta({ usosCapital: undefined });
    u.inv = u.inv.map((a) => ({ ...a, ventaAnio: undefined, ventaMes: undefined, ventaPrecio: undefined }));
    const html = pinta({ user: u, escenarios: [] });
    expect(html).not.toContain('data-testid="antes-del-anio"');
    expect(sinEtiquetas(activos(html))).toContain("Casa de prueba");
    expect(sinEtiquetas(activos(html))).toContain("Vale hoy $1.237.000.000");
    expect(html).toContain('data-testid="vender-antes"');
    expect(barra(html)).toContain("Escenario nuevo: tu 2028 igual que hoy.");
  });

  it("las cuentas del plan: sin la renta, los gastos ni la cuota de lo vendido; con la renta de la inversión nueva", () => {
    const html = sinEtiquetas(pinta({ user: cuenta(), escenarios: [], pasoInicial: "resultado" }));
    // 2028: salario 15 + arriendo del apartamento 4 + fondo 3,5 = 22,5 al mes. Gastos 9. Cuota: solo el carro.
    expect(html).toContain("Ingresos del año $270.000.000");
    expect(html).toContain("Gastos del año $108.000.000");
    expect(html).toContain("Cuotas del año $18.000.000");
  });

  it("«Hoy» es el año en curso como lo lee «Resultado»: con lo que vendes este año desde su mes", () => {
    const u = cuenta(), html = sinEtiquetas(pinta({ user: u, escenarios: [], pasoInicial: "resultado" }));
    // 2027: salario 180 + arriendo del apartamento 48 + fondo 3,5 × 3 (oct–dic); el arriendo de la casa no cuenta (se vende en enero).
    expect(html).toContain("vs hoy ($238.500.000)");
    // Cuotas de 2027: carro 18 + local 4 × 2 (ene y feb: se paga en marzo); la hipoteca la paga la venta en enero.
    expect(html).toContain("vs hoy ($26.000.000)");
    // Lo mismo que da la lectura del año en curso.
    const leido = construirBase(paraLeerElAnio(u, 2027));
    const suma = (kind) => leido.filter((b) => b.kind === kind).reduce((t, b) => t + b.porMesReal(2027).reduce((a, v) => a + v, 0), 0);
    expect(suma("ing")).toBe(238.5 * M);
    expect(suma("deu")).toBe(26 * M);
  });

  it("«¿Por qué cambia frente a hoy?» dice lo que se va con un activo que vendes antes", () => {
    const u = conActivo(cuenta({ usosCapital: undefined }), "casa", { ventaMes: 8 });
    const html = sinEtiquetas(pinta({ user: u, escenarios: [], pasoInicial: "resultado" }));
    // En 2027 el arriendo de la casa cuenta de enero a julio: 9 × 7 ÷ 12 = 5,25 al mes.
    expect(html).toContain("Arriendo casa $5.250.000 hoy → $0 en 2028 · vendes Casa de prueba en agosto de 2027");
    expect(html).toContain("Administracion casa $525.000 hoy → $0 en 2028 · vendes Casa de prueba en agosto de 2027");
  });

  it("un interruptor guardado no revive lo de un activo que ya se vendió antes", () => {
    const u = cuenta(), base = construirBase(u);
    const guardado = { id: "g", nombre: "Mi 2028", año: 2028, cambios: [], activos: Object.fromEntries(base.map((b) => [b.key, true])), conocidos: base.map((b) => b.key), actualizado: "2027-01-10T12:00:00.000Z" };
    const html = sinEtiquetas(pinta({ user: u, escenarios: [guardado], pasoInicial: "resultado" }));
    expect(html).toContain("Ingresos del año $270.000.000");
    expect(html).toContain("Cuotas del año $18.000.000");
  });

  it("apagar en el plan la renta de la inversión nueva sí vale", () => {
    const u = cuenta();
    const guardado = { id: "g", nombre: "Mi 2028", año: 2028, cambios: [], activos: { "ing:id:cap:u_2": false }, conocidos: construirBase(u).map((b) => b.key), actualizado: "2027-01-10T12:00:00.000Z" };
    const html = sinEtiquetas(pinta({ user: u, escenarios: [guardado], pasoInicial: "resultado" }));
    expect(html).toContain("Ingresos del año $228.000.000"); // sin los 42 del fondo
  });

  it("un cambio guardado con la clave vieja (por posición) sigue cayendo en tu ingreso, no en la renta del capital", () => {
    const u = cuenta();
    // «ing_0» era la clave vieja del primer ingreso (el salario). La renta del fondo también es «el primero» de su propia lista.
    const guardado = { id: "g", nombre: "Mi 2028", año: 2028, cambios: [{ id: "c1", tipo: "cambia", ref: "ing_0", monto: 20 * M, desdeMes: 1 }], actualizado: "2027-01-10T12:00:00.000Z" };
    const html = sinEtiquetas(pinta({ user: u, escenarios: [guardado], pasoInicial: "resultado" }));
    // Salario 20 × 12 + apartamento 48 + fondo 42 = 330.
    expect(html).toContain("Ingresos del año $330.000.000");
  });

  it("un plan del año que ya empezó (2027) no aplica lo de 2027 como «de antes»: eso lo decide ese plan", () => {
    const viejo = conTrabajo(2027);
    const html = pinta({ user: cuenta(), escenarios: [viejo], borrador: { de: viejo.id, esc: { ...viejo, descripcion: "abierto" } } });
    expect(html).toContain("Ajusta 2027");
    expect(html).not.toContain('data-testid="antes-del-anio"');
    expect(sinEtiquetas(activos(html))).toContain("Casa de prueba: se vende en enero de 2027");
  });
});

describe("lo que el escenario decide con su capital se cruza con lo que ya pasó antes", () => {
  const conVenta2028 = (usosCapital) => ({ id: "g", nombre: "Mi 2028", año: 2028, cambios: [], ventas: { apto: { vende: true, noVende: false, mes: 1, precio: 1200 * M } }, usosCapital, actualizado: "2027-01-10T12:00:00.000Z" });
  const pasos = (html) => sinEtiquetas(tramo(html, 'aria-label="Pasos"', "Paso 1 de 4"));

  it("pagar en el escenario una deuda que ya se pagó antes no cuenta: ese capital sigue por usar", () => {
    // El crédito del local se paga en marzo de 2027 con el capital de ese año (Mi dinero). El escenario de 2028 también decía pagarlo.
    const esc = conVenta2028([{ id: "p1", tipo: "deuda", ref: "deu:id:loc", nombre: "Credito local", monto: 300 * M, saldo: 300 * M, mes: 2 }]);
    expect(pasos(pinta({ user: cuenta(), escenarios: [esc] }))).toContain("$1.200.000.000 por usar");
    // Si en Mi dinero no se paga antes, la decisión del escenario sí cuenta.
    const sinPagarAntes = cuenta(); sinPagarAntes.usosCapital[2027] = sinPagarAntes.usosCapital[2027].filter((x) => x.id !== "u_1");
    expect(pasos(pinta({ user: sinPagarAntes, escenarios: [esc] }))).toContain("$900.000.000 por usar");
  });

  it("invertirle en el escenario a un activo que ya se vendió antes no cuenta", () => {
    const esc = conVenta2028([{ id: "a1", tipo: "aporta", nombre: "Casa de prueba", activoId: "casa", monto: 200 * M, mes: 3, renta: 1 * M, rentaDesde: 4 }]);
    const html = pinta({ user: cuenta(), escenarios: [esc] });
    expect(pasos(html)).toContain("$1.200.000.000 por usar");
    const res = sinEtiquetas(pinta({ user: cuenta(), escenarios: [esc], pasoInicial: "resultado" }));
    // Salario 180 + fondo 42; el apartamento se vende en enero (sin su arriendo) y la renta de lo «invertido» en la casa no existe.
    expect(res).toContain("Ingresos del año $222.000.000");
  });

  it("a una inversión creada con el capital no se le conecta nada de Mi dinero (no está en Patrimonio)", () => {
    const u = cuenta();
    u.usosCapital[2027] = u.usosCapital[2027].map((x) => (x.id === "u_2" ? { ...x, nombre: "Fondo Alfa" } : x));
    u.ingresos = [...u.ingresos, { id: "rend", nombre: "Rendimiento Fondo Alfa", mensual: 1 * M, frecuencia: "mensual", categoria: "Rendimiento", owner: "own_1" }];
    // Por el nombre, ese ingreso «parece» de la inversión nueva: si estuviera entre los activos a sugerir, se ofrecería conectarlo.
    const conLaNueva = loDeAntes(u, 2028, fx).inv;
    expect(sugerirActivo({ tipo: "ingreso", nombre: "Rendimiento Fondo Alfa", categoria: "Rendimiento" }, conLaNueva).activoId).toBe("cap:u_2");
    const html = pinta({ user: u, escenarios: [], onConectar: () => {} });
    expect(sinEtiquetas(activos(html))).toContain("Fondo Alfa");
    expect(html).not.toContain('data-testid="parecen-cap:u_2"');
    expect(sinEtiquetas(activos(html))).not.toContain("parece suya");
  });
});

describe("en la pantalla: el escenario puede no hacer la venta que Patrimonio tiene para antes", () => {
  const guardado = (ventas) => ({ id: "g", nombre: "Mi 2028", año: 2028, cambios: [], ventas, actualizado: "2027-01-10T12:00:00.000Z" });

  it("cada venta del año en curso ofrece conservar el activo en este escenario; la de un año que ya pasó, no", () => {
    const u = cuenta();
    u.inv = [...u.inv, { id: "finca", n: "Finca de prueba", tp: "Real Estate", va: 500 * M, vc: 400 * M, ventaAnio: 2026, ventaMes: 9 }];
    const a = antesDe(pinta({ user: u, escenarios: [] }));
    expect(a).toContain('data-testid="conservar-casa"');
    expect(sinEtiquetas(a)).toContain("Conservarlo en este escenario");
    expect(a).not.toContain('data-testid="conservar-finca"');
    expect(sinEtiquetas(a)).toContain("Vendiste Finca de prueba en septiembre de 2026.");
  });

  it("un escenario que vende en su año un activo que Patrimonio vende antes: el activo está, se vende cuando dice el escenario, y se avisa", () => {
    const html = pinta({ user: cuenta(), escenarios: [guardado({ casa: { vende: true, noVende: false, mes: 3, precio: 1237 * M } })] });
    expect(sinEtiquetas(activos(html))).toContain("Casa de prueba: se vende en marzo de 2028");
    const a = sinEtiquetas(antesDe(html));
    expect(a).toContain("En este escenario decidiste algo distinto de lo que dice Patrimonio:");
    expect(a).toContain("En Patrimonio dice que vendes Casa de prueba en enero de 2027. En este escenario lo vendes en marzo de 2028.");
    expect(a).toContain("Volver a lo que dice Patrimonio");
    expect(a).toContain("Sin esa venta no está su capital, así que en este escenario tampoco cuenta lo que decides con él: pagar Credito local, invertirle $100.000.000 a Lote de prueba y crear la inversión Fondo de prueba.");
    expect(a).not.toContain("Vendes Casa de prueba en enero de 2027.");
  });

  it("un escenario que lo conserva: sigue con su renta, sus gastos y su deuda, y su tarjeta lo dice sin repetir el nombre", () => {
    const html = pinta({ user: cuenta(), escenarios: [guardado({ casa: { vende: false, noVende: true } })] });
    const l = sinEtiquetas(activos(html));
    expect(l).toContain("Casa de prueba");
    expect(l).toContain("Tiene: 1 ingreso, 2 gastos, 1 deuda");
    expect(l).toContain("En Patrimonio dice que lo vendes en enero de 2027. En este escenario lo conservas.");
    expect(l).not.toContain("Fondo de prueba"); // sin la venta no hay capital: la inversión nueva no existe en este escenario
    const res = sinEtiquetas(pinta({ user: cuenta(), escenarios: [guardado({ casa: { vende: false, noVende: true } })], pasoInicial: "resultado" }));
    expect(res).toContain("Ingresos del año $336.000.000"); // salario 180 + casa 108 + apartamento 48
    expect(res).toContain("Cuotas del año $126.000.000"); // hipoteca 60 + carro 18 + local 48
  });

  it("lo que queda de haber quitado una venta en el escenario (ni vende ni conserva) no cuenta como decisión: manda Patrimonio", () => {
    const html = pinta({ user: cuenta(), escenarios: [guardado({ casa: { vende: false, noVende: false, mes: 3, precio: 1237 * M }, lote: { vende: false } })] });
    expect(sinEtiquetas(activos(html))).not.toContain("Casa de prueba");
    expect(antesDe(html)).not.toContain('data-testid="distinto-de-patrimonio"');
    expect(sinEtiquetas(antesDe(html))).toContain("Vendes Casa de prueba en enero de 2027.");
  });
});

describe("el impuesto del plan cuenta lo que empieza ese año", () => {
  const owners = [{ id: "own_1", name: "Personal", type: "natural" }];
  const salario = { id: "s1", nombre: "Salario", mensual: 20 * M, moneda: "COP", tipo: "fijo", categoria: "Salario", fiscalCode: "LAB_SALARIO", frecuencia: "mensual", sim: true, owner: "own_1", desdeMes: 1, hastaMes: 12 };
  const arriendo = (extra) => ({ id: "r1", nombre: "Arriendo", mensual: 15 * M, moneda: "COP", tipo: "fijo", categoria: "Arriendo", fiscalCode: "NOL_ARRIENDO_INMUEBLE", frecuencia: "mensual", sim: true, owner: "own_1", desdeMes: 1, hastaMes: 12, ...extra });
  const impuesto = (ingresos) => {
    const user = { ingresos, gastos: {}, deudas: [], inv: [], owners, trm: 4000 };
    const base = construirBase(user), filas = aplicarCambios(base, [], 2028, new Set(base.map((b) => b.key)));
    return { filas, ...impuestoAnual(usuarioFuturo(user, filas)) };
  };

  it("un ingreso que empieza el año del plan paga el mismo impuesto que uno que ya venía", () => {
    const solo = impuesto([salario]), deSiempre = impuesto([salario, arriendo({})]), empieza = impuesto([salario, arriendo({ desdeAnio: 2028, desdeMes: 1 })]);
    expect(empieza.filas.find((f) => f.nombre === "Arriendo").meses.reduce((a, v) => a + v, 0)).toBe(180 * M); // entra al mes a mes…
    expect(deSiempre.bruto).toBeGreaterThan(solo.bruto + 1 * M);
    expect(Math.round(empieza.bruto)).toBe(Math.round(deSiempre.bruto)); // …y ahora también a su impuesto (antes quedaba sin él)
    expect(Math.round(empieza.rete)).toBe(Math.round(deSiempre.rete));
  });

  it("las fechas del renglón no viajan al motor de impuestos: los 12 meses de la fila ya son el año", () => {
    const user = { ingresos: [arriendo({ desdeAnio: 2028, hastaAnio: 2030, finAnio: 2030, finMes: 6, _seVende: { anio: 2031, mes: 2 }, _delAnio: true })], gastos: {}, deudas: [], inv: [], owners, trm: 4000 };
    const base = construirBase(user), filas = aplicarCambios(base, [], 2028, new Set(base.map((b) => b.key)));
    const fila = usuarioFuturo(user, filas).ingresos[0];
    expect(fila).toMatchObject({ frecuencia: "variable", desdeMes: 1, hastaMes: 12 });
    ["desdeAnio", "hastaAnio", "finAnio", "finMes", "_seVende", "_delAnio"].forEach((k) => expect(fila[k]).toBeUndefined());
    expect(fila.montosMensuales.reduce((a, v) => a + v, 0)).toBe(180 * M);
  });

  it("la renta de una inversión hecha con el capital del año anterior entra al impuesto del plan", () => {
    const u = cuenta(), sinFondo = cuenta();
    sinFondo.usosCapital[2027] = sinFondo.usosCapital[2027].filter((x) => x.id !== "u_2");
    const declaracion = (user) => { const t = sinEtiquetas(pinta({ user, escenarios: [], pasoInicial: "resultado" })); const m = t.match(/Impuestos del año \$([\d.]+)/); return Number(m[1].replace(/\./g, "")); };
    expect(declaracion(u)).toBeGreaterThan(declaracion(sinFondo));
  });
});
