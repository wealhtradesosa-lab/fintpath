// 14-dic-2026 · Fase 1 de la ontología (claude/spec-2026-12-14-ontologia-finpathia.md).
// Santiago: «que el sistema comprenda, usando la ontología, las conexiones entre los datos de cada sección».
// Una sola red: titular ← activo ← ingresos / gastos / deudas. Reglas de inferencia y alertas en un solo lugar.
// Solo lee: no cambia datos. Las vistas la consultan en vez de deducir cada una por su cuenta.
import { mapaConexiones } from "./conexiones.js";
import { totalAnualItem } from "./flowHelpers.js";
import { red, titularDe, deducibleDe, marcarDeducible, marcarEnGastos, claveGasto, CATS_PERSONALES } from "./reglasDeducible.js";
import { trmUsable } from "./trm.js";

const nombre = (x) => x?.n || x?.nombre || x?.c || "";
export { red, titularDe, deducibleDe, marcarDeducible, marcarEnGastos, claveGasto };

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
  // 4. Gastos que suelen ser de la familia, marcados como deducibles en una sociedad (en el gasto o en la calculadora).
  Object.entries(user.gas || user.gastos || {}).forEach(([cat, l]) => (l || []).forEach((g) => {
    if (!g || g.sim === false || !CATS_PERSONALES.includes(cat)) return;
    const t = titularDe(g, r); if (!t.titular || t.titular.type !== "juridica") return;
    const resp = (user.estimadoRenta || {})[t.id] || {};
    const d = deducibleDe(g, cat, { r, legacy: { generalesOn: resp.generalesOn, noDeducibles: resp.gastosNoDeducibles } });
    if (d.deducible === true && d.explicito && d.origen !== "activo") out.push({ id: `pd-${claveGasto(cat, g)}`, tipo: "personal-deducible", titulo: `${nombre(g) || cat} marcado como deducible en ${t.titular.name}`, detalle: `${Math.round((Number(totalAnualItem(g)) || 0) * fx(g)).toLocaleString("es-CO")} al año. Si es un gasto de la familia, la DIAN lo rechazaría (Art. 107).`, ref: { tipo: "deducible", owner: t.id, key: claveGasto(cat, g) } });
  }));
  // 5. Moneda que no cuadra: un activo que «renta» más del 100 % al año de lo que vale.
  Object.values(r.activos).forEach((a) => {
    if (a.sim === false) return; const valor = (Number(a.va) || 0) * fx(a); if (valor <= 0) return;
    const renta = (user.ingresos || []).filter((i) => i && i.sim !== false && i.activoId === a.id).reduce((t, i) => t + (Number(totalAnualItem(i)) || 0) * fx(i), 0);
    if (renta > valor) out.push({ id: `mo-${a.id}`, tipo: "moneda", titulo: `${nombre(a)}: renta ${Math.round((renta / valor) * 100).toLocaleString("es-CO")} % al año`, detalle: "Más de lo que vale el activo: parece un monto en dólares guardado como pesos (o al revés).", ref: { tipo: "activo", id: a.id } });
  });
  return out;
}
