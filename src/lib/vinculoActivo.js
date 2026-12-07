// 6-dic-2026: el nombre del activo al que está ligada una deuda, para los exportes (Excel y PDF) de Deudas.
// Sin imports a propósito: lo cargan los exportes, que no necesitan el resto de la lógica de Mi futuro.
/** Nombre del activo al que está ligada una deuda (campo la; link y invId de datos viejos). */
export function nombreActivoVinculado(d, inversiones = []) {
  const id = d && (d.la || d.link || d.invId);
  if (!id) return "";
  const inv = (inversiones || []).find((x) => x && x.id === id);
  return inv ? inv.nombre || inv.n || "" : "";
}
