import { describe, it, expect } from "vitest";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";
import { cuentaPorAnio } from "../../src/components/MiFuturo10.jsx";

// 23-nov-2026 — La cuenta de cada año: viene de antes + flujo libre del año anterior + lo que llega − lo que se usa.
const Y = new Date().getFullYear();
const user = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 500e6 }, { id: "l", n: "Lote", tp: "Lote", va: 1000e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 50e6 }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] }, deu: [{ id: "d", n: "Saldo local", mt: 300e6, pg: 0, tipoInteres: "sin_interes" }] };

describe("cuenta año por año", () => {
  // 24-nov-2026 — Cada año igual, también hoy: lo que tienes + lo que sobra o falta para vivir − lo comprometido − tus movidas = queda.
  it("hoy cuenta su propio flujo; cada año suma lo que traes, lo que llega y resta deudas e inversiones de ese año", () => {
    const cfg = { decisiones: { l: { accion: "vende" } }, terminan: {}, nuevas: [{ preset: "rfCorto", monto: 200e6, fuente: "liquidez", anio: 2 }], pagarDeudas: { d: Y + 1 } };
    const r = proyectarFuturo10(user, cfg);
    const c = cuentaPorAnio(r, cfg);
    const g1 = c.find((g) => g.anio === 1);
    expect(g1.llega).toBeCloseTo(1000e6, -3); // lo que vendes hoy
    expect(g1.flujo).toBeCloseTo(r.filas[1].cf, 0); // lo que sobra en el año en curso cuenta ese año
    expect(g1.queda).toBeCloseTo(g1.llega + g1.flujo - g1.comprometido - g1.movido, 0);
    const g2 = c.find((g) => g.anio === 2);
    expect(g2.antes).toBeCloseTo(Math.max(0, g1.queda), 0); // lo de hoy pasa al año siguiente
    expect(g2.flujoHoy).toBe(0);
    expect(g2.flujo).toBeCloseTo(r.filas[2].cf, 0);
    expect(g2.compromisos.some((u) => u.tipo === "A" && Math.round(u.monto) === 300e6)).toBe(true); // la deuda que pagas ese año es un compromiso
    // La cuenta va en pesos de cada año: los 200 M que escribiste (pesos de hoy) salen en el año 2 × (1 + inflación).
    const k2 = 1 + r.escenario.inflacionPct / 100;
    expect(g2.movidas.some((u) => u.tipo === "C" && Math.abs(u.monto - 200e6 * k2) < 1 && Math.round(u.montoHoy) === 200e6)).toBe(true);
    expect(g2.queda).toBeCloseTo(g2.antes + g2.llega + g2.flujo - g2.comprometido - g2.movido, 0);
    const g3 = c.find((g) => g.anio === 3);
    expect(g3.antes).toBeCloseTo(Math.max(0, g2.queda), 0);
  });
  it("lo que sobra cada mes con destino fijo en D no se suma al año", () => {
    const cfg = { sobraDestinos: [{ id: "c", pct: 100 }] };
    const r = proyectarFuturo10(user, cfg);
    const g = cuentaPorAnio(r, cfg).find((x) => x.anio === 2);
    expect(g.flujo).toBeCloseTo(0, 0);
    expect(g.flujoHoy).toBe(0);
  });
});

// 24-nov-2026 (Santiago: "el sistema dice que sobran 100 MM, los usa uno para la inversión y después
// dice que eran 70"). Lo que puedes usar sale de la foto del año antes de tus movidas de ese año.
import { fotosPorAnio, sinMovidasDesde } from "../../src/lib/futuro10.js";
describe("lo que puedes hacer con tu plata no se mueve al invertir", () => {
  const u = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 2000e6 }, { id: "f", n: "Fondo", tp: "ETF", va: 1500e6 }], ingresos: [{ nombre: "Salario", mensual: 40e6, frecuencia: "mensual" }], gas: { Vida: [{ n: "Mercado", m: 25e6 }] }, deu: [{ id: "h", n: "Hipoteca", mt: 400e6, pg: 9e6, ts: 12 }] };
  const base = { decisiones: { f: { accion: "termina", desde: 3 } } };
  const cuenta = (cfg) => { const r = proyectarFuturo10(u, cfg); return cuentaPorAnio(r, cfg, fotosPorAnio(u, cfg, r)); };
  it("una inversión de 2028 que paga cada mes no cambia lo disponible de 2028; lo que paga se ve al cierre", () => {
    const sin = cuenta(base).find((g) => g.anio === 3);
    const cfg = { ...base, nuevas: [{ preset: "custom", nombre: "CDT", monto: 1000e6, anio: 3, rendimientoNomPct: 12, pctRecibe: 100 }] };
    const con = cuenta(cfg).find((g) => g.anio === 3);
    expect(con.disponible).toBeCloseTo(sin.disponible, -3);
    expect(con.porInvertir).toBeCloseTo(sin.disponible - 1000e6 * con.factorHoy, -3); // los 1.000 MM de hoy salen en pesos de 2028
    expect(con.efecto).toBeGreaterThan(100e6); // lo que el CDT alcanza a pagar ese año
    // Al cierre: lo que te quedó de tu capital + lo que deja tu mes con tus movidas (incluye lo que paga el CDT).
    expect(con.mes - sin.mes).toBeCloseTo(con.efecto, -3);
    expect(con.queda).toBeCloseTo(con.porInvertir + (con.reservaDeAqui || 0) + con.mes, -3);
    // Con el capital aparte de lo que sobra en el año, ni siquiera sin la foto cambia cuando el mes sobra.
    const r = proyectarFuturo10(u, cfg);
    expect(cuentaPorAnio(r, cfg).find((g) => g.anio === 3).disponible).toBeCloseTo(sin.disponible, -3);
  });
  it("pagar una deuda un año: es un compromiso antes de invertir; la cuota que dejas de pagar llega al cierre", () => {
    const sin = cuenta(base).find((g) => g.anio === 2);
    const con = cuenta({ ...base, pagarDeudas: { h: Y + 1 } }).find((g) => g.anio === 2);
    const pago = con.compromisos.find((c) => c.tipo === "A");
    expect(pago).toBeTruthy();
    // El pago sale del capital; si el capital no alcanza, lo cubre lo que sobra en el año (cubreMes) y, si tampoco, la cuenta lo dice (faltaSinCubrir).
    expect(con.base - con.cubreMes).toBeCloseTo(sin.base - sin.cubreMes - pago.monto, -3);
    expect(con.movidas.some((m) => m.tipo === "A")).toBe(false);
    expect(con.efecto).toBeCloseTo(9e6 * 12, -6);
  });
  it("la foto deja en cero solo lo de ese año en adelante", () => {
    const cfg = { nuevas: [{ preset: "rfCorto", monto: 1, anio: 1 }, { preset: "rfCorto", monto: 2, anio: 3 }], reinversiones: [{ activoId: "f", monto: 5, anio: 2, pctRecibe: 50 }], pagarDeudas: { h: Y + 3 } };
    const s3 = sinMovidasDesde(cfg, 3, 10);
    expect(s3.nuevas[0]).toEqual(cfg.nuevas[0]);
    expect(s3.nuevas[1].preset).toBe("_fuera");
    expect(s3.reinversiones[0]).toEqual(cfg.reinversiones[0]);
    expect(s3.pagarDeudas.h).toBe(false);
    const s2 = sinMovidasDesde(cfg, 2, 10);
    expect(s2.reinversiones[0].monto).toBe(0);
    expect(s2.reinversiones[0].pctRecibe).toBe(50); // cómo rinde el activo se queda
  });
  it("los gastos que empiezan después traen su año de inicio (para marcarlos en la foto)", () => {
    const r = proyectarFuturo10(u, { futuros: { gastos: [{ nombre: "Universidad Emilio", anual: 170e6, desde: 4, anios: 4 }] } });
    expect(r.filas[3].gastosFut.length).toBe(0);
    expect(r.filas[4].gastosFut[0]).toMatchObject({ nombre: "Universidad Emilio", desde: 4 });
  });
});

