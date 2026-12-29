// 29-dic-2026 — La nómina de una persona natural que pertenece a un activo con renta se resta de esa
// renta (Arts. 107 y 108 E.T.), en el motor y en la Calculadora. La que no pertenece a un activo no.
import { describe, it, expect } from "vitest";
import { estimarImpuesto } from "../../src/lib/taxCO.js";
import { costosConectados } from "../../src/lib/rentaDesdeDeclaracion.js";

const base = (gasto) => ({
  owners: [{ id: "o1", name: "P", type: "natural" }],
  inv: [{ id: "f1", n: "Finca", tp: "Real Estate", owner: "o1" }],
  ingresos: [{ id: "i1", owner: "o1", c: "Arriendo finca", fiscalCode: "NOL_ARRIENDO_INMUEBLE", m: 20000000, activoId: "f1" }],
  gas: gasto ? { "Nómina": [gasto] } : {},
});
const mayordomo = { c: "Mayordomo", owner: "o1", frecuencia: "variable", nomina: { salarioBasico: 1927746, claseRiesgo: 3 }, fiscalCode: "GAS_NAT_PERSONAL" };
const imp = (u) => estimarImpuesto(u, { añoGravable: 2027 }).detalle[0];

describe("Nómina conectada a un activo con renta", () => {
  it("motor: baja la renta no laboral y el impuesto", () => {
    const sin = imp(base(null)), con = imp(base({ ...mayordomo, activoId: "f1" }));
    expect(con.impBruto ?? con.impuesto).toBeLessThan(sin.impBruto ?? sin.impuesto);
  });
  it("motor: sin activo (empleado personal) no cambia el impuesto", () => {
    const sin = imp(base(null)), con = imp(base({ ...mayordomo }));
    expect(con.impBruto ?? con.impuesto).toBe(sin.impBruto ?? sin.impuesto);
  });
  it("motor: marcada como no deducible no cuenta", () => {
    const sin = imp(base(null)), con = imp(base({ ...mayordomo, activoId: "f1", fiscalCode: "GAS_JUR_NO_DEDUCIBLE" }));
    expect(con.impBruto ?? con.impuesto).toBe(sin.impBruto ?? sin.impuesto);
  });
  it("Calculadora: entra como costo deducible del arriendo de la finca", () => {
    const u = base({ ...mayordomo, activoId: "f1" });
    const cc = costosConectados(u, [{ id: "x", desde: "i1", tipo: "arriendo", monto: 240000000 }]);
    const g = cc.x.gastos.find((y) => y.nombre === "Mayordomo");
    expect(g.deducible).toBe(true);
    expect(g.anual).toBeGreaterThan(30000000);
  });
});

describe("Revisión Codex #259", () => {
  it("la nómina en USD se convierte a pesos con la TRM", () => {
    const usd = { c: "Mayordomo", owner: "o1", activoId: "f1", m: 1000, moneda: "USD", frecuencia: "mensual", fiscalCode: "GAS_NAT_PERSONAL" };
    const cop = { ...usd, m: 4000000, moneda: undefined };
    const u = (g) => ({ ...base(g), trm: 4000 });
    const a = estimarImpuesto(u(usd), { añoGravable: 2027 }).detalle[0];
    const b = estimarImpuesto(u(cop), { añoGravable: 2027 }).detalle[0];
    expect(a.impBruto ?? a.impuesto).toBeCloseTo(b.impBruto ?? b.impuesto, 0);
  });
  it("la nómina que ya restó de los honorarios no se resta otra vez del arriendo", () => {
    const conHon = (g) => ({ ...base(g), ingresos: [...base(g).ingresos, { id: "h1", owner: "o1", c: "Honorarios", fiscalCode: "LAB_HONORARIOS_CON_EMPLEADOS", m: 30000000 }] });
    const nom = { c: "Asistente", owner: "o1", activoId: "f1", m: 2000000, frecuencia: "mensual", fiscalCode: "GAS_HON_NOMINA_TERCEROS" };
    const sinVinculo = estimarImpuesto(conHon({ ...nom, activoId: undefined }), { añoGravable: 2027 }).detalle[0];
    const conVinculo = estimarImpuesto(conHon(nom), { añoGravable: 2027 }).detalle[0];
    expect(conVinculo.impBruto ?? conVinculo.impuesto).toBe(sinVinculo.impBruto ?? sinVinculo.impuesto);
  });
});
