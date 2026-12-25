import { describe, it, expect } from "vitest";
import { listaVigente, costosConectados, gastosGeneralesSociedad, opcionesCostos } from "../../src/lib/rentaDesdeDeclaracion.js";

const lagoon = { id: "L", name: "Lagoon", type: "juridica" };
const u = {
  trm: 4000,
  inv: [{ id: "pm", n: "Puerto Madero", owner: "L", va: 100 }],
  ingresos: [{ id: "i1", nombre: "Renta PM", owner: "L", activoId: "pm", m: 10_000_000, frecuencia: "mensual", categoria: "Arriendo", sim: true }],
  gastos: {
    "Inmueble arrendado": [{ c: "Mayordomo", owner: "L", activoId: "pm", m: 1_000_000, frecuencia: "mensual", fiscalCode: "GAS_INMUEBLE_MANT" }],
    Vivienda: [{ c: "Arriendo casa", owner: "L", m: 10_000_000, frecuencia: "mensual", fiscalCode: "GAS_JUR_OPERATIVO" }],
    Honorarios: [{ c: "Contador", owner: "L", m: 500_000, frecuencia: "mensual", fiscalCode: "GAS_HON_PROFESIONAL" }],
  },
};

describe("declaración armada desde Mi dinero", () => {
  it("una sociedad toma la lista de sus ingresos registrados, conservando la retención escrita", () => {
    const base = listaVigente(u, lagoon, {});
    expect(base.length).toBeGreaterThan(0);
    const id = base[0].id;
    const l = listaVigente(u, lagoon, { lista2026: [{ id, retencion: 123 }] });
    expect(l[0].retencion).toBe(123);
    expect(l[0].desde).toBe("i1");
    // 25-dic-2026: los gastos escritos en el renglón se conservan (se ven en el campo y restan).
    const escrito = listaVigente(u, lagoon, { lista2026: [{ id, costos: 999, perCostos: "anual" }] });
    expect(escrito[0].costos).toBe(999);
    expect(escrito[0].perCostos).toBe("anual");
    expect(listaVigente(u, lagoon, { lista2026: [{ id, costos: "" }] })[0].costos).toBeUndefined();
  });
  it("a mano, la sociedad conserva su lista", () => {
    expect(listaVigente(u, lagoon, { manual: true, lista2026: [{ id: "x", monto: 1 }] })).toEqual([{ id: "x", monto: 1 }]);
  });
  it("un gasto marcado no deducible no resta", () => {
    const l = listaVigente(u, lagoon, {});
    const con = costosConectados(u, l, {}, {});
    const sin = costosConectados(u, l, {}, { "Inmueble arrendado::Mayordomo": true });
    expect(con[l[0].id].monto).toBeGreaterThan(0);
    expect(sin[l[0].id].monto).toBe(0);
  });
  it("los generales de la familia vienen apagados; se prenden a mano", () => {
    const g = gastosGeneralesSociedad(u, lagoon, new Set(["pm"]), {});
    expect(g.items.find((x) => x.nombre === "Arriendo casa").on).toBe(false);
    expect(g.items.find((x) => x.nombre === "Contador").on).toBe(true);
    const g2 = gastosGeneralesSociedad(u, lagoon, new Set(["pm"]), { "Vivienda::Arriendo casa": true });
    expect(g2.total).toBeGreaterThan(g.total);
  });
  it("opcionesCostos activa el modo Mi dinero para sociedades", () => {
    const resp = { lista2026: listaVigente(u, lagoon, {}) };
    expect(opcionesCostos(u, resp, lagoon).desdeMiDinero).toBe(true);
  });
});
