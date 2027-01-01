// 1-ene-2027 (Santiago: «si en Mi dinero yo dije que algo deja de rentar en una fecha específica, usted no tiene por qué
// moverla»). La fecha de fin de un ingreso o un gasto vale también en el año en curso. Datos inventados.
import { describe, it, expect, vi } from "vitest";
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-03-15T12:00:00")); });
import { montoDelMes, totalAnualItem, montoPromedioMensual, ultimoMesPorFin, fueraDeAnios, rangoEfectivo, mesesActivosDelAño, sumasPorMesDelAño } from "../../src/lib/flowHelpers.js";

const meses = (item, año = 2027) => Array.from({ length: 12 }, (_, k) => montoDelMes(item, año, k + 1));

describe("la fecha de fin vale en el año en curso", () => {
  it("un mensual que termina en octubre cuenta diez meses, no doce", () => {
    const renta = { nombre: "Arriendo", mensual: 2_000_000, frecuencia: "mensual", finAnio: 2027, finMes: 10 };
    expect(ultimoMesPorFin(renta, 2027)).toBe(10);
    expect(meses(renta)).toEqual([2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 0, 0]);
    expect(totalAnualItem(renta)).toBe(20e6);
    expect(montoPromedioMensual(renta)).toBeCloseTo(20e6 / 12, 6);
    expect(mesesActivosDelAño(renta)).toBe(10);
    expect(rangoEfectivo(renta)).toEqual({ desde: 1, hasta: 10 });
  });
  it("el total del año es la suma de los meses, con cualquier frecuencia", () => {
    const casos = [
      { c: "Seguro", m: 1_200_000, frecuencia: "anual", mesPago: 11, finAnio: 2027, finMes: 6 },        // su pago de noviembre ya no sale
      { c: "Predial", m: 900_000, frecuencia: "anual", mesPago: 3, finAnio: 2027, finMes: 6 },          // marzo sí salió
      { c: "Revisión", m: 300_000, frecuencia: "semestral", mesPago: 2, finAnio: 2027, finMes: 6 },     // febrero sí, agosto no
      { c: "Cuota club", m: 500_000, frecuencia: "trimestral", mesPago: 1, finAnio: 2027, finMes: 6 },  // enero y abril
      { c: "Comisiones", frecuencia: "variable", montosMensuales: [1e6, 0, 2e6, 0, 0, 3e6, 4e6, 0, 0, 0, 0, 5e6], finAnio: 2027, finMes: 6 },
    ];
    const esperado = [0, 900_000, 300_000, 1_000_000, 6e6];
    casos.forEach((it, k) => {
      const suma = meses(it).reduce((a, b) => a + b, 0);
      expect(suma).toBe(esperado[k]);
      expect(totalAnualItem(it)).toBe(suma);
      expect(montoPromedioMensual(it)).toBeCloseTo(suma / 12, 6);
    });
  });
  it("lo que terminó en un año anterior ya no cuenta; lo que termina en un año futuro cuenta completo", () => {
    const viejo = { nombre: "Contrato", mensual: 5e6, frecuencia: "mensual", finAnio: 2026, finMes: 10 };
    expect(fueraDeAnios(viejo, 2027)).toBe(true);
    expect(meses(viejo)).toEqual(new Array(12).fill(0));
    expect(totalAnualItem(viejo)).toBe(0);
    expect(montoPromedioMensual(viejo)).toBe(0);
    expect(meses(viejo, 2026).slice(8)).toEqual([5e6, 5e6, 0, 0]);          // en su año, hasta su mes
    const futuro = { nombre: "Pensión colegio", mensual: 1e6, frecuencia: "mensual", finAnio: 2029, finMes: 6 };
    expect(ultimoMesPorFin(futuro, 2027)).toBe(12);
    expect(totalAnualItem(futuro)).toBe(12e6);
    expect(meses(futuro, 2029)).toEqual([1e6, 1e6, 1e6, 1e6, 1e6, 1e6, 0, 0, 0, 0, 0, 0]);
    expect(meses(futuro, 2030)).toEqual(new Array(12).fill(0));
  });
  it("sin fecha de fin nada cambia", () => {
    const a = { nombre: "Salario", mensual: 8e6, frecuencia: "mensual" };
    const b = { nombre: "Renta parcial", mensual: 3e6, frecuencia: "mensual", desdeMes: 3, hastaMes: 9 };
    expect(ultimoMesPorFin(a, 2027)).toBe(12);
    expect(totalAnualItem(a)).toBe(96e6);
    expect(totalAnualItem(b)).toBe(21e6);
    expect(mesesActivosDelAño(b)).toBe(7);
    expect(rangoEfectivo(b)).toEqual({ desde: 3, hasta: 9 });
    expect(montoPromedioMensual(b)).toBeCloseTo(21e6 / 12, 6);
  });
  it("la suma por mes de una lista respeta el fin de cada renglón", () => {
    const lista = [{ mensual: 1e6, frecuencia: "mensual" }, { mensual: 2e6, frecuencia: "mensual", finAnio: 2027, finMes: 2 }];
    const s = sumasPorMesDelAño(lista, 2027);
    expect(s.slice(0, 4)).toEqual([3e6, 3e6, 1e6, 1e6]);
  });
});
