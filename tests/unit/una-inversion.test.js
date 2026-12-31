// 31-dic-2026 (Santiago, con captura de dos renglones con el mismo nombre, uno nuevo de 2027 y otro de 2028: «me salen ya dos
// inversiones… que deberían ser una misma; el sistema, cuando crea una inversión, debería mostrarla en la opción de inversiones
// ya existentes»). En un escenario, una inversión es un solo renglón (src/lib/unaInversion.js).
// Los nombres y las cifras de estas pruebas son inventados.
import { describe, it, expect } from "vitest";
import { claveNombre, esSimple, sumarAporte, nuevasQueEmpiezanDespues, ponerEnNueva, mismaInversion, nuevasRepetidas, unirNuevas, dejarDistintas, estaCompleta } from "../../src/lib/unaInversion.js";
import { proyectarFuturo10 } from "../../src/lib/futuro10.js";

const BASE = { escenario: "base", decisiones: {}, norte: "equilibrio", mezcla: null, nuevas: [], reinversiones: [], futuros: { ingresos: [], activos: [], gastos: [] }, sinAutomaticos: true };
const fondo = (nombre, monto, anio, extra = {}) => ({ preset: "custom", nombre, monto, anio, rendimientoNomPct: 14, pctRecibe: 100, fuente: "venta", ...extra });
// Una cuenta con plata de sobra para invertir: dos ventas grandes y un salario.
const user = {
  trm: 4200,
  inv: [{ id: "a", n: "Apartamento", tp: "Real Estate", va: 3000e6 }, { id: "b", n: "Bodega", tp: "Real Estate", va: 6000e6 }, { id: "c", n: "Cuenta", tp: "Cash", va: 500e6 }],
  ingresos: [{ id: "s", nombre: "Salario", categoria: "Salario", mensual: 40e6, frecuencia: "mensual" }],
  gastos: { Hogar: [{ id: "g", c: "Mercado", m: 15e6, frecuencia: "mensual" }] }, deudas: [],
};
const ventas = { a: { accion: "termina", desde: 2 }, b: { accion: "termina", desde: 3 } };
const resumen = (cfg) => { const r = proyectarFuturo10(user, cfg); return { patrimonio: r.filas.map((f) => Math.round(f.patrimonio)), ingresos: r.filas.map((f) => Math.round(f.ingresos)), gastos: r.filas.map((f) => Math.round(f.gastos)), sobra: r.filas.map((f) => Math.round(f.cf)), liquidez: r.filas.map((f) => Math.round(f.liquidez || 0)), falta: r.filas.map((f) => Math.round(f.faltaSinCubrir || 0)) }; };

describe("el nombre para comparar", () => {
  it("no distingue mayúsculas, tildes ni espacios de más", () => {
    expect(claveNombre("  Fondo  Alfa ")).toBe(claveNombre("FONDO ALFA"));
    expect(claveNombre("Crédito")).toBe(claveNombre("credito"));
    expect(claveNombre("Fondo Alfa")).not.toBe(claveNombre("Fondo Beta"));
    expect(claveNombre(null)).toBe("");
  });
});

