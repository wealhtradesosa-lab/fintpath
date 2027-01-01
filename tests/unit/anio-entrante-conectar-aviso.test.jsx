// 29-dic-2026 (Santiago): conectar a un activo desde Año entrante, y aviso cuando un cambio guardado ya no coincide con tus datos
// (caso renta de Orlando: «me salió un valor muy diferente… lo tuve que deshacer»).
// El aviso se ve en tres niveles: en el paso (arriba), en el bloque y en el renglón. El detalle de cada nivel se prueba en
// ajusta-anio.test.jsx; aquí, la pantalla completa con sus datos conectados.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import SimuladorFuturo from "../../src/components/SimuladorFuturo.jsx";

const Y = new Date().getFullYear() + 1;
const user = {
  trm: 4200, owners: [{ id: "own_1", name: "Yo", type: "natural" }],
  inv: [{ id: "or", n: "Casa Orlando", va: 1e9 }], deudas: [], gastos: {},
  ingresos: [{ id: "ro", nombre: "Renta Orlando", categoria: "Arriendo", m: 12e6, frecuencia: "mensual", owner: "own_1" }],
};
const render = (esc, extra = {}) => renderToStaticMarkup(React.createElement(SimuladorFuturo, { user, escenarios: esc, onUpdate: () => {}, pasoInicial: "ajustar", ...extra }));
const cambio = (base) => [{ id: "e", nombre: "Mi " + Y, año: Y, cambios: [{ id: "c", tipo: "cambia", kind: "ing", ref: "ing:id:ro", nombre: "Renta Orlando", desdeMes: 1, monto: 30e6, modo: "monto", ...(base === undefined ? {} : { base }) }] }];

describe("Año entrante: conectar y avisar", () => {
  it("el paso 1 dice cómo pegarle algo a un activo, solo si se puede guardar en tus datos", () => {
    expect(render([], { onConectar: () => {} })).toContain("¿Falta algo de un activo? Búscalo en el paso 3, toca «Cambiar» y conéctalo a su activo.");
    expect(render([])).not.toContain("¿Falta algo de un activo?");
  });
  it("si tus datos cambiaron después de guardar el cambio, lo avisa desde cualquier paso", () => {
    const html = render(cambio(9e6));
    const pasos = html.slice(html.indexOf('aria-label="Pasos"'), html.indexOf('data-testid="paso-1"'));
    expect(pasos).toContain("1 cambio por revisar");
    expect(render(cambio(9e6), { pasoInicial: "resultado" })).toContain("1 cambio por revisar");
  });
  it("en su paso, el grupo se abre solo y el renglón dice qué pasó y deja volver al de hoy", () => {
    const html = render(cambio(9e6), { subInicial: 3 });
    expect(html).toContain("En este escenario lo cambiaste a $30.000.000 al mes cuando en tus datos era $9.000.000. Hoy en tus datos es $12.000.000 al mes.");
    expect(html).toContain("Usar el de hoy");
  });
  it("sin cambio en tus datos no avisa", () => {
    expect(render(cambio(12e6), { subInicial: 3 })).not.toContain("por revisar");
  });
  it("Codex #264: un cambio guardado cuando el dato era 0 también avisa si después lo llenas", () => {
    expect(render(cambio(0), { subInicial: 3 })).toContain("Usar el de hoy");
  });
  it("un cambio viejo sin base no avisa", () => {
    expect(render(cambio(undefined), { subInicial: 3 })).not.toContain("por revisar");
  });
  it("si el renglón está conectado a un activo, el aviso sale en el paso 1, dentro de ese activo", () => {
    const u = { ...user, ingresos: [{ ...user.ingresos[0], activoId: "or" }] };
    const html = render(cambio(9e6), { user: u });
    expect(html).toContain('data-testid="activo-or"');
    expect(html).toContain("Tiene: 1 ingreso");
    expect(html).toContain("cuando en tus datos era $9.000.000");
    expect(html).toContain("Usar el de hoy");
  });
  it("lo que parece de un activo y no está conectado se avisa en el paso 1 y en el activo, solo si se puede conectar", () => {
    const html = render([], { onConectar: () => {} });
    const pasos = html.slice(html.indexOf('aria-label="Pasos"'), html.indexOf('data-testid="paso-1"'));
    expect(pasos).toContain("1 cosa por conectar");
    expect(html).toContain("1 cosa parece suya");
    expect(render([])).not.toContain("por conectar");
  });
});
