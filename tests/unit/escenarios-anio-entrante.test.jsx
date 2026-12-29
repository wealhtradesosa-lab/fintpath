// 29-dic-2026 (Santiago: «no es muy clara la guardada del escenario año entrante… ni si se pueden tener varios escenarios
// de año entrante y uno elegir el que quiere revisar»).
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import SimuladorFuturo from "../../src/components/SimuladorFuturo.jsx";

const Y = new Date().getFullYear() + 1;
const user = { trm: 4200, inv: [], deudas: [], gastos: {}, ingresos: [{ id: "s", nombre: "Salario", categoria: "Salario", m: 10e6, frecuencia: "mensual" }], owners: [{ id: "own_1", name: "Yo", type: "natural" }] };

describe("Escenarios del Año entrante", () => {
  it("sin escenario: dice que no está guardado y que se guarda solo con el primer cambio", () => {
    const html = renderToStaticMarkup(React.createElement(SimuladorFuturo, { user, escenarios: [], onUpdate: () => {} }));
    expect(html).toContain("igual que hoy (sin guardar)");
    expect(html).toContain("se guarda solo");
    expect(html).toContain("+ Nuevo");
  });
  it("con varios: todos a la vista para elegir, y el abierto dice cuándo se guardó", () => {
    const esc = [
      { id: "a", nombre: "Mi " + Y, año: Y, cambios: [{ id: "c", tipo: "nuevo", kind: "gas", nombre: "X", monto: 1 }], actualizado: new Date().toISOString() },
      { id: "b", nombre: "Vendo Orlando", año: Y, cambios: [{ id: "d", tipo: "nuevo", kind: "gas", nombre: "Y", monto: 1 }], actualizado: new Date().toISOString() },
    ];
    const html = renderToStaticMarkup(React.createElement(SimuladorFuturo, { user, escenarios: esc, onUpdate: () => {} }));
    expect(html).toContain("Tus escenarios (puedes tener varios y elegir cuál revisar)");
    expect(html).toContain("Mi " + Y + " · " + Y);
    expect(html).toContain("Vendo Orlando · " + Y);
    expect(html).toContain("Guardado hoy a las");
    expect(html).toContain("Duplicar");
  });
});
