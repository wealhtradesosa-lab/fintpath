// ═══════════════════════════════════════════════════════════════════════════
// 10-dic-2026 — Ventanas de FINPATHIA en vez de las del navegador (Santiago: "saca mensajes en
// otro diseño, nada que ver; en varias partes pasa esto"). avisar / confirmar / pedir devuelven
// una promesa y las muestra <DialogosFinpathia/>, montado una vez en App. Sin ese componente
// (pruebas, exportaciones fuera de la app) se usa la ventana del navegador como respaldo.
// ═══════════════════════════════════════════════════════════════════════════

let host = null;

/** Lo usa <DialogosFinpathia/> para recibir las ventanas. Devuelve la función para soltarlo. */
export function registrarHost(fn) {
  host = fn;
  return () => { if (host === fn) host = null; };
}

const w = () => (typeof window !== "undefined" ? window : null);

/** Un aviso con un solo botón («Entendido»). */
export function avisar(texto, opciones = {}) {
  if (host) return host({ tipo: "aviso", texto: String(texto ?? ""), ...opciones });
  try { w()?.alert?.(texto); } catch { /* sin ventana */ }
  return Promise.resolve();
}

/** Una pregunta de sí o no. Resuelve true si la persona confirma. */
export function confirmar(texto, opciones = {}) {
  if (host) return host({ tipo: "confirmar", texto: String(texto ?? ""), ...opciones });
  try { return Promise.resolve(!!w()?.confirm?.(texto)); } catch { return Promise.resolve(false); }
}

/** Pide un texto corto. Resuelve el texto escrito, o null si cancela. */
export function pedir(texto, valor = "", opciones = {}) {
  if (host) return host({ tipo: "pedir", texto: String(texto ?? ""), valor: String(valor ?? ""), ...opciones });
  try { const r = w()?.prompt?.(texto, valor); return Promise.resolve(r == null ? null : String(r)); } catch { return Promise.resolve(null); }
}
