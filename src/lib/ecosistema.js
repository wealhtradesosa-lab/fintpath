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
import { inflacionGlobal, tipoActivo, TIPOS_FINANCIEROS } from "./metrics.js";
import { trmUsable } from "./trm.js";
import { empiezaDespues, montoPromedioMensual } from "./flowHelpers.js";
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
 *   vara, inflacion, activos: Array, grupos: Array (cada dueño con sus activos en la red, sus activos quietos y lo «directo»),
 *   sinConexion: Array, sueltos: Array, fuera: {entra, sale} (la suma de lo directo),
 *   totales: {entra, sale, deja, valor} (solo lo que pasa por los activos), lecturas: Array, titulares: Array,
 *   resumen: { total, porTitular: { id: … } } — cuánto suma todo: { activos, nActivos, crece, deudas, nDeudas, neto, ingresos,
 *              nIngresos, gastos, nGastos, cuotas, queda, sinConectar }
 * }}
 * activos[]: { id, nombre, titularId, titular, valor, entra[], sale[], entraTodo[], saleTodo[], totalEntra, totalSale, deja,
 *              debes, pct, salud: "sano"|"vigilar"|"cuesta"|"uso"|null, porConectar, deUso, financiero, reinvierte, valoriza, crece (lo que se
 *              queda en el activo al año), cuenta: {renta, gastos, valorizacion, valor} (las piezas de «rinde») | null,
 *              futuro: [{desde, entra, sale}] | null (lo conectado que empieza en un año futuro, por año: hoy no cuenta),
 *              pendienteTasa, conexiones }
 * sinConexion[]: activos sin movimiento ni datos de rendimiento (en cada grupo van como `quietos`).
 */
