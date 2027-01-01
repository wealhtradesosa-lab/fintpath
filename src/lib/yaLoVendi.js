// ═══════════════════════════════════════════════════════════════════════════
// yaLoVendi.js — La venta de un activo como un hecho del año presente.
//
// 1-ene-2027 (Santiago: «se vende [un activo] en enero, por tanto queda [esa plata] disponible en cash… que podría usarse
// para inversión nueva o para pagar algo… ¿cómo maneja uno eso en el año presente?»). Hasta hoy una venta solo existía como
// plan («Año entrante», «Próximos 10 años»). Cuando ocurría de verdad no había cómo decirlo: tocaba borrar el activo, crear
// el efectivo, marcar la deuda pagada y cerrar su renta y sus gastos, a mano y por separado.
//
// La lógica que él aceptó: cada cosa tiene dos estados, «pendiente» y «ya pasó». Nada se vuelve un hecho solo. Cuando la
// persona toca «Ya lo vendí» y pone el mes y el precio reales, todo esto pasa junto, en los datos (para que valga en todas
// las pantallas sin tocar cada una):
//   · el activo sale de Patrimonio (queda guardado dentro del hecho, para poder deshacer);
//   · su renta y sus gastos conectados se cierran desde ese mes (finAnio/finMes: lo respeta el motor del flujo);
//   · su deuda conectada queda pagada con la venta, si la venta alcanza (deudaPagada.js); si no alcanza, sigue como deuda;
//   · lo que queda entra a «Capital disponible», un activo de efectivo a la vista, del mismo titular.
// El hecho queda en `u.yaPaso` con lo necesario para deshacerlo. Funciones puras, sin React.
// ═══════════════════════════════════════════════════════════════════════════
import { marcarPagada } from "./deudaPagada.js";
import { cuentaDeVenta } from "./ventaEnAnio.js";
import { fiscalCodeParaTipo } from "./invFiscalCode.js";
import { esUS, monedaBase } from "./region.js";
import { TRM_PROVISIONAL, trmUsable } from "./trm.js";

const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const mesOk = (m) => Math.min(12, Math.max(1, Math.round(num(m)) || 1));

/** Factor para llevar un monto a la moneda base (pesos en Colombia, dólares en EE. UU.). */
const aBase = (moneda, trm) => {
  const t = trmUsable(trm) ?? TRM_PROVISIONAL;
  if (!esUS()) return String(moneda || "").toUpperCase() === "USD" ? t : 1;
  return String(moneda || "").toUpperCase() === "COP" && t > 1 ? 1 / t : 1;
};

const gastosDe = (user) => (user && (user.gas || user.gastos)) || {};
const deudasDe = (user) => (user && (user.deu || user.deudas)) || [];
const nombreDe = (a) => (a && (a.n || a.nombre || a.name)) || "Activo";
const deudaDe = (d, activoId) => !!d && (d.la || d.link) === activoId;

/** El último mes que cuentan la renta y los gastos de un activo vendido en `mes` de `año`: el mes anterior a la venta. */
export const finPorVenta = (año, mes) => (mesOk(mes) > 1 ? { finAnio: Number(año), finMes: mesOk(mes) - 1 } : { finAnio: Number(año) - 1, finMes: 12 });

/** ¿El renglón ya terminaba en esa fecha o antes? (entonces la venta no le cambia nada) */
const yaTerminaba = (x, fin) => {
  const fa = Math.round(num(x && x.finAnio));
  if (!(fa > 0)) return false;
  const fm = Math.round(num(x.finMes)) || 12;
  return fa < fin.finAnio || (fa === fin.finAnio && fm <= fin.finMes);
};

/** El activo de efectivo donde queda la plata de las ventas de un titular, o null. */
export const capitalDisponibleDe = (user = {}, owner = "") =>
  (user.inv || []).find((a) => a && a.capitalDisponible === true && (a.owner || "") === (owner || "") && String(a.moneda || "COP").toUpperCase() === monedaBase()) || null;

/** Todo el capital disponible de la cuenta, en moneda base. */
export const capitalDisponibleTotal = (user = {}) => (user.inv || []).filter((a) => a && a.capitalDisponible === true).reduce((t, a) => t + num(a.va) * aBase(a.moneda, user.trm), 0);

/**
 * La cuenta de la venta antes de confirmarla: lo que se cierra, lo que se paga y lo que queda. La usan la ventana de
 * «Ya lo vendí» y confirmarVenta, para que la pantalla diga lo mismo antes y después.
 * @param user    { inv, ingresos, gas, deu, trm }
 * @param activoId
 * @param mes     mes de la venta (1–12)
 * @param precio  precio de venta en moneda base; vacío = lo que vale hoy (o el precio estimado escrito en Patrimonio)
 * @returns null si el activo no existe
 */
