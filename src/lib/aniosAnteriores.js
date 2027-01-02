// ═══════════════════════════════════════════════════════════════════════════
// aniosAnteriores.js — Un año que ya pasó queda guardado como cerró, y no se mueve más.
//
// 1-ene-2027 (Santiago: «¿dónde queda entonces el año 2026 como histórico, como años pasados?»; antes había propuesto
// «una sección de años anteriores registrados»).
//
// El problema: los datos de Mi dinero no llevan año. El 1 de enero la app empieza a leer el año nuevo con esos mismos
// datos, y cada cosa que la persona cambia para el año nuevo cambia también cómo se ve el año que pasó. No había ningún
// sitio donde el año anterior quedara quieto.
//
// La solución es una copia («foto») por año, guardada una sola vez cuando la persona lo decide:
//   · `datos`: lo que lee «Resultado» de ese año (ingresos, gastos, deudas, activos, titulares, decisiones con el capital)
//     y lo que se necesita para su impuesto. Es una copia suelta: lo que se cambie después en Mi dinero no la toca.
//   · `impuesto`: el impuesto de ese año YA CALCULADO, como se calculaba al cierre (lib/impuestoReferente.js,
//     `impuestoDelAnioCerrado`). No se vuelve a calcular después: las reglas, la declaración de referencia y los ingresos
//     que cuentan cambian con el año.
// La pantalla del año cerrado (FlujoAnual, con `añoFijo`) se pinta con la foto. Antes de guardar se pinta con la MISMA
// foto, armada al vuelo: lo que la persona revisa es exactamente lo que queda guardado.
//
// De dónde sale la foto (la persona ve de cuál y puede cambiar):
//   1. De una copia automática del navegador. La app guarda sola hasta 7 copias de los datos en este navegador (clave
//      `fp3_backups` de localStorage, en App.jsx): una cuando carga o cambia algo y han pasado más de 24 horas desde la
//      anterior. Cada copia son los datos como estaban A ESA HORA; lo que se cambió después ese día no está en ella.
//        · `cierre`: la última copia tomada en el año que pasó. No trae ningún cambio del año nuevo, pero le falta lo que
//          se haya cambiado ese año después de su hora.
//        · `inicio`: la primera copia tomada en el año nuevo. Trae todo lo del año que pasó, y también lo que ya se
//          hubiera cambiado para el año nuevo antes de su hora.
//      Ninguna es «el cierre» con certeza: por eso la pantalla dice el día y la hora de cada una y deja escoger.
//      Esas copias se van reemplazando, así que App.jsx las aparta en cuanto las ve (`fp3_cierre_AAAA`, por cuenta).
//   2. De lo que esté escrito hoy en Mi dinero, leyendo solo lo de ese año.
// Todo esto vive en el navegador de la persona; nada sale de ahí hasta que ella toca «Guardar».
//
// 2-ene-2027 (revisión independiente del PR 279): la foto lleva su año y solo se usa para ese año; lleva la tasa del dólar
// con que se leyó (una guardada no se convierte nunca con la tasa de hoy); lo apartado es por cuenta.
// ═══════════════════════════════════════════════════════════════════════════

import { sinMarcasDeLectura } from "./lecturaDelAnio.js";
import { impuestoDelAnioCerrado, saldoImpuestoDelMes } from "./impuestoReferente.js";
import { trmUsable, usdPendienteDeTasa } from "./trm.js";

const num = (v) => Number(v) || 0;
const anioValido = (v) => { const a = Math.round(num(v)); return a > 2000 && a < 2200 ? a : 0; };
const fechaLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Lo que se copia de los datos de la persona: lo que lee «Resultado» de un año y lo que entra al cálculo de su impuesto.
 * Lista cerrada a propósito: los planes, los escenarios y lo demás no son «el año que pasó» y harían pesada la cuenta.
 */
