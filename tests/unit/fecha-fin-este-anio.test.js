// 1-ene-2027 (Santiago: «si en Mi dinero yo dije que algo deja de rentar en una fecha específica, usted no tiene por qué
// moverla»). La fecha de fin de un ingreso o un gasto vale también en el año en curso. Datos inventados.
import { describe, it, expect, vi } from "vitest";
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-03-15T12:00:00")); });
import * as F from "../../src/lib/flowHelpers.js";
import { paraLeerElAnio } from "../../src/lib/lecturaDelAnio.js";

// La fecha de fin cuenta en la LECTURA del año en curso (lib/lecturaDelAnio.js): así llegan los renglones a Ingresos, Gastos,
// el Dashboard y el resultado del año. `L` lee un renglón igual que la plataforma; las funciones del motor de estas pruebas
// reciben el renglón ya leído.
const L = (item) => paraLeerElAnio({ ingresos: [item] }).ingresos[0];
const con = (fn) => (item, ...r) => fn(L(item), ...r);
const montoDelMes = con(F.montoDelMes), totalAnualItem = con(F.totalAnualItem), montoPromedioMensual = con(F.montoPromedioMensual), ultimoMesPorFin = con(F.ultimoMesPorFin),
  fueraDeAnios = con(F.fueraDeAnios), rangoEfectivo = con(F.rangoEfectivo), mesesActivosDelAño = con(F.mesesActivosDelAño), labelVigenciaBadge = con(F.labelVigenciaBadge),
  textoFechaFin = con(F.textoFechaFin), promedioMesActivo = con(F.promedioMesActivo), mesesVaciosFuturos = con(F.mesesVaciosFuturos);
const sumasPorMesDelAño = (lista, año) => F.sumasPorMesDelAño(lista.map(L), año);

const meses = (item, año = 2027) => Array.from({ length: 12 }, (_, k) => montoDelMes(item, año, k + 1));

describe("la fecha de fin vale en el año en curso", () => {
  it("un mensual que termina en octubre cuenta diez meses, no doce", () => {
    const renta = { nombre: "Arriendo", mensual: 2_000_000, frecuencia: "mensual", finAnio: 2027, finMes: 10 };
    expect(ultimoMesPorFin(renta, 2027)).toBe(10);
    expect(meses(renta)).toEqual([2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 2e6, 0, 0]);
    expect(totalAnualItem(renta)).toBe(20e6);
    expect(montoPromedioMensual(renta)).toBeCloseTo(20e6 / 12, 6);
    expect(mesesActivosDelAño(renta)).toBe(10);
    expect(rangoEfectivo(renta)).toEqual({ desde: 1, hasta: 10 });
  });
  it("el total del año es la suma de los meses, con cualquier frecuencia", () => {
    const casos = [
      { c: "Seguro", m: 1_200_000, frecuencia: "anual", mesPago: 11, finAnio: 2027, finMes: 6 },        // su pago de noviembre ya no sale
      { c: "Predial", m: 900_000, frecuencia: "anual", mesPago: 3, finAnio: 2027, finMes: 6 },          // marzo sí salió
      { c: "Revisión", m: 300_000, frecuencia: "semestral", mesPago: 2, finAnio: 2027, finMes: 6 },     // febrero sí, agosto no
      { c: "Cuota club", m: 500_000, frecuencia: "trimestral", mesPago: 1, finAnio: 2027, finMes: 6 },  // enero y abril
      { c: "Comisiones", frecuencia: "variable", montosMensuales: [1e6, 0, 2e6, 0, 0, 3e6, 4e6, 0, 0, 0, 0, 5e6], finAnio: 2027, finMes: 6 },
    ];
    const esperado = [0, 900_000, 300_000, 1_000_000, 6e6];
    casos.forEach((it, k) => {
      const suma = meses(it).reduce((a, b) => a + b, 0);
      expect(suma).toBe(esperado[k]);
      expect(totalAnualItem(it)).toBe(suma);
      expect(montoPromedioMensual(it)).toBeCloseTo(suma / 12, 6);
    });
  });
  it("lo que terminó en un año anterior ya no cuenta; lo que termina en un año futuro cuenta completo", () => {
    const viejo = { nombre: "Contrato", mensual: 5e6, frecuencia: "mensual", finAnio: 2026, finMes: 10 };
    expect(fueraDeAnios(viejo, 2027)).toBe(true);
    expect(meses(viejo)).toEqual(new Array(12).fill(0));
    expect(totalAnualItem(viejo)).toBe(0);
    expect(montoPromedioMensual(viejo)).toBe(0);
    expect(meses(viejo, 2026).slice(8)).toEqual([5e6, 5e6, 0, 0]);          // en su año, hasta su mes
    const futuro = { nombre: "Pensión colegio", mensual: 1e6, frecuencia: "mensual", finAnio: 2029, finMes: 6 };
    expect(ultimoMesPorFin(futuro, 2027)).toBe(12);
    expect(totalAnualItem(futuro)).toBe(12e6);
    expect(meses(futuro, 2029)).toEqual([1e6, 1e6, 1e6, 1e6, 1e6, 1e6, 0, 0, 0, 0, 0, 0]);
    expect(meses(futuro, 2030)).toEqual(new Array(12).fill(0));
  });
  it("sin fecha de fin nada cambia", () => {
    const a = { nombre: "Salario", mensual: 8e6, frecuencia: "mensual" };
    const b = { nombre: "Renta parcial", mensual: 3e6, frecuencia: "mensual", desdeMes: 3, hastaMes: 9 };
    expect(ultimoMesPorFin(a, 2027)).toBe(12);
    expect(totalAnualItem(a)).toBe(96e6);
    expect(totalAnualItem(b)).toBe(21e6);
    expect(mesesActivosDelAño(b)).toBe(7);
    expect(rangoEfectivo(b)).toEqual({ desde: 3, hasta: 9 });
    expect(montoPromedioMensual(b)).toBeCloseTo(21e6 / 12, 6);
  });
  it("la suma por mes de una lista respeta el fin de cada renglón", () => {
    const lista = [{ mensual: 1e6, frecuencia: "mensual" }, { mensual: 2e6, frecuencia: "mensual", finAnio: 2027, finMes: 2 }];
    const s = sumasPorMesDelAño(lista, 2027);
    expect(s.slice(0, 4)).toEqual([3e6, 3e6, 1e6, 1e6]);
  });
});

