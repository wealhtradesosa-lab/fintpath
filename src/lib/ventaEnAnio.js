// 29-dic-2026 (Santiago: «en Patrimonio puse que un activo lo vendo en 2027; si me voy a Año entrante debía mostrarme que
// tengo un saldo a favor de x plata y con ese saldo definir qué hacer ese año: pagar deudas, invertir, etc.»).
//
// Motor puro (sin React) del Año entrante para las ventas estimadas en Patrimonio:
//   ventasDelAnio → qué activos vendes ese año, cuánto te llega, qué deuda conectada se paga y cuánto queda disponible.
//   aplicarVentas → desde el mes de la venta dejan de contar la renta, los gastos y la cuota conectados a ese activo;
//                   lo que decidas hacer con la plata (pagar una deuda, invertir con renta) entra al mes a mes.
// Cada escenario decide (esc.ventas[idActivo]): { noVende: true } o { usos: [...] }. Patrimonio no se toca.
import { TARIFA_GO } from "./normaGananciaOcasional.js";

const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const mesDe = (v) => Math.min(12, Math.max(1, Math.round(num(v)) || 1));

/**
 * 29-dic-2026 (Santiago: «para el año siguiente debería primero mostrar qué activos se tienen para dicho año, y lo que se
 * venda o cambie altera gastos, deudas e ingresos»). Todos los activos que vienen de hoy, con lo que tienen conectado y su
 * estado en el año: «sigue», «vende» (Patrimonio o este escenario) o «vence» (CDT o fondo con fecha).
 * @param user  datos del usuario (inv, deudas…)
 * @param año   año del escenario
 * @param base  filas de construirBase(user)
 * @param fx    (moneda) → factor a la moneda base
 * @param cfg   esc.ventas: { [idActivo]: { noVende } | { vende: true, mes, precio } | { usos } }
 */
export function activosDelAnio(user = {}, año, base = [], fx = () => 1, cfg = {}) {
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
      const estado = c.noVende ? "sigue" : deEscenario || ventaPatrimonio ? "vende" : vence ? "vence" : "sigue";
      const origen = deEscenario ? "escenario" : ventaPatrimonio || vence ? "patrimonio" : null;
      const mes = deEscenario ? mesDe(c.mes) : vence ? mesDe(a.venceMes || 12) : mesDe(a.ventaMes);
      const conPrecio = deEscenario ? num(c.precio) > 0 : ventaPatrimonio && num(a.ventaPrecio) > 0;
      // El precio estimado se escribe en pesos (moneda base). Lo que vence devuelve su valor.
      const precio = deEscenario && num(c.precio) > 0 ? num(c.precio) : !deEscenario && ventaPatrimonio && num(a.ventaPrecio) > 0 ? num(a.ventaPrecio) : valorHoy;
      const deudas = base.filter((b) => b.kind === "deu" && b.ref && (b.ref.la || b.ref.link) === a.id)
        .map((b) => ({ key: b.key, nombre: b.nombre, saldo: num(b.ref.mt) * fx(b.ref.moneda) }));
      // Codex #262: una deuda solo se da por pagada (y su cuota deja de salir) si la venta alcanza para pagarla completa.
      let resta = precio;
      deudas.forEach((d) => { d.pagada = resta >= d.saldo - 1; if (d.pagada) resta -= d.saldo; });
      const pagoDeudas = precio - resta;
      const ligados = base.filter((b) => b.kind !== "deu" && b.ref && b.ref.activoId === a.id).map((b) => ({ key: b.key, nombre: b.nombre, kind: b.kind }));
      // Codex #262: el costo fiscal escrito en Patrimonio manda; si no hay, el valor de compra. Lo que vence no paga ganancia ocasional aquí.
      const costo = (num(a.costoFiscal) > 0 ? num(a.costoFiscal) : num(a.vc)) * k;
      const ganancia = estado === "vende" && costo > 0 ? Math.max(0, precio - costo) : null;
      return {
        // 29-dic-2026 (Santiago: «veo un activo llamado local comercial y solo se le ve el ingreso, no se ve como activo»). Un
        // activo apagado del simulador en Patrimonio igual se muestra si tiene renta, gastos o deudas conectadas.
        oculto: a.sim === false,
        id: a.id, nombre: a.n || a.nombre || "Activo", estado, origen, mes, precio, conPrecio, valorHoy,
        deudas, pagoDeudas, ligados, disponible: Math.max(0, precio - pagoDeudas), costo, ganancia,
        impuestoGO: ganancia == null ? null : ganancia * TARIFA_GO,
      };
    });
  // Lo apagado del simulador sin nada conectado no se muestra (no mueve nada en el año); con algo conectado, sí.
  return todos.filter((a) => !a.oculto || a.ligados.length + a.deudas.length > 0);
}

