// ════════════════════════════════════════════════════════════════════════════
// Plan de un activo (9-dic-2026, Santiago: "al registrar ese activo dejar muy organizado lo que pasa para que el sistema
// ya lo cargue en el resto de secciones"). En Patrimonio se anota lo que le vas a invertir en años futuros (aportesPlan,
// lo lee lib/futuro10.js) y sus gastos (administración, predial…), que se crean en Gastos ligados al activo.
// ════════════════════════════════════════════════════════════════════════════
import { inicioParaGuardar, finParaGuardar } from "../components/FechaFin.jsx";
import { registrarAporte, eliminarAporte } from "./aportesInversion.js";

/**
 * 1-ene-2027: una inversión adicional que venía anotada de antes (`delPlan`) y cuyo año ya es este o uno anterior sigue
 * anotada mientras no tenga mes. Con mes y en el año en curso pasa a ser una inversión de este año (inv.aportes).
 */
export const sigueAnotado = (x = {}, hoy = new Date().getFullYear()) => {
  const a = parseInt(x.anio, 10);
  return !!x.delPlan && a <= hoy && !(a === hoy && parseInt(x.mes, 10) >= 1);
};

/** 9-dic-2026: lo que el formulario guarda del plan del activo. */
export function planParaGuardar(form = {}, activo = {}) {
  const hoy = new Date().getFullYear();
  // 9-dic-2026: lo de años futuros queda anotado (aportesPlan); lo de este año, con su mes, va a inv.aportes (aplicarAportesDelAnio).
  // 1-ene-2027 (Santiago: «si en Mi dinero yo dije [una fecha], usted no tiene por qué moverla o cambiarla»): lo que ya venía
  // anotado y su año llegó o pasó (`delPlan`) sigue anotado tal cual. Solo sale de aquí si la persona le pone mes (se registra
  // como inversión de este año), le cambia el año o lo quita. Antes se borraba al guardar la ficha.
  const aportesPlan = (form.aportesPlan || [])
    .map((x) => ({ anio: parseInt(x.anio, 10) || hoy + 1, monto: Math.abs(parseFloat(x.monto)) || 0, queda: sigueAnotado(x, hoy) }))
    .filter((x) => x.monto > 0 && (x.anio > hoy || x.queda))
    .map(({ anio, monto }) => ({ anio, monto }));
  const inmueble = ["Real Estate", "Bodega", "Lote", "Local Comercial"].includes(form.tipo);
  const cat = inmueble && form.genera === "si" ? "Inmueble arrendado" : "Otro";
  const gastos = (form.gastosActivo || []).filter((g) => (parseFloat(g.monto) || 0) > 0).map((g, k) => ({
    id: g.id || `gpa_${activo.id || "x"}_${Date.now()}_${k}`, cat: g.cat || cat,
    c: String(g.nombre || "").trim() || `Gasto — ${activo.n || "activo"}`, m: Math.abs(parseFloat(g.monto)) || 0,
    activoId: activo.id, desdePatrimonio: true, owner: form.owner || "", t: "f", freq: "mes", frecuencia: "mensual", mesPago: 1,
    ...inicioParaGuardar({ desdeAnio: g.desdeAnio }),
    // Hasta qué año (diciembre); vacío = no termina.
    ...finParaGuardar({ finAnio: g.hastaAnio, finMes: 12 }),
    // Codex (PR 203): si lo apagaste en Gastos, sigue apagado al volver a guardar el activo.
    ...(g.sim === false ? { sim: false } : {}),
  }));
  // 9-dic-2026: ingresos del activo desde la ficha (además de la renta principal), cada uno desde y hasta su año. Marca desdePlan.
  const ingresos = (form.ingresosActivo || []).filter((g) => (parseFloat(g.monto) || 0) > 0).map((g, k) => ({
    id: g.id || `ipa_${activo.id || "x"}_${Date.now()}_${k}`, nombre: String(g.nombre || "").trim() || `Ingreso — ${activo.n || "activo"}`,
    mensual: Math.abs(parseFloat(g.monto)) || 0, activoId: activo.id, desdePlan: true, owner: form.owner || "", moneda: "COP", tipo: "fijo",
    categoria: inmueble ? "Arriendo" : "Rentas de capital", fiscalCode: inmueble ? "NOL_ARRIENDO_INMUEBLE" : "CAP_RENDIMIENTO_GENERICO",
    frecuencia: "mensual", mesPago: 1, desdeMes: 1, hastaMes: 12, sim: g.sim === false ? false : true,
    ...inicioParaGuardar({ desdeAnio: g.desdeAnio }), ...finParaGuardar({ finAnio: g.hastaAnio, finMes: 12 }),
  }));
  return { aportesPlan: aportesPlan.length ? aportesPlan : undefined, gastos, ingresos };
}

/** 9-dic-2026: reemplaza en Gastos los gastos que nacieron en Patrimonio para ese activo. Devuelve el objeto de gastos nuevo. */
export function sincronizarGastosActivo(gas = {}, activoId, gastos = []) {
  const out = {};
  Object.entries(gas || {}).forEach(([cat, items]) => { const l = (items || []).filter((g) => !(g && g.desdePatrimonio && g.activoId === activoId)); if (l.length) out[cat] = l; });
  gastos.forEach(({ cat, ...g }) => { (out[cat] = out[cat] || []).push(g); });
  return out;
}