import { activosParaAportar } from "../../src/components/MiFuturo10.jsx";
describe("activos a los que se les puede aportar en un año", () => {
  it("no ofrece lo que ya se vendió ese año o antes, ni lo que ya tiene aporte ese año; sí ofrece aportar otra vez en otro año", () => {
    const u = { inflacionPct: 4, inv: [{ id: "pm", n: "Puerto Madero", tp: "Real Estate", va: 3000e6 }, { id: "ib", n: "IBKR", tp: "ETF", va: 500e6 }, { id: "v", n: "Carro", tp: "Vehículo", va: 100e6 }], ingresos: [], gas: {}, deu: [] };
    const cfg = { decisiones: { pm: { accion: "termina", desde: 2 } }, reinversiones: [{ activoId: "ib", monto: 100e6, anio: 2 }] };
    const r = proyectarFuturo10(u, cfg);
    const ids = (t) => activosParaAportar(r, cfg, t).map((a) => a.id);
    expect(ids(1)).toEqual(expect.arrayContaining(["pm", "ib"]));
    expect(ids(1)).not.toContain("v");
    expect(ids(2)).not.toContain("pm"); // se vende en el año 2
    expect(ids(2)).not.toContain("ib"); // ya tiene aporte en el año 2
    expect(ids(3)).toContain("ib"); // otro aporte en el año 3
    expect(ids(3)).not.toContain("pm");
  });
});

// 23-nov-2026 (Santiago: "uno puede ampliar su inversión en los fondos de renta, CDTs…").
import { proyectarFuturo10 as proyectar2, cuentaPorAnio as cuenta2 } from "../../src/lib/futuro10.js";
describe("aportes a una inversión creada en el plan", () => {
  const u = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 3000e6 }], ingresos: [{ nombre: "Salario", mensual: 60e6, frecuencia: "mensual" }], gas: {} };
  const base = { nuevas: [{ preset: "custom", nombre: "CDT Bancolombia", monto: 1000e6, anio: 1, fuente: "liquidez", rendimientoNomPct: 10 }] };
  it("le meto 500 MM en 2028 a un CDT creado hoy: entra ese año, sale del saldo de ese año y sigue rindiendo igual", () => {
    const sin = proyectar2(u, base);
    const con = proyectar2(u, { ...base, reinversiones: [{ activoId: "nueva_0", monto: 500e6, anio: 3 }] });
    const v = (r, t) => r.filas[t].porActivo.find((a) => a.id === "nueva_0").valor;
    expect(v(con, 2)).toBeCloseTo(v(sin, 2), -3);
    const k3 = 1.04 ** 2; // 24-nov-2026: 500 MM de hoy entran en 2028 a pesos de ese año
    // 31-dic-2026: entra al empezar ese año y rinde desde ahí (10 %), igual que una inversión creada ese año. Antes entraba al cerrar el año.
    expect(v(con, 3) - v(sin, 3)).toBeCloseTo(500e6 * k3 * 1.10, -3);
    expect(v(con, 4) - v(sin, 4)).toBeCloseTo(500e6 * k3 * 1.10 ** 2, -3); // y sigue rindiendo igual
    const g = cuenta2(con).find((x) => x.anio === 3);
    expect(g.salen.some((s) => /CDT Bancolombia/.test(s.nombre) && Math.abs(s.monto - 500e6 * k3) < 1 && Math.abs(s.montoHoy - 500e6) < 1)).toBe(true);
    expect(con.reinversionesDetalle.some((d) => d.aNueva && d.activoId === "nueva_0" && d.anio === 3)).toBe(true);
  });
  it("la lista de «meterle más» trae lo creado en años anteriores, no lo del mismo año", () => {
    const r = proyectar2(u, { nuevas: [...base.nuevas, { preset: "custom", nombre: "Renta fija 2027", monto: 300e6, anio: 2, fuente: "liquidez", rendimientoNomPct: 9 }] });
    const ids = (t) => activosParaAportar(r, {}, t).map((a) => a.id);
    expect(ids(1)).not.toContain("nueva_0");
    expect(ids(2)).toContain("nueva_0");
    expect(ids(2)).not.toContain("nueva_1");
    expect(ids(3)).toContain("nueva_1");
  });
  it("una inversión que empieza en 2027 también recibe aportes en años siguientes", () => {
    const cfg = { nuevas: [{ preset: "custom", nombre: "Fondo 2027", monto: 400e6, anio: 2, fuente: "liquidez", rendimientoNomPct: 9 }] };
    const sin = proyectar2(u, cfg);
    const con = proyectar2(u, { ...cfg, reinversiones: [{ activoId: "nueva_0", monto: 200e6, anio: 4 }] });
    const v = (r, t) => (r.filas[t].porActivo.find((a) => a.id === "nueva_0") || {}).valor || 0;
    expect(v(con, 4) - v(sin, 4)).toBeCloseTo(200e6 * 1.04 ** 3 * 1.09, -3); // 31-dic-2026: entra al empezar el año y rinde ese año (9 %)
    expect(v(con, 5) - v(sin, 5)).toBeCloseTo(200e6 * 1.04 ** 3 * 1.09 ** 2, -3);
  });
});

