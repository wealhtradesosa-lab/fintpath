// 9-dic-2026 (Santiago: "abrir el activo y ver qué conexiones tiene con ingresos, deudas o gastos").
import { describe, it, expect } from "vitest";
import { conexionesActivo, conectar, cuandoCuenta } from "../../src/lib/conexionesActivo.js";

const Y = new Date().getFullYear();
const user = {
  inv: [{ id: "neg", n: "SOCIEDAD MUSEO", tp: "Negocio", va: 80e6 }, { id: "apto", n: "Apartamento Laureles", tp: "Real Estate", va: 500e6 }],
  ingresos: [
    { nombre: "Renta — SOCIEDAD MUSEO", activoId: "neg", desdePatrimonio: true, mensual: 5e6, frecuencia: "mensual", desdeAnio: Y + 1 },
    { nombre: "Salario", categoria: "Salario", mensual: 20e6 },
    { nombre: "Arriendo Laureles", categoria: "Arriendo", mensual: 3e6 },
  ],
  gas: { "Inmueble arrendado": [{ c: "Administración Laureles", m: 600e3 }, { c: "Predial", m: 200e3, activoId: "apto", finAnio: Y + 3, finMes: 12 }], Otro: [{ c: "Contador MUSEO", m: 1e6, activoId: "neg", sim: false }] },
};
const deudas = [{ n: "Hipoteca Laureles", pg: 4e6, mt: 300e6 }, { n: "Crédito museo", pg: 1e6, mt: 20e6, la: "neg" }];

describe("Conexiones de un activo", () => {
  it("lista lo conectado con montos y cuándo cuenta", () => {
    const c = conexionesActivo(user, deudas, "neg");
    expect(c.ingresos).toEqual([expect.objectContaining({ k: 0, mensual: 5e6, cuando: `desde ${Y + 1} · no termina`, dePatrimonio: true })]);
    expect(c.gastos).toEqual([expect.objectContaining({ cat: "Otro", idx: 0, apagado: true })]);
    expect(c.deudas).toEqual([expect.objectContaining({ k: 1, cuota: 1e6, saldo: 20e6 })]);
  });
  it("sugiere lo suelto que por el nombre es del activo (nunca un salario)", () => {
    const c = conexionesActivo(user, deudas, "apto");
    expect(c.gastos.map((g) => g.nombre)).toEqual(["Predial"]);
    expect(c.gastos[0].cuando).toBe(`desde hoy · hasta dic ${Y + 3}`);
    expect(c.sueltos.ingresos.map((x) => x.nombre)).toEqual(["Arriendo Laureles"]);
    expect(c.sueltos.gastos.map((x) => x.nombre)).toEqual(["Administración Laureles"]);
    expect(c.sueltos.deudas.map((x) => x.nombre)).toEqual(["Hipoteca Laureles"]);
  });
  it("conectar y desconectar", () => {
    const [k1, ing] = conectar(user, deudas, "ingreso", { k: 2 }, "apto");
    expect(k1).toBe("ingresos"); expect(ing[2].activoId).toBe("apto"); expect(ing[1]).toBe(user.ingresos[1]);
    const [k2, gas] = conectar(user, deudas, "gasto", { cat: "Inmueble arrendado", idx: 0 }, "apto");
    expect(k2).toBe("gas"); expect(gas["Inmueble arrendado"][0].activoId).toBe("apto"); expect(gas.Otro).toBe(user.gas.Otro);
    const [k3, deu] = conectar(user, deudas, "deuda", { k: 0 }, "apto");
    expect(k3).toBe("deu"); expect(deu[0].la).toBe("apto");
    const [, sin] = conectar(user, deudas, "deuda", { k: 1 }, null);
    expect(sin[1].la).toBe(""); expect(sin[1].sinActivo).toBe(true);
  });
  it("texto de cuándo cuenta", () => {
    expect(cuandoCuenta({ desdeMes: 3, hastaMes: 6 })).toBe("desde hoy · no termina · solo mar–jun");
  });
});

import { sincronizarUnidades, claveUnidad } from "../../src/lib/planActivo.js";
describe("Varias unidades y conexiones (Codex, PR 204)", () => {
  const lst = [
    { id: "u1", nombre: "Casa 1", activoId: "f", desdePatrimonio: true, unidad: true, mensual: 1e6 },
    { id: "u2", nombre: "Casa 2", activoId: "f", desdePatrimonio: true, unidad: true, mensual: 2e6 },
    { id: "s1", nombre: "Salario", mensual: 9e6 },
  ];
  const claves = lst.slice(0, 2).map(claveUnidad);
  const filas = [{ id: "u1", nombre: "Casa 1", mensual: 1.1e6 }, { id: "u2", nombre: "Casa 2", mensual: 2e6 }];
  it("una renta conectada con la ficha abierta no se borra al guardar", () => {
    const conectada = [...lst, { id: "c1", nombre: "Arriendo casa 3", activoId: "f", mensual: 3e6 }];
    const n = sincronizarUnidades(conectada, "f", filas, claves);
    expect(n.map((x) => x.id).sort()).toEqual(["c1", "s1", "u1", "u2"]);
    expect(n.find((x) => x.id === "u1").mensual).toBe(1.1e6);
  });
  it("una renta desconectada con la ficha abierta no se vuelve a crear", () => {
    const desconectada = lst.map((x) => (x.id === "u2" ? { ...x, activoId: undefined, sinActivo: true } : x));
    const n = sincronizarUnidades(desconectada, "f", filas, claves);
    expect(n.filter((x) => x.nombre === "Casa 2")).toHaveLength(1);
    expect(n.find((x) => x.id === "u2").activoId).toBeUndefined();
  });
  it("una fila borrada del formulario sí se quita (como antes)", () => {
    const n = sincronizarUnidades(lst, "f", filas.slice(0, 1), claves);
    expect(n.map((x) => x.id).sort()).toEqual(["s1", "u1"]);
  });
});
