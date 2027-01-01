// 29-dic-2026 (Santiago: «no es muy clara la guardada del escenario año entrante… ni si se pueden tener varios escenarios
// de año entrante y uno elegir el que quiere revisar»). Se guarda igual que en «Próximos 10 años»: «Guardar» y «Guardar
// como copia», con un aviso claro de si hay cambios sin guardar. Las reglas, una por una, en escenarios-anio.test.js.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import SimuladorFuturo from "../../src/components/SimuladorFuturo.jsx";

const Y = new Date().getFullYear() + 1;
const user = { trm: 4200, inv: [], deudas: [], gastos: {}, ingresos: [{ id: "s", nombre: "Salario", categoria: "Salario", m: 10e6, frecuencia: "mensual", owner: "own_1" }], owners: [{ id: "own_1", name: "Yo", type: "natural" }] };
const ahora = new Date().toISOString();
const A = { id: "a", nombre: "Mi " + Y, año: Y, cambios: [{ id: "c", tipo: "nuevo", kind: "gas", nombre: "X", monto: 1 }], actualizado: ahora };
const B = { id: "b", nombre: "Vendo Orlando", año: Y, cambios: [{ id: "d", tipo: "nuevo", kind: "gas", nombre: "Y", monto: 1 }], actualizado: ahora };
const pinta = (props) => renderToStaticMarkup(React.createElement(SimuladorFuturo, { user, onUpdate: () => {}, ...props }));
const barra = (html) => html.slice(html.indexOf('data-testid="barra-escenario"'), html.indexOf('aria-label="Pasos"'));
// El botón de guardar dice la acción completa: «Guardar «Mi 2027»» o «Guardar el escenario» (uno nuevo).
const guardar = (html) => [...html.matchAll(/<button[^>]*>Guardar (?:«[^<]*»|el escenario)<\/button>/g)].map((m) => m[0]);

describe("Escenarios del Año entrante: cuál está abierto y si está guardado", () => {
  it("sin escenarios: es uno nuevo, igual que hoy; todavía no hay nada que guardar", () => {
    const b = barra(pinta({ escenarios: [] }));
    expect(b).toContain(`Escenario nuevo: tu ${Y} igual que hoy. Cambia algo en los pasos y aquí lo guardas.`);
    expect(guardar(b)).toHaveLength(0); // sin nada por guardar no hay botón: lo dice el texto
    expect(b).not.toContain("Guardar como copia");
    expect(b).not.toContain("Descartar los cambios");
  });
  it("dice que se pueden tener varios y elegir cuál ver, y desde dónde empieza uno nuevo", () => {
    const b = barra(pinta({ escenarios: [] }));
    expect(b).toContain("Tus escenarios");
    expect(b).toContain("Puedes tener varios y elegir cuál ver. Uno nuevo empieza igual que tu vida de hoy.");
  });
  it("con varios: todos a la vista para elegir, uno solo abierto, y dice que está guardado y cuándo", () => {
    const b = barra(pinta({ escenarios: [A, B] }));
    expect(b).toContain(">Mi " + Y + "</button>");
    expect(b).toContain(">Vendo Orlando</button>");
    expect(b).toContain("+ Escenario nuevo");
    expect(b.split('aria-selected="true"').length - 1).toBe(1);
    expect(b).toContain("«Vendo Orlando» está guardado.");
    expect(b).toContain("Guardado hoy a las");
    expect(guardar(b)).toHaveLength(0);
    expect(b).toContain("Guardar como copia");
    expect(b).toContain("Cambiar nombre o año");
    // Borrar va aparte, dentro de «Cambiar nombre o año»: no queda al lado de «Descartar los cambios».
    expect(b).not.toContain("Borrar este escenario");
  });
  it("un escenario de otro año lo dice en su botón", () => {
    expect(barra(pinta({ escenarios: [A, { ...B, año: Y + 1 }] }))).toContain(`>Vendo Orlando · ${Y + 1}</button>`);
  });
  it("con cambios sin guardar: lo avisa con el nombre, deja guardar o descartar y explica la copia", () => {
    const borrador = { de: "b", esc: { ...B, cambios: [...B.cambios, { id: "z", tipo: "nuevo", kind: "gas", nombre: "Z", monto: 5 }] } };
    const b = barra(pinta({ escenarios: [A, B], borrador }));
    expect(b).toContain("Tienes cambios sin guardar en «Vendo Orlando».");
    expect(b).not.toContain("está guardado");
    expect(guardar(b)).toHaveLength(1);
    expect(guardar(b)[0]).toContain("Guardar «Vendo Orlando»");
    expect(b).toContain("Descartar los cambios");
    expect(b).toContain("«Guardar» actualiza «Vendo Orlando». «Guardar como copia» crea otro escenario con tus cambios y deja «Vendo Orlando» como estaba.");
  });
  it("la copia de trabajo vuelve al entrar: abre su escenario aunque no sea el último", () => {
    const borrador = { de: "a", esc: { ...A, cambios: [] } };
    expect(barra(pinta({ escenarios: [A, B], borrador }))).toContain("Tienes cambios sin guardar en «Mi " + Y + "».");
  });
  it("armando uno nuevo: pide el nombre y deja guardarlo", () => {
    const borrador = { de: null, esc: { id: "n", nombre: "Mi " + Y, año: Y, cambios: [{ id: "z", tipo: "nuevo", kind: "gas", nombre: "Z", monto: 5 }] } };
    const b = barra(pinta({ escenarios: [A], borrador }));
    expect(b).toContain("Estás armando un escenario nuevo. Ponle nombre y guárdalo.");
    expect(b).toContain('aria-label="Nombre del escenario"');
    expect(guardar(b)[0]).toContain("Guardar el escenario");
    expect(b).not.toContain("Guardar como copia");
  });
  it("una copia de trabajo de un escenario que ya se borró no se usa", () => {
    const borrador = { de: "borrado", esc: { id: "borrado", nombre: "Fantasma", año: Y, cambios: [] } };
    const b = barra(pinta({ escenarios: [A], borrador }));
    expect(b).not.toContain("Fantasma");
    expect(b).toContain("«Mi " + Y + "» está guardado.");
  });
});

