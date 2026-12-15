import { describe, it, expect } from "vitest";
import { vigenciaDe, tarifaAutorretencion, autorretencionAnual } from "../../src/lib/normaRetencion.js";

describe("retención por vigencia", () => {
  it("cada fecha usa su norma", () => {
    expect(vigenciaDe("2025-05-31").id).toBe("d242");
    expect(vigenciaDe("2025-06-01").id).toBe("d572");
    expect(vigenciaDe("2026-05-20").id).toBe("d242");
    expect(vigenciaDe("2026-07-01").id).toBe("d572");
    expect(vigenciaDe("2027-03-01").id).toBe("d572");
  });
  it("inmobiliarias 6810: 1,10 % con el 242 y 3,50 % con el 572", () => {
    expect(tarifaAutorretencion(6810, "2025-01-15").tasa).toBe(0.011);
    expect(tarifaAutorretencion(6810, "2026-08-01").tasa).toBe(0.035);
    expect(tarifaAutorretencion(1234, "2026-08-01")).toBeNull();
  });
  it("2026 reparte por días: 572 casi todo el año y 242 del 8 de mayo al 30 de junio", () => {
    const r = autorretencionAnual({ type: "juridica", ciiu: 6810 }, 1_000_000_000, 2026);
    expect(r.tramos.map((x) => x.tasa)).toEqual([0.035, 0.011, 0.035]);
    expect(r.tramos.reduce((a, x) => a + x.dias, 0)).toBe(365);
    expect(r.anual).toBeGreaterThan(30_000_000);
    expect(r.anual).toBeLessThan(35_000_000);
  });
  it("2027 todo con el 572; personas naturales no; tarifa propia y «no aplica» mandan", () => {
    expect(autorretencionAnual({ type: "juridica", ciiu: 6810 }, 100, 2027).anual).toBeCloseTo(3.5);
    expect(autorretencionAnual({ type: "natural", ciiu: 6810 }, 100, 2027).anual).toBe(0);
    expect(autorretencionAnual({ type: "juridica", ciiu: 6810, autorretencion: { tasa: 0.008 } }, 100, 2027).anual).toBeCloseTo(0.8);
    expect(autorretencionAnual({ type: "juridica", ciiu: 6810, autorretencion: { aplica: false } }, 100, 2027).anual).toBe(0);
    expect(autorretencionAnual({ type: "juridica" }, 100, 2027).origen).toBe("sin-ciiu");
  });
});
