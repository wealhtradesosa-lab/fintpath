// 27-sep-2026 — los ingresos del borrador pasan por el motor: mensual * 12
// ignora frecuencia y vigencia y deja en cero los variables.
import { totalAnualItem } from "./flowHelpers.js";
// ═══════════════════════════════════════════════════════════════════════════
// FINPATHIA · borradorDeclaracionF210.js — Generador de borrador F-210
//
// PROPÓSITO:
//   Equivalente al borradorDeclaracion.js (F-110) pero para personas naturales.
//   Genera un borrador F-210 con sus 5 cédulas (laboral, pensión, capital,
//   no laboral, dividendos) y aplica las reglas específicas de personas
//   naturales colombianas.
//
//   El F-210 es MUY distinto al F-110:
//   - Trabaja con CÉDULAS separadas (no utilidad única)
//   - Cada cédula tiene su propia renta líquida gravable
//   - Tope 40% / 1340 UVT en deducciones (CRÍTICO)
//   - Renta exenta 25% laboral (Art. 206-10)
//   - Tabla progresiva del Art. 241 ET (no tarifa fija 35%)
//
// FUENTE LEGAL:
//   Decreto 0359/2020 + Resolución DIAN 0066/2024 (formulario F-210 vigente)
// ═══════════════════════════════════════════════════════════════════════════

import { uvtForYear, topeExenta25UVT, topeArt336UVT } from "./taxCO.js";
import { trmUsable, trmCierreAno, TEXTO_PENDIENTE_TASA } from "./trm.js";
import { notaSaldoAFavorRenglon } from "./saldoAFavor.js";
import { claseDeActivo, normalizar } from "./taxonomiaActivos.js";

// ── Patrimonio bruto (renglones 291–294) ─────────────────────────────────
// 1-nov-2026 — El patrimonio bruto dejaba por fuera todo lo que no fuera
// inmueble: el 291 solo reconocía `tipo === "cash"` en minúscula (los activos
// reales vienen como "Cash", "Efectivo", "CDT", "Acciones", "Crypto"...) y el
// 294 estaba fijo en 0. Ahora cada activo entra en un renglón y a su valor
// fiscal (Arts. 267–277 ET), y la clasificación no distingue mayúsculas ni
// tildes (usa la misma taxonomía del resto de la app).
//
// Renglón según la clase del activo:
//   291 efectivo y equivalentes  ← liquidez (cuentas, efectivo)
//   292 inversiones financieras  ← CDT, bonos, FIC, acciones, aportes en sociedades
//   293 inmuebles y vehículos    ← inmuebles, vehículos
//   294 otros activos            ← cripto y todo lo que no tenga otra clase
//
// Valor fiscal:
//   · depósitos, CDT, bonos, FIC: el saldo / valor al 31-dic (valor || va)
//   · acciones, aportes, cripto, vehículos y otros: el costo fiscal, que es
//     lo que pagaste (vc). Las acciones no se declaran a valor de mercado
//     (Art. 272 ET) y la cripto va a su costo de adquisición.
//   · inmuebles (Art. 277 ET): el MAYOR entre el costo fiscal (vc) y el avalúo
//     catastral (avaluoCatastral), nunca el valor comercial. 2-nov-2026: antes
//     tomaba el primer valor cargado (ubi || va || vc) y `va` es el valor de
//     mercado, que infla el patrimonio. Solo si no hay costo ni avalúo se usa
//     `va` como respaldo.
// Si el activo trae `valorFiscal` explícito, ese manda.
export const UMBRAL_PATRIMONIO_DECLARAR_UVT = 4500;

const RENGLON_POR_CLASE = {
  liquidez: 291,
  renta_fija: 292,
  mercado_publico: 292,
  negocio: 292,
  inmueble: 293,
  vehiculo: 293,
  alternativo: 294,
  otro: 294,
};

const RENGLON_POR_CODIGO = {
  INV_EFECTIVO: 291, INV_CUENTA_BANCARIA: 291,
  INV_CDT: 292, INV_FIC: 292, INV_ACCIONES: 292, INV_BONOS: 292,
  INV_VEHICULO_PRODUCTIVO: 293, INV_VEHICULO_PERSONAL: 293,
  INV_CRYPTO: 294, INV_EQUIPO_PRODUCTIVO: 294, INV_OTROS_ACTIVOS: 294,
};

