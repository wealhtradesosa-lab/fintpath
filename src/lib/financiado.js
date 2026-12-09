// ═══════════════════════════════════════════════════════════════════════════
// Gasto que se paga con un crédito (9-dic-2026, Santiago: "el sistema debe facilitar la generación de conexiones entre
// egresos, ingresos, deudas y activos"; eligió «que no cuente doble»). Si la universidad se paga con un crédito, lo que
// sale de tu bolsillo es la cuota de la deuda, no la matrícula: contar los dos sería contar doble.
//
// Cómo: el gasto guarda `financiadoPor: <id de la deuda>` y queda fuera del flujo (sim: false), recordando cómo estaba
// (`simAntes`). Todo el motor ya respeta `sim: false`, así que ninguna cuenta cuenta doble. Los impuestos no filtran por
// `sim`, así que la deducción (p. ej. educación) se conserva. Si la deuda se borra, se apaga o se marca pagada, el gasto
// vuelve a como estaba (limpiarFinanciados).
// ═══════════════════════════════════════════════════════════════════════════

const deudaViva = (d) => !!d && d.sim !== false && !d.pagada;

/** Conecta o desconecta (deudaId vacío) un gasto con la deuda que lo paga. Devuelve el gas nuevo. */
export function financiarGasto(gas = {}, ref = {}, deudaId) {
  const items = gas[ref.cat] || [];
  return { ...gas, [ref.cat]: items.map((g, j) => {
    if (j !== ref.idx || !g) return g;
    if (deudaId) return g.financiadoPor ? { ...g, financiadoPor: deudaId } : { ...g, financiadoPor: deudaId, simAntes: g.sim === false ? false : true, sim: false };
    if (!g.financiadoPor) return g;
    const { financiadoPor, simAntes, ...r } = g; return { ...r, sim: simAntes === false ? false : undefined };
  }) };
}

/** Lista para un gasto que se va a guardar desde el formulario: aplica o quita la conexión sobre el ítem. */
export function aplicarFinanciado(item = {}, deudaId) {
  if (deudaId) return item.financiadoPor ? { ...item, financiadoPor: deudaId, sim: false } : { ...item, financiadoPor: deudaId, simAntes: item.sim === false ? false : true, sim: false };
  if (!item.financiadoPor) return item;
  const { financiadoPor, simAntes, ...r } = item; return { ...r, sim: simAntes === false ? false : undefined };
}

/** Gastos que vuelven a contar porque su deuda ya no existe, se apagó o se pagó. Devuelve el mismo objeto si no cambia nada. */
export function limpiarFinanciados(gas = {}, deudas = []) {
  const vivas = new Set((deudas || []).filter(deudaViva).map((d) => d.id).filter(Boolean));
  let cambia = false;
  const out = {};
  Object.entries(gas || {}).forEach(([cat, items]) => {
    out[cat] = (items || []).map((g) => {
      if (!g || !g.financiadoPor || vivas.has(g.financiadoPor)) return g;
      cambia = true; const { financiadoPor, simAntes, ...r } = g; return { ...r, sim: simAntes === false ? false : undefined };
    });
  });
  return cambia ? out : gas;
}

/** Deudas que se pueden elegir para pagar un gasto. */
export const deudasParaFinanciar = (deudas = []) => (deudas || []).filter((d) => deudaViva(d) && d.id);

/** Gastos que paga una deuda: [{ cat, idx, nombre }]. */
export function gastosQuePaga(gas = {}, deudaId) {
  const out = [];
  Object.entries(gas || {}).forEach(([cat, items]) => (items || []).forEach((g, idx) => { if (g && deudaId && g.financiadoPor === deudaId) out.push({ cat, idx, nombre: g.c || g.n || g.nombre || cat }); }));
  return out;
}
