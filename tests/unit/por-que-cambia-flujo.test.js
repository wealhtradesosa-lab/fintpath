// 10-dic-2026 (Santiago: "en 2029 no me da para vivir y no es claro identificar por qué; me dice que genero −32 MM al mes").
import { describe, it, expect } from "vitest";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";
import { filasDelPlan, porQueCambiaFlujo } from "../../src/components/PlanTabla.jsx";

const u = { trm: 4200, inflacionPct: 4,
  inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 300e6 }, { id: "loc", n: "Local Laureles", tp: "Local Comercial", va: 600e6 }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 20e6 }, { nombre: "Arriendo local", categoria: "Arriendo", activoId: "loc", mensual: 5e6 }],
  gas: { Hogar: [{ c: "Mercado", m: 8e6 }], "Inmueble arrendado": [{ c: "Administración local", m: 1e6, activoId: "loc" }] } };

describe("¿Por qué cambia tu flujo en un año?", () => {
  const r = proyectarFuturo10(u, { decisiones: { loc: { accion: "termina", desde: 3 } } }), M = filasDelPlan(r);
  const d = porQueCambiaFlujo(M, 2);
  it("el año en que vendes el local, la partida más grande es su renta, que deja de entrar", () => {
    expect(d.partidas[0].nombre).toBe("Renta — Local Laureles");
    expect(d.partidas[0].ahora).toBeLessThan(1);
    expect(d.partidas[0].efecto).toBeLessThan(0);
  });
  it("sus gastos conectados también dejan de salir y suman a favor", () => {
    const g = d.partidas.find((q) => q.nombre === "Gastos conectados — Local Laureles");
    expect(g && g.efecto).toBeGreaterThan(0);
  });
  it("las partidas y el resto suman exactamente el cambio del flujo del año", () => {
    const suma = d.partidas.reduce((t, q) => t + q.efecto, 0) + d.resto;
    expect(suma).toBeCloseTo(d.cambio, 0);
    expect(d.cambio).toBeCloseTo((M.queda[2] - M.queda[1]) * 12, 0);
  });
  it("no explica el primer año", () => { expect(porQueCambiaFlujo(M, 0)).toBeNull(); });
});

describe("En pesos de hoy, el cambio coincide con la diferencia de los saldos mostrados", () => {
  const r = proyectarFuturo10(u, {}), M = filasDelPlan(r);
  it("deflacta cada año antes de comparar", () => {
    const defl = (k) => Math.pow(1.04, k);
    const d = porQueCambiaFlujo(M, 2, defl);
    expect(d.cambio).toBeCloseTo(d.ahora - d.antes, 0);
    expect(d.ahora).toBeCloseTo(M.queda[2] * 12 / defl(2), 0);
    expect(d.partidas.reduce((t, q) => t + q.efecto, 0) + d.resto).toBeCloseTo(d.cambio, 0);
  });
});
