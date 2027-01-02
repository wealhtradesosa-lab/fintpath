// 28-oct-2026 — Año futuro con interruptores propios por escenario.
import { describe, it, expect, vi } from "vitest";
// 1-ene-2027: la prueba fija su fecha. El escenario de abajo es de 2027 visto desde 2026 (su «año entrante»); con el reloj
// de verdad ya en 2027, «Año entrante» abre el del año que sigue y este queda en la lista como un escenario de un año que ya llegó.
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-10-28T12:00:00")); });
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import SimuladorFuturo, { construirBase, aplicarCambios } from "../../src/components/SimuladorFuturo.jsx";

const user = {
  trm: 4000,
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 20e6, sim: true }],
  gastos: {
    Vivienda: [{ c: "Arriendo", m: 5e6, sim: true }],
    Hogar: [{ c: "Mayordomos", m: 3e6, sim: false }, { c: "Administración Óscar", m: 3.9e6 }],
  },
  deudas: [],
  owners: [{ id: "own_1", name: "Yo", type: "natural" }],
};

describe("año futuro: interruptores por escenario", () => {
  it("claves estables por nombre y lo apagado aparece como apagado", () => {
    const base = construirBase(user);
    const keys = base.map((b) => b.key);
    expect(keys).toContain("gas:Hogar:mayordomos");
    expect(keys).toContain("gas:Hogar:administracion oscar");
    const may = base.find((b) => b.key === "gas:Hogar:mayordomos");
    expect(may.vig.apagado).toBe(true);
  });
  it("incluidos manda: un gasto apagado hoy cuenta si el escenario lo prende", () => {
    const base = construirBase(user);
    const inc = new Set(base.filter((b) => b.key !== "gas:Vivienda:arriendo").map((b) => b.key));
    const filas = aplicarCambios(base, [], 2027, inc);
    expect(filas.some((f) => f.nombre === "Mayordomos")).toBe(true);
    expect(filas.some((f) => f.nombre === "Arriendo")).toBe(false);
  });
  it("render: lo apagado se cuenta aparte en su grupo y lo nuevo pregunta si lo sumas", () => {
    // 10-dic-2026: un escenario sin nada tocado ya no se abre solo; este tiene un interruptor guardado.
    // 29-dic-2026: «Ajusta» va por pasos; lo que no es de un activo está en el paso 3, en grupos que se abren.
    const esc = { id: "e1", nombre: "Mi 2027", año: 2027, cambios: [], activos: { "ing:salario": true }, conocidos: ["ing:salario", "gas:Vivienda:arriendo", "gas:Hogar:mayordomos"] };
    const html = renderToString(createElement(SimuladorFuturo, { user, escenarios: [esc], onUpdate: () => {}, pasoInicial: "ajustar", subInicial: 3 }));
    expect(html).toContain("Sumar a 2027"); expect(html).toContain("Dejar por fuera"); // Administración Óscar no estaba al crear el escenario
    expect(html).toContain("Administración Óscar");
    expect(html).toContain("Apaga el interruptor de lo que no vaya a contar");
    // Mayordomos está apagado en el simulador de hoy: el grupo de gastos dice que cuenta 1 de 2.
    expect(html).toContain("1<!-- --> de 2 cuentan");
  });
});
