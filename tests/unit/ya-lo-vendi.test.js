// 1-ene-2027 (Santiago: «se vende [un activo] en enero, por tanto queda [esa plata] disponible en cash… ¿cómo maneja uno eso
// en el año presente?»). «Ya lo vendí»: con un solo toque el activo sale de Patrimonio, su renta y sus gastos se cierran, su
// deuda queda pagada y lo que queda entra a «Capital disponible». Y se puede deshacer. Datos inventados.
import { describe, it, expect, vi } from "vitest";
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-07-10T12:00:00")); });
import { resumenVenta, confirmarVenta, deshacerVenta, sePuedeDeshacer, capitalDisponibleDe, capitalDisponibleTotal, yaPasoDelAnio, finPorVenta } from "../../src/lib/yaLoVendi.js";
import { montoDelMes, totalAnualItem } from "../../src/lib/flowHelpers.js";

const hoy = new Date("2027-07-10T12:00:00");
const cuenta = () => ({
  trm: 4000,
  inv: [
    { id: "fin", n: "Finca de prueba", tp: "Real Estate", va: 1_000_000_000, vc: 600_000_000, moneda: "COP", owner: "own_1" },
    { id: "apt", n: "Apartamento de prueba", tp: "Real Estate", va: 500_000_000, vc: 300_000_000, moneda: "COP", owner: "own_1" },
  ],
  ingresos: [
    { id: "sal", nombre: "Salario", mensual: 10_000_000, frecuencia: "mensual" },
    { id: "ren", nombre: "Arriendo finca", mensual: 4_000_000, frecuencia: "mensual", activoId: "fin" },
    { id: "ya", nombre: "Pastaje", mensual: 500_000, frecuencia: "mensual", activoId: "fin", finAnio: 2027, finMes: 2 },
  ],
  gas: {
    Hogar: [{ id: "mer", c: "Mercado", m: 3_000_000, frecuencia: "mensual" }],
    "Inmueble arrendado": [
      { id: "pre", c: "Predial finca", m: 6_000_000, frecuencia: "anual", mesPago: 10, activoId: "fin" },
      { id: "may", c: "Mayordomo", m: 2_000_000, frecuencia: "mensual", activoId: "fin" },
    ],
  },
  deu: [
    { id: "hip", n: "Hipoteca finca", tp: "mortgage", mt: 200_000_000, pg: 3_000_000, ts: 12, la: "fin" },
    { id: "car", n: "Crédito carro", tp: "loan", mt: 40_000_000, pg: 1_500_000, ts: 15 },
  ],
});
const meses = (item, año = 2027) => Array.from({ length: 12 }, (_, k) => montoDelMes(item, año, k + 1));

describe("la cuenta de la venta, antes de confirmar", () => {
  it("dice lo que se cierra, lo que se paga y lo que queda", () => {
    const r = resumenVenta(cuenta(), { activoId: "fin", mes: 6, precio: 1_100_000_000 });
    expect(r.nombre).toBe("Finca de prueba");
    expect(r.ingresos.map((x) => x.nombre)).toEqual(["Arriendo finca", "Pastaje"]);
    expect(r.gastos.map((x) => x.nombre)).toEqual(["Predial finca", "Mayordomo"]);
    expect(r.deudas.map((d) => [d.nombre, d.saldo, d.pagada])).toEqual([["Hipoteca finca", 200_000_000, true]]);
    expect(r.pagoDeudas).toBe(200_000_000);
    expect(r.disponible).toBe(900_000_000);
  });
  it("sin precio usa el estimado de Patrimonio y, si no hay, lo que vale hoy", () => {
    expect(resumenVenta(cuenta(), { activoId: "fin", mes: 6 }).precio).toBe(1_000_000_000);
    const u = cuenta(); u.inv[0].ventaPrecio = 1_250_000_000;
    expect(resumenVenta(u, { activoId: "fin", mes: 6 }).precio).toBe(1_250_000_000);
    expect(resumenVenta(cuenta(), { activoId: "no-existe", mes: 6 })).toBeNull();
  });
  it("un activo y una deuda en dólares se llevan a pesos con la TRM", () => {
    const u = cuenta();
    u.inv[0] = { ...u.inv[0], va: 250_000, moneda: "USD" };
    u.deu[0] = { ...u.deu[0], mt: 50_000, moneda: "USD" };
    const r = resumenVenta(u, { activoId: "fin", mes: 3 });
    expect(r.precio).toBe(1_000_000_000);
    expect(r.pagoDeudas).toBe(200_000_000);
    expect(r.disponible).toBe(800_000_000);
  });
});

