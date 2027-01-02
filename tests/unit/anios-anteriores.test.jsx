// 1-ene-2027 (Santiago: «¿dónde queda entonces el año 2026 como histórico, como años pasados?»).
// «Años anteriores»: el año que pasó queda guardado como cerró y no se mueve más (lib/aniosAnteriores.js). Los datos de Mi
// dinero no llevan año: sin una copia, cada cambio que la persona hace para el año nuevo cambia también el año que pasó.
// Datos inventados.
import { describe, it, expect, vi, afterEach } from "vitest";
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-01-02T15:00:00-05:00")); });
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CLAVES_DEL_ANIO, fotoDelAnio, alGuardarFoto, esFoto, esFotoDe, fotoGuardada, aniosGuardados, aniosDelMenu, conFoto, sinFoto,
  mismaCuenta, copiasParaElAnio, apartadoDe, conApartado, claveApartado, clavesApartadasViejas, firmaDeCuenta, tasaDeFoto, fotoSinTasa, fotoTieneDolares,
  deOtraCuenta, copiaParaRestaurar, alRestaurar,
} from "../../src/lib/aniosAnteriores.js";
import { cuotaDeudaDelMes } from "../../src/lib/flujoMes.js";
import { deudaEnElAnio, marcarPagada } from "../../src/lib/deudaPagada.js";
import { impuestoDelAnioCerrado, impuestoReferenteAlCierre, estimarImpuestoReferente, calibracionReferente, saldoImpuestoDelMes } from "../../src/lib/impuestoReferente.js";
import { paraLeerElAnio } from "../../src/lib/lecturaDelAnio.js";
import { fijarAhora, rangoEfectivo, montoPromedioMensual, totalAnualItem, mesesActivosDelAño } from "../../src/lib/flowHelpers.js";
import { DEFAULT_AG } from "../../src/lib/taxCO.js";
import AnioAnterior, { fechaLarga, horaCorta, fechaYHora } from "../../src/components/AnioAnterior.jsx";
import FlujoAnual from "../../src/components/FlujoAnual.jsx";
import VentasDelAnio from "../../src/components/VentasDelAnio.jsx";
import { TablaCapital } from "../../src/components/AjustaAnio.jsx";
import { capitalDelAnio } from "../../src/lib/lecturaDelAnio.js";

const DIC31 = new Date("2026-12-31T15:00:00-05:00"), ENE2 = new Date("2027-01-02T15:00:00-05:00");
afterEach(() => { vi.setSystemTime(ENE2); });

// Una cuenta con de todo: algo que terminó en 2026, algo que empieza en 2027, una venta escrita para 2027, pagos de una vez
// al año y una deuda que se terminó de pagar en diciembre de 2026.
const cuenta = () => ({
  p: { name: "Cuenta inventada", email: "prueba@ejemplo.com" }, trm: 4000, inflacionPct: 5,
  owners: [{ id: "own_1", name: "Personal", type: "natural" }],
  inv: [
    { id: "casa", n: "Casa de prueba", tp: "Real Estate", va: 1_237_000_000, vc: 900_000_000, ventaAnio: 2027, ventaMes: 8, ventaPrecio: 1_237_000_000, owner: "own_1" },
    { id: "apto", n: "Apartamento de prueba", tp: "Real Estate", va: 1_200_000_000, vc: 700_000_000, owner: "own_1" },
  ],
  ingresos: [
    { id: "sal", nombre: "Salario", mensual: 15_000_000, frecuencia: "mensual", categoria: "Salario", tipo: "fijo", moneda: "COP", owner: "own_1", fiscalCode: "LAB_SALARIO" },
    { id: "arr", nombre: "Arriendo casa", mensual: 9_000_000, frecuencia: "mensual", categoria: "Arriendo", tipo: "fijo", moneda: "COP", owner: "own_1", activoId: "casa", fiscalCode: "NOL_ARRIENDO_INMUEBLE" },
    { id: "con", nombre: "Contrato de enero a agosto", mensual: 5_000_000, frecuencia: "mensual", categoria: "Honorarios", tipo: "fijo", moneda: "COP", owner: "own_1", desdeMes: 1, hastaMes: 8 },
    { id: "hon", nombre: "Honorarios hasta octubre de 2026", mensual: 3_000_000, frecuencia: "mensual", categoria: "Honorarios", tipo: "fijo", moneda: "COP", owner: "own_1", finAnio: 2026, finMes: 10 },
    { id: "nue", nombre: "Ingreso que empieza en marzo de 2027", mensual: 2_000_000, frecuencia: "mensual", categoria: "Honorarios", tipo: "fijo", moneda: "COP", owner: "own_1", desdeAnio: 2027, desdeMes: 3 },
    { id: "pri", nombre: "Prima de diciembre", mensual: 15_000_000, frecuencia: "anual", mesPago: 12, categoria: "Salario", tipo: "fijo", moneda: "COP", owner: "own_1" },
  ],
  gas: {
    Hogar: [
      { c: "Mercado", m: 6_000_000, frecuencia: "mensual", t: "f" },
      { c: "Colegio", m: 3_000_000, frecuencia: "mensual", t: "f", desdeMes: 2, hastaMes: 11 },
      { c: "Seguro del hogar", m: 2_400_000, frecuencia: "anual", mesPago: 12, t: "f" },
    ],
    "Inmueble arrendado": [{ c: "Predial casa", m: 7_000_000, frecuencia: "anual", mesPago: 3, t: "f", activoId: "casa" }],
  },
  deu: [
    { id: "hip", n: "Hipoteca casa", tp: "mortgage", mt: 437_000_000, pg: 5_000_000, ts: 12, la: "casa", owner: "own_1" },
    { id: "pag", n: "Credito pagado en diciembre", tp: "loan", mt: 0, pg: 2_000_000, ts: 14, owner: "own_1", pagada: true, pagadaMes: 12, pagadaAnio: 2026, pagadaEl: "2026-12-20", hastaMes: 12, hastaAnio: 2026, saldoAlPagar: 81_000_000 },
  ],
  // Cosas que NO son «el año que pasó» y no van en la copia.
  futuro10: { escenarios: [{ id: "e1", nombre: "Un escenario" }] }, metas: [{ id: "m1" }],
});
const declaracion = (anoGravable) => ({ tipo: "F210", anoGravable, renglones: { ingresosBrutos: 300e6, ingresosNoConstitutivos: 8e6, rentaExenta25: 30e6, impuestoCalculado: 40e6, retefuente: 30e6, saldoPagar: 10e6 } });
const conDeclaracion = (ano) => { const u = cuenta(); u.owners[0].declaraciones = [declaracion(ano)]; return u; };
const conSociedad = () => {
  const u = cuenta();
  u.owners.push({ id: "own_2", name: "Sociedad de prueba", type: "juridica" });
  u.ingresos.push({ id: "soc", nombre: "Ventas de la sociedad", mensual: 40_000_000, frecuencia: "mensual", categoria: "Negocio", tipo: "fijo", moneda: "COP", owner: "own_2" });
  return u;
};
const redondo = (t) => ({
  porTitular: (t.detalle || []).map((d) => [d.name, Math.round(d.impBruto != null ? d.impBruto : d.impuesto || 0), Math.round(d.reteN || 0)]),
});

/** Lo que «Resultado» calculaba el 31 de diciembre de ese año, con la app cargada ese día (reglas y «hoy» de entonces). */
async function comoSeVeiaEnDiciembre(u, fecha = DIC31) {
  vi.setSystemTime(fecha); vi.resetModules();
  const ref = await import("../../src/lib/impuestoReferente.js");
  const t = ref.estimarImpuestoReferente(u, ref.calibracionReferente(u, { modo: "actual" }));
  const r = { ...redondo(t), saldoPorMes: Array.from({ length: 12 }, (_, i) => Math.round(ref.saldoImpuestoDelMes(t.detalle, u.owners, i + 1))), retencionAnual: Math.round(t.detalle.reduce((s, d) => s + (d.reteN || 0), 0)) };
  vi.setSystemTime(ENE2); vi.resetModules();
  return r;
}
const delCierre = (u, año) => {
  const t = impuestoDelAnioCerrado(u, año);
  return { ...redondo(t), saldoPorMes: Array.from({ length: 12 }, (_, i) => Math.round(saldoImpuestoDelMes(t.detalle, u.owners, i + 1))), retencionAnual: Math.round(t.detalle.reduce((s, d) => s + (d.reteN || 0), 0)) };
};

