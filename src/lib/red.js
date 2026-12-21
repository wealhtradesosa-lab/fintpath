// 14-dic-2026 · Ontología de FINPATHIA (claude/spec-2026-12-14-ontologia-finpathia.md).
// Santiago: «que el sistema comprenda, usando la ontología, las conexiones entre los datos de cada sección».
// Una sola red: titular ← activo ← ingresos / gastos / deudas.
//   · alertasRed(user)      → «Conexiones por revisar»: lo suelto o que no coincide entre secciones. Solo lee.
//   · resolverAlerta(...)   → el cambio en los datos que corrige una alerta (puro: devuelve qué claves cambian).
// Las reglas de titular y deducible viven en reglasDeducible.js; aquí solo se aplican.
import { mapaConexiones } from "./conexiones.js";
import { conectar } from "./planActivo.js";
import { totalAnualItem } from "./flowHelpers.js";
import { red, titularDe, deducibleDe, marcarDeducible, marcarEnGastos, claveGasto, CATS_PERSONALES } from "./reglasDeducible.js";
import { trmUsable } from "./trm.js";

export { red, titularDe, deducibleDe, marcarDeducible, marcarEnGastos, claveGasto };

const nombre = (x) => x?.n || x?.nombre || x?.c || "";
const gasDe = (user) => user.gas || user.gastos || {};
// «N/A — No aplica (exterior)» es una respuesta válida en la ficha del activo: no es un activo sin titular.
const SIN_DECLARAR_AQUI = "na";

/** Orden y nombre de cada grupo del panel. */
export const TIPOS_ALERTA = ["sin-titular", "titular-choca", "suelto", "personal-deducible", "moneda"];

/**
 * «Conexiones por revisar». → [{ id, tipo, nombre, ...datos para mostrar y para resolver }]
 *   sin-titular         activo encendido sin titular
 *   titular-choca       ingreso o gasto a nombre de alguien distinto al dueño de su activo
 *   suelto              ingreso, gasto o deuda que parece de un activo y no está conectado (conexiones.js)
 *   personal-deducible  gasto de una categoría que suele ser personal, restado del impuesto de una sociedad sin que el
 *                       gasto tenga su propia confirmación (se prendió en la calculadora)
 *   moneda              activo cuyos ingresos del año superan lo que vale: suele ser un valor en la moneda equivocada
 * Lo que la persona marcó «Está bien así» (user.auditDismissed) no vuelve a salir.
 */
