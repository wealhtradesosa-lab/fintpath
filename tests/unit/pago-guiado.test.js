// 9-dic-2026 — «Sé cuánto vale en el año»: el total y el modo de pago se guardan en el modelo de siempre.
import { describe, it, expect } from "vitest";
import { patchDeGuiado, totalAnualDe } from "../../src/components/PagoGuiado.jsx";

const sum = (a) => a.reduce((s, v) => s + v, 0);
describe("patchDeGuiado", () => {
  it("de una vez: anual en el mes elegido", () => {
    const p = patchDeGuiado({ total: 12000, modo: "unaVez", mes: 3 });
    expect(p.frecuencia).toBe("anual"); expect(p.m).toBe("12000"); expect(p.mesPago).toBe(3);
    expect(totalAnualDe(p)).toBe(12000);
  });
  it("igual cada mes: el total entre los meses elegidos", () => {
    const p = patchDeGuiado({ total: 12000, modo: "cadaMes", desdeMes: 2, hastaMes: 11 });
    expect(p.frecuencia).toBe("mensual"); expect(p.m).toBe("1200"); expect(p.desdeMes).toBe(2); expect(p.hastaMes).toBe(11);
    expect(totalAnualDe(p)).toBe(12000);
  });
  it("en cuotas: iguales y suman exacto aunque no divida", () => {
    const p = patchDeGuiado({ total: 10000, modo: "cuotas", cuotas: 3, mes: 4 });
    expect(p.frecuencia).toBe("variable");
    expect(p.montosMensuales.slice(3, 6)).toEqual([3333, 3333, 3334]);
    expect(sum(p.montosMensuales)).toBe(10000);
  });
  it("en cuotas: no se pasan de diciembre", () => {
    const p = patchDeGuiado({ total: 9000, modo: "cuotas", cuotas: 6, mes: 10 });
    expect(p.montosMensuales.filter((v) => v > 0).length).toBe(3); expect(sum(p.montosMensuales)).toBe(9000);
  });
  it("con abonos: guarda lo que se escribió mes a mes", () => {
    const ab = [3000, 0, 0, 5000, 0, 0, 0, 0, 4000, 0, 0, 0];
    const p = patchDeGuiado({ total: 12000, modo: "abonos", abonos: ab });
    expect(p.montosMensuales).toEqual(ab); expect(totalAnualDe(p)).toBe(12000);
  });
});