/** Renglón 291–294 de un activo. El Tipo manda; el fiscalCode solo si el Tipo no alcanza. */
export function renglonPatrimonioDe(activo) {
  const tipo = activo?.tipo || activo?.tp || "";
  const { clase, exacto } = claseDeActivo(tipo);
  const porTipo = RENGLON_POR_CLASE[clase] || 294;
  if (normalizar(tipo) && (exacto || clase !== "otro")) return porTipo;
  const fc = activo?.fiscalCode;
  if (typeof fc === "string") {
    if (fc.startsWith("INV_INMUEBLE_")) return 293;
    if (RENGLON_POR_CODIGO[fc]) return RENGLON_POR_CODIGO[fc];
  }
  return porTipo;
}

const CODIGOS_A_VALOR = new Set(["INV_EFECTIVO", "INV_CUENTA_BANCARIA", "INV_CDT", "INV_FIC", "INV_BONOS"]);

// true → el valor fiscal es el costo (vc); false → el saldo o valor al 31-dic.
const ES_COSTO = (activo) => {
  const t = normalizar(activo?.tipo || activo?.tp || "");
  const { clase, exacto } = claseDeActivo(t);
  if (t && (exacto || clase !== "otro")) {
    if (clase === "mercado_publico") return !/fondo|fic/.test(t);
    return clase === "alternativo" || clase === "negocio" || clase === "vehiculo" || clase === "otro";
  }
  const fc = activo?.fiscalCode;
  if (typeof fc === "string" && (CODIGOS_A_VALOR.has(fc) || fc.startsWith("INV_INMUEBLE_"))) return false;
  return true;
};

/** Art. 277 ET: mayor entre costo fiscal y avalúo catastral; sin ninguno, el valor cargado. */
export function valorFiscalInmueble(activo) {
  const n = (x) => Number(x) || 0;
  const costo = n(activo?.vc);
  const avaluo = n(activo?.avaluoCatastral);
  const mayor = Math.max(costo, avaluo);
  return mayor > 0 ? mayor : n(activo?.va || activo?.valor);
}

/** Valor fiscal en la moneda del activo (sin convertir). */
export function valorFiscalActivo(activo) {
  const n = (x) => Number(x) || 0;
  if (activo?.valorFiscal != null && activo.valorFiscal !== "") return n(activo.valorFiscal);
  const renglon = renglonPatrimonioDe(activo);
  if (renglon === 293 && !ES_COSTO(activo)) return valorFiscalInmueble(activo);
  if (ES_COSTO(activo)) return n(activo.vc || activo.valor || activo.va);
  return n(activo.valor || activo.va || activo.vc);
}

// ── Pasivos (renglón 30) ─────────────────────────────────────────────────
// 23-nov-2026 — Antes se sumaba `saldo || s || mt` sin mirar la moneda: una
// deuda de 10.000 USD entraba como $10.000. Ahora las deudas en USD se pasan a
// pesos con la TRM del 31-dic del año gravable (Art. 269 ET), no con la última
// TRM guardada. Sin esa tasa, la deuda en USD NO se suma sin convertir: el
// renglón queda «pendiente de tasa» y la pantalla no muestra cifra.
export const NOTA_PASIVOS_PENDIENTE_TASA = "Tienes deudas en dólares y todavía no hay TRM del 31-dic de este año gravable: este renglón queda pendiente de tasa. Las cifras en pesos no incluyen esas deudas.";

const esUSD = (x) => String(x?.moneda || "").trim().toUpperCase() === "USD";

/** Saldo de una deuda en su moneda (sin convertir). */
export function saldoDeuda(d) {
  return Number(d?.saldo || d?.s || d?.mt) || 0;
}

/**
 * Renglón 30: suma de deudas en pesos. trmCierre = TRM del 31-dic del año
 * gravable (o null). Devuelve { total, pendienteTasa }: si hay deudas en USD y
 * no hay tasa, total solo trae las deudas en pesos y pendienteTasa = true.
 */
export function pasivosRenglon30(deudas, trmCierre) {
  const trm = trmUsable(trmCierre);
  let total = 0;
  let pendienteTasa = false;
  for (const d of deudas || []) {
    const saldo = saldoDeuda(d);
    if (!esUSD(d)) { total += saldo; continue; }
    if (trm == null) { if (saldo > 0) pendienteTasa = true; continue; }
    total += saldo * trm;
  }
  return { total, pendienteTasa };
}