describe("fondo de reserva", () => {
  // 24-nov-2026 (Santiago: "si sobra, qué hacer: ahorrar en un fondo de reserva para años futuros o dejarlo disponible para el año siguiente").
  const u = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 1000e6 }, { id: "l", n: "Lote", tp: "Lote", va: 600e6 }], ingresos: [{ nombre: "Salario", mensual: 30e6, frecuencia: "mensual" }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
  it("lo que mandas a la reserva no pasa disponible, rinde como renta corta y cubre lo que falta para vivir", () => {
    const cfg = { decisiones: { l: { accion: "vende" } }, reservaAnual: { 1: 300e6 }, futuros: { gastos: [{ nombre: "Universidad", anual: 200e6, desde: 3, anios: 4 }] } };
    const r = proyectarFuturo10(u, cfg);
    expect(r.reservaAnual).toEqual({ 1: 300e6 });
    const c = cuentaPorAnio(r, cfg);
    const g1 = c[0], g2 = c[1], g3 = c[2];
    expect(g1.aReserva).toBeCloseTo(300e6, -3);
    expect(g1.pasa).toBeCloseTo(g1.queda - 300e6, -3);
    expect(g2.antes).toBeCloseTo(g1.pasa, -3);
    expect(g2.reservaAntes).toBeCloseTo(300e6 * (1 + r.tasaReserva), -3);
    // En el año 3 falta para vivir: primero sale de lo que tienes y, si no alcanza, de tu reserva.
    expect(g3.flujoFoto).toBeLessThan(0);
    if (g3.base < 0) expect(g3.usoReserva).toBeGreaterThan(0);
    expect(g3.reservaFin).toBeCloseTo(g3.reservaAntes - g3.usoReserva + g3.aReserva, -3);
  });
  it("no se manda a la reserva más capital del que queda (lo del mes se reparte en «Tu mes»)", () => {
    const cfg = { reservaAnual: { 2: 1e15 } };
    const g2 = cuentaPorAnio(proyectarFuturo10(u, cfg), cfg).find((g) => g.anio === 2);
    expect(g2.aReserva).toBeCloseTo(Math.max(0, Math.min(g2.antesReserva, g2.queda)), 0);
    expect(g2.porInvertir).toBeCloseTo(0, 0);
    expect(g2.pasa).toBeCloseTo(Math.max(0, g2.queda) - g2.aReserva, 0);
  });
});

// 24-nov-2026 (Santiago: "lo que se pone en la sección dos aparece en el año que corresponde: este año
// dispone de esto después de gastos y ventas, pero debe pagar el local, debe pagar la universidad, y lo
// que sobra se invierte").
describe("los hitos de Lo que viene caen en su año", () => {
  const u = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 800e6 }, { id: "o", n: "Orlando", tp: "Real Estate", va: 900e6 }], ingresos: [{ nombre: "Salario", mensual: 50e6, frecuencia: "mensual" }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] }, deu: [{ id: "h", n: "Hipoteca Orlando", mt: 300e6, pg: 6e6, ts: 10, la: "o" }] };
  it("la deuda que se paga con la venta de su activo es un compromiso de hoy, no una movida", () => {
    const cfg = { decisiones: { o: { accion: "vende" } } };
    const g1 = cuentaPorAnio(proyectarFuturo10(u, cfg), cfg)[0];
    expect(g1.compromisos.some((c) => c.tipo === "A" && Math.round(c.monto) === 300e6)).toBe(true);
    expect(g1.movidas.some((m) => m.tipo === "A")).toBe(false);
    // El capital de hoy: lo que vendes − su deuda − lo demás comprometido (lo que sobra en el año va aparte, en Tu mes).
    expect(g1.disponible).toBeCloseTo(Math.max(0, 900e6 - 300e6 - (g1.comprometido - 300e6) - g1.faltaMes + g1.cubreMes), -3);
  });
  it("la compra de un local en 2028 es un compromiso de 2028; la universidad entra en lo que cuesta vivir", () => {
    const cfg = { futuros: { activos: [{ nombre: "Local", clase: "inmueble", valor: 500e6, cuotaInicial: 500e6, anioCuota: 3, entrega: 3 }], gastos: [{ nombre: "Universidad", anual: 170e6, desde: 3, anios: 4 }] } };
    const r = proyectarFuturo10(u, cfg);
    const g3 = cuentaPorAnio(r, cfg).find((g) => g.anio === 3);
    expect(g3.compromisos.some((c) => c.tipo === "F" && /Local/.test(c.nombre))).toBe(true);
    expect(g3.foto.gastosFut.some((x) => x.nombre === "Universidad" && x.desde === 3)).toBe(true);
  });
  it("hoy, lo que sale de tus cuentas o es plata nueva no resta de lo que puedes usar", () => {
    const cfg = { nuevas: [{ preset: "rfCorto", monto: 100e6, anio: 1, fuente: "liquidez" }, { preset: "rfCorto", monto: 50e6, anio: 1, fuente: "nuevo" }] };
    const g1 = cuentaPorAnio(proyectarFuturo10(u, cfg), cfg)[0];
    expect(g1.movidas.length).toBe(2);
    expect(g1.movido).toBe(0);
    expect(g1.porInvertir).toBeCloseTo(g1.disponible, 0);
  });
});

