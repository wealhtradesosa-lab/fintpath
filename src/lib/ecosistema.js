// 15-dic-2026 · Ecosistema de conexiones (Santiago: «una sección donde uno ve, a modo de nodos o flujos, cada activo con
// sus ingresos, gastos y deudas… lo que no tenga conexiones queda solo, pero desde ahí se puede conectar»; «qué ecosistema
// es rentable o sano y cuál no»).
//
// No calcula nada por su cuenta: arma la vista con lo que ya existe.
//   · Qué está conectado a qué  → mapaConexiones / cuentaDeActivo (conexiones.js)
//   · Cuánto rinde cada activo  → rentabilidadActivos (la misma cifra de Patrimonio)
//   · Lo suelto y cómo se conecta → alertasRed / resolverAlerta (red.js)
// Todo en pesos al año. Puro: sin React ni estado.
import { mapaConexiones, cuentaDeActivo } from "./conexiones.js";
import { rentabilidadActivos } from "./rentabilidadActivo.js";
import { inflacionGlobal } from "./metrics.js";
import { trmUsable } from "./trm.js";
import { red } from "./reglasDeducible.js";
import { alertasRed } from "./red.js";

export const VARA_DEFAULT = 10; // % al año: lo que la persona le pide a su plata. La cambia ella.
export const TOPE_NODOS = 7;    // por lado de un activo; el resto se agrupa en «Otros»

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const alAnio = (promedioMensual) => num(promedioMensual) * 12;

/** La vara de la persona (% al año). */
export function varaDe(user) {
  const v = Number(user?.ecosistema?.vara);
  return Number.isFinite(v) && v > 0 && v <= 100 ? v : VARA_DEFAULT;
}

/** Deja a la vista los más grandes y agrupa el resto, para que la red se pueda leer. */
function conTope(lista, tope = TOPE_NODOS) {
  const l = [...lista].sort((a, b) => b.anual - a.anual);
  if (l.length <= tope) return l;
  const resto = l.slice(tope - 1);
  return [...l.slice(0, tope - 1), { id: "otros", tipo: "otros", nombre: `Otros ${resto.length}`, anual: resto.reduce((t, x) => t + x.anual, 0), cuantos: resto.length }];
}

/**
 * @returns {{
 *   vara, inflacion, activos: Array, grupos: Array (los mismos activos, por dueño), sinConexion: Array, sueltos: Array, fuera: {entra, sale},
 *   totales: {entra, sale, deja, valor}, lecturas: Array, titulares: Array
 * }}
 * activos[]: { id, nombre, titularId, titular, valor, entra[], sale[], entraTodo[], saleTodo[], totalEntra, totalSale, deja,
 *              debes, pct, salud: "sano"|"vigilar"|"cuesta"|null, porConectar, pendienteTasa, conexiones }
 */
