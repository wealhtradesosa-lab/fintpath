import { describe, it, expect } from "vitest";
import { montoPromedioMensual, montoDelMes, fueraDeAnios } from "../../src/lib/flowHelpers.js";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";

// 6-dic-2026: un gasto o ingreso cargado en tus páginas que empieza en un año futuro.
const Y = new Date().getFullYear();
const uni = { c: "Universidad de Emilio", m: 10e6, frecuencia: "mensual", desdeAnio: Y + 2, hastaAnio: Y + 5 };
describe("¿Desde qué año?", () => {
  it("no cuenta este año ni fuera de sus años", () => {
    expect(montoPromedioMensual(uni)).toBe(0);
    expect(montoDelMes(uni, Y, 6)).toBe(0);
    expect(montoDelMes(uni, Y + 2, 6)).toBe(10e6);
    expect(fueraDeAnios(uni, Y + 6)).toBe(true);
  });
  it("Mi futuro lo pone en su año y lo quita después", () => {
    const u = { trm: 4200, inflacionPct: 4, inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 300e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Hogar: [{ n: "G", m: 15e6 }], Educacion: [uni] } };
    const r = proyectarFuturo10(u, {});
    const g = (t) => ((r.filas[t].gastosFut || []).find((x) => x.nombre === "Universidad de Emilio") || {}).anual || 0;
    expect(g(1)).toBe(0); expect(g(2)).toBe(0);
    expect(g(3)).toBeGreaterThan(119e6);
    expect(g(6)).toBeGreaterThan(0); expect(g(7)).toBe(0);
  });
});

describe("¿Desde qué año? — bordes (Codex, PR 194)", () => {
  const base = { trm: 4200, inflacionPct: 4, inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 300e6 }, { id: "ca", n: "Casa", tp: "Real Estate", va: 900e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }] };
  const g = (r, t, nom) => ((r.filas[t].gastosFut || []).find((x) => x.nombre === nom) || {}).anual || 0;
  it("fuera del horizonte no entra", () => {
    const r = proyectarFuturo10({ ...base, gas: { E: [{ c: "Lejos", m: 1e6, desdeAnio: Y + 10 }] } }, {});
    for (let t = 1; t <= 10; t++) expect(g(r, t, "Lejos")).toBe(0);
  });
  it("un fin en enero no cuenta ese año", () => {
    const r = proyectarFuturo10({ ...base, gas: { E: [{ c: "Corto", m: 1e6, desdeAnio: Y + 1, finAnio: Y + 2, finMes: 1 }] } }, {});
    expect(g(r, 2, "Corto")).toBeGreaterThan(0); expect(g(r, 3, "Corto")).toBe(0);
  });
  it("ligado a un activo que se vende hoy no entra", () => {
    const r = proyectarFuturo10({ ...base, gas: { E: [{ c: "Mantenimiento casa", m: 1e6, desdeAnio: Y + 2, activoId: "ca" }] } }, { decisiones: { ca: { accion: "vende" } } });
    for (let t = 1; t <= 10; t++) expect(g(r, t, "Mantenimiento casa")).toBe(0);
  });
});