export const CLAVES_DEL_ANIO = ["owners", "inv", "ingresos", "gas", "deu", "trm", "inflacionPct", "componenteInflacionarioPct", "usosCapital", "estimadoRenta", "calculosGO", "jurisdiction", "taxConfig"];

/** El impuesto del año, ya calculado: lo que «Resultado» necesita para pintar el año sin volver a calcular nada. */
function impuestoCalculado(u, año) {
  let t; try { t = impuestoDelAnioCerrado(u, año); } catch { t = null; }
  const detalle = (t && t.detalle) || [];
  return {
    // Las retenciones del año (salen cada mes, en proporción al ingreso del mes) y el saldo de la declaración en el mes en
    // que le toca a cada titular: los mismos dos números que usa «Resultado» del año en curso.
    retencionAnual: detalle.reduce((s, d) => s + num(d.reteN), 0),
    saldoPorMes: Array.from({ length: 12 }, (_, i) => num(saldoImpuestoDelMes(detalle, u.owners, i + 1))),
    porTitular: detalle.map((d) => ({ name: d.name, type: d.type, impBruto: d.impBruto != null ? num(d.impBruto) : num(d.impuesto), reteN: num(d.reteN), ...(d.fuente ? { fuente: d.fuente } : {}) })),
  };
}

/**
 * La foto de un año: sus datos y su impuesto.
 * @param userCrudo  los datos de donde sale (los de hoy, o los de una copia automática)
 * @param año        el año que se guarda
 * @param hoy        cuándo se arma (queda en `guardadoEl`)
 * @param trm        la tasa del dólar con que se lee ese año (la de la copia, si la trae; si no, la de hoy). Queda en la
 *                   foto: el año guardado se convierte siempre con esa, nunca con la del día en que se mira
 * @param copiaDel   día y hora de la copia automática de donde salió; sin ella, salió de lo escrito ese día en Mi dinero
 */
export function fotoDelAnio(userCrudo, año, { hoy = new Date(), trm = null, copiaDel = null } = {}) {
  const a = anioValido(año);
  if (!a || !userCrudo || typeof userCrudo !== "object") return null;
  const u = sinMarcasDeLectura(userCrudo);
  const datos = {};
  CLAVES_DEL_ANIO.forEach((k) => { if (u[k] !== undefined) datos[k] = u[k]; });
  return {
    año: a,
    guardadoEl: fechaLocal(hoy),
    ...(copiaDel ? { copiaDel: String(copiaDel) } : {}),
    ...(trmUsable(trm) != null ? { trm: trmUsable(trm) } : {}),
    // Copia suelta (y sin `undefined`, igual que quedará al guardarse): nada de lo que se cambie después la toca.
    datos: JSON.parse(JSON.stringify(datos)),
    impuesto: impuestoCalculado(u, a),
  };
}

/** La foto tal como se guarda: la misma que se estaba viendo, con la fecha del día en que la persona la guarda. */
export const alGuardarFoto = (foto, hoy = new Date()) => (foto ? { ...foto, guardadoEl: fechaLocal(hoy) } : foto);

/** La tasa del dólar de la foto, o 0 si no trae una de verdad. */
export const tasaDeFoto = (foto) => trmUsable(foto && foto.trm) || 0;

/**
 * ¿La foto tiene montos en dólares y no trae con qué pasarlos a pesos? Así no se guarda: quedaría convertida con una tasa
 * provisional, o con la del día en que se mire. Se puede guardar cuando cargue la tasa.
 */
export const fotoSinTasa = (foto) => !!foto && !tasaDeFoto(foto) && fotoTieneDolares(foto);

/** ¿La foto tiene algún monto en dólares? (para decir con qué tasa quedó pasado a pesos) */
export const fotoTieneDolares = (foto) => !!foto && usdPendienteDeTasa({ ...(foto.datos || {}), trm: null });

