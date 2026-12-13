// ═══════════════════════════════════════════════════════════════════════════
// FINPATHIA · Los hitos especiales de tus 10 años
//
// 13-dic-2026 (Santiago: «falta resaltar mejor los hitos: este año empiezas a
// recibir pensión, o empiezas a pagar la universidad de los hijos… marcar los
// hitos más especiales, evidenciarlos más»). Separa los momentos de vida
// (pensión, universidad, dejar el salario, quedar sin deudas, recibir la casa,
// vender algo grande) de los movimientos de rutina (aportes a una inversión).
// Cada hito trae su ícono (trazo SVG de 24×24, que también dibuja el video).
// ═══════════════════════════════════════════════════════════════════════════
import { fmM } from "./informeTheme.js";
import { tx } from "./region.js";

export const ICONOS = {
  pension: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M15 8.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.4 0-2.6-.6-3.1-1.6M12 5.5v13",
  educacion: "M2 9l10-5 10 5-10 5-10-5zM6 11v5c0 1.5 2.7 3 6 3s6-1.5 6-3v-5M22 9v6",
  salario: "M3 8h18v12H3zM9 8V5h6v3M3 13h18",
  deudas: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M7.5 12.5l3 3 6-6.5",
  casa: "M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6",
  venta: "M3 12V3h9l9 9-9 9-9-9zM7.5 7.5h.01",
  ingreso: "M12 19V5M5 12l7-7 7 7",
  libera: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M7 12h10",
  gasto: "M12 5v14M5 12l7 7 7-7",
};
export const COLORES = { pension: "#00C805", educacion: "#A78BFA", salario: "#4DA3FF", deudas: "#3DFF52", casa: "#F5C542", venta: "#F5C542", ingreso: "#00C805", libera: "#3DFF52", gasto: "#FF9F43" };
const ORDEN = ["pension", "educacion", "gasto", "salario", "ingreso", "deudas", "casa", "venta", "libera"];

