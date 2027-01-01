/**
 * Ficha para tu contador (13-dic-2026, Santiago: «no queda un resumen o ficha para ver
 * cómo quedaría el borrador para el contador; le toca a uno bajar el PDF para ver qué se hizo»).
 *
 * Una sola fuente para lo que se ve en pantalla (Calculadora de declaración e Informe
 * para el contador) y lo que lleva el PDF. Puro: no toca React ni el motor.
 */
import {
  TIPOS_INGRESO, ultimaDeclaracion, oportunidades, ahorroMarcado, patrimonioInfo, mm,
} from "./rentaDesdeDeclaracion.js";

// Patrimonio líquido que la persona dijo en «¿Qué cambió?» (bienes − deudas), o null.
export function patrimonioDicho(owner, rr) {
  const R0 = owner && ultimaDeclaracion(owner)?.renglones;
  if (!R0 || R0.patrimonioBruto == null) return null;
  const pm = rr?.patrim || {};
  const bienes = pm.bienes?.estado === "cambia" ? Number(pm.bienes.ahora) || 0 : Number(R0.patrimonioBruto) || 0;
  const deudas = pm.deudas?.estado === "cambia" ? Number(pm.deudas.ahora) || 0 : Number(R0.deudas) || 0;
  return bienes - deudas;
}

// Lo que el cliente dijo que cambió este año, en frases cortas.
export function cambiosDelAnio(rr, ee) {
  const c = [];
  if (!rr || !ee) return c;
  for (const f of rr.filas || []) {
    const antes = Number(f.antes) || 0, ahora = f.estado === "no" ? 0 : f.estado === "cambia" ? Number(f.ahora) || 0 : antes;
    if (ahora !== antes) c.push(antes ? `${f.nombre || "Ingreso"}: ${mm(antes)} → ${mm(ahora)}` : `Ingreso nuevo: ${f.nombre || "sin nombre"} ${mm(ahora)}`);
  }
  for (const p of rr.perdidos || []) if (Number(p.monto)) c.push(`Ya no recibe: ${p.nombre || "un ingreso"} ${mm(p.monto)}`);
  if (rr.sigue != null && rr.sigue !== "") c.push(`Lo de siempre: ${mm(ee.brutos)} el año pasado → ${mm(rr.sigue)} este año`);
  else if (rr.g) c.push(`Ingresos de siempre: ${rr.g > 0 ? "suben" : "bajan"} ~${Math.round(Math.abs(rr.g) * 100)}%`);
  for (const n of rr.nuevos || []) if (Number(n.monto)) c.push(`Ingreso nuevo: ${n.nombre || "sin nombre"} (${(TIPOS_INGRESO.find(([k]) => k === n.tipo) || [, "Otro"])[1]}) ${mm(n.monto)}${Number(n.costos) ? `, costos ${mm(n.costos)}` : ""}`);
  if (rr.nuevo) c.push(`Ingreso nuevo: ${mm(rr.nuevo)}${rr.nuevoGastos ? `, con costos de ${mm(rr.nuevoGastos)}` : ""}`);
  if (rr.perdido) c.push(`Ingreso que deja de recibir: ${mm(rr.perdido)}`);
  if (rr.aportes) c.push(`Aportes voluntarios a pensión o AFC: ${mm(rr.aportes)}`);
  if (rr.dep) c.push(`Dependientes: ${rr.dep > 0 ? "+" : ""}${rr.dep}`);
  if (ee.go) c.push(ee.gc ? `Venta: ${ee.gc.nombre} (precio ${mm(ee.gc.resumen?.venta)}, ganancia ocasional optimizada ${mm(ee.go)})` : `Venta de activo: ganancia ocasional ${mm(ee.go)}`);
  for (const p of ee.pasos || []) if (p.off) c.push(`Apagado en esta simulación: ${p.texto}`);
  return c;
}

export function estrategiasMarcadas(ops, estr) {
  return (ops || []).filter((op) => !op.info && estr?.[op.id]?.on).map((op) => ({
    titulo: op.titulo, norma: op.norma, ahorro: op.ahorro(estr[op.id].v),
    valor: op.entero ? String(estr[op.id].v) : mm(estr[op.id].v),
  }));
}

export function preguntasContador(e, pat) {
  const p = ["¿Las retenciones estimadas coinciden con los certificados del año?", "¿Aplican las estrategias marcadas y con qué soportes?"];
  if (pat && !pat.sociedad && (pat.aplica || pat.cerca)) p.push("Impuesto al patrimonio: valor patrimonial de los activos y exclusión de la casa de habitación.");
  if (e?.anticipoSiguiente > 0) p.push("¿Conviene pedir reducción del anticipo (Art. 809)?");
  return p;
}

/**
 * Todo lo que trae la ficha para un titular y un juego de respuestas.
 * `cuenta` suma de arriba abajo: impuesto − retenido − anticipo pagado = saldo; + anticipo siguiente = total.
 */
export function armarFicha(owner, rr, e, { ops, pat } = {}) {
  if (!owner || !e) return null;
  const oo = ops || oportunidades(owner, e);
  const pp = pat !== undefined ? pat : patrimonioInfo(owner, rr?.casa, patrimonioDicho(owner, rr));
  const estrategias = estrategiasMarcadas(oo, rr?.estr);
  return {
    anoEst: e.anoEst, anoBase: e.ano, nat: e.nat,
    cuenta: {
      impuesto: e.total, retenido: e.ret, anticipoPagado: e.antPagado, saldo: e.saldo,
      anticipoSiguiente: e.anticipoSiguiente, totalAlDeclarar: e.totalAlDeclarar, rango: e.rango,
      sinEstrategias: e.sinEstrategias ? e.sinEstrategias.totalAlDeclarar : null,
    },
    cambios: cambiosDelAnio(rr, e),
    estrategias,
    ahorro: ahorroMarcado(oo, rr?.estr),
    patrimonio: pp && !pp.sociedad ? pp : null,
    preguntas: preguntasContador(e, pp),
  };
}

// Compara respuestas sin importar el orden de las llaves (versión abierta vs. lo que hay en pantalla).
export function mismasRespuestas(a, b) {
  const orden = (v) => Array.isArray(v) ? v.map(orden)
    : v && typeof v === "object" ? Object.keys(v).sort().reduce((o, k) => { if (v[k] !== undefined) o[k] = orden(v[k]); return o; }, {}) : v;
  return JSON.stringify(orden(a)) === JSON.stringify(orden(b));
}
