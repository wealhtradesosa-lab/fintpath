// 30-dic-2026 (Santiago, con captura de Deudas: «¿por qué me carga que la Ford debe 81 MM si ya se pagó esa deuda?… vea que
// sí está pagada en dic… es un bug»). «Crédito de Consumo Sufi» tenía la marca «✓ Pagada · diciembre» y conservaba escrito su
// saldo viejo ($81.647.916): Año entrante la contaba viva y la descontaba de la venta de la Ford Ranger.
// Regla (src/lib/deudaPagada.js): una deuda marcada como pagada no debe nada y no vuelve a contar después del año del pago.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { anioEnQueSePago, estaPagada, pagadaAntesDe, marcarPagada, cerrarDeudasPagadas } from "../../src/lib/deudaPagada.js";
import { registrarAbono, eliminarAbono } from "../../src/lib/abonosDeuda.js";
import { cuotaDeudaDelMes } from "../../src/lib/flujoMes.js";
import { montoDelMes } from "../../src/lib/flowHelpers.js";
import { construirBase } from "../../src/components/SimuladorFuturo.jsx";
import { activosDelAnio } from "../../src/lib/ventaEnAnio.js";

// Tal como estaba en sus datos: pagada en diciembre de 2026, con el saldo viejo todavía escrito y sin año en la marca.
const sufi = { id: "sufi", n: "Crédito de Consumo Sufi", tp: "vehiculo", mt: 81_647_916, pg: 4_410_128, ts: 23, la: "ford", owner: "own_1", pagada: true, pagadaMes: 12, pagadaEl: "2026-12-10", hastaMes: 12 };
// Otra pagada antes, bien guardada (saldo en 0), pero sin año: «carro mani», pagada en noviembre.
const mani = { id: "mani", n: "carro mani", tp: "vehiculo", mt: 0, pg: 3_000_000, ts: 18, pagada: true, pagadaMes: 11, pagadaEl: "2026-11-12", hastaMes: 11 };
const viva = { id: "hip", n: "Hipoteca", tp: "mortgage", mt: 300e6, pg: 5e6, ts: 12 };
const cuotas = (d, año) => Array.from({ length: 12 }, (_, i) => cuotaDeudaDelMes(d, d.pg, año, i + 1, 4200));

describe("en qué año se pagó una deuda", () => {
  it("sale del año guardado al marcarla; si no, del abono que la dejó en cero; si no, de la fecha en que se marcó", () => {
    expect(anioEnQueSePago({ pagada: true, pagadaAnio: 2025, pagadaEl: "2026-01-03" })).toBe(2025);
    expect(anioEnQueSePago({ pagada: true, pagadaMes: 12, pagadaEl: "2027-01-05", abonos: [{ año: 2026, mes: 12, monto: 10e6, saldoDespues: 0 }] })).toBe(2026);
    expect(anioEnQueSePago(sufi)).toBe(2026);
  });
  it("un abono que no la dejó en cero (o sin ese dato) no dice el año", () => {
    expect(anioEnQueSePago({ pagada: true, pagadaMes: 12, pagadaEl: "2026-12-10", abonos: [{ año: 2025, mes: 12, monto: 5e6, saldoDespues: 40e6 }, { año: 2024, mes: 12, monto: 5e6 }] })).toBe(2026);
  });
  it("sin marca de pagada, o sin fecha, no hay año", () => {
    expect(anioEnQueSePago(viva)).toBeNull();
    expect(anioEnQueSePago({ pagada: true, pagadaMes: 4 })).toBeNull();
    expect(anioEnQueSePago(null)).toBeNull();
    expect(estaPagada(sufi)).toBe(true);
    expect(estaPagada(viva)).toBe(false);
  });
});

describe("una deuda pagada queda sin saldo y cerrada en el año del pago", () => {
  it("la que conservó su saldo viejo queda en 0; el saldo que tenía se guarda aparte", () => {
    const [d] = cerrarDeudasPagadas([sufi]);
    expect(d.mt).toBe(0);
    expect(d.saldoAlPagar).toBe(81_647_916);
    expect(d.hastaAnio).toBe(2026);
    // Lo demás no se toca: sigue siendo la misma deuda, con su marca, su cuota y su activo.
    expect(d).toMatchObject({ id: "sufi", pagada: true, pagadaMes: 12, pagadaEl: "2026-12-10", hastaMes: 12, pg: 4_410_128, la: "ford" });
  });
  it("la que ya estaba en 0 solo recibe el año", () => {
    const [d] = cerrarDeudasPagadas([mani]);
    expect(d.mt).toBe(0);
    expect(d.saldoAlPagar).toBeUndefined();
    expect(d.hastaAnio).toBe(2026);
  });
  it("las que no están pagadas no se tocan, y si no hay nada que corregir devuelve la misma lista", () => {
    const lista = [viva, { ...viva, id: "otra", sim: false }];
    expect(cerrarDeudasPagadas(lista)).toBe(lista);
    const arreglada = cerrarDeudasPagadas([viva, sufi, mani]);
    expect(arreglada[0]).toBe(viva);
    // Ya corregida, otra pasada no cambia nada (no dispara guardados de más).
    expect(cerrarDeudasPagadas(arreglada)).toBe(arreglada);
  });
  it("si ya traía un saldo guardado aparte, no se pisa", () => {
    const [d] = cerrarDeudasPagadas([{ ...sufi, mt: 5e6, saldoAlPagar: 81_647_916 }]);
    expect(d.mt).toBe(0);
    expect(d.saldoAlPagar).toBe(81_647_916);
  });
  it("una fecha de fin que tenía de antes se reemplaza por el año en que se pagó", () => {
    expect(cerrarDeudasPagadas([{ ...mani, hastaAnio: 2030 }])[0].hastaAnio).toBe(2026);
  });
  it("sin año conocido solo se quita el saldo; lo que no es una lista se devuelve igual", () => {
    const [d] = cerrarDeudasPagadas([{ id: "x", mt: 9e6, pg: 1e6, pagada: true, pagadaMes: 3 }]);
    expect(d.mt).toBe(0);
    expect(d.hastaAnio).toBeUndefined();
    expect(cerrarDeudasPagadas(undefined)).toBeUndefined();
    expect(cerrarDeudasPagadas(null)).toBeNull();
  });
});

