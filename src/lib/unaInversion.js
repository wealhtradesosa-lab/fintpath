// ═══════════════════════════════════════════════════════════════════════════
// unaInversion.js — En un escenario de Próximos 10 años, una inversión es un solo renglón.
//
// 31-dic-2026 (Santiago, con captura de dos renglones con el mismo nombre, uno nuevo de 2027 y otro de 2028: «me salen ya dos
// inversiones… que deberían ser una misma… el sistema, cuando crea una inversión, debería mostrarla en la opción de inversiones
// ya existentes, porque si no se hacen muchas nuevas con el mismo nombre o siendo la misma»).
//
// Antes, una inversión creada en el escenario solo se ofrecía en «Invertirle más dinero a una que ya tienes» desde el año
// en que arrancaba. Si querías ponerle plata un año antes, tocaba crear otra, y quedaban dos renglones con el mismo nombre.
// Reglas, en funciones puras sobre la configuración del escenario (sin React), probadas en tests/unit/una-inversion.test.js:
//   · ponerEnNueva: ponerle plata a una inversión creada en el escenario en cualquier año. Si es antes de su año de inicio,
//     la inversión pasa a empezar ese año y lo que tenía queda como plata que le inviertes en su año de antes.
//   · mismaInversion: al crear una, si el nombre ya existe en el escenario, es esa.
//   · nuevasRepetidas / unirNuevas: las que ya quedaron repetidas se unen en una sola, sin cambiar las cuentas.
//   · dejarDistintas: si de verdad son dos inversiones aparte que se llaman igual, se dice una vez y no se vuelve a preguntar.
// Todos los montos van en pesos de hoy, como los guarda el escenario (cfg.nuevas[].monto y cfg.reinversiones[].monto).
// ═══════════════════════════════════════════════════════════════════════════

const num = (v) => Number(v) || 0;
const anioDe = (x) => Math.max(1, Math.round(num(x && x.anio)) || 1);
const idDe = (k) => "nueva_" + k;

/** El nombre para comparar: sin mayúsculas, sin tildes y sin espacios de más. «  Fondo  alfa » y «FONDO ALFA» son la misma. */
export const claveNombre = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * ¿Es una inversión nueva a la que se le puede sumar plata o unir con otra? Las eliminadas, las que se llenan cada mes
 * (Reserva disponible) y los negocios de propiedad raíz (lote, planos, construcción) tienen sus propias cuentas: esas no.
 * Tampoco la que quedó sin plata: para el cálculo no existe, y lo que se le sumara se perdería.
 */
export const esSimple = (x) => !!x && !x._apagada && x.preset !== "_fuera" && !x.alMes && !x.pr && num(x.monto) > 0;

// El año en que el cálculo aplica un aporte a una inversión nueva: nunca antes del año 2.
const anioAporte = (q) => Math.min(10, Math.max(2, anioDe(q)));
/**
 * De lo que ya le inviertes a una inversión nueva (cfg.reinversiones), lo que el cálculo de verdad cuenta: el primero de cada
 * año, con plata, y de un año posterior al de inicio. Lo demás está guardado pero no hace nada (la tabla lo avisa en amarillo).
 */
function aportesQueCuentan(reinversiones, id, anioInicio) {
  const vistos = new Set(), out = [];
  (reinversiones || []).forEach((q) => {
    if (!q || q.activoId !== id) return;
    const crudo = anioDe(q); if (vistos.has(crudo)) return; vistos.add(crudo);
    if (num(q.monto) > 0 && anioAporte(q) > anioInicio) out.push({ anio: anioAporte(q), monto: num(q.monto), fuente: q.fuente || "venta" });
  });
  return out;
}

/** Suma un aporte a los que ya hay. El motor solo cuenta un aporte por inversión y por año: si ya hay uno, se le suma. */
export function sumarAporte(reinversiones = [], id, anio, monto, fuente = "venta") {
  if (!(monto > 0)) return reinversiones;
  const i = reinversiones.findIndex((q) => q && q.activoId === id && anioDe(q) === anio);
  if (i >= 0) return reinversiones.map((q, j) => (j === i ? { ...q, monto: num(q.monto) + monto } : q));
  return [...reinversiones, { activoId: id, monto, anio, fuente }];
}

