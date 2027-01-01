import { describe, it, expect } from "vitest";
import { ecosistema } from "../../src/lib/ecosistema.js";
import { textoCuenta, textoFuturo } from "../../src/lib/ecosistemaTexto.js";

const fm = (v) => "$" + Math.round(v).toLocaleString("es-CO");
const activo = (x) => ecosistema({ owners: [{ id: "P", name: "Persona", type: "natural" }], inv: [{ id: "a", n: "Activo", tp: "Otro", owner: "P", va: 100_000_000, ...x }] }).activos[0];

describe("de dónde sale «rinde», en palabras", () => {
  it("una tasa negativa en la ficha también se dice", () => {
    const a = activo({ tasa: -10, valorizacionPct: 5 });
    expect(a.pct).toBeCloseTo(-5, 6);
    expect(textoCuenta(a, fm)).toBe(" La cuenta: menos $10.000.000 que pierde según la tasa de su ficha, más $5.000.000 de valorización, sobre los $100.000.000 que vale.");
  });
  it("una tasa positiva se sigue diciendo igual", () => {
    expect(textoCuenta(activo({ tasa: 8 }), fm)).toBe(" La cuenta: $8.000.000 que rinde según la tasa de su ficha, sobre los $100.000.000 que vale.");
  });
});

describe("lo que empieza después, cada cosa con su año", () => {
  it("un crédito y una renta que empiezan en años distintos no se dicen con el mismo año", () => {
    const y = new Date().getFullYear();
    const u = { owners: [{ id: "P", name: "Persona", type: "natural" }], inv: [{ id: "a", n: "Lote", tp: "Lote", owner: "P", va: 400_000_000 }],
      ingresos: [{ id: "i", nombre: "Arriendo", categoria: "Arriendo", owner: "P", activoId: "a", mensual: 8_000_000, desdeAnio: y + 2 }],
      deu: [{ id: "d", n: "Crédito", mt: 200_000_000, pg: 3_000_000, owner: "P", la: "a", desdeAnio: y + 1 }] };
    const a = ecosistema(u).activos[0];
    expect(a.futuro).toEqual([{ desde: y + 1, entra: 0, sale: 36_000_000 }, { desde: y + 2, entra: 96_000_000, sale: 0 }]);
    expect(textoFuturo(a, fm)).toBe(`Desde ${y + 1} le saldrán $36.000.000 al año; desde ${y + 2} le entrarán $96.000.000 al año. Es lo proyectado: hoy no cuenta.`);
  });
});
