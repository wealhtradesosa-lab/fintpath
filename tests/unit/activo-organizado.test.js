// 9-dic-2026 (Santiago: "un lote, en 1 año le invierto 600 mm, luego un año después empiezo a recibir 8,5 mm de renta";
// "al registrar ese activo dejar muy organizado lo que pasa para que el sistema ya lo cargue en el resto de secciones";
// "y qué gastos asociados, administración"). Todo se anota en Patrimonio y Mi futuro lo carga solo, en todos los escenarios.
import { describe, it, expect } from "vitest";
import { proyectarFuturo10, aportesPlanDe } from "../../src/lib/futuro10.js";

const Y = new Date().getFullYear();
const lote = { id: "lote", n: "Lote", tp: "Lote", va: 400e6, aportesPlan: [{ anio: Y + 1, monto: 600e6 }] };
const rentaLote = { nombre: "Renta — Lote", activoId: "lote", desdePatrimonio: true, sim: true, tipo: "fijo", categoria: "Rentas de capital", mensual: 8.5e6, frecuencia: "mensual", mesPago: 1, desdeMes: 1, hastaMes: 12, desdeAnio: Y + 2 };
const admon = { c: "Administración — Lote", m: 1e6, activoId: "lote", desdePatrimonio: true, t: "f", freq: "mes", frecuencia: "mensual", mesPago: 1, desdeAnio: Y + 2 };
const base = (extra = {}) => ({ trm: 4200, inflacionPct: 4,
  inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 2000e6 }, lote],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }, rentaLote],
  gas: { Hogar: [{ n: "G", m: 15e6 }], "Inmueble arrendado": [admon] }, ...extra });
const fila = (r, t) => r.filas[t];
const valorLote = (r, t) => ((fila(r, t).porActivo || []).find((a) => a.id === "lote") || {}).valor || 0;
const entradasLote = (r, t) => ((fila(r, t).porActivo || []).find((a) => a.id === "lote") || {}).entradas || [];

describe("Aportes anotados en el activo", () => {
  it("pasan a años del plan y respetan el horizonte y el fin", () => {
    expect(aportesPlanDe(lote, 10)).toEqual([{ anio: 2, monto: 600e6, aporte: true }]);
    expect(aportesPlanDe({ aportesPlan: [{ anio: Y + 20, monto: 1 }] }, 10)).toEqual([]);
    expect(aportesPlanDe(lote, 10, { accion: "termina", desde: 2 })).toEqual([]);
  });
  it("en su año sale de la liquidez y el lote vale más", () => {
    const r = proyectarFuturo10(base(), {});
    expect(valorLote(r, 2) - valorLote(r, 1)).toBeGreaterThan(600e6);
    expect(entradasLote(r, 2).some((q) => q.tipo === "aporte")).toBe(true);
    const sin = proyectarFuturo10(base({ inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 2000e6 }, { ...lote, aportesPlan: [] }] }), {});
    expect(fila(sin, 2).liquidez - fila(r, 2).liquidez).toBeGreaterThan(600e6);
  });
  it("la renta y la administración entran desde su año, no antes", () => {
    const r = proyectarFuturo10(base(), {});
    const ing = (t) => (fila(r, t).ingresosFut || []).filter((x) => /Lote/.test(x.nombre)).reduce((s, x) => s + (x.anual || 0), 0);
    const gas = (t) => (fila(r, t).gastosFut || []).filter((x) => /Lote/.test(x.nombre)).reduce((s, x) => s + (x.anual || 0), 0);
    expect(ing(2)).toBe(0); expect(ing(3)).toBeGreaterThan(100e6);
    expect(gas(2)).toBe(0); expect(gas(3)).toBeGreaterThan(11e6);
  });
  it("si el escenario vende el lote hoy, no hay aporte ni renta ni administración", () => {
    const r = proyectarFuturo10(base(), { decisiones: { lote: { accion: "vende" } } });
    for (let t = 1; t <= 10; t++) {
      expect((fila(r, t).ingresosFut || []).filter((x) => /Lote/.test(x.nombre)).length).toBe(0);
      expect((fila(r, t).gastosFut || []).filter((x) => /Lote/.test(x.nombre)).length).toBe(0);
    }
  });
});

