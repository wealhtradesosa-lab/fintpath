// 31-dic-2026. Al cambiar de año, lo guardado en «Próximos 10 años» no se puede correr de año.
// En un escenario, «año 1» es el año en que se armó. Antes se leía siempre como el año en curso: el 1 de enero, la venta puesta
// en 2027 aparecía en 2028, la inversión nueva de 2027 en 2028… y lo que viene de Patrimonio, Ingresos o Deudas (con su año
// calendario) no se movía: el escenario quedaba descuadrado. Ahora lo guardado lleva su año base y, mientras no se pase al año
// nuevo, se sigue leyendo desde ese año: el 2 de enero se ve exactamente lo mismo que el 31 de diciembre.
// Los nombres y las cifras de estas pruebas son inventados.
import { describe, it, expect, vi, afterEach } from "vitest";
import { proyectarFuturo10, cuentaPorAnio, fotosPorAnio, fijarAnioBaseF10, anioBaseF10, conAnioBaseF10, hoyF10, conHoyDeEscenarios, anioCal, inversionesHoy, ingresosSueltosHoy, gastosLista, sugerirVinculados, vencimientosPatrimonio, finalesDeDatos, anioPagoDeuda, aportesPlanDe } from "../../src/lib/futuro10.js";
import { impuestosPorAnio } from "../../src/lib/impuestosFuturo.js";
import { getMesActual } from "../../src/lib/flowHelpers.js";
import { bloquePlanes } from "../../src/lib/contextoAsesor.js";
import { estimarImpuesto } from "../../src/lib/taxCO.js";
import { calibracionReferente, estimarImpuestoReferente, impuestoReferenteAlCierre } from "../../src/lib/impuestoReferente.js";
import { anioBaseDe, conAnioBase, anioDeEscenarios, tieneAlgoPorAnio, hayEscenarios, ANIO_SIN_ANOTAR } from "../../src/lib/anioEscenarios.js";

const DIC31 = new Date("2026-12-31T15:00:00-05:00"), ENE2 = new Date("2027-01-02T15:00:00-05:00");
const BASE = { escenario: "base", decisiones: {}, norte: "equilibrio", mezcla: null, nuevas: [], reinversiones: [], futuros: { ingresos: [], activos: [], gastos: [] }, sinAutomaticos: true };
const fondo = (nombre, monto, anio, extra = {}) => ({ preset: "custom", nombre, monto, anio, rendimientoNomPct: 14, pctRecibe: 100, fuente: "venta", ...extra });
// Una cuenta con de todo lo que depende del calendario: cosas que empiezan o terminan en 2026, 2027 y después.
const user = { inflacionPct: 4, trm: 4200,
  inv: [
    { id: "b", n: "Bodega", tp: "Real Estate", va: 6000e6, vc: 2000e6, ventaAnio: 2028, ventaPrecio: 6500e6 },
    { id: "l", n: "Local", tp: "Real Estate", va: 1500e6 },
    { id: "cdt", n: "CDT", tp: "CDT", va: 300e6, venceAnio: 2027, venceMes: 6, r: 11 },
    { id: "c", n: "Cuenta", tp: "Cash", va: 500e6 },
    { id: "f", n: "Fondo Viejo", tp: "ETF", va: 1000e6, aportesPlan: [{ anio: 2027, monto: 50e6 }, { anio: 2029, monto: 80e6 }] },
  ],
  ingresos: [
    { id: "s", nombre: "Salario", categoria: "Salario", mensual: 40e6, frecuencia: "mensual", finAnio: 2028, finMes: 6 },
    { id: "a", nombre: "Arriendo local", categoria: "Arriendo", mensual: 9e6, frecuencia: "mensual", activoId: "l" },
    { id: "p", nombre: "Pensión", categoria: "Pensión", mensual: 12e6, frecuencia: "mensual", desdeAnio: 2029, desdeMes: 3 },
    { id: "x", nombre: "Contrato corto", categoria: "Honorarios", mensual: 6e6, frecuencia: "mensual", finAnio: 2026, finMes: 10 },
    { id: "y", nombre: "Contrato de fin de año", categoria: "Honorarios", mensual: 5e6, frecuencia: "mensual", finAnio: 2026, finMes: 12 },
    { id: "z", nombre: "Renta nueva", categoria: "Arriendo", mensual: 7e6, frecuencia: "mensual", desdeAnio: 2027, desdeMes: 10 },
  ],
  gas: { Vida: [{ id: "g1", n: "Mercado", m: 15e6 }, { id: "g2", n: "Colegio", m: 4e6, finAnio: 2030, finMes: 11 }, { id: "g3", n: "Universidad", m: 6e6, desdeAnio: 2031 }, { id: "g4", n: "Seguro", m: 12e6, frecuencia: "anual", mes: 12 }] },
  deu: [{ id: "d1", n: "Crédito carro", mt: 80e6, s: 80e6, pg: 3e6, r: 14 }, { id: "d2", n: "Saldo local", mt: 300e6, pg: 0, tipoInteres: "sin_interes", pagoUnicoAnio: 2028 }, { id: "d3", n: "Crédito futuro", mt: 200e6, pg: 4e6, r: 13, desdeAnio: 2028 }] };
