import { describe, it, expect } from "vitest";
import { crecimientoDefault, supuestosF10 } from "../../src/lib/futuro10.js";

// 6-dic-2026: una inversión con su tasa en Patrimonio que no te paga (recibes 0 %) crece a esa tasa.
const esc = { inflacionPct: 4 };
describe("crecimientoDefault con la tasa de Patrimonio", () => {
  it("sin renta que te llegue, crece a su tasa", () => { expect(crecimientoDefault({ tp: "ETF", tasa: 22, va: 40000 }, esc, supuestosF10(), 0)).toBeCloseTo(0.22, 6); });
  it("si te paga la renta, el valor solo sigue la inflación", () => { expect(crecimientoDefault({ tp: "ETF", tasa: 22, va: 40000 }, esc, supuestosF10(), 1e6)).toBeCloseTo(0.04, 6); });
  it("lo que escribiste en «¿Cuánto sube el valor al año?» manda", () => { expect(crecimientoDefault({ tp: "ETF", tasa: 22, valorizacionPct: 10 }, esc, supuestosF10(), 0)).toBeCloseTo(0.10, 6); });
});