/** Texto del valor de un renglón: «pendiente de tasa» si no se puede calcular. */
export function textoValorRenglon(r, fmt) {
  return r?.pendienteTasa ? TEXTO_PENDIENTE_TASA : fmt(r?.valor || 0);
}

/**
 * ¿El patrimonio bruto al 31-dic obliga a declarar? (Art. 592-594-3 ET:
 * patrimonio bruto > 4.500 UVT del año gravable). Se compara contra el
 * patrimonio COMPLETO del renglón 29, no solo contra los inmuebles.
 */
export function obligacionPorPatrimonio(patrimonioBruto, ano = 2025) {
  const uvt = uvtForYear(ano);
  const umbral = UMBRAL_PATRIMONIO_DECLARAR_UVT * uvt;
  const pb = Number(patrimonioBruto) || 0;
  return { obligado: pb > umbral, umbral, uvt, uvtTope: UMBRAL_PATRIMONIO_DECLARAR_UVT, patrimonioBruto: pb, ano };
}

/**
 * Genera el borrador F-210 para un owner persona natural.
 *
 * @param {object} user - User completo
 * @param {object} owner - El owner persona natural
 * @param {object} estimacion - Output de estimarImpuesto(user)
 * @param {number} ano - Año gravable (default 2025)
 * @returns {Array} renglones [{numero, concepto, valor, tipo, ...}]
 */
