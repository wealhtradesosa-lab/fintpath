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
// De dónde sale la foto, en orden:
//   1. De la copia automática del navegador. La app guarda sola hasta 7 copias de los datos (una por día de uso, clave
//      `fp3_backups` de localStorage, en App.jsx). La más reciente del año que pasó es ese año antes de los cambios del
//      año nuevo. Esas copias se van reemplazando, así que App.jsx aparta la foto en cuanto la ve (`fp3_cierre_AAAA`).
//   2. Si no hay copia, de lo que esté escrito hoy en Mi dinero, leyendo solo lo de ese año.
// Todo esto vive en el navegador de la persona; nada sale de ahí hasta que ella toca «Guardar».
// ═══════════════════════════════════════════════════════════════════════════

import { sinMarcasDeLectura } from "./lecturaDelAnio.js";
import { impuestoDelAnioCerrado, saldoImpuestoDelMes } from "./impuestoReferente.js";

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
 * @param trm        la TRM con la que se lee ese año (la de la copia, si la trae)
 * @param copiaDel   fecha de la copia automática de donde salió; sin ella, salió de lo escrito ese día en Mi dinero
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
    ...(num(trm) > 0 ? { trm: num(trm) } : {}),
    // Copia suelta (y sin `undefined`, igual que quedará al guardarse): nada de lo que se cambie después la toca.
    datos: JSON.parse(JSON.stringify(datos)),
    impuesto: impuestoCalculado(u, a),
  };
}

/** La foto tal como se guarda: la misma que se estaba viendo, con la fecha del día en que la persona la guarda. */
export const alGuardarFoto = (foto, hoy = new Date()) => (foto ? { ...foto, guardadoEl: fechaLocal(hoy) } : foto);

/** ¿Es una foto que se puede pintar? (lo guardado puede venir de una versión anterior o de un archivo importado) */
export const esFoto = (f) => !!f && typeof f === "object" && !!anioValido(f.año) && !!f.datos && typeof f.datos === "object"
  && !!f.impuesto && Array.isArray(f.impuesto.saldoPorMes) && f.impuesto.saldoPorMes.length === 12;

/** La foto guardada de un año, o null. */
export function fotoGuardada(user, año) {
  const f = user && user.aniosAnteriores && user.aniosAnteriores[String(anioValido(año))];
  return esFoto(f) && f.año === anioValido(año) ? f : null;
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
 * La copia automática más reciente tomada en `año` (hora local) que sea de esta misma cuenta: `{ fecha, datos }`, o null.
 * @param copias  lo que hay en `fp3_backups`: [{ date: ISO, data: JSON de los datos }]
 */
export function copiaAutomaticaDelAnio(copias, año, user) {
  const a = anioValido(año);
  if (!a || !Array.isArray(copias)) return null;
  const delAño = copias.map((c) => ({ c, t: new Date(c && c.date) }))
    .filter(({ c, t }) => c && typeof c.data === "string" && !Number.isNaN(t.getTime()) && t.getFullYear() === a)
    .sort((x, y) => y.t - x.t);
  for (const { c } of delAño) {
    let datos = null; try { datos = JSON.parse(c.data); } catch { datos = null; }
    if (datos && typeof datos === "object" && mismaCuenta(datos, user)) return { fecha: String(c.date), datos };
  }
  return null;
}

/** Lo que se aparta en el navegador (`fp3_cierre_AAAA`) para que la copia del año no se pierda: la foto y de quién es. */
export const paraApartar = (foto, user) => (esFoto(foto) && !esDemo(user) ? { cuenta: correoDe(user), foto } : null);

/** La foto apartada, si es de este año y de esta cuenta (la misma regla de `mismaCuenta`); si no, null. */
export function fotoApartada(apartado, año, user) {
  const f = apartado && apartado.foto;
  if (!esFoto(f) || f.año !== anioValido(año)) return null;
  return mismaCuenta({ p: { email: apartado.cuenta || "" }, ...f.datos }, user) ? f : null;
}

export const claveApartado = (año) => `fp3_cierre_${anioValido(año)}`;