describe("a qué inversiones nuevas se les puede sumar plata", () => {
  it("a las que creaste en el escenario; no a las eliminadas, ni a la reserva que se llena cada mes, ni a un negocio de propiedad raíz", () => {
    expect(esSimple(fondo("Fondo Alfa", 100e6, 2))).toBe(true);
    expect(esSimple({ preset: "_fuera", _apagada: fondo("Fondo Alfa", 100e6, 2) })).toBe(false);
    expect(esSimple(fondo("Reserva disponible", 0, 2, { alMes: true }))).toBe(false);
    expect(esSimple({ preset: "fincaRaiz", nombre: "Lote", pr: { tipo: "simple" }, anio: 2 })).toBe(false);
    expect(esSimple(null)).toBe(false);
    expect(esSimple(fondo("Fondo Alfa", 0, 2))).toBe(false); // sin plata no existe para el cálculo
    expect(esSimple(fondo("Fondo Alfa", "", 2))).toBe(false);
    // Una propiedad sencilla (sin negocio de lote o planos) sí es una inversión como las demás.
    expect(esSimple({ preset: "fincaRaiz", nombre: "Apartamento", monto: 500e6, anio: 2 })).toBe(true);
  });
  it("un aporte nuevo a la misma inversión en el mismo año se suma al que ya había (el motor cuenta uno por año)", () => {
    const antes = [{ activoId: "x1", monto: 100e6, anio: 3, fuente: "venta", rentaMensual: 2e6 }];
    expect(sumarAporte(antes, "x1", 3, 50e6)).toEqual([{ activoId: "x1", monto: 150e6, anio: 3, fuente: "venta", rentaMensual: 2e6 }]);
    expect(sumarAporte(antes, "x1", 4, 50e6)).toEqual([...antes, { activoId: "x1", monto: 50e6, anio: 4, fuente: "venta" }]);
    expect(sumarAporte(antes, "x2", 3, 50e6)).toHaveLength(2);
    expect(sumarAporte(antes, "x1", 3, 0)).toBe(antes);
    expect(antes[0].monto).toBe(100e6); // no toca lo que recibe
  });
  it("las que empiezan después del año en que estás también se ofrecen (antes no salían)", () => {
    const nuevas = [fondo("Fondo Alfa", 5000e6, 3), fondo("Fondo Beta", 100e6, 1), { preset: "_fuera", _apagada: fondo("Vieja", 1, 4) }, fondo("Fondo Gama", 50e6, 5)];
    expect(nuevasQueEmpiezanDespues(nuevas, 2)).toEqual([{ k: 0, id: "nueva_0", nombre: "Fondo Alfa", anio: 3 }, { k: 3, id: "nueva_3", nombre: "Fondo Gama", anio: 5 }]);
    expect(nuevasQueEmpiezanDespues(nuevas, 5)).toEqual([]);
  });
});

