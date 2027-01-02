// ═══════════════════════════════════════════════════════════════════════════
// inicioDelAnio.js — Con qué empieza un año que todavía no llega.
//
// 1-ene-2027 (Santiago, armando su 2028 en «Año entrante»: «el año entrante, o sea el 2028, lo sigue tomando como si fuese
// el 2027»; «no me deja decir que un activo pienso venderlo este año, solo me deja venderlos en 2028». El 29-dic ya había
// dicho: «para el año siguiente debería primero mostrar qué activos se tienen para dicho año»).
//
// Un plan de «Año entrante» arrancaba de Mi dinero tal cual: seguía listando lo que Patrimonio dice que se vende ANTES del año
// del plan (con su renta, sus gastos y su deuda) y no veía lo decidido con el capital de esas ventas.
//
// El tiempo va en fila, y lo que pasa antes del año del plan ya está escrito en Mi dinero, una sola vez:
//   · las ventas y los vencimientos, en Patrimonio (con su año y su mes);
//   · lo que se hace con ese capital, en «Resultado» de ese año (`usosCapital[año]`).
// `loDeAntes(user, año)` lo junta con las mismas cuentas de la lectura del año (lib/lecturaDelAnio.js) y dice con qué empieza
// `año`: qué activos ya no están, qué renglones dejaron de contar, qué deudas ya se pagaron y qué inversiones nuevas existen.
// No cambia ni guarda nada: el plan lo aplica al leer, y si la persona cambia la venta en Patrimonio, el plan cambia con ella.
//
// El escenario decide (Santiago, 29-dic: «los escenarios son escenarios precisamente porque se pueden hacer a gusto… en uno
// puede decir que sí se vende o simplemente cambiarla a otro año o decir no se vende»). Si un escenario ya dijo algo de un
// activo (lo vende en su año, o lo conserva), para ese escenario la venta anterior de Patrimonio no corre: el activo sigue
// ahí con lo suyo, y el capital de ese año se cuenta sin esa venta (`conserva`).
//   · Solo se «conserva» lo que la venta de antes saca del plan. Usar una PARTE del efectivo no lo saca: la cuenta sigue ahí
//     con lo que queda, y lo que el escenario use de ella en su año se suma a lo de antes (revisión independiente del PR 280:
//     usar más de la cuenta en el plan deshacía el uso del año en curso y revivía la deuda pagada con esa plata).
//   · Sin esa venta, el capital de ese año es otro. Lo decidido con él sigue contando solo si todavía alcanza con lo que
//     queda; si no alcanza, en ese escenario no cuenta NINGUNA decisión de ese año (no se adivina cuáles se harían). Así no
//     sale un plan imposible: el arriendo del activo conservado y, a la vez, la renta de lo comprado con su venta.
//     «Alcanza» se mide como en Mi dinero, por el total del año (segunda revisión: mes a mes anulaba decisiones que Mi
//     dinero sí cuenta), y solo se anula si quedó PEOR que como está escrito. Se revisa ese año y todos los siguientes, en
//     orden: anular un año cambia lo que se debe en el siguiente (un «pagar el resto» pasa a ser la deuda entera).
//   · Lo que en Mi dinero no cuenta, en el escenario tampoco revive (tercera revisión): una decisión guardada que allá no
//     tiene efecto (pagar con el capital una deuda que ya pagó la venta de su activo) volvía a contar al conservar ese
//     activo, se comía el capital del año y hacía anular decisiones que sí cabían.
// Funciones puras, sin React.
// ═══════════════════════════════════════════════════════════════════════════
import { ventasPlaneadas, capitalDelAnio, paraLeerElAnio, clavesDeDeudas, aniosConUsos, usosGuardados } from "./lecturaDelAnio.js";
import { pagaCompleta, mesRenta } from "./ventaEnAnio.js";

