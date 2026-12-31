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
// Lo que una fila de «lo que te sobra cada mes» le manda a una inversión (cfg.mesReparto): un monto fijo al mes que escribe la persona.
const alMes = (fila) => num(fila && fila.mensual);

/** El nombre para comparar: sin mayúsculas, sin tildes y sin espacios de más. «  Fondo  alfa » y «FONDO ALFA» son la misma. */
export const claveNombre = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * ¿Es una inversión nueva a la que se le puede sumar plata o unir con otra? Las eliminadas, las que se llenan cada mes
 * (Reserva disponible) y los negocios de propiedad raíz (lote, planos, construcción) tienen sus propias cuentas: esas no.
 */
export const esSimple = (x) => !!x && !x._apagada && x.preset !== "_fuera" && !x.alMes && !x.pr;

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
 */
export function ponerEnNueva(cfg = {}, k, t, monto, fuente = "venta") {
  const nuevas = [...(cfg.nuevas || [])], x = nuevas[k];
  if (!esSimple(x) || !(monto > 0) || !(t >= 1)) return null;
  const a0 = anioDe(x), reinversiones = [...(cfg.reinversiones || [])];
  if (t < a0) {
    nuevas[k] = { ...x, anio: t, monto };
    return { parche: { nuevas, reinversiones: sumarAporte(reinversiones, idDe(k), a0, num(x.monto), x.fuente || "venta") }, caso: "adelanta", antes: a0 };
  }
  if (t === a0) { nuevas[k] = { ...x, monto: num(x.monto) + monto }; return { parche: { nuevas }, caso: "mismoAnio" }; }
  return { parche: { reinversiones: sumarAporte(reinversiones, idDe(k), t, monto, fuente) }, caso: "aporte" };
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

/**
 * Las inversiones nuevas del escenario que tienen el mismo nombre (sin contar las que ya dijiste que son distintas).
 * @returns [{
 *   nombre,
 *   todas: [k, …]      todas las que se llaman así, de la que empieza primero a la última;  aniosTodas: su año
 *   ks: [k, …]         las que se pueden unir sin cambiar ninguna cuenta (la que queda va de primera); [] si no hay dos;  anios: su año
 *   noSeUnen: [año, …] las que se quedan por fuera de la unión
 *   rindenDistinto     entre las que se unen, alguna rinde distinto a la que queda
 * }]
 */
export function nuevasRepetidas(cfg = {}) {
  const nv = cfg.nuevas || [], grupos = new Map();
  nv.forEach((x, k) => { if (!esSimple(x) || x.distinta) return; const c = claveNombre(x.nombre); if (!c) return; (grupos.get(c) || grupos.set(c, []).get(c)).push(k); });
  const out = [];
  grupos.forEach((g) => {
    if (g.length < 2) return;
    const todas = [...g].sort((a, b) => anioDe(nv[a]) - anioDe(nv[b]) || a - b);
    // Queda la primera que puede recibir a las demás; se le unen las limpias que empiezan después (o el mismo año), en su misma moneda.
    const iA = todas.findIndex((k) => !tieneAlgoPropio(cfg, k, true)), base = iA >= 0 ? nv[todas[iA]] : null;
    const unibles = base ? [todas[iA], ...todas.slice(iA + 1).filter((k) => moneda(nv[k]) === moneda(base) && mismaPlataSiHoy(base, nv[k]) && !tieneAlgoPropio(cfg, k))] : [];
    const ks = unibles.length > 1 ? unibles : [];
    out.push({ nombre: String((base || nv[todas[0]]).nombre || "").trim(), todas, aniosTodas: todas.map((k) => anioDe(nv[k])), ks, anios: ks.map((k) => anioDe(nv[k])),
      noSeUnen: todas.filter((k) => !ks.includes(k)).map((k) => anioDe(nv[k])), rindenDistinto: ks.some((k) => rinde(nv[k]) !== rinde(base)) });
  });
  return out;
}

/**
 * Une las inversiones nuevas `ks` en una sola: queda la que empieza primero. Lo que tenían las demás pasa a ser plata que le
 * inviertes en su año (o más plata de arranque, si empezaban el mismo año), y lo que ya les invertías o les mandabas cada
 * mes pasa a la que queda. No cambia cuánta plata sale de tu capital ni en qué año.
 * @returns {{ parche: { nuevas, reinversiones, mesReparto? }, queda: number, nombre: string } | null}
 */
export function unirNuevas(cfg = {}, ks = []) {
  const validas = [...new Set(ks)].filter((k) => esSimple((cfg.nuevas || [])[k]));
  if (validas.length < 2) return null;
  const orden = validas.sort((a, b) => anioDe(cfg.nuevas[a]) - anioDe(cfg.nuevas[b]) || a - b), kA = orden[0], idA = idDe(kA), aA = anioDe(cfg.nuevas[kA]);
  const nuevas = [...cfg.nuevas];
  let reinversiones = [...(cfg.reinversiones || [])], mesReparto = cfg.mesReparto ? { ...cfg.mesReparto } : null;
  orden.slice(1).forEach((kB) => {
    const b = nuevas[kB], idB = idDe(kB), aB = anioDe(b);
    if (aB === aA) nuevas[kA] = { ...nuevas[kA], monto: num(nuevas[kA].monto) + num(b.monto) };
    else reinversiones = sumarAporte(reinversiones, idA, aB, num(b.monto), b.fuente || "venta");
    // Lo que ya le invertías a la otra pasa a esta (sumando si coincide el año).
    const deB = reinversiones.filter((q) => q && q.activoId === idB);
    reinversiones = reinversiones.filter((q) => !(q && q.activoId === idB));
    deB.forEach((q) => { reinversiones = sumarAporte(reinversiones, idA, anioDe(q), num(q.monto), q.fuente || "venta"); });
    // Lo que le mandabas cada mes, también.
    if (mesReparto) Object.keys(mesReparto).forEach((t) => {
      const filas = Array.isArray(mesReparto[t]) ? mesReparto[t] : null;
      if (!filas || !filas.some((q) => q && q.tipo === "inversion" && q.id === idB)) return;
      const extra = filas.filter((q) => q && q.tipo === "inversion" && q.id === idB).reduce((s, q) => s + alMes(q), 0), resto = filas.filter((q) => !(q && q.tipo === "inversion" && q.id === idB));
      const i = resto.findIndex((q) => q && q.tipo === "inversion" && q.id === idA);
      mesReparto[t] = i >= 0 ? resto.map((q, j) => (j === i ? { ...q, mensual: alMes(q) + extra } : q)) : [...resto, { tipo: "inversion", id: idA, mensual: extra, nombre: "" }];
    });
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
