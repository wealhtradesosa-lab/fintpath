// 1-ene-2027 (Santiago: «si en Mi dinero yo dije que algo deja de rentar en una fecha específica, usted no tiene por qué
// moverla o cambiarla»; «quiero vender un activo en el mismo año 2027 y solo me deja elegir a partir del año que viene»).
// Un año que la persona ya escribió se muestra y se guarda tal cual, aunque el calendario haya cambiado. Datos inventados.
import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { opcionesAnio, anioEscrito } from "../../src/lib/opcionesAnio.js";
import { ventaParaGuardar, textoVenta } from "../../src/components/InversionesModule.jsx";
import FechaFin, { FechaInicio, inicioParaGuardar, finParaGuardar } from "../../src/components/FechaFin.jsx";
import { planParaGuardar, aplicarAportesDelAnio, sigueAnotado } from "../../src/lib/planActivo.js";

const Y = new Date().getFullYear();
const T = { green: "#0a0", border: "#333", txt: "#fff", txt2: "#ccc", txt3: "#999", bg3: "#111" };
const elegido = (html) => (html.match(/<option value="(\d{4})" selected=""/) || [])[1];

describe("los años de un selector", () => {
  it("ofrece los años pedidos, en orden", () => {
    expect(opcionesAnio(2027, 4)).toEqual([2027, 2028, 2029, 2030]);
  });
  it("el año guardado siempre está, aunque ya haya pasado o quede más allá de la lista", () => {
    expect(opcionesAnio(2027, 3, 2026)).toEqual([2026, 2027, 2028, 2029]);
    expect(opcionesAnio(2028, 3, "2027")).toEqual([2027, 2028, 2029, 2030]);
    expect(opcionesAnio(2027, 3, 2040)).toEqual([2027, 2028, 2029, 2040]);
    expect(opcionesAnio(2027, 3, 2028)).toEqual([2027, 2028, 2029]);   // sin repetir
  });
  it("sin año guardado (o con algo que no es un año) no agrega nada", () => {
    expect(opcionesAnio(2027, 2, "")).toEqual([2027, 2028]);
    expect(opcionesAnio(2027, 2, undefined)).toEqual([2027, 2028]);
    expect(opcionesAnio(2027, 2, "abc")).toEqual([2027, 2028]);
    expect(anioEscrito("2027")).toBe(2027);
    expect(anioEscrito("")).toBeNull();
    expect(anioEscrito(0)).toBeNull();
  });
});

