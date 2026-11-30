import { describe, it, expect } from "vitest";
import { proyectarFuturo10, cuentaPorAnio, fotosPorAnio } from "../../src/lib/futuro10.js";

// 29-nov-2026 (Santiago: "en el modelo anterior era muy bueno eso de qué hacer con lo que sobra cada mes: uno podía repartir ese sobrante
// mensual en una inversión o incluso gasto… que pase al año siguiente todo completo no es tan así"). El reparto mensual vuelve a la tabla.
const user = { inflacionPct: 4, trm: 4200, inv: [{ id: "ib", n: "IBKR", tp: "Stocks", va: 140e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 60e6 }], gas: { Vida: [{ n: "Mercado", m: 40e6 }] }, deu: [{ id: "d1", n: "Crédito", mt: 300e6, pg: 2e6, tasa: 12 }] };
const corre = (cfg) => { const c = { sinAutomaticos: true, ...cfg }, r = proyectarFuturo10(user, c); return { r, cu: cuentaPorAnio(r, c, fotosPorAnio(user, c, r)) }; };
const val = (r, t, id) => (r.filas[t].porActivo.find((x) => x.id === id) || {}).valor;

describe("reparto de lo que sobra cada mes, en la tabla", () => {
  it("a una inversión: sube su valor en lo que se le manda en el año; a un gasto: se va; lo que no se reparte pasa al año siguiente", () => {
    const a = corre({}), b = corre({ mesReparto: { 2: [{ tipo: "inversion", id: "ib", mensual: 5e6 }, { tipo: "gasto", mensual: 3e6, nombre: "Viajes" }] } });
    const g = b.cu[1], rep = g.reparto;
    expect(rep.map((q) => Math.round(q.usado))).toEqual([60e6, 36e6]);
    expect(rep[1].nombre).toBe("Viajes");
    expect(val(b.r, 2, "ib") - val(a.r, 2, "ib")).toBeCloseTo(60e6, 0);
    expect(a.cu[1].pasa - g.pasa).toBeCloseTo(96e6, 0);                                  // la cuenta del año cierra
    expect(b.r.filas[2].patrimonio).toBeCloseTo(a.r.filas[2].patrimonio - 36e6, 0);    // solo el gasto sale del patrimonio
  });
  it("si se pide más de lo que sobra, reparte hasta donde alcance, en orden", () => {
    const { cu } = corre({ mesReparto: { 2: [{ tipo: "inversion", id: "ib", mensual: 1000e6 }, { tipo: "gasto", mensual: 5e6, nombre: "Viajes" }] } }), rep = cu[1].reparto;
    expect(rep[0].usado).toBeLessThan(rep[0].pedido); expect(rep[0].usado).toBeCloseTo(Math.max(0, cu[1].mes), 0); expect(rep[1].usado).toBe(0);
  });
  it("a una deuda: el abono mensual baja lo que se debe", () => {
    const a = corre({}), b = corre({ mesReparto: { 2: [{ tipo: "deuda", id: "d1", mensual: 4e6 }] } });
    expect(b.r.filas[2].deuda).toBeLessThan(a.r.filas[2].deuda - 40e6);
  });
});

// 29-nov-2026 (Santiago: "de lo que me sobra al mes destiné una parte para inversiones, y en «inviertes al año» no sale nada").
describe("el paso 3 cierra contando lo repartido de lo que sobra al mes", () => {
  it("traes + llega + sobra − pagos y gastos − inviertes = pasa", () => {
    const { cu } = corre({ mesReparto: { 1: [{ tipo: "inversion", id: "ib", mensual: 6e6 }, { tipo: "gasto", mensual: 2e6, nombre: "Viajes" }], 2: [{ tipo: "inversion", id: "ib", mensual: 5e6 }, { tipo: "deuda", id: "d1", mensual: 1e6 }] } });
    const rep = (x, f) => (x.reparto || []).filter(f).reduce((s, q) => s + q.usado, 0);
    [0, 1].forEach((j) => { const x = cu[j];
      const inv = (x.movido || 0) + rep(x, (q) => q.tipo === "inversion"), pagos = (x.comprometido || 0) + rep(x, (q) => q.tipo === "gasto" || q.tipo === "deuda");
      expect(rep(x, (q) => q.tipo === "inversion")).toBeGreaterThan(0);
      expect((x.antes || 0) + (x.llega || 0) + (x.flujo || 0) - pagos - inv).toBeCloseTo(x.pasa, 0); });
  });
});
