// 29-nov-2026 (Santiago: "cómo que no alcanza para vivir si tengo varias inversiones rentando, Cibest, BTG").
// Cuando un año no alcanza y se acaba la liquidez, el plan retira de las inversiones nuevas financieras
// antes de declarar que falta. Lo retirado queda en la fila (retiros) y deja de rentar.
import { describe, it, expect } from "vitest";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";

const user = {
  inv: [{ id: "caja", n: "Cuenta", tp: "Cash", va: 50e6, vc: 50e6 }],
  ingresos: [{ categoria: "Salario", mensual: 10e6 }],
  gas: { Hogar: [{ mensual: 40e6 }] }, deu: [], trm: 4000,
};
const conFondo = { nuevas: [{ anio: 1, monto: 3000e6, fuente: "nuevo", nombre: "BTG", preset: "rfLargo", pctRecibe: 0, rendimientoNomPct: 12 }] };

describe("lo que falta para vivir sale de tus fondos", () => {
  it("sin fondos: la falta queda sin cubrir", () => {
    const r = proyectarFuturo10(user, {});
    expect(r.filas.some((f) => f.faltaSinCubrir > 0)).toBe(true);
  });
  it("con un fondo grande: se retira de él y no queda falta sin cubrir", () => {
    const r = proyectarFuturo10(user, conFondo);
    const malos = r.filas.filter((f) => f.anio > 0 && f.faltaSinCubrir > 0.5);
    expect(malos).toEqual([]);
    const conRetiro = r.filas.filter((f) => (f.retiros || []).some((x) => x.nombre === "BTG" && x.monto > 0));
    expect(conRetiro.length).toBeGreaterThan(0);
  });
  it("lo retirado baja el valor del fondo frente a no retirar", () => {
    const sinFalta = proyectarFuturo10({ ...user, gas: { Hogar: [{ mensual: 5e6 }] } }, conFondo);
    const conFalta = proyectarFuturo10(user, conFondo);
    expect(conFalta.filas.at(-1).patrimonio).toBeLessThan(sinFalta.filas.at(-1).patrimonio);
  });
});
