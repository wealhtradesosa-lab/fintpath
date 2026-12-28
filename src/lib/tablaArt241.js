// ═══════════════════════════════════════════════════════════════════════════
// TABLA PROGRESIVA ART. 241 ET (impuesto de renta persona natural)
// ─────────────────────────────────────────────────────────────────────────
// Fuente única de verdad para la tabla progresiva del Estatuto Tributario.
// Si cambia la ley (nuevos rangos o tarifas), MODIFICAR SOLO ACÁ.
// Todos los consumidores deben importar TABLA_ART_241 o calcImpRenta.
//
// CONSUMIDORES:
//   - src/lib/taxCO.js            (motor, estimarImpuesto)
//   - src/components/Formulario210.jsx (wizard F-210)
//   - src/components/SimuladorTributario.jsx (recomendaciones PV/AFC)
//   - scripts/verify_wizard_parity.mjs (test de paridad)
//
// HISTORIA: Antes de este módulo, la tabla estaba duplicada en 4 lugares.
// El test verify_wizard_parity.mjs detectaba la desincronización si ocurría,
// pero no prevenía el trabajo duplicado. Centralizar previene el problema
// de raíz.
//
// ESTRUCTURA DE LA TABLA:
// Cada fila representa un rango de UVT:
//   d: límite inferior del rango (exclusive; UVT > d)
//   h: límite superior (inclusive; UVT ≤ h)
//   t: tarifa marginal del rango (en %)
//   b: constante en UVT del impuesto hasta el comienzo del rango, tal como
//      la publica el Art. 241 ET (116, 788, 2296, 5901, 10352 UVT)
//
// El impuesto se calcula como:
//   impuesto = (b + (uvtBase - d) * t / 100) * UVT_año
// ═══════════════════════════════════════════════════════════════════════════

export const TABLA_ART_241 = [
  { d: 0,     h: 1090,     t: 0,  b: 0 },
  { d: 1090,  h: 1700,     t: 19, b: 0 },
  { d: 1700,  h: 4100,     t: 28, b: 116 },
  { d: 4100,  h: 8670,     t: 33, b: 788 },
  { d: 8670,  h: 18970,    t: 35, b: 2296 },
  { d: 18970, h: 31000,    t: 37, b: 5901 },
  { d: 31000, h: Infinity, t: 39, b: 10352 },
];

// 28-dic-2026 — Ley 2646 de 2026 (Ley de Rescate Económico), art. 48, que
// modifica el Art. 241 ET. Sancionada el 24-dic-2026 (Diario Oficial 53.733).
// Rige para el año gravable 2027 en adelante: crea un tramo del 9 % entre 720
// y 1.090 UVT; los demás tramos quedan igual y cada constante sube 33 UVT
// (9 % × 370 UVT ≈ 33). La tabla anterior (TABLA_ART_241) sigue siendo la de
// los años gravables hasta 2026, que todavía se declaran.
export const AG_DESDE_LEY_2646 = 2027;
export const TABLA_ART_241_LEY_2646 = [
  { d: 0,     h: 720,      t: 0,  b: 0 },
  { d: 720,   h: 1090,     t: 9,  b: 0 },
  { d: 1090,  h: 1700,     t: 19, b: 33 },
  { d: 1700,  h: 4100,     t: 28, b: 149 },
  { d: 4100,  h: 8670,     t: 33, b: 821 },
  { d: 8670,  h: 18970,    t: 35, b: 2329 },
  { d: 18970, h: 31000,    t: 37, b: 5934 },
  { d: 31000, h: Infinity, t: 39, b: 10385 },
];

/** Tabla del Art. 241 que corresponde a un año gravable (sin año: la de hasta 2026). */
export const tablaArt241ParaAG = (ag) =>
  Number(ag) >= AG_DESDE_LEY_2646 ? TABLA_ART_241_LEY_2646 : TABLA_ART_241;

// Calcula el impuesto de renta persona natural aplicando la tabla progresiva.
// @param {number} uvtBase - Base gravable dividida por el UVT del año
// @param {number} UVT - Valor del UVT del año (ej: 49799 para AG 2025)
// @param {number} [ag] - Año gravable. Desde 2027 aplica la tabla de la Ley 2646.
//                        Sin año se usa la tabla anterior (comportamiento histórico).
// @returns {number} Impuesto en pesos
export const calcImpRenta = (uvtBase, UVT, ag) => {
  const tabla = tablaArt241ParaAG(ag);
  for (let i = tabla.length - 1; i >= 0; i--) {
    if (uvtBase > tabla[i].d) {
      return (tabla[i].b + (uvtBase - tabla[i].d) * tabla[i].t / 100) * UVT;
    }
  }
  return 0;
};

/** Tarifa marginal (0–0,39) para una base en UVT en un año gravable. */
export const tarifaMarginalArt241 = (uvtBase, ag) => {
  const tabla = tablaArt241ParaAG(ag);
  for (let i = tabla.length - 1; i >= 0; i--) if (uvtBase > tabla[i].d) return tabla[i].t / 100;
  return 0;
};
