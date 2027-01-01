// 29-dic-2026 (Santiago: «no es muy clara la guardada del escenario año entrante»; el 24-nov, sobre los escenarios a 10 años:
// «debería ser guardar el actual o guardar como copia»; «trabajé un modelo y se me perdió»).
// Las reglas de guardar del Año entrante, una por una (src/lib/escenariosAnio.js).
import { describe, it, expect } from "vitest";
import { sinFecha, hayCambios, nombreLibre, borradorValido, alGuardar, alCopiar, conCambio, ventasSinUsos, cambioViejo, tieneCambio, cuentaCambios } from "../../src/lib/escenariosAnio.js";

const A = { id: "a", nombre: "Mi 2027", año: 2027, cambios: [], actualizado: "2026-12-01T10:00:00.000Z" };
const B = { id: "b", nombre: "Vendo Orlando", año: 2027, cambios: [{ id: "c1", tipo: "termina", ref: "gas:id:x", desdeMes: 3 }], actualizado: "2026-12-02T10:00:00.000Z" };

describe("¿Hay cambios sin guardar?", () => {
  it("sin copia de trabajo no hay nada por guardar", () => {
    expect(hayCambios(null, A)).toBe(false);
    expect(hayCambios(null, null)).toBe(false);
  });
  it("un escenario nuevo (todavía sin guardar) siempre tiene cambios", () => {
    expect(hayCambios({ id: "n", nombre: "Mi 2027", cambios: [] }, null)).toBe(true);
  });
  it("lo mismo que lo guardado no es un cambio, aunque la fecha sea otra", () => {
    expect(hayCambios({ ...A, actualizado: "2026-12-29T00:00:00.000Z" }, A)).toBe(false);
    expect(sinFecha(A)).toEqual({ id: "a", nombre: "Mi 2027", año: 2027, cambios: [] });
  });
  it("cualquier diferencia de contenido sí lo es: un cambio, una venta, el nombre", () => {
    expect(hayCambios({ ...A, cambios: [{ id: "x", tipo: "termina", ref: "k" }] }, A)).toBe(true);
    expect(hayCambios({ ...A, ventas: { cac: { vende: true, mes: 3 } } }, A)).toBe(true);
    expect(hayCambios({ ...A, nombre: "Otro" }, A)).toBe(true);
  });
});

describe("«Guardar»", () => {
  it("actualiza el escenario abierto en su sitio y deja los demás como estaban", () => {
    const enTrabajo = { ...A, cambios: [{ id: "x", tipo: "termina", ref: "k" }] };
    const r = alGuardar([A, B], enTrabajo, A, { ahora: "2026-12-29T15:00:00.000Z" });
    expect(r.id).toBe("a");
    expect(r.lista.map((e) => e.id)).toEqual(["a", "b"]);
    expect(r.lista[0]).toEqual({ ...enTrabajo, actualizado: "2026-12-29T15:00:00.000Z" });
    expect(r.lista[1]).toBe(B);
  });
  it("un escenario nuevo se agrega con el nombre que escribiste", () => {
    const nuevo = { id: "n", nombre: "Mi 2027", año: 2027, cambios: [] };
    const r = alGuardar([A], nuevo, null, { nombre: "  Vendo Cacadas  ", ahora: "2026-12-29T15:00:00.000Z" });
    expect(r.id).toBe("n");
    expect(r.lista).toHaveLength(2);
    expect(r.lista[1]).toMatchObject({ id: "n", nombre: "Vendo Cacadas", actualizado: "2026-12-29T15:00:00.000Z" });
  });
  it("sin nombre toma el del escenario; si ya existe, le pone número para no confundirlos", () => {
    const nuevo = { id: "n", nombre: "Mi 2027", año: 2027, cambios: [] };
    expect(alGuardar([A], nuevo, null, {}).lista[1].nombre).toBe("Mi 2027 (2)");
    expect(alGuardar([], { id: "n", cambios: [] }, null, { porDefecto: "Mi 2027" }).lista[0].nombre).toBe("Mi 2027");
  });
  it("nombreLibre: el primero libre", () => {
    expect(nombreLibre("Mi 2027", [])).toBe("Mi 2027");
    expect(nombreLibre("Mi 2027", [{ nombre: "Mi 2027" }, { nombre: "Mi 2027 (2)" }])).toBe("Mi 2027 (3)");
  });
});