import { planParaGuardar, sincronizarGastosActivo } from "../../src/lib/planActivo.js";
describe("Lo que guarda el formulario de Patrimonio", () => {
  const form = { tipo: "Lote", genera: "si", owner: "o1",
    aportesPlan: [{ anio: String(Y + 1), monto: "600000000" }, { anio: String(Y + 2), monto: "" }],
    gastosActivo: [{ nombre: "Administración", monto: "1000000", desdeAnio: String(Y + 2) }, { nombre: "Predial", monto: "500000", desdeAnio: "" }, { nombre: "Vacío", monto: "" }] };
  it("aportes con monto, en años calendario", () => {
    expect(planParaGuardar(form, { id: "lote" }).aportesPlan).toEqual([{ anio: Y + 1, monto: 600e6 }]);
    expect(planParaGuardar({ aportesPlan: [{ anio: String(Y), monto: "5" }] }).aportesPlan).toBeUndefined();
    expect(planParaGuardar({ aportesPlan: [] }).aportesPlan).toBeUndefined();
  });
  it("gastos ligados al activo, desde su año, en la categoría de inmueble arrendado", () => {
    const g = planParaGuardar(form, { id: "lote", n: "Lote" }).gastos;
    expect(g).toHaveLength(2);
    expect(g[0]).toMatchObject({ cat: "Inmueble arrendado", c: "Administración", m: 1e6, activoId: "lote", desdePatrimonio: true, desdeAnio: Y + 2, owner: "o1" });
    expect(g[1].desdeAnio).toBeUndefined();
    expect(planParaGuardar({ ...form, tipo: "Negocio" }, { id: "n" }).gastos[0].cat).toBe("Otro");
  });
  it("al sincronizar reemplaza solo los gastos de Patrimonio de ese activo", () => {
    const gas = { Hogar: [{ c: "Mercado", m: 2e6 }], "Inmueble arrendado": [{ c: "Viejo", m: 9, activoId: "lote", desdePatrimonio: true }, { c: "Seguro (desde Gastos)", m: 3, activoId: "lote" }, { c: "Otro activo", m: 4, activoId: "x", desdePatrimonio: true }] };
    const out = sincronizarGastosActivo(gas, "lote", planParaGuardar(form, { id: "lote" }).gastos);
    expect(out.Hogar).toHaveLength(1);
    expect(out["Inmueble arrendado"].map((x) => x.c)).toEqual(["Seguro (desde Gastos)", "Otro activo", "Administración", "Predial"]);
    expect(out["Inmueble arrendado"].every((x) => !("cat" in x))).toBe(true);
    expect(sincronizarGastosActivo(gas, "lote", [])["Inmueble arrendado"].map((x) => x.c)).toEqual(["Seguro (desde Gastos)", "Otro activo"]);
  });
});

import { cuentaPorAnio, fotosPorAnio } from "../../src/lib/futuro10.js";
describe("Codex (PR 203)", () => {
  it("el aporte anotado en Patrimonio es un compromiso de la cuenta de su año", () => {
    const u = base(), r = proyectarFuturo10(u, {});
    const c = cuentaPorAnio(r, {}, fotosPorAnio(u, {}, r));
    const comp = (c[1].compromisos || []).find((x) => x.aporte);
    expect(comp).toBeTruthy();
    expect(comp.nombre).toMatch(/Lote/);
    expect(comp.monto).toBeGreaterThan(600e6);
    const u0 = base({ inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 2000e6 }, { ...lote, aportesPlan: [] }] }), r0 = proyectarFuturo10(u0, {});
    const c0 = cuentaPorAnio(r0, {}, fotosPorAnio(u0, {}, r0));
    expect((c0[1].compromisos || []).some((x) => x.aporte)).toBe(false);
  });
  it("un gasto apagado en Gastos sigue apagado al volver a guardar el activo", () => {
    const g = planParaGuardar({ gastosActivo: [{ id: "g1", nombre: "Admón", monto: "1", sim: false }, { id: "g2", nombre: "Predial", monto: "1" }] }, { id: "lote" }).gastos;
    expect(g[0].sim).toBe(false); expect("sim" in g[1]).toBe(false);
  });
});

describe("Empieza y termina (9-dic-2026)", () => {
  it("un gasto del activo guarda hasta qué año", () => {
    const [g1, g2] = planParaGuardar({ gastosActivo: [{ nombre: "Admón", monto: "1", hastaAnio: String(Y + 3) }, { nombre: "Predial", monto: "1", hastaAnio: "" }] }, { id: "lote" }).gastos;
    expect([g1.finAnio, g1.finMes]).toEqual([Y + 3, 12]);
    expect(g2.finAnio).toBeUndefined();
  });
  it("la renta que empieza en un año y termina en otro solo cuenta en esos años", () => {
    const r = proyectarFuturo10(base({ ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }, { ...rentaLote, finAnio: Y + 4, finMes: 12 }] }), {});
    const ing = (t) => (r.filas[t].ingresosFut || []).filter((x) => /Lote/.test(x.nombre)).reduce((s, x) => s + (x.anual || 0), 0);
    expect(ing(2)).toBe(0); expect(ing(3)).toBeGreaterThan(100e6); expect(ing(5)).toBeGreaterThan(100e6); expect(ing(6)).toBe(0);
  });
});

describe("Un negocio renta sin gastarse (9-dic-2026)", () => {
  const Yn = new Date().getFullYear();
  const u = { trm: 4200, inflacionPct: 4, inv: [{ id: "cu", n: "Cuenta", tp: "Cash", va: 500e6 }, { id: "neg", n: "SOCIEDAD MUSEO", tp: "Negocio", va: 80e6 }],
    ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 40e6 }], gas: { Hogar: [{ n: "G", m: 15e6 }] } };
  const val = (r, t) => ((r.filas[t].porActivo || []).find((a) => a.id === "neg") || {}).valor || 0;
  it("no se trata como un fondo que se queda invertido", () => {
    expect(proyectarFuturo10(u, {}).reinvierten).not.toContain("neg");
  });
  it("si desde 2027 te paga 5 M al mes, su valor no se gasta y la renta llega todos los años", () => {
    const r = proyectarFuturo10(u, { rentasAnio: { neg: { 2: 5e6 } } });
    for (let t = 2; t <= 10; t++) expect(val(r, t)).toBeGreaterThanOrEqual(80e6);
    const sin = proyectarFuturo10(u, {});
    for (let t = 3; t <= 10; t++) expect(r.filas[t].ingresos - sin.filas[t].ingresos).toBeGreaterThan(55e6);
    void Yn;
  });
});

