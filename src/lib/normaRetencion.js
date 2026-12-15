// 14-dic-2026 (Santiago: «debe ser una política clara para todos según la norma vigente, siempre»).
// Tablas de retención y autorretención POR VIGENCIA: cada pago usa la norma que regía ese día.
//
// Cronología (verificada en normograma DIAN y comunicados, dic-2026):
//  · Decreto 242 de 2024: autorretención especial por actividad (ej. 6810 inmobiliarias 1,10 %).
//  · Decreto 572 de 2025, desde el 1-jun-2025: sube tarifas (ej. 6810 al 3,50 %) y baja bases mínimas.
//  · Auto Consejo de Estado 7-may-2026 + Comunicado DIAN 070: desde el 8-may-2026 vuelven las normas anteriores.
//  · Auto Consejo de Estado 2-jun-2026 (Exp. 30229): revoca la suspensión; el 572 vuelve a regir desde el 1-jul-2026.
// Solo se cargan las actividades verificadas una por una en el texto de cada decreto. Una actividad que no está aquí
// no se inventa: la persona escribe su tarifa (y se le dice que la confirme con su contador).

export const VIGENCIAS = [
  { id: "d242", desde: "2024-03-01", hasta: "2025-05-31", norma: "Decreto 242 de 2024" },
  { id: "d572", desde: "2025-06-01", hasta: "2026-05-07", norma: "Decreto 572 de 2025" },
  { id: "d242", desde: "2026-05-08", hasta: "2026-06-30", norma: "Decreto 242 de 2024 (Decreto 572 suspendido; Comunicado DIAN 070)" },
  { id: "d572", desde: "2026-07-01", hasta: null, norma: "Decreto 572 de 2025 (Auto Consejo de Estado 2-jun-2026)" },
];

// Autorretención especial a título de renta (art. 1.2.6.8 DUR 1625 de 2016), por código CIIU.
export const AUTORRETENCION = {
  d242: { 5511: 0.011, 5514: 0.011, 5519: 0.011, 6492: 0.011, 6493: 0.011, 6494: 0.011, 6499: 0.011, 6619: 0.011, 6810: 0.011, 6820: 0.011, 7020: 0.011, 6910: 0.011, 7310: 0.011, 9329: 0.011 },
  d572: { 4111: 0.035, 4112: 0.011, 5511: 0.011, 5512: 0.035, 5513: 0.035, 5514: 0.035, 5519: 0.035, 6492: 0.035, 6493: 0.035, 6494: 0.035, 6499: 0.035, 6611: 0.011, 6619: 0.035, 6810: 0.035, 6820: 0.035, 7020: 0.011, 6910: 0.011, 7310: 0.011, 9329: 0.035 },
};

export const ACTIVIDADES = [
  [6810, "Inmobiliarias con bienes propios o arrendados"],
  [6820, "Inmobiliarias a cambio de una retribución o por contrata"],
  [6499, "Otras actividades de servicio financiero (créditos, inversiones)"],
  [6493, "Compra de cartera o factoring"],
  [6494, "Otras actividades de distribución de fondos"],
  [6492, "Fondos de empleados y sector solidario"],
  [6619, "Auxiliares de servicios financieros"],
  [5511, "Alojamiento en hoteles"],
  [5514, "Alojamiento rural"],
  [5519, "Otros tipos de alojamiento para visitantes"],
  [7020, "Consultoría de gestión"],
  [6910, "Contabilidad y asesoría tributaria"],
  [7310, "Publicidad"],
  [9329, "Otras actividades recreativas y de esparcimiento"],
];

const dia = (s) => new Date(s + "T00:00:00Z").getTime();
export function vigenciaDe(fecha) {
  const t = typeof fecha === "number" ? fecha : dia(String(fecha).slice(0, 10));
  return VIGENCIAS.find((v) => t >= dia(v.desde) && (v.hasta == null || t <= dia(v.hasta))) || VIGENCIAS[VIGENCIAS.length - 1];
}

/** Tarifa de autorretención para un CIIU en una fecha. { tasa, norma } o null si la actividad no está cargada. */
export function tarifaAutorretencion(ciiu, fecha) {
  const v = vigenciaDe(fecha), t = (AUTORRETENCION[v.id] || {})[Number(ciiu)];
  return t == null ? null : { tasa: t, norma: v.norma };
}

/**
 * Autorretención de un año: los ingresos gravados se reparten por días entre las normas que rigieron ese año.
 * owner.autorretencion: { aplica: false } la apaga; { tasa } la fija a mano. Devuelve { anual, tramos, origen }.
 */
export function autorretencionAnual(owner, ingresosGravados, ano) {
  const base = Math.max(0, Number(ingresosGravados) || 0), cfg = owner?.autorretencion || {};
  if (!owner || owner.type !== "juridica" || base <= 0 || cfg.aplica === false) return { anual: 0, tramos: [], origen: cfg.aplica === false ? "no-aplica" : "ninguna" };
  if (cfg.tasa != null && cfg.tasa !== "" && Number(cfg.tasa) >= 0) return { anual: base * Number(cfg.tasa), tramos: [{ tasa: Number(cfg.tasa), dias: 365, norma: "Tarifa escrita por ti" }], origen: "tuya" };
  if (!owner.ciiu) return { anual: 0, tramos: [], origen: "sin-ciiu" };
  const ini = dia(`${ano}-01-01`), fin = dia(`${ano}-12-31`), DIA = 86400000, total = (fin - ini) / DIA + 1;
  const tramos = [];
  for (let t = ini; t <= fin; t += DIA) {
    const r = tarifaAutorretencion(owner.ciiu, t);
    if (!r) return { anual: 0, tramos: [], origen: "sin-tarifa" };
    const ult = tramos[tramos.length - 1];
    if (ult && ult.norma === r.norma) ult.dias++; else tramos.push({ tasa: r.tasa, norma: r.norma, dias: 1 });
  }
  const anual = tramos.reduce((a, x) => a + base * x.tasa * (x.dias / total), 0);
  return { anual, tramos, origen: "ley" };
}
