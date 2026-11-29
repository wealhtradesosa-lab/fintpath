import { describe, it, expect } from "vitest";
import { proyectarFuturo10, cuentaPorAnio, fotosPorAnio } from "../../src/lib/futuro10.js";

// 29-nov-2026 (Santiago: "el carro de Mani lo quiero pagar antes y no deja… si yo quiero pagar este año, pues debería poderse…
// ¿por qué sigue mostrando por varios años?… esto es un bug").
const y = new Date().getFullYear();
const user = { inflacionPct: 4, inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 500e6 }, { id: "lo", n: "Lote", tp: "Lote", va: 900e6 }], ingresos: [{ nombre: "S", categoria: "Salario", mensual: 40e6 }], gas: { V: [{ n: "M", m: 10e6 }] },
  deu: [{ id: "d1", n: "carro mani", mt: 100e6, pg: 3518125, ts: 12 }] };
const corre = (cfg) => { const c = { sinAutomaticos: true, ...cfg }, r = proyectarFuturo10(user, c); return { r, cu: cuentaPorAnio(r, c, fotosPorAnio(user, c, r)) }; };

describe("pagar una deuda este año, en la tabla", () => {
  it("sin vender nada: se paga con la plata disponible, la cuota deja de salir desde este año y la deuda queda en cero", () => {
    const sin = corre({}), con = corre({ pagarDeudas: { d1: y } }), d = con.r.deudas[0];
    expect(d.pagaAnio).toBe(1); expect(d.finAnio).toBe(1); expect(d.pagoEnAnio).toBeCloseTo(100e6, 0);
    [1, 2, 3].forEach((t) => expect(con.r.filas[t].cuota).toBe(0));
    expect(con.r.filas[1].deuda).toBe(0);
    expect(sin.r.filas[2].cuota).toBeGreaterThan(0);
    expect(con.cu[0].compromisos.some((q) => /carro mani/.test(q.nombre) && Math.abs(q.monto - 100e6) < 1)).toBe(true);
    const cuenta = (r) => r.filas[1].porActivo.find((x) => x.id === "cu").valor;
    expect(cuenta(con.r)).toBeLessThan(cuenta(sin.r));                                  // salió de sus cuentas
  });
  it("vendiendo algo este año: sale de esa plata", () => {
    const con = corre({ decisiones: { lo: { accion: "vende" } }, pagarDeudas: { d1: y } });
    expect(con.r.filas[1].cuota).toBe(0); expect(con.r.filas[1].deuda).toBe(0);
    expect(con.cu[0].pasa).toBeCloseTo(corre({ decisiones: { lo: { accion: "vende" } } }).cu[0].pasa - 100e6 + 3518125 * 12, 0); // paga la deuda y se ahorra las cuotas del año
  });
  it("pagarla en un año siguiente sigue igual", () => {
    const con = corre({ pagarDeudas: { d1: y + 1 } });
    expect(con.r.filas[1].cuota).toBeGreaterThan(0); expect(con.r.filas[2].cuota).toBe(0); expect(con.r.deudas[0].pagaAnio).toBe(2);
  });
});
