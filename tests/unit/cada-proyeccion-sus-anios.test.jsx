// 1-ene-2027 (Santiago: «yo puedo hacer proyecciones desde el 2026 por 10 años o desde el 2027 por 10 años, por tanto cada una
// corre en 10 años distintos»; «el año pasado proyecté 10 años futuros, pues ya me faltan 9… ¿cómo hoy puedo proyectar 10 años
// futuros desde hoy?»).
//  · Cada escenario lleva su propio año de inicio. Los que ya estaban guardados siguen en los suyos (2026–2035).
//  · Uno nuevo empieza en el año en curso (2027–2036).
//  · En la lista se juntan por período, y cada grupo dice sus años. Con un solo período la pantalla queda como antes.
// Todos los datos de este archivo son inventados. El reloj de cada prueba está fijo en 2027.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import { anioBaseDe, anioBaseDeEscenario, anioBaseDelBorrador, aniosBaseGuardados, rotulosF10, agruparPorAnioBase, textoAniosDeProyeccion, conAnioBaseF10, conAnioBase } from "../../src/lib/anioEscenarios.js";
import { proyectarFuturo10, fijarAnioBaseF10, anioCal, primerAnioEsHoy } from "../../src/lib/futuro10.js";
import { bloquePlanes } from "../../src/lib/contextoAsesor.js";
import MiFuturo10 from "../../src/components/MiFuturo10.jsx";
import EscenariosCreados from "../../src/components/infografia/EscenariosCreados.jsx";

const texto = (html) => html.replace(/<!-- -->/g, "");
// Los nombres no comparten palabras: el motor liga un ingreso con un activo cuando se llaman parecido.
const cuenta = { inflacionPct: 4, inv: [{ id: "c", n: "Ahorros inventados", tp: "Cash", va: 500e6 }, { id: "l", n: "Lote del ejemplo", tp: "Lote", va: 1000e6 }], ingresos: [{ nombre: "Sueldo ficticio", mensual: 30e6, frecuencia: "mensual" }], gas: { Vida: [{ n: "Mercado", m: 20e6 }] } };
const cfgVende = { decisiones: { l: { accion: "vende" } }, nuevas: [{ preset: "rfCorto", monto: 800e6, fuente: "venta", anio: 2 }] };
const cfgOtra = { decisiones: { l: { accion: "vende" } }, nuevas: [{ preset: "sp500", monto: 800e6, fuente: "venta", anio: 3 }] };
// Lo guardado en 2026: un escenario sin año anotado (así quedó todo lo que se guardó antes de que existiera el año base).
const viejo = { id: "v", nombre: "Plan del año pasado", config: cfgVende };
const nuevo = { id: "n", nombre: "Plan de este año", config: cfgOtra, anioBase: 2027 };

beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date(2027, 5, 15, 12, 0, 0)); });
afterEach(() => { fijarAnioBaseF10(null); vi.useRealTimers(); });

describe("El año de inicio de cada escenario", () => {
  it("el escenario que lo trae anotado usa el suyo; el que no, el de la cuenta (lo guardado antes es de 2026)", () => {
    const g = { escenarios: [viejo, nuevo] };
    expect(anioBaseDeEscenario(g, viejo)).toBe(2026);
    expect(anioBaseDeEscenario(g, nuevo)).toBe(2027);
    expect(anioBaseDeEscenario({ ...g, anioBase: 2026 }, viejo)).toBe(2026);
    expect(anioBaseDeEscenario({ ...g, anioBase: 2026 }, nuevo)).toBe(2027);
  });
  it("un año anotado que no sirve se ignora", () => {
    for (const malo of ["", "x", 0, 1999, null, undefined, NaN]) expect(anioBaseDeEscenario({ escenarios: [viejo], anioBase: 2026 }, { ...viejo, anioBase: malo })).toBe(2026);
  });
  it("los períodos guardados salen sin repetir, del más nuevo al más viejo", () => {
    expect(aniosBaseGuardados({ escenarios: [viejo, nuevo, { ...nuevo, id: "n2" }] }, 2027)).toEqual([2027, 2026]);
    expect(aniosBaseGuardados({ escenarios: [viejo] }, 2027)).toEqual([2026]);
    expect(aniosBaseGuardados({}, 2027)).toEqual([]);
  });
  it("un año de inicio adelantado (reloj corrido) se lee como el año en curso, igual que hace el motor", () => {
    expect(aniosBaseGuardados({ escenarios: [{ ...nuevo, anioBase: 2031 }] }, 2027)).toEqual([2027]);
  });
});

