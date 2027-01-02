// ═══════════════════════════════════════════════════════════════════════════
// lecturaDelAnio.js — Tus datos, leídos para el año en curso.
//
// 1-ene-2027. Dos cosas que la persona ya escribió y que el año en curso no tenía en cuenta:
//   · La fecha de fin de un ingreso o un gasto («¿tiene fecha de fin?»). Santiago, con captura de Ingresos: «puse que [un
//     ingreso] deja de recibirse a partir de [un mes], pero no dice nada en el ítem».
//   · La venta (o el vencimiento) de un activo escrita en Patrimonio. Santiago: «si [un activo] puse que se venda en agosto,
//     ¿por qué no se ve que pare de generar ingreso en agosto?… esto aquí es más a lo que viene».
// Hasta hoy eso solo lo leían los planes («Año entrante», «Próximos 10 años»): en Ingresos, Gastos, Deudas y el resultado
// del año en curso todo seguía contando los 12 meses.
//
// Regla de la venta (la misma de «Año entrante», lib/ventaEnAnio.js): desde el mes de la venta dejan de contar la renta y
// los gastos conectados a ese activo, y la cuota de su deuda si la venta alcanza para pagarla completa.
//
// Nada de esto se guarda ni cambia tus datos. paraLeerElAnio devuelve una COPIA para leer donde:
//   · cada ingreso o gasto con fecha de fin lleva `_delAnio` (su fecha de fin cuenta), y
//   · cada renglón conectado a un activo que se vende lleva `_seVende` (con la fecha de esa venta).
// El motor del flujo (flowHelpers.finDe) respeta esas marcas. Sin ellas un renglón va completo, como siempre: por eso los
// escenarios reciben los datos SIN marcas. Ahí cada renglón es la base entera, y es el escenario el que decide cuándo se
// acaba o se vende (y puede decir «sigue» o «no lo vendo»). sinMarcasDeLectura las quita de cualquier cosa que vaya a
// guardarse. Funciones puras, sin React.
//
// El capital de esas ventas (1-ene-2027, Santiago, por tercera vez: «si vendí [un activo] en enero, ¿se supone que tengo
// entonces [esa plata] disponible? ¿debo crear entonces un nuevo activo?… ¿se elimina el activo y se usa el saldo para pagar
// deudas o se crean nuevas inversiones? ¿cómo hacer esto lógico?»). Lo que la persona decide hacer con ese capital en el
// año en curso SÍ se guarda, en `usosCapital[año]`, con la misma forma que usa un plan de «Año entrante»
// (lib/ventaEnAnio.js): pagar una deuda, invertirle a algo que ya tiene o crear una inversión nueva, cada cosa con su mes.
// Lo que eso cambia en el mes a mes se deduce al leer, igual que la venta:
//   · la deuda que pagas completa con tu capital lleva `_seVende` con `conCapital` (su cuota sale hasta el mes anterior), y
//   · la renta de lo que inviertes entra como un ingreso más, marcado `_delCapital`, que existe solo en la lectura: no se
//     guarda en Ingresos y sinMarcasDeLectura lo saca de cualquier lista que vaya a guardarse.
// El capital no es un ingreso del mes: no entra al mes a mes; se lleva aparte (capitalDelAnio).
// ═══════════════════════════════════════════════════════════════════════════
import { cuentaDeVenta, decisionesGuardadas, usosDelAnio, resumenCapital, pagaCompleta, mesRenta } from "./ventaEnAnio.js";
import { claseDeActivo } from "./taxonomiaActivos.js";
import { esUS } from "./region.js";
import { TRM_PROVISIONAL, trmUsable } from "./trm.js";
import { TARIFA_GO } from "./normaGananciaOcasional.js";
import { anioEnQueSePago } from "./deudaPagada.js";

const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const aBase = (moneda, trm) => {
  const t = trmUsable(trm) ?? TRM_PROVISIONAL;
  if (!esUS()) return String(moneda || "").toUpperCase() === "USD" ? t : 1;
  return String(moneda || "").toUpperCase() === "COP" && t > 1 ? 1 / t : 1;
};
const gastosDe = (user) => (user && (user.gas || user.gastos)) || {};
const deudasDe = (user) => (user && (user.deu || user.deudas)) || [];

const normK = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
/**
 * La clave con la que una decisión guarda «esta deuda»: su id; si no tiene, su nombre (con #2, #3 si se repite).
 * No es la posición en la lista: si se borra otra deuda, la posición cambia y la decisión apuntaría a una deuda distinta.
 * @returns {string[]} una clave por deuda, en el mismo orden
 */
