// 29-dic-2026 (Santiago: «en Patrimonio puse que un activo lo vendo en 2027; si me voy a Año entrante debía mostrarme que
// tengo un saldo a favor de x plata y con ese saldo definir qué hacer ese año: pagar deudas, invertir, etc.»).
// El motor (src/lib/ventaEnAnio.js). La pantalla se prueba en tests/unit/ajusta-anio.test.jsx.
import { describe, it, expect } from "vitest";
import { construirBase, aplicarCambios } from "../../src/components/SimuladorFuturo.jsx";
import { ventasDelAnio, activosDelAnio, aplicarVentas, montoUso, rentaUso, usosDelAnio, resumenCapital, hiloCapital, mesRenta, aNumero, pctNum, parecenDeActivo, cuentaDeVenta, pendienteDeDeuda, pagaCompleta } from "../../src/lib/ventaEnAnio.js";

const Y = new Date().getFullYear() + 1;
const user = {
  trm: 4200,
  inv: [{ id: "cac", n: "Cacadas", tp: "Real Estate", va: 700e6, vc: 300e6, ventaAnio: Y, ventaPrecio: 800e6 }, { id: "pm", n: "Puerto Madero", va: 1e9, ventaAnio: Y + 1 }],
  deudas: [
    { id: "h", n: "Hipoteca Cacadas", mt: 100e6, pg: 3e6, la: "cac" },
    { id: "lc", n: "Crédito local", mt: 437e6, pg: 9e6 },
  ],
  ingresos: [
    { id: "ar", nombre: "Arriendo Cacadas", categoria: "Arriendo", m: 5e6, frecuencia: "mensual", activoId: "cac" },
    { id: "sal", nombre: "Salario", categoria: "Salario", m: 40e6, frecuencia: "mensual" },
  ],
  gastos: { Hogar: [{ id: "adm", c: "Administración Cacadas", m: 1e6, frecuencia: "mensual", activoId: "cac" }] },
};
const base = construirBase(user);
const filas0 = aplicarCambios(base, [], Y);
const total = (fs, k) => fs.filter((f) => f.kind === k).reduce((s, f) => s + f.meses.reduce((a, v) => a + v, 0), 0);

