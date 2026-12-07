import { describe, it, expect } from "vitest";
import { sugerirActivo, opcionesActivo, respuestaActivo, camposDeVinculo, categoriaSugeridaGasto, activoConId } from "../../src/lib/sugerenciaActivo.js";
import { nombreActivoVinculado } from "../../src/lib/vinculoActivo.js";

// 6-dic-2026 (Luis: «que la app lleve de la mano: al anotar un gasto, un ingreso o una deuda, que pregunte de qué activo es»).
// El caso de Andrea: un apto donde vive (con hipoteca), otro apto arrendado, un carro con crédito y un CDT.
const andrea = [
  { id: "a1", n: "Apto donde vivo", tp: "Real Estate", va: 450e6 },
  { id: "a2", n: "Apto arrendado Chicó", tp: "Real Estate", va: 300e6 },
  { id: "a3", n: "Carro Mazda", tp: "Vehículo", va: 80e6 },
  { id: "a4", n: "CDT Bancolombia", tp: "CDT", va: 30e6 },
];
const unSoloApto = [{ id: "b1", n: "Apartamento Usaquén", tp: "Real Estate" }, { id: "b2", n: "CDT", tp: "CDT" }];
const gasto = (nombre, categoria = "", activos = andrea) => sugerirActivo({ tipo: "gasto", nombre, categoria }, activos);
const ingreso = (nombre, categoria = "", activos = andrea) => sugerirActivo({ tipo: "ingreso", nombre, categoria }, activos);
const deuda = (nombre, tp = "loan", activos = andrea) => sugerirActivo({ tipo: "deuda", nombre, tp }, activos);

describe("sugerirActivo: propone el activo por palabras, nunca lo conecta", () => {
  it("predial, administración o seguro con el nombre del activo → ese activo", () => {
    expect(gasto("Predial apto Chicó")).toMatchObject({ activoId: "a2", parece: true, motivo: "nombre" });
    expect(gasto("Administración apto arrendado")).toMatchObject({ activoId: "a2" });
    expect(gasto("Seguro apartamento Chicó", "Seguros")).toMatchObject({ activoId: "a2" });
  });
  it("predial o administración sin decir cuál, con dos inmuebles → pregunta sin adivinar", () => {
    expect(gasto("Predial")).toMatchObject({ activoId: null, parece: true });
    expect(gasto("Administración")).toMatchObject({ activoId: null, parece: true });
    expect(gasto("Mantenimiento")).toMatchObject({ activoId: null, parece: true });
  });
  it("con un solo inmueble, el predial se propone a ese; el seguro del carro, al carro", () => {
    expect(gasto("Predial", "", unSoloApto)).toMatchObject({ activoId: "b1", motivo: "unico" });
    expect(gasto("Administración", "", unSoloApto)).toMatchObject({ activoId: "b1" });
    expect(gasto("SOAT", "Seguros")).toMatchObject({ activoId: "a3", motivo: "unico" });
    expect(gasto("Seguro del carro", "Seguros")).toMatchObject({ activoId: "a3" });
  });
  it("arriendo: con el nombre, ese apto; sin decir cuál y con dos, pregunta", () => {
    expect(ingreso("Arriendo apto Chicó", "Arriendo")).toMatchObject({ activoId: "a2", parece: true });
    expect(ingreso("Arriendo", "Arriendo")).toMatchObject({ activoId: null, parece: true });
    expect(ingreso("Arriendo", "Arriendo", unSoloApto)).toMatchObject({ activoId: "b1" });
  });
  it("dividendos o intereses sin nombre no se adivinan por tipo de activo", () => {
    expect(ingreso("Intereses", "Intereses bancarios", unSoloApto)).toMatchObject({ activoId: null, parece: true });
    expect(ingreso("Intereses CDT Bancolombia", "Intereses bancarios")).toMatchObject({ activoId: "a4" });
  });
  it("hipoteca y crédito del carro → su activo; una tarjeta no", () => {
    expect(deuda("Hipoteca apto Chicó", "mortgage")).toMatchObject({ activoId: "a2" });
    expect(deuda("Crédito carro", "loan")).toMatchObject({ activoId: "a3" });
    expect(deuda("Leasing vehículo", "loan")).toMatchObject({ activoId: "a3", motivo: "unico" });
    expect(deuda("Hipoteca", "mortgage")).toMatchObject({ activoId: null, parece: true });
    expect(deuda("Hipoteca", "mortgage", unSoloApto)).toMatchObject({ activoId: "b1" });
    expect(deuda("Tarjeta Visa", "card")).toMatchObject({ activoId: null, parece: false });
    expect(deuda("Préstamo personal", "loan")).toMatchObject({ activoId: null, parece: false });
  });
  it("lo independiente (sueldo, mercado, colegio, ocio) no sugiere nada ni suena a activo", () => {
    for (const [n, c] of [["Mercado", "Alimentación"], ["Colegio de los niños", "Educación"], ["Cine", "Entretenimiento"], ["Gimnasio", "Deporte"], ["Medicina prepagada", "Salud"]]) {
      expect(gasto(n, c)).toEqual({ activoId: null, parece: false, motivo: null });
    }
    expect(ingreso("Salario", "Salario")).toEqual({ activoId: null, parece: false, motivo: null });
    expect(ingreso("Sueldo Chicó S.A.S.", "Salario")).toMatchObject({ activoId: null, parece: false });
    expect(ingreso("Honorarios", "Honorarios")).toMatchObject({ activoId: null, parece: false });
  });
  it("un gasto del día a día que nombra el barrio del activo no se conecta (Mercado Chicó ≠ apto Chicó)", () => {
    expect(gasto("Mercado Chicó", "Alimentación")).toMatchObject({ activoId: null, parece: false });
    expect(ingreso("Sueldo Chicó", "Salario")).toMatchObject({ activoId: null });
  });
  it("sin activos, o activos sin identificador, nunca devuelve un activo", () => {
    expect(gasto("Predial", "", [])).toMatchObject({ activoId: null, parece: true });
    expect(gasto("Predial", "", [{ n: "Apartamento", tp: "Real Estate" }])).toMatchObject({ activoId: null });
  });
  it("un activo apagado no se propone", () => {
    expect(gasto("Predial", "", [{ id: "x", n: "Apto", tp: "Real Estate", sim: false }])).toMatchObject({ activoId: null });
  });
});

