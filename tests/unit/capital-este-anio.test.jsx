// 1-ene-2027 (Santiago, por tercera vez: «si vendí [un activo] en enero, ¿se supone que tengo entonces [esa plata]
// disponible? ¿debo crear entonces un nuevo activo?… ¿se elimina el activo y se usa el saldo para pagar deudas o se crean
// nuevas inversiones? ¿cómo hacer esto lógico?»).
// En el año en curso, lo que queda de una venta escrita en Patrimonio es capital disponible, y lo que la persona decide hacer
// con él (pagar una deuda, invertirle a algo que ya tiene, crear una inversión nueva), cada cosa con su mes, se guarda en sus
// datos y se ve en el mes a mes. Es la misma cuenta del paso «Tu capital» de «Año entrante». Datos inventados.
import { describe, it, expect, vi, afterEach } from "vitest";
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-01-15T12:00:00")); });
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  ventasPlaneadas, paraLeerElAnio, sinMarcasDeLectura, capitalDelAnio, usosGuardados, usosParaGuardar, usosAlGuardar, motivoSinEfecto, clavesDeDeudas, aniosConUsos,
  pagosQueSonElResto,
} from "../../src/lib/lecturaDelAnio.js";
import { montoDelMes, textoFechaFin, labelVigenciaBadge, totalAnualItem } from "../../src/lib/flowHelpers.js";
import { cuotaDeudaDelMes } from "../../src/lib/flujoMes.js";
import { grupoIngreso } from "../../src/lib/metrics.js";
import { marcarPagada } from "../../src/lib/deudaPagada.js";
import { readFileSync } from "node:fs";
import VentasDelAnio from "../../src/components/VentasDelAnio.jsx";
import NotaDeudaConVenta from "../../src/components/NotaDeudaConVenta.jsx";
import { UsarCapital } from "../../src/components/AjustaAnio.jsx";

// Una casa que se vende en enero de 2027 por 1.237.000.000 y paga su hipoteca de 437.000.000: quedan 800.000.000.
const cuenta = () => ({
  trm: 4000, owners: [{ id: "own_1", name: "Personal", type: "natural" }, { id: "own_2", name: "Pareja", type: "natural" }],
  inv: [
    { id: "casa", n: "Casa de prueba", tp: "Real Estate", va: 1_237_000_000, vc: 900_000_000, ventaAnio: 2027, ventaMes: 1, ventaPrecio: 1_237_000_000 },
    { id: "apto", n: "Apartamento de prueba", tp: "Real Estate", va: 1_200_000_000, vc: 700_000_000 },
    { id: "lote", n: "Lote de prueba", tp: "Lote", va: 400_000_000, vc: 300_000_000 },
  ],
  ingresos: [
    { id: "sal", nombre: "Salario", mensual: 15_000_000, frecuencia: "mensual", owner: "own_1" },
    { id: "arr", nombre: "Arriendo casa", mensual: 9_000_000, frecuencia: "mensual", activoId: "casa", owner: "own_1" },
    { id: "arr2", nombre: "Arriendo apartamento", mensual: 4_000_000, frecuencia: "mensual", activoId: "apto", owner: "own_1" },
  ],
  gas: { Hogar: [{ c: "Mercado", m: 6_000_000, frecuencia: "mensual" }] },
  deu: [
    { id: "hip", n: "Hipoteca casa", mt: 437_000_000, pg: 5_000_000, ts: 12, la: "casa" },
    { id: "car", n: "Crédito carro", mt: 40_000_000, pg: 1_500_000, ts: 15 },
    { id: "loc", n: "Crédito local", mt: 300_000_000, pg: 4_000_000, ts: 13 },
    { id: "hap", n: "Hipoteca apartamento", mt: 200_000_000, pg: 3_000_000, ts: 12, la: "apto" },
  ],
});
const pagaLocal = (extra = {}) => ({ id: "u1", tipo: "deuda", ref: "id:loc", nombre: "Crédito local", monto: 300_000_000, saldo: 300_000_000, mes: 3, ...extra });
const fondo = (extra = {}) => ({ id: "u2", tipo: "invierte", nombre: "Fondo de prueba", monto: 350_000_000, mes: 10, renta: 3_500_000, rentaDesde: 10, cat: "Rendimiento", ...extra });
const alLote = (extra = {}) => ({ id: "u3", tipo: "aporta", activoId: "lote", nombre: "Lote de prueba", monto: 100_000_000, mes: 6, renta: 0, ...extra });
const con = (usos, año = 2027, u = cuenta()) => ({ ...u, usosCapital: usosParaGuardar(u, año, usos) });
const meses = (item, año = 2027) => Array.from({ length: 12 }, (_, k) => montoDelMes(item, año, k + 1));
const cuotas = (d, año = 2027) => Array.from({ length: 12 }, (_, k) => cuotaDeudaDelMes(d, d.pg, año, k + 1, 4000));
const deuda = (u, id) => u.deu.find((d) => d.id === id);
const derivadas = (u) => (u.ingresos || []).filter((i) => i._delCapital);
const T = { card: "#111", border: "#222", txt: "#fff", txt2: "#aaa", txt3: "#888", bg3: "#222" };
const fm = (n) => "$" + Math.round(n || 0).toLocaleString("es-CO");
const pinta = (user, props = {}) => renderToStaticMarkup(React.createElement(VentasDelAnio, { user, año: 2027, fm, tokens: T, ...props }));
const cuantas = (html, t) => html.split(t).length - 1;

afterEach(() => { vi.setSystemTime(new Date("2027-01-15T12:00:00")); });

describe("el capital de la venta, sin decisiones todavía", () => {
  it("lo que queda de la venta es el capital disponible del año, desde el mes de la venta", () => {
    const c = capitalDelAnio(cuenta(), 2027);
    expect(c.cap).toEqual({ disponible: 800_000_000, usado: 0, porUsar: 800_000_000 });
    expect(c.primerMes).toBe(1);
    expect(c.ventas.map((v) => [v.id, v.estado, v.mes, v.disponible])).toEqual([["casa", "vende", 1, 800_000_000]]);
    expect(c.usos).toEqual([]); expect(c.guardadas).toEqual([]); expect(c.sinEfecto).toEqual([]);
  });
  it("se puede pagar cualquier deuda viva e invertirle a lo que sigues teniendo (no a lo que vendes)", () => {
    const c = capitalDelAnio(cuenta(), 2027);
    expect(c.deudasParaPagar).toEqual([
      { key: "id:hip", nombre: "Hipoteca casa", saldo: 437_000_000 }, { key: "id:car", nombre: "Crédito carro", saldo: 40_000_000 },
      { key: "id:loc", nombre: "Crédito local", saldo: 300_000_000 }, { key: "id:hap", nombre: "Hipoteca apartamento", saldo: 200_000_000 },
    ]);
    expect(c.siguen).toEqual([{ id: "apto", nombre: "Apartamento de prueba" }, { id: "lote", nombre: "Lote de prueba" }]);
  });
  it("sin decisiones la lectura del año es la misma de antes: no aparece ningún ingreso nuevo ni marca de capital", () => {
    const uv = paraLeerElAnio(cuenta(), 2027);
    expect(derivadas(uv)).toEqual([]);
    expect(uv.deu.filter((d) => d._seVende).map((d) => [d.id, d._seVende.conCapital])).toEqual([["hip", undefined]]);
    expect(uv.ingresos.length).toBe(3);
  });
  it("un año sin ventas no tiene capital; una deuda que empieza en un año futuro o ya está pagada no se ofrece", () => {
    const u = cuenta(); u.deu.push({ id: "fut", n: "Crédito futuro", mt: 50_000_000, pg: 1_000_000, desdeAnio: 2028 }, { id: "pag", n: "Ya pagada", mt: 10_000_000, pg: 500_000, pagada: true });
    expect(capitalDelAnio(u, 2028).cap).toEqual({ disponible: 0, usado: 0, porUsar: 0 });
    expect(capitalDelAnio(u, 2027).deudasParaPagar.map((d) => d.key)).toEqual(["id:hip", "id:car", "id:loc", "id:hap"]);
    expect(capitalDelAnio(u, 2028).deudasParaPagar.map((d) => d.key)).toEqual(["id:car", "id:loc", "id:hap", "id:fut"]); // la hipoteca de la casa ya la pagó la venta de 2027
  });
});