// Lo de adentro también tiene que tener su forma: una copia con los datos dañados (un archivo importado, algo escrito a
// mano) tumbaba la pantalla entera al pintarla. Lo que no es una copia sana no cuenta: ni en el menú ni en la pantalla.
const listaDeRenglones = (v) => v == null || (Array.isArray(v) && v.every((x) => x && typeof x === "object"));
const objetoONada = (v) => v == null || (typeof v === "object" && !Array.isArray(v));
const datosSanos = (d) => !!d && typeof d === "object" && !Array.isArray(d)
  && ["owners", "inv", "ingresos", "deu"].every((k) => listaDeRenglones(d[k]))
  && objetoONada(d.gas) && Object.values(d.gas || {}).every(listaDeRenglones)
  && objetoONada(d.usosCapital) && Object.values(d.usosCapital || {}).every(listaDeRenglones);

/** ¿Es una foto que se puede pintar? (lo guardado puede venir de una versión anterior o de un archivo importado) */
export const esFoto = (f) => !!f && typeof f === "object" && !!anioValido(f.año) && datosSanos(f.datos)
  && !!f.impuesto && Array.isArray(f.impuesto.saldoPorMes) && f.impuesto.saldoPorMes.length === 12;

/** ¿Es la foto de ESE año? Una foto solo se pinta y se guarda como el año que lleva escrito. */
export const esFotoDe = (f, año) => esFoto(f) && !!anioValido(año) && f.año === anioValido(año);

/** La foto guardada de un año, o null. */
export function fotoGuardada(user, año) {
  const f = user && user.aniosAnteriores && user.aniosAnteriores[String(anioValido(año))];
  return esFotoDe(f, año) ? f : null;
}

/** Los años guardados, del más reciente al más viejo. */
export const aniosGuardados = (user) => Object.keys((user && user.aniosAnteriores) || {}).map(anioValido)
  .filter((a) => a && fotoGuardada(user, a)).sort((x, y) => y - x);

/**
 * Los años que van en el menú «Años anteriores», del más reciente al más viejo: los guardados y, si `ofrecerAnterior`, el
 * año que acaba de pasar aunque todavía no esté guardado (se puede ver y guardar). Solo años anteriores al año en curso.
 */
export function aniosDelMenu(user, añoHoy, { ofrecerAnterior = true } = {}) {
  const hoy = anioValido(añoHoy);
  const lista = new Set(aniosGuardados(user).filter((a) => !hoy || a < hoy));
  if (ofrecerAnterior && hoy) lista.add(hoy - 1);
  return [...lista].sort((x, y) => y - x);
}

/** Lo que queda en `aniosAnteriores` al guardar una foto (las de los otros años no se tocan). */
export function conFoto(aniosAnteriores, foto) {
  if (!esFoto(foto)) return aniosAnteriores || {};
  return { ...(aniosAnteriores || {}), [String(foto.año)]: foto };
}

/** Lo que queda en `aniosAnteriores` al quitar la foto de un año. */
export function sinFoto(aniosAnteriores, año) {
  const { [String(anioValido(año))]: _fuera, ...resto } = aniosAnteriores || {};
  return resto;
}

// ─── La copia automática del navegador ──────────────────────────────────────

const correoDe = (x) => String((x && x.p && x.p.email) || "").trim().toLowerCase();
const esDemo = (x) => !!(x && x.p && x.p.demo);
// Los ids de activos, ingresos y deudas nacen al azar o con la hora: dos cuentas distintas no comparten ninguno.
const idsDe = (x) => new Set([...((x && x.inv) || []), ...((x && x.ingresos) || []), ...((x && (x.deu || x.deudas)) || [])]
  .map((r) => (r && r.id != null ? String(r.id) : "")).filter(Boolean));
function compartenRenglones(a, b) {
  const A = idsDe(a), B = idsDe(b);
  if (!A.size || !B.size) return false;
  let comunes = 0; A.forEach((id) => { if (B.has(id)) comunes += 1; });
  return comunes >= Math.min(3, A.size, B.size);
}
/**
 * ¿Esos datos son de la misma cuenta que los de `user`? En un navegador pueden quedar copias de otra cuenta (otra persona
 * que entró ahí, la demostración, un cliente que vio su asesor). Con correo en los dos lados, manda el correo. Si a alguno
 * le falta (datos importados, cuentas viejas), es la misma cuenta si comparten activos, ingresos o deudas con el mismo id.
 * La demostración nunca cuenta.
 */