/** Las inversiones creadas en el escenario que empiezan después del año `t`: [{ k, id, nombre, anio }]. */
export function nuevasQueEmpiezanDespues(nuevas = [], t = 1) {
  return (nuevas || []).map((x, k) => (esSimple(x) && anioDe(x) > t ? { k, id: idDe(k), nombre: String(x.nombre || "").trim(), anio: anioDe(x) } : null)).filter(Boolean);
}

/**
 * Ponerle plata, en el año `t`, a la inversión nueva número `k` del escenario.
 * @returns {{ parche: object, caso: "adelanta"|"mismoAnio"|"aporte", antes?: number } | null}
 *   - "adelanta": `t` es antes de su año de inicio. La inversión pasa a empezar en `t` con esta plata, y lo que tenía para
 *     su año de inicio (`antes`) queda como plata que le inviertes ese año. Es la misma inversión, con la misma rentabilidad.
 *   - "mismoAnio": `t` es su año de inicio: arranca con más plata.
 *   - "aporte": `t` es después: le inviertes más ese año.
 *   - null: no se puede (no existe, está eliminada o sin plata, o habría que adelantarla al año en curso).
 */
export function ponerEnNueva(cfg = {}, k, t, monto, fuente = "venta") {
  const nuevas = [...(cfg.nuevas || [])], x = nuevas[k];
  if (!esSimple(x) || !(monto > 0) || !(t >= 1)) return null;
  const a0 = anioDe(x), id = idDe(k), reinversiones = cfg.reinversiones || [];
  if (t < a0) {
    // Al año en curso (año 1) no se adelanta: hoy la plata sale de lo vendido o de tus cuentas, y si no alcanza la inversión
    // no se crea, con lo que también se perdería lo que tenía para después.
    if (t < 2) return null;
    // Lo que ya le invertías en su año de inicio o antes no contaba: se quita para que no empiece a contar ahora.
    const sinLasQueNoContaban = reinversiones.filter((q) => !(q && q.activoId === id && anioAporte(q) <= a0));
    nuevas[k] = { ...x, anio: t, monto };
    return { parche: { nuevas, reinversiones: sumarAporte(sinLasQueNoContaban, id, a0, num(x.monto), x.fuente || "venta") }, caso: "adelanta", antes: a0 };
  }
  if (t === a0) { nuevas[k] = { ...x, monto: num(x.monto) + monto }; return { parche: { nuevas }, caso: "mismoAnio" }; }
  return { parche: { reinversiones: sumarAporte([...reinversiones], id, t, monto, fuente) }, caso: "aporte" };
}

/**
 * ¿La inversión nueva `id` está de verdad en el cálculo, y completa? `nuevasDetalle` es lo que el cálculo armó (r.nuevasDetalle).
 * Una del año en curso que no alcanzó a pagarse entera no cuenta: hoy la plata se reparte en el orden en que están las
 * inversiones, y unirla con otra cambiaría a cuál le llega la plata que hay.
 */
export function estaCompleta(nuevasDetalle = [], nuevas = [], id) {
  const d = (nuevasDetalle || []).find((q) => q && q.id === id);
  if (!d) return false;
  const mk = /^nueva_(\d+)$/.exec(String(id)), x = mk ? (nuevas || [])[Number(mk[1])] : null;
  return !(x && anioDe(x) === 1 && Math.abs(num(d.monto) - num(x.monto)) > 1);
}

/**
 * Al crear una inversión con un nombre, la que ya existe con ese mismo nombre (o null).
 * @param nombre      lo que se escribió
 * @param candidatas  [{ id, nombre, ... }] las inversiones a las que se les puede poner plata
 */
export function mismaInversion(nombre, candidatas = []) {
  const c = claveNombre(nombre);
  if (!c) return null;
  return (candidatas || []).find((x) => x && claveNombre(x.nombre) === c) || null;
}

