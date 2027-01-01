// Orden Art. 206-10 ET (spec Tributario 24-oct-2026): la base del 25 % se toma
// después de INCRNGO, deducciones, PV/AFC exentas (30 % / 3.800 UVT) y cesantías
// exentas (206-4); todo bajo el tope Art. 336 (40 % / 1.340 UVT).
import { describe, it, expect, vi } from "vitest";

// 31-dic-2026: estas pruebas tienen las cifras de 2026 y el año sale de la fecha; se fija a mediados de 2026 para que
// no cambien el 1 de enero (igual que us-tax-2026.test.js).
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-06-15T12:00:00")); });
import { estimarImpuesto, DEFAULT_AG, uvtForYear } from "../../src/lib/taxCO.js";
import { AG_RECOS, UVT_RECOS, generarRecomendacionesEstrategicas, ahorroAporteTaxCO, ETIQUETA_AG_RECOS, NOTA_FIJA_PV_AFC } from "../../src/lib/recomendacionesEstrategicas.js";
import { adapterOwnerPlan, ahorroPvAfc, saldoResumen, etiquetaAG, topePvAfcAnual, AG_PROYECCION, topeMedicinaMensual } from "../../src/lib/ownerPlanAdapter.js";

const user = (salMes, gas = {}, extra = []) => ({ trm: 4200, owners: [{ id: "o1", name: "Luis", type: "natural" }], gas, deu: [], inv: [],
  ingresos: [{ id: "sal", owner: "o1", nombre: "Salario", fiscalCode: "LAB_SALARIO", mensual: salMes, tipo: "fijo" }, ...extra] });
const aporte = (fc, m) => ({ "Aporte tributario": [{ owner: "o1", fiscalCode: fc, m }] });
const det = (u) => estimarImpuesto(u, { ag: 2025 }).detalle.find((d) => d.name === "Luis");

describe("exenta 25 % después de PV/AFC y cesantías", () => {
  it("mismo caso con y sin AFC: el 25 % baja con AFC", () => {
    const sin = det(user(10e6)), con = det(user(10e6, aporte("AP_TRIB_AFC", 1e6)));
    expect(con.exenta25).toBeLessThan(sin.exenta25);
    expect(sin.exenta25 - con.exenta25).toBeCloseTo(12e6 * 0.25, -3);
  });
  it("pensión voluntaria también baja la base del 25 %", () => {
    expect(det(user(10e6, aporte("AP_TRIB_PV", 1e6))).exenta25).toBeLessThan(det(user(10e6)).exenta25);
  });
  it("cesantías exentas bajan la base del 25 %", () => {
    const ces = [{ id: "c", owner: "o1", nombre: "Cesantías", fiscalCode: "LAB_PRESTACIONES_CESANTIAS", mensual: 4e6, tipo: "anual", frecuencia: "anual" }];
    const d = det(user(4e6, {}, ces));
    expect(d.exenta25).toBeLessThanOrEqual(det(user(4e6)).exenta25 + 4e6 * 0.25);
  });
  it("el cambio nunca sube el 25 % (barrido de casos)", () => {
    for (const s of [3e6, 8e6, 15e6, 30e6, 60e6]) for (const fc of ["AP_TRIB_PV", "AP_TRIB_AFC"]) for (const m of [0, 5e5, 2e6, 8e6]) {
      const base = det(user(s)).exenta25, d = det(user(s, m ? aporte(fc, m) : {}));
      expect(d.exenta25).toBeLessThanOrEqual(base + 1);
      expect(d.exenta25).toBeLessThanOrEqual(790 * 49799 + 1);
    }
  });
  it("tope Art. 336 se mantiene", () => {
    for (const s of [8e6, 30e6]) { const d = det(user(s, aporte("AP_TRIB_AFC", 5e6))); expect(d.benAplic).toBeLessThanOrEqual(Math.min(d.neto * 0.4, 1340 * 49799) + 1); }
  });
  it("ahorro de la sugerencia de PV = diferencia de correr taxCO con y sin el aporte", () => {
    const u0 = user(15e6), d0 = det(u0);
    const pvAnual = d0.pensionVol;
    expect(pvAnual).toBeGreaterThan(0);
    const d1 = det(user(15e6, aporte("AP_TRIB_PV", pvAnual / 12)));
    expect(d0.ahorroOptimo).toBeCloseTo(d0.impuesto - d1.impuesto, -2);
  });
});