export function clavesDeDeudas(deudas = []) {
  const vistos = {};
  return (deudas || []).map((d) => {
    if (d && d.id != null && d.id !== "") return "id:" + d.id;
    const b = "n:" + normK(d && (d.n || d.nombre));
    vistos[b] = (vistos[b] || 0) + 1;
    return vistos[b] > 1 ? `${b}#${vistos[b]}` : b;
  });
}

const claveAnio = (año) => String(Math.round(num(año)));
/** Un mes como número corrido (año × 12 + mes), para comparar fechas de años distintos. */
const mesCorrido = (anio, mes) => Math.round(num(anio)) * 12 + Math.round(num(mes));
/** Cuándo quedó pagada una deuda marcada como pagada (mes corrido), o null si no se sabe o no está pagada. */
const pagadaEn = (d) => { const a = anioEnQueSePago(d), m = Math.round(num(d && d.pagadaMes)); return a && m >= 1 && m <= 12 ? mesCorrido(a, m) : null; };
/**
 * Lo que debía una deuda cuando se pagó: lo que guardó «Marcar pagada» (`saldoAlPagar`) o, si la dejó en cero un abono
 * registrado en Deudas, el saldo que tenía antes de ese abono.
 */
const saldoAlPagarDe = (d) => {
  if (num(d && d.saldoAlPagar) > 0) return num(d.saldoAlPagar);
  const ultimo = ((d && d.abonos) || []).filter((a) => a && a.saldoDespues != null && num(a.saldoDespues) === 0).pop();
  return ultimo ? num(ultimo.saldoAntes) || num(ultimo.monto) : 0;
};
/**
 * Las decisiones «pagarla completa» (`todo`) que valen como tales: de cada deuda, solo el ÚLTIMO pago en el tiempo puede ser
 * «el resto». Un pago anterior marcado así se toma por su monto (revisión independiente del PR 278: si el resto lo llevaba un
 * pago que no era el último, ese pago pagaba la deuda entera y los siguientes se sumaban encima).
 * @param lista   decisiones
 * @param mesDe   (decisión) → su mes (por defecto, el escrito)
 * @returns {Set} ids
 */
export function pagosQueSonElResto(lista = [], mesDe = (x) => Math.round(num(x.mes))) {
  const ultimo = {};
  (lista || []).forEach((x, i) => { if (!x || x.tipo !== "deuda" || !x.ref) return; const m = mesDe(x), p = ultimo[x.ref]; if (!p || m > p.mes || (m === p.mes && i > p.i)) ultimo[x.ref] = { mes: m, i, x }; });
  return new Set(Object.values(ultimo).filter((p) => p.x.todo).map((p) => p.x.id));
}
/** Lo que decidiste hacer con el capital de las ventas de un año, tal como está guardado (user.usosCapital[año]). */
export function usosGuardados(user, año) {
  const l = user && user.usosCapital && user.usosCapital[claveAnio(año)];
  return Array.isArray(l) ? l.filter((u) => u && typeof u === "object" && u.id != null) : [];
}
/** Los años que tienen decisiones guardadas, en orden. */
export const aniosConUsos = (user) => Object.keys((user && user.usosCapital) || {}).map(Number).filter((y) => y > 0 && usosGuardados(user, y).length > 0).sort((a, b) => a - b);
/**
 * Lo que se guarda en `usosCapital` cuando cambian las decisiones de un año: las de ese año se reemplazan, las de los demás
 * años no se tocan, y un año sin decisiones no se guarda. Lo que el motor le anota a una decisión al leerla (de qué venta
 * venía, si completa la deuda) no se guarda.
 * @returns {object | undefined} undefined si no queda ninguna decisión en ningún año
 */
export function usosParaGuardar(user, año, usos = []) {
  const out = { ...((user && user.usosCapital) || {}) };
  const limpio = (usos || []).filter((u) => u && u.id != null).map((u) => sinAnotaciones(u));
  if (limpio.length) out[claveAnio(año)] = limpio; else delete out[claveAnio(año)];
  return Object.keys(out).length ? out : undefined;
}

/**
 * Las ventas y los vencimientos escritos en Patrimonio, cada uno con su fecha, lo que paga y lo que deja.
 * Un activo apagado del simulador no cuenta (igual que en «Año entrante»). Sin mes escrito: una venta cuenta desde enero y
 * un vencimiento en diciembre (lo mismo que muestra la ficha y que usa «Año entrante»).
 * Lo que ya abonaste con tu capital a una deuda ANTES de vender su activo no lo vuelve a pagar la venta.
 * @returns {Array<{ activoId, nombre, tipo: "vende" | "vence", anio, mes, sinMes, precio, valorHoy, liquidez, apagaLoConectado,
 *                   deudas: object[], pagoDeudas: number, disponible: number, impuestoGO: number | null }>}
 */