describe("pagar una deuda con el capital", () => {
  it("pagarla completa en marzo: su cuota sale enero y febrero, y el renglón dice por qué", () => {
    const u = con([pagaLocal()]), uv = paraLeerElAnio(u, 2027);
    expect(capitalDelAnio(u, 2027).cap).toEqual({ disponible: 800_000_000, usado: 300_000_000, porUsar: 500_000_000 });
    const d = deuda(uv, "loc");
    expect(d._seVende).toMatchObject({ paga: true, conCapital: true, anio: 2027, mes: 3 });
    expect(cuotas(d)).toEqual([4e6, 4e6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(textoFechaFin(d)).toMatchObject({ texto: "se paga con tu capital en marzo de 2027", causa: "venta", conCapital: true });
    expect(cuotas(deuda(uv, "car"))).toEqual(Array(12).fill(1_500_000));
    // La deuda sigue guardada igual: su saldo no cambia y no queda marcada como pagada.
    expect(u.deu).toEqual(cuenta().deu);
  });
  it("un abono que no completa el saldo no acaba la deuda: la cuota sigue igual", () => {
    const u = con([pagaLocal({ monto: 100_000_000 })]), uv = paraLeerElAnio(u, 2027);
    expect(deuda(uv, "loc")._seVende).toBeUndefined();
    expect(cuotas(deuda(uv, "loc"))).toEqual(Array(12).fill(4_000_000));
    expect(capitalDelAnio(u, 2027).cap.usado).toBe(100_000_000);
  });
  it("dos abonos que juntos completan el saldo: la cuota se acaba en el mes del segundo", () => {
    const u = con([pagaLocal({ monto: 100_000_000 }), pagaLocal({ id: "u1b", monto: 200_000_000, mes: 7 })]), uv = paraLeerElAnio(u, 2027);
    expect(deuda(uv, "loc")._seVende).toMatchObject({ conCapital: true, mes: 7 });
    expect(cuotas(deuda(uv, "loc"))).toEqual([4e6, 4e6, 4e6, 4e6, 4e6, 4e6, 0, 0, 0, 0, 0, 0]);
  });
  it("pagarla en enero: este año no paga cuota", () => {
    const uv = paraLeerElAnio(con([pagaLocal({ mes: 1 })]), 2027);
    expect(cuotas(deuda(uv, "loc"))).toEqual(Array(12).fill(0));
  });
  it("el saldo que cuenta es el de hoy en tus datos, no el del día en que se guardó la decisión", () => {
    const u = con([pagaLocal()]); deuda(u, "loc").mt = 350_000_000; // la deuda creció: 300 ya no la completan
    expect(deuda(paraLeerElAnio(u, 2027), "loc")._seVende).toBeUndefined();
    expect(capitalDelAnio(u, 2027).usos[0]).toMatchObject({ saldo: 350_000_000, completa: false });
  });
  it("la nota del plan para quedar libre de deudas lo dice con sus palabras", () => {
    const uv = paraLeerElAnio(con([pagaLocal()]), 2027);
    const html = renderToStaticMarkup(React.createElement(NotaDeudaConVenta, { deudas: uv.deu }));
    expect(html).toContain("Según lo que tienes escrito");
    expect(html).toContain("«Crédito local» se paga con tu capital en marzo de 2027");
    expect(html).toContain("«Hipoteca casa» se paga con la venta de Casa de prueba en enero de 2027");
    // Solo con ventas de Patrimonio, el texto es el de siempre.
    const soloVenta = renderToStaticMarkup(React.createElement(NotaDeudaConVenta, { deudas: paraLeerElAnio(cuenta(), 2027).deu }));
    expect(soloVenta).toContain("Según Patrimonio, "); expect(soloVenta).not.toContain("Según lo que tienes escrito");
  });
});

describe("crear una inversión nueva con el capital", () => {
  it("su renta entra al mes a mes desde el mes en que empieza a pagar, como un ingreso más de la lectura", () => {
    const u = con([fondo()]), uv = paraLeerElAnio(u, 2027);
    const [r] = derivadas(uv);
    expect(r).toMatchObject({ id: "cap:u2", nombre: "Fondo de prueba", mensual: 3_500_000, moneda: "COP", categoria: "Rendimiento", fiscalCode: "CAP_RENDIMIENTO_GENERICO", frecuencia: "mensual", owner: "own_1", rentaPasiva: true });
    expect(r._delCapital).toMatchObject({ usoId: "u2", tipo: "invierte", anio: 2027, mes: 10, monto: 350_000_000, desde: 10, venta: "Casa de prueba" });
    expect(meses(r)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 3.5e6, 3.5e6, 3.5e6]);
    expect(totalAnualItem(r)).toBe(10_500_000);
    expect(grupoIngreso(r)).toBe("renta");
    const chip = labelVigenciaBadge(r);
    expect([chip.label, chip.sub]).toEqual(["Oct–Dic", "3 meses"]);
    // Va al final: las posiciones de los ingresos guardados no cambian.
    expect(uv.ingresos.map((i) => i.id)).toEqual(["sal", "arr", "arr2", "cap:u2"]);
  });
  it("sin mes de pago escrito, paga desde el mes siguiente a la inversión (lo mismo que «Año entrante»)", () => {
    const [r] = derivadas(paraLeerElAnio(con([fondo({ rentaDesde: undefined, mes: 4 })]), 2027));
    expect(meses(r)).toEqual([0, 0, 0, 0, 3.5e6, 3.5e6, 3.5e6, 3.5e6, 3.5e6, 3.5e6, 3.5e6, 3.5e6]);
  });
  it("sin renta no entra ningún ingreso: solo baja el capital por usar", () => {
    const u = con([fondo({ renta: 0 })]);
    expect(derivadas(paraLeerElAnio(u, 2027))).toEqual([]);
    expect(capitalDelAnio(u, 2027).cap.porUsar).toBe(450_000_000);
  });
  it("el tipo de renta y el titular elegidos en el formulario se respetan", () => {
    const [r] = derivadas(paraLeerElAnio(con([fondo({ cat: "Arriendo", owner: "own_2" })]), 2027));
    expect(r).toMatchObject({ categoria: "Arriendo", fiscalCode: "NOL_ARRIENDO_INMUEBLE", owner: "own_2" });
    expect(derivadas(paraLeerElAnio(con([fondo({ cat: "Dividendos" })]), 2027))[0].fiscalCode).toBe("DIV_ART49_GRAVADOS");
    expect(derivadas(paraLeerElAnio(con([fondo({ cat: "Otra cosa" })]), 2027))[0].categoria).toBe("Rendimiento");
  });
  it("al año siguiente la inversión sigue ahí: paga los 12 meses (el cambio de año no la borra ni la recorta)", () => {
    const u = con([fondo(), pagaLocal()]);
    const uv28 = paraLeerElAnio(u, 2028), [r] = derivadas(uv28);
    expect(meses(r, 2028)).toEqual(Array(12).fill(3_500_000));
    expect(cuotas(deuda(uv28, "loc"), 2028)).toEqual(Array(12).fill(0));
    // Y un año antes de la inversión no cuenta.
    expect(meses(derivadas(paraLeerElAnio(u, 2026))[0], 2026)).toEqual(Array(12).fill(0));
  });
  it("por defecto se lee el año del calendario: el 31 de diciembre y el 2 de enero dicen lo que corresponde a cada año", () => {
    const u = con([fondo()]);
    vi.setSystemTime(new Date("2027-12-31T15:00:00"));
    expect(meses(derivadas(paraLeerElAnio(u))[0], 2027)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 3.5e6, 3.5e6, 3.5e6]);
    vi.setSystemTime(new Date("2028-01-02T15:00:00"));
    expect(meses(derivadas(paraLeerElAnio(u))[0], 2028)).toEqual(Array(12).fill(3_500_000));
    // Lo guardado es lo mismo en las dos fechas: el calendario no cambia nada.
    expect(usosGuardados(u, 2027)).toEqual([fondo()]);
  });
});