const esPension = (s) => /pensi[oó]n|jubila|retiro/i.test(String(s || ""));
const esEducacion = (s) => /universi|colegio|educaci|semestre|matr[ií]cula|estudio|maestr|posgrado|intercambio|manutenci/i.test(String(s || ""));
const n = (v) => Number(v) || 0;
const nombreDe = (texto) => (/[«"]([^»"]+)[»"]/.exec(String(texto || "")) || [])[1] || "";
const recibeDe = (texto) => { const m = /recibes \$?([\d.]+)/i.exec(String(texto || "")); return m ? Number(m[1].replace(/\./g, "")) : 0; };

/**
 * Hitos especiales por año del plan: devuelve un arreglo de N listas (año 1 = índice 0),
 * cada una ordenada de más a menos importante: { tipo, titulo, detalle, color, icono }.
 */
export function hitosEspeciales(r = {}, N = 10) {
  const out = Array.from({ length: N }, () => []);
  // clase: qué mueve el hito («Gasto que empieza», «Ingreso que termina»…), para que los gastos se lean como hitos también.
  const CLASE = { pension: tx("Ingreso que empieza", "Income starts"), ingreso: tx("Ingreso que empieza", "Income starts"), gasto: tx("Gasto que empieza", "Expense starts"), libera: tx("Gasto que termina", "Expense ends"),
    salario: tx("Ingreso que termina", "Income ends"), deudas: tx("Deuda", "Debt"), casa: tx("Patrimonio", "Assets"), venta: tx("Patrimonio", "Assets") };
  const pon = (t, tipo, titulo, detalle, clase) => { const i = Math.round(n(t)) - 1; if (i >= 0 && i < N) out[i].push({ tipo, titulo, detalle, clase: clase || CLASE[tipo] || "", color: COLORES[tipo], icono: ICONOS[tipo] }); };
  const fut = r.futuros || {};
  (fut.ingresos || []).forEach((x) => {
    if (esPension(x.nombre)) pon(x.desde, "pension", tx(`Empiezas a recibir tu pensión: ${x.nombre}`, `Your pension starts: ${x.nombre}`), tx(`+${fmM(x.mensual)} al mes, en pesos de hoy.`, `+${fmM(x.mensual)} a month, in today's money.`));
    else pon(x.desde, "ingreso", tx(`Empieza un ingreso nuevo: ${x.nombre}`, `New income starts: ${x.nombre}`), tx(`+${fmM(x.mensual)} al mes, en pesos de hoy.`, `+${fmM(x.mensual)} a month, in today's money.`));
  });
  (fut.gastos || []).forEach((x) => {
    if (x.deCompra != null) return;
    const mes = n(x.anual) / 12;
    if (esPension(x.nombre)) pon(x.desde, "gasto", tx(`Empiezas a aportar a pensión: ${x.nombre}`, `Pension contributions start: ${x.nombre}`), tx(`−${fmM(mes)} al mes, en pesos de hoy.`, `−${fmM(mes)} a month, in today's money.`));
    else if (esEducacion(x.nombre)) pon(x.desde, "educacion", tx(`Empiezas a pagar ${x.nombre}`, `You start paying ${x.nombre}`), tx(`−${fmM(mes)} al mes, en pesos de hoy.`, `−${fmM(mes)} a month, in today's money.`), tx("Gasto que empieza", "Expense starts"));
    else pon(x.desde, "gasto", tx(`Empieza un gasto nuevo: ${x.nombre}`, `New expense starts: ${x.nombre}`), tx(`−${fmM(mes)} al mes, en pesos de hoy.`, `−${fmM(mes)} a month, in today's money.`));
    if (n(x.hasta) > 0 && n(x.hasta) < 99) pon(n(x.hasta) + 1, esEducacion(x.nombre) ? "educacion" : "libera", tx(`Termina ${x.nombre}`, `${x.nombre} ends`), tx(`Dejas de pagar ${fmM(mes)} al mes.`, `You stop paying ${fmM(mes)} a month.`), tx("Gasto que termina", "Expense ends"));
  });
  (fut.activos || []).forEach((x) => pon(x.entrega, "casa", tx(`Recibes ${x.nombre}`, `You receive ${x.nombre}`), ""));
  const laborales = (r.ingSeVan || []).filter((x) => !x.pasivo && n(x.desde) >= 2 && !/cesant/i.test(x.nombre));
  [...new Set(laborales.map((x) => x.desde))].forEach((t) => { const xs = laborales.filter((x) => x.desde === t);
    pon(t, "salario", tx(xs.length > 1 ? "Dejas de recibir tus salarios" : `Dejas de recibir ${xs[0].nombre}`, xs.length > 1 ? "Your salaries stop" : `${xs[0].nombre} stops`), tx(`${xs.map((x) => x.nombre).join(", ")}: −${fmM(xs.reduce((s, x) => s + n(x.mensual), 0))} al mes, en pesos de hoy. Desde aquí vives de lo que te dan tus inversiones.`, `${xs.map((x) => x.nombre).join(", ")}: −${fmM(xs.reduce((s, x) => s + n(x.mensual), 0))} a month. From here you live on your investments.`)); });
  (r.seVan || []).filter((g) => n(g.desde) >= 2 && g.origen !== "venta").forEach((g) => {
    if (esEducacion(g.nombre)) pon(g.desde, "educacion", tx(`Termina ${g.nombre}`, `${g.nombre} ends`), tx(`Dejas de pagar ${fmM(g.mensual)} al mes, en pesos de hoy.`, `You stop paying ${fmM(g.mensual)} a month.`), tx("Gasto que termina", "Expense ends"));
    else if (n(g.mensual) >= 3000000 || /arriendo|alquiler|rent/i.test(g.nombre)) pon(g.desde, "libera", tx(`Dejas de pagar ${g.nombre}`, `You stop paying ${g.nombre}`), tx(`${fmM(g.mensual)} al mes menos, en pesos de hoy.`, `${fmM(g.mensual)} less a month.`));
  });
  (r.alertas || []).forEach((a) => {
    if (a.tipo === "valorizacion_obra") pon(a.anio, "casa", tx(`${nombreDe(a.texto) || "Tu obra"} queda lista`, `${nombreDe(a.texto) || "Your build"} is ready`), String(a.texto || "").replace(/^(En|In) \d{4},? /, "").replace(/^./, (c) => c.toUpperCase()));
    if (a.tipo === "activo_termina") { const rec = recibeDe(a.texto), pat = n((r.filas || [])[Math.max(0, a.anio - 1)]?.patrimonio);
      if (rec > 0 && (!pat || rec >= pat * 0.1)) pon(a.anio, "venta", tx(`Vendes ${nombreDe(a.texto)}`, `You sell ${nombreDe(a.texto)}`), tx(`Recibes ${fmM(rec)}.`, `You receive ${fmM(rec)}.`)); }
  });
  (r.deudas || []).forEach((d) => { if (n(d.finAnio) >= 2 && n(d.finAnio) <= N && n(d.saldo) > 0) pon(d.finAnio, "deudas", tx(`Terminas de pagar ${d.nombre}`, `${d.nombre} is paid off`), tx(`Debías ${fmM(d.saldo)} hoy.`, `You owed ${fmM(d.saldo)} today.`)); });
  const filas = r.filas || [];
  for (let t = 2; t <= N; t++) { const a = n(filas[t - 1]?.deuda), b = n(filas[t]?.deuda); if (a > 0.5 && b <= 0.5) { pon(t, "deudas", tx("Quedas sin deudas", "You're debt-free"), tx("Desde este año no le debes a nadie.", "From this year you owe nothing.")); } }
  return out.map((xs) => {
    const vistos = new Set();
    return xs.filter((x) => (vistos.has(x.titulo) ? false : vistos.add(x.titulo))).sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo));
  });
}