describe("Venta estimada en el Año entrante", () => {
  it("solo trae lo que vendes ese año, con su precio, la deuda conectada y lo disponible", () => {
    const v = ventasDelAnio(user, Y, base);
    expect(v).toHaveLength(1);
    expect(v[0]).toMatchObject({ id: "cac", precio: 800e6, pagoDeudas: 100e6, disponible: 700e6, mes: 1 });
    expect(v[0].impuestoGO).toBeCloseTo(500e6 * 0.15, 0);
    expect(v[0].ligados.map((l) => l.nombre).sort()).toEqual(["Administración Cacadas", "Arriendo Cacadas"]);
  });
  it("desde el mes de la venta dejan de contar su renta, sus gastos y la cuota de su deuda", () => {
    const v = ventasDelAnio(user, Y, base);
    const f = aplicarVentas(filas0, v, {});
    expect(total(f, "ing")).toBe(40e6 * 12);
    expect(total(f, "gas")).toBe(0);
    expect(f.find((x) => x.nombre === "Hipoteca Cacadas").meses.every((m) => m === 0)).toBe(true);
    expect(f.find((x) => x.nombre === "Crédito local").meses.every((m) => m > 0)).toBe(true);
  });
  it("con la plata pagas otra deuda e inviertes con renta; se ve lo que queda libre", () => {
    const v = ventasDelAnio(user, Y, base);
    const lc = base.find((b) => b.nombre === "Crédito local").key;
    const cfg = { cac: { usos: [{ id: "u1", tipo: "deuda", ref: lc, monto: 437e6 }, { id: "u2", tipo: "invierte", nombre: "Bodega", monto: 250e6, renta: 4e6, cat: "Arriendo", rentaDesde: 7 }] } };
    const f = aplicarVentas(filas0, v, cfg);
    expect(f.find((x) => x.key === lc).meses.every((m) => m === 0)).toBe(true);
    const bodega = f.find((x) => x.key === "u2");
    expect(bodega.meses.slice(0, 6)).toEqual(Array(6).fill(0));
    expect(bodega.meses.slice(6)).toEqual(Array(6).fill(4e6));
    // Las decisiones guardadas dentro de la venta (versión anterior) se leen igual que las nuevas.
    expect(resumenCapital(v, usosDelAnio(v, cfg), cfg)).toEqual({ disponible: 700e6, usado: 687e6, porUsar: 13e6 });
  });
  it("un escenario puede decir que no la vende: todo sigue como hoy", () => {
    const v = ventasDelAnio(user, Y, base);
    const f = aplicarVentas(filas0, v, { cac: { noVende: true } });
    expect(total(f, "ing")).toBe(total(filas0, "ing"));
    expect(total(f, "deu")).toBe(total(filas0, "deu"));
  });
  it("Codex #262: si la venta no alcanza para la deuda conectada, la cuota sigue; un abono parcial tampoco la acaba", () => {
    const u2 = { ...user, inv: [{ ...user.inv[0], ventaPrecio: 80e6 }] };
    const b2 = construirBase(u2);
    const v = ventasDelAnio(u2, Y, b2);
    expect(v[0].deudas[0].pagada).toBe(false);
    expect(v[0].disponible).toBe(80e6);
    const f0 = aplicarCambios(b2, [], Y);
    const lc = b2.find((b) => b.nombre === "Crédito local").key;
    const f = aplicarVentas(f0, v, { cac: { usos: [{ id: "a", tipo: "deuda", ref: lc, monto: 50e6, saldo: 437e6 }] } });
    expect(f.find((x) => x.nombre === "Hipoteca Cacadas").meses.every((m) => m > 0)).toBe(true);
    expect(f.find((x) => x.key === lc).meses.every((m) => m > 0)).toBe(true);
  });
  it("Codex #262: el costo fiscal escrito en Patrimonio manda sobre el valor de compra", () => {
    const u3 = { ...user, inv: [{ ...user.inv[0], costoFiscal: 700e6 }] };
    expect(ventasDelAnio(u3, Y, construirBase(u3))[0].impuestoGO).toBeCloseTo(15e6, 0);
  });
  it("la hipoteca conectada con el campo viejo (link) también se paga y deja de salir ese mes", () => {
    const u4 = { ...user, inv: [{ ...user.inv[0], ventaMes: 5 }], deudas: [{ id: "h", n: "Mortgage Orlando", mt: 100e6, pg: 3e6, link: "cac" }] };
    const b4 = construirBase(u4);
    const v = ventasDelAnio(u4, Y, b4);
    expect(v[0].deudas.map((d) => d.nombre)).toEqual(["Mortgage Orlando"]);
    const f = aplicarVentas(aplicarCambios(b4, [], Y), v, {});
    const m = f.find((x) => x.nombre === "Mortgage Orlando").meses;
    expect(m.slice(0, 4).every((x) => x > 0)).toBe(true);
    expect(m.slice(4).every((x) => x === 0)).toBe(true);
  });
  it("un solo pago en el año: solo cuenta en su mes", () => {
    const g = construirBase(user).find((b) => b.kind === "gas");
    const f = aplicarCambios(base, [{ id: "c1", tipo: "unPago", ref: g.key, mes: 12, monto: 3e6 }], Y).find((x) => x.key === g.key);
    expect(f.meses.slice(0, 11)).toEqual(Array(11).fill(0));
    expect(f.meses[11]).toBe(3e6);
  });
  it("todos los activos aparecen: el que no se vende sigue; en el escenario se puede vender otro y apaga lo suyo", () => {
    const todos = activosDelAnio(user, Y, base);
    expect(todos.map((a) => [a.id, a.estado])).toEqual([["cac", "vende"], ["pm", "sigue"]]);
    const u5 = { ...user, deudas: [...user.deudas, { id: "mo", n: "Mortgage Puerto Madero", mt: 50e6, pg: 2e6, la: "pm" }] };
    const b5 = construirBase(u5);
    const cfg = { pm: { vende: true, mes: 3, precio: 900e6 } };
    const v = ventasDelAnio(u5, Y, b5, undefined, cfg);
    const pm = v.find((x) => x.id === "pm");
    expect(pm).toMatchObject({ estado: "vende", origen: "escenario", mes: 3, precio: 900e6, disponible: 850e6 });
    const m = aplicarVentas(aplicarCambios(b5, [], Y), v, cfg).find((x) => x.nombre === "Mortgage Puerto Madero").meses;
    expect(m.slice(0, 2).every((x) => x > 0)).toBe(true);
    expect(m.slice(2).every((x) => x === 0)).toBe(true);
  });
  it("un CDT que vence ese año devuelve su valor y no lleva ganancia ocasional", () => {
    const u6 = { ...user, inv: [{ id: "cdt", n: "CDT", tp: "CDT", va: 200e6, venceAnio: Y, venceMes: 6 }] };
    const [c] = ventasDelAnio(u6, Y, construirBase(u6));
    expect(c).toMatchObject({ estado: "vence", mes: 6, precio: 200e6, impuestoGO: null });
  });
});

describe("Qué haces con la plata: valor o porcentaje (Santiago 29-dic: «que separe por miles y permita poner valor o porcentaje»)", () => {
  it("cuánto pones: en pesos (con puntos de miles) o en % de lo disponible", () => {
    expect(montoUso({ monto: "800.000.000" }, 814e6)).toBe(800e6);
    expect(montoUso({ montoModo: "pct", montoPct: "50" }, 814e6)).toBe(407e6);
  });
  it("la renta: valor al mes o % anual sobre lo que pones", () => {
    expect(rentaUso({ renta: "4.000.000" }, 800e6)).toBe(4e6);
    expect(rentaUso({ rentaModo: "pct", rentaPct: "12" }, 800e6)).toBe(8e6);
    expect(rentaUso({ rentaModo: "pct", rentaPct: "10,5" }, 800e6)).toBe(7e6);
  });
});

