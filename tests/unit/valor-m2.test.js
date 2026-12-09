import { describe, it, expect } from "vitest";
import { valorPorM2, m2ParaGuardar } from "../../src/lib/valorM2.js";

describe("valor por metro cuadrado", () => {
  it("multiplica metros por valor del m²", () => {
    expect(valorPorM2("1200", "2500000")).toBe(3000000000);
    expect(valorPorM2(85.5, 4000000)).toBe(342000000);
  });
  it("devuelve 0 si falta un dato", () => {
    expect(valorPorM2("", "2500000")).toBe(0);
    expect(valorPorM2("100", "")).toBe(0);
  });
  it("solo guarda m2 en inmuebles y con los dos datos", () => {
    expect(m2ParaGuardar({ tipo: "Lote", m2: "1000", valorM2: "500000" })).toEqual({ m2: 1000, valorM2: 500000 });
    expect(m2ParaGuardar({ tipo: "Acciones", m2: "1000", valorM2: "500000" })).toEqual({ m2: undefined, valorM2: undefined });
    expect(m2ParaGuardar({ tipo: "Lote", m2: "1000", valorM2: "" })).toEqual({ m2: undefined, valorM2: undefined });
  });
});