export function mismaCuenta(datos, user) {
  if (!datos || !user || typeof datos !== "object" || esDemo(datos) || esDemo(user)) return false;
  const a = correoDe(datos), b = correoDe(user);
  return a && b ? a === b : compartenRenglones(datos, user);
}

/**
 * ¿Esos datos son claramente de OTRA cuenta? La demostración frente a una cuenta real, o dos correos distintos. Si no se
 * puede saber (a alguno le falta el correo), no se afirma que sea de otra.
 */
export function deOtraCuenta(datos, user) {
  if (!datos || !user || typeof datos !== "object") return true;
  if (esDemo(datos) !== esDemo(user)) return true;
  const a = correoDe(datos), b = correoDe(user);
  return !!a && !!b && a !== b;
}

/**
 * La copia automática que «Restaurar último backup» debe usar: la más reciente que no es de otra cuenta (`{ fecha, datos }`),
 * o null. Antes se restauraba la última del navegador, fuera de quien fuera: bastaba haber abierto la demostración para que
 * «restaurar» pusiera los datos de la demostración.
 */
export function copiaParaRestaurar(copias, user) {
  if (!Array.isArray(copias)) return null;
  const validas = copias.map((c) => ({ c, t: new Date(c && c.date) }))
    .filter(({ c, t }) => c && typeof c.data === "string" && !Number.isNaN(t.getTime())).sort((x, y) => y.t - x.t);
  for (const { c } of validas) {
    let datos = null; try { datos = JSON.parse(c.data); } catch { datos = null; }
    if (datos && typeof datos === "object" && !deOtraCuenta(datos, user)) return { fecha: String(c.date), datos };
  }
  return null;
}

/**
 * Lo que queda al restaurar una copia automática: Mi dinero de la copia, con los años guardados que hay AHORA. Los años
 * guardados no viajan en las copias ni se traen de ellas: restaurar no borra un año guardado ni revive uno que se quitó.
 */
export function alRestaurar(datosDeLaCopia, userDeAhora) {
  if (!datosDeLaCopia || typeof datosDeLaCopia !== "object") return datosDeLaCopia;
  const { aniosAnteriores: _deLaCopia, ...miDinero } = datosDeLaCopia; // eslint-disable-line no-unused-vars
  const años = userDeAhora && userDeAhora.aniosAnteriores;
  return años && typeof años === "object" && Object.keys(años).length ? { ...miDinero, aniosAnteriores: años } : miDinero;
}

/**
 * Las copias automáticas de esta misma cuenta que sirven para armar `año`, con su día y hora:
 *   · `cierre`: la más reciente tomada en `año` (hora local del equipo);
 *   · `inicio`: la primera tomada en el año siguiente.
 * Cada una es `{ fecha, datos }` o null. Ver arriba qué trae y qué le falta a cada una.
 * @param copias  lo que hay en `fp3_backups`: [{ date: ISO, data: JSON de los datos }]
 */
export function copiasParaElAnio(copias, año, user) {
  const a = anioValido(año), nada = { cierre: null, inicio: null };
  if (!a || !Array.isArray(copias)) return nada;
  const validas = copias.map((c) => ({ c, t: new Date(c && c.date) }))
    .filter(({ c, t }) => c && typeof c.data === "string" && !Number.isNaN(t.getTime()));
  const primera = (lista) => {
    for (const { c } of lista) {
      let datos = null; try { datos = JSON.parse(c.data); } catch { datos = null; }
      if (datos && typeof datos === "object" && mismaCuenta(datos, user)) return { fecha: String(c.date), datos };
    }
    return null;
  };
  return {
    cierre: primera(validas.filter(({ t }) => t.getFullYear() === a).sort((x, y) => y.t - x.t)),
    inicio: primera(validas.filter(({ t }) => t.getFullYear() === a + 1).sort((x, y) => x.t - y.t)),
  };
}