// ── Las que ya quedaron repetidas ──
// Para que unir no cambie ninguna cuenta, solo se unen las inversiones «limpias»: las que no tienen nada escrito aparte de lo
// común (nombre, tipo, plata, año, de dónde sale, cuánto rinde, cuánto te llega, moneda) y que ninguna otra parte del
// escenario nombra (una venta, un retiro, un cambio en lo que paga, otra inversión que se paga con ella…). Si a una le pasa
// algo propio —se vende en 2031, vence, cambia lo que paga—, al unirlas eso le pasaría también a la plata de la otra.
const COMUNES = new Set(["preset", "nombre", "monto", "anio", "fuente", "rendimientoNomPct", "pctRecibe", "moneda", "distinta"]);
const sinValor = (v) => v == null || v === "" || v === false || v === 0 || (typeof v === "object" && !Object.keys(v).length);
function tieneAlgoPropio(cfg, k, laQueQueda = false) {
  const x = (cfg.nuevas || [])[k] || {}, id = idDe(k);
  if (Object.keys(x).some((c) => !COMUNES.has(c) && !sinValor(x[c]))) return true;
  // No cuenta: lo eliminado; lo que sí se pasa a la otra (lo que ya le inviertes y lo que le mandas cada mes); y, para la que
  // queda, que reciba lo que te sobra cada año (le sigue llegando igual).
  const { aportesApagados, sobraDestinos, ...resto } = cfg; // eslint-disable-line no-unused-vars
  const mirar = {
    ...resto, ...(laQueQueda ? {} : { sobraDestinos }),
    nuevas: (cfg.nuevas || []).map((q, j) => (j === k || !q || q._apagada || q.preset === "_fuera" ? null : q)),
    reinversiones: (cfg.reinversiones || []).map((q) => (q && q.activoId === id ? { ...q, activoId: "" } : q)),
    mesReparto: Object.fromEntries(Object.entries(cfg.mesReparto || {}).map(([t, filas]) => [t, Array.isArray(filas) ? filas.map((q) => (q && q.tipo === "inversion" && q.id === id ? { ...q, id: "" } : q)) : filas])),
  };
  return JSON.stringify(mirar).includes(`"${id}"`);
}
const moneda = (x) => String((x && x.moneda) || "COP").toUpperCase();
const rinde = (x) => (x && x.rendimientoNomPct != null && x.rendimientoNomPct !== "" ? `${x.preset}|${num(x.rendimientoNomPct)}|${num(x.pctRecibe)}` : `${x && x.preset}||${num(x && x.pctRecibe)}`);
// Dos que arrancan hoy (año 1) salen de donde diga cada una (lo vendido, tus cuentas o plata nueva): solo se unen si es de lo mismo.
// De un año siguiente en adelante, toda inversión nueva sale de tu capital disponible de ese año.
const mismaPlataSiHoy = (a, b) => !(anioDe(a) === 1 && anioDe(b) === 1) || String(a.fuente || "venta") === String(b.fuente || "venta");
// «Lo que te sobra cada mes» se reparte en el orden de las filas. Si en un mismo año las dos tienen su fila, al unirlas
// una de las dos cambiaría de puesto en la fila: no se unen.
const filaDe = (q, id) => !!q && q.tipo === "inversion" && q.id === id;
const chocanAlMes = (cfg, idA, idB) => Object.values(cfg.mesReparto || {}).some((filas) => Array.isArray(filas) && filas.some((q) => filaDe(q, idA)) && filas.some((q) => filaDe(q, idB)));

/**
 * Las inversiones nuevas del escenario que tienen el mismo nombre (sin contar las que ya dijiste que son distintas).
 * @param existe  (id) => ¿esa inversión está de verdad en el cálculo? Una del año en curso que no alcanzó a pagarse no existe:
 *                unirle otra sería perder la plata de la otra. Sin este dato se asume que todas existen.
 * @returns [{
 *   nombre,
 *   todas: [k, …]      todas las que se llaman así, de la que empieza primero a la última;  aniosTodas: su año
 *   ks: [k, …]         las que se pueden unir sin cambiar ninguna cuenta (la que queda va de primera); [] si no hay dos;  anios: su año
 *   noSeUnen: [año, …] las que se quedan por fuera de la unión
 *   rindenDistinto     entre las que se unen, alguna rinde distinto a la que queda
 * }]
 */
