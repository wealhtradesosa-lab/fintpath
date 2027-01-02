// 29-dic-2026 (Santiago: «en Patrimonio puse que un activo lo vendo en 2027; si me voy a Año entrante debía mostrarme que
// tengo un saldo a favor de x plata y con ese saldo definir qué hacer ese año: pagar deudas, invertir, etc.»).
//
// Motor puro (sin React) del Año entrante para las ventas estimadas en Patrimonio:
//   ventasDelAnio → qué activos vendes ese año, cuánto te llega, qué deuda conectada se paga y cuánto queda disponible.
//   aplicarVentas → desde el mes de la venta dejan de contar la renta, los gastos y la cuota conectados a ese activo;
//                   lo que decidas hacer con la plata (pagar una deuda, invertir con renta) entra al mes a mes.
// Cada escenario decide por activo (esc.ventas[idActivo]): { noVende: true } o { vende: true, mes, precio }, y qué hace con el
// capital que queda (esc.usosCapital). Patrimonio no se toca.
import { TARIFA_GO } from "./normaGananciaOcasional.js";
import { claseDeActivo } from "./taxonomiaActivos.js";
import { sugerirActivo } from "./sugerenciaActivo.js";

const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const mesDe = (v) => Math.min(12, Math.max(1, Math.round(num(v)) || 1));

/** Mes en que se usa la plata (nunca antes de la venta). */
export function mesUso(u = {}, v = {}) {
  return Math.min(12, Math.max(v.mes || 1, Math.round(num(u.mes)) || v.mes || 1));
}

/**
 * Las decisiones con el capital tal como se guardaron (esc.usosCapital y, de la versión anterior, las que venían dentro de
 * una venta), cada una con su mes: nunca antes de la primera venta del año, porque antes no hay capital.
 * 1-ene-2027: la usa también la lectura del año en curso (lib/lecturaDelAnio.js), para que lo abonado con el capital a una
 * deuda antes de vender su activo no lo vuelva a pagar la venta.
 */
export function decisionesGuardadas(activas = [], cfg = {}, usosCapital = []) {
  if (!activas.length) return [];
  const primerMes = Math.min(...activas.map((v) => v.mes || 1));
  const viejos = activas.flatMap((v) => ((cfg[v.id] || {}).usos || []).map((u) => ({ ...u, mes: mesUso(u, v), deVenta: v.id })));
  const delEscenario = (usosCapital || []).filter(Boolean).map((u) => ({ ...u, mes: Math.min(12, Math.max(primerMes, Math.round(num(u.mes)) || primerMes)) }));
  return [...viejos, ...delEscenario];
}

/**
 * La cuenta de una venta: qué deudas del activo paga, cuáles no alcanza a pagar y cuánto capital queda. La usan el motor y
 * el formulario de venta, para que la pantalla diga lo mismo antes y después de confirmar.
 * @param deudas  [{ key, nombre, saldoHoy }] las deudas conectadas al activo
 * @param precio  en cuánto se vende
 * @param mes     mes de la venta
 * @param abonos  decisiones con el capital ({ tipo: "deuda", ref, mes, monto }): lo abonado ANTES de ese mes ya no lo paga la venta
 * @returns {{ deudas: object[], pagoDeudas: number, disponible: number }} en cada deuda: `saldo` (lo que la venta tendría que
 *          pagar), `pagada` (la paga la venta) y `pagadaAntes` (ya la pagaste con tu capital)
 */
export function cuentaDeVenta(deudas = [], precio = 0, mes = 1, abonos = []) {
  let resta = num(precio);
  const lista = deudas.map((d) => {
    const antes = abonos.filter((u) => u && u.tipo === "deuda" && u.ref === d.key && num(u.mes) < num(mes)).reduce((t, u) => t + Math.max(0, num(u.monto)), 0);
    const saldo = Math.max(0, num(d.saldoHoy) - antes);
    const pagadaAntes = antes > 0 && saldo <= 1;
    // Codex #262: una deuda solo se da por pagada (y su cuota deja de salir) si la venta alcanza para pagarla completa.
    const pagada = !pagadaAntes && resta >= saldo - 1;
    if (pagada) resta -= saldo;
    return { ...d, saldo, pagadaAntes, pagada };
  });
  return { deudas: lista, pagoDeudas: num(precio) - resta, disponible: Math.max(0, resta) };
}