describe("invertirle a algo que ya tienes", () => {
  it("con más renta: entra desde su mes, con el nombre del activo", () => {
    const [r] = derivadas(paraLeerElAnio(con([alLote({ renta: 1_000_000, rentaDesde: 8 })]), 2027));
    expect(r).toMatchObject({ nombre: "Lote de prueba (más renta)", activoId: "lote" });
    expect(meses(r)).toEqual([0, 0, 0, 0, 0, 0, 0, 1e6, 1e6, 1e6, 1e6, 1e6]);
  });
  it("si después ese activo se vende, la renta extra se acaba con la venta", () => {
    const u = con([alLote({ renta: 1_000_000, rentaDesde: 6 })]); u.inv[2] = { ...u.inv[2], ventaAnio: 2027, ventaMes: 11 };
    const [r] = derivadas(paraLeerElAnio(u, 2027));
    expect(r._seVende).toMatchObject({ activoId: "lote", mes: 11 });
    expect(meses(r)).toEqual([0, 0, 0, 0, 0, 1e6, 1e6, 1e6, 1e6, 1e6, 0, 0]);
  });
  it("invertirle a un activo en el mes en que lo vendes (o después) no cuenta: el capital vuelve a quedar por usar, y se dice por qué", () => {
    const u = con([alLote({ mes: 6 })]); u.inv[2] = { ...u.inv[2], ventaAnio: 2027, ventaMes: 4, ventaPrecio: 400_000_000 };
    const c = capitalDelAnio(u, 2027);
    expect(c.usos).toEqual([]);
    expect(c.sinEfecto.map((x) => [x.id, motivoSinEfecto(x, c)])).toEqual([["u3", "activoSeVende"]]);
    expect(c.cap).toEqual({ disponible: 1_200_000_000, usado: 0, porUsar: 1_200_000_000 });
    expect(usosGuardados(u, 2027)).toEqual([alLote({ mes: 6 })]); // sigue guardada
  });
});

describe("las decisiones se cruzan con las ventas, para no contar nada dos veces", () => {
  // El apartamento, con su hipoteca de 200.000.000, se vende en noviembre.
  const conDosVentas = (usos) => { const u = cuenta(); u.inv[1] = { ...u.inv[1], ventaAnio: 2027, ventaMes: 11, ventaPrecio: 1_200_000_000 }; return con(usos, 2027, u); };
  const pagaHipApto = (extra = {}) => ({ id: "u4", tipo: "deuda", ref: "id:hap", nombre: "Hipoteca apartamento", monto: 200_000_000, saldo: 200_000_000, mes: 3, ...extra });
  it("si pagas con tu capital la deuda de un activo ANTES de venderlo, la venta ya no la descuenta", () => {
    const sin = conDosVentas([]), conPago = conDosVentas([pagaHipApto()]);
    expect(ventasPlaneadas(sin).map((v) => [v.activoId, v.pagoDeudas, v.disponible])).toEqual([["casa", 437_000_000, 800_000_000], ["apto", 200_000_000, 1_000_000_000]]);
    expect(ventasPlaneadas(conPago).map((v) => [v.activoId, v.pagoDeudas, v.disponible])).toEqual([["casa", 437_000_000, 800_000_000], ["apto", 0, 1_200_000_000]]);
    expect(ventasPlaneadas(conPago)[1].deudas[0]).toMatchObject({ pagadaAntes: true, pagada: false });
    // El total no cambia (lo que pagas con capital lo deja de pagar la venta); la cuota se acaba en marzo, no en noviembre.
    expect(capitalDelAnio(sin, 2027).cap.porUsar).toBe(1_800_000_000);
    expect(capitalDelAnio(conPago, 2027).cap).toEqual({ disponible: 2_000_000_000, usado: 200_000_000, porUsar: 1_800_000_000 });
    const d = deuda(paraLeerElAnio(conPago, 2027), "hap");
    expect(d._seVende).toMatchObject({ conCapital: true, mes: 3 });
    expect(cuotas(d)).toEqual([3e6, 3e6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(cuotas(deuda(paraLeerElAnio(sin, 2027), "hap"))).toEqual([3e6, 3e6, 3e6, 3e6, 3e6, 3e6, 3e6, 3e6, 3e6, 3e6, 0, 0]);
  });
  it("pagar una deuda en el mes en que la venta de su activo ya la paga (o después) no cuenta", () => {
    const u = conDosVentas([pagaHipApto({ mes: 11 })]), c = capitalDelAnio(u, 2027);
    expect(c.usos).toEqual([]);
    expect(c.sinEfecto.map((x) => motivoSinEfecto(x, c))).toEqual(["laPagaLaVenta"]);
    expect(deuda(paraLeerElAnio(u, 2027), "hap")._seVende).toMatchObject({ activoId: "apto", paga: true, mes: 11 });
    expect(deuda(paraLeerElAnio(u, 2027), "hap")._seVende.conCapital).toBeUndefined();
  });
  it("no hay capital antes de la primera venta: una decisión escrita para antes se muestra en el mes de la venta", () => {
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaMes: 6 };
    const c = capitalDelAnio(con([pagaLocal({ mes: 3 })], 2027, u), 2027);
    expect(c.primerMes).toBe(6);
    expect(c.usos[0].mes).toBe(6);
    expect(c.guardadas[0].mes).toBe(3); // lo escrito no se toca
  });
  it("pagar una deuda que ya no está en tus datos (la borraste o la marcaste pagada) no cuenta, y se dice por qué", () => {
    const u = con([pagaLocal()]); u.deu = u.deu.filter((d) => d.id !== "loc");
    const c = capitalDelAnio(u, 2027);
    expect(c.cap.porUsar).toBe(800_000_000);
    expect(c.sinEfecto.map((x) => motivoSinEfecto(x, c))).toEqual(["deudaNoEsta"]);
    const u2 = con([pagaLocal()]); deuda(u2, "loc").pagada = true;
    expect(capitalDelAnio(u2, 2027).usos).toEqual([]);
  });
  it("si en Patrimonio ya no hay venta ese año, no hay capital: las decisiones siguen guardadas pero no cambian nada", () => {
    const u = con([pagaLocal(), fondo()]); delete u.inv[0].ventaAnio; delete u.inv[0].ventaMes; delete u.inv[0].ventaPrecio;
    const c = capitalDelAnio(u, 2027), uv = paraLeerElAnio(u, 2027);
    expect(c.ventas).toEqual([]); expect(c.usos).toEqual([]);
    expect(c.sinEfecto.map((x) => motivoSinEfecto(x, c))).toEqual(["sinVenta", "sinVenta"]);
    expect(derivadas(uv)).toEqual([]);
    expect((uv.deu || u.deu).some((d) => d._seVende)).toBe(false);
    expect(usosGuardados(u, 2027).length).toBe(2);
  });
  it("lo pagado con el capital de un año no lo vuelve a pagar una venta de un año posterior", () => {
    const u = con([{ id: "u4", tipo: "deuda", ref: "id:hap", nombre: "Hipoteca apartamento", monto: 200_000_000, saldo: 200_000_000, mes: 5 }]);
    u.inv[1] = { ...u.inv[1], ventaAnio: 2028, ventaMes: 2, ventaPrecio: 1_200_000_000 };
    const apto = ventasPlaneadas(u).find((v) => v.activoId === "apto");
    expect([apto.pagoDeudas, apto.disponible]).toEqual([0, 1_200_000_000]);
    // La cuota se acaba en mayo de 2027 (gana lo que pasa primero), y en 2028 no vuelve.
    const d = deuda(paraLeerElAnio(u, 2028), "hap");
    expect(d._seVende).toMatchObject({ conCapital: true, anio: 2027, mes: 5 });
    expect(cuotas(d, 2028)).toEqual(Array(12).fill(0));
  });
});

describe("lo que se guarda", () => {
  it("las decisiones van en usosCapital[año]; reemplazar un año no toca los demás y un año vacío no se guarda", () => {
    const u = cuenta();
    expect(usosParaGuardar(u, 2027, [pagaLocal()])).toEqual({ 2027: [pagaLocal()] });
    const dos = usosParaGuardar({ usosCapital: { 2026: [fondo()] } }, 2027, [pagaLocal()]);
    expect(dos).toEqual({ 2026: [fondo()], 2027: [pagaLocal()] });
    expect(usosParaGuardar({ usosCapital: dos }, 2027, [])).toEqual({ 2026: [fondo()] });
    expect(usosParaGuardar({ usosCapital: { 2027: [pagaLocal()] } }, 2027, [])).toBeUndefined();
    expect(aniosConUsos({ usosCapital: dos })).toEqual([2026, 2027]);
  });
  it("lo que el motor le anota a una decisión al leerla no se guarda", () => {
    const c = capitalDelAnio(con([pagaLocal()]), 2027);
    expect(c.usos[0]).toMatchObject({ completa: true, abonadoAntes: 0 });
    expect(usosParaGuardar({}, 2027, c.usos)[2027][0]).toEqual(pagaLocal());
  });
  it("guardar una decisión nueva no cambia las que no se tocaron, aunque la pantalla las muestre con el mes ajustado", () => {
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaMes: 6 }; // la venta es en junio; la decisión decía marzo
    const c = capitalDelAnio(con([pagaLocal({ mes: 3 })], 2027, u), 2027);
    const sinTocar = c.usos.map(({ deVenta, completa, abonadoAntes, ...x }) => x); // eslint-disable-line no-unused-vars
    const guardado = usosAlGuardar(c, [...sinTocar, fondo()]);
    expect(guardado).toEqual([pagaLocal({ mes: 3 }), fondo()]);
    // Cambiarla sí guarda lo que la persona confirmó.
    expect(usosAlGuardar(c, [{ ...sinTocar[0], mes: 8 }])).toEqual([pagaLocal({ mes: 8 })]);
    // Quitarla la quita.
    expect(usosAlGuardar(c, [])).toEqual([]);
  });
  it("una decisión guardada que hoy no cuenta no se pierde al guardar otra", () => {
    const u = con([pagaLocal(), fondo()]); u.deu = u.deu.filter((d) => d.id !== "loc");
    const c = capitalDelAnio(u, 2027);
    expect(c.usos.map((x) => x.id)).toEqual(["u2"]);
    const lista = [...c.usos.map(({ deVenta, completa, abonadoAntes, ...x }) => x), alLote()]; // eslint-disable-line no-unused-vars
    expect(usosAlGuardar(c, lista).map((x) => x.id)).toEqual(["u2", "u3", "u1"]);
  });
  it("una deuda se guarda por su identificador, no por su posición: borrar otra deuda no cambia cuál se paga", () => {
    expect(clavesDeDeudas([{ id: "a" }, { n: "Sin Id" }, { nombre: "sin id" }, { n: "Otra" }])).toEqual(["id:a", "n:sin id", "n:sin id#2", "n:otra"]);
    const u = con([pagaLocal()]); u.deu = u.deu.filter((d) => d.id !== "car");
    expect(deuda(paraLeerElAnio(u, 2027), "loc")._seVende).toMatchObject({ conCapital: true });
    expect(deuda(paraLeerElAnio(u, 2027), "hap")._seVende).toBeUndefined();
  });
  it("nada de la lectura se guarda: sin marcas y sin el ingreso que solo existe al leer", () => {
    const u = con([pagaLocal(), fondo(), alLote()]), uv = paraLeerElAnio(u, 2027);
    expect(JSON.stringify(uv)).toMatch(/_delCapital/);
    expect(sinMarcasDeLectura(uv)).toEqual(u);
    expect(JSON.stringify(sinMarcasDeLectura(uv))).not.toMatch(/_seVende|_delCapital|_delAnio|_ventasPlan/);
    // Editar otro ingreso de la misma lista (como hace Ingresos) no guarda la renta del capital ni la marca de venta.
    const editada = sinMarcasDeLectura({ ...uv, ingresos: uv.ingresos.map((i) => (i.id === "sal" ? { ...i, mensual: 16_000_000 } : i)) });
    expect(editada.ingresos.map((i) => [i.id, i.mensual])).toEqual([["sal", 16_000_000], ["arr", 9_000_000], ["arr2", 4_000_000]]);
    expect(sinMarcasDeLectura(u)).toBe(u); // sin nada que quitar, el mismo objeto
    // Leer dos veces da lo mismo (no se acumulan renglones).
    expect(paraLeerElAnio(uv, 2027)).toEqual(uv);
  });
  it("los datos crudos no cambian al leer", () => {
    const u = con([pagaLocal(), fondo()]), copia = JSON.parse(JSON.stringify(u));
    paraLeerElAnio(u, 2027); capitalDelAnio(u, 2027);
    expect(u).toEqual(copia);
  });
});

