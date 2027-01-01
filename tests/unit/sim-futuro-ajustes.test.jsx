import { describe, it, expect, vi } from "vitest";

// 31-dic-2026: estas pruebas tienen las cifras de 2026 y el año sale de la fecha; se fija a mediados de 2026 para que
// no cambien el 1 de enero (igual que us-tax-2026.test.js).
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-06-15T12:00:00")); });
import { aplicarAjustes, montoTipicoFila } from "../../src/components/SimuladorFuturo.jsx";

const filas = [
  { key: "a", kind: "ing", meses: [0, 0, 0, 24, 24, 24, 24, 24, 24, 24, 24, 24] },
  { key: "b", kind: "gas", meses: Array(12).fill(20) },
];

describe("¿Y si…? del año entrante", () => {
  it("sin ajustes devuelve las mismas filas", () => {
    expect(aplicarAjustes(filas, {})).toBe(filas);
  });
  it("escala los 12 meses del ítem ajustado y deja los demás", () => {
    const r = aplicarAjustes(filas, { b: 0.5 });
    expect(r[1].meses.every((v) => v === 10)).toBe(true);
    expect(r[0]).toBe(filas[0]);
    expect(filas[1].meses[0]).toBe(20);
  });
  it("el monto típico promedia solo los meses con monto", () => {
    expect(montoTipicoFila(filas[0], [0, 1, 2, 3, 4])).toBe(24);
    expect(montoTipicoFila(filas[0], [0, 1])).toBe(0);
  });
});

import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import SimuladorFuturo from "../../src/components/SimuladorFuturo.jsx";

describe("Año entrante sin escenario", () => {
  const user = {
    trm: 4000, owners: [{ id: "own_1", name: "Personal", type: "natural" }],
    ingresos: [{ id: "i1", nombre: "Arriendo local", categoria: "Arriendo", mensual: 10000000, moneda: "COP", frecuencia: "mensual", rentaPasiva: true, owner: "own_1" }],
    gastos: { Vivienda: [{ id: "g1", c: "Hogar", m: 6000000, moneda: "COP", frecuencia: "mensual", owner: "own_1" }] },
    deudas: [], inv: [],
  };
  it("abre «igual que hoy», en el paso 1, sin pedir crear un escenario", () => {
    const html = renderToStaticMarkup(createElement(SimuladorFuturo, { user, escenarios: [], onUpdate: () => {} }));
    expect(html).toContain("igual que hoy");
    expect(html).not.toContain("Crea un escenario para empezar");
    expect(html).toContain("Ajusta 2027");
    expect(html).toContain("Paso 1 de 4 · Lo que tienes");
    expect(html).not.toContain("Sobre qué se calcula y qué puedes mover"); // 14-dic: el impuesto se calcula solo en Impuestos
  });
  it("29-dic: cada renglón va en una línea con «Cambiar»; ya no hay deslizador en cada fila (guardaba cambios sin querer)", () => {
    const html = renderToStaticMarkup(createElement(SimuladorFuturo, { user, escenarios: [], onUpdate: () => {}, pasoInicial: "ajustar", subInicial: 3 }));
    expect(html).toContain('data-testid="grupo-own_1:ing"');
    expect(html).toContain('data-testid="grupo-own_1:gas"');
    expect(html).toContain("$10.000.000");
    expect(html).not.toContain("Cuánto al mes en 2027");
    expect(html).not.toContain('type="range"');
  });
  it("«Cómo queda» muestra la respuesta, la barra de bienestar y la gráfica de lo que entra y sale", () => {
    const html = renderToStaticMarkup(createElement(SimuladorFuturo, { user, escenarios: [], onUpdate: () => {}, pasoInicial: "resultado" }));
    expect(html).toContain("Nivel de Libertad");
    expect(html).toContain("lo que entra y lo que sale");
    expect(html).not.toContain("Cuánto al mes en 2027");
  });
  it("un escenario guardado sin cambios no se abre solo", () => {
    const html = renderToStaticMarkup(createElement(SimuladorFuturo, { user, escenarios: [{ id: "e1", nombre: "Mi 2027", año: 2027, cambios: [] }], onUpdate: () => {} }));
    expect(html).toContain("igual que hoy");
    expect(html).not.toContain("Escenario guardado: Mi 2027");
  });
});
