// 14-dic-2026 — Ficha del activo: la lista para vincular solo muestra lo que falta por asociar (Santiago: «a medida que se van
// asociando a activos la lista debería ir disminuyendo… solo se ven los que faltan por asociar»).
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { ConexionesDelActivo } from "../../src/components/InversionesModule.jsx";

const user = {
  inv: [{ id: "lote", n: "lote bodega macarena" }, { id: "pm", n: "PROPIEDAD PUERTO MADERO" }],
  ingresos: [{ nombre: "SALARIO SOSA", mensual: 13e6 }],
  gas: {
    "Inmueble arrendado": [{ c: "administracion macarena", m: 499200, activoId: "lote" }],
    Nómina: [{ c: "SALARIO MAYORDOMO", m: 1.8e6, activoId: "pm" }, { c: "SALARIO MARGARITA", m: 0.7e6 }],
    Impuesto: [{ c: "PREDIAL LOTE", m: 38333 }],
  },
};
const pinta = () => renderToString(createElement(ConexionesDelActivo, { user, deudas: [], activoId: "lote", onConectar: () => {}, onInicio: () => {} })).replace(/<!-- -->/g, "");

describe("vincular desde la ficha del activo", () => {
  const html = pinta();
  it("dice qué ya está vinculado a este activo", () => {
    expect(html).toContain("Ya vinculados a este activo: administracion macarena");
  });
  it("la lista trae solo lo suelto; lo que está en otro activo queda escondido con un enlace", () => {
    const sel = html.slice(html.indexOf('id="inv-conectar-elige"'), html.indexOf("</select>", html.indexOf('id="inv-conectar-elige"')));
    expect(sel).toContain("SALARIO MARGARITA");
    expect(sel).toContain("PREDIAL LOTE");
    expect(sel).not.toContain("SALARIO MAYORDOMO");
    expect(sel).not.toContain("administracion macarena");
    expect(sel).toContain("Elige entre los 3 que faltan por asociar");
    expect(html).toContain("Ver también el que ya está en otro activo");
  });
  it("tiene buscador", () => {
    expect(html).toContain('id="inv-conectar-busca"');
  });
});