describe("validaciones de Lo que viene", () => {
  const u = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 900e6 }, { id: "loc", n: "Local Macarena", tp: "Real Estate", va: 1200e6 }, { id: "btg", n: "BTG", tp: "ETF", va: 700e6 }], ingresos: [{ nombre: "Salario", mensual: 40e6, frecuencia: "mensual" }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
  it("la renta de un activo que ya cambiaste en el paso 1 y vuelves a poner en Lo que viene se cuenta una vez", () => {
    const paso1 = { decisiones: { loc: { accion: "cambia", mensual: 8.5e6, desde: 2 } } };
    const doble = { ...paso1, futuros: { ingresos: [{ nombre: "Renta local", mensual: 8.5e6, desde: 2, activoId: "loc" }] } };
    const a = proyectarFuturo10(u, paso1), b = proyectarFuturo10(u, doble);
    expect(b.filas[3].ingresos).toBeCloseTo(a.filas[3].ingresos, -3);
    const otra = { ...paso1, futuros: { ingresos: [{ nombre: "Parqueadero", mensual: 1e6, desde: 2, activoId: "loc", noEsRentaDe: ["loc"] }] } };
    expect(proyectarFuturo10(u, otra).filas[3].ingresos).toBeGreaterThan(a.filas[3].ingresos + 11e6);
  });
  it("una compra pagada con una inversión elegida no resta de la plata de ese año", () => {
    const cfg = { futuros: { activos: [{ nombre: "Bodega", clase: "inmueble", valor: 500e6, entrega: 3, fuentes: [{ id: "btg", monto: 500e6 }] }] } };
    const r = proyectarFuturo10(u, cfg);
    expect(r.pagosFuturos[0].deFuentes).toBeCloseTo(r.pagosFuturos[0].montoAnio, -3); // todo sale de BTG (en pesos de ese año)
    const g3 = cuentaPorAnio(r, cfg).find((g) => g.anio === 3);
    expect(g3.compromisos.some((c) => /Bodega/.test(c.nombre))).toBe(false);
  });
});

// 24-nov-2026 (Santiago: "en 5 años quiero comprar una casa… en 2031 me desglosa: lote + casa, metro cuadrado, valorización").
import { calcularCompra } from "../../src/components/MiFuturo10.jsx";
describe("detalle de una compra en su año", () => {
  it("lote + construcción: el lote y la obra se pagan en los años de la obra y el valor salta al terminar", () => {
    const c = calcularCompra({ modo: "lote", lote: 1200e6, m2: 230, costoM2: 10e6, obraAnios: 2, ventaM2: 18e6 }, 7, 10);
    expect(c.total).toBe(3500e6);
    expect(c.pagos).toEqual([{ anio: 7, monto: 2350e6 }, { anio: 8, monto: 1150e6 }]);
    expect(c.entrega).toBe(8);
    expect(c.valorFinal).toBe(230 * 18e6);
  });
  it("sobre planos: la cuota inicial durante la obra y el resto al recibirla", () => {
    const c = calcularCompra({ modo: "planos", precio: 1000e6, cuotaPct: 30, entregaAnios: 2 }, 3, 10);
    expect(c.pagos).toEqual([{ anio: 3, monto: 150e6 }, { anio: 4, monto: 150e6 }, { anio: 5, monto: 700e6 }]);
    expect(c.entrega).toBe(5);
  });
  it("lo que cuesta tenerla entra en lo que cuesta vivir desde que la recibes", () => {
    const u = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 5000e6 }], ingresos: [{ nombre: "Salario", mensual: 60e6, frecuencia: "mensual" }], gas: {} };
    const r = proyectarFuturo10(u, { futuros: { activos: [{ nombre: "Casa", clase: "vivienda", valor: 3500e6, pagos: [{ anio: 7, monto: 2350e6 }, { anio: 8, monto: 1150e6 }], entrega: 8, gastoMensual: 3.5e6 }] } });
    expect(r.filas[7].gastosFut.some((x) => /Casa/.test(x.nombre))).toBe(false);
    expect(r.filas[8].gastosFut.find((x) => /Casa/.test(x.nombre))).toMatchObject({ desde: 8 });
  });
});

