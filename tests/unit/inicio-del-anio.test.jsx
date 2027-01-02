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
import SimuladorFuturo, { construirBase, aplicarCambios, usuarioFuturo, impuestoAnual, baseConLoDeAntes, filaExtraordinarios, CLAVE_EXTRAORDINARIOS, cuadro, pagoDe } from "../../src/components/SimuladorFuturo.jsx";
import { aplicarVentas, ventasDelAnio } from "../../src/lib/ventaEnAnio.js";
import { parcheNoVender, activosConectables, enListaConY } from "../../src/components/AjustaAnio.jsx";
import { gastoDelMes, cuotaDeudaDelMes } from "../../src/lib/flujoMes.js";
import { montoDelMes } from "../../src/lib/flowHelpers.js";
import { extrasIngresoDelMes } from "../../src/lib/ingresosExtra.js";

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

  it("lo invertido en un activo sube su valor y también su costo: al venderlo no es ganancia", () => {
    const u = cuenta();
    const lote = loDeAntes(u, 2028, fx).inv.find((x) => x.id === "lote");
    expect(lote).toMatchObject({ va: 500 * M, vc: 400 * M }); // costo de 300 + 100 invertidos
    // Con costo fiscal escrito, sube ese (es el que manda al estimar el impuesto por vender).
    const conFiscal = loDeAntes(conActivo(u, "lote", { costoFiscal: 350 * M }), 2028, fx).inv.find((x) => x.id === "lote");
    expect(conFiscal).toMatchObject({ vc: 400 * M, costoFiscal: 450 * M });
    // Sin costo escrito no se inventa uno.
    const sinCosto = loDeAntes(conActivo(u, "lote", { vc: 0 }), 2028, fx).inv.find((x) => x.id === "lote");
    expect(sinCosto.vc).toBe(0);
    expect(sinCosto.costoFiscal).toBeUndefined();
  });

  it("dice el impuesto estimado por lo vendido el año anterior (se paga en el año del plan), con la cuenta de «Resultado»", () => {
    const u = cuenta();
    // Casa: se vende en 1.237 y costó 900 → ganancia 337 × 15 %.
    expect(loDeAntes(u, 2028, fx).impuestoPorVender).toEqual({ anio: 2027, total: 50.55 * M, sinCosto: [] });
    expect(loDeAntes(u, 2029, fx).impuestoPorVender).toBeNull(); // el de 2027 ya se pagó en 2028
    const sinCosto = conActivo(u, "casa", { vc: 0 });
    expect(loDeAntes(sinCosto, 2028, fx).impuestoPorVender).toEqual({ anio: 2027, total: 0, sinCosto: ["Casa de prueba"] });
    // Lo que vence o es efectivo no paga ganancia ocasional.
    const soloCdt = cuenta({ usosCapital: undefined });
    soloCdt.inv = [...soloCdt.inv.filter((x) => x.id !== "casa"), { id: "cdt", n: "CDT de prueba", tp: "CDT", va: 200 * M, vc: 180 * M, venceAnio: 2027, venceMes: 11 }];
    expect(loDeAntes(soloCdt, 2028, fx).impuestoPorVender).toBeNull();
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

  it("con otra venta ese año: si lo decidido ya no alcanza con lo que queda, en el escenario no cuenta ninguna decisión de ese año", () => {
    // Sin la casa (800 libres) solo llega el CDT (200 en febrero); lo decidido suma 750. No se adivina qué se haría: nada cuenta.
    const u = cuenta();
    u.inv = [...u.inv, { id: "cdt", n: "CDT de prueba", tp: "CDT", va: 200 * M, vc: 200 * M, venceAnio: 2027, venceMes: 2 }];
    const a = loDeAntes(u, 2028, fx, { conserva: ["casa"] });
    expect(a.hay).toBe(true);
    expect([...a.idos]).toEqual(["cdt"]);
    expect(a.inv.find((x) => x.id === "casa")).toBe(u.inv[0]); // el mismo objeto de Patrimonio, con su venta escrita: la pantalla la dice
    expect(a.deudaPagada.size).toBe(0); // ni la hipoteca (la casa no se vende) ni el crédito del local (no hay con qué)
    expect(a.inv.some((x) => String(x.id).startsWith("cap:"))).toBe(false); // el fondo no existe en este escenario
    expect(a.inv.find((x) => x.id === "lote").va).toBe(400 * M);
    expect(a.rentas).toEqual([]);
    expect(a.sinCapital.map((e) => e.nombre)).toEqual(["Credito local", "Lote de prueba", "Fondo de prueba"]);
    expect(a.porUsarDe).toEqual([{ anio: 2027, monto: 200 * M, enEscenario: true }]); // lo del CDT queda sin usar en este escenario
    expect(a.faltaDe).toEqual([]); // nunca un plan que gasta lo que no llega
    expect(a.conservados.map((v) => v.activoId)).toEqual(["casa"]);
  });

  it("con otra venta ese año: si lo decidido todavía alcanza, sigue contando (desde que llega esa plata)", () => {
    const u = cuenta();
    u.inv = [...u.inv, { id: "cdt", n: "CDT de prueba", tp: "CDT", va: 200 * M, vc: 200 * M, venceAnio: 2027, venceMes: 8 }];
    u.usosCapital[2027] = [{ id: "u_3", tipo: "aporta", nombre: "Lote de prueba", activoId: "lote", monto: 100 * M, mes: 6, renta: 0 }];
    const a = loDeAntes(u, 2028, fx, { conserva: ["casa"] });
    expect(a.sinCapital).toEqual([]);
    expect(a.inv.find((x) => x.id === "lote").va).toBe(500 * M);
    // Estaba escrito para junio; sin la casa, la plata llega en agosto (la misma regla de «Resultado»: nunca antes de la primera venta).
    expect(a.lista.find((e) => e.tipo === "aporta")).toMatchObject({ nombre: "Lote de prueba", monto: 100 * M, anio: 2027, mes: 8 });
    expect(a.porUsarDe).toEqual([{ anio: 2027, monto: 100 * M, enEscenario: true }]); // ese año se cuenta distinto de Mi dinero
  });

  it("«alcanza» se mide como en Mi dinero, por el total del año: conservar algo que no cambia eso no anula nada", () => {
    // Segunda revisión del PR 280. Casa en febrero (800 libres), lote en octubre (300) y un CDT en diciembre (50). En abril se
    // paga una deuda de 900: en abril todavía no ha llegado todo (Mi dinero lo acepta y lo avisa), pero el año cierra con 250.
    const u = cuenta({ usosCapital: { 2027: [{ id: "p", tipo: "deuda", ref: "id:d", nombre: "Deuda D", monto: 900 * M, saldo: 900 * M, mes: 4, todo: true }] } });
    u.inv = [
      { ...u.inv[0], ventaMes: 2 }, u.inv[1], { ...u.inv[2], ventaAnio: 2027, ventaMes: 10, ventaPrecio: 300 * M },
      { id: "cdt", n: "CDT de prueba", tp: "CDT", va: 50 * M, vc: 50 * M, venceAnio: 2027, venceMes: 12 },
    ];
    u.deudas = [...u.deudas, { id: "d", n: "Deuda D", mt: 900 * M, pg: 9 * M, owner: "own_1" }];
    const deudaD = u.deudas[u.deudas.length - 1];
    const escrito = loDeAntes(u, 2028, fx);
    expect(escrito.deudaPagada.get(deudaD)).toMatchObject({ conCapital: true });
    expect(escrito.porUsarDe).toEqual([{ anio: 2027, monto: 250 * M }]);
    // Renovar el CDT en el escenario: siguen llegando 1.100 para 900. La deuda sigue pagada.
    const a = loDeAntes(u, 2028, fx, { conserva: ["cdt"] });
    expect(a.conservados.map((v) => v.activoId)).toEqual(["cdt"]);
    expect(a.deudaPagada.get(deudaD)).toMatchObject({ conCapital: true });
    expect(a.sinCapital).toEqual([]);
    expect(a.porUsarDe).toEqual([{ anio: 2027, monto: 200 * M, enEscenario: true }]);
    expect(a.faltaDe).toEqual([]);
    // Conservar la casa sí lo cambia: llegan 350 para 900. Nada de ese año cuenta.
    const sinCasa = loDeAntes(u, 2028, fx, { conserva: ["casa"] });
    expect(sinCasa.deudaPagada.has(deudaD)).toBe(false);
    expect(sinCasa.sinCapital.map((e) => e.nombre)).toEqual(["Deuda D"]);
    expect(sinCasa.porUsarDe).toEqual([{ anio: 2027, monto: 350 * M, enEscenario: true }]);
  });

  it("anular un año revisa también los siguientes: un «pagar el resto» no queda pagando con plata que no llega", () => {
    // Segunda revisión del PR 280. En 2026 se vende un lote (300) y se abonan 250 a una deuda de 400; en 2027 se vende otro
    // (200) y se paga «el resto» (150). Si el escenario conserva el primer lote, el abono de 2026 no cuenta y «el resto» sería
    // toda la deuda (400) con 200 disponibles: tampoco cuenta.
    const u = {
      trm: 4000, owners: [{ id: "own_1", name: "Personal", type: "natural" }],
      inv: [
        { id: "x", n: "Lote X", tp: "Lote", va: 300 * M, vc: 300 * M, ventaAnio: 2026, ventaMes: 6 },
        { id: "y", n: "Lote Y", tp: "Lote", va: 200 * M, vc: 200 * M, ventaAnio: 2027, ventaMes: 3 },
      ],
      ingresos: [{ id: "sal", nombre: "Salario", mensual: 15 * M, frecuencia: "mensual", owner: "own_1" }], gastos: {},
      deudas: [{ id: "d", n: "Deuda D", mt: 400 * M, pg: 4 * M, owner: "own_1" }],
      usosCapital: {
        2026: [{ id: "a", tipo: "deuda", ref: "id:d", nombre: "Deuda D", monto: 250 * M, saldo: 400 * M, mes: 7 }],
        2027: [{ id: "b", tipo: "deuda", ref: "id:d", nombre: "Deuda D", monto: 150 * M, saldo: 150 * M, mes: 4, todo: true }],
      },
    };
    const escrito = loDeAntes(u, 2028, fx);
    expect(escrito.deudaPagada.get(u.deudas[0])).toMatchObject({ conCapital: true, anio: 2027 });
    expect(escrito.faltaDe).toEqual([]);
    const a = loDeAntes(u, 2028, fx, { conserva: ["x"] });
    expect(a.deudaPagada.has(u.deudas[0])).toBe(false); // la deuda sigue: no hay con qué pagarla en este escenario
    expect(a.abonado.size).toBe(0);
    expect(a.faltaDe).toEqual([]); // nunca un plan que gasta lo que no llega
    expect(a.sinCapital.map((e) => [e.tipo, e.anio])).toEqual([["abona", 2026], ["paga", 2027]]);
    expect(a.porUsarDe).toEqual([{ anio: 2027, monto: 200 * M, enEscenario: true }]);
    expect(a.inv.map((x) => x.id)).toEqual(["x"]); // el lote X se conserva; el Y sí se vende
  });

  it("lo que el propio usuario decidió de más en Mi dinero (sin conservar nada) se sigue contando y se dice", () => {
    const u = conActivo(cuenta(), "casa", { ventaPrecio: 1000 * M }); // quedan 563 libres; lo decidido suma 750
    const a = loDeAntes(u, 2028, fx);
    expect(a.deudaPagada.get(u.deudas[2])).toMatchObject({ conCapital: true });
    expect(a.faltaDe).toEqual([{ anio: 2027, monto: 187 * M }]);
    expect(a.porUsarDe).toEqual([]);
  });

  it("usar en el escenario más de una cuenta de la que ya se usó una parte NO deshace lo de antes: se suma", () => {
    // Revisión independiente del PR 280. Una cuenta de 200 de la que en junio de 2027 se usan 50 para pagar el carro.
    const u = cuenta({ usosCapital: { 2027: [{ id: "p", tipo: "deuda", ref: "id:car", nombre: "Credito carro", monto: 40 * M, saldo: 40 * M, mes: 6, todo: true }] } });
    u.inv = [...u.inv.filter((x) => x.id !== "casa"), { id: "aho", n: "Cuenta de ahorros", tp: "Efectivo", va: 200 * M, ventaAnio: 2027, ventaMes: 6, ventaPrecio: 50 * M }];
    const sin = loDeAntes(u, 2028, fx), con = loDeAntes(u, 2028, fx, { conserva: ["aho"] }); // el escenario «vende» (usa) la cuenta en 2028
    expect(con.conservados).toEqual([]);
    expect(con.inv.find((x) => x.id === "aho").va).toBe(150 * M);
    expect(con.deudaPagada.get(u.deudas[1])).toMatchObject({ conCapital: true }); // el carro sigue pagado
    expect(con.sinCapital).toEqual([]);
    expect(con.lista).toEqual(sin.lista);
    // Usarla TODA antes sí la saca del plan: ahí el escenario sí puede decidir otra cosa.
    const toda = conActivo(u, "aho", { ventaPrecio: 200 * M });
    expect(loDeAntes(toda, 2028, fx, { conserva: ["aho"] }).conservados.map((v) => v.activoId)).toEqual(["aho"]);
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
const MESES_IDX = Array.from({ length: 12 }, (_, i) => i);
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
    expect(a).toContain("Te quedan $50.000.000 del capital de 2027 sin decidir: todavía no cuentan en 2028. Se decide en «Resultado 2027».");
    // El impuesto por vender la casa en 2027 se paga en 2028 y el plan no lo trae en sus cuentas: se dice.
    expect(a).toContain("Por lo que vendes en 2027 pagarías cerca de $50.550.000 de impuesto (ganancia ocasional) en 2028. No está en las cuentas de este plan. Es un estimado; valídalo con tu contador.");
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

  // Las cuentas de «Resultado» del año (las mismas funciones que usa FlujoAnual.jsx: lib/flujoMes.js), sobre la lectura del año.
  const resultadoDelAño = (u, año) => {
    const l = paraLeerElAnio(u, año), trm = u.trm, meses = Array.from({ length: 12 }, (_, i) => i + 1), suma = (f) => meses.reduce((t, m) => t + f(m), 0);
    return {
      ingresos: suma((m) => (l.ingresos || []).reduce((t, i) => (i.sim === false ? t : t + montoDelMes({ ...i, mensual: (Number(i.mensual) || 0) * (i.moneda === "USD" ? trm : 1) }, año, m) + extrasIngresoDelMes(i, año, m, trm)), 0)),
      gastos: suma((m) => Object.values(l.gastos || {}).flat().reduce((t, g) => (g.sim === false ? t : t + gastoDelMes(g, año, m, trm)), 0)),
      cuotas: suma((m) => (l.deudas || []).reduce((t, d) => (d.sim === false || !(Number(d.mt) > 0) ? t : t + cuotaDeudaDelMes(d, d.pago || d.pg || 0, año, m, trm)), 0)),
    };
  };
  const plata = (v) => "$" + Math.round(v).toLocaleString("es-CO");
  const hoyEnPantalla = (html, rotulo) => { const m = html.match(new RegExp(`${rotulo} \\$[\\d.]+ [^ ]+ vs hoy \\((\\$[\\d.]+)\\)`)); return m ? m[1] : null; };

  it("«Hoy» dice lo mismo que «Resultado» del año en curso: con lo que vendes este año desde su mes", () => {
    const u = cuenta(), html = sinEtiquetas(pinta({ user: u, escenarios: [], pasoInicial: "resultado" }));
    const r = resultadoDelAño(u, 2027);
    // 2027: salario 180 + arriendo del apartamento 48 + fondo 3,5 × 3 (oct–dic); el arriendo de la casa no cuenta (se vende en enero).
    expect(r.ingresos).toBe(238.5 * M);
    // Cuotas de 2027: carro 18 + local 4 × 2 (ene y feb: se paga en marzo); la hipoteca la paga la venta en enero.
    expect(r.cuotas).toBe(26 * M);
    expect(hoyEnPantalla(html, "Ingresos del año")).toBe(plata(r.ingresos));
    expect(hoyEnPantalla(html, "Cuotas del año")).toBe(plata(r.cuotas));
    expect(html).toContain("Gastos del año $108.000.000 igual que hoy"); // la casa se vende en enero: sus gastos no cuentan ni hoy ni en 2028
    expect(r.gastos).toBe(108 * M);
  });

  it("«Hoy» también lleva los gastos extraordinarios del año, como «Resultado»", () => {
    // Revisión independiente del PR 280: «Resultado» contaba el gasto extraordinario y «Hoy» no.
    const u = cuenta();
    u.gastos.Hogar[0] = { ...u.gastos.Hogar[0], extras: [{ id: "x1", año: 2027, mes: 2, monto: 5 * M, pago: "contado" }] };
    const html = sinEtiquetas(pinta({ user: u, escenarios: [], pasoInicial: "resultado" }));
    expect(resultadoDelAño(u, 2027).gastos).toBe(113 * M);
    expect(hoyEnPantalla(html, "Gastos del año")).toBe("$113.000.000");
    expect(html).toContain("Gastos del año $108.000.000"); // en 2028 no hay nada extraordinario
    expect(resultadoDelAño(u, 2028).gastos).toBe(108 * M);
    // Va en su propio renglón («Pagos extraordinarios»), y se dice cuánto hay en cada año.
    expect(html).toContain("Pagos extraordinarios $416.667 hoy → $0 en 2028 · en 2027, $5.000.000; en 2028 no cae ninguno");
    expect(html).not.toContain("no se repiten");
  });

  it("el plan cuenta los pagos extraordinarios que caen en su año (cuotas o tarjeta de una compra del año anterior), como «Resultado» de ese año", () => {
    // Segunda revisión del PR 280. Una compra de 6.000.000 en noviembre de 2027 a 6 cuotas: una cae en diciembre y cinco en 2028.
    const u = cuenta();
    u.gastos.Hogar[0] = { ...u.gastos.Hogar[0], extras: [{ id: "x1", año: 2027, mes: 11, monto: 6 * M, pago: "cuotas", cuotas: 6, tasa: 0 }] };
    const html = sinEtiquetas(pinta({ user: u, escenarios: [], pasoInicial: "resultado" }));
    expect(resultadoDelAño(u, 2027).gastos).toBe(109 * M);
    expect(resultadoDelAño(u, 2028).gastos).toBe(113 * M);
    expect(html).toContain("Gastos del año $113.000.000"); // el plan de 2028, igual que «Resultado 2028»
    expect(hoyEnPantalla(html, "Gastos del año")).toBe("$109.000.000");
    expect(html).toContain("Pagos extraordinarios $83.333 hoy → $416.667 en 2028 · en 2027, $1.000.000; en 2028, $5.000.000");
    // Con tarjeta en diciembre: se paga en enero del año del plan.
    const t = cuenta();
    t.gastos.Hogar[0] = { ...t.gastos.Hogar[0], extras: [{ id: "x2", año: 2027, mes: 12, monto: 5 * M, pago: "tarjeta1" }] };
    const conTarjeta = sinEtiquetas(pinta({ user: t, escenarios: [], pasoInicial: "resultado" }));
    expect(conTarjeta).toContain("Gastos del año $113.000.000");
    expect(resultadoDelAño(t, 2028).gastos).toBe(113 * M);
  });

  it("lo extraordinario va en un renglón aparte: el escenario no lo cambia y no entra al impuesto ni al nivel", () => {
    const u = cuenta();
    u.gastos.Hogar[0] = { ...u.gastos.Hogar[0], id: "mer", extras: [{ id: "x1", año: 2027, mes: 11, monto: 6 * M, pago: "cuotas", cuotas: 6, tasa: 0 }] };
    const base = construirBase(u), todos = new Set(base.map((b) => b.key));
    const mercado = (filas) => filas.find((f) => f.nombre === "Mercado");
    // El gasto queda con sus meses de siempre; las cinco cuotas que caen en 2028 van en el renglón de extraordinarios.
    expect(mercado(aplicarCambios(base, [], 2028, todos)).meses).toEqual(Array(12).fill(6 * M));
    const extra = filaExtraordinarios(base, 2028);
    expect(extra).toMatchObject({ key: CLAVE_EXTRAORDINARIOS, kind: "gas", origen: "extras", nombre: "Pagos extraordinarios" });
    expect(extra.meses).toEqual([1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0].map((v) => v * M));
    expect(extra.de).toEqual([{ nombre: "Mercado", total: 5 * M, meses: extra.meses }]);
    expect(filaExtraordinarios(base, 2027).meses).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1].map((v) => v * M)); // la cuota de diciembre
    expect(filaExtraordinarios(base, 2029)).toBeNull();
    // El escenario baja el mercado a 4.000.000, lo deja solo unos meses o lo apaga: las cinco cuotas siguen saliendo.
    const bajado = aplicarCambios(base, [{ id: "c", tipo: "cambia", ref: "gas:Hogar:id:mer", monto: 4 * M, desdeMes: 1 }], 2028, todos);
    expect(mercado(bajado).meses).toEqual(Array(12).fill(4 * M));
    const sinMercado = new Set([...todos].filter((k) => k !== "gas:Hogar:id:mer"));
    expect(mercado(aplicarCambios(base, [], 2028, sinMercado))).toBeUndefined();
    const gastosDe = (filas) => cuadro([...filas, extra], MESES_IDX, { rete: 0, neto: 0 }).gastos * 12;
    expect(gastosDe(aplicarCambios(base, [], 2028, todos)) - gastosDe(aplicarCambios(base, [], 2028, sinMercado))).toBe(72 * M); // se va el mercado, no las cuotas
    // Para el impuesto y el nivel, lo extraordinario no cuenta.
    const fiscal = usuarioFuturo(u, [...aplicarCambios(base, [], 2028, todos), extra]);
    expect(fiscal.gas.Hogar.find((g) => g.c === "Mercado").montosMensuales).toEqual(Array(12).fill(6 * M));
    expect(Object.values(fiscal.gas).flat().some((g) => g.c === "Pagos extraordinarios")).toBe(false);
    expect(impuestoAnual(usuarioFuturo(u, [...aplicarCambios(base, [], 2028, todos), extra])).bruto).toBe(impuestoAnual(usuarioFuturo(u, aplicarCambios(base, [], 2028, todos))).bruto);
    // Un gasto apagado en Mi dinero no lleva lo suyo (igual que «Resultado»).
    const apagado = cuenta(); apagado.gastos.Hogar[0] = { ...u.gastos.Hogar[0], sim: false };
    expect(filaExtraordinarios(construirBase(apagado), 2028)).toBeNull();
  });

  it("tercera revisión: las cuotas de un gasto cuyo activo se vende (antes del año o en él) siguen en el plan, como en «Resultado»", () => {
    // El predial de la casa tiene una compra extraordinaria a cuotas en noviembre de 2027: cinco cuotas de 1.000.000 caen en 2028.
    const conCuotas = (u) => {
      const k = Object.keys(u.gastos).find((c) => u.gastos[c].some((g) => g.activoId === "casa"));
      u.gastos[k] = u.gastos[k].map((g, i) => (i === 0 ? { ...g, extras: [{ id: "x1", año: 2027, mes: 11, monto: 6 * M, pago: "cuotas", cuotas: 6, tasa: 0 }] } : g));
      return u;
    };
    // a) La casa se vende en enero de 2027 (antes del año del plan): sus gastos ya no están en el plan, sus cuotas sí.
    const antes = conCuotas(cuenta());
    const html = sinEtiquetas(pinta({ user: antes, escenarios: [], pasoInicial: "resultado" }));
    expect(resultadoDelAño(antes, 2028).gastos).toBe(113 * M);
    expect(html).toContain("Gastos del año $113.000.000");
    // b) La casa se vende en marzo de 2028 (en el año del plan): la venta corta el gasto, no las cuotas de marzo a mayo.
    const enElAño = conCuotas(conActivo(cuenta({ usosCapital: undefined }), "casa", { ventaAnio: 2028, ventaMes: 3 }));
    const html2 = sinEtiquetas(pinta({ user: enElAño, escenarios: [], pasoInicial: "resultado" }));
    const r2028 = resultadoDelAño(enElAño, 2028).gastos;
    expect(html2).toContain(`Gastos del año ${plata(r2028)}`);
    // c) El escenario vende la casa en febrero de 2028: las cinco cuotas siguen.
    const sinVenta = conCuotas(conActivo(cuenta({ usosCapital: undefined }), "casa", { ventaAnio: undefined, ventaMes: undefined, ventaPrecio: undefined }));
    const base = construirBase(sinVenta), todos = new Set(base.map((b) => b.key)), extra = filaExtraordinarios(base, 2028);
    const cfg = { casa: { vende: true, mes: 2, precio: 1237 * M } };
    const ventas = ventasDelAnio(sinVenta, 2028, base, () => 1, cfg, []);
    expect(ventas.map((v) => v.id)).toEqual(["casa"]);
    const conVenta = aplicarVentas(aplicarCambios(base, [], 2028, todos), ventas, cfg, [], {});
    const deLaCasa = conVenta.filter((f) => f.kind === "gas" && f.ref && f.ref.activoId === "casa");
    expect(deLaCasa.length).toBeGreaterThan(0);
    deLaCasa.forEach((f) => expect(f.meses.slice(1).every((v) => v === 0)).toBe(true)); // desde febrero, los gastos de la casa no cuentan…
    expect(extra.meses).toEqual([1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0].map((v) => v * M));   // …y sus cinco cuotas sí
  });

  it("tercera revisión: un gasto de un solo pago al año con cuotas extraordinarias se sigue viendo como un solo pago", () => {
    const u = cuenta();
    u.gastos.Hogar.push({ id: "vac", c: "Vacaciones", m: 14 * M, frecuencia: "anual", mesPago: 10, t: "f", extras: [{ id: "x1", año: 2027, mes: 12, monto: 10 * M, pago: "cuotas", cuotas: 5, tasa: 0 }] });
    const base = construirBase(u), todos = new Set(base.map((b) => b.key));
    const fila = aplicarCambios(base, [], 2028, todos).find((f) => f.nombre === "Vacaciones");
    // Sus 12 meses son el pago de octubre y nada más (las cuotas van en el renglón de extraordinarios).
    expect(fila.meses).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 14, 0, 0].map((v) => v * M));
    expect(pagoDe(fila, 2028)).toEqual({ n: 1, factor: 12, mes: 10 });
    expect(filaExtraordinarios(base, 2028).meses).toEqual([2, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0].map((v) => v * M));
    const paso3 = sinEtiquetas(pinta({ user: u, escenarios: [], pasoInicial: "ajustar", subInicial: 3 }));
    expect(paso3).toContain("Pagos extraordinarios que caen en 2028");
    expect(paso3).toContain("Vacaciones: $10.000.000");
    expect(paso3).not.toContain("por pago"); // el pago de octubre no se vuelve «$4.833.333 por pago»
    const mes = sinEtiquetas(pinta({ user: u, escenarios: [], pasoInicial: "resultado" }));
    expect(mes).not.toContain("arranca Vacaciones"); expect(mes).not.toContain("Vacaciones ya no cuenta");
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
    expect(a).toContain("Sin esa venta cambia el capital con el que contabas (cuánto llega o desde qué mes), así que en este escenario no cuenta lo que decides con él: pagar Credito local, invertirle $100.000.000 a Lote de prueba y crear la inversión Fondo de prueba.");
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

describe("la base del plan con lo de antes (baseConLoDeAntes)", () => {
  const armar = (u, opciones) => { const antes = loDeAntes(u, 2028, fx, opciones); return { antes, ...baseConLoDeAntes(construirBase(u), antes, u.trm) }; };
  const fila = (base, nombre) => base.find((b) => b.nombre === nombre);

  it("sin nada de antes devuelve la misma base de Mi dinero", () => {
    const u = cuenta({ usosCapital: undefined });
    u.inv = u.inv.map((a) => ({ ...a, ventaAnio: undefined, ventaMes: undefined }));
    const b0 = construirBase(u);
    expect(baseConLoDeAntes(b0, loDeAntes(u, 2028, fx), u.trm).base).toBe(b0);
  });

  it("marca lo que ya no cuenta (no se borra de la lista: las claves de los demás no se corren) y agrega la renta del capital", () => {
    const u = cuenta(), { base } = armar(u), b0 = construirBase(u);
    expect(base.slice(0, b0.length).map((b) => b.key)).toEqual(b0.map((b) => b.key));
    expect(fila(base, "Arriendo casa").antes).toMatchObject({ activo: "Casa de prueba", anio: 2027, mes: 1 });
    expect(fila(base, "Administracion casa").antes).toBeTruthy();
    expect(fila(base, "Hipoteca casa").antes).toMatchObject({ paga: true });
    expect(fila(base, "Credito local").antes).toMatchObject({ conCapital: true });
    ["Salario", "Arriendo apartamento", "Mercado", "Credito carro"].forEach((n) => expect(fila(base, n).antes).toBeUndefined());
    const renta = base[base.length - 1];
    expect(renta).toMatchObject({ key: "ing:id:cap:u_2", kind: "ing", nombre: "Fondo de prueba", delCapital: { usoId: "u_2", anio: 2027 } });
    expect(renta.oldKey).toBeUndefined(); // sin clave por posición: «ing_0» es la del primer ingreso de la persona
    expect(renta.porMes(2028)).toEqual(Array(12).fill(3.5 * M));
  });

  it("una deuda abonada con el capital va en una copia con el saldo bajado; el renglón de Mi dinero no se toca y se puede recuperar", () => {
    const u = cuenta();
    u.usosCapital[2027][0] = { ...u.usosCapital[2027][0], monto: 100 * M }; // abona 100 de los 300 del crédito del local
    const { base, originalDe } = armar(u), f = fila(base, "Credito local");
    expect(f.antes).toBeUndefined();
    expect(f.abonadoAntes).toBe(100 * M);
    expect(f.ref.mt).toBe(200 * M);
    expect(f.ref).not.toBe(u.deudas[2]);
    expect(u.deudas[2].mt).toBe(300 * M); // Mi dinero, intacto
    expect(originalDe.get(f.ref)).toBe(u.deudas[2]); // lo que se conecta a un activo es el renglón de verdad
    expect(originalDe.get(fila(base, "Credito carro").ref)).toBeUndefined(); // lo demás ya es el de verdad
    // En dólares, el abono (en pesos) baja el saldo en su moneda.
    const usd = cuenta();
    usd.deudas = [...usd.deudas, { id: "ext", n: "Credito exterior", mt: 50_000, pg: 500, moneda: "USD", owner: "own_1" }];
    usd.usosCapital[2027] = [{ id: "a", tipo: "deuda", ref: "id:ext", nombre: "Credito exterior", monto: 40 * M, saldo: 200 * M, mes: 5 }];
    expect(fila(armar(usd).base, "Credito exterior").ref.mt).toBe(40_000); // 40.000.000 ÷ 4.000 = 10.000 dólares menos
  });

  it("la deuda de un activo ya vendido que la venta no alcanzó a pagar sigue, y dice de qué activo era", () => {
    const u = conActivo(cuenta({ usosCapital: undefined }), "casa", { ventaPrecio: 400 * M });
    const { base } = armar(u), f = fila(base, "Hipoteca casa");
    expect(f.antes).toBeUndefined();
    expect(f.deActivoIdo).toEqual({ activo: "Casa de prueba", tipo: "vende", anio: 2027, mes: 1 });
    expect(fila(base, "Credito carro").deActivoIdo).toBeUndefined();
  });
});

describe("reglas de la pantalla que son funciones puras", () => {
  it("«No venderlo»: si Patrimonio lo vende (en el año del plan, o antes y el escenario lo conserva) queda conservado; si no, solo se quita", () => {
    expect(parcheNoVender({ enPatrimonio: true })).toEqual({ vende: false, noVende: true });
    expect(parcheNoVender({ enPatrimonio: false })).toEqual({ vende: false });
    expect(parcheNoVender({ enPatrimonio: false }, true)).toEqual({ vende: false, noVende: true }); // se vendía antes: que no desaparezca
  });

  it("solo se puede conectar un renglón a un activo de Patrimonio, no a una inversión creada con el capital", () => {
    const antes = loDeAntes(cuenta(), 2028, fx);
    const activosAnio = antes.inv.map((a) => ({ id: a.id, nombre: a.n }));
    expect(activosAnio.map((a) => a.id)).toEqual(["apto", "lote", "cap:u_2"]);
    expect(activosConectables(activosAnio, antes).map((a) => a.id)).toEqual(["apto", "lote"]); // al lote se le invirtió, pero sí es de Patrimonio
    expect(activosConectables(activosAnio, null)).toEqual(activosAnio);
  });
});

describe("más casos de la pantalla (revisión independiente)", () => {
  const pasos = (html) => sinEtiquetas(tramo(html, 'aria-label="Pasos"', "Paso 1 de 4"));

  it("vender en el plan un activo cuya deuda se abonó antes con el capital: la venta paga lo que queda", () => {
    const u = cuenta();
    u.deudas = [...u.deudas, { id: "hap", n: "Hipoteca apartamento", mt: 100 * M, pg: 1 * M, la: "apto", owner: "own_1" }];
    u.usosCapital[2027] = [{ id: "a", tipo: "deuda", ref: "id:hap", nombre: "Hipoteca apartamento", monto: 40 * M, saldo: 100 * M, mes: 5 }];
    const esc = { id: "g", nombre: "Mi 2028", año: 2028, cambios: [], ventas: { apto: { vende: true, noVende: false, mes: 2, precio: 1200 * M } }, actualizado: "2027-01-10T12:00:00.000Z" };
    expect(pasos(pinta({ user: u, escenarios: [esc] }))).toContain("$1.140.000.000 por usar"); // 1.200 − (100 − 40)
  });

  it("el capital que baja la deuda cada mes no cuenta las deudas que ya quedan pagadas antes", () => {
    const capital = (user) => (sinEtiquetas(pinta({ user, escenarios: [], pasoInicial: "resultado" })).match(/Capital que baja la deuda: (\$[\d.]+)\/mes/) || [])[1];
    const soloCarro = cuenta({ usosCapital: undefined });
    soloCarro.inv = soloCarro.inv.map((a) => ({ ...a, ventaAnio: undefined, ventaMes: undefined }));
    soloCarro.deudas = soloCarro.deudas.filter((d) => d.id === "car");
    expect(capital(cuenta())).toBeTruthy();
    expect(capital(cuenta())).toBe(capital(soloCarro)); // la hipoteca y el crédito del local ya están pagados al empezar 2028
  });

  it("una copia de trabajo igual a lo guardado no decide cuál escenario se abre", () => {
    const user = cuenta({ usosCapital: undefined }), viejo = conTrabajo(2027), nuevo = conTrabajo(2028);
    const html = pinta({ user, escenarios: [viejo, nuevo], borrador: { de: viejo.id, esc: { ...viejo } } });
    expect(html).toContain("Ajusta 2028");
    expect(barra(html)).toContain("«Mi 2028» está guardado.");
    // Con un cambio de verdad, sí se abre (no se pierde).
    const conCambio = pinta({ user, escenarios: [viejo, nuevo], borrador: { de: viejo.id, esc: { ...viejo, descripcion: "cambié algo" } } });
    expect(conCambio).toContain("Ajusta 2027");
  });

  it("un plan de dos años adelante: el capital de una venta del año que viene todavía no se puede decidir, y lo dice sin mandar a «Resultado» de hoy", () => {
    const u = conActivo(cuenta({ usosCapital: undefined }), "casa", { ventaAnio: 2028, ventaMes: 3 });
    const a = sinEtiquetas(antesDe(pinta({ user: u, escenarios: [{ ...conTrabajo(2029), cambios: [{ id: "c", tipo: "nuevo", kind: "gas", nombre: "Gasto de prueba", monto: 1 * M }] }] })));
    expect(a).toContain("Antes de 2029");
    expect(a).toContain("Vendes Casa de prueba en marzo de 2028.");
    expect(a).toContain("De lo que vendes en 2028 te quedan $800.000.000 que todavía no se pueden decidir: eso se decide en «Resultado 2028», cuando empiece ese año. No cuentan en 2029.");
    expect(a).not.toContain("sin decidir: todavía no cuentan");
  });

  it("el capital sin decidir de un año que ya pasó no se ofrece; lo que pasó se dice en pasado", () => {
    vi.setSystemTime(new Date("2028-01-02T15:00:00"));
    const a = sinEtiquetas(antesDe(pinta({ user: cuenta(), escenarios: [] })));
    expect(a).toContain("Antes de 2029");
    expect(a).toContain("Vendiste Casa de prueba en enero de 2027.");
    expect(a).toContain("Pagaste Credito local con tu capital en marzo de 2027.");
    expect(a).not.toContain("sin decidir");
    expect(a).not.toContain("ganancia ocasional"); // el impuesto por lo vendido en 2027 se pagó en 2028, no en 2029
  });

  it("lo que el escenario había cambiado o decidido y ya no corre por lo de antes: se dice, se puede quitar y no se cuenta como cambio", () => {
    const esc = {
      id: "g", nombre: "Mi 2028", año: 2028, actualizado: "2027-01-10T12:00:00.000Z",
      cambios: [{ id: "c1", tipo: "cambia", ref: "ing:id:arr", monto: 12 * M, desdeMes: 1 }],
      ventas: { apto: { vende: true, noVende: false, mes: 1, precio: 1200 * M } },
      usosCapital: [
        { id: "p1", tipo: "deuda", ref: "deu:id:loc", nombre: "Credito local", monto: 300 * M, saldo: 300 * M, mes: 2 },
        { id: "a1", tipo: "aporta", nombre: "Casa de prueba", activoId: "casa", monto: 200 * M, mes: 3, renta: 0 },
        { id: "a2", tipo: "aporta", nombre: "Fondo viejo", activoId: "cap:no-existe", monto: 50 * M, mes: 3, renta: 1 * M },
      ],
    };
    const html = pinta({ user: cuenta(), escenarios: [esc] });
    const nota = sinEtiquetas(tramo(antesDe(html), 'data-testid="ya-no-aplica"'));
    expect(nota).toContain("De este escenario ya no cuenta, por lo que pasa antes de 2028:");
    expect(nota).toContain("El cambio que le hiciste a Arriendo casa: se va con Casa de prueba.");
    expect(nota).toContain("Pagar Credito local con tu capital de 2028: esa deuda ya queda pagada antes.");
    expect(nota).toContain("Invertirle $200.000.000 a Casa de prueba: ese activo ya no está en 2028.");
    expect(nota).toContain("Invertirle $50.000.000 a Fondo viejo: en este escenario esa inversión no existe.");
    expect(nota.split("Quitar").length - 1).toBe(4);
    expect(pasos(html)).toContain("$1.200.000.000 por usar"); // nada de eso gasta capital
    const res = sinEtiquetas(pinta({ user: cuenta(), escenarios: [esc], pasoInicial: "resultado" }));
    expect(res).toContain("Un mes típico de 2028 · con 1 cambio"); // solo la venta del apartamento: lo que no aplica no se cuenta
    expect(res).toContain("Ingresos del año $222.000.000"); // salario 180 + fondo 42; sin el apartamento (se vende en enero) ni la renta del «fondo viejo»
  });

  it("también dice la venta de una inversión del capital que ya no existe y una decisión guardada con el formato anterior", () => {
    // Segunda revisión del PR 280. El escenario vendía el fondo creado con el capital de 2027 y pagaba el carro con eso; después
    // se quitó de Mi dinero la decisión de crear ese fondo. Y trae, dentro de la venta del apartamento (formato anterior), pagar
    // el crédito del local, que ya queda pagado en 2027.
    const u = cuenta();
    u.usosCapital[2027] = u.usosCapital[2027].filter((x) => x.id !== "u_2");
    const esc = {
      id: "g", nombre: "Mi 2028", año: 2028, cambios: [], actualizado: "2027-01-10T12:00:00.000Z",
      ventas: { "cap:u_2": { vende: true, noVende: false, mes: 2, precio: 350 * M }, apto: { vende: true, noVende: false, mes: 1, precio: 1200 * M, usos: [{ id: "v1", tipo: "deuda", ref: "deu:id:loc", nombre: "Credito local", monto: 300 * M, saldo: 300 * M, mes: 2 }] } },
      usosCapital: [{ id: "p2", tipo: "deuda", ref: "deu:id:car", nombre: "Credito carro", monto: 40 * M, saldo: 40 * M, mes: 3 }],
    };
    const html = pinta({ user: u, escenarios: [esc] });
    const nota = sinEtiquetas(tramo(antesDe(html), 'data-testid="ya-no-aplica"'));
    expect(nota).toContain("Vender una inversión en 2028: en este escenario esa inversión no existe.");
    expect(nota).toContain("Pagar Credito local con tu capital de 2028: esa deuda ya queda pagada antes.");
    expect(nota).not.toContain("Credito carro"); // esa sí cuenta: el carro sigue debiéndose y hay capital (la venta del apartamento)
    expect(sinEtiquetas(tramo(html, 'aria-label="Pasos"', "Paso 1 de 4"))).toContain("$1.160.000.000 por usar"); // 1.200 − 40 del carro
  });

  it("en un plan de dos años adelante sin nada de este año, el pie no manda a «Resultado» de este año", () => {
    const u = conActivo(cuenta({ usosCapital: undefined }), "casa", { ventaAnio: 2028, ventaMes: 3 });
    const a = antesDe(pinta({ user: u, escenarios: [conTrabajo(2029)] }));
    expect(sinEtiquetas(a)).toContain("La venta se cambia en Patrimonio.");
    expect(sinEtiquetas(a)).not.toContain("Resultado 2027");
    // Con algo de este año, sí.
    expect(sinEtiquetas(antesDe(pinta({ user: cuenta(), escenarios: [] })))).toContain("lo que haces con el capital de 2027, en «Resultado 2027».");
  });

  it("con dos ventas conservadas de años distintos y el año ya pasado: plural, pasado y cada decisión con su año", () => {
    vi.setSystemTime(new Date("2028-01-02T15:00:00"));
    const u = cuenta();
    u.inv = [...u.inv, { id: "finca", n: "Finca de prueba", tp: "Real Estate", va: 500 * M, vc: 400 * M, ventaAnio: 2026, ventaMes: 9 }];
    u.usosCapital[2026] = [{ id: "f1", tipo: "invierte", nombre: "Fondo viejo", monto: 200 * M, mes: 10, renta: 2 * M, rentaDesde: 10, cat: "Rendimiento" }];
    const esc = { id: "g", nombre: "Mi 2029", año: 2029, cambios: [], ventas: { casa: { vende: false, noVende: true }, finca: { vende: false, noVende: true } }, actualizado: "2028-01-01T12:00:00.000Z" };
    const a = sinEtiquetas(antesDe(pinta({ user: u, escenarios: [esc] })));
    expect(a).toContain("En Patrimonio dice que vendiste Finca de prueba en septiembre de 2026. En este escenario lo conservas.");
    expect(a).toContain("En Patrimonio dice que vendiste Casa de prueba en enero de 2027. En este escenario lo conservas.");
    expect(a).toContain("Sin esas ventas cambia el capital con el que contabas (cuánto llega o desde qué mes), así que en este escenario no cuenta lo que decidiste con él: crear la inversión Fondo viejo en 2026, pagar Credito local en 2027, invertirle $100.000.000 a Lote de prueba en 2027 y crear la inversión Fondo de prueba en 2027.");
  });

  it("una decisión vieja de «conservarlo» cuando Patrimonio ya no lo vende no afirma que Patrimonio sí", () => {
    const u = cuenta({ usosCapital: undefined });
    u.inv = u.inv.map((a) => ({ ...a, ventaAnio: undefined, ventaMes: undefined, ventaPrecio: undefined }));
    const esc = { id: "g", nombre: "Mi 2028", año: 2028, cambios: [], ventas: { casa: { vende: false, noVende: true } }, actualizado: "2027-01-10T12:00:00.000Z" };
    const l = sinEtiquetas(activos(pinta({ user: u, escenarios: [esc] })));
    expect(l).toContain("Casa de prueba");
    expect(l).not.toContain("En Patrimonio dijiste que lo vendes");
    expect(l).not.toContain("En este escenario lo conservas");
    // Con la venta escrita para el año del plan, la nota de siempre.
    const en2028 = conActivo(u, "casa", { ventaAnio: 2028, ventaMes: 5 });
    expect(sinEtiquetas(activos(pinta({ user: en2028, escenarios: [esc] })))).toContain("En Patrimonio dijiste que lo vendes en 2028. En este escenario lo conservas.");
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

describe("las listas se dicen bien", () => {
  it("«y» pasa a «e» antes del sonido «i»: «pagar el crédito e invertirle…»", () => {
    expect(enListaConY(["pagar Credito local", "invertirle $100.000.000 a Lote de prueba"])).toBe("pagar Credito local e invertirle $100.000.000 a Lote de prueba");
    expect(enListaConY(["pagar Credito local", "invertirle $100.000.000 a Lote de prueba", "crear la inversión Fondo"])).toBe("pagar Credito local, invertirle $100.000.000 a Lote de prueba y crear la inversión Fondo");
    expect(enListaConY(["Casa de prueba", "Hipoteca casa"])).toBe("Casa de prueba e Hipoteca casa");
    expect(enListaConY(["agua", "hielo"])).toBe("agua y hielo"); // «hie» no suena a «i»
    expect(enListaConY(["una sola"])).toBe("una sola"); expect(enListaConY([])).toBe("");
  });
});

describe("tercera revisión: lo que en Mi dinero no cuenta, en el escenario tampoco revive", () => {
  const fx = () => 1;
  const base = () => ({
    trm: 4000, owners: [{ id: "own_1", name: "Personal", type: "natural" }],
    ingresos: [{ id: "sal", nombre: "Salario", mensual: 15 * M, frecuencia: "mensual", categoria: "Salario", owner: "own_1" }],
    gastos: {},
  });
  it("una decisión sin efecto en Mi dinero no vuelve a contar al conservar un activo, ni tumba las decisiones que sí cabían", () => {
    // En Mi dinero: el apartamento se vende en marzo y esa venta paga su hipoteca; la bodega se vende en mayo. «Pagar la
    // hipoteca con tu capital» está guardada pero no cuenta (ya la pagó la venta). Las dos inversiones sí: 500 de 1.050.
    const u = { ...base(),
      inv: [
        { id: "apto", n: "Apartamento de prueba", tp: "Real Estate", va: 600 * M, vc: 400 * M, ventaAnio: 2027, ventaMes: 3, owner: "own_1" },
        { id: "bod", n: "Bodega de prueba", tp: "Real Estate", va: 750 * M, vc: 500 * M, ventaAnio: 2027, ventaMes: 5, owner: "own_1" },
      ],
      deudas: [{ id: "hip", n: "Hipoteca del apartamento", mt: 300 * M, pg: 3 * M, la: "apto", owner: "own_1" }],
      usosCapital: { 2027: [
        { id: "u1", tipo: "deuda", ref: "id:hip", nombre: "Hipoteca del apartamento", monto: 300 * M, saldo: 300 * M, mes: 6, todo: true },
        { id: "u2", tipo: "invierte", nombre: "Fondo uno", monto: 400 * M, mes: 6, renta: 4 * M, cat: "Rendimiento" },
        { id: "u3", tipo: "invierte", nombre: "Fondo dos", monto: 100 * M, mes: 7, renta: 1 * M, cat: "Rendimiento" },
      ] },
    };
    const escrito = loDeAntes(u, 2028, fx);
    expect(escrito.lista.filter((e) => e.usoId).map((e) => e.usoId)).toEqual(["u2", "u3"]);          // «pagar la hipoteca» no cuenta
    expect(escrito.porUsarDe).toEqual([{ anio: 2027, monto: 550 * M }]);
    // El escenario conserva el apartamento: llegan 750 (la bodega) y la hipoteca vuelve. Las dos inversiones (500) caben.
    const plan = loDeAntes(u, 2028, fx, { conserva: ["apto"] });
    expect(plan.lista.filter((e) => e.usoId).map((e) => e.usoId)).toEqual(["u2", "u3"]);
    expect(plan.inv.filter((a) => a._delCapital).map((a) => a.n)).toEqual(["Fondo uno", "Fondo dos"]);
    expect(plan.rentas.map((i) => i.mensual).sort((a, b) => a - b)).toEqual([1 * M, 4 * M]);
    expect(plan.porUsarDe).toEqual([{ anio: 2027, monto: 250 * M, enEscenario: true }]);
    expect(plan.faltaDe).toEqual([]);
    expect(plan.sinCapital).toEqual([]);                 // nada de lo que contaba dejó de contar
    expect([...plan.deudaPagada.keys()]).toEqual([]);    // la hipoteca sigue (nadie la pagó en este escenario)
    expect(plan.idos.has("apto")).toBe(false); expect(plan.idos.has("bod")).toBe(true);
  });
  it("si lo que sí contaba ya no cabe, se sigue anulando el año (la regla de antes no cambia)", () => {
    const u = { ...base(),
      inv: [
        { id: "apto", n: "Apartamento de prueba", tp: "Real Estate", va: 600 * M, vc: 400 * M, ventaAnio: 2027, ventaMes: 3, owner: "own_1" },
        { id: "lote", n: "Lote de prueba", tp: "Lote", va: 200 * M, vc: 100 * M, ventaAnio: 2027, ventaMes: 5, owner: "own_1" },
      ],
      deudas: [],
      usosCapital: { 2027: [{ id: "u2", tipo: "invierte", nombre: "Fondo uno", monto: 700 * M, mes: 6, renta: 7 * M, cat: "Rendimiento" }] },
    };
    expect(loDeAntes(u, 2028, fx).lista.some((e) => e.usoId === "u2")).toBe(true);   // 700 de 800: cabe
    const plan = loDeAntes(u, 2028, fx, { conserva: ["apto"] });                      // quedan 200: no cabe
    expect(plan.lista.some((e) => e.usoId === "u2")).toBe(false);
    expect(plan.sinCapital).toEqual([{ tipo: "invierte", nombre: "Fondo uno", monto: 700 * M, anio: 2027, mes: 6 }]);
  });
  it("«pagar una deuda» que en el escenario igual queda pagada (ahora la paga la venta de su activo) no se lista como algo que dejó de contar", () => {
    // En Mi dinero: el lote se vende en febrero y con ese capital se paga en marzo el crédito del local; el local se vende en junio.
    const u = { ...base(),
      inv: [
        { id: "lote", n: "Lote de prueba", tp: "Lote", va: 200 * M, vc: 100 * M, ventaAnio: 2027, ventaMes: 2, owner: "own_1" },
        { id: "local", n: "Local de prueba", tp: "Real Estate", va: 500 * M, vc: 300 * M, ventaAnio: 2027, ventaMes: 6, owner: "own_1" },
      ],
      deudas: [{ id: "cre", n: "Credito del local", mt: 100 * M, pg: 2 * M, la: "local", owner: "own_1" }],
      usosCapital: { 2027: [{ id: "u1", tipo: "deuda", ref: "id:cre", nombre: "Credito del local", monto: 100 * M, saldo: 100 * M, mes: 3, todo: true }] },
    };
    const escrito = loDeAntes(u, 2028, fx);
    expect(escrito.lista.find((e) => e.usoId === "u1")).toMatchObject({ tipo: "paga", nombre: "Credito del local", mes: 3 });
    // El escenario conserva el lote: la primera venta del año pasa a ser la del local, en junio, y esa venta paga su crédito.
    const plan = loDeAntes(u, 2028, fx, { conserva: ["lote"] });
    expect(plan.lista.some((e) => e.usoId === "u1")).toBe(false);          // la decisión ya no corre…
    expect([...plan.deudaPagada.keys()].map((d) => d.n)).toEqual(["Credito del local"]); // …pero la deuda queda pagada, con la venta
    expect(plan.sinCapital).toEqual([]);                                    // así que no se dice que «dejó de contar»
  });
});
