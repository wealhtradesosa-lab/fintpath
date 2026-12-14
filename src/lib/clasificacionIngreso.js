// ═══════════════════════════════════════════════════════════════════════════
// clasificacionIngreso.js — Cómo se clasifica el ingreso que genera un activo.
//
// 14-dic-2026 (Santiago: «cada activo que genere un ingreso debería poder
// especificarse cómo se clasifica»). Antes la categoría salía sola del tipo de
// activo: un inmueble era arriendo, un fondo o una acción era dividendos y lo
// demás era rendimiento. RAPICREDTI FONDEO (un fondeo de créditos que paga
// intereses) estaba como «Fondo de Inversión» y su ingreso salía como
// dividendos: a la sociedad casi no se le calculaba renta.
//
// Ahora el usuario la escoge en la ficha del activo. Si no escoge, todo queda
// como antes (misma categoría y mismo código fiscal), para que ningún número
// cambie sin que él lo decida.
// ═══════════════════════════════════════════════════════════════════════════

export const INMUEBLES = ["Real Estate", "Local Comercial", "Bodega"];
export const PARTICIPACIONES = ["Acciones", "Fondo de Inversión"];

// Las mismas categorías y códigos fiscales de la página Ingresos (IngresosModule: CATS y DEFAULT_FISCAL_CODE).
export const CLASIFICACIONES = [
  { v: "Arriendo", l: "Arrendamiento", fiscalCode: "NOL_ARRIENDO_INMUEBLE" },
  { v: "Rendimiento", l: "Intereses o rendimientos (préstamos, fondeo de créditos, otros)", fiscalCode: "CAP_RENDIMIENTO_GENERICO" },
  { v: "Intereses bancarios", l: "Intereses bancarios / CDT", fiscalCode: "CAP_INTERESES_BANCARIOS" },
  { v: "Utilidad FIC", l: "Utilidad de fondo (FIC)", fiscalCode: "CAP_FIC" },
  { v: "Dividendos", l: "Dividendos", fiscalCode: "DIV_ART49_GRAVADOS" },
  { v: "Negocio", l: "Ingresos de negocio", fiscalCode: "NOL_NEGOCIO" },
  { v: "Otro", l: "Otros ingresos", fiscalCode: "NOL_OTROS" },
];

/** Lo que la app supone hoy según el tipo de activo (no cambia los datos que ya existen). */
export function clasificacionPorTipo(tipo) {
  if (INMUEBLES.includes(tipo)) return { categoria: "Arriendo", fiscalCode: "NOL_ARRIENDO_INMUEBLE", v: "Arriendo" };
  if (PARTICIPACIONES.includes(tipo)) return { categoria: "Dividendos", fiscalCode: "DIV_ART49_GRAVADOS", v: "Dividendos" };
  return { categoria: "Rentas de capital", fiscalCode: "CAP_RENDIMIENTO_GENERICO", v: "Rendimiento" };
}

/**
 * Categoría y código fiscal del ingreso de un activo.
 * @param {string} tipo      tipo del activo
 * @param {string} elegida   clasificación que escogió el usuario ("" = la que supone la app)
 */
export function clasificacionIngreso(tipo, elegida) {
  const op = CLASIFICACIONES.find((c) => c.v === elegida);
  if (!op) return { ...clasificacionPorTipo(tipo), clasificacion: undefined };
  return { categoria: op.v, fiscalCode: op.fiscalCode, v: op.v, clasificacion: op.v };
}

/** Prefijo del nombre automático del ingreso («Renta — X», «Dividendos — X», «Rendimiento — X»). */
export function prefijoNombre(tipo, elegida) {
  const v = clasificacionIngreso(tipo, elegida).v;
  if (v === "Arriendo") return "Renta";
  if (v === "Dividendos") return "Dividendos";
  if (v === "Rendimiento" || v === "Intereses bancarios") return elegida ? "Intereses" : "Rendimiento";
  return "Ingreso";
}