describe("el cuadro de «Resultado»", () => {
  const alGuardar = () => {};
  it("en el año en curso, sin decisiones: pregunta qué hacer con lo que queda y ofrece las tres opciones, sin repetir la tabla", () => {
    const html = pinta(paraLeerElAnio(cuenta(), 2027), { onUsos: alGuardar });
    expect(html).toContain("Lo que vendes en 2027, según Patrimonio");
    expect(html).toContain("= Te queda de capital disponible");
    expect(html).toContain("¿Qué haces con los $800.000.000 que te quedan por usar?");
    ["Pagar una deuda", "Invertir en algo que ya tienes", "Crear una inversión nueva"].forEach((t) => expect(html).toContain(t));
    expect(html).not.toContain("Tu capital en 2027, mes a mes");
    expect(html).toContain("El capital no es un ingreso del mes: no entra en el mes a mes de esta página.");
    expect(html).not.toContain("«Tu mes»");
  });
  it("el impuesto por vender se dice antes de repartir, como estimado", () => {
    const html = pinta(paraLeerElAnio(cuenta(), 2027), { onUsos: alGuardar });
    // (1.237.000.000 − 900.000.000) × 15 % = 50.550.000
    expect(html).toContain("Por estas ventas pagarías cerca de $50.550.000 de impuesto (ganancia ocasional) en 2028");
    expect(html).toContain("Es un estimado; valídalo con tu contador.");
  });
  it("con decisiones: el capital mes a mes, cada decisión con sus botones y lo que queda por usar", () => {
    const html = pinta(paraLeerElAnio(con([pagaLocal(), fondo(), alLote()]), 2027), { onUsos: alGuardar });
    const orden = ["Tu capital en 2027, mes a mes", "Te llega la venta de Casa de prueba", "Pagas Crédito local. Su cuota deja de salir desde marzo.", "Inviertes más en Lote de prueba.",
      "Creas la inversión Fondo de prueba. Te paga $3.500.000 al mes desde octubre.", "te quedan $50.000.000", "= Por usar al terminar 2027", "¿Qué haces con los $50.000.000 que te quedan por usar?"];
    const pos = orden.map((t) => html.indexOf(t));
    expect(pos.every((p) => p >= 0)).toBe(true);
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
    expect(cuantas(html, ">Cambiar<")).toBe(3); expect(cuantas(html, ">Quitar<")).toBe(3);
  });
  it("con todo el capital decidido lo dice, y si se decide más de lo que llega, también", () => {
    expect(pinta(paraLeerElAnio(con([pagaLocal(), fondo({ monto: 500_000_000 })]), 2027), { onUsos: alGuardar })).toContain("Ya decidiste qué hacer con todo tu capital.");
    const pasado = pinta(paraLeerElAnio(con([pagaLocal(), fondo({ monto: 600_000_000 })]), 2027), { onUsos: alGuardar });
    expect(pasado).toContain("Decidiste $100.000.000 más de lo que te llega.");
    expect(pasado).toContain("= Te faltan en 2027");
  });
  it("en otro año (sin onUsos) lo decidido se muestra sin botones; sin decisiones, solo las ventas", () => {
    const html = pinta(paraLeerElAnio(con([pagaLocal(), fondo()]), 2027));
    expect(html).toContain("Tu capital en 2027, mes a mes");
    expect(html).toContain("Pagas Crédito local.");
    expect(html).not.toContain(">Cambiar<"); expect(html).not.toContain("¿Qué haces con");
    const sin = pinta(paraLeerElAnio(cuenta(), 2027));
    expect(sin).toContain("= Te queda de capital disponible");
    expect(sin).not.toContain("mes a mes"); expect(sin).not.toContain("¿Qué haces con");
  });
  it("una decisión que hoy no cuenta se dice, con el porqué y con «Quitar»; no se esconde", () => {
    const u = con([pagaLocal(), fondo()]); u.deu = u.deu.filter((d) => d.id !== "loc");
    const html = pinta(paraLeerElAnio(u, 2027), { onUsos: alGuardar });
    expect(html).toContain('data-testid="capital-sin-efecto"');
    expect(html).toContain("Una decisión con tu capital hoy no cuenta:");
    expect(html).toContain("Pagar Crédito local · $300.000.000 en marzo");
    expect(html).toContain("esa deuda ya no está entre tus deudas por pagar");
    expect(html).toContain('aria-label="Quitar Crédito local"');
  });
  it("si ya no hay venta ese año pero quedaron decisiones guardadas, el cuadro lo dice en vez de desaparecer", () => {
    const u = con([fondo()]); delete u.inv[0].ventaAnio;
    const html = pinta(paraLeerElAnio(u, 2027), { onUsos: alGuardar });
    expect(html).toContain("Tu capital en 2027");
    expect(html).toContain("Tienes una decisión guardada con el capital de 2027, pero en Patrimonio ya no hay nada escrito para vender ni que venza en 2027: no hay capital, y hoy no cuenta.");
    expect(html).toContain("Crear la inversión Fondo de prueba · $350.000.000 en octubre");
    expect(html).toContain("Si vuelves a escribir la venta en Patrimonio, vuelven a contar tal como las dejaste.");
    expect(html).not.toContain("Lo que vendes en 2027");
    // Con varias, el motivo se dice una sola vez.
    const varias = con([fondo(), pagaLocal(), alLote()]); delete varias.inv[0].ventaAnio;
    const htmlVarias = pinta(paraLeerElAnio(varias, 2027), { onUsos: alGuardar });
    expect(htmlVarias).toContain("Tienes 3 decisiones guardadas con el capital de 2027");
    expect(cuantas(htmlVarias, "ya no hay nada escrito para vender")).toBe(1);
    expect(cuantas(htmlVarias, ">Quitar<")).toBe(3);
    // Sin ventas ni decisiones, no hay cuadro.
    expect(pinta(paraLeerElAnio({ ...cuenta(), inv: [] }, 2027), { onUsos: alGuardar })).toBe("");
  });
  it("una venta que alcanza justo para su deuda no deja capital: el cuadro no pregunta qué hacer con él", () => {
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaPrecio: 437_000_000 };
    const html = pinta(paraLeerElAnio(u, 2027), { onUsos: alGuardar });
    expect(html).toContain("= Te queda de capital disponible");
    expect(html).not.toContain("¿Qué haces con"); expect(html).not.toContain("Ya decidiste qué hacer con todo tu capital");
    expect(html).not.toContain('data-testid="capital-del-anio"');
  });
  it("dice lo que el impuesto estimado todavía no cuenta, y el tipo de renta no promete estimar el impuesto", () => {
    const c = capitalDelAnio(cuenta(), 2027);
    const html = pinta(paraLeerElAnio(cuenta(), 2027), { onUsos: alGuardar });
    expect(html).toContain("El impuesto estimado del año todavía no cuenta la renta de lo que inviertes.");
    // En «Año entrante» el formulario dice para qué sirve el tipo de renta; aquí se le pasa otro texto.
    const abierto = (extra) => renderToStaticMarkup(React.createElement(UsarCapital, { año: 2027, ventas: c.ventas, usos: c.usos, deudasParaPagar: c.deudasParaPagar, siguen: c.siguen, fu: { tipo: "invierte", mes: 1, monto: "1000", nombre: "x", rentaModo: "pct", rentaPct: "12" }, setFu: () => {}, ...extra }));
    expect(abierto({})).toContain("Sirve para estimar el impuesto.");
    expect(abierto({ notaTipoRenta: "Con ese tipo se ve en Ingresos." })).not.toContain("Sirve para estimar el impuesto.");
  });
  it("la venta dice cuando su deuda ya se paga antes con el capital", () => {
    const u = cuenta(); u.inv[1] = { ...u.inv[1], ventaAnio: 2027, ventaMes: 11, ventaPrecio: 1_200_000_000 };
    const html = pinta(paraLeerElAnio(con([{ id: "u4", tipo: "deuda", ref: "id:hap", nombre: "Hipoteca apartamento", monto: 200_000_000, saldo: 200_000_000, mes: 3 }], 2027, u), 2027), { onUsos: alGuardar });
    expect(html).toContain("«Hipoteca apartamento» ya la pagas antes con tu capital: esta venta no la descuenta.");
  });
});