export function ecosistema(user = {}, cfg = {}) {
  const mapa = mapaConexiones(user, cfg), r = red(user), vara = varaDe(user), inflacion = inflacionGlobal(user?.inflacionPct);
  const trm = trmUsable(user?.trm);
  const valorDe = (a) => { const v = num(a.va ?? a.valor_actual ?? a.valor); return String(a.moneda || "").toUpperCase() === "USD" ? (trm == null ? 0 : v * trm) : v; };
  const inv = (user.inv || []).filter((a) => a && a.id && a.sim !== false);
  const sumAnual = (l, c = "mensual") => (l || []).reduce((t, x) => t + alAnio(x[c]), 0);

  const rentaAnual = {}, gastoAnual = {}, conIngreso = {};
  inv.forEach((a) => { const m = mapa.activos[a.id]; if (!m) return; rentaAnual[a.id] = sumAnual(m.ingresos); gastoAnual[a.id] = sumAnual(m.gastos); conIngreso[a.id] = (m.ingresos || []).length > 0; });
  const rent = rentabilidadActivos(inv, { valor: valorDe, rentaAnual, gastoAnual, conIngreso, inflacion });

  // Hoy es hoy (Santiago, 15-dic-2026: «el ecosistema debería mostrar flujo hoy, no lo proyectado»). Lo que empieza en un
  // año futuro —la renta de una bodega que aún no se construye, un crédito que se va a sacar— no fluye todavía: no suma
  // en nada de hoy y se muestra aparte, con el año en que empieza y lo que traerá.
  const gasU = user.gastos || user.gas || {};
  const crudoDe = { ingreso: (x) => (user.ingresos || [])[x.k], gasto: (x) => (gasU[x.cat] || [])[x.idx], deuda: (x) => (user.deu || [])[x.k] };
  const enPesos = (monto, crudo) => (String(crudo.moneda || "").toUpperCase() === "USD" ? (trm == null ? 0 : monto * trm) : monto);
  const aFuturo = (item, x) => {
    const crudo = crudoDe[item](x);
    if (!crudo || !empiezaDespues(crudo)) return null;
    const alMes = item === "deuda" ? num(crudo.pg ?? crudo.pago) : montoPromedioMensual({ ...crudo, desdeAnio: undefined, hastaAnio: undefined, finAnio: undefined, finMes: undefined });
    return { desde: Number(crudo.desdeAnio), anualFuturo: alAnio(enPesos(alMes, crudo)), ...(item === "deuda" ? { saldoFuturo: enPesos(num(crudo.mt ?? crudo.saldo), crudo) } : {}) };
  };
  const fila = Object.fromEntries([...rent.conDato, ...rent.sinDato].map((f) => [f.id, f]));

  // Lo suelto: lo mismo que ve la revisión de conexiones (respeta «Está bien así»).
  const sueltos = alertasRed(user).filter((x) => x.tipo === "suelto");
  const porConectarDe = {}; sueltos.forEach((x) => { if (x.sugiere) porConectarDe[x.sugiere] = (porConectarDe[x.sugiere] || 0) + 1; });

  // De quién es cada cosa: un titular que existe, el exterior («na»), o nadie todavía.
  const dueno = (o) => (o && (r.titular[o] || o === "na") ? o : "");

  const todos = inv.map((a) => {
    const c = cuentaDeActivo(mapa, a.id, valorDe(a));
    // Los montos del mapa ya son el promedio mensual del año (respetan frecuencia, vigencia y moneda): al año es por 12.
    const entraTodo = c.ingresos.map((x) => { const { key, nombre, mensual, pendienteTasa } = x; return { id: `i:${key}`, tipo: "ingreso", nombre, anual: alAnio(mensual), pendienteTasa: !!pendienteTasa, ...aFuturo("ingreso", x) }; });
    const saleTodo = [
      ...c.gastos.map((x) => { const { key, nombre, mensual, pendienteTasa } = x; return { id: `g:${key}`, tipo: "gasto", nombre, anual: alAnio(mensual), pendienteTasa: !!pendienteTasa, ...aFuturo("gasto", x) }; }),
      // Una deuda que todavía no se tiene no cobra cuota ni se debe hoy.
      ...c.deudas.map((x) => { const { id, k, nombre, cuota, saldo, pendienteTasa } = x, fut = aFuturo("deuda", x); return { id: `d:${id || k}`, tipo: "deuda", nombre, anual: fut ? 0 : alAnio(cuota), saldo: fut ? 0 : num(saldo), pendienteTasa: !!pendienteTasa, ...fut }; }),
    ];
    const despues = [...entraTodo, ...saleTodo].filter((n) => n.desde);
    // Lo que entra y lo que sale pueden empezar en años distintos (el crédito en 2028, la renta en 2029): una etapa por año.
    const porAnio = {};
    despues.forEach((n) => { const e = (porAnio[n.desde] = porAnio[n.desde] || { desde: n.desde, entra: 0, sale: 0 }); e[n.tipo === "ingreso" ? "entra" : "sale"] += n.anualFuturo || 0; });
    const futuro = despues.length ? Object.values(porAnio).sort((x, y) => x.desde - y.desde) : null;
    const totalEntra = entraTodo.reduce((t, x) => t + x.anual, 0), totalSale = saleTodo.reduce((t, x) => t + x.anual, 0), deja = totalEntra - totalSale;
    const f = fila[a.id], pct = f && f.estado !== "sin_dato" && f.va > 0 ? f.pct : null;
    // Sano: rinde más que tu vara y se sostiene solo. Vigilar: se sostiene, pero rinde menos. Te cuesta: le sale más de lo que le entra.
    // Con cosas sueltas que parecen suyas no hay veredicto: la cuenta está incompleta y diría algo falso.
    const porConectar = porConectarDe[a.id] || 0;
    // Un carro es de uso: cuesta, y no se mide contra la vara.
    const deUso = (a.tp || a.tipo) === "Vehículo";
    // Lo que rinde tiene dos destinos (Santiago, 15-dic-2026: «puede generar rendimiento o ingreso, que puede ser de renta o
    // de reinversión… inversiones como Ledger, IBKR, que generan rendimientos pero se reinvierten»): lo que llega a la persona
    // es un ingreso conectado; lo que se queda en el activo —el rendimiento de su ficha que no sale como ingreso, y lo que
    // se valoriza— crece adentro. Un activo sin nada conectado puede estar rindiendo así.
    const reinvierte = f && !(rentaAnual[a.id] > 0.5) ? Math.max(0, num(f.renta)) : 0;
    const valoriza = f ? num(f.valorizacion) : 0;
    const crece = reinvierte + valoriza;
    // «Reinvertir» es de una inversión financiera (acciones, un fondo, cripto). Un lote o una participación en un negocio
    // con tasa en su ficha crecen, pero no reinvierten: se dice distinto.
    const financiero = TIPOS_FINANCIEROS.has(tipoActivo(a));
    const salud = porConectar > 0 ? null : deUso ? "uso" : deja < -0.5 ? "cuesta" : pct == null ? null : pct >= vara ? "sano" : "vigilar";
    const titularId = dueno(a.owner), o = r.titular[titularId];
    return {
      id: a.id, nombre: a.n || a.nombre || a.name || "Sin nombre", titularId, titular: o ? o.name : titularId === "na" ? "Exterior" : "Sin titular",
      valor: c.valor, entraTodo, saleTodo, entra: conTope(entraTodo), sale: conTope(saleTodo), totalEntra, totalSale, deja, futuro,
      debes: saleTodo.reduce((t, n) => t + (n.saldo || 0), 0),
      // De dónde sale «rinde» (Santiago, 15-dic-2026: «¿por qué dice que renta 29 % al año? eso no me cuadra, ¿de dónde saca
      // eso?»): las piezas de la cuenta viajan con el activo, para decirlas en pantalla. Es la misma cuenta de Patrimonio.
      cuenta: pct == null ? null : { renta: num(f.renta), gastos: num(f.gastos), valorizacion: num(f.valorizacion), valor: num(f.va) },
      pct, salud, porConectar, deUso, financiero, reinvierte, valoriza, crece, bajoInflacion: pct != null && pct < inflacion, pendienteTasa: c.pendienteTasa, conexiones: c.conexiones,
    };
  });
  // En la red va todo activo que mueve plata o que rinde; aparte quedan solo los que no tienen ningún dato de rendimiento.
  const enRed = (a) => a.conexiones > 0 || Math.abs(a.crece) > 0.5;
  const activos = todos.filter(enRed).sort((a, b) => (b.totalEntra + b.totalSale) - (a.totalEntra + a.totalSale) || b.valor - a.valor);
  const sinConexion = todos.filter((a) => !enRed(a)).sort((a, b) => b.valor - a.valor);

  // Cada ingreso, gasto y deuda encendido queda en un solo lugar: en su activo, en la bandeja «Sin conectar», o directo
  // a nombre de su dueño. Así la suma de todo cuadra con lo que se ve, sin contar nada dos veces.
  // Lo que no es de un activo (un salario, la nómina, el mercado, una tarjeta) es de su dueño directamente
  // (Santiago, 15-dic-2026: «son gastos inherentes a la sociedad o persona… uno aquí debería ver qué gastos o egresos son
  // para esa sociedad»). Cada titular tiene su fila «directo», con lo que entra y sale a su nombre sin pasar por un activo.
  const duenoDeActivo = Object.fromEntries(todos.map((a) => [a.id, a.titularId]));
  const enBandeja = new Set(sueltos.map((x) => `${x.item}:${x.ref.cat != null ? `${x.ref.cat}/${x.ref.idx}` : x.ref.k}`));
  const partidas = [
    ...mapa.ingresos.map((x) => ({ ...x, item: "ingreso", llave: `ingreso:${x.k}`, nodo: `i:${x.key}`, propio: ((user.ingresos || [])[x.k] || {}).owner })),
    ...mapa.gastos.map((x) => ({ ...x, item: "gasto", llave: `gasto:${x.cat}/${x.idx}`, nodo: `g:${x.key}`, propio: ((gasU[x.cat] || [])[x.idx] || {}).owner })),
    ...mapa.deudas.map((x) => ({ ...x, item: "deuda", llave: `deuda:${x.k}`, nodo: `d:${x.id || x.k}`, propio: ((user.deu || [])[x.k] || {}).owner })),
  ].map((p) => {
    const { item, mensual, cuota, saldo, activoId, llave, propio } = p; // los montos del mapa son el promedio mensual del año
    const lugar = activoId && activoId in duenoDeActivo ? "activo" : enBandeja.has(llave) ? "bandeja" : "directo";
    const fut = aFuturo(item, p); // lo que empieza después: hoy vale cero, también la cuota y el saldo de una deuda futura
    return { ...p, lugar, titularId: lugar === "activo" ? duenoDeActivo[activoId] : dueno(propio), anual: fut ? 0 : alAnio(item === "deuda" ? cuota : mensual), saldo: item === "deuda" && !fut ? num(saldo) : 0, ...fut };
  });

  const directoDe = {};
  partidas.filter((p) => p.lugar === "directo" && (p.anual > 0.5 || p.saldo > 0.5 || p.pendienteTasa || p.desde)).forEach((p) => {
    const d = (directoDe[p.titularId] = directoDe[p.titularId] || { entraTodo: [], saleTodo: [] });
    d[p.item === "ingreso" ? "entraTodo" : "saleTodo"].push({ id: p.nodo, tipo: p.item, nombre: p.nombre, anual: p.anual, ...(p.item === "deuda" ? { saldo: p.saldo } : {}), pendienteTasa: !!p.pendienteTasa, ...(p.desde ? { desde: p.desde, anualFuturo: p.anualFuturo } : {}) });
  });
  Object.values(directoDe).forEach((d) => {
    d.entra = conTope(d.entraTodo); d.sale = conTope(d.saleTodo);
    d.totalEntra = d.entraTodo.reduce((t, x) => t + x.anual, 0); d.totalSale = d.saleTodo.reduce((t, x) => t + x.anual, 0); d.deja = d.totalEntra - d.totalSale;
  });
  const fuera = { entra: Object.values(directoDe).reduce((t, d) => t + d.totalEntra, 0), sale: Object.values(directoDe).reduce((t, d) => t + d.totalSale, 0) };

  // Cuánto suma todo (Santiago, 15-dic-2026: «ese ecosistema tiene un valor: cuánto suma en activos, cuánto en ingresos,
  // cuánto en gastos y deudas; eso sería muy bueno verlo»). Dos cuentas distintas, que no se mezclan:
  //   lo que tienes hoy       → activos − deudas (saldo) = patrimonio neto
  //   lo que se mueve al año  → ingresos − gastos − cuotas de deudas = lo que queda (sin el impuesto de renta, que no es un gasto escrito)
  //   y aparte, lo que crece adentro de los activos (se reinvierte o se valoriza): no llega al bolsillo, así que no entra en «queda».
  const cero = () => ({ activos: 0, nActivos: 0, crece: 0, deudas: 0, nDeudas: 0, ingresos: 0, nIngresos: 0, gastos: 0, nGastos: 0, cuotas: 0, sinConectar: 0 });
  const total = cero(), porTitular = {};
  const anota = (id, f) => { f(total); f((porTitular[id] = porTitular[id] || cero())); };
  todos.forEach((a) => anota(a.titularId, (t) => { t.activos += a.valor; t.nActivos += 1; t.crece += a.crece; }));
  partidas.forEach((p) => anota(p.titularId, (t) => {
    if (p.item === "ingreso") { t.ingresos += p.anual; if (p.anual > 0.5) t.nIngresos += 1; }
    else if (p.item === "gasto") { t.gastos += p.anual; if (p.anual > 0.5) t.nGastos += 1; }
    else { t.cuotas += p.anual; t.deudas += p.saldo; if (p.anual > 0.5 || p.saldo > 0.5) t.nDeudas += 1; }
    if (p.lugar === "bandeja") t.sinConectar += 1;
  }));
  const cierra = (t) => ({ ...t, neto: t.activos - t.deudas, queda: t.ingresos - t.gastos - t.cuotas });
  const resumen = { total: cierra(total), porTitular: Object.fromEntries(Object.entries(porTitular).map(([id, t]) => [id, cierra(t)])) };

  const totales = { entra: activos.reduce((t, a) => t + a.totalEntra, 0), sale: activos.reduce((t, a) => t + a.totalSale, 0), valor: todos.reduce((t, a) => t + a.valor, 0) };
  totales.deja = totales.entra - totales.sale;

  // Por dueño (Santiago: «los activos pertenecen a persona natural y a personas jurídicas… que también se ordenen de
  // acuerdo a la persona»): en el orden en que la persona tiene sus titulares; el exterior y lo sin titular, al final.
  const orden = [...r.owners.map((o) => o.id), "na", ""];
  const lugar = (id) => { const k = orden.indexOf(id || ""); return k < 0 ? orden.length : k; };
  const tipoDe = (id) => (id === "na" ? "exterior" : !id ? "sin-titular" : (r.titular[id] || {}).type === "juridica" ? "juridica" : "natural");
  const nombreDe = (id) => (id === "na" ? "Exterior" : !id ? "Sin titular" : (r.titular[id] || {}).name || "Sin titular");
  const ids = [...new Set([...todos.map((a) => a.titularId), ...Object.keys(directoDe)])].sort((x, y) => lugar(x) - lugar(y));
  const titulares = ids.map((id) => ({ id, nombre: nombreDe(id), tipo: tipoDe(id) }));
  const grupos = titulares.map((t) => {
    // Un activo sin movimiento sigue siendo de su dueño (Santiago, 15-dic-2026: «quedan como rezagados y simplemente son
    // activos que no tienen nada asociado»): va en su grupo, quieto, no en una lista aparte al final.
    const l = activos.filter((a) => a.titularId === t.id), quietos = sinConexion.filter((a) => a.titularId === t.id), d = directoDe[t.id] || null;
    const directo = d && (d.entraTodo.length || d.saleTodo.length) ? { id: `directo:${t.id}`, ...d } : null;
    const entraActivos = l.reduce((s, a) => s + a.totalEntra, 0), saleActivos = l.reduce((s, a) => s + a.totalSale, 0);
    const entra = entraActivos + (directo ? directo.totalEntra : 0), sale = saleActivos + (directo ? directo.totalSale : 0);
    return { ...t, activos: l, quietos, directo, entraActivos, saleActivos, entra, sale, deja: entra - sale, valor: [...l, ...quietos].reduce((s, a) => s + a.valor, 0), resumen: resumen.porTitular[t.id] || cierra(cero()) };
  }).filter((g) => g.activos.length > 0 || g.quietos.length > 0 || g.directo);
  return { vara, inflacion, activos, grupos, sinConexion, sueltos, fuera, totales, resumen, lecturas: lecturas(activos, totales, vara), titulares: titulares.filter((t) => grupos.some((g) => g.id === t.id)) };
}

/**
 * Lo que vería un experto, con las cifras de la red. Solo lecturas de los datos: ninguna es una recomendación.
 * → [{ tipo: "mejor"|"valor-quieto"|"dependencia"|"cuesta", ... }]
 */
export function lecturas(activos = [], totales = {}, vara = VARA_DEFAULT) {
  const out = [];
  const medibles = activos.filter((a) => !a.deUso); // lo que se compara: inversiones, no lo que se usa
  const conPct = medibles.filter((a) => a.pct != null && a.valor > 0);
  if (conPct.length >= 2) { const m = [...conPct].sort((a, b) => b.pct - a.pct)[0]; if (m.pct > 0) out.push({ tipo: "mejor", activo: m.nombre, activoId: m.id, pct: m.pct, sobreVara: m.pct >= vara, vara, deFicha: m.reinvierte > 0.5 }); }
  if (totales.valor > 0 && totales.entra > 0 && activos.length >= 2) {
    const q = medibles.map((a) => ({ a, pv: (a.valor / totales.valor) * 100, pe: (a.totalEntra / totales.entra) * 100 })).filter((x) => x.pv >= 30 && x.pv - x.pe >= 20).sort((x, y) => (y.pv - y.pe) - (x.pv - x.pe))[0];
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
