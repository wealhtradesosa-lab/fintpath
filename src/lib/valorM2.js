// 9-dic-2026 (Santiago: "cuando uno ponga un lote, local o propiedad podría ser bueno poner el valor por metro
// cuadrado si no se sabe el valor total, pero sí sabe más o menos el valor del m² y los metros").
// El valor del activo sigue siendo `va` (una sola verdad); m2 y valorM2 solo quedan anotados para recordar
// de dónde salió y volver a calcular.

export const TIPOS_M2 = ["Real Estate", "Bodega", "Lote", "Local Comercial"];

const num = (v) => { const x = parseFloat(v); return Number.isFinite(x) ? Math.abs(x) : 0; };

// Devuelve 0 si falta algo.
export function valorPorM2(m2, valorM2) {
  const a = num(m2), b = num(valorM2);
  return a > 0 && b > 0 ? Math.round(a * b) : 0;
}

// Campos que se guardan en el activo (o undefined para no ensuciar).
export function m2ParaGuardar(form = {}) {
  if (!TIPOS_M2.includes(form.tipo)) return { m2: undefined, valorM2: undefined };
  const a = num(form.m2), b = num(form.valorM2);
  return a > 0 && b > 0 ? { m2: a, valorM2: b } : { m2: undefined, valorM2: undefined };
}
