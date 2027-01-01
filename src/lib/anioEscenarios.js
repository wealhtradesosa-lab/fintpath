// ═══════════════════════════════════════════════════════════════════════════
// anioEscenarios.js — El año base de los escenarios de «Próximos 10 años».
//
// 31-dic-2026. En un escenario, «año 1» es el año en que se armó. Hasta hoy se leía siempre como el año en curso, así que al
// cambiar el calendario todo lo guardado por año se corría un año: la venta puesta en 2027 aparecía en 2028, la inversión
// nueva de 2027 en 2028… Lo que viene de Patrimonio, Ingresos o Deudas con su año calendario no se corría, y el escenario
// quedaba descuadrado.
//
// Ahora lo guardado (u.futuro10) lleva anotado su año base (anioBase) y, mientras la persona no lo pase al año nuevo, los
// escenarios se siguen leyendo desde ese año (lib/futuro10.js → fijarAnioBaseF10): nada se mueve solo.
// Este archivo no importa nada, para que el menú (App.jsx) lo pueda usar sin cargar el cálculo de los escenarios.
// ═══════════════════════════════════════════════════════════════════════════

// ── El año base con el que se están leyendo los escenarios ──
// Lo fija la pantalla de los escenarios al pintarse (MiFuturo10) y lo suelta al salir; lib/futuro10.js lo usa para todo lo que
// convierte «año 1, 2, 3…» en años calendario. Fuera de esa sección siempre es null: hoy es hoy. Por si algo lo deja puesto
// (un error a medio pintar), App.jsx lo suelta cada vez que pinta otra página.
let _anioBase = null; // el año tal como está guardado; si cuenta o no se decide al leerlo
/**
 * El año base fijado, solo si es de un año anterior al de hoy (si no, null: los escenarios se leen con el año en curso).
 * Se compara con el calendario cada vez que se lee: con la pestaña abierta a medianoche del 31 de diciembre, lo que era
 * «del año en curso» pasa a ser «de un año anterior» sin esperar a que nadie lo vuelva a fijar.
 */
export const anioBaseF10 = () => (_anioBase != null && _anioBase < new Date().getFullYear() ? _anioBase : null);
/** Fija el año base con el que se leen los escenarios (null = el año en curso). Devuelve el que cuenta desde ya (ver anioBaseF10). */
export function fijarAnioBaseF10(y) {
  const v = y == null || y === "" ? NaN : Math.round(Number(y));
  _anioBase = Number.isFinite(v) && v >= 2000 ? v : null;
  return anioBaseF10();
}
/** Corre `fn` leyendo los escenarios desde el año base `y` y al terminar deja el que había: para quien calcula un escenario fuera de su pantalla. */
export function conAnioBaseF10(y, fn) { const antes = _anioBase; fijarAnioBaseF10(y); try { return fn(); } finally { _anioBase = antes; } }

/** Todo lo guardado antes de que se anotara el año base es de 2026: la anotación sale el 31 de diciembre de 2026. */
export const ANIO_SIN_ANOTAR = 2026;

const conAlgo = (v) => (Array.isArray(v) ? v.length > 0 : !!v && typeof v === "object" && Object.keys(v).length > 0);
// Lo que en un escenario va por año. Con que haya algo de esto, el escenario ya está amarrado a su año base.
const POR_ANIO = ["reinversiones", "decisiones", "mesReparto", "ciclos", "rentasAnio", "retirosActivos", "abonosDeuda", "pagarDeudas", "usarReserva", "reservaAnual",
  "reservaHasta", "mesAReserva", "sobraPctAnios", "ingresosTerminan", "gastosTerminan", "gastoCambia", "impuestoVentasAnio", "impuestosVentaAnio", "impuestosAnio", "impuestoManual",
  "aniosListos", "aportesApagados"];
/**
 * ¿Un escenario (su configuración) tiene algo puesto por año? Uno recién abierto, sin tocar, no. Lo eliminado también cuenta:
 * estuvo puesto en un año y «Deshacer» lo puede traer de vuelta.
 */
export function tieneAlgoPorAnio(cfg) {
  if (!cfg || typeof cfg !== "object") return false;
  if (Array.isArray(cfg.nuevas) && cfg.nuevas.some((x) => !!x)) return true;
  const f = cfg.futuros || {};
  if (conAlgo(f.ingresos) || conAlgo(f.activos) || conAlgo(f.gastos)) return true;
  if (Number(cfg.sobraDesde) > 1) return true;
  return POR_ANIO.some((k) => conAlgo(cfg[k]));
}

/** ¿Hay escenarios guardados, o un borrador con algo puesto por año? */
export const hayEscenarios = (guardado) => { const g = guardado || {}; return (Array.isArray(g.escenarios) && g.escenarios.length > 0) || tieneAlgoPorAnio(g.borrador); };