export function ventasPlaneadas(user = {}) {
  const trm = user.trm, deudas = deudasDe(user), claves = clavesDeDeudas(deudas);
  const crudas = (user.inv || []).filter((a) => a && a.id != null && a.sim !== false).map((a) => {
    const vence = num(a.venceAnio) > 0;
    const anio = Math.round(num(vence ? a.venceAnio : a.ventaAnio));
    if (!(anio > 0)) return null;
    const escritoMes = Math.round(num(vence ? a.venceMes : a.ventaMes)), sinMes = !(escritoMes >= 1 && escritoMes <= 12);
    const mes = sinMes ? (vence ? 12 : 1) : escritoMes;
    const k = aBase(a.moneda, trm), valorHoy = num(a.va) * k;
    const liquidez = claseDeActivo(a.tp || a.tipo).clase === "liquidez";
    // El precio estimado se escribe en la moneda base. Lo que vence devuelve su valor. Del efectivo no sale más de lo que hay.
    const escrito = !vence && num(a.ventaPrecio) > 0 ? num(a.ventaPrecio) : valorHoy;
    const precio = liquidez && valorHoy > 0 ? Math.min(escrito, valorHoy) : escrito;
    // La deuda del activo que la venta paga: la que todavía se debe y, también, la que en Deudas ya quedó marcada como
    // pagada ese mismo año en el mes de la venta o después (con el saldo que tenía al pagarla). Esa plata salió de la venta:
    // si al marcarla dejara de contarse, el capital disponible subiría solo (revisión independiente del PR 278).
    // «En el mes de la venta o después» incluye el mes anterior: a «¿en qué mes pagaste la última cuota?» lo natural es
    // responder el mes antes de la venta (la cuota del mes de la venta ya no se cobra), y vale también si se marcó al año
    // siguiente. Pagada antes de eso, la pagó otra plata y la venta no la descuenta.
    const laPagoLaVenta = (d) => d.pagada === true && pagadaEn(d) != null && pagadaEn(d) >= mesCorrido(anio, mes) - 1 && saldoAlPagarDe(d) > 0;
    const conectadas = deudas.map((d, i) => ({ d, i })).filter(({ d }) => d && (d.la || d.link) === a.id && d.sim !== false && ((d.pagada !== true && num(d.mt) > 0) || laPagoLaVenta(d)))
      .map(({ d, i }) => ({ key: claves[i], k: i, id: d.id, nombre: d.n || d.nombre || "Deuda", saldoHoy: (d.pagada === true ? saldoAlPagarDe(d) : num(d.mt)) * aBase(d.moneda, trm), ...(d.pagada === true ? { yaMarcada: true } : {}) }));
    // El impuesto por vender (ganancia ocasional), con la misma cuenta de «Año entrante» (ventaEnAnio.activosDelAnio): el
    // costo fiscal escrito en Patrimonio manda; si no hay, el valor de compra. Lo que vence o es efectivo no lo paga aquí.
    const costo = (num(a.costoFiscal) > 0 ? num(a.costoFiscal) : num(a.vc)) * k;
    const ganancia = !vence && costo > 0 ? Math.max(0, precio - costo) : null;
    return {
      activoId: a.id, nombre: a.n || a.nombre || a.name || "Activo", tipo: vence ? "vence" : "vende", anio, mes, sinMes, precio, valorHoy,
      ...(liquidez ? { liquidez: true } : {}),
      // Usar una parte del efectivo no apaga lo que tiene conectado (sus intereses siguen); usarlo todo, sí.
      apagaLoConectado: !liquidez || precio >= valorHoy - 1,
      impuestoGO: ganancia == null ? null : ganancia * TARIFA_GO,
      conectadas,
    };
  }).filter(Boolean);
  // Los abonos con tu capital que cuentan para la venta de un año: los de ese mismo año, con su mes, y los de años
  // anteriores (mes 0: siempre antes). Solo hay abonos si ese año hubo ventas de dónde sacar el capital.
  const delAnio = {};
  const decididos = (anio) => {
    if (!(anio in delAnio)) { const g = usosGuardados(user, anio); delAnio[anio] = g.length ? decisionesGuardadas(crudas.filter((v) => v.anio === anio), {}, g) : []; }
    return delAnio[anio];
  };
  const antes = aniosConUsos(user);
  // «Pagarla completa» (`todo`) paga lo que la deuda deba ese día, no el monto que tenía cuando se decidió: para la venta,
  // esa deuda queda pagada antes (monto sin tope).
  const sinTope = (lista) => { const resto = pagosQueSonElResto(lista); return lista.map((u) => (resto.has(u.id) ? { ...u, monto: 1e15 } : u)); };
  const abonosPara = (anio) => [...antes.filter((y) => y < anio).flatMap((y) => sinTope(decididos(y)).map((u) => ({ ...u, mes: 0 }))), ...sinTope(decididos(anio))];
  return crudas.map(({ conectadas, ...v }) => {
    const cuenta = cuentaDeVenta(conectadas, v.precio, v.mes, abonosPara(v.anio));
    return { ...v, deudas: cuenta.deudas, pagoDeudas: cuenta.pagoDeudas, disponible: cuenta.disponible };
  });
}

