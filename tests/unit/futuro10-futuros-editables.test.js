import { describe, it, expect } from "vitest";
import { proyectarFuturo10, claveGasto, claveIngreso } from "../../src/lib/futuro10.js";

const y = new Date().getFullYear();
const user = {
  trm: 4000, inv: [],
  ingresos: [{ nombre: "Salario", categoria: "Salario", frecuencia: "mensual", mensual: 10000000, sim: true },
             { nombre: "PENSION", categoria: "Pensión", frecuencia: "mensual", mensual: 20000000, desdeAnio: y + 5, sim: true }],
  gas: { Educacion: [{ c: "UNIVERSIDAD", m: 15000000, frecuencia: "mensual", desdeAnio: y + 3, sim: true }] },
};
const kI = claveIngreso(user.ingresos, 1), kG = claveGasto("Educacion", user.gas.Educacion, 0);
const fila = (r, t) => r.filas[t];
const ingFut = (r, t) => (fila(r, t).rentasSueltas || []).find((x) => x.dato === kI);
const gasFut = (r, t) => (fila(r, t).gastosFut || []).find((x) => x.dato === kG);

describe("lo que empieza más adelante y viene de tus páginas se edita en el escenario", () => {
  it("trae su clave para la tabla", () => {
    const r = proyectarFuturo10(user, {});
    expect(ingFut(r, 6)).toBeTruthy();
    expect(gasFut(r, 4)).toBeTruthy();
    expect(gasFut(r, 4).hoyMes).toBeCloseTo(15000000, 0);
  });
  it("se termina desde un año", () => {
    const r = proyectarFuturo10(user, { gastosTerminan: { [kG]: 6 }, ingresosTerminan: { [kI]: 8 } });
    expect(gasFut(r, 5)).toBeTruthy();
    expect(gasFut(r, 6)).toBeFalsy();
    expect(ingFut(r, 7)).toBeTruthy();
    expect(ingFut(r, 8)).toBeFalsy();
  });
  it("su valor se cambia en el escenario, en pesos de hoy", () => {
    const base = proyectarFuturo10(user, {}), cam = proyectarFuturo10(user, { gastoHoy: { [kG]: 30000000 } });
    expect(gasFut(cam, 4).anual / gasFut(base, 4).anual).toBeCloseTo(2, 5);
    expect(fila(cam, 1).gastos).toBeCloseTo(fila(base, 1).gastos, 0); // hoy no cambia
  });
});

describe("«Que siga» gana sobre la fecha de fin de la página (14-dic-2026)", () => {
  const u2 = { ...user, ingresos: [user.ingresos[0], { ...user.ingresos[1], desdeAnio: y + 1, finAnio: y + 4, finMes: 12 }] };
  const k2 = claveIngreso(u2.ingresos, 1);
  const ing = (r, t) => (r.filas[t].rentasSueltas || []).find((x) => x.dato === k2);
  it("con la fecha de Ingresos se acaba", () => {
    const r = proyectarFuturo10(u2, {});
    expect(ing(r, 3)).toBeTruthy();
    expect(ing(r, 8)).toBeFalsy();
  });
  it("con «sigue» en el escenario vuelve a rentar hasta el final", () => {
    const r = proyectarFuturo10(u2, { ingresosTerminan: { [k2]: "sigue" } });
    expect(ing(r, 8)).toBeTruthy();
    expect(ing(r, 10)).toBeTruthy();
  });
  it("un año puesto en el escenario manda", () => {
    const r = proyectarFuturo10(u2, { ingresosTerminan: { [k2]: 9 } });
    expect(ing(r, 8)).toBeTruthy();
    expect(ing(r, 9)).toBeFalsy();
  });
});

describe("«¿Hasta qué año?» de la página también lo reemplaza el escenario (14-dic-2026, SOCIEDAD MUSEO)", () => {
  const u3 = { ...user, inv: [{ id: "mu", n: "SOCIEDAD MUSEO", tp: "Business", va: 401e6 }],
    ingresos: [user.ingresos[0], { nombre: "Rendimiento — SOCIEDAD MUSEO", categoria: "Rendimiento", mensual: 4.725e6, desdeAnio: y + 1, hastaAnio: y + 4, activoId: "mu" }] };
  const k3 = claveIngreso(u3.ingresos, 1);
  const renta = (cfg, t) => { const f = proyectarFuturo10(u3, cfg).filas[t];
    return (((f.porActivo || []).find((a) => a.id === "mu") || {}).renta || 0) + (f.rentasSueltas || []).filter((x) => x.dato === k3).reduce((s0, x) => s0 + (x.renta || x.anual || 0), 0); };
  it("con la página termina en el año 5 (2030)", () => { expect(renta({}, 5)).toBeGreaterThan(0); expect(renta({}, 6)).toBe(0); });
  it("«Hasta el final» lo prende hasta 2035", () => { expect(renta({ ingresosTerminan: { [k3]: "sigue" } }, 6)).toBeGreaterThan(0); expect(renta({ ingresosTerminan: { [k3]: "sigue" } }, 10)).toBeGreaterThan(0); });
  it("hasta 2032 (fin en t=8)", () => { const c = { ingresosTerminan: { [k3]: 8 } }; expect(renta(c, 7)).toBeGreaterThan(0); expect(renta(c, 8)).toBe(0); });
});