describe("la venta estimada de un activo", () => {
  it("se puede vender en el año en curso", () => {
    expect(ventaParaGuardar({ tipo: "Real Estate", vende: "si", ventaAnio: String(Y), ventaPrecio: "900.000.000" })).toEqual({ ventaAnio: Y, ventaMes: undefined, ventaPrecio: 900e6 });
  });
  it("guardar la ficha no borra una venta escrita para un año que ya pasó: solo la persona la quita", () => {
    expect(ventaParaGuardar({ tipo: "Real Estate", vende: "si", ventaAnio: String(Y - 1), ventaPrecio: "900000000" })).toEqual({ ventaAnio: Y - 1, ventaMes: undefined, ventaPrecio: 900e6 });
    expect(ventaParaGuardar({ tipo: "Real Estate", vende: "no", ventaAnio: String(Y - 1), ventaPrecio: "900000000" })).toEqual({ ventaAnio: undefined, ventaMes: undefined, ventaPrecio: undefined });
  });
  it("guarda el mes que la persona escogió; sin mes no inventa uno", () => {
    expect(ventaParaGuardar({ tipo: "Real Estate", vende: "si", ventaAnio: String(Y), ventaMes: "6" })).toEqual({ ventaAnio: Y, ventaMes: 6, ventaPrecio: undefined });
    expect(ventaParaGuardar({ tipo: "Real Estate", vende: "si", ventaAnio: String(Y + 1), ventaMes: "12", ventaPrecio: "500000000" })).toEqual({ ventaAnio: Y + 1, ventaMes: 12, ventaPrecio: 500e6 });
    expect(ventaParaGuardar({ tipo: "Real Estate", vende: "si", ventaAnio: String(Y), ventaMes: "" }).ventaMes).toBeUndefined();
    expect(ventaParaGuardar({ tipo: "Real Estate", vende: "si", ventaAnio: String(Y), ventaMes: "13" }).ventaMes).toBeUndefined();
    expect(ventaParaGuardar({ tipo: "Real Estate", vende: "no", ventaAnio: String(Y), ventaMes: "6" }).ventaMes).toBeUndefined();
  });
  it("la lista de Patrimonio dice la venta debajo del nombre, con su mes si lo tiene", () => {
    expect(textoVenta({ ventaAnio: 2027 })).toBe("se vende en 2027");
    expect(textoVenta({ ventaAnio: 2027, ventaMes: 6 })).toBe("se vende en jun 2027");
    expect(textoVenta({ ventaAnio: 2026, ventaMes: 12 })).toBe("se vende en dic 2026");   // un año que ya pasó también se dice
    expect(textoVenta({})).toBe("");
    expect(textoVenta({ ventaAnio: 2027, venceAnio: 2028 })).toBe("");                     // lo que vence ya dice «vence…»
  });
  it("sin año, o con vencimiento, no guarda venta", () => {
    expect(ventaParaGuardar({ tipo: "Real Estate", vende: "si", ventaAnio: "" }).ventaAnio).toBeUndefined();
    expect(ventaParaGuardar({ tipo: "CDT", plazo: "si", vende: "si", ventaAnio: String(Y) }).ventaAnio).toBeUndefined();
  });
});

describe("«¿tiene fecha de fin?» muestra el año que está escrito", () => {
  it("un fin en un año que ya pasó se ve con ese año, no con el primero de la lista", () => {
    const html = renderToStaticMarkup(createElement(FechaFin, { finAnio: String(Y - 1), finMes: "10", onChange: () => {}, tokens: T }));
    expect(elegido(html)).toBe(String(Y - 1));
    expect(html).toContain(`<option value="${Y}"`);
  });
  it("un fin en un año futuro se ve igual que antes", () => {
    const html = renderToStaticMarkup(createElement(FechaFin, { finAnio: String(Y + 2), finMes: "6", onChange: () => {}, tokens: T }));
    expect(elegido(html)).toBe(String(Y + 2));
    expect(html).not.toContain(`<option value="${Y - 1}"`);
  });
  it("lo que se guarda es el año escrito", () => {
    expect(finParaGuardar({ finAnio: String(Y - 1), finMes: "10" })).toEqual({ finAnio: Y - 1, finMes: 10 });
  });
});

describe("«¿desde cuándo?» conserva el año de inicio", () => {
  it("un inicio que ya es este año sigue guardado y la ficha lo dice", () => {
    const html = renderToStaticMarkup(createElement(FechaInicio, { desdeAnio: String(Y), onChange: () => {}, tokens: T }));
    expect(html).toContain(`Empieza en ${Y}, como lo escribiste.`);
    expect(inicioParaGuardar({ desdeAnio: String(Y) })).toEqual({ desdeAnio: Y });
    const antes = renderToStaticMarkup(createElement(FechaInicio, { desdeAnio: String(Y - 1), onChange: () => {}, tokens: T }));
    expect(antes).toContain(`Empezó en ${Y - 1}, como lo escribiste.`);
  });
  it("tocar «Ya, desde este año» no borra un inicio de este año o de antes; sí quita uno futuro", () => {
    const llamadas = [];
    const boton = (desdeAnio) => { const el = FechaInicio({ desdeAnio, onChange: (p) => llamadas.push(p), tokens: T }); return el.props.children[1].props.children[0]; };
    boton(String(Y)).props.onClick();
    boton(String(Y - 1)).props.onClick();
    expect(llamadas).toEqual([]);
    boton(String(Y + 2)).props.onClick();
    expect(llamadas).toEqual([{ desdeAnio: "" }]);
  });
  it("un inicio futuro se ve en su año, también si queda más allá de los 10 que se ofrecen", () => {
    const cerca = renderToStaticMarkup(createElement(FechaInicio, { desdeAnio: String(Y + 3), onChange: () => {}, tokens: T }));
    expect(elegido(cerca)).toBe(String(Y + 3));
    expect(cerca).not.toContain("como lo escribiste");
    const lejos = renderToStaticMarkup(createElement(FechaInicio, { desdeAnio: String(Y + 20), onChange: () => {}, tokens: T }));
    expect(elegido(lejos)).toBe(String(Y + 20));
  });
  it("sin año de inicio no guarda nada ni muestra la nota", () => {
    const html = renderToStaticMarkup(createElement(FechaInicio, { desdeAnio: "", onChange: () => {}, tokens: T }));
    expect(html).not.toContain("como lo escribiste");
    expect(inicioParaGuardar({ desdeAnio: "" })).toEqual({ desdeAnio: undefined });
  });
});