// 24-nov-2026 (Santiago: "¿no hace falta un ítem que se llame reserva?"; "cada año queda disponible
// 700 MM y es la misma plata que pasa de año a año"; "¿cómo saber qué acumula o qué sugiere?").
import { holguraPorAnio, leerPagaAnios } from "../../src/lib/futuro10.js";
describe("reserva, holgura y lo que suma cada año", () => {
  // Hoy vende un lote; el año 4 empieza un gasto grande que el sueldo no cubre del todo.
  const u = { inflacionPct: 4, inv: [{ id: "l", n: "Lote", tp: "Lote", va: 800e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
  const cfgBase = { decisiones: { l: { accion: "vende" } }, futuros: { gastos: [{ nombre: "Universidad", anual: 300e6, desde: 4, anios: 2 }] } };
  const cuenta = (cfg) => { const r = proyectarFuturo10(u, cfg); return cuentaPorAnio(r, cfg, fotosPorAnio(u, cfg, r)); };
  it("propio es lo que el año suma o resta sin lo que traes", () => {
    const c = cuenta(cfgBase);
    c.forEach((g) => expect(g.propio).toBeCloseTo(g.llega + g.flujoFoto - g.comprometido, 0));
    const g4 = c.find((g) => g.anio === 4);
    expect(g4.propio).toBeLessThan(0); // el año de la universidad resta
    expect(g4.porInvertir).toBeGreaterThan(0); // pero la plata que traes lo cubre
  });
  it("lo que guardas en la reserva baja lo que te queda por invertir y no se borra si después inviertes", () => {
    const sin = cuenta(cfgBase).find((g) => g.anio === 1);
    const con = cuenta({ ...cfgBase, reservaAnual: { 1: 100e6 } }).find((g) => g.anio === 1);
    expect(con.aReserva).toBeCloseTo(100e6, 0);
    expect(con.porInvertir).toBeCloseTo(sin.porInvertir - 100e6, 0);
    expect(con.disponible).toBeCloseTo(sin.disponible, 0); // lo que puedes usar no cambia
  });
  it("la holgura dice cuánto guardar para los años que no alcanzan y cuánto queda libre", () => {
    // Universidad más grande: lo que sobra en el año 3 (llega mes a mes) ya no alcanza para los años 4 y 5.
    const cfgU = { ...cfgBase, futuros: { gastos: [{ nombre: "Universidad", anual: 700e6, desde: 4, anios: 2 }] } };
    const c = cuenta(cfgU);
    const h = holguraPorAnio(c);
    const h3 = h.find((x) => x.anio === 3), g3 = c.find((g) => g.anio === 3);
    expect(h3.guardar).toBeGreaterThan(0.5);
    expect(h3.para).toContain(4);
    expect(h3.libre + h3.guardar).toBeCloseTo(Math.max(0, g3.porInvertir), 0);
    // Si inviertes lo libre, ningún año siguiente se queda corto; con todo, sí.
    const inv = (m) => cuenta({ ...cfgU, nuevas: [{ preset: "rfLargo", monto: m / g3.factorHoy, fuente: "liquidez", anio: 3 }] });
    expect(inv(h3.libre).every((g) => g.faltaSinCubrir < 1)).toBe(true);
    expect(inv(h3.libre + h3.guardar).some((g) => g.anio > 3 && g.faltaSinCubrir > 1)).toBe(true);
    // Guardado en la reserva, ya no hay nada que guardar y lo libre es lo que queda por invertir.
    const cR = cuenta({ ...cfgU, reservaAnual: { 3: Math.ceil(h3.guardar) } });
    const hR = holguraPorAnio(cR).find((x) => x.anio === 3);
    expect(hR.guardar).toBeLessThan(1);
    expect(hR.libre).toBeCloseTo(cR.find((g) => g.anio === 3).porInvertir, -1);
  });
  it("un año sin faltantes después no pide guardar nada", () => {
    const c = cuenta({ decisiones: { l: { accion: "vende" } } });
    expect(holguraPorAnio(c).every((x) => x.guardar < 0.5 && x.para.length === 0)).toBe(true);
  });
});

// 24-nov-2026 (Santiago: "en 2029 mi vida cambia… que me diga: puede cambiar el porcentaje de lo que
// reinvierte de estas inversiones, pero para ese año, no para todos").
describe("lo que te paga una inversión en un año puntual", () => {
  const u = { inflacionPct: 4, ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 30e6 }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
  const inv = { preset: "rfLargo", monto: 1000e6, fuente: "nuevo", anio: 1 };
  it("solo ese año entra a tu flujo; los demás siguen igual", () => {
    const r0 = proyectarFuturo10(u, { nuevas: [inv] });
    const r1 = proyectarFuturo10(u, { nuevas: [{ ...inv, pagaAnios: { 4: 50 } }] });
    expect(r1.filas[4].cf).toBeGreaterThan(r0.filas[4].cf + 1e6);
    [2, 3, 5, 6].forEach((t) => expect(r1.filas[t].cf).toBeCloseTo(r0.filas[t].cf, -3));
    expect(leerPagaAnios({ nuevas: [{ ...inv, pagaAnios: { 4: 50, 99: 10, 5: "" } }] }, 10)).toEqual({ nueva_0: { 4: 50 } });
  });
});

// 24-nov-2026 (Santiago: "¿por qué en este ítem no me marca qué se va con esa venta, como en el Volvo?
// Se va el salario de los mayordomos, unos servicios públicos, el predial").
describe("lo que se va con una venta de un año siguiente", () => {
  const u = { inflacionPct: 4, inv: [{ id: "pm", n: "Puerto Madero", tp: "Inmueble", va: 9000e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 60e6 }], gas: { Finca: [{ n: "Salario mayordomos", m: 6e6 }, { n: "Predial", m: 2e6 }], Vida: [{ n: "Mercado", m: 20e6 }] } };
  it("lo que marcas deja de contar desde el año de la venta", () => {
    const keys = ["Finca::salario mayordomos", "Finca::predial"];
    const sug = (r) => r.seVan.map((x) => x.key);
    const r = proyectarFuturo10(u, { decisiones: { pm: { accion: "termina", desde: 3, seVan: keys } } });
    keys.forEach((k) => expect(sug(r)).toContain(k));
    r.seVan.forEach((x) => expect(x.desde).toBe(3));
    const r0 = proyectarFuturo10(u, { decisiones: { pm: { accion: "termina", desde: 3 } } });
    expect(r.filas[2].gastos).toBeCloseTo(r0.filas[2].gastos, -3); // antes de la venta, igual
    expect(r0.filas[3].gastos - r.filas[3].gastos).toBeGreaterThan(8e6 * 12 * 0.9); // desde la venta ya no se pagan
  });
});

// 24-nov-2026 (Santiago: "debería poder poner uno el interés que considera, no 6,6 % por defecto").
describe("la tasa de tu fondo de reserva", () => {
  const u = { inflacionPct: 4, inv: [{ id: "l", n: "Lote", tp: "Lote", va: 800e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
  it("la que escribes manda; vacío, la del escenario", () => {
    const cfg = { decisiones: { l: { accion: "vende" } }, reservaAnual: { 1: 100e6 } };
    const r0 = proyectarFuturo10(u, cfg);
    expect(r0.tasaReserva).toBeCloseTo(r0.tasaReservaEscenario, 10);
    const r1 = proyectarFuturo10(u, { ...cfg, reservaTasaPct: 10 });
    expect(r1.tasaReserva).toBeCloseTo(0.10, 10);
    const g2 = cuentaPorAnio(r1, { ...cfg, reservaTasaPct: 10 }).find((g) => g.anio === 2);
    expect(g2.reservaAntes).toBeCloseTo(100e6 * 1.10, 0);
  });
});

// 24-nov-2026 (Santiago: "este año tienes de capital disponible 900 MM, ¿qué quieres hacer? Y además te sobra
// al mes X plata, ¿qué quieres hacer con ese ingreso mensual?").
describe("capital y mes por separado", () => {
  const u = { inflacionPct: 4, inv: [{ id: "l", n: "Lote", tp: "Lote", va: 500e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
  const cuenta = (cfg) => { const r = proyectarFuturo10(u, cfg); return cuentaPorAnio(r, cfg, fotosPorAnio(u, cfg, r)); };
  it("el capital no incluye lo que sobra en el año; eso es Tu mes y pasa al año siguiente", () => {
    const c = cuenta({ decisiones: { l: { accion: "vende" } } });
    const g1 = c[0], g2 = c[1];
    expect(g1.disponible).toBeCloseTo(g1.tienes - g1.comprometido, 0);
    expect(g1.mes).toBeCloseTo(g1.flujo, 0);
    expect(g1.queda).toBeCloseTo(g1.disponible + g1.mes, 0);
    expect(g2.antes).toBeCloseTo(g1.pasa, 0);
  });
  it("si lo comprometido no cabe en el capital, lo cubre lo que sobra en el año", () => {
    const cfg = { futuros: { activos: [{ nombre: "Local", valor: 300e6, entrega: 2 }] } };
    const g2 = cuenta(cfg).find((g) => g.anio === 2);
    expect(g2.cubreMes).toBeGreaterThan(0.5);
    expect(g2.faltaSinCubrir).toBeLessThan(1);
    expect(g2.mes).toBeCloseTo(g2.flujo - g2.cubreMes, 0);
  });
  it("lo que sobra en el mes puede ir a tu reserva", () => {
    const sin = cuenta({ decisiones: { l: { accion: "vende" } } })[0];
    const con = cuenta({ decisiones: { l: { accion: "vende" } }, mesAReserva: { 1: true } })[0];
    expect(con.aReserva).toBeCloseTo(sin.mes, 0);
    expect(con.porInvertir).toBeCloseTo(sin.porInvertir, 0); // el capital no cambia
    expect(con.pasa).toBeCloseTo(sin.pasa - sin.mes, 0);
  });
  it("la regla de lo que sobra se cambia solo para un año", () => {
    const base = { sobraDestinos: [{ id: "c_renta", pct: 50 }] };
    const c0 = cuenta(base), c1 = cuenta({ ...base, sobraPctAnios: { 2: 0 } });
    expect(c0[1].libre).toBeCloseTo(0.5, 6);
    expect(c1[1].libre).toBeCloseTo(1, 6);
    expect(c1[1].mes).toBeGreaterThan(c0[1].mes + 1e6);
    expect(c1[2].libre).toBeCloseTo(0.5, 6); // los demás años, la regla de siempre
  });
});

// 24-nov-2026 (Santiago: "me sale como si ya estuviera ahorrando cosas de la propiedad que se vende en 2027";
// "esto no funciona bien: no muestra las otras inversiones, como fondos").
import { opcionesParaMeter } from "../../src/components/MiFuturo10.jsx";
describe("por qué se acaba cada cosa y a qué le puedes meter", () => {
  const anioHoy = new Date().getFullYear();
  const u = { inflacionPct: 4, inv: [{ id: "pm", n: "Puerto Madero", tp: "Inmueble", va: 9000e6 }, { id: "f", n: "Fondo Skandia", tp: "Fondo", va: 500e6 }], ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 60e6 }],
    gas: { Finca: [{ n: "Salario mayordomo", m: 2e6 }], Vida: [{ n: "Mercado", m: 20e6 }, { n: "Colegio", m: 5e6, finAnio: anioHoy, finMes: 1 }] } };
  it("lo que se va con una venta futura dice de qué venta; lo que tiene fecha de fin en su página, que viene de ahí", () => {
    const r = proyectarFuturo10(u, { decisiones: { pm: { accion: "termina", desde: 2, seVan: ["Finca::salario mayordomo"] } } });
    const may = r.seVan.find((x) => x.key === "Finca::salario mayordomo");
    expect(may.desde).toBe(2);
    expect(may.origen).toBe("venta");
    expect(may.conVentaDe).toBe("Puerto Madero");
    const col = r.seVan.find((x) => x.key === "Vida::colegio");
    expect(col.origen).toBe("datos");
  });
  it("para meterle, también salen lo que ya tiene un aporte este año y lo que creas este año, para abrir su fila", () => {
    const cfg = { reinversiones: [{ activoId: "f", monto: 100e6, anio: 1 }], nuevas: [{ preset: "rfCorto", monto: 50e6, anio: 1, fuente: "nuevo" }] };
    const r = proyectarFuturo10(u, cfg);
    const ops = opcionesParaMeter(r, cfg, 1);
    expect(ops.find((a) => a.id === "f").abrir).toBe("r0");
    expect(ops.find((a) => a.id === "nueva_0").abrir).toBe("n0");
    expect(ops.some((a) => a.id === "pm" && !a.abrir)).toBe(true);
  });
});

// 24-nov-2026 (Santiago: "en la lista de poder invertir en inversiones actuales no me sale IBKR… deberían salir todas").
describe("a qué le puedes meter: salen todas", () => {
  const u = { inflacionPct: 4, inv: [{ id: "ib", n: "Portafolio IBKR", tp: "Acciones", va: 800e6 }, { id: "pm", n: "Puerto Madero", tp: "Real Estate", va: 9000e6 }, { id: "v", n: "Volvo", tp: "Vehículo", va: 150e6 }, { id: "c", n: "Cuenta", tp: "Cash", va: 2000e6 }],
    ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 60e6 }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
  it("IBKR sale aunque ya le metas plata ese año; lo vendido sale sin poder elegirse y con el porqué; el carro no", () => {
    const cfg = { decisiones: { pm: { accion: "termina", desde: 2 }, v: { accion: "vende" } }, reinversiones: [{ activoId: "ib", monto: 100e6, anio: 3 }], nuevas: [{ preset: "rfCorto", monto: 50e6, anio: 2, fuente: "nuevo" }] };
    cfg.reinversiones.push({ activoId: "nueva_0", monto: 20e6, anio: 3 });
    const r = proyectarFuturo10(u, cfg);
    const ops = opcionesParaMeter(r, cfg, 3);
    const ib = ops.find((a) => a.id === "ib");
    expect(ib && ib.abrir).toBe("r0");
    expect(ops.find((a) => a.id === "nueva_0").abrir).toBe("r1");
    const pm = ops.find((a) => a.id === "no_pm");
    expect(pm.noDisp).toBe(true);
    expect(pm.nota).toMatch(/se vende en/);
    expect(ops.some((a) => a.id === "pm")).toBe(false);
    expect(ops.some((a) => /v$/.test(a.id) && a.nombre === "Volvo")).toBe(false);
    // Sin aportes, todo lo que sigue se puede elegir.
    const libres = opcionesParaMeter(proyectarFuturo10(u, {}), {}, 1).filter((a) => !a.noDisp).map((a) => a.id);
    expect(libres).toEqual(expect.arrayContaining(["ib", "pm", "c"]));
    expect(libres).not.toContain("v");
  });
});

// 24-nov-2026 (Santiago: "la reserva debería uno poder tenerla por años para que en el año malo la pueda disponer…
// uno ve cada año qué capital tiene de reserva; ese capital es para eso").
describe("reserva guardada para un año", () => {
  const u = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 1000e6 }, { id: "l", n: "Lote", tp: "Lote", va: 600e6 }], ingresos: [{ nombre: "Salario", mensual: 30e6, frecuencia: "mensual" }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
  it("lo guardado para 2029 queda aparte, no se usa antes, y ese año vuelve a tu capital con lo que rindió", () => {
    const cfg = { decisiones: { l: { accion: "vende" } }, reservaAnual: { 1: 300e6 }, reservaHasta: { 1: 4 } };
    const r = proyectarFuturo10(u, cfg);
    const c = cuentaPorAnio(r, cfg);
    const t = r.tasaReserva || 0;
    expect(c[0].aApartado).toBeCloseTo(300e6, -3);
    expect(c[0].reservaHasta).toBe(4);
    // No entra al fondo general.
    expect(c[0].reservaFin).toBeCloseTo(0, -3);
    expect(c[1].apartadoFin).toBeCloseTo(300e6 * (1 + t), -3);
    expect(c[2].llegan.some((l) => l.tipo === "reserva")).toBe(false);
    // En el año 4 llega con lo que rindió.
    const vuelve = c[3].llegan.find((l) => l.tipo === "reserva");
    expect(vuelve.monto).toBeCloseTo(300e6 * Math.pow(1 + t, 3), -3);
    expect(c[3].apartadoFin).toBeCloseTo(0, -3);
  });
  it("sin año, va al fondo de siempre (se usa solo cuando un año no alcanza)", () => {
    const cfg = { decisiones: { l: { accion: "vende" } }, reservaAnual: { 1: 300e6 } };
    const c = cuentaPorAnio(proyectarFuturo10(u, cfg), cfg);
    expect(c[0].reservaFin).toBeCloseTo(300e6, -3);
    expect(c[0].aApartado || 0).toBe(0);
  });
});

// 24-nov-2026 (Santiago: "en 2026 me aparece que me ahorro gastos que se vienen a ahorrar en el año siguiente";
// "algunos gastos pueden estar asociados a algún activo: salario mayordomos a Puerto Madero, el SOAT a la Volvo").
import { gastosLista } from "../../src/lib/futuro10.js";
describe("lo que se va con una venta deja de contar el año de la venta", () => {
  const u = { inflacionPct: 4, inv: [{ id: "pm", n: "Puerto Madero", tp: "Real Estate", va: 9000e6 }, { id: "c", n: "Cuenta", tp: "Cash", va: 500e6 }],
    ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 60e6 }],
    gas: { "Nómina": [{ c: "Salario mayordomo", m: 1.8e6 }], Vida: [{ c: "Mercado", m: 20e6 }] } };
  const K = "Nómina::salario mayordomo";
  it("una marca vieja de «Se acaba» en hoy no le gana a la venta de 2027", () => {
    const cfg = { decisiones: { pm: { accion: "termina", desde: 2, seVan: [K] } }, gastosTerminan: { [K]: 1 } };
    const r = proyectarFuturo10(u, cfg);
    const may = r.seVan.find((x) => x.key === K);
    expect(may.desde).toBe(2);
    expect(may.origen).toBe("venta");
    expect(may.conVentaDe).toBe("Puerto Madero");
    // En el paso 1 sale como «se va con la venta de Puerto Madero en 2027» y sigue sumando hoy.
    const g = gastosLista(u, cfg).find((x) => x.key === K);
    expect(g.seVa).toBe("ventaLuego");
    expect(g.ventaAnio).toBe(2);
    expect(g.ventaDe).toBe("Puerto Madero");
  });
  it("conectado al activo en Egresos, se va solo con la venta, sin marcarlo", () => {
    const u2 = { ...u, gas: { "Nómina": [{ c: "Salario mayordomo", m: 1.8e6, activoId: "pm" }], Vida: [{ c: "Mercado", m: 20e6 }] } };
    const r = proyectarFuturo10(u2, { decisiones: { pm: { accion: "termina", desde: 2 } } });
    const may = r.seVan.find((x) => x.key === K);
    expect(may && may.desde).toBe(2);
    expect(may.conVentaDe).toBe("Puerto Madero");
  });
  it("si el activo renta, lo que cuesta por encima de su renta también se va con la venta", () => {
    const u3 = { ...u, ingresos: [...u.ingresos, { nombre: "Renta Puerto Madero", categoria: "Arriendo", mensual: 1e6, activoId: "pm" }],
      gas: { "Nómina": [{ c: "Salario mayordomo", m: 1.8e6, activoId: "pm" }], Vida: [{ c: "Mercado", m: 20e6 }] } };
    const r = proyectarFuturo10(u3, { decisiones: { pm: { accion: "termina", desde: 2 } } });
    const ex = r.seVan.find((x) => x.key === "exceso:pm");
    expect(ex && ex.desde).toBe(2);
    expect(ex.mensual).toBeCloseTo(0.8e6, -3);
    // Hoy sigue pagándose: el gasto de 2026 no baja.
    expect(r.seVan.some((x) => x.desde === 1)).toBe(false);
  });
});

// 24-nov-2026 (Santiago: "de lo que sobra cada mes, ¿qué quiere hacer? abonar a deudas mensualmente, abonar a inversión existente,
// gastar en ocio, o ahorrar en el fondo de reserva… lo que sobra pasa al año siguiente como saldo disponible").
describe("reparto de lo que sobra cada mes", () => {
  const u = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 200e6 }, { id: "f", n: "Fondo", tp: "Fondo", va: 500e6 }],
    ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 50e6 }], gas: { Vida: [{ c: "Mercado", m: 20e6 }] },
    deu: [{ id: "d", n: "Carro", mt: 60e6, pg: 2e6 }] };
  const sin = cuentaPorAnio(proyectarFuturo10(u, {}), {});
  it("lo que repartes sale de lo que te queda del mes y ya no pasa al año siguiente", () => {
    const cfg = { mesReparto: { 1: [{ tipo: "inversion", id: "f", mensual: 5e6 }, { tipo: "gasto", nombre: "Viajes", mensual: 2e6 }, { tipo: "reserva", mensual: 1e6 }] } };
    const r = proyectarFuturo10(u, cfg);
    const c = cuentaPorAnio(r, cfg);
    expect(c[0].reparto.map((x) => Math.round(x.usado))).toEqual([60e6, 24e6, 12e6]);
    expect(c[0].repartoFuera).toBeCloseTo(84e6, -3);
    expect(c[0].aReservaMes).toBeCloseTo(12e6, -3);
    expect(c[0].pasa).toBeCloseTo(sin[0].pasa - 96e6, -3);
    // Lo gastado no queda en el patrimonio; lo invertido y lo de la reserva sí.
    const p0 = proyectarFuturo10(u, {}).filas[1].patrimonio, p1 = r.filas[1].patrimonio;
    expect(p0 - p1).toBeGreaterThan(20e6);
    expect(p0 - p1).toBeLessThan(30e6);
  });
  it("si pides más de lo que te sobra, solo se reparte lo que hay", () => {
    const cfg = { mesReparto: { 1: [{ tipo: "gasto", mensual: 1e12 }] } };
    const c = cuentaPorAnio(proyectarFuturo10(u, cfg), cfg);
    expect(c[0].reparto[0].usado).toBeCloseTo(Math.max(0, sin[0].mes), -3);
    expect(c[0].pasa).toBeCloseTo(sin[0].pasa - Math.max(0, sin[0].mes), -3);
  });
  it("abonar a una deuda la termina antes: su cuota deja de salir desde el año siguiente", () => {
    const cfg = { mesReparto: { 1: [{ tipo: "deuda", id: "d", mensual: 3e6 }] } };
    const r = proyectarFuturo10(u, cfg);
    const d = r.deudas.find((x) => x.id === "d");
    // Debía 60 M; con la cuota (24 M al año) y el abono (36 M) se termina en el año 1.
    expect(d.finAbono).toBe(1);
    const r0 = proyectarFuturo10(u, {});
    expect(r0.filas[2].gastos - r.filas[2].gastos).toBeCloseTo(24e6, -4);
    // Abonar no te hace más pobre ese año: baja lo que debes.
    expect(Math.abs(r0.filas[1].patrimonio - r.filas[1].patrimonio)).toBeLessThan(2e6);
  });
});

