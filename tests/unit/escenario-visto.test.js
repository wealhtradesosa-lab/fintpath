// 31-dic-2026 (Santiago, con dos capturas de Próximos 10 años: el resultado decía una cosa y la tabla otra; «parece que lee
// mal o trae algo viejo»). «Resultado» y «Ajusta» hablan del mismo escenario, y el resultado se arma siempre con lo de ahora.
// Los nombres y las cifras de estas pruebas son inventados.
import { describe, it, expect } from "vitest";
import { resultadoQueSeVe, alPasarAAjusta } from "../../src/lib/escenarioVisto.js";

const rA = { filas: [{ patrimonio: 100 }] }, rB = { filas: [{ patrimonio: 200 }] }, rTabla = { filas: [{ patrimonio: 150 }] };
const planes = [{ id: "a", nombre: "Plan A", descripcion: "", r: rA }, { id: "b", nombre: "Plan B", descripcion: "", r: rB }];
const enAjusta = { nombre: "Plan A (cambios sin guardar)", r: rTabla };

describe("qué se muestra al abrir un escenario en «Resultado»", () => {
  it("sin nada pedido, no se muestra ningún informe (se ve la lista)", () => {
    expect(resultadoQueSeVe({ planes, ver: null })).toBeNull();
    expect(resultadoQueSeVe()).toBeNull();
  });
  it("un escenario guardado sale tal como está ahora en la lista, no como estaba cuando se abrió", () => {
    const ver = { id: "a" };
    expect(resultadoQueSeVe({ planes, ver }).plan.r).toBe(rA);
    // Se edita y se guarda: la lista trae otra proyección y otro nombre. Lo que se ve cambia con ella.
    const despues = [{ id: "a", nombre: "Plan A corregido", descripcion: "", r: rTabla }, planes[1]];
    const v = resultadoQueSeVe({ planes: despues, ver });
    expect(v.plan.r).toBe(rTabla);
    expect(v.plan.nombre).toBe("Plan A corregido");
    expect(v.version).toBe("guardado");
  });
  it("si el escenario se borró, vuelve a la lista", () => {
    expect(resultadoQueSeVe({ planes: [planes[1]], ver: { id: "a" } })).toBeNull();
  });
  it("con cambios sin guardar en ese escenario, el resultado es el de la tabla (con los cambios) y se dice", () => {
    const v = resultadoQueSeVe({ planes, ver: { id: "a" }, editandoId: "a", sinGuardar: true, enAjusta });
    expect(v.version).toBe("conCambios");
    expect(v.plan.r).toBe(rTabla);
    // Conserva el nombre y el id del escenario: es el mismo, con cambios.
    expect(v.plan).toMatchObject({ id: "a", nombre: "Plan A" });
  });
  it("se puede pedir ver cómo quedó guardado: no incluye los cambios, y también se dice", () => {
    const v = resultadoQueSeVe({ planes, ver: { id: "a", guardada: true }, editandoId: "a", sinGuardar: true, enAjusta });
    expect(v.version).toBe("guardadaSinCambios");
    expect(v.plan.r).toBe(rA);
  });
  it("los cambios sin guardar de un escenario no tocan el resultado de otro", () => {
    const v = resultadoQueSeVe({ planes, ver: { id: "b" }, editandoId: "a", sinGuardar: true, enAjusta });
    expect(v).toEqual({ plan: planes[1], version: "guardado" });
  });
  it("sin cambios pendientes, pedir «la guardada» es lo mismo que el escenario", () => {
    expect(resultadoQueSeVe({ planes, ver: { id: "a", guardada: true }, editandoId: "a", sinGuardar: false, enAjusta }).version).toBe("guardado");
  });
  it("el escenario nuevo que todavía no se guarda se ve solo mientras exista", () => {
    const nuevo = { nombre: "Sin guardar: lo que estás armando", r: rTabla };
    expect(resultadoQueSeVe({ planes, ver: { id: null }, editandoId: null, sinGuardar: true, enAjusta: nuevo })).toEqual({ plan: nuevo, version: "nuevoSinGuardar" });
    // Ya se guardó (o se descartó): no queda nada «sin guardar» que mostrar.
    expect(resultadoQueSeVe({ planes, ver: { id: null }, editandoId: null, sinGuardar: false, enAjusta: nuevo })).toBeNull();
    // Lo que hay en la tabla es de un escenario guardado: «el nuevo» no existe.
    expect(resultadoQueSeVe({ planes, ver: { id: null }, editandoId: "a", sinGuardar: true, enAjusta })).toBeNull();
  });
});

describe("al pasar de «Resultado» a «Ajusta» por el menú", () => {
  it("si mirabas otro escenario y en la tabla no hay nada sin guardar, «Ajusta» abre el que mirabas", () => {
    expect(alPasarAAjusta({ viendoId: "b", editandoId: "a", sinGuardar: false, existe: true })).toBe("abrir");
    // También cuando la tabla estaba en un escenario nuevo y vacío.
    expect(alPasarAAjusta({ viendoId: "b", editandoId: null, sinGuardar: false, existe: true })).toBe("abrir");
  });
  it("si en la tabla hay cambios sin guardar, no se tocan: se avisa", () => {
    expect(alPasarAAjusta({ viendoId: "b", editandoId: "a", sinGuardar: true, existe: true })).toBe("avisar");
    expect(alPasarAAjusta({ viendoId: "b", editandoId: null, sinGuardar: true, existe: true })).toBe("avisar");
  });
  it("si ya es el mismo, no mirabas ninguno o ese escenario ya no existe, no se hace nada", () => {
    expect(alPasarAAjusta({ viendoId: "a", editandoId: "a", sinGuardar: true, existe: true })).toBe("nada");
    expect(alPasarAAjusta({ viendoId: null, editandoId: "a", sinGuardar: false, existe: false })).toBe("nada");
    expect(alPasarAAjusta({ viendoId: "z", editandoId: "a", sinGuardar: false, existe: false })).toBe("nada");
    expect(alPasarAAjusta()).toBe("nada");
  });
});