describe("El capital de las ventas del año (Santiago 29-dic: «al venderse queda un saldo, ¿ahí qué pasa?»)", () => {
  // Dos ventas: Cacadas en enero (700 disponibles) y Puerto Madero en junio en este escenario (900).
  const cfg2 = { pm: { vende: true, mes: 6, precio: 900e6 } };
  const v2 = ventasDelAnio(user, Y, base, undefined, cfg2);
  const lc = base.find((b) => b.nombre === "Crédito local").key;

  it("es un solo capital: suma lo que queda de cada venta, lo que ya decidiste y lo que falta por usar", () => {
    const usos = usosDelAnio(v2, cfg2, [{ id: "a", tipo: "invierte", nombre: "BTG", monto: 500e6, mes: 2 }]);
    expect(resumenCapital(v2, usos, cfg2)).toEqual({ disponible: 1600e6, usado: 500e6, porUsar: 1100e6 });
  });
  it("si usas más de lo que llega, lo que falta sale negativo", () => {
    const v = ventasDelAnio(user, Y, base);
    expect(resumenCapital(v, [{ id: "a", tipo: "invierte", monto: 800e6, mes: 1 }], {}).porUsar).toBe(-100e6);
  });
  it("las decisiones van en orden de mes y nunca antes de la primera venta; las guardadas dentro de una venta se leen igual", () => {
    const v = ventasDelAnio({ ...user, inv: [{ ...user.inv[0], ventaMes: 4 }] }, Y, base);
    const cfg = { cac: { usos: [{ id: "viejo", tipo: "invierte", nombre: "Bodega", monto: 100e6, mes: 9 }] } };
    const usos = usosDelAnio(v, cfg, [{ id: "n1", tipo: "invierte", nombre: "BTG", monto: 50e6, mes: 1 }, { id: "n2", tipo: "deuda", ref: lc, monto: 437e6, saldo: 437e6, mes: 11 }]);
    expect(usos.map((u) => [u.id, u.mes])).toEqual([["n1", 4], ["viejo", 9], ["n2", 11]]);
    expect(usos.find((u) => u.id === "viejo").deVenta).toBe("cac");
  });
  it("sin ventas no hay capital: las decisiones guardadas no cuentan ni mueven el mes a mes", () => {
    const v = ventasDelAnio(user, Y, base, undefined, { cac: { noVende: true } });
    expect(v).toEqual([]);
    const usosCapital = [{ id: "a", tipo: "invierte", nombre: "BTG", monto: 500e6, renta: 5e6, mes: 2 }];
    expect(usosDelAnio(v, { cac: { noVende: true } }, usosCapital)).toEqual([]);
    expect(aplicarVentas(filas0, v, { cac: { noVende: true } }, usosCapital).some((f) => f.key === "a")).toBe(false);
  });
  it("mes a mes: primero llega la plata y después se usa; el saldo se lleva", () => {
    const usos = usosDelAnio(v2, cfg2, [{ id: "a", tipo: "invierte", nombre: "BTG", monto: 500e6, mes: 1 }, { id: "b", tipo: "aporta", nombre: "Local", monto: 437e6, mes: 6 }]);
    const h = hiloCapital(v2, usos, cfg2);
    expect(h.map((e) => [e.mes, e.tipo, e.saldo])).toEqual([[1, "llega", 700e6], [1, "invierte", 200e6], [6, "llega", 1100e6], [6, "aporta", 663e6]]);
  });
  it("lo que vence entra al capital como «vence», no como venta", () => {
    const u6 = { ...user, inv: [{ id: "cdt", n: "CDT", tp: "CDT", va: 200e6, venceAnio: Y, venceMes: 6 }] };
    const v = ventasDelAnio(u6, Y, construirBase(u6));
    expect(hiloCapital(v, [], {}).map((e) => [e.mes, e.tipo, e.monto])).toEqual([[6, "vence", 200e6]]);
  });
  it("pagar una deuda con el capital en noviembre: la cuota sale hasta octubre", () => {
    const v = ventasDelAnio(user, Y, base);
    const f = aplicarVentas(filas0, v, {}, [{ id: "p", tipo: "deuda", ref: lc, nombre: "Crédito local", monto: 437e6, saldo: 437e6, mes: 11 }]).find((x) => x.key === lc);
    expect(f.meses.slice(0, 10).every((m) => m > 0)).toBe(true);
    expect(f.meses.slice(10)).toEqual([0, 0]);
    expect(f.vendido).toMatchObject({ mes: 11, pagada: true, conCapital: true });
  });
  it("invertir en algo que ya tienes: su renta nueva queda pegada a ese activo, desde su mes y con su dueño", () => {
    const v = ventasDelAnio(user, Y, base);
    const f = aplicarVentas(filas0, v, {}, [{ id: "ap", tipo: "aporta", activoId: "pm", nombre: "Puerto Madero", monto: 437e6, mes: 11, renta: 3.5e6, rentaDesde: 12, cat: "Arriendo", owner: "own_2" }]).find((x) => x.key === "ap");
    expect(f).toMatchObject({ kind: "ing", origen: "venta", activoId: "pm", nombre: "Puerto Madero (más renta)", cat: "Arriendo", cambio: { owner: "own_2" } });
    expect(f.meses).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3.5e6]);
  });
  it("invertir sin renta no crea ingreso", () => {
    const v = ventasDelAnio(user, Y, base);
    expect(aplicarVentas(filas0, v, {}, [{ id: "x", tipo: "invierte", nombre: "Lote", monto: 100e6, mes: 2 }]).some((f) => f.key === "x")).toBe(false);
  });
  it("la renta empieza el mes que dices; si no dices, el mes siguiente; nunca antes de invertir ni después de diciembre", () => {
    expect(mesRenta({ mes: 3 })).toBe(4);
    expect(mesRenta({ mes: 3, rentaDesde: 3 })).toBe(3);
    expect(mesRenta({ mes: 3, rentaDesde: 9 })).toBe(9);
    expect(mesRenta({ mes: 6, rentaDesde: 2 })).toBe(6);
    expect(mesRenta({ mes: 12 })).toBe(12);
  });
  it("los montos se leen con o sin puntos de miles; los porcentajes, con coma o punto", () => {
    expect(aNumero("1.250.000")).toBe(1250000);
    expect(aNumero(1250000)).toBe(1250000);
    expect(aNumero("")).toBe(0);
    expect(pctNum("10,5")).toBe(10.5);
    expect(pctNum("12 %")).toBe(12);
  });
});