/**
 * El año base de lo guardado en «Próximos 10 años» (u.futuro10).
 *  · Si lo lleva anotado, es ese, siempre: una vez anotado no cambia solo, aunque se borre todo (lo borrado puede volver con
 *    «Deshacer», y volvería corrido de año). Pasarlo al año nuevo es una decisión de la persona.
 *  · Si es de antes de que se anotara y tiene algo puesto por año, 2026.
 *  · Si no hay nada, null: lo que se arme empieza en el año en curso.
 */
export function anioBaseDe(guardado) {
  const v = Math.round(Number((guardado || {}).anioBase));
  if (Number.isFinite(v) && v >= 2000) return v;
  return hayEscenarios(guardado) ? ANIO_SIN_ANOTAR : null;
}

/**
 * Lo que se va a guardar, con su año base anotado: el que ya traía lo guardado, o el año en curso si se empieza de cero.
 * @param nuevo   lo que se va a guardar en u.futuro10
 * @param previo  lo que había guardado hasta ahora
 */
export function conAnioBase(nuevo, previo, hoy = new Date().getFullYear()) {
  if (!nuevo || typeof nuevo !== "object") return nuevo;
  return { ...nuevo, anioBase: anioBaseDe(previo) ?? hoy };
}

/** El año con el que se rotulan los escenarios en el menú y en los títulos: su año base si es de un año anterior; si no, el año en curso. */
export function anioDeEscenarios(guardado, hoy = new Date().getFullYear()) {
  const b = anioBaseDe(guardado);
  return b != null && b < hoy ? b : hoy;
}

// ── 1-ene-2027: cada escenario corre en sus propios 10 años ──
// Santiago: «yo puedo hacer proyecciones desde el 2026 por 10 años o desde el 2027 por 10 años, por tanto cada una corre en 10
// años distintos»; «el año pasado proyecté 10 años futuros, pues ya me faltan 9… ¿cómo hoy puedo proyectar 10 años futuros
// desde hoy?». El año base deja de ser uno por cuenta: cada escenario guardado lleva el suyo (esc.anioBase) y lo que se está
// armando en la tabla lleva el suyo (futuro10.borradorAnio). Lo guardado antes de esto no los trae: sigue valiendo el año base
// de la cuenta (anioBaseDe), así que nada de lo que ya existe cambia de año.
const anioValido = (v) => { if (v == null || v === "") return null; const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 2000 ? n : null; };

/** El año base de un escenario guardado: el suyo si lo lleva anotado; si no, el de la cuenta (anioBaseDe). */
export function anioBaseDeEscenario(guardado, esc) { return anioValido(esc && esc.anioBase) ?? anioBaseDe(guardado); }

/**
 * El año base de lo que está en la tabla (el borrador), o null si empieza en el año en curso.
 *  · Si es un escenario guardado que se está editando, el de ese escenario: editarlo no lo cambia de años.
 *  · Si todavía no tiene nada puesto por año, null: lo que se arme desde ahí empieza este año.
 *  · Si ya tiene algo puesto por año, el año que se le anotó al empezarlo; si es de antes de que se anotara, el de la cuenta.
 */
export function anioBaseDelBorrador(guardado) {
  const g = guardado || {};
  const e = g.borradorDe ? (Array.isArray(g.escenarios) ? g.escenarios : []).find((x) => x && x.id === g.borradorDe) : null;
  if (e) return anioBaseDeEscenario(g, e);
  if (!tieneAlgoPorAnio(g.borrador)) return null;
  return anioValido(g.borradorAnio) ?? anioBaseDe(g);
}

/** Los años base de los escenarios guardados, sin repetir y del más nuevo al más viejo (los que no lo traen cuentan con el de la cuenta; sin ninguno, el año en curso). */
export function aniosBaseGuardados(guardado, hoy = new Date().getFullYear()) {
  const g = guardado || {}, lista = Array.isArray(g.escenarios) ? g.escenarios : [];
  return [...new Set(lista.map((e) => Math.min(anioBaseDeEscenario(g, e) ?? hoy, hoy)))].sort((a, b) => b - a); // un año base adelantado se lee como el año en curso, igual que el motor
}

/**
 * Los años de una proyección a 10 años vistos desde el año en curso: de cuándo a cuándo va, cuántos ya pasaron y cuántos le
 * quedan. 1-ene-2027 (Santiago: «el año pasado proyecté 10 años futuros, pues ya me faltan 9»). Es solo para decirlo en
 * pantalla: no mueve ni recalcula nada.
 * @param base  el año en que empieza la proyección (su año base)
 * @param hoy   el año en curso
 * @param n     cuántos años cubre (10)
 * @returns {{desde:number, hasta:number, pasaron:number, quedan:number, quedaDesde:number|null}|null} null si no hay año base
 */