describe("ponerle plata a una inversión que creaste, en cualquier año", () => {
  const cfg = { ...BASE, decisiones: ventas, nuevas: [fondo("Fondo Alfa", 5000e6, 3)] };
  it("un año ANTES de su inicio: pasa a empezar ese año, y lo que tenía queda como plata que le inviertes en su año de antes", () => {
    const { parche, caso, antes } = ponerEnNueva(cfg, 0, 2, 1600e6);
    expect(caso).toBe("adelanta");
    expect(antes).toBe(3);
    expect(parche.nuevas[0]).toMatchObject({ nombre: "Fondo Alfa", anio: 2, monto: 1600e6, rendimientoNomPct: 14, pctRecibe: 100 });
    expect(parche.reinversiones).toEqual([{ activoId: "nueva_0", monto: 5000e6, anio: 3, fuente: "venta" }]);
  });
  it("queda igual que haber creado dos con el mismo nombre, pero en un solo renglón", () => {
    const dos = { ...cfg, nuevas: [fondo("Fondo Alfa", 5000e6, 3), fondo("Fondo Alfa", 1600e6, 2)] };
    const una = { ...cfg, ...ponerEnNueva(cfg, 0, 2, 1600e6).parche };
    expect(resumen(una)).toEqual(resumen(dos));
    const r = proyectarFuturo10(user, una);
    // Un solo renglón con ese nombre, y paga más desde el año en que le inviertes más.
    const filas = r.filas[3].porActivo.filter((a) => a.nombre === "Fondo Alfa");
    expect(filas).toHaveLength(1);
    expect(r.filas[2].porActivo.find((a) => a.nombre === "Fondo Alfa").renta).toBeGreaterThan(0);
    expect(filas[0].renta).toBeGreaterThan(r.filas[2].porActivo.find((a) => a.nombre === "Fondo Alfa").renta * 3);
  });
  it("al año en curso (año 1) no se adelanta: hoy la plata sale de lo vendido o de tus cuentas, y si no alcanza se perdería la inversión", () => {
    expect(ponerEnNueva(cfg, 0, 1, 200e6)).toBeNull();
    // Una que ya arranca hoy sí recibe más plata hoy.
    const deHoy = { ...BASE, nuevas: [fondo("Fondo Alfa", 100e6, 1, { fuente: "liquidez" })] };
    expect(ponerEnNueva(deHoy, 0, 1, 50e6)).toMatchObject({ caso: "mismoAnio", parche: { nuevas: [{ monto: 150e6, anio: 1, fuente: "liquidez" }] } });
  });
  it("lo que ya le invertías en su año de inicio o antes no contaba: al adelantarla no empieza a contar", () => {
    const con = { ...cfg, reinversiones: [{ activoId: "nueva_0", monto: 100e6, anio: 3, fuente: "venta" }, { activoId: "nueva_0", monto: 40e6, anio: 2, fuente: "venta" }, { activoId: "nueva_0", monto: 60e6, anio: 5, fuente: "venta" }] };
    const { parche } = ponerEnNueva(con, 0, 2, 1600e6);
    expect(parche.reinversiones).toEqual([{ activoId: "nueva_0", monto: 60e6, anio: 5, fuente: "venta" }, { activoId: "nueva_0", monto: 5000e6, anio: 3, fuente: "venta" }]);
    const dos = { ...con, nuevas: [fondo("Fondo Alfa", 5000e6, 3), fondo("Fondo Alfa", 1600e6, 2)], reinversiones: [{ activoId: "nueva_0", monto: 60e6, anio: 5, fuente: "venta" }] };
    expect(resumen({ ...con, ...parche }).patrimonio).toEqual(resumen(dos).patrimonio);
  });
  it("en su mismo año de inicio: arranca con más plata", () => {
    const { parche, caso } = ponerEnNueva(cfg, 0, 3, 400e6);
    expect(caso).toBe("mismoAnio");
    expect(parche.nuevas[0].monto).toBe(5400e6);
    expect(parche.reinversiones).toBeUndefined();
  });
  it("después de su inicio: es plata que le inviertes ese año; dos veces en el mismo año se suman (el motor cuenta una por año)", () => {
    const uno = ponerEnNueva(cfg, 0, 5, 300e6);
    expect(uno.caso).toBe("aporte");
    expect(uno.parche.reinversiones).toEqual([{ activoId: "nueva_0", monto: 300e6, anio: 5, fuente: "venta" }]);
    const dos = ponerEnNueva({ ...cfg, ...uno.parche }, 0, 5, 200e6);
    expect(dos.parche.reinversiones).toEqual([{ activoId: "nueva_0", monto: 500e6, anio: 5, fuente: "venta" }]);
  });
  it("no hace nada con una eliminada, sin monto o con una que no existe", () => {
    expect(ponerEnNueva({ ...cfg, nuevas: [{ preset: "_fuera", _apagada: cfg.nuevas[0] }] }, 0, 2, 100e6)).toBeNull();
    expect(ponerEnNueva(cfg, 0, 2, 0)).toBeNull();
    expect(ponerEnNueva(cfg, 7, 2, 100e6)).toBeNull();
  });
  it("no toca la configuración que recibe", () => {
    const copia = JSON.parse(JSON.stringify(cfg));
    ponerEnNueva(cfg, 0, 2, 1600e6);
    expect(cfg).toEqual(copia);
  });
});

describe("al crear una inversión con un nombre que ya existe, es la misma", () => {
  const candidatas = [{ id: "nueva_0", nombre: "Fondo Alfa", k: 0 }, { id: "x1", nombre: "Acciones exterior" }];
  it("la encuentra aunque se escriba distinto", () => {
    expect(mismaInversion("fondo alfa", candidatas)).toBe(candidatas[0]);
    expect(mismaInversion(" ACCIONES  EXTERIOR ", candidatas)).toBe(candidatas[1]);
  });
  it("sin nombre, o con otro nombre, no hay ninguna", () => {
    expect(mismaInversion("", candidatas)).toBeNull();
    expect(mismaInversion("Fondo Alfa 2", candidatas)).toBeNull();
    expect(mismaInversion("Fondo Alfa", [])).toBeNull();
  });
});

