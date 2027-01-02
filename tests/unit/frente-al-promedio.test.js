// 1-ene-2027 (Santiago, con una pensión que solo se paga de mayo a diciembre: «¿por qué me genera un prorrateo con la pensión
// si es algo que solo se paga en unos meses?… ¿cuál es el objetivo de prorratear?… ¿será que lo está contabilizando prorrateado
// todo el año?»). El mes a mes cuenta cada cosa en sus meses; el cuadro «Frente al promedio del año» solo compara el mes con el
// mes promedio. El renglón ahora lo dice sin jerga. Todos los datos son inventados.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { mesesQueCae, textoFrenteAlPromedio } from "../../src/lib/frenteAlPromedio.js";
import { montoDelMes, totalAnualItem, montoPromedioMensual } from "../../src/lib/flowHelpers.js";

const fm = (v) => "$" + Math.round(v).toLocaleString("es-CO");
const pension = { c: "Pensión de prueba", m: 14000000, mensual: 14000000, frecuencia: "mensual", desdeMes: 5, hastaMes: 12 };

describe("Un gasto que solo se paga de mayo a diciembre", () => {
  it("en el mes a mes cuenta $0 de enero a abril y el valor completo de mayo a diciembre: no se reparte", () => {
    const meses = Array.from({ length: 12 }, (_, i) => montoDelMes(pension, 2027, i + 1));
    expect(meses).toEqual([0, 0, 0, 0, 14e6, 14e6, 14e6, 14e6, 14e6, 14e6, 14e6, 14e6]);
    expect(totalAnualItem(pension, 2027)).toBe(8 * 14e6);
  });
  it("el mes promedio es el total del año repartido en 12: sirve solo para comparar", () => {
    expect(Math.round(montoPromedioMensual(pension, 2027))).toBe(Math.round((8 * 14e6) / 12));
  });
  it("cae 8 meses del año", () => {
    expect(mesesQueCae((k) => montoDelMes(pension, 2027, k))).toBe(8);
  });
  it("el renglón dice lo de este mes, cuántos meses cae y cuánto da repartido en 12; la cifra, contra qué se compara", () => {
    const t = textoFrenteAlPromedio({ tipo: "gasto", monto: 14e6, tipico: (8 * 14e6) / 12, mesesQueCae: 8 }, fm);
    expect(t.detalle).toBe("Este mes pagas $14.000.000. Se paga 8 meses del año; repartido en los 12 da $9.333.333 al mes.");
    expect(t.etiqueta).toBe("más que el mes promedio");
  });
});

describe("Los textos del cuadro, caso por caso", () => {
  it("un pago anual cae un solo mes, aunque esté vigente todo el año", () => {
    const seguro = { c: "Seguro de prueba", m: 7000000, frecuencia: "anual", mesPago: 5 };
    const n = mesesQueCae((k) => montoDelMes(seguro, 2027, k));
    expect(n).toBe(1);
    expect(textoFrenteAlPromedio({ tipo: "gasto", monto: 7e6, tipico: 7e6 / 12, mesesQueCae: n }, fm).detalle).toBe("Este mes pagas $7.000.000. Se paga 1 mes del año; repartido en los 12 da $583.333 al mes.");
  });
  it("un mes en que no cae: lo dice, con su promedio", () => {
    expect(textoFrenteAlPromedio({ tipo: "gasto", monto: 0, tipico: 583333, mesesQueCae: 1 }, fm)).toEqual({ detalle: "Este mes no se paga. Se paga 1 mes del año; repartido en los 12 da $583.333 al mes.", etiqueta: "menos que el mes promedio" });
    expect(textoFrenteAlPromedio({ tipo: "ingreso", monto: 0, tipico: 750000, mesesQueCae: 3 }, fm).detalle).toBe("Este mes no entra. Entra 3 meses del año; repartido en los 12 da $750.000 al mes.");
    expect(textoFrenteAlPromedio({ tipo: "cuota", monto: 0, tipico: 2916667, mesesQueCae: 7 }, fm).detalle).toBe("Este mes no hay cuota. Se paga 7 meses del año; repartido en los 12 da $2.916.667 al mes.");
  });
  it("un ingreso", () => {
    expect(textoFrenteAlPromedio({ tipo: "ingreso", monto: 9e6, tipico: 5.25e6, mesesQueCae: 7 }, fm)).toEqual({ detalle: "Este mes recibes $9.000.000. Entra 7 meses del año; repartido en los 12 da $5.250.000 al mes.", etiqueta: "más que el mes promedio" });
  });
  it("algo que cae los 12 meses pero este mes vale distinto: no habla de meses", () => {
    expect(textoFrenteAlPromedio({ tipo: "gasto", monto: 7.5e6, tipico: 3.1e6, mesesQueCae: 12 }, fm).detalle).toBe("Este mes pagas $7.500.000. Repartido en los 12 meses del año da $3.100.000 al mes.");
  });
  it("pagar menos que el promedio se dice así (no «ahorro»), y recibir menos, también", () => {
    expect(textoFrenteAlPromedio({ tipo: "gasto", monto: 2e6, tipico: 3e6, mesesQueCae: 12 }, fm).etiqueta).toBe("menos que el mes promedio");
    expect(textoFrenteAlPromedio({ tipo: "ingreso", monto: 2e6, tipico: 3e6, mesesQueCae: 12 }, fm).etiqueta).toBe("menos que el mes promedio");
  });
  it("en inglés", () => {
    expect(textoFrenteAlPromedio({ tipo: "gasto", monto: 14e6, tipico: 9333333, mesesQueCae: 8 }, fm, true)).toEqual({ detalle: "This month you pay $14.000.000. It's paid 8 months of the year; spread over all 12 it comes to $9.333.333 a month.", etiqueta: "more than the average month" });
  });
});

describe("La pantalla ya no usa la jerga de antes", () => {
  const src = readFileSync("src/components/FlujoAnual.jsx", "utf8");
  const visibles = src.split("\n").filter((l) => !/^\s*(\/\/|\*|\{\/\*)/.test(l)).join("\n");
  it("ni «prorrateo» ni «gasto extra» ni «nivel habitual» en lo que se pinta", () => {
    for (const jerga of ["prorrateo del año", "yearly proration", "gasto extra", "extra spend", "nivel habitual"]) expect(visibles).not.toContain(jerga);
  });
  it("la nota de abajo dice que es solo para comparar y que el mes a mes cuenta cada cosa en sus meses", () => {
    expect(src).toContain("Es solo para esta comparación: en el mes a mes cada cosa cuenta en sus meses.");
  });
});