/**
 * 29-dic-2026 (Santiago: «para el año siguiente debería primero mostrar qué activos se tienen para dicho año, y lo que se
 * venda o cambie altera gastos, deudas e ingresos»). Todos los activos que vienen de hoy, con lo que tienen conectado y su
 * estado en el año: «sigue», «vende» (Patrimonio o este escenario) o «vence» (CDT o fondo con fecha).
 * @param user  datos del usuario (inv, deudas…)
 * @param año   año del escenario
 * @param base  filas de construirBase(user)
 * @param fx    (moneda) → factor a la moneda base
 * @param cfg   esc.ventas: { [idActivo]: { noVende } | { vende: true, mes, precio } | { usos } }
 * @param usosCapital  esc.usosCapital: lo que ya abonaste con tu capital a una deuda ANTES de vender su activo no lo vuelve a
 *                     pagar la venta
 */
export function activosDelAnio(user = {}, año, base = [], fx = () => 1, cfg = {}, usosCapital = []) {
  const Y = Number(año);
  const todos = (user.inv || [])
    .filter((a) => a && a.id != null)
    .map((a) => {
      const c = cfg[a.id] || {};
      const k = fx(a.moneda);
      const valorHoy = num(a.va) * k;
      const vence = a.sim !== false && num(a.venceAnio) > 0 && Math.round(num(a.venceAnio)) === Y;
      const ventaPatrimonio = a.sim !== false && !(num(a.venceAnio) > 0) && Math.round(num(a.ventaAnio)) === Y;
      const deEscenario = !!c.vende;
      const liquidez = claseDeActivo(a.tp || a.tipo).clase === "liquidez";
      // Lo que vence (CDT, fondo con fecha) sigue siendo un vencimiento aunque el escenario le cambie el mes o el valor:
      // no es una venta y no se le estima ganancia ocasional.
      const estado = c.noVende ? "sigue" : vence ? "vence" : deEscenario || ventaPatrimonio ? "vende" : "sigue";
      const origen = deEscenario ? "escenario" : ventaPatrimonio || vence ? "patrimonio" : null;
      const mes = deEscenario ? mesDe(c.mes) : vence ? mesDe(a.venceMes || 12) : mesDe(a.ventaMes);
      const conPrecio = deEscenario ? num(c.precio) > 0 : ventaPatrimonio && num(a.ventaPrecio) > 0;
      // El precio estimado se escribe en pesos (moneda base). Lo que vence devuelve su valor.
      const escrito = deEscenario && num(c.precio) > 0 ? num(c.precio) : !deEscenario && ventaPatrimonio && num(a.ventaPrecio) > 0 ? num(a.ventaPrecio) : valorHoy;
      // Del efectivo y las cuentas no se puede usar más de lo que hay.
      const precio = liquidez && valorHoy > 0 ? Math.min(escrito, valorHoy) : escrito;
      const deudas = base.filter((b) => b.kind === "deu" && b.ref && (b.ref.la || b.ref.link) === a.id)
        .map((b) => ({ key: b.key, nombre: b.nombre, saldoHoy: num(b.ref.mt) * fx(b.ref.moneda) }));
      const ligados = base.filter((b) => b.kind !== "deu" && b.ref && b.ref.activoId === a.id).map((b) => ({ key: b.key, nombre: b.nombre, kind: b.kind }));
      // Codex #262: el costo fiscal escrito en Patrimonio manda; si no hay, el valor de compra. Lo que vence no paga ganancia ocasional aquí.
      const costo = (num(a.costoFiscal) > 0 ? num(a.costoFiscal) : num(a.vc)) * k;
      const ganancia = estado === "vende" && costo > 0 ? Math.max(0, precio - costo) : null;
      return {
        // 29-dic-2026 (Santiago: «veo un activo llamado local comercial y solo se le ve el ingreso, no se ve como activo»). Un
        // activo apagado del simulador en Patrimonio igual se muestra si tiene renta, gastos o deudas conectadas.
        oculto: a.sim === false,
        // Efectivo y cuentas no «se venden»: se usan. La pantalla cambia el verbo con esta marca.
        liquidez,
        // Usar una parte del efectivo no apaga lo que tiene conectado (sus intereses siguen); usarlo todo, sí.
        apagaLoConectado: !liquidez || precio >= valorHoy - 1,
        // ¿Patrimonio ya dice que este año se vende o vence? Entonces «no venderlo» es una decisión del escenario (noVende);
        // si la venta solo existe en el escenario, basta con quitarla.
        enPatrimonio: ventaPatrimonio || vence,
        id: a.id, nombre: a.n || a.nombre || "Activo", estado, origen, mes, precio, conPrecio, valorHoy,
        deudas, ligados, costo, ganancia, impuestoGO: ganancia == null ? null : ganancia * TARIFA_GO,
      };
    });
  // Segunda pasada: qué paga cada venta. Lo que ya abonaste con tu capital antes del mes de la venta no se vuelve a pagar.
  const abonos = decisionesGuardadas(todos.filter((a) => a.estado !== "sigue"), cfg, usosCapital);
  todos.forEach((a) => Object.assign(a, cuentaDeVenta(a.deudas, a.precio, a.mes, a.estado === "sigue" ? [] : abonos)));
  // Lo apagado del simulador sin nada conectado no se muestra (no mueve nada en el año); con algo conectado, sí.
  // 30-dic-2026: y lo que este escenario ya decidió (venderlo, o no venderlo) tampoco desaparece: si lo único que tenía
  // conectado era una deuda que ya pagaste, la venta que planeaste sigue en pie, ahora sin esa deuda.
  return todos.filter((a) => !a.oculto || a.ligados.length + a.deudas.length > 0 || cfg[a.id] != null);
}