describe("las que ya quedaron repetidas se unen en una sola", () => {
  // El caso: una de 2028 (año 3) con plata y otra con el mismo nombre creada después para 2027 (año 2).
  const cfg = { ...BASE, decisiones: ventas, nuevas: [fondo("Fondo Alfa", 5000e6, 3), fondo("Fondo Beta", 5000e6, 3), fondo("FONDO ALFA", 1600e6, 2)], reinversiones: [{ activoId: "nueva_1", monto: 1200e6, anio: 6, fuente: "venta" }] };
  it("se detectan por el nombre, con la que empieza primero adelante", () => {
    expect(nuevasRepetidas(cfg)).toEqual([{ nombre: "FONDO ALFA", todas: [2, 0], aniosTodas: [2, 3], ks: [2, 0], anios: [2, 3], noSeUnen: [], rindenDistinto: false }]);
    expect(nuevasRepetidas({ ...cfg, nuevas: cfg.nuevas.slice(0, 2) })).toEqual([]);
  });
  it("unirlas deja una sola (la de 2027) y lo de 2028 queda como plata que le inviertes ese año", () => {
    const u = unirNuevas(cfg, [2, 0]);
    expect(u.queda).toBe(2);
    expect(u.parche.nuevas[2]).toMatchObject({ nombre: "FONDO ALFA", anio: 2, monto: 1600e6 });
    expect(u.parche.nuevas[0]).toEqual({ preset: "_fuera", _apagada: cfg.nuevas[0] });
    expect(u.parche.nuevas[1]).toBe(cfg.nuevas[1]); // la otra inversión no se toca
    expect(u.parche.reinversiones).toEqual([{ activoId: "nueva_1", monto: 1200e6, anio: 6, fuente: "venta" }, { activoId: "nueva_2", monto: 5000e6, anio: 3, fuente: "venta" }]);
  });
  it("las cuentas no cambian: mismo patrimonio, mismos ingresos y misma plata disponible, año por año", () => {
    const unida = { ...cfg, ...unirNuevas(cfg, [2, 0]).parche };
    expect(resumen(unida)).toEqual(resumen(cfg));
    expect(nuevasRepetidas(unida)).toEqual([]);
    const r = proyectarFuturo10(user, unida);
    expect(r.filas[4].porActivo.filter((a) => claveNombre(a.nombre) === "fondo alfa")).toHaveLength(1);
  });
  it("lo que ya le invertías o le mandabas cada mes a la que desaparece pasa a la que queda, y la fila del mes conserva su puesto", () => {
    const con = { ...cfg, reinversiones: [...cfg.reinversiones, { activoId: "nueva_0", monto: 300e6, anio: 5, fuente: "venta" }, { activoId: "nueva_2", monto: 100e6, anio: 5, fuente: "venta" }],
      // Las filas piden más de lo que sobra al mes, así que el orden importa: la primera se lleva lo suyo y la segunda, lo que quede.
      mesReparto: { 4: [{ tipo: "inversion", id: "nueva_0", mensual: 200e6, nombre: "" }, { tipo: "gasto", mensual: 200e6, nombre: "Viaje" }], 5: [{ tipo: "gasto", mensual: 200e6, nombre: "Viaje" }, { tipo: "inversion", id: "nueva_0", mensual: 200e6, nombre: "" }] } };
    const u = unirNuevas(con, [0, 2]);
    expect(u.parche.reinversiones.filter((q) => q.activoId === "nueva_0")).toEqual([]);
    expect(u.parche.reinversiones.find((q) => q.activoId === "nueva_2" && q.anio === 5).monto).toBe(400e6);
    expect(u.parche.reinversiones.find((q) => q.activoId === "nueva_2" && q.anio === 3).monto).toBe(5000e6);
    // La fila sigue donde estaba (el orden es la prioridad del reparto): solo cambia a cuál inversión va.
    expect(u.parche.mesReparto[4]).toEqual([{ tipo: "inversion", id: "nueva_2", mensual: 200e6, nombre: "" }, { tipo: "gasto", mensual: 200e6, nombre: "Viaje" }]);
    expect(u.parche.mesReparto[5]).toEqual([{ tipo: "gasto", mensual: 200e6, nombre: "Viaje" }, { tipo: "inversion", id: "nueva_2", mensual: 200e6, nombre: "" }]);
    expect(resumen({ ...con, ...u.parche })).toEqual(resumen(con));
    // Y sí medía algo: con las filas en otro orden las cuentas serían otras.
    const alReves = { ...con, mesReparto: { 4: [...con.mesReparto[4]].reverse(), 5: con.mesReparto[5] } };
    expect(resumen(alReves)).not.toEqual(resumen(con));
  });
  it("si en un mismo año las dos tienen su fila en el reparto del mes, no se unen (una cambiaría de puesto)", () => {
    const choque = { ...cfg, mesReparto: { 5: [{ tipo: "inversion", id: "nueva_0", mensual: 1e6, nombre: "" }, { tipo: "gasto", mensual: 1e6, nombre: "Viaje" }, { tipo: "inversion", id: "nueva_2", mensual: 3e6, nombre: "" }] } };
    expect(nuevasRepetidas(choque)[0].ks).toEqual([]);
    expect(unirNuevas(choque, [0, 2])).toBeNull();
  });
  it("lo que estaba guardado para la que desaparece pero el cálculo no contaba, no empieza a contar al unirlas", () => {
    // Un aporte a la de 2028 en su mismo año de inicio (no cuenta) y dos aportes en un mismo año (cuenta el primero).
    const con = { ...cfg, reinversiones: [{ activoId: "nueva_0", monto: 100e6, anio: 3, fuente: "venta" }, { activoId: "nueva_0", monto: 50e6, anio: 6, fuente: "venta" }, { activoId: "nueva_0", monto: 70e6, anio: 6, fuente: "venta" }] };
    const u = unirNuevas(con, [2, 0]);
    expect(u.parche.reinversiones).toEqual([{ activoId: "nueva_2", monto: 5000e6, anio: 3, fuente: "venta" }, { activoId: "nueva_2", monto: 50e6, anio: 6, fuente: "venta" }]);
    expect(resumen({ ...con, ...u.parche })).toEqual(resumen(con));
  });
  it("una que quedó sin plata, o que no está en el cálculo, no entra: unirle otra sería perder la plata de la otra", () => {
    const sinPlata = { ...BASE, decisiones: ventas, nuevas: [fondo("Fondo Alfa", 0, 2), fondo("Fondo Alfa", 600e6, 3), fondo("Fondo Alfa", "", 2)] };
    expect(nuevasRepetidas(sinPlata)).toEqual([]);
    expect(unirNuevas(sinPlata, [0, 1])).toBeNull();
    const dos = { ...BASE, decisiones: ventas, nuevas: [fondo("Fondo Alfa", 100e6, 1), fondo("Fondo Alfa", 600e6, 3)] };
    expect(nuevasRepetidas(dos, { existe: (id) => id !== "nueva_0" })).toEqual([]); // la de hoy no alcanzó a pagarse
    expect(nuevasRepetidas(dos, { existe: () => true })[0].ks).toEqual([0, 1]);
  });
  it("si empiezan el mismo año, la que queda arranca con la plata de las dos", () => {
    const mismo = { ...BASE, decisiones: ventas, nuevas: [fondo("Fondo Alfa", 1000e6, 2), fondo("Fondo Alfa", 600e6, 2)] };
    const u = unirNuevas(mismo, [0, 1]);
    expect(u.parche.nuevas[0].monto).toBe(1600e6);
    expect(u.parche.reinversiones).toEqual([]);
    expect(resumen({ ...mismo, ...u.parche })).toEqual(resumen(mismo));
  });
  it("si rinden distinto se avisa (al unirlas queda la rentabilidad de la primera)", () => {
    const distinto = { ...BASE, nuevas: [fondo("Fondo Alfa", 1000e6, 2), fondo("Fondo Alfa", 600e6, 3, { rendimientoNomPct: 10 })] };
    expect(nuevasRepetidas(distinto)[0].rindenDistinto).toBe(true);
  });
  // Para que unir no cambie ninguna cuenta, las dos tienen que estar «limpias». Si no, se avisa que hay dos con el mismo
  // nombre, pero sin botón (ks vacío): la persona decide.
  const sinUnir = (c, anios = [2, 3]) => expect(nuevasRepetidas(c)).toEqual([{ nombre: "Fondo Alfa", todas: [0, 1], aniosTodas: anios, ks: [], anios: [], noSeUnen: anios, rindenDistinto: false }]);
  const dos = (extraA = {}, extraB = {}, resto = {}) => ({ ...BASE, decisiones: ventas, nuevas: [fondo("Fondo Alfa", 1000e6, 2, extraA), fondo("Fondo Alfa", 600e6, 3, extraB)], ...resto });
  it("no se ofrece el botón si una tiene algo propio: al unirlas, eso le pasaría también a la plata de la otra", () => {
    sinUnir(dos({}, { hasta: 6 })); // la segunda vence en 2031
    sinUnir(dos({ hasta: 8 })); // la primera vence: si le sumo la otra, también se retiraría esa plata
    sinUnir(dos({}, { pagaAnios: { 5: 50 } })); // paga distinto en un año puntual
    sinUnir(dos({}, { rentaMensual: 4e6 })); // cualquier otra cosa escrita en ella que no sea lo común
    sinUnir(dos({}, {}, { retirosActivos: { nueva_1: { 5: 100e6 } } })); // un retiro
    sinUnir(dos({}, {}, { decisiones: { ...ventas, nueva_0: { accion: "termina", desde: 6 } } })); // la primera se vende en 2031
    sinUnir(dos({}, {}, { rentasAnio: { nueva_1: { 5: 3e6 } } })); // un cambio en lo que paga
    sinUnir(dos({}, { moneda: "USD" })); // otra moneda
  });
  it("tampoco si otra inversión o un aporte se pagan con ella", () => {
    const base = dos();
    expect(nuevasRepetidas({ ...base, nuevas: [...base.nuevas, fondo("Fondo Beta", 100e6, 5, { fuente: "nueva_1" })] })[0].ks).toEqual([]);
    expect(nuevasRepetidas({ ...base, reinversiones: [{ activoId: "a", monto: 50e6, anio: 4, fuente: "nueva_0" }] })[0].ks).toEqual([]);
  });
  it("lo que sí se pasa a la otra, y lo que ya está eliminado, no impide unirlas", () => {
    const con = dos({}, {}, { reinversiones: [{ activoId: "nueva_1", monto: 50e6, anio: 5, fuente: "venta" }, { activoId: "nueva_0", monto: 20e6, anio: 4, fuente: "venta" }],
      mesReparto: { 4: [{ tipo: "inversion", id: "nueva_1", mensual: 1e6, nombre: "" }] }, aportesApagados: [{ activoId: "nueva_1", monto: 1, anio: 6 }] });
    con.nuevas = [...con.nuevas, { preset: "_fuera", _apagada: fondo("Vieja", 1, 4, { fuente: "nueva_1" }) }];
    expect(nuevasRepetidas(con)[0].ks).toEqual([0, 1]);
    expect(nuevasRepetidas(dos({ distinta: false, hasta: "", retiraParte: false, pagaAnios: {} }))[0].ks).toEqual([0, 1]); // campos vacíos no son «algo propio»
  });
  it("la que queda sí puede ser la que recibe lo que te sobra cada año (le sigue llegando igual); la otra, no", () => {
    const aLaPrimera = dos({}, {}, { sobraDestinos: [{ id: "nueva_0", pct: 50 }] });
    expect(resumen(aLaPrimera)).not.toEqual(resumen(dos())); // la regla de lo que sobra sí está andando en esta cuenta
    expect(nuevasRepetidas(aLaPrimera)[0].ks).toEqual([0, 1]);
    expect(resumen({ ...aLaPrimera, ...unirNuevas(aLaPrimera, [0, 1]).parche })).toEqual(resumen(aLaPrimera));
    sinUnir(dos({}, {}, { sobraDestinos: [{ id: "nueva_1", pct: 50 }] }));
  });
  it("con tres del mismo nombre se unen las que se pueden y la otra se queda aparte", () => {
    const tres = { ...BASE, decisiones: { ...ventas, nueva_0: { accion: "termina", desde: 6 } }, nuevas: [fondo("Fondo Alfa", 1000e6, 2), fondo("Fondo Alfa", 600e6, 3), fondo("Fondo Alfa", 200e6, 4)] };
    expect(nuevasRepetidas(tres)).toEqual([{ nombre: "Fondo Alfa", todas: [0, 1, 2], aniosTodas: [2, 3, 4], ks: [1, 2], anios: [3, 4], noSeUnen: [2], rindenDistinto: false }]);
    const unida = { ...tres, ...unirNuevas(tres, [1, 2]).parche };
    expect(resumen(unida)).toEqual(resumen(tres));
  });
  it("dos que arrancan hoy solo se unen si salen de la misma plata (lo vendido, tus cuentas o plata nueva)", () => {
    const hoy = (fa, fb) => ({ ...BASE, nuevas: [fondo("Fondo Alfa", 100e6, 1, { fuente: fa }), fondo("Fondo Alfa", 50e6, 1, { fuente: fb })] });
    expect(nuevasRepetidas(hoy("liquidez", "nuevo"))[0].ks).toEqual([]);
    expect(nuevasRepetidas(hoy("liquidez", "liquidez"))[0].ks).toEqual([0, 1]);
    expect(resumen({ ...hoy("liquidez", "liquidez"), ...unirNuevas(hoy("liquidez", "liquidez"), [0, 1]).parche })).toEqual(resumen(hoy("liquidez", "liquidez")));
    // Una de hoy y otra de un año siguiente: la de después siempre sale del capital de su año, así que se unen.
    const mixto = { ...BASE, decisiones: ventas, nuevas: [fondo("Fondo Alfa", 100e6, 1, { fuente: "liquidez" }), fondo("Fondo Alfa", 600e6, 3, { fuente: "nuevo" })] };
    expect(nuevasRepetidas(mixto)[0].ks).toEqual([0, 1]);
    expect(resumen({ ...mixto, ...unirNuevas(mixto, [0, 1]).parche })).toEqual(resumen(mixto));
  });
  it("con menos de dos que se puedan unir, no hace nada", () => {
    expect(unirNuevas(cfg, [0])).toBeNull();
    expect(unirNuevas(cfg, [0, 9])).toBeNull();
  });
});