describe("el impuesto de un año que ya pasó es el que se calculaba al cierre de ese año", () => {
  it("la app cargada en 2027 usa las reglas de 2027; las pruebas de abajo comparan contra la app cargada en diciembre de 2026", () => {
    expect(DEFAULT_AG).toBe(2027);
  });
  it.each([
    ["sin declaración cargada", cuenta],
    ["con la declaración del año anterior (2025) cargada", () => conDeclaracion(2025)],
    ["con una declaración más vieja (2024): se usa el estimado", () => conDeclaracion(2024)],
    ["con una persona y una sociedad", conSociedad],
  ])("%s: visto desde 2027 da lo mismo que se veía el 31 de diciembre de 2026", async (_n, armar) => {
    const enDiciembre = await comoSeVeiaEnDiciembre(armar());
    expect(delCierre(armar(), 2026)).toEqual(enDiciembre);
    expect(enDiciembre.saldoPorMes.reduce((s, x) => s + x, 0) + enDiciembre.retencionAnual).toBeGreaterThan(0);
  });
  it("calcularlo con el «hoy» de 2027 da otra cifra: por eso el año que pasó no se calcula con lo de hoy", () => {
    const u = cuenta();
    const hoy = estimarImpuestoReferente(u, calibracionReferente(u, { modo: "actual" }));
    expect(redondo(hoy)).not.toEqual(redondo(impuestoDelAnioCerrado(u, 2026)));
  });
  it("`impuestoReferenteAlCierre` (la de los escenarios a 10 años de un año anterior) sigue como estaba: no fija las reglas del año", () => {
    const u = cuenta();
    const antes = fijarAhora({ año: 2026, mes: 12 });
    const deReferencia = estimarImpuestoReferente(u, calibracionReferente(u, { modo: "actual", hoy: new Date(2026, 11, 31, 12) }));
    fijarAhora(antes);
    expect(redondo(impuestoReferenteAlCierre(u, 2026))).toEqual(redondo(deReferencia));
    // Con las reglas de 2027 da otra cifra que con las de 2026: son dos cuentas distintas, y esta no debe mover la otra.
    expect(redondo(impuestoReferenteAlCierre(u, 2026))).not.toEqual(redondo(impuestoDelAnioCerrado(u, 2026)));
  });
  it("deja «hoy» como estaba al terminar", () => {
    const u = cuenta();
    const antes = estimarImpuestoReferente(u, calibracionReferente(u, { modo: "actual" })).total;
    impuestoDelAnioCerrado(u, 2026);
    expect(estimarImpuestoReferente(u, calibracionReferente(u, { modo: "actual" })).total).toBe(antes);
  });
  it("cuando 2027 sea el año que pasó (visto desde 2028), también da lo que se veía el 31 de diciembre de 2027", async () => {
    const u = conDeclaracion(2026);
    const enDiciembre = await comoSeVeiaEnDiciembre(u, new Date("2027-12-31T15:00:00-05:00"));
    vi.setSystemTime(new Date("2028-01-02T15:00:00-05:00")); vi.resetModules();
    const ref = await import("../../src/lib/impuestoReferente.js");
    const t = ref.impuestoDelAnioCerrado(u, 2027);
    const visto = { ...redondo(t), saldoPorMes: Array.from({ length: 12 }, (_, i) => Math.round(ref.saldoImpuestoDelMes(t.detalle, u.owners, i + 1))), retencionAnual: Math.round(t.detalle.reduce((s, d) => s + (d.reteN || 0), 0)) };
    vi.resetModules();
    expect(visto).toEqual(enDiciembre);
  });
});

describe("la copia de un año", () => {
  it("lleva lo que lee «Resultado» y lo del impuesto; no lleva planes, escenarios ni lo demás", () => {
    const f = fotoDelAnio(cuenta(), 2026, { hoy: ENE2, trm: 4000 });
    expect(esFoto(f)).toBe(true);
    expect(f.año).toBe(2026); expect(f.guardadoEl).toBe("2027-01-02"); expect(f.trm).toBe(4000); expect(f.copiaDel).toBeUndefined();
    expect(Object.keys(f.datos).sort()).toEqual(["deu", "gas", "inflacionPct", "ingresos", "inv", "owners", "trm"]);
    Object.keys(f.datos).forEach((k) => expect(CLAVES_DEL_ANIO).toContain(k));
    expect(f.datos.futuro10).toBeUndefined(); expect(f.datos.p).toBeUndefined(); expect(f.datos.metas).toBeUndefined();
    expect(f.impuesto.saldoPorMes).toHaveLength(12);
    expect(f.impuesto.porTitular.map((d) => d.name)).toEqual(["Personal"]);
  });
  it("su impuesto es el del cierre de ese año", async () => {
    const enDiciembre = await comoSeVeiaEnDiciembre(cuenta());
    const f = fotoDelAnio(cuenta(), 2026);
    expect(f.impuesto.saldoPorMes.map(Math.round)).toEqual(enDiciembre.saldoPorMes);
    expect(Math.round(f.impuesto.retencionAnual)).toBe(enDiciembre.retencionAnual);
  });
  it("es una copia suelta: cambiar después los datos no la toca", () => {
    const u = cuenta();
    const f = fotoDelAnio(u, 2026), como = JSON.stringify(f);
    u.ingresos[0].mensual = 99_000_000; u.gas.Hogar.push({ c: "Gasto nuevo", m: 1 }); u.deu[0].mt = 1; u.inv.pop(); u.owners[0].name = "Otro";
    expect(JSON.stringify(f)).toBe(como);
  });
  it("sale de los datos guardados, sin las marcas de la lectura del año ni los renglones que solo existen al leer", () => {
    const u = cuenta();
    u.usosCapital = { 2027: [{ id: "u_1", tipo: "invierte", nombre: "Fondo de prueba", monto: 100_000_000, mes: 10, renta: 1_000_000, rentaDesde: 10, cat: "Rendimiento" }] };
    const leido = paraLeerElAnio(u, 2027);
    expect(JSON.stringify(leido)).toMatch(/_delAnio|_seVende|_delCapital/); // la lectura sí trae marcas
    const f = fotoDelAnio(leido, 2026, { hoy: ENE2 });
    expect(JSON.stringify(f)).not.toMatch(/_delAnio|_seVende|_delCapital|_ventasPlan/);
    expect(f).toEqual(fotoDelAnio(u, 2026, { hoy: ENE2 }));
    expect(f.datos.ingresos).toHaveLength(u.ingresos.length);
  });
  it("queda igual después de guardarse y volver a cargarse (JSON)", () => {
    const f = fotoDelAnio(conSociedad(), 2026, { hoy: ENE2, trm: 4000, copiaDel: "2026-12-31T20:00:00.000Z" });
    expect(JSON.parse(JSON.stringify(f))).toEqual(f);
    expect(f.copiaDel).toBe("2026-12-31T20:00:00.000Z");
  });
  it("al guardarla lleva la fecha del día en que se guarda, y nada más cambia", () => {
    const f = fotoDelAnio(cuenta(), 2026, { hoy: DIC31 });
    const g = alGuardarFoto(f, ENE2);
    expect(g.guardadoEl).toBe("2027-01-02");
    expect({ ...g, guardadoEl: f.guardadoEl }).toEqual(f);
  });
  it("sin datos o con un año que no es un año no arma nada", () => {
    expect(fotoDelAnio(null, 2026)).toBeNull();
    expect(fotoDelAnio(cuenta(), "x")).toBeNull();
    expect(esFoto({ año: 2026, datos: {}, impuesto: { saldoPorMes: [1, 2] } })).toBe(false);
    expect(esFoto(null)).toBe(false);
  });
});

describe("lo guardado y el menú", () => {
  const guardado = (u, año = 2026) => ({ ...u, aniosAnteriores: conFoto(u.aniosAnteriores, fotoDelAnio(u, año)) });
  it("guardar un año no toca los otros; quitarlo tampoco", () => {
    let u = guardado(cuenta(), 2026);
    u = guardado(u, 2025);
    expect(aniosGuardados(u)).toEqual([2026, 2025]);
    expect(fotoGuardada(u, 2026).año).toBe(2026);
    const sin = { ...u, aniosAnteriores: sinFoto(u.aniosAnteriores, 2026) };
    expect(aniosGuardados(sin)).toEqual([2025]);
    expect(fotoGuardada(sin, 2026)).toBeNull();
    expect(sin.aniosAnteriores["2025"]).toBe(u.aniosAnteriores["2025"]);
    expect(conFoto({ 2025: u.aniosAnteriores["2025"] }, null)).toEqual({ 2025: u.aniosAnteriores["2025"] }); // algo que no es una foto no se guarda
  });
  it("algo guardado que no es una copia válida no cuenta (no rompe el menú ni la pantalla)", () => {
    const u = { ...cuenta(), aniosAnteriores: { 2026: { año: 2026 }, 2025: "x", abc: {} } };
    expect(aniosGuardados(u)).toEqual([]);
    expect(fotoGuardada(u, 2026)).toBeNull();
  });
  it("el menú ofrece el año que acaba de pasar aunque no esté guardado, y los guardados", () => {
    expect(aniosDelMenu(cuenta(), 2027)).toEqual([2026]);
    expect(aniosDelMenu(cuenta(), 2027, { ofrecerAnterior: false })).toEqual([]); // la demostración o una cuenta creada este año
    const u = guardado(cuenta(), 2026);
    expect(aniosDelMenu(u, 2027, { ofrecerAnterior: false })).toEqual([2026]);
    // En 2028: 2027 pasa a estar «por guardar» y 2026 sigue guardado.
    expect(aniosDelMenu(u, 2028)).toEqual([2027, 2026]);
    // Un año guardado que no es anterior al año en curso (reloj del equipo mal puesto) no se lista.
    expect(aniosDelMenu(u, 2026, { ofrecerAnterior: false })).toEqual([]);
  });
});