describe("sin la lectura del año, el renglón va completo (así lo leen los escenarios)", () => {
  it("la fecha de fin no recorta nada si el renglón no viene de la lectura del año", () => {
    const renta = { nombre: "Arriendo", mensual: 2_000_000, frecuencia: "mensual", finAnio: 2027, finMes: 10 };
    expect(F.ultimoMesPorFin(renta, 2027)).toBe(12);
    expect(F.totalAnualItem(renta)).toBe(24e6);
    expect(F.montoPromedioMensual({ ...renta, finAnio: 2026 })).toBe(2e6);
    expect(F.labelVigenciaBadge(renta)).toBeNull();
    expect(L(renta)).toEqual({ ...renta, _delAnio: true });
    expect(L({ nombre: "Salario", mensual: 1 })).toEqual({ nombre: "Salario", mensual: 1 });     // sin fecha de fin no lleva marca
  });
});

// 1-ene-2027 (Santiago, con captura de Ingresos: «puse que [un ingreso] deja de recibirse a partir de [un mes], pero no dice nada
// en el ítem… en cambio [otro] sí muestra de qué mes a qué mes… en unos sí, en otros no»). El renglón decía el periodo
// solo si estaba escrito «de qué mes a qué mes». Con fecha de fin (mes y año) no decía nada.
describe("cada renglón dice su periodo", () => {
  const chip = (item) => { const b = labelVigenciaBadge(item); return b ? [b.label, b.sub].filter(Boolean).join(" · ") : null; };
  it("un salario con fecha de fin este año dice de qué mes a qué mes y cuándo termina", () => {
    const salario = { nombre: "Salario", mensual: 8e6, frecuencia: "mensual", finAnio: 2027, finMes: 4 };
    expect(chip(salario)).toBe("Ene–Abr · termina en abril de 2027");
    expect(labelVigenciaBadge(salario).soloFin).toBeUndefined();          // la lista le pone debajo su total del año
    expect(totalAnualItem(salario)).toBe(32e6);
  });
  it("igual que lo escrito «de qué mes a qué mes», que sigue diciendo lo mismo de siempre", () => {
    expect(chip({ nombre: "Cesantías", mensual: 1e6, frecuencia: "mensual", hastaMes: 11 })).toBe("Ene–Nov · 11 meses");
    expect(chip({ nombre: "Salario", mensual: 8e6, frecuencia: "mensual" })).toBeNull();
    expect(chip({ c: "Seguro", m: 1e6, frecuencia: "anual", mesPago: 10 })).toBe("Anual · Oct");
  });
  it("con las dos cosas escritas manda lo que termine primero", () => {
    expect(chip({ mensual: 1e6, frecuencia: "mensual", desdeMes: 3, hastaMes: 11, finAnio: 2027, finMes: 6 })).toBe("Mar–Jun · termina en junio de 2027");
    expect(chip({ mensual: 1e6, frecuencia: "mensual", desdeMes: 3, hastaMes: 5, finAnio: 2027, finMes: 9 })).toBe("Mar–May · termina en septiembre de 2027");
    // termina antes del mes en que empezaba a contar: este año no cuenta
    const nunca = { mensual: 1e6, frecuencia: "mensual", desdeMes: 6, finAnio: 2027, finMes: 4 };
    expect(chip(nunca)).toBe("Termina en abril de 2027 · este año no cuenta");
    expect(totalAnualItem(nunca)).toBe(0);
  });
  it("si termina en un año siguiente, dice cuándo y este año cuenta completo", () => {
    const b = labelVigenciaBadge({ mensual: 1e6, frecuencia: "mensual", finAnio: 2029, finMes: 3 });
    expect(b).toMatchObject({ label: "Termina en marzo de 2029", sub: null, soloFin: true });
    expect(chip({ mensual: 1e6, frecuencia: "mensual", finAnio: 2027, finMes: 12 })).toBe("Termina en diciembre de 2027");
    expect(chip({ mensual: 1e6, frecuencia: "mensual", hastaMes: 11, finAnio: 2029, finMes: 3 })).toBe("Ene–Nov · termina en marzo de 2029");
  });
  it("si terminó en un año anterior, lo dice y ya no cuenta", () => {
    const viejo = { mensual: 5e6, frecuencia: "mensual", finAnio: 2026, finMes: 10 };
    expect(chip(viejo)).toBe("Terminó en octubre de 2026 · ya no cuenta");
    expect(textoFechaFin(viejo, 2027)).toEqual({ texto: "terminó en octubre de 2026", estado: "termino", causa: "fin" });
    expect(textoFechaFin({ mensual: 1 }, 2027)).toBeNull();
  });
  it("con las otras frecuencias también dice cuándo termina", () => {
    expect(chip({ c: "Seguro", m: 1e6, frecuencia: "anual", mesPago: 10, finAnio: 2027, finMes: 6 })).toBe("Anual · Oct · termina en junio de 2027");
    const comisiones = { nombre: "Comisiones", frecuencia: "variable", montosMensuales: [1e6, 0, 2e6, 0, 0, 3e6, 4e6, 0, 0, 0, 0, 5e6], finAnio: 2027, finMes: 6 };
    // hoy es marzo: enero y marzo son reales; junio tiene monto; abril y mayo están vacíos y van en $0. Julio en adelante ya no existe.
    expect(chip(comisiones)).toBe("Var. Ene–Jun · 3 real · 2 proy. · termina en junio de 2027");
    expect(mesesVaciosFuturos(comisiones)).toBe(2);
    expect(promedioMesActivo(comisiones)).toBeCloseTo(6e6 / 5, 6);       // enero, marzo, junio y los dos meses vacíos que faltan
  });
  it("lo que empieza en un año futuro sigue diciéndolo primero", () => {
    expect(chip({ mensual: 1e6, frecuencia: "mensual", desdeAnio: 2028, finAnio: 2029, finMes: 3 })).toBe("Empieza en 2028 · hoy no cuenta");
  });
});