/** Conecta (activoId) o desconecta (null) un ingreso, gasto o deuda. Devuelve [clave de datos, valor nuevo]. */
export function conectar(user = {}, deudas = [], tipo, ref = {}, activoId) {
  if (tipo === "ingreso") return ["ingresos", (user.ingresos || []).map((x, j) => (j === ref.k ? { ...x, activoId: activoId || undefined, sinActivo: activoId ? undefined : true } : x))];
  if (tipo === "gasto") { const g = user.gas || user.gastos || {}; return ["gas", { ...g, [ref.cat]: (g[ref.cat] || []).map((x, j) => (j === ref.idx ? { ...x, activoId: activoId || undefined, sinActivo: activoId ? undefined : true } : x)) }]; }
  if (tipo === "deuda") return ["deu", (deudas || []).map((x, j) => (j === ref.k ? { ...x, la: activoId || "", link: undefined, sinActivo: activoId ? false : true } : x))];
  return null;
}

/**
 * 9-dic-2026 (Santiago: "y poner fechas de inicio"). Año desde el que cuenta un ingreso o un gasto conectado
 * (desdeAnio, el mismo campo de «Empieza» en Ingresos y Egresos). anio vacío o ≤ este año = desde hoy.
 */
export function fijarInicio(user = {}, tipo, ref = {}, anio, hoy = new Date().getFullYear()) {
  const a = Number(anio) > hoy ? Number(anio) : undefined;
  if (tipo === "ingreso") return ["ingresos", (user.ingresos || []).map((x, j) => (j === ref.k ? { ...x, desdeAnio: a } : x))];
  if (tipo === "gasto") { const g = user.gas || user.gastos || {}; return ["gas", { ...g, [ref.cat]: (g[ref.cat] || []).map((x, j) => (j === ref.idx ? { ...x, desdeAnio: a } : x)) }]; }
  return null;
}

/** 9-dic-2026: clave de una renta para saber si estaba en la ficha cuando se abrió (id, o nombre y monto si no tiene id). */
export const claveUnidad = (x = {}) => (x && x.id ? "id:" + x.id : "n:" + String((x && x.nombre) || "") + "|" + (Number(x && x.mensual) || 0));

/**
 * Varias unidades que rentan en un mismo activo (22-nov-2026). Reemplaza las rentas ligadas al activo por las filas del formulario,
 * conserva ids y lo que no se toca (una renta que varía mes a mes y no se editó queda igual).
 * 9-dic-2026 (Codex, PR 204): `claves` = las rentas que había cuando se abrió la ficha. Una renta conectada después (desde
 * «Conexiones de este activo») no estaba en el formulario y se conserva; una fila cuya renta se desconectó no se vuelve a crear.
 */
export function sincronizarUnidades(lst = [], activoId, us = [], claves = null) {
  const snap = Array.isArray(claves) ? new Set(claves) : null;
  const ligada = (x) => x && x.activoId === activoId && x.sim !== false && !x.desdePlan;
  const fuera = lst.filter((x) => !(ligada(x) && (!snap || snap.has(claveUnidad(x)))));
  const porId = Object.fromEntries(lst.filter((x) => x && x.activoId === activoId).map((x) => [x.id, x]));
  const todos = new Set(lst.filter((x) => x && x.id).map((x) => x.id));
  const nuevas = us.filter((x) => !(x.id && todos.has(x.id) && !porId[x.id])).map((x, k) => {
    const { variable, ...d } = x; const prev = d.id && porId[d.id];
    if (prev && variable) return { ...prev, nombre: d.nombre, desdePatrimonio: true, unidad: true, ...("desdeAnio" in d ? { desdeAnio: d.desdeAnio } : {}), ...("finAnio" in d ? { finAnio: d.finAnio, finMes: d.finMes } : {}) };
    return prev ? { ...prev, ...d, categoria: prev.categoria || d.categoria, fiscalCode: prev.fiscalCode || d.fiscalCode, owner: prev.owner || d.owner, frecuencia: "mensual", montosMensuales: undefined } : { ...d, id: "ing_" + Date.now() + "_" + k };
  });
  return [...fuera, ...nuevas];
}

/**
 * 9-dic-2026 (Codex, PR 205): la plata que en la ficha dices que le metes ESTE año (filas con año actual y mes) se guarda como
 * inv.aportes (sale en Mes a mes y sube valor y costo), igual que el antiguo «Le metí más plata». Las filas que ya existían y no
 * cambiaron se dejan; las que quitaste o cambiaste se deshacen y se vuelven a registrar.
 */
export function aplicarAportesDelAnio(inv = {}, filas = [], { yaIncluido = false, hoy = new Date() } = {}) {
  const y = hoy.getFullYear();
  const deHoy = (filas || []).filter((x) => Number(x.anio) === y && (parseFloat(x.monto) || 0) > 0 && !sigueAnotado(x, y)).map((x) => ({ apId: x.apId, mes: Math.max(1, Math.min(12, parseInt(x.mes, 10) || hoy.getMonth() + 1)), monto: Math.abs(parseFloat(x.monto)) || 0 }));
  let out = { ...inv };
  const quedan = new Set();
  (inv.aportes || []).filter((a) => a && Number(a.año) === y).forEach((a) => {
    const igual = deHoy.find((f) => f.apId === a.id && f.monto === Number(a.monto) && f.mes === Number(a.mes));
    if (igual) quedan.add(a.id); else out = eliminarAporte(out, a.id);
  });
  deHoy.filter((f) => !(f.apId && quedan.has(f.apId))).forEach((f, k) => { out = registrarAporte(out, { año: y, mes: f.mes, monto: f.monto, yaIncluido, hoy: new Date(hoy.getTime() + k) }); });
  return out;
}

/** 9-dic-2026: reemplaza en Ingresos los ingresos que nacieron en la ficha (desdePlan) para ese activo. */
export function sincronizarIngresosActivo(lst = [], activoId, nuevos = []) {
  return [...(lst || []).filter((x) => !(x && x.desdePlan && x.activoId === activoId)), ...nuevos];
}