describe("las copias automáticas del navegador", () => {
  const copia = (date, datos) => ({ date, data: JSON.stringify(datos) });
  const en = (mensual, extra = {}) => { const u = cuenta(); u.ingresos[0].mensual = mensual; return { ...u, ...extra }; };
  it("del año que pasó toma la última, y del año nuevo la primera; en hora local y de esta misma cuenta", () => {
    const copias = [
      copia("2026-12-29T15:00:00.000Z", en(14_000_000)),
      copia("2026-12-31T20:00:00.000Z", en(15_000_000)),
      copia("2027-01-03T13:00:00.000Z", en(17_000_000)),                                     // del año nuevo, pero no la primera
      copia("2027-01-01T13:00:00.000Z", en(16_500_000)),                                     // la primera del año nuevo
      copia("2026-12-31T22:00:00.000Z", en(1, { p: { name: "Otra", email: "otra@ejemplo.com" } })), // otra cuenta en el mismo navegador
      copia("2026-12-31T23:00:00.000Z", en(2, { p: { name: "Demo", email: "prueba@ejemplo.com", demo: true } })),
      copia("2027-01-01T08:00:00.000Z", en(3, { p: { name: "Otra", email: "otra@ejemplo.com" } })), // la primera del año nuevo es de otra cuenta
      { date: "2026-12-31T23:30:00.000Z", data: "{esto no es json" },
      { date: "no es fecha", data: "{}" }, null,
    ];
    const c = copiasParaElAnio(copias, 2026, cuenta());
    expect(c.cierre.fecha).toBe("2026-12-31T20:00:00.000Z");
    expect(c.cierre.datos.ingresos[0].mensual).toBe(15_000_000);
    expect(c.inicio.fecha).toBe("2027-01-01T13:00:00.000Z");
    expect(c.inicio.datos.ingresos[0].mensual).toBe(16_500_000);
    // Para 2025 no hay copia de ese año; la primera de 2026 sí sirve como «la primera del año siguiente».
    expect(copiasParaElAnio(copias, 2025, cuenta())).toMatchObject({ cierre: null, inicio: { fecha: "2026-12-29T15:00:00.000Z" } });
    expect(copiasParaElAnio(copias, 2024, cuenta())).toEqual({ cierre: null, inicio: null });
    expect(copiasParaElAnio([], 2026, cuenta())).toEqual({ cierre: null, inicio: null });
    expect(copiasParaElAnio(null, 2026, cuenta())).toEqual({ cierre: null, inicio: null });
  });
  it("el año de una copia es el de su fecha local: la del 31 de diciembre por la noche sigue siendo del año que pasó", () => {
    // Una fecha armada con la hora local del equipo: sirve con cualquier zona horaria en que corran las pruebas.
    const noche = new Date(2026, 11, 31, 22, 30).toISOString(), madrugada = new Date(2027, 0, 1, 0, 10).toISOString();
    const c = copiasParaElAnio([copia(madrugada, en(16_000_000)), copia(noche, en(15_000_000))], 2026, cuenta());
    expect(c.cierre.fecha).toBe(noche); expect(c.inicio.fecha).toBe(madrugada);
  });
  it("de quién es una copia: manda el correo; si a alguno le falta, los renglones que comparten", () => {
    expect(mismaCuenta(cuenta(), { ...cuenta(), p: { email: " PRUEBA@ejemplo.com " } })).toBe(true);
    // Con correo en los dos y distinto, no es la misma cuenta aunque los datos sean iguales (una copia importada de otra persona).
    expect(mismaCuenta(cuenta(), { ...cuenta(), p: { email: "otra@ejemplo.com" } })).toBe(false);
    // Sin correo en alguno: es la misma si comparten activos, ingresos o deudas con el mismo id…
    const sinCorreo = { ...cuenta(), p: { name: "Sin correo", email: "" } };
    expect(mismaCuenta(sinCorreo, cuenta())).toBe(true); expect(mismaCuenta(cuenta(), sinCorreo)).toBe(true); expect(mismaCuenta(sinCorreo, sinCorreo)).toBe(true);
    expect(copiasParaElAnio([copia("2026-12-31T20:00:00.000Z", sinCorreo)], 2026, sinCorreo).cierre.fecha).toBe("2026-12-31T20:00:00.000Z");
    // …y no lo es si no comparten ninguno, o si alguno no tiene nada cargado.
    const otros = { ...sinCorreo, inv: [{ id: "x1" }], ingresos: [{ id: "x2" }], deu: [{ id: "x3" }] };
    expect(mismaCuenta(otros, sinCorreo)).toBe(false);
    expect(mismaCuenta({ p: {}, inv: [], ingresos: [], deu: [] }, sinCorreo)).toBe(false);
    // La demostración nunca cuenta, ni de un lado ni del otro.
    expect(mismaCuenta({ ...cuenta(), p: { email: "prueba@ejemplo.com", demo: true } }, cuenta())).toBe(false);
    expect(mismaCuenta(cuenta(), { ...cuenta(), p: { email: "prueba@ejemplo.com", demo: true } })).toBe(false);
    expect(mismaCuenta(null, cuenta())).toBe(false); expect(mismaCuenta(cuenta(), null)).toBe(false);
  });
  it("las copias del año se apartan por cuenta, y solo valen para ese año y esa cuenta", () => {
    const cierre = fotoDelAnio(cuenta(), 2026, { copiaDel: "2026-12-31T20:00:00.000Z", trm: 4000 });
    const inicio = fotoDelAnio(en(16_500_000), 2026, { copiaDel: "2027-01-01T13:00:00.000Z", trm: 4000 });
    const lista = JSON.parse(JSON.stringify(conApartado(null, 2026, cuenta(), { cierre, inicio })));
    expect(lista).toHaveLength(1); expect(lista[0].cuenta).toBe("prueba@ejemplo.com");
    expect(apartadoDe(lista, 2026, cuenta())).toEqual({ cierre, inicio });
    expect(apartadoDe(lista, 2025, cuenta())).toEqual({ cierre: null, inicio: null });
    expect(apartadoDe(lista, 2026, { p: { email: "otra@ejemplo.com" } })).toEqual({ cierre: null, inicio: null });
    expect(apartadoDe(null, 2026, cuenta())).toEqual({ cierre: null, inicio: null });
    expect(apartadoDe("algo que no es una lista", 2026, cuenta())).toEqual({ cierre: null, inicio: null });
    // Solo una de las dos: se aparta esa; la otra se agrega después sin perder la primera.
    const soloCierre = conApartado(null, 2026, cuenta(), { cierre });
    expect(apartadoDe(soloCierre, 2026, cuenta())).toEqual({ cierre, inicio: null });
    expect(apartadoDe(conApartado(soloCierre, 2026, cuenta(), { cierre, inicio }), 2026, cuenta())).toEqual({ cierre, inicio });
    // Una foto de otro año no se aparta como de este; la demostración no aparta nada; sin fotos la lista queda igual.
    expect(conApartado(null, 2026, cuenta(), { cierre: fotoDelAnio(cuenta(), 2025) })).toEqual([]);
    expect(conApartado(lista, 2026, { p: { demo: true } }, { cierre })).toEqual(lista);
    expect(conApartado(lista, 2026, cuenta(), {})).toEqual(lista);
    expect(claveApartado(2026)).toBe("fp3_cierre_2026");
  });
  it("lo apartado con la forma de la primera versión (una sola, `{ cuenta, foto }`) se lee igual", () => {
    const f = fotoDelAnio(cuenta(), 2026, { copiaDel: "2026-12-31T20:00:00.000Z", trm: 4000 });
    const vieja = JSON.parse(JSON.stringify({ cuenta: "prueba@ejemplo.com", foto: f }));
    expect(apartadoDe(vieja, 2026, cuenta())).toEqual({ cierre: f, inicio: null });
    expect(apartadoDe(vieja, 2026, { p: { email: "otra@ejemplo.com" } })).toEqual({ cierre: null, inicio: null });
    // Al apartar algo más, queda con la forma nueva y sin perder la que había.
    const inicio = fotoDelAnio(cuenta(), 2026, { copiaDel: "2027-01-01T13:00:00.000Z", trm: 4000 });
    const nueva = conApartado(vieja, 2026, cuenta(), { cierre: f, inicio });
    expect(Array.isArray(nueva)).toBe(true);
    expect(apartadoDe(nueva, 2026, cuenta())).toEqual({ cierre: f, inicio });
  });
  it("lo apartado de años que ya no se arman se limpia; lo demás del navegador no se toca", () => {
    const claves = ["fp3_cierre_2024", "fp3_cierre_2025", "fp3_cierre_2026", "fp3_cierre_2027", "fp3_backups", "fp3_last_backup", "fp3", "fp3_cierre_", "fp3_cierre_20255", "otra_cosa_2020"];
    expect(clavesApartadasViejas(claves, 2026)).toEqual(["fp3_cierre_2024", "fp3_cierre_2025"]);
    expect(clavesApartadasViejas(claves, 2024)).toEqual([]);
    expect(clavesApartadasViejas(claves, "x")).toEqual([]); expect(clavesApartadasViejas(null, 2026)).toEqual([]);
  });
  it("dos cuentas en el mismo navegador: cada una conserva su copia (antes la segunda pisaba la de la primera)", () => {
    const otra = { ...cuenta(), p: { name: "Otra", email: "otra@ejemplo.com" } }; otra.ingresos = otra.ingresos.map((i) => ({ ...i, mensual: 1_000_000 }));
    const deUna = fotoDelAnio(cuenta(), 2026, { copiaDel: "2026-12-31T20:00:00.000Z" }), deOtra = fotoDelAnio(otra, 2026, { copiaDel: "2026-12-30T20:00:00.000Z" });
    let lista = conApartado(null, 2026, cuenta(), { cierre: deUna });
    lista = JSON.parse(JSON.stringify(conApartado(lista, 2026, otra, { cierre: deOtra })));
    expect(lista).toHaveLength(2);
    expect(apartadoDe(lista, 2026, cuenta()).cierre).toEqual(deUna);
    expect(apartadoDe(lista, 2026, otra).cierre).toEqual(deOtra);
    // Sin correo se aparta igual y se reconoce por los renglones que comparte con la cuenta; otra cuenta sin correo no la ve.
    const sinCorreo = { ...cuenta(), p: { name: "Sin correo", email: "" } };
    const conSin = JSON.parse(JSON.stringify(conApartado(lista, 2026, sinCorreo, { cierre: deUna })));
    expect(conSin[conSin.length - 1].cuenta).toBe("");
    expect(apartadoDe([conSin[conSin.length - 1]], 2026, sinCorreo).cierre).toEqual(deUna);
    expect(apartadoDe([conSin[conSin.length - 1]], 2026, { p: { email: "" }, inv: [{ id: "x1" }], ingresos: [{ id: "x2" }], deu: [] }).cierre).toBeNull();
    // Como mucho las de 4 cuentas: sale la que se apartó primero.
    let muchas = null;
    for (let n = 1; n <= 5; n++) muchas = conApartado(muchas, 2026, { ...cuenta(), p: { email: `c${n}@ejemplo.com` } }, { cierre: deUna });
    expect(muchas.map((e) => e.cuenta)).toEqual(["c2@ejemplo.com", "c3@ejemplo.com", "c4@ejemplo.com", "c5@ejemplo.com"]);
  });
  it("la seña de la cuenta cambia al pasar a otra cuenta, también sin correo; y no con cada cosa que se agrega", () => {
    expect(firmaDeCuenta(cuenta())).toBe("prueba@ejemplo.com");
    expect(firmaDeCuenta({ ...cuenta(), p: { email: " Prueba@Ejemplo.com " } })).toBe("prueba@ejemplo.com");
    const sinCorreo = { ...cuenta(), p: { name: "Sin correo", email: "" } };
    const otraSinCorreo = { p: { email: "" }, inv: [{ id: "x1" }], ingresos: [{ id: "x2" }], deu: [{ id: "x3" }] };
    expect(firmaDeCuenta(sinCorreo)).toBe("sin-correo:casa|sal|hip");
    expect(firmaDeCuenta(otraSinCorreo)).not.toBe(firmaDeCuenta(sinCorreo));
    const conAlgoMas = { ...sinCorreo, ingresos: [...sinCorreo.ingresos, { id: "nuevo", nombre: "Otro ingreso", mensual: 1 }] };
    expect(firmaDeCuenta(conAlgoMas)).toBe(firmaDeCuenta(sinCorreo));
    expect(firmaDeCuenta({ ...cuenta(), p: { email: "prueba@ejemplo.com", demo: true } })).toBe("");
    expect(firmaDeCuenta(null)).toBe("");
  });
});

