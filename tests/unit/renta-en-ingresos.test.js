// 9-dic-2026 (Santiago: "la renta sería un ingreso… que se vea lo que es el activo y su valorización y lo que es su renta cada año;
// si ese activo tiene gastos, los gastos se van para gastos"). En Mi futuro la renta de un activo va bruta en Ingresos, sus gastos
// conectados en Gastos y su valor en «Valor de tus activos». El flujo de caja no cambia.
import { describe, it, expect } from "vitest";
import { proyectarFuturo10, indexacionDe } from "../../src/lib/futuro10.js";
import { filasDelPlan } from "../../src/components/PlanTabla.jsx";

const u = { trm: 4200, inflacionPct: 4,
  inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 300e6 }, { id: "loc", n: "Local Laureles", tp: "Local Comercial", va: 600e6 }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 20e6 }, { nombre: "Arriendo local", categoria: "Arriendo", activoId: "loc", mensual: 5e6 }],
  gas: { Hogar: [{ c: "Mercado", m: 8e6 }], "Inmueble arrendado": [{ c: "Administración local", m: 1e6, activoId: "loc" }] } };

describe("Renta en Ingresos, gastos del activo en Gastos", () => {
  const r = proyectarFuturo10(u, {}), M = filasDelPlan(r);
  const loc = M.act.find((x) => x.id === "loc");
  it("el motor dice cuánto de gastos conectados va descontado en la renta", () => {
    expect(loc.v[0]).toBeCloseTo(4e6, -3);
    expect(loc.co[0]).toBeCloseTo(1e6, -3);
  });
  it("aparece una fila de gastos conectados del activo", () => {
    const g = M.gasAct.find((x) => x.deActivo === "loc");
    expect(g.nombre).toBe("Gastos conectados — Local Laureles");
    expect(g.v[0]).toBeCloseTo(1e6, -3);
  });
  it("ingresos y egresos suben lo mismo: el flujo de caja no cambia", () => {
    const F = r.filas.slice(1);
    F.forEach((f, j) => {
      expect(M.entra[j] - f.ingresos / 12).toBeCloseTo(loc.co[j], 0);
      expect(M.sale[j] - f.gastos / 12).toBeCloseTo(loc.co[j], 0);
      expect(M.queda[j]).toBeCloseTo(f.cf / 12, 0);
    });
  });
});

describe("Cambiar la renta desde la tabla: lo escrito es la renta antes de gastos", () => {
  // Lo que hace «Aplicar» en la opción B: la renta escrita (bruta) menos los gastos conectados de ese año se guarda neta.
  const r0 = proyectarFuturo10(u, {}), M0 = filasDelPlan(r0), loc0 = M0.act.find((x) => x.id === "loc");
  const j = 1, bruta = 6e6, gc = loc0.co[j], ix = Math.pow(1 + indexacionDe({}) / 100, j);
  const cfg = { rentasAnio: { loc: { [j + 1]: (bruta - gc) / ix } } };
  const r = proyectarFuturo10(u, cfg), M = filasDelPlan(r), loc = M.act.find((x) => x.id === "loc");
  it("los gastos conectados siguen en Gastos después del cambio", () => {
    const g = M.gasAct.find((x) => x.deActivo === "loc");
    expect(g.v[j]).toBeCloseTo(gc, -3);
  });
  it("Ingresos muestra la renta escrita y el flujo descuenta los gastos", () => {
    expect(loc.v[j] + loc.co[j]).toBeCloseTo(bruta, -3);
    expect(M.queda[j] - M0.queda[j]).toBeCloseTo((bruta - gc) - loc0.v[j], -3);
  });
});
