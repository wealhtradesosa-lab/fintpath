// 14-dic-2026 (Santiago: «uno en escenarios futuros debería poder con facilidad restablecer valores originales de cualquier
// inversión o gasto o egreso»; «que traiga el valor que tenía por los años que tenía»).
import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import { proyectarFuturo10, claveIngreso } from "../../src/lib/futuro10.js";
import PlanTabla from "../../src/components/PlanTabla.jsx";

const u = { trm: 4200, inflacionPct: 4,
  inv: [{ id: "pm", n: "Puerto Madero", tp: "Real Estate", va: 5000e6 }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 30e6 }], gas: { Hogar: [{ c: "Mercado", m: 20e6 }] } };
const kI = claveIngreso(u.ingresos, 0);
const html = (cfg) => renderToString(<PlanTabla user={u} r={proyectarFuturo10(u, cfg)} cfg={cfg} setCfg={() => {}} onDatos={() => {}} onIrPatrimonio={() => {}} todoAbierto />);

describe("Restablecer en Mi futuro a 10 años", () => {
  it("sin cambios no aparece", () => {
    const h = html({});
    expect(h).not.toContain("Cambiada en este escenario");
    expect(h).not.toContain("Restablecer como");
  });
  it("una inversión cambiada se marca y se puede restablecer", () => {
    const h = html({ rentasAnio: { pm: { 4: 0 } } });
    expect(h).toContain("Cambiada en este escenario");
    expect(h).toContain("Restablecer como en Patrimonio");
  });
  it("restablecer devuelve lo de la página en sus años", () => {
    const base = proyectarFuturo10(u, {}), cam = proyectarFuturo10(u, { ingresosTerminan: { [kI]: 5 }, ingresoHoy: { [kI]: 10e6 } });
    expect(cam.filas.map((f) => Math.round(f.ingresos || 0))).not.toEqual(base.filas.map((f) => Math.round(f.ingresos || 0)));
    const limpio = proyectarFuturo10(u, { ingresosTerminan: {}, ingresoHoy: {} });
    expect(limpio.filas.map((f) => Math.round(f.ingresos || 0))).toEqual(base.filas.map((f) => Math.round(f.ingresos || 0)));
  });
});