describe("«Restaurar último backup»: la copia de esta cuenta, y los años guardados de ahora", () => {
  const copia = (date, datos) => ({ date, data: JSON.stringify(datos) });
  const otra = () => ({ ...cuenta(), p: { name: "Otra", email: "otra@ejemplo.com" } });
  const demo = () => ({ ...cuenta(), p: { name: "Demo", email: "demo@ejemplo.com", demo: true } });
  it("se restaura la copia más reciente que no es de otra cuenta (no la última del navegador, sea de quien sea)", () => {
    const mia = cuenta(); mia.ingresos[0].mensual = 14_000_000;
    const copias = [copia("2027-01-01T13:00:00.000Z", mia), copia("2027-01-02T13:00:00.000Z", otra()), copia("2027-01-03T13:00:00.000Z", demo()), { date: "2027-01-04T13:00:00.000Z", data: "{roto" }, null];
    const c = copiaParaRestaurar(copias, cuenta());
    expect(c.fecha).toBe("2027-01-01T13:00:00.000Z"); expect(c.datos.ingresos[0].mensual).toBe(14_000_000);
    expect(copiaParaRestaurar(copias, otra()).fecha).toBe("2027-01-02T13:00:00.000Z");
    expect(copiaParaRestaurar(copias, demo()).fecha).toBe("2027-01-03T13:00:00.000Z"); // en la demostración, la de la demostración
    expect(copiaParaRestaurar([copia("2027-01-02T13:00:00.000Z", otra())], cuenta())).toBeNull();
    expect(copiaParaRestaurar([], cuenta())).toBeNull(); expect(copiaParaRestaurar(null, cuenta())).toBeNull();
  });
  it("entre varias copias de la misma cuenta, la más reciente, estén en el orden que estén", () => {
    const de = (mensual) => { const c = cuenta(); c.ingresos[0].mensual = mensual; return c; };
    const copias = [copia("2027-01-02T13:00:00.000Z", de(12_000_000)), copia("2027-01-05T13:00:00.000Z", de(15_000_000)), copia("2027-01-03T13:00:00.000Z", de(13_000_000))];
    const c = copiaParaRestaurar(copias, cuenta());
    expect(c.fecha).toBe("2027-01-05T13:00:00.000Z"); expect(c.datos.ingresos[0].mensual).toBe(15_000_000);
    expect(copiaParaRestaurar([...copias].reverse(), cuenta()).fecha).toBe("2027-01-05T13:00:00.000Z");
  });
  it("«de otra cuenta» solo cuando se sabe: dos correos distintos, o la demostración frente a una cuenta real", () => {
    expect(deOtraCuenta(otra(), cuenta())).toBe(true);
    expect(deOtraCuenta(demo(), cuenta())).toBe(true); expect(deOtraCuenta(cuenta(), demo())).toBe(true);
    expect(deOtraCuenta(cuenta(), cuenta())).toBe(false);
    // Sin correo en alguno no se puede saber: se deja restaurar (es cuando más falta hace: los datos de ahora pueden estar dañados).
    const sinCorreo = { ...cuenta(), p: { name: "Sin correo", email: "" }, inv: [], ingresos: [], deu: [] };
    expect(deOtraCuenta(cuenta(), sinCorreo)).toBe(false); expect(deOtraCuenta(sinCorreo, cuenta())).toBe(false);
    expect(deOtraCuenta(null, cuenta())).toBe(true);
    // La demostración es otra cuenta aunque lleve el mismo correo, o ninguno: sus datos son de ejemplo.
    const demoMismoCorreo = { ...cuenta(), p: { ...cuenta().p, demo: true } };
    expect(deOtraCuenta(demoMismoCorreo, cuenta())).toBe(true); expect(deOtraCuenta(cuenta(), demoMismoCorreo)).toBe(true);
    expect(deOtraCuenta({ ...sinCorreo, p: { name: "Demo", demo: true } }, sinCorreo)).toBe(true);
    expect(copiaParaRestaurar([copia("2027-01-03T13:00:00.000Z", demoMismoCorreo)], cuenta())).toBeNull();
  });
  it("al restaurar vuelve Mi dinero de la copia y quedan los años guardados de ahora: ni se borran ni se traen de la copia", () => {
    const ahora = { ...cuenta(), aniosAnteriores: conFoto({}, fotoDelAnio(cuenta(), 2026, { trm: 4000 })) };
    const vieja = cuenta(); vieja.ingresos[0].mensual = 14_000_000;
    const r = alRestaurar(vieja, ahora);
    expect(r.ingresos[0].mensual).toBe(14_000_000);
    expect(r.aniosAnteriores).toBe(ahora.aniosAnteriores);
    // Una copia hecha con una versión anterior, que traía un año adentro: ese año no revive si la persona ya lo quitó.
    const conAñoAdentro = { ...vieja, aniosAnteriores: conFoto({}, fotoDelAnio(vieja, 2025)) };
    expect(alRestaurar(conAñoAdentro, cuenta()).aniosAnteriores).toBeUndefined();
    expect(alRestaurar(conAñoAdentro, ahora).aniosAnteriores).toBe(ahora.aniosAnteriores);
    expect(alRestaurar(null, ahora)).toBeNull();
  });
});

describe("una copia con los datos dañados no cuenta (y no tumba la pantalla)", () => {
  const sana = () => JSON.parse(JSON.stringify(fotoDelAnio(cuenta(), 2026, { trm: 4000 })));
  it.each([
    ["los ingresos no son una lista", (f) => { f.datos.ingresos = "x"; }],
    ["un ingreso no es un renglón", (f) => { f.datos.ingresos[0] = null; }],
    ["los activos son un objeto", (f) => { f.datos.inv = { a: 1 }; }],
    ["las deudas son un número", (f) => { f.datos.deu = 7; }],
    ["los gastos son una lista", (f) => { f.datos.gas = []; }],
    ["una categoría de gastos no es una lista", (f) => { f.datos.gas.Hogar = { c: "Mercado" }; }],
    ["los titulares son un texto", (f) => { f.datos.owners = "Personal"; }],
    ["las decisiones con el capital no son listas", (f) => { f.datos.usosCapital = { 2026: "x" }; }],
    ["los datos son una lista", (f) => { f.datos = []; }],
  ])("%s", (_n, romper) => {
    const f = sana(); romper(f);
    expect(esFoto(f)).toBe(false);
    const u = { ...cuenta(), aniosAnteriores: { 2026: f } };
    expect(fotoGuardada(u, 2026)).toBeNull(); expect(aniosGuardados(u)).toEqual([]);
    // La pantalla no se cae: como no hay una copia sana guardada, arma el año con lo escrito hoy.
    const html = renderToStaticMarkup(React.createElement(AnioAnterior, { user: u, año: 2026, trm: 4000 }));
    expect(html).toContain('data-estado="hoy"');
  });
  it("si lo escrito hoy tiene un dato dañado, el año no se puede guardar: se dice y no se ofrece un botón que no hace nada", () => {
    const u = { ...cuenta(), gas: { ...cuenta().gas, Rara: 0 } };
    const html = renderToStaticMarkup(React.createElement(AnioAnterior, { user: u, año: 2026, trm: 4000, onGuardar: () => {} }));
    expect(html).toContain("anio-anterior-no-guardable");
    expect(html).toContain("2026 no se puede guardar así: en Mi dinero hay un dato con una forma que la app no reconoce.");
    expect(html).not.toContain("anio-anterior-guardar");
    // Con los datos sanos, lo de siempre.
    const sano = renderToStaticMarkup(React.createElement(AnioAnterior, { user: cuenta(), año: 2026, trm: 4000, onGuardar: () => {} }));
    expect(sano).not.toContain("anio-anterior-no-guardable"); expect(sano).toContain("anio-anterior-guardar");
  });
  it("una copia sana sigue contando, también con categorías vacías o listas que faltan", () => {
    const f = sana(); expect(esFoto(f)).toBe(true);
    f.datos.gas.Vacia = []; f.datos.gas.Nula = null; delete f.datos.inv; delete f.datos.usosCapital;
    expect(esFoto(f)).toBe(true);
  });
});