describe("El año de inicio de lo que está en la tabla", () => {
  const g = { escenarios: [viejo, nuevo], anioBase: 2026 };
  it("editar un escenario guardado no lo cambia de años", () => {
    expect(anioBaseDelBorrador({ ...g, borrador: cfgVende, borradorDe: "v" })).toBe(2026);
    expect(anioBaseDelBorrador({ ...g, borrador: cfgOtra, borradorDe: "n" })).toBe(2027);
    expect(anioBaseDelBorrador({ ...g, borrador: cfgVende, borradorDe: "v", borradorAnio: 2027 })).toBe(2026); // manda el escenario
  });
  it("uno nuevo sin nada puesto por año empieza en el año en curso (null), aunque la cuenta tenga escenarios de 2026", () => {
    expect(anioBaseDelBorrador({ ...g, borrador: { decisiones: {}, nuevas: [], reinversiones: [] } })).toBeNull();
    expect(anioBaseDelBorrador({ ...g })).toBeNull();
    expect(anioBaseDelBorrador({ ...g, borrador: { decisiones: {} }, borradorAnio: 2026 })).toBeNull();
  });
  it("uno nuevo que ya tiene algo por año se queda en el año en que se empezó", () => {
    expect(anioBaseDelBorrador({ ...g, borrador: cfgVende, borradorAnio: 2027 })).toBe(2027);
  });
  it("uno que se venía armando desde antes (sin año anotado) sigue en los años de la cuenta", () => {
    expect(anioBaseDelBorrador({ ...g, borrador: cfgVende })).toBe(2026);
    expect(anioBaseDelBorrador({ escenarios: [viejo], borrador: cfgVende })).toBe(2026);
  });
  it("si el escenario que se editaba ya no existe, lo de la tabla se trata como uno nuevo", () => {
    expect(anioBaseDelBorrador({ ...g, borrador: cfgVende, borradorDe: "borrado", borradorAnio: 2027 })).toBe(2027);
  });
});

