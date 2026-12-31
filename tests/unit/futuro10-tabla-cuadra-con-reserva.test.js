// 31-dic-2026. Lo que la tabla dice que traes a un año («Tu Reserva disponible (traes de AAAA)») tiene que ser lo que el cálculo
// tiene en tu Reserva disponible al cerrar el año anterior. No lo era: la tabla le sumaba a lo que te sobró en el año un año
// entero de rendimiento que el cálculo no da (ahí lo que sobra entra al cerrar el año y rinde desde el siguiente). Por eso
// «Usar todo lo que queda» pedía más plata de la que había: faltaba, o salía callada de tus cuentas.
// Los nombres y las cifras de estas pruebas son inventados.
import { describe, it, expect } from "vitest";
import { proyectarFuturo10, cuentaPorAnio, fotosPorAnio } from "../../src/lib/futuro10.js";

const BASE = { escenario: "base", decisiones: {}, norte: "equilibrio", mezcla: null, nuevas: [], reinversiones: [], futuros: { ingresos: [], activos: [], gastos: [] }, sinAutomaticos: true };
const fondo = (nombre, monto, anio, extra = {}) => ({ preset: "custom", nombre, monto, anio, rendimientoNomPct: 14, pctRecibe: 100, fuente: "venta", ...extra });
const corre = (user, cfg) => { const r = proyectarFuturo10(user, cfg); return { r, cuenta: cuentaPorAnio(r, cfg, fotosPorAnio(user, cfg, r)) }; };
const reserva = (r, t) => (r.filas[t].porActivo.find((a) => a.id === "c_liquidez") || {}).valor || 0;
const deCuenta = (r, t) => (r.filas[t].porActivo.find((a) => a.id === "c") || {}).valor || 0;
// Te sobran $25.000.000 al mes; vendes la bodega al empezar el año 2.
const user = { trm: 4200, inv: [{ id: "b", n: "Bodega", tp: "Real Estate", va: 6000e6 }, { id: "c", n: "Cuenta", tp: "Cash", va: 500e6 }, { id: "f", n: "Fondo Viejo", tp: "ETF", va: 1000e6 }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Vida: [{ n: "Mercado", m: 15e6 }] }, deu: [] };
const vende = { b: { accion: "termina", desde: 2 } };

describe("lo que la tabla dice que tienes es lo que hay en tu Reserva disponible", () => {
  it("sin mover nada: lo que traes a cada año es la reserva del cálculo al cerrar el anterior", () => {
    const { r, cuenta } = corre(user, { ...BASE, decisiones: vende });
    expect(r.tasaReserva).toBeGreaterThan(0);
    for (let t = 1; t <= 9; t++) expect(cuenta[t].antes).toBeCloseTo(reserva(r, t), -1);
  });
  it("creando una inversión y después invirtiéndole más, también", () => {
    const { r, cuenta } = corre(user, { ...BASE, decisiones: vende, nuevas: [fondo("Fondo Alfa", 3000e6, 3)], reinversiones: [{ activoId: "nueva_0", monto: 1000e6, anio: 5, fuente: "venta" }] });
    for (let t = 1; t <= 9; t++) expect(cuenta[t].antes).toBeCloseTo(reserva(r, t), -1);
  });
  it("lo que te sobró en el año no rinde ese mismo año: pasa tal cual, y lo que no usaste de tu capital sí rinde", () => {
    const { r, cuenta } = corre(user, { ...BASE, decisiones: vende });
    const tasa = r.tasaReserva, g2 = cuenta[1];
    expect(cuenta[1].antes).toBeCloseTo(cuenta[0].mes, -1); // el año 1 no había capital: lo que pasa es lo que sobró
    expect(cuenta[2].antes).toBeCloseTo(g2.porInvertir * (1 + tasa) + g2.mes, -1);
  });
  // «Usar todo lo que queda»: la tabla ofrece g.porInvertir. Usarlo completo ya no deja un faltante ni toca tus cuentas.
  for (const [como, movida] of [
    ["creando una inversión", (hoy) => ({ nuevas: [fondo("Fondo Alfa", hoy, 4)] })],
    ["invirtiéndole más a una que ya tienes", (hoy) => ({ reinversiones: [{ activoId: "f", monto: hoy, anio: 4, fuente: "venta" }] })],
  ]) it(`usar todo lo que la tabla dice que queda, ${como}: alcanza justo, sin faltante y sin tocar tu cuenta`, () => {
    const antes = corre(user, { ...BASE, decisiones: vende }), g = antes.cuenta[3];
    expect(g.porInvertir).toBeGreaterThan(8000e6);
    const { r, cuenta } = corre(user, { ...BASE, decisiones: vende, ...movida(g.porInvertir / g.factorHoy) });
    expect(r.filas[4].faltaSinCubrir || 0).toBeLessThan(1);
    expect(r.liqAgotadaAnio).toBeNull();
    expect(deCuenta(r, 4)).toBeCloseTo(deCuenta(antes.r, 4), -1); // tu cuenta, igual
    expect(Math.abs(cuenta[3].porInvertir)).toBeLessThan(1); // no queda nada por usar
    expect(cuenta[4].antes).toBeCloseTo(reserva(r, 4), -1); // y la tabla sigue diciendo lo que hay
  });
});