export function generarBorradorF210(user, owner, estimacion, ano = 2025) {
  if (!owner || owner.type !== "natural") return null;

  const det = estimacion?.detalle?.find(d => d.name === owner.name);
  if (!det) return null;

  // Sin tasa real, los montos en USD quedan fuera del borrador (factor 0) y la
  // pantalla avisa «pendiente de tasa» (NotaTrmDeclaracion). Nunca 4200.
  const trm = trmUsable(user.trm) ?? 0;
  const uvt = uvtForYear(ano);

  // Lectura de overrides persistidos
  const overrides = user?.borradorDeclaracion?.[owner.id]?.[ano] || {};
  const v = (renglon, autoValue) => {
    return overrides[renglon] != null ? Number(overrides[renglon]) : autoValue;
  };

  // ── Datos del motor (ya calculados) ─────────────────────────────────────
  // Motor expone los campos directamente en det, no en det.ingresos
  const ingLaboral = det.ingLaboral || 0;  // sueldos + honorarios brutos
  const ingCapitalTotal = det.ingCapital || 0;
  const ingNoLaboralTotal = det.ingNoLaboral || 0;
  const noConstSalPenSalud = det.noConst || 0;  // pension oblig + salud oblig + SS independ
  const honAnual = det.honorariosBruto || 0;
  const salAnual = ingLaboral - honAnual;  // resto es salario (aproximado)

  // Capital (rendimientos + intereses + dividendos)
  const interesesBanc = det.interesesBancAnual || 0;
  const utilidadFIC = det.utilidadFICAnual || 0;
  const rendGenerico = det.rendimientoGenAnual || 0;
  const dividendosAuto = det.divAnualAutomatico || 0;
  const dividendosManual = det.divAnualManual || 0;
  const componenteInflacExcluido = det.componenteInflacExcluido || 0;

  // Capital total bruto
  const capitalBruto = interesesBanc + utilidadFIC + rendGenerico + dividendosAuto + dividendosManual;

  // No laboral (arrendamientos típicamente)
  const oIng = (user.ingresos || []).filter(i => i.owner === owner.id && i.sim !== false && !i.excluirDeclaracion);
  const ingArriendos = oIng
    .filter(i => i.fiscalCode === "NOL_ARRIENDO_INMUEBLE" || i.fiscalCode === "NOL_ARRIENDO_BIENES_MUEBLES")
    .reduce((s, i) => s + totalAnualItem(i) * (i.moneda === "USD" ? trm : 1), 0);

  // Gastos generales (informativos para la persona natural)
  const totalNoConst = noConstSalPenSalud;

  // Deducciones (motor ya calculó con topes)
  const deducDep = det.deducDep || 0;
  const deducMedicina = det.deducMedicina || 0;
  const deducVivienda = det.deducVivienda || 0;
  const gmfDeducible = det.gmfDeducible || 0;
  const totalDeducciones = det.totalDeducciones || 0;
  const exenta25 = det.exenta25 || 0;
  // Renglón 41: solo aportes REALES a PV + AFC (Egresos AP_TRIB_PV/AP_TRIB_AFC,
  // ya topados por el motor). det.pensionVol/det.afc son la SUGERENCIA de
  // optimización (llenan el espacio del tope Art. 336) y no deben entrar a la
  // renta líquida del borrador: el renglón 90 (det.impBruto) se calcula sin ellos.
  const pvAfcReal = det.aportesDesglose?.pensionVoluntariaManualAnual || 0;

  // Patrimonio (mismo cálculo que F-110)
  const oInv = (user.inv || []).filter(i => i.owner === owner.id && i.sim !== false && !i.excluirDeclaracion);
  const conv = (i) => valorFiscalActivo(i) * (i.moneda === "USD" ? trm : 1);
  const sumaRenglon = (n) => oInv.filter(i => renglonPatrimonioDe(i) === n).reduce((s, i) => s + conv(i), 0);
  const efectivo = sumaRenglon(291);
  const inversionesFinancieras = sumaRenglon(292);
  const propiedades = sumaRenglon(293);
  const otrosActivos = sumaRenglon(294);
  const oDeu = (user.deu || []).filter(d => d.owner === owner.id && d.sim !== false && !d.excluirDeclaracion);
  const { total: pasivos, pendienteTasa: pasivosPendienteTasa } = pasivosRenglon30(oDeu, trmCierreAno(user, ano));
  // Si el usuario escribió el renglón 30 a mano, esa cifra manda y no hay pendiente.
  const r30PendienteTasa = pasivosPendienteTasa && overrides[30] == null;

  // Retenciones e impuesto
  const retefuente = det.retefuenteNat || 0;
  const impBruto = det.impBruto || 0;
  const impuestoNeto = det.impuesto || 0;

  // ═══════════════════════════════════════════════════════════════════════
  // RENGLONES F-210 (ordenados por sección DIAN)
  // ═══════════════════════════════════════════════════════════════════════
  const renglones = [
    // ── PATRIMONIO ────────────────────────────────────────────────────────
    { seccion: "patrimonio", numero: 29, concepto: "Total patrimonio bruto", tipo: "formula", destacado: true,
      calc: (vals) => (vals[291] || 0) + (vals[292] || 0) + (vals[293] || 0) + (vals[294] || 0) },
    { seccion: "patrimonio", numero: 291, concepto: "Efectivo y equivalentes", valor: v(291, efectivo), auto: efectivo, tipo: "editable", fuente: "Activos tipo efectivo o cuenta (saldo al 31-dic)",
      tip: "Acá va el saldo de tus cuentas de ahorro, corriente y similares al 31 de diciembre. Si tienes CDT abierto, no va acá (va abajo en inversiones)." },
    { seccion: "patrimonio", numero: 292, concepto: "Inversiones financieras (CDT, fondos, acciones)", valor: v(292, inversionesFinancieras), auto: inversionesFinancieras, tipo: "editable", fuente: "Activos CDT, bonos, fondos y acciones (valor fiscal)",
      tip: "CDT, fondos de inversión colectiva, acciones bursátiles. Para activos en USD usar TRM del 31-dic." },
    { seccion: "patrimonio", numero: 293, concepto: "Bienes inmuebles y vehículos", valor: v(293, propiedades), auto: propiedades, tipo: "editable", fuente: "Inmuebles al mayor entre costo y avalúo catastral (Art. 277); vehículos al costo",
      tip: "Casa, apartamentos, lotes, vehículos. La DIAN acepta el mayor entre: avalúo catastral o costo fiscal (lo que pagaste + mejoras)." },
    { seccion: "patrimonio", numero: 294, concepto: "Otros activos", valor: v(294, otrosActivos), auto: otrosActivos, tipo: "editable", fuente: "Cripto y demás activos (costo fiscal)",
      tip: "Cuentas por cobrar, joyas, obras de arte valiosas, criptomonedas." },
    { seccion: "patrimonio", numero: 30, concepto: "Total deudas (pasivos)", valor: v(30, pasivos), auto: pasivos, tipo: "editable", fuente: "Deudas cargadas (en USD, a la TRM del 31-dic, Art. 269 ET)",
      tip: "Saldos de hipotecas, préstamos personales, tarjetas de crédito al 31-dic. Las deudas en dólares se pasan a pesos con la TRM del 31-dic del año gravable. Las deudas reducen tu patrimonio líquido.",
      ...(r30PendienteTasa ? { pendienteTasa: true, nota: NOTA_PASIVOS_PENDIENTE_TASA } : {}) },
    { seccion: "patrimonio", numero: 31, concepto: "Total patrimonio líquido", tipo: "formula", destacado: true,
      calc: (vals) => Math.max(0, (vals[29] || 0) - (vals[30] || 0)),
      ...(r30PendienteTasa ? { pendienteTasa: true } : {}) },

    // ── CÉDULA GENERAL: RENTAS DE TRABAJO ────────────────────────────────
    { seccion: "trabajo", numero: 32, concepto: "Salarios y demás rentas laborales", valor: v(32, salAnual), auto: salAnual, tipo: "editable", fuente: "Ingresos tipo Salario (anual)",
      tip: "Tu salario bruto anual + bonificaciones + cesantías + prima. Si te pagan en USD, convierte a TRM promedio del año." },
    { seccion: "trabajo", numero: 33, concepto: "Honorarios y servicios", valor: v(33, honAnual), auto: honAnual, tipo: "editable", fuente: "Ingresos tipo Honorarios",
      tip: "Lo facturado por servicios profesionales independientes. Acá NO van los gastos descontados (eso va en otra línea)." },
    { seccion: "trabajo", numero: 34, concepto: "Total ingresos brutos rentas de trabajo", tipo: "formula",
      calc: (vals) => (vals[32] || 0) + (vals[33] || 0) },
    { seccion: "trabajo", numero: 35, concepto: "Aportes obligatorios pensión + salud (INCRNGO)", valor: v(35, totalNoConst), auto: totalNoConst, tipo: "editable", fuente: "Aportes 4%+4% + SS independiente", articulo: "Art. 56 ET",
      tip: "Los aportes obligatorios de pensión (4%) y salud (4%) NO son ingreso gravable. Si eres independiente, los aportes a SS también." },
    { seccion: "trabajo", numero: 36, concepto: "Costos y gastos procedentes (honorarios)", valor: v(36, det.gastosHonorariosDed || 0), auto: det.gastosHonorariosDed || 0, tipo: "editable", fuente: "Gastos de actividad de honorarios", articulo: "Art. 107 ET",
      tip: "Si eres independiente con costos reales (oficina, servicios, transporte), puedes deducirlos hasta cierto tope. Cuidado: la DIAN audita esto si el % es muy alto." },
    { seccion: "trabajo", numero: 37, concepto: "Renta líquida rentas de trabajo", tipo: "formula",
      calc: (vals) => Math.max(0, (vals[34] || 0) - (vals[35] || 0) - (vals[36] || 0)) },

    // ── DEDUCCIONES Y RENTAS EXENTAS ─────────────────────────────────────
    { seccion: "deducciones", numero: 38, concepto: "Deducción por dependientes", valor: v(38, deducDep), auto: deducDep, tipo: "editable", fuente: "Configurado en perfil del owner", articulo: "Art. 387 ET",
      tip: "Si tienes hijos menores de 23 años, padres dependientes o cónyuge sin ingresos: 10% del salario hasta tope 384 UVT/año (768 UVT si hay discapacidad). Carga esto en el perfil del owner." },
    { seccion: "deducciones", numero: 39, concepto: "Deducción intereses vivienda", valor: v(39, deducVivienda), auto: deducVivienda, tipo: "editable", fuente: "Intereses sobre deuda hipotecaria habitual", articulo: "Art. 119 ET",
      tip: "Intereses pagados en préstamo de vivienda HABITUAL (donde vives). Tope: 1200 UVT/año. Tu casa de descanso o segunda vivienda NO aplica." },
    { seccion: "deducciones", numero: 40, concepto: "Medicina prepagada + seguros salud + médicos", valor: v(40, deducMedicina), auto: deducMedicina, tipo: "editable", fuente: "Gastos categoría Salud + AP_TRIB_SALUD_PREPAGADA", articulo: "Art. 387 ET",
      tip: "Tope conjunto 16 UVT/mes (~$10M/año). Incluye: medicina prepagada, seguros de salud, seguros de vida, gastos médicos no cubiertos por POS." },
    { seccion: "deducciones", numero: 41, concepto: "Aportes voluntarios pensión + AFC", valor: v(41, pvAfcReal), auto: pvAfcReal, tipo: "editable", fuente: "Aportes reales a pensión voluntaria + AFC (Egresos)", articulo: "Art. 126-1 y 126-4 ET",
      tip: `LA PALANCA MÁS PODEROSA. PV y AFC comparten un tope de 30% del ingreso laboral (3.800 UVT, $${Math.round(3800 * uvt).toLocaleString("es-CO")}), y lo que aportes entra al tope conjunto del 40% / ${topeArt336UVT(ano).toLocaleString("es-CO")} UVT (UVT $${uvt.toLocaleString("es-CO")} · AG ${ano}). Cuánto baja tu impuesto depende de tu caso: revísalo con un contador.` },
    { seccion: "deducciones", numero: 42, concepto: "GMF deducible (50%)", valor: v(42, gmfDeducible), auto: gmfDeducible, tipo: "editable", fuente: "Cálculo automático 50% del 4x1000",
      tip: "El 4x1000 que te cobra el banco es deducible al 50%. Cálculo automático sobre tus ingresos." },
    { seccion: "deducciones", numero: 43, concepto: `Total deducciones limitadas (40% / ${topeArt336UVT(ano).toLocaleString("es-CO")} UVT · $${uvt.toLocaleString("es-CO")} AG ${ano})`, tipo: "formula", destacado: true,
      // Art. 336 ET: deducciones + rentas exentas (renglón 44) comparten el tope 40% / 1340 UVT.
      calc: (vals) => Math.min((vals[38] || 0) + (vals[39] || 0) + (vals[40] || 0) + (vals[41] || 0) + (vals[42] || 0), Math.max(0, Math.min((vals[37] || 0) * 0.40, topeArt336UVT(ano) * uvt) - (vals[44] || 0))) },
    { seccion: "deducciones", numero: 44, concepto: "Renta exenta 25% laboral", valor: v(44, exenta25), auto: exenta25, tipo: "editable", fuente: "Cálculo automático Art. 206-10", articulo: "Art. 206-10 ET",
      tip: `Sólo aplica si tienes salarios. 25% de tus ingresos laborales netos quedan exentos, hasta ${topeExenta25UVT(ano)} UVT/año.` },

    // ── CÉDULA DE CAPITAL ─────────────────────────────────────────────────
    { seccion: "capital", numero: 50, concepto: "Intereses y rendimientos financieros", valor: v(50, interesesBanc + rendGenerico), auto: interesesBanc + rendGenerico, tipo: "editable", fuente: "Ingresos CDT, cuentas de ahorro, papeles",
      tip: "CDT, cuentas remuneradas, bonos. Incluye los rendimientos brutos antes de retención." },
    { seccion: "capital", numero: 51, concepto: "Componente inflacionario excluido", valor: v(51, componenteInflacExcluido), auto: componenteInflacExcluido, tipo: "editable", fuente: "Cálculo automático componente inflacionario 2026 (50.88%)", articulo: "Art. 38-39 ET",
      tip: "Este ingreso podría no constituir renta según su naturaleza. Revisa tu caso con un contador." },
    { seccion: "capital", numero: 52, concepto: "Utilidad FIC", valor: v(52, utilidadFIC), auto: utilidadFIC, tipo: "editable", fuente: "Ingresos tipo FIC",
      tip: "Fondos de Inversión Colectiva — la retención se hace a nivel del fondo, no del partícipe." },
    { seccion: "capital", numero: 53, concepto: "Renta líquida cédula de capital", tipo: "formula",
      calc: (vals) => Math.max(0, (vals[50] || 0) + (vals[52] || 0) - (vals[51] || 0)) },

    // ── CÉDULA NO LABORAL ────────────────────────────────────────────────
    { seccion: "noLaboral", numero: 60, concepto: "Arrendamientos de inmuebles", valor: v(60, ingArriendos), auto: ingArriendos, tipo: "editable", fuente: "Ingresos tipo NOL_ARRIENDO_INMUEBLE",
      tip: "Arriendos brutos cobrados durante el año. Si el inquilino retiene 3.5%, esa retención va a la sección Liquidación abajo." },
    { seccion: "noLaboral", numero: 61, concepto: "Otros ingresos no laborales", valor: v(61, 0), auto: 0, tipo: "editable", fuente: "Manual",
      tip: "Indemnizaciones, premios, herencias. La mayoría va a Ganancias Ocasionales (sección aparte)." },
    { seccion: "noLaboral", numero: 62, concepto: "Renta líquida cédula no laboral", tipo: "formula",
      calc: (vals) => Math.max(0, (vals[60] || 0) + (vals[61] || 0)) },

    // ── CÉDULA DE DIVIDENDOS ─────────────────────────────────────────────
    { seccion: "dividendos", numero: 70, concepto: "Dividendos automáticos (sociedades cargadas)", valor: v(70, dividendosAuto), auto: dividendosAuto, tipo: "editable", fuente: "Cálculo automático desde sociedades cargadas",
      tip: "Si tienes sociedades (SAS) cargadas en FINPATHIA, el motor calcula los dividendos que te corresponden automáticamente." },
    { seccion: "dividendos", numero: 71, concepto: "Dividendos manuales", valor: v(71, dividendosManual), auto: dividendosManual, tipo: "editable", fuente: "Ingresos tipo dividendos manuales",
      tip: "Dividendos recibidos de sociedades NO cargadas en FINPATHIA. Tarifa progresiva o 19% según sea no constitutivo o gravado." },
    { seccion: "dividendos", numero: 72, concepto: "Renta líquida cédula dividendos", tipo: "formula",
      calc: (vals) => (vals[70] || 0) + (vals[71] || 0) },

    // ── RENTA LÍQUIDA TOTAL ──────────────────────────────────────────────
    { seccion: "rentaTotal", numero: 80, concepto: "Renta líquida cédula general", tipo: "formula", destacado: true,
      calc: (vals) => Math.max(0, (vals[37] || 0) - (vals[43] || 0) - (vals[44] || 0)) },
    { seccion: "rentaTotal", numero: 81, concepto: "RENTA LÍQUIDA GRAVABLE TOTAL", tipo: "formula", destacado: true,
      calc: (vals) => (vals[80] || 0) + (vals[53] || 0) + (vals[62] || 0) + (vals[72] || 0) },

    // ── IMPUESTO ─────────────────────────────────────────────────────────
    { seccion: "impuesto", numero: 90, concepto: "Impuesto según tabla Art. 241 ET", valor: v(90, impBruto), auto: impBruto, tipo: "editable", fuente: "Tabla progresiva del motor", articulo: "Art. 241 ET",
      tip: "La tabla del Art. 241 es progresiva: 0%, 19%, 28%, 33%, 35%, 37%, 39% según rangos UVT. El motor calcula automáticamente sobre la renta líquida gravable." },
    { seccion: "impuesto", numero: 91, concepto: "TOTAL IMPUESTO A CARGO", tipo: "formula", destacado: true,
      calc: (vals) => (vals[90] || 0) },

    // ── LIQUIDACIÓN ──────────────────────────────────────────────────────
    { seccion: "liquidacion", numero: 100, concepto: "Anticipo año anterior", valor: v(100, 0), auto: 0, tipo: "editable", fuente: "Manual (ver F-210 año anterior)",
      tip: "Si pagaste anticipo en la declaración del año pasado, descontalo acá." },
    { seccion: "liquidacion", numero: 101, concepto: "Saldo a favor año anterior", valor: v(101, 0), auto: 0, tipo: "editable", fuente: "Manual",
      tip: "Si en la declaración anterior tenías saldo a favor sin solicitar devolución." },
    { seccion: "liquidacion", numero: 102, concepto: "Retenciones en la fuente practicadas", valor: v(102, retefuente), auto: retefuente, tipo: "editable", fuente: "Cálculo automático del motor",
      tip: "Lo que te retuvieron durante el año (banco sobre intereses, empleador sobre salario, inquilino sobre arriendo). Esto reduce el saldo final a pagar." },
    { seccion: "liquidacion", numero: 103, concepto: "Anticipo año siguiente", valor: v(103, 0), auto: 0, tipo: "editable", fuente: "Manual", articulo: "Art. 807 ET",
      tip: "Solo aplica si DIAN te lo exige (típicamente cuando saldo a pagar > 41 UVT). El motor lo calculará automáticamente en próxima versión." },
    { seccion: "liquidacion", numero: 110, concepto: "Saldo a pagar / saldo a favor", tipo: "formula", destacado: true,
      calc: (vals) => (vals[91] || 0) - (vals[100] || 0) - (vals[101] || 0) - (vals[102] || 0) + (vals[103] || 0) },
    { seccion: "liquidacion", numero: 112, concepto: "Sanciones", valor: v(112, 0), auto: 0, tipo: "editable", fuente: "Manual",
      tip: "Si presentas extemporáneo o hay corrección, acá van las sanciones calculadas." },
    { seccion: "liquidacion", numero: 113, concepto: "TOTAL SALDO A PAGAR", tipo: "formula", destacado: true,
      calc: (vals) => Math.max(0, (vals[110] || 0)) + (vals[112] || 0) },
    // 1-nov-2026 (fix/saldo-a-favor): cuando retenciones + anticipos superan el
    // impuesto a cargo, el 110 queda negativo y antes no se mostraba en ningún
    // lado. Ahora el saldo a favor tiene su renglón y su nota.
    { seccion: "liquidacion", numero: 114, concepto: "TOTAL SALDO A FAVOR", tipo: "formula", destacado: true,
      formula: "max(0, 100 + 101 + 102 - 91 - 103)",
      tip: "Si te retuvieron (o anticipaste) más que el impuesto a cargo, la diferencia es saldo a favor. Puedes pedir su devolución a la DIAN o imputarlo en la declaración del año siguiente.",
      calc: (vals) => Math.max(0, -(vals[110] || 0)),
      notaDe: notaSaldoAFavorRenglon },
  ];

  const resueltos = resolverRenglones(renglones);
  // Obligación de declarar por patrimonio: contra el renglón 29 completo.
  const r29 = resueltos.find(r => r.numero === 29);
  if (r29) {
    const ob = obligacionPorPatrimonio(r29.valor, ano);
    r29.obligacionDeclarar = ob;
    const fmt = (x) => "$" + Math.round(x).toLocaleString("es-CO");
    r29.nota = ob.obligado
      ? `Tu patrimonio bruto (${fmt(ob.patrimonioBruto)}) supera ${ob.uvtTope.toLocaleString("es-CO")} UVT (${fmt(ob.umbral)} para el año gravable ${ano}): por patrimonio estás obligado a declarar.`
      : `Tu patrimonio bruto (${fmt(ob.patrimonioBruto)}) no supera ${ob.uvtTope.toLocaleString("es-CO")} UVT (${fmt(ob.umbral)} para el año gravable ${ano}). Por patrimonio no estás obligado; revisa también los topes de ingresos, consumos y consignaciones.`;
  }
  return resueltos;
}