// ─── El capital de las ventas de un año ─────────────────────────────────────
/** Una venta de Patrimonio con la forma que usa el motor de «Año entrante» (lib/ventaEnAnio.js). */
const comoVentaDelMotor = (v) => ({ ...v, id: v.activoId, estado: v.tipo, ligados: [] });

/**
 * «Pagarla completa» (`todo`): el monto de esa decisión es lo que la deuda deba ese día (lo que falta después de los abonos
 * anteriores), no el que tenía cuando se decidió. Así una deuda en dólares sigue quedando pagada cuando cambia la TRM, y una
 * deuda cuyo saldo se actualizó no se paga de más ni de menos. Con saldo desconocido se deja el monto guardado.
 */
function conPagoCompleto(lista, saldos, primerMes) {
  if (!lista.some((x) => x.tipo === "deuda" && x.todo)) return lista;
  const mesDe = (x) => Math.min(12, Math.max(primerMes, Math.round(num(x.mes)) || primerMes));
  // Solo el último pago de cada deuda puede ser «el resto» (pagosQueSonElResto): paga lo que falte después de los demás.
  const resto = pagosQueSonElResto(lista, mesDe);
  const abonado = {}, monto = new Map();
  lista.forEach((x) => { if (x.tipo === "deuda" && x.ref && !resto.has(x.id)) abonado[x.ref] = (abonado[x.ref] || 0) + Math.max(0, num(x.monto)); });
  lista.forEach((x) => { if (resto.has(x.id) && num(saldos[x.ref]) > 0) monto.set(x.id, Math.max(0, num(saldos[x.ref]) - (abonado[x.ref] || 0))); });
  return lista.map((x) => (monto.has(x.id) ? { ...x, monto: monto.get(x.id) } : x));
}

/**
 * El capital de las ventas de un año y lo que decidiste hacer con él: lo mismo que el paso «Tu capital» de un plan de
 * «Año entrante», con tus datos de hoy.
 * @param user  tus datos (crudos o la lectura del año)
 * @param año   el año
 * @param plan  ventasPlaneadas(user), si ya se tiene
 * @returns {{
 *   año: number,
 *   ventas: object[],          // lo que vendes o vence ese año, en orden de mes (forma del motor: id, estado, mes, disponible…)
 *   usos: object[],            // las decisiones que cuentan, en orden de mes
 *   guardadas: object[],       // todas las guardadas de ese año
 *   sinEfecto: object[],       // guardadas que hoy no cuentan (no hay venta ese año, la deuda ya no está, el activo ya se vendió…)
 *   cap: { disponible: number, usado: number, porUsar: number },
 *   primerMes: number,         // el mes de la primera venta: antes no hay capital
 *   deudasParaPagar: Array<{ key: string, nombre: string, saldo: number, yaAbonado?: Array<{ mes: number, monto: number }> }>,
 *                              // `yaAbonado`: los abonos que ya registraste en Deudas ese año (salen del mes, no del capital)
 *   siguen: Array<{ id, nombre: string, yaAnotado?: Array<{ mes: number, monto: number }> }>,   // los activos que sigues
 *                              // teniendo (a los que puedes invertirles); `yaAnotado`: lo que Patrimonio ya dice que le inviertes ese año
 *   idsActivos: string[],      // los activos que hay en Patrimonio (para decir por qué una decisión no cuenta)
 * }}
 */