// Un escenario armado en 2026: vende el local en 2028 (año 3), crea un fondo en 2027 (año 2) y otro en 2029, le invierte más en 2028…
const cfg = { ...BASE, decisiones: { l: { accion: "termina", desde: 3 } }, nuevas: [fondo("Fondo Alfa", 1000e6, 2), fondo("Fondo Beta", 800e6, 4, { pctRecibe: 0 })],
  reinversiones: [{ activoId: "nueva_0", monto: 500e6, anio: 3, fuente: "venta" }, { activoId: "f", monto: 100e6, anio: 4, fuente: "venta" }],
  pagarDeudas: { d1: 2027 }, mesReparto: { 2: [{ tipo: "inversion", id: "nueva_0", mensual: 2e6, nombre: "" }], 5: [{ tipo: "gasto", mensual: 1e6, nombre: "Viaje" }] },
  sobraDestinos: [{ id: "f", pct: 20 }], sobraDesde: 3, abonosDeuda: { d3: { 4: 50e6 } }, retirosActivos: { f: { 6: 100e6 } } };
const redondo = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === "number" ? Math.round(v) : v)));
const todo = (c) => { const r = proyectarFuturo10(user, c), r0 = proyectarFuturo10(user, BASE);
  return redondo({ r, cuenta: cuentaPorAnio(r, c, fotosPorAnio(user, c, r)), impuestos: impuestosPorAnio(user, r, r0, { estimar: (u) => ({ impuesto: (u.ingresos || []).length * 1e6, detalle: [] }), cfg: c }),
    inversiones: inversionesHoy(user, c), sueltos: ingresosSueltosHoy(user, c), gastos: gastosLista(user, c), vinculados: sugerirVinculados(user, "l"), vencen: vencimientosPatrimonio(user), finales: finalesDeDatos(user),
    años: [1, 2, 10].map(anioCal), pagaDeuda: anioPagoDeuda({ id: "d1" }, c.pagarDeudas), aportes: aportesPlanDe(user.inv[4]) }); };

afterEach(() => { vi.useRealTimers(); fijarAnioBaseF10(null); });

