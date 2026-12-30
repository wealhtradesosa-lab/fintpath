// ═══════════════════════════════════════════════════════════════════════════
// Escenarios del año entrante: guardar, guardar como copia y la copia de trabajo.
//
// 29-dic-2026 (Santiago: «no es muy clara la guardada del escenario año entrante»; el 24-nov, sobre los escenarios a 10
// años: «debería ser guardar el actual o guardar como copia»; «trabajé un modelo y se me perdió»).
//
// Regla: lo que cambias vive en una copia de trabajo { de: idDelEscenario | null, esc }. La lista de escenarios solo se
// toca con «Guardar» o «Guardar como copia». Funciones puras (sin React) para poder probarlas una por una.
// ═══════════════════════════════════════════════════════════════════════════

/** El escenario sin la fecha de guardado (para comparar contenido). */
export const sinFecha = (e) => { if (!e) return null; const { actualizado: _a, ...r } = e; return r; };

/** ¿La copia de trabajo es distinta de lo guardado? Un escenario nuevo (sin guardado) siempre tiene cambios. */
export function hayCambios(enTrabajo, guardado) {
  return !!enTrabajo && (!guardado || JSON.stringify(sinFecha(enTrabajo)) !== JSON.stringify(sinFecha(guardado)));
}

/** Un nombre que no choque con los escenarios que ya existen: «Mi 2027», «Mi 2027 (2)»… */
export function nombreLibre(base, escenarios = []) {
  const usados = new Set(escenarios.map((e) => e.nombre));
  if (!usados.has(base)) return base;
  let k = 2;
  while (usados.has(`${base} (${k})`)) k++;
  return `${base} (${k})`;
}

/** La copia de trabajo guardada con la cuenta solo sirve si su escenario todavía existe (o si era uno nuevo). */
export function borradorValido(borrador, escenarios = []) {
  if (!borrador || typeof borrador !== "object" || !borrador.esc || typeof borrador.esc !== "object") return null;
  const de = borrador.de ?? null;
  if (de != null && !escenarios.some((e) => e.id === de)) return null;
  return { de, esc: borrador.esc };
}

/**
 * «Guardar»: actualiza el escenario abierto o, si es nuevo, lo agrega con su nombre.
 * @returns {{ lista: object[], id: string }} la lista nueva y el id del escenario guardado
 */
export function alGuardar(escenarios = [], enTrabajo, guardado, { nombre = "", porDefecto = "Mi escenario", ahora = new Date().toISOString() } = {}) {
  if (guardado) return { lista: escenarios.map((e) => (e.id === guardado.id ? { ...enTrabajo, id: e.id, actualizado: ahora } : e)), id: guardado.id };
  const e = { ...enTrabajo, nombre: nombreLibre(String(nombre || "").trim() || enTrabajo.nombre || porDefecto, escenarios), actualizado: ahora };
  return { lista: [...escenarios, e], id: e.id };
}

/**
 * «Guardar como copia»: otro escenario con lo que se ve; el original queda como estaba guardado.
 * @returns {{ lista: object[], id: string }}
 */
export function alCopiar(escenarios = [], fuente, { id, nombre, ahora = new Date().toISOString() } = {}) {
  const e = { ...JSON.parse(JSON.stringify(fuente)), id, nombre: nombreLibre(nombre, escenarios), creado: ahora, actualizado: ahora };
  return { lista: [...escenarios, e], id };
}

/** Un renglón tiene un solo cambio en el escenario: el nuevo reemplaza al anterior (null = sigue igual). */
export function conCambio(cambios = [], key, cambio, id) {
  const resto = cambios.filter((x) => !(x.ref === key && x.tipo !== "continua" && x.tipo !== "nuevo"));
  return cambio ? [...resto, { id, ...cambio }] : resto;
}

/** Las decisiones con el capital quedan juntas en el escenario: se quitan las que venían guardadas dentro de cada venta. */
export function ventasSinUsos(cfgVentas = {}) {
  return Object.fromEntries(Object.entries(cfgVentas).map(([k, v]) => { const { usos: _u, ...r } = v || {}; return [k, r]; }));
}

/**
 * ¿El cambio guardado ya no coincide con tus datos? (29-dic-2026, Santiago: «me salió un valor muy diferente de renta para
 * 2027… lo tuve que deshacer»). Un «cambia de valor» guarda cuánto valía el renglón en tus datos ese día (`base`); si hoy
 * tus datos dicen otra cosa, hay que revisarlo. Codex #264: una base de 0 también cuenta. Un cambio viejo sin base no avisa.
 */
export function cambioViejo(f) {
  const c = f && f.cambio;
  return !!c && c.tipo === "cambia" && c.base != null && c.base !== "" && Number.isFinite(Number(c.base)) && Math.abs(Number(c.base) - (Number(f.montoTipico) || 0)) >= 1;
}

/** ¿Este renglón tiene un cambio en el escenario? («Sigue igual» no es un cambio.) */
export const tieneCambio = (f) => !!(f && f.cambio && f.cambio.tipo !== "continua");

/**
 * Cuántas cosas cambian en cada paso, con UNA sola cuenta para toda la pantalla (los pasos de arriba, el filtro «Ver solo
 * lo que cambiaste» y los encabezados de cada grupo). 29-dic-2026: los pasos decían «5 cambios» y el filtro «(3)», porque
 * uno contaba lo nuevo y el otro no.
 *  - deActivos: renglones de un activo (paso 1) con un cambio.
 *  - propios:   renglones que no son de un activo (paso 3) con un cambio, o que pagas con tu capital (su cuota se acaba).
 *  - nuevos:    ingresos, gastos o deudas que agregas en el paso 3 («Lo nuevo»).
 * @param {object[]} filas  renglones del año ya con sus cambios
 * @param {Set<string>} clavesDeActivo  claves de los renglones conectados a un activo
 * @param {object[]} cambios  los cambios guardados en el escenario
 */
export function cuentaCambios(filas = [], clavesDeActivo = new Set(), cambios = []) {
  const propia = (f) => !clavesDeActivo.has(f.key) && f.origen !== "nuevo" && f.origen !== "venta";
  return {
    deActivos: filas.filter((f) => clavesDeActivo.has(f.key) && tieneCambio(f)).length,
    propios: filas.filter((f) => propia(f) && (tieneCambio(f) || !!f.vendido)).length,
    nuevos: cambios.filter((c) => c.tipo === "nuevo").length,
  };
}
