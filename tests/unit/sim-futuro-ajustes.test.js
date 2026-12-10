import { describe, it, expect } from "vitest";
import { aplicarAjustes, montoTipicoFila } from "../../src/components/SimuladorFuturo.jsx";

const filas = [
  { key: "a", kind: "ing", meses: [0, 0, 0, 24, 24, 24, 24, 24, 24, 24, 24, 24] },
  { key: "b", kind: "gas", meses: Array(12).fill(20) },
];

describe("¿Y si…? del año entrante", () => {
  it("sin ajustes devuelve las mismas filas", () => {
    expect(aplicarAjustes(filas, {})).toBe(filas);
  });
  it("escala los 12 meses del ítem ajustado y deja los demás", () => {
    const r = aplicarAjustes(filas, { b: 0.5 });
    expect(r[1].meses.every((v) => v === 10)).toBe(true);
    expect(r[0]).toBe(filas[0]);
    expect(filas[1].meses[0]).toBe(20);
  });
  it("el monto típico promedia solo los meses con monto", () => {
    expect(montoTipicoFila(filas[0], [0, 1, 2, 3, 4])).toBe(24);
    expect(montoTipicoFila(filas[0], [0, 1])).toBe(0);
  });
});