export function nuevasRepetidas(cfg = {}, { existe = () => true } = {}) {
  const nv = cfg.nuevas || [], grupos = new Map();
  nv.forEach((x, k) => { if (!esSimple(x) || x.distinta || !existe(idDe(k))) return; const c = claveNombre(x.nombre); if (!c) return; (grupos.get(c) || grupos.set(c, []).get(c)).push(k); });
  const out = [];
  grupos.forEach((g) => {
    if (g.length < 2) return;
    const todas = [...g].sort((a, b) => anioDe(nv[a]) - anioDe(nv[b]) || a - b);
    // Queda la primera que puede recibir a las demás; se le unen las limpias que empiezan después (o el mismo año), en su misma moneda.
    const iA = todas.findIndex((k) => !tieneAlgoPropio(cfg, k, true)), base = iA >= 0 ? nv[todas[iA]] : null;
    const unibles = base ? [todas[iA], ...todas.slice(iA + 1).filter((k) => moneda(nv[k]) === moneda(base) && mismaPlataSiHoy(base, nv[k]) && !tieneAlgoPropio(cfg, k) && !chocanAlMes(cfg, idDe(todas[iA]), idDe(k)))] : [];
    const ks = unibles.length > 1 ? unibles : [];
    out.push({ nombre: String((base || nv[todas[0]]).nombre || "").trim(), todas, aniosTodas: todas.map((k) => anioDe(nv[k])), ks, anios: ks.map((k) => anioDe(nv[k])),
      noSeUnen: todas.filter((k) => !ks.includes(k)).map((k) => anioDe(nv[k])), rindenDistinto: ks.some((k) => rinde(nv[k]) !== rinde(base)) });
  });
  return out;
}

/**
 * Une las inversiones nuevas `ks` en una sola: queda la que empieza primero. Lo que tenían las demás pasa a ser plata que le
 * inviertes en su año (o más plata de arranque, si empezaban el mismo año), y lo que ya les invertías o les mandabas cada
 * mes pasa a la que queda, en su mismo puesto. No cambia cuánta plata sale de tu capital ni en qué año.
 * Lo que estaba guardado para la que desaparece pero el cálculo no contaba (un aporte en su mismo año de inicio, o un segundo
 * aporte en el mismo año) se va con ella: si se pasara, empezaría a contar.
 * @returns {{ parche: { nuevas, reinversiones, mesReparto? }, queda: number, nombre: string } | null}
 */
export function unirNuevas(cfg = {}, ks = []) {
  const nv = cfg.nuevas || [];
  const validas = [...new Set(ks)].filter((k) => esSimple(nv[k]));
  if (validas.length < 2) return null;
  const orden = validas.sort((a, b) => anioDe(nv[a]) - anioDe(nv[b]) || a - b), kA = orden[0], idA = idDe(kA), aA = anioDe(nv[kA]);
  if (orden.slice(1).some((kB) => chocanAlMes(cfg, idA, idDe(kB)))) return null;
  const nuevas = [...nv];
  let reinversiones = [...(cfg.reinversiones || [])], mesReparto = cfg.mesReparto ? { ...cfg.mesReparto } : null;
  orden.slice(1).forEach((kB) => {
    const b = nuevas[kB], idB = idDe(kB), aB = anioDe(b);
    // Lo que ya le invertías a la otra y contaba; el resto de lo suyo se va con ella.
    const contaban = aportesQueCuentan(reinversiones, idB, aB);
    reinversiones = reinversiones.filter((q) => !(q && q.activoId === idB));
    // Su plata de arranque: más plata de arranque si empezaban el mismo año; si no, plata que le inviertes en su año.
    if (aB === aA) nuevas[kA] = { ...nuevas[kA], monto: num(nuevas[kA].monto) + num(b.monto) };
    else reinversiones = sumarAporte(reinversiones, idA, aB, num(b.monto), b.fuente || "venta");
    contaban.forEach((c) => { reinversiones = sumarAporte(reinversiones, idA, c.anio, c.monto, c.fuente); });
    // Lo que le mandabas cada mes: la misma fila, en su mismo puesto, ahora para la que queda.
    if (mesReparto) Object.keys(mesReparto).forEach((t) => { if (Array.isArray(mesReparto[t]) && mesReparto[t].some((q) => filaDe(q, idB))) mesReparto[t] = mesReparto[t].map((q) => (filaDe(q, idB) ? { ...q, id: idA } : q)); });
    nuevas[kB] = { preset: "_fuera", _apagada: b };
  });
  return { parche: { nuevas, reinversiones, ...(mesReparto ? { mesReparto } : {}) }, queda: kA, nombre: String(nuevas[kA].nombre || "").trim() };
}

/**
 * «Son inversiones distintas»: las inversiones nuevas `ks` se llaman igual que otra pero son aparte. Quedan marcadas
 * (distinta: true) para no volver a ofrecer unirlas. No cambia ninguna cuenta.
 * @returns {{ nuevas }} el cambio para la configuración
 */
export function dejarDistintas(cfg = {}, ks = []) {
  const cuales = new Set(ks);
  return { nuevas: (cfg.nuevas || []).map((x, k) => (cuales.has(k) && esSimple(x) ? { ...x, distinta: true } : x)) };
}