describe("una copia solo se usa para el año que lleva escrito", () => {
  it("la foto de 2026 no es la de 2027", () => {
    const f = fotoDelAnio(cuenta(), 2026);
    expect(esFotoDe(f, 2026)).toBe(true); expect(esFotoDe(f, "2026")).toBe(true);
    expect(esFotoDe(f, 2027)).toBe(false); expect(esFotoDe(f, null)).toBe(false); expect(esFotoDe(null, 2026)).toBe(false);
    expect(esFotoDe({ año: 2026 }, 2026)).toBe(false); // algo que no es una foto completa
  });
});

describe("la tasa del dólar queda dentro de la copia", () => {
  const conDolares = () => { const u = cuenta(); u.ingresos.push({ id: "usd", nombre: "Ingreso en dólares", mensual: 1_000, frecuencia: "mensual", categoria: "Honorarios", tipo: "fijo", moneda: "USD", owner: "own_1" }); return u; };
  it("la copia lleva la tasa con que se leyó; el respaldo provisional no cuenta como tasa", () => {
    expect(tasaDeFoto(fotoDelAnio(cuenta(), 2026, { trm: 4000 }))).toBe(4000);
    expect(fotoDelAnio(cuenta(), 2026, { trm: 4200 }).trm).toBeUndefined(); // 4.200 es el respaldo, no una tasa
    expect(tasaDeFoto(fotoDelAnio(cuenta(), 2026, { trm: 0 }))).toBe(0);
    expect(tasaDeFoto(fotoDelAnio(cuenta(), 2026, { trm: 1 }))).toBe(1);    // Estados Unidos: todo en dólares
    expect(tasaDeFoto(null)).toBe(0);
  });
  it("con montos en dólares y sin tasa, la copia no se puede guardar todavía; sin dólares o con tasa, sí", () => {
    const sinTasa = { ...conDolares(), trm: undefined };
    expect(fotoSinTasa(fotoDelAnio(sinTasa, 2026, { trm: 0 }))).toBe(true);
    expect(fotoSinTasa(fotoDelAnio(conDolares(), 2026, { trm: 4000 }))).toBe(false);
    expect(fotoSinTasa(fotoDelAnio({ ...cuenta(), trm: undefined }, 2026, { trm: 0 }))).toBe(false); // sin dólares, la tasa no entra en nada
    // Un gasto en dólares también cuenta.
    const gastoUsd = { ...cuenta(), trm: undefined }; gastoUsd.gas = { ...gastoUsd.gas, Hogar: [...gastoUsd.gas.Hogar, { c: "Suscripción", m: 20, frecuencia: "mensual", moneda: "USD" }] };
    expect(fotoSinTasa(fotoDelAnio(gastoUsd, 2026, { trm: 0 }))).toBe(true);
    expect(fotoSinTasa(null)).toBe(false);
  });
});