import { aplicarAportesDelAnio } from "../../src/lib/planActivo.js";
describe("La plata que le metes este año desde la ficha (Codex, PR 205)", () => {
  const hoy = new Date(); const y = hoy.getFullYear();
  const inv = { id: "f", va: 100e6, vc: 80e6, aportes: [{ id: "a1", año: y, mes: 3, monto: 5e6 }] };
  it("una fila nueva del año queda en inv.aportes y sube valor y costo", () => {
    const o = aplicarAportesDelAnio({ id: "f", va: 100e6, vc: 80e6 }, [{ anio: String(y), mes: "6", monto: "10000000" }], { hoy });
    expect(o.aportes).toHaveLength(1); expect(o.aportes[0]).toMatchObject({ año: y, mes: 6, monto: 10e6 });
    expect([o.va, o.vc]).toEqual([110e6, 90e6]);
  });
  it("las filas de años futuros no tocan inv.aportes", () => {
    const o = aplicarAportesDelAnio({ id: "f", va: 1 }, [{ anio: String(y + 1), monto: "9" }], { hoy });
    expect(o.aportes || []).toHaveLength(0);
  });
  it("lo que ya estaba y no cambió se deja; lo que quitaste se deshace", () => {
    expect(aplicarAportesDelAnio(inv, [{ anio: String(y), mes: "3", monto: "5000000", apId: "a1" }], { hoy })).toMatchObject({ va: 100e6, aportes: [{ id: "a1" }] });
    const sin = aplicarAportesDelAnio(inv, [], { hoy });
    expect(sin.aportes).toHaveLength(0); expect([sin.va, sin.vc]).toEqual([95e6, 75e6]);
  });
  it("en un activo nuevo el valor escrito ya incluye esa plata", () => {
    const o = aplicarAportesDelAnio({ va: 50e6, vc: 50e6 }, [{ anio: String(y), mes: "1", monto: "5000000" }], { yaIncluido: true, hoy });
    expect(o.va).toBe(50e6); expect(o.aportes[0].yaIncluido).toBe(true);
  });
});

import { sincronizarIngresosActivo, sincronizarUnidades as sincU, claveUnidad as clU } from "../../src/lib/planActivo.js";
describe("Ingresos desde la ficha del activo (9-dic-2026)", () => {
  const Yi = new Date().getFullYear();
  it("cada ingreso con su monto, desde y hasta, marcado desdePlan", () => {
    const [a, b] = planParaGuardar({ tipo: "Negocio", ingresosActivo: [{ nombre: "Renta", monto: "5000000", desdeAnio: String(Yi + 1), hastaAnio: String(Yi + 5) }, { nombre: "Otra", monto: "1" }, { nombre: "Vacía", monto: "" }] }, { id: "neg" }).ingresos;
    expect(a).toMatchObject({ nombre: "Renta", mensual: 5e6, activoId: "neg", desdePlan: true, desdeAnio: Yi + 1, finAnio: Yi + 5, finMes: 12, categoria: "Rentas de capital" });
    expect(b.desdeAnio).toBeUndefined(); expect(b.finAnio).toBeUndefined();
  });
  it("al sincronizar reemplaza solo los de la ficha de ese activo", () => {
    const lst = [{ id: "p", nombre: "Renta principal", activoId: "neg", desdePatrimonio: true }, { id: "v", nombre: "Viejo", activoId: "neg", desdePlan: true }, { id: "o", nombre: "De otro", activoId: "x", desdePlan: true }, { id: "s", nombre: "Salario" }];
    expect(sincronizarIngresosActivo(lst, "neg", [{ id: "n", nombre: "Nuevo", activoId: "neg", desdePlan: true }]).map((x) => x.id)).toEqual(["p", "o", "s", "n"]);
  });
  it("las rentas de varias unidades no tocan los ingresos de la ficha", () => {
    const lst = [{ id: "u1", nombre: "Casa 1", activoId: "f", desdePatrimonio: true, unidad: true, mensual: 1 }, { id: "u2", nombre: "Casa 2", activoId: "f", desdePatrimonio: true, unidad: true, mensual: 2 }, { id: "pl", nombre: "Renta futura", activoId: "f", desdePlan: true, mensual: 3 }];
    const n = sincU(lst, "f", [{ id: "u1", nombre: "Casa 1", mensual: 1 }, { id: "u2", nombre: "Casa 2", mensual: 2 }], lst.filter((x) => !x.desdePlan).map(clU));
    expect(n.map((x) => x.id).sort()).toEqual(["pl", "u1", "u2"]);
  });
});
