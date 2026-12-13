// ════════════════════════════════════════════════════════════════════════════
// Tarifas estándar de millaje del IRS (EE. UU.), por año fiscal y por tramo.
//
// 7-dic-2026 (revisor semanal de normas): el IRS subió la tarifa a mitad de
// 2026. Del 1-ene al 30-jun rige la IRS Notice 2026-10 (IR-2025-128): negocios
// $0.725, médico/mudanza militar $0.205. Desde el 1-jul-2026 rige el
// IRS Announcement 2026-11 (IR-2026-29), que modifica la Notice 2026-10:
// negocios $0.76, médico/mudanza militar $0.235. Caridad sigue en $0.14
// (fija por ley, IRC § 170(i)).
// https://www.irs.gov/tax-professionals/standard-mileage-rates
//
// La app pide las millas del AÑO completo, así que cuando un año tiene dos
// tarifas se usa el promedio ponderado por días (millas repartidas parejo en el
// año). Quien tenga el registro por fechas debe aplicar cada tarifa a sus millas.
//
// 2027: el IRS lo publica en diciembre. Mientras tanto se usa la última tarifa
// oficial vigente (la del 1-jul-2026) y se marca POR CONFIRMAR.
// ════════════════════════════════════════════════════════════════════════════

export const MILLAJE_CARIDAD = 0.14;

export const MILLAJE_POR_AÑO = {
  2026: [
    { desde: "2026-01-01", hasta: "2026-06-30", negocios: 0.725, medico: 0.205, norma: "IRS Notice 2026-10" },
    { desde: "2026-07-01", hasta: "2026-12-31", negocios: 0.76,  medico: 0.235, norma: "IRS Announcement 2026-11" },
  ],
  2027: [
    { desde: "2027-01-01", hasta: "2027-12-31", negocios: 0.76,  medico: 0.235, norma: "IRS Announcement 2026-11", porConfirmar: true },
  ],
};

const dias = (a, b) => Math.round((Date.UTC(...b) - Date.UTC(...a)) / 86400000) + 1;
const partes = (s) => { const [y, m, d] = s.split("-").map(Number); return [y, m - 1, d]; };

/** Tramos del año (si el año no está cargado, el más cercano). */
export function tramosMillaje(año) {
  if (MILLAJE_POR_AÑO[año]) return MILLAJE_POR_AÑO[año];
  const años = Object.keys(MILLAJE_POR_AÑO).map(Number);
  const cerca = años.reduce((b, y) => (Math.abs(y - año) < Math.abs(b - año) ? y : b), años[0]);
  return MILLAJE_POR_AÑO[cerca];
}

/** Tarifa anual por milla (promedio ponderado por días si el año tiene varios tramos). */
export function tarifaMillajeAnual(año, tipo = "negocios") {
  const t = tramosMillaje(año);
  let suma = 0, total = 0;
  for (const p of t) {
    const n = dias(partes(p.desde), partes(p.hasta));
    suma += p[tipo] * n; total += n;
  }
  return Math.round((suma / total) * 1e6) / 1e6;
}

/** Texto corto de la(s) tarifa(s) del año, para la pantalla. */
export function textoMillaje(año, tipo = "negocios") {
  const t = tramosMillaje(año);
  const f = (v) => `$${v.toFixed(3).replace(/0$/, "")}`;
  if (t.length === 1) return `${f(t[0][tipo])}/mile (${t[0].norma}${t[0].porConfirmar ? ", " + año + " rate pending" : ""})`;
  return t.map((p) => `${f(p[tipo])} from ${p.desde.slice(5).replace("-", "/")} (${p.norma})`).join(" · ")
    + ` → average ${f(tarifaMillajeAnual(año, tipo))}/mile`;
}