describe("la pantalla de un año que ya pasó", () => {
  const pintar = (props) => renderToStaticMarkup(React.createElement(AnioAnterior, { trm: 4000, onGuardar: () => {}, onQuitar: () => {}, ...props }));
  const desdeLaTabla = (html) => html.slice(html.indexOf("Detalle mes a mes"));
  // La pantalla sin el aviso de arriba (que sí cambia al guardar): se quita el <div> del aviso con todo lo que tiene adentro.
  const sinAviso = (html) => {
    const i = html.indexOf('<div data-testid="anio-anterior-aviso"');
    if (i < 0) return html;
    const re = /<div\b|<\/div>/g; re.lastIndex = i;
    let abiertos = 0, fin = html.length, m;
    while ((m = re.exec(html))) { abiertos += m[0] === "</div>" ? -1 : 1; if (abiertos === 0) { fin = m.index + m[0].length; break; } }
    return html.slice(0, i) + html.slice(fin);
  };

  it("sin guardar y sin copia: se arma con lo escrito hoy, lo dice y ofrece guardarlo", () => {
    const html = pintar({ user: cuenta(), año: 2026 });
    expect(html).toContain("Años anteriores · Resultado 2026");
    expect(html).toContain("Así quedó tu 2026");
    expect(html).toContain("Mes a mes, lo que entró y lo que salió en 2026.");
    expect(html).toContain('data-estado="hoy"');
    expect(html).toContain("2026 todavía no está guardado");
    // Con lo escrito hoy siempre se advierte que los cambios de este año salen aquí, y se dice hasta cuándo se puede guardar.
    expect(html).toContain("Lo que ves se arma con lo que tienes escrito hoy en Mi dinero, contando solo lo de 2026. Si ya cambiaste algo este año, aquí sale con el cambio. Revísalo: cuando lo guardes, queda fijo. Se puede guardar hasta que termine 2027.");
    expect(html).toContain("Guardar 2026 como quedó");
    expect(html).not.toContain("anio-anterior-ver-hoy"); expect(html).not.toContain("anio-anterior-quitar");
  });
  it("es un año cerrado: sin flechas de año, sin pagos próximos ni vencidos, sin «(actual)» y sin decisiones por tomar", () => {
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaAnio: 2026, ventaMes: 6 }; // una venta escrita para el año que pasó
    const html = pintar({ user: u, año: 2026 });
    expect(html).not.toContain("◀"); expect(html).not.toContain("▶");
    expect(html).not.toContain("Próximos pagos del año"); expect(html).not.toContain("VENCIDO"); expect(html).not.toContain("SE PAGA ESTE MES");
    expect(html).not.toContain("(actual)"); expect(html).not.toContain("PRÓXIMO PICO"); expect(html).not.toContain("PRÓXIMO VALLE");
    expect(html).toContain("Lo que vendiste en 2026");                      // la venta de ese año se ve, en pasado…
    expect(html).not.toContain("Lo que vendes en 2026");
    expect(html).not.toContain("Pagar una deuda"); expect(html).not.toContain("Crear una inversión nueva"); // …pero no se decide nada
  });
  it("cuenta solo lo de ese año: lo que terminó en 2026 entra hasta su mes y lo que empieza en 2027 no entra", () => {
    const tabla = desdeLaTabla(pintar({ user: cuenta(), año: 2026 }));
    // Enero: salario 15 + arriendo 9 + contrato 5 + honorarios 3 = 32 millones. Noviembre: salario 15 + arriendo 9 = 24.
    expect(tabla).toMatch(/Enero<\/td>.*?\$32\.000\.000/);
    expect(tabla).toMatch(/Noviembre<\/td>.*?\$24\.000\.000/);
    expect(tabla).not.toContain("$34.000.000"); // con el ingreso que empieza en 2027, enero daría 34
  });
  // Fechas de copia armadas con la hora local del equipo: el texto dice esa hora sea cual sea la zona en que corran las pruebas.
  const DIC31_3PM = new Date(2026, 11, 31, 15, 5).toISOString(), ENE1_10AM = new Date(2027, 0, 1, 10, 12).toISOString();
  const nb = (t) => t.replace(/\u00a0/g, " "); // los espacios que no se parten, como espacios corrientes
  it("con la copia del año que pasó: muestra el año con esa copia, dice su día y su hora, y que lo de después no está", () => {
    const enDiciembre = cuenta();                                   // así estaba el 31 de diciembre a las 3:05 p. m.
    const hoy = cuenta(); hoy.ingresos[0].mensual = 16_500_000;     // hoy el salario ya se cambió pensando en 2027
    const cierre = fotoDelAnio(enDiciembre, 2026, { copiaDel: DIC31_3PM, trm: 4000 });
    const html = nb(pintar({ user: hoy, año: 2026, fotosDeCopia: { cierre, inicio: null } }));
    expect(html).toContain('data-estado="cierre"');
    expect(html).toContain("Lo que ves sale de la copia automática de tus datos del 31 de diciembre de 2026, 3:05 p. m.: lo que cambiaste después de esa hora no está. Revísalo: cuando lo guardes, queda fijo. Se puede guardar hasta que termine 2027.");
    expect(html).not.toContain("antes de los cambios de este año"); // ya no promete lo que una copia no puede saber
    expect(html).toContain("Verlo con lo que está escrito hoy en Mi dinero");
    expect(html).not.toContain("anio-anterior-ver-cierre"); expect(html).not.toContain("anio-anterior-ver-inicio");
    expect(desdeLaTabla(html)).toMatch(/Enero<\/td>.*?\$32\.000\.000/);          // con el salario de diciembre
    expect(desdeLaTabla(html)).not.toContain("$33.500.000");
    // Sin la copia, la misma cuenta de hoy mostraría el salario nuevo.
    expect(desdeLaTabla(pintar({ user: hoy, año: 2026 }))).toMatch(/Enero<\/td>.*?\$33\.500\.000/);
  });
  it("con las dos copias: abre con la del año que pasó y ofrece la primera del año nuevo, cada una con su día y su hora", () => {
    const u = cuenta(), enEnero = cuenta(); enEnero.ingresos[0].mensual = 15_500_000;
    const cierre = fotoDelAnio(u, 2026, { copiaDel: DIC31_3PM, trm: 4000 }), inicio = fotoDelAnio(enEnero, 2026, { copiaDel: ENE1_10AM, trm: 4000 });
    const html = nb(pintar({ user: u, año: 2026, fotosDeCopia: { cierre, inicio } }));
    expect(html).toContain('data-estado="cierre"');
    expect(html).toContain("Verlo con la copia del 1 de enero de 2027, 10:12 a. m.");
    expect(html).toContain("Verlo con lo que está escrito hoy en Mi dinero");
    expect(html.indexOf("anio-anterior-ver-inicio")).toBeLessThan(html.indexOf("anio-anterior-ver-hoy"));
  });
  it("solo con la primera copia del año nuevo: abre con ella y dice que puede traer cambios de ese año", () => {
    const u = cuenta(), enEnero = cuenta(); enEnero.ingresos[0].mensual = 15_500_000;
    const inicio = fotoDelAnio(enEnero, 2026, { copiaDel: ENE1_10AM, trm: 4000 });
    const html = nb(pintar({ user: u, año: 2026, fotosDeCopia: { cierre: null, inicio } }));
    expect(html).toContain('data-estado="inicio"');
    expect(html).toContain("Lo que ves sale de la copia automática de tus datos del 1 de enero de 2027, 10:12 a. m.: trae lo que tenías escrito hasta esa hora; si ya habías cambiado algo para 2027, aquí sale con el cambio. Revísalo: cuando lo guardes, queda fijo.");
    expect(desdeLaTabla(html)).toMatch(/Enero<\/td>.*?\$32\.500\.000/); // con el salario de esa copia
    expect(html).toContain("Verlo con lo que está escrito hoy en Mi dinero");
  });
  it("una copia de otro año no se usa: con la app abierta en el cambio de año, la de 2026 no se ofrece como 2027", () => {
    const u = cuenta();
    const de2026 = fotoDelAnio(u, 2026, { copiaDel: DIC31_3PM, trm: 4000 });
    const html = pintar({ user: u, año: 2027, fotosDeCopia: { cierre: de2026, inicio: de2026 } });
    expect(html).toContain('data-estado="hoy"');
    expect(html).toContain("Años anteriores · Resultado 2027");
    expect(html).not.toContain("copia automática");
    expect(html).not.toContain("anio-anterior-ver-cierre"); expect(html).not.toContain("anio-anterior-ver-inicio"); expect(html).not.toContain("anio-anterior-ver-hoy");
    // Y lo que se pinta es 2027 con lo escrito hoy (con el ingreso que empieza en marzo de 2027), no 2026 con otro rótulo.
    expect(desdeLaTabla(html)).toBe(desdeLaTabla(pintar({ user: u, año: 2027 })));
    expect(desdeLaTabla(html)).not.toBe(desdeLaTabla(pintar({ user: u, año: 2026 })));
  });
  it("guardado: lo dice con su fecha y de dónde salió, y ya no ofrece guardar", () => {
    const u = cuenta();
    const deHoy = { ...u, aniosAnteriores: conFoto({}, alGuardarFoto(fotoDelAnio(u, 2026, { trm: 4000 }), new Date("2027-01-01T20:00:00-05:00"))) };
    const html = pintar({ user: deHoy, año: 2026 });
    expect(html).toContain('data-estado="guardado"');
    expect(html).toContain("Guardado el 1 de enero de 2027 · solo para ver");
    expect(html).toContain("Lo que cambies ahora en Mi dinero no mueve este año.");
    expect(html).toContain("Sale de lo que estaba escrito en Mi dinero ese día.");
    expect(html).toContain("Quitar lo guardado");
    expect(html).not.toContain("Guardar 2026 como quedó"); expect(html).not.toContain("todavía no está guardado");
    const deCopia = { ...u, aniosAnteriores: conFoto({}, alGuardarFoto(fotoDelAnio(u, 2026, { copiaDel: DIC31_3PM }))) };
    expect(nb(pintar({ user: deCopia, año: 2026 }))).toContain("Sale de la copia automática de tus datos del 31 de diciembre de 2026, 3:05 p. m.<");
    expect(nb(pintar({ user: deCopia, año: 2026 }))).not.toContain("p. m.."); // la abreviatura ya trae su punto: no se repite
    // Se guardó con lo escrito ese día (desde otro equipo) y este navegador sí tiene una copia: se dice cómo usarla.
    const copiaAqui = fotoDelAnio(u, 2026, { copiaDel: DIC31_3PM });
    expect(nb(pintar({ user: deHoy, año: 2026, fotosDeCopia: { cierre: copiaAqui, inicio: null } }))).toContain("En este navegador hay una copia automática de tus datos del 31 de diciembre de 2026, 3:05 p. m.: para usarla, quita lo guardado y guárdalo de nuevo.");
    expect(pintar({ user: deCopia, año: 2026, fotosDeCopia: { cierre: copiaAqui, inicio: null } })).not.toContain("anio-anterior-copia-sin-usar");
    expect(html).not.toContain("anio-anterior-copia-sin-usar");
  });
  it("lo que se revisa antes de guardar es exactamente lo que queda guardado", () => {
    const u = conSociedad();
    const antes = pintar({ user: u, año: 2026 });
    const guardado = { ...u, aniosAnteriores: conFoto({}, alGuardarFoto(fotoDelAnio(u, 2026, { trm: 4000 }))) };
    const despues = pintar({ user: JSON.parse(JSON.stringify(guardado)), año: 2026 });
    expect(sinAviso(despues)).toBe(sinAviso(antes));
    expect(sinAviso(antes)).not.toContain("anio-anterior-aviso");
  });
  it("una vez guardado, cambiar Mi dinero no mueve el año", () => {
    const u = cuenta();
    const guardado = JSON.parse(JSON.stringify({ ...u, aniosAnteriores: conFoto({}, alGuardarFoto(fotoDelAnio(u, 2026, { trm: 4000 }))) }));
    const como = pintar({ user: guardado, año: 2026 });
    // La persona cambia todo pensando en 2027: sube el salario, borra un gasto, paga una deuda, vende un activo en el año que pasó.
    const cambiado = JSON.parse(JSON.stringify(guardado));
    cambiado.ingresos[0].mensual = 40_000_000; cambiado.gas.Hogar = []; cambiado.deu = []; cambiado.inv[1].ventaAnio = 2026; cambiado.trm = 5000;
    cambiado.owners[0].declaraciones = [declaracion(2025)];
    expect(pintar({ user: cambiado, año: 2026, trm: 5000 })).toBe(como);
  });
  it("las fechas se dicen completas", () => {
    expect(fechaLarga("2027-01-01")).toBe("1 de enero de 2027");
    expect(fechaLarga("2026-12-31T20:00:00.000Z")).toBe("31 de diciembre de 2026");
    expect(fechaLarga("")).toBe(""); expect(fechaLarga("no es fecha")).toBe("");
  });
  it("una copia automática se dice con su hora (la del equipo): no se sabe si es el cierre, se sabe de qué hora es", () => {
    expect(nb(horaCorta(new Date(2026, 11, 31, 15, 5).toISOString()))).toBe("3:05 p. m.");
    expect(nb(horaCorta(new Date(2026, 11, 31, 0, 30).toISOString()))).toBe("12:30 a. m.");
    expect(nb(horaCorta(new Date(2026, 11, 31, 12, 0).toISOString()))).toBe("12:00 p. m.");
    expect(nb(horaCorta(new Date(2026, 11, 31, 9, 7).toISOString()))).toBe("9:07 a. m.");
    expect(horaCorta("no es fecha")).toBe("");
    expect(nb(fechaYHora(DIC31_3PM))).toBe("31 de diciembre de 2026, 3:05 p. m.");
    expect(fechaYHora("2027-01-01")).toBe("1 de enero de 2027"); // una fecha sin hora se dice sin hora
    expect(horaCorta(DIC31_3PM)).toContain("\u00a0");           // los espacios de la hora no se parten al final del renglón
  });

  // ── La tasa del dólar del año guardado ──
  const conDolares = () => { const u = cuenta(); u.ingresos.push({ id: "usd", nombre: "Ingreso en dólares", mensual: 1_000, frecuencia: "mensual", categoria: "Honorarios", tipo: "fijo", moneda: "USD", owner: "own_1" }); return u; };
  it("un año guardado con montos en dólares no se mueve cuando cambia la tasa de hoy", () => {
    const u = conDolares();
    const guardado = JSON.parse(JSON.stringify({ ...u, aniosAnteriores: conFoto({}, alGuardarFoto(fotoDelAnio(u, 2026, { trm: 4000 }))) }));
    const como = pintar({ user: guardado, año: 2026, trm: 4000 });
    expect(desdeLaTabla(como)).toMatch(/Enero<\/td>.*?\$36\.000\.000/); // 32 millones + 1.000 dólares a 4.000
    expect(pintar({ user: { ...guardado, trm: 5000 }, año: 2026, trm: 5000 })).toBe(como);
    expect(pintar({ user: { ...guardado, trm: undefined }, año: 2026, trm: 0 })).toBe(como);
  });
  it("un año guardado sin tasa (no tenía montos en dólares) tampoco depende de la tasa de hoy", () => {
    const u = { ...cuenta(), trm: undefined };
    const foto = alGuardarFoto(fotoDelAnio(u, 2026, { trm: 0 }));
    expect(foto.trm).toBeUndefined();
    const guardado = JSON.parse(JSON.stringify({ ...u, aniosAnteriores: conFoto({}, foto) }));
    const como = pintar({ user: guardado, año: 2026, trm: 0 });
    expect(pintar({ user: { ...guardado, trm: 3900 }, año: 2026, trm: 3900 })).toBe(como);
    expect(pintar({ user: { ...guardado, trm: 5000 }, año: 2026, trm: 5000 })).toBe(como);
  });
  it("una copia guardada sin tasa y con dólares (solo puede venir de un archivo importado) tampoco se convierte con la tasa de hoy", () => {
    const u = { ...conDolares(), trm: undefined };
    const foto = alGuardarFoto(fotoDelAnio(u, 2026, { trm: 0 }));
    expect(foto.trm).toBeUndefined();
    const guardado = JSON.parse(JSON.stringify({ ...u, aniosAnteriores: conFoto({}, foto) }));
    const como = pintar({ user: guardado, año: 2026, trm: 0 });
    expect(pintar({ user: { ...guardado, trm: 3900 }, año: 2026, trm: 3900 })).toBe(como);
    expect(pintar({ user: { ...guardado, trm: 5000 }, año: 2026, trm: 5000 })).toBe(como);
  });
  it("con montos en dólares y sin tasa todavía: lo dice y no ofrece guardar; cuando carga la tasa, sí", () => {
    const u = { ...conDolares(), trm: undefined };
    const sin = pintar({ user: u, año: 2026, trm: 0 });
    expect(sin).toContain("anio-anterior-sin-tasa");
    expect(sin).toContain("Tienes montos en dólares y todavía no cargó la tasa del dólar: 2026 se puede guardar cuando cargue, para que quede con una tasa de verdad.");
    expect(sin).not.toContain("anio-anterior-guardar");
    const con = pintar({ user: { ...u, trm: 4000 }, año: 2026, trm: 4000 });
    expect(con).not.toContain("anio-anterior-sin-tasa"); expect(con).toContain("anio-anterior-guardar");
    // Sin dólares, la tasa no hace falta para guardar.
    const sinDolares = pintar({ user: { ...cuenta(), trm: undefined }, año: 2026, trm: 0 });
    expect(sinDolares).not.toContain("anio-anterior-sin-tasa"); expect(sinDolares).toContain("anio-anterior-guardar");
  });
});