/** Lo que vendes o vence ese año (las que mueven plata y apagan lo conectado). */
export function ventasDelAnio(user = {}, año, base = [], fx = () => 1, cfg = {}) {
  return activosDelAnio(user, año, base, fx, cfg).filter((a) => a.estado !== "sigue");
}

/** ¿El pago cubre todo el saldo de la deuda? (sin saldo guardado, se toma como pago completo) */
export function pagaCompleta(u) {
  return !(num(u.saldo) > 0) || num(u.monto) >= num(u.saldo) - 1;
}

/** Mes en que se usa la plata (nunca antes de la venta). */
export function mesUso(u = {}, v = {}) {
  return Math.min(12, Math.max(v.mes || 1, Math.round(num(u.mes)) || v.mes || 1));
}

/** El hilo de la plata de una venta, mes a mes: llega, la usas, y el saldo que va quedando. */
export function hiloVenta(v, cfgVenta = {}) {
  const ev = [{ mes: v.mes, tipo: "llega", nombre: v.nombre, monto: v.disponible }];
  (cfgVenta.usos || []).forEach((u) => ev.push({ mes: mesUso(u, v), tipo: u.tipo, nombre: u.nombre, monto: -Math.max(0, num(u.monto)) }));
  ev.sort((a, b) => a.mes - b.mes || (a.tipo === "llega" ? -1 : 1));
  let saldo = 0;
  return ev.map((e) => { saldo += e.monto; return { ...e, saldo }; });
}

/** Cuánto usaste de la plata de una venta y cuánto queda libre. */
export function resumenUsos(venta, cfgVenta = {}) {
  const usado = (cfgVenta.usos || []).reduce((s, u) => s + Math.max(0, num(u.monto)), 0);
  return { usado, libre: venta.disponible - usado };
}

/**
 * Lleva las ventas al mes a mes del escenario.
 * @param filas   resultado de aplicarCambios
 * @param ventas  ventasDelAnio(...)
 * @param cfg     esc.ventas
 */
export function aplicarVentas(filas = [], ventas = [], cfg = {}) {
  let out = filas.map((f) => ({ ...f }));
  const corta = (key, mes, motivo) => {
    out = out.map((f) => (f.key === key ? { ...f, meses: (f.meses || []).map((v, i) => (i + 1 >= mes ? 0 : v)), vendido: motivo } : f));
  };
  ventas.forEach((v) => {
    const c = cfg[v.id] || {};
    if (c.noVende) return;
    const motivo = { nombre: v.nombre, mes: v.mes };
    v.ligados.forEach((l) => corta(l.key, v.mes, motivo));
    v.deudas.filter((d) => d.pagada).forEach((d) => corta(d.key, v.mes, { ...motivo, pagada: true }));
    (c.usos || []).forEach((u) => {
      // 29-dic-2026 (Santiago: «vendí Cacadas en enero… de ahí le invierto 437 MM al local comercial en noviembre»). Cada uso
      // tiene su mes (desde el de la venta); lo que hace (cuota que se acaba, renta que entra) empieza ahí.
      const mesU = mesUso(u, v);
      // Un abono menor que el saldo no acaba la deuda: la cuota sigue.
      if (u.tipo === "deuda" && u.ref && pagaCompleta(u)) corta(u.ref, mesU, { nombre: v.nombre, mes: mesU, pagada: true });
      if (u.tipo === "invierte" && num(u.renta) > 0) {
        const desde = Math.min(12, Math.max(mesU, Math.round(num(u.rentaDesde)) || mesU + 1));
        if (desde > 12) return;
        out.push({
          key: u.id, kind: "ing", nombre: u.nombre || "Inversión nueva", cat: u.cat || "Rendimiento", origen: "venta",
          montoTipico: num(u.renta), meses: Array.from({ length: 12 }, (_, i) => (i + 1 >= desde ? num(u.renta) : 0)), deVenta: v.nombre,
        });
      }
    });
  });
  return out;
}