describe("las del año en curso solo se unen si alcanzaron a pagarse completas", () => {
  // Hoy la plata se reparte en el orden de las inversiones. Con $250.000.000 en la cuenta y tres de $100.000.000 (dos con el mismo
  // nombre y otra en medio), la tercera solo alcanza $50.000.000. Unir las dos iguales le quitaría la plata a la de en medio.
  const pobre = { trm: 4200, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 250e6 }], ingresos: [], gas: {}, deu: [] };
  const hoy = (nombre, rend) => fondo(nombre, 100e6, 1, { fuente: "liquidez", rendimientoNomPct: rend });
  const cfg = { ...BASE, nuevas: [hoy("Fondo Alfa", 14), hoy("Fondo Beta", 5), hoy("Fondo Alfa", 14)] };
  const r = proyectarFuturo10(pobre, cfg), existe = (id) => estaCompleta(r.nuevasDetalle, cfg.nuevas, id);
  it("la que quedó a medias no cuenta como repetida, así que no se ofrece unirlas", () => {
    expect(r.nuevasDetalle.map((d) => Math.round(d.monto / 1e6))).toEqual([100, 100, 50]);
    expect([existe("nueva_0"), existe("nueva_1"), existe("nueva_2"), existe("nueva_9")]).toEqual([true, true, false, false]);
    expect(nuevasRepetidas(cfg, { existe })).toEqual([]);
    // Y sí importaba: sin ese cuidado, unirlas cambia lo que entra el primer año.
    expect(nuevasRepetidas(cfg)[0].ks).toEqual([0, 2]);
    const unida = { ...cfg, ...unirNuevas(cfg, [0, 2]).parche };
    expect(Math.round(proyectarFuturo10(pobre, unida).filas[1].ingresos)).not.toBe(Math.round(r.filas[1].ingresos));
  });
  it("con plata para las tres, sí se unen y nada cambia", () => {
    const rico = { ...pobre, inv: [{ id: "c", n: "Cuenta", tp: "Cash", va: 900e6 }] };
    const r2 = proyectarFuturo10(rico, cfg), ex2 = (id) => estaCompleta(r2.nuevasDetalle, cfg.nuevas, id);
    expect(nuevasRepetidas(cfg, { existe: ex2 })[0].ks).toEqual([0, 2]);
    const unida = { ...cfg, ...unirNuevas(cfg, [0, 2]).parche }, r3 = proyectarFuturo10(rico, unida);
    expect(r3.filas.map((f) => Math.round(f.patrimonio))).toEqual(r2.filas.map((f) => Math.round(f.patrimonio)));
    expect(r3.filas.map((f) => Math.round(f.ingresos))).toEqual(r2.filas.map((f) => Math.round(f.ingresos)));
  });
  it("una de un año siguiente siempre cuenta: sale del capital de su año", () => {
    const c2 = { ...BASE, decisiones: ventas, nuevas: [fondo("Fondo Alfa", 100e6, 3)] }, rr = proyectarFuturo10(user, c2);
    expect(estaCompleta(rr.nuevasDetalle, c2.nuevas, "nueva_0")).toBe(true);
  });
});