/**
 * Recalcula los renglones de fórmula en orden topológico.
 */
export function resolverRenglones(renglones) {
  const valores = {};

  // Pass 1: capturar valores editables
  renglones.forEach(r => {
    if (r.tipo === "editable") {
      valores[r.numero] = Number(r.valor) || 0;
    }
  });

  // Pass 2: calcular fórmulas en orden
  renglones.forEach(r => {
    if (r.tipo === "formula" && typeof r.calc === "function") {
      r.valor = r.calc(valores);
      valores[r.numero] = r.valor;
    }
  });

  return renglones;
}

/**
 * Etiquetas de las secciones F-210 con sus iconos y colores.
 */
export const SECCIONES_F210 = {
  patrimonio: { label: "Patrimonio", icon: "", color: "#3b82f6" },
  trabajo: { label: "Cédula General — Rentas de Trabajo", icon: "", color: "#00c805" },
  deducciones: { label: "Deducciones y Rentas Exentas", icon: "", color: "#3b82f6" },
  capital: { label: "Cédula de Capital", icon: "", color: "#f59e0b" },
  noLaboral: { label: "Cédula No Laboral", icon: "", color: "#94a3b8" },
  dividendos: { label: "Cédula de Dividendos", icon: "", color: "#f59e0b" },
  rentaTotal: { label: "Renta Líquida Total", icon: "", color: "#ff5000" },
  impuesto: { label: "Impuesto", icon: "", color: "#ff5000" },
  liquidacion: { label: "Liquidación Privada", icon: "", color: "#94a3b8" },
};