/**
 * Lo que parece de un activo y no está conectado (29-dic-2026, revisión de diseño: «la venta solo apaga lo que está conectado
 * al activo»; Santiago, antes: «si se vende Orlando, ¿por qué no se apaga el mortgage ese mismo mes?»).
 * Usa las mismas reglas de «¿Es de alguno de tus activos?» de Ingresos, Gastos y Deudas (sugerenciaActivo.js): solo sugiere,
 * nunca conecta. No pregunta por lo que ya dijiste que es independiente (sinActivo).
 * @param user     datos del usuario (inv)
 * @param base     filas de construirBase(user)
 * @param activos  activosDelAnio(...)
 * @returns {{ [idActivo]: Array<{ key, kind, nombre, cat, montoTipico, ref }> }}
 */
export function parecenDeActivo(user = {}, base = [], activos = []) {
  const ids = new Set(activos.map((a) => a.id));
  const conectadas = new Set(activos.flatMap((a) => [...a.ligados.map((l) => l.key), ...a.deudas.map((d) => d.key)]));
  const TIPO = { ing: "ingreso", gas: "gasto", deu: "deuda" };
  const out = {};
  base.forEach((b) => {
    const r = b.ref;
    if (!r || conectadas.has(b.key) || r.sinActivo === true || r.activoId || r.la || r.link) return;
    const s = sugerirActivo({ tipo: TIPO[b.kind], nombre: b.nombre, categoria: b.cat || r.categoria || "", tp: r.tp || "" }, user.inv || []);
    if (!s.activoId || !ids.has(s.activoId)) return;
    (out[s.activoId] = out[s.activoId] || []).push({ key: b.key, kind: b.kind, nombre: b.nombre, cat: b.cat || "", montoTipico: num(b.montoTipico), ref: r });
  });
  return out;
}

