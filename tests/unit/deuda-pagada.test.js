// 30-dic-2026 (Santiago, con captura de Deudas: «ya se pagó esa deuda… vea que sí está pagada en dic… es un bug»). Una deuda
// tenía la marca «✓ Pagada · diciembre» y conservaba escrito su saldo viejo: Año entrante la contaba viva y la descontaba de la
// venta de su activo. Los nombres y las cifras de estas pruebas son inventados.
// Regla (src/lib/deudaPagada.js): una deuda marcada como pagada no debe nada y no vuelve a contar después del año del pago.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { anioEnQueSePago, estaPagada, pagadaAntesDe, marcarPagada, cerrarDeudasPagadas } from "../../src/lib/deudaPagada.js";
import { registrarAbono, eliminarAbono } from "../../src/lib/abonosDeuda.js";
import { cuotaDeudaDelMes } from "../../src/lib/flujoMes.js";
import { montoDelMes } from "../../src/lib/flowHelpers.js";
import { construirBase, deudasPagadasHoy } from "../../src/components/SimuladorFuturo.jsx";
import { mapaConexiones } from "../../src/lib/conexiones.js";
import { conexionesActivo } from "../../src/lib/conexionesActivo.js";
import { activosDelAnio } from "../../src/lib/ventaEnAnio.js";
import { calcularBase } from "../../src/lib/metrics.js";

// Como quedaba guardada: pagada en diciembre de 2026, con el saldo viejo todavía escrito y sin año en la marca.
const credito = { id: "cred", n: "Crédito de la camioneta", tp: "vehiculo", mt: 83_250_000, pg: 4_150_000, ts: 21, la: "cam", owner: "own_1", pagada: true, pagadaMes: 12, pagadaEl: "2026-12-15", hastaMes: 12 };
// Otra pagada antes, bien guardada (saldo en 0), pero sin año: pagada en noviembre.
const carro = { id: "carro", n: "Crédito del carro", tp: "vehiculo", mt: 0, pg: 3_000_000, ts: 18, pagada: true, pagadaMes: 11, pagadaEl: "2026-11-20", hastaMes: 11 };
const viva = { id: "hip", n: "Hipoteca", tp: "mortgage", mt: 300e6, pg: 5e6, ts: 12 };
const cuotas = (d, año) => Array.from({ length: 12 }, (_, i) => cuotaDeudaDelMes(d, d.pg, año, i + 1, 4200));

describe("en qué año se pagó una deuda", () => {
  it("sale del año guardado al marcarla; si no, del abono que la dejó en cero; si no, de la fecha en que se marcó", () => {
    expect(anioEnQueSePago({ pagada: true, pagadaAnio: 2025, pagadaEl: "2026-01-03" })).toBe(2025);
    expect(anioEnQueSePago({ pagada: true, pagadaMes: 12, pagadaEl: "2027-01-05", abonos: [{ año: 2026, mes: 12, monto: 10e6, saldoDespues: 0 }] })).toBe(2026);
    expect(anioEnQueSePago(credito)).toBe(2026);
  });
  it("un abono que no la dejó en cero (o sin ese dato) no dice el año", () => {
    expect(anioEnQueSePago({ pagada: true, pagadaMes: 12, pagadaEl: "2026-12-15", abonos: [{ año: 2025, mes: 12, monto: 5e6, saldoDespues: 40e6 }, { año: 2024, mes: 12, monto: 5e6 }] })).toBe(2026);
  });
  it("sin marca de pagada, o sin fecha, no hay año", () => {
    expect(anioEnQueSePago(viva)).toBeNull();
    expect(anioEnQueSePago({ pagada: true, pagadaMes: 4 })).toBeNull();
    expect(anioEnQueSePago(null)).toBeNull();
    expect(estaPagada(credito)).toBe(true);
    expect(estaPagada(viva)).toBe(false);
  });
});