export function aniosDeProyeccion(base, hoy = new Date().getFullYear(), n = 10) {
  const b = base == null || base === "" ? NaN : Math.round(Number(base)), h = Math.round(Number(hoy));
  if (!Number.isFinite(b) || b < 2000 || !Number.isFinite(h)) return null;
  const pasaron = Math.max(0, Math.min(n, h - b)), quedan = n - pasaron;
  return { desde: b, hasta: b + n - 1, pasaron, quedan, quedaDesde: quedan > 0 ? b + pasaron : null };
}

/**
 * La frase que lo dice arriba de los escenarios, en español y en inglés. null mientras la proyección empiece en el año en
 * curso (no hay nada que aclarar). Con `uno`, habla de un solo escenario (el que está abierto).
 */
export function textoAniosDeProyeccion(base, hoy = new Date().getFullYear(), n = 10, { uno = false } = {}) {
  const a = aniosDeProyeccion(base, hoy, n);
  if (!a || a.pasaron <= 0) return null;
  const quienEs = uno ? "Este escenario se armó" : "Estos escenarios se armaron";
  const quienEn = uno ? "This scenario was built" : "These scenarios were built", suEn = uno ? "its" : "their";
  if (a.quedan <= 0) return {
    es: `${quienEs} en ${a.desde}: su proyección iba de ${a.desde} a ${a.hasta}. Ese período ya terminó.`,
    en: `${quienEn} in ${a.desde}: ${suEn} projection ran from ${a.desde} to ${a.hasta}. That period is over.`,
  };
  const pasoEs = a.pasaron === 1 ? "Ya pasó 1 año" : `Ya pasaron ${a.pasaron} años`;
  const pasoEn = a.pasaron === 1 ? "1 year has passed" : `${a.pasaron} years have passed`;
  const quedaEs = a.quedan === 1 ? `queda 1 (${a.hasta})` : `quedan ${a.quedan} (${a.quedaDesde}–${a.hasta})`;
  const quedaEn = a.quedan === 1 ? `1 is left (${a.hasta})` : `${a.quedan} are left (${a.quedaDesde}–${a.hasta})`;
  return {
    es: `${quienEs} en ${a.desde}: su proyección va de ${a.desde} a ${a.hasta}. ${pasoEs} y ${quedaEs}. Lo que pusiste en cada año sigue en su año.`,
    en: `${quienEn} in ${a.desde}: ${suEn} projection runs from ${a.desde} to ${a.hasta}. ${pasoEn} and ${quedaEn}. Everything you set stays in its year.`,
  };
}

/**
 * Los rótulos de «Próximos 10 años» en el menú y en el título de sus pantallas. Los dos usan esto, para que digan lo mismo.
 *  · «Ajusta»: los años de lo que está en la tabla.
 *  · «Proyección»: los años de los escenarios guardados si todos van en el mismo período. Si hay de varios períodos,
 *    «Proyecciones» a secas (adentro cada grupo dice los suyos). Sin ninguno guardado, los de la tabla.
 * @param anio1Tabla  el año 1 de lo que está en la tabla, si quien llama ya lo sabe (la pantalla); si no, se lee de lo guardado
 */
export function rotulosF10(guardado, hoy = new Date().getFullYear(), anio1Tabla = null) {
  const t = Math.min(anioValido(anio1Tabla) ?? anioBaseDelBorrador(guardado) ?? hoy, hoy);
  const ps = aniosBaseGuardados(guardado, hoy);
  const r = (a) => `${a}–${a + 9}`;
  const proyeccion = ps.length > 1 ? { es: "Proyecciones", en: "Projections" } : { es: `Proyección ${r(ps.length ? ps[0] : t)}`, en: `Projection ${r(ps.length ? ps[0] : t)}` };
  return { proyeccion, ajusta: { es: `Ajusta ${r(t)}`, en: `Adjust ${r(t)}` }, periodos: ps, anioTabla: t };
}

/** Junta los planes por su año 1 (anioBase), del período más nuevo al más viejo: [[año1, planes], …]. Los que no lo traen van con `porDefecto`. */
export function agruparPorAnioBase(planes = [], porDefecto = new Date().getFullYear()) {
  const m = new Map();
  (planes || []).forEach((p) => { const a = anioValido(p && p.anioBase) ?? porDefecto; if (!m.has(a)) m.set(a, []); m.get(a).push(p); });
  return [...m.entries()].sort((x, y) => y[0] - x[0]);
}