/** Lo que vendes o vence ese año (las que mueven plata y apagan lo conectado). */
export function ventasDelAnio(user = {}, año, base = [], fx = () => 1, cfg = {}, usosCapital = []) {
  return activosDelAnio(user, año, base, fx, cfg, usosCapital).filter((a) => a.estado !== "sigue");
}

/**
 * ¿Con este pago la deuda queda pagada? Si la decisión ya pasó por usosDelAnio trae la respuesta (`completa`), que suma los
 * abonos anteriores a la misma deuda. Suelta, se compara con su saldo (sin saldo guardado, se toma como pago completo).
 */
export function pagaCompleta(u) {
  if (u && typeof u.completa === "boolean") return u.completa;
  return !(num(u.saldo) > 0) || num(u.monto) >= num(u.saldo) - 1;
}

// ─── El capital de las ventas del año ───────────────────────────────────────
// 29-dic-2026 (Santiago: «cada año cambian cosas: se venden activos o no; si se venden quedan recursos y se pagan deudas
// o se invierte en inversiones actuales o se crean nuevas; si estas se crean se deben ver como nuevas… por favor lógica»).
// Todo lo que queda de las ventas del año es un solo capital. Cada decisión con ese capital tiene su mes:
//   { tipo: "deuda", ref, monto, saldo }                     → pagas una deuda (si la cubres completa, su cuota se acaba)
//   { tipo: "aporta", activoId, nombre, monto, renta… }      → inviertes en algo que ya tienes
//   { tipo: "invierte", nombre, monto, renta… }              → creas una inversión nueva
// Se guardan en esc.usosCapital. Las que quedaron dentro de una venta (esc.ventas[id].usos, versión anterior) se leen igual.

/** Lo que el formulario escribe: monto en pesos o en % de lo que hay por usar; renta en pesos al mes o en % anual. */
export const soloDigitos = (v) => String(v ?? "").replace(/\D/g, "");
export const aNumero = (v) => (typeof v === "number" ? (Number.isFinite(v) ? v : 0) : Number(soloDigitos(v)) || 0);
export const pctNum = (v) => { const x = Number(String(v ?? "").replace(",", ".").replace(/[^\d.]/g, "")); return Number.isFinite(x) ? x : 0; };
export const montoUso = (f = {}, disponible = 0) => (f.montoModo === "pct" ? Math.round(disponible * pctNum(f.montoPct) / 100) : aNumero(f.monto));
export const rentaUso = (f = {}, monto = 0) => (f.rentaModo === "no" ? 0 : f.rentaModo === "pct" ? Math.round(monto * pctNum(f.rentaPct) / 100 / 12) : aNumero(f.renta));

/** Las ventas que sí cuentan en el escenario (lo que sigue o «no lo vendo» no trae capital). */
const ventasActivas = (ventas = [], cfg = {}) => ventas.filter((v) => v && v.estado !== "sigue" && !(cfg[v.id] || {}).noVende);

/**
 * Todas las decisiones con el capital del año, cada una con su mes y en orden. Sin ventas no hay capital: no cuentan.
 *
 * 29-dic-2026 (revisión del código): las decisiones se cruzan con las ventas, por fechas, para que nada se cuente dos veces.
 *  - Pagar una deuda en el mes en que la venta de su activo ya la paga (o después) no cuenta: la venta ya la pagó.
 *    Si la pagas ANTES de vender el activo, sí cuenta, y la venta ya no la descuenta (activosDelAnio).
 *  - Invertir en un activo en el mes en que lo vendes (o después) no cuenta: ya no lo tienes.
 *  - Varios abonos a la misma deuda se suman: queda pagada (`completa`) cuando entre todos cubren el saldo.
 *  - El saldo de cada deuda es el de hoy en tus datos (`saldos`), no el del día en que guardaste la decisión.
 *  - 30-dic-2026: pagar una deuda que ya no está en tus datos (la borraste o la marcaste como pagada en Deudas) no cuenta:
 *    ese capital vuelve a quedar por usar. Solo se sabe si llegan los saldos de hoy.
 * @param ventas       ventasDelAnio(...)
 * @param cfg          esc.ventas (por compatibilidad: decisiones guardadas dentro de una venta)
 * @param usosCapital  esc.usosCapital
 * @param saldos       { [claveDeLaDeuda]: saldo de hoy } (opcional)
 */
