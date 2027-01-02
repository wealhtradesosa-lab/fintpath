// 1-ene-2027 (Santiago: «¿dónde queda entonces el año 2026 como histórico, como años pasados?»).
// «Años anteriores»: el año que pasó queda guardado como cerró y no se mueve más (lib/aniosAnteriores.js). Los datos de Mi
// dinero no llevan año: sin una copia, cada cambio que la persona hace para el año nuevo cambia también el año que pasó.
// Datos inventados.
import { describe, it, expect, vi, afterEach } from "vitest";
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-01-02T15:00:00-05:00")); });
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  CLAVES_DEL_ANIO, fotoDelAnio, alGuardarFoto, esFoto, fotoGuardada, aniosGuardados, aniosDelMenu, conFoto, sinFoto,
  mismaCuenta, copiaAutomaticaDelAnio, paraApartar, fotoApartada, claveApartado,
} from "../../src/lib/aniosAnteriores.js";
import { impuestoDelAnioCerrado, impuestoReferenteAlCierre, estimarImpuestoReferente, calibracionReferente, saldoImpuestoDelMes } from "../../src/lib/impuestoReferente.js";
import { paraLeerElAnio } from "../../src/lib/lecturaDelAnio.js";
import { fijarAhora } from "../../src/lib/flowHelpers.js";
import { DEFAULT_AG } from "../../src/lib/taxCO.js";
import AnioAnterior, { fechaLarga } from "../../src/components/AnioAnterior.jsx";
import FlujoAnual from "../../src/components/FlujoAnual.jsx";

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

