import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import PreguntaActivo from "../../src/components/PreguntaActivo.jsx";
import { defaultFiscalCode } from "../../src/components/GastosModule.jsx";
import { mapaConexiones, cuentaDeActivo } from "../../src/lib/conexiones.js";
import { readFileSync } from "node:fs";

// 6-dic-2026: la pregunta «¿Es de alguno de tus activos?» de los formularios de Gastos, Ingresos y Deudas (render estático de cada estado).
const andrea = [
  { id: "a1", n: "Apto donde vivo", tp: "Real Estate" }, { id: "a2", n: "Apto arrendado Chicó", tp: "Real Estate" },
  { id: "a3", n: "Carro Mazda", tp: "Vehículo" }, { id: "a4", n: "CDT Bancolombia", tp: "CDT" },
];
const h = (props) => renderToString(createElement(PreguntaActivo, props));

describe("PreguntaActivo", () => {
  it("un predial con el nombre del apto propone ese apto con un botón, sin conectarlo", () => {
    const out = h({ tipo: "gasto", activos: andrea, nombre: "Predial apto Chicó", categoria: "Impuesto" });
    expect(out).toContain("¿Es de alguno de tus activos?");
    expect(out).toContain("Sí, es de «Apto arrendado Chicó»");
    expect(out).toContain("No, es independiente");
    expect(out).toContain('data-pregunta-activo="pregunta"');
    expect(out).not.toContain("Conectado a");
  });
  it("un arriendo pregunta «¿De qué propiedad sale?» y no da por hecho que no sale de un activo", () => {
    const out = h({ tipo: "ingreso", activos: andrea, nombre: "Arriendo", categoria: "Arriendo", esArriendo: true });
    expect(out).toContain("¿De qué propiedad sale?");
    expect(out).toContain('data-pregunta-activo="pregunta"');
    expect(out).not.toContain("No proviene de un activo");
    expect(out).not.toContain("Sí, es de «");   // con dos inmuebles no adivina
    expect(out).toContain("Elegir el activo");
  });
  it("sin activos la pregunta no se esconde: ofrece «Crear activo»", () => {
    const out = h({ tipo: "gasto", activos: [], nombre: "Predial", onCrearActivo: () => {} });
    expect(out).toContain("¿Es de alguno de tus activos?");
    expect(out).toContain("Crear activo");
    expect(out).toContain("No, es independiente");
    expect(out).toContain('data-pregunta-activo="sin-activos"');
  });
  it("lo de todos los días queda discreto: no pide nada ni sugiere activo", () => {
    const out = h({ tipo: "gasto", activos: andrea, nombre: "Mercado", categoria: "Alimentación" });
    expect(out).toContain('data-pregunta-activo="discreta"');
    expect(out).not.toContain("Sí, es de «");
    expect(out).toContain("No, es independiente");
  });
  it("un sueldo tampoco sugiere un activo", () => {
    const out = h({ tipo: "ingreso", activos: andrea, nombre: "Sueldo", categoria: "Salario" });
    expect(out).toContain('data-pregunta-activo="discreta"');
    expect(out).not.toContain("Sí, es de «");
  });
  it("una hipoteca con el nombre del apto propone el apto; en Deudas la pregunta es de la deuda", () => {
    const out = h({ tipo: "deuda", activos: andrea, nombre: "Hipoteca apto Chicó", tp: "mortgage" });
    expect(out).toContain("¿Es la deuda de alguno de tus activos?");
    expect(out).toContain("Sí, es de «Apto arrendado Chicó»");
  });
  it("ya conectado: dice a qué y deja cambiar o quitar", () => {
    const out = h({ tipo: "gasto", activos: andrea, activoId: "a2", nombre: "Predial" });
    expect(out).toContain("Conectado a «Apto arrendado Chicó»");
    expect(out).toContain("Quitar la conexión");
  });
  it("un vínculo viejo que ya no apunta a un activo se muestra sin romperse", () => {
    const out = h({ tipo: "gasto", activos: andrea, activoId: "0", nombre: "Predial" });
    expect(out).toContain("el vínculo viene de antes");
  });
  it("marcado como independiente: lo dice y deja deshacer", () => {
    const out = h({ tipo: "gasto", activos: andrea, sinActivo: true, nombre: "Mercado" });
    expect(out).toContain("Marcaste que es independiente");
    expect(out).toContain("Deshacer");
  });
  it("el texto va en tuteo y sin consejos de impuestos", () => {
    const out = ["gasto", "ingreso", "deuda"].map((t) => h({ tipo: t, activos: andrea, nombre: "Predial" })).join(" ");
    expect(out).not.toMatch(/\busted\b|\bdebe\b|deducible|deducción|declaración/i);
  });
});

