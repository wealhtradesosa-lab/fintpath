// ════════════════════════════════════════════════════════════════════════════
// Conexiones de un activo (9-dic-2026, Santiago: "uno casi que debería poder abrir el activo y ver qué conexiones tiene con
// ingresos, deudas o gastos; así el sistema asocia y entiende"). Qué ingresos, gastos y deudas están unidos al activo, cuándo
// cuentan, y qué cosas sueltas parecen ser suyas (para conectarlas con un toque). Primer paso de «Conexiones del patrimonio».
// ════════════════════════════════════════════════════════════════════════════
import { sugerirVinculados, sugerirActivoDeDeuda, claveIngreso, claveGasto } from "./futuro10.js";
import { montoPromedioMensual } from "./flowHelpers.js";

const MES = ["", "ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const sinAnios = (x) => ({ ...x, desdeAnio: undefined, hastaAnio: undefined, finAnio: undefined, finMes: undefined });

/** Cuándo cuenta un ingreso o gasto, en palabras: «desde 2027 · no termina», «desde hoy · hasta dic 2030», «solo mar–jun». */
export function cuandoCuenta(x = {}, hoy = new Date().getFullYear()) {
  const p = [];
  const d = Number(x.desdeAnio) || 0, f = Number(x.finAnio) || 0;
  p.push(d > hoy ? `desde ${d}` : "desde hoy");
  p.push(f > 0 ? `hasta ${MES[Number(x.finMes) || 12]} ${f}` : "no termina");
  const dm = Number(x.desdeMes) || 1, hm = Number(x.hastaMes) || 12;
  if (dm !== 1 || hm !== 12) p.push(`solo ${MES[dm]}–${MES[hm]}`);
  if (x.frecuencia === "anual") p.push("una vez al año");
  return p.join(" · ");
}

/**
 * @returns {{ ingresos, gastos, deudas, sueltos: { ingresos, gastos, deudas } }}
 * ingresos/gastos: { k | cat+idx, nombre, mensual, moneda, cuando, apagado, dePatrimonio }; deudas: { k, nombre, cuota, saldo, moneda }.
 */
export function conexionesActivo(user = {}, deudas = [], activoId) {
  const out = { ingresos: [], gastos: [], deudas: [], sueltos: { ingresos: [], gastos: [], deudas: [] } };
  if (!activoId) return out;
  const ing = user.ingresos || [], gas = user.gas || user.gastos || {}, inv = user.inv || [];
  ing.forEach((i, k) => { if (i && i.activoId === activoId) out.ingresos.push({ k, nombre: i.nombre || i.categoria || "Ingreso", mensual: montoPromedioMensual(sinAnios(i)), moneda: i.moneda || "COP", cuando: cuandoCuenta(i), desdeAnio: Number(i.desdeAnio) || "", apagado: i.sim === false, dePatrimonio: !!i.desdePatrimonio }); });
  Object.entries(gas).forEach(([cat, items]) => (items || []).forEach((g, idx) => { if (g && g.activoId === activoId) out.gastos.push({ cat, idx, nombre: g.c || g.n || g.nombre || cat, mensual: montoPromedioMensual(sinAnios(g)), moneda: g.moneda || "COP", cuando: cuandoCuenta(g), desdeAnio: Number(g.desdeAnio) || "", apagado: g.sim === false, dePatrimonio: !!g.desdePatrimonio }); }));
  // 30-dic-2026: una deuda marcada como pagada ya no cuenta como deuda del activo (lib/deudaPagada.js).
  (deudas || []).forEach((d, k) => { if (d && !d.pagada && (d.la || d.link) === activoId) out.deudas.push({ k, nombre: d.n || d.nombre || "Deuda", cuota: Number(d.pg ?? d.pago) || 0, saldo: Number(d.mt ?? d.monto) || 0, moneda: d.moneda || "COP" }); });
  // Sueltos que por el nombre parecen de este activo (la misma regla que usa Mi futuro para «¿qué se va con la venta?»).
  const sug = sugerirVinculados(user, activoId);
  const kIng = Object.fromEntries(ing.map((_, k) => [claveIngreso(ing, k), k]));
  const kGas = {}; Object.entries(gas).forEach(([cat, items]) => (items || []).forEach((_, idx) => { kGas[claveGasto(cat, items, idx)] = { cat, idx }; }));
  sug.ingresos.filter((x) => x.sugerido && kIng[x.key] != null).forEach((x) => out.sueltos.ingresos.push({ k: kIng[x.key], nombre: x.nombre, mensual: x.mensual, moneda: x.moneda || "COP" }));
  sug.gastos.filter((x) => x.sugerido && kGas[x.key]).forEach((x) => out.sueltos.gastos.push({ ...kGas[x.key], nombre: x.nombre, mensual: x.mensual, moneda: x.moneda || "COP" }));
  const existe = new Set(inv.filter(Boolean).map((a) => a.id));
  (deudas || []).forEach((d, k) => { const l = d && (d.la || d.link); if (!d || (l && existe.has(l)) || d.sinActivo) return;
    if (sugerirActivoDeDeuda(d.n || d.nombre, inv) === activoId) out.sueltos.deudas.push({ k, nombre: d.n || d.nombre || "Deuda", cuota: Number(d.pg ?? d.pago) || 0, saldo: Number(d.mt ?? d.monto) || 0, moneda: d.moneda || "COP" }); });
  return out;
}

/**
 * 9-dic-2026 (Santiago: "donde sea uno esté, por ejemplo en activos, me permita relacionar un gasto existente o un ingreso
 * existente, y poner fechas de inicio"). Todo lo que se puede conectar a este activo, no solo lo que se parece por el nombre:
 * lo suelto y lo que hoy está en otro activo (dice en cuál). Lo apagado también sale, marcado.
 */
export function disponiblesParaConectar(user = {}, deudas = [], activoId) {
  const out = { ingresos: [], gastos: [], deudas: [] };
  if (!activoId) return out;
  const inv = user.inv || [], nombreDe = Object.fromEntries(inv.filter(Boolean).map((a) => [a.id, a.n || a.nombre || "otro activo"]));
  const dondeEsta = (id) => (id && nombreDe[id] ? `hoy en ${nombreDe[id]}` : "");
  (user.ingresos || []).forEach((i, k) => { if (i && i.activoId !== activoId && !i.desdePatrimonio) out.ingresos.push({ k, nombre: i.nombre || i.categoria || "Ingreso", mensual: montoPromedioMensual(sinAnios(i)), moneda: i.moneda || "COP", donde: dondeEsta(i.activoId), apagado: i.sim === false }); });
  Object.entries(user.gas || user.gastos || {}).forEach(([cat, items]) => (items || []).forEach((g, idx) => { if (g && g.activoId !== activoId && !g.desdePatrimonio) out.gastos.push({ cat, idx, nombre: g.c || g.n || g.nombre || cat, mensual: montoPromedioMensual(sinAnios(g)), moneda: g.moneda || "COP", donde: dondeEsta(g.activoId), apagado: g.sim === false }); }));
  (deudas || []).forEach((d, k) => { const l = d && (d.la || d.link); if (d && l !== activoId && !d.pagada) out.deudas.push({ k, nombre: d.n || d.nombre || "Deuda", cuota: Number(d.pg ?? d.pago) || 0, moneda: d.moneda || "COP", donde: dondeEsta(l) }); });
  return out;
}

export { conectar, fijarInicio } from "./planActivo.js";