// 1-ene-2027 (revisión automática del cambio 273). «Próximos 10 años» arma su base con lo que vale cada renglón completo y
// decide él mismo cuándo se acaba (y el escenario puede decir «sigue»). Si la base llegara recortada por la fecha de fin
// del año en curso, «sigue» proyectaría el renglón a medias para siempre, y uno que terminó el año pasado quedaría en cero.
// Por eso la fecha de fin cuenta solo en la lectura del año (lib/lecturaDelAnio.js) y los escenarios leen los datos crudos.
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";
describe("la fecha de fin del año en curso no recorta la base de «Próximos 10 años»", () => {
  const cuenta = (fin) => ({ trm: 4000, inflacionPct: 4, inv: [{ id: "c", n: "Cuenta", liquido: true, va: 50e6 }],
    ingresos: [{ id: "con", nombre: "Contrato", mensual: 12e6, frecuencia: "mensual", ...fin }, { id: "s", nombre: "Salario", mensual: 20e6, frecuencia: "mensual" }],
    gas: { Vida: [{ c: "Vida", m: 8e6, frecuencia: "mensual" }] } });
  const sinFin = () => proyectarFuturo10(cuenta({}), {});
  it("con «sigue», un ingreso que termina este año se proyecta completo desde el año 2", () => {
    const r = proyectarFuturo10(cuenta({ finAnio: 2027, finMes: 6 }), { ingresosTerminan: { "i:id:con": "sigue" } });
    expect(r.filas[2].ingresos).toBeCloseTo(sinFin().filas[2].ingresos, -3);
    expect(r.filas[5].ingresos).toBeCloseTo(sinFin().filas[5].ingresos, -3);
  });
  it("con «sigue», uno que terminó el año pasado también vuelve completo", () => {
    const r = proyectarFuturo10(cuenta({ finAnio: 2026, finMes: 10 }), { ingresosTerminan: { "i:id:con": "sigue" } });
    expect(r.filas[2].ingresos).toBeCloseTo(sinFin().filas[2].ingresos, -3);
  });
  it("sin decir nada, el plan lo acaba como siempre: desde el año 2 ya no cuenta", () => {
    const r = proyectarFuturo10(cuenta({ finAnio: 2027, finMes: 6 }), {});
    expect(sinFin().filas[2].ingresos - r.filas[2].ingresos).toBeGreaterThan(12e6 * 12);
  });
});
