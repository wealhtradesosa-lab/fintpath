// 28-dic-2026 — «Lo que te entra cada mes»: promedio separado del mes a mes.
import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import IngresosMesAMes from "../../src/components/infografia/IngresosMesAMes.jsx";

const fm = (n) => "$" + Math.round(n).toLocaleString("es-CO");
const meses = Array.from({ length: 12 }, (_, k) => {
  const mes = k + 1;
  const items = [{ id: "a", nombre: "Arriendo apartamento", monto: 20e6 }];
  if (mes >= 9) items.push({ id: "b", nombre: "Casa de temporada", monto: 39e6 });
  if (mes === 12) items.push({ id: "c", nombre: "Venta de un bien", monto: 45e6, unico: true });
  return { mes, items, total: items.reduce((s, x) => s + x.monto, 0) };
});
const fuentes = [{ id: "a", nombre: "Arriendo apartamento" }, { id: "b", nombre: "Casa de temporada" }];
const promedio = 20e6 + (39e6 * 4) / 12;

describe("ingresos mes a mes", () => {
  it("muestra el mes actual, lo que entra, lo que no y el promedio", () => {
    const html = renderToString(createElement(IngresosMesAMes, { meses, fuentes, promedio, mesActual: 12, año: 2026, fm })).replace(/<!-- -->/g, "");
    expect(html).toContain("Lo que te entra cada mes de 2026");
    expect(html).toContain("En diciembre te entran " + fm(104e6));
    expect(html).toContain("ingreso único");
    expect(html).toContain("promedio " + fm(promedio));
    expect(html).toContain("más bajo enero");
  });
  it("en un mes sin Casa de temporada lo lista como que no entra", () => {
    const html = renderToString(createElement(IngresosMesAMes, { meses, fuentes, promedio, mesActual: 3, año: 2026, fm })).replace(/<!-- -->/g, "");
    expect(html).toContain("No entran en marzo: Casa de temporada");
    expect(html).toContain("menos que el promedio");
  });
  it("sin ingresos no se muestra", () => {
    const vacios = meses.map((m) => ({ ...m, items: [], total: 0 }));
    expect(renderToString(createElement(IngresosMesAMes, { meses: vacios, fuentes, promedio: 0, mesActual: 1, año: 2026, fm }))).toBe("");
  });
});