export function alertasRed(user = {}) {
  const r = red(user), out = [], trm = trmUsable(user.trm) || 0, gas = gasDe(user);
  const fx = (x) => (String(x?.moneda || "").toUpperCase() === "USD" ? trm : 1);
  const visto = new Set(user.auditDismissed || []);
  const pon = (a) => { if (!visto.has(a.id)) out.push(a); };
  const encendidos = Object.values(r.activos).filter((a) => a.sim !== false);

  // 1. Activos sin titular.
  encendidos.forEach((a) => {
    if (a.owner === SIN_DECLARAR_AQUI || (a.owner && r.titular[a.owner])) return;
    pon({ id: `st:${a.id}`, tipo: "sin-titular", nombre: nombre(a), activoId: a.id, valor: (Number(a.va) || 0) * fx(a) });
  });

  // 2. Ingreso o gasto con un titular distinto al de su activo.
  (user.ingresos || []).forEach((i, k) => {
    if (!i || i.sim === false) return; const t = titularDe(i, r); if (!t.choca || !t.titular || !r.titular[i.owner]) return; // «No aplica (exterior)» no es un titular: no se compara
    const a = r.activos[i.activoId];
    pon({ id: `tc:i:${i.id || k}`, tipo: "titular-choca", item: "ingreso", ref: { k }, nombre: nombre(i) || i.categoria || "", activoId: a.id, activo: nombre(a), de: r.titular[i.owner].name, del: t.titular.name, titularId: t.id });
  });
  Object.entries(gas).forEach(([cat, l]) => (l || []).forEach((g, idx) => {
    if (!g || g.sim === false) return; const t = titularDe(g, r); if (!t.choca || !t.titular || !r.titular[g.owner]) return;
    const a = r.activos[g.activoId];
    pon({ id: `tc:g:${claveGasto(cat, g)}`, tipo: "titular-choca", item: "gasto", ref: { cat, idx }, nombre: nombre(g) || cat, activoId: a.id, activo: nombre(a), de: r.titular[g.owner].name, del: t.titular.name, titularId: t.id });
  }));

  // 3. Sueltos que parecen de un activo (misma regla de la tabla de Mi futuro: conexiones.js).
  try {
    const m = mapaConexiones(user);
    const suelto = (item, x, ref, extra) => pon({ id: `su:${item}:${x.key || x.id || x.k}`, tipo: "suelto", item, ref, nombre: x.nombre, sugiere: x.sugiere || null, sugiereNombre: x.sugiere ? m.nombreActivo(x.sugiere) : "", ...extra });
    // pendienteTasa: monto en dólares sin una tasa real para pasarlo a pesos; no se muestra una cifra que no se tiene.
    (m.ingresos || []).filter((x) => x.estado === "revisar").forEach((x) => suelto("ingreso", x, { k: x.k }, { mensual: x.mensual, pendienteTasa: !!x.pendienteTasa }));
    (m.gastos || []).filter((x) => x.estado === "revisar").forEach((x) => suelto("gasto", x, { cat: x.cat, idx: x.idx }, { mensual: x.mensual, pendienteTasa: !!x.pendienteTasa }));
    (m.deudas || []).filter((x) => x.estado === "revisar").forEach((x) => suelto("deuda", x, { k: x.k }, { saldo: x.saldo, pendienteTasa: !!x.pendienteTasa }));
  } catch { /* sin mapa */ }

  // 4. Gastos que suelen ser personales, restados del impuesto de una sociedad solo por haberlos prendido en la calculadora.
  Object.entries(gas).forEach(([cat, l]) => (l || []).forEach((g, idx) => {
    if (!g || g.sim === false || !CATS_PERSONALES.includes(cat)) return;
    const t = titularDe(g, r); if (!t.titular || t.titular.type !== "juridica") return;
    const resp = (user.estimadoRenta || {})[t.id] || {};
    const d = deducibleDe(g, cat, { r, legacy: { generalesOn: resp.generalesOn, noDeducibles: resp.gastosNoDeducibles } });
    if (d.deducible !== true || d.origen !== "calculadora") return;
    pon({ id: `pd:${t.id}:${claveGasto(cat, g)}`, tipo: "personal-deducible", ref: { cat, idx }, nombre: nombre(g) || cat, cat, clave: claveGasto(cat, g), titularId: t.id, titular: t.titular.name, anual: Math.round((Number(totalAnualItem(g)) || 0) * fx(g)) });
  }));

  // 5. Ingresos del año mayores que el valor del activo del que salen.
  encendidos.forEach((a) => {
    const valor = (Number(a.va) || 0) * fx(a); if (valor <= 0) return;
    const renta = (user.ingresos || []).filter((i) => i && i.sim !== false && i.activoId === a.id).reduce((s, i) => s + (Number(totalAnualItem(i)) || 0) * fx(i), 0);
    if (renta > valor) pon({ id: `mo:${a.id}`, tipo: "moneda", nombre: nombre(a), activoId: a.id, renta: Math.round(renta), valor: Math.round(valor) });
  });
  return out;
}

const sinClave = (o, k) => { if (!o || !(k in o)) return o; const n = { ...o }; delete n[k]; return n; };

/**
 * El cambio que corrige una alerta. Puro: devuelve { clave de datos: valor nuevo } para aplicarlo de una vez, o null.
 *   sin-titular         «titular» (valor = id del titular, o "na")
 *   titular-choca       «pasar» (toma el titular de su activo) · «ok»
 *   suelto              «conectar» (valor = id del activo) · «libre» (no es de un activo)
 *   personal-deducible  «no» (deja de restarse) · «si» (confirmado como gasto de la operación)
 *   moneda              «ok»
 * «ok» = «Está bien así»: se guarda en auditDismissed, la misma lista del auditor de datos.
 */