describe("el año base de lo guardado en «Próximos 10 años»", () => {
  it("sin nada guardado no hay año base: lo que se arme empieza en el año en curso", () => {
    expect(anioBaseDe(null)).toBeNull();
    expect(anioBaseDe({})).toBeNull();
    expect(anioBaseDe({ escenarios: [], borrador: { ...BASE } })).toBeNull(); // un borrador recién abierto, sin tocar
  });
  it("una vez anotado, el año base no cambia solo, ni borrándolo todo: lo borrado puede volver con «Deshacer» y volvería corrido", () => {
    expect(anioBaseDe({ anioBase: 2026, escenarios: [], borrador: { ...BASE } })).toBe(2026);
    // Enero de 2027, un borrador de 2026 con una sola inversión nueva: se elimina (queda guardado sin nada vivo) y luego se deshace.
    const con = { escenarios: [], borrador: { ...BASE, nuevas: [fondo("Fondo Alfa", 1e6, 2)] } };
    const sinNada = conAnioBase({ escenarios: [], borrador: { ...BASE, nuevas: [{ preset: "_fuera", _apagada: fondo("Fondo Alfa", 1e6, 2) }] } }, con, 2027);
    expect(sinNada.anioBase).toBe(2026);
    expect(anioBaseDe(sinNada)).toBe(2026); // sigue siendo de 2026…
    const deshecho = conAnioBase(con, sinNada, 2027);
    expect(anioBaseDe(deshecho)).toBe(2026); // …así que al deshacer, el fondo vuelve a su 2027 y no a 2028
    // «Crear escenario nuevo» sobre un borrador de 2026 tampoco lo pasa a 2027 a mitad de camino.
    expect(conAnioBase({ escenarios: [], borrador: { ...BASE } }, con, 2027).anioBase).toBe(2026);
  });
  it("lo guardado antes de que se anotara el año es de 2026", () => {
    expect(ANIO_SIN_ANOTAR).toBe(2026);
    expect(anioBaseDe({ escenarios: [{ id: "e1", config: cfg }] })).toBe(2026);
    expect(anioBaseDe({ escenarios: [], borrador: { ...BASE, nuevas: [fondo("Fondo Alfa", 1e6, 2)] } })).toBe(2026); // solo un borrador con algo por año
    expect(anioBaseDe({ escenarios: [], borrador: { ...BASE, decisiones: { l: { accion: "termina", desde: 3 } } } })).toBe(2026);
  });
  it("con el año anotado, es ese", () => {
    expect(anioBaseDe({ anioBase: 2027, escenarios: [{ id: "e1", config: cfg }] })).toBe(2027);
    expect(anioBaseDe({ anioBase: "2028", escenarios: [{ id: "e1", config: cfg }] })).toBe(2028);
  });
  it("un borrador cuenta si tiene algo puesto por año (lo eliminado también)", () => {
    expect(tieneAlgoPorAnio(BASE)).toBe(false);
    expect(tieneAlgoPorAnio({ ...BASE, nuevas: [{ preset: "_fuera", _apagada: fondo("Vieja", 1, 2) }] })).toBe(true); // lo eliminado estuvo puesto en un año
    expect(tieneAlgoPorAnio({ ...BASE, impuestoManual: { 3: 10e6 } })).toBe(true);
    expect(tieneAlgoPorAnio({ ...BASE, ingresoHoy: { "i:id:s": 30e6 }, reservaTasaPct: 9 })).toBe(false); // lo que cambia «lo de hoy» no va por año
    expect(tieneAlgoPorAnio({ ...BASE, futuros: { ingresos: [], activos: [], gastos: [{ nombre: "Viaje", desde: 3 }] } })).toBe(true);
    expect(tieneAlgoPorAnio({ ...BASE, mesReparto: { 2: [] } })).toBe(true);
    expect(tieneAlgoPorAnio({ ...BASE, pagarDeudas: { d1: 2027 } })).toBe(true);
    expect(hayEscenarios({ escenarios: [{ id: "e1", config: BASE }] })).toBe(true);
  });
  it("al guardar se anota: el que ya traía lo guardado, o el año en curso si se empieza de cero", () => {
    const viejo = { escenarios: [{ id: "e1", config: cfg }] };
    expect(conAnioBase({ ...viejo, borrador: cfg }, viejo, 2026).anioBase).toBe(2026);
    expect(conAnioBase({ ...viejo, borrador: cfg }, viejo, 2027).anioBase).toBe(2026); // en enero sigue siendo de 2026: nada se corre
    expect(conAnioBase({ escenarios: [{ id: "n", config: cfg }] }, {}, 2027).anioBase).toBe(2027); // el primero de una cuenta, en 2027
    expect(conAnioBase({ escenarios: [{ id: "n", config: cfg }] }, { anioBase: 2026, escenarios: [], borrador: BASE }, 2027).anioBase).toBe(2026); // lo anotado manda
    expect(conAnioBase({ anioBase: 2030, escenarios: [{ id: "e1", config: cfg }] }, { anioBase: 2027, escenarios: [{ id: "e1", config: cfg }] }, 2028).anioBase).toBe(2027);
    expect(conAnioBase(null, viejo)).toBeNull();
  });
  it("el menú rotula con el año base si es de un año anterior; si no, con el año en curso", () => {
    const viejo = { escenarios: [{ id: "e1", config: cfg }] };
    expect(anioDeEscenarios(viejo, 2026)).toBe(2026);
    expect(anioDeEscenarios(viejo, 2027)).toBe(2026);
    expect(anioDeEscenarios({}, 2027)).toBe(2027);
    expect(anioDeEscenarios({ ...viejo, anioBase: 2027 }, 2027)).toBe(2027);
    expect(anioDeEscenarios({ ...viejo, anioBase: 2031 }, 2027)).toBe(2027); // un año base adelantado no cuenta
  });
});

