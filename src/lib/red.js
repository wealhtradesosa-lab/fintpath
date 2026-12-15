// 14-dic-2026 · Fase 1 de la ontología (claude/spec-2026-12-14-ontologia-finpathia.md).
// Santiago: «que el sistema comprenda, usando la ontología, las conexiones entre los datos de cada sección».
// Una sola red: titular ← activo ← ingresos / gastos / deudas. Reglas de inferencia y alertas en un solo lugar.
// Solo lee: no cambia datos. Las vistas la consultan en vez de deducir cada una por su cuenta.
import { mapaConexiones } from "./conexiones.js";
import { totalAnualItem } from "./flowHelpers.js";
import { CATS_OPERATIVAS, factorDeducible } from "./impuestoPorActivo.js";
import { trmUsable } from "./trm.js";

const PERSONALES = ["Vivienda", "Educación", "Servicios", "Transporte", "Mercado", "Alimentación", "Salud", "Viajes", "Entretenimiento", "Estilo de vida", "Ropa", "Mascotas", "Mantenimiento"];
const nombre = (x) => x?.n || x?.nombre || x?.c || "";

/** Índices de la red. */
export function red(user = {}) {
  const owners = (user.owners || []).filter((o) => o && o.id);
  const titular = Object.fromEntries(owners.map((o) => [o.id, o]));
  const activos = Object.fromEntries((user.inv || []).filter((a) => a && a.id).map((a) => [a.id, a]));
  return { owners, titular, activos };
}

/** Titular de un ingreso o gasto: el de su activo si lo tiene (se hereda); si no, el suyo. */
export function titularDe(item, r) {
  const a = item?.activoId ? r.activos[item.activoId] : null;
  const id = (a && a.owner) || item?.owner || null;
  return { id, titular: id ? r.titular[id] || null : null, heredado: !!(a && a.owner), choca: !!(a && a.owner && item?.owner && item.owner !== a.owner) };
}

/**
 * ¿Es deducible un gasto para su titular? Sugerencia con su porqué (el usuario confirma).
 * → { deducible: boolean|null, porque }
 */
export function deducibleSugerido(gasto, cat, r) {
  const { titular } = titularDe(gasto, r), a = gasto?.activoId ? r.activos[gasto.activoId] : null;
  if (!titular) return { deducible: null, porque: "Falta decir de quién es." };
  if (titular.type === "juridica") {
    if (a) return { deducible: true, porque: "Gasto de un activo de la sociedad: tiene relación de causalidad (Art. 107)." };
    if (CATS_OPERATIVAS.includes(cat) || factorDeducible(gasto?.fiscalCode) > 0 && !PERSONALES.includes(cat)) return { deducible: true, porque: "Gasto de la operación de la sociedad." };
    if (PERSONALES.includes(cat)) return { deducible: false, porque: "Parece un gasto personal de la familia: la DIAN no lo acepta aunque lo pague la sociedad (Art. 107), salvo que se pacte como salario en especie." };
    return { deducible: null, porque: "Confirma si es de la operación de la sociedad." };
  }
  if (/LAB_|VIVIENDA|INTERES|PREPAGAD|DEPEND|AFC/i.test(String(gasto?.fiscalCode || ""))) return { deducible: true, porque: "Deducción que la ley permite a personas naturales (con sus topes)." };
  return { deducible: false, porque: "Para una persona natural, solo algunos gastos se deducen (intereses de vivienda, prepagada, dependientes, AFC)." };
}

/**
 * «Conexiones por revisar»: lo suelto o contradictorio entre secciones. → [{ id, tipo, titulo, detalle, ref }]
 * tipos: sin-titular · titular-choca · suelto · personal-deducible · moneda
 */