describe("una deuda que se terminó de pagar después no le quita cuotas al año que pasó", () => {
  // Marcar una deuda como pagada en enero de 2027 dejaba su cuota de 2026 solo en enero: el mes del pago no llevaba año.
  const carro = { id: "car", n: "Credito carro", tp: "loan", mt: 40_000_000, pg: 800_000, ts: 15, owner: "own_1" };
  const pagadaEnEnero2027 = marcarPagada(carro, 1, 2027, new Date("2027-01-02T15:00:00-05:00"));
  const cuotas = (d, año) => Array.from({ length: 12 }, (_, i) => cuotaDeudaDelMes(d, d.pg, año, i + 1, 4000));
  it("pagada en enero de 2027: en 2026 su cuota va los 12 meses; en 2027, solo enero; en 2028, nada", () => {
    expect(pagadaEnEnero2027).toMatchObject({ pagada: true, pagadaMes: 1, pagadaAnio: 2027, hastaMes: 1, hastaAnio: 2027, mt: 0 });
    expect(cuotas(pagadaEnEnero2027, 2026)).toEqual(new Array(12).fill(800_000));
    expect(cuotas(pagadaEnEnero2027, 2027)).toEqual([800_000, ...new Array(11).fill(0)]);
    expect(cuotas(pagadaEnEnero2027, 2028)).toEqual(new Array(12).fill(0));
    // Antes de marcarla, 2026 era igual.
    expect(cuotas(carro, 2026)).toEqual(cuotas(pagadaEnEnero2027, 2026));
  });
  it("pagada en octubre de 2026: en 2026 va hasta octubre (su año de pago no cambia) y en 2025 los 12 meses", () => {
    const d = marcarPagada(carro, 10, 2026, new Date("2026-10-20T15:00:00-05:00"));
    expect(cuotas(d, 2026)).toEqual([...new Array(10).fill(800_000), 0, 0]);
    expect(cuotas(d, 2025)).toEqual(new Array(12).fill(800_000));
    expect(cuotas(d, 2027)).toEqual(new Array(12).fill(0));
  });
  it("`deudaEnElAnio` solo cambia la lectura de un año anterior al del pago, y no toca la deuda guardada", () => {
    const como = JSON.stringify(pagadaEnEnero2027);
    expect(deudaEnElAnio(pagadaEnEnero2027, 2027)).toBe(pagadaEnEnero2027);
    expect(deudaEnElAnio(pagadaEnEnero2027, 2028)).toBe(pagadaEnEnero2027);
    const en2026 = deudaEnElAnio(pagadaEnEnero2027, 2026);
    expect(en2026.pagada).toBe(true); expect(en2026.hastaMes).toBeUndefined(); expect(en2026.pagadaMes).toBeUndefined();
    expect(JSON.stringify(pagadaEnEnero2027)).toBe(como);
    // Sin año de pago conocido, o sin estar pagada, queda como está.
    const sinAño = { ...carro, pagada: true, pagadaMes: 3, hastaMes: 3, mt: 0 };
    expect(deudaEnElAnio(sinAño, 2026)).toBe(sinAño); expect(deudaEnElAnio(carro, 2026)).toBe(carro); expect(deudaEnElAnio(null, 2026)).toBeNull();
    // Un número que no es un año (un mes, un índice) no cambia nada.
    [12, 0, 7, NaN, "x", undefined].forEach((raro) => expect(deudaEnElAnio(pagadaEnEnero2027, raro)).toBe(pagadaEnEnero2027));
  });
  it("en la pantalla: «Años anteriores · 2026» armado con lo de hoy no cambia al marcar la deuda como pagada en enero de 2027", () => {
    const antes = { ...cuenta(), deu: [...cuenta().deu, carro] };
    const despues = { ...cuenta(), deu: [...cuenta().deu, pagadaEnEnero2027] };
    const pintar = (u) => renderToStaticMarkup(React.createElement(AnioAnterior, { user: u, año: 2026, trm: 4000 }));
    const tabla = (h) => h.slice(h.indexOf("Detalle mes a mes"));
    expect(tabla(pintar(despues))).toBe(tabla(pintar(antes)));
    // Cuotas de febrero de 2026: hipoteca 5.000.000 + el crédito que se pagó en diciembre de 2026 2.000.000 + carro 800.000.
    expect(tabla(pintar(despues))).toMatch(/Febrero<\/td>.*?\$7\.800\.000/);
    // Sin la regla, al carro solo le quedaba la cuota de enero: febrero daba 7.000.000.
    expect(tabla(pintar(despues))).not.toMatch(/Febrero<\/td>(?:(?!<\/tr>).)*\$7\.000\.000/);
  });
});

describe("el año dice con qué tasa quedó pasado a pesos lo que está en dólares", () => {
  const conDolares = () => { const u = cuenta(); u.ingresos.push({ id: "usd", nombre: "Ingreso en dólares", mensual: 1_000, frecuencia: "mensual", categoria: "Honorarios", tipo: "fijo", moneda: "USD", owner: "own_1" }); return u; };
  const pintar = (props) => renderToStaticMarkup(React.createElement(AnioAnterior, { trm: 4000, onGuardar: () => {}, onQuitar: () => {}, ...props }));
  it("guardado con 4.000: lo dice, aunque la tasa de hoy (la que se ve arriba) sea otra", () => {
    const u = conDolares();
    const guardado = JSON.parse(JSON.stringify({ ...u, aniosAnteriores: conFoto({}, alGuardarFoto(fotoDelAnio(u, 2026, { trm: 4000 }))) }));
    const html = pintar({ user: { ...guardado, trm: 5200 }, año: 2026, trm: 5200 });
    expect(html).toContain("anio-anterior-tasa");
    expect(html).toContain("Lo que está en dólares va pasado a pesos a $4.000 por dólar.");
    expect(html).not.toContain("$5.200 por dólar");
  });
  it("con decimales se dicen; sin montos en dólares no se dice nada", () => {
    const u = conDolares();
    expect(pintar({ user: { ...u, trm: 3757.08 }, año: 2026, trm: 3757.08 })).toContain("a $3.757,08 por dólar.");
    expect(fotoTieneDolares(fotoDelAnio(cuenta(), 2026, { trm: 4000 }))).toBe(false);
    expect(pintar({ user: cuenta(), año: 2026 })).not.toContain("anio-anterior-tasa");
  });
});