describe("«Marcar pagada» guarda el mes y el año del último pago", () => {
  it("deja la deuda sin saldo, con su mes, su año y la vigencia cerrada en ese año", () => {
    const d = marcarPagada({ ...viva, mt: 40e6 }, 11, 2026, new Date("2026-11-20T15:00:00Z"));
    expect(d).toMatchObject({ pagada: true, pagadaMes: 11, pagadaAnio: 2026, pagadaEl: "2026-11-20", hastaMes: 11, hastaAnio: 2026, mt: 0, saldoAlPagar: 40e6 });
    expect(anioEnQueSePago(d)).toBe(2026);
    // Ya queda bien guardada: no hay nada más que corregir.
    const lista = [d];
    expect(cerrarDeudasPagadas(lista)).toBe(lista);
  });
  it("una deuda que ya estaba en 0 no guarda saldo aparte", () => {
    expect(marcarPagada({ ...viva, mt: 0 }, 6, 2026, new Date("2026-06-30T12:00:00Z")).saldoAlPagar).toBeUndefined();
  });
});

describe("al cambiar de año, la cuota de una deuda pagada no vuelve", () => {
  it("antes: «pagada en noviembre» sin año volvía a cobrar de enero a noviembre del año siguiente", () => {
    // Esto es lo que hacía la cuenta del simulador y del mes a mes con los datos tal como estaban.
    expect(cuotas(mani, 2027).slice(0, 11).every((v) => v === 3_000_000)).toBe(true);
    expect(cuotas(sufi, 2027).every((v) => v === 4_410_128)).toBe(true);
  });
  it("ahora: en el año del pago cuenta hasta su mes; en los años siguientes, nunca", () => {
    const [s, m] = cerrarDeudasPagadas([sufi, mani]);
    // 2026 es su historia: se pagó hasta ese mes.
    expect(cuotas(m, 2026)).toEqual([...Array(11).fill(3_000_000), 0]);
    expect(cuotas(s, 2026)).toEqual(Array(12).fill(4_410_128));
    // 2027 y después: nada.
    [2027, 2028, 2035].forEach((año) => {
      expect(cuotas(m, año)).toEqual(Array(12).fill(0));
      expect(cuotas(s, año)).toEqual(Array(12).fill(0));
    });
    // Los años anteriores al pago no cambian (todavía se pagaba).
    expect(cuotas(s, 2025)).toEqual(Array(12).fill(4_410_128));
    // El motor de montos da lo mismo (lo usan el promedio y el total del año).
    expect(montoDelMes({ ...m, mensual: m.pg }, 2027, 3)).toBe(0);
    expect(montoDelMes({ ...m, mensual: m.pg }, 2026, 3)).toBe(3_000_000);
  });
  it("en las listas: el año en que se pagó todavía sale (como terminada); desde el año siguiente, no", () => {
    expect(pagadaAntesDe(mani, 2026)).toBe(false);
    expect(pagadaAntesDe(mani, 2027)).toBe(true);
    expect(pagadaAntesDe(mani, 2025)).toBe(false);
    // Una deuda viva, o una pagada sin año conocido, sigue en la lista.
    expect(pagadaAntesDe(viva, 2030)).toBe(false);
    expect(pagadaAntesDe({ pagada: true, pagadaMes: 4 }, 2030)).toBe(false);
  });
  it("lo mismo con una deuda recién marcada desde la ventana «Marcar pagada»", () => {
    const d = marcarPagada({ ...viva, mt: 40e6 }, 9, 2026, new Date("2026-09-15T12:00:00Z"));
    expect(cuotas(d, 2026)).toEqual([...Array(9).fill(5e6), 0, 0, 0]);
    expect(cuotas(d, 2027)).toEqual(Array(12).fill(0));
  });
  it("un abono que la deja en cero guarda el año del abono, y al quitarlo vuelve a ser una deuda viva", () => {
    const d = registrarAbono({ ...viva, mt: 20e6 }, { año: 2026, mes: 10, monto: 20e6, hoy: new Date("2026-10-08T12:00:00Z") });
    expect(d).toMatchObject({ pagada: true, pagadaMes: 10, pagadaAnio: 2026, hastaMes: 10, hastaAnio: 2026, mt: 0 });
    // En octubre de 2026 se ve la cuota y el abono; en 2027 no hay nada.
    expect(cuotaDeudaDelMes(d, d.pg, 2026, 10, 4200)).toBe(25e6);
    expect(cuotas(d, 2027)).toEqual(Array(12).fill(0));
    const r = eliminarAbono(d, d.abonos[0].id);
    expect(r.mt).toBe(20e6);
    ["pagada", "pagadaMes", "pagadaAnio", "pagadaEl", "hastaMes", "hastaAnio"].forEach((k) => expect(r[k]).toBeUndefined());
    expect(cuotas(r, 2027)).toEqual(Array(12).fill(5e6));
  });
});