describe("tarjeta «Pensión voluntaria o AFC» del simulador", () => {
  it("ahorro de la tarjeta == diferencia de taxCO con y sin el aporte", () => {
    // Mismo año que usa el simulador (default de taxCO). Con y sin aporte se
    // compara el impuesto ANTES de retenciones (impBruto), no el saldo a pagar.
    const detD = (u) => estimarImpuesto(u).detalle.find((d) => d.name === "Luis");
    for (const salMes of [10e6, 15e6, 30e6, 60e6]) {
      const u0 = user(salMes), d0 = detD(u0);
      const fd = adapterOwnerPlan({ owner: u0.owners[0], ingresos: u0.ingresos, gastos: [], inv: [], deu: [], trm: 4200 });
      const d1 = detD(user(salMes, aporte("AP_TRIB_PV", d0.pensionVol / 12)));
      expect(ahorroPvAfc(fd)).toBeCloseTo(d0.impBruto - d1.impBruto, -2);
      expect(ahorroPvAfc(fd)).toBeGreaterThan(0);
    }
  });
});

describe("saldo a favor cuando las retenciones superan el impuesto a cargo", () => {
  it("$15 M/mes: ahorro = diferencia del impuesto a cargo y se expone el saldo a favor", () => {
    const u0 = user(15e6), d0 = estimarImpuesto(u0).detalle.find((d) => d.name === "Luis");
    const fd = adapterOwnerPlan({ owner: u0.owners[0], ingresos: u0.ingresos, gastos: [], inv: [], deu: [], trm: 4200 });
    expect(d0.saldoAPagar).toBe(0);
    expect(fd.saldoAFavor).toBeGreaterThan(0);
    expect(fd.saldoAFavorOpt).toBeGreaterThan(fd.saldoAFavor);
    expect(ahorroPvAfc(fd)).toBeCloseTo(d0.impBruto - d0.impOptBruto, -2);
    expect(fd.saldoAFavorOpt - fd.saldoAFavor).toBeCloseTo(ahorroPvAfc(fd), -2);
  });
  it("$60 M/mes: hay saldo a pagar, no saldo a favor", () => {
    const d = estimarImpuesto(user(60e6)).detalle.find((x) => x.name === "Luis");
    expect(d.saldoAPagar).toBeGreaterThan(0);
    expect(d.saldoAFavor).toBe(0);
  });
});

describe("simulador: columna de saldo y tope conjunto", () => {
  const fdDe = (u) => adapterOwnerPlan({ owner: u.owners[0], ingresos: u.ingresos, gastos: [], inv: [], deu: [], trm: 4200 });
  it("$15 M/mes: la columna usa el saldo de taxCO y cuadra con la tarjeta", () => {
    const u = user(15e6), d = estimarImpuesto(u).detalle.find((x) => x.name === "Luis"), fd = fdDe(u);
    const col = saldoResumen(fd, false);
    expect(col.saldoAPagar).toBe(d.saldoAPagar);
    expect(col.saldoAFavor).toBeCloseTo(d.saldoAFavor, 0);
    expect(col.saldoAFavor).toBeGreaterThan(0);
    expect(fd.saldoAFavorOpt - col.saldoAFavor).toBeCloseTo(ahorroPvAfc(fd), -2);
  });
  it("$10 M/mes: máximo PV+AFC = $2,88 M/mes (tope compartido, sin doble conteo)", () => {
    const fd = fdDe(user(10e6));
    expect(Math.round(fd.pvMax / 12 / 1e4) / 100).toBeCloseTo(2.88, 2);
  });
});

