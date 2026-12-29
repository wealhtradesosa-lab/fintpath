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
 * @param user  datos del usuario (inv, deudas…)
 * @param año   año del escenario
 * @param base  filas de construirBase(user)
 * @param fx    (moneda) → factor a la moneda base
 */
export function ventasDelAnio(user = {}, año, base = [], fx = () => 1) {
  return (user.inv || [])
    .filter((a) => a && a.sim !== false && !(num(a.venceAnio) > 0) && Math.round(num(a.ventaAnio)) === Number(año))
    .map((a) => {
      const k = fx(a.moneda);
      const valorHoy = num(a.va) * k;
      const conPrecio = num(a.ventaPrecio) > 0;
      // El precio estimado se escribe en pesos (moneda base) en Patrimonio.
      const precio = conPrecio ? num(a.ventaPrecio) : valorHoy;
      const deudas = base.filter((b) => b.kind === "deu" && b.ref && (b.ref.la || b.ref.link) === a.id)
        .map((b) => ({ key: b.key, nombre: b.nombre, saldo: num(b.ref.mt) * fx(b.ref.moneda) }));
      // Codex #262: una deuda solo se da por pagada (y su cuota deja de salir) si la venta alcanza para pagarla completa.
      let resta = precio;
      deudas.forEach((d) => { d.pagada = resta >= d.saldo - 1; if (d.pagada) resta -= d.saldo; });
      const pagoDeudas = precio - resta;
      const ligados = base.filter((b) => b.kind !== "deu" && b.ref && b.ref.activoId === a.id).map((b) => ({ key: b.key, nombre: b.nombre, kind: b.kind }));
      // Codex #262: el costo fiscal escrito en Patrimonio manda; si no hay, el valor de compra.
      const costo = (num(a.costoFiscal) > 0 ? num(a.costoFiscal) : num(a.vc)) * k;
      const ganancia = costo > 0 ? Math.max(0, precio - costo) : null;
      return {
        id: a.id, nombre: a.n || a.nombre || "Activo", mes: mesDe(a.ventaMes), precio, conPrecio, valorHoy,
        deudas, pagoDeudas, ligados, disponible: Math.max(0, precio - pagoDeudas), costo, ganancia,
        impuestoGO: ganancia == null ? null : ganancia * TARIFA_GO,
      };
    });
}

/** ¿El pago cubre todo el saldo de la deuda? (sin saldo guardado, se toma como pago completo) */
export function pagaCompleta(u) {
  return !(num(u.saldo) > 0) || num(u.monto) >= num(u.saldo) - 1;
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
      // Un abono menor que el saldo no acaba la deuda: la cuota sigue.
      if (u.tipo === "deuda" && u.ref && pagaCompleta(u)) corta(u.ref, v.mes, { ...motivo, pagada: true });
      if (u.tipo === "invierte" && num(u.renta) > 0) {
        const desde = Math.min(12, Math.max(v.mes, Math.round(num(u.rentaDesde)) || v.mes + 1));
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
