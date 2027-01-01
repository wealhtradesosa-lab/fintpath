import { describe, it, expect } from "vitest";
import { ecosistema, lecturas, varaDe, geometriaActivo, VARA_DEFAULT, TOPE_NODOS } from "../../src/lib/ecosistema.js";
import { resolverAlerta } from "../../src/lib/red.js";

// Cifras como las de una sociedad con un inmueble que renta, un fondo, un lote y un gasto que quedó suelto.
const u = {
  trm: 4000,
  owners: [{ id: "own_1", name: "Sosa", type: "natural" }, { id: "L", name: "inversiones lagoon", type: "juridica" }],
  inv: [
    { id: "pm", n: "PROPIEDAD PUERTO MADERO", owner: "L", va: 9_500_000_000, valorizacionPct: "6" },
    { id: "rf", n: "RAPICREDTI FONDEO", owner: "L", va: 3_288_000_000 },
    { id: "lote", n: "lote bodega macarena", owner: "L", va: 410_000_000 },
    { id: "caja", n: "Cuenta de ahorros", owner: "own_1", va: 40_000_000 },
  ],
  ingresos: [
    { id: "i1", nombre: "RENTA LAKE HOUSE", categoria: "Arriendo", owner: "L", activoId: "pm", mensual: 13_000_000 },
    { id: "i2", nombre: "RENTA DOMO", categoria: "Arriendo", owner: "L", activoId: "pm", mensual: 8_500_000 },
    { id: "i3", nombre: "FONDO HOY RAPICREDIT", categoria: "Intereses bancarios", owner: "L", activoId: "rf", mensual: 39_900_000 },
    { id: "i4", nombre: "SALARIO SOSA", categoria: "Salario", owner: "own_1", mensual: 13_300_000 },
  ],
  gas: {
    "Inmueble arrendado": [{ c: "SALARIO MAYORDOMO", m: 1_800_000, owner: "L", activoId: "pm" }, { c: "ADMINISTRACION MACARENA", m: 499_200, owner: "L", activoId: "lote" }],
    Mantenimiento: [{ c: "Predial PROPIEDAD PUERTO MADERO", m: 100_000, owner: "L" }],
    Alimentación: [{ c: "Mercado", m: 2_000_000, owner: "own_1" }],
  },
  deu: [{ id: "d1", n: "Crédito lote", mt: 100_000_000, pg: 1_000_000, la: "lote", owner: "L" }],
};