describe("«Ya lo vendí»: todo pasa junto", () => {
  const u = cuenta();
  const { cambios, hecho } = confirmarVenta(u, { activoId: "fin", año: 2027, mes: 6, precio: 1_100_000_000, hoy });
  it("el activo sale de Patrimonio y lo que queda entra a «Capital disponible»", () => {
    expect(cambios.inv.map((a) => a.id)).not.toContain("fin");
    const cap = capitalDisponibleDe(cambios, "own_1");
    expect(cap).toMatchObject({ n: "Capital disponible", tp: "Cash", va: 900_000_000, vc: 900_000_000, moneda: "COP", owner: "own_1", capitalDisponible: true, fiscalCode: "INV_EFECTIVO" });
    expect(capitalDisponibleTotal(cambios)).toBe(900_000_000);
    // el patrimonio no cambia por vender: lo que valía el activo menos su deuda ahora es efectivo (más la ganancia frente a lo que valía)
    expect(cambios.inv.find((a) => a.id === "apt")).toEqual(u.inv[1]);
  });
  it("su renta y sus gastos dejan de contar desde el mes de la venta, con cualquier frecuencia", () => {
    const renta = cambios.ingresos.find((x) => x.id === "ren");
    expect(renta).toMatchObject({ finAnio: 2027, finMes: 5, vendidoCon: { activo: "Finca de prueba", año: 2027, mes: 6 } });
    expect(meses(renta)).toEqual([4e6, 4e6, 4e6, 4e6, 4e6, 0, 0, 0, 0, 0, 0, 0]);
    expect(totalAnualItem(renta)).toBe(20e6);
    expect(meses(renta, 2028)).toEqual(new Array(12).fill(0));
    const predial = cambios.gas["Inmueble arrendado"].find((g) => g.id === "pre");
    expect(meses(predial)).toEqual(new Array(12).fill(0));            // su pago de octubre ya no sale
    const mayordomo = cambios.gas["Inmueble arrendado"].find((g) => g.id === "may");
    expect(meses(mayordomo).slice(3, 7)).toEqual([2e6, 2e6, 0, 0]);
  });
  it("lo que ya terminaba antes no se toca", () => {
    expect(cambios.ingresos.find((x) => x.id === "ya")).toEqual(u.ingresos[2]);
  });
  it("lo que no es de ese activo queda igual", () => {
    expect(cambios.ingresos.find((x) => x.id === "sal")).toEqual(u.ingresos[0]);
    expect(cambios.gas.Hogar).toEqual(u.gas.Hogar);
    expect(cambios.deu.find((d) => d.id === "car")).toEqual(u.deu[1]);
  });
  it("su deuda queda pagada con la venta: sin saldo y con la última cuota el mes anterior", () => {
    const hip = cambios.deu.find((d) => d.id === "hip");
    expect(hip).toMatchObject({ pagada: true, mt: 0, saldoAlPagar: 200_000_000, pagadaMes: 5, pagadaAnio: 2027, hastaMes: 5, hastaAnio: 2027, pagadaCon: { activo: "Finca de prueba", año: 2027, mes: 6 } });
  });
  it("queda anotado en «Ya pasó»", () => {
    expect(hecho).toMatchObject({ tipo: "venta", año: 2027, mes: 6, nombre: "Finca de prueba", precio: 1_100_000_000, pagoDeudas: 200_000_000, disponible: 900_000_000, cerrados: { ingresos: 1, gastos: 2 }, capitalCreado: true });
    expect(hecho.deudasPagadas).toEqual([{ nombre: "Hipoteca finca", saldo: 200_000_000 }]);
    expect(yaPasoDelAnio(cambios, 2027).map((h) => h.id)).toEqual([hecho.id]);
    expect(yaPasoDelAnio(cambios, 2026)).toEqual([]);
  });
  it("no cambia los datos que recibió", () => {
    expect(u).toEqual(cuenta());
  });
});

