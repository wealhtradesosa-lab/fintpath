// 1-ene-2027 (Santiago: «si [un activo] puse que se venda en agosto, ¿por qué no se ve que pare de generar ingreso en
// agosto?… esto aquí es más a lo que viene»). La venta escrita en Patrimonio se ve en el año en curso: desde ese mes no
// cuentan la renta, los gastos ni la cuota de la deuda que la venta paga. Nada se guarda. Datos inventados.
import { describe, it, expect, vi } from "vitest";
vi.hoisted(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-03-15T12:00:00")); });
import { ventasPlaneadas, paraLeerElAnio, sinMarcasDeLectura, ventasDelAnioEscritas } from "../../src/lib/lecturaDelAnio.js";
import { montoDelMes, totalAnualItem, montoPromedioMensual, ultimoMesPorFin, labelVigenciaBadge, textoFechaFin, finDe, fijarAhora } from "../../src/lib/flowHelpers.js";
import { cuotaDeudaDelMes } from "../../src/lib/flujoMes.js";
import { calcularBase } from "../../src/lib/metrics.js";

// Los gastos no tienen id (se guardan por categoría y posición); los ingresos y las deudas sí.
const cuenta = () => ({
  trm: 4000,
  inv: [
    { id: "casa", n: "Casa de prueba", tp: "Real Estate", va: 2_000_000_000, vc: 900_000_000, ventaAnio: 2027, ventaMes: 8, ventaPrecio: 2_100_000_000, owner: "own_1" },
    { id: "apto", n: "Apartamento de prueba", tp: "Real Estate", va: 1_200_000_000, vc: 700_000_000, owner: "own_1" },
  ],
  ingresos: [
    { id: "sal", nombre: "Salario", mensual: 15_000_000, frecuencia: "mensual" },
    { id: "arr", nombre: "Arriendo casa", mensual: 9_000_000, frecuencia: "mensual", activoId: "casa", desdePatrimonio: true },
    { id: "arr2", nombre: "Arriendo apartamento", mensual: 4_000_000, frecuencia: "mensual", activoId: "apto" },
  ],
  gas: {
    Hogar: [{ c: "Mercado", m: 6_000_000, frecuencia: "mensual" }],
    "Inmueble arrendado": [
      { c: "Administración casa", m: 900_000, frecuencia: "mensual", activoId: "casa" },
      { c: "Predial casa", m: 7_000_000, frecuencia: "anual", mesPago: 3, activoId: "casa" },
      { c: "Seguro casa", m: 2_400_000, frecuencia: "anual", mesPago: 10, activoId: "casa" },
    ],
  },
  deu: [
    { id: "hip", n: "Hipoteca casa", tp: "mortgage", mt: 400_000_000, pg: 5_000_000, ts: 12, la: "casa" },
    { id: "car", n: "Crédito carro", tp: "loan", mt: 40_000_000, pg: 1_500_000, ts: 15 },
  ],
});
const meses = (item, año = 2027) => Array.from({ length: 12 }, (_, k) => montoDelMes(item, año, k + 1));
const cuotas = (d, año = 2027) => Array.from({ length: 12 }, (_, k) => cuotaDeudaDelMes(d, d.pg, año, k + 1, 4000));
const chip = (item) => { const b = labelVigenciaBadge(item); return b ? [b.label, b.sub].filter(Boolean).join(" · ") : null; };
const gasto = (u, nombre) => Object.values(u.gas).flat().find((g) => g.c === nombre);

describe("la venta escrita en Patrimonio", () => {
  it("dice cuándo es, qué paga y cuánto deja", () => {
    const [v] = ventasPlaneadas(cuenta());
    expect(v).toMatchObject({ activoId: "casa", nombre: "Casa de prueba", tipo: "vende", anio: 2027, mes: 8, sinMes: false, precio: 2_100_000_000, pagoDeudas: 400_000_000, disponible: 1_700_000_000 });
    expect(v.deudas.map((d) => [d.nombre, d.pagada])).toEqual([["Hipoteca casa", true]]);
    expect(ventasPlaneadas({ inv: [{ id: "x", n: "Sin venta", va: 1 }] })).toEqual([]);
  });
  it("sin precio escrito usa lo que vale hoy; en dólares, a pesos con la TRM", () => {
    const u = cuenta(); delete u.inv[0].ventaPrecio;
    expect(ventasPlaneadas(u)[0].precio).toBe(2_000_000_000);
    u.inv[0] = { ...u.inv[0], va: 500_000, moneda: "USD" };
    expect(ventasPlaneadas(u)[0].precio).toBe(2_000_000_000);
  });
  it("sin mes escrito: la venta cuenta desde enero y el vencimiento en diciembre, y se dice", () => {
    const u = cuenta(); delete u.inv[0].ventaMes;
    expect(ventasPlaneadas(u)[0]).toMatchObject({ mes: 1, sinMes: true });
    u.inv[1] = { ...u.inv[1], tp: "CDT", venceAnio: 2027 };
    expect(ventasPlaneadas(u)[1]).toMatchObject({ tipo: "vence", mes: 12, sinMes: true });
  });
  it("un activo apagado del simulador no cuenta como venta", () => {
    const u = cuenta(); u.inv[0].sim = false;
    expect(ventasPlaneadas(u)).toEqual([]);
  });
});

describe("la venta se ve en el año en curso", () => {
  const u = cuenta(), v = paraLeerElAnio(u);
  it("la renta del activo cuenta hasta el mes anterior a la venta", () => {
    const renta = v.ingresos.find((x) => x.id === "arr");
    expect(ultimoMesPorFin(renta, 2027)).toBe(7);
    expect(meses(renta)).toEqual([9e6, 9e6, 9e6, 9e6, 9e6, 9e6, 9e6, 0, 0, 0, 0, 0]);
    expect(totalAnualItem(renta)).toBe(63e6);
    expect(montoPromedioMensual(renta)).toBeCloseTo(63e6 / 12, 6);
    expect(meses(renta, 2028)).toEqual(new Array(12).fill(0));        // al año siguiente ya no existe
    expect(meses(renta, 2026)).toEqual(new Array(12).fill(9e6));      // antes, completa
    expect(chip(renta)).toBe("Ene–Jul · venta de Casa de prueba en agosto de 2027");
  });
  it("sus gastos también: el mensual hasta julio; el anual solo si su mes llega antes de la venta", () => {
    expect(meses(gasto(v, "Administración casa")).slice(5, 9)).toEqual([900_000, 900_000, 0, 0]);
    expect(totalAnualItem(gasto(v, "Predial casa"))).toBe(7_000_000);   // marzo: sale
    expect(totalAnualItem(gasto(v, "Seguro casa"))).toBe(0);            // octubre: ya no
    expect(chip(gasto(v, "Seguro casa"))).toBe("Anual · Oct · venta de Casa de prueba en agosto de 2027");
  });
  it("la cuota de la deuda que la venta paga deja de salir desde ese mes", () => {
    const hip = v.deu.find((d) => d.id === "hip");
    expect(hip._seVende).toMatchObject({ activo: "Casa de prueba", anio: 2027, mes: 8, paga: true });
    expect(cuotas(hip)).toEqual([5e6, 5e6, 5e6, 5e6, 5e6, 5e6, 5e6, 0, 0, 0, 0, 0]);
    expect(textoFechaFin(hip, 2027).texto).toBe("se paga con la venta de Casa de prueba en agosto de 2027");
    expect(hip.mt).toBe(400_000_000);                                   // hoy se sigue debiendo: el saldo no se toca
  });
  it("lo que no es de ese activo queda igual, con la misma referencia", () => {
    expect(v.ingresos[0]).toBe(u.ingresos[0]);
    expect(v.ingresos[2]).toBe(u.ingresos[2]);
    expect(v.gas.Hogar).toBe(u.gas.Hogar);
    expect(v.deu[1]).toBe(u.deu[1]);
    expect(v.inv).toBe(u.inv);
  });
  it("no cambia los datos que recibió: la marca solo existe en la copia para leer", () => {
    expect(u).toEqual(cuenta());
    expect(JSON.stringify(u)).not.toContain("_seVende");
    expect(ventasDelAnioEscritas(v, 2027).map((x) => [x.nombre, x.mes, x.disponible])).toEqual([["Casa de prueba", 8, 1_700_000_000]]);
    expect(ventasDelAnioEscritas(v, 2028)).toEqual([]);
  });
  it("sin ventas escritas devuelve los mismos datos", () => {
    const sin = cuenta(); delete sin.inv[0].ventaAnio; delete sin.inv[0].ventaMes;
    expect(paraLeerElAnio(sin)).toBe(sin);
  });
});

describe("casos de la venta planeada", () => {
  it("si la venta no alcanza para la deuda, la cuota sigue", () => {
    const u = cuenta(); u.inv[0].ventaPrecio = 300_000_000;
    const v = paraLeerElAnio(u);
    expect(v.deu[0]).toBe(u.deu[0]);
    expect(cuotas(v.deu[0])).toEqual(new Array(12).fill(5e6));
    expect(ventasPlaneadas(u)[0]).toMatchObject({ pagoDeudas: 0, disponible: 300_000_000 });
  });
  it("una venta en enero: este año no cuenta nada de ese activo, y se dice", () => {
    const u = cuenta(); u.inv[0].ventaMes = 1;
    const renta = paraLeerElAnio(u).ingresos[1];
    expect(totalAnualItem(renta)).toBe(0);
    expect(chip(renta)).toBe("Venta de Casa de prueba en enero de 2027 · este año no cuenta");
  });
  it("sin mes escrito cuenta desde enero y el renglón lo dice", () => {
    const u = cuenta(); delete u.inv[0].ventaMes;
    const renta = paraLeerElAnio(u).ingresos[1];
    expect(totalAnualItem(renta)).toBe(0);
    expect(chip(renta)).toBe("Venta de Casa de prueba en 2027, sin mes · este año no cuenta");
  });
  it("una venta de un año siguiente no cambia este año, y el renglón dice cuándo es", () => {
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaAnio: 2029, ventaMes: 3 };
    const renta = paraLeerElAnio(u).ingresos[1];
    expect(totalAnualItem(renta)).toBe(108e6);
    expect(labelVigenciaBadge(renta)).toMatchObject({ label: "Venta de Casa de prueba en marzo de 2029", sub: null, soloFin: true });
    expect(meses(renta, 2029)).toEqual([9e6, 9e6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  });
  it("una venta con fecha de un año anterior: ya no cuenta, y al cambiar de año tampoco vuelve", () => {
    const u = cuenta(); u.inv[0] = { ...u.inv[0], ventaAnio: 2026, ventaMes: 11 };
    const renta = paraLeerElAnio(u).ingresos[1];
    expect(totalAnualItem(renta)).toBe(0);
    expect(chip(renta)).toBe("Venta de Casa de prueba en noviembre de 2026 · ya no cuenta");
    // la venta de agosto de 2027, vista el 2 de enero de 2028
    const antes = fijarAhora({ año: 2028, mes: 1 });
    try {
      const r28 = paraLeerElAnio(cuenta()).ingresos[1];
      expect(totalAnualItem(r28)).toBe(0);
      expect(chip(r28)).toBe("Venta de Casa de prueba en agosto de 2027 · ya no cuenta");
    } finally { fijarAhora(antes); }
  });
  it("si el renglón ya terminaba antes por su propia fecha, manda esa", () => {
    const u = cuenta(); u.ingresos[1] = { ...u.ingresos[1], finAnio: 2027, finMes: 4 };
    const renta = paraLeerElAnio(u).ingresos[1];
    expect(finDe(renta)).toMatchObject({ anio: 2027, mes: 4, causa: "fin" });
    expect(chip(renta)).toBe("Ene–Abr · termina en abril de 2027");
    const tarde = paraLeerElAnio({ ...u, ingresos: [u.ingresos[0], { ...u.ingresos[1], finMes: 11 }] }).ingresos[1];
    expect(chip(tarde)).toBe("Ene–Jul · venta de Casa de prueba en agosto de 2027");
  });
  it("un CDT que vence: sus intereses cuentan hasta el mes anterior", () => {
    const u = { trm: 4000, inv: [{ id: "cdt", n: "CDT de prueba", tp: "CDT", va: 300_000_000, venceAnio: 2027, venceMes: 6 }], ingresos: [{ id: "int", nombre: "Intereses CDT", mensual: 2_500_000, frecuencia: "mensual", activoId: "cdt" }], gas: {}, deu: [] };
    const int = paraLeerElAnio(u).ingresos[0];
    expect(totalAnualItem(int)).toBe(12_500_000);
    expect(chip(int)).toBe("Ene–May · vencimiento de CDT de prueba en junio de 2027");
  });
  it("usar una parte del efectivo no apaga sus intereses; usarlo todo, sí", () => {
    const base = { trm: 4000, ingresos: [{ id: "int", nombre: "Intereses cuenta", mensual: 500_000, frecuencia: "mensual", activoId: "cta" }], gas: {}, deu: [] };
    const parte = paraLeerElAnio({ ...base, inv: [{ id: "cta", n: "Cuenta de ahorros", tp: "Cash", va: 100_000_000, ventaAnio: 2027, ventaMes: 5, ventaPrecio: 40_000_000 }] });
    expect(parte.ingresos[0]._seVende).toBeUndefined();
    const todo = paraLeerElAnio({ ...base, inv: [{ id: "cta", n: "Cuenta de ahorros", tp: "Cash", va: 100_000_000, ventaAnio: 2027, ventaMes: 5 }] });
    expect(todo.ingresos[0]._seVende).toMatchObject({ mes: 5 });
  });
});

describe("la marca nunca se guarda", () => {
  it("se quita de lo que una pantalla devuelve para guardar, sin tocar nada más", () => {
    const u = cuenta(), v = paraLeerElAnio(u);
    // una pantalla edita otro renglón y devuelve la lista completa que recibió (con renglones marcados)
    const devuelto = { ...u, ingresos: v.ingresos.map((x) => (x.id === "sal" ? { ...x, mensual: 16_000_000 } : x)), gas: v.gas, deu: v.deu };
    const limpio = sinMarcasDeLectura(devuelto);
    expect(JSON.stringify(limpio)).not.toContain("_seVende");
    expect(limpio.ingresos.find((x) => x.id === "sal").mensual).toBe(16_000_000);
    expect(limpio.ingresos.find((x) => x.id === "arr")).toEqual(u.ingresos[1]);
    expect(limpio.gas).toEqual(u.gas);
    expect(limpio.deu).toEqual(u.deu);
    expect("_ventasPlan" in sinMarcasDeLectura(v)).toBe(false);
  });
  it("si no hay nada que quitar devuelve el mismo objeto", () => {
    const u = cuenta();
    expect(sinMarcasDeLectura(u)).toBe(u);
    expect(sinMarcasDeLectura(null)).toBeNull();
  });
  it("si cambia la fecha en Patrimonio, la marca cambia sola; si se quita la venta, desaparece", () => {
    const u = cuenta(), v = paraLeerElAnio(u);
    // aunque llegue una copia marcada, se vuelve a calcular desde Patrimonio
    const otroMes = paraLeerElAnio({ ...v, inv: [{ ...u.inv[0], ventaMes: 11 }, u.inv[1]] });
    expect(totalAnualItem(otroMes.ingresos[1])).toBe(90e6);
    const sinVenta = paraLeerElAnio({ ...v, inv: [{ ...u.inv[0], ventaAnio: undefined, ventaMes: undefined }, u.inv[1]] });
    expect(JSON.stringify(sinVenta)).not.toContain("_seVende");
    expect(totalAnualItem(sinVenta.ingresos[1])).toBe(108e6);
  });
});

// 1-ene-2027 (revisión independiente del cambio 273). La deuda que la venta paga estaba a medias: el flujo mes a mes dejaba de
// cobrarla, pero las cuentas del Dashboard (metrics) la reponían en «este mes», y su saldo se salía del patrimonio antes de
// tiempo (y al cambiar de año saltaba).
describe("el Dashboard con una deuda que la venta paga", () => {
  const base = (u, opts) => calcularBase({ ...u, gastos: u.gas, deudas: u.deu }, opts);
  it("su cuota cuenta hasta el mes anterior a la venta: en el promedio del año y mes por mes", () => {
    const v = paraLeerElAnio(cuenta());
    expect(base(v, {}).sd).toBeCloseTo((5e6 * 7 + 1.5e6 * 12) / 12, 0);               // promedio: 7 meses de hipoteca + el carro
    expect(base(v, { base: "mes", anio: 2027, mes: 7 }).sd).toBe(6.5e6);              // julio: las dos
    expect(base(v, { base: "mes", anio: 2027, mes: 8 }).sd).toBe(1.5e6);              // agosto: ya no sale la hipoteca
    expect(base(v, { base: "mes", anio: 2027, mes: 12 }).sd).toBe(1.5e6);
    expect(base(cuenta(), { base: "mes", anio: 2027, mes: 12 }).sd).toBe(6.5e6);      // sin la lectura del año, como antes
  });
  it("su saldo sigue en el patrimonio mientras el activo siga en Patrimonio, también al cambiar de año", () => {
    const crudo = base(cuenta(), {}), leido = base(paraLeerElAnio(cuenta()), {});
    expect(leido.deudaTotal).toBe(440e6);
    expect(leido.deudaTotal).toBe(crudo.deudaTotal);
    expect(leido.patrimonioNeto).toBe(crudo.patrimonioNeto);
    // venta en enero o sin mes: la cuota no cuenta en todo el año, el saldo sigue
    const enero = cuenta(); enero.inv[0].ventaMes = 1;
    const e = base(paraLeerElAnio(enero), {});
    expect(e.deudaTotal).toBe(440e6);
    expect(e.sd).toBe(1.5e6);
    // el 2 de enero de 2028 nada salta
    const antes = fijarAhora({ año: 2028, mes: 1 });
    try {
      const b28 = base(paraLeerElAnio(cuenta()), {});
      expect(b28.deudaTotal).toBe(440e6);
      expect(b28.patrimonioNeto).toBe(crudo.patrimonioNeto);
      expect(b28.sd).toBe(1.5e6);
    } finally { fijarAhora(antes); }
  });
});

describe("las dos marcas de lectura se quitan", () => {
  it("la de la fecha de fin y la de la venta, en ingresos, gastos y deudas", () => {
    const u = cuenta();
    u.ingresos[0] = { ...u.ingresos[0], finAnio: 2027, finMes: 4 };
    u.gas.Hogar[0] = { ...u.gas.Hogar[0], finAnio: 2028, finMes: 6 };
    const v = paraLeerElAnio(u);
    expect(v.ingresos[0]._delAnio).toBe(true);
    expect(v.gas.Hogar[0]._delAnio).toBe(true);
    expect(v.ingresos[1]).toMatchObject({ _seVende: { mes: 8 } });
    expect(v.ingresos[1]._delAnio).toBeUndefined();                                    // sin fecha de fin propia no lleva esa marca
    const limpio = sinMarcasDeLectura(v);
    expect(JSON.stringify(limpio)).not.toMatch(/_delAnio|_seVende|_ventasPlan/);
    expect(limpio.ingresos).toEqual(u.ingresos);
    expect(limpio.gas).toEqual(u.gas);
    expect(limpio.deu).toEqual(u.deu);
    // también con las otras dos llaves con que llegan los datos a algunas pantallas
    const otro = sinMarcasDeLectura({ ingresos: v.ingresos, gastos: v.gas, deudas: v.deu });
    expect(JSON.stringify(otro)).not.toMatch(/_delAnio|_seVende/);
  });
  it("leer dos veces da lo mismo que leer una", () => {
    const u = cuenta(); u.ingresos[0] = { ...u.ingresos[0], finAnio: 2027, finMes: 4 };
    expect(paraLeerElAnio(paraLeerElAnio(u))).toEqual(paraLeerElAnio(u));
  });
});
