// 9-dic-2026 (Santiago eligió «que no cuente doble»): un gasto que se paga con un crédito no se suma aparte.
import { describe, it, expect } from "vitest";
import { financiarGasto, aplicarFinanciado, limpiarFinanciados, gastosQuePaga } from "../../src/lib/financiado.js";
import { calcularMetricas } from "../../src/lib/metrics.js";

const gas = { Educación: [{ c: "Universidad", m: 10e6 }], Hogar: [{ c: "Mercado", m: 5e6, sim: false }] };
const deudas = [{ id: "d1", n: "Crédito universidad", mt: 100e6, pg: 3e6, ts: 12 }];

describe("gasto que se paga con un crédito", () => {
  it("al conectarlo sale del flujo y recuerda cómo estaba", () => {
    const g = financiarGasto(gas, { cat: "Educación", idx: 0 }, "d1");
    expect(g.Educación[0]).toMatchObject({ financiadoPor: "d1", sim: false, simAntes: true });
    expect(gastosQuePaga(g, "d1").map((x) => x.nombre)).toEqual(["Universidad"]);
  });
  it("no cuenta doble: el flujo resta la cuota, no la matrícula", () => {
    const sin = calcularMetricas({ ingresos: [{ categoria: "Salario", mensual: 20e6 }], gastos: gas, deudas, trm: 4000 });
    const con = calcularMetricas({ ingresos: [{ categoria: "Salario", mensual: 20e6 }], gastos: financiarGasto(gas, { cat: "Educación", idx: 0 }, "d1"), deudas, trm: 4000 });
    expect(con.fl - sin.fl).toBeCloseTo(10e6, 0);
    expect(con.ocultos.nGastos).toBe(sin.ocultos.nGastos); // no aparece como «oculto»
  });
  it("si la deuda se borra o se paga, el gasto vuelve como estaba", () => {
    const g = financiarGasto(gas, { cat: "Educación", idx: 0 }, "d1");
    const v = limpiarFinanciados(g, [{ ...deudas[0], pagada: true }]);
    expect(v.Educación[0].sim).toBeUndefined(); expect(v.Educación[0].financiadoPor).toBeUndefined();
    expect(limpiarFinanciados(g, deudas)).toBe(g); // sin cambios: mismo objeto
  });
  it("un gasto que ya estaba apagado sigue apagado al desconectarlo", () => {
    const it0 = aplicarFinanciado({ c: "Mercado", sim: false }, "d1");
    expect(aplicarFinanciado(it0, "").sim).toBe(false);
  });
});

import { proyectarFuturo10 } from "../../src/lib/futuro10.js";
describe("deuda que empieza en un año futuro", () => {
  const hoy = new Date().getFullYear();
  const user = { inv: [{ id: "c", tp: "Cash", va: 500e6, vc: 500e6 }], ingresos: [{ categoria: "Salario", mensual: 30e6 }], gas: { H: [{ c: "Vida", m: 10e6 }] }, trm: 4000,
    deu: [{ id: "f1", n: "Crédito 2028", mt: 200e6, pg: 4e6, ts: 12, desdeAnio: hoy + 2 }] };
  it("hoy no se debe ni cobra cuota", () => {
    const m = calcularMetricas({ ingresos: user.ingresos, gastos: user.gas, deudas: user.deu, inv: user.inv, trm: 4000 });
    expect(m.sd).toBe(0); expect(m.deudaTotal || 0).toBe(0);
  });
  it("Mi futuro la suma desde su año: saldo y cuota", () => {
    const r = proyectarFuturo10(user, {});
    const f = (a) => r.filas.find((x) => x.anio === a);
    expect(f(1).deuda).toBeLessThan(1);
    expect(f(2).deuda).toBeLessThan(1);
    expect(f(3).deuda).toBeGreaterThan(150e6);
    expect(f(3).gastos).toBeGreaterThan(f(2).gastos + 40e6); // entra la cuota (~48 M al año)
    expect(r.alertas.some((a) => a.tipo === "deuda_empieza" && a.anio === 3)).toBe(true);
  });
});