describe("casos de la venta", () => {
  it("vendido en enero: su renta y sus gastos no cuentan en todo el año", () => {
    expect(finPorVenta(2027, 1)).toEqual({ finAnio: 2026, finMes: 12 });
    const { cambios } = confirmarVenta(cuenta(), { activoId: "fin", año: 2027, mes: 1, precio: 1_000_000_000, hoy });
    const renta = cambios.ingresos.find((x) => x.id === "ren");
    expect(meses(renta)).toEqual(new Array(12).fill(0));
    expect(totalAnualItem(renta)).toBe(0);
    expect(cambios.deu.find((d) => d.id === "hip")).toMatchObject({ pagada: true, pagadaMes: 12, pagadaAnio: 2026, hastaAnio: 2026 });
  });
  it("si la venta no alcanza para la deuda, la deuda sigue y se suelta del activo; la plata de la venta queda completa", () => {
    const { cambios, hecho } = confirmarVenta(cuenta(), { activoId: "fin", año: 2027, mes: 6, precio: 150_000_000, hoy });
    const hip = cambios.deu.find((d) => d.id === "hip");
    expect(hip).toMatchObject({ mt: 200_000_000, la: "", sinActivo: true });
    expect(hip.pagada).toBeUndefined();
    expect(hecho.disponible).toBe(150_000_000);
    expect(hecho.deudasQueSiguen).toEqual([{ nombre: "Hipoteca finca", saldo: 200_000_000 }]);
  });
  it("una segunda venta suma al mismo «Capital disponible»; otro titular tiene el suyo", () => {
    const uno = confirmarVenta(cuenta(), { activoId: "fin", año: 2027, mes: 6, precio: 1_100_000_000, hoy }).cambios;
    const dos = confirmarVenta({ ...cuenta(), ...uno }, { activoId: "apt", año: 2027, mes: 7, precio: 500_000_000, hoy: new Date(hoy.getTime() + 5000) });
    expect(dos.cambios.inv.filter((a) => a.capitalDisponible).length).toBe(1);
    expect(capitalDisponibleDe(dos.cambios, "own_1").va).toBe(1_400_000_000);
    expect(dos.hecho.capitalCreado).toBe(false);
    const otro = cuenta(); otro.inv[1].owner = "own_2";
    const tres = confirmarVenta({ ...otro, ...confirmarVenta(otro, { activoId: "fin", año: 2027, mes: 6, precio: 1_100_000_000, hoy }).cambios }, { activoId: "apt", año: 2027, mes: 7, precio: 500_000_000, hoy: new Date(hoy.getTime() + 5000) });
    expect(tres.cambios.inv.filter((a) => a.capitalDisponible).map((a) => [a.owner, a.va])).toEqual([["own_1", 900_000_000], ["own_2", 500_000_000]]);
  });
  it("vendido por menos de lo que se debe y sin nada que quede: no crea capital", () => {
    const u = cuenta(); u.deu[0].mt = 1_000_000_000;
    const { cambios, hecho } = confirmarVenta(u, { activoId: "fin", año: 2027, mes: 6, precio: 1_000_000_000, hoy });
    expect(cambios.inv.some((a) => a.capitalDisponible)).toBe(false);
    expect(hecho.disponible).toBe(0);
    expect(hecho.capitalId).toBeNull();
  });
});

describe("deshacer la venta", () => {
  it("deja todo exactamente como estaba", () => {
    const u = cuenta();
    const { cambios, hecho } = confirmarVenta(u, { activoId: "fin", año: 2027, mes: 6, precio: 1_100_000_000, hoy });
    const vuelta = deshacerVenta({ ...u, ...cambios }, hecho.id).cambios;
    expect(vuelta.inv).toEqual(u.inv);
    expect(vuelta.ingresos).toEqual(u.ingresos);
    expect(vuelta.gas).toEqual(u.gas);
    expect(vuelta.deu).toEqual(u.deu);
    expect(vuelta.yaPaso).toEqual([]);
  });
  it("conserva lo que la persona cambió después de vender", () => {
    const u = cuenta();
    const { cambios, hecho } = confirmarVenta(u, { activoId: "fin", año: 2027, mes: 6, precio: 1_100_000_000, hoy });
    const despues = { ...u, ...cambios, ingresos: cambios.ingresos.map((x) => (x.id === "sal" ? { ...x, mensual: 12_000_000 } : x)) };
    const vuelta = deshacerVenta(despues, hecho.id).cambios;
    expect(vuelta.ingresos.find((x) => x.id === "sal").mensual).toBe(12_000_000);
    expect(vuelta.ingresos.find((x) => x.id === "ren")).toEqual(u.ingresos[1]);
  });
  it("con una segunda venta en el mismo capital, solo sale la plata de la que se deshace", () => {
    const u = cuenta();
    const a = confirmarVenta(u, { activoId: "fin", año: 2027, mes: 6, precio: 1_100_000_000, hoy });
    const b = confirmarVenta({ ...u, ...a.cambios }, { activoId: "apt", año: 2027, mes: 7, precio: 500_000_000, hoy: new Date(hoy.getTime() + 5000) });
    const vuelta = deshacerVenta({ ...u, ...b.cambios }, a.hecho.id).cambios;
    expect(capitalDisponibleDe(vuelta, "own_1").va).toBe(500_000_000);
    expect(vuelta.inv.map((x) => x.id)).toContain("fin");
    expect(vuelta.yaPaso.map((h) => h.id)).toEqual([b.hecho.id]);
  });
  it("no se puede si ya se usó parte de esa plata", () => {
    const u = cuenta();
    const { cambios, hecho } = confirmarVenta(u, { activoId: "fin", año: 2027, mes: 6, precio: 1_100_000_000, hoy });
    const usado = { ...u, ...cambios, inv: cambios.inv.map((x) => (x.capitalDisponible ? { ...x, va: 400_000_000 } : x)) };
    expect(sePuedeDeshacer(usado, hecho)).toEqual({ ok: false, motivo: "Ya usaste parte de esa plata. Para deshacer la venta, primero deshaz lo que hiciste con ella." });
    expect(deshacerVenta(usado, hecho.id)).toBeNull();
    expect(sePuedeDeshacer({ ...u, ...cambios }, hecho)).toEqual({ ok: true });
  });
});