describe("«Guardar» es del escenario; dentro de los pasos los botones dicen otra cosa", () => {
  const u = { ...user, inv: [{ id: "or", n: "Casa Orlando", va: 1e9 }] };
  const borrador = { de: "a", esc: { ...A, cambios: [] } };
  it("con cambios sin guardar se puede guardar arriba y en la tira de abajo (siempre a la vista), nunca dentro de un paso", () => {
    [1, 2, 3].forEach((subInicial) => {
      const html = pinta({ user: u, escenarios: [A], borrador, pasoInicial: "ajustar", subInicial });
      const paso = html.slice(html.indexOf(`data-testid="paso-${subInicial}"`), html.indexOf('data-testid="tira-resultado"'));
      expect(guardar(html)).toHaveLength(2);
      expect(guardar(paso)).toHaveLength(0);
      expect(paso).not.toMatch(/>Guardar[^<]*<\/button>/);
      const tira = html.slice(html.indexOf('data-testid="tira-resultado"'));
      expect(tira).toContain("Sin guardar");
      expect(guardar(tira)).toHaveLength(1);
    });
  });
  it("ya guardado, la tira de abajo lo dice y no ofrece guardar", () => {
    const html = pinta({ user: u, escenarios: [A], pasoInicial: "ajustar" });
    const tira = html.slice(html.indexOf('data-testid="tira-resultado"'));
    expect(tira).toContain(">Guardado</span>");
    expect(guardar(html)).toHaveLength(0);
  });
  it("en el resultado, la tira aparece si hay cambios sin guardar", () => {
    expect(pinta({ user: u, escenarios: [A], borrador, pasoInicial: "resultado" })).toContain('data-testid="tira-resultado"');
  });
});

describe("Modo consulta (plan vencido): se ve todo, no se edita ni se pierde nada", () => {
  it("pinta igual que siempre y no ofrece guardar lo que no puede guardarse", () => {
    const html = pinta({ escenarios: [A], soloLectura: true, pasoInicial: "ajustar" });
    expect(html).toContain("«Mi " + Y + "» está guardado.");
    expect(guardar(html)).toHaveLength(0);
    expect(html).toContain('data-testid="paso-1"');
  });
});

