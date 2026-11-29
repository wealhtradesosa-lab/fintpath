// 29-nov-2026 (Santiago: "cómo que no alcanza si tengo varias inversiones rentando, Cibest, BTG" y luego
// "no me gusta que retire o mueva fondos sin que sea una decisión que tome el usuario").
// El plan nunca retira de tus inversiones por su cuenta: anota la falta (faltaSinCubrir). Si tú decides
// retirar de un fondo ese año (cfg.retirosActivos), la falta se cubre.
import { describe, it, expect } from "vitest";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";

const user = {
  inv: [{ id: "caja", n: "Cuenta", tp: "Cash", va: 50e6, vc: 50e6 }],
  ingresos: [{ categoria: "Salario", mensual: 10e6 }],
  gas: { Hogar: [{ mensual: 40e6 }] }, deu: [], trm: 4000,
};
const fondo = { nuevas: [{ anio: 1, monto: 3000e6, fuente: "nuevo", nombre: "BTG", preset: "rfLargo", pctRecibe: 0, rendimientoNomPct: 12 }] };

describe("lo que falta para vivir: el plan no toca tus fondos solo", () => {
  it("con un fondo grande, igual anota la falta y no retira", () => {
    const r = proyectarFuturo10(user, fondo);
    const f2 = r.filas.find((f) => f.anio === 2);
    expect(f2.faltaSinCubrir).toBeGreaterThan(0);
    expect(f2.retiros).toBeUndefined();
  });
  it("si decides retirar de BTG ese año, la falta de ese año se cubre", () => {
    const sin = proyectarFuturo10(user, fondo).filas.find((f) => f.anio === 2);
    const con = proyectarFuturo10(user, { ...fondo, retirosActivos: { nueva_0: { 2: sin.faltaSinCubrir * 1.2 } } }).filas.find((f) => f.anio === 2);
    expect(con.faltaSinCubrir).toBeLessThan(0.5);
  });
});
