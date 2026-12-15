import { describe, it, expect } from "vitest";
import { red, titularDe, deducibleDe, marcarDeducible, marcarEnGastos, alertasRed, resolverAlerta, resolverVarias } from "../../src/lib/red.js";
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
  const u5 = { ...u, gas: { ...u.gas, Impuesto: [{ c: "Predial lote macarena", m: 100_000, frecuencia: "mensual" }] } };
  const tipos = (x) => alertasRed(x).map((a) => a.tipo);
  const una = (x, tipo) => alertasRed(x).find((a) => a.tipo === tipo);
  const con = (x, cambios) => ({ ...x, ...cambios });

  it("detecta los cinco casos, con lo necesario para mostrarlos", () => {
    const a = alertasRed(u5);
    expect(a.find((x) => x.tipo === "sin-titular")).toMatchObject({ nombre: "Casa Orlando", activoId: "orl", valor: 1_200_000_000 });
    expect(a.find((x) => x.tipo === "titular-choca")).toMatchObject({ item: "ingreso", nombre: "Renta PM", de: "Sosa", del: "Lagoon", activo: "Puerto Madero" });
    expect(a.find((x) => x.tipo === "suelto")).toMatchObject({ item: "gasto", nombre: "Predial lote macarena", sugiere: "lote", sugiereNombre: "lote macarena" });
    expect(a.find((x) => x.tipo === "personal-deducible")).toMatchObject({ nombre: "ARRIENDO", cat: "Vivienda", titular: "Lagoon", anual: 120_000_000 });
    expect(a.find((x) => x.tipo === "moneda")).toMatchObject({ nombre: "Casa Orlando", valor: 1_200_000_000 });
    // Lo confirmado en el propio gasto, lo operativo y lo que es de un activo con renta no se pregunta.
    expect(a.filter((x) => x.tipo === "personal-deducible").length).toBe(1);
  });
  it("«No aplica (exterior)» es un titular válido: no es un activo sin titular", () => {
    const x = con(u5, resolverAlerta(u5, una(u5, "sin-titular"), "titular", "na"));
    expect(x.inv.find((a) => a.id === "orl").owner).toBe("na");
    expect(tipos(x)).not.toContain("sin-titular");
    expect(resolverAlerta(u5, una(u5, "sin-titular"), "titular", "no-existe")).toBeNull();
  });
  it("un activo «No aplica (exterior)» con un ingreso de una persona no es un titular distinto (y no rompe la lista)", () => {
    // Un activo que no se declara aquí puede dejarle un ingreso a un residente, que sí lo declara.
    const x = { ...u5, inv: u5.inv.map((a) => (a.id === "pm" ? { ...a, owner: "na" } : a)) };
    expect(() => alertasRed(x)).not.toThrow();
    expect(tipos(x)).not.toContain("titular-choca");
  });
  it("el ingreso toma el titular de su activo", () => {
    const x = con(u5, resolverAlerta(u5, una(u5, "titular-choca"), "pasar"));
    expect(x.ingresos.find((i) => i.id === "r2").owner).toBe("L");
    expect(tipos(x)).not.toContain("titular-choca");
  });
  it("un gasto que pasa de una persona a una sociedad suelta su código fiscal de persona", () => {
    const u6 = { ...u5, gas: { ...u5.gas, Servicios: [{ c: "LUZ FINCA", activoId: "pm", owner: "S", m: 1_000_000, frecuencia: "mensual", fiscalCode: "GAS_NAT_PERSONAL" }] } };
    const al = alertasRed(u6).find((a) => a.tipo === "titular-choca" && a.item === "gasto");
    const g = con(u6, resolverAlerta(u6, al, "pasar")).gas.Servicios[0];
    expect(g.owner).toBe("L"); expect(g.fiscalCode).toBeUndefined();
  });
  it("conectar un suelto: queda con su activo y, si no tenía titular, con el del activo", () => {
    const x = con(u5, resolverAlerta(u5, una(u5, "suelto"), "conectar", "lote"));
    expect(x.gas.Impuesto[0]).toMatchObject({ activoId: "lote", owner: "L" });
    expect(tipos(x)).not.toContain("suelto");
    const libre = con(u5, resolverAlerta(u5, una(u5, "suelto"), "libre"));
    expect(libre.gas.Impuesto[0].sinActivo).toBe(true);
    expect(tipos(libre)).not.toContain("suelto");
  });
  it("gasto personal restado en una sociedad: «no» lo marca en el gasto y retira la marca de la calculadora; «sí» lo confirma", () => {
    const al = una(u5, "personal-deducible");
    const no = con(u5, resolverAlerta(u5, al, "no"));
    expect(no.gas.Vivienda[0].fiscalCode).toBe("GAS_JUR_NO_DEDUCIBLE");
    expect(no.estimadoRenta.L.generalesOn).toEqual({});
    expect(tipos(no)).not.toContain("personal-deducible");
    const si = con(u5, resolverAlerta(u5, al, "si"));
    expect(si.gas.Vivienda[0]).toMatchObject({ fiscalCode: "GAS_JUR_OPERATIVO", causalOk: true });
    expect(tipos(si)).not.toContain("personal-deducible");
  });
  it("«Está bien así» no vuelve a preguntar; varias a la vez se aplican una sobre otra", () => {
    const ok = con(u5, resolverAlerta(u5, una(u5, "moneda"), "ok"));
    expect(ok.auditDismissed).toEqual(["mo:orl"]);
    expect(tipos(ok)).not.toContain("moneda");
    const u7 = { ...u5, gas: { ...u5.gas, "Educación": [{ c: "COLEGIO", owner: "L", m: 1_000_000, frecuencia: "mensual", fiscalCode: "GAS_JUR_CAPACITACION" }] }, estimadoRenta: { L: { generalesOn: { "Vivienda::ARRIENDO": true, "Educación::COLEGIO": true } } } };
    const pd = alertasRed(u7).filter((a) => a.tipo === "personal-deducible");
    expect(pd.length).toBe(2);
    const x = con(u7, resolverVarias(u7, pd, "no"));
    expect(x.gas.Vivienda[0].fiscalCode).toBe("GAS_JUR_NO_DEDUCIBLE"); expect(x.gas["Educación"][0].fiscalCode).toBe("GAS_JUR_NO_DEDUCIBLE");
    expect(x.estimadoRenta.L.generalesOn).toEqual({});
    expect(tipos(x)).not.toContain("personal-deducible");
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
