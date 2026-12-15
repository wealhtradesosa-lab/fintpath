// 14-dic-2026 — Calculadora de declaración: los costos no crecen en la misma proporción cuando los ingresos
// se disparan. Caso real (Lagoon): F-110 2025 con ingresos $92,9 M y costos $92,5 M (99,6 %); en 2026 recibe
// $1.236 M, casi todo intereses. Con la proporción, la base era $5,5 M y el impuesto $1,9 M.
import { describe, it, expect } from "vitest";
import { estimarDesdeDeclaracion, UMBRAL_CRECIMIENTO_COSTOS } from "../../src/lib/rentaDesdeDeclaracion.js";

const sociedad = (renglones) => ({ id: "lag", name: "inversiones lagoon", type: "juridica", declaraciones: [{ tipo: "F110", anoGravable: 2025, renglones }] });
const lagoon = sociedad({ ingresosBrutos: 92_900_000, costosDeducciones: 92_489_000, rentaLiquidaGravable: 411_000, impuestoCalculado: 144_000, impuestoNeto: 144_000, saldoPagar: 198_000 });

describe("calculadora: costos cuando los ingresos crecen mucho", () => {
  it("Lagoon: con ingresos 13 veces lo declarado, los costos se toman en pesos y el impuesto deja de ser absurdo", () => {
    const lista = [
      { id: "rf", nombre: "FONDO HOY RAPICREDIT", tipo: "capital", monto: 478_800_000 },
      { id: "lh", nombre: "RENTA LAKE HOUSE", tipo: "arriendo", monto: 655_200_000 },
      { id: "dm", nombre: "RENTA DOMO", tipo: "arriendo", monto: 102_000_000 },
    ];
    const e = estimarDesdeDeclaracion(lagoon, { lista2026: lista });
    expect(e.costosModo).toBe("fijos");
    expect(e.costosFijos).toBeGreaterThan(92_000_000);
    expect(e.costosFijos).toBeLessThan(100_000_000);
    // base ≈ 1.236 M − ~97 M de costos; al 35 %: alrededor de 398 M (antes: 1,9 M).
    expect(e.base).toBeGreaterThan(1_130_000_000);
    expect(e.renta).toBeGreaterThan(390_000_000);
    expect(e.renta).toBeLessThan(410_000_000);
  });

  it("los gastos de cada ingreso se restan aparte", () => {
    const sin = estimarDesdeDeclaracion(lagoon, { lista2026: [{ id: "lh", tipo: "arriendo", monto: 655_200_000 }] });
    const con = estimarDesdeDeclaracion(lagoon, { lista2026: [{ id: "lh", tipo: "arriendo", monto: 655_200_000, costos: 100_000_000 }] });
    expect(sin.base - con.base).toBeCloseTo(100_000_000, -3);
  });

  it("si los ingresos se parecen a lo declarado, todo queda como antes (proporción)", () => {
    const estable = sociedad({ ingresosBrutos: 880e6, costosDeducciones: 310e6, rentaLiquidaGravable: 570e6, impuestoCalculado: 199.5e6, impuestoNeto: 199.5e6 });
    const e = estimarDesdeDeclaracion(estable, { lista2026: [{ id: "a", tipo: "otro", monto: 880e6 * (1 + UMBRAL_CRECIMIENTO_COSTOS - 0.05) }] });
    expect(e.costosModo).toBe("proporcion");
    expect(e.base).toBeCloseTo(570e6 * (1 + UMBRAL_CRECIMIENTO_COSTOS - 0.05), -2);
  });

  it("lo que pesa cada ingreso en el impuesto suma coherente en modo de costos fijos", () => {
    const e = estimarDesdeDeclaracion(lagoon, { lista2026: [{ id: "rf", tipo: "capital", monto: 478_800_000 }, { id: "dm", tipo: "arriendo", monto: 102_000_000 }] });
    const rf = e.aportesLista.find((x) => x.id === "rf").impuesto;
    expect(rf).toBeCloseTo(478_800_000 * 0.35, -5); // los costos fijos ya los absorbe el otro ingreso
  });
});

import { costosConectados, opcionesCostos } from "../../src/lib/rentaDesdeDeclaracion.js";

