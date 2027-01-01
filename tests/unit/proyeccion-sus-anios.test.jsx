// 1-ene-2027 (Santiago: «me muestra en escenarios futuros una sección resultados 2026-2035, eso no son resultados, son
// proyecciones»; «el año pasado proyecté 10 años futuros, pues ya me faltan 9»).
//  · Lo que viene se llama «Proyección» (Año entrante y Próximos 10 años). «Resultado» queda para el año en curso.
//  · Los escenarios armados en un año anterior dicen de qué año a qué año va su proyección, cuántos años ya pasaron y
//    cuántos le quedan. Es solo un texto: no mueve ni recalcula nada.
//  · El primer año de un escenario solo se llama «(hoy)» si es el año en curso.
// Todos los datos de este archivo son inventados.
import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { aniosDeProyeccion, textoAniosDeProyeccion, rotulosF10 } from "../../src/lib/anioEscenarios.js";
import { proyectarFuturo10, fijarAnioBaseF10 } from "../../src/lib/futuro10.js";
import HistoriaPlata from "../../src/components/infografia/HistoriaPlata.jsx";

const fuente = (ruta) => readFileSync(new URL(`../../${ruta}`, import.meta.url), "utf8");

describe("Los años de una proyección, vistos desde el año en curso", () => {
  it("hecha en 2026 y vista en 2027: va de 2026 a 2035, pasó 1 año y quedan 9 (2027–2035)", () => {
    expect(aniosDeProyeccion(2026, 2027)).toEqual({ desde: 2026, hasta: 2035, pasaron: 1, quedan: 9, quedaDesde: 2027 });
  });
  it("en su mismo año no ha pasado ninguno: quedan los 10", () => {
    expect(aniosDeProyeccion(2026, 2026)).toEqual({ desde: 2026, hasta: 2035, pasaron: 0, quedan: 10, quedaDesde: 2026 });
    expect(aniosDeProyeccion(2027, 2027)).toEqual({ desde: 2027, hasta: 2036, pasaron: 0, quedan: 10, quedaDesde: 2027 });
  });
  it("en su último año queda 1", () => {
    expect(aniosDeProyeccion(2026, 2035)).toEqual({ desde: 2026, hasta: 2035, pasaron: 9, quedan: 1, quedaDesde: 2035 });
  });
  it("después de su último año ya no queda ninguno, por más años que pasen", () => {
    expect(aniosDeProyeccion(2026, 2036)).toEqual({ desde: 2026, hasta: 2035, pasaron: 10, quedan: 0, quedaDesde: null });
    expect(aniosDeProyeccion(2026, 2050)).toEqual({ desde: 2026, hasta: 2035, pasaron: 10, quedan: 0, quedaDesde: null });
  });
  it("una que empieza después del año en curso no tiene años pasados", () => {
    expect(aniosDeProyeccion(2028, 2027)).toEqual({ desde: 2028, hasta: 2037, pasaron: 0, quedan: 10, quedaDesde: 2028 });
  });
  it("sin año base no dice nada", () => {
    for (const v of [null, undefined, "", "x", NaN, 0, 1999]) expect(aniosDeProyeccion(v, 2027)).toBeNull();
  });
  it("una proyección hecha en 2027 va de 2027 a 2036: cada una corre en sus propios 10 años", () => {
    expect(aniosDeProyeccion(2027, 2027).hasta).toBe(2036);
    expect(aniosDeProyeccion(2026, 2027).hasta).toBe(2035);
  });
});

describe("La frase que lo dice arriba de los escenarios", () => {
  it("en 2027, con escenarios de 2026", () => {
    expect(textoAniosDeProyeccion(2026, 2027).es).toBe("Estos escenarios se armaron en 2026: su proyección va de 2026 a 2035. Ya pasó 1 año y quedan 9 (2027–2035). Lo que pusiste en cada año sigue en su año.");
    expect(textoAniosDeProyeccion(2026, 2027).en).toBe("These scenarios were built in 2026: their projection runs from 2026 to 2035. 1 year has passed and 9 are left (2027–2035). Everything you set stays in its year.");
  });
  it("en plural cuando pasan varios años, y en singular cuando queda uno", () => {
    expect(textoAniosDeProyeccion(2026, 2028).es).toContain("Ya pasaron 2 años y quedan 8 (2028–2035).");
    expect(textoAniosDeProyeccion(2026, 2035).es).toContain("Ya pasaron 9 años y queda 1 (2035).");
    expect(textoAniosDeProyeccion(2026, 2035).en).toContain("9 years have passed and 1 is left (2035).");
  });
  it("cuando el período ya terminó, lo dice y no habla de años que quedan", () => {
    const t = textoAniosDeProyeccion(2026, 2036);
    expect(t.es).toBe("Estos escenarios se armaron en 2026: su proyección iba de 2026 a 2035. Ese período ya terminó.");
    expect(t.es).not.toMatch(/queda/);
  });
  it("mientras la proyección empiece en el año en curso no hay frase", () => {
    expect(textoAniosDeProyeccion(2026, 2026)).toBeNull();
    expect(textoAniosDeProyeccion(2027, 2027)).toBeNull();
    expect(textoAniosDeProyeccion(null, 2027)).toBeNull();
  });
  it("31 de diciembre y 2 de enero: la frase aparece solo al otro lado del cambio de año", () => {
    expect(textoAniosDeProyeccion(2027, new Date(2027, 11, 31).getFullYear())).toBeNull();
    expect(textoAniosDeProyeccion(2027, new Date(2028, 0, 2).getFullYear()).es).toContain("Ya pasó 1 año y quedan 9 (2028–2036).");
  });
});

