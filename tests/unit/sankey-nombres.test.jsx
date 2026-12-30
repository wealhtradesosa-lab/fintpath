// 30-dic-2026 (Santiago, con captura de «¿Por dónde se va tu plata?»: «aquí se cortan algunos textos… en el cuadro»).
// Los nombres se cortaban a 18 letras («RENTA CASA DEL LA…», «Retención en la fu…») y, en mayúsculas, se salían por la izquierda.
// Los nombres y las cifras de estas pruebas son inventados.
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import SankeyFlujo, { anchoTexto, lineasDeNombre, colocarNodos, altoEtiqueta, juntarCola } from "../../src/components/SankeyFlujo.jsx";

const T = { card: "#111", border: "#222", tx: "#fff", tx2: "#aaa", tx3: "#888" };
const fmt = (v) => "$" + Math.round(v).toLocaleString("es-CO");
const ANCHO = 219;

describe("los nombres del diagrama caben completos", () => {
  it("un nombre corto va en una línea, sin puntos suspensivos", () => {
    expect(lineasDeNombre("Retención en la fuente", ANCHO)).toEqual(["Retención en la fuente"]);
    expect(lineasDeNombre("Aportes obligatorios", ANCHO)).toEqual(["Aportes obligatorios"]);
    expect(lineasDeNombre("SALARIO GERENCIA", ANCHO)).toEqual(["SALARIO GERENCIA"]);
    expect(lineasDeNombre("RENTA CASA DEL LAGO", ANCHO)).toEqual(["RENTA CASA DEL LAGO"]);
  });
  it("un nombre largo se parte en dos líneas por palabras, completo", () => {
    expect(lineasDeNombre("FONDO DE CREDITO PRIVADO CLASE A", ANCHO)).toEqual(["FONDO DE CREDITO", "PRIVADO CLASE A"]);
    expect(lineasDeNombre("RENTA CASA DEL LAGO TEMPORADAS", ANCHO)).toEqual(["RENTA CASA DEL LAGO", "TEMPORADAS"]);
    expect(lineasDeNombre("Hipoteca apartamento de la playa", ANCHO).join(" ")).toBe("Hipoteca apartamento de la playa");
  });
  it("solo se recorta lo que no cabe ni en dos líneas, y ninguna línea se pasa del ancho", () => {
    const l = lineasDeNombre("PROPIEDAD EN LA COSTA APARTAMENTO 1204 TORRE NORTE CON PARQUEADERO Y DEPÓSITO", ANCHO);
    expect(l).toHaveLength(2);
    expect(l[1].endsWith("…")).toBe(true);
    l.forEach((x) => expect(anchoTexto(x)).toBeLessThanOrEqual(ANCHO));
    // Una sola palabra larguísima también queda dentro del ancho.
    lineasDeNombre("SUPERCALIFRAGILISTICOESPIALIDOSOYMASLARGOAUN", ANCHO).forEach((x) => expect(anchoTexto(x)).toBeLessThanOrEqual(ANCHO));
    expect(lineasDeNombre("", ANCHO)).toEqual([""]);
  });
  it("las mayúsculas ocupan más que las minúsculas (por eso antes se salían del cuadro)", () => {
    expect(anchoTexto("FONDO DE CREDITO PRI…")).toBeGreaterThan(169); // el espacio que tenían antes
    expect(anchoTexto("FONDO DE CREDITO")).toBeLessThanOrEqual(ANCHO);
    expect(anchoTexto("renta")).toBeLessThan(anchoTexto("RENTA"));
  });
});