export function capitalDelAnio(user = {}, año, plan = null, memoria = null) {
  const Y = Math.round(num(año)), u = user || {};
  // `memoria`: cada año necesita los anteriores. Sin ella, cada año volvería a calcular todos los de atrás y el costo se
  // doblaría con cada año que tenga decisiones (revisión independiente del PR 278).
  const hechos = memoria || new Map();
  if (hechos.has(Y)) return hechos.get(Y);
  const todas = plan || u._ventasPlan || ventasPlaneadas(u);
  const ventas = todas.filter((v) => v.anio === Y).sort((a, b) => a.mes - b.mes).map(comoVentaDelMotor);
  const primerMes = ventas.length ? Math.min(...ventas.map((v) => v.mes || 1)) : 1;
  const guardadas = usosGuardados(u, Y);
  const deudas = deudasDe(u), claves = clavesDeDeudas(deudas), fx = (d) => aBase(d.moneda, u.trm);
  // Lo que ya pagaste de cada deuda con el capital de años anteriores (las decisiones que contaron): el saldo escrito en
  // Deudas no baja solo, así que eso se descuenta aquí. Si no, cada año empezaría otra vez con la deuda entera.
  const pagadoAntes = {};
  aniosConUsos(u).filter((y) => y < Y).forEach((y) => capitalDelAnio(u, y, todas, hechos).usos.forEach((x) => { if (x.tipo === "deuda" && x.ref) pagadoAntes[x.ref] = (pagadoAntes[x.ref] || 0) + Math.max(0, num(x.monto)); }));
  // Una deuda que la venta de su activo ya pagó en un año anterior no se puede volver a pagar.
  const pagadasPorVentaAntes = new Set(todas.filter((v) => v.anio < Y).flatMap((v) => v.deudas.filter((d) => d.pagada).map((d) => d.key)));
  const falta = (d, key, saldo) => Math.max(0, num(saldo) * fx(d) - (pagadoAntes[key] || 0));
  const vivas = deudas.map((d, k) => ({ d, key: claves[k] }))
    .filter(({ d, key }) => d && d.sim !== false && d.pagada !== true && num(d.mt) > 0 && !(num(d.desdeAnio) > Y) && !pagadasPorVentaAntes.has(key) && falta(d, key, d.mt) > 1)
    .map(({ d, key }) => {
      // Los abonos que ya registraste en Deudas ese año (lib/abonosDeuda.js) salen del mes a mes, no del capital. El
      // formulario lo avisa para que el mismo pago no quede contado dos veces.
      const yaAbonado = (d.abonos || []).filter((x) => x && Math.round(num(x.año)) === Y && num(x.monto) > 0).map((x) => ({ mes: Math.min(12, Math.max(1, Math.round(num(x.mes)) || 1)), monto: num(x.monto) * fx(d) }));
      return { key, nombre: d.n || d.nombre || "Deuda", saldo: falta(d, key, d.mt), ...(yaAbonado.length ? { yaAbonado } : {}) };
    });
  // Una deuda que en Deudas ya quedó marcada como pagada cuando ya había capital (desde el mes anterior a la primera venta,
  // ese año o después): si decidiste pagarla con tu capital, esa decisión es la que la pagó y sigue contando (con el saldo
  // que tenía al pagarla). Si al marcarla la decisión dejara de contar, esa plata volvería a aparecer «por usar» (revisión
  // independiente del PR 278). No se ofrece para pagar.
  const yaMarcadas = ventas.length ? deudas.map((d, k) => ({ d, key: claves[k] }))
    .filter(({ d }) => d && d.pagada === true && pagadaEn(d) != null && pagadaEn(d) >= mesCorrido(Y, primerMes) - 1)
    .map(({ d, key }) => [key, falta(d, key, saldoAlPagarDe(d))]) : [];
  const saldos = { ...Object.fromEntries(yaMarcadas), ...Object.fromEntries(vivas.map((d) => [d.key, d.saldo])) };
  // Invertirle a un activo que ya no está en Patrimonio no cuenta: el capital vuelve a quedar por usar, y se dice.
  const idsActivos = (u.inv || []).filter((a) => a && a.id != null).map((a) => String(a.id)), hay = new Set(idsActivos);
  const vigentes = guardadas.filter((x) => !(x.tipo === "aporta" && x.activoId != null && !hay.has(String(x.activoId))));
  const usos = usosDelAnio(ventas, {}, conPagoCompleto(vigentes, saldos, primerMes), saldos);
  const cuentan = new Set(usos.map((x) => x.id));
  // A lo que ya se vendió (o se vende este año) no se le invierte: igual que en «Año entrante», solo a lo que sigue.
  const seVan = new Set(todas.filter((v) => v.anio <= Y).map((v) => v.activoId));
  const resultado = {
    año: Y, ventas, usos, guardadas, sinEfecto: guardadas.filter((x) => !cuentan.has(x.id)),
    cap: resumenCapital(ventas, usos, {}),
    primerMes,
    deudasParaPagar: vivas,
    siguen: (u.inv || []).filter((a) => a && a.id != null && a.sim !== false && !seVan.has(a.id)).map((a) => {
      // Lo que en Patrimonio ya dice que le inviertes ese año, con su mes (inv.aportes, lib/aportesInversion.js): eso sale del
      // mes a mes, no del capital. El formulario lo avisa para que la misma plata no se cuente dos veces.
      const yaAnotado = (a.aportes || []).filter((x) => x && Math.round(num(x.año)) === Y && num(x.monto) > 0).map((x) => ({ mes: Math.min(12, Math.max(1, Math.round(num(x.mes)) || 1)), monto: num(x.monto) * aBase(a.moneda, u.trm) }));
      return { id: a.id, nombre: a.n || a.nombre || a.name || "Activo", ...(yaAnotado.length ? { yaAnotado } : {}) };
    }),
    idsActivos,
  };
  hechos.set(Y, resultado);
  return resultado;
}