const num = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const deudasDe = (user) => (user && (user.deu || user.deudas)) || [];
const corrido = (anio, mes) => Math.round(num(anio)) * 12 + Math.round(num(mes));
/** El id de activo con el que entra al plan una inversión creada con el capital (no existe en Patrimonio). */
export const idDeInversionNueva = (usoId) => `cap:${usoId}`;

const NADA = Object.freeze({
  hay: false, ventas: [], idos: new Set(), inv: null, rentas: [], lista: [], porUsar: 0, porUsarDe: [], faltaDe: [],
  deudaPagada: new Map(), abonado: new Map(), seFue: () => null, notaActivo: {}, conservados: [], sinCapital: [], impuestoPorVender: null,
});
/** Los mismos datos sin las decisiones con el capital de un año (para un escenario en que ese capital ya no alcanza). */
const sinDecisionesDe = (user, anio) => { const { [String(anio)]: _fuera, ...resto } = user.usosCapital || {}; return { ...user, usosCapital: resto }; }; // eslint-disable-line no-unused-vars
/** Lo que queda (o falta, en negativo) del capital de un año después de lo decidido: la misma cuenta de «Resultado» de ese año. */
const saldoDelAnio = (user, anio) => num(capitalDelAnio(user, anio).cap.porUsar);
/** ¿Patrimonio dice que este activo se vende o vence antes de ese año? (apagado del simulador no cuenta, como en el resto) */
const saleAntes = (a, Y) => { if (!a || a.sim === false) return false; const y = Math.round(num(num(a.venceAnio) > 0 ? a.venceAnio : a.ventaAnio)); return y > 0 && y < Y; };
/** El mismo activo sin su venta ni su vencimiento escritos (para contar el año como si no se vendiera). */
const sinSuVenta = ({ ventaAnio, ventaMes, ventaPrecio, venceAnio, venceMes, ...a }) => a; // eslint-disable-line no-unused-vars

/**
 * Lo que ya está escrito que pasa ANTES de `año`, y con qué empieza ese año.
 * @param user  los datos de la persona, sin marcas de lectura (inv, ingresos, gas|gastos, deu|deudas, usosCapital, trm, owners)
 * @param año   el año del plan
 * @param fx    (moneda) → factor a la moneda base (para subirle el valor a un activo en otra moneda)
 * @param opciones.conserva  ids de los activos de los que el escenario ya decidió (venderlo en su año o conservarlo): su
 *                           venta anterior de Patrimonio no se aplica en ese escenario
 * @returns {{
 *   hay: boolean,                 // ¿hay algo escrito antes de ese año que cambie con qué empieza?
 *   ventas: object[],             // las ventas y vencimientos de antes (forma de ventasPlaneadas), en orden
 *   idos: Set,                    // ids de los activos que ya no están
 *   inv: object[] | null,         // los activos con los que empieza el año: sin los que se fueron, con el valor al día de lo
 *                                 //   que se les invirtió o se usó, y con las inversiones nuevas (id `cap:<id de la decisión>`)
 *   seFue: (renglón) => object | null,   // si un ingreso o gasto ya no cuenta (era de un activo que se fue), por qué
 *   deudaPagada: Map,             // objeto deuda → por qué ya no está ({ conCapital?, activo, anio, mes })
 *   abonado: Map,                 // objeto deuda → lo abonado con el capital sin terminar de pagarla (moneda base)
 *   rentas: object[],             // los ingresos de lo invertido con el capital, ya con sus 12 meses (existen solo al leer)
 *   lista: object[],              // todo lo anterior en orden de fecha, para decirlo en pantalla. Cada venta trae el id de
 *                                 //   su activo, la deuda que paga (`deudas`) y la que no alcanza a pagar (`deudasSiguen`)
 *   porUsar: number,              // capital de esas ventas que quedó sin decidir (todos los años)
 *   porUsarDe: Array<{ anio: number, monto: number, enEscenario?: true }>,   // lo mismo, año por año (`enEscenario`: ese año
 *                                 //   se cuenta distinto de Mi dinero, porque el escenario conserva algo que ahí se vende)
 *   faltaDe: Array<{ anio: number, monto: number }>,     // los años en que lo decidido pasa de lo que llega, y por cuánto
 *   conservados: object[],        // las ventas de antes que NO se aplicaron porque el escenario decidió otra cosa de ese
 *                                 //   activo: { activoId, nombre, tipo, anio, mes, sinMes?, liquidez? }
 *   sinCapital: object[],         // lo decidido con el capital que en Mi dinero sí cuenta y en este escenario no (al conservar
 *                                 //   un activo, su venta no deja capital): { tipo, nombre, monto, anio, mes }
 *   notaActivo: object,           // { [id de activo]: { tipo: "invierte" | "aporta" | "usa", anio, mes, monto } } para el activo
 *                                 //   nuevo, al que se le invirtió o el efectivo del que se usó una parte: su valor ya no es el de hoy
 *   impuestoPorVender: { anio, total, sinCosto: string[] } | null,   // el impuesto estimado (ganancia ocasional) de lo vendido
 *                                 //   el año anterior al del plan: se paga en el año del plan. Las cuentas del plan no lo incluyen
 * }}
 */