describe("Lo que viene se llama «Proyección»; «Resultado» queda para el año en curso", () => {
  const app = fuente("src/App.jsx");
  // Los rótulos de «Próximos 10 años» salen de rotulosF10 (lib/anioEscenarios.js), que usan el menú y el título de la pantalla.
  it("el menú: «Proyección» en Año entrante y en Próximos 10 años", () => {
    expect(app).toContain("`Proyección ${añoMenu+1}`");
    expect(app).toContain("l:isEN?rotF10.proyeccion.en:rotF10.proyeccion.es");
    expect(app).not.toContain("`Resultado ${añoMenu+1}`");
    expect(rotulosF10({ escenarios: [{ id: "a", config: {} }] }, 2027).proyeccion).toEqual({ es: "Proyección 2026–2035", en: "Projection 2026–2035" });
    expect(rotulosF10({}, 2027).proyeccion.es).toBe("Proyección 2027–2036");
  });
  it("el menú: «Este año» sigue con «Resultado» y «Ajusta» no cambia en ninguno", () => {
    expect(app).toContain("`Resultado ${añoMenu}`");
    expect(app).toContain("`Ajusta ${añoMenu}`");
    expect(app).toContain("`Ajusta ${añoMenu+1}`");
    expect(app).toContain("l:isEN?rotF10.ajusta.en:rotF10.ajusta.es");
    expect(rotulosF10({}, 2027).ajusta).toEqual({ es: "Ajusta 2027–2036", en: "Adjust 2027–2036" });
  });
  it("el título de cada pantalla dice lo mismo que su entrada del menú", () => {
    expect(fuente("src/components/MiFuturo10.jsx")).toContain('label={vista === "creados" ? tx(rotulos.proyeccion.es, rotulos.proyeccion.en) : tx(rotulos.ajusta.es, rotulos.ajusta.en)}');
    expect(fuente("src/components/SimuladorFuturo.jsx")).toContain("tx(`Proyección ${año}`, `Projection ${año}`)");
  });
  it("dentro de esas dos secciones ningún título, paso ni botón las llama «Resultado»", () => {
    // Un rótulo que empieza por «Resultado», un botón «Ver (el) resultado →» o «Este resultado…». La palabra suelta dentro de
    // una frase («el resultado en pesos depende de la tasa de cambio», «escribe los valores para ver el resultado» de la
    // calculadora de un proyecto) no nombra la pantalla y se queda.
    const nombraLaPantalla = (t) => /^Resultado\b/.test(t) || /^Ver (el )?resultado\b/i.test(t) || /\bver (el )?resultado[^.]*→/i.test(t) || /\beste resultado\b/i.test(t) || /\bmiras el resultado\b/i.test(t);
    for (const ruta of ["src/components/MiFuturo10.jsx", "src/components/SimuladorFuturo.jsx", "src/components/AjustaAnio.jsx", "src/components/BarraFuturo10.jsx"]) {
      const visibles = [...fuente(ruta).matchAll(/tx\(\s*[`"]([^`"]*)[`"]/g)].map((m) => m[1]).filter(nombraLaPantalla);
      expect(visibles, ruta).toEqual([]);
    }
  });
});

describe("El primer año de un escenario solo se llama «(hoy)» si es el año en curso", () => {
  afterEach(() => { fijarAnioBaseF10(null); vi.useRealTimers(); });
  const cuenta = {
    trm: 4000, inflacionPct: 4,
    inv: [
      { id: "a", n: "Apartamento de prueba", tipo: "inmueble", va: 900e6 },
      { id: "c", n: "Cuenta de prueba", tipo: "liquidez", va: 80e6 },
    ],
    ingresos: [{ nombre: "Trabajo de prueba", mensual: 20e6, frecuencia: "mensual" }],
    gas: { Vida: [{ c: "Vida", mensual: 12e6, frecuencia: "mensual" }] },
  };
  const cfg = { decisiones: { a: { accion: "vende" } }, nuevas: [{ preset: "custom", nombre: "Fondo de prueba", monto: 300e6, anio: 1, rendimientoNomPct: 10, pctRecibe: 100, fuente: "venta" }] };
  const pintar = (anioBase) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2027, 5, 15, 12, 0, 0));
    fijarAnioBaseF10(anioBase);
    return renderToStaticMarkup(<HistoriaPlata r={proyectarFuturo10(cuenta, cfg)} />);
  };
  it("escenario armado este año (2027): su primer año es hoy", () => {
    const html = pintar(null);
    expect(html).toContain("2027 (hoy)");
    expect(html).not.toContain("2026");
  });
  it("escenario armado en 2026, visto en 2027: su primer año es 2026 y ya no se llama «(hoy)»", () => {
    const html = pintar(2026);
    expect(html).toContain("en 2026");
    expect(html).not.toContain("(hoy)");
    expect(html).not.toContain("2027 (hoy)");
  });
});
