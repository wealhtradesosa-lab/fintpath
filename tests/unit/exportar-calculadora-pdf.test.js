import { describe, it, expect } from "vitest";
import { AVISO_CALCULADORA } from "../../src/lib/exportarCalculadoraPDF.js";
import { AVISO_NO_ASESORIA } from "../../src/lib/avisoLegal.js";

describe("exportar calculadora a PDF", () => {
  // 13-dic-2026: el aviso es el único de la plataforma. «Recomendación» solo aparece negada
  // («nada… es asesoría ni recomendación»), como lo pidió Santiago; nunca como consejo.
  it("usa el aviso único de no asesoría", () => {
    expect(AVISO_CALCULADORA).toBe(AVISO_NO_ASESORIA.es);
    expect(AVISO_CALCULADORA).toMatch(/Nada de lo que ves es asesoría ni recomendación/);
    expect(AVISO_CALCULADORA).toMatch(/asesor experto/);
    expect(AVISO_CALCULADORA.replace(/ni recomendación/, "")).not.toMatch(/recomend/i);
  });
});