describe("cada etiqueta queda frente a su nodo y ninguna pisa a otra", () => {
  const nodo = (valor, lineas = 1) => ({ valor, lineas: Array(lineas).fill("x") });
  const alto = (v) => v; // en estas pruebas el alto del nodo es su valor
  const centro = (n) => n.y + n.h / 2;
  const centroEtq = (n) => n.yEtq + altoEtiqueta(n) / 2;
  it("la etiqueta queda centrada frente a su nodo, sea grueso o muy delgado", () => {
    const { nodos } = colocarNodos([nodo(200), nodo(3), nodo(3, 2), nodo(60, 2)], alto);
    nodos.forEach((n) => expect(centroEtq(n)).toBeCloseTo(centro(n), 6));
  });
  it("con nodos muy delgados y seguidos, las etiquetas no se pisan: cada una empieza donde acaba la anterior, con aire", () => {
    const { nodos } = colocarNodos([nodo(3), nodo(3), nodo(3, 2), nodo(3), nodo(200)], alto);
    for (let i = 1; i < nodos.length; i++) {
      expect(nodos[i].yEtq).toBeGreaterThanOrEqual(nodos[i - 1].yEtq + altoEtiqueta(nodos[i - 1]) + 12 - 1e-9);
      expect(nodos[i].y).toBeGreaterThanOrEqual(nodos[i - 1].y + nodos[i - 1].h + 12 - 1e-9);
    }
  });
  it("los nodos gruesos van uno debajo de otro con el espacio de siempre, y `fin` dice dónde acaba la columna", () => {
    const { nodos, fin } = colocarNodos([nodo(100), nodo(80)], alto, 24, 12);
    expect(nodos.map((n) => [n.y, n.h])).toEqual([[24, 100], [136, 80]]);
    expect(fin).toBe(216);
    expect(colocarNodos([], alto)).toEqual({ nodos: [], fin: 24 });
  });
  it("una etiqueta de dos líneas ocupa más que una de una", () => {
    expect(altoEtiqueta(nodo(1, 2))).toBeGreaterThan(altoEtiqueta(nodo(1, 1)));
  });
});