export function alertasRed(user = {}) {
  const r = red(user), out = [], trm = trmUsable(user.trm) || 0;
  const fx = (x) => (String(x?.moneda || "").toUpperCase() === "USD" ? trm : 1);
  // 1. Activos sin titular válido.
  Object.values(r.activos).forEach((a) => { if (a.sim === false) return; if (!a.owner || !r.titular[a.owner]) out.push({ id: `st-${a.id}`, tipo: "sin-titular", titulo: `${nombre(a)} sin titular`, detalle: "No se sabe en qué declaración va ni quién paga su impuesto.", ref: { tipo: "activo", id: a.id } }); });
  // 2. Ingreso o gasto con un titular distinto al de su activo.
  (user.ingresos || []).forEach((i) => { if (!i || i.sim === false) return; const t = titularDe(i, r); if (t.choca) out.push({ id: `tc-i-${i.id}`, tipo: "titular-choca", titulo: `${nombre(i)}: de otro titular que su activo`, detalle: `El activo es de ${r.titular[r.activos[i.activoId].owner]?.name}; el ingreso dice ${r.titular[i.owner]?.name || "otro"}.`, ref: { tipo: "ingreso", id: i.id } }); });
  Object.entries(user.gas || user.gastos || {}).forEach(([cat, l]) => (l || []).forEach((g, idx) => { if (!g || g.sim === false) return; const t = titularDe(g, r); if (t.choca) out.push({ id: `tc-g-${cat}-${idx}`, tipo: "titular-choca", titulo: `${nombre(g) || cat}: de otro titular que su activo`, detalle: `El activo es de ${r.titular[r.activos[g.activoId].owner]?.name}; el gasto dice ${r.titular[g.owner]?.name || "otro"}.`, ref: { tipo: "gasto", cat, idx } }); }));
  // 3. Sueltos que parecen de un activo (reutiliza conexiones.js).
  try {
    const m = mapaConexiones(user);
    [...(m.ingresos || []), ...(m.gastos || []), ...(m.deudas || [])].filter((x) => x.estado === "revisar").forEach((x) => out.push({ id: `su-${x.key || x.k || x.id}`, tipo: "suelto", titulo: `${x.nombre}: suelto`, detalle: x.sugiere ? `Parece de ${x.sugiere.nombre || x.sugiere}.` : "Debería salir de un activo.", ref: { tipo: "conexion", key: x.key || x.k || x.id } }));
  } catch { /* sin mapa */ }
  // 4. Gastos personales prendidos como deducibles en una sociedad (calculadora).
  Object.entries(user.estimadoRenta || {}).forEach(([oid, resp]) => {
    const o = r.titular[oid]; if (!o || o.type !== "juridica") return;
    const on = resp?.generalesOn || {};
    Object.entries(user.gas || user.gastos || {}).forEach(([cat, l]) => (l || []).forEach((g) => {
      if (!g || g.owner !== oid || g.activoId || !PERSONALES.includes(cat)) return;
      const key = `${cat}::${g.c || g.n || g.nombre || cat}`;
      if (on[key] === true) out.push({ id: `pd-${key}`, tipo: "personal-deducible", titulo: `${nombre(g) || cat} prendido como deducible en ${o.name}`, detalle: `${Math.round((Number(totalAnualItem(g)) || 0) * fx(g)).toLocaleString("es-CO")} al año de gasto familiar: la DIAN lo rechazaría (Art. 107).`, ref: { tipo: "deducible", owner: oid, key } });
    }));
  });
  // 5. Moneda que no cuadra: un activo que «renta» más del 100 % al año de lo que vale.
  Object.values(r.activos).forEach((a) => {
    if (a.sim === false) return; const valor = (Number(a.va) || 0) * fx(a); if (valor <= 0) return;
    const renta = (user.ingresos || []).filter((i) => i && i.sim !== false && i.activoId === a.id).reduce((t, i) => t + (Number(totalAnualItem(i)) || 0) * fx(i), 0);
    if (renta > valor) out.push({ id: `mo-${a.id}`, tipo: "moneda", titulo: `${nombre(a)}: renta ${Math.round((renta / valor) * 100).toLocaleString("es-CO")} % al año`, detalle: "Más de lo que vale el activo: parece un monto en dólares guardado como pesos (o al revés).", ref: { tipo: "activo", id: a.id } });
  });
  return out;
}