export function usosDelAnio(ventas = [], cfg = {}, usosCapital = [], saldos = null) {
  const activas = ventasActivas(ventas, cfg);
  if (!activas.length) return [];
  // Mes en que la venta de su activo paga cada deuda, y mes en que se vende cada activo.
  const pagaLaVenta = Object.fromEntries(activas.flatMap((v) => (v.deudas || []).filter((d) => d.pagada).map((d) => [d.key, v.mes || 1])));
  const mesVenta = Object.fromEntries(activas.map((v) => [String(v.id), v.mes || 1]));
  const abonado = {};
  return decisionesGuardadas(activas, cfg, usosCapital)
    .filter((u) => !(u.tipo === "deuda" && u.ref && saldos && saldos[u.ref] == null))
    .filter((u) => !(u.tipo === "deuda" && u.ref && pagaLaVenta[u.ref] != null && pagaLaVenta[u.ref] <= u.mes))
    .filter((u) => !(u.tipo === "aporta" && u.activoId != null && mesVenta[String(u.activoId)] != null && mesVenta[String(u.activoId)] <= u.mes))
    .sort((a, b) => a.mes - b.mes)
    .map((u) => {
      if (u.tipo !== "deuda" || !u.ref) return u;
      const saldo = saldos && saldos[u.ref] != null ? num(saldos[u.ref]) : num(u.saldo);
      const antes = abonado[u.ref] || 0;
      abonado[u.ref] = antes + Math.max(0, num(u.monto));
      // Sin saldo conocido se toma como pago completo (decisiones guardadas antes de llevar el saldo).
      return { ...u, saldo, abonadoAntes: antes, completa: !(saldo > 0) || abonado[u.ref] >= saldo - 1 };
    });
}

/** Lo que falta por pagar de una deuda después de los abonos ya decididos (sin contar la decisión `menosId`, la que se edita). */
export function pendienteDeDeuda(saldo, usos = [], ref, menosId = null) {
  const abonos = usos.filter((u) => u.tipo === "deuda" && u.ref === ref && u.id !== menosId).reduce((s, u) => s + Math.max(0, num(u.monto)), 0);
  return Math.max(0, num(saldo) - abonos);
}

/** Mes desde el que paga lo que inviertes: el que dijiste o, si no, el mes siguiente. */
export function mesRenta(u = {}) {
  const m = Math.min(12, Math.max(1, Math.round(num(u.mes)) || 1));
  return Math.min(12, Math.max(m, Math.round(num(u.rentaDesde)) || m + 1));
}

/** Capital disponible del año (lo que queda de las ventas después de pagar sus deudas), lo ya decidido y lo que falta por usar. */
export function resumenCapital(ventas = [], usos = [], cfg = {}) {
  const disponible = ventasActivas(ventas, cfg).reduce((s, v) => s + num(v.disponible), 0);
  const usado = usos.reduce((s, u) => s + Math.max(0, num(u.monto)), 0);
  return { disponible, usado, porUsar: disponible - usado };
}

/** El capital mes a mes: cuándo llega cada venta, cuándo usas cada parte y cuánto va quedando. */
export function hiloCapital(ventas = [], usos = [], cfg = {}) {
  const ev = ventasActivas(ventas, cfg).map((v) => ({ mes: v.mes || 1, tipo: v.estado === "vence" ? "vence" : "llega", nombre: v.nombre, monto: num(v.disponible), ventaId: v.id, ...(v.liquidez ? { liquidez: true } : {}) }));
  usos.forEach((u) => ev.push({ mes: u.mes || 1, tipo: u.tipo, nombre: u.nombre, monto: -Math.max(0, num(u.monto)), uso: u }));
  const esLlegada = (e) => e.tipo === "llega" || e.tipo === "vence";
  ev.sort((a, b) => a.mes - b.mes || (esLlegada(a) ? 0 : 1) - (esLlegada(b) ? 0 : 1));
  let saldo = 0;
  return ev.map((e) => { saldo += e.monto; return { ...e, saldo }; });
}

