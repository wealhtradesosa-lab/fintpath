// ═══════════════════════════════════════════════════════════════════════════
// Los años de un selector (1-ene-2027)
//
// Santiago (1-ene-2027): «si en Mi dinero yo dije que algo deja de rentar en una fecha específica, usted no tiene por qué
// moverla o cambiarla»; «si yo dije en 2026 que en 2027 vendía [un activo], ahora por cambio de año me sale que en 2027 no
// se vende sino en 2028».
//
// Los selectores de año ofrecían solo desde el año en curso (o desde el siguiente). Al cambiar el calendario, un año
// guardado que ya no estaba en la lista se veía como el primero de la lista, y al guardar la ficha se cambiaba o se borraba.
//
// Regla: el año guardado SIEMPRE está en la lista, aunque ya haya pasado. Lo que la persona escribió se muestra y se guarda
// tal cual; solo ella lo cambia.
// ═══════════════════════════════════════════════════════════════════════════

/** El año escrito (número) o null si no hay ninguno. */
export const anioEscrito = (v) => { const a = Math.round(Number(v)); return Number.isFinite(a) && a > 1900 ? a : null; };

/**
 * Años para un selector: `cuantos` años desde `desde`, más el año guardado si no está entre ellos (en su orden).
 * @param {number} desde     primer año que se ofrece
 * @param {number} cuantos   cuántos años se ofrecen
 * @param {number|string} [guardado]  el año que la persona ya tenía
 * @returns {number[]}
 */
export function opcionesAnio(desde, cuantos, guardado) {
  const lista = Array.from({ length: Math.max(0, cuantos) }, (_, k) => desde + k), g = anioEscrito(guardado);
  return g != null && !lista.includes(g) ? [...lista, g].sort((a, b) => a - b) : lista;
}
