// Impuesto de renta estimado para cada año de la tabla de 10 años.
//
// 28-nov-2026 (Santiago: "¿y cómo se estima algo de impuestos?… ¿cómo lo hacemos lo más completo posible, que por lo menos sea más
// adecuado a la realidad? Porque no estimar impuestos daría unos valores muy poco precisos").
//
// No es una fórmula nueva: usa el MISMO motor tributario de la plataforma (estimarImpuesto, por titular) y lo corre una vez por año
// con los ingresos que la tabla proyecta para ese año.
//
//  1. Cada año se arma «el usuario de ese año» en plata de hoy: sus ingresos de hoy, cada uno con lo que la tabla dice que entra ese año
//     (sueldos, rentas de cada inversión, lo que deja de llegar porque vendió, lo nuevo que creó). Las tablas del impuesto se mueven con
//     la inflación (UVT), así que calcular en plata de hoy y luego llevar el resultado a pesos de ese año equivale a indexarlas.
//  2. Se calibra con su declaración real: si hoy la plataforma ajusta el motor a lo que de verdad pagó (impuesto «referente»), ese mismo
//     factor por titular se aplica a todos los años.
//  3. Cuándo se paga: la retención sale el mismo año; el saldo de la declaración de un año se paga al año siguiente.
//
// Entrega 1: renta ordinaria.
// Entrega 2 (28-nov-2026): impuesto por lo que se vende en la tabla (ganancia ocasional). Ganancia = precio de venta de la tabla menos
// «¿Cuánto te costó?» de Patrimonio; tarifa de la norma (TARIFA_GO). Supone dos años o más de tenencia. No aplica el ajuste del costo
// por inflación (Art. 73) ni beneficios como el de vivienda, porque Patrimonio no guarda el año de compra: con ellos puede ser menos.
// Si a un activo le falta el costo, NO se inventa: se marca «falta el costo» y esa venta queda sin calcular. La persona puede escribir
// el valor que le dé su contador (cfg.impuestoVenta: { activoId: pesos del año de la venta }). Se paga al año siguiente, con la declaración.
// Entrega 3 (28-nov-2026): impuestos en otro país. No se calculan: los escribe la persona con su contador, por cada inversión en otra
// moneda. cfg.impExterior = { anual: { activoId: pesos de hoy al año, mientras la tenga }, venta: { activoId: pesos del año de la venta } }.
// Lo de cada año y lo de cada venta se paga ese mismo año. Para no cobrar dos veces, se descuenta del impuesto de Colombia: en una
// venta, hasta lo que Colombia cobra por esa misma venta; en lo de cada año, hasta la parte del impuesto de Colombia que corresponde
// a los ingresos en otra moneda (en proporción). Es una aproximación del descuento por impuestos pagados en el exterior.
import { montoPromedioMensual } from "./flowHelpers.js";
import { claveIngreso, anioCal, conHoyDeEscenarios } from "./futuro10.js";
import { esLiquido } from "./metrics.js";
import { TARIFA_GO } from "./normaGananciaOcasional.js";

const n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const bruto = (d) => n(d && (d.impBruto != null ? d.impBruto : d.impuesto));

/** Deja un ingreso con un valor fijo al año (en pesos, plata de hoy), sin vigencias ni frecuencias que lo cambien. */
export function ingresoConValor(item, anual) {
  const limpio = { ...item, mensual: anual / 12, m: undefined, monto: undefined, frecuencia: "mensual", freq: "mes", tipo: "fijo", moneda: "COP",
    montosMensuales: undefined, desdeMes: 1, hastaMes: 12, vigenciaModo: undefined, finAnio: undefined, inicioAnio: undefined, mesPago: undefined, pagado: undefined, pagos: undefined, prepago: undefined, sim: true };
  if (Math.abs(montoPromedioMensual(limpio) * 12 - anual) <= Math.max(1, Math.abs(anual) * 1e-6)) return limpio;
  return { id: item.id, nombre: item.nombre, categoria: item.categoria, owner: item.owner, fiscalCode: item.fiscalCode, activoId: item.activoId, mensual: anual / 12, frecuencia: "mensual", tipo: "fijo", moneda: "COP", sim: true };
}

