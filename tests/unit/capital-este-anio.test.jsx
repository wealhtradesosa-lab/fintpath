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
} from "../../src/lib/lecturaDelAnio.js";
import { montoDelMes, textoFechaFin, labelVigenciaBadge, totalAnualItem } from "../../src/lib/flowHelpers.js";
import { cuotaDeudaDelMes } from "../../src/lib/flujoMes.js";
import { grupoIngreso } from "../../src/lib/metrics.js";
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
  it("la venta dice cuando su deuda ya se paga antes con el capital", () => {
    const u = cuenta(); u.inv[1] = { ...u.inv[1], ventaAnio: 2027, ventaMes: 11, ventaPrecio: 1_200_000_000 };
    const html = pinta(paraLeerElAnio(con([{ id: "u4", tipo: "deuda", ref: "id:hap", nombre: "Hipoteca apartamento", monto: 200_000_000, saldo: 200_000_000, mes: 3 }], 2027, u), 2027), { onUsos: alGuardar });
    expect(html).toContain("«Hipoteca apartamento» ya la pagas antes con tu capital: esta venta no la descuenta.");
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
    // Sin la función para guardar (otra pantalla que solo muestra), no hay botones.
    const soloVer = renderToStaticMarkup(React.createElement(FlujoAnual, { user: paraLeerElAnio(con([pagaLocal()], 2027, u), 2027), trm: 4000 }));
    expect(soloVer).toContain("Pagas Crédito local.");
    expect(soloVer).not.toContain("¿Qué haces con");
  });
});
