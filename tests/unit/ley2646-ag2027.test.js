// ═════════════════════════════════════════════════════════════════════════
// Ley 2646 de 2026 (Ley de Rescate Económico, sancionada 24-dic-2026).
// Desde el año gravable 2027: tabla Art. 241 con tramo del 9 %, renta exenta
// del 25 % topada en 630 UVT, tope Art. 336 de 1.180 UVT, dividendos de
// persona natural al 10 % sobre 300 UVT y fin del impuesto al patrimonio.
// Los años gravables hasta 2026 siguen con la norma anterior.
// UVT 2027 = $55.673 (Res. DIAN 000045 de 2026); las pruebas trabajan en UVT o con la UVT
// que el motor tenga cargada para 2027.
// ═════════════════════════════════════════════════════════════════════════
import { describe, it, expect } from "vitest";
import {
  calcImpRenta, tablaArt241ParaAG, tarifaMarginalArt241,
  TABLA_ART_241, TABLA_ART_241_LEY_2646, AG_DESDE_LEY_2646,
} from "../../src/lib/tablaArt241.js";
import {
  estimarImpuesto, uvtForYear, topeExenta25UVT, topeArt336UVT, tarifaDividendosPN,
  TOPE_EXENTA25_UVT, TOPE_ART336_UVT,
} from "../../src/lib/taxCO.js";
import { impuestoPatrimonioUVT, impuestoDividendos, impuesto241, baseDesdeImpuesto241 } from "../../src/lib/rentaDesdeDeclaracion.js";

describe("Tabla Art. 241 — Ley 2646 de 2026", () => {
  it("rige desde AG 2027; hasta 2026 queda la tabla anterior", () => {
    expect(AG_DESDE_LEY_2646).toBe(2027);
    expect(tablaArt241ParaAG(2026)).toBe(TABLA_ART_241);
    expect(tablaArt241ParaAG(2027)).toBe(TABLA_ART_241_LEY_2646);
    expect(tablaArt241ParaAG(2030)).toBe(TABLA_ART_241_LEY_2646);
    expect(tablaArt241ParaAG(undefined)).toBe(TABLA_ART_241);
  });

  it("tramo nuevo del 9 % entre 720 y 1.090 UVT", () => {
    expect(calcImpRenta(720, 1, 2027)).toBe(0);
    expect(calcImpRenta(1000, 1, 2027)).toBeCloseTo(25.2, 6); // 9 % × 280
    expect(calcImpRenta(1090, 1, 2027)).toBeCloseTo(33.3, 6); // 9 % × 370
    expect(calcImpRenta(1000, 1, 2026)).toBe(0);
    expect(tarifaMarginalArt241(1000, 2027)).toBe(0.09);
    expect(tarifaMarginalArt241(1000, 2026)).toBe(0);
  });

  it("constantes publicadas por la ley (UVT) en cada tramo", () => {
    expect(TABLA_ART_241_LEY_2646.map((r) => r.b)).toEqual([0, 0, 33, 149, 821, 2329, 5934, 10385]);
    expect(TABLA_ART_241_LEY_2646.map((r) => r.t)).toEqual([0, 9, 19, 28, 33, 35, 37, 39]);
    // La tabla es continua: cada tramo termina (casi) donde empieza el siguiente.
    const T = TABLA_ART_241_LEY_2646;
    for (let i = 1; i < T.length - 1; i++) {
      const fin = T[i].b + (T[i].h - T[i].d) * T[i].t / 100;
      expect(Math.abs(fin - T[i + 1].b)).toBeLessThan(1);
    }
  });

  it("por encima de 1.090 UVT el impuesto sube ≈ 33 UVT frente a la tabla anterior", () => {
    for (const x of [1500, 2000, 5000, 10000, 20000, 40000]) {
      expect(calcImpRenta(x, 1, 2027) - calcImpRenta(x, 1, 2026)).toBeCloseTo(33, 0);
    }
  });

  it("la inversa (base desde impuesto) usa la tabla del año", () => {
    const uvt = 52374;
    const imp = impuesto241(3000 * uvt, uvt, 2027);
    expect(baseDesdeImpuesto241(imp, uvt, 2027) / uvt).toBeCloseTo(3000, 2);
    expect(impuesto241(3000 * uvt, uvt, 2026)).toBeLessThan(imp);
  });
});