describe("Los cuatro pasos del Año entrante", () => {
  it("siempre a la vista, en orden, con el resumen de cada uno y uno solo marcado", () => {
    const html = pinta({ escenarios: [], pasoInicial: "ajustar" });
    const pasos = html.slice(html.indexOf('aria-label="Pasos"'), html.indexOf('data-testid="paso-1"'));
    ["Paso 1", "Lo que tienes", "Paso 2", "Tu capital", "Paso 3", "Lo demás que cambia", "Paso 4", "Proyección"].forEach((t) => expect(pasos).toContain(t));
    expect(pasos).not.toContain(">Resultado<"); // 1-ene-2027: lo que viene es una proyección, no un resultado
    expect(pasos.indexOf("Lo que tienes")).toBeLessThan(pasos.indexOf("Tu capital"));
    expect(pasos.indexOf("Tu capital")).toBeLessThan(pasos.indexOf("Lo demás que cambia"));
    expect(pasos.indexOf("Lo demás que cambia")).toBeLessThan(pasos.indexOf(">Proyección<"));
    expect(pasos).toContain("0 activos · no vendes nada");
    expect(pasos).toContain("Sin ventas");
    expect(pasos).toContain("Sin cambios");
    expect(pasos).toContain("al mes");
    expect(pasos.split('aria-selected="true"').length - 1).toBe(1);
  });
  it("se puede abrir en el paso que se pida; el resultado es el paso 4", () => {
    expect(pinta({ escenarios: [], pasoInicial: "ajustar", subInicial: 2 })).toContain('data-testid="paso-2"');
    expect(pinta({ escenarios: [], pasoInicial: "ajustar", subInicial: 3 })).toContain('data-testid="paso-3"');
    const res = pinta({ escenarios: [], pasoInicial: "resultado" });
    expect(res).not.toContain('data-testid="paso-1"');
    expect(res).toContain(`¿Te alcanza en ${Y}?`);
  });
  it("mientras ajustas, lo que te sobra o te falta al mes queda a la vista abajo, con el paso en que estás", () => {
    const html = pinta({ escenarios: [], pasoInicial: "ajustar", subInicial: 3 });
    const tira = html.slice(html.indexOf('data-testid="tira-resultado"'));
    expect(tira).toContain("Paso 3 de 4 · ");
    expect(tira).toContain(`Tu mes en ${Y}`);
    expect(tira).toMatch(/te (sobran|faltan) /);
  });
  it("«Tu mes» es el mes después del último cambio: lo dice, y avisa si en otros meses falta plata", () => {
    // El salario termina en junio y hay un gasto todo el año: de julio a diciembre falta plata.
    const u = { ...user, gastos: { Hogar: [{ id: "m", c: "Mercado", m: 4e6, frecuencia: "mensual", owner: "own_1" }] } };
    const esc = { id: "e", nombre: "Mi " + Y, año: Y, cambios: [{ id: "1", tipo: "termina", kind: "ing", ref: "ing:id:s", desdeMes: 7 }] };
    const html = pinta({ user: u, escenarios: [esc], pasoInicial: "ajustar" });
    const tira = html.slice(html.indexOf('data-testid="tira-resultado"')).replace(/<[^>]+>/g, "");
    expect(tira).toContain(`Tu mes en ${Y}, de julio en adelante`);
    expect(tira).toContain("te faltan $4.000.000");
    expect(tira).toContain("en 6 meses te falta plata");
    const pasos = html.slice(html.indexOf('aria-label="Pasos"'), html.indexOf('data-testid="paso-1"')).replace(/<[^>]+>/g, " ");
    expect(pasos).toContain("Te faltan $4.000.000 al mes desde julio");
    expect(pasos).toContain("En 6 meses te falta plata");
  });
  it("«Tu mes» solo se mueve con lo que cambia el mes a mes: vender un lote sin renta ni deuda en diciembre no lo mueve", () => {
    // Revisión del código (29-dic-2026): decía «te sobran… desde diciembre» y, al lado, «tu vida de hoy llevada a todo el año».
    const u = { ...user, inv: [{ id: "lote", n: "Lote", va: 300e6 }] };
    const esc = { id: "e", nombre: "Mi " + Y, año: Y, cambios: [], ventas: { lote: { vende: true, mes: 12 } } };
    const html = pinta({ user: u, escenarios: [esc], pasoInicial: "ajustar" });
    const tira = html.slice(html.indexOf('data-testid="tira-resultado"')).replace(/<[^>]+>/g, "");
    expect(tira).toContain(`Tu mes en ${Y}`);
    expect(tira).not.toContain("de diciembre en adelante");
    const pasos = html.slice(html.indexOf('aria-label="Pasos"'), html.indexOf('data-testid="paso-1"')).replace(/<[^>]+>/g, " ");
    expect(pasos).not.toContain("desde diciembre");
    // Con una renta conectada, sí: desde diciembre deja de entrar.
    const conRenta = { ...u, ingresos: [...u.ingresos, { id: "rl", nombre: "Renta del lote", categoria: "Arriendo", m: 2e6, frecuencia: "mensual", activoId: "lote", owner: "own_1" }] };
    const html2 = pinta({ user: conRenta, escenarios: [esc], pasoInicial: "ajustar" });
    expect(html2.slice(html2.indexOf('data-testid="tira-resultado"')).replace(/<[^>]+>/g, "")).toContain("de diciembre en adelante");
  });
  it("en el resultado, una venta cuenta como cambio del escenario (antes decía «sin cambios todavía» con una venta hecha)", () => {
    const u = { ...user, inv: [{ id: "lote", n: "Lote", va: 300e6 }] };
    const esc = { id: "e", nombre: "Mi " + Y, año: Y, cambios: [], ventas: { lote: { vende: true, mes: 12 } } };
    const html = pinta({ user: u, escenarios: [esc], pasoInicial: "resultado" });
    expect(html).toContain("con 1 cambio");
    expect(html).not.toContain("sin cambios todavía");
    expect(pinta({ user: u, escenarios: [], pasoInicial: "resultado" })).not.toContain("con 1 cambio");
  });
  it("los cambios se cuentan en el paso donde vive su renglón", () => {
    const u = { ...user, inv: [{ id: "or", n: "Casa Orlando", va: 1e9 }], ingresos: [...user.ingresos, { id: "ro", nombre: "Renta Orlando", categoria: "Arriendo", m: 12e6, frecuencia: "mensual", activoId: "or", owner: "own_1" }] };
    const esc = { id: "e", nombre: "Mi " + Y, año: Y, cambios: [
      { id: "1", tipo: "termina", kind: "ing", ref: "ing:id:ro", desdeMes: 7 },
      { id: "2", tipo: "termina", kind: "ing", ref: "ing:id:s", desdeMes: 7 },
      { id: "3", tipo: "nuevo", kind: "gas", nombre: "Universidad", monto: 4e6, desdeMes: 1, hastaMes: 12 },
    ] };
    const html = pinta({ user: u, escenarios: [esc], pasoInicial: "ajustar" });
    expect(html).toContain("1 activo · no vendes nada · 1 cambio");
    // Lo que ya tienes y cambia se cuenta aparte de lo nuevo que agregas.
    expect(html).toContain(">1 cambio · 1 cosa nueva<");
  });
  it("el número de cambios del paso 3 es el mismo arriba (en los pasos) y adentro (en el filtro y en los grupos)", () => {
    // 29-dic-2026: los pasos decían «5 cambios» y el filtro del mismo paso «(3)»: uno contaba lo nuevo y el otro no.
    const u = { ...user, gastos: { Hogar: [{ id: "m", c: "Mercado", m: 4e6, frecuencia: "mensual", owner: "own_1" }, { id: "a", c: "Aseo", m: 1e6, frecuencia: "mensual", owner: "own_1" }] } };
    const esc = { id: "e", nombre: "Mi " + Y, año: Y, cambios: [
      { id: "1", tipo: "termina", kind: "ing", ref: "ing:id:s", desdeMes: 7 },
      { id: "2", tipo: "meses", kind: "gas", ref: "gas:Hogar:id:m", desdeMes: 1, hastaMes: 6 },
      { id: "3", tipo: "nuevo", kind: "gas", nombre: "Universidad", monto: 4e6, desdeMes: 1, hastaMes: 12 },
      { id: "4", tipo: "nuevo", kind: "ing", nombre: "Bono", monto: 9e6, desdeMes: 6, hastaMes: 6 },
    ] };
    const html = pinta({ user: u, escenarios: [esc], pasoInicial: "ajustar", subInicial: 3 });
    const pasos = html.slice(html.indexOf('aria-label="Pasos"'), html.indexOf('data-testid="paso-3"'));
    expect(pasos).toContain(">2 cambios · 2 cosas nuevas<");
    expect(html).toContain("Ver solo lo que cambiaste (2)");
    const paso3 = html.slice(html.indexOf('data-testid="paso-3"'), html.indexOf('data-testid="tira-resultado"'));
    const porGrupo = [...paso3.matchAll(/ · (\d+) (?:cambio|cambios)<\/span>/g)].map((m) => Number(m[1]));
    expect(porGrupo).toEqual([1, 1]); // ingresos: el salario termina; gastos: el mercado, solo unos meses
  });
});