describe("al cambiar de año, los escenarios siguen en sus años", () => {
  it("lo que pasaba: el 2 de enero todo lo puesto por año en el escenario se corría un año", () => {
    vi.useFakeTimers(); vi.setSystemTime(DIC31);
    const antes = proyectarFuturo10(user, cfg);
    expect(anioCal(1)).toBe(2026);
    expect(antes.nuevasDetalle.find((x) => x.nombre === "Fondo Alfa").anio).toBe(2);
    expect(anioCal(2)).toBe(2027); // el fondo empieza en 2027
    vi.setSystemTime(ENE2);
    expect(anioCal(2)).toBe(2028); // …y el 2 de enero, sin año base, el mismo «año 2» ya es 2028
    expect(redondo(proyectarFuturo10(user, cfg).filas)).not.toEqual(redondo(antes.filas));
  });
  it("con el año base, el 2 de enero se calcula y se rotula exactamente lo mismo que el 31 de diciembre", () => {
    vi.useFakeTimers(); vi.setSystemTime(DIC31);
    expect(fijarAnioBaseF10(anioBaseDe({ escenarios: [{ id: "e1", config: cfg }] }))).toBeNull(); // en 2026, lo de 2026 se lee con la fecha de verdad
    const dic = { lleno: todo(cfg), vacio: todo(BASE) };
    vi.setSystemTime(ENE2);
    expect(fijarAnioBaseF10(anioBaseDe({ escenarios: [{ id: "e1", config: cfg }] }))).toBe(2026);
    expect(todo(cfg)).toEqual(dic.lleno);
    expect(todo(BASE)).toEqual(dic.vacio);
    expect([anioCal(1), anioCal(2), anioCal(10)]).toEqual([2026, 2027, 2035]);
    expect(hoyF10().getFullYear()).toBe(2026);
  });
  it("lo que empieza en 2027 no se cuenta dos veces (como de hoy y además como futuro)", () => {
    vi.useFakeTimers(); vi.setSystemTime(ENE2);
    fijarAnioBaseF10(2026);
    const r = proyectarFuturo10(user, BASE);
    expect(r.ingresosHoy.some((i) => i.nombre === "Renta nueva")).toBe(false); // para un escenario de 2026 todavía no ha empezado
    expect(JSON.stringify(r.loQueViene || r.futDatos || r).includes("Renta nueva")).toBe(true); // …y entra en 2027
  });
  it("solo aplica a los cálculos de los escenarios: el resto de la app sigue con la fecha de verdad", () => {
    vi.useFakeTimers(); vi.setSystemTime(ENE2);
    fijarAnioBaseF10(2026);
    expect(getMesActual()).toEqual({ año: 2027, mes: 1 }); // fuera de un cálculo de escenarios, hoy es hoy
    expect(conHoyDeEscenarios(() => getMesActual())).toEqual({ año: 2026, mes: 12 });
    expect(conHoyDeEscenarios(() => conHoyDeEscenarios(() => getMesActual()))).toEqual({ año: 2026, mes: 12 });
    expect(getMesActual()).toEqual({ año: 2027, mes: 1 });
    expect(() => conHoyDeEscenarios(() => { throw new Error("falla adentro"); })).toThrow("falla adentro");
    expect(getMesActual()).toEqual({ año: 2027, mes: 1 }); // aunque algo falle, se suelta
    proyectarFuturo10(user, cfg);
    expect(getMesActual()).toEqual({ año: 2027, mes: 1 });
  });
  it("un año base que no es anterior al año en curso no cambia nada; y se puede soltar", () => {
    vi.useFakeTimers(); vi.setSystemTime(ENE2);
    expect(fijarAnioBaseF10(2027)).toBeNull();
    expect(fijarAnioBaseF10(2031)).toBeNull();
    expect(fijarAnioBaseF10("no es un año")).toBeNull();
    expect(anioCal(1)).toBe(2027);
    expect(fijarAnioBaseF10(2026)).toBe(2026);
    expect(anioBaseF10()).toBe(2026);
    expect(fijarAnioBaseF10(null)).toBeNull();
    expect(anioCal(1)).toBe(2027);
    expect(conHoyDeEscenarios(() => getMesActual())).toEqual({ año: 2027, mes: 1 });
  });
  it("quien calcula un escenario fuera de su pantalla (el asesor) también lo lee desde su año base, y deja todo como estaba", () => {
    vi.useFakeTimers(); vi.setSystemTime(ENE2);
    expect(anioBaseF10()).toBeNull();
    expect(conAnioBaseF10(2026, () => [anioBaseF10(), anioCal(2)])).toEqual([2026, 2027]);
    expect(anioBaseF10()).toBeNull();
    fijarAnioBaseF10(2026);
    expect(conAnioBaseF10(null, () => anioCal(2))).toBe(2028);
    expect(anioBaseF10()).toBe(2026);
    expect(() => conAnioBaseF10(null, () => { throw new Error("falla adentro"); })).toThrow("falla adentro");
    expect(anioBaseF10()).toBe(2026);
    fijarAnioBaseF10(null);
    // Lo que el asesor lee de los planes guardados: en enero, lo mismo que en diciembre.
    const guardado = { escenarios: [{ id: "e1", nombre: "Plan Uno", config: cfg }] };
    const enEnero = bloquePlanes(user, guardado);
    expect(enEnero).toContain("Plan «Plan Uno»");
    expect(anioBaseF10()).toBeNull();
    vi.setSystemTime(DIC31);
    expect(bloquePlanes(user, guardado)).toBe(enEnero);
  });
  it("con la pestaña abierta a medianoche del 31 de diciembre, tampoco se corre nada", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-12-31T23:59:30-05:00"));
    expect(fijarAnioBaseF10(2026)).toBeNull(); // todavía es 2026: se lee con la fecha de verdad
    expect([anioCal(1), anioCal(2)]).toEqual([2026, 2027]);
    vi.setSystemTime(new Date("2027-01-01T00:00:30-05:00")); // pasa la medianoche y nadie vuelve a fijar nada
    expect(anioBaseF10()).toBe(2026);
    expect([anioCal(1), anioCal(2)]).toEqual([2026, 2027]);
    expect(conHoyDeEscenarios(() => getMesActual())).toEqual({ año: 2026, mes: 12 });
  });
  it("los impuestos del escenario se comparan con el impuesto de hoy de ese mismo año, no con el de este", () => {
    // Una cuenta con un ingreso que empieza en 2027: el 2 de enero ya cuenta en «lo de hoy» de verdad, pero no para un escenario de 2026.
    const u = { ...user, owners: [{ id: "own_1", name: "Personal", type: "natural" }], ingresos: [
      { id: "s", nombre: "Salario", categoria: "Salario", mensual: 30e6, frecuencia: "mensual", owner: "own_1" },
      { id: "a", nombre: "Arriendo", categoria: "Arriendo", mensual: 9e6, frecuencia: "mensual", owner: "own_1" },
      { id: "n", nombre: "Contrato nuevo", categoria: "Honorarios", mensual: 20e6, frecuencia: "mensual", desdeAnio: 2027, owner: "own_1" }] };
    const delAnio = (est) => Math.round((est.detalle || []).reduce((t, d) => t + (d.impBruto ?? d.impuesto ?? 0), 0));
    const impuestos = (impHoy) => { const r = proyectarFuturo10(u, cfg), r0 = proyectarFuturo10(u, BASE);
      return redondo(impuestosPorAnio(u, r, r0, { estimar: (uT) => estimarImpuesto({ ...u, ingresos: uT.ingresos }), estHoy: impHoy, cfg })); };
    vi.useFakeTimers(); vi.setSystemTime(DIC31);
    const hoyDic = estimarImpuestoReferente(u, calibracionReferente(u, { modo: "actual" }));
    const dic = impuestos(hoyDic);
    vi.setSystemTime(ENE2);
    fijarAnioBaseF10(2026);
    const hoyEneDeVerdad = estimarImpuestoReferente(u, calibracionReferente(u, { modo: "actual" }));
    expect(delAnio(hoyDic)).toBeGreaterThan(0);
    expect(delAnio(hoyEneDeVerdad)).toBeGreaterThan(delAnio(hoyDic)); // en enero, «hoy» ya incluye el contrato nuevo
    expect(redondo(impuestoReferenteAlCierre(u, 2026))).toEqual(redondo(hoyDic)); // el del cierre de 2026 es el mismo de diciembre
    expect(impuestos(impuestoReferenteAlCierre(u, 2026))).toEqual(dic);
    expect(impuestos(hoyEneDeVerdad)).not.toEqual(dic); // con el de este año, los impuestos de todos los años saldrían distintos
    expect(getMesActual()).toEqual({ año: 2027, mes: 1 }); // y no deja nada fijado
  });
  it("una cuenta que empieza en 2027 arranca en 2027", () => {
    vi.useFakeTimers(); vi.setSystemTime(ENE2);
    fijarAnioBaseF10(anioBaseDe({})); // nada guardado
    expect(anioCal(1)).toBe(2027);
    const guardadoNuevo = conAnioBase({ escenarios: [{ id: "n", config: cfg }] }, {});
    expect(guardadoNuevo.anioBase).toBe(2027);
    expect(fijarAnioBaseF10(anioBaseDe(guardadoNuevo))).toBeNull(); // es del año en curso: fecha de verdad
  });
});