describe("el diagrama, con nombres largos en mayúsculas", () => {
  const html = renderToStaticMarkup(React.createElement(SankeyFlujo, {
    bruto: 180_000_000, retencion: 6_000_000, impuesto: 0, aportes: 0, cuotas: 18_000_000, cashFlow: 90_000_000, fmt, T,
    fuentes: [{ nombre: "FONDO DE CREDITO PRIVADO CLASE A", valor: 55_000_000 }, { nombre: "RENTA CASA DEL LAGO TEMPORADAS", valor: 40_000_000 }, { nombre: "RENTA APARTAMENTO", valor: 20_000_000 }, { nombre: "SALARIO DIRECCION", valor: 15_000_000 }, { nombre: "SALARIO GERENCIA", valor: 15_000_000 }, { nombre: "HONORARIOS", valor: 6_000_000 }, { nombre: "DIVIDENDOS", valor: 3_000_000 }],
    gastosCats: [["Inmueble arrendado", 16_000_000], ["Vivienda", 13_000_000], ["Nómina", 10_000_000], ["x", 27_000_000]],
  }));
  const textos = [...html.matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
  it("los nombres que antes se cortaban salen completos", () => {
    ["FONDO DE CREDITO", "PRIVADO CLASE A", "RENTA CASA DEL LAGO", "TEMPORADAS", "Retención en la fuente", "SALARIO GERENCIA", "Cuotas de deuda", "Inmueble arrendado"].forEach((t) => expect(textos).toContain(t));
    expect(html).not.toContain("CREDITO PRI…");
    expect(html).not.toContain("Retención en la fu…");
    // Siguen saliendo con nombre los 5 ingresos más grandes; los demás van juntos.
    expect(textos).toContain("Otros (2)");
  });
  it("ningún texto de un lado pisa al de abajo, y el diagrama es tan alto como lo que dibuja", () => {
    const alto = Number(html.match(/viewBox="0 0 720 ([\d.]+)"/)[1]);
    const ys = (ancla) => [...html.matchAll(new RegExp(`<text x="[\\d.]+" y="([\\d.]+)"${ancla}`, "g"))].map((m) => Number(m[1]));
    const izq = ys(' text-anchor="end"');
    expect(izq.length).toBeGreaterThan(8);
    for (let i = 1; i < izq.length; i++) expect(izq[i] - izq[i - 1]).toBeGreaterThanOrEqual(14);
    expect(Math.max(...izq)).toBeLessThanOrEqual(alto - 4);
  });
  it("al pasar el cursor por un nodo se lee su nombre completo y su valor", () => {
    expect(html).toContain("<title>FONDO DE CREDITO PRIVADO CLASE A: $55.000.000</title>");
  });
  it("sin mayúsculas sostenidas ni letra monoespaciada en las cifras (sistema de diseño)", () => {
    expect(textos).toContain("Ingreso bruto");
    expect(html).not.toContain("INGRESO BRUTO");
    expect(html).not.toContain("monospace");
  });
});

// 30-dic-2026 (Santiago: «si en octubre empieza a ingresar una renta nueva… ¿por qué no se ve en el gráfico?»). El diagrama
// nombra las 5 fuentes más grandes y junta las demás en «Otros»: una renta nueva y pequeña quedaba escondida ahí.
describe("lo nuevo del año sale siempre con su nombre en el diagrama", () => {
  const f = (nombre, valor, nuevo) => ({ nombre, valor, ...(nuevo ? { nuevo: true } : {}) });
  const siete = [f("A", 50), f("B", 40), f("C", 30), f("D", 20), f("E", 15), f("Fondo Alfa", 9, true), f("G", 6), f("H", 3)];
  it("una fuente nueva que no está entre las 5 más grandes sale con nombre; las demás siguen juntas", () => {
    expect(juntarCola(siete).map((x) => [x.nombre, x.valor])).toEqual([["A", 50], ["B", 40], ["C", 30], ["D", 20], ["E", 15], ["Fondo Alfa", 9], ["Otros (2)", 9]]);
  });
  it("lo que entra suma lo mismo, se agrupe como se agrupe", () => {
    const suma = (l) => l.reduce((t, x) => t + x.valor, 0);
    expect(suma(juntarCola(siete))).toBe(suma(siete));
    expect(suma(juntarCola(siete.map((x) => ({ ...x, nuevo: false }))))).toBe(suma(siete));
  });
  it("sin nada nuevo queda igual que antes: 5 con nombre y «Otros (n)»; con 6 o menos, todas con nombre", () => {
    expect(juntarCola(siete.map((x) => ({ ...x, nuevo: false }))).map((x) => x.nombre)).toEqual(["A", "B", "C", "D", "E", "Otros (3)"]);
    expect(juntarCola(siete.slice(0, 6)).map((x) => x.nombre)).toEqual(["A", "B", "C", "D", "E", "Fondo Alfa"]);
    // Lo que vale 0 ese mes no es una fuente (una renta que todavía no ha empezado a pagar).
    expect(juntarCola([...siete.slice(0, 5), f("Fondo Alfa", 0, true)]).map((x) => x.nombre)).toEqual(["A", "B", "C", "D", "E"]);
  });
  it("si lo que queda por fuera es una sola fuente, va con su nombre («Otros (1)» no ahorra espacio)", () => {
    expect(juntarCola(siete.slice(0, 7)).map((x) => x.nombre)).toEqual(["A", "B", "C", "D", "E", "Fondo Alfa", "G"]);
  });
  it("como mucho tres nuevas por fuera de las 5 grandes; las demás nuevas van en «Otros»", () => {
    const muchas = [...siete.slice(0, 5), f("N1", 9, true), f("N2", 8, true), f("N3", 7, true), f("N4", 6, true), f("N5", 5, true)];
    expect(juntarCola(muchas).map((x) => x.nombre)).toEqual(["A", "B", "C", "D", "E", "N1", "N2", "N3", "Otros (2)"]);
  });
  it("en el diagrama, la fuente nueva lleva su nombre y dice «nuevo» junto a su valor", () => {
    const html = renderToStaticMarkup(React.createElement(SankeyFlujo, {
      bruto: 173_000_000, retencion: 0, impuesto: 0, aportes: 0, cuotas: 0, cashFlow: 100_000_000, fmt, T, gastosCats: [["Vivienda", 73_000_000]],
      fuentes: siete.map((x) => ({ ...x, valor: x.valor * 1_000_000 })),
    }));
    const textos = [...html.matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
    expect(textos).toContain("Fondo Alfa");
    expect(textos).toContain("$9.000.000 · nuevo");
    expect(textos).toContain("Otros (2)");
    // Las que no son nuevas no llevan la marca.
    expect(textos).toContain("$50.000.000");
    expect(html).toContain("<title>Fondo Alfa: $9.000.000</title>");
  });
});
