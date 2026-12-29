// 29-dic-2026 (Santiago): conectar a un activo desde Año entrante, y aviso cuando un cambio guardado ya no coincide con tus datos
// (caso renta de Orlando: «me salió un valor muy diferente… lo tuve que deshacer»).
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

describe("Año entrante: conectar y avisar", () => {
  it("lo que no está pegado a un activo ofrece «Conectar a un activo»", () => {
    expect(render([], { onConectar: () => {} })).toContain("Conectar a un activo");
    expect(render([])).not.toContain("Conectar a un activo");
  });
  it("si tus datos cambiaron después de guardar el cambio, lo avisa y deja volver al de hoy", () => {
    const esc = [{ id: "e", nombre: "Mi " + Y, año: Y, cambios: [{ id: "c", tipo: "cambia", kind: "ing", ref: "ing:id:ro", nombre: "Renta Orlando", desdeMes: 1, monto: 30e6, modo: "monto", base: 9e6 }] }];
    const html = render(esc);
    expect(html).toContain("cuando en tus datos era $9.000.000");
    expect(html).toContain("Hoy en tus datos es $12.000.000/mes");
    expect(html).toContain("Usar el de hoy");
  });
  it("sin cambio en tus datos no avisa", () => {
    const esc = [{ id: "e", nombre: "Mi " + Y, año: Y, cambios: [{ id: "c", tipo: "cambia", kind: "ing", ref: "ing:id:ro", nombre: "Renta Orlando", desdeMes: 1, monto: 30e6, modo: "monto", base: 12e6 }] }];
    expect(render(esc)).not.toContain("Usar el de hoy");
  });
  it("Codex #264: un cambio guardado cuando el dato era 0 también avisa si después lo llenas", () => {
    const esc = [{ id: "e", nombre: "Mi " + Y, año: Y, cambios: [{ id: "c", tipo: "cambia", kind: "ing", ref: "ing:id:ro", nombre: "Renta Orlando", desdeMes: 1, monto: 30e6, modo: "monto", base: 0 }] }];
    expect(render(esc)).toContain("Usar el de hoy");
  });
  it("un cambio viejo sin base no avisa", () => {
    const esc = [{ id: "e", nombre: "Mi " + Y, año: Y, cambios: [{ id: "c", tipo: "cambia", kind: "ing", ref: "ing:id:ro", nombre: "Renta Orlando", desdeMes: 1, monto: 30e6, modo: "monto" }] }];
    expect(render(esc)).not.toContain("Usar el de hoy");
  });
});
