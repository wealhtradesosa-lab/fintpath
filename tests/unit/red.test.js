import { describe, it, expect } from "vitest";
import { red, titularDe, deducibleDe, marcarDeducible, marcarEnGastos, alertasRed } from "../../src/lib/red.js";
import { gastosGeneralesSociedad, costosConectados, listaVigente } from "../../src/lib/rentaDesdeDeclaracion.js";

const owners = [{ id: "L", name: "Lagoon", type: "juridica" }, { id: "S", name: "Sosa", type: "natural" }];
const inv = [{ id: "lote", n: "lote macarena", owner: "L", va: 410_000_000 }, { id: "orl", n: "Casa Orlando", va: 300_000, moneda: "USD" }, { id: "pm", n: "Puerto Madero", owner: "L", va: 9_500_000_000 }];
const u = {
  owners, inv, trm: 4000,
  ingresos: [{ id: "r1", nombre: "Renta Orlando", activoId: "orl", m: 2_000_000, frecuencia: "mensual", moneda: "USD" }, { id: "r2", nombre: "Renta PM", owner: "S", activoId: "pm", m: 10_000_000, frecuencia: "mensual" }],
  gas: {
    "Inmueble arrendado": [{ c: "administracion macarena", activoId: "lote", m: 500_000, frecuencia: "mensual" }],
    Servicios: [{ c: "LUZ FINCA", activoId: "pm", owner: "L", m: 1_000_000, frecuencia: "mensual", fiscalCode: "GAS_JUR_OPERATIVO" }],
    Vivienda: [{ c: "ARRIENDO", owner: "L", m: 10_000_000, frecuencia: "mensual", fiscalCode: "GAS_JUR_OPERATIVO" }],
    Honorarios: [{ c: "Contador", owner: "L", m: 1_000_000, frecuencia: "mensual", fiscalCode: "GAS_JUR_HONORARIOS_PROF" }],
    "Nómina": [{ c: "Secretaria", owner: "L", m: 2_000_000, frecuencia: "mensual", fiscalCode: "GAS_JUR_NOMINA" }],
  },
  estimadoRenta: { L: { generalesOn: { "Vivienda::ARRIENDO": true } } },
};
const lag = owners[0];

describe("red única: titular y deducible", () => {
  it("el gasto hereda el titular de su activo", () => {
    const t = titularDe(u.gas["Inmueble arrendado"][0], red(u));
    expect(t.id).toBe("L"); expect(t.heredado).toBe(true);
  });
  it("sin marca: activo con renta → sí; operativo → sí; familia o sin confirmar → no", () => {
    const r = red(u), de = (cat, i = 0, legacy) => deducibleDe(u.gas[cat][i], cat, { r, legacy });
    expect(de("Servicios")).toMatchObject({ deducible: true, origen: "activo" });       // de Puerto Madero, que renta
    expect(de("Inmueble arrendado")).toMatchObject({ deducible: true, origen: "operativo" }); // el lote no renta: cuenta por la categoría
    expect(de("Honorarios")).toMatchObject({ deducible: true, origen: "operativo" });
    expect(de("Vivienda")).toMatchObject({ deducible: false, origen: "confirmar" });
    expect(de("Nómina")).toMatchObject({ deducible: false, origen: "confirmar" });
    expect(de("Vivienda", 0, { generalesOn: { "Vivienda::ARRIENDO": true } })).toMatchObject({ deducible: true, origen: "calculadora" });
  });
  it("la marca del gasto manda sobre lo marcado antes en la calculadora", () => {
    const r = red(u), g = u.gas.Vivienda[0];
    const no = { ...g, ...marcarDeducible(g, "Vivienda", false) };
    expect(no.fiscalCode).toBe("GAS_JUR_NO_DEDUCIBLE"); expect(no.fiscalCodeAntes).toBe("GAS_JUR_OPERATIVO");
    expect(deducibleDe(no, "Vivienda", { r, legacy: { generalesOn: { "Vivienda::ARRIENDO": true } } })).toMatchObject({ deducible: false, origen: "gasto" });
    const si = { ...no, ...marcarDeducible(no, "Vivienda", true) };
    expect(si.fiscalCode).toBe("GAS_JUR_OPERATIVO"); expect(si.causalOk).toBe(true);
    expect(deducibleDe(si, "Vivienda", { r })).toMatchObject({ deducible: true, explicito: true, origen: "gasto" });
  });
  it("persona natural: informa, no se marca", () => {
    const r = red(u);
    expect(deducibleDe({ c: "Mercado", owner: "S", fiscalCode: "GAS_NAT_PERSONAL" }, "Alimentación", { r })).toMatchObject({ deducible: false, origen: "natural" });
  });
});

