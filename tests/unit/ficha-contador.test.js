import { describe, it, expect } from "vitest";
import { RESPUESTAS_DEFAULT, estimarDesdeDeclaracion, oportunidades } from "../../src/lib/rentaDesdeDeclaracion.js";
import { armarFicha, cambiosDelAnio, mismasRespuestas } from "../../src/lib/fichaContador.js";

const persona = { id: "own_1", name: "Persona", type: "natural", declaraciones: [
  { tipo: "F210", anoGravable: 2025, renglones: { ingresosBrutos: 612e6, patrimonioBruto: 5400e6, deudas: 810e6, patrimonioLiquido: 4590e6, impuestoCalculado: 96e6, retefuente: 88e6, saldoPagar: 8e6 } },
] };

describe("Ficha para tu contador", () => {
  it("la cuenta suma de arriba abajo y termina en el total al declarar", () => {
    const r = { ...RESPUESTAS_DEFAULT, g: 0.1, aportes: 10e6 };
    const e = estimarDesdeDeclaracion(persona, r);
    const f = armarFicha(persona, r, e);
    const k = f.cuenta;
    expect(k.impuesto - k.retenido - k.anticipoPagado).toBeCloseTo(k.saldo, 0);
    expect(Math.max(0, k.saldo + k.anticipoSiguiente)).toBeCloseTo(k.totalAlDeclarar, 0);
    expect(f.anoEst).toBe(2026);
    expect(f.cambios).toEqual(cambiosDelAnio(r, e));
    expect(f.cambios.some((c) => c.includes("Aportes voluntarios"))).toBe(true);
  });

  it("solo lista las estrategias marcadas y su ahorro coincide", () => {
    const e = estimarDesdeDeclaracion(persona, RESPUESTAS_DEFAULT);
    const op = oportunidades(persona, e).find((o) => !o.info);
    if (!op) return;
    const r = { ...RESPUESTAS_DEFAULT, estr: { [op.id]: { on: true, v: op.sugerido || 1e6 } } };
    const f = armarFicha(persona, r, estimarDesdeDeclaracion(persona, r));
    expect(f.estrategias).toHaveLength(1);
    expect(f.estrategias[0].titulo).toBe(op.titulo);
    expect(f.ahorro).toBeCloseTo(f.estrategias[0].ahorro, 0);
  });

  it("compara respuestas sin importar el orden de las llaves", () => {
    expect(mismasRespuestas({ a: 1, b: { c: 2, d: [1] } }, { b: { d: [1], c: 2 }, a: 1 })).toBe(true);
    expect(mismasRespuestas({ a: 1 }, { a: 2 })).toBe(false);
  });
});
