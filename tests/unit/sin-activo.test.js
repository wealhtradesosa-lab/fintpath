import { describe, it, expect } from "vitest";
import { mapaConexiones } from "../../src/lib/conexiones.js";
// 6-dic-2026 (Santiago: "PACAMANA es una herencia, no sale de nada"; "que se dé esa opción"): marcado «no sale de ninguna inversión», deja de estar por revisar.
const user = { inv: [{ id: "lo", n: "Local", tp: "Local Comercial", va: 1e9 }], ingresos: [{ nombre: "PACAMANA arriendo", categoria: "Arriendos", mensual: 6.5e6 }] };
describe("ingreso que no sale de ninguna inversión", () => {
  it("sin marcar, parece de una inversión y queda por revisar", () => { expect(mapaConexiones(user, {}).ingresos[0].estado).toBe("revisar"); });
  it("marcado, queda libre y no se sugiere", () => {
    const m = mapaConexiones({ ...user, ingresos: [{ ...user.ingresos[0], sinActivo: true }] }, {});
    expect(m.ingresos[0].estado).toBe("libre"); expect(m.ingresos[0].sugiere).toBe(null);
  });
});