export function ecosistema(user = {}, cfg = {}) {
  const mapa = mapaConexiones(user, cfg), r = red(user), vara = varaDe(user), inflacion = inflacionGlobal(user?.inflacionPct);
  const trm = trmUsable(user?.trm);
  const valorDe = (a) => { const v = num(a.va ?? a.valor_actual ?? a.valor); return String(a.moneda || "").toUpperCase() === "USD" ? (trm == null ? 0 : v * trm) : v; };
  const inv = (user.inv || []).filter((a) => a && a.id && a.sim !== false);
  const sumAnual = (l, c = "mensual") => (l || []).reduce((t, x) => t + alAnio(x[c]), 0);

  const rentaAnual = {}, gastoAnual = {};
  inv.forEach((a) => { const m = mapa.activos[a.id]; if (!m) return; rentaAnual[a.id] = sumAnual(m.ingresos); gastoAnual[a.id] = sumAnual(m.gastos); });
  const rent = rentabilidadActivos(inv, { valor: valorDe, rentaAnual, gastoAnual, inflacion });
  const fila = Object.fromEntries([...rent.conDato, ...rent.sinDato].map((f) => [f.id, f]));

  // Lo suelto: lo mismo que ve la revisión de conexiones (respeta «Está bien así»).
  const sueltos = alertasRed(user).filter((x) => x.tipo === "suelto");
  const porConectarDe = {}; sueltos.forEach((x) => { if (x.sugiere) porConectarDe[x.sugiere] = (porConectarDe[x.sugiere] || 0) + 1; });

  const todos = inv.map((a) => {
    const c = cuentaDeActivo(mapa, a.id, valorDe(a));
    // Los montos del mapa ya son el promedio mensual del año (respetan frecuencia, vigencia y moneda): al año es por 12.
    const entraTodo = c.ingresos.map(({ key, nombre, mensual, pendienteTasa }) => ({ id: `i:${key}`, tipo: "ingreso", nombre, anual: alAnio(mensual), pendienteTasa: !!pendienteTasa }));
    const saleTodo = [
      ...c.gastos.map(({ key, nombre, mensual, pendienteTasa }) => ({ id: `g:${key}`, tipo: "gasto", nombre, anual: alAnio(mensual), pendienteTasa: !!pendienteTasa })),
      ...c.deudas.map(({ id, k, nombre, cuota, saldo, pendienteTasa }) => ({ id: `d:${id || k}`, tipo: "deuda", nombre, anual: alAnio(cuota), saldo: num(saldo), pendienteTasa: !!pendienteTasa })),
    ];
    const totalEntra = entraTodo.reduce((t, x) => t + x.anual, 0), totalSale = saleTodo.reduce((t, x) => t + x.anual, 0), deja = totalEntra - totalSale;
    const f = fila[a.id], pct = f && f.estado !== "sin_dato" && f.va > 0 ? f.pct : null;
    // Sano: rinde más que tu vara y se sostiene solo. Vigilar: se sostiene, pero rinde menos. Te cuesta: le sale más de lo que le entra.
    // Con cosas sueltas que parecen suyas no hay veredicto: la cuenta está incompleta y diría algo falso.
    const porConectar = porConectarDe[a.id] || 0;
    const salud = porConectar > 0 ? null : deja < -0.5 ? "cuesta" : pct == null ? null : pct >= vara ? "sano" : "vigilar";
    const o = a.owner ? r.titular[a.owner] : null;
    return {
      id: a.id, nombre: a.n || a.nombre || a.name || "Sin nombre", titularId: a.owner || "", titular: o ? o.name : a.owner === "na" ? "Exterior" : "Sin titular",
      valor: c.valor, entraTodo, saleTodo, entra: conTope(entraTodo), sale: conTope(saleTodo), totalEntra, totalSale, deja, debes: c.debes,
      pct, salud, porConectar, bajoInflacion: pct != null && pct < inflacion, pendienteTasa: c.pendienteTasa, conexiones: c.conexiones,
    };
  });
  const activos = todos.filter((a) => a.conexiones > 0).sort((a, b) => (b.totalEntra + b.totalSale) - (a.totalEntra + a.totalSale));
  const sinConexion = todos.filter((a) => a.conexiones === 0).sort((a, b) => b.valor - a.valor);

  // Lo que no es de un activo (un salario, el mercado, una tarjeta): no entra a la red, pero se dice cuánto es.
  const libres = (l) => (l || []).filter((x) => x.estado === "libre");
  const fuera = { entra: sumAnual(libres(mapa.ingresos)), sale: sumAnual(libres(mapa.gastos)) + sumAnual(libres(mapa.deudas), "cuota") };

  const totales = { entra: activos.reduce((t, a) => t + a.totalEntra, 0), sale: activos.reduce((t, a) => t + a.totalSale, 0), valor: todos.reduce((t, a) => t + a.valor, 0) };
  totales.deja = totales.entra - totales.sale;

  // Por dueño (Santiago: «los activos pertenecen a persona natural y a personas jurídicas… que también se ordenen de
  // acuerdo a la persona»): en el orden en que la persona tiene sus titulares; el exterior y lo sin titular, al final.
  const orden = [...r.owners.map((o) => o.id), "na", ""];
  const lugar = (id) => { const k = orden.indexOf(id || ""); return k < 0 ? orden.length : k; };
  const tipoDe = (id) => (id === "na" ? "exterior" : !id ? "sin-titular" : (r.titular[id] || {}).type === "juridica" ? "juridica" : "natural");
  const titulares = [...new Map(todos.map((a) => [a.titularId || "", { id: a.titularId || "", nombre: a.titular, tipo: tipoDe(a.titularId) }])).values()].sort((x, y) => lugar(x.id) - lugar(y.id));
  const grupos = titulares.map((t) => {
    const l = activos.filter((a) => (a.titularId || "") === t.id);
    const entra = l.reduce((s, a) => s + a.totalEntra, 0), sale = l.reduce((s, a) => s + a.totalSale, 0);
    return { ...t, activos: l, entra, sale, deja: entra - sale, valor: l.reduce((s, a) => s + a.valor, 0) };
  }).filter((g) => g.activos.length > 0);
  return { vara, inflacion, activos, grupos, sinConexion, sueltos, fuera, totales, lecturas: lecturas(activos, totales, vara), titulares };
}

