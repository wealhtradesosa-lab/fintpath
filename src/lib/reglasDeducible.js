// 14-dic-2026 · Ontología de FINPATHIA (claude/spec-2026-12-14-ontologia-finpathia.md).
// UNA sola regla para «¿este gasto es deducible para su titular?», que leen el formulario de Gastos y la calculadora de
// Impuestos (y, en la fase 4, el motor). Sin imports pesados: cualquier módulo puede usarla sin ciclos.
//
// La verdad vive en el gasto:
//   · «No» explícito  → fiscalCode === GAS_JUR_NO_DEDUCIBLE (el motor ya lo respeta).
//   · «Sí» explícito  → causalOk === true (con un código deducible).
//   · Sin marca       → la regla: gasto de un activo que produce renta → sí; gasto típico de la operación → sí;
//                       lo demás → no, hasta que la persona confirme que es de la operación (Art. 107 E.T.).
// Lo que la persona marcó antes en la calculadora (generalesOn / gastosNoDeducibles) se respeta mientras el gasto no
// tenga su propia marca.

export const NO_DED = "GAS_JUR_NO_DEDUCIBLE";
// Sin activo, estos cuentan solos: suelen ser de la operación de una sociedad.
export const CATS_OPERATIVAS = ["Honorarios", "Impuesto", "Inmueble arrendado", "Bancos", "Contabilidad", "Software", "Publicidad"];
// Estos suelen ser personales o de la familia aunque los pague la sociedad.
export const CATS_PERSONALES = ["Vivienda", "Servicios", "Mantenimiento", "Transporte", "Alimentación", "Educación", "Salud", "Entretenimiento", "Viajes", "Vestimenta", "Mascotas", "Deporte", "Personal", "Ahorro"];

/** Cuánto de un gasto se resta según su código fiscal (1, 0,5 o 0). */
export const factorDeducible = (code) => {
  const c = String(code || "");
  if (!c || c === NO_DED || c === "GAS_NAT_PERSONAL") return 0;
  if (c === "GAS_HON_VEHICULO" || c === "IMP_VEHICULAR_PROFESIONAL") return 0.5;
  if (c.startsWith("GAS_JUR_") || c.startsWith("GAS_INMUEBLE_")) return 1;
  if (c.startsWith("GAS_HON_") && c !== "GAS_HON_REPRESENTACION") return 1;
  return 0;
};

export const claveGasto = (cat, g) => `${cat}::${g?.c || g?.n || g?.nombre || cat}`;

/** Índices de la red: titulares, activos y qué activos producen renta hoy. */
export function red(user = {}) {
  // Sin titulares cargados, la app trabaja con uno por defecto («Personal»): se respeta aquí también.
  // Los formularios siempre ofrecen «Personal» (own_1): es un titular válido aunque no esté en la lista.
  const propios = (user.owners || []).filter((o) => o && o.id);
  const owners = propios.some((o) => o.id === "own_1") ? propios : [{ id: "own_1", name: "Personal", type: "natural" }, ...propios];
  const titular = Object.fromEntries(owners.map((o) => [o.id, o]));
  const activos = Object.fromEntries((user.inv || []).filter((a) => a && a.id).map((a) => [a.id, a]));
  const renta = new Set((user.ingresos || []).filter((i) => i && i.sim !== false && i.activoId).map((i) => i.activoId));
  return { owners, titular, activos, renta };
}

/** Titular de un ingreso o gasto: el de su activo si lo tiene (se hereda); si no, el suyo. */
export function titularDe(item, r) {
  const a = item?.activoId ? r.activos[item.activoId] : null;
  const id = (a && a.owner) || item?.owner || null;
  return { id, titular: id ? r.titular[id] || null : null, heredado: !!(a && a.owner), choca: !!(a && a.owner && item?.owner && item.owner !== a.owner) };
}

/**
 * ¿Es deducible este gasto para su titular?
 * ctx: { r, legacy: { generalesOn, noDeducibles }, modo: "activo" | "general", titular }
 *   modo "activo"  → la calculadora ya sabe que es de un activo con renta en la lista.
 *   modo "general" → la calculadora ya sabe que no es de un activo con renta.
 *   sin modo       → se decide con la red (formulario, alertas).
 * → { deducible: boolean|null, explicito, origen: "gasto"|"calculadora"|"activo"|"operativo"|"confirmar"|"natural"|"sin-titular", porque }
 */
