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
