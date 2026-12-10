// 10-dic-2026 (Santiago: "conservo Puerto Madero, que vale mucho, y el escenario no crece mucho; ¿no se tiene en cuenta la valorización?").
import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import { proyectarFuturo10, desglosePatrimonio } from "../../src/lib/futuro10.js";
import PlanTabla from "../../src/components/PlanTabla.jsx";

const base = (val) => ({ trm: 4200, inflacionPct: 4,
  inv: [{ id: "pm", n: "Puerto Madero", tp: "Real Estate", va: 5000e6, ...(val != null ? { valorizacionPct: val } : {}) }, { id: "cu", n: "Cuenta", tp: "Cash", va: 200e6 }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 30e6 }], gas: { Hogar: [{ c: "Mercado", m: 20e6 }] } });

describe("La valorización de las propiedades se ve", () => {
  it("con el supuesto (solo inflación), la propiedad no suma nada por encima de la inflación", () => {
    const d = desglosePatrimonio(proyectarFuturo10(base(null), {}));
    expect(d.hayPropiedades).toBe(true);
    expect(Math.abs(d.propiedadesReal)).toBeLessThan(1e6);
  });
  it("con 6 % escrito en Patrimonio, suma lo que sube por encima de la inflación", () => {
    const d = desglosePatrimonio(proyectarFuturo10(base(6), {}));
    expect(d.propiedadesReal).toBeGreaterThan(500e6);
  });
  it("la tabla dice a qué tasa se valoriza y de dónde sale", () => {
    const u = base(null), r = proyectarFuturo10(u, {});
    const html = renderToString(<PlanTabla user={u} r={r} cfg={{}} setCfg={() => {}} onIrPatrimonio={() => {}} />);
    expect(html).toContain("Se valoriza 4 % al año");
    expect(html).toContain("supuesto de la app: solo la inflación");
    expect(html).toContain("Cambiarla en Patrimonio");
    const u2 = base(6), html2 = renderToString(<PlanTabla user={u2} r={proyectarFuturo10(u2, {})} cfg={{}} setCfg={() => {}} />);
    expect(html2).toContain("Se valoriza 6 % al año");
    expect(html2).toContain("lo que escribiste en Patrimonio");
  });
});

describe("Revisión Codex PR 212", () => {
  it("si el escenario cambia la tasa, la tabla dice que viene del escenario", () => {
    const u = base(null), r = proyectarFuturo10(u, { crecHoy: { pm: 8 } });
    const html = renderToString(<PlanTabla user={u} r={r} cfg={{ crecHoy: { pm: 8 } }} setCfg={() => {}} onIrPatrimonio={() => {}} />);
    expect(html).toContain("Se valoriza 8 % al año");
    expect(html).toContain("lo que pusiste en este escenario");
  });
  it("lo que se manda a la propiedad al cerrar el año no cuenta como pérdida por inflación", () => {
    const u = base(null), r = proyectarFuturo10(u, { sobraDestinos: [{ id: "pm", pct: 100 }] });
    const d = desglosePatrimonio(r);
    expect(Math.abs(d.propiedadesReal)).toBeLessThan(1e6);
  });
});