describe("calculadora: gastos conectados al activo de cada ingreso", () => {
  // Puerto Madero: dos rentas (tradicional y corta) y gastos conectados a la propiedad; un gasto suelto no cuenta.
  const u = {
    trm: 3500,
    inv: [{ id: "pm", n: "PROPIEDAD PUERTO MADERO" }],
    ingresos: [
      { id: "trad", nombre: "RENTA LAKE HOUSE TRADICIONAL", activoId: "pm", owner: "lag" },
      { id: "corta", nombre: "RENTA LAKE HOUSE (RENTA CORTA)", activoId: "pm", owner: "lag" },
      { id: "rf", nombre: "FONDO HOY RAPICREDIT", owner: "lag" },
    ],
    gas: {
      "Inmueble arrendado": [{ c: "COMISION OSCAR", m: 3_900_000, frecuencia: "mensual", activoId: "pm" }],
      Mantenimiento: [{ c: "AYUDANTES PUERTO MADERO", m: 350_000, frecuencia: "mensual", activoId: "pm" }, { c: "SAL PISCINA", m: 35_000, frecuencia: "mensual", activoId: "pm", sim: false }],
      Alimentación: [{ c: "MERCADO CASA", m: 5_500_000, frecuencia: "mensual" }],
    },
  };
  const lista = [
    { id: "a", desde: "trad", tipo: "arriendo", monto: 300_000_000 },
    { id: "b", desde: "corta", tipo: "arriendo", monto: 100_000_000 },
    { id: "c", desde: "rf", tipo: "capital", monto: 478_800_000 },
  ];

  it("toma los gastos encendidos conectados al activo y los reparte entre sus ingresos", () => {
    const m = costosConectados(u, lista, { pm: "PROPIEDAD PUERTO MADERO" });
    const total = (3_900_000 + 350_000) * 12; // el apagado no cuenta; el mercado no está conectado
    expect(m.a.monto + m.b.monto).toBeCloseTo(total, -1);
    expect(m.a.monto).toBeCloseTo(total * 0.75, -1);
    expect(m.a.activo).toBe("PROPIEDAD PUERTO MADERO");
    expect(m.c).toBeUndefined(); // un ingreso sin activo no trae gastos
  });

  it("si no escribes nada se restan solos; si escribes un valor, manda el tuyo", () => {
    const sociedadL = { id: "lag", name: "inversiones lagoon", type: "juridica", declaraciones: [{ tipo: "F110", anoGravable: 2025, renglones: { ingresosBrutos: 92_900_000, costosDeducciones: 92_489_000, rentaLiquidaGravable: 411_000, impuestoCalculado: 144_000, impuestoNeto: 144_000 } }] };
    const sinAuto = estimarDesdeDeclaracion(sociedadL, { lista2026: lista });
    const conAuto = estimarDesdeDeclaracion(sociedadL, { lista2026: lista }, opcionesCostos(u, { lista2026: lista }));
    expect(sinAuto.base - conAuto.base).toBeCloseTo((3_900_000 + 350_000) * 12, -2);
    const escrito = lista.map((x) => (x.id === "a" ? { ...x, costos: 0 } : x));
    const conEscrito = estimarDesdeDeclaracion(sociedadL, { lista2026: escrito }, opcionesCostos(u, { lista2026: escrito }));
    expect(conEscrito.base).toBeGreaterThan(conAuto.base);
  });
});

import { gastosGeneralesSociedad, retencionDeFila } from "../../src/lib/rentaDesdeDeclaracion.js";

describe("calculadora de sociedades: gastos generales deducibles y retenciones", () => {
  const lag = { id: "lag", name: "inversiones lagoon", type: "juridica", declaraciones: [{ tipo: "F110", anoGravable: 2025, renglones: { ingresosBrutos: 92_900_000, costosDeducciones: 92_489_000, rentaLiquidaGravable: 411_000, impuestoCalculado: 144_000, impuestoNeto: 144_000 } }] };
  const u = { trm: 3500, inv: [], ingresos: [], gas: {
    Honorarios: [{ c: "BROOKFORT", m: 30_800_000, frecuencia: "anual", owner: "lag", fiscalCode: "GAS_JUR_HONORARIOS_PROF" }],
    Nómina: [{ c: "NOMINA", m: 10_000_000, frecuencia: "mensual", owner: "lag", fiscalCode: "GAS_JUR_NOMINA" }],
    Vivienda: [{ c: "ARRIENDO CASA", m: 10_400_000, frecuencia: "mensual", owner: "lag", fiscalCode: "GAS_JUR_NO_DEDUCIBLE" }],
    Transporte: [{ c: "CAMIONETA", m: 2_000_000, frecuencia: "mensual", owner: "lag", fiscalCode: "GAS_HON_VEHICULO" }],
    Otro: [{ c: "DE OTRO", m: 5_000_000, frecuencia: "mensual", owner: "sosa", fiscalCode: "GAS_JUR_DEDUCIBLE" }],
  } };
  it("suma solo lo deducible a nombre de la sociedad (vehículo al 50 %)", () => {
    const g = gastosGeneralesSociedad(u, lag);
    expect(g.items.map((x) => x.nombre)).toEqual(expect.arrayContaining(["NOMINA", "CAMIONETA"]));
    expect(g.items.map((x) => x.nombre)).not.toContain("ARRIENDO CASA");
    expect(g.items.map((x) => x.nombre)).not.toContain("DE OTRO");
    expect(g.items.find((x) => x.nombre === "CAMIONETA").anual).toBe(12_000_000);
  });
  it("si superan los costos declarados, mandan los registrados", () => {
    const lista = [{ id: "rf", tipo: "capital", monto: 478_800_000 }];
    const base = estimarDesdeDeclaracion(lag, { lista2026: lista });
    const con = estimarDesdeDeclaracion(lag, { lista2026: lista }, { gastosGenerales: gastosGeneralesSociedad(u, lag) });
    expect(con.costosModo).toBe("fijos-registrados");
    expect(con.base).toBeLessThan(base.base);
  });
  it("retenciones: típicas por tipo si no se escriben; las escritas mandan; bajan lo que se paga al declarar", () => {
    expect(retencionDeFila({ tipo: "arriendo", monto: 100e6 }, false)).toBeCloseTo(3.5e6);
    expect(retencionDeFila({ tipo: "capital", monto: 100e6 }, false)).toBeCloseTo(7e6);
    expect(retencionDeFila({ tipo: "arriendo", monto: 100e6, retencion: 1e6 }, false)).toBe(1e6);
    expect(retencionDeFila({ tipo: "arriendo", monto: 100e6 }, true)).toBeCloseTo(3.5e6); // 14-dic: personas naturales también estiman por ley
    const sinRet = estimarDesdeDeclaracion(lag, { lista2026: [{ id: "a", tipo: "arriendo", monto: 400e6, retencion: 0 }] });
    const conRet = estimarDesdeDeclaracion(lag, { lista2026: [{ id: "a", tipo: "arriendo", monto: 400e6 }] });
    expect(conRet.renta).toBeCloseTo(sinRet.renta, -2);
    expect(conRet.totalAlDeclarar).toBeLessThan(sinRet.totalAlDeclarar - 14e6);
  });
});