describe("Los rótulos del menú y del título de «Próximos 10 años»", () => {
  it("con escenarios de un solo período, «Proyección» lleva sus años", () => {
    expect(rotulosF10({ escenarios: [viejo] }, 2027).proyeccion.es).toBe("Proyección 2026–2035");
    expect(rotulosF10({ escenarios: [nuevo] }, 2027).proyeccion.es).toBe("Proyección 2027–2036");
  });
  it("con escenarios de varios períodos, «Proyecciones» a secas (cada grupo dice los suyos)", () => {
    const r = rotulosF10({ escenarios: [viejo, nuevo] }, 2027);
    expect(r.proyeccion).toEqual({ es: "Proyecciones", en: "Projections" });
    expect(r.periodos).toEqual([2027, 2026]);
  });
  it("«Ajusta» dice los años de lo que está en la tabla", () => {
    expect(rotulosF10({ escenarios: [viejo], borrador: cfgVende, borradorDe: "v" }, 2027).ajusta.es).toBe("Ajusta 2026–2035");
    expect(rotulosF10({ escenarios: [viejo], borrador: { decisiones: {} } }, 2027).ajusta.es).toBe("Ajusta 2027–2036");
    expect(rotulosF10({ escenarios: [viejo, nuevo], borrador: cfgOtra, borradorDe: "n" }, 2027).ajusta.es).toBe("Ajusta 2027–2036");
  });
  it("31 de diciembre y 2 de enero: lo guardado no cambia de años; solo lo nuevo empieza en el año nuevo", () => {
    const g = { escenarios: [nuevo], borrador: { decisiones: {} } };
    expect(rotulosF10(g, 2027)).toMatchObject({ proyeccion: { es: "Proyección 2027–2036" }, ajusta: { es: "Ajusta 2027–2036" } });
    expect(rotulosF10(g, 2028)).toMatchObject({ proyeccion: { es: "Proyección 2027–2036" }, ajusta: { es: "Ajusta 2028–2037" } });
  });
  it("la frase de los años también sale para un solo escenario", () => {
    expect(textoAniosDeProyeccion(2026, 2027, 10, { uno: true }).es).toBe("Este escenario se armó en 2026: su proyección va de 2026 a 2035. Ya pasó 1 año y quedan 9 (2027–2035). Lo que pusiste en cada año sigue en su año.");
    expect(textoAniosDeProyeccion(2026, 2036, 10, { uno: true }).es).toBe("Este escenario se armó en 2026: su proyección iba de 2026 a 2035. Ese período ya terminó.");
  });
  it("los planes se juntan por su año 1, del período más nuevo al más viejo", () => {
    const ps = [{ id: "a", anioBase: 2026 }, { id: "b", anioBase: 2027 }, { id: "c", anioBase: 2026 }];
    expect(agruparPorAnioBase(ps).map(([a, l]) => [a, l.map((x) => x.id)])).toEqual([[2027, ["b"]], [2026, ["a", "c"]]]);
  });
});

describe("Cada escenario se calcula con sus propios años", () => {
  it("el mismo escenario leído desde 2026 y desde 2027: cada cosa cae en su año calendario", () => {
    const r26 = conAnioBaseF10(2026, () => ({ anios: [anioCal(1), anioCal(10)], hoy: primerAnioEsHoy(), r: proyectarFuturo10(cuenta, cfgVende) }));
    const r27 = conAnioBaseF10(2027, () => ({ anios: [anioCal(1), anioCal(10)], hoy: primerAnioEsHoy(), r: proyectarFuturo10(cuenta, cfgVende) }));
    expect(r26.anios).toEqual([2026, 2035]);
    expect(r27.anios).toEqual([2027, 2036]);
    expect(r26.hoy).toBe(false); // el primer año de uno de 2026 ya pasó
    expect(r27.hoy).toBe(true);
    expect(r26.r.nuevasDetalle[0].anio).toBe(2); // la inversión del año 2: 2027 en uno y 2028 en el otro
    expect(r27.r.nuevasDetalle[0].anio).toBe(2);
  });
  it("uno de este año da lo mismo que si no hubiera año base", () => {
    const sin = proyectarFuturo10(cuenta, cfgOtra);
    const con = conAnioBaseF10(2027, () => proyectarFuturo10(cuenta, cfgOtra));
    expect(con.final.patrimonio).toBe(sin.final.patrimonio);
  });
  it("calcular uno de 2027 no cambia las cifras de uno de 2026 (ni deja el año base puesto)", () => {
    const antes = conAnioBaseF10(2026, () => proyectarFuturo10(cuenta, cfgVende).final.patrimonio);
    conAnioBaseF10(2027, () => proyectarFuturo10(cuenta, cfgOtra));
    expect(conAnioBaseF10(2026, () => proyectarFuturo10(cuenta, cfgVende).final.patrimonio)).toBe(antes);
    expect(primerAnioEsHoy()).toBe(true); // afuera no queda ningún año base fijado
  });
  it("el asesor recibe cada plan con sus años", () => {
    const c = bloquePlanes(cuenta, { escenarios: [viejo, nuevo], anioBase: 2026 });
    expect(c).toMatch(/Plan «Plan del año pasado»\n {2}Corre en los años 2026–2035 \(su año 1 es 2026\)/);
    expect(c).toMatch(/Plan «Plan de este año»\n {2}Corre en los años 2027–2036 \(su año 1 es 2027\)/);
  });
  // Revisión independiente del 1-ene-2027: el punto de partida salía con el año de la cuenta aunque los planes fueran de este año.
  it("el asesor recibe un punto de partida por período, cada uno con lo que había al empezar ese período", () => {
    const conIngresoNuevo = { ...cuenta, ingresos: [...cuenta.ingresos, { nombre: "Honorarios que empiezan en 2027", mensual: 7e6, frecuencia: "mensual", desdeAnio: 2027 }] };
    const entra = (c, titulo) => (c.slice(c.indexOf(titulo)).match(/Año 1: entra (\$[\d.]+)\/mes/) || [])[1];
    const soloEsteAnio = bloquePlanes(conIngresoNuevo, { escenarios: [nuevo], anioBase: 2026 });
    expect(soloEsteAnio).toMatch(/Punto de partida: si nada cambia\n {2}Corre en los años 2027–2036/);
    expect(entra(soloEsteAnio, "Punto de partida")).toBe("$37.000.000"); // con lo de hoy: ya cuenta el ingreso que empezó en 2027
    const losDos = bloquePlanes(conIngresoNuevo, { escenarios: [viejo, nuevo], anioBase: 2026 });
    expect(entra(losDos, "Punto de partida de los planes de 2026–2035")).toBe("$30.000.000"); // al cierre de 2026 todavía no entraba
    expect(entra(losDos, "Punto de partida de los planes de 2027–2036")).toBe("$37.000.000");
  });
  it("con escenarios de un solo período el asesor recibe un solo punto de partida, como antes", () => {
    const c = bloquePlanes(cuenta, { escenarios: [viejo] });
    expect(c.match(/Punto de partida/g).length).toBe(1);
    expect(c).toMatch(/Punto de partida: si nada cambia\n {2}Corre en los años 2026–2035/);
  });
  it("lo que se está armando para 2027 le llega al asesor aunque sea igual a un plan guardado de 2026", () => {
    const igualPeroDeEsteAnio = { escenarios: [viejo], borrador: cfgVende, borradorAnio: 2027 };
    expect(bloquePlanes(cuenta, igualPeroDeEsteAnio)).toMatch(/Plan que está armando \(sin guardar\)\n {2}Corre en los años 2027–2036/);
    // …y no se repite cuando es el mismo plan en los mismos años.
    expect(bloquePlanes(cuenta, { escenarios: [viejo], borrador: cfgVende })).not.toContain("Plan que está armando");
  });
});

