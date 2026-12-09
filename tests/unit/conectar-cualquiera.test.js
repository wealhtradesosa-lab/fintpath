// 9-dic-2026 (Santiago: "donde sea uno esté, por ejemplo en activos, me permita relacionar un gasto existente o un
// ingreso existente, y poner fechas de inicio").
import { describe, it, expect } from "vitest";
import { disponiblesParaConectar, conexionesActivo } from "../../src/lib/conexionesActivo.js";
import { conectar, fijarInicio } from "../../src/lib/planActivo.js";

const user = {
  inv: [{ id: "a1", n: "Bodega" }, { id: "a2", n: "Local" }],
  ingresos: [{ nombre: "Arriendo bodega", mensual: 8e6, activoId: "a1" }, { nombre: "Honorarios", mensual: 5e6 }, { nombre: "Arriendo local", mensual: 4e6, activoId: "a2" }],
  gas: { Impuesto: [{ c: "Predial", m: 300000 }], Mantenimiento: [{ c: "Pintura", m: 100000, activoId: "a1" }] },
};
const deudas = [{ n: "Crédito constructor", mt: 500e6, pg: 9e6 }, { n: "Hipoteca local", mt: 100e6, pg: 2e6, la: "a2" }];

describe("conectar cualquier cosa que ya tienes", () => {
  it("lista lo suelto y lo de otros activos, no lo que ya es de este", () => {
    const d = disponiblesParaConectar(user, deudas, "a1");
    expect(d.ingresos.map((x) => x.nombre)).toEqual(["Honorarios", "Arriendo local"]);
    expect(d.ingresos[1].donde).toBe("hoy en Local");
    expect(d.gastos.map((x) => x.nombre)).toEqual(["Predial"]);
    expect(d.deudas.map((x) => x.nombre)).toEqual(["Crédito constructor", "Hipoteca local"]);
  });
  it("conectar y fijar desde qué año cuenta", () => {
    const [k1, gas] = conectar(user, deudas, "gasto", { cat: "Impuesto", idx: 0 }, "a1");
    expect(k1).toBe("gas");
    const [, gas2] = fijarInicio({ ...user, gas }, "gasto", { cat: "Impuesto", idx: 0 }, "2028", 2026);
    expect(gas2.Impuesto[0]).toMatchObject({ activoId: "a1", desdeAnio: 2028 });
    expect(conexionesActivo({ ...user, gas: gas2 }, deudas, "a1").gastos.find((x) => x.nombre === "Predial").cuando).toContain("desde 2028");
  });
  it("desde hoy borra el año de inicio", () => {
    const [, ing] = fijarInicio({ ingresos: [{ nombre: "X", desdeAnio: 2029 }] }, "ingreso", { k: 0 }, "", 2026);
    expect(ing[0].desdeAnio).toBeUndefined();
  });
});