describe("El hilo de la plata (Santiago 29-dic: «vendí Cacadas en enero… le invierto 437 MM al local en noviembre»)", () => {
  it("cada uso va en su mes; el saldo se lleva mes a mes y lo que hace empieza ese mes", () => {
    const v = ventasDelAnio(user, Y, base);
    const lc = base.find((b) => b.nombre === "Crédito local").key;
    const cfg = { cac: { usos: [{ id: "a", tipo: "deuda", ref: lc, nombre: "Crédito local", monto: 437e6, saldo: 437e6, mes: 11 }, { id: "b", tipo: "invierte", nombre: "BTG", monto: 200e6, renta: 2e6, mes: 3 }] } };
    const h = hiloCapital(v, usosDelAnio(v, cfg), cfg);
    expect(h.map((e) => [e.mes, e.saldo])).toEqual([[1, 700e6], [3, 500e6], [11, 63e6]]);
    const f = aplicarVentas(filas0, v, cfg);
    const cuota = f.find((x) => x.key === lc).meses;
    expect(cuota.slice(0, 10).every((m) => m > 0)).toBe(true);
    expect(cuota.slice(10).every((m) => m === 0)).toBe(true);
    const btg = f.find((x) => x.key === "b").meses;
    expect(btg.slice(0, 3)).toEqual([0, 0, 0]);
    expect(btg[3]).toBe(2e6);
  });
});

describe("Activo apagado del simulador (Santiago 29-dic: «local comercial… solo se le ve el ingreso, no se ve como activo»)", () => {
  it("se muestra si tiene algo conectado; si no, no", () => {
    const u = { ...user, inv: [{ id: "loc", n: "Local comercial", va: 437e6, sim: false }, { id: "x", n: "Otro apagado", va: 1, sim: false }], ingresos: [{ id: "rl", nombre: "Arriendo local", categoria: "Arriendo", m: 4e6, frecuencia: "mensual", activoId: "loc" }] };
    const a = activosDelAnio(u, Y, construirBase(u));
    expect(a.map((x) => [x.id, x.oculto])).toEqual([["loc", true]]);
    expect(a[0].ligados.map((l) => l.nombre)).toEqual(["Arriendo local"]);
  });
});

describe("Inversión nueva con la plata de una venta (Santiago 29-dic: «vendí Orlando y creé BTG… no queda como ingreso nuevo de 2027»)", () => {
  it("su renta entra al año como ingreso nuevo, desde el mes que dices", () => {
    const v = ventasDelAnio(user, Y, base);
    const f = aplicarVentas(filas0, v, {}, [{ id: "btg", tipo: "invierte", nombre: "BTG", monto: 600e6, renta: 6e6, mes: 3, rentaDesde: 4 }]).find((x) => x.key === "btg");
    expect(f).toMatchObject({ kind: "ing", origen: "venta", nombre: "BTG", cat: "Rendimiento", montoTipico: 6e6 });
    expect(f.meses.slice(0, 3)).toEqual([0, 0, 0]);
    expect(f.meses.slice(3).every((m) => m === 6e6)).toBe(true);
  });
  it("«No» en renta no suma ingreso", () => {
    expect(rentaUso({ rentaModo: "no", renta: "5.000.000" }, 1e9)).toBe(0);
    expect(rentaUso({ rentaModo: "valor", renta: "5.000.000" }, 1e9)).toBe(5e6);
  });
});

describe("«Solo unos meses» con otro valor (29-dic)", () => {
  it("cuenta solo en esos meses y, si lo dices, con el valor que tendrá en ellos", () => {
    const sal = base.find((b) => b.nombre === "Salario").key;
    const sinValor = aplicarCambios(base, [{ id: "c", tipo: "meses", ref: sal, desdeMes: 3, hastaMes: 5 }], Y).find((x) => x.key === sal).meses;
    expect(sinValor).toEqual([0, 0, 40e6, 40e6, 40e6, 0, 0, 0, 0, 0, 0, 0]);
    const conValor = aplicarCambios(base, [{ id: "c", tipo: "meses", ref: sal, desdeMes: 3, hastaMes: 5, monto: 50e6 }], Y).find((x) => x.key === sal).meses;
    expect(conValor).toEqual([0, 0, 50e6, 50e6, 50e6, 0, 0, 0, 0, 0, 0, 0]);
  });
});