describe("lo que vendiste en un año que ya pasó se dice en pasado", () => {
  const T = { card: "#fff", border: "#eee", bg3: "#fafafa", txt: "#000", txt2: "#555" };
  const fm = (n) => "$" + Math.round(n).toLocaleString("es-CO");
  const conVenta2026 = () => {
    const u = cuenta();
    u.inv[0] = { ...u.inv[0], ventaAnio: 2026, ventaMes: 6 };
    u.inv.push({ id: "cdt", n: "CDT de prueba", tp: "CDT", va: 100_000_000, vc: 100_000_000, venceAnio: 2026, venceMes: 0 }); // vence en 2026, sin mes escrito
    u.usosCapital = { 2026: [
      { id: "u_1", tipo: "invierte", nombre: "Fondo de prueba", monto: 300_000_000, mes: 8, renta: 3_000_000, rentaDesde: 8, cat: "Rendimiento" },
      { id: "u_2", tipo: "deuda", ref: "id:zzz", nombre: "Una deuda que ya no está", monto: 10_000_000, mes: 9 }, // no contó
    ] };
    return u;
  };
  const caja = (props) => renderToStaticMarkup(React.createElement(VentasDelAnio, { user: paraLeerElAnio(conVenta2026(), 2026), año: 2026, fm, tokens: T, ...props }));
  it("en «Años anteriores»: vendiste, pagó, te quedó; sin «ponle el mes» ni lo guardado que no contó", () => {
    const html = caja({ pasado: true });
    expect(html).toContain("Lo que vendiste en 2026");
    expect(html).toContain("Desde el mes de cada venta no contaron su renta, sus gastos ni la cuota de la deuda que esa venta pagó. Lo que quedó fue capital disponible desde ese mes.");
    expect(html).toContain("Pagó su deuda"); expect(html).toContain("= Te quedó de capital disponible");
    expect(html).toContain("venció en"); expect(html).toContain("Lo que devolvió");
    expect(html).toContain("No tenía mes escrito: cuenta en diciembre.");
    expect(html).toContain("Te llegó la venta de Casa de prueba");
    expect(html).toContain("Creaste la inversión Fondo de prueba. Te pagó $3.000.000 al mes desde agosto.");
    expect(html).toContain("te quedaban"); expect(html).toContain("= Sin usar al terminar 2026");
    ["Lo que vendes en 2026", "Paga su deuda", "= Te queda de capital", "Ponle el mes en Patrimonio", "Te llega la venta", "Creas la inversión", "te quedan ", "= Por usar al terminar", "capital-sin-efecto", "hoy no cuenta"]
      .forEach((t) => expect(html).not.toContain(t));
  });
  it("en «Resultado» del año en curso sigue en presente, como estaba", () => {
    const html = caja({});
    expect(html).toContain("Lo que vendes en 2026, según Patrimonio");
    expect(html).toContain("Paga su deuda"); expect(html).toContain("= Te queda de capital disponible");
    expect(html).toContain("Ponle el mes en Patrimonio");
    expect(html).toContain("Te llega la venta de Casa de prueba"); expect(html).toContain("= Por usar al terminar 2026");
    expect(html).toContain("capital-sin-efecto");
  });
  it("sin ventas ese año, en «Años anteriores» la caja no aparece aunque haya decisiones guardadas que no contaron", () => {
    const u = cuenta(); u.usosCapital = { 2026: [{ id: "u_1", tipo: "invierte", nombre: "Fondo de prueba", monto: 300_000_000, mes: 8 }] };
    const leido = paraLeerElAnio(u, 2026);
    expect(capitalDelAnio(leido, 2026).guardadas).toHaveLength(1);
    expect(renderToStaticMarkup(React.createElement(VentasDelAnio, { user: leido, año: 2026, fm, tokens: T, pasado: true }))).toBe("");
    expect(renderToStaticMarkup(React.createElement(VentasDelAnio, { user: leido, año: 2026, fm, tokens: T }))).toContain("Tu capital en 2026");
  });
  it("la tabla del capital dice lo mismo en pasado: pagaste, abonaste, invertiste", () => {
    const c = capitalDelAnio(paraLeerElAnio(conVenta2026(), 2026), 2026);
    const enPasado = renderToStaticMarkup(React.createElement(TablaCapital, { ventas: c.ventas, usos: c.usos, año: 2026, pasado: true }));
    const enPresente = renderToStaticMarkup(React.createElement(TablaCapital, { ventas: c.ventas, usos: c.usos, año: 2026 }));
    expect(enPasado).toContain("Te llegó la venta de Casa de prueba"); expect(enPresente).toContain("Te llega la venta de Casa de prueba");
    expect(enPasado).toContain("Venció CDT de prueba: te devolvieron su valor"); expect(enPresente).toContain("Vence CDT de prueba: te devuelven su valor");
    // Las cifras son las mismas: solo cambia el tiempo del verbo.
    const cifras = (h) => h.match(/\$[\d.]+/g);
    expect(cifras(enPasado)).toEqual(cifras(enPresente));
  });
});

describe("la vigencia y lo típico de un renglón se calculan para el año que se mira", () => {
  // «Resultado» abre el detalle de un mes y compara cada renglón con lo típico de su año. Antes esas cuentas leían el año del
  // reloj: el detalle de un mes de 2026 visto en 2027 decía de 2026 lo que pasa en 2027.
  const L = (item, año) => paraLeerElAnio({ ingresos: [item] }, año).ingresos[0];
  const honorarios = { id: "hon", nombre: "Honorarios hasta octubre de 2026", mensual: 3_000_000, frecuencia: "mensual", finAnio: 2026, finMes: 10 };
  it("algo que terminó en octubre de 2026: en 2026 va de enero a octubre; en 2027 (hoy) ya no cuenta", () => {
    const en2026 = L(honorarios, 2026), en2027 = L(honorarios, 2027);
    expect(rangoEfectivo(en2026, 2026)).toEqual({ desde: 1, hasta: 10 });
    expect(montoPromedioMensual(en2026, 2026)).toBe(2_500_000);      // 10 meses de 3 millones, repartidos en 12
    expect(totalAnualItem(en2026, 2026)).toBe(30_000_000);
    expect(mesesActivosDelAño(en2026, 2026)).toBe(10);
    // Sin decir el año se calcula para el año en curso (2027), como siempre: ahí ya terminó.
    expect(montoPromedioMensual(en2027)).toBe(0); expect(totalAnualItem(en2027)).toBe(0);
    expect(rangoEfectivo(en2027).hasta).toBe(0);
    // Con el renglón de 2026 y sin decir el año salía lo de 2027: cero. Era lo que mostraba el detalle del mes.
    expect(montoPromedioMensual(en2026)).toBe(0);
  });
  it("algo que empieza en marzo de 2027: en 2026 no existe; en 2027 cuenta desde marzo", () => {
    const nuevo = { id: "nue", nombre: "Ingreso que empieza en marzo de 2027", mensual: 2_000_000, frecuencia: "mensual", desdeAnio: 2027, desdeMes: 3 };
    expect(montoPromedioMensual(L(nuevo, 2026), 2026)).toBe(0); expect(totalAnualItem(L(nuevo, 2026), 2026)).toBe(0);
    expect(totalAnualItem(L(nuevo, 2027), 2027)).toBe(20_000_000);
    expect(totalAnualItem(L(nuevo, 2027))).toBe(20_000_000);          // sin año = el año en curso
  });
  it("sin año, o con algo que no es un año (el índice de un .map), se calcula para el año en curso", () => {
    const en2027 = L(honorarios, 2027), vivo = { id: "sal", nombre: "Salario", mensual: 15_000_000, frecuencia: "mensual" };
    [undefined, null, 0, 1, 7, "x", NaN].forEach((raro) => {
      expect(montoPromedioMensual(vivo, raro)).toBe(15_000_000);
      expect(totalAnualItem(vivo, raro)).toBe(180_000_000);
      expect(montoPromedioMensual(en2027, raro)).toBe(0);
      expect(rangoEfectivo(vivo, raro)).toEqual({ desde: 1, hasta: 12 });
    });
    expect([vivo, vivo].map(montoPromedioMensual)).toEqual([15_000_000, 15_000_000]);
    expect([vivo, vivo].map(totalAnualItem)).toEqual([180_000_000, 180_000_000]);
  });
});


describe("«Resultado» del año en curso sigue igual", () => {
  it("con el año en curso: sus flechas, sus próximos pagos y el impuesto calculado con lo de hoy", () => {
    const u = cuenta();
    const html = renderToStaticMarkup(React.createElement(FlujoAnual, { user: paraLeerElAnio(u, 2027), trm: 4000 }));
    expect(html).toContain("Resultado 2027"); expect(html).toContain("Cómo se comporta tu año 2027");
    expect(html).toContain("◀"); expect(html).toContain("▶");
    expect(html).toContain("Próximos pagos del año");
    expect(html).not.toContain("Años anteriores"); expect(html).not.toContain("anio-anterior-aviso");
    // El impuesto que entra al mes a mes es el de hoy (no el del cierre del año pasado).
    const hoy = estimarImpuestoReferente(u, calibracionReferente(u, { modo: "actual" }));
    const saldo = Math.round(saldoImpuestoDelMes(hoy.detalle, u.owners, 9));
    expect(saldo).toBeGreaterThan(0);
    expect(html).toContain("$" + saldo.toLocaleString("es-CO"));
  });
});