/** Rótulo corto para la marca sobre la gráfica. */
export const ETIQUETA_HITO = {
  pension: () => tx("Pensión", "Pension"), educacion: () => tx("Estudios", "Education"), salario: () => tx("Sin salario", "No salary"), deudas: () => tx("Sin deudas", "Debt-free"),
  casa: () => tx("Casa lista", "Home ready"), venta: () => tx("Vendes", "Sale"), ingreso: () => tx("Nuevo ingreso", "New income"), gasto: () => tx("Nuevo gasto", "New expense"), libera: () => tx("Menos gasto", "Less spending"),
};

// 13-dic-2026 (Santiago: «cosas que realmente cambian en el año»). Partida por partida, lo que entra y lo que sale cada año
// (lo mismo que la lista «Ver la lista completa»), para mostrar lo que de verdad se movió frente al año anterior: lo que
// empieza, lo que se acaba y lo que cambia más que la inflación.
function partidas(f = {}, d = 1) {
  const e = new Map(), s = new Map(), suma = (m, k, v) => { if (!k || !(Math.abs(v) > 0.5)) return; m.set(k, (m.get(k) || 0) + v / d); };
  (f.ingresosLab || []).forEach((x) => suma(e, x.nombre, n(x.anual) / 12));
  (f.porActivo || []).filter((a) => n(a.renta) > 0.5).forEach((a) => suma(e, a.nombre, n(a.renta) / 12));
  (f.rentasSueltas || []).forEach((x) => suma(e, x.nombre, n(x.renta) / 12));
  (f.gastosItems || []).filter((g) => !g.seFue).forEach((g) => suma(s, g.nombre, n(g.anual) / 12));
  (f.cuotasItems || []).forEach((x) => suma(s, tx(`Cuota ${x.nombre}`, `${x.nombre} payment`), n(x.anual) / 12));
  (f.gastosFut || []).forEach((x) => suma(s, x.nombre, n(x.anual) / 12));
  if (n(f.impuesto) > 0.5) suma(s, tx("Impuesto de renta estimado", "Estimated income tax"), n(f.impuesto) / 12);
  return { e, s };
}
export function cambiosDelAnio(filas = [], dF = () => 1, { max = 3, minimo = 1000000 } = {}) {
  const F = filas.slice(1), P = F.map((f) => partidas(f, dF(f) || 1));
  return F.map((f, i) => {
    if (i === 0) return { entra: [], sale: [] };
    const lado = (a, b) => { const out = []; new Set([...a.keys(), ...b.keys()]).forEach((k) => { const antes = a.get(k) || 0, ahora = b.get(k) || 0, dl = ahora - antes;
      const nuevo = antes < 0.5 && ahora > 0.5, fin = antes > 0.5 && ahora < 0.5;
      if (Math.abs(dl) >= minimo && (nuevo || fin || Math.abs(dl) > Math.max(antes, ahora) * 0.12)) out.push({ nombre: k, antes, ahora, delta: dl, nuevo, fin }); });
      return out.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)).slice(0, max); };
    return { entra: lado(P[i - 1].e, P[i].e), sale: lado(P[i - 1].s, P[i].s) };
  });
}
/** Una línea corta por cambio, para la tarjeta y el video. */
export function textoCambio(c, ladoEntra, conMonto = true) {
  if (!conMonto) return c.nuevo ? tx(`Empieza ${c.nombre}`, `${c.nombre} starts`) : c.fin ? (ladoEntra ? tx(`Se acaba ${c.nombre}`, `${c.nombre} ends`) : tx(`Ya no pagas ${c.nombre}`, `No longer paying ${c.nombre}`)) : tx(`${c.nombre}: de ${fmM(c.antes)} a ${fmM(c.ahora)}`, `${c.nombre}: from ${fmM(c.antes)} to ${fmM(c.ahora)}`);
  if (c.nuevo) return ladoEntra ? tx(`Empieza ${c.nombre}: +${fmM(c.ahora)}`, `${c.nombre} starts: +${fmM(c.ahora)}`) : tx(`Empieza ${c.nombre}: ${fmM(c.ahora)}`, `${c.nombre} starts: ${fmM(c.ahora)}`);
  if (c.fin) return ladoEntra ? tx(`Se acaba ${c.nombre}: −${fmM(c.antes)}`, `${c.nombre} ends: −${fmM(c.antes)}`) : tx(`Ya no pagas ${c.nombre}: ${fmM(c.antes)}`, `No longer paying ${c.nombre}: ${fmM(c.antes)}`);
  return tx(`${c.nombre}: de ${fmM(c.antes)} a ${fmM(c.ahora)}`, `${c.nombre}: from ${fmM(c.antes)} to ${fmM(c.ahora)}`);
}
