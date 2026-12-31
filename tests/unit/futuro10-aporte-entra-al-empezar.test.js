// 31-dic-2026. Lo que le inviertes a una inversión que ya tienes entra al EMPEZAR el año, igual que una inversión que creas ese año:
// sale de tu Reserva disponible el primer día y desde ahí rinde como la inversión.
// Antes (desde el 13-dic, «rinde desde ese año») la inversión ya pagaba el año completo sobre esa plata, pero la plata salía de la
// reserva al cerrar el año: ese año rendía dos veces y el patrimonio quedaba inflado. Además, «crear una inversión» e «invertirle
// más a una que ya tienes» con la misma plata y el mismo año daban resultados distintos.
// Los nombres y las cifras de estas pruebas son inventados.
import { describe, it, expect } from "vitest";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";

const BASE = { escenario: "base", decisiones: {}, norte: "equilibrio", mezcla: null, nuevas: [], reinversiones: [], futuros: { ingresos: [], activos: [], gastos: [] }, sinAutomaticos: true };
const fondo = (nombre, monto, anio, extra = {}) => ({ preset: "custom", nombre, monto, anio, rendimientoNomPct: 14, pctRecibe: 100, fuente: "venta", ...extra });
// Una bodega que se vende al empezar el año 3: esa plata llega a la Reserva disponible.
const user = { trm: 4200, inv: [{ id: "b", n: "Bodega", tp: "Real Estate", va: 6000e6 }], ingresos: [], gastos: {}, deudas: [] };
const vende = { b: { accion: "termina", desde: 3 } };
const reserva = (r, t) => (r.filas[t].porActivo.find((a) => a.id === "c_liquidez") || {}).valor || 0;
const deFondo = (r, t) => r.filas[t].porActivo.find((a) => a.nombre === "Fondo Alfa") || {};

describe("lo que le inviertes a una inversión entra al empezar el año", () => {
  // Las dos maneras de poner $5.000.000.000 (pesos de hoy) en el año 3 en un fondo que paga 14 %:
  const creando = { ...BASE, decisiones: vende, nuevas: [fondo("Fondo Alfa", 5000e6, 3)] };
  const sumando = { ...BASE, decisiones: vende, nuevas: [fondo("Fondo Alfa", 1, 2)], reinversiones: [{ activoId: "nueva_0", monto: 5000e6, anio: 3, fuente: "venta" }] };
  it("crear la inversión o invertirle más a una que ya tienes da lo mismo: patrimonio, reserva y lo que te paga", () => {
    const a = proyectarFuturo10(user, creando), b = proyectarFuturo10(user, sumando);
    for (let t = 3; t <= 10; t++) {
      expect(b.filas[t].patrimonio).toBeCloseTo(a.filas[t].patrimonio, -3);
      expect(reserva(b, t)).toBeCloseTo(reserva(a, t), -3);
      expect(deFondo(b, t).renta).toBeCloseTo(deFondo(a, t).renta, -3);
    }
  });
  it("esa plata no rinde dos veces: el año en que la inviertes ya no rinde en la reserva", () => {
    const sin = proyectarFuturo10(user, { ...BASE, decisiones: vende, nuevas: [fondo("Fondo Alfa", 1, 2)] });
    const con = proyectarFuturo10(user, sumando);
    const tasa = con.tasaReserva, entra = 5000e6 * 1.04 ** 2; // pesos del año 3
    expect(tasa).toBeGreaterThan(0);
    // Sin el aporte, esa plata se queda todo el año 3 en la reserva y rinde a su tasa. Con el aporte sale el primer día:
    // la reserva queda con esa plata y su rendimiento de menos, y con la renta que pagó el fondo de más.
    const rentaDelAporte = deFondo(con, 3).renta - deFondo(sin, 3).renta;
    expect(rentaDelAporte).toBeCloseTo(entra * 0.14, -3);
    expect(reserva(sin, 3) - reserva(con, 3)).toBeCloseTo(entra * (1 + tasa) - rentaDelAporte, -3);
    // El patrimonio cambia solo por la diferencia entre lo que paga el fondo y lo que habría rendido la reserva.
    expect(con.filas[3].patrimonio - sin.filas[3].patrimonio).toBeCloseTo(entra * (0.14 - tasa), -3);
  });
  it("el fondo paga el año completo sobre lo que le inviertes ese año (se conserva lo del 13-dic)", () => {
    const con = proyectarFuturo10(user, sumando);
    expect(deFondo(con, 3).renta).toBeCloseTo((1 * 1.04 + 5000e6 * 1.04 ** 2) * 0.14, -3);
    expect(deFondo(con, 3).valor).toBeCloseTo(1 * 1.04 + 5000e6 * 1.04 ** 2, -3);
  });
  it("en una inversión que reinvierte lo que rinde, lo que le inviertes también crece desde ese año", () => {
    const reinv = (extra) => ({ ...BASE, decisiones: vende, nuevas: [fondo("Fondo Alfa", 1000e6, 2, { pctRecibe: 0, rendimientoNomPct: 10, fuente: "liquidez" })], ...extra });
    const u2 = { ...user, inv: [...user.inv, { id: "c", n: "Cuenta", tp: "Cash", va: 2000e6 }] };
    const sin = proyectarFuturo10(u2, reinv({})), con = proyectarFuturo10(u2, reinv({ reinversiones: [{ activoId: "nueva_0", monto: 500e6, anio: 3, fuente: "venta" }] }));
    expect(deFondo(con, 3).valor - deFondo(sin, 3).valor).toBeCloseTo(500e6 * 1.04 ** 2 * 1.10, -3);
  });
  it("el renglón de la inversión sigue mostrando lo que le invertiste ese año", () => {
    const con = proyectarFuturo10(user, sumando);
    expect(deFondo(con, 3).entradas).toEqual([{ tipo: "aporte", monto: expect.closeTo(5000e6 * 1.04 ** 2, 0) }]);
    expect(con.alertas.filter((a) => a.tipo === "inversion_adicional" && a.anio === 3)).toHaveLength(1);
  });
});