// Revisión independiente del PR 278: lo que la persona registra después en Deudas (lo normal cuando el pago ya ocurrió) no
// puede hacer que esa plata vuelva a aparecer como capital por usar.
describe("registrar en Deudas lo que la venta o el capital ya pagó", () => {
  const hoy = new Date("2027-01-15T12:00:00");
  it("marcar como pagada, en el mes de la venta o después, la deuda que esa venta paga: el capital disponible no sube", () => {
    const u = cuenta(); u.deu[0] = marcarPagada(u.deu[0], 1, 2027, hoy);
    expect(u.deu[0]).toMatchObject({ pagada: true, mt: 0, saldoAlPagar: 437_000_000 });
    const [v] = ventasPlaneadas(u);
    expect([v.pagoDeudas, v.disponible]).toEqual([437_000_000, 800_000_000]);
    expect(capitalDelAnio(u, 2027).cap.porUsar).toBe(800_000_000);
    // La deuda ya marcada termina cuando dice su propia fecha: la lectura no le pone otra.
    expect(deuda(paraLeerElAnio(u, 2027), "hip")._seVende).toBeUndefined();
    // Marcada dos meses después de la venta: igual.
    const u2 = cuenta(); u2.deu[0] = marcarPagada(u2.deu[0], 3, 2027, hoy);
    expect(ventasPlaneadas(u2)[0].disponible).toBe(800_000_000);
  });
  it("si se pagó ANTES de la venta (con otra plata), la venta no la descuenta", () => {
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaMes: 6 }; u.deu[0] = marcarPagada(u.deu[0], 3, 2027, hoy);
    expect([ventasPlaneadas(u)[0].pagoDeudas, ventasPlaneadas(u)[0].disponible]).toEqual([0, 1_237_000_000]);
    // Y la pagada meses antes, en un año anterior, tampoco.
    const u2 = cuenta(); u2.deu[0] = marcarPagada(u2.deu[0], 6, 2026, new Date("2026-06-20T12:00:00"));
    expect(ventasPlaneadas(u2)[0].disponible).toBe(1_237_000_000);
  });
  it("«¿en qué mes pagaste la última cuota?»: el mes anterior a la venta también cuenta como pagada con la venta, aunque sea de otro año o se marque al año siguiente", () => {
    // Venta en marzo, última cuota en febrero (la del mes de la venta ya no se cobra).
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaMes: 3 }; u.deu[0] = marcarPagada(u.deu[0], 2, 2027, hoy);
    expect(ventasPlaneadas(u)[0].disponible).toBe(800_000_000);
    // Venta en enero de 2027, última cuota en diciembre de 2026.
    const u2 = cuenta(); u2.deu[0] = marcarPagada(u2.deu[0], 12, 2026, new Date("2026-12-20T12:00:00"));
    expect(ventasPlaneadas(u2)[0].disponible).toBe(800_000_000);
    // Venta en diciembre de 2026, marcada en enero de 2027 (la ventana solo ofrece meses del año en curso).
    const u3 = cuenta(); u3.inv[0] = { ...u3.inv[0], ventaAnio: 2026, ventaMes: 12 }; u3.deu[0] = marcarPagada(u3.deu[0], 1, 2027, hoy);
    expect(ventasPlaneadas(u3)[0].disponible).toBe(800_000_000);
    // Y el cuadro dice lo que está suponiendo.
    const html = pinta(paraLeerElAnio(u, 2027), { onUsos: () => {} });
    expect(html).toContain("«Hipoteca casa» ya está marcada como pagada en Deudas: se toma como pagada con esta venta ($437.000.000).");
  });
  it("si la dejó en cero un abono registrado en Deudas (sin «Marcar pagada»), cuenta igual, con el saldo que tenía antes de ese abono", () => {
    const u = cuenta();
    u.deu[0] = { ...u.deu[0], mt: 0, pagada: true, pagadaMes: 1, pagadaAnio: 2027, hastaMes: 1, hastaAnio: 2027, abonos: [{ id: "ab", año: 2027, mes: 1, monto: 437_000_000, saldoAntes: 437_000_000, saldoDespues: 0 }] };
    expect([ventasPlaneadas(u)[0].pagoDeudas, ventasPlaneadas(u)[0].disponible]).toEqual([437_000_000, 800_000_000]);
  });
  it("una venta que no alcanza para una deuda ya marcada como pagada no dice que esa deuda «sigue con su cuota»", () => {
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaPrecio: 400_000_000 }; u.deu[0] = marcarPagada(u.deu[0], 1, 2027, hoy);
    const html = pinta(paraLeerElAnio(u, 2027), { onUsos: () => {} });
    expect(html).not.toContain("esa deuda sigue con su cuota");
  });
  it("marcar como pagada la deuda que decidiste pagar con tu capital: la decisión sigue contando y esa plata no vuelve a quedar por usar", () => {
    const u = con([pagaLocal()]); u.deu[2] = marcarPagada(u.deu[2], 3, 2027, hoy);
    const c = capitalDelAnio(u, 2027);
    expect(c.cap).toEqual({ disponible: 800_000_000, usado: 300_000_000, porUsar: 500_000_000 });
    expect(c.sinEfecto).toEqual([]);
    expect(c.usos[0]).toMatchObject({ id: "u1", completa: true, saldo: 300_000_000 });
    // Ya no se ofrece para pagar, y su cuota termina en el mes en que dijiste que la pagaste.
    expect(c.deudasParaPagar.map((d) => d.key)).not.toContain("id:loc");
    const d = deuda(paraLeerElAnio(u, 2027), "loc");
    expect(d._seVende).toBeUndefined();
    expect(cuotas(d)).toEqual([4e6, 4e6, 4e6, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
  it("si la marcaste pagada antes de que hubiera capital, esa decisión no cuenta", () => {
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaMes: 6 };
    const conUso = con([pagaLocal({ mes: 7 })], 2027, u); conUso.deu[2] = marcarPagada(conUso.deu[2], 3, 2027, hoy);
    const c = capitalDelAnio(conUso, 2027);
    expect(c.usos).toEqual([]);
    expect(c.sinEfecto.map((x) => motivoSinEfecto(x, c))).toEqual(["deudaNoEsta"]);
  });
  it("la decisión sigue contando si la deuda se marca pagada con la última cuota el mes anterior, o al año siguiente", () => {
    // Venta y decisión en marzo; última cuota en febrero.
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaMes: 3 };
    const a = con([pagaLocal({ mes: 3 })], 2027, u); a.deu[2] = marcarPagada(a.deu[2], 2, 2027, hoy);
    expect(capitalDelAnio(a, 2027).cap.usado).toBe(300_000_000);
    // Decisión en 2027, marcada pagada en enero de 2028.
    const b = con([pagaLocal()]); b.deu[2] = marcarPagada(b.deu[2], 1, 2028, new Date("2028-01-10T12:00:00"));
    expect(capitalDelAnio(b, 2027).cap).toEqual({ disponible: 800_000_000, usado: 300_000_000, porUsar: 500_000_000 });
  });
  it("el formulario avisa si en Deudas ya registraste un abono a esa deuda este año", () => {
    const u = cuenta(); u.deu[2] = { ...u.deu[2], abonos: [{ id: "ab1", año: 2027, mes: 3, monto: 50_000_000 }, { id: "ab0", año: 2026, mes: 9, monto: 10_000_000 }] };
    const c = capitalDelAnio(u, 2027);
    expect(c.deudasParaPagar.find((d) => d.key === "id:loc").yaAbonado).toEqual([{ mes: 3, monto: 50_000_000 }]);
    const form = (ref) => renderToStaticMarkup(React.createElement(UsarCapital, { año: 2027, ventas: c.ventas, usos: c.usos, deudasParaPagar: c.deudasParaPagar, siguen: c.siguen, fu: { tipo: "deuda", mes: 1, monto: "", ref }, setFu: () => {} }));
    expect(form("id:loc")).toContain("En Deudas ya registraste un abono a esta deuda: $50.000.000 en marzo de 2027. Eso sale de tu mes, no de este capital. Si es el mismo pago, quítalo en Deudas para no contarlo dos veces.");
    expect(form("id:car")).not.toContain("ya registraste");
  });
});