describe("UVT sale del mismo año gravable que taxCO", () => {
  it("recomendaciones y simulador: tope y tarifa con el mismo AG", () => {
    expect(UVT_RECOS).toBe(uvtForYear(AG_RECOS));
    const u = user(10e6);
    const fd = adapterOwnerPlan({ owner: u.owners[0], ingresos: u.ingresos, gastos: [], inv: [], deu: [], trm: 4200 });
    const d = estimarImpuesto(u, { ag: fd.ag }).detalle.find((x) => x.name === "Luis");
    expect(fd.ag).toBe(AG_RECOS);
    expect(fd.uvt).toBe(uvtForYear(fd.ag));
    expect(fd.impSin).toBeCloseTo(d.impBruto, 0);
    expect(d.pvMax).toBeLessThanOrEqual(3800 * fd.uvt);
    expect(etiquetaAG(fd)).toBe(`AG ${fd.ag} · UVT $${fd.uvt.toLocaleString("es-CO")}`);
  });
  it("AG 2026 → UVT $52.374, tope 3.800 UVT = $199.021.200; AG 2025 → $49.799", () => {
    expect(uvtForYear(2026)).toBe(52374);
    expect(3800 * uvtForYear(2026)).toBe(199021200);
    expect(uvtForYear(2025)).toBe(49799);
    if (DEFAULT_AG === 2026) expect(etiquetaAG({ ag: 2026, uvt: 52374 })).toBe("AG 2026 · UVT $52.374");
  });
});

describe("Wizard: tope PV/AFC con la UVT de su año gravable", () => {
  it("proyección AG 2026 → $199.021.200 con etiqueta; declaración AG 2025 → $189.236.200", () => {
    expect(topePvAfcAnual(2026)).toEqual({ ag: 2026, uvt: 52374, tope: 199021200 });
    expect(topePvAfcAnual(2025)).toEqual({ ag: 2025, uvt: 49799, tope: 189236200 });
    expect(etiquetaAG({ ag: 2026 })).toBe("AG 2026 · UVT $52.374");
  });
  it("el tope y el impuesto del wizard usan el mismo AG", () => {
    const t = topePvAfcAnual(AG_PROYECCION);
    const d = estimarImpuesto(user(60e6), { ag: AG_PROYECCION }).detalle[0];
    expect(t.uvt).toBe(uvtForYear(AG_PROYECCION));
    expect(d.pvMax).toBe(t.tope); // 30% de 60M/mes supera 3.800 UVT → tope exacto del mismo año
  });
});

describe("Wizard medicina prepagada: 16 UVT/mes del AG de proyección", () => {
  it("AG 2026 → $837.984/mes", () => {
    expect(AG_PROYECCION).toBe(2026);
    expect(topeMedicinaMensual(AG_PROYECCION)).toBe(837984);
    expect(topeMedicinaMensual(2025)).toBe(16 * 49799);
  });
});

describe("Tarjeta y REC 1/REC 2: mismo aporte y mismo ahorro (helper compartido)", () => {
  for (const [sal, esp] of [[15e6, 6236425], [10e6, 2436750]]) it(`$${sal / 1e6}M/mes`, () => {
    const u = user(sal);
    const fd = adapterOwnerPlan({ owner: u.owners[0], ingresos: u.ingresos, gastos: [], inv: [], deu: [], trm: 4200 });
    const d = estimarImpuesto(u, { ag: AG_RECOS }).detalle[0];
    const recs = generarRecomendacionesEstrategicas(u, u.owners[0], { ...d, impuesto: Math.max(d.impBruto, 1e6) }) || [];
    const r1 = recs.find((r) => r.id === "aporte_pv_estrategico"), r2 = recs.find((r) => r.id === "cuenta_afc");
    expect(r1 && r2).toBeTruthy();
    expect(Math.round(ahorroPvAfc(fd))).toBe(esp);
    for (const r of [r1, r2]) {
      expect(r.inversion.monto).toBe(fd.aportePvAfc);
      expect(r.ahorroAnual.monto).toBe(Math.round(ahorroPvAfc(fd)));
      expect(r.ahorroAnual.calculoDetallado).toContain(fd.aportePvAfc.toLocaleString("es-CO"));
    }
    // ahorro = impuesto a cargo sin aporte − con ese mismo aporte, corrido en taxCO
    const con = estimarImpuesto(user(sal, aporte("AP_TRIB_PV", fd.aportePvAfc / 12)), { ag: AG_RECOS }).detalle[0];
    expect(d.impBruto - con.impBruto).toBeCloseTo(ahorroPvAfc(fd), -1);
    expect(r1.etiqueta).toBe(ETIQUETA_AG_RECOS);
    expect(r1.nota).toBe(NOTA_FIJA_PV_AFC);
    console.log("FIG", sal, fd.aportePvAfc, Math.round(ahorroPvAfc(fd)));
  });
});