describe("lo que anotaste invertirle a un activo no se borra cuando llega su año", () => {
  const hoy = new Date(Y, 0, 15);
  it("anotado para este año y sin mes: sigue anotado, no se registra solo ni cambia el valor del activo", () => {
    const filas = [{ anio: String(Y), monto: "300000000", delPlan: true }];
    expect(sigueAnotado(filas[0], Y)).toBe(true);
    expect(planParaGuardar({ aportesPlan: filas }).aportesPlan).toEqual([{ anio: Y, monto: 300e6 }]);
    const inv = aplicarAportesDelAnio({ id: "x", va: 1000e6, vc: 800e6 }, filas, { hoy });
    expect(inv.va).toBe(1000e6);
    expect(inv.vc).toBe(800e6);
    expect(inv.aportes || []).toEqual([]);
  });
  it("cuando la persona le pone mes, pasa a ser una inversión de este año", () => {
    const filas = [{ anio: String(Y), mes: "3", monto: "300000000", delPlan: true }];
    expect(sigueAnotado(filas[0], Y)).toBe(false);
    expect(planParaGuardar({ aportesPlan: filas }).aportesPlan).toBeUndefined();
    const inv = aplicarAportesDelAnio({ id: "x", va: 1000e6, vc: 800e6 }, filas, { hoy });
    expect(inv.va).toBe(1300e6);
    expect(inv.aportes.map((a) => [a.año, a.mes, a.monto])).toEqual([[Y, 3, 300e6]]);
  });
  it("anotado para un año que ya pasó: sigue anotado con su año", () => {
    const filas = [{ anio: String(Y - 1), monto: "50000000", delPlan: true }];
    expect(planParaGuardar({ aportesPlan: filas }).aportesPlan).toEqual([{ anio: Y - 1, monto: 50e6 }]);
    expect(aplicarAportesDelAnio({ id: "x", va: 1e6, vc: 1e6 }, filas, { hoy }).va).toBe(1e6);
  });
  it("lo de años futuros y lo que se escribe hoy para este año siguen igual que antes", () => {
    const filas = [{ anio: String(Y + 2), monto: "10000000" }, { anio: String(Y), mes: "2", monto: "20000000" }];
    expect(planParaGuardar({ aportesPlan: filas }).aportesPlan).toEqual([{ anio: Y + 2, monto: 10e6 }]);
    const inv = aplicarAportesDelAnio({ id: "x", va: 100e6, vc: 100e6 }, filas, { hoy });
    expect(inv.va).toBe(120e6);
    expect(inv.aportes.map((a) => [a.año, a.mes, a.monto])).toEqual([[Y, 2, 20e6]]);
  });
  it("si la persona le cambia el año a uno futuro, queda anotada en ese año", () => {
    expect(planParaGuardar({ aportesPlan: [{ anio: String(Y + 1), monto: "300000000", delPlan: true }] }).aportesPlan).toEqual([{ anio: Y + 1, monto: 300e6 }]);
  });
});