export function resumenVenta(user = {}, { activoId, mes = 1, precio } = {}) {
  const activo = (user.inv || []).find((a) => a && a.id === activoId);
  if (!activo) return null;
  const trm = user.trm;
  const valorHoy = num(activo.va) * aBase(activo.moneda, trm);
  const sugerido = num(activo.ventaPrecio) > 0 ? num(activo.ventaPrecio) : valorHoy;
  const p = precio === "" || precio == null ? sugerido : Math.max(0, num(precio));
  const ingresos = (user.ingresos || []).map((x, k) => ({ k, x })).filter(({ x }) => x && x.activoId === activoId)
    .map(({ k, x }) => ({ k, id: x.id, nombre: x.nombre || x.categoria || "Ingreso" }));
  const gastos = Object.entries(gastosDe(user)).flatMap(([cat, items]) => (items || []).map((g, idx) => ({ cat, idx, g })).filter(({ g }) => g && g.activoId === activoId)
    .map(({ cat, idx, g }) => ({ cat, idx, id: g.id, nombre: g.c || g.n || g.nombre || cat })));
  const conectadas = deudasDe(user).map((d, k) => ({ k, d })).filter(({ d }) => deudaDe(d, activoId) && d.pagada !== true && num(d.mt) > 0)
    .map(({ k, d }) => ({ key: k, k, id: d.id, nombre: d.n || d.nombre || "Deuda", saldoHoy: num(d.mt) * aBase(d.moneda, trm) }));
  const cuenta = cuentaDeVenta(conectadas, p, mesOk(mes), []);
  return { activo, nombre: nombreDe(activo), valorHoy, sugerido, precio: p, mes: mesOk(mes), ingresos, gastos, deudas: cuenta.deudas, pagoDeudas: cuenta.pagoDeudas, disponible: cuenta.disponible };
}

const idNuevo = (pref, hoy, k = 0) => `${pref}_${(hoy.getTime() + k).toString(36)}`;

/**
 * Confirma la venta. Devuelve los datos que cambian (para aplicarlos en un solo guardado) y el hecho que queda en «Ya pasó».
 * @returns {{ cambios: { inv, ingresos, gas, deu, yaPaso }, hecho } | null}
 */
export function confirmarVenta(user = {}, { activoId, año, mes, precio, hoy = new Date() } = {}) {
  const r = resumenVenta(user, { activoId, mes, precio });
  if (!r) return null;
  const Y = Math.round(num(año)) || hoy.getFullYear(), m = r.mes, fin = finPorVenta(Y, m);
  const marca = { activo: r.nombre, año: Y, mes: m };
  const antes = { activo: r.activo, posicion: (user.inv || []).findIndex((a) => a && a.id === activoId), ingresos: [], gastos: [], deudas: [] };

  // 1. Renta y gastos conectados: se cierran desde el mes de la venta. Lo que ya terminaba antes queda como estaba.
  const cerrar = (x, guarda) => {
    if (yaTerminaba(x, fin)) return x;
    guarda({ finAnio: x.finAnio, finMes: x.finMes, vendidoCon: x.vendidoCon });
    return { ...x, ...fin, vendidoCon: marca };
  };
  const ingresos = (user.ingresos || []).map((x, k) => (x && x.activoId === activoId ? cerrar(x, (a) => antes.ingresos.push({ k, id: x.id, antes: a })) : x));
  const gas = Object.fromEntries(Object.entries(gastosDe(user)).map(([cat, items]) => [cat, (items || []).map((g, idx) => (g && g.activoId === activoId ? cerrar(g, (a) => antes.gastos.push({ cat, idx, id: g.id, antes: a })) : g))]));

  // 2. Deudas conectadas: la que la venta alcanza a pagar queda pagada (última cuota: el mes anterior a la venta); la que
  //    no, sigue como deuda y se suelta del activo, que ya no existe.
  const pagadas = new Set(r.deudas.filter((d) => d.pagada).map((d) => d.k)), sueltas = new Set(r.deudas.filter((d) => !d.pagada).map((d) => d.k));
  const campos = ["pagada", "pagadaMes", "pagadaAnio", "pagadaEl", "hastaMes", "hastaAnio", "mt", "saldoAlPagar", "pagadaCon", "la", "link", "sinActivo"];
  const foto = (d) => Object.fromEntries(campos.map((c) => [c, d[c]]));
  const deu = deudasDe(user).map((d, k) => {
    if (pagadas.has(k)) { antes.deudas.push({ k, id: d.id, antes: foto(d) }); return { ...marcarPagada(d, fin.finMes, fin.finAnio, hoy), pagadaCon: marca }; }
    if (sueltas.has(k)) { antes.deudas.push({ k, id: d.id, antes: foto(d) }); return { ...d, la: "", link: undefined, sinActivo: true }; }
    return d;
  });

  // 3. El activo sale de Patrimonio y lo que queda entra a «Capital disponible» del mismo titular.
  let inv = (user.inv || []).filter((a) => !(a && a.id === activoId));
  const cap = capitalDisponibleDe({ ...user, inv }, r.activo.owner);
  let capitalId = cap ? cap.id : null;
  if (r.disponible > 0.5) {
    if (cap) inv = inv.map((a) => (a.id === cap.id ? { ...a, va: num(a.va) + r.disponible, vc: num(a.vc) + r.disponible } : a));
    else {
      capitalId = idNuevo("capdisp", hoy);
      inv = [...inv, { id: capitalId, n: "Capital disponible", nombre: "Capital disponible", name: "Capital disponible", tp: "Cash", tipo: "Cash", va: r.disponible, vc: r.disponible, moneda: monedaBase(), owner: r.activo.owner || "", fiscalCode: fiscalCodeParaTipo("Cash", undefined, undefined), capitalDisponible: true, ig: [], gs: [] }];
    }
  }

  const hecho = {
    id: idNuevo("yp", hoy, 1), tipo: "venta", año: Y, mes: m, activoId, nombre: r.nombre, precio: r.precio, pagoDeudas: r.pagoDeudas, disponible: r.disponible,
    deudasPagadas: r.deudas.filter((d) => d.pagada).map((d) => ({ nombre: d.nombre, saldo: d.saldo })), deudasQueSiguen: r.deudas.filter((d) => !d.pagada).map((d) => ({ nombre: d.nombre, saldo: d.saldo })),
    cerrados: { ingresos: antes.ingresos.length, gastos: antes.gastos.length }, capitalId: r.disponible > 0.5 ? capitalId : null, capitalCreado: r.disponible > 0.5 && !cap,
    registradoEl: hoy.toISOString().slice(0, 10), antes,
  };
  return { cambios: { inv, ingresos, gas, deu, yaPaso: [...(user.yaPaso || []), hecho] }, hecho };
}

