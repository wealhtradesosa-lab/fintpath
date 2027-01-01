import { describe, it, expect } from "vitest";
import { proyectarFuturo10, cuentaPorAnio, fotosPorAnio } from "../../src/lib/futuro10.js";

// 29-nov-2026 (Santiago: "y lo que sobra cada año, ¿qué se puede hacer con eso?… cada año me sobran 1000 MM, que pueda decidir qué hacer
// entre lo que ya tengo o algo nuevo"). Regla creada por la persona: % de lo que sobra a cada inversión, desde un año.
const user = { inflacionPct: 4, trm: 4200, inv: [{ id: "ib", n: "IBKR", tp: "Stocks", va: 140e6 }, { id: "cd", n: "CDT", tp: "CDT", va: 100e6 }],
  ingresos: [{ nombre: "Salario", categoria: "Salario", mensual: 60e6 }], gas: { Vida: [{ n: "Mercado", m: 40e6 }] }, deu: [] };
const corre = (cfg) => { const c = { sinAutomaticos: true, ...cfg }, r = proyectarFuturo10(user, c); return { r, cuenta: cuentaPorAnio(r, c, fotosPorAnio(user, c, r)) }; };
const ent = (r, t, id) => (((r.filas[t].porActivo.find((x) => x.id === id) || {}).entradas) || []).filter((q) => q.tipo === "sobra").reduce((s, q) => s + q.monto, 0);

describe("regla de «lo que te sobra cada año»", () => {
  it("sin regla, todo lo que sobra pasa al año siguiente", () => {
    const { r, cuenta } = corre({});
    expect(r.sobraUsada[2]).toBe(0);
    // 7-dic-2026: lo que no usas rinde a la tasa de tu Reserva disponible. 31-dic-2026: lo que te sobra en el año entra al cerrarlo y
    // rinde desde el siguiente, igual que en el cálculo (antes aquí rendía también el año en que entraba).
    expect(cuenta[1].antes).toBeCloseTo(cuenta[0].pasa, 0); // en el año 1 todo lo que pasa es lo que sobró del año: todavía no rinde
    expect(cuenta[1].pasa - cuenta[1].antes).toBeCloseTo(r.filas[2].cf, 0);
    expect(cuenta[2].antes).toBeCloseTo(cuenta[1].antes * (1 + r.tasaReserva) + r.filas[2].cf, 0);
  });
  it("manda el porcentaje a cada inversión y el resto queda disponible; la cuenta del año cierra", () => {
    const { r, cuenta } = corre({ sobraDestinos: [{ id: "ib", pct: 50 }, { id: "cd", pct: 30 }] }), cf = r.filas[3].cf;
    expect(ent(r, 3, "ib")).toBeCloseTo(cf * 0.5, 0); expect(ent(r, 3, "cd")).toBeCloseTo(cf * 0.3, 0);
    expect(r.sobraUsada[3]).toBeCloseTo(cf * 0.8, 0);
    expect(cuenta[2].flujo).toBeCloseTo(cf * 0.2, 0);                                  // lo que queda disponible ese año
    expect(cuenta[2].pasa - cuenta[2].antes).toBeCloseTo(cf * 0.2, 0);                  // y eso es lo único que suma al año siguiente
  });
  it("empieza en el año que se le diga: antes, nada se manda", () => {
    const { r, cuenta } = corre({ sobraDestinos: [{ id: "ib", pct: 50 }], sobraDesde: 4 });
    expect(ent(r, 3, "ib")).toBe(0); expect(r.sobraUsada[3]).toBe(0);
    expect(cuenta[2].flujo).toBeCloseTo(r.filas[3].cf, 0);
    expect(ent(r, 4, "ib")).toBeCloseTo(r.filas[4].cf * 0.5, 0);
    expect(cuenta[3].flujo).toBeCloseTo(r.filas[4].cf * 0.5, 0);
  });
  it("se puede no aplicar un año puntual: ese año todo queda disponible", () => {
    const { r, cuenta } = corre({ sobraDestinos: [{ id: "ib", pct: 50 }], sobraPctAnios: { 5: 0 } });
    expect(ent(r, 5, "ib")).toBe(0); expect(cuenta[4].flujo).toBeCloseTo(r.filas[5].cf, 0);
    expect(ent(r, 6, "ib")).toBeGreaterThan(0);
  });
  it("lo que se manda a una inversión la hace crecer: vale más que sin regla", () => {
    const a = corre({}).r, b = corre({ sobraDestinos: [{ id: "ib", pct: 50 }] }).r, v = (r) => r.filas[10].porActivo.find((x) => x.id === "ib").valor;
    expect(v(b)).toBeGreaterThan(v(a));
  });
});