/**
 * El mismo ingreso de hoy, multiplicado por un factor. Conserva su moneda, su frecuencia y su vigencia, para que el motor tributario lo
 * trate igual que hoy (por ejemplo, lo que hoy no entra a la base sigue sin entrar). Con factor 1 es el ingreso de hoy, intacto.
 */
export function ingresoPorFactor(item, k) {
  if (Math.abs(k - 1) < 1e-9) return item;
  const esc = { ...item, mensual: n(item.mensual) * k };
  if (Array.isArray(item.montosMensuales)) esc.montosMensuales = item.montosMensuales.map((v) => n(v) * k);
  const a = montoPromedioMensual(item), b = montoPromedioMensual(esc);
  if (a > 0.5 && Math.abs(b / a - k) <= Math.max(1e-6, Math.abs(k) * 1e-6)) return esc;
  return ingresoConValor(item, a * 12 * k);
}

const CAT_NUEVA = (clase) => (/finca|raiz|raíz|real|inmueble|bodega|local|lote|ciclo/i.test(String(clase || "")) ? "Arriendo" : /accion|etf|stock|crec/i.test(String(clase || "")) ? "Dividendos" : "Intereses bancarios");

/**
 * Ingresos del año t para el motor tributario, en plata de hoy.
 * @param {object} user  datos de hoy
 * @param {object} r     proyección del escenario (proyectarFuturo10)
 * @param {object} r0    proyección de hoy sin cambios (para saber cuánto renta hoy cada inversión)
 * @param {number} t     año del plan (1 = año en curso)
 */
export function ingresosDelAnio(user, r, r0, t, cfg = {}) { return conHoyDeEscenarios(() => ingresosDelAnioReal(user, r, r0, t, cfg)); }
function ingresosDelAnioReal(user, r, r0, t, cfg = {}) {
  const f = (r.filas || [])[t] || {}, f0 = ((r0 && r0.filas) || [])[1] || {};
  const ix = Math.pow(1 + n(r.indexacion), Math.max(0, t - 1));
  const hoy = (v) => v / ix;
  const mapa = (ff) => ({ lab: new Map((ff.ingresosLab || []).map((x) => [x.key, n(x.anual)])), sueltas: new Map((ff.rentasSueltas || []).map((x) => [x.id, n(x.renta)])), act: new Map((ff.porActivo || []).map((x) => [x.id, x])) });
  const { lab, sueltas, act } = mapa(f), base = mapa(f0);
  const lista = user.ingresos || [], out = [], usados = new Set();
  lista.forEach((it, k) => {
    if (!it || it.sim === false) return;
    const key = claveIngreso(lista, k);
    // Cuánto es ese ingreso en el año t frente a hoy, según la tabla (las dos cifras en plata de hoy).
    let factor = 0;
    if (lab.has(key)) factor = base.lab.get(key) > 0.5 ? hoy(lab.get(key)) / base.lab.get(key) : 1;
    else if (sueltas.has("ing_" + key)) factor = base.sueltas.get("ing_" + key) > 0.5 ? hoy(sueltas.get("ing_" + key)) / base.sueltas.get("ing_" + key) : 1;
    else if (it.activoId && act.has(it.activoId)) {
      // Ingreso de una inversión: se mueve igual que lo que esa inversión paga en la tabla ese año frente a lo que paga hoy.
      const a = act.get(it.activoId), a0 = base.act.get(it.activoId), rT = hoy(n(a.renta)), r0v = n(a0 && a0.renta);
      factor = r0v > 0.5 ? rT / r0v : rT > 0.5 ? 1 : 0;
      usados.add(it.activoId);
    }
    if (factor > 1e-9) out.push(ingresoPorFactor(it, factor));
  });
  const owner0 = ((user.owners || [])[0] || {}).id;
  // Lo que viene (ingresos futuros cargados en el escenario)
  ((cfg.futuros && cfg.futuros.ingresos) || []).forEach((x, k) => { const v = sueltas.get("fut_" + k); if (v > 0.5) out.push({ id: "fut_" + k, nombre: x.nombre || "Ingreso futuro", categoria: x.categoria || "Otros", owner: x.owner || owner0, mensual: hoy(v) / 12, frecuencia: "mensual", tipo: "fijo", moneda: "COP", sim: true }); });
  // Rentas que no vienen de un ingreso cargado hoy: inversiones creadas en la tabla, o una inversión de hoy a la que se le puso renta en la tabla.
  (f.porActivo || []).forEach((a) => {
    if (!(n(a.renta) > 0.5) || usados.has(a.id) || String(a.id).startsWith("c_")) return;
    if (lista.some((it) => it && it.sim !== false && it.activoId === a.id)) return;
    const base = (user.inv || []).find((q) => q && q.id === a.id);
    out.push({ id: "renta_" + a.id, nombre: a.nombre, categoria: CAT_NUEVA(a.clase || (base && (base.tp || base.tipo))), owner: (base && base.owner) || owner0, activoId: base ? a.id : undefined, mensual: hoy(n(a.renta)) / 12, frecuencia: "mensual", tipo: "fijo", moneda: "COP", sim: true, _nueva: !base });
  });
  return out;
}