describe("Año entrante: una deuda pagada no existe, aunque conserve escrito un saldo (el caso de la Ford Ranger)", () => {
  const Y = new Date().getFullYear() + 1;
  const user = {
    trm: 4200, owners: [{ id: "own_1", name: "Santiago", type: "natural" }],
    inv: [{ id: "ford", n: "FORD RANGER", tp: "Vehículo", va: 220e6, sim: false }, { id: "volvo", n: "VOLVO E60", tp: "Vehículo", va: 190e6 }],
    deudas: [sufi, mani, { ...viva, la: "volvo" }],
    ingresos: [], gastos: {},
  };
  const base = construirBase(user);
  it("no entra a los renglones del año: ni su cuota ni su saldo", () => {
    expect(base.map((b) => b.nombre)).toEqual(["Hipoteca"]);
  });
  it("la venta de su activo no la paga: queda todo el precio como capital disponible", () => {
    const activos = activosDelAnio(user, Y, base, () => 1, { ford: { vende: true, mes: 1, precio: 200e6 } });
    const ford = activos.find((a) => a.id === "ford");
    // La Ford sigue en la lista si se vende en el escenario, pero ya sin deuda conectada.
    expect(ford).toMatchObject({ estado: "vende", mes: 1, precio: 200e6, pagoDeudas: 0, disponible: 200e6 });
    expect(ford.deudas).toEqual([]);
    // Antes: $200.000.000 − $81.647.916 = $118.352.084.
    expect(ford.disponible).not.toBe(118_352_084);
  });
  it("una deuda viva conectada a otro activo sigue igual: la venta sí la paga", () => {
    const activos = activosDelAnio(user, Y, base, () => 1, { volvo: { vende: true, mes: 3, precio: 400e6 } });
    expect(activos.find((a) => a.id === "volvo")).toMatchObject({ pagoDeudas: 300e6, disponible: 100e6 });
  });
});

describe("la regla vale en toda la aplicación, no solo en Año entrante", () => {
  const app = readFileSync(new URL("../../src/App.jsx", import.meta.url), "utf8");
  const deudas = readFileSync(new URL("../../src/components/DeudasModule.jsx", import.meta.url), "utf8");
  it("se aplica al cargar los datos y cada vez que cambian las deudas, se guarden desde donde sea", () => {
    expect(app).toContain("d.deu=cerrarDeudasPagadas(d.deu);");
    expect(app).toContain("if(cerrarDeudasPagadas(u.deu)!==u.deu)_setU(p=>p&&Array.isArray(p.deu)?{...p,deu:cerrarDeudasPagadas(p.deu)}:p)");
  });
  it("«Marcar pagada» en Deudas guarda con la misma regla (mes y año del último pago)", () => {
    expect(deudas).toContain("marcarPagada(x, ultimoMes, getMesActual().año)");
  });
  it("el simulador no lista una deuda que se pagó en un año anterior", () => {
    const sim = readFileSync(new URL("../../src/components/SimuladorAvanzado.jsx", import.meta.url), "utf8");
    expect(sim).toContain(".filter((d) => !pagadaAntesDe(d, getMesActual().año))");
  });
});

describe("al cargar la cuenta, los datos que quedaron a medias se corrigen solos", async () => {
  const { _sanitize } = await import("../../src/App.jsx");
  it("su caso: «pagada en diciembre» con el saldo viejo escrito queda en $0 y cerrada en 2026; las demás deudas no cambian", () => {
    const d = _sanitize({ deu: [{ ...sufi }, { ...mani }, { ...viva }] });
    expect(d.deu[0]).toMatchObject({ n: "Crédito de Consumo Sufi", pagada: true, pagadaMes: 12, mt: 0, saldoAlPagar: 81_647_916, hastaAnio: 2026 });
    expect(d.deu[1]).toMatchObject({ n: "carro mani", pagada: true, mt: 0, hastaAnio: 2026 });
    expect(d.deu[2]).toMatchObject({ n: "Hipoteca", mt: 300e6, pg: 5e6 });
    expect(d.deu[2].pagada).toBeUndefined();
    expect(d.deu[2].hastaAnio).toBeUndefined();
  });
});