/** Lo que ya pasó en un año, lo más reciente primero. */
export const yaPasoDelAnio = (user = {}, año) => (user.yaPaso || []).filter((h) => h && Number(h.año) === Number(año)).slice().reverse();

/**
 * ¿Se puede deshacer una venta? No, si ya se usó parte de la plata que dejó (primero hay que deshacer esos usos) o si el
 * activo volvió a existir con el mismo id.
 * @returns {{ ok: true } | { ok: false, motivo: string }}
 */
export function sePuedeDeshacer(user = {}, hecho) {
  if (!hecho || hecho.tipo !== "venta") return { ok: false, motivo: "No es una venta." };
  if ((user.inv || []).some((a) => a && a.id === hecho.activoId)) return { ok: false, motivo: "Ese activo ya está otra vez en tu Patrimonio." };
  if (hecho.capitalId && num(hecho.disponible) > 0.5) {
    const cap = (user.inv || []).find((a) => a && a.id === hecho.capitalId);
    if (!cap || num(cap.va) < num(hecho.disponible) - 0.5) return { ok: false, motivo: "Ya usaste parte de esa plata. Para deshacer la venta, primero deshaz lo que hiciste con ella." };
  }
  return { ok: true };
}

/**
 * Deshace una venta: el activo vuelve a Patrimonio en su lugar, su renta, sus gastos y sus deudas quedan como estaban, y la
 * plata sale de «Capital disponible». Solo toca lo que la venta tocó: lo que la persona haya cambiado después se conserva.
 * @returns {{ cambios: { inv, ingresos, gas, deu, yaPaso } } | null}
 */
export function deshacerVenta(user = {}, hechoId) {
  const hecho = (user.yaPaso || []).find((h) => h && h.id === hechoId);
  if (!hecho || !sePuedeDeshacer(user, hecho).ok) return null;
  const a0 = hecho.antes || {};
  const es = (x, ref, k) => (ref.id != null ? x && x.id === ref.id : k === ref.k);
  const vuelve = (x, ant) => { const y = { ...x }; Object.entries(ant || {}).forEach(([c, v]) => { if (v === undefined) delete y[c]; else y[c] = v; }); return y; };
  const ingresos = (user.ingresos || []).map((x, k) => { const ref = (a0.ingresos || []).find((r) => es(x, r, k)); return ref ? vuelve(x, ref.antes) : x; });
  const gas = Object.fromEntries(Object.entries(gastosDe(user)).map(([cat, items]) => [cat, (items || []).map((g, idx) => { const ref = (a0.gastos || []).find((r) => r.cat === cat && es(g, r, idx)); return ref ? vuelve(g, ref.antes) : g; })]));
  const deu = deudasDe(user).map((d, k) => { const ref = (a0.deudas || []).find((r) => es(d, r, k)); return ref ? vuelve(d, ref.antes) : d; });
  let inv = (user.inv || []).slice();
  if (hecho.capitalId && num(hecho.disponible) > 0.5) {
    inv = inv.map((a) => (a && a.id === hecho.capitalId ? { ...a, va: Math.max(0, num(a.va) - num(hecho.disponible)), vc: Math.max(0, num(a.vc) - num(hecho.disponible)) } : a));
    // El «Capital disponible» que nació con esta venta y quedó en cero se va con ella.
    if (hecho.capitalCreado) inv = inv.filter((a) => !(a && a.id === hecho.capitalId && num(a.va) < 0.5));
  }
  if (a0.activo) { const pos = Math.min(inv.length, Math.max(0, num(a0.posicion))); inv = [...inv.slice(0, pos), a0.activo, ...inv.slice(pos)]; }
  return { cambios: { inv, ingresos, gas, deu, yaPaso: (user.yaPaso || []).filter((h) => h && h.id !== hechoId) } };
}