describe("La lista de escenarios, por período", () => {
  const pinta = (guardado, extra = {}) => texto(renderToString(createElement(MiFuturo10, { user: cuenta, onGuardar: () => {}, vista: "creados", tabla: true, guardado, ...extra })));
  it("con un solo período queda como antes: sin grupos, con los años en el título", () => {
    const html = pinta({ escenarios: [viejo] });
    expect(html).toContain("Proyección 2026–2035");
    expect(html).not.toContain('data-testid="f10-periodos"');
    expect(html).toContain("¿Cuál deja más patrimonio en 2035?");
    expect(html).toContain("Estos escenarios se armaron en 2026: su proyección va de 2026 a 2035. Ya pasó 1 año y quedan 9 (2027–2035).");
  });
  it("con escenarios de 2026 y de 2027: dos grupos, primero el de este año, cada uno con sus años", () => {
    const html = pinta({ escenarios: [viejo, nuevo], anioBase: 2026 });
    expect(html).toContain(">Proyecciones<");
    expect(html).toContain('data-testid="f10-periodos"');
    expect(html.indexOf('data-testid="f10-periodo-2027"')).toBeGreaterThan(-1);
    expect(html.indexOf('data-testid="f10-periodo-2027"')).toBeLessThan(html.indexOf('data-testid="f10-periodo-2026"'));
    const g27 = html.slice(html.indexOf('data-testid="f10-periodo-2027"'), html.indexOf('data-testid="f10-periodo-2026"'));
    const g26 = html.slice(html.indexOf('data-testid="f10-periodo-2026"'));
    expect(g27).toContain("Proyección 2027–2036");
    expect(g27).toContain("Este escenario empieza en 2027 y va hasta 2036.");
    expect(g27).toContain("¿Cuál deja más patrimonio en 2036?");
    expect(g27).toContain("Plan de este año");
    expect(g27).not.toContain("Plan del año pasado");
    expect(g26).toContain("Proyección 2026–2035");
    expect(g26).toContain("Este escenario se armó en 2026: su proyección va de 2026 a 2035. Ya pasó 1 año y quedan 9 (2027–2035).");
    expect(g26).toContain("¿Cuál deja más patrimonio en 2035?");
    expect(g26).toContain("Plan del año pasado");
    // La frase de arriba (la de un solo período) no sale: cada grupo dice la suya.
    expect(html).not.toContain('data-testid="f10-anio-base"');
  });
  it("«Crear escenario nuevo» sale una sola vez y dice de qué año a qué año va", () => {
    const html = pinta({ escenarios: [viejo, nuevo], anioBase: 2026 });
    expect(html.split('data-testid="f10-crear-nuevo"').length - 1).toBe(1);
    expect(html.split('data-testid="f10-crear-tarjeta"').length - 1).toBe(1);
    expect(html).toContain("Parte de lo que tienes hoy y va de 2027 a 2036.");
  });
  it("la cifra de un escenario de 2026 es la misma con o sin uno de 2027 al lado", () => {
    const cifra = (html, nombre) => { const t = html.slice(html.indexOf(`>${nombre}</h4>`)); return (t.match(/Patrimonio neto en \d{4}<\/div>.*?>([−-]?\$[^<]+)</s) || [])[1]; };
    const solo = cifra(pinta({ escenarios: [viejo] }), "Plan del año pasado");
    const junto = cifra(pinta({ escenarios: [viejo, nuevo], anioBase: 2026 }), "Plan del año pasado");
    expect(solo).toBeTruthy();
    expect(junto).toBe(solo);
  });
  it("las tarjetas sueltas (sin año 1) siguen leyendo los años de la sección, como antes", () => {
    const planes = [{ id: "a", nombre: "Uno", r: proyectarFuturo10(cuenta, cfgVende) }];
    expect(texto(renderToString(createElement(EscenariosCreados, { planes, inflacionPct: 4 })))).toContain("¿Cuál deja más patrimonio en 2036?");
  });
});