export function resolverAlerta(user = {}, alerta, accion, valor) {
  if (!alerta) return null;
  const gas = gasDe(user), r = red(user);
  if (accion === "ok") return { auditDismissed: [...new Set([...(user.auditDismissed || []), alerta.id])] };

  if (alerta.tipo === "sin-titular" && accion === "titular" && valor && (valor === SIN_DECLARAR_AQUI || r.titular[valor])) {
    return { inv: (user.inv || []).map((a) => (a && a.id === alerta.activoId ? { ...a, owner: valor } : a)) };
  }

  if (alerta.tipo === "titular-choca" && accion === "pasar") {
    const nuevo = r.titular[alerta.titularId]; if (!nuevo) return null;
    if (alerta.item === "ingreso") return { ingresos: (user.ingresos || []).map((x, j) => (j === alerta.ref.k ? { ...x, owner: nuevo.id } : x)) };
    const { cat, idx } = alerta.ref;
    return { gas: { ...gas, [cat]: (gas[cat] || []).map((g, j) => {
      if (j !== idx) return g;
      // Si pasa de una persona a una sociedad (o al revés), su código fiscal ya no aplica: se deja que la app lo deduzca.
      const cambiaTipo = ((r.titular[g.owner] || {}).type === "juridica") !== (nuevo.type === "juridica");
      return cambiaTipo ? { ...g, owner: nuevo.id, fiscalCode: undefined, fiscalCodeAntes: undefined, causalOk: undefined } : { ...g, owner: nuevo.id };
    }) } };
  }

  if (alerta.tipo === "suelto" && (accion === "conectar" || accion === "libre")) {
    const activoId = accion === "conectar" ? valor : null;
    if (accion === "conectar" && !r.activos[activoId]) return null;
    const c = conectar({ ingresos: user.ingresos || [], gas }, user.deu || [], alerta.item, alerta.ref, activoId);
    if (!c) return null;
    let [clave, nuevo] = c;
    // Al conectar, lo que no tenía titular toma el de su activo (lo que ya tenía uno no se cambia sin preguntar).
    const dueño = activoId ? r.activos[activoId].owner : null;
    if (dueño && r.titular[dueño]) {
      if (clave === "ingresos") nuevo = nuevo.map((x, j) => (j === alerta.ref.k && !x.owner ? { ...x, owner: dueño } : x));
      if (clave === "gas") nuevo = { ...nuevo, [alerta.ref.cat]: nuevo[alerta.ref.cat].map((g, j) => (j === alerta.ref.idx && !g.owner ? { ...g, owner: dueño } : g)) };
    }
    return { [clave]: nuevo };
  }

  if (alerta.tipo === "personal-deducible" && (accion === "si" || accion === "no")) {
    const { cat, idx } = alerta.ref;
    const out = { gas: { ...gas, [cat]: (gas[cat] || []).map((g, j) => (j === idx ? { ...g, ...marcarDeducible(g, cat, accion === "si") } : g)) } };
    // La marca queda en el gasto: se retira la que estaba en la calculadora, para que no haya dos.
    const resp = (user.estimadoRenta || {})[alerta.titularId];
    if (resp && resp.generalesOn && alerta.clave in resp.generalesOn) out.estimadoRenta = { ...user.estimadoRenta, [alerta.titularId]: { ...resp, generalesOn: sinClave(resp.generalesOn, alerta.clave) } };
    return out;
  }
  return null;
}

/** Varias alertas con la misma acción, una sobre el resultado de la otra (p. ej. «No restar ninguno»). */
export function resolverVarias(user = {}, alertas = [], accion, valor) {
  let u = user, cambios = {};
  alertas.forEach((a) => { const p = resolverAlerta(u, a, accion, valor); if (p) { u = { ...u, ...p }; cambios = { ...cambios, ...p }; } });
  return Object.keys(cambios).length ? cambios : null;
}