// ─── Lo apartado en el navegador (`fp3_cierre_AAAA`) ────────────────────────
// Una lista, con una entrada por cuenta: [{ cuenta, cierre, inicio }] (las fotos armadas con cada copia). Antes era una sola
// entrada por navegador: si entraban dos cuentas, la segunda pisaba la copia de la primera.

export const claveApartado = (año) => `fp3_cierre_${anioValido(año)}`;
/**
 * De las claves del navegador, las de lo apartado de años anteriores a `año`: la app solo arma el año que acaba de pasar,
 * así que lo apartado de años más viejos no lo usa nadie y solo ocupa espacio. Quien llama deja margen (no pasa el año que
 * acaba de pasar, sino uno dos años más atrás): si el reloj del equipo estuvo adelantado, no se borra lo que sí se usa.
 */
export const clavesApartadasViejas = (claves, año) => {
  const a = anioValido(año);
  return a ? (claves || []).filter((k) => { const m = /^fp3_cierre_(\d{4})$/.exec(String(k)); return !!m && Number(m[1]) < a; }) : [];
};
const MAX_CUENTAS_APARTADAS = 4;
// La primera versión de este cambio (solo estuvo en la vista previa) apartaba una sola: `{ cuenta, foto }`. Se lee igual.
const entradas = (lista) => (Array.isArray(lista) ? lista.filter((e) => e && typeof e === "object")
  : lista && typeof lista === "object" && lista.foto ? [{ cuenta: lista.cuenta || "", cierre: lista.foto }] : []);
const esDeEstaCuenta = (e, año, user) => {
  const f = [e.cierre, e.inicio].find((x) => esFotoDe(x, año));
  return !!f && mismaCuenta({ p: { email: e.cuenta || "" }, ...f.datos }, user);
};

/** Las fotos apartadas de esta cuenta para `año`: `{ cierre, inicio }` (cada una una foto de ese año, o null). */
export function apartadoDe(lista, año, user) {
  const e = entradas(lista).find((x) => esDeEstaCuenta(x, año, user));
  const foto = (f) => (esFotoDe(f, año) ? f : null);
  return e ? { cierre: foto(e.cierre), inicio: foto(e.inicio) } : { cierre: null, inicio: null };
}

/**
 * La lista que queda al apartar las fotos de esta cuenta (las de las otras cuentas no se tocan). La demostración no aparta
 * nada. Guarda como mucho las de 4 cuentas: la que se aparta ahora queda al final y sale la más vieja.
 */
export function conApartado(lista, año, user, { cierre = null, inicio = null } = {}) {
  const previas = entradas(lista);
  const foto = (f) => (esFotoDe(f, año) ? f : null);
  const c = foto(cierre), i = foto(inicio);
  if (esDemo(user) || (!c && !i)) return previas;
  const otras = previas.filter((x) => !esDeEstaCuenta(x, año, user));
  return [...otras, { cuenta: correoDe(user), ...(c ? { cierre: c } : {}), ...(i ? { inicio: i } : {}) }].slice(-MAX_CUENTAS_APARTADAS);
}

/**
 * Una seña corta de qué cuenta es, para saber cuándo volver a buscar sus copias: el correo; si no tiene, los primeros
 * renglones que tenga. Vacía en la demostración y sin datos.
 */
export function firmaDeCuenta(user) {
  if (!user || esDemo(user)) return "";
  const correo = correoDe(user);
  if (correo) return correo;
  const primero = (l) => { const r = (l || []).find((x) => x && x.id != null); return r ? String(r.id) : ""; };
  return `sin-correo:${primero(user.inv)}|${primero(user.ingresos)}|${primero(user.deu || user.deudas)}`;
}
