// ═══════════════════════════════════════════════════════════════════════════
// deudaPagada.js — Una deuda marcada como pagada no debe nada y no vuelve.
//
// 30-dic-2026 (Santiago, con captura de Deudas: «ya se pagó esa deuda… vea que sí está pagada en dic… es un bug»). Una deuda
// tenía la marca «✓ Pagada · diciembre» y conservaba escrito su saldo viejo. Año entrante decidía si una deuda existe mirando
// solo el saldo: la contaba viva todo el año siguiente y la descontaba de la venta de su activo.
//
// Además la marca no tenía año: «pagada en noviembre» dejaba la cuota de enero a noviembre, y eso se repetía en cualquier
// año. Desde enero, la cuota de las deudas pagadas el año anterior habría vuelto a contar en el simulador y el mes a mes.
//
// Regla, en los datos (para que valga en todas las pantallas sin tocar cada una):
//   · saldo en 0 (el que tenía se guarda en `saldoAlPagar`, por si se quiere mostrar);
//   · vigencia cerrada en el año del pago (`hastaAnio`): el motor (flowHelpers.fueraDeAnios) ya no la cuenta en años
//     siguientes; en el año del pago sigue contando hasta su mes (`hastaMes`), que es su historia.
// Funciones puras, sin React.
// ═══════════════════════════════════════════════════════════════════════════

const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };

/**
 * Año en que se terminó de pagar una deuda marcada como pagada, o null si no se sabe (o si no está pagada).
 * Sale, en orden: del año guardado al marcarla (`pagadaAnio`), del abono que la dejó en cero, o de la fecha en que se
 * marcó (`pagadaEl`: la ventana de «Marcar pagada» pregunta el mes del año en curso).
 */
export function anioEnQueSePago(d) {
  if (!d || d.pagada !== true) return null;
  const propio = Math.round(num(d.pagadaAnio));
  if (propio > 0) return propio;
  const abono = (d.abonos || []).filter((a) => a && a.saldoDespues != null && num(a.saldoDespues) === 0 && num(a.mes) === num(d.pagadaMes) && num(a.año) > 0).pop();
  if (abono) return Math.round(num(abono.año));
  const deFecha = Math.round(num(String(d.pagadaEl || "").slice(0, 4)));
  return deFecha > 0 ? deFecha : null;
}

/** ¿Está marcada como pagada? (una deuda pagada no es una deuda: no tiene saldo ni cuota hacia adelante) */
export const estaPagada = (d) => !!d && d.pagada === true;

/** ¿Se terminó de pagar en un año anterior a `año`? Ese año ya no existe: ni saldo, ni cuota, ni fila en las listas. */
export const pagadaAntesDe = (d, año) => { const a = anioEnQueSePago(d); return !!a && Number(año) > a; };

/**
 * 2-ene-2027 (revisión independiente de «Años anteriores»): la deuda como estaba en `año`. El mes en que se terminó de pagar
 * (`pagadaMes`, `hastaMes`) es del AÑO del pago. Leída para un año ANTERIOR, esa deuda todavía no se había pagado: su cuota
 * va los 12 meses. Sin esto, marcar una deuda como pagada en enero de 2027 le quitaba a 2026 las cuotas de febrero a
 * diciembre. Sigue marcada como pagada (para que cuente como una deuda que existió), pero sin mes de corte ese año.
 * Para el año del pago y los siguientes devuelve la misma deuda.
 */
export function deudaEnElAnio(d, año) {
  const pago = anioEnQueSePago(d), a = Math.round(num(año));
  if (!pago || !(a > 2000 && a < pago)) return d; // solo un año de verdad (un número suelto no es un año)
  const { hastaMes: _hasta, pagadaMes: _mes, ...resto } = d;
  return resto;
}

/**
 * Lo que se guarda al marcar una deuda como pagada: sin saldo, con el mes y el año del último pago.
 * @param d    la deuda
 * @param mes  mes de la última cuota (1–12)
 * @param año  año de ese mes
 * @param hoy  fecha en que se marca (para `pagadaEl`)
 */
export function marcarPagada(d, mes, año, hoy = new Date()) {
  const m = Math.min(12, Math.max(1, Math.round(num(mes)) || 12)), a = Math.round(num(año)) || hoy.getFullYear();
  const saldo = num(d && d.mt);
  return { ...d, pagada: true, pagadaMes: m, pagadaAnio: a, pagadaEl: hoy.toISOString().slice(0, 10), hastaMes: m, hastaAnio: a, mt: 0, ...(saldo > 0 ? { saldoAlPagar: saldo } : {}) };
}

/**
 * Deja las deudas pagadas como deben quedar: saldo en 0 y vigencia cerrada en el año del pago.
 * Corrige las que quedaron a medias (marcadas como pagadas con saldo, o sin año). Las demás no se tocan.
 * Devuelve la MISMA lista si no hay nada que corregir (para no disparar guardados de más).
 */
export function cerrarDeudasPagadas(deudas) {
  if (!Array.isArray(deudas)) return deudas;
  let cambio = false;
  const out = deudas.map((d) => {
    if (!estaPagada(d)) return d;
    const año = anioEnQueSePago(d);
    const conSaldo = num(d.mt) > 0;
    const sinCerrar = !!año && Math.round(num(d.hastaAnio)) !== año;
    if (!conSaldo && !sinCerrar) return d;
    cambio = true;
    return {
      ...d,
      ...(conSaldo ? { mt: 0, saldoAlPagar: num(d.saldoAlPagar) > 0 ? d.saldoAlPagar : num(d.mt) } : {}),
      ...(sinCerrar ? { hastaAnio: año } : {}),
    };
  });
  return cambio ? out : deudas;
}
