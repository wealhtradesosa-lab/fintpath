import { describe, it, expect } from "vitest";
import { red, titularDe, deducibleSugerido, alertasRed } from "../../src/lib/red.js";

const owners = [{ id: "L", name: "Lagoon", type: "juridica" }, { id: "S", name: "Sosa", type: "natural" }];
const inv = [{ id: "lote", n: "lote macarena", owner: "L", va: 410_000_000 }, { id: "orl", n: "Casa Orlando", va: 300_000, moneda: "USD" }, { id: "pm", n: "Puerto Madero", owner: "L", va: 9_500_000_000 }];
const u = {
  owners, inv, trm: 4000,
  ingresos: [{ id: "r1", nombre: "Renta Orlando", activoId: "orl", m: 2_000_000, frecuencia: "mensual", moneda: "USD" }, { id: "r2", nombre: "Renta PM", owner: "S", activoId: "pm", m: 10_000_000, frecuencia: "mensual" }],
  gas: { "Inmueble arrendado": [{ c: "administracion macarena", activoId: "lote", m: 500_000, frecuencia: "mensual" }], Vivienda: [{ c: "ARRIENDO", owner: "L", m: 10_000_000, frecuencia: "mensual" }] },
  estimadoRenta: { L: { generalesOn: { "Vivienda::ARRIENDO": true } } },
};

describe("red única", () => {
  it("el gasto hereda el titular de su activo", () => {
    const t = titularDe(u.gas["Inmueble arrendado"][0], red(u));
    expect(t.id).toBe("L"); expect(t.heredado).toBe(true);
  });
  it("deducible sugerido con su porqué", () => {
    const r = red(u);
    expect(deducibleSugerido(u.gas["Inmueble arrendado"][0], "Inmueble arrendado", r).deducible).toBe(true);
    expect(deducibleSugerido(u.gas.Vivienda[0], "Vivienda", r).deducible).toBe(false);
  });
  it("alertas: sin titular, titular que choca, personal deducible y moneda", () => {
    const a = alertasRed(u), tipos = a.map((x) => x.tipo);
    expect(tipos).toContain("sin-titular");
    expect(tipos).toContain("titular-choca");
    expect(tipos).toContain("personal-deducible");
    expect(a.find((x) => x.tipo === "moneda")?.titulo).toMatch(/Casa Orlando/);
  });
});