describe("«pagarla completa» sigue siendo pagarla completa", () => {
  const enDolares = () => { const u = cuenta(); u.deu.push({ id: "usd", n: "Crédito en dólares", mt: 10_000, pg: 200, ts: 8, moneda: "USD" }); return u; };
  const pagaUsd = (extra = {}) => ({ id: "u5", tipo: "deuda", ref: "id:usd", nombre: "Crédito en dólares", monto: 40_000_000, saldo: 40_000_000, mes: 4, todo: true, ...extra });
  it("una deuda en dólares pagada completa sigue pagada cuando sube la TRM, y usa lo que cueste ese día", () => {
    const u = con([pagaUsd()], 2027, enDolares());
    expect(capitalDelAnio(u, 2027).usos[0]).toMatchObject({ monto: 40_000_000, completa: true });
    const sube = { ...u, trm: 4100 }, c = capitalDelAnio(sube, 2027);
    expect(c.usos[0]).toMatchObject({ monto: 41_000_000, saldo: 41_000_000, completa: true });
    expect(c.cap.usado).toBe(41_000_000);
    expect(deuda(paraLeerElAnio(sube, 2027), "usd")._seVende).toMatchObject({ conCapital: true, mes: 4 });
    // Cuando baja, no usa más de lo que la deuda debe.
    expect(capitalDelAnio({ ...u, trm: 3900 }, 2027).cap.usado).toBe(39_000_000);
    // Lo guardado no cambia con la TRM.
    expect(usosGuardados(sube, 2027)).toEqual([pagaUsd()]);
  });
  it("un abono (sin «pagarla completa») conserva su monto: si el saldo sube, deja de completarla", () => {
    const u = con([pagaUsd({ todo: undefined })], 2027, enDolares());
    expect(capitalDelAnio({ ...u, trm: 4100 }, 2027).usos[0]).toMatchObject({ monto: 40_000_000, completa: false });
  });
  it("solo el ÚLTIMO pago a una deuda puede ser «el resto»: un pago anterior marcado así vale por su monto", () => {
    // 200 en mayo (fijo) y después se agregan 100 en febrero que completan la suma: febrero no es el último.
    const raro = con([pagaLocal({ id: "m", monto: 200_000_000, mes: 5 }), pagaLocal({ id: "f", monto: 100_000_000, mes: 2, todo: true })]);
    expect([...pagosQueSonElResto(usosGuardados(raro, 2027))]).toEqual([]);
    const c = capitalDelAnio(raro, 2027);
    expect(c.usos.map((x) => [x.id, x.mes, x.monto, x.completa])).toEqual([["f", 2, 100_000_000, false], ["m", 5, 200_000_000, true]]);
    expect(c.cap).toEqual({ disponible: 800_000_000, usado: 300_000_000, porUsar: 500_000_000 });
    expect(cuotas(deuda(paraLeerElAnio(raro, 2027), "loc"))).toEqual([4e6, 4e6, 4e6, 4e6, 0, 0, 0, 0, 0, 0, 0, 0]);
    // 100 en febrero (fijo) y el resto en mayo: mayo sí es el último.
    const bien = con([pagaLocal({ id: "f", monto: 100_000_000, mes: 2 }), pagaLocal({ id: "m", monto: 200_000_000, mes: 5, todo: true })]);
    expect([...pagosQueSonElResto(usosGuardados(bien, 2027))]).toEqual(["m"]);
    deuda(bien, "loc").mt = 310_000_000;
    expect(capitalDelAnio(bien, 2027).usos.map((x) => [x.id, x.monto, x.completa])).toEqual([["f", 100_000_000, false], ["m", 210_000_000, true]]);
    // Dos pagos el mismo mes: el resto es el que quedó de último en la lista.
    expect([...pagosQueSonElResto([pagaLocal({ id: "a", mes: 4, todo: true }), pagaLocal({ id: "b", mes: 4 })])]).toEqual([]);
    expect([...pagosQueSonElResto([pagaLocal({ id: "a", mes: 4 }), pagaLocal({ id: "b", mes: 4, todo: true })])]).toEqual(["b"]);
  });
  it("el formulario solo marca «el resto» en el último pago a esa deuda", () => {
    // Se comprueba en el navegador (no hay clics en estas pruebas); aquí, que la regla esté escrita como se usa.
    const fuente = readFileSync("src/components/AjustaAnio.jsx", "utf8");
    expect(fuente).toContain("d.saldo > 0 && esElUltimo && monto >= faltaDe(d) - 1 ? { todo: true } : {}");
  });
  it("después de un abono anterior, «pagarla completa» paga lo que falta", () => {
    const u = con([pagaLocal({ monto: 100_000_000 }), pagaLocal({ id: "u1b", monto: 200_000_000, mes: 7, todo: true })]);
    deuda(u, "loc").mt = 320_000_000; // el saldo escrito subió
    const c = capitalDelAnio(u, 2027);
    expect(c.usos.map((x) => [x.id, x.monto, x.completa])).toEqual([["u1", 100_000_000, false], ["u1b", 220_000_000, true]]);
  });
  it("para la venta del activo de esa deuda, «pagarla completa» antes de vender la deja pagada aunque el saldo haya cambiado", () => {
    const u = cuenta(); u.inv[1] = { ...u.inv[1], ventaAnio: 2027, ventaMes: 11, ventaPrecio: 1_200_000_000 };
    const conUso = con([{ id: "u4", tipo: "deuda", ref: "id:hap", nombre: "Hipoteca apartamento", monto: 200_000_000, saldo: 200_000_000, mes: 3, todo: true }], 2027, u);
    deuda(conUso, "hap").mt = 210_000_000;
    const apto = ventasPlaneadas(conUso).find((v) => v.activoId === "apto");
    expect([apto.pagoDeudas, apto.disponible, apto.deudas[0].pagadaAntes]).toEqual([0, 1_200_000_000, true]);
    expect(capitalDelAnio(conUso, 2027).cap.usado).toBe(210_000_000);
  });
});

