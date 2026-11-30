import { describe, it, expect } from "vitest";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";
import { parteRecibe } from "../../src/components/InversionesModule.jsx";

// 29-nov-2026 (Santiago: "¿por qué se pone 11 %? si yo sé que me renta otro valor… ¿dónde pone uno lo que renta esa inversión para que
// tome el 22 %?… puse 22 en ambos… revise ese formulario, parece que no está bien").
describe("lo que la persona carga en Patrimonio manda", () => {
  const u = (extra) => ({ inflacionPct: 4, inv: [{ id: "ib", n: "PORTAFOLIO IBKR", tp: "Stocks", va: 100e6, ...extra }], ingresos: [], gas: {}, deu: [] });
  const crece = (r) => r.filas[2].porActivo.find((x) => x.id === "ib").valor / r.filas[1].porActivo.find((x) => x.id === "ib").valor - 1;
  it("«¿Cuánto sube el valor al año?» = 22 se respeta en acciones y fondos, no solo en propiedad raíz", () => {
    expect(crece(proyectarFuturo10(u({ valorizacionPct: 22 }), { sinAutomaticos: true }))).toBeCloseTo(0.22, 6);
  });
  it("sin ese dato, sigue el supuesto de la app; y lo que se corrija en la tabla manda sobre los dos", () => {
    const def = crece(proyectarFuturo10(u({}), { sinAutomaticos: true }));
    expect(def).toBeLessThan(0.2);                                                    // el supuesto, no su 22 %
    expect(crece(proyectarFuturo10(u({ valorizacionPct: 22 }), { sinAutomaticos: true, crecHoy: { ib: 15 } }))).toBeCloseTo(0.15, 6);
  });
  it("«Qué parte recibes: 0» es 0, no 100", () => {
    expect(parteRecibe("0")).toBe(0); expect(parteRecibe(0)).toBe(0); expect(parteRecibe("")).toBe(100); expect(parteRecibe(undefined)).toBe(100); expect(parteRecibe("40")).toBe(40);
  });
});
