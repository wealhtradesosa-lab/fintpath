// 25-dic-2026 (Santiago: «le puse a los impuestos de Lagoon unos gastos como de 650 MM pero no lo aplica a la
// proyección de 2027… poniendo esos gastos me ahorro como 227 MM en impuestos… y no se ve aplicado»).
import { describe, it, expect } from "vitest";
import { listaVigente, opcionesCostos, estimarDesdeDeclaracion, gastosGeneralesSociedad } from "../../src/lib/rentaDesdeDeclaracion.js";
import { calibracionReferente } from "../../src/lib/impuestoReferente.js";

const lagoon = { id: "L", name: "Inversiones Lagoon", type: "juridica",
  declaraciones: [{ tipo: "F110", anoGravable: 2025, renglones: { ingresosBrutos: 92_900_000, costosDeducciones: 92_489_000, rentaLiquidaGravable: 411_000, impuestoCalculado: 144_000, impuestoNeto: 144_000, saldoPagar: 198_000 } }] };
const u = {
  trm: 4000, owners: [lagoon],
  inv: [{ id: "lh", n: "Lake House", owner: "L" }],
  ingresos: [
    { id: "rf", nombre: "FONDO RAPICREDIT", owner: "L", m: 39_900_000, frecuencia: "mensual", categoria: "Intereses", sim: true },
    { id: "ar", nombre: "RENTA LAKE HOUSE", owner: "L", activoId: "lh", m: 54_600_000, frecuencia: "mensual", categoria: "Arriendo", sim: true },
  ],
  gastos: {},
};
const calcular = (resp) => {
  const r = { ...resp }; const l = listaVigente(u, lagoon, r); if (l) r.lista2026 = l;
  return estimarDesdeDeclaracion(lagoon, r, opcionesCostos(u, r, lagoon));
};

describe("Lagoon: gastos escritos en la calculadora", () => {
  const base = listaVigente(u, lagoon, {});
  const idAr = base.find((x) => x.desde === "ar").id;

  it("650 MM escritos en «Gastos de este ingreso» se conservan y bajan el impuesto ~227 MM", () => {
    const sin = calcular({});
    const con = calcular({ lista2026: base.map((x) => (x.id === idAr ? { ...x, costos: 650_000_000 } : x)) });
    expect(con.renta).toBeLessThan(sin.renta);
    expect(sin.renta - con.renta).toBeCloseTo(650_000_000 * 0.35, -5); // 227,5 MM
  });

  it("en una sociedad, lo que un renglón gasta de más resta de los otros ingresos", () => {
    const idRf = base.find((x) => x.desde === "rf").id;
    const sin = calcular({});
    // 800 MM de gastos en el arriendo (que renta 655 MM): los 145 MM de más restan de los intereses.
    const con = calcular({ lista2026: base.map((x) => (x.id === idAr ? { ...x, costos: 800_000_000 } : x)) });
    expect(sin.base - con.base).toBeCloseTo(800_000_000, -3);
    expect(idRf).toBeTruthy();
  });

  it("la proyección del año siguiente (simuladores) usa los mismos gastos", () => {
    const sinCal = calibracionReferente({ ...u, estimadoRenta: {} }, { modo: "estimado" })["Inversiones Lagoon"];
    const est = { L: { lista2026: base.map((x) => (x.id === idAr ? { ...x, costos: 650_000_000 } : x)) } };
    const conCal = calibracionReferente({ ...u, estimadoRenta: est }, { modo: "estimado" })["Inversiones Lagoon"];
    expect(sinCal.renta - conCal.renta).toBeCloseTo(650_000_000 * 0.35, -5);
  });

  it("un gasto de la sociedad en Gastos sin código fiscal ya no se esconde: se lista y decide la regla", () => {
    const u2 = { ...u, gastos: { Honorarios: [{ c: "Asesoría", owner: "L", m: 10_000_000, frecuencia: "mensual" }], Familia: [{ c: "Colegio", owner: "L", m: 5_000_000, frecuencia: "mensual" }] } };
    const g = gastosGeneralesSociedad(u2, lagoon, new Set(), {});
    expect(g.items.map((x) => x.nombre).sort()).toEqual(["Asesoría", "Colegio"]);
    // Un código que no deja restar (personal) se lista apagado aunque la categoría sea operativa; se prende a mano.
    const u3 = { ...u, gastos: { Impuesto: [{ c: "Predial casa", owner: "L", m: 1_000_000, frecuencia: "mensual", fiscalCode: "IMP_VEHICULAR_PERSONAL" }, { c: "Predial bodega", owner: "L", m: 2_000_000, frecuencia: "mensual" }] } };
    const g3 = gastosGeneralesSociedad(u3, lagoon, new Set(), {});
    expect(g3.items.find((x) => x.nombre === "Predial casa").on).toBe(false);
    expect(g3.items.find((x) => x.nombre === "Predial bodega").on).toBe(true);
    expect(g3.total).toBe(24_000_000);
    expect(gastosGeneralesSociedad(u3, lagoon, new Set(), { "Impuesto::Predial casa": true }).total).toBe(36_000_000);
    // Sin generalesOn (llamada vieja) se mantiene como antes: solo lo que el código deja restar.
    expect(gastosGeneralesSociedad(u2, lagoon, new Set(), null).items).toEqual([]);
  });
});