describe("La tabla («Ajusta») dice los años del escenario que tiene abierto", () => {
  const pinta = (guardado) => texto(renderToString(createElement(MiFuturo10, { user: cuenta, onGuardar: () => {}, vista: "crear", tabla: true, guardado })));
  it("editando uno de 2026: 2026–2035, con la frase de los años que le quedan", () => {
    const html = pinta({ escenarios: [viejo, nuevo], anioBase: 2026, borrador: cfgVende, borradorDe: "v" });
    expect(html).toContain("Ajusta 2026–2035");
    expect(html).toContain("Este escenario se armó en 2026: su proyección va de 2026 a 2035. Ya pasó 1 año y quedan 9 (2027–2035).");
  });
  it("editando uno de 2027: 2027–2036, sin frase (empieza este año)", () => {
    const html = pinta({ escenarios: [viejo, nuevo], anioBase: 2026, borrador: cfgOtra, borradorDe: "n" });
    expect(html).toContain("Ajusta 2027–2036");
    expect(html).not.toContain('data-testid="f10-anio-base"');
  });
  it("uno nuevo, en una cuenta que solo tiene escenarios de 2026, empieza en 2027", () => {
    const html = pinta({ escenarios: [viejo], borrador: { decisiones: {} } });
    expect(html).toContain("Ajusta 2027–2036");
    expect(html).not.toContain("Ajusta 2026–2035");
  });
  it("uno que se venía armando desde 2026 sigue en 2026–2035", () => {
    expect(pinta({ escenarios: [viejo], borrador: cfgOtra })).toContain("Ajusta 2026–2035");
  });
});

