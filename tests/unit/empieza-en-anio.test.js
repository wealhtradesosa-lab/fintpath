// 29-dic-2026 (Santiago: «tengo un ingreso que empezaría en 2027, lote bodega, local comercial Macarena… puse que
// empezaba en 2027 unos meses en adelante, pero no se ve en el detalle del año 2027»).
import { describe, it, expect } from "vitest";
import { proyectarPorMes, construirBase, aplicarCambios } from "../../src/components/SimuladorFuturo.jsx";

const Y = new Date().getFullYear();
const local = { id: "loc", nombre: "Arriendo local Macarena", categoria: "Arriendo", m: 8e6, frecuencia: "mensual", desdeAnio: Y + 1, desdeMes: 4 };

describe("Ingreso que empieza en el año que se proyecta", () => {
  it("cuenta desde su mes de inicio, no desde enero", () => {
    const m = proyectarPorMes(local, Y + 1, 1);
    expect(m.slice(0, 3)).toEqual([0, 0, 0]);
    expect(m.slice(3)).toEqual(Array(9).fill(8e6));
  });
  it("el año siguiente va completo; antes de su año, nada", () => {
    expect(proyectarPorMes(local, Y + 2, 1)).toEqual(Array(12).fill(8e6));
    expect(proyectarPorMes(local, Y, 1)).toEqual(Array(12).fill(0));
  });
  it("un ingreso variable que empieza ese año no queda como «terminado»", () => {
    const v = { id: "bod", nombre: "Bodega", m: 0, frecuencia: "variable", montosMensuales: Array(12).fill(0), desdeAnio: Y + 1, desdeMes: 6 };
    const b = construirBase({ ingresos: [v] })[0];
    expect(b.vig.termina).toBe(false);
  });
  it("con termina (finAnio/finMes) en ese año, para en su mes", () => {
    const t = { ...local, desdeAnio: undefined, desdeMes: undefined, finAnio: Y + 1, finMes: 8 };
    const m = proyectarPorMes(t, Y + 1, 1);
    expect(m.slice(0, 8)).toEqual(Array(8).fill(8e6));
    expect(m.slice(8)).toEqual([0, 0, 0, 0]);
  });
  it("sin interruptores del escenario, entra a la proyección del año", () => {
    const base = construirBase({ ingresos: [local] });
    const filas = aplicarCambios(base, [], Y + 1);
    const f = filas.find((x) => x.nombre === "Arriendo local Macarena");
    expect(f).toBeTruthy();
    expect(f.meses[3]).toBe(8e6);
    expect(f.meses[0]).toBe(0);
  });
});

describe("Apagado sigue apagado (Codex #260)", () => {
  it("un ingreso que empieza ese año pero está apagado queda marcado como apagado en la base", () => {
    const b = construirBase({ ingresos: [{ ...local, sim: false }] })[0];
    expect(b.vig.apagado).toBe(true);
    expect(b.vig.termina).toBe(true);
  });
});