describe("una deuda pagada queda sin saldo y cerrada en el año del pago", () => {
  it("la que conservó su saldo viejo queda en 0; el saldo que tenía se guarda aparte", () => {
    const [d] = cerrarDeudasPagadas([credito]);
    expect(d.mt).toBe(0);
    expect(d.saldoAlPagar).toBe(83_250_000);
    expect(d.hastaAnio).toBe(2026);
    // Lo demás no se toca: sigue siendo la misma deuda, con su marca, su cuota y su activo.
    expect(d).toMatchObject({ id: "cred", pagada: true, pagadaMes: 12, pagadaEl: "2026-12-15", hastaMes: 12, pg: 4_150_000, la: "cam" });
  });
  it("la que ya estaba en 0 solo recibe el año", () => {
    const [d] = cerrarDeudasPagadas([carro]);
    expect(d.mt).toBe(0);
    expect(d.saldoAlPagar).toBeUndefined();
    expect(d.hastaAnio).toBe(2026);
  });
  it("las que no están pagadas no se tocan, y si no hay nada que corregir devuelve la misma lista", () => {
    const lista = [viva, { ...viva, id: "otra", sim: false }];
    expect(cerrarDeudasPagadas(lista)).toBe(lista);
    const arreglada = cerrarDeudasPagadas([viva, credito, carro]);
    expect(arreglada[0]).toBe(viva);
    // Ya corregida, otra pasada no cambia nada (no dispara guardados de más).
    expect(cerrarDeudasPagadas(arreglada)).toBe(arreglada);
  });
  it("si ya traía un saldo guardado aparte, no se pisa", () => {
    const [d] = cerrarDeudasPagadas([{ ...credito, mt: 5e6, saldoAlPagar: 83_250_000 }]);
    expect(d.mt).toBe(0);
    expect(d.saldoAlPagar).toBe(83_250_000);
  });
  it("una fecha de fin que tenía de antes se reemplaza por el año en que se pagó", () => {
    expect(cerrarDeudasPagadas([{ ...carro, hastaAnio: 2030 }])[0].hastaAnio).toBe(2026);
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
    expect(cuotas(carro, 2027).slice(0, 11).every((v) => v === 3_000_000)).toBe(true);
    expect(cuotas(credito, 2027).every((v) => v === 4_150_000)).toBe(true);
  });
  it("ahora: en el año del pago cuenta hasta su mes; en los años siguientes, nunca", () => {
    const [s, m] = cerrarDeudasPagadas([credito, carro]);
    // 2026 es su historia: se pagó hasta ese mes.
    expect(cuotas(m, 2026)).toEqual([...Array(11).fill(3_000_000), 0]);
    expect(cuotas(s, 2026)).toEqual(Array(12).fill(4_150_000));
    // 2027 y después: nada.
    [2027, 2028, 2035].forEach((año) => {
      expect(cuotas(m, año)).toEqual(Array(12).fill(0));
      expect(cuotas(s, año)).toEqual(Array(12).fill(0));
    });
    // Los años anteriores al pago no cambian (todavía se pagaba).
    expect(cuotas(s, 2025)).toEqual(Array(12).fill(4_150_000));
    // El motor de montos da lo mismo (lo usan el promedio y el total del año).
    expect(montoDelMes({ ...m, mensual: m.pg }, 2027, 3)).toBe(0);
    expect(montoDelMes({ ...m, mensual: m.pg }, 2026, 3)).toBe(3_000_000);
  });
  it("en las listas: el año en que se pagó todavía sale (como terminada); desde el año siguiente, no", () => {
    expect(pagadaAntesDe(carro, 2026)).toBe(false);
    expect(pagadaAntesDe(carro, 2027)).toBe(true);
    expect(pagadaAntesDe(carro, 2025)).toBe(false);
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

describe("el nivel de libertad del Dashboard tampoco vuelve a cobrar una deuda pagada", () => {
  const datos = (deu) => ({ trm: 4200, ingresos: [{ id: "s", nombre: "Salario", categoria: "Salario", mensual: 30e6, frecuencia: "mensual" }], gastos: {}, deu, inv: [] });
  const mes = (deu, anio, m) => calcularBase(datos(deu), { base: "mes", anio, mes: m });
  it("antes: en cualquier año siguiente volvía a cobrar la cuota de enero al mes del pago", () => {
    // Con los datos tal como estaban (sin año en la marca): marzo de 2027 cobraba las dos deudas ya pagadas.
    expect(mes([credito, carro], 2027, 3).sd).toBe(7_150_000);
  });
  it("ahora: en el año del pago cuenta hasta su mes; al año siguiente, ningún mes", () => {
    const pagadas = cerrarDeudasPagadas([credito, carro]);
    expect(mes(pagadas, 2026, 6).sd).toBe(7_150_000);
    expect(mes(pagadas, 2026, 12).sd).toBe(4_150_000);
    [1, 3, 6, 11, 12].forEach((m) => expect(mes(pagadas, 2027, m).sd).toBe(0));
    // Una deuda viva sigue contando igual en los dos años.
    expect(mes([viva], 2027, 3).sd).toBe(5e6);
    expect(mes([...pagadas, viva], 2027, 3).sd).toBe(5e6);
  });
  it("dejar el saldo en 0 no cambia el resultado del año del pago: el interés se sigue partiendo con el saldo que tenía", () => {
    const antes = mes([credito], 2026, 12);                         // como estaba: con el saldo viejo escrito
    const ahora = mes(cerrarDeudasPagadas([credito]), 2026, 12);    // corregida: saldo 0, saldoAlPagar 83.250.000
    expect(ahora.sd).toBe(antes.sd);
    expect(ahora.ob).toBeCloseTo(antes.ob, 0);
    expect(ahora.obCaja).toBeCloseTo(antes.obCaja, 0);
    // Y no toda la cuota es interés (eso pasaría si el saldo se perdiera).
    expect(ahora.ob).toBeLessThan(4_150_000);
  });
});

describe("Año entrante: una deuda pagada no existe, aunque conserve escrito un saldo (pagada, con su activo apagado y vendido)", () => {
  const Y = new Date().getFullYear() + 1;
  const user = {
    trm: 4200, owners: [{ id: "own_1", name: "Santiago", type: "natural" }],
    inv: [{ id: "cam", n: "CAMIONETA", tp: "Vehículo", va: 170e6, sim: false }, { id: "auto", n: "AUTOMÓVIL", tp: "Vehículo", va: 190e6 }],
    deudas: [credito, carro, { ...viva, la: "auto" }],
    ingresos: [], gastos: {},
  };
  const base = construirBase(user);
  it("no entra a los renglones del año: ni su cuota ni su saldo", () => {
    expect(base.map((b) => b.nombre)).toEqual(["Hipoteca"]);
  });
  it("la venta de su activo no la paga: queda todo el precio como capital disponible", () => {
    const activos = activosDelAnio(user, Y, base, () => 1, { cam: { vende: true, mes: 1, precio: 150e6 } });
    const camioneta = activos.find((a) => a.id === "cam");
    // La camioneta sigue en la lista si se vende en el escenario, pero ya sin deuda conectada.
    expect(camioneta).toMatchObject({ estado: "vende", mes: 1, precio: 150e6, pagoDeudas: 0, disponible: 150e6 });
    expect(camioneta.deudas).toEqual([]);
    // Antes: $150.000.000 − $83.250.000 = $66.750.000.
    expect(camioneta.disponible).not.toBe(66_750_000);
  });
  it("una deuda viva conectada a otro activo sigue igual: la venta sí la paga", () => {
    const activos = activosDelAnio(user, Y, base, () => 1, { auto: { vende: true, mes: 3, precio: 400e6 } });
    expect(activos.find((a) => a.id === "auto")).toMatchObject({ pagoDeudas: 300e6, disponible: 100e6 });
  });
});

describe("Año entrante compara con «hoy»: las cuotas que sí pagaste este año siguen contando en «hoy»", () => {
  const u = { trm: 4200, deudas: cerrarDeudasPagadas([credito, carro, viva]) };
  it("la deuda pagada sale de la base del año entrante, pero sus cuotas reales del año en curso quedan en «hoy»", () => {
    expect(construirBase({ ...u, ingresos: [], gastos: {} }).map((b) => b.nombre)).toEqual(["Hipoteca"]);
    const hoy = deudasPagadasHoy(u, 2026);
    expect(hoy.map((f) => f.nombre)).toEqual(["Crédito de la camioneta", "Crédito del carro"]);
    expect(hoy[0]).toMatchObject({ kind: "deu", origen: "hoy", meses: Array(12).fill(4_150_000) });
    expect(hoy[1].meses).toEqual([...Array(11).fill(3_000_000), 0]);
    // Para el impuesto de hoy, el saldo que tenía cuando la pagó (no 0).
    expect(hoy[0].ref.mt).toBe(83_250_000);
  });
  it("al año siguiente ya no pesan en «hoy», y una deuda pagada apagada no cuenta", () => {
    expect(deudasPagadasHoy(u, 2027)).toEqual([]);
    expect(deudasPagadasHoy({ trm: 4200, deudas: cerrarDeudasPagadas([{ ...credito, sim: false }]) }, 2026)).toEqual([]);
    expect(deudasPagadasHoy({ trm: 4200, deudas: [viva] }, 2026)).toEqual([]);
  });
});

describe("las demás pantallas que leían la cuota escrita tampoco cuentan una deuda pagada", () => {
  const user = { trm: 4200, inv: [{ id: "cam", n: "CAMIONETA", va: 170e6 }], deu: cerrarDeudasPagadas([credito, { ...viva, la: "cam" }]), ingresos: [], gas: {} };
  it("Ecosistema y la tabla de Próximos 10 años (mapaConexiones): la camioneta ya no carga la cuota de la deuda pagada", () => {
    const m = mapaConexiones(user);
    expect(m.deudas.map((d) => d.nombre)).toEqual(["Hipoteca"]);
    expect(m.activos.cam.deudas.map((d) => d.nombre)).toEqual(["Hipoteca"]);
    // La posición de cada deuda en tus datos no cambia (se usa para conectarla).
    expect(m.deudas[0].k).toBe(1);
  });
  it("la ficha del activo en Patrimonio (conexionesActivo) no lista la deuda pagada", () => {
    expect(conexionesActivo(user, user.deu, "cam").deudas.map((d) => d.nombre)).toEqual(["Hipoteca"]);
  });
  it("el reporte en PDF, la ficha del activo y su calculadora de renta la dejan por fuera", () => {
    const app = readFileSync(new URL("../../src/App.jsx", import.meta.url), "utf8");
    const patrimonio = readFileSync(new URL("../../src/components/InversionesModule.jsx", import.meta.url), "utf8");
    // 1-ene-2027: el PDF lee las deudas de la lectura del año (`uv`, lib/lecturaDelAnio.js); el filtro de pagadas es el mismo.
    expect(app).toContain("const deu=((uv&&uv.deu)||[]).filter(d=>d.sim!==false&&d.pagada!==true);");
    expect(patrimonio.split("d.sim !== false && d.pagada !== true").length - 1).toBe(2);
  });
});

describe("quitar un abono viejo de una deuda que después se marcó como pagada", () => {
  it("la deuda sigue pagada y en $0; solo cambia cuánto debía cuando se pagó", () => {
    const conAbono = registrarAbono({ ...viva, mt: 100e6 }, { año: 2026, mes: 6, monto: 20e6, hoy: new Date("2026-06-10T12:00:00Z") });
    expect(conAbono.mt).toBe(80e6);
    const pagada = marcarPagada(conAbono, 12, 2026, new Date("2026-12-15T12:00:00Z"));
    expect(pagada).toMatchObject({ mt: 0, saldoAlPagar: 80e6, pagada: true });
    const sinAbono = eliminarAbono(pagada, pagada.abonos[0].id);
    expect(sinAbono).toMatchObject({ pagada: true, pagadaMes: 12, pagadaAnio: 2026, hastaAnio: 2026, mt: 0, saldoAlPagar: 100e6 });
    expect(sinAbono.abonos).toHaveLength(0);
    // Ya queda como debe: no hay nada más que corregir.
    const lista = [sinAbono];
    expect(cerrarDeudasPagadas(lista)).toBe(lista);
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
  it("editar una deuda pagada no le devuelve saldo, y el formulario lo dice", () => {
    expect(deudas).toContain("mt: yaPagada ? 0 : +form.mt || 0");
    expect(deudas).toContain("Esta deuda está marcada como pagada: su saldo queda en $0, aunque escribas otro valor.");
  });
  it("el simulador no lista una deuda que se pagó en un año anterior", () => {
    const sim = readFileSync(new URL("../../src/components/SimuladorAvanzado.jsx", import.meta.url), "utf8");
    expect(sim).toContain(".filter((d) => !pagadaAntesDe(d, getMesActual().año))");
  });
});

describe("al cargar la cuenta, los datos que quedaron a medias se corrigen solos", async () => {
  const { _sanitize } = await import("../../src/App.jsx");
  it("su caso: «pagada en diciembre» con el saldo viejo escrito queda en $0 y cerrada en 2026; las demás deudas no cambian", () => {
    const d = _sanitize({ deu: [{ ...credito }, { ...carro }, { ...viva }] });
    expect(d.deu[0]).toMatchObject({ n: "Crédito de la camioneta", pagada: true, pagadaMes: 12, mt: 0, saldoAlPagar: 83_250_000, hastaAnio: 2026 });
    expect(d.deu[1]).toMatchObject({ n: "Crédito del carro", pagada: true, mt: 0, hastaAnio: 2026 });
    expect(d.deu[2]).toMatchObject({ n: "Hipoteca", mt: 300e6, pg: 5e6 });
    expect(d.deu[2].pagada).toBeUndefined();
    expect(d.deu[2].hastaAnio).toBeUndefined();
  });
});