export function loDeAntes(userEscrito, año, fx = () => 1, { conserva = [] } = {}) {
  const Y = Math.round(num(año));
  if (!userEscrito || typeof userEscrito !== "object" || !(Y > 0)) return NADA;
  // Lo que el escenario conserva se lee como si Patrimonio no tuviera esa venta: así el capital de ese año, la deuda que
  // pagaba y lo decidido con esa plata se cuentan sin ella. Los demás datos son los mismos objetos.
  const aparte = new Set((conserva || []).map(String));
  // Solo lo que esa venta saca del plan (usar una parte del efectivo no: la cuenta sigue ahí, con lo que queda).
  const seQuedan = aparte.size ? ventasPlaneadas(userEscrito).filter((v) => v.anio > 0 && v.anio < Y && v.apagaLoConectado && aparte.has(String(v.activoId))) : [];
  const idsQuedan = new Set(seQuedan.map((v) => String(v.activoId)));
  let user = idsQuedan.size ? { ...userEscrito, inv: (userEscrito.inv || []).map((a) => (a && a.id != null && idsQuedan.has(String(a.id)) && saleAntes(a, Y) ? sinSuVenta(a) : a)) } : userEscrito;
  const conservados = [...seQuedan].sort((a, b) => corrido(a.anio, a.mes) - corrido(b.anio, b.mes))
    .map((v) => ({ activoId: v.activoId, nombre: v.nombre, tipo: v.tipo, anio: v.anio, mes: v.mes, ...(v.sinMes ? { sinMes: true } : {}), ...(v.liquidez ? { liquidez: true } : {}) }));
  // Sin esa venta el capital de su año es otro y, si sus decisiones dejan de contar, cambia también lo que se debe en los años
  // siguientes. Se revisa cada año con decisiones desde el primero tocado, en orden, con la vara de Mi dinero (el total del
  // año): si lo decidido ya no cabe y quedó peor que como está escrito, en este escenario no cuenta ninguna decisión de ese año.
  const distintos = new Set(); // los años que en este escenario se cuentan distinto de Mi dinero
  if (idsQuedan.size) {
    // Solo las decisiones que en Mi dinero cuentan: las guardadas sin efecto no entran al escenario.
    const escritas = new Map();
    user = { ...user, usosCapital: Object.fromEntries(aniosConUsos(userEscrito).map((anio) => {
      const c = capitalDelAnio(userEscrito, anio, null, escritas), sinEfecto = new Set(c.sinEfecto.map((x) => x.id));
      return [String(anio), c.guardadas.filter((x) => !sinEfecto.has(x.id))];
    }).filter(([, lista]) => lista.length)) };
    const primero = Math.min(...seQuedan.map((v) => v.anio));
    seQuedan.forEach((v) => distintos.add(v.anio));
    aniosConUsos(userEscrito).filter((anio) => anio >= primero && anio < Y).forEach((anio) => {
      const escrito = saldoDelAnio(userEscrito, anio), ahora = saldoDelAnio(user, anio);
      if (ahora < -0.5 && ahora < escrito - 0.5) { user = sinDecisionesDe(user, anio); distintos.add(anio); }
      else if (Math.abs(ahora - escrito) > 0.5) distintos.add(anio);
    });
  }
  // Lo decidido con el capital tal como está escrito (sin lo que el escenario conserva): para decir qué deja de contar.
  const decididoEscrito = idsQuedan.size ? loDeAntes(userEscrito, Y, fx).lista.filter((e) => e.usoId != null) : [];
  // `quedaPagada`: una decisión de pagar (o abonar a) una deuda que en el escenario igual termina pagada —por ejemplo, ahora la
  // paga la venta de su propio activo— no se lista: «ya no alcanza el capital» sería falso, y la deuda sí queda pagada.
  const yaNoCuenta = (lista, quedaPagada = () => false) => decididoEscrito
    .filter((e) => !lista.some((x) => x.usoId === e.usoId) && !((e.tipo === "paga" || e.tipo === "abona") && quedaPagada(e)))
    .map(({ tipo, nombre, monto, anio, mes }) => ({ tipo, nombre, monto, anio, mes }));
  const plan = ventasPlaneadas(user);
  const ventas = plan.filter((v) => v.anio > 0 && v.anio < Y).sort((a, b) => corrido(a.anio, a.mes) - corrido(b.anio, b.mes));
  if (!ventas.length) return conservados.length ? { ...NADA, conservados, sinCapital: yaNoCuenta([]) } : NADA; // sin ventas antes no hay capital ni nada que se apague
  const deudas = deudasDe(user), claves = clavesDeDeudas(deudas), posicion = Object.fromEntries(claves.map((c, k) => [c, k]));
  const nombreDeuda = (k) => (deudas[k] && (deudas[k].n || deudas[k].nombre)) || "Deuda";

  // 1) Los activos que ya no están, y el efectivo del que se usó una parte.
  const idos = new Set(ventas.filter((v) => v.apagaLoConectado).map((v) => v.activoId));
  const venta = new Map(ventas.map((v) => [v.activoId, v]));
  const motivoDeVenta = (v) => ({ activoId: v.activoId, activo: v.nombre, tipo: v.tipo, anio: v.anio, mes: v.mes, ...(v.sinMes ? { sinMes: true } : {}), ...(v.liquidez ? { liquidez: true } : {}) });

  // 2) Las deudas que esas ventas pagan (si alcanzan), y las que se pagan con el capital.
  const deudaPagada = new Map(), abonado = new Map();
  const pagar = (k, motivo) => { const d = deudas[k]; if (!d || d.pagada === true) return; const previa = deudaPagada.get(d); if (!previa || corrido(motivo.anio, motivo.mes) < corrido(previa.anio, previa.mes)) deudaPagada.set(d, motivo); };
  ventas.forEach((v) => (v.deudas || []).filter((d) => d.pagada && !d.yaMarcada).forEach((d) => pagar(d.k, { ...motivoDeVenta(v), paga: true })));

  // 3) Lo decidido con el capital de esas ventas, año por año.
  const memoria = new Map(), inversiones = [], aportes = [], pagosConCapital = [], abonos = [];
  const porUsarDe = [], faltaDe = [];
  [...new Set(ventas.map((v) => v.anio))].sort((a, b) => a - b).forEach((anio) => {
    const c = capitalDelAnio(user, anio, plan, memoria);
    if (!c.ventas.length) return;
    // `enEscenario`: ese año se está contando distinto de Mi dinero (el escenario conserva algo que ahí se vende).
    if (num(c.cap.porUsar) > 0.5) porUsarDe.push({ anio, monto: num(c.cap.porUsar), ...(distintos.has(anio) ? { enEscenario: true } : {}) });
    else if (num(c.cap.porUsar) < -0.5) faltaDe.push({ anio, monto: -num(c.cap.porUsar) });
    const deVenta = c.ventas.map((v) => v.nombre).join(" y ");
    c.usos.forEach((uso) => {
      const monto = Math.max(0, num(uso.monto));
      if (uso.tipo === "deuda") {
        const k = uso.ref ? posicion[uso.ref] : null;
        if (k == null || !deudas[k] || deudas[k].pagada === true) return; // ya marcada como pagada en Deudas: no está en el plan
        if (pagaCompleta(uso)) { pagar(k, { activo: deVenta, tipo: "vende", anio, mes: uso.mes, paga: true, conCapital: true }); pagosConCapital.push({ k, usoId: uso.id, anio, mes: uso.mes, monto }); }
        else { abonado.set(deudas[k], (abonado.get(deudas[k]) || 0) + monto); abonos.push({ k, usoId: uso.id, anio, mes: uso.mes, monto }); }
      } else if (uso.tipo === "invierte") inversiones.push({ uso, anio, monto });
      else if (uso.tipo === "aporta" && uso.activoId != null) aportes.push({ uso, anio, monto });
    });
  });
  // Una deuda que al final quedó pagada no lleva abono pendiente.
  deudaPagada.forEach((_m, d) => abonado.delete(d));

  // 4) Los activos con los que empieza el año.
  const notaActivo = {};
  const subido = {};
  aportes.forEach(({ uso, anio, monto }) => {
    if (idos.has(uso.activoId)) return; // se le invirtió y después se vendió: ya no está
    subido[uso.activoId] = (subido[uso.activoId] || 0) + monto;
    notaActivo[uso.activoId] = { tipo: "aporta", anio, mes: uso.mes, monto: (notaActivo[uso.activoId] ? notaActivo[uso.activoId].monto : 0) + monto };
  });
  const titular = (((user.owners) || [])[0] || {}).id || "own_1";
  const inv = (userEscrito.inv || []).filter((a) => a && !idos.has(a.id)).map((a) => {
    const v = venta.get(a.id), mas = subido[a.id] || 0;
    if (!v && !mas) return a;
    const k = fx(a.moneda) || 1;
    // Efectivo del que se usó una parte: queda lo que no se usó (misma proporción, sin importar la moneda).
    const va = v && num(v.valorHoy) > 0 ? num(a.va) * Math.max(0, 1 - num(v.precio) / num(v.valorHoy)) : num(a.va);
    if (v && !notaActivo[a.id]) notaActivo[a.id] = { tipo: "usa", anio: v.anio, mes: v.mes, monto: num(v.precio), ...(v.sinMes ? { sinMes: true } : {}) };
    // Lo que se le invierte sube su valor y también su costo: al venderlo no es ganancia (revisión independiente del PR 280:
    // el impuesto estimado por vender contaba lo invertido como ganancia).
    return { ...a, va: va + mas / k, ...(mas && num(a.vc) > 0 ? { vc: num(a.vc) + mas / k } : {}), ...(mas && num(a.costoFiscal) > 0 ? { costoFiscal: num(a.costoFiscal) + mas / k } : {}) };
  });
  inversiones.forEach(({ uso, anio, monto }) => {
    const id = idDeInversionNueva(uso.id);
    inv.push({ id, n: uso.nombre || "Inversión nueva", tp: "Inversión", va: monto, vc: monto, owner: uso.owner || titular, _delCapital: { usoId: uso.id, anio, mes: uso.mes } });
    notaActivo[id] = { tipo: "invierte", anio, mes: uso.mes, monto };
  });

  // 5) La renta de lo invertido: los mismos ingresos que arma la lectura del año (12 meses desde el año siguiente). La de
  //    una inversión nueva queda conectada a su activo nuevo; la de un activo que después se vendió ya no cuenta.
  const leido = paraLeerElAnio(user, Y);
  const rentas = ((leido && leido.ingresos) || []).filter((i) => i && i._delCapital && i._delCapital.anio < Y)
    .map((i) => (i._delCapital.tipo === "invierte" ? { ...i, activoId: idDeInversionNueva(i._delCapital.usoId) } : i))
    .map(({ _seVende, _delAnio, ...i }) => i) // eslint-disable-line no-unused-vars
    .filter((i) => !(i.activoId != null && idos.has(i.activoId)));

  // 6) Para decirlo en pantalla, en orden de fecha.
  const lista = [
    ...ventas.map((v) => ({
      tipo: v.tipo === "vence" ? "vence" : v.liquidez ? "usa" : "vende", activoId: v.activoId, nombre: v.nombre, anio: v.anio, mes: v.mes, ...(v.sinMes ? { sinMes: true } : {}),
      ...(v.apagaLoConectado ? {} : { parte: true, monto: num(v.precio) }),
      deudas: (v.deudas || []).filter((d) => d.pagada && !d.yaMarcada).map((d) => d.nombre),
      // La deuda del activo que la venta no alcanza a pagar sigue con su cuota (y ya no está conectada a nada que exista).
      deudasSiguen: (v.deudas || []).filter((d) => !d.pagada && !d.pagadaAntes && !d.yaMarcada && !deudaPagada.has(deudas[d.k])).map((d) => d.nombre),
    })),
    ...pagosConCapital.map((p) => ({ tipo: "paga", usoId: p.usoId, nombre: nombreDeuda(p.k), anio: p.anio, mes: p.mes, monto: p.monto })),
    ...abonos.map((p) => ({ tipo: "abona", usoId: p.usoId, nombre: nombreDeuda(p.k), anio: p.anio, mes: p.mes, monto: p.monto })),
    ...inversiones.map(({ uso, anio, monto }) => ({ tipo: "invierte", usoId: uso.id, nombre: uso.nombre || "Inversión nueva", anio, mes: uso.mes, monto, renta: num(uso.renta), rentaDesde: mesRenta(uso) })),
    ...aportes.map(({ uso, anio, monto }) => ({ tipo: "aporta", usoId: uso.id, nombre: uso.nombre || "Inversión", anio, mes: uso.mes, monto, renta: num(uso.renta), ...(idos.has(uso.activoId) ? { yaNoEsta: true } : {}) })),
  ].map((e, i) => ({ ...e, i })).sort((a, b) => corrido(a.anio, a.mes) - corrido(b.anio, b.mes) || a.i - b.i).map(({ i, ...e }) => e); // eslint-disable-line no-unused-vars

  // 7) El impuesto por vender (ganancia ocasional) de lo vendido el año anterior se paga en el año del plan. Es la misma cuenta
  //    que muestra «Resultado» de ese año; las cuentas del plan no lo incluyen, así que se dice.
  const conGO = ventas.filter((v) => v.anio === Y - 1 && v.tipo === "vende" && !v.liquidez);
  const impuestoPorVender = conGO.length ? { anio: Y - 1, total: conGO.reduce((t, v) => t + (v.impuestoGO != null ? num(v.impuestoGO) : 0), 0), sinCosto: conGO.filter((v) => v.impuestoGO == null).map((v) => v.nombre) } : null;

  return {
    hay: true, ventas, idos, inv, rentas, lista, porUsar: porUsarDe.reduce((t, x) => t + x.monto, 0), porUsarDe, faltaDe, deudaPagada, abonado, notaActivo,
    conservados, impuestoPorVender,
    sinCapital: yaNoCuenta(lista, (e) => {
      const uso = usosGuardados(userEscrito, e.anio).find((x) => x.id === e.usoId), k = uso && uso.ref ? posicion[uso.ref] : null;
      return k != null && !!deudas[k] && deudaPagada.has(deudas[k]);
    }),
    // Un ingreso o un gasto de un activo que ya no está deja de contar (lo mismo que hace la venta en su propio año).
    seFue: (r) => (r && r.activoId != null && idos.has(r.activoId) ? motivoDeVenta(venta.get(r.activoId)) : null),
  };
}