/** Una inversión en otra moneda: para la tabla, está en otro país. */
export const esDeAfuera = (a) => !!a && !!a.moneda && a.moneda !== "COP";

/** Lo que se vende completo en el año t, con el impuesto estimado de cada venta (pesos de ese año). */
export function ventasDelAnio(user, r, t, cfg = {}) {
  const lista = t === 1 ? (r.vendidos || []).map((v) => ({ id: v.id, nombre: v.nombre, venta: n(v.valor) })) : (r.liberados || []).filter((l) => l && l.anio === t && !String(l.id).endsWith("_retiro")).map((l) => ({ id: l.id, nombre: l.nombre, venta: n(l.monto) + n(l.pagoDeuda) }));
  const manual = cfg.impuestoVenta || {};
  return lista.filter((v) => v.venta > 0.5).map((v) => {
    const a = (user.inv || []).find((q) => q && q.id === v.id);
    if (!a) return null; // lo creado en la tabla no entra en esta entrega
    const m = manual[v.id];
    if (m != null && m !== "" && Number.isFinite(Number(m))) return { ...v, manual: true, impuesto: Math.max(0, Number(m)) };
    if (esLiquido(a)) return { ...v, sinGanancia: true, impuesto: 0 };
    // 6-dic-2026 (Santiago: "debería poderse editar, poniendo cómo está registrado el bien… si esos valores no se pusieron en Patrimonio").
    // Lo que te costó para el impuesto: el que escribas en el escenario (pesos), si no el costo fiscal de Patrimonio, si no el de compra.
    const cE = (cfg.costoVenta || {})[v.id], escrito = cE != null && cE !== "" && Number.isFinite(Number(cE)) && Number(cE) >= 0;
    // Un 0 escrito a propósito (aquí o en Patrimonio) vale: es un costo cero, no un costo que falta.
    const cfDecl = a.costoFiscal != null && a.costoFiscal !== "" && Number.isFinite(Number(a.costoFiscal)) && Number(a.costoFiscal) >= 0;
    const costo = escrito ? Number(cE) : n(cfDecl ? a.costoFiscal : (a.vc ?? a.valor_compra ?? a.costo)) * (a.moneda === "USD" ? n(user.trm) || 1 : 1);
    if (!escrito && !cfDecl && !(costo > 0.5)) return { ...v, falta: true, impuesto: 0 };
    const ganancia = Math.max(0, v.venta - costo);
    return { ...v, costo, costoEscrito: escrito, ganancia, impuesto: ganancia * TARIFA_GO, tarifaPct: TARIFA_GO * 100 };
  }).filter(Boolean).map((v) => {
    // Impuesto en el otro país por esta venta (lo escribe la persona): se paga ese año y se descuenta del de Colombia por la misma venta.
    const a = (user.inv || []).find((q) => q && q.id === v.id), fuera = esDeAfuera(a);
    const ext = fuera ? Math.max(0, n(((cfg.impExterior || {}).venta || {})[v.id])) : 0, credito = v.manual ? 0 : Math.min(ext, v.impuesto);
    return { ...v, fuera, exterior: ext, credito, impuestoAntes: v.impuesto, impuesto: v.impuesto - credito };
  });
}

