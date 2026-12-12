import { describe, it, expect } from "vitest";
import { paraPlan, ingresosReemplazados } from "../../src/lib/futuro10.js";

const pm = "i_pm";
const ingresos = [
  { id: "a", nombre: "RENTA CORTA", activoId: pm, frecuencia: "mensual", mensual: 15250000, desdeMes: 1, hastaMes: 8, sim: true },
  { id: "b", nombre: "RENTA TRADICIONAL", activoId: pm, frecuencia: "mensual", mensual: 39000000, desdeMes: 9, hastaMes: 12, sim: true },
  { id: "c", nombre: "RENTA DOMO", activoId: pm, frecuencia: "mensual", mensual: 8500000, desdeMes: 1, hastaMes: 12, sim: true },
];

describe("renta reemplazada por otra de la misma inversión", () => {
  it("la renta corta (ene–ago) reemplazada por la tradicional no se proyecta", () => {
    const u = paraPlan({ ingresos });
    const tot = u.ingresos.reduce((s, x) => s + x.mensual, 0);
    expect(tot).toBe(47500000);
    expect(u.ingresos[0]._vigencia.reemplazado).toBe(true);
    expect(u.ingresos[1].mensual).toBe(39000000);
  });
  it("un ingreso que empieza a mitad de año sin reemplazo sigue contando completo", () => {
    const u = paraPlan({ ingresos: [{ id: "r", activoId: "x", frecuencia: "mensual", mensual: 57500000, desdeMes: 7, hastaMes: 12 }] });
    expect(u.ingresos[0].mensual).toBe(57500000);
  });
  it("si termina sin que nada lo reemplace, se mantiene la regla de antes", () => {
    expect(ingresosReemplazados([{ activoId: "x", frecuencia: "mensual", mensual: 1, hastaMes: 8 }]).size).toBe(0);
  });
  it("de inversiones distintas no se reemplazan", () => {
    expect(ingresosReemplazados([ingresos[0], { ...ingresos[1], activoId: "otro" }]).size).toBe(0);
  });
});