// 24-nov-2026 (Santiago: "la reserva va apareciendo acumulada cada año; debería poder usarse si se necesita: usar reserva este año").
describe("usar tu reserva en un año", () => {
  const u = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 1000e6 }, { id: "l", n: "Lote", tp: "Lote", va: 600e6 }], ingresos: [{ nombre: "Salario", mensual: 30e6, frecuencia: "mensual" }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
  it("lo que sacas entra a tu capital de ese año y sale de la reserva", () => {
    const base = { decisiones: { l: { accion: "vende" } }, reservaAnual: { 1: 300e6 } };
    const c0 = cuentaPorAnio(proyectarFuturo10(u, base), base);
    const cfg = { ...base, usarReserva: { 3: 200e6 } };
    const c = cuentaPorAnio(proyectarFuturo10(u, cfg), cfg);
    expect(c[2].sacasReserva).toBeCloseTo(200e6, -3);
    expect(c[2].llegan.some((l) => l.id === "usaReserva")).toBe(true);
    expect(c[2].tienes - c0[2].tienes).toBeCloseTo(200e6, -3);
    expect(c0[2].reservaFin - c[2].reservaFin).toBeCloseTo(200e6, -3);
  });
  it("no se puede sacar más de lo que hay en la reserva", () => {
    const cfg = { decisiones: { l: { accion: "vende" } }, reservaAnual: { 1: 300e6 }, usarReserva: { 2: 1e15 } };
    const c = cuentaPorAnio(proyectarFuturo10(u, cfg), cfg);
    expect(c[1].sacasReserva).toBeCloseTo(c[1].reservaAntes, -3);
    expect(c[1].reservaFin).toBeGreaterThan(-1);
  });
});