/**
 * @param {object} user
 * @param {object} r   proyección del escenario SIN impuestos
 * @param {object} r0  proyección de hoy sin cambios
 * @param {object} o   { estimar: (u) => estimarImpuesto(u), estHoy: estimación de hoy ya calibrada (la que usa el Dashboard), cfg }
 * @returns {{ porAnio: {t: pesos de ese año}, detalle: [{ t, anio, impuesto, retencion, saldo, pagaRetencion, pagaSaldo, paga, titulares }], calibrado: boolean }}
 */
export function impuestosPorAnio(user, r, r0, opciones = {}) { return conHoyDeEscenarios(() => impuestosPorAnioReal(user, r, r0, opciones)); }
function impuestosPorAnioReal(user, r, r0, { estimar, estHoy = null, cfg = {} } = {}) {
  const N = Math.max(1, ((r && r.filas) || []).length - 1), vacio = { porAnio: {}, porAnioVentas: {}, detalle: [], calibrado: false };
  if (typeof estimar !== "function" || !user) return vacio;
  let motorHoy; try { motorHoy = estimar(user); } catch { return vacio; }
  // Calibración por titular con su declaración real: la DIFERENCIA en pesos entre lo que la plataforma dice que paga hoy y lo que da el
  // motor solo. Se suma igual todos los años (en plata de hoy). 29-nov-2026: antes era un factor que multiplicaba; con ingresos nuevos
  // grandes (por ejemplo, invertir lo de una venta en fondos que rentan) inflaba el impuesto de esos ingresos sin ningún sustento. Así, lo
  // nuevo paga lo que dice el motor con las tablas de hoy, y la diferencia que ya existe hoy se conserva.
  const dImp = {}, dRet = {}; let calibrado = false;
  ((estHoy && estHoy.detalle) || []).forEach((d) => { const m = ((motorHoy && motorHoy.detalle) || []).find((q) => q.name === d.name); if (!m) return;
    // 14-dic-2026 (Santiago: «10 MM al mes de impuestos… esto está muy loco»). La retención de los años que vienen sale de
    // cada ingreso (salario por franjas, arriendo 3,5 %, intereses 7 % o la tasa que la persona puso), no de la diferencia con
    // la última declaración: esa diferencia arrastraba la retención de un salario de 2025 mucho más alto. El impuesto sí se
    // sigue calibrando.
    dImp[d.name] = bruto(d) - bruto(m); dRet[d.name] = 0; if (Math.abs(dImp[d.name]) > 1 || Math.abs(dRet[d.name]) > 1) calibrado = true; });
  const anioDe = (t) => anioCal(t); // el año calendario del año t del escenario (con su año base)
  const ref = estHoy || motorHoy;
  let saldoAnterior = ((ref && ref.detalle) || []).reduce((s, d) => s + Math.max(0, bruto(d) - n(d.reteN)), 0); // el saldo que se paga este año (plata de hoy)
  // 29-nov-2026 (Santiago, viendo «Te sale al mes» saltar a 298 millones: "¿qué quiere decir te sale al mes? eso no se entiende").
  // El impuesto por una venta es un pago de una sola vez: no es gasto del mes. Va aparte (porAnioVentas) y sale del capital disponible del año en que se paga.
  const detalle = [], porAnio = {}, porAnioVentas = {}; let ventasAnterior = 0;
  for (let t = 1; t <= N; t++) {
    const ix = Math.pow(1 + n(r.indexacion), Math.max(0, t - 1));
    let est; try { est = estimar({ ...user, ingresos: ingresosDelAnio(user, r, r0, t, cfg) }); } catch { est = null; }
    const titulares = ((est && est.detalle) || []).map((d) => { const imp = Math.max(0, bruto(d) + (dImp[d.name] || 0)), ret = Math.max(0, n(d.reteN) + (dRet[d.name] || 0));
      return { nombre: d.name, tipo: d.type, ingreso: n(d.ingreso) * ix, impuesto: imp * ix, retencion: ret * ix, saldo: Math.max(0, imp - ret) * ix }; });
    const impuesto = titulares.reduce((s, q) => s + q.impuesto, 0), retencion = titulares.reduce((s, q) => s + q.retencion, 0), saldo = titulares.reduce((s, q) => s + q.saldo, 0);
    // El saldo del año anterior se paga este año, con el valor que tuvo (pesos de ese año anterior).
    // Lo que se vende ese año: su impuesto va en la declaración de ese año, que se paga al siguiente.
    const ventas = ventasDelAnio(user, r, t, cfg), impuestoVentas = ventas.reduce((s, v) => s + v.impuesto, 0), exteriorVentas = ventas.reduce((s, v) => s + n(v.exterior), 0);
    // Impuestos en otro país, cada año, por las inversiones en otra moneda que todavía tiene ese año.
    const vivos = new Map((((r.filas || [])[t] || {}).porActivo || []).map((x) => [x.id, x])), anualCfg = (cfg.impExterior || {}).anual || {};
    const exterior = (user.inv || []).filter((a) => esDeAfuera(a) && a.sim !== false && vivos.has(a.id) && n(vivos.get(a.id).valor) > 0.5).map((a) => ({ id: a.id, nombre: a.n || a.nombre || "", monto: Math.max(0, n(anualCfg[a.id])) * ix }));
    const exteriorAnual = exterior.reduce((s, x) => s + x.monto, 0);
    // Descuento en Colombia: hasta la parte del impuesto de Colombia que corresponde a los ingresos en otra moneda.
    const its = ingresosDelAnio(user, r, r0, t, cfg), tot = its.reduce((s, x) => s + montoPromedioMensual(x) * (x.moneda && x.moneda !== "COP" ? n(user.trm) || 1 : 1), 0), deAfuera = its.filter((x) => x.moneda && x.moneda !== "COP").reduce((s, x) => s + montoPromedioMensual(x) * (n(user.trm) || 1), 0);
    const credito = Math.min(exteriorAnual, saldo, tot > 0.5 ? impuesto * (deAfuera / tot) : 0), saldoNeto = saldo - credito;
    // 6-dic-2026 (Santiago: "el sistema sugiere un valor, que uno lo pueda editar, y si quiere ponerlo como estaba, restablecer").
    const mV = (cfg.impuestoVentasAnio || {})[t], ventasManual = mV != null && mV !== "" && Number.isFinite(Number(mV));
    const pagaVentasCalc = ventasAnterior, pagaSaldo = saldoAnterior, pagaVentas = ventasManual ? Math.max(0, Number(mV)) : ventasAnterior, paga = retencion + pagaSaldo + exteriorAnual + exteriorVentas;
    porAnioVentas[t] = pagaVentas;
    // 29-nov-2026 (Santiago: "en la sección de lo que se paga en impuestos, que uno pueda editar si quiere"). Si la persona escribe lo
    // que paga ese año (cfg.impuestoManual: { año: pesos de ese año }), ese valor manda; el calculado queda a la vista para comparar.
    const mT = (cfg.impuestoManual || {})[t], esManual = mT != null && mT !== "" && Number.isFinite(Number(mT));
    detalle.push({ pagaVentas, pagaVentasCalc, ventasManual, manual: esManual, pagaCalculado: paga, t, anio: anioDe(t), impuesto, retencion, saldo: saldoNeto, saldoAntes: saldo, pagaRetencion: retencion, pagaSaldo, paga, titulares, ventas, impuestoVentas, exterior, exteriorAnual, exteriorVentas, credito, paraElSiguiente: saldoNeto + impuestoVentas });
    if (esManual) detalle[detalle.length - 1].paga = Math.max(0, Number(mT));
    porAnio[t] = detalle[detalle.length - 1].paga;
    saldoAnterior = saldoNeto; ventasAnterior = impuestoVentas;
  }
  return { porAnio, porAnioVentas, detalle, calibrado };
}