/** Lo que el motor le anota a una decisión al leerla (de qué venta venía, si completa la deuda): no se guarda. */
const sinAnotaciones = ({ deVenta, completa, abonadoAntes, ...u }) => u; // eslint-disable-line no-unused-vars
/**
 * Lo que se guarda cuando la pantalla del capital devuelve su lista de decisiones (las que cuentan, con lo que se acaba de
 * agregar, cambiar o quitar). Dos cuidados, para que guardar una decisión no cambie las demás:
 *   · una decisión que la persona no tocó se guarda tal como estaba escrita. El motor la muestra con el mes ajustado (nunca
 *     antes de la primera venta) y con el saldo de hoy; si eso se guardara, al mover la fecha de una venta en Patrimonio las
 *     decisiones quedarían corridas para siempre;
 *   · una decisión guardada que hoy no cuenta (y por eso la pantalla no la devuelve) se conserva: solo se va si la persona
 *     la quita.
 * @param c      capitalDelAnio(user, año), el de antes del cambio
 * @param lista  lo que devuelve la pantalla
 */
export function usosAlGuardar(c = {}, lista = []) {
  const mostrada = new Map((c.usos || []).map((x) => [x.id, JSON.stringify(sinAnotaciones(x))]));
  const escrita = new Map((c.guardadas || []).map((x) => [x.id, x]));
  const out = (lista || []).filter((x) => x && x.id != null).map((x) => { const y = sinAnotaciones(x); return escrita.has(y.id) && mostrada.get(y.id) === JSON.stringify(y) ? escrita.get(y.id) : y; });
  const ids = new Set(out.map((x) => x.id));
  return [...out, ...(c.sinEfecto || []).filter((x) => !ids.has(x.id))];
}
/**
 * Por qué una decisión guardada hoy no cuenta (las mismas reglas de ventaEnAnio.usosDelAnio, en el mismo orden).
 * @returns {"sinVenta" | "deudaNoEsta" | "laPagaLaVenta" | "activoNoEsta" | "activoSeVende" | "otro"}
 */
export function motivoSinEfecto(uso = {}, c = {}) {
  if (!(c.ventas || []).length) return "sinVenta";
  if (uso.tipo === "deuda") return (c.deudasParaPagar || []).some((d) => d.key === uso.ref) ? "laPagaLaVenta" : "deudaNoEsta";
  if (uso.tipo === "aporta") return uso.activoId != null && !(c.idsActivos || []).includes(String(uso.activoId)) ? "activoNoEsta" : "activoSeVende";
  return "otro";
}

// La renta de lo que inviertes con tu capital: la categoría que elegiste (la misma lista del formulario) con su código fiscal.
const FISCAL_RENTA = { Rendimiento: "CAP_RENDIMIENTO_GENERICO", Arriendo: "NOL_ARRIENDO_INMUEBLE", Dividendos: "DIV_ART49_GRAVADOS" };
/**
 * La renta de una inversión hecha con el capital, como un ingreso más de la lectura. En el año de la inversión cuenta desde
 * el mes en que empieza a pagar; en los años siguientes, los 12 meses (la inversión sigue ahí).
 */
function rentaDelCapital(uso, anio, añoLectura, deVenta, titular) {
  const desde = mesRenta(uso), cat = FISCAL_RENTA[uso.cat] ? uso.cat : "Rendimiento";
  return {
    id: `cap:${uso.id}`, nombre: uso.tipo === "aporta" ? `${uso.nombre || "Inversión"} (más renta)` : (uso.nombre || "Inversión nueva"),
    mensual: num(uso.renta), moneda: esUS() ? "USD" : "COP", tipo: "fijo", categoria: cat, fiscalCode: FISCAL_RENTA[cat],
    frecuencia: "mensual", mesPago: 1, rentaPasiva: true, sim: true, owner: uso.owner || titular,
    ...(añoLectura > anio ? { desdeMes: 1, hastaMes: 12, desdeAnio: anio + 1 } : { desdeMes: desde, hastaMes: 12, desdeAnio: anio, hastaAnio: anio }),
    // Si después vendes ese activo, la renta extra se acaba con la venta (la marca `_seVende` la pone paraLeerElAnio).
    ...(uso.tipo === "aporta" && uso.activoId != null ? { activoId: uso.activoId } : {}),
    _delCapital: { usoId: uso.id, tipo: uso.tipo, anio, mes: uso.mes, monto: num(uso.monto), desde, venta: deVenta },
  };
}

