// ═══════════════════════════════════════════════════════════════════════════
// lecturaDelAnio.js — Tus datos, leídos para el año en curso.
//
// 1-ene-2027. Dos cosas que la persona ya escribió y que el año en curso no tenía en cuenta:
//   · La fecha de fin de un ingreso o un gasto («¿tiene fecha de fin?»). Santiago, con captura de Ingresos: «puse que [un
//     ingreso] deja de recibirse a partir de [un mes], pero no dice nada en el ítem».
//   · La venta (o el vencimiento) de un activo escrita en Patrimonio. Santiago: «si [un activo] puse que se venda en agosto,
//     ¿por qué no se ve que pare de generar ingreso en agosto?… esto aquí es más a lo que viene».
// Hasta hoy eso solo lo leían los planes («Año entrante», «Próximos 10 años»): en Ingresos, Gastos, Deudas y el resultado
// del año en curso todo seguía contando los 12 meses.
//
// Regla de la venta (la misma de «Año entrante», lib/ventaEnAnio.js): desde el mes de la venta dejan de contar la renta y
// los gastos conectados a ese activo, y la cuota de su deuda si la venta alcanza para pagarla completa.
//
// Nada de esto se guarda ni cambia tus datos. paraLeerElAnio devuelve una COPIA para leer donde:
//   · cada ingreso o gasto con fecha de fin lleva `_delAnio` (su fecha de fin cuenta), y
//   · cada renglón conectado a un activo que se vende lleva `_seVende` (con la fecha de esa venta).
// El motor del flujo (flowHelpers.finDe) respeta esas marcas. Sin ellas un renglón va completo, como siempre: por eso los
// escenarios reciben los datos SIN marcas. Ahí cada renglón es la base entera, y es el escenario el que decide cuándo se
// acaba o se vende (y puede decir «sigue» o «no lo vendo»). sinMarcasDeLectura las quita de cualquier cosa que vaya a
// guardarse. Funciones puras, sin React.
// ═══════════════════════════════════════════════════════════════════════════
import { cuentaDeVenta } from "./ventaEnAnio.js";
import { claseDeActivo } from "./taxonomiaActivos.js";
import { esUS } from "./region.js";
import { TRM_PROVISIONAL, trmUsable } from "./trm.js";

const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const aBase = (moneda, trm) => {
  const t = trmUsable(trm) ?? TRM_PROVISIONAL;
  if (!esUS()) return String(moneda || "").toUpperCase() === "USD" ? t : 1;
  return String(moneda || "").toUpperCase() === "COP" && t > 1 ? 1 / t : 1;
};
const gastosDe = (user) => (user && (user.gas || user.gastos)) || {};
const deudasDe = (user) => (user && (user.deu || user.deudas)) || [];

/**
 * Las ventas y los vencimientos escritos en Patrimonio, cada uno con su fecha, lo que paga y lo que deja.
 * Un activo apagado del simulador no cuenta (igual que en «Año entrante»). Sin mes escrito: una venta cuenta desde enero y
 * un vencimiento en diciembre (lo mismo que muestra la ficha y que usa «Año entrante»).
 * @returns {Array<{ activoId, nombre, tipo: "vende" | "vence", anio, mes, sinMes, precio, valorHoy, apagaLoConectado,
 *                   deudas: object[], pagoDeudas: number, disponible: number }>}
 */
export function ventasPlaneadas(user = {}) {
  const trm = user.trm, deudas = deudasDe(user);
  return (user.inv || []).filter((a) => a && a.id != null && a.sim !== false).map((a) => {
    const vence = num(a.venceAnio) > 0;
    const anio = Math.round(num(vence ? a.venceAnio : a.ventaAnio));
    if (!(anio > 0)) return null;
    const escritoMes = Math.round(num(vence ? a.venceMes : a.ventaMes)), sinMes = !(escritoMes >= 1 && escritoMes <= 12);
    const mes = sinMes ? (vence ? 12 : 1) : escritoMes;
    const valorHoy = num(a.va) * aBase(a.moneda, trm);
    const liquidez = claseDeActivo(a.tp || a.tipo).clase === "liquidez";
    // El precio estimado se escribe en la moneda base. Lo que vence devuelve su valor. Del efectivo no sale más de lo que hay.
    const escrito = !vence && num(a.ventaPrecio) > 0 ? num(a.ventaPrecio) : valorHoy;
    const precio = liquidez && valorHoy > 0 ? Math.min(escrito, valorHoy) : escrito;
    const conectadas = deudas.map((d, k) => ({ d, k })).filter(({ d }) => d && (d.la || d.link) === a.id && d.sim !== false && d.pagada !== true && num(d.mt) > 0)
      .map(({ d, k }) => ({ key: k, k, id: d.id, nombre: d.n || d.nombre || "Deuda", saldoHoy: num(d.mt) * aBase(d.moneda, trm) }));
    const cuenta = cuentaDeVenta(conectadas, precio, mes, []);
    return {
      activoId: a.id, nombre: a.n || a.nombre || a.name || "Activo", tipo: vence ? "vence" : "vende", anio, mes, sinMes, precio, valorHoy,
      // Usar una parte del efectivo no apaga lo que tiene conectado (sus intereses siguen); usarlo todo, sí.
      apagaLoConectado: !liquidez || precio >= valorHoy - 1,
      deudas: cuenta.deudas, pagoDeudas: cuenta.pagoDeudas, disponible: cuenta.disponible,
    };
  }).filter(Boolean);
}

