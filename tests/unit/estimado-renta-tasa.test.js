// 6-dic-2026 — Calculadora de renta (Colombia): los USD se convierten con
// la misma regla que el motor (trmUsable / fx), nunca con 4200.
import { describe, it, expect } from "vitest";
import {
  tasaIngresosCalculadora, tasaPatrimonioCalculadora, fxTasa, montoCop,
  totalItemsCop, selloTrmIngresos, selloTrmPatrimonio, fechaTrmLegible,
  TEXTO_PENDIENTE_TASA,
} from "../../src/lib/estimadoRentaTasa.js";
import { lista2026DesdeIngresos } from "../../src/lib/rentaDesdeDeclaracion.js";
import { TRM_CIERRE_ANO, TRM_PROVISIONAL } from "../../src/lib/trm.js";

const hoy = new Date("2026-12-06T12:00:00-05:00");
const user = (trm, extra = {}) => ({ trm, trmFecha: "2026-12-05", trmSrc: "Banco de la República", ...extra });
const usdArriendo = (id, mensual, owner = "own_1") => ({
  id, owner, nombre: `Arriendo ${id}`, categoria: "Arriendo", mensual, tipo: "fijo", moneda: "USD",
});
const copSalario = (id, mensual, owner = "own_1") => ({
  id, owner, nombre: "Salario", categoria: "Salario", mensual, tipo: "fijo",
});

describe("fecha de la TRM", () => {
  it("escribe el día, el mes y el año", () => {
    expect(fechaTrmLegible("2026-12-05")).toBe("5 dic 2026");
    expect(fechaTrmLegible("2026-12-05T00:00:00.000")).toBe("5 dic 2026");
    expect(fechaTrmLegible(null)).toBeNull();
  });
});

describe("ingresos de la calculadora (art. 27)", () => {
  it("un ítem en USD se convierte con la TRM de hoy", () => {
    const tasa = tasaIngresosCalculadora(user(4100), 2026, hoy);
    expect(tasa).toBe(4100);
    // 7.000 USD al mes (Orlando) → 84.000 USD al año × 4.100
    expect(montoCop(84_000, { moneda: "USD" }, tasa)).toBe(344_400_000);
    expect(fxTasa({ moneda: "USD" }, tasa)).toBe(4100);
  });

  it("sin TRM (vacía, 0 o 4200): el USD queda fuera y el sello dice pendiente de tasa", () => {
    for (const trm of [undefined, 0, TRM_PROVISIONAL]) {
      const u = user(trm);
      const tasa = tasaIngresosCalculadora(u, 2026, hoy);
      expect(tasa).toBeNull();
      expect(montoCop(84_000, { moneda: "USD" }, tasa)).toBe(0);
      expect(selloTrmIngresos(u, tasa)).toEqual({ pendiente: true, texto: TEXTO_PENDIENTE_TASA });
    }
  });

  it("un ítem en pesos no se toca, con o sin tasa", () => {
    expect(montoCop(12_000_000, { moneda: "COP" }, 4100)).toBe(12_000_000);
    expect(montoCop(12_000_000, { moneda: "COP" }, null)).toBe(12_000_000);
    expect(fxTasa({ moneda: "COP" }, null)).toBe(1);
    expect(fxTasa({ nombre: "Salario" }, 4100)).toBe(1);
  });

  it("año gravable ya cerrado: también usa la TRM de hoy, no la del 31-dic (no hay serie mensual)", () => {
    const u = user(4100);
    const tasa = tasaIngresosCalculadora(u, 2025, hoy);
    expect(tasa).toBe(4100);
    expect(tasa).not.toBe(TRM_CIERRE_ANO[2025]);
    expect(selloTrmIngresos(u, tasa).texto).toBe("estimado con TRM de hoy, 5 dic 2026 · Banco de la República");
  });

  it("año en curso: el sello es «estimado con TRM de hoy, [fecha]»", () => {
    const u = user(4100);
    const tasa = tasaIngresosCalculadora(u, 2026, hoy);
    expect(selloTrmIngresos(u, tasa).texto).toBe("estimado con TRM de hoy, 5 dic 2026 · Banco de la República");
    expect(selloTrmIngresos(u, tasa).pendiente).toBe(false);
  });
});

