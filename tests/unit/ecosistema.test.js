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
    expect(lagoon.entra).toBe((13_000_000 + 8_500_000 + 39_900_000) * 12);
    expect(lagoon.deja).toBe(lagoon.entra - lagoon.sale);
    expect(x.grupos.reduce((t, g) => t + g.entra, 0)).toBe(x.totales.entra); // los grupos suman el total, sin contar nada dos veces
    expect(x.grupos.flatMap((g) => g.activos)).toHaveLength(x.activos.length);
  });

  it("un activo sin nada conectado no entra a la red: se lista aparte", () => {
    expect(e.activos.map((a) => a.id)).not.toContain("caja");
    expect(e.sinConexion.map((a) => a.id)).toEqual(["caja"]);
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