describe("lo pagado con el capital de un año cuenta en los años siguientes", () => {
  it("un abono de 2027 y el resto en 2028: en 2028 la deuda queda pagada (no empieza otra vez con el saldo entero)", () => {
    const u = cuenta(); u.inv[1] = { ...u.inv[1], ventaAnio: 2028, ventaMes: 1, ventaPrecio: 1_200_000_000 }; u.deu = u.deu.filter((d) => d.id !== "hap");
    const conUsos = { ...u, usosCapital: { 2027: [pagaLocal({ monto: 100_000_000 })], 2028: [pagaLocal({ id: "u9", monto: 200_000_000, mes: 2 })] } };
    const c28 = capitalDelAnio(conUsos, 2028);
    expect(c28.deudasParaPagar.find((d) => d.key === "id:loc").saldo).toBe(200_000_000);
    expect(c28.usos[0]).toMatchObject({ id: "u9", saldo: 200_000_000, completa: true });
    const d = deuda(paraLeerElAnio(conUsos, 2028), "loc");
    expect(d._seVende).toMatchObject({ conCapital: true, anio: 2028, mes: 2 });
    expect(cuotas(d, 2028)).toEqual([4e6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
  it("muchos años con decisiones no disparan el costo (cada año se calcula una sola vez)", () => {
    const u = cuenta(); u.inv = []; u.usosCapital = {};
    for (let y = 2027; y <= 2046; y++) {
      u.inv.push({ id: "a" + y, n: "Activo " + y, tp: "Real Estate", va: 500_000_000, vc: 400_000_000, ventaAnio: y, ventaMes: 2, ventaPrecio: 500_000_000 });
      u.usosCapital[y] = [pagaLocal({ id: "p" + y, monto: 10_000_000, mes: 3 }), fondo({ id: "i" + y, monto: 100_000_000 })];
    }
    const t0 = Date.now(); const uv = paraLeerElAnio(u, 2046); const ms = Date.now() - t0;
    expect(derivadas(uv).length).toBe(20);
    expect(capitalDelAnio(u, 2046).deudasParaPagar.find((d) => d.key === "id:loc").saldo).toBe(300_000_000 - 19 * 10_000_000);
    expect(ms).toBeLessThan(1500);
  });
  it("una deuda pagada completa con el capital de 2027 no se vuelve a ofrecer en 2028", () => {
    const u = con([pagaLocal()]); u.inv[1] = { ...u.inv[1], ventaAnio: 2028, ventaMes: 1, ventaPrecio: 1_200_000_000 };
    expect(capitalDelAnio(u, 2027).deudasParaPagar.map((d) => d.key)).toContain("id:loc");
    // En 2028 quedan el crédito del carro y la hipoteca del apartamento (que paga la venta de 2028); la del local ya no.
    expect(capitalDelAnio(u, 2028).deudasParaPagar.map((d) => d.key)).toEqual(["id:car", "id:hap"]);
  });
});

describe("una decisión que apunta a algo que ya no está o que cambió", () => {
  it("invertirle a un activo que se borró de Patrimonio no cuenta: el capital vuelve a quedar por usar y se dice por qué", () => {
    const u = con([alLote({ renta: 1_000_000, rentaDesde: 6 }), fondo()]); u.inv = u.inv.filter((a) => a.id !== "lote");
    const c = capitalDelAnio(u, 2027);
    expect(c.usos.map((x) => x.id)).toEqual(["u2"]);
    expect(c.sinEfecto.map((x) => [x.id, motivoSinEfecto(x, c)])).toEqual([["u3", "activoNoEsta"]]);
    expect(c.cap.porUsar).toBe(450_000_000);
    expect(derivadas(paraLeerElAnio(u, 2027)).map((r) => r.id)).toEqual(["cap:u2"]);
    expect(pinta(paraLeerElAnio(u, 2027), { onUsos: () => {} })).toContain("ese activo ya no está en Patrimonio");
  });
  it("al cambiar una decisión, su activo está en la lista aunque ahora se venda después", () => {
    const u = con([{ id: "u6", tipo: "aporta", activoId: "apto", nombre: "Apartamento de prueba", monto: 100_000_000, mes: 3, renta: 500_000, rentaDesde: 3 }]);
    u.inv[1] = { ...u.inv[1], ventaAnio: 2027, ventaMes: 11, ventaPrecio: 1_200_000_000 };
    const c = capitalDelAnio(u, 2027);
    expect(c.usos.map((x) => x.id)).toEqual(["u6"]); // sigue contando: la inversión es antes de la venta
    expect(c.siguen.map((a) => a.id)).toEqual(["lote"]); // para una decisión nueva ya no se ofrece
    const html = renderToStaticMarkup(React.createElement(UsarCapital, { año: 2027, ventas: c.ventas, usos: c.usos, deudasParaPagar: c.deudasParaPagar, siguen: c.siguen, fu: { ...c.usos[0], rentaModo: "valor" }, setFu: () => {} }));
    expect(html).toMatch(/<option value="apto" selected="">Apartamento de prueba<\/option>/);
  });
  it("al cambiar un abono, su deuda está en la lista aunque el resto lo pague una venta posterior", () => {
    const u = cuenta(); u.inv[1] = { ...u.inv[1], ventaAnio: 2027, ventaMes: 11, ventaPrecio: 1_200_000_000 };
    const conUso = con([{ id: "u4", tipo: "deuda", ref: "id:hap", nombre: "Hipoteca apartamento", monto: 50_000_000, saldo: 200_000_000, mes: 3 }], 2027, u);
    const c = capitalDelAnio(conUso, 2027);
    const html = renderToStaticMarkup(React.createElement(UsarCapital, { año: 2027, ventas: c.ventas, usos: c.usos, deudasParaPagar: c.deudasParaPagar, siguen: c.siguen, fu: { ...c.usos[0] }, setFu: () => {} }));
    expect(html).toMatch(/<option value="id:hap" selected="">Hipoteca apartamento/);
    // Para una decisión nueva esa deuda no se ofrece (el resto lo paga la venta).
    const nueva = renderToStaticMarkup(React.createElement(UsarCapital, { año: 2027, ventas: c.ventas, usos: c.usos, deudasParaPagar: c.deudasParaPagar, siguen: c.siguen, fu: { tipo: "deuda", mes: 1, monto: "", ref: "" }, setFu: () => {} }));
    expect(nueva).not.toContain('value="id:hap"');
  });
});

describe("la misma plata no se cuenta dos veces", () => {
  it("si Patrimonio ya dice que este año le inviertes a ese activo, el formulario lo avisa al elegirlo", () => {
    const u = cuenta(); u.inv[2] = { ...u.inv[2], aportes: [{ id: "ap_1", año: 2027, mes: 11, monto: 437_000_000 }, { id: "ap_0", año: 2026, mes: 5, monto: 10_000_000 }] };
    const c = capitalDelAnio(u, 2027);
    expect(c.siguen).toEqual([{ id: "apto", nombre: "Apartamento de prueba" }, { id: "lote", nombre: "Lote de prueba", yaAnotado: [{ mes: 11, monto: 437_000_000 }] }]);
    const form = (activoId) => renderToStaticMarkup(React.createElement(UsarCapital, { año: 2027, ventas: c.ventas, usos: c.usos, deudasParaPagar: c.deudasParaPagar, siguen: c.siguen, fu: { tipo: "aporta", mes: 1, monto: "", activoId }, setFu: () => {} }));
    expect(form("lote")).toContain("En Patrimonio ya tienes anotado invertirle a este activo $437.000.000 en noviembre de 2027. Eso sale de tu mes, no de este capital. Si es la misma plata, quítalo en Patrimonio para no contarla dos veces.");
    expect(form("apto")).not.toContain("ya tienes anotado");
    expect(form("")).not.toContain("ya tienes anotado");
  });
});

describe("la misma pantalla en «Año entrante» y en el año en curso", () => {
  it("UsarCapital lleva su propio formulario cuando nadie se lo maneja, y por defecto muestra la tabla y la nota de «Año entrante»", () => {
    const c = capitalDelAnio(cuenta(), 2027);
    const html = renderToStaticMarkup(React.createElement(UsarCapital, { año: 2027, ventas: c.ventas, usos: c.usos, deudasParaPagar: c.deudasParaPagar, siguen: c.siguen }));
    expect(html).toContain("Tu capital en 2027, mes a mes");
    expect(html).toContain("Te llega la venta de Casa de prueba");
    expect(html).toContain("no entra en «Tu mes»");
    // Con el formulario abierto desde afuera (como hace el paso 2), se pinta.
    const abierto = renderToStaticMarkup(React.createElement(UsarCapital, { año: 2027, ventas: c.ventas, usos: c.usos, deudasParaPagar: c.deudasParaPagar, siguen: c.siguen, fu: { tipo: "deuda", mes: 1, monto: "", ref: "" }, setFu: () => {} }));
    expect(abierto).toContain('data-testid="form-capital"');
    expect(abierto).toContain("Pagar una deuda con tu capital");
    // No ofrece la deuda que ya paga la venta.
    expect(abierto).toContain("Crédito local · debes $300.000.000");
    expect(abierto).not.toContain("Hipoteca casa · debes");
  });
});

describe("«Resultado» del año, completo", () => {
  it("el cuadro del capital sale en el año en curso con sus opciones, y los pagos puntuales de un activo ya vendido no se anuncian como pendientes", async () => {
    const { default: FlujoAnual } = await import("../../src/components/FlujoAnual.jsx");
    const u = cuenta();
    u.gas["Inmueble arrendado"] = [{ c: "Predial casa", m: 7_000_000, frecuencia: "anual", mesPago: 3, activoId: "casa" }, { c: "Predial apartamento", m: 5_000_000, frecuencia: "anual", mesPago: 4, activoId: "apto" }];
    const html = renderToStaticMarkup(React.createElement(FlujoAnual, { user: paraLeerElAnio(con([pagaLocal(), fondo()], 2027, u), 2027), trm: 4000, onCapital: () => {} }));
    expect(html).toContain("Resultado 2027");
    expect(html).toContain("¿Qué haces con los $150.000.000 que te quedan por usar?");
    expect(html).toContain("Creas la inversión Fondo de prueba. Te paga $3.500.000 al mes desde octubre.");
    // La casa se vende en enero: su predial de marzo ya no se paga. El del apartamento, sí.
    expect(html).toContain("Próximos pagos del año");
    expect(html).toContain("Predial apartamento");
    expect(html).not.toContain("Predial casa");
    // Un gasto que se paga varias veces al año sigue en la lista mientras le quede algún pago antes del fin.
    const v = cuenta(); v.inv[0] = { ...v.inv[0], ventaMes: 9 };
    v.gas["Inmueble arrendado"] = [
      { c: "Seguro trimestral casa", m: 1_000_000, frecuencia: "trimestral", mesPago: 11, activoId: "casa" }, // paga feb, may, ago, nov
      { c: "Vigilancia semestral casa", m: 2_000_000, frecuencia: "semestral", mesPago: 10, activoId: "casa" }, // paga abr, oct
      { c: "Impuesto anual casa", m: 3_000_000, frecuencia: "anual", mesPago: 10, activoId: "casa" }, // paga en octubre: después de la venta
    ];
    const conVarios = renderToStaticMarkup(React.createElement(FlujoAnual, { user: paraLeerElAnio(v, 2027), trm: 4000 }));
    expect(conVarios).toContain("Seguro trimestral casa"); expect(conVarios).toContain("Vigilancia semestral casa");
    expect(conVarios).not.toContain("Impuesto anual casa");
    // Sin la función para guardar (otra pantalla que solo muestra), no hay botones.
    const soloVer = renderToStaticMarkup(React.createElement(FlujoAnual, { user: paraLeerElAnio(con([pagaLocal()], 2027, u), 2027), trm: 4000 }));
    expect(soloVer).toContain("Pagas Crédito local.");
    expect(soloVer).not.toContain("¿Qué haces con");
  });
});