/**
 * Lleva las ventas y lo que haces con su capital al mes a mes del escenario.
 * @param filas        resultado de aplicarCambios
 * @param ventas       ventasDelAnio(...)
 * @param cfg          esc.ventas
 * @param usosCapital  esc.usosCapital
 * @param saldos       { [claveDeLaDeuda]: saldo de hoy } (opcional; ver usosDelAnio)
 */
export function aplicarVentas(filas = [], ventas = [], cfg = {}, usosCapital = [], saldos = null) {
  const out = filas.map((f) => ({ ...f }));
  const activas = ventasActivas(ventas, cfg);
  const usos = usosDelAnio(ventas, cfg, usosCapital, saldos);
  const nombreVenta = (u) => (activas.find((v) => v.id === u.deVenta) || activas[0] || {}).nombre || "";
  // Cada cosa que deja de contar, con su mes. Un renglón se corta una sola vez: gana lo que pase primero en el año
  // (si pagas una deuda en marzo con tu capital y vendes su activo en noviembre, la cuota se acaba en marzo).
  const cortes = [];
  activas.forEach((v) => {
    const motivo = { nombre: v.nombre, mes: v.mes };
    // Desde el mes de la venta deja de contar lo que estaba pegado a ese activo; su deuda se paga si la venta alcanza.
    if (v.apagaLoConectado !== false) (v.ligados || []).forEach((l) => cortes.push({ key: l.key, mes: v.mes, motivo }));
    (v.deudas || []).filter((d) => d.pagada).forEach((d) => cortes.push({ key: d.key, mes: v.mes, motivo: { ...motivo, pagada: true } }));
  });
  // Un abono que no completa el saldo no acaba la deuda: la cuota sigue.
  usos.filter((u) => u.tipo === "deuda" && u.ref && pagaCompleta(u)).forEach((u) => cortes.push({ key: u.ref, mes: u.mes, motivo: { nombre: nombreVenta(u), mes: u.mes, pagada: true, conCapital: true } }));
  const cortadas = new Set();
  cortes.map((c, i) => ({ ...c, i })).sort((a, b) => a.mes - b.mes || a.i - b.i).forEach(({ key, mes, motivo }) => {
    if (cortadas.has(key)) return;
    cortadas.add(key);
    const k = out.findIndex((f) => f.key === key);
    if (k >= 0) out[k] = { ...out[k], meses: (out[k].meses || []).map((v, i) => (i + 1 >= mes ? 0 : v)), vendido: motivo };
  });
  const mesVenta = Object.fromEntries(activas.map((v) => [String(v.id), v.mes || 1]));
  usos.forEach((u) => {
    if ((u.tipo === "invierte" || u.tipo === "aporta") && num(u.renta) > 0) {
      const desde = mesRenta(u);
      // Si después vendes ese activo, la renta extra se acaba con la venta.
      const hasta = u.tipo === "aporta" && u.activoId != null && mesVenta[String(u.activoId)] != null ? mesVenta[String(u.activoId)] - 1 : 12;
      out.push({
        key: u.id, kind: "ing", nombre: u.tipo === "aporta" ? `${u.nombre || "Inversión"} (más renta)` : (u.nombre || "Inversión nueva"), cat: u.cat || "Rendimiento", origen: "venta",
        montoTipico: num(u.renta), meses: Array.from({ length: 12 }, (_, i) => (i + 1 >= desde && i + 1 <= hasta ? num(u.renta) : 0)), deVenta: nombreVenta(u),
        ...(u.activoId ? { activoId: u.activoId } : {}), ...(u.owner ? { cambio: { owner: u.owner } } : {}),
      });
    }
  });
  return out;
}