it("recomendaciones estratégicas: sin copy de 25 % / 2.500 UVT para PV/AFC", () => {
  const u = user(40e6); const d = estimarImpuesto(u, { ag: AG_RECOS }).detalle[0];
  const recs = generarRecomendacionesEstrategicas(u, u.owners[0], d) || [];
  const txt = JSON.stringify(recs);
  expect(txt).not.toMatch(/2\.?500 UVT|cap 25/);
  const pv = recs.find((r) => r.id === "aporte_pv_estrategico");
  if (pv) { expect(pv.descripcion).toMatch(/podría ser exento/); expect(pv.etiqueta).toBe(ETIQUETA_AG_RECOS); expect(pv.nota).toBe(NOTA_FIJA_PV_AFC); }
});

import { sugerenciaPvAfc, textoTopePvAfc } from "../../src/lib/sugerenciaPvAfc.js";
describe("Regla Finanzas: aporte = min(flujo libre tras fondo de emergencia, espacio fiscal)", () => {
  const gastosArr = (m) => [{ id: "g1", owner: "o1", cat: "Vivienda", nombre: "Gastos", m, tipo: "fijo" }];
  const casos = (salMes, gastoMes) => {
    const u = user(salMes, { Vivienda: gastosArr(gastoMes) });
    const fd = adapterOwnerPlan({ owner: u.owners[0], ingresos: u.ingresos, gastos: gastosArr(gastoMes), inv: [], deu: [], trm: 4200 });
    const d = estimarImpuesto(u, { ag: AG_RECOS }).detalle[0];
    const recs = generarRecomendacionesEstrategicas(u, u.owners[0], { ...d, impuesto: Math.max(d.impBruto, 1e6) }) || [];
    return { u, fd, r1: recs.find((r) => r.id === "aporte_pv_estrategico"), r2: recs.find((r) => r.id === "cuenta_afc"), s: sugerenciaPvAfc(u, u.owners[0], { ag: AG_RECOS }) };
  };
  it("flujo libre NETO: resta retención (sin aporte), salud, pensión y FSP antes del fondo", () => {
    const c = casos(15e6, 0), dq = c.s.descuentos;
    const d0 = estimarImpuesto(c.u, { ag: AG_RECOS }).detalle[0];
    expect(dq.retencion).toBe(d0.retefuenteNat);
    expect(dq.pension).toBe(15e6 * 12 * 0.04);
    expect(dq.salud).toBe(15e6 * 12 * 0.04);
    expect(dq.fsp).toBe(15e6 * 12 * 0.01);
    expect(c.s.flujoNetoAnual).toBe(15e6 * 12 - dq.total);
    console.log("FIG desc", JSON.stringify(dq), c.s.flujoNetoAnual);
  });
  it("$15M con $11M de gastos: aporte < 15.000.000, tarjeta = REC 1 = REC 2", () => {
    const c = casos(15e6, 11e6);
    expect(c.s.aporte).toBeLessThan(15e6);
    expect(c.fd.aportePvAfc).toBe(c.s.aporte);
    expect(c.fd.ahorroPvAfc).toBe(c.s.ahorro || 0);
    for (const r of [c.r1, c.r2].filter(Boolean)) { expect(r.inversion?.monto ?? 0).toBe(c.s.aporte); expect(r.ahorroAnual.monto).toBe(c.fd.ahorroPvAfc); }
    if (c.s.aporte > 0) {
      const sin = estimarImpuesto(c.u, { ag: AG_RECOS }).detalle[0];
      const con = estimarImpuesto({ ...c.u, gas: { ...c.u.gas, ...aporte("AP_TRIB_PV", c.s.aporte / 12) } }, { ag: AG_RECOS }).detalle[0];
      expect(c.fd.ahorroPvAfc).toBe(Math.round(sin.impBruto - con.impBruto));
    }
    console.log("FIG 11M", JSON.stringify({ motivo: c.s.motivo, neto: c.s.flujoNetoAnual, falt: c.s.faltanteEmergencia, libre: c.s.flujoLibreAnual, aporte: c.s.aporte, ahorro: c.s.ahorro }));
  });
  it("flujo libre bajo: tarjeta, REC 1 y REC 2 bajan igual, ahorro = taxCO con ESE aporte", () => {
    const alto = casos(15e6, 0), bajo = casos(15e6, 9e6);
    expect(bajo.r2.inversion.monto).toBe(bajo.s.aporte); expect(bajo.r2.ahorroAnual.monto).toBe(bajo.fd.ahorroPvAfc);
    expect(bajo.fd.aportePvAfc).toBeLessThan(alto.fd.aportePvAfc);
    expect(bajo.fd.aportePvAfc).toBe(bajo.s.aporte);
    expect(bajo.s.aporte).toBe(Math.round(Math.min(bajo.s.flujoLibreAnual, bajo.s.espacioFiscal)));
    expect(bajo.r1.inversion.monto).toBe(bajo.fd.aportePvAfc);
    expect(bajo.r1.ahorroAnual.monto).toBe(bajo.fd.ahorroPvAfc);
    const sin = estimarImpuesto(bajo.u, { ag: AG_RECOS }).detalle[0];
    const con = estimarImpuesto({ ...bajo.u, gas: { ...bajo.u.gas, ...aporte("AP_TRIB_PV", bajo.s.aporte / 12) } }, { ag: AG_RECOS }).detalle[0];
    expect(bajo.fd.ahorroPvAfc).toBe(Math.round(sin.impBruto - con.impBruto));
    expect(bajo.r1.descripcion).toMatch(/^Aportando \$[\d.]+\/mes \(\$[\d.]+ al año\) pagarías \$[\d.]+ menos de impuesto\./);
    expect(bajo.r1.tope).toBe(`Tope legal: $${Math.round(bajo.s.topeAnual / 12).toLocaleString("es-CO")}/mes`);
    // nunca proporcional: el ahorro con el aporte reducido no es una regla de tres
    expect(bajo.fd.ahorroPvAfc).not.toBe(Math.round(alto.fd.ahorroPvAfc * bajo.s.aporte / alto.fd.aportePvAfc));
    console.log("FIG bajo", bajo.s.flujoLibreAnual, bajo.s.aporte, bajo.fd.ahorroPvAfc);
  });
  it("tope legal a $15M/mes = $4.320.000/mes", () => {
    expect(textoTopePvAfc(casos(15e6, 0).s)).toBe("Tope legal: $4.320.000/mes");
  });
  it("gastos superan ingresos (flujo neto <= 0): mensaje (a), sin cifra de ahorro", () => {
    const c = casos(15e6, 20e6);
    expect(c.s.sinFlujo).toBe(true); expect(c.s.motivo).toBe("gastos");
    expect(c.fd.aportePvAfc).toBe(0); expect(c.fd.ahorroPvAfc).toBe(0);
    expect(c.r1.ahorroAnual.monto).toBe(0);
    expect(c.r1.descripcion.startsWith('Hoy tus gastos superan tus ingresos, así que no te sugerimos aportar. Revisa tus gastos en "Flujo de caja" y vuelve cuando te quede un margen.')).toBe(true);
    expect(c.r1.descripcion).not.toMatch(/pagarías/);
  });
  it("flujo positivo pero todo va al fondo de emergencia: mensaje (b) con el faltante, sin cifra de ahorro", () => {
    const c = casos(15e6, 11.5e6);
    expect(c.s.flujoNetoAnual).toBeGreaterThan(0); expect(c.s.motivo).toBe("fondo");
    expect(c.fd.aportePvAfc).toBe(0); expect(c.fd.ahorroPvAfc).toBe(0);
    expect(c.r1.ahorroAnual.monto).toBe(0);
    expect(c.r1.descripcion.startsWith(`Primero completa tu fondo de emergencia (te faltan $${c.s.faltanteEmergencia.toLocaleString("es-CO")}); después te sugerimos cuánto aportar.`)).toBe(true);
    expect(c.r1.descripcion).not.toMatch(/pagarías/);
  });
});
