// ════════════════════════════════════════════════════════════════════════════
// Moneda de las rentas que salen de un activo por tasa (capital × tasa).
//
// 6-dic-2026 (Santiago: "el dividendo de IBKR lo está mostrando en dólares
// mientras el resto está en pesos"). Al guardar un activo en dólares con
// «renta por tasa», la renta se calculaba sobre el valor del activo (dólares)
// pero se guardaba con la moneda del campo «Moneda de la renta», que por
// defecto es pesos. Resultado: US$733 al mes contados como $733 pesos, y el
// capital (US$40.000) mostrado como $40.000 pesos.
//
// Regla: una renta por tasa está en la moneda del activo, porque sale de su
// valor. El formulario ya guarda así; esto arregla lo guardado antes.
// ════════════════════════════════════════════════════════════════════════════

const casiIgual = (a, b) => a > 0 && b > 0 && Math.abs(a - b) <= Math.max(1, b * 0.01);

/** Devuelve la lista de ingresos con la moneda de las rentas por tasa igual a la de su activo. */
export function repararMonedaRentasTasa(ingresos, inv) {
  if (!Array.isArray(ingresos) || !Array.isArray(inv) || !ingresos.length) return ingresos;
  const porId = new Map(inv.filter((a) => a && a.id != null).map((a) => [a.id, a]));
  let cambio = false;
  const out = ingresos.map((ing) => {
    if (!ing || !ing.desdePatrimonio || ing.activoId == null) return ing;
    const cap = Number(ing.capital) || 0, tasa = Number(ing.tasa) || 0;
    if (!(cap > 0 && tasa > 0)) return ing;
    const a = porId.get(ing.activoId);
    if (!a) return ing;
    const monA = a.moneda === "USD" ? "USD" : "COP";
    const monI = ing.moneda === "USD" ? "USD" : "COP";
    if (monA === monI) return ing;
    // Solo si el capital de la renta es el valor del activo (así se calculó).
    if (!casiIgual(cap, Math.abs(Number(a.va) || 0))) return ing;
    cambio = true;
    return { ...ing, moneda: monA };
  });
  return cambio ? out : ingresos;
}
