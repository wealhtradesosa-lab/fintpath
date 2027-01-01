// 9-dic-2026 (Santiago: "si uno agrega algo que tiene renta también debería poder poner desde qué año empieza a rentar").
// Patrimonio guarda la renta ligada con desdeAnio: hoy no cuenta y Mi futuro la pone desde ese año, unida a su activo.
import { describe, it, expect } from "vitest";
import { proyectarFuturo10, inversionesHoy } from "../../src/lib/futuro10.js";
import { inicioParaGuardar } from "../../src/components/FechaFin.jsx";

const Y = new Date().getFullYear();
const renta = (extra = {}) => ({ nombre: "Rendimiento — Negocio", activoId: "neg", desdePatrimonio: true, moneda: "COP", sim: true, tipo: "fijo",
  categoria: "Rentas de capital", fiscalCode: "CAP_RENDIMIENTO_GENERICO", mensual: 4.5e6, frecuencia: "mensual", mesPago: 1, desdeMes: 1, hastaMes: 12, ...extra });
const base = (ing) => ({ trm: 4200, inflacionPct: 4,
  inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 300e6 }, { id: "neg", n: "Negocio", tp: "Negocio", va: 80e6 }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }, ing], gas: { Hogar: [{ n: "G", m: 15e6 }] } });
const futuro = (r, t) => (r.filas[t].ingresosFut || []).filter((x) => /Negocio/.test(x.nombre)).reduce((s, x) => s + (x.anual || 0), 0);

describe("Renta de un activo que empieza en un año futuro", () => {
  it("se guarda el año escrito; sin año no guarda nada", () => {
    expect(inicioParaGuardar({ desdeAnio: String(Y + 2) })).toEqual({ desdeAnio: Y + 2 });
    expect(inicioParaGuardar({ desdeAnio: "" })).toEqual({ desdeAnio: undefined });
    // 1-ene-2027: un año de inicio que ya es el año en curso (o uno anterior) no se borra al guardar la ficha.
    expect(inicioParaGuardar({ desdeAnio: String(Y) })).toEqual({ desdeAnio: Y });
    expect(inicioParaGuardar({ desdeAnio: String(Y - 1) })).toEqual({ desdeAnio: Y - 1 });
  });
  it("hoy no cuenta en la renta del activo", () => {
    const hoy = inversionesHoy(base(renta(inicioParaGuardar({ desdeAnio: String(Y + 2) }))), {}).find((a) => a.id === "neg");
    expect(hoy.valor).toBe(80e6);
    expect(hoy.usada).toBe(0);
    const ya = inversionesHoy(base(renta()), {}).find((a) => a.id === "neg");
    expect(ya.usada).toBe(4.5e6);
  });
  it("Mi futuro la pone desde su año", () => {
    const r = proyectarFuturo10(base(renta(inicioParaGuardar({ desdeAnio: String(Y + 2) }))), {});
    expect(futuro(r, 1)).toBe(0); expect(futuro(r, 2)).toBe(0);
    expect(futuro(r, 3)).toBeGreaterThan(50e6);
    expect(futuro(r, 10)).toBeGreaterThan(50e6);
  });
  it("si el escenario vende el activo, la renta futura no entra", () => {
    const r = proyectarFuturo10(base(renta(inicioParaGuardar({ desdeAnio: String(Y + 2) }))), { decisiones: { neg: { accion: "vende" } } });
    for (let t = 1; t <= 10; t++) expect(futuro(r, t)).toBe(0);
  });
});