describe("Topes Arts. 206-10 y 336 — Ley 2646 de 2026", () => {
  it("630 y 1.180 UVT desde AG 2027; 790 y 1.340 hasta AG 2026", () => {
    expect(TOPE_EXENTA25_UVT).toBe(790);
    expect(TOPE_ART336_UVT).toBe(1340);
    expect(topeExenta25UVT(2026)).toBe(790);
    expect(topeArt336UVT(2026)).toBe(1340);
    expect(topeExenta25UVT(2027)).toBe(630);
    expect(topeArt336UVT(2027)).toBe(1180);
  });

  it("el motor aplica los topes y la tabla nuevos en AG 2027", () => {
    // Salario alto: el tope del 25 % y el del 336 quedan activos.
    const mensual = 40_000_000;
    const user = {
      owners: [{ id: "o1", name: "Synth Ley2646", type: "natural" }],
      ingresos: [{ id: "i1", owner: "o1", fiscalCode: "LAB_SALARIO", mensual, moneda: "COP",
        aportes: { pension: mensual * 0.04, salud: mensual * 0.04 } }],
      gastos: [], deudas: [], inversiones: [],
    };
    const d26 = estimarImpuesto(user, { añoGravable: 2026 }).detalle[0];
    const d27 = estimarImpuesto(user, { añoGravable: 2027 }).detalle[0];
    const uvt27 = uvtForYear(2027);
    expect(d27.topeExenta25UVT).toBe(630);
    expect(d27.topeArt336UVT).toBe(1180);
    expect(d27.exenta25).toBeLessThanOrEqual(630 * uvt27 + 1);
    expect(d27.lim1340).toBeCloseTo(1180 * uvt27, 0);
    expect(d26.topeExenta25UVT).toBe(790);
    expect(d26.lim1340).toBeCloseTo(1340 * uvtForYear(2026), 0);
  });
});

describe("Dividendos y patrimonio — Ley 2646 de 2026", () => {
  it("dividendos de persona natural: 10 % sobre 300 UVT desde AG 2027", () => {
    expect(tarifaDividendosPN(2026)).toBe(0.15);
    expect(tarifaDividendosPN(2027)).toBe(0.10);
    const uvt = 52374;
    const r = impuestoDividendos(100_000_000, 400 * uvt, uvt, 2027);
    expect(r.extra).toBeCloseTo(0.10 * 100 * uvt, 2);
    expect(impuestoDividendos(100_000_000, 250 * uvt, uvt, 2027).extra).toBe(0);
  });

  it("impuesto al patrimonio: se causa el 1-ene-2026, no desde 2027", () => {
    expect(impuestoPatrimonioUVT(100000, 2026)).toBeCloseTo(140, 6); // 0,5 % × 28.000
    expect(impuestoPatrimonioUVT(100000, 2027)).toBe(0);
    expect(impuestoPatrimonioUVT(500000, 2028)).toBe(0);
  });
});

// Codex #252: estimado 2027 a partir de una declaración AG 2026.
import { estimarDesdeDeclaracion } from "../../src/lib/rentaDesdeDeclaracion.js";
describe("Estimado 2027 desde la declaración 2026 (Ley 2646)", () => {
  const uvt26 = uvtForYear(2026);
  const persona = (renglones) => ({ id: "p", name: "P", type: "natural", declaraciones: [{ tipo: "F210", anoGravable: 2026, renglones }] });

  it("los beneficios declarados se vuelven a topar (630 y 1.180 UVT) y el paso lo explica", () => {
    // Base 4.210 UVT con 790 UVT de exenta del 25 %: en 2027 la exenta solo resta 630.
    const base = 4210 * uvt26;
    const p = persona({ ingresosBrutos: 5000 * uvt26, rentaExenta25: 790 * uvt26, impuestoCalculado: impuesto241(base, uvt26, 2026) });
    const e = estimarDesdeDeclaracion(p, { g: 0 });
    expect(e.anoEst).toBe(2027);
    expect(e.ajusteLey2646 / uvt26).toBeCloseTo(160, 0);
    expect(e.pasos.map((x) => x.clave)).toEqual(["uvt", "ley2646"]);
    expect(e.impBase + e.pasos.reduce((a, x) => a + x.delta, 0)).toBeCloseTo(e.total, 0);
  });

  it("sin beneficios topados no hay ajuste", () => {
    const p = persona({ ingresosBrutos: 3000 * uvt26, rentaExenta25: 300 * uvt26, impuestoCalculado: impuesto241(2000 * uvt26, uvt26, 2026) });
    const e = estimarDesdeDeclaracion(p, { g: 0 });
    expect(e.ajusteLey2646).toBe(0);
    expect(e.pasos.map((x) => x.clave)).toEqual(["uvt"]);
  });

  it("dividendos aparte: no suben la tarifa marginal ni se restan de lo ordinario", () => {
    const uvt27 = uvtForYear(2027);
    const p = persona({ ingresosBrutos: 6000 * uvt26, impuestoCalculado: impuesto241(5000 * uvt26, uvt26, 2026) });
    const lista = [{ id: "s", tipo: "laboral", monto: 0 }, { id: "d", tipo: "dividendos", monto: 5000 * uvt27 }];
    const e = estimarDesdeDeclaracion(p, { lista2026: lista });
    expect(e.marginal).toBe(0); // no hay renta ordinaria: los dividendos no usan la tabla
    const fila = e.aportesLista.find((x) => x.id === "d");
    expect(fila.impuesto).toBeCloseTo(0.10 * 4700 * uvt27, -2);
  });
});

import { uvtDependiente } from "../../src/lib/rentaDesdeDeclaracion.js";
describe("Dependientes (Art. 336 num. 3)", () => {
  it("72 UVT hasta AG 2026; 40 UVT desde AG 2027 (Ley 2646, art. 52)", () => {
    expect(uvtDependiente(2026)).toBe(72);
    expect(uvtDependiente(2027)).toBe(40);
  });
});