describe("«Guardar como copia»", () => {
  it("crea otro escenario con lo que se ve y el original queda como estaba guardado", () => {
    const enTrabajo = { ...B, ventas: { cac: { vende: true, mes: 3 } } };
    const r = alCopiar([A, B], enTrabajo, { id: "z", nombre: "Vendo Orlando (copia)", ahora: "2026-12-29T15:00:00.000Z" });
    expect(r.id).toBe("z");
    expect(r.lista).toHaveLength(3);
    expect(r.lista[1]).toBe(B);
    expect(r.lista[2]).toMatchObject({ id: "z", nombre: "Vendo Orlando (copia)", ventas: { cac: { vende: true, mes: 3 } }, creado: "2026-12-29T15:00:00.000Z", actualizado: "2026-12-29T15:00:00.000Z" });
  });
  it("la copia es independiente: tocarla no toca el original", () => {
    const r = alCopiar([B], B, { id: "z", nombre: "Copia" });
    r.lista[1].cambios[0].desdeMes = 9;
    expect(B.cambios[0].desdeMes).toBe(3);
  });
  it("dos copias seguidas no quedan con el mismo nombre", () => {
    const r1 = alCopiar([B], B, { id: "z1", nombre: "Vendo Orlando (copia)" });
    const r2 = alCopiar(r1.lista, B, { id: "z2", nombre: "Vendo Orlando (copia)" });
    expect(r2.lista.map((e) => e.nombre)).toEqual(["Vendo Orlando", "Vendo Orlando (copia)", "Vendo Orlando (copia) (2)"]);
  });
});

describe("La copia de trabajo que se guarda con la cuenta", () => {
  it("vale si es de un escenario que todavía existe, o de uno nuevo", () => {
    expect(borradorValido({ de: "a", esc: { ...A, nombre: "X" } }, [A, B])).toEqual({ de: "a", esc: { ...A, nombre: "X" } });
    expect(borradorValido({ de: null, esc: { id: "n", cambios: [] } }, [A])).toEqual({ de: null, esc: { id: "n", cambios: [] } });
    expect(borradorValido({ esc: { id: "n" } }, [])).toEqual({ de: null, esc: { id: "n" } });
  });
  it("se descarta si su escenario ya se borró o si viene dañada", () => {
    expect(borradorValido({ de: "borrado", esc: { id: "borrado" } }, [A, B])).toBeNull();
    expect(borradorValido(null, [A])).toBeNull();
    expect(borradorValido("texto", [A])).toBeNull();
    expect(borradorValido({ de: "a" }, [A])).toBeNull();
    expect(borradorValido({ de: "a", esc: "x" }, [A])).toBeNull();
  });
});

describe("Un renglón tiene un solo cambio", () => {
  const cambios = [
    { id: "1", tipo: "cambia", ref: "ing:id:s", monto: 5 },
    { id: "2", tipo: "termina", ref: "gas:id:g", desdeMes: 4 },
    { id: "3", tipo: "continua", ref: "ing:id:s" },
    { id: "4", tipo: "nuevo", kind: "gas", nombre: "Universidad", monto: 1 },
  ];
  it("el cambio nuevo reemplaza al anterior del mismo renglón", () => {
    const r = conCambio(cambios, "ing:id:s", { tipo: "termina", ref: "ing:id:s", desdeMes: 7 }, "9");
    expect(r.filter((c) => c.ref === "ing:id:s" && c.tipo !== "continua")).toEqual([{ id: "9", tipo: "termina", ref: "ing:id:s", desdeMes: 7 }]);
  });
  it("no toca los cambios de otros renglones, ni «sigue en el año», ni lo nuevo", () => {
    const r = conCambio(cambios, "ing:id:s", { tipo: "termina", ref: "ing:id:s", desdeMes: 7 }, "9");
    expect(r.map((c) => c.id)).toEqual(["2", "3", "4", "9"]);
  });
  it("«sigue igual» (null) quita el cambio", () => {
    expect(conCambio(cambios, "gas:id:g", null).map((c) => c.id)).toEqual(["1", "3", "4"]);
  });
});

