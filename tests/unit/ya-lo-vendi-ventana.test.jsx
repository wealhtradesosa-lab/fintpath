// 1-ene-2027: la ventana de «Ya lo vendí» dice, antes de confirmar, todo lo que cambia. Datos inventados.
import { describe, it, expect, vi } from "vitest";
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-07-10T12:00:00")); });
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import YaLoVendiModal from "../../src/components/YaLoVendiModal.jsx";

const T = { bg2: "#111", bg3: "#1b1b1e", border: "#333", txt: "#fff", txt2: "#ccc", txt3: "#999", green: "#0c0" };
const fm = (v) => "$" + Math.round(v).toLocaleString("es-CO");
const user = {
  trm: 4000,
  inv: [{ id: "fin", n: "Finca de prueba", tp: "Real Estate", va: 1_000_000_000, vc: 600_000_000, moneda: "COP", ventaAnio: 2027, ventaMes: 6, ventaPrecio: 1_100_000_000 }],
  ingresos: [{ id: "ren", nombre: "Arriendo finca", mensual: 4_000_000, frecuencia: "mensual", activoId: "fin" }],
  gas: { "Inmueble arrendado": [{ id: "may", c: "Mayordomo", m: 2_000_000, frecuencia: "mensual", activoId: "fin" }] },
  deu: [{ id: "hip", n: "Hipoteca finca", tp: "mortgage", mt: 200_000_000, pg: 3_000_000, la: "fin" }],
};
const html = (u = user, id = "fin") => renderToStaticMarkup(createElement(YaLoVendiModal, { user: u, activoId: id, fm, T, onConfirmar: () => {}, onCerrar: () => {} }));
const texto = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("la ventana «Ya lo vendí»", () => {
  it("pregunta el mes y el precio, y hace la cuenta de arriba abajo", () => {
    const t = texto(html());
    expect(t).toContain("¿Ya vendiste Finca de prueba?");
    expect(t).toContain("Precio de venta $1.100.000.000");
    expect(t).toContain("− Hipoteca finca $200.000.000");
    expect(t).toContain("= Te quedan de capital disponible $900.000.000");
    expect(t).toContain("Si no escribes el precio, se toma $1.100.000.000: el precio que estimaste en Patrimonio.");
  });
  it("dice todo lo que pasa junto al confirmar", () => {
    const t = texto(html());
    expect(t).toContain("Finca de prueba sale de tu Patrimonio.");
    expect(t).toContain("Desde junio dejan de contar: Arriendo finca y Mayordomo.");
    expect(t).toContain("Hipoteca finca queda pagada con la venta: $200.000.000.");
    expect(t).toContain("Te quedan $900.000.000 de capital disponible, a la vista en Patrimonio.");
    expect(t).toContain("valídalo con tu contador");
    expect(t).toContain("Todavía no");
    expect(t).toContain("Confirmar venta");
  });
  it("solo ofrece meses que ya llegaron, y abre en el mes que la persona había escrito", () => {
    const h = html();
    expect((h.match(/<option/g) || []).length).toBe(7);                       // enero a julio
    expect(h).toContain('<option value="6" selected="">Junio 2027</option>');
    expect(h).not.toContain("Agosto 2027");
  });
  it("si la venta no alcanza para la deuda, lo dice; si no hay nada conectado, también", () => {
    const caro = { ...user, deu: [{ ...user.deu[0], mt: 2_000_000_000 }] };
    const t = texto(html(caro));
    expect(t).toContain("La venta no alcanza para pagar Hipoteca finca ($2.000.000.000): sigue como deuda.");
    expect(t).toContain("= Te quedan de capital disponible $1.100.000.000");
    const solo = { ...user, ingresos: [], gas: {}, deu: [] };
    expect(texto(html(solo))).toContain("No tiene renta ni gastos conectados: nada más deja de contar.");
  });
  it("sin el activo no pinta nada", () => {
    expect(html(user, "no-existe")).toBe("");
  });
});
