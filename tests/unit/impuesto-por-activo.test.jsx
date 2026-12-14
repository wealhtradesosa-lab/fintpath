// 14-dic-2026 — Impuesto del año por titular y por activo, leyendo las conexiones de las fichas.
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { impuestoPorActivo, estimadoSociedad } from "../../src/lib/impuestoPorActivo.js";
import ImpuestoDelAnio from "../../src/components/ImpuestoDelAnio.jsx";

const lag = { id: "lag", name: "inversiones lagoon", type: "juridica" };
const inv = [{ id: "pm", n: "PROPIEDAD PUERTO MADERO", tp: "Real Estate" }, { id: "rf", n: "RAPICREDTI FONDEO", tp: "Fondo de Inversión" }];
const fila = (kind, nombre, anual, ref, cat = "") => ({ kind, nombre, cat, meses: Array(12).fill(anual / 12), ref: { owner: "lag", ...ref } });
const filas = [
  fila("ing", "RENTA LAKE HOUSE TRADICIONAL", 351e6, { activoId: "pm", categoria: "Arriendo", fiscalCode: "NOL_ARRIENDO_INMUEBLE" }),
  fila("ing", "RENTA DOMO", 102e6, { activoId: "pm", categoria: "Arriendo", fiscalCode: "NOL_ARRIENDO_INMUEBLE" }),
  fila("ing", "FONDO HOY RAPICREDIT", 657.6e6, { activoId: "rf", categoria: "Rentas de capital", fiscalCode: "CAP_RENDIMIENTO_GENERICO" }),
  fila("ing", "dividendos rapicredit", 78e6, { categoria: "Dividendos", fiscalCode: "DIV_ART49_NO_GRAVADOS" }),
  fila("ing", "FONDO COMO DIVIDENDO", 10e6, { categoria: "Dividendos", fiscalCode: "DIV_ART49_GRAVADOS" }),
  fila("gas", "COLEGIO", 29e6, { fiscalCode: "GAS_JUR_DEDUCIBLE" }, "Educación"),
  fila("gas", "SALARIO MAYORDOMO", 21.6e6, { activoId: "pm" }),
  fila("gas", "COMISION OSCAR", 11.7e6, { activoId: "pm" }),
  fila("gas", "BROOKFORT", 30.8e6, { fiscalCode: "GAS_JUR_HONORARIOS_PROF" }, "Honorarios"),
  fila("gas", "ARRIENDO CASA", 124.8e6, { fiscalCode: "GAS_JUR_NO_DEDUCIBLE" }),
  { kind: "ing", nombre: "SALARIO SOSA", meses: Array(12).fill(13.3e6), ref: { owner: "sosa" } },
];
const dueño = (f) => f.ref?.owner || "na";

describe("impuesto por activo", () => {
  const d = impuestoPorActivo({ filas, inv, owner: lag, trm: 3500, dueño });
  it("agrupa ingresos y gastos por su activo, con lo que deja cada uno", () => {
    const pm = d.activos.find((a) => a.id === "pm");
    expect(pm.ingresos.map((x) => x.nombre)).toEqual(["RENTA LAKE HOUSE TRADICIONAL", "RENTA DOMO"]);
    expect(pm.gastos.map((x) => x.nombre)).toEqual(["SALARIO MAYORDOMO", "COMISION OSCAR"]);
    expect(pm.neto).toBeCloseTo(351e6 + 102e6 - 21.6e6 - 11.7e6, -2);
  });
  it("dividendos no suman en sociedades; gastos generales solo los deducibles; nada de otro titular", () => {
    expect(d.sinActivo.find((x) => x.nombre === "dividendos rapicredit")).toMatchObject({ gravado: false });
    expect(d.sinActivo.find((x) => x.nombre === "FONDO COMO DIVIDENDO")).toMatchObject({ gravado: true });
    expect(Object.fromEntries(d.generales.map((g) => [g.nombre, g.on]))).toEqual({ BROOKFORT: true, COLEGIO: false });
    expect(d.generalesTot).toBeCloseTo(30.8e6, -2);
    expect(d.gravados).toBeCloseTo(351e6 + 102e6 + 657.6e6 + 10e6, -2);
    const prendido = impuestoPorActivo({ filas, inv, owner: lag, trm: 3500, dueño, generalesOn: { "Educación::COLEGIO": true } });
    expect(prendido.generalesTot).toBeCloseTo(30.8e6 + 29e6, -2);
    expect(JSON.stringify(d)).not.toContain("SALARIO SOSA");
  });
  it("palancas y número del contador", () => {
    const base = estimadoSociedad(d, {});
    expect(base.impuesto).toBeCloseTo((d.gravados - d.costosActivos - d.generalesTot) * 0.35, -2);
    const con = estimadoSociedad(d, { extra: 100e6 });
    expect(base.impuesto - con.impuesto).toBeCloseTo(35e6, -2);
    expect(estimadoSociedad(d, { contador: 150e6 }).impuesto).toBe(150e6);
  });
  it("se dibuja con las tarjetas por activo y la cuenta", () => {
    const html = renderToString(createElement(ImpuestoDelAnio, { filas, owners: [lag, { id: "sosa", name: "Sosa", type: "natural" }], inv, trm: 3500, dueño, año: 2027, impDetalle: [], ajustes: {}, onAjustes: () => {} })).replace(/<!-- -->/g, "");
    expect(html).toContain("PROPIEDAD PUERTO MADERO");
    expect(html).toContain("Deja para el impuesto");
    expect(html).toContain("Pagas al declarar en 2028");
    expect(html).toContain("Gastos de la sociedad que no son de un activo");
  });
});