describe("patrimonio y deudas de la calculadora (art. 269)", () => {
  it("año ya cerrado: usa la TRM del 31-dic, no la de hoy", () => {
    const u = user(4100);
    const tasa = tasaPatrimonioCalculadora(u, 2025, hoy);
    expect(tasa).toBe(TRM_CIERRE_ANO[2025]);
    expect(tasa).toBe(3757.08);
    // Apto en Miami, 200.000 USD
    expect(totalItemsCop([{ va: 200_000, moneda: "USD" }], "va", tasa).total).toBeCloseTo(200_000 * 3757.08, 5);
    expect(selloTrmPatrimonio(u, 2025, tasa, hoy).texto).toBe("TRM del 31 dic 2025");
  });

  it("año en curso: usa la TRM de hoy, como estimado", () => {
    const u = user(4100);
    const tasa = tasaPatrimonioCalculadora(u, 2026, hoy);
    expect(tasa).toBe(4100);
    expect(selloTrmPatrimonio(u, 2026, tasa, hoy).texto).toMatch(/^estimado con TRM de hoy, 5 dic 2026/);
  });

  it("año cerrado sin TRM del 31-dic: pendiente de tasa, nunca 4200 ni la de hoy", () => {
    const u = user(4100);
    const tasa = tasaPatrimonioCalculadora(u, 2022, hoy);
    expect(tasa).toBeNull();
    expect(totalItemsCop([{ mt: 10_000, moneda: "USD" }, { mt: 5_000_000 }], "mt", tasa)).toEqual({
      total: 5_000_000, pendiente: true,
    });
    expect(selloTrmPatrimonio(u, 2022, tasa, hoy).texto).toBe(TEXTO_PENDIENTE_TASA);
  });

  it("si el usuario cargó la TRM de cierre de un año que no está en la serie oficial, se usa esa", () => {
    const u = user(4100, { trmCierre: { 2022: 4810.2 } });
    expect(tasaPatrimonioCalculadora(u, 2022, hoy)).toBe(4810.2);
  });
});

describe("lista2026DesdeIngresos", () => {
  it("convierte el arriendo en USD y deja el salario en pesos igual", () => {
    const u = user(4100, {
      ingresos: [usdArriendo("orlando", 7000), usdArriendo("miami", 1900), copSalario("sueldo", 10_000_000)],
    });
    const l = lista2026DesdeIngresos(u, "own_1");
    const por = Object.fromEntries(l.map((x) => [x.desde, x]));
    expect(por.orlando.monto).toBe(7000 * 12 * 4100);
    expect(por.miami.monto).toBe(1900 * 12 * 4100);
    expect(por.sueldo.monto).toBe(120_000_000);
    expect(l.every((x) => !x.pendienteTasa)).toBe(true);
  });

  it("sin TRM: el USD no suma y queda marcado pendiente de tasa; el COP sigue", () => {
    const u = user(undefined, {
      ingresos: [usdArriendo("orlando", 7000), copSalario("sueldo", 10_000_000)],
    });
    const l = lista2026DesdeIngresos(u, "own_1");
    const por = Object.fromEntries(l.map((x) => [x.desde, x]));
    expect(por.orlando.monto).toBe(0);
    expect(por.orlando.pendienteTasa).toBe(true);
    expect(por.sueldo.monto).toBe(120_000_000);
    expect(por.sueldo.pendienteTasa).toBe(false);
  });

  it("un 4200 guardado no cuenta como tasa", () => {
    const u = user(4200, { ingresos: [usdArriendo("orlando", 7000)] });
    const l = lista2026DesdeIngresos(u, "own_1");
    expect(l).toHaveLength(1);
    expect(l[0].monto).toBe(0);
    expect(l[0].pendienteTasa).toBe(true);
    expect(l[0].monto).not.toBe(7000 * 12 * 4200);
  });
});

describe("la calculadora no vuelve a escribir 4200", () => {
  it("EstimadoRenta y rentaDesdeDeclaracion no usan un 4200 a mano", async () => {
    const { readFileSync } = await import("node:fs");
    for (const f of ["src/components/EstimadoRenta.jsx", "src/lib/rentaDesdeDeclaracion.js"]) {
      const lineas = readFileSync(new URL(`../../${f}`, import.meta.url), "utf8").split("\n")
        .filter((l) => l.includes("4200") && !l.trim().startsWith("//") && !l.trim().startsWith("*"));
      expect(lineas, f).toEqual([]);
    }
  });
});