describe("Las decisiones con el capital quedan juntas", () => {
  it("al guardarlas en el escenario se quitan las que venían dentro de cada venta, sin perder la venta", () => {
    expect(ventasSinUsos({ cac: { vende: true, mes: 3, precio: 9, usos: [{ id: "u" }] }, pm: { noVende: true }, x: null }))
      .toEqual({ cac: { vende: true, mes: 3, precio: 9 }, pm: { noVende: true }, x: {} });
    expect(ventasSinUsos()).toEqual({});
  });
});

describe("¿El cambio guardado ya no coincide con tus datos?", () => {
  const f = (cambio, montoTipico = 12e6) => ({ key: "k", montoTipico, cambio });
  it("avisa si el dato de hoy es distinto del que había cuando guardaste el cambio", () => {
    expect(cambioViejo(f({ tipo: "cambia", monto: 30e6, base: 9e6 }))).toBe(true);
  });
  it("no avisa si tus datos siguen igual", () => {
    expect(cambioViejo(f({ tipo: "cambia", monto: 30e6, base: 12e6 }))).toBe(false);
  });
  it("Codex #264: una base de 0 también cuenta si después llenaste el dato", () => {
    expect(cambioViejo(f({ tipo: "cambia", monto: 30e6, base: 0 }))).toBe(true);
  });
  it("un cambio viejo sin base, otro tipo de cambio o un renglón sin cambio no avisan", () => {
    expect(cambioViejo(f({ tipo: "cambia", monto: 30e6 }))).toBe(false);
    expect(cambioViejo(f({ tipo: "cambia", monto: 30e6, base: "" }))).toBe(false);
    expect(cambioViejo(f({ tipo: "termina", desdeMes: 3, base: 9e6 }))).toBe(false);
    expect(cambioViejo(f(null))).toBe(false);
    expect(cambioViejo(null)).toBe(false);
  });
});

describe("Cuántas cosas cambian: una sola cuenta para los pasos, el filtro y los grupos", () => {
  const C = (tipo) => ({ id: "c", tipo });
  const filas = [
    { key: "ing:id:renta", cambio: C("cambia") },                 // de un activo, cambia
    { key: "deu:id:hipo", vendido: "Se paga con la venta" },      // de un activo que se vende: no es un cambio tuyo
    { key: "ing:id:sal", cambio: C("termina") },                  // propio, cambia
    { key: "gas:id:mer", cambio: C("continua") },                 // propio, «sigue igual»: no cuenta
    { key: "deu:id:tc", vendido: "La pagas con tu capital" },     // propio, lo pagas con tu capital: cuenta
    { key: "gas:id:aseo" },                                       // propio, sin cambio
    { key: "nuevo:1", origen: "nuevo" },                          // lo nuevo no es un renglón que cambia
    { key: "venta:1", origen: "venta", cambio: C("cambia") },     // la renta de una inversión nueva tampoco
  ];
  const deActivo = new Set(["ing:id:renta", "deu:id:hipo"]);
  const cambios = [C("cambia"), C("termina"), C("continua"), C("nuevo"), C("nuevo")];

  it("«sigue igual» no es un cambio", () => {
    expect(tieneCambio({ cambio: C("continua") })).toBe(false);
    expect(tieneCambio({ cambio: C("meses") })).toBe(true);
    expect(tieneCambio({})).toBe(false);
    expect(tieneCambio(null)).toBe(false);
  });
  it("lo de un activo se cuenta en el paso 1; lo demás, en el 3; lo nuevo, aparte", () => {
    expect(cuentaCambios(filas, deActivo, cambios)).toEqual({ deActivos: 1, propios: 2, nuevos: 2 });
  });
  it("sin nada no falla", () => {
    expect(cuentaCambios()).toEqual({ deActivos: 0, propios: 0, nuevos: 0 });
  });
});