describe("si de verdad son dos inversiones aparte que se llaman igual", () => {
  const cfg = { ...BASE, decisiones: ventas, nuevas: [fondo("Fondo Alfa", 5000e6, 3), fondo("Fondo Beta", 5000e6, 3), fondo("FONDO ALFA", 1600e6, 2)] };
  it("se dice una vez («Son inversiones distintas»): no se vuelve a ofrecer unirlas y las cuentas no cambian", () => {
    const g = nuevasRepetidas(cfg)[0];
    const parche = dejarDistintas(cfg, g.ks.slice(1));
    expect(parche.nuevas[0]).toEqual({ ...cfg.nuevas[0], distinta: true }); // la de 2028 queda marcada
    expect(parche.nuevas[2]).toBe(cfg.nuevas[2]); // la que empieza primero no se toca
    expect(parche.nuevas[1]).toBe(cfg.nuevas[1]); // la otra inversión tampoco
    const marcada = { ...cfg, ...parche };
    expect(nuevasRepetidas(marcada)).toEqual([]);
    expect(resumen(marcada)).toEqual(resumen(cfg));
    expect(cfg.nuevas[0].distinta).toBeUndefined(); // no toca lo que recibe
  });
  it("la que se creó aparte a propósito no cuenta como repetida; dos sin marcar con ese nombre, sí", () => {
    const tres = { ...BASE, nuevas: [fondo("Fondo Alfa", 1000e6, 2), fondo("Fondo Alfa", 600e6, 3, { distinta: true }), fondo("Fondo Alfa", 200e6, 4)] };
    expect(nuevasRepetidas(tres)).toEqual([{ nombre: "Fondo Alfa", todas: [0, 2], aniosTodas: [2, 4], ks: [0, 2], anios: [2, 4], noSeUnen: [], rindenDistinto: false }]);
    expect(nuevasRepetidas({ ...BASE, nuevas: tres.nuevas.slice(0, 2) })).toEqual([]);
  });
  it("no marca una eliminada ni una que no existe", () => {
    const con = { ...BASE, nuevas: [fondo("Fondo Alfa", 1000e6, 2), { preset: "_fuera", _apagada: fondo("Fondo Alfa", 1, 3) }] };
    expect(dejarDistintas(con, [1, 7]).nuevas).toEqual(con.nuevas);
  });
});
