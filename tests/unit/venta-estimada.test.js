// 29-dic-2026 (Santiago: «poder decir en Patrimonio cuándo se estima la venta de un activo… con esa plata pagar deudas
// e invertir; los escenarios futuros sí deben poder cambiar esa variable»).
import { describe, it, expect } from "vitest";
import { vencimientosPatrimonio, preciosVentaPatrimonio, conVencimientos, proyectarFuturo10 } from "../../src/lib/futuro10.js";
import { ventaParaGuardar } from "../../src/components/InversionesModule.jsx";

const Y = new Date().getFullYear();
const user = {
  trm: 4200, inflacionPct: 4,
  inv: [
    { id: "cu", n: "Cuenta", tp: "Cash", va: 100e6 },
    { id: "cac", n: "Cacadas", tp: "Real Estate", va: 700e6, ventaAnio: Y + 1, ventaPrecio: 800e6 },
  ],
  deu: [{ id: "h1", n: "Hipoteca Cacadas", mt: 100e6, pg: 3e6, la: "cac" }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }],
  gas: { Hogar: [{ n: "G", m: 15e6 }] },
};

describe("Venta estimada en Patrimonio", () => {
  it("Patrimonio guarda año y precio; sin «Sí» no guarda nada", () => {
    expect(ventaParaGuardar({ tipo: "Real Estate", vende: "si", ventaAnio: String(Y + 1), ventaPrecio: "800.000.000" })).toEqual({ ventaAnio: Y + 1, ventaMes: undefined, ventaPrecio: 800e6 });
    expect(ventaParaGuardar({ tipo: "Real Estate", vende: "no", ventaAnio: String(Y + 1) }).ventaAnio).toBeUndefined();
    expect(ventaParaGuardar({ tipo: "CDT", plazo: "si", vende: "si", ventaAnio: String(Y + 1) }).ventaAnio).toBeUndefined();
  });
  it("el plan la toma como punto de partida en su año, con su precio", () => {
    expect(vencimientosPatrimonio(user).cac).toBe(2);
    expect(preciosVentaPatrimonio(user).cac).toBe(800e6);
    const d = conVencimientos({}, user).decisiones.cac;
    expect(d).toMatchObject({ accion: "termina", desde: 2, dePatrimonio: true, precio: 800e6 });
  });
  it("ese año te llega el precio menos la deuda conectada", () => {
    const r = proyectarFuturo10(user, {});
    const l = (r.liberados || []).find((x) => x.id === "cac");
    expect(l.anio).toBe(2);
    expect(l.pagoDeuda).toBeGreaterThan(0);
    expect(l.monto + l.pagoDeuda).toBeCloseTo(800e6, -3);
  });
  it("un escenario la puede cambiar o quitar sin tocar Patrimonio", () => {
    const otroAnio = proyectarFuturo10(user, { decisiones: { cac: { accion: "termina", desde: 4 } } });
    expect((otroAnio.liberados || []).find((x) => x.id === "cac").anio).toBe(4);
    const sinVenta = proyectarFuturo10(user, { decisiones: { cac: { accion: "continua" } } });
    expect((sinVenta.liberados || []).find((x) => x.id === "cac")).toBeUndefined();
    expect(user.inv[1].ventaAnio).toBe(Y + 1);
  });
  it("vender al empezar el plan con precio estimado: llega ese precio, no el valor de hoy", () => {
    const conPrecio = proyectarFuturo10(user, { decisiones: { cac: { accion: "vende", precio: 800e6 } } });
    const sinPrecio = proyectarFuturo10(user, { decisiones: { cac: { accion: "vende" } } });
    expect(conPrecio.bolsaDetalle.vendido - sinPrecio.bolsaDetalle.vendido).toBeCloseTo(100e6, -3);
  });
});