describe("la copia automática del navegador", () => {
  const copia = (date, datos) => ({ date, data: JSON.stringify(datos) });
  const en = (mensual, extra = {}) => { const u = cuenta(); u.ingresos[0].mensual = mensual; return { ...u, ...extra }; };
  it("toma la más reciente del año que pasó, en hora local, y de esta misma cuenta", () => {
    const copias = [
      copia("2026-12-29T15:00:00.000Z", en(14_000_000)),
      copia("2026-12-31T20:00:00.000Z", en(15_000_000)),
      copia("2027-01-01T13:00:00.000Z", en(16_500_000)),                                     // ya es del año nuevo
      copia("2026-12-31T22:00:00.000Z", en(1, { p: { name: "Otra", email: "otra@ejemplo.com" } })), // otra cuenta en el mismo navegador
      copia("2026-12-31T23:00:00.000Z", en(2, { p: { name: "Demo", email: "prueba@ejemplo.com", demo: true } })),
      { date: "2026-12-31T23:30:00.000Z", data: "{esto no es json" },
      { date: "no es fecha", data: "{}" }, null,
    ];
    const c = copiaAutomaticaDelAnio(copias, 2026, cuenta());
    expect(c.fecha).toBe("2026-12-31T20:00:00.000Z");
    expect(c.datos.ingresos[0].mensual).toBe(15_000_000);
    expect(copiaAutomaticaDelAnio(copias, 2025, cuenta())).toBeNull();
    expect(copiaAutomaticaDelAnio([], 2026, cuenta())).toBeNull();
    expect(copiaAutomaticaDelAnio(null, 2026, cuenta())).toBeNull();
  });
  it("una copia tomada el 31 de diciembre por la noche (ya 1 de enero en hora universal) sigue siendo del año que pasó", () => {
    // Las pruebas corren en hora universal: esta copia es del 1 de enero allá. Con el año local se decide; aquí solo se
    // comprueba que se usa el año de la fecha local del equipo, sea cual sea.
    const f = "2027-01-01T03:30:00.000Z", añoLocal = new Date(f).getFullYear();
    const c = copiaAutomaticaDelAnio([copia(f, en(15_000_000))], añoLocal, cuenta());
    expect(c && c.fecha).toBe(f);
    expect(copiaAutomaticaDelAnio([copia(f, en(15_000_000))], añoLocal - 1, cuenta())).toBeNull();
  });
  it("de quién es una copia: manda el correo; si a alguno le falta, los renglones que comparten", () => {
    expect(mismaCuenta(cuenta(), { ...cuenta(), p: { email: " PRUEBA@ejemplo.com " } })).toBe(true);
    // Con correo en los dos y distinto, no es la misma cuenta aunque los datos sean iguales (una copia importada de otra persona).
    expect(mismaCuenta(cuenta(), { ...cuenta(), p: { email: "otra@ejemplo.com" } })).toBe(false);
    // Sin correo en alguno: es la misma si comparten activos, ingresos o deudas con el mismo id…
    const sinCorreo = { ...cuenta(), p: { name: "Sin correo", email: "" } };
    expect(mismaCuenta(sinCorreo, cuenta())).toBe(true); expect(mismaCuenta(cuenta(), sinCorreo)).toBe(true); expect(mismaCuenta(sinCorreo, sinCorreo)).toBe(true);
    expect(copiaAutomaticaDelAnio([copia("2026-12-31T20:00:00.000Z", sinCorreo)], 2026, sinCorreo).fecha).toBe("2026-12-31T20:00:00.000Z");
    // …y no lo es si no comparten ninguno, o si alguno no tiene nada cargado.
    const otros = { ...sinCorreo, inv: [{ id: "x1" }], ingresos: [{ id: "x2" }], deu: [{ id: "x3" }] };
    expect(mismaCuenta(otros, sinCorreo)).toBe(false);
    expect(mismaCuenta({ p: {}, inv: [], ingresos: [], deu: [] }, sinCorreo)).toBe(false);
    // La demostración nunca cuenta, ni de un lado ni del otro.
    expect(mismaCuenta({ ...cuenta(), p: { email: "prueba@ejemplo.com", demo: true } }, cuenta())).toBe(false);
    expect(mismaCuenta(cuenta(), { ...cuenta(), p: { email: "prueba@ejemplo.com", demo: true } })).toBe(false);
    expect(mismaCuenta(null, cuenta())).toBe(false); expect(mismaCuenta(cuenta(), null)).toBe(false);
  });
  it("la copia del año se aparta con su cuenta, y solo vale para ese año y esa cuenta", () => {
    const f = fotoDelAnio(cuenta(), 2026, { copiaDel: "2026-12-31T20:00:00.000Z" });
    const ap = JSON.parse(JSON.stringify(paraApartar(f, cuenta())));
    expect(ap.cuenta).toBe("prueba@ejemplo.com");
    expect(fotoApartada(ap, 2026, cuenta())).toEqual(f);
    expect(fotoApartada(ap, 2025, cuenta())).toBeNull();
    expect(fotoApartada(ap, 2026, { p: { email: "otra@ejemplo.com" } })).toBeNull();
    expect(fotoApartada(null, 2026, cuenta())).toBeNull();
    // Sin correo se aparta igual, y se reconoce por los renglones que comparte con la cuenta.
    const sinCorreo = { ...cuenta(), p: { name: "Sin correo", email: "" } };
    const apSin = JSON.parse(JSON.stringify(paraApartar(f, sinCorreo)));
    expect(apSin.cuenta).toBe("");
    expect(fotoApartada(apSin, 2026, sinCorreo)).toEqual(f);
    expect(fotoApartada(apSin, 2026, { p: { email: "" }, inv: [{ id: "x1" }], ingresos: [{ id: "x2" }], deu: [] })).toBeNull();
    expect(paraApartar(f, { p: { demo: true } })).toBeNull();
    expect(paraApartar({ año: 2026 }, cuenta())).toBeNull();
    expect(claveApartado(2026)).toBe("fp3_cierre_2026");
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
    expect(html).toContain("Hoy se arma con lo que tienes escrito en Mi dinero, contando solo lo de 2026. Revísalo. Cuando lo guardes, queda fijo.");
    expect(html).toContain("Guardar 2026 como quedó");
    expect(html).not.toContain("anio-anterior-ver-hoy"); expect(html).not.toContain("anio-anterior-quitar");
  });
  it("es un año cerrado: sin flechas de año, sin pagos próximos ni vencidos, sin «(actual)» y sin decisiones por tomar", () => {
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaAnio: 2026, ventaMes: 6 }; // una venta escrita para el año que pasó
    const html = pintar({ user: u, año: 2026 });
    expect(html).not.toContain("◀"); expect(html).not.toContain("▶");
    expect(html).not.toContain("Próximos pagos del año"); expect(html).not.toContain("VENCIDO"); expect(html).not.toContain("SE PAGA ESTE MES");
    expect(html).not.toContain("(actual)"); expect(html).not.toContain("PRÓXIMO PICO"); expect(html).not.toContain("PRÓXIMO VALLE");
    expect(html).toContain("Lo que vendes en 2026, según Patrimonio");     // la venta de ese año se ve…
    expect(html).not.toContain("Pagar una deuda"); expect(html).not.toContain("Crear una inversión nueva"); // …pero no se decide nada
  });
  it("cuenta solo lo de ese año: lo que terminó en 2026 entra hasta su mes y lo que empieza en 2027 no entra", () => {
    const tabla = desdeLaTabla(pintar({ user: cuenta(), año: 2026 }));
    // Enero: salario 15 + arriendo 9 + contrato 5 + honorarios 3 = 32 millones. Noviembre: salario 15 + arriendo 9 = 24.
    expect(tabla).toMatch(/Enero<\/td>.*?\$32\.000\.000/);
    expect(tabla).toMatch(/Noviembre<\/td>.*?\$24\.000\.000/);
    expect(tabla).not.toContain("$34.000.000"); // con el ingreso que empieza en 2027, enero daría 34
  });
  it("con la copia automática: muestra el año con esa copia, dice de cuándo es y deja verlo con lo de hoy", () => {
    const enDiciembre = cuenta();                                   // así estaba en diciembre
    const hoy = cuenta(); hoy.ingresos[0].mensual = 16_500_000;     // hoy el salario ya se cambió pensando en 2027
    const deCopia = fotoDelAnio(enDiciembre, 2026, { copiaDel: "2026-12-31T20:00:00.000Z", trm: 4000 });
    const html = pintar({ user: hoy, año: 2026, fotoDeCopia: deCopia });
    expect(html).toContain('data-estado="copia"');
    expect(html).toContain("Lo que ves sale de la copia automática de tus datos del 31 de diciembre de 2026: así estaba tu 2026 antes de los cambios de este año. Revísalo. Cuando lo guardes, queda fijo.");
    expect(html).toContain("Verlo con lo que está escrito hoy en Mi dinero");
    expect(desdeLaTabla(html)).toMatch(/Enero<\/td>.*?\$32\.000\.000/);          // con el salario de diciembre
    expect(desdeLaTabla(html)).not.toContain("$33.500.000");
    // Sin la copia, la misma cuenta de hoy mostraría el salario nuevo.
    expect(desdeLaTabla(pintar({ user: hoy, año: 2026 }))).toMatch(/Enero<\/td>.*?\$33\.500\.000/);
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
    const deCopia = { ...u, aniosAnteriores: conFoto({}, alGuardarFoto(fotoDelAnio(u, 2026, { copiaDel: "2026-12-31T20:00:00.000Z" }))) };
    expect(pintar({ user: deCopia, año: 2026 })).toContain("Sale de la copia automática de tus datos del 31 de diciembre de 2026.");
    // Se guardó con lo escrito ese día (desde otro equipo) y este navegador sí tiene la copia del cierre: se dice cómo usarla.
    const copiaAqui = fotoDelAnio(u, 2026, { copiaDel: "2026-12-31T20:00:00.000Z" });
    expect(pintar({ user: deHoy, año: 2026, fotoDeCopia: copiaAqui })).toContain("En este navegador hay una copia automática de tus datos del 31 de diciembre de 2026: para usarla, quita lo guardado y guárdalo de nuevo.");
    expect(pintar({ user: deCopia, año: 2026, fotoDeCopia: copiaAqui })).not.toContain("anio-anterior-copia-sin-usar");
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