describe("Lagoon: el pago de la declaración en el año entrante lleva los gastos de sus activos", () => {
  it("con una lista guardada vieja (sin unir a sus ingresos), las cuotas de mayo y julio igual restan los gastos del activo", async () => {
    const { pagosDeclaracion } = await import("../../src/lib/impuestoReferente.js");
    const conGastos = { ...u, gastos: { "Inmueble arrendado": [{ c: "Remodelación y mantenimiento", owner: "L", activoId: "lh", m: 650_000_000 / 12, frecuencia: "mensual", fiscalCode: "GAS_INMUEBLE_MANT", sim: true }] } };
    // Lo que quedó guardado de una versión anterior de la calculadora: renglones escritos sin «desde».
    const vieja = { L: { lista2026: [{ id: "a", nombre: "FONDO RAPICREDIT", tipo: "capital", monto: 478_800_000 }, { id: "b", nombre: "RENTA LAKE HOUSE", tipo: "arriendo", monto: 655_200_000 }] } };
    const sin = calibracionReferente({ ...u, estimadoRenta: vieja }, { modo: "estimado" })["Inversiones Lagoon"];
    const con = calibracionReferente({ ...conGastos, estimadoRenta: vieja }, { modo: "estimado" })["Inversiones Lagoon"];
    // Lo que muestra la Calculadora (misma lista rearmada desde Mi dinero).
    const r = { ...vieja.L }; r.lista2026 = listaVigente(conGastos, lagoon, r);
    const calc = estimarDesdeDeclaracion(lagoon, r, opcionesCostos(conGastos, r, lagoon));
    expect(con.totalAlDeclarar).toBeCloseTo(calc.totalAlDeclarar, -3);
    expect(sin.totalAlDeclarar - con.totalAlDeclarar).toBeGreaterThan(200_000_000);
    const pago = pagosDeclaracion([lagoon], { "Inversiones Lagoon": con }, [], 2026);
    expect(pago.porMes[4] + pago.porMes[6]).toBeCloseTo(calc.totalAlDeclarar, -3); // mayo + julio
  });
});

describe("Lagoon: estrategias marcadas «Lo voy a hacer» (Oportunidades para pagar menos)", () => {
  it("650 MM en «Gastos e inversiones causados antes del 31 de diciembre» bajan el impuesto, el anticipo y las cuotas del año entrante", async () => {
    const { oportunidades, aplicarEstrategias } = await import("../../src/lib/rentaDesdeDeclaracion.js");
    const r = {}; r.lista2026 = listaVigente(u, lagoon, r);
    const e = estimarDesdeDeclaracion(lagoon, r, opcionesCostos(u, r, lagoon));
    const op = oportunidades(lagoon, e).find((o) => !o.info && /31 de diciembre/i.test(o.titulo));
    expect(op).toBeTruthy();
    const estr = { [op.id]: { on: true, v: 650_000_000 } };
    const eV = aplicarEstrategias(lagoon, e, estr);
    expect(eV.ahorroEstrategias).toBeCloseTo(650_000_000 * 0.35, -3);
    expect(e.renta - eV.renta).toBeCloseTo(650_000_000 * 0.35, -3);
    expect(eV.anticipoSiguiente).toBeLessThan(e.anticipoSiguiente); // el anticipo también baja (Art. 807)
    expect(eV.totalAlDeclarar).toBeLessThan(e.totalAlDeclarar - 227_000_000);
    // El año entrante usa lo mismo
    const est = { L: { estr } };
    const sin = calibracionReferente({ ...u, estimadoRenta: {} }, { modo: "estimado" })["Inversiones Lagoon"];
    const con = calibracionReferente({ ...u, estimadoRenta: est }, { modo: "estimado" })["Inversiones Lagoon"];
    expect(con.totalAlDeclarar).toBeCloseTo(eV.totalAlDeclarar, -3);
    expect(sin.totalAlDeclarar - con.totalAlDeclarar).toBeGreaterThan(227_000_000);
    expect(con.ahorroEstrategias).toBeCloseTo(650_000_000 * 0.35, -3);
  });
  it("sin estrategias marcadas, nada cambia", async () => {
    const { aplicarEstrategias } = await import("../../src/lib/rentaDesdeDeclaracion.js");
    const r = {}; r.lista2026 = listaVigente(u, lagoon, r);
    const e = estimarDesdeDeclaracion(lagoon, r, opcionesCostos(u, r, lagoon));
    expect(aplicarEstrategias(lagoon, e, {})).toBe(e);
  });
});