describe("categoría por defecto de gastos nuevos: ya no aparece «Aporte tributario» sin que la elijas", () => {
  const fuente = readFileSync(new URL("../../src/components/GastosModule.jsx", import.meta.url), "utf8");
  it("el formulario nuevo arranca sin categoría y la lista tiene «Elige una categoría…» como primera opción", () => {
    expect(fuente).toMatch(/useState\(\{ cat: "", c: "", m: ""/);
    expect(fuente).toContain('options={[{v:"",l:"Elige una categoría…"},{v:"Aporte tributario"');
  });
  it("sin categoría no hay código fiscal por defecto: el formulario queda vacío como antes", () => {
    expect(fuente).toContain('fiscalCode: v ? defaultFiscalCode(ownerType, v) : ""');
  });
  it("«Aporte tributario» solo sale de elegirlo; predial e impuesto siguen con su código de siempre", () => {
    expect(defaultFiscalCode("natural", "Aporte tributario")).toBe("AP_TRIB_PV");
    for (const cat of ["Impuesto", "Predial", "Vivienda", "Mantenimiento", "Servicios", "Otro"]) expect(defaultFiscalCode("natural", cat)).not.toBe("AP_TRIB_PV");
    expect(defaultFiscalCode("natural", "Impuesto")).toBe("GAS_NAT_PERSONAL");
    expect(defaultFiscalCode("natural", "Seguros")).toBe("SEG_GENERICO");
    expect(defaultFiscalCode("juridica", "Predial")).toBe("GAS_JUR_PREDIAL");
  });
  it("al editar un gasto guardado se conserva su código fiscal (el formulario lo trae del ítem)", () => {
    expect(fuente).toContain("fiscalCode: item.fiscalCode");   // openEdit
    expect(fuente).toContain("fiscalCode: form.fiscalCode || undefined");   // buildItem no lo inventa
  });
});

describe("conexiones.js ya no inventa la tasa (nada de 4200)", () => {
  const fuente = readFileSync(new URL("../../src/lib/conexiones.js", import.meta.url), "utf8");
  const base = { inv: [{ id: "or", n: "Casa Orlando", tp: "Real Estate", va: 1e9 }],
    ingresos: [{ nombre: "Arriendo Orlando", categoria: "Arriendo", mensual: 2000, moneda: "USD", activoId: "or" }],
    gas: { Casa: [{ n: "Administración Orlando", m: 500, moneda: "USD", activoId: "or" }, { n: "Predial Orlando", m: 1e6, activoId: "or" }] },
    deu: [{ id: "d1", n: "Hipoteca Orlando", mt: 100000, pg: 800, moneda: "USD", la: "or" }] };
  it("el código no trae el 4200", () => { expect(fuente).not.toMatch(/4200/); });
  it("sin una tasa real, los dólares no suman y se marcan «pendiente de tasa»", () => {
    const c = cuentaDeActivo(mapaConexiones({ ...base, trm: undefined }), "or", 1e9);
    expect(c.entra).toBe(0); expect(c.cuotas).toBe(0); expect(c.debes).toBe(0);
    expect(c.sale).toBe(1e6);                       // lo que está en pesos sí cuenta
    expect(c.pendienteTasa).toBe(3);
  });
  it("el 4200 guardado tampoco es una tasa (misma regla del resto de la app)", () => {
    expect(cuentaDeActivo(mapaConexiones({ ...base, trm: 4200 }), "or", 1e9).pendienteTasa).toBe(3);
  });
  it("con la tasa del día, todo se pasa a pesos con ella", () => {
    const c = cuentaDeActivo(mapaConexiones({ ...base, trm: 3900 }), "or", 1e9);
    expect(c.entra).toBe(2000 * 3900); expect(c.cuotas).toBe(800 * 3900); expect(c.debes).toBe(100000 * 3900);
    expect(c.sale).toBe(500 * 3900 + 1e6); expect(c.pendienteTasa).toBe(0);
  });
  it("en pesos no hace falta tasa", () => {
    const c = cuentaDeActivo(mapaConexiones({ inv: base.inv, ingresos: [{ nombre: "Arriendo Orlando", categoria: "Arriendo", mensual: 5e6, activoId: "or" }], gas: {}, deu: [] }), "or", 1e9);
    expect(c.entra).toBe(5e6); expect(c.pendienteTasa).toBe(0);
  });
});

// 29-dic-2026 (Santiago: «¿esto aplica para nóminas?… que la plataforma lo explique bien»).
describe("PreguntaActivo con nómina", () => {
  it("pregunta si el empleado trabaja para un activo y explica para qué sirve", () => {
    const out = h({ tipo: "gasto", activos: andrea, nombre: "Mayordomo", categoria: "Nómina" });
    expect(out).toContain("¿Esta nómina pertenece a un activo? Por ejemplo, un local, una bodega o una finca");
    expect(out).toContain("Si ese activo genera ingresos (arriendo, cosechas, ganado), el salario se resta de lo que te deja");
    expect(out).toContain("si algún día lo vendes, el salario deja de contar");
    expect(out).toContain("No pertenece a un activo");
    expect(out).not.toContain("el mercado, el colegio, tu sueldo");
    expect(out).toContain('data-pregunta-activo="pregunta"');
  });
  it("marcado como que no trabaja para un activo: lo dice con palabras de nómina", () => {
    const out = h({ tipo: "gasto", activos: andrea, sinActivo: true, categoria: "Nómina" });
    expect(out).toContain("esta nómina no pertenece a un activo: su costo cuenta en tus gastos generales");
  });
});