export function deducibleDe(gasto, cat, ctx = {}) {
  const r = ctx.r || red({}), legacy = ctx.legacy || {};
  const code = String(gasto?.fiscalCode || ""), key = claveGasto(cat, gasto);
  const t = ctx.titular || titularDe(gasto, r).titular;
  const deActivo = ctx.modo === "activo" || (ctx.modo !== "general" && !!gasto?.activoId && !!r.activos[gasto.activoId] && r.renta.has(gasto.activoId));
  if (ctx.modo !== "activo") {
    if (!t) return { deducible: null, explicito: false, origen: "sin-titular", porque: "Falta decir de quién es." };
    if (t.type !== "juridica") {
      const d = factorDeducible(code) > 0 || /^(AP_TRIB|SEG_|GAS_NAT_SALUD)/.test(code);
      return { deducible: d, explicito: false, origen: "natural", porque: d ? "Deducción que la ley permite a una persona natural, con sus topes." : "Para una persona natural solo se deducen algunos gastos: intereses de vivienda, medicina prepagada, dependientes, aportes voluntarios y los de un inmueble arrendado." };
    }
  }
  if (code === NO_DED) return { deducible: false, explicito: true, origen: "gasto", porque: "Marcado como no deducible." };
  if (gasto?.causalOk === true) return { deducible: true, explicito: true, origen: "gasto", porque: "Lo confirmaste como gasto de la operación. Valídalo con tu contador." };
  if (deActivo) {
    const l = (legacy.noDeducibles || {})[key];
    if (l != null) return { deducible: !l, explicito: true, origen: "calculadora", porque: "Así lo marcaste en la calculadora de Impuestos." };
    return { deducible: true, explicito: false, origen: "activo", porque: "Gasto de un activo que produce renta: tiene relación de causalidad (Art. 107)." };
  }
  const l = (legacy.generalesOn || {})[key];
  if (l != null) return { deducible: !!l, explicito: true, origen: "calculadora", porque: "Así lo marcaste en la calculadora de Impuestos." };
  if (CATS_OPERATIVAS.includes(cat)) return { deducible: true, explicito: false, origen: "operativo", porque: "Gasto típico de la operación de una sociedad." };
  return { deducible: false, explicito: false, origen: "confirmar", porque: CATS_PERSONALES.includes(cat)
    ? "Suele ser un gasto personal o de la familia: la DIAN no lo acepta aunque lo pague la sociedad (Art. 107). Márcalo «Sí» solo si es de la operación."
    : "No se resta hasta que confirmes que es de la operación de la sociedad." };
}

/** Lo que cambia en el gasto al marcarlo deducible o no. Recuerda el código que tenía para poder volver. */
export function marcarDeducible(gasto, cat, on) {
  const code = String(gasto?.fiscalCode || ""), antes = String(gasto?.fiscalCodeAntes || "");
  if (!on) return { fiscalCode: NO_DED, fiscalCodeAntes: code && code !== NO_DED ? code : antes || undefined, causalOk: undefined };
  const sirve = (c) => c && c !== NO_DED && factorDeducible(c) > 0;
  return { fiscalCode: sirve(code) ? code : sirve(antes) ? antes : "GAS_JUR_OPERATIVO", fiscalCodeAntes: undefined, causalOk: true };
}

/**
 * Aplica la marca a los gastos con esa clave (la misma con la que la calculadora los lista), solo los de ese titular:
 * de: { activoId } → los conectados a ese activo; { owner } → los que están a nombre de ese titular.
 * Devuelve el objeto de gastos nuevo (no toca los de otra persona aunque se llamen igual).
 */
export function marcarEnGastos(gas = {}, key, on, de = {}) {
  const es = (g) => (de.activoId ? g.activoId === de.activoId : de.owner ? g.owner === de.owner : true);
  const out = {};
  Object.entries(gas).forEach(([cat, l]) => { out[cat] = (l || []).map((g) => (g && claveGasto(cat, g) === key && es(g) ? { ...g, ...marcarDeducible(g, cat, on) } : g)); });
  return out;
}