/**
 * Lo que vería un experto, con las cifras de la red. Solo lecturas de los datos: ninguna es una recomendación.
 * → [{ tipo: "mejor"|"valor-quieto"|"dependencia"|"cuesta", ... }]
 */
export function lecturas(activos = [], totales = {}, vara = VARA_DEFAULT) {
  const out = [];
  const conPct = activos.filter((a) => a.pct != null && a.valor > 0);
  if (conPct.length >= 2) { const m = [...conPct].sort((a, b) => b.pct - a.pct)[0]; if (m.pct > 0) out.push({ tipo: "mejor", activo: m.nombre, activoId: m.id, pct: m.pct, sobreVara: m.pct >= vara, vara }); }
  if (totales.valor > 0 && totales.entra > 0 && activos.length >= 2) {
    const q = activos.map((a) => ({ a, pv: (a.valor / totales.valor) * 100, pe: (a.totalEntra / totales.entra) * 100 })).filter((x) => x.pv >= 30 && x.pv - x.pe >= 20).sort((x, y) => (y.pv - y.pe) - (x.pv - x.pe))[0];
    if (q) out.push({ tipo: "valor-quieto", activo: q.a.nombre, activoId: q.a.id, pctValor: q.pv, pctEntra: q.pe });
  }
  if (totales.entra > 0) {
    let mayor = null;
    activos.forEach((a) => a.entraTodo.forEach((i) => { if (!mayor || i.anual > mayor.anual) mayor = { ...i, activoId: a.id }; }));
    const n = activos.reduce((t, a) => t + a.entraTodo.length, 0);
    if (mayor && n >= 2 && mayor.anual / totales.entra >= 0.4) out.push({ tipo: "dependencia", ingreso: mayor.nombre, activoId: mayor.activoId, pct: (mayor.anual / totales.entra) * 100 });
  }
  const cuestan = activos.filter((a) => a.salud === "cuesta").sort((a, b) => a.deja - b.deja);
  if (cuestan.length) out.push({ tipo: "cuesta", activo: cuestan[0].nombre, activoId: cuestan[0].id, sinIngresos: cuestan[0].totalEntra < 0.5, sale: cuestan[0].totalSale, falta: -cuestan[0].deja, otros: cuestan.length - 1 });
  return out;
}

/**
 * Geometría de la red de un activo (columna de entradas → activo → columna de salidas), para dibujarla.
 * Devuelve posiciones en px dentro de una banda de alto `alto`; las líneas llegan apiladas al borde del activo.
 * o: { ancho, anchoNodo, anchoActivo, altoNodo, altoActivo, paso, grosor(anual) }
 */
export function geometriaActivo(a, o) {
  const { ancho, anchoNodo, anchoActivo, altoNodo, altoActivo, paso, grosor } = o;
  const nE = a.entra.length, nS = a.sale.length, filas = Math.max(nE, nS, 1);
  const alto = Math.max(altoActivo, filas * paso - (paso - altoNodo));
  const cy = alto / 2, xA = Math.round((ancho - anchoActivo) / 2), xS = ancho - anchoNodo;
  const curva = (x1, y1, x2, y2) => { const c = (x2 - x1) / 2; return `M ${x1} ${y1.toFixed(1)} C ${(x1 + c).toFixed(0)} ${y1.toFixed(1)}, ${(x2 - c).toFixed(0)} ${y2.toFixed(1)}, ${x2} ${y2.toFixed(1)}`; };
  const lado = (items, entra) => {
    const ts = items.map((x) => grosor(x.anual)), total = ts.reduce((t, v) => t + v, 0) + 3 * Math.max(0, items.length - 1);
    let borde = cy - Math.min(total, altoActivo - 16) / 2;
    const escala = total > altoActivo - 16 ? (altoActivo - 16) / total : 1; // muchas líneas: se aprietan para caber en el borde del activo
    return items.map((x, i) => {
      const y = cy + (i - (items.length - 1) / 2) * paso, t = ts[i], yb = borde + (t * escala) / 2;
      borde += (t + 3) * escala;
      return { ...x, x: entra ? 0 : xS, y: Math.round(y - altoNodo / 2), grosor: t, d: entra ? curva(anchoNodo, y, xA, yb) : curva(xA + anchoActivo, yb, xS, y) };
    });
  };
  return { alto, activo: { x: xA, y: Math.round(cy - altoActivo / 2) }, entra: lado(a.entra, true), sale: lado(a.sale, false) };
}
