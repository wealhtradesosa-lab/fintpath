// 29-dic-2026 — El bloque de nómina muestra el salario mínimo vigente y el costo del empleado.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import NominaCampos from "../../src/components/NominaCampos.jsx";

const T = { bg3: "#111", border: "#333", txt: "#fff", txt2: "#ccc", txt3: "#999" };

describe("NominaCampos", () => {
  it("apagado: solo el interruptor", () => {
    const html = renderToStaticMarkup(React.createElement(NominaCampos, { nomina: {}, onChange: () => {}, año: 2026, T }));
    expect(html).toContain("Es el salario de un empleado");
    expect(html).not.toContain("Salario mínimo Colombia");
  });
  it("encendido: salario mínimo vigente y el del año siguiente, primas y liquidación", () => {
    const html = renderToStaticMarkup(React.createElement(NominaCampos, { nomina: { activa: true, salarioBasico: 2000000, liquidacionAnual: 3500000 }, onChange: () => {}, año: 2026, T }));
    expect(html).toContain("Salario mínimo Colombia 2026: <b");
    expect(html).toContain("$1.750.905");
    expect(html).toContain("Salario mínimo Colombia 2027");
    expect(html).toContain("$1.927.746");
    expect(html).toContain("Prima de junio");
    expect(html).toContain("Prima de diciembre");
    expect(html).toContain("Liquidación anual (diciembre)");
    expect(html).toContain("Es una estimación.");
    expect(html).toContain("valídalos con tu contador");
    expect(html).toContain("¿Se descuenta en impuestos?");
    expect(html).toContain("nómina electrónica");
    expect(html).toContain("Auxilio de transporte");
  });
});
