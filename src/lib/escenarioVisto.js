// ═══════════════════════════════════════════════════════════════════════════
// escenarioVisto.js — «Resultado» y «Ajusta» de Próximos 10 años hablan del mismo escenario.
//
// 31-dic-2026 (Santiago, con dos capturas: el resultado decía una cosa y la tabla otra: «parece que lee mal o trae algo
// viejo»). Había tres maneras de terminar mirando dos versiones distintas sin que nada lo dijera:
//   1. El resultado abierto era una copia de cuando se abrió: no cambiaba aunque el escenario se editara y se guardara.
//   2. Con cambios sin guardar, el resultado mostraba la versión guardada (la de antes) y la tabla, los cambios.
//   3. «Ajusta» abría el último escenario editado, no el que se estaba mirando en «Resultado».
// Reglas, en funciones puras (sin React), probadas en tests/unit/escenario-visto.test.js.
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Qué se muestra al abrir un escenario en «Resultado». Siempre se arma con lo de ahora, nunca con una copia vieja.
 * @param planes      los escenarios guardados, ya proyectados: [{ id, nombre, descripcion, r }]
 * @param ver         lo que se pidió ver: { id } (un escenario guardado; `id: null` = el que estás armando) y, si se pidió
 *                    ver la versión guardada aunque haya cambios, `guardada: true`
 * @param editandoId  el escenario que está abierto en «Ajusta» (null si es uno nuevo)
 * @param sinGuardar  si lo que hay en «Ajusta» tiene cambios sin guardar
 * @param enAjusta    lo que hay ahora mismo en «Ajusta», ya proyectado: { nombre, r }
 * @returns {{ plan: object, version: "guardado"|"conCambios"|"guardadaSinCambios"|"nuevoSinGuardar" } | null}
 *   - "guardado": el escenario tal como está guardado, y es lo mismo que hay en «Ajusta» (o es otro escenario).
 *   - "conCambios": el escenario con los cambios de «Ajusta» que todavía no se guardan (lo mismo que se ve en la tabla).
 *   - "guardadaSinCambios": pediste ver cómo quedó guardado; no incluye los cambios sin guardar.
 *   - "nuevoSinGuardar": un escenario nuevo que todavía no tiene nombre ni está guardado.
 */
export function resultadoQueSeVe({ planes = [], ver = null, editandoId = null, sinGuardar = false, enAjusta = null } = {}) {
  if (!ver) return null;
  if (ver.id == null) return enAjusta && sinGuardar && editandoId == null ? { plan: { ...enAjusta }, version: "nuevoSinGuardar" } : null;
  const guardado = planes.find((p) => p && p.id === ver.id);
  if (!guardado) return null;
  if (ver.id !== editandoId || !sinGuardar || !enAjusta) return { plan: guardado, version: "guardado" };
  if (ver.guardada) return { plan: guardado, version: "guardadaSinCambios" };
  return { plan: { ...guardado, r: enAjusta.r }, version: "conCambios" };
}

/**
 * Al pasar de «Resultado» a «Ajusta» por el menú, qué se hace con el escenario que se estaba mirando.
 * @returns {"abrir"|"avisar"|"nada"}
 *   - "abrir": «Ajusta» abre ese escenario (no se pierde nada: lo que había abierto estaba guardado).
 *   - "avisar": lo que hay en «Ajusta» tiene cambios sin guardar; no se toca y se dice cómo abrir el otro.
 *   - "nada": ya es el mismo, o no se estaba mirando ninguno guardado.
 */
export function alPasarAAjusta({ viendoId = null, editandoId = null, sinGuardar = false, existe = false } = {}) {
  if (viendoId == null || !existe || viendoId === editandoId) return "nada";
  return sinGuardar ? "avisar" : "abrir";
}
