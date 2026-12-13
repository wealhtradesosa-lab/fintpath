import { describe, it, expect } from "vitest";
import { hitosEspeciales } from "../../src/lib/hitosVida.js";

const r = {
  futuros: {
    ingresos: [{ nombre: "Pensión Ana", mensual: 23000000, desde: 6, hasta: 99 }],
    gastos: [{ nombre: "UNIVERSIDAD EMILIO", anual: 170000000, desde: 5, hasta: 8 }, { nombre: "PENSION INDEPENDIENTE SANTI", anual: 165460524, desde: 2, hasta: 99 }],
    activos: [],
  },
  ingSeVan: [{ nombre: "SALARIO SOSA", mensual: 13300000, desde: 2, pasivo: false }, { nombre: "SALARIO ECHAVARRIA", mensual: 13300000, desde: 2, pasivo: false }, { nombre: "Cesantías", mensual: 1241333, desde: 2, pasivo: false }],
  seVan: [{ nombre: "ARRIENDO", mensual: 10000000, desde: 5, origen: "plan" }, { nombre: "SALARIO MAYORDOMO", mensual: 1800000, desde: 3, origen: "venta" }],
  alertas: [{ anio: 3, tipo: "activo_termina", texto: "En 2028 sale «PROPIEDAD PUERTO MADERO»: recibes $10.674.200.000 y su renta deja de entrar." }, { anio: 2, tipo: "activo_termina", texto: "En 2027 sale «VOLVO E60»: recibes $46.105.957 y su renta deja de entrar." }],
  deudas: [{ nombre: "mortage orlando", saldo: 1100000000, finAnio: 2 }],
  filas: [{ deuda: 2000 }, { deuda: 2000, patrimonio: 18e9 }, { deuda: 800, patrimonio: 21e9 }, { deuda: 300, patrimonio: 24e9 }, { deuda: 0, patrimonio: 26e9 }],
};

describe("hitos especiales de los 10 años", () => {
  const h = hitosEspeciales(r, 10);
  it("pensión y universidad se marcan en su año", () => {
    expect(h[5][0]).toMatchObject({ tipo: "pension" });
    expect(h[5][0].titulo).toContain("Pensión Ana");
    expect(h[4].map((x) => x.tipo)).toContain("educacion");
    expect(h[8].some((x) => x.tipo === "educacion" && /Termina/.test(x.titulo))).toBe(true);
  });
  it("dejar el salario es un hito (sin cesantías) y lo de las ventas no aparece como gasto que se acaba", () => {
    expect(h[1].find((x) => x.tipo === "salario").titulo).toContain("salarios");
    expect(h[2].some((x) => /MAYORDOMO/.test(x.titulo))).toBe(false);
  });
  it("vender algo grande, terminar una deuda y quedar sin deudas", () => {
    expect(h[2].some((x) => x.tipo === "venta" && /PUERTO MADERO/.test(x.titulo))).toBe(true);
    expect(h[1].some((x) => /VOLVO/.test(x.titulo))).toBe(false);
    expect(h[1].some((x) => /mortage orlando/.test(x.titulo))).toBe(true);
    expect(h[3].some((x) => x.titulo === "Quedas sin deudas")).toBe(true);
  });
  it("arriendo que se acaba", () => { expect(h[4].some((x) => /ARRIENDO/.test(x.titulo))).toBe(true); });
});

import { cambiosDelAnio, textoCambio } from "../../src/lib/hitosVida.js";
describe("lo que de verdad cambia en el año", () => {
  const filas = [{},
    { ingresosLab: [{ nombre: "SALARIO SOSA", anual: 159600000 }], porActivo: [{ nombre: "BTG", renta: 0 }, { nombre: "Rapicredit", renta: 657600000 }], gastosItems: [{ nombre: "ARRIENDO", anual: 120000000 }, { nombre: "MERCADO", anual: 66000000 }] },
    { ingresosLab: [], porActivo: [{ nombre: "BTG", renta: 340166028 }, { nombre: "Rapicredit", renta: 690480000 }], gastosItems: [{ nombre: "ARRIENDO", anual: 126000000 }, { nombre: "MERCADO", anual: 69300000 }], gastosFut: [{ nombre: "UNIVERSIDAD EMILIO", anual: 170000000 }] },
  ];
  const c = cambiosDelAnio(filas, () => 1);
  it("muestra lo que empieza y lo que se acaba, no lo que solo sube con la inflación", () => {
    expect(c[0]).toEqual({ entra: [], sale: [] });
    expect(c[1].entra.map((x) => x.nombre)).toEqual(["BTG", "SALARIO SOSA"]);
    expect(c[1].sale.map((x) => x.nombre)).toEqual(["UNIVERSIDAD EMILIO"]);
    expect(textoCambio(c[1].entra[1], true)).toBe("Se acaba SALARIO SOSA: −$13.300.000");
    expect(textoCambio(c[1].sale[0], false)).toBe("Empieza UNIVERSIDAD EMILIO: $14.166.667");
  });
});