describe("Lo que parece de un activo y no está conectado (revisión 29-dic: «la venta solo apaga lo que está conectado»)", () => {
  const u = {
    trm: 4200,
    inv: [{ id: "or", n: "Apartamento en Orlando", tp: "Real Estate", va: 1600e6 }, { id: "mia", n: "Apartamento en Miami", tp: "Real Estate", va: 850e6 }, { id: "car", n: "Carro", tp: "Vehículo", va: 200e6 }],
    deudas: [{ id: "ho", n: "Hipoteca apartamento Orlando", mt: 1100e6, pg: 12.8e6 }, { id: "cc", n: "Crédito carro", mt: 96e6, pg: 4.5e6 }, { id: "tc", n: "Tarjeta de crédito", mt: 5e6, pg: 1e6 }],
    ingresos: [{ id: "ao", nombre: "Arriendo apartamento Orlando", categoria: "Arriendo", m: 29.4e6, frecuencia: "mensual" }, { id: "sal", nombre: "Salario", categoria: "Salario", m: 40e6, frecuencia: "mensual" }],
    gastos: { Hogar: [{ id: "mer", c: "Mercado", m: 3e6, frecuencia: "mensual" }], "Inmueble arrendado": [{ id: "hoa", c: "HOA apartamento Orlando", m: 3.2e6, frecuencia: "mensual", activoId: "or" }] },
  };
  const b = construirBase(u);
  const sug = () => parecenDeActivo(u, b, activosDelAnio(u, Y, b));

  it("sugiere por el nombre: la hipoteca y el arriendo de Orlando son de Orlando; el crédito del carro, del carro", () => {
    const s = sug();
    expect(s.or.map((x) => [x.kind, x.nombre]).sort()).toEqual([["deu", "Hipoteca apartamento Orlando"], ["ing", "Arriendo apartamento Orlando"]]);
    expect(s.car.map((x) => x.nombre)).toEqual(["Crédito carro"]);
    expect(s.mia).toBeUndefined();
  });
  it("no sugiere lo de todos los días ni lo que ya está conectado", () => {
    const todos = Object.values(sug()).flat().map((x) => x.nombre);
    ["Salario", "Mercado", "Tarjeta de crédito", "HOA apartamento Orlando"].forEach((n) => expect(todos).not.toContain(n));
  });
  it("cada sugerencia trae el dato original, para poder guardar la conexión", () => {
    const s = sug();
    expect(s.or.find((x) => x.kind === "deu").ref).toBe(u.deudas[0]);
    expect(s.or.find((x) => x.kind === "ing").ref).toBe(u.ingresos[0]);
    expect(s.or.find((x) => x.kind === "deu").montoTipico).toBe(12.8e6);
  });
  it("lo que dijiste que no es de ningún activo no se vuelve a preguntar", () => {
    const u2 = { ...u, deudas: [{ ...u.deudas[0], sinActivo: true }, u.deudas[1], u.deudas[2]] };
    const b2 = construirBase(u2);
    const s = parecenDeActivo(u2, b2, activosDelAnio(u2, Y, b2));
    expect(s.or.map((x) => x.nombre)).toEqual(["Arriendo apartamento Orlando"]);
  });
  it("conectado, la venta ya lo apaga: la hipoteca se paga y el arriendo deja de entrar ese mes", () => {
    const u3 = { ...u, inv: [{ ...u.inv[0], ventaAnio: Y, ventaMes: 3 }, u.inv[1], u.inv[2]], deudas: [{ ...u.deudas[0], la: "or" }, u.deudas[1], u.deudas[2]], ingresos: [{ ...u.ingresos[0], activoId: "or" }, u.ingresos[1]] };
    const b3 = construirBase(u3), v = ventasDelAnio(u3, Y, b3);
    expect(v[0]).toMatchObject({ id: "or", pagoDeudas: 1100e6, disponible: 500e6 });
    const f = aplicarVentas(aplicarCambios(b3, [], Y), v, {});
    expect(f.find((x) => x.nombre === "Arriendo apartamento Orlando").meses).toEqual([29.4e6, 29.4e6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(f.find((x) => x.nombre === "Hipoteca apartamento Orlando").meses.slice(2).every((m) => m === 0)).toBe(true);
    expect(parecenDeActivo(u3, b3, activosDelAnio(u3, Y, b3)).or).toBeUndefined();
  });
});

describe("El efectivo y las cuentas se marcan aparte (no se venden: se usan)", () => {
  it("activosDelAnio dice cuáles son liquidez, y el capital mes a mes lo lleva", () => {
    const u = { ...user, inv: [{ id: "efe", n: "Efectivo por invertir", tp: "Efectivo", va: 300e6 }, { id: "cta", n: "Cuenta de ahorros", tp: "Cuenta de ahorros", va: 40e6 }, { id: "pm", n: "Puerto Madero", tp: "Real Estate", va: 1e9 }] };
    const b = construirBase(u), cfg = { efe: { vende: true, mes: 4, precio: 200e6 } };
    const a = activosDelAnio(u, Y, b, undefined, cfg);
    expect(a.map((x) => [x.id, x.liquidez])).toEqual([["efe", true], ["cta", true], ["pm", false]]);
    const v = a.filter((x) => x.estado !== "sigue");
    expect(v[0]).toMatchObject({ id: "efe", disponible: 200e6, impuestoGO: null });
    expect(hiloCapital(v, [], cfg)[0]).toMatchObject({ tipo: "llega", liquidez: true, monto: 200e6 });
  });
});

// ═══ 29-dic-2026 · Revisión independiente del código antes de publicar: la lógica que no cuadraba ═══
describe("«No venderlo» deshace la venta venga de donde venga", () => {
  // Cacadas se vende este año según Patrimonio (enero, $800.000.000).
  it("el activo dice si Patrimonio ya lo vende este año, aunque el escenario le haya cambiado el mes o el precio", () => {
    const [cac, pm] = activosDelAnio(user, Y, base, undefined, { cac: { vende: true, mes: 9, precio: 700e6 } });
    expect(cac).toMatchObject({ estado: "vende", origen: "escenario", enPatrimonio: true, mes: 9, precio: 700e6 });
    expect(pm).toMatchObject({ estado: "sigue", enPatrimonio: false });
  });
  it("después de «Cambiar la venta», «No venderlo» lo deja sin vender (antes volvía la venta de Patrimonio)", () => {
    const cambiada = { cac: { vende: true, mes: 9, precio: 700e6 } };
    // Lo que guardaba antes: { vende: false } → la venta de Patrimonio volvía, en enero y a $800.000.000.
    expect(activosDelAnio(user, Y, base, undefined, { cac: { ...cambiada.cac, vende: false } })[0]).toMatchObject({ estado: "vende", mes: 1, precio: 800e6 });
    // Lo que guarda ahora para un activo que Patrimonio vende este año.
    const a = activosDelAnio(user, Y, base, undefined, { cac: { ...cambiada.cac, vende: false, noVende: true } })[0];
    expect(a).toMatchObject({ estado: "sigue", enPatrimonio: true });
    expect(ventasDelAnio(user, Y, base, undefined, { cac: { ...cambiada.cac, vende: false, noVende: true } })).toHaveLength(0);
  });
  it("una venta que solo existe en el escenario se quita y ya: no queda marcada como «lo conservas»", () => {
    const a = activosDelAnio(user, Y, base, undefined, { pm: { vende: false, mes: 3, precio: 900e6 } })[1];
    expect(a).toMatchObject({ id: "pm", estado: "sigue", enPatrimonio: false, origen: null });
  });
});

describe("Lo que vence sigue siendo un vencimiento aunque el escenario le cambie el mes", () => {
  const u = { ...user, inv: [{ id: "cdt", n: "CDT", tp: "CDT", va: 100e6, vc: 90e6, venceAnio: Y, venceMes: 6 }] };
  const b = construirBase(u);
  it("sin tocar: vence en junio y no se le estima ganancia ocasional", () => {
    expect(activosDelAnio(u, Y, b)[0]).toMatchObject({ estado: "vence", mes: 6, enPatrimonio: true, ganancia: null, impuestoGO: null });
  });
  it("con otro mes en el escenario: sigue venciendo (no pasa a «venta» con impuesto)", () => {
    expect(activosDelAnio(u, Y, b, undefined, { cdt: { vende: true, mes: 3, precio: 100e6 } })[0]).toMatchObject({ estado: "vence", mes: 3, origen: "escenario", ganancia: null, impuestoGO: null });
  });
  it("«Renovarlo» lo deja sin vencer", () => {
    expect(activosDelAnio(u, Y, b, undefined, { cdt: { vende: false, noVende: true } })[0].estado).toBe("sigue");
  });
});

describe("Usar una parte del efectivo no apaga lo que tiene conectado", () => {
  const u = { trm: 4200, inv: [{ id: "cta", n: "Cuenta de ahorros", tp: "Cuenta de ahorros", va: 100e6 }], deudas: [],
    ingresos: [{ id: "int", nombre: "Intereses de la cuenta", categoria: "Rendimiento", m: 1e6, frecuencia: "mensual", activoId: "cta" }], gastos: {} };
  const b = construirBase(u), f0 = aplicarCambios(b, [], Y);
  const interes = (cfg) => aplicarVentas(f0, ventasDelAnio(u, Y, b, undefined, cfg), cfg).find((x) => x.nombre === "Intereses de la cuenta");
  it("usas 20 de 100 en marzo: los intereses siguen todo el año", () => {
    const cfg = { cta: { vende: true, mes: 3, precio: 20e6 } };
    expect(ventasDelAnio(u, Y, b, undefined, cfg)[0]).toMatchObject({ liquidez: true, apagaLoConectado: false, disponible: 20e6 });
    expect(interes(cfg).meses.every((m) => m === 1e6)).toBe(true);
    expect(interes(cfg).vendido).toBeUndefined();
  });
  it("lo usas todo en marzo: desde marzo dejan de contar", () => {
    const cfg = { cta: { vende: true, mes: 3, precio: 100e6 } };
    expect(ventasDelAnio(u, Y, b, undefined, cfg)[0].apagaLoConectado).toBe(true);
    expect(interes(cfg).meses).toEqual([1e6, 1e6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
  it("no se puede usar más de lo que hay", () => {
    expect(ventasDelAnio(u, Y, b, undefined, { cta: { vende: true, mes: 3, precio: 250e6 } })[0]).toMatchObject({ precio: 100e6, disponible: 100e6 });
  });
  it("un activo que no es efectivo sí apaga lo suyo al venderse, al precio que sea", () => {
    expect(ventasDelAnio(user, Y, base, undefined, { cac: { vende: true, mes: 2, precio: 1 } })[0].apagaLoConectado).toBe(true);
  });
});

describe("El capital no se cuenta dos veces entre las ventas y lo que decides", () => {
  // Lote (300) sin nada; Casa (500) con su hipoteca de 100.
  const u = { trm: 4200, inv: [{ id: "lote", n: "Lote", va: 300e6 }, { id: "casa", n: "Casa", va: 500e6 }],
    deudas: [{ id: "h", n: "Hipoteca casa", mt: 100e6, pg: 2e6, la: "casa" }], ingresos: [{ id: "r", nombre: "Renta casa", categoria: "Arriendo", m: 4e6, frecuencia: "mensual", activoId: "casa" }], gastos: {} };
  const b = construirBase(u), f0 = aplicarCambios(b, [], Y), hipo = b.find((x) => x.nombre === "Hipoteca casa").key;
  const corre = (cfg, usosCapital) => {
    const ventas = ventasDelAnio(u, Y, b, undefined, cfg, usosCapital), usos = usosDelAnio(ventas, cfg, usosCapital);
    return { ventas, usos, cap: resumenCapital(ventas, usos, cfg), filas: aplicarVentas(f0, ventas, cfg, usosCapital) };
  };
  it("pagar la hipoteca en el mismo mes en que la venta de la casa ya la paga no cuenta: quedan 700, no 600", () => {
    const r = corre({ lote: { vende: true, mes: 1 }, casa: { vende: true, mes: 1 } }, [{ id: "p", tipo: "deuda", ref: hipo, nombre: "Hipoteca casa", monto: 100e6, saldo: 100e6, mes: 1 }]);
    expect(r.usos).toHaveLength(0);
    expect(r.cap).toEqual({ disponible: 700e6, usado: 0, porUsar: 700e6 });
  });
  it("si la pagas ANTES de vender la casa, cuenta tu pago y la venta ya no la descuenta: la cuota se acaba cuando la pagas", () => {
    const r = corre({ lote: { vende: true, mes: 1 }, casa: { vende: true, mes: 11 } }, [{ id: "p", tipo: "deuda", ref: hipo, nombre: "Hipoteca casa", monto: 100e6, saldo: 100e6, mes: 3 }]);
    const casa = r.ventas.find((v) => v.id === "casa");
    expect(casa.deudas[0]).toMatchObject({ pagadaAntes: true, pagada: false, saldo: 0 });
    expect(casa).toMatchObject({ pagoDeudas: 0, disponible: 500e6 });
    expect(r.usos).toHaveLength(1);
    expect(r.cap).toEqual({ disponible: 800e6, usado: 100e6, porUsar: 700e6 });
    const fila = r.filas.find((x) => x.nombre === "Hipoteca casa");
    expect(fila.meses).toEqual([2e6, 2e6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(fila.vendido).toMatchObject({ conCapital: true, mes: 3 });
  });
  it("un abono antes de la venta: la venta paga solo lo que falta", () => {
    const r = corre({ lote: { vende: true, mes: 1 }, casa: { vende: true, mes: 11 } }, [{ id: "p", tipo: "deuda", ref: hipo, nombre: "Hipoteca casa", monto: 60e6, saldo: 100e6, mes: 3 }]);
    const casa = r.ventas.find((v) => v.id === "casa");
    expect(casa.deudas[0]).toMatchObject({ pagadaAntes: false, pagada: true, saldo: 40e6, saldoHoy: 100e6 });
    expect(casa).toMatchObject({ pagoDeudas: 40e6, disponible: 460e6 });
    expect(r.cap.porUsar).toBe(300e6 + 460e6 - 60e6); // lo mismo de siempre: 700
    expect(r.filas.find((x) => x.nombre === "Hipoteca casa").meses).toEqual([2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 0, 0]);
  });
  it("invertir en la casa y después venderla: la renta extra llega hasta el mes anterior a la venta", () => {
    const r = corre({ lote: { vende: true, mes: 1 }, casa: { vende: true, mes: 9 } }, [{ id: "ap", tipo: "aporta", activoId: "casa", nombre: "Casa", monto: 50e6, mes: 2, renta: 1e6 }]);
    expect(r.usos).toHaveLength(1);
    expect(r.filas.find((x) => x.key === "ap").meses).toEqual([0, 0, 1e6, 1e6, 1e6, 1e6, 1e6, 1e6, 0, 0, 0, 0]);
    expect(r.cap.usado).toBe(50e6);
  });
  it("invertir en la casa el mes en que la vendes (o después) no cuenta: ya no la tienes", () => {
    const r = corre({ lote: { vende: true, mes: 1 }, casa: { vende: true, mes: 4 } }, [{ id: "ap", tipo: "aporta", activoId: "casa", nombre: "Casa", monto: 50e6, mes: 6, renta: 1e6 }]);
    expect(r.usos).toHaveLength(0);
    expect(r.filas.some((x) => x.key === "ap")).toBe(false);
    expect(r.cap).toEqual({ disponible: 700e6, usado: 0, porUsar: 700e6 });
  });
  it("si dejas de vender la casa, lo que habías decidido vuelve a contar", () => {
    const r = corre({ lote: { vende: true, mes: 1 } }, [{ id: "p", tipo: "deuda", ref: hipo, nombre: "Hipoteca casa", monto: 100e6, saldo: 100e6, mes: 1 }]);
    expect(r.usos).toHaveLength(1);
    expect(r.cap.porUsar).toBe(200e6);
  });
});

describe("Varios abonos a la misma deuda se suman", () => {
  const ref = base.find((x) => x.nombre === "Crédito local").key;
  const v = ventasDelAnio(user, Y, base);
  const abonos = [{ id: "a", tipo: "deuda", ref, nombre: "Crédito local", monto: 300e6, saldo: 437e6, mes: 2 }, { id: "b", tipo: "deuda", ref, nombre: "Crédito local", monto: 137e6, saldo: 437e6, mes: 7 }];
  it("el primero no la paga; el que completa el saldo, sí", () => {
    const u = usosDelAnio(v, {}, abonos);
    expect(u.map((x) => [x.id, x.completa, x.abonadoAntes])).toEqual([["a", false, 0], ["b", true, 300e6]]);
    expect(u.map(pagaCompleta)).toEqual([false, true]);
  });
  it("la cuota se acaba el mes del abono que completa, no antes", () => {
    const f = aplicarVentas(filas0, v, {}, abonos).find((x) => x.nombre === "Crédito local");
    expect(f.meses).toEqual([9e6, 9e6, 9e6, 9e6, 9e6, 9e6, 0, 0, 0, 0, 0, 0]);
    expect(f.vendido).toMatchObject({ conCapital: true, mes: 7 });
  });
  it("dos abonos que no alcanzan: la cuota sigue todo el año", () => {
    const f = aplicarVentas(filas0, v, {}, [abonos[0], { ...abonos[1], monto: 100e6 }]).find((x) => x.nombre === "Crédito local");
    expect(f.meses.every((m) => m === 9e6)).toBe(true);
  });
  it("lo que le falta a una deuda descuenta los abonos (sin contar el que se está cambiando)", () => {
    const u = usosDelAnio(v, {}, [abonos[0]]);
    expect(pendienteDeDeuda(437e6, u, ref)).toBe(137e6);
    expect(pendienteDeDeuda(437e6, u, ref, "a")).toBe(437e6);
    expect(pendienteDeDeuda(437e6, [], ref)).toBe(437e6);
    expect(pendienteDeDeuda(100e6, [{ tipo: "deuda", ref, monto: 500e6 }], ref)).toBe(0);
  });
  it("el saldo es el de hoy en tus datos, no el del día en que guardaste la decisión", () => {
    // Guardaste «pago $437.000.000» cuando debías eso. Hoy debes $500.000.000: ya no la pagas completa.
    const [u] = usosDelAnio(v, {}, [{ id: "a", tipo: "deuda", ref, monto: 437e6, saldo: 437e6, mes: 2 }], { [ref]: 500e6 });
    expect(u).toMatchObject({ saldo: 500e6, completa: false });
    expect(aplicarVentas(filas0, v, {}, [{ id: "a", tipo: "deuda", ref, monto: 437e6, saldo: 437e6, mes: 2 }], { [ref]: 500e6 }).find((x) => x.nombre === "Crédito local").meses.every((m) => m === 9e6)).toBe(true);
    // Hoy debes menos ($400.000.000): con lo decidido queda pagada.
    expect(usosDelAnio(v, {}, [{ id: "a", tipo: "deuda", ref, monto: 437e6, saldo: 437e6, mes: 2 }], { [ref]: 400e6 })[0].completa).toBe(true);
  });
  it("una decisión guardada sin saldo se toma como pago completo, como antes", () => {
    expect(usosDelAnio(v, {}, [{ id: "a", tipo: "deuda", ref, monto: 5, mes: 2 }])[0].completa).toBe(true);
    expect(pagaCompleta({ monto: 5 })).toBe(true);
    expect(pagaCompleta({ monto: 5, saldo: 100 })).toBe(false);
  });
});

describe("La cuenta de una venta (la misma para el motor y para el formulario)", () => {
  const deudas = [{ key: "d1", nombre: "Hipoteca", saldoHoy: 100 }, { key: "d2", nombre: "Remodelación", saldoHoy: 50 }];
  it("paga en orden las deudas que alcanza a pagar completas", () => {
    expect(cuentaDeVenta(deudas, 500, 3)).toMatchObject({ pagoDeudas: 150, disponible: 350 });
    const corta = cuentaDeVenta(deudas, 120, 3);
    expect(corta.deudas.map((d) => d.pagada)).toEqual([true, false]);
    expect(corta).toMatchObject({ pagoDeudas: 100, disponible: 20 });
  });
  it("lo abonado con el capital antes del mes de la venta ya no lo paga la venta; lo del mismo mes o después, sí", () => {
    const antes = cuentaDeVenta(deudas, 500, 6, [{ tipo: "deuda", ref: "d1", mes: 2, monto: 100 }, { tipo: "deuda", ref: "d2", mes: 6, monto: 50 }, { tipo: "invierte", ref: "d2", mes: 1, monto: 50 }]);
    expect(antes.deudas.map((d) => [d.pagadaAntes, d.pagada, d.saldo])).toEqual([[true, false, 0], [false, true, 50]]);
    expect(antes).toMatchObject({ pagoDeudas: 50, disponible: 450 });
  });
  it("sin deudas, todo el precio es capital", () => {
    expect(cuentaDeVenta([], 800, 1)).toEqual({ deudas: [], pagoDeudas: 0, disponible: 800 });
  });
});