describe("las respuestas: «No, es independiente» deja sinActivo, y nada se guarda sin que la persona confirme", () => {
  it("«No, es independiente» → sinActivo true y sin vínculo", () => {
    expect(respuestaActivo.independiente()).toEqual({ activoId: "", sinActivo: true });
    expect(camposDeVinculo(respuestaActivo.independiente())).toEqual({ activoId: undefined, sinActivo: true });
  });
  it("conectar quita la marca de independiente; el vínculo manda sobre la marca", () => {
    expect(respuestaActivo.conectar("a2")).toEqual({ activoId: "a2", sinActivo: false });
    expect(camposDeVinculo({ activoId: "a2", sinActivo: true })).toEqual({ activoId: "a2", sinActivo: undefined });
  });
  it("deshacer vuelve a como estaba: sin vínculo y sin marca", () => {
    expect(camposDeVinculo(respuestaActivo.deshacer())).toEqual({ activoId: undefined, sinActivo: undefined });
  });
  it("quien no responde guarda lo mismo que antes: ni vínculo ni marca", () => {
    expect(camposDeVinculo({ activoId: "", sinActivo: false })).toEqual({ activoId: undefined, sinActivo: undefined });
    expect(camposDeVinculo({})).toEqual({ activoId: undefined, sinActivo: undefined });
  });
});

describe("opcionesActivo: sin String(idx)", () => {
  it("los activos con id conservan su id tal cual", () => {
    expect(opcionesActivo(andrea).map((o) => o.value)).toEqual(["a1", "a2", "a3", "a4"]);
  });
  it("un activo sin id no se puede elegir (antes se guardaba con su posición en la lista, que cambia)", () => {
    const o = opcionesActivo([{ n: "Sin id", tp: "Real Estate" }, { id: "z", n: "Con id" }]);
    expect(o[0]).toMatchObject({ value: "", disabled: true });
    expect(o[0].label).toMatch(/Patrimonio/);
    expect(o[1]).toMatchObject({ value: "z", disabled: false });
    expect(activoConId({ n: "Sin id" })).toBe(false);
  });
  it("un vínculo ya guardado que no coincide con ningún activo se conserva como opción (no se reescribe)", () => {
    const o = opcionesActivo([{ id: "z", n: "Con id" }], "1");
    expect(o.find((x) => x.value === "1")).toMatchObject({ disabled: false });
    expect(opcionesActivo([{ id: "z", n: "Con id" }], "z").length).toBe(1);
  });
});

describe("categoría sugerida para el concepto (ya no se ve «Aporte tributario» como si estuviera elegida)", () => {
  it("predial → Impuesto; administración → Vivienda; mantenimiento; seguro", () => {
    expect(categoriaSugeridaGasto("Predial apto")).toBe("Impuesto");
    expect(categoriaSugeridaGasto("Administración")).toBe("Vivienda");
    expect(categoriaSugeridaGasto("Mantenimiento")).toBe("Mantenimiento");
    expect(categoriaSugeridaGasto("Seguro del apto")).toBe("Seguros");
  });
  it("nunca sugiere Aporte tributario, y lo que no suena a inmueble no sugiere nada", () => {
    for (const c of ["Predial", "Administración", "Mantenimiento", "Seguro", "Pensión voluntaria", "Mercado", "", null]) {
      expect(categoriaSugeridaGasto(c)).not.toBe("Aporte tributario");
    }
    expect(categoriaSugeridaGasto("Mercado")).toBe(null);
    expect(categoriaSugeridaGasto("")).toBe(null);
  });
});

describe("nombre del activo de una deuda para los exportes", () => {
  const inv = [{ id: "a2", n: "Apto arrendado Chicó" }, { id: "a3", nombre: "Carro Mazda" }];
  it("lee la (el campo real), y link o invId de datos viejos", () => {
    expect(nombreActivoVinculado({ la: "a2" }, inv)).toBe("Apto arrendado Chicó");
    expect(nombreActivoVinculado({ link: "a3" }, inv)).toBe("Carro Mazda");
    expect(nombreActivoVinculado({ invId: "a2" }, inv)).toBe("Apto arrendado Chicó");
  });
  it("la manda sobre link; sin vínculo o con un activo que ya no existe, vacío", () => {
    expect(nombreActivoVinculado({ la: "a3", link: "a2" }, inv)).toBe("Carro Mazda");
    expect(nombreActivoVinculado({}, inv)).toBe("");
    expect(nombreActivoVinculado({ la: "zzz" }, inv)).toBe("");
  });
});