// 24-nov-2026 (Santiago: "quise disponer de 300 MM del fondo de reserva y lo vuelve reserva otra vez… lo que debe pasar al activar
// reserva es que queda un capital disponible para ese año, para invertir, pagar deudas").
describe("lo que sacas de la reserva queda como capital", () => {
  const u = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 1000e6 }, { id: "l", n: "Lote", tp: "Lote", va: 600e6 }], ingresos: [{ nombre: "Salario", mensual: 30e6, frecuencia: "mensual" }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
  it("aunque ese año también tengas puesto guardar en la reserva, lo que sacas no vuelve a ella", () => {
    const cfg = { decisiones: { l: { accion: "vende" } }, reservaAnual: { 1: 400e6, 3: 1e12 }, usarReserva: { 3: 200e6 } };
    const c = cuentaPorAnio(proyectarFuturo10(u, cfg), cfg);
    const g = c[2];
    expect(g.sacasReserva).toBeCloseTo(200e6, -3);
    // Lo que se guarda ese año no toma los 200 M: quedan para usar.
    expect(g.porInvertir).toBeGreaterThanOrEqual(200e6 - 1e3);
    expect(g.reservaDeAqui).toBeCloseTo(Math.max(0, g.antesReserva - 200e6), -3);
  });
});

// 24-nov-2026 (Santiago: "demos orden: tienes este año 2.000 MM disponibles y 250 MM en reserva"; "arranqué el año inicial con una reserva
// de 200 MM y no sé de dónde vino"). Arriba de cada año van dos cifras que se suman sin contar nada dos veces: el capital disponible y lo
// que queda en tu reserva (sin lo que sacas, que ya está en el capital). Lo que guardas el primer año no es una reserva con la que arrancas.
import { reservaDelAnio } from "../../src/components/MiFuturo10.jsx";
describe("con esto cuentas: capital disponible y reserva, sin contar dos veces", () => {
  const u = { inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 1000e6 }, { id: "l", n: "Lote", tp: "Lote", va: 600e6 }], ingresos: [{ nombre: "Salario", mensual: 30e6, frecuencia: "mensual" }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
  it("el primer año no arrancas con reserva: lo que guardas sale de ese año", () => {
    const cfg = { decisiones: { l: { accion: "vende" } }, reservaAnual: { 1: 300e6 } };
    const c = cuentaPorAnio(proyectarFuturo10(u, cfg), cfg);
    const rv = reservaDelAnio(c[0]);
    expect(rv.queda).toBe(0);
    expect(rv.guardas).toBeCloseTo(300e6, -3);
    expect(c[0].reservaDeAqui).toBeCloseTo(300e6, -3);
  });
  it("lo que sacas de la reserva pasa al capital y deja de contar en la reserva", () => {
    const base = { decisiones: { l: { accion: "vende" } }, reservaAnual: { 1: 300e6 } };
    const c0 = cuentaPorAnio(proyectarFuturo10(u, base), base);
    const cfg = { ...base, usarReserva: { 3: 200e6 } };
    const c = cuentaPorAnio(proyectarFuturo10(u, cfg), cfg);
    const r0 = reservaDelAnio(c0[2]), r1 = reservaDelAnio(c[2]);
    expect(r1.inicio).toBeCloseTo(r0.inicio, -3);
    expect(r0.queda - r1.queda).toBeCloseTo(200e6, -3);
    expect(c[2].disponible - c0[2].disponible).toBeCloseTo(200e6, -3);
    // La suma de las dos cifras no cambia: la plata solo se mueve de la reserva al capital.
    expect(c[2].disponible + r1.queda).toBeCloseTo(c0[2].disponible + r0.queda, -3);
  });
});
