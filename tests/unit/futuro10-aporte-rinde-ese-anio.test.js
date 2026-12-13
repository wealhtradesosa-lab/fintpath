import { describe, it, expect } from "vitest";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";

const user = {
  trm: 4000,
  inv: [{ id: "pm", n: "PM", tp: "Real Estate", va: 5000000000, moneda: "COP", sim: true, renta: 0 }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", frecuencia: "mensual", mensual: 20000000, sim: true }],
  gas: { Vivienda: [{ c: "Vivir", m: 10000000, frecuencia: "mensual", sim: true }] },
};
const cfg = {
  sinAutomaticos: true,
  decisiones: { pm: { accion: "termina", desde: 3 } },
  nuevas: [{ anio: 2, fuente: "venta", monto: 1000000000, nombre: "BTG", preset: "rfLargo", pctRecibe: 100, rendimientoNomPct: 12 }],
  reinversiones: [{ activoId: "nueva_0", anio: 3, fuente: "venta", monto: 3000000000 }],
};

describe("lo que le metes a una inversión rinde desde ese año", () => {
  it("«Entra al mes» cuenta la renta del aporte el mismo año que lo muestra la inversión", () => {
    const r = proyectarFuturo10(user, cfg);
    for (const t of [2, 3, 4]) {
      const f = r.filas[t];
      const btg = (f.porActivo || []).find((a) => a.nombre === "BTG");
      expect(btg).toBeTruthy();
      const suma = (f.ingresosLab || []).reduce((s, x) => s + x.anual, 0) + Math.max(0, (f.laboral || 0) - (f.ingresosLab || []).reduce((s, x) => s + x.anual, 0))
        + (f.porActivo || []).filter((a) => a.renta > 0.5).reduce((s, a) => s + a.renta, 0) + (f.rentasSueltas || []).reduce((s, x) => s + x.renta, 0);
      expect(suma).toBeCloseTo(f.ingresos, -3);
    }
    const f3 = r.filas[3], btg3 = f3.porActivo.find((a) => a.nombre === "BTG");
    expect(btg3.renta).toBeGreaterThan(r.filas[2].porActivo.find((a) => a.nombre === "BTG").renta * 3);
  });
});
