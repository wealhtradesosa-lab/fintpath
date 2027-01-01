// ════════════════════════════════════════════════════════════════════════════
// Nómina de un empleado (29-dic-2026).
//
// Santiago: «al poner la nómina de un empleado pongo el salario, el sistema
// calcula porcentualmente los parafiscales; uno pone el valor de la liquidación
// anual si la hace cada año, y que estén estimadas las primas y cuándo se paga
// cada una». No se calculan liquidaciones: ese valor lo escribe el usuario.
//
// Se pide el salario BÁSICO (el del contrato): el neto cambia con préstamos,
// embargos o el Fondo de Solidaridad, y partir de él daría un costo errado.
//
// Fuentes:
// - Salario mínimo y auxilio de transporte 2026: Decreto 1469 y 1470 de 2025
//   ($1.750.905 y $249.095). 2027: decretos del 23-dic-2026 ($1.927.746 y $294.254).
// - Aportes del empleador: pensión 12 % (Ley 100), caja 4 % (Ley 21 de 1982),
//   ARL según la clase de riesgo (Decreto 1772 de 1994, tarifa mínima de cada clase).
// - Exoneración de salud 8,5 %, SENA 2 % e ICBF 3 % (Art. 114-1 ET): hasta 2026
//   para salarios menores de 10 mínimos; desde 2027 solo hasta 3 mínimos
//   (Ley 2646 de 2026). Aplica a sociedades y a personas naturales con 2 o más
//   empleados: por eso es un interruptor.
// - Prima de servicios (Art. 306 CST): medio salario por semestre, a más tardar
//   el 30 de junio y el 20 de diciembre. Base: salario + auxilio de transporte.
// - Aportes del empleado: salud 4 %, pensión 4 % y Fondo de Solidaridad
//   Pensional desde 4 mínimos (1 %, y de 1,2 % a 2 % desde 16, con pctFSP) — solo para mostrar el neto.
// ════════════════════════════════════════════════════════════════════════════

import { pctFSP } from "./pensionColpensiones.js";

export const SMMLV_POR_AÑO = { 2026: 1750905, 2027: 1927746 };
export const AUXILIO_TRANSPORTE_POR_AÑO = { 2026: 249095, 2027: 294254 };
export const ARL_POR_CLASE = { 1: 0.00522, 2: 0.01044, 3: 0.02436, 4: 0.0435, 5: 0.0696 };

const num = (v) => Math.max(0, Number(v) || 0);
// Año con valor conocido más cercano (no inventar el mínimo de un año sin decreto).
const delAño = (tabla, año) => {
  const ys = Object.keys(tabla).map(Number).sort((a, b) => a - b);
  const y = Number(año) || ys[ys.length - 1];
  const cerca = ys.reduce((best, x) => (Math.abs(x - y) < Math.abs(best - y) ? x : best), ys[0]);
  return tabla[cerca];
};
export const smmlvDe = (año) => delAño(SMMLV_POR_AÑO, año);
export const auxilioTransporteDe = (año) => delAño(AUXILIO_TRANSPORTE_POR_AÑO, año);
/** Tope (en salarios mínimos) para la exoneración de salud, SENA e ICBF. */
export const topeExoneracionSMMLV = (año) => (Number(año) >= 2027 ? 3 : 10);

export const MESES_PRIMA = [6, 12];
export const nominaActiva = (n) => !!n && num(n.salarioBasico) > 0;

/**
 * Costo de un empleado en un año.
 * @param {object} n { salarioBasico, claseRiesgo (1-5), exonerado (bool, por defecto true), auxilio ("auto" | "si" | "no"),
 *                     liquidacionAnual, mesLiquidacion (1-12, por defecto 12) }
 * @param {number} año
 */
export function costoNomina(n, año) {
  const basico = num(n?.salarioBasico);
  const smmlv = smmlvDe(año);
  // 29-dic-2026 (Santiago: «opción de quitar o poner auxilio de transporte»). auxilio: "auto" (por
  // defecto: hasta 2 mínimos), "si" o "no" (p. ej. el mayordomo que vive en la finca no tiene derecho).
  const modoAux = n?.auxilio === "si" || n?.auxilio === "no" ? n.auxilio : "auto";
  const auxilio = basico <= 0 || modoAux === "no" ? 0 : modoAux === "si" || basico <= 2 * smmlv ? auxilioTransporteDe(año) : 0;
  const arlTasa = ARL_POR_CLASE[Number(n?.claseRiesgo)] ?? ARL_POR_CLASE[1];
  const puedeExonerar = n?.exonerado !== false;
  const bajoTope = Number(año) >= 2027 ? basico <= topeExoneracionSMMLV(año) * smmlv : basico < topeExoneracionSMMLV(año) * smmlv;
  const exonerado = puedeExonerar && bajoTope;
  const aportes = {
    pension: basico * 0.12,
    caja: basico * 0.04,
    arl: basico * arlTasa,
    salud: exonerado ? 0 : basico * 0.085,
    sena: exonerado ? 0 : basico * 0.02,
    icbf: exonerado ? 0 : basico * 0.03,
  };
  const totalAportes = Object.values(aportes).reduce((a, b) => a + b, 0);
  const fsp = pctFSP(basico / smmlv); // tabla graduada del Fondo de Solidaridad (lib/pensionColpensiones.js)
  const neto = basico * (1 - 0.08 - fsp) + auxilio;
  const mensual = basico + auxilio + totalAportes;
  const prima = (basico + auxilio) / 2;
  const liquidacion = num(n?.liquidacionAnual);
  const mesLiquidacion = Math.min(12, Math.max(1, Number(n?.mesLiquidacion) || 12));
  const montos = Array.from({ length: 12 }, (_, i) => {
    const mes = i + 1;
    let v = mensual;
    if (MESES_PRIMA.includes(mes)) v += prima;
    if (liquidacion > 0 && mes === mesLiquidacion) v += liquidacion;
    return Math.round(v);
  });
  return {
    año: Number(año), basico, auxilio, arlTasa, exonerado, puedeExonerar, aportes, totalAportes, fsp, neto,
    mensual, prima, liquidacion, mesLiquidacion, montos, total: montos.reduce((a, b) => a + b, 0),
  };
}
