/**
 * De dónde sale «rinde», en palabras y con sus cifras: lo que trae, menos lo que gasta, más lo que se valoriza, sobre lo
 * que vale. Las piezas que se dicen suman siempre el porcentaje que se muestra: una tasa negativa en la ficha también se dice.
 * @param a  activo de ecosistema() (usa `cuenta` y `reinvierte`)
 * @param fm formato de moneda
 */
export function textoCuenta(a, fm) {
  const c = a.cuenta;
  if (!c || !(c.valor > 0)) return "";
  const piezas = [];
  if (c.renta > 0.5) piezas.push(`${fm(c.renta)} ${a.reinvierte > 0.5 ? "que rinde según la tasa de su ficha" : "de ingresos"}`);
  else if (c.renta < -0.5) piezas.push(`menos ${fm(-c.renta)} que pierde según la tasa de su ficha`);
  if (c.gastos > 0.5) piezas.push(`menos ${fm(c.gastos)} de gastos`);
  if (Math.abs(c.valorizacion) > 0.5) piezas.push(`${c.valorizacion > 0 ? "más" : "menos"} ${fm(Math.abs(c.valorizacion))} de valorización`);
  return piezas.length ? ` La cuenta: ${piezas.join(", ")}, sobre los ${fm(c.valor)} que vale.` : "";
}

/** Lo conectado que empieza en un año futuro, cada cosa con su año: se dice aparte, porque hoy no cuenta. */
export function textoFuturo(a, fm) {
  const partes = (a.futuro || []).map((e) => {
    const piezas = [];
    if (e.entra > 0.5) piezas.push(`le entrarán ${fm(e.entra)} al año`);
    if (e.sale > 0.5) piezas.push(`le saldrán ${fm(e.sale)} al año`);
    return piezas.length ? `desde ${e.desde} ${piezas.join(" y ")}` : `tiene algo que empieza en ${e.desde}`;
  });
  if (!partes.length) return "";
  const t = partes.join("; ");
  return `${t[0].toUpperCase()}${t.slice(1)}. Es lo proyectado: hoy no cuenta.`;
}