// Lo que sigue lee el código fuente: la pantalla tiene estado y el repositorio no trae un navegador para las pruebas. Estos casos
// se recorrieron además en el navegador con cuentas inventadas (crear, descartar, empezar de cero, deshacer, medianoche del 31-dic).
describe("El año de un escenario nuevo solo cambia con una acción de la persona (revisión independiente del 1-ene-2027)", () => {
  const src = readFileSync("src/components/MiFuturo10.jsx", "utf8");
  it("no depende de si la tabla tiene algo: vaciarla y volver a llenarla no corre de año lo que se agrega", () => {
    const linea = src.split("\n").find((l) => l.includes("const anio1Tabla ="));
    expect(linea).toContain("Math.min(añoHoy, anioDelEditado ?? anioNuevo)");
    expect(src).not.toContain("tieneAlgoPorAnio(cfg)");
  });
  it("«igual a uno guardado» solo cuenta si corre en los mismos años: uno de 2027 igual a uno de 2026 sí se deja guardar", () => {
    expect(src).toContain("!escenarios.some((e) => anio1De(e) === anio1Tabla && igualA(e.config))");
  });
  it("al pasar a otro escenario la tabla se monta de nuevo, así «Deshacer» no trae lo del anterior con otros años", () => {
    expect(src).toContain("<PlanTabla key={serieTabla}");
    for (const fn of ["const crearNuevo = async () => {", "const descartarBorrador = () => {", "const abrirEnTabla = ("]) {
      const desde = src.indexOf(fn);
      expect(src.slice(desde, desde + 1400)).toContain("setSerieTabla((n) => n + 1)");
    }
  });
  it("descartar un escenario nuevo lo deja limpio, en el año en curso y guardado así (el menú dice lo mismo que el título)", () => {
    const cuerpo = src.slice(src.indexOf("const descartarBorrador = () => {"), src.indexOf("const renombrar = "));
    expect(cuerpo).toContain("borrador: limpio, borradorDe: null, borradorAnio: new Date().getFullYear()");
    expect(cuerpo).toContain("setAnioNuevo(new Date().getFullYear())");
  });
});

describe("Al guardar, cada escenario queda con su año de inicio", () => {
  const src = readFileSync("src/components/MiFuturo10.jsx", "utf8");
  it("el escenario nuevo y la copia llevan el año 1 de lo que está en la tabla", () => {
    const nuevoEsc = src.slice(src.indexOf("const guardarActual = () => {"), src.indexOf("const guardarCopia = () => {"));
    expect(nuevoEsc).toMatch(/config: cfg, anioBase: anio1Tabla \}/);
    const copia = src.slice(src.indexOf("const guardarCopia = () => {"), src.indexOf("const puedeDejar = async"));
    expect(copia).toMatch(/config: cfg, anioBase: anio1Tabla \}/);
  });
  it("guardar sobre un escenario que ya existe no le toca el año", () => {
    const cuerpo = src.slice(src.indexOf("const guardarActual = () => {"), src.indexOf("if (lleno(lista)) return;"));
    expect(cuerpo).toContain("lista.map((e) => (e.id === editando.id ? { ...e, config: cfg, descripcion: descEsc.trim(), editado: ahora } : e))");
  });
  it("«Crear escenario nuevo» arranca en el año en curso", () => {
    const cuerpo = src.slice(src.indexOf("const crearNuevo = async () => {"), src.indexOf("const descartarBorrador = () => {"));
    expect(cuerpo).toContain("borradorAnio: new Date().getFullYear()");
    expect(cuerpo).toContain("setAnioNuevo(new Date().getFullYear())");
  });
  it("el año base de la cuenta no se mueve al guardar: lo viejo sigue en 2026", () => {
    expect(conAnioBase({ escenarios: [viejo, nuevo] }, { escenarios: [viejo] }, 2027).anioBase).toBe(2026);
    expect(anioBaseDe({ escenarios: [viejo, nuevo], anioBase: 2026 })).toBe(2026);
  });
});