/**
 * Lo que tus decisiones con el capital cambian en el mes a mes, de todos los años que tienen decisiones guardadas.
 * @returns {{ deudas: Map<number, object>, rentas: object[] }} `deudas`: por posición en tu lista de deudas, la marca de la
 *          que pagas completa con tu capital; `rentas`: los ingresos de lo que inviertes
 */
function efectosDelCapital(user, plan, añoLectura) {
  const lasDeudas = deudasDe(user), claves = clavesDeDeudas(lasDeudas), posicion = Object.fromEntries(claves.map((c, k) => [c, k]));
  const deudas = new Map(), rentas = [];
  // Sin titular elegido en el formulario, la renta es del primero (lo mismo que muestra el formulario por defecto).
  const titular = (((user && user.owners) || [])[0] || {}).id || "own_1";
  const memoria = new Map();
  aniosConUsos(user).forEach((anio) => {
    const c = capitalDelAnio(user, anio, plan, memoria);
    if (!c.ventas.length) return;
    const deVenta = c.ventas.map((v) => v.nombre).join(" y ");
    c.usos.forEach((uso) => {
      if (uso.tipo === "deuda") {
        // Un abono que no completa el saldo no acaba la deuda: la cuota sigue.
        // Una deuda que en tus datos ya está marcada como pagada termina cuando dice su propia fecha: no lleva marca.
        const k = uso.ref ? posicion[uso.ref] : null;
        if (k == null || !pagaCompleta(uso) || (lasDeudas[k] && lasDeudas[k].pagada === true)) return;
        const previa = deudas.get(k);
        if (!previa || anio < previa.anio || (anio === previa.anio && uso.mes < previa.mes)) deudas.set(k, { activo: deVenta, tipo: "vende", anio, mes: uso.mes, paga: true, conCapital: true });
      } else if ((uso.tipo === "invierte" || uso.tipo === "aporta") && num(uso.renta) > 0) rentas.push(rentaDelCapital(uso, anio, añoLectura, deVenta, titular));
    });
  });
  return { deudas, rentas };
}

const MARCAS = ["_seVende", "_delAnio"];
const sinMarca = (x) => { if (!x || typeof x !== "object" || !MARCAS.some((m) => m in x)) return x; const { _seVende, _delAnio, ...resto } = x; return resto; };
// Un renglón `_delCapital` existe solo en la lectura (la renta de lo que inviertes con tu capital): se saca, no se limpia.
const soloDeLectura = (x) => !!(x && typeof x === "object" && x._delCapital);
const listaSin = (l) => {
  if (!Array.isArray(l)) return l;
  let cambio = false; const out = [];
  l.forEach((x) => { if (soloDeLectura(x)) { cambio = true; return; } const y = sinMarca(x); if (y !== x) cambio = true; out.push(y); });
  return cambio ? out : l;
};
const gasSin = (gas) => {
  if (!gas || typeof gas !== "object") return gas;
  let cambio = false; const out = {};
  Object.entries(gas).forEach(([cat, items]) => { const l = listaSin(items); if (l !== items) cambio = true; out[cat] = l; });
  return cambio ? out : gas;
};

/**
 * Quita las marcas de lectura de todo lo que va a guardarse. Solo sirven para leer: si una pantalla devuelve una lista con
 * renglones marcados (por ejemplo al editar otro renglón de la misma lista), aquí se limpia. Los ingresos que existen solo
 * en la lectura (la renta de lo que inviertes con tu capital) se sacan de la lista: lo que se guarda es la decisión, en
 * `usosCapital`.
 * Devuelve el MISMO objeto si no había nada que quitar.
 */
export function sinMarcasDeLectura(user) {
  if (!user || typeof user !== "object") return user;
  const limpio = {};
  ["ingresos", "deu", "deudas"].forEach((k) => { if (Array.isArray(user[k])) { const l = listaSin(user[k]); if (l !== user[k]) limpio[k] = l; } });
  ["gas", "gastos"].forEach((k) => { if (user[k] && typeof user[k] === "object") { const g = gasSin(user[k]); if (g !== user[k]) limpio[k] = g; } });
  if (!Object.keys(limpio).length && !("_ventasPlan" in user)) return user;
  const { _ventasPlan, ...resto } = user;
  return { ...resto, ...limpio };
}

