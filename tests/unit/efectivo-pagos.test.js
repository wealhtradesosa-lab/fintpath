// 10-dic-2026 (Santiago: "puse en patrimonio 80 mm de una herencia, marqué que pagaba Sufi y siguen apareciendo los 80 mm").
import { describe, it, expect } from "vitest";
import { cuentasParaPagar, descontarPago, textoUso, usoDe } from "../../src/lib/efectivo.js";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";

const inv = [
  { id: "her", n: "Herencia Fernando", tp: "Cash", va: 80e6, moneda: "COP", uso: "destinado", destinoDeudaId: "sufi" },
  { id: "cta", n: "Cuenta de ahorros", tp: "Cash", va: 20e6, moneda: "COP" },
  { id: "res", n: "Reserva", tp: "Cash", va: 50e6, moneda: "COP", uso: "reserva" },
  { id: "usd", n: "Cuenta USD", tp: "Cash", va: 10000, moneda: "USD" },
  { id: "lote", n: "Lote", tp: "Real Estate", va: 500e6 },
];
const deudas = [{ id: "sufi", n: "Crédito de Consumo Sufi", mt: 10e6 }];

describe("Efectivo y cuentas: para qué es y de dónde sale cada pago", () => {
  it("ofrece primero la cuenta destinada a esa deuda y de último el fondo de reserva", () => {
    const l = cuentasParaPagar(inv, "sufi").map((x) => x.id);
    expect(l[0]).toBe("her");
    expect(l[l.length - 1]).toBe("res");
    expect(l).not.toContain("lote");
  });
  it("pagar Sufi con la herencia la baja de $80.000.000 a $70.000.000 y deja el movimiento", () => {
    const r = descontarPago(inv, "her", { monto: 10e6, moneda: "COP", concepto: "Pago de Crédito de Consumo Sufi", fecha: "2026-12-10" });
    const h = r.inv.find((x) => x.id === "her");
    expect(h.va).toBe(70e6);
    expect(h.movimientos).toEqual([{ fecha: "2026-12-10", concepto: "Pago de Crédito de Consumo Sufi", monto: -10e6 }]);
    expect(r.inv.find((x) => x.id === "cta").va).toBe(20e6);
  });
  it("si la cuenta no alcanza, queda en $0 y dice cuánto faltó", () => {
    const r = descontarPago(inv, "cta", { monto: 25e6, moneda: "COP" });
    expect(r.inv.find((x) => x.id === "cta").va).toBe(0);
    expect(r.falta).toBe(5e6);
  });
  it("convierte pesos a dólares con la TRM", () => {
    const r = descontarPago(inv, "usd", { monto: 4_200_000, moneda: "COP", trm: 4200 });
    expect(r.inv.find((x) => x.id === "usd").va).toBe(9000);
  });
  it("textos del uso", () => {
    expect(textoUso(inv[0], deudas)).toBe("Para pagar Crédito de Consumo Sufi");
    expect(textoUso(inv[1], deudas)).toBe("Disponible");
    expect(textoUso(inv[2], deudas)).toBe("Fondo de reserva");
    expect(usoDe({})).toBe("disponible");
  });
  it("en Mi futuro, el fondo de reserva se usa después de las cuentas disponibles", () => {
    const u = { trm: 4200, inflacionPct: 4, inv: [inv[1], inv[2]], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 5e6 }], gas: { Hogar: [{ c: "Mercado", m: 6e6 }] } };
    const r = proyectarFuturo10(u, {});
    const f1 = r.filas[1].porActivo;
    const res = f1.find((x) => x.id === "res"), cta = f1.find((x) => x.id === "cta");
    expect(cta.valor).toBeLessThan(20e6);
    expect(res.valor).toBeGreaterThanOrEqual(50e6 - 1);
  });
});