const MARCAS = ["_seVende", "_delAnio"];
const sinMarca = (x) => { if (!x || typeof x !== "object" || !MARCAS.some((m) => m in x)) return x; const { _seVende, _delAnio, ...resto } = x; return resto; };
const listaSin = (l) => { if (!Array.isArray(l)) return l; let cambio = false; const out = l.map((x) => { const y = sinMarca(x); if (y !== x) cambio = true; return y; }); return cambio ? out : l; };
const gasSin = (gas) => {
  if (!gas || typeof gas !== "object") return gas;
  let cambio = false; const out = {};
  Object.entries(gas).forEach(([cat, items]) => { const l = listaSin(items); if (l !== items) cambio = true; out[cat] = l; });
  return cambio ? out : gas;
};

/**
 * Quita las marcas de lectura de todo lo que va a guardarse. Solo sirven para leer: si una pantalla devuelve una lista con
 * renglones marcados (por ejemplo al editar otro renglón de la misma lista), aquí se limpia.
 * Devuelve el MISMO objeto si no había nada que quitar.
 */
export function sinMarcasDeLectura(user) {
  if (!user || typeof user !== "object") return user;
  const limpio = {};
  ["ingresos", "deu", "deudas"].forEach((k) => { if (Array.isArray(user[k])) { const l = listaSin(user[k]); if (l !== user[k]) limpio[k] = l; } });
  ["gas", "gastos"].forEach((k) => { if (user[k] && typeof user[k] === "object") { const g = gasSin(user[k]); if (g !== user[k]) limpio[k] = g; } });
  if (!Object.keys(limpio).length && !("_ventasPlan" in user)) return user;
  const { _ventasPlan, ...resto } = user;
  return { ...resto, ...limpio };
}

/**
 * Tus datos para LEER el año en curso. Lo que cambia frente a lo guardado:
 *   · cada ingreso o gasto con fecha de fin lleva `_delAnio` (el motor deja de contarlo después de esa fecha);
 *   · cada ingreso y gasto conectado a un activo que se vende (o vence), y cada deuda que esa venta paga, lleva `_seVende`;
 *   · la lista de ventas va en `_ventasPlan`.
 * Lo demás es exactamente lo mismo (mismas referencias). Si no hay nada que marcar, devuelve los datos tal cual.
 */
export function paraLeerElAnio(userCrudo) {
  const user = sinMarcasDeLectura(userCrudo);
  if (!user || typeof user !== "object") return user;
  const ventas = ventasPlaneadas(user);
  const marcaDe = (v, extra) => ({ activoId: v.activoId, activo: v.nombre, tipo: v.tipo, anio: v.anio, mes: v.mes, ...(v.sinMes ? { sinMes: true } : {}), ...extra });
  const porActivo = new Map(ventas.filter((v) => v.apagaLoConectado).map((v) => [v.activoId, v]));
  const deudaPagada = new Map(ventas.flatMap((v) => v.deudas.filter((d) => d.pagada).map((d) => [d.k, v])));
  const marcar = (x) => {
    if (!x || typeof x !== "object") return x;
    const v = x.activoId != null ? porActivo.get(x.activoId) : null, conFin = Number(x.finAnio) > 0;
    return v || conFin ? { ...x, ...(conFin ? { _delAnio: true } : {}), ...(v ? { _seVende: marcaDe(v) } : {}) } : x;
  };
  const lista = (l) => { if (!Array.isArray(l)) return l; let cambio = false; const out = l.map((x) => { const y = marcar(x); if (y !== x) cambio = true; return y; }); return cambio ? out : l; };
  const ingresos = lista(user.ingresos);
  const gasCrudo = gastosDe(user); let gasCambio = false; const gasOut = {};
  Object.entries(gasCrudo).forEach(([cat, items]) => { const l = lista(items); if (l !== items) gasCambio = true; gasOut[cat] = l; });
  const deudas = deudasDe(user); let deuCambio = false;
  const deu = deudas.map((d, k) => { const v = deudaPagada.get(k); if (!v) return d; deuCambio = true; return { ...d, _seVende: marcaDe(v, { paga: true }) }; });
  if (ingresos === user.ingresos && !gasCambio && !deuCambio && !ventas.length) return user;
  const claveGas = user.gas ? "gas" : user.gastos ? "gastos" : "gas", claveDeu = user.deu ? "deu" : user.deudas ? "deudas" : "deu";
  return { ...user, ingresos, ...(gasCambio ? { [claveGas]: gasOut } : {}), ...(deuCambio ? { [claveDeu]: deu } : {}), ...(ventas.length ? { _ventasPlan: ventas } : {}) };
}

/** Las ventas y vencimientos que caen en un año, en orden de mes (para decirlas en el resultado de ese año). */
export const ventasDelAnioEscritas = (user = {}, año) => ((user && user._ventasPlan) || ventasPlaneadas(user)).filter((v) => v.anio === Number(año)).sort((a, b) => a.mes - b.mes);