/**
 * Tus datos para LEER el año en curso. Lo que cambia frente a lo guardado:
 *   · cada ingreso o gasto con fecha de fin lleva `_delAnio` (el motor deja de contarlo después de esa fecha);
 *   · cada ingreso y gasto conectado a un activo que se vende (o vence), y cada deuda que esa venta paga, lleva `_seVende`;
 *   · la deuda que pagas completa con el capital de tus ventas lleva `_seVende` con `conCapital`;
 *   · la renta de lo que inviertes con ese capital entra como un ingreso más (`_delCapital`), al final de la lista;
 *   · la lista de ventas va en `_ventasPlan`.
 * Lo demás es exactamente lo mismo (mismas referencias). Si no hay nada que marcar, devuelve los datos tal cual.
 * @param userCrudo   tus datos
 * @param añoLectura  el año que se está leyendo (por defecto el año en curso): una inversión hecha con el capital paga
 *                    desde su mes en su año y los 12 meses en los años siguientes
 */
export function paraLeerElAnio(userCrudo, añoLectura = new Date().getFullYear()) {
  const user = sinMarcasDeLectura(userCrudo);
  if (!user || typeof user !== "object") return user;
  const ventas = ventasPlaneadas(user);
  const capital = ventas.length ? efectosDelCapital(user, ventas, Math.round(num(añoLectura))) : { deudas: new Map(), rentas: [] };
  const marcaDe = (v, extra) => ({ activoId: v.activoId, activo: v.nombre, tipo: v.tipo, anio: v.anio, mes: v.mes, ...(v.sinMes ? { sinMes: true } : {}), ...extra });
  const porActivo = new Map(ventas.filter((v) => v.apagaLoConectado).map((v) => [v.activoId, v]));
  const deudaPagada = new Map(ventas.flatMap((v) => v.deudas.filter((d) => d.pagada).map((d) => [d.k, marcaDe(v, { paga: true })])));
  // Gana lo que pase primero: si pagas una deuda en marzo con tu capital y una venta posterior también la pagaría, la cuota
  // se acaba en marzo.
  capital.deudas.forEach((m, k) => { const p = deudaPagada.get(k); if (!p || m.anio < p.anio || (m.anio === p.anio && m.mes < p.mes)) deudaPagada.set(k, m); });
  const marcar = (x) => {
    if (!x || typeof x !== "object") return x;
    const v = x.activoId != null ? porActivo.get(x.activoId) : null, conFin = Number(x.finAnio) > 0;
    return v || conFin ? { ...x, ...(conFin ? { _delAnio: true } : {}), ...(v ? { _seVende: marcaDe(v) } : {}) } : x;
  };
  const lista = (l) => { if (!Array.isArray(l)) return l; let cambio = false; const out = l.map((x) => { const y = marcar(x); if (y !== x) cambio = true; return y; }); return cambio ? out : l; };
  // Las rentas del capital van al final: las posiciones de los ingresos guardados no cambian.
  const ingresos = capital.rentas.length ? lista([...(Array.isArray(user.ingresos) ? user.ingresos : []), ...capital.rentas]) : lista(user.ingresos);
  const gasCrudo = gastosDe(user); let gasCambio = false; const gasOut = {};
  Object.entries(gasCrudo).forEach(([cat, items]) => { const l = lista(items); if (l !== items) gasCambio = true; gasOut[cat] = l; });
  const deudas = deudasDe(user); let deuCambio = false;
  // Una deuda ya marcada como pagada en tus datos no lleva marca: su cuota termina en el mes en que dijiste que la pagaste.
  const deu = deudas.map((d, k) => { const m = deudaPagada.get(k); if (!m || (d && d.pagada === true)) return d; deuCambio = true; return { ...d, _seVende: m }; });
  if (ingresos === user.ingresos && !gasCambio && !deuCambio && !ventas.length) return user;
  const claveGas = user.gas ? "gas" : user.gastos ? "gastos" : "gas", claveDeu = user.deu ? "deu" : user.deudas ? "deudas" : "deu";
  return { ...user, ingresos, ...(gasCambio ? { [claveGas]: gasOut } : {}), ...(deuCambio ? { [claveDeu]: deu } : {}), ...(ventas.length ? { _ventasPlan: ventas } : {}) };
}

/** Las ventas y vencimientos que caen en un año, en orden de mes (para decirlas en el resultado de ese año). */
export const ventasDelAnioEscritas = (user = {}, año) => ((user && user._ventasPlan) || ventasPlaneadas(user)).filter((v) => v.anio === Number(año)).sort((a, b) => a.mes - b.mes);