describe("la calculadora lee la misma regla", () => {
  it("generales: operativos solos, el resto apagado; lo marcado «no» en el gasto se lista apagado y no se resta", () => {
    const g = gastosGeneralesSociedad(u, lag, new Set(["pm"]), {});
    const de = (n) => g.items.find((x) => x.nombre === n);
    expect(de("Contador").on).toBe(true); expect(de("ARRIENDO").on).toBe(false); expect(de("Secretaria").on).toBe(false);
    const u2 = { ...u, gas: marcarEnGastos(u.gas, "Honorarios::Contador", false) };
    const g2 = gastosGeneralesSociedad(u2, lag, new Set(["pm"]), { "Honorarios::Contador": true });
    expect(g2.items.find((x) => x.nombre === "Contador")).toMatchObject({ on: false, origen: "gasto", anual: 12_000_000 });
    expect(g2.total).toBe(g.total - 12_000_000);
    const u3 = { ...u2, gas: marcarEnGastos(u2.gas, "Honorarios::Contador", true) };
    expect(gastosGeneralesSociedad(u3, lag, new Set(["pm"]), {}).total).toBe(g.total);
  });
  it("sin la lista armada desde Mi dinero (llamadas viejas) nada cambia: cuenta lo que el código deja restar", () => {
    const viejo = gastosGeneralesSociedad(u, lag, new Set(["pm"]));
    expect(viejo.items.every((x) => x.on)).toBe(true);
    expect(viejo.items.map((x) => x.nombre).sort()).toEqual(["ARRIENDO", "Contador", "Secretaria"]);
  });
  it("gastos de un activo: marcarlo «no» en el gasto lo saca de lo que se resta", () => {
    const uL = { ...u, ingresos: [{ id: "r2", nombre: "Renta PM", owner: "L", activoId: "pm", m: 10_000_000, frecuencia: "mensual" }] };
    const l = listaVigente(uL, lag, {});
    expect(costosConectados(uL, l, {}, {})[l[0].id].monto).toBe(12_000_000);
    const uNo = { ...uL, gas: marcarEnGastos(uL.gas, "Servicios::LUZ FINCA", false) };
    expect(costosConectados(uNo, l, {}, {})[l[0].id].monto).toBe(0);
  });
});

describe("conexiones por revisar", () => {
  it("sin titular, titular que choca, familia marcada deducible y moneda", () => {
    const a = alertasRed(u), tipos = a.map((x) => x.tipo);
    expect(tipos).toContain("sin-titular");
    expect(tipos).toContain("titular-choca");
    expect(a.find((x) => x.tipo === "personal-deducible")?.titulo).toMatch(/ARRIENDO/);
    expect(a.find((x) => x.tipo === "moneda")?.titulo).toMatch(/Casa Orlando/);
  });
});

describe("marcar desde la calculadora no toca los gastos de otra persona", () => {
  it("misma categoría y nombre en dos titulares: solo cambia el del titular pedido", () => {
    const gas = { Servicios: [{ c: "LUZ", owner: "L", fiscalCode: "GAS_JUR_OPERATIVO" }, { c: "LUZ", owner: "S", fiscalCode: "GAS_NAT_PERSONAL" }, { c: "LUZ", owner: "S", activoId: "pm", fiscalCode: "GAS_NAT_PERSONAL" }] };
    const porDueño = marcarEnGastos(gas, "Servicios::LUZ", false, { owner: "L" }).Servicios.map((g) => g.fiscalCode);
    expect(porDueño).toEqual(["GAS_JUR_NO_DEDUCIBLE", "GAS_NAT_PERSONAL", "GAS_NAT_PERSONAL"]);
    const porActivo = marcarEnGastos(gas, "Servicios::LUZ", false, { activoId: "pm" }).Servicios.map((g) => g.fiscalCode);
    expect(porActivo).toEqual(["GAS_JUR_OPERATIVO", "GAS_NAT_PERSONAL", "GAS_JUR_NO_DEDUCIBLE"]);
  });
});