describe("ecosistema de conexiones", () => {
  const e = ecosistema(u);
  const de = (id) => e.activos.find((a) => a.id === id);

  it("cada activo trae lo que le entra y lo que le sale, en pesos al año", () => {
    expect(de("pm").totalEntra).toBe((13_000_000 + 8_500_000) * 12);
    expect(de("pm").totalSale).toBe(1_800_000 * 12);
    expect(de("pm").deja).toBe(de("pm").totalEntra - de("pm").totalSale);
    expect(de("pm").titular).toBe("inversiones lagoon");
    expect(de("pm").entra.map((x) => x.nombre)).toEqual(["RENTA LAKE HOUSE", "RENTA DOMO"]); // del más grande al más pequeño
  });

  it("la cuota de una deuda sale por el activo que financia", () => {
    const l = de("lote");
    expect(l.sale.map((x) => x.tipo).sort()).toEqual(["deuda", "gasto"]);
    expect(l.totalSale).toBe(499_200 * 12 + 1_000_000 * 12);
    expect(l.debes).toBe(100_000_000);
  });

  it("los totales suman solo lo que pasa por los activos; lo demás se cuenta aparte", () => {
    expect(e.totales.entra).toBe((13_000_000 + 8_500_000 + 39_900_000) * 12);
    expect(e.totales.sale).toBe((1_800_000 + 499_200 + 1_000_000) * 12);
    expect(e.totales.deja).toBe(e.totales.entra - e.totales.sale);
    expect(e.fuera.entra).toBe(13_300_000 * 12); // el salario no es de un activo
    expect(e.fuera.sale).toBe(2_000_000 * 12);   // el mercado tampoco
  });

  it("los activos van agrupados por su dueño, en el orden de los titulares, con el total de cada uno", () => {
    const x = ecosistema({
      ...u,
      inv: [...u.inv, { id: "mia", n: "Apartamento Miami", owner: "na", va: 100_000, moneda: "USD" }, { id: "apto", n: "Apartamento", owner: "own_1", va: 500_000_000 }],
      ingresos: [...u.ingresos, { id: "i7", nombre: "Arriendo Miami", categoria: "Arriendo", owner: "own_1", activoId: "mia", mensual: 5_000_000 }, { id: "i8", nombre: "Arriendo apartamento", categoria: "Arriendo", owner: "own_1", activoId: "apto", mensual: 2_000_000 }],
    });
    expect(x.grupos.map((g) => [g.nombre, g.tipo])).toEqual([["Sosa", "natural"], ["inversiones lagoon", "juridica"], ["Exterior", "exterior"]]);
    const lagoon = x.grupos[1];
    expect(lagoon.activos.map((a) => a.id)).toEqual(["rf", "pm", "lote"]); // dentro de cada dueño, del que más mueve al que menos
    expect(lagoon.entraActivos).toBe((13_000_000 + 8_500_000 + 39_900_000) * 12);
    expect(lagoon.deja).toBe(lagoon.entra - lagoon.sale);
    expect(x.grupos.reduce((t, g) => t + g.entraActivos, 0)).toBe(x.totales.entra); // los grupos suman el total, sin contar nada dos veces
    expect(x.grupos.flatMap((g) => g.activos)).toHaveLength(x.activos.length);
  });

  it("lo que no es de un activo queda en la fila «directo» de su dueño, y el total del dueño lo incluye", () => {
    const x = ecosistema({ ...u, gas: { ...u.gas, "Nómina": [{ c: "SALARIO MARCELA", m: 1_800_000, owner: "L" }], Vivienda: [{ c: "ARRIENDO", m: 13_000_000, owner: "L" }] } });
    const sosa = x.grupos.find((g) => g.nombre === "Sosa"), lagoon = x.grupos.find((g) => g.nombre === "inversiones lagoon");
    // Sosa no tiene activos con algo conectado, pero sí su salario y su mercado: aparece por lo directo.
    expect(sosa.activos).toHaveLength(0);
    expect(sosa.directo.entra.map((n) => n.nombre)).toEqual(["SALARIO SOSA"]);
    expect(sosa.directo.sale.map((n) => n.nombre)).toEqual(["Mercado"]);
    expect(sosa.entra).toBe(13_300_000 * 12);
    expect(sosa.deja).toBe((13_300_000 - 2_000_000) * 12);
    // La sociedad: lo de sus activos más sus gastos propios.
    expect(lagoon.directo.sale.map((n) => n.nombre)).toEqual(["ARRIENDO", "SALARIO MARCELA"]);
    expect(lagoon.directo.totalSale).toBe((13_000_000 + 1_800_000) * 12);
    expect(lagoon.sale).toBe(lagoon.saleActivos + lagoon.directo.totalSale);
    // Nada se cuenta dos veces: activos + directo = todo lo que está encendido y no está suelto.
    expect(x.grupos.reduce((t, g) => t + g.sale, 0)).toBe(x.totales.sale + x.fuera.sale);
    expect(x.fuera.sale).toBe((2_000_000 + 13_000_000 + 1_800_000) * 12);
    // Lo suelto (el predial que parece de Puerto Madero) no está en ningún lado hasta que se conecte o se diga que es libre.
    expect(JSON.stringify(x.grupos)).not.toContain("Predial PROPIEDAD PUERTO MADERO");
  });

  it("un activo sin nada conectado no entra a la red, pero va con su dueño: no queda rezagado en una lista aparte", () => {
    expect(e.activos.map((a) => a.id)).not.toContain("caja");
    expect(e.sinConexion.map((a) => a.id)).toEqual(["caja"]);
    const sosa = e.grupos.find((g) => g.nombre === "Sosa");
    expect(sosa.activos).toHaveLength(0);
    expect(sosa.quietos.map((a) => a.id)).toEqual(["caja"]);
    expect(sosa.valor).toBe(40_000_000);
    // Todo activo está en el grupo de alguien, en la red o quieto.
    expect(e.grupos.flatMap((g) => [...g.activos, ...g.quietos])).toHaveLength(u.inv.length);
    // Un dueño que solo tiene activos quietos también tiene su grupo.
    const x = ecosistema({ owners: [{ id: "own_1", name: "Sosa", type: "natural" }], inv: [{ id: "c", n: "Cuenta", owner: "own_1", va: 5_000_000 }] });
    expect(x.grupos.map((g) => [g.nombre, g.quietos.length, g.valor])).toEqual([["Sosa", 1, 5_000_000]]);
  });

  it("«rinde» lleva las piezas de su cuenta, para poder decir de dónde sale", () => {
    // El lote de Santiago: $8.500.000 al mes de arriendo, $499.200 de administración, 6 % de valorización, vale $410.000.000.
    const x = ecosistema({ owners: [{ id: "L", name: "inversiones lagoon", type: "juridica" }],
      inv: [{ id: "lote", n: "lote bodega macarena con licencia", owner: "L", va: 410_000_000, tp: "Lote", valorizacionPct: 6 }],
      ingresos: [{ id: "i1", nombre: "Arriendo bodega", categoria: "Arriendo", owner: "L", activoId: "lote", mensual: 8_500_000 }],
      gas: { Propiedad: [{ n: "administracion macarena", m: 499_200, owner: "L", activoId: "lote" }] } });
    const lote = x.activos.find((a) => a.id === "lote");
    expect(lote.cuenta).toEqual({ renta: 102_000_000, gastos: 5_990_400, valorizacion: 24_600_000, valor: 410_000_000 });
    expect(lote.pct).toBeCloseTo(((102_000_000 - 5_990_400 + 24_600_000) / 410_000_000) * 100, 9); // 29,4 %
    expect(lote.pct).toBeCloseTo(29.417, 2);
    expect(e.sinConexion[0].cuenta).toBe(null); // sin datos no hay cuenta que mostrar
  });

  it("hoy es hoy: lo que empieza en un año futuro no fluye, no rinde y se muestra aparte con su año", () => {
    // El lote hoy no tiene bodega: la renta de $8.500.000 al mes empieza cuando esté construida.
    const en = new Date().getFullYear() + 2;
    const base = { owners: [{ id: "L", name: "inversiones lagoon", type: "juridica" }, { id: "own_1", name: "Sosa", type: "natural" }],
      inv: [{ id: "lote", n: "lote bodega macarena con licencia", owner: "L", va: 410_000_000, tp: "Lote", valorizacionPct: 6, tasa: 24.9, rentaOrigen: "derivada" }],
      ingresos: [{ id: "i1", nombre: "Renta — lote bodega", categoria: "Arriendo", owner: "L", activoId: "lote", mensual: 8_500_000, desdePatrimonio: true, desdeAnio: en }],
      gas: { Propiedad: [{ n: "administracion macarena", m: 499_200, owner: "L", activoId: "lote" }] },
      deu: [{ id: "d1", n: "Crédito para la obra", mt: 600_000_000, pg: 9_000_000, owner: "L", la: "lote", desdeAnio: en }] };
    const x = ecosistema(base), lote = x.activos.find((a) => a.id === "lote");
    // Hoy: no entra nada, solo sale la administración. La tasa guardada en la ficha (24,9 %) no se toma como rendimiento de hoy.
    expect([lote.totalEntra, lote.totalSale, lote.deja]).toEqual([0, 5_990_400, -5_990_400]);
    expect([lote.reinvierte, lote.valoriza, lote.crece]).toEqual([0, 24_600_000, 24_600_000]);
    expect(lote.cuenta).toEqual({ renta: 0, gastos: 5_990_400, valorizacion: 24_600_000, valor: 410_000_000 });
    expect(lote.pct).toBeCloseTo(((24_600_000 - 5_990_400) / 410_000_000) * 100, 9); // 4,5 %, no 29,4 %
    expect(lote.debes).toBe(0); // el crédito de la obra todavía no se debe
    // Lo proyectado va aparte, con su año y lo que traerá.
    expect(lote.entra.find((n) => n.tipo === "ingreso")).toMatchObject({ anual: 0, desde: en, anualFuturo: 102_000_000 });
    expect(lote.sale.find((n) => n.tipo === "deuda")).toMatchObject({ anual: 0, saldo: 0, desde: en, anualFuturo: 108_000_000, saldoFuturo: 600_000_000 });
    expect(lote.futuro).toEqual([{ desde: en, entra: 102_000_000, sale: 108_000_000 }]);
    // Y no suma en la cuenta de todo.
    expect(x.resumen.total).toMatchObject({ ingresos: 0, nIngresos: 0, cuotas: 0, deudas: 0, nDeudas: 0, gastos: 5_990_400 });
    // Sin año de inicio, la misma renta sí cuenta hoy (es lo que le pasó a Santiago: 29,4 %).
    const y = ecosistema({ ...base, ingresos: [{ ...base.ingresos[0], desdeAnio: undefined }] }).activos.find((a) => a.id === "lote");
    expect(y.totalEntra).toBe(102_000_000);
    expect(y.pct).toBeCloseTo(29.417, 2);
    expect(y.futuro).toMatchObject([{ entra: 0 }]); // sigue pendiente el crédito de la obra
    // Lo directo de un dueño que empieza después también va aparte.
    const z = ecosistema({ ...base, ingresos: [...base.ingresos, { id: "i2", nombre: "Pensión", categoria: "Pensión", owner: "own_1", sinActivo: true, mensual: 4_000_000, desdeAnio: en }] });
    const sosa = z.grupos.find((g) => g.nombre === "Sosa");
    expect(sosa.directo.entra[0]).toMatchObject({ nombre: "Pensión", anual: 0, desde: en, anualFuturo: 48_000_000 });
    expect(sosa.entra).toBe(0);
  });

  it("cuánto suma todo: lo que se tiene hoy y lo que se mueve al año, sin contar nada dos veces", () => {
    const t = e.resumen.total, predial = 100_000 * 12;
    expect(t.activos).toBe(9_500_000_000 + 3_288_000_000 + 410_000_000 + 40_000_000);
    expect(t.nActivos).toBe(4);
    expect([t.deudas, t.nDeudas]).toEqual([100_000_000, 1]); // la deuda es un saldo: va con lo que se tiene, no con lo que se mueve
    expect(t.neto).toBe(t.activos - 100_000_000);
    expect(t.crece).toBeCloseTo(9_500_000_000 * 0.06, 6); // lo que se valoriza Puerto Madero: crece adentro, no es un ingreso
    expect(t.ingresos).toBe((13_000_000 + 8_500_000 + 39_900_000 + 13_300_000) * 12);
    expect(t.gastos).toBe((1_800_000 + 499_200 + 100_000 + 2_000_000) * 12);
    expect(t.cuotas).toBe(1_000_000 * 12);
    expect([t.nIngresos, t.nGastos]).toEqual([4, 4]);
    expect(t.queda).toBe(t.ingresos - t.gastos - t.cuotas);
    // El total es lo que se ve en los dueños más lo que sigue sin conectar (el predial).
    expect(t.sinConectar).toBe(1);
    expect(e.grupos.reduce((s, g) => s + g.entra, 0)).toBe(t.ingresos);
    expect(e.grupos.reduce((s, g) => s + g.sale, 0) + predial).toBe(t.gastos + t.cuotas);
    expect(e.totales.entra + e.fuera.entra).toBe(t.ingresos);
    // Cada dueño tiene su propia suma, y las de todos dan el total.
    const lagoon = e.grupos.find((g) => g.nombre === "inversiones lagoon").resumen, sosa = e.grupos.find((g) => g.nombre === "Sosa").resumen;
    expect(lagoon.activos).toBe(9_500_000_000 + 3_288_000_000 + 410_000_000);
    expect(lagoon.ingresos).toBe((13_000_000 + 8_500_000 + 39_900_000) * 12);
    expect(lagoon.gastos).toBe((1_800_000 + 499_200 + 100_000) * 12); // el predial suelto es de la sociedad aunque falte conectarlo
    expect(lagoon.neto).toBe(lagoon.activos - 100_000_000);
    expect([sosa.activos, sosa.ingresos, sosa.gastos, sosa.deudas]).toEqual([40_000_000, 13_300_000 * 12, 2_000_000 * 12, 0]);
    ["activos", "deudas", "ingresos", "gastos", "cuotas"].forEach((k) => expect(Object.values(e.resumen.porTitular).reduce((s, x) => s + x[k], 0)).toBe(t[k]));
  });

  it("lo conectado cuenta para el dueño de su activo; una deuda sin cuota también suma en lo que se debe", () => {
    // El arriendo de Miami está a nombre de Sosa, pero el apartamento no se declara aquí: cuenta donde está el activo.
    const x = ecosistema({ ...u,
      inv: [...u.inv, { id: "mia", n: "Apartamento Miami", owner: "na", va: 100_000, moneda: "USD" }],
      ingresos: [...u.ingresos, { id: "i7", nombre: "Arriendo Miami", categoria: "Arriendo", owner: "own_1", activoId: "mia", mensual: 5_000_000 }],
      deu: [...u.deu, { id: "d9", n: "Préstamo de un amigo", mt: 30_000_000, pg: 0, owner: "own_1", sinActivo: true }] });
    expect(x.resumen.porTitular.na.ingresos).toBe(5_000_000 * 12);
    expect(x.resumen.porTitular.na.activos).toBe(100_000 * 4000);
    expect(x.resumen.porTitular.own_1.ingresos).toBe(13_300_000 * 12);
    expect(x.resumen.porTitular.own_1.deudas).toBe(30_000_000);
    expect(x.resumen.total.deudas).toBe(130_000_000);
    expect(x.grupos.find((g) => g.nombre === "Sosa").directo.sale.map((n) => n.nombre)).toContain("Préstamo de un amigo"); // se ve, aunque no tenga cuota
  });

  it("lo que alguien dejó «está bien así» no desaparece: queda directo de su dueño", () => {
    const x = ecosistema({ ...u, auditDismissed: [e.sueltos[0].id] });
    expect(x.sueltos).toHaveLength(0);
    expect(x.resumen.total.sinConectar).toBe(0);
    expect(x.grupos.find((g) => g.nombre === "inversiones lagoon").directo.sale.map((n) => n.nombre)).toContain("Predial PROPIEDAD PUERTO MADERO");
    expect(x.grupos.reduce((s, g) => s + g.sale, 0)).toBe(x.resumen.total.gastos + x.resumen.total.cuotas);
  });

  it("«rinde» es lo que deja más su valorización, sobre lo que vale (la cifra de Patrimonio)", () => {
    const pm = de("pm");
    const esperado = ((pm.totalEntra - 1_800_000 * 12 + 9_500_000_000 * 0.06) / 9_500_000_000) * 100;
    expect(pm.pct).toBeCloseTo(esperado, 6);
    expect(de("rf").pct).toBeCloseTo((39_900_000 * 12 / 3_288_000_000) * 100, 6);
  });

  it("veredicto contra la vara: sano, vigilar o te cuesta", () => {
    expect(e.vara).toBe(VARA_DEFAULT);
    expect(de("rf").salud).toBe("sano");     // 14,6 % ≥ 10 %
    // Puerto Madero tiene un gasto suelto que parece suyo: sin esa conexión la cuenta está incompleta y no hay veredicto.
    expect(de("pm").salud).toBe(null);
    expect(de("pm").porConectar).toBe(1);
    const conectado = ecosistema({ ...u, ...resolverAlerta(u, e.sueltos[0], "conectar", "pm") });
    expect(conectado.activos.find((a) => a.id === "pm").salud).toBe("vigilar"); // se sostiene, rinde menos que la vara
    expect(de("lote").salud).toBe("cuesta"); // le sale más de lo que le entra
    const exigente = ecosistema({ ...u, ecosistema: { vara: 20 } });
    expect(exigente.activos.find((a) => a.id === "rf").salud).toBe("vigilar");
    expect(varaDe({ ecosistema: { vara: -3 } })).toBe(VARA_DEFAULT);
    expect(varaDe({ ecosistema: { vara: "12" } })).toBe(12);
  });

  it("un carro es de uso: no se juzga contra la vara ni sale como «lo que cuesta tener»", () => {
    const x = ecosistema({ ...u, inv: [...u.inv, { id: "carro", n: "Camioneta", tp: "Vehículo", owner: "own_1", va: 200_000_000 }], deu: [...u.deu, { id: "d2", n: "Crédito camioneta", mt: 90_000_000, pg: 5_000_000, la: "carro", owner: "own_1" }] });
    const c = x.activos.find((a) => a.id === "carro");
    expect(c.deja).toBe(-60_000_000);
    expect(c.salud).toBe("uso");
    expect(x.lecturas.find((l) => l.tipo === "cuesta").activo).toBe("lote bodega macarena"); // sigue siendo el lote, no el carro
  });

  it("un activo puede rendir sin nada conectado: lo que se reinvierte o se valoriza crece adentro y entra a la red", () => {
    const x = ecosistema({ ...u, inv: [...u.inv,
      { id: "ibkr", n: "IBKR", tp: "Acciones", owner: "own_1", va: 200_000_000, tasa: "14" },          // rinde y se reinvierte
      { id: "museo", n: "SOCIEDAD MUSEO", owner: "L", va: 80_000_000, tasa: "67.5", valorizacionPct: "5" }, // rinde según su ficha
    ] });
    const ibkr = x.activos.find((a) => a.id === "ibkr");
    expect(ibkr.conexiones).toBe(0);              // no tiene ingresos, gastos ni deudas: es un activo y ya
    expect(ibkr.totalEntra).toBe(0);
    expect(ibkr.reinvierte).toBeCloseTo(28_000_000, 6); // 14 % de $200.000.000 que no le llega: se queda adentro
    expect(ibkr.crece).toBeCloseTo(28_000_000, 6);
    expect(ibkr.pct).toBeCloseTo(14, 6);
    expect(ibkr.salud).toBe("sano");              // el veredicto cuenta todo lo que rinde
    expect(ibkr.financiero).toBe(true);           // unas acciones reinvierten
    const museo = x.activos.find((a) => a.id === "museo");
    expect(museo.financiero).toBe(false);         // una participación en un negocio crece, pero no «reinvierte»
    expect(museo.crece).toBeCloseTo(80_000_000 * 0.725, 6);
    expect(museo.valoriza).toBeCloseTo(4_000_000, 6);
    const mejor = x.lecturas.find((l) => l.tipo === "mejor");
    expect(mejor.activo).toBe("SOCIEDAD MUSEO");
    expect(mejor.deFicha).toBe(true);             // y se dice que sale de la tasa de su ficha
    expect(x.sinConexion.map((a) => a.id)).toEqual(["caja"]); // aparte queda solo lo que no tiene ningún dato de rendimiento
    // Con un ingreso conectado, lo que rinde ya no «se queda adentro»: le llega a la persona.
    expect(x.activos.find((a) => a.id === "rf").reinvierte).toBe(0);
    expect(x.activos.find((a) => a.id === "pm").valoriza).toBeCloseTo(9_500_000_000 * 0.06, 6);
  });

  it("lo suelto se ve aparte y, al conectarlo, pasa a la red de su activo", () => {
    expect(e.sueltos).toHaveLength(1);
    const s = e.sueltos[0];
    expect(s.nombre).toBe("Predial PROPIEDAD PUERTO MADERO");
    expect(s.sugiere).toBe("pm");
    const despues = ecosistema({ ...u, ...resolverAlerta(u, s, "conectar", "pm") });
    expect(despues.sueltos).toHaveLength(0);
    expect(despues.activos.find((a) => a.id === "pm").totalSale).toBe((1_800_000 + 100_000) * 12);
  });

  it("lecturas: la mejor puesta, el valor quieto, la dependencia y lo que cuesta", () => {
    const t = Object.fromEntries(e.lecturas.map((l) => [l.tipo, l]));
    expect(t.mejor.activo).toBe("RAPICREDTI FONDEO");
    expect(t.mejor.sobreVara).toBe(true);
    expect(t["valor-quieto"].activo).toBe("PROPIEDAD PUERTO MADERO");
    expect(t["valor-quieto"].pctValor).toBeGreaterThan(t["valor-quieto"].pctEntra + 20);
    expect(t.dependencia.ingreso).toBe("FONDO HOY RAPICREDIT");
    expect(t.dependencia.pct).toBeCloseTo((39_900_000 / (13_000_000 + 8_500_000 + 39_900_000)) * 100, 6);
    expect(t.cuesta.activo).toBe("lote bodega macarena");
    expect(t.cuesta.sinIngresos).toBe(true);
  });

  it("sin datos no inventa lecturas ni se cae", () => {
    expect(lecturas([], { entra: 0, sale: 0, valor: 0 })).toEqual([]);
    const vacio = ecosistema({});
    expect(vacio.activos).toEqual([]);
    expect(vacio.sueltos).toEqual([]);
    expect(vacio.totales).toEqual({ entra: 0, sale: 0, valor: 0, deja: 0 });
  });

  it("muchos gastos en un activo: quedan los más grandes y el resto se agrupa, sin perder plata", () => {
    const gas = { Varios: Array.from({ length: 12 }, (_, k) => ({ c: `Gasto ${k + 1}`, m: (k + 1) * 100_000, owner: "L", activoId: "pm" })) };
    const a = ecosistema({ ...u, gas }).activos.find((x) => x.id === "pm");
    expect(a.sale).toHaveLength(TOPE_NODOS);
    expect(a.sale.at(-1).tipo).toBe("otros");
    expect(a.sale.reduce((t, x) => t + x.anual, 0)).toBe(a.totalSale);
    expect(a.saleTodo).toHaveLength(12);
  });

  it("un monto en dólares sin tasa real no suma y se avisa", () => {
    const x = ecosistema({ ...u, trm: null, ingresos: [...u.ingresos, { id: "i9", nombre: "Renta en dólares", categoria: "Arriendo", owner: "L", activoId: "pm", mensual: 2_000, moneda: "USD" }] });
    const pm = x.activos.find((a) => a.id === "pm");
    expect(pm.totalEntra).toBe((13_000_000 + 8_500_000) * 12);
    expect(pm.pendienteTasa).toBe(1);
  });

  it("la geometría pone cada nodo en su fila y las líneas llegan dentro del borde del activo", () => {
    const o = { ancho: 1000, anchoNodo: 240, anchoActivo: 260, altoNodo: 46, altoActivo: 140, paso: 52, grosor: () => 6 };
    const g = geometriaActivo(de("pm"), o);
    expect(g.entra).toHaveLength(2);
    expect(g.sale).toHaveLength(1);
    expect(g.alto).toBeGreaterThanOrEqual(140);
    expect(g.activo.x).toBe(370);
    g.entra.forEach((n) => { expect(n.x).toBe(0); expect(n.d.startsWith("M 240 ")).toBe(true); });
    g.sale.forEach((n) => { expect(n.x).toBe(760); expect(n.d.startsWith("M 630 ")).toBe(true); });
    const ys = g.entra.map((n) => n.y);
    expect(ys[1] - ys[0]).toBe(52);
  });
});
