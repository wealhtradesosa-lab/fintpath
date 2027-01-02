// ═══════════════════════════════════════════════════════════════════════════
// FlujoAnual — Vista de 12 meses del cash flow (Fase 3 flujo anual)
//
// Motivación (Santiago 18-jul-2026):
//   "Uno saber cómo se comporta el año es clave. Qué mes es de mucho gasto,
//   cuál es el mes con más flujo".
//
// Este módulo responde exactamente esa pregunta con:
//   1. Gráfico de barras agrupadas: 12 meses × [ingresos verde, egresos rojo]
//      + línea del cash flow por mes
//   2. Cards de highlights: mejor mes, peor mes, volatilidad, positivos/negativos
//   3. Tabla de detalle por mes con overflow scroll
//   4. Alertas próximas: próximo pico o valle en el año
//
// Modelo mental:
//   Reutiliza el motor `flowHelpers` (montoDelMes por ítem) para calcular
//   exactamente lo que pesa cada mes. Los items mensuales pesan los 12
//   meses; los no-mensuales solo en su mes de pago (y solo si NO están
//   marcados como pagados).
// ═══════════════════════════════════════════════════════════════════════════

import { fmtNumEs, fmtPctEs, fmtVolatilidadTextoEs, fmtPlataEs } from "../lib/formato.js";
import { tx, esUS, esEN, plata, plataCorta, pct as pctR, num as numR, nombreMes } from "../lib/region.js";
import { nombreCategoria } from "../lib/infografia.js";
import { useState, useMemo, useEffect } from "react";
import VentasDelAnio from "./VentasDelAnio.jsx";
import { sinMarcasDeLectura, paraLeerElAnio } from "../lib/lecturaDelAnio.js";
import { useRole, guardEdit } from "../lib/RoleContext.jsx";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  CartesianGrid, Legend, Line, ComposedChart, ReferenceLine,
  PieChart, Pie, Cell
} from "recharts";
import PageHeader from "./PageHeader";
import { montoDelMes, MESES, getMesActual, montoPromedioMensual, getFrecuencia, estaPagadoEnAño, getMesPago, FRECUENCIAS, getMonto, rangoEfectivo, fueraDeAnios, ultimoMesPorFin } from "../lib/flowHelpers.js";
import { estimarImpuestoReferente, calibracionReferente, saldoImpuestoDelMes } from "../lib/impuestoReferente";
import { ChartTooltip, sinCorte, MARGEN_EJE } from "../lib/chartTheme.jsx";
import Disclaimer from "./Disclaimer.jsx";
import { composicionMes } from "../lib/composicionMes.js";
import { extrasIngresoDelMes } from "../lib/ingresosExtra.js";
import { aportesInversionDelMes } from "../lib/aportesInversion.js";
import { mesesQueCae, textoFrenteAlPromedio } from "../lib/frenteAlPromedio.js";
import { cuotaDeudaDelMes, retencionDelMes, gastoDelMes, deudaViva, fxDe } from "../lib/flujoMes.js";

const T = {
  bg: "var(--fp-bg)", bg2: "var(--fp-card)", bg3: "var(--fp-raised)", bg4: "var(--fp-raised)",
  card: "var(--fp-card)", border: "rgba(var(--fp-ink),0.06)",
  txt: "var(--fp-txt)", txt2: "var(--fp-txt2)", txt3: "var(--fp-txt3)",
  gn: "#00c805", gnD: "rgba(0,200,5,0.1)",
  rd: "#ff5000", rdD: "rgba(255,80,0,0.08)",
  bl: "#3b82f6", pr: "#3b82f6", or: "#f59e0b", gd: "#f59e0b",
};

// 3-nov-2026: en EE. UU. dólares con formato de EE. UU. (region.js); en Colombia, igual que antes.
const fm = (n) => (esUS() ? plata(n) : "$" + Math.round(n || 0).toLocaleString("es-CO"));
const fmMonto = (n) => (esUS() ? plata(n) : "$" + Math.round(n || 0).toLocaleString("es-CO"));
const fmPct = (n, d) => (esUS() ? pctR(n, d) : fmtPctEs(n, d));
const fmVol = (v) => {
  if (!esUS() && !esEN()) return fmtVolatilidadTextoEs(v);
  const a = Math.abs(Number(v) || 0);
  if (a > 1) return tx("más de ±100 % del promedio", "over ±100% of average");
  return tx("±", "±") + (esUS() ? numR(a * 100, 0) + "%" : fmtNumEs(a * 100, 0) + " %") + tx(" del promedio", " of average");
};
// Nombre visible de una categoría (las llaves se guardan en español).
const nomCat = (n) => {
  if (n === "Cuotas de deudas") return tx("Cuotas de deudas", "Debt payments");
  if (n === "Impuesto de renta") return esUS() ? tx("Impuestos estimados", "Estimated taxes") : tx("Impuesto de renta", "Income tax");
  const ING = { Salario: "Salary", Arriendo: "Rent", Dividendos: "Dividends", Rendimiento: "Interest", "Intereses bancarios": "Interest", Pensión: "Pension", "Inversión": "Investment" };
  return ING[n] ? tx(n, ING[n]) : nombreCategoria(n);
};
const nomFrecuencia = (v, l) => tx(l, { mensual: "Monthly", variable: "Variable", anual: "Yearly", trimestral: "Quarterly", semestral: "Twice a year", unico: "One-time" }[v] || l);
const fmShortCO = (n) => fmtPlataEs(n);
const fmShort = (n) => (esUS() ? plataCorta(n) : fmShortCO(n));

/**
 * @param añoFijo        un año que ya pasó, para «Años anteriores» (lib/aniosAnteriores.js): el año no se puede cambiar, no
 *                       hay nada «próximo» ni «de este mes» y las decisiones con el capital son solo para ver
 * @param impuestoFijo   el impuesto de ese año ya calculado ({ retencionAnual, saldoPorMes[12] }): no se calcula aquí
 * @param cabeza         lo que va debajo del título (en «Años anteriores», el aviso de si el año está guardado)
 * @param alAñoAnterior  (año) => ¿lo abrió? · la flecha ◀ del año en curso lleva a «Años anteriores» en vez de calcular
 *                       aquí el año pasado; si devuelve false (ese año no está en el menú), se calcula aquí como antes
 */
export default function FlujoAnual({ user: userDelAnio, trm = 4200, isEN = false, onCapital = null, añoInicial = null, alAbrirEnAño = null, añoFijo = null, impuestoFijo = null, cabeza = null, alAñoAnterior = null }) {
  // 01-sep-2026: esta sección se le mostraba entera en español a los usuarios
  // de Estados Unidos. Son 18 cadenas; se traducen con un diccionario local en
  // vez de un sistema de i18n, que sería sobreingeniería para este tamaño.
  // 3-nov-2026: el idioma sale de la sesión (region.js); el prop isEN se conserva por compatibilidad.
  isEN = esEN();
  const L = {
    titulo: tx("Detalle anual", "Annual Detail"), ingresos: tx("Ingresos", "Income"), aportes: tx("Aportes", "Contributions"),
    gastosFam: tx("Gastos fam.", "Household"), cuotas: tx("Cuotas cr\u00e9ditos", "Loan payments"),
    impuesto: esUS() ? tx("Impuestos est.", "Est. taxes") : tx("Impuesto", "Tax"),
    egresos: tx("Egresos", "Outflows"), cashflow: "Cash Flow", saldo: tx("Saldo acum.", "Cum. balance"),
    mes: tx("Mes", "Month"), alta: tx("Alta", "High"), baja: tx("Baja", "Low"), media: tx("Media", "Avg"), otros: tx("Otros", "Other"),
    pagado: tx("Pagado", "Paid"), proximoMes: tx("Pr\u00f3ximo mes", "Next month"),
    sePagaEsteMes: tx("SE PAGA ESTE MES", "DUE THIS MONTH"), vencido: tx("VENCIDO", "OVERDUE"),
  };
  const { año: añoDefault, mes: mesActualHoy } = getMesActual();
  // Abre en el año en curso, salvo que se llegue desde algo de otro año (`añoInicial`: vale para esa sola entrada).
  const [añoElegido, setAño] = useState(() => (Number(añoInicial) > 0 ? Number(añoInicial) : añoDefault));
  // 1-ene-2027: «Años anteriores» pinta aquí un año que ya pasó, con los datos y el impuesto de su copia guardada.
  const cerrado = Number(añoFijo) > 2000;
  const año = cerrado ? Math.round(Number(añoFijo)) : añoElegido;
  useEffect(() => { if (añoInicial != null && alAbrirEnAño) alAbrirEnAño(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const { role } = useRole();
  // 1-ene-2027: lo que llega es la lectura del año en curso (lib/lecturaDelAnio.js). Si aquí se mira otro año, se lee para
  // ese año: lo que inviertes con el capital de una venta paga desde su mes en su año y los 12 meses en los siguientes.
  const user = useMemo(() => (año === añoDefault ? userDelAnio : paraLeerElAnio(userDelAnio, año)), [userDelAnio, año, añoDefault]);
  // 27-sep-2026 (Santiago: "no sé por qué mayo en mi cuenta tuvo un pico
  // positivo tan bueno, qué fue lo diferente"). El gráfico mostraba la FORMA
  // del año pero no explicaba ningún mes: para entender un pico había que
  // salir a Ingresos y a Egresos y reconstruirlo a mano.
  const [mesDetalle, setMesDetalle] = useState(null);
  const [verTodoMes, setVerTodoMes] = useState(false);

  // ─── El impuesto del año: las retenciones (salen cada mes) y el saldo de la declaración (en el mes de cada titular) ───
  // 1-ene-2027: el impuesto se estima con tus datos sin las marcas de la lectura del año (lib/lecturaDelAnio.js), igual que
  // en el Dashboard y en Impuestos: así el saldo de fin de año de aquí es el mismo «Quedará» de allá.
  // Un año que ya pasó trae su impuesto calculado al cierre (`impuestoFijo`): calcularlo hoy lo haría con los ingresos, la
  // declaración de referencia y las reglas de este año.
  const impuestoDelAño = useMemo(() => {
    if (impuestoFijo) {
      const porMes = Array.from({ length: 12 }, (_, i) => Number(impuestoFijo.saldoPorMes && impuestoFijo.saldoPorMes[i]) || 0);
      return { retencionAnual: Number(impuestoFijo.retencionAnual) || 0, saldoDelMes: (mes) => porMes[mes - 1] || 0 };
    }
    const paraImpuesto = sinMarcasDeLectura(user);
    const taxData = estimarImpuestoReferente(paraImpuesto, calibracionReferente(paraImpuesto, { modo: "actual" }));
    let retencionAnual = 0;
    (taxData?.detalle || []).forEach(td => { retencionAnual += (td.reteN || 0); });
    return { retencionAnual, saldoDelMes: (mes) => saldoImpuestoDelMes(taxData?.detalle, user?.owners, mes) };
  }, [impuestoFijo, user]);

  // ─── Motor: calcular ingresos/egresos/cash flow por cada mes ──────────
  const datosMensuales = useMemo(() => {
    const trmR = trm || 4200;
    const ingresos = user?.ingresos || [];
    const gastos = user?.gas || user?.gastos || {};
    const deudas = user?.deu || user?.deudas || [];

    // Impuestos y retención (constantes al mes, anualizados ÷ 12)
    const retencionAnual = impuestoDelAño.retencionAnual;
    // El saldo de la declaración no se paga cada mes: sale de un golpe en el mes que le toca a cada titular.
    const impuestoNetoEnMes = (mes) => Math.round(impuestoDelAño.saldoDelMes(mes));

    // 14-nov-2026 — Mismas reglas que el simulador (lib/flujoMes.js). Antes la
    // cuota era fija los 12 meses (ignoraba la frecuencia variable, donde se
    // cargan los abonos: el abono de $45M a Deepal no aparecía) y la retención
    // era pareja (en el simulador sigue al ingreso del mes).
    const deudasVivas = deudas.filter(deudaViva);
    const cuotaDeudasEnMes = (mes) => deudasVivas.reduce((s, d) => s + cuotaDeudaDelMes(d, d.pago || d.pg || 0, año, mes, trmR), 0);
    const ingresoDe = (ing, mes) => montoDelMes({ ...ing, mensual: (Number(ing.mensual) || 0) * (ing.moneda === "USD" ? trmR : 1) }, año, mes)
      + extrasIngresoDelMes(ing, año, mes, trmR); // 14-nov-2026: ingresos únicos
    const ingresosPorMes = Array.from({ length: 12 }, (_, i) =>
      ingresos.reduce((t, ing) => (ing.sim === false ? t : t + ingresoDe(ing, i + 1)), 0));
    const brutoRef = ingresosPorMes.reduce((t, x) => t + x, 0) / 12;
    const retencionRef = retencionAnual / 12;

    // Para cada mes del año, calcular ingresos y gastos
    return Array.from({ length: 12 }, (_, i) => {
      const mes = i + 1;

      // Ingresos del mes (respeta frecuencia + mes de pago + estado pagado)
      const ingresosMes = ingresosPorMes[i];

      // Gastos del mes: aportes obligatorios + gastos familiares
      let aportesObligatorios = 0;
      let gastosFamiliares = 0;
      Object.entries(gastos).forEach(([cat, items]) => {
        (items || []).forEach(g => {
          if (g.sim === false) return;
          const monto = gastoDelMes(g, año, mes, trmR);
          if (cat === "Seguridad Social") aportesObligatorios += monto;
          else gastosFamiliares += monto;
        });
      });

      const cuotasDeudasMes = cuotaDeudasEnMes(mes);
      const retencionMes = retencionDelMes(ingresosMes, brutoRef, retencionRef);
      const disponible = ingresosMes - retencionMes;
      const impuestoNetoMes = impuestoNetoEnMes(mes);
      const inversionesMes = aportesInversionDelMes(user, año, mes, trmR).total;
      const egresosMes = aportesObligatorios + gastosFamiliares + cuotasDeudasMes + impuestoNetoMes + inversionesMes;
      const cashFlow = disponible - egresosMes;

      return {
        mes,
        mesLabel: tx(MESES.find(m => m.v === mes)?.l.slice(0, 3) || "", nombreMes(mes, true)),
        mesLabelFull: tx(MESES.find(m => m.v === mes)?.l || "", nombreMes(mes)),
        ingresos: ingresosMes,
        egresos: egresosMes,
        cashFlow,
        // Desglose de egresos para tooltip
        aportesObligatorios,
        gastosFamiliares,
        cuotasDeudas: cuotasDeudasMes,
        impuestoNeto: impuestoNetoMes,
        inversiones: inversionesMes,
        retencion: retencionMes,
        disponible,
        // Meta info
        esMesActual: (año === añoDefault && mes === mesActualHoy),
      };
    });
  }, [user, trm, año, añoDefault, mesActualHoy, impuestoDelAño]);

  // ─── Highlights del año ────────────────────────────────────────────
  // ─── Qué hizo distinto a un mes ──────────────────────────────────────
  // Compara cada concepto contra su propio promedio mensual y devuelve los que
  // se movieron. No es "cuánto pesó", es "cuánto se salió de lo típico", que es
  // la pregunta que uno se hace al ver un pico.
  //
  // Dos reglas heredadas del simulador, aprendidas a golpes:
  //  1. Un concepto FUERA DE SU VIGENCIA no se reporta. Un arriendo que empieza
  //     en octubre no le "quitó" plata a mayo: simplemente no existía. Listarlo
  //     como faltante hace desconfiar de toda la lista.
  //  2. En gastos el signo se invierte: gastar MÁS que lo típico empuja el mes
  //     hacia abajo, aunque el delta del gasto sea positivo.
  const detalleMes = useMemo(() => {
    if (!mesDetalle) return null;
    const trmR = trm || 4200;
    const mes = mesDetalle;
    // rangoEfectivo y no el declarado: en un item variable la vigencia suele
    // quedar en enero–diciembre aunque los montos cubran solo unos meses, y
    // entonces un ingreso que arranca en septiembre se reportaba como un
    // faltante de mayo.
    // 2-ene-2027: la vigencia y lo típico se calculan para el año que se está mirando, no para el año en curso: el detalle
    // de un mes de un año que ya pasó (o de uno que no ha llegado) decía cosas de otro año.
    const fueraDeVigencia = (it) => {
      const { desde, hasta } = rangoEfectivo(it, año);
      return mes < desde || mes > hasta;
    };
    const movs = [];
    // 1-ene-2027: en cuántos meses del año cae de verdad cada concepto (mesesQueCae, lib/frenteAlPromedio.js). El renglón lo
    // dice: «se paga 8 meses del año».

    (user?.ingresos || []).forEach((ing) => {
      if (ing.sim === false || fueraDeVigencia(ing)) return;
      const base = { ...ing, mensual: (Number(ing.mensual) || 0) * (ing.moneda === "USD" ? trmR : 1) };
      const delM = montoDelMes(base, año, mes);
      const tipico = montoPromedioMensual(base, año);
      if (Math.round(delM - tipico) !== 0) {
        const r = rangoEfectivo(ing, año);
        movs.push({ nombre: ing.nombre || ing.fuente || L.ingresos, tipo: "ingreso",
                    monto: delM, tipico, efecto: delM - tipico,
                    mesesActivos: Math.max(0, r.hasta - r.desde + 1), mesesQueCae: mesesQueCae((k) => montoDelMes(base, año, k)) });
      }
    });

    Object.entries(user?.gas || user?.gastos || {}).forEach(([cat, items]) => {
      (items || []).forEach((g) => {
        if (g.sim === false || fueraDeVigencia(g)) return;
        const delM = gastoDelMes(g, año, mes, trmR);
        const tipico = montoPromedioMensual(g, año) * fxDe(g, trmR);
        if (Math.round(delM - tipico) !== 0) {
          const r = rangoEfectivo(g, año);
          movs.push({ nombre: g.c || cat, tipo: "gasto", cat,
                      monto: delM, tipico, efecto: -(delM - tipico),
                      mesesActivos: Math.max(0, r.hasta - r.desde + 1), mesesQueCae: mesesQueCae((k) => gastoDelMes(g, año, k, trmR)) });
        }
      });
    });

    // Cuotas: mismo cálculo del flujo (lib/flujoMes.js): respeta frecuencia
    // variable (abonos), vigencia y moneda. Lo típico = promedio de los 12 meses.
    (user?.deu || user?.deudas || []).forEach((d) => {
      if (!deudaViva(d)) return;
      const base = d.pago || d.pg || 0;
      const meses = Array.from({ length: 12 }, (_, i) => cuotaDeudaDelMes(d, base, año, i + 1, trmR));
      const delM = meses[mes - 1];
      const tipico = meses.reduce((t, x) => t + x, 0) / 12;
      if (Math.round(delM - tipico) !== 0) {
        movs.push({ nombre: d.n || d.nombre || L.cuotas, tipo: "cuota",
                    monto: delM, tipico, efecto: -(delM - tipico),
                    mesesActivos: meses.filter((x) => Math.round(x) !== 0).length, mesesQueCae: meses.filter((x) => Math.round(x) !== 0).length });
      }
    });

    // 27-sep-2026 (Santiago: "es confuso, Puerto Madero tuvo renta corta hasta
    // sept y renta tradicional de sept en adelante").
    //
    // Terminar NO es lo mismo que faltar. Un concepto que se acabó el mes
    // pasado sí cambió este mes —ya no entra esa plata— pero puntuarlo como un
    // faltante contra el promedio de 12 meses es aritmética equivocada: ese
    // promedio viene diluido por los meses en que el concepto no existía.
    // El dato útil no es un número, es el HECHO: esto empezó, esto terminó.
    //
    // En el caso de Puerto Madero son dos conceptos distintos sobre el mismo
    // activo relevándose. Nombrarlos juntos explica el mes; dos líneas sueltas,
    // una restando y otra sumando, no.
    const transiciones = [];
    const mirarTransicion = (it, tipo, nombre) => {
      if (it?.sim === false) return;
      const { desde, hasta } = rangoEfectivo(it, año);
      if (hasta < desde) return;                       // nunca tuvo vida
      if (desde === mes && mes !== 1) transiciones.push({ nombre, tipo, evento: "empieza" });
      else if (hasta === mes - 1) transiciones.push({ nombre, tipo, evento: "termino" });
      else if (hasta === mes && mes !== 12) transiciones.push({ nombre, tipo, evento: "ultimo" });
    };
    (user?.ingresos || []).forEach((i) => mirarTransicion(i, "ingreso", i.nombre || i.fuente || L.ingresos));
    Object.entries(user?.gas || user?.gastos || {}).forEach(([cat, items]) =>
      (items || []).forEach((g) => mirarTransicion(g, "gasto", g.c || cat)));
    (user?.deu || user?.deudas || []).forEach((d) => {
      if ((d.mt || 0) <= 0) return;
      mirarTransicion(d, "cuota", d.n || d.nombre || L.cuotas);
    });

    movs.sort((a, b) => Math.abs(b.efecto) - Math.abs(a.efecto));
    const dato = datosMensuales.find((d) => d.mes === mes);
    const promedioCF = datosMensuales.reduce((s, d) => s + d.cashFlow, 0) / 12;
    return {
      mes, dato, transiciones,
      comp: composicionMes({ user, año, mes, trm: trmR }),
      contraPromedio: (dato?.cashFlow || 0) - promedioCF,
      suben: movs.filter((m) => m.efecto > 0),
      bajan: movs.filter((m) => m.efecto < 0),
    };
  }, [mesDetalle, user, trm, año, datosMensuales, L.ingresos, L.cuotas]);

  const hayInv = datosMensuales.some((d) => Math.round(d.inversiones || 0) > 0);
  const highlights = useMemo(() => {
    const cashFlows = datosMensuales.map(d => d.cashFlow);
    const promedio = cashFlows.reduce((s, c) => s + c, 0) / 12;

    // Mejor y peor mes
    const mejorMes = datosMensuales.reduce((best, d) => d.cashFlow > best.cashFlow ? d : best, datosMensuales[0]);
    const peorMes = datosMensuales.reduce((worst, d) => d.cashFlow < worst.cashFlow ? d : worst, datosMensuales[0]);

    // Volatilidad (desviación estándar)
    const variance = cashFlows.reduce((s, c) => s + Math.pow(c - promedio, 2), 0) / 12;
    const stdev = Math.sqrt(variance);
    const volatilidadPct = promedio !== 0 ? Math.abs(stdev / promedio) : 0;

    // Meses positivos/negativos
    const positivos = datosMensuales.filter(d => d.cashFlow >= 0).length;
    const negativos = 12 - positivos;

    // Próximo pico/valle (a partir del mes actual, si el año es el actual)
    let proximoValle = null;
    let proximoPico = null;
    if (año === añoDefault) {
      const restantes = datosMensuales.filter(d => d.mes >= mesActualHoy);
      if (restantes.length > 0) {
        proximoValle = restantes.reduce((worst, d) => d.cashFlow < worst.cashFlow ? d : worst, restantes[0]);
        proximoPico = restantes.reduce((best, d) => d.cashFlow > best.cashFlow ? d : best, restantes[0]);
      }
    }

    // Saldo acumulado a lo largo del año
    let saldoCorrido = 0;
    const saldoAcumulado = datosMensuales.map(d => {
      saldoCorrido += d.cashFlow;
      return { mes: d.mes, mesLabel: d.mesLabel, saldo: saldoCorrido };
    });

    return {
      promedio,
      mejorMes,
      peorMes,
      volatilidadPct,
      volatilidadLabel: volatilidadPct < 0.15 ? L.baja : volatilidadPct < 0.4 ? L.media : L.alta,
      volatilidadColor: volatilidadPct < 0.15 ? T.gn : volatilidadPct < 0.4 ? T.gd : T.or,
      positivos,
      negativos,
      proximoValle,
      proximoPico,
      saldoFinAño: saldoAcumulado[11]?.saldo || 0,
      saldoAcumulado,
    };
  }, [datosMensuales, año, añoDefault, mesActualHoy]);

  // ─── Composición del año por categoría (18-jul-2026 noche) ──────────
  // Santiago: "sería bueno ver una gráfica de cómo están compuestos los
  // ingresos y los gastos en % y valor".
  // Calcula el TOTAL anual por categoría para pintar 2 donut charts.
  const composicion = useMemo(() => {
    const trmR = trm || 4200;
    const ingresos = user?.ingresos || [];
    const gastos = user?.gas || user?.gastos || {};
    const deudas = user?.deu || user?.deudas || [];

    // Impuestos anualizados (el mismo cálculo del mes a mes: `impuestoDelAño`).
    // Por titular y en los meses en que se paga, igual que la tabla mes a mes.
    let impuestoNetoAnual = 0;
    for (let m = 1; m <= 12; m++) impuestoNetoAnual += impuestoDelAño.saldoDelMes(m);

    // ─── INGRESOS por categoría ─────────────────────────────────
    const ingresosPorCat = {};
    ingresos.forEach(ing => {
      if (ing.sim === false) return;
      const cat = ing.categoria || L.otros;
      // Sumar los 12 meses del año usando el motor (respeta variable, vigencia, etc)
      const montoBase = (Number(ing.mensual) || 0) * (ing.moneda === "USD" ? trmR : 1);
      let totalAño = 0;
      for (let m = 1; m <= 12; m++) {
        totalAño += montoDelMes({ ...ing, mensual: montoBase }, año, m) + extrasIngresoDelMes(ing, año, m, trmR);
      }
      if (totalAño > 0) ingresosPorCat[cat] = (ingresosPorCat[cat] || 0) + totalAño;
    });

    // ─── EGRESOS por categoría ────────────────────────────────
    const egresosPorCat = {};
    Object.entries(gastos).forEach(([cat, items]) => {
      (items || []).forEach(g => {
        if (g.sim === false) return;
        let totalAño = 0;
        for (let m = 1; m <= 12; m++) {
          totalAño += gastoDelMes(g, año, m, trmR);
        }
        if (totalAño > 0) egresosPorCat[cat] = (egresosPorCat[cat] || 0) + totalAño;
      });
    });

    // Cuotas de deudas (agrupadas en una categoría).
    // 27-sep-2026 — Mismo defecto que arriba, y acá pesaba más: multiplicar la
    // cuota por 12 le cobra el año entero a una deuda que corre medio año. Una
    // cuota de $2,5M vigente hasta septiembre inflaba la categoría en $7,5M.
    // 14-nov-2026: la suma de los 12 meses del mismo cálculo (abonos incluidos).
    let cuotasAnual = 0;
    deudas.filter(deudaViva).forEach((d) => {
      for (let m = 1; m <= 12; m++) cuotasAnual += cuotaDeudaDelMes(d, d.pago || d.pg || 0, año, m, trmR);
    });
    if (cuotasAnual > 0) egresosPorCat["Cuotas de deudas"] = cuotasAnual;
    let invAnual = 0;
    for (let m = 1; m <= 12; m++) invAnual += aportesInversionDelMes(user, año, m, trmR).total;
    if (invAnual > 0) egresosPorCat["Aportes a inversiones"] = invAnual;

    // Impuesto neto (después de retención) como categoría separada
    if (impuestoNetoAnual > 0) egresosPorCat["Impuesto de renta"] = impuestoNetoAnual;

    // ─── Formato para PieChart ───────────────────────────────────
    // Paleta de colores diferenciada por categoría (rotan si hay muchas)
    const paletaIng = ["#00c805", "#00a804", "#3ddc45", "#86efac", "#bbf7d0", "#059669", "#00c805", "#34d399"];
    const paletaEgr = ["#ff5000", "#e64800", "#ff7a3d", "#fca5a5", "#fecaca", "#cc4000", "#f59e0b", "#fbbf24", "#fdba74"];

    const totalIng = Object.values(ingresosPorCat).reduce((s, v) => s + v, 0);
    const totalEgr = Object.values(egresosPorCat).reduce((s, v) => s + v, 0);

    const dataIngresos = Object.entries(ingresosPorCat)
      .sort((a, b) => b[1] - a[1]) // orden descendente por valor
      .map(([name, value], i) => ({
        name,
        value,
        pct: totalIng > 0 ? (value / totalIng) * 100 : 0,
        color: paletaIng[i % paletaIng.length],
      }));

    const dataEgresos = Object.entries(egresosPorCat)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value], i) => ({
        name,
        value,
        pct: totalEgr > 0 ? (value / totalEgr) * 100 : 0,
        color: paletaEgr[i % paletaEgr.length],
      }));

    return { dataIngresos, dataEgresos, totalIng, totalEgr };
  }, [user, trm, año, impuestoDelAño]);

  // ─── Custom tooltip del gráfico ────────────────────────────────────
  const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload || !payload.length) return null;
    const d = datosMensuales.find(x => x.mesLabel === label);
    if (!d) return null;
    return (
      <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 10, padding: "12px 14px", boxShadow: "0 8px 24px rgba(0,0,0,0.5)", minWidth: 220 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: T.txt, marginBottom: 8 }}>
          {d.mesLabelFull} {año}{d.esMesActual ? tx(" (actual)", " (current)") : ""}
        </div>
        <div style={{ fontSize: 12, color: T.txt2, display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
          <span style={{ color: T.gn }}>▲ {L.ingresos}</span>
          <span style={{ fontFamily: "monospace", fontWeight: 600 }}>{fm(d.ingresos)}</span>
        </div>
        <div style={{ fontSize: 12, color: T.txt2, display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
          <span style={{ color: T.rd }}>▼ {L.egresos}</span>
          <span style={{ fontFamily: "monospace", fontWeight: 600 }}>{fm(d.egresos)}</span>
        </div>
        <div style={{ borderTop: `1px solid ${T.border}`, marginTop: 6, paddingTop: 6, display: "flex", justifyContent: "space-between", fontSize: 12, fontWeight: 700 }}>
          <span style={{ color: d.cashFlow >= 0 ? T.gn : T.rd }}>Cash Flow</span>
          <span style={{ fontFamily: "monospace", color: d.cashFlow >= 0 ? T.gn : T.rd }}>{fm(d.cashFlow)}</span>
        </div>
      </div>
    );
  };

  return (
    <div>
      <PageHeader
        label={cerrado ? tx(`Años anteriores · Resultado ${año}`, `Past years · Result ${año}`) : tx(`Resultado ${año}`, `Result ${año}`)}
        title={cerrado ? tx(`Así quedó tu ${año}`, `How your ${año} turned out`) : tx(`Cómo se comporta tu año ${año}`, `How your ${año} behaves`)}
        // 21-oct-2026 — Decía "Planifica con datos reales", la misma mala
        // interpretación del nombre viejo ("Este año · lo real"): acá no hay
        // datos más reales que en el simulador, son los mismos que cargaste.
        subtitle={cerrado ? tx(`Mes a mes, lo que entró y lo que salió en ${año}.`, `Month by month, what came in and what went out in ${año}.`)
          : tx("Mes a mes, los picos y valles de lo que entra y lo que sale, con lo que tienes cargado.", "See the peaks and valleys of your income and outflows month by month.")}
        // Un año que ya pasó no se cambia desde aquí: cada año guardado tiene su entrada en el menú.
        rightSlot={cerrado ? null : (
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {/* 1-ene-2027: el año que ya pasó vive en «Años anteriores», con su copia; calcularlo aquí lo armaría con lo escrito hoy. */}
            <button onClick={() => { if (!(alAñoAnterior && año - 1 < añoDefault && alAñoAnterior(año - 1))) setAño(año - 1); }}
              style={{ background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "6px 10px", color: T.txt2, fontSize: 12, cursor: "pointer" }}>◀</button>
            <span style={{ fontSize: 13, fontWeight: 700, color: T.txt, minWidth: 50, textAlign: "center" }}>{año}</span>
            <button onClick={() => setAño(año + 1)}
              style={{ background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "6px 10px", color: T.txt2, fontSize: 12, cursor: "pointer" }}>▶</button>
          </div>
        )}
      />
      {cabeza}

      {/* 1-ene-2027: lo que Patrimonio dice que vendes (o vence) este año, con su cuenta, y qué haces con ese capital.
          Las decisiones con el capital se toman en el año en curso (y las de un año que ya pasó se pueden corregir); las de
          un año que no ha llegado se deciden en el plan de ese año, en «Año entrante»: aquí solo se ven sus ventas. */}
      <VentasDelAnio user={user} año={año} fm={fm} tokens={T} pasado={cerrado}
        onUsos={onCapital && !cerrado && año <= añoDefault ? (a, usos) => { if (guardEdit(role)) onCapital(a, usos); } : null} />

      {/* ═══ HIGHLIGHTS DEL AÑO — 4 cards ═══ */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12, marginBottom: 20 }}>
        {/* Mejor mes */}
        <div style={{ background: T.card, border: `1px solid ${T.gn}30`, borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 11, color: T.txt3, letterSpacing: 1, fontWeight: 700 }}>{tx("Mejor mes", "Best month")}</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: T.gn, marginTop: 6 }}>{highlights.mejorMes?.mesLabelFull}</div>
          <div style={{ fontSize: 13, color: T.txt2, fontFamily: "monospace", marginTop: 2 }}>{fm(highlights.mejorMes?.cashFlow)}</div>
          <div style={{ fontSize: 11, color: T.txt3, marginTop: 4 }}>
            +{fm((highlights.mejorMes?.cashFlow || 0) - highlights.promedio)} {tx("vs promedio", "vs average")}
          </div>
        </div>

        {/* Peor mes */}
        <div style={{ background: T.card, border: `1px solid ${T.rd}30`, borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 11, color: T.txt3, letterSpacing: 1, fontWeight: 700 }}>{tx("Peor mes", "Worst month")}</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: T.rd, marginTop: 6 }}>{highlights.peorMes?.mesLabelFull}</div>
          <div style={{ fontSize: 13, color: T.txt2, fontFamily: "monospace", marginTop: 2 }}>{fm(highlights.peorMes?.cashFlow)}</div>
          <div style={{ fontSize: 11, color: T.txt3, marginTop: 4 }}>
            {fm((highlights.peorMes?.cashFlow || 0) - highlights.promedio)} {tx("vs promedio", "vs average")}
          </div>
        </div>

        {/* Volatilidad */}
        <div style={{ background: T.card, border: `1px solid ${highlights.volatilidadColor}30`, borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 11, color: T.txt3, letterSpacing: 1, fontWeight: 700 }}>{tx("Volatilidad", "Volatility")}</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: highlights.volatilidadColor, marginTop: 6 }}>{highlights.volatilidadLabel}</div>
          <div style={{ fontSize: 13, color: T.txt2, marginTop: 2 }}>
            {fmVol(highlights.volatilidadPct)}
          </div>
          <div style={{ fontSize: 11, color: T.txt3, marginTop: 4 }}>
            {tx("Meses varían", "Months swing")} {fm(Math.abs((highlights.mejorMes?.cashFlow || 0) - (highlights.peorMes?.cashFlow || 0)) / 2)} {tx("arriba/abajo", "up/down")}
          </div>
        </div>

        {/* Meses positivos/negativos */}
        <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 11, color: T.txt3, letterSpacing: 1, fontWeight: 700 }}>{tx("Balance de meses", "Month balance")}</div>
          <div style={{ display: "flex", gap: 10, alignItems: "baseline", marginTop: 6 }}>
            <span style={{ fontSize: 22, fontWeight: 700, color: T.gn }}>{highlights.positivos}</span>
            <span style={{ fontSize: 12, color: T.txt3 }}>{tx("positivos", "positive")}</span>
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
            <span style={{ fontSize: 16, fontWeight: 700, color: T.rd }}>{highlights.negativos}</span>
            <span style={{ fontSize: 12, color: T.txt3 }}>{tx("negativos", "negative")}</span>
          </div>
          <div style={{ fontSize: 11, color: T.txt3, marginTop: 4 }}>
            {tx("Saldo fin año:", "Year-end balance:")} <span style={{ color: highlights.saldoFinAño >= 0 ? T.gn : T.rd, fontWeight: 700 }}>{fm(highlights.saldoFinAño)}</span>
          </div>
        </div>
      </div>

      {/* ═══ ALERTAS PRÓXIMAS (solo si es el año actual) ═══ */}
      {año === añoDefault && (highlights.proximoValle || highlights.proximoPico) && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12, marginBottom: 20 }}>
          {highlights.proximoValle && highlights.proximoValle.cashFlow < highlights.promedio && (
            <div style={{ background: "rgba(245,158,11,0.08)", border: `1px solid ${T.or}40`, borderRadius: 12, padding: "12px 16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 20 }}></span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, color: T.or, fontWeight: 700, letterSpacing: 0.5 }}>{tx("PRÓXIMO VALLE", "NEXT LOW")}</div>
                  <div style={{ fontSize: 13, color: T.txt, fontWeight: 600, marginTop: 2 }}>
                    {highlights.proximoValle.mesLabelFull}: {tx("cash flow de", "cash flow of")} {fm(highlights.proximoValle.cashFlow)}
                  </div>
                  <div style={{ fontSize: 11, color: T.txt3, marginTop: 2 }}>
                    {fm(highlights.proximoValle.cashFlow - highlights.promedio)} {tx("vs promedio — prevé buffer", "vs average — keep a buffer")}
                  </div>
                </div>
              </div>
            </div>
          )}
          {highlights.proximoPico && highlights.proximoPico.cashFlow > highlights.promedio && (
            <div style={{ background: "rgba(0,200,5,0.08)", border: `1px solid ${T.gn}40`, borderRadius: 12, padding: "12px 16px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 20 }}></span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 12, color: T.gn, fontWeight: 700, letterSpacing: 0.5 }}>{tx("PRÓXIMO PICO", "NEXT HIGH")}</div>
                  <div style={{ fontSize: 13, color: T.txt, fontWeight: 600, marginTop: 2 }}>
                    {highlights.proximoPico.mesLabelFull}: {tx("cash flow de", "cash flow of")} {fm(highlights.proximoPico.cashFlow)}
                  </div>
                  <div style={{ fontSize: 11, color: T.txt3, marginTop: 2 }}>
                    +{fm(highlights.proximoPico.cashFlow - highlights.promedio)} {tx("vs promedio — buen mes para invertir", "vs average — a good month to invest")}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ═══ GRÁFICO PRINCIPAL: 12 meses con barras agrupadas + cash flow ═══ */}
      <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 20, marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: T.txt }}>{tx("Ingresos vs Egresos por mes", "Income vs outflows by month")}</div>
            <div style={{ fontSize: 12, color: T.txt3, marginTop: 2 }}>{tx("Cada mes muestra ingresos brutos (verde) y egresos totales (rojo). La línea amarilla es el cash flow.", "Each month shows gross income (green) and total outflows (red). The yellow line is cash flow.")}</div>
          </div>
          <div style={{ display: "flex", gap: 12, fontSize: 12 }}>
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 10, height: 10, background: T.gn, borderRadius: 3 }}></span>
              <span style={{ color: T.txt2 }}>{L.ingresos}</span>
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 10, height: 10, background: T.rd, borderRadius: 3 }}></span>
              <span style={{ color: T.txt2 }}>{L.egresos}</span>
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
              <span style={{ width: 10, height: 2, background: T.gd, marginTop: 4 }}></span>
              <span style={{ color: T.txt2 }}>Cash Flow</span>
            </span>
          </div>
        </div>

        <div style={{ width: "100%", height: 380 }}>
          <ResponsiveContainer>
            <ComposedChart data={datosMensuales} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}
              onClick={(e) => {
                const i = e?.activeTooltipIndex;
                if (typeof i !== "number" || !datosMensuales[i]) return;
                const m = datosMensuales[i].mes;
                setMesDetalle((prev) => (prev === m ? null : m)); setVerTodoMes(false);
              }}
              style={{ cursor: "pointer" }}>
              <CartesianGrid stroke={T.border} vertical={false} />
              <XAxis dataKey="mesLabel" stroke={T.txt3} fontSize={11} axisLine={{ stroke: T.border }} tickLine={false} />
              <YAxis stroke={T.txt3} fontSize={11} width={104} axisLine={false} tickLine={false} tickFormatter={(v) => sinCorte(fmShort(v))} />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "rgba(var(--fp-ink),0.03)" }} />
              <ReferenceLine y={0} stroke={T.border} strokeDasharray="3 3" />
              <ReferenceLine y={highlights.promedio} stroke={T.txt3} strokeDasharray="2 6" label={{ value: tx(`Cash Flow promedio ${fmShort(highlights.promedio)}`, `Avg cash flow ${fmShort(highlights.promedio)}`), position: "insideTopRight", fill: T.txt3, fontSize: 11 }} />
              <Bar dataKey="ingresos" fill={T.gn} radius={[4, 4, 0, 0]} name={L.ingresos} isAnimationActive={false}>
                {datosMensuales.map((m) => <Cell key={m.mes} fill={T.gn} fillOpacity={mesDetalle && m.mes !== mesDetalle ? 0.35 : 1} />)}
              </Bar>
              <Bar dataKey="egresos" fill={T.rd} radius={[4, 4, 0, 0]} name={L.egresos} isAnimationActive={false}>
                {datosMensuales.map((m) => <Cell key={m.mes} fill={T.rd} fillOpacity={mesDetalle && m.mes !== mesDetalle ? 0.35 : 1} />)}
              </Bar>
              <Line type="monotone" dataKey="cashFlow" stroke={T.gd} strokeWidth={2.5} dot={{ r: 4, fill: T.gd }} activeDot={{ r: 6 }} name="Cash Flow" isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {!detalleMes && (
          <div style={{ fontSize: 12, color: T.txt3, marginTop: 8, textAlign: "center" }}>
            {isEN ? "Click any month to see what made it different."
                  : "Toca cualquier mes para ver qué lo hizo distinto."}
          </div>
        )}

        {detalleMes && (() => {
          const d = detalleMes.dato || {};
          const vs = detalleMes.contraPromedio;
          // 27-sep-2026 (Santiago, sobre esta misma tabla: "¿por qué arriendo me
          // aparece en ingreso?"). El cálculo estaba bien: pagó $10M de arriendo
          // contra $13,3M habituales, así que ahorró $3,3M y eso empujó el mes
          // hacia arriba. Lo que fallaba era la lectura.
          //
          // El gasto quedaba sentado entre cinco líneas que decían "Ingresos",
          // con un signo + y en verde, y su naturaleza vivía en una palabra gris
          // y pequeña ("Vivienda"), fácil de pasar por alto. A él, que construyó
          // la plataforma, le tomó una captura y tres mensajes entenderlo; un
          // cliente simplemente desconfía del número.
          //
          // Segunda aparición del mismo problema: ya lo había señalado con
          // BROOKFORT en el simulador. En una lista mezclada el color no alcanza
          // — la fila tiene que decir QUÉ ES y POR QUÉ suma.
          const NATURALEZA = {
            ingreso: { et: isEN ? "Income" : "Ingreso", c: T.gn },
            gasto:   { et: isEN ? "Expense" : "Gasto",  c: T.rd },
            cuota:   { et: isEN ? "Loan" : "Cuota",     c: T.pr || T.rd },
          };
          // 1-ene-2027: los textos del renglón salen de lib/frenteAlPromedio.js (lo de este mes, en cuántos meses del año cae y
          // cuánto da repartido en los 12; y «más / menos que el mes promedio» debajo de la cifra).
          const Fila = ({ m }) => {
            const arriba = m.efecto > 0;
            const nat = NATURALEZA[m.tipo] || NATURALEZA.gasto;
            // 2-nov-2026 (Santiago: «ojo con la diagramación»). La fila era un flex
            // con wrap: según el largo del detalle, unas veces todo cabía en una
            // línea y otras saltaba, y la cifra quedaba flotando a mitad de la
            // fila. Ahora todas tienen la misma estructura: a la izquierda el
            // nombre COMPLETO (antes se cortaba: dos «COLEGIO MENSU…» iguales) y
            // debajo el detalle; a la derecha una columna fija con la cifra.
            return (
              // 1-ene-2027: la columna de la cifra se ajusta a su contenido hasta el 38 % del renglón; en el celular la
              // etiqueta («más que el mes promedio») baja a dos líneas en vez de apretar el texto de la izquierda.
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) fit-content(38%)", columnGap: 16,
                    alignItems: "start", padding: "10px 0", borderBottom: `1px solid ${T.border}` }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13, color: T.txt, lineHeight: 1.35, overflowWrap: "anywhere" }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: nat.c, background: nat.c + "1A", borderRadius: 4,
                          padding: "1px 6px", marginRight: 8, whiteSpace: "nowrap" }}>{nat.et}</span>
                    {m.nombre}
                    {m.cat && m.tipo === "gasto" && (
                      <span style={{ fontSize: 12, color: T.txt3, marginLeft: 6 }}>{nomCat(m.cat)}</span>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: T.txt3, marginTop: 3, lineHeight: 1.4 }}>
                    {/* 27-sep-2026 (Santiago: "la renta tradicional Puerto Madero no existía, ¿por qué dice que lo habitual era
                        16mm?"). La cifra de comparación es el total del año repartido entre 12, incluidos los meses en que el
                        concepto no existía. No se puede cambiar: el titular de arriba compara este mes contra el promedio de los
                        12 meses y estos renglones descomponen ese titular; si cada uno usara su propio promedio de meses
                        activos, dejarían de sumar. Por eso el renglón dice cuántos meses cae y que el promedio reparte en 12. */}
                    <span data-testid="flujo-vs-promedio-detalle" style={{ fontVariantNumeric: "tabular-nums" }}>{textoFrenteAlPromedio(m, fm, isEN).detalle}</span>
                  </div>
                </div>
                <div style={{ textAlign: "right", minWidth: 112 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap",
                        color: arriba ? T.gn : T.rd }}>
                    {(arriba ? "+" : "−") + fm(Math.abs(m.efecto))}
                  </div>
                  <div style={{ fontSize: 11, color: T.txt3, lineHeight: 1.3 }}>{textoFrenteAlPromedio(m, fm, isEN).etiqueta}</div>
                </div>
              </div>
            );
          };
          return (
            <div style={{ marginTop: 14, background: T.bg3, border: `1px solid ${T.border}`,
                  borderRadius: 12, padding: "14px 16px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline",
                    flexWrap: "wrap", gap: 8, marginBottom: 4 }}>
                {/* 14-nov-2026 (Santiago: "poner más grande el mes para uno saber
                    qué está viendo"): el mes en grande, con flechas para pasar
                    de mes sin volver al gráfico, igual que en el simulador. */}
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    {[["‹", -1], ["›", 1]].map(([f, dlt], k) => {
                      const destino = detalleMes.mes + dlt;
                      const btn = (
                        <button key={f} type="button" aria-label={dlt < 0 ? (isEN ? "Previous month" : "Mes anterior") : (isEN ? "Next month" : "Mes siguiente")}
                          onClick={() => { setMesDetalle(destino); setVerTodoMes(false); }}
                          style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 8, color: T.txt, width: 34, height: 34,
                                fontSize: 18, lineHeight: 1, cursor: "pointer", visibility: destino >= 1 && destino <= 12 ? "visible" : "hidden" }}>{f}</button>
                      );
                      return k === 0 ? btn : null;
                    })}
                    <div>
                      <div style={{ fontSize: 22, fontWeight: 700, color: T.txt, letterSpacing: "-0.01em", lineHeight: 1.2 }}>
                        {d.mesLabelFull} {año}
                      </div>
                      <div style={{ fontSize: 12, fontWeight: 600, marginTop: 1,
                            color: d.esMesActual ? T.gn : (año > añoDefault || (año === añoDefault && detalleMes.mes > mesActualHoy)) ? T.gd : T.txt3 }}>
                        {d.esMesActual ? (isEN ? "Current month" : "Mes actual")
                          : (año > añoDefault || (año === añoDefault && detalleMes.mes > mesActualHoy)) ? (isEN ? "Projected" : "Proyectado")
                          : (isEN ? "Executed" : "Ejecutado")}
                      </div>
                    </div>
                    {(() => {
                      const destino = detalleMes.mes + 1;
                      return (
                        <button type="button" aria-label={isEN ? "Next month" : "Mes siguiente"}
                          onClick={() => { setMesDetalle(destino); setVerTodoMes(false); }}
                          style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 8, color: T.txt, width: 34, height: 34,
                                fontSize: 18, lineHeight: 1, cursor: "pointer", visibility: destino <= 12 ? "visible" : "hidden" }}>›</button>
                      );
                    })()}
                  </div>
                  <div style={{ fontSize: 12, color: T.txt2, marginTop: 6 }}>
                    {L.ingresos} {fm(d.ingresos)} · {L.egresos} {fm(d.egresos)} ·{" "}
                    <strong style={{ color: d.cashFlow >= 0 ? T.gn : T.rd }}>
                      {L.cashflow} {fm(d.cashFlow)}
                    </strong>
                  </div>
                </div>
                <button onClick={() => setMesDetalle(null)}
                  style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.txt3,
                        borderRadius: 8, padding: "4px 10px", fontSize: 12, cursor: "pointer" }}>
                  {isEN ? "Close" : "Cerrar"}
                </button>
              </div>

              {/* 14-nov-2026 — Composición del mes: cada ingreso, gasto y cuota con
                  su valor; los totales son las cifras del encabezado. Ver
                  lib/composicionMes.js. */}
              {(() => {
                const c = detalleMes.comp;
                const mesL = (d.mesLabelFull || "").toLowerCase();
                const TOPE = 8;
                const Lista = ({ items, conCat }) => {
                  const vis = verTodoMes ? items : items.slice(0, TOPE);
                  return (<>
                    {vis.map((x, i) => (
                      <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", columnGap: 12,
                            padding: "6px 0", borderBottom: `1px solid ${T.border}` }}>
                        <div style={{ minWidth: 0, fontSize: 13, color: T.txt, overflowWrap: "anywhere", lineHeight: 1.35 }}>
                          {x.nombre}
                          {conCat && x.cat && <span style={{ fontSize: 11, color: T.txt3, marginLeft: 6 }}>{nomCat(x.cat)}</span>}
                          {x.abono > 0 && <div style={{ fontSize: 11, color: T.gd, marginTop: 1 }}>{isEN ? "includes extra payment " : "incluye abono extra de "}{fm(x.abono)}</div>}
                          {x.extra > 0 && <div style={{ fontSize: 11, color: T.gd, marginTop: 1 }}>{isEN ? "includes one-off " : "incluye extraordinario de "}{fm(x.extra)}</div>}
                        </div>
                        <div style={{ fontSize: 13, color: T.txt2, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", textAlign: "right" }}>{fm(x.monto)}</div>
                      </div>
                    ))}
                    {!verTodoMes && items.length > TOPE && (
                      <button type="button" onClick={() => setVerTodoMes(true)}
                        style={{ background: "none", border: "none", color: T.gd, fontSize: 12, fontWeight: 700, cursor: "pointer", padding: "6px 0" }}>
                        {isEN ? `Show ${items.length - TOPE} more` : `Ver ${items.length - TOPE} más`}
                      </button>
                    )}
                  </>);
                };
                const Sub = ({ t }) => (
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.8, color: T.txt3, margin: "10px 0 2px" }}>{t}</div>
                );
                const Total = ({ et, v, color, fuerte, signo }) => (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "7px 0 0" }}>
                    <span style={{ fontSize: fuerte ? 13 : 12, fontWeight: fuerte ? 700 : 500, color: fuerte ? T.txt : T.txt2 }}>{et}</span>
                    <span style={{ fontSize: fuerte ? 14 : 12, fontWeight: fuerte ? 700 : 500, color: color || T.txt2, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{signo || ""}{fm(v)}</span>
                  </div>
                );
                return (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px,100%), 1fr))", gap: 22, margin: "12px 0 6px" }}>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: T.gn, letterSpacing: 0.6, paddingBottom: 4, borderBottom: `1px solid ${T.border}` }}>
                        {isEN ? `Income in ${mesL}` : `Ingresos de ${mesL}`}
                      </div>
                      {c.ingresos.length === 0
                        ? <div style={{ fontSize: 12, color: T.txt3, padding: "6px 0" }}>{isEN ? "No income this month." : "Este mes no hubo ingresos."}</div>
                        : <Lista items={c.ingresos} conCat />}
                      <Total fuerte et={isEN ? "Total income" : "Total ingresos"} v={c.totalIngresos} color={T.gn} />
                      {(d.retencion || 0) > 0 && <>
                        <Total et={isEN ? "Withholding" : "Retención en la fuente"} v={d.retencion} signo="−" />
                        <Total et={isEN ? "Available" : "Disponible en cuenta"} v={d.disponible} />
                      </>}
                    </div>
                    <div>
                      <div style={{ fontSize: 12, fontWeight: 700, color: T.rd, letterSpacing: 0.6, paddingBottom: 4, borderBottom: `1px solid ${T.border}` }}>
                        {isEN ? `Outflows in ${mesL}` : `Egresos de ${mesL}`}
                      </div>
                      {c.gastos.length > 0 && <><Sub t={isEN ? `Expenses · ${fm(c.totalGastos)}` : `Gastos · ${fm(c.totalGastos)}`} /><Lista items={c.gastos} conCat /></>}
                      {c.cuotas.length > 0 && <><Sub t={isEN ? `Loan payments · ${fm(c.totalCuotas)}` : `Cuotas de deudas · ${fm(c.totalCuotas)}`} /><Lista items={c.cuotas} /></>}
                      {c.inversiones.length > 0 && <><Sub t={isEN ? `Investments · ${fm(c.totalInversiones)}` : `Aportes a inversiones · ${fm(c.totalInversiones)}`} /><Lista items={c.inversiones} /></>}
                      {(d.impuestoNeto || 0) > 0 && <><Sub t={isEN ? "Income tax" : "Impuesto de renta"} />
                        <Lista items={[{ nombre: isEN ? "Tax return balance" : "Saldo de la declaración", monto: d.impuestoNeto }]} /></>}
                      <Total fuerte et={isEN ? "Total outflows" : "Total egresos"} v={d.egresos} color={T.rd} />
                    </div>
                  </div>
                );
              })()}
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 0 4px", borderTop: `1px solid ${T.border}`, marginBottom: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 700, color: T.txt }}>{isEN ? "Cash flow for the month" : "Flujo de caja del mes"}</span>
                <span style={{ fontSize: 15, fontWeight: 800, color: d.cashFlow >= 0 ? T.gn : T.rd, fontVariantNumeric: "tabular-nums" }}>{fm(d.cashFlow)}</span>
              </div>

              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.8, color: T.txt3, marginTop: 14 }}>
                {isEN ? "Against the yearly average" : "Frente al promedio del año"}
              </div>
              <div style={{ fontSize: 12, color: T.txt2, margin: "4px 0 12px", lineHeight: 1.5 }}>
                {Math.round(vs) === 0
                  ? (isEN ? "This month matched the yearly average." : "Este mes rindió igual que el promedio del año.")
                  : (<>
                      {isEN ? "This month ran " : "Este mes rindió "}
                      <strong style={{ color: vs > 0 ? T.gn : T.rd }}>
                        {fm(Math.abs(vs))} {vs > 0 ? (isEN ? "above" : "por encima") : (isEN ? "below" : "por debajo")}
                      </strong>
                      {isEN ? " the yearly average. What moved it:" : " del promedio del año. Qué lo movió:"}
                    </>)}
              </div>

              {detalleMes.transiciones.length > 0 && (
                <div style={{ marginBottom: 12, padding: "9px 12px", background: T.bg2,
                      border: `1px solid ${T.border}`, borderRadius: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.8, color: T.txt3, marginBottom: 5 }}>
                    {isEN ? "Changes this month" : "Cambios de este mes"}
                  </div>
                  {detalleMes.transiciones.map((t, i) => (
                    <div key={i} style={{ fontSize: 12, color: T.txt2, lineHeight: 1.7 }}>
                      <span style={{ color: t.evento === "termino" ? T.rd : t.evento === "empieza" ? T.gn : T.gd,
                            fontWeight: 700, marginRight: 6 }}>
                        {t.evento === "termino" ? "◀" : t.evento === "empieza" ? "▶" : "◆"}
                      </span>
                      <strong style={{ color: T.txt }}>{t.nombre}</strong>{" "}
                      {t.evento === "empieza" && (isEN ? "starts this month." : "empieza este mes.")}
                      {t.evento === "termino" && (isEN ? "ended last month — it no longer comes in." : "terminó el mes pasado — ya no entra.")}
                      {t.evento === "ultimo" && (isEN ? "is in its last month." : "va en su último mes.")}
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(280px,100%), 1fr))", gap: 18 }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.8,
                        color: T.gn, marginBottom: 4 }}>
                    {isEN ? "Pushed it up" : "Lo empujó arriba"}
                  </div>
                  {detalleMes.suben.length === 0
                    ? <div style={{ fontSize: 12, color: T.txt3, padding: "6px 0" }}>{isEN ? "Nothing pushed it up." : "Nada lo empujó arriba."}</div>
                    : detalleMes.suben.slice(0, 6).map((m, i) => <Fila key={"s" + i} m={m} />)}
                </div>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 0.8,
                        color: T.rd, marginBottom: 4 }}>
                    {isEN ? "Pushed it down" : "Lo empujó abajo"}
                  </div>
                  {detalleMes.bajan.length === 0
                    ? <div style={{ fontSize: 12, color: T.txt3, padding: "6px 0" }}>{isEN ? "Nothing pushed it down." : "Nada lo empujó abajo."}</div>
                    : detalleMes.bajan.slice(0, 6).map((m, i) => <Fila key={"b" + i} m={m} />)}
                </div>
              </div>

              <div style={{ fontSize: 12, color: T.txt3, marginTop: 11, lineHeight: 1.5 }}>
                {isEN
                  ? "Each row is compared with its average month: its total for the year spread over 12 months. Something that only comes in or is paid a few months has a lower average than its amount in each of those months. This is only for the comparison: month by month, each item counts in its own months."
                  : "Cada renglón se compara con su mes promedio: lo que suma en todo el año, repartido en 12 meses. Lo que solo entra o se paga unos meses tiene un promedio más bajo que su valor en cada uno de esos meses. Es solo para esta comparación: en el mes a mes cada cosa cuenta en sus meses."}
              </div>
            </div>
          );
        })()}
      </div>

      {/* ═══ PRÓXIMOS PAGOS DEL AÑO (20-jul-2026, Santiago) ═══
          "Esos pagos que son solo una vez al año como seguros o impuestos
          sería genial que tuviesen una alerta de pago que uno sepa que se
          vencen y se pagan tal día". Lista de items NO mensuales ordenada
          por urgencia: vencidos → este mes → próximos → pagados al final.
          1-ene-2027: en un año que ya pasó no hay pagos próximos ni vencidos. */}
      {!cerrado && (() => {
        const { mes: mesHoy, año: añoHoy } = getMesActual();
        const pagosAnuales = [];
        Object.entries(user?.gas || user?.gastos || {}).forEach(([cat, items]) => {
          (items || []).forEach(g => {
            if (g.sim === false) return;
            const freq = getFrecuencia(g);
            if (freq === "mensual" || freq === "variable") return;
            const pagado = estaPagadoEnAño(g, añoHoy);
            const mp = getMesPago(g);
            const monto = getMonto(g);
            if (monto <= 0) return;
            // 1-ene-2027: un gasto que termina este año (su fecha de fin, o la venta del activo al que está conectado) y ya no
            // tiene ningún pago antes de ese fin no se anuncia como pendiente: el mes a mes de arriba tampoco lo cuenta. Los
            // que se pagan varias veces al año (trimestral, semestral) se miran pago por pago: siguen en la lista mientras
            // les quede alguno (revisión independiente del PR 278).
            const finG = fueraDeAnios(g, añoHoy) ? 0 : ultimoMesPorFin(g, añoHoy);
            const susPagos = freq === "semestral" ? [0, 6] : freq === "trimestral" ? [0, 3, 6, 9] : [0];
            if (!susPagos.some((k) => ((mp - 1 + k) % 12) + 1 <= finG)) return;
            // Urgencia: 0=vencido, 1=este mes, 2=próximo mes, 3=futuro, 4=pagado
            let urgencia = 3;
            if (pagado) urgencia = 4;
            else if (mp < mesHoy) urgencia = 0;
            else if (mp === mesHoy) urgencia = 1;
            else if (mp === mesHoy + 1) urgencia = 2;
            pagosAnuales.push({ nombre: g.c || cat, cat, monto, mp, freq, pagado, urgencia });
          });
        });
        if (pagosAnuales.length === 0) return null;
        pagosAnuales.sort((a, b) => a.urgencia - b.urgencia || a.mp - b.mp || b.monto - a.monto);
        const conf = {
          0: { emoji: "", label: L.vencido, color: "#ff5000", bg: "rgba(255,80,0,0.08)" },
          1: { emoji: "", label: L.sePagaEsteMes, color: "#f59e0b", bg: "rgba(245,158,11,0.08)" },
          2: { emoji: "", label: L.proximoMes, color: "#f59e0b", bg: "rgba(245,158,11,0.06)" },
          3: { emoji: "", label: "", color: T.txt3, bg: "transparent" },
          4: { emoji: "", label: L.pagado, color: T.gn, bg: "transparent" },
        };
        const pendientes = pagosAnuales.filter(p => !p.pagado);
        const totalPendiente = pendientes.reduce((s, p) => s + p.monto, 0);
        return (
          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 20 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: T.txt }}>{tx("Próximos pagos del año", "Upcoming payments this year")}</div>
                <div style={{ fontSize: 12, color: T.txt3, marginTop: 2 }}>{tx("Seguros, impuestos y pagos puntuales — marca el chip Pagado en Egresos al cubrirlos.", "Insurance, taxes and one-off payments — mark them Paid in Expenses once covered.")}</div>
              </div>
              <div style={{ fontSize: 12, color: T.txt3, fontFamily: "monospace" }}>
                {tx("Pendiente:", "Pending:")} <span style={{ color: "#f59e0b", fontWeight: 700 }}>{fmMonto(totalPendiente)}</span> · {pendientes.length} {pendientes.length === 1 ? tx("pago", "payment") : tx("pagos", "payments")}
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 8 }}>
              {pagosAnuales.map((p, i) => {
                const c = conf[p.urgencia];
                const fLabel = nomFrecuencia(p.freq, FRECUENCIAS.find(f => f.v === p.freq)?.l || p.freq);
                const mesL = tx(MESES.find(m => m.v === p.mp)?.l || p.mp, nombreMes(p.mp));
                return (
                  <div key={i} style={{ background: c.bg || T.bg3, border: `1px solid ${p.urgencia <= 1 ? c.color + "50" : T.border}`, borderRadius: 10, padding: "10px 12px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, opacity: p.pagado ? 0.5 : 1, minWidth: 0 }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: T.txt, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textDecoration: p.pagado ? "line-through" : "none" }} title={p.nombre}>{p.nombre}</div>
                      <div style={{ fontSize: 11, color: c.color, fontWeight: p.urgencia <= 1 ? 700 : 500, marginTop: 2 }}>
                        {c.emoji} {p.urgencia === 0 ? `${c.label} — ${tx("era en", "was due in")} ${mesL}` : p.urgencia === 4 ? `${c.label} ${añoHoy}` : (c.label ? `${c.label} (${mesL})` : `${fLabel} · ${mesL}`)}
                      </div>
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: p.pagado ? T.txt3 : T.txt, fontFamily: "monospace", flexShrink: 0 }}>{fmMonto(p.monto)}</div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* ═══ COMPOSICIÓN DEL AÑO — 2 DONUT CHARTS (18-jul-2026 noche) ═══
          Santiago: "sería bueno ver cómo están compuestos los ingresos y
          los gastos en % y valor". */}
      <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 20 }}>
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: T.txt }}>{tx("Composición del año", "Your year by category")} {año}</div>
          <div style={{ fontSize: 12, color: T.txt3, marginTop: 2 }}>{tx("De dónde vienen tus ingresos y a dónde van tus egresos, en % y valor absoluto.", "Where your income comes from and where your outflows go, in % and dollars.")}</div>
        </div>

        {/* Layout responsive: 2 columnas cuando hay espacio (min 320px cada una),
            1 columna cuando el ancho es angosto — evita corte de textos. */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20 }}>
          {/* ─── INGRESOS ─── */}
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10, paddingBottom: 8, borderBottom: `1px solid ${T.border}`, flexWrap: "wrap", gap: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: T.gn }}>{L.ingresos}</div>
              <div style={{ fontSize: 12, color: T.txt3, fontFamily: "monospace" }}>
                Total: <span style={{ color: T.gn, fontWeight: 700 }}>{fmMonto(composicion.totalIng)}</span>
              </div>
            </div>

            {composicion.dataIngresos.length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: T.txt3, fontSize: 12 }}>
                {tx("Aún no hay ingresos registrados", "No income added yet")}
              </div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={composicion.dataIngresos}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={2}
                      labelLine={false}
                      // UX FIX (18-jul-2026 noche): labels DENTRO del arco —
                      // los labels externos se cortaban con el borde del
                      // contenedor (Santiago screenshot: "41%" y "26%" cortados).
                      // Dentro del arco nunca se cortan. Solo slices >= 7%.
                      label={({ cx, cy, midAngle, innerRadius, outerRadius, pct }) => {
                        if (pct < 7) return null;
                        const RADIAN = Math.PI / 180;
                        const radius = innerRadius + (outerRadius - innerRadius) / 2;
                        const x = cx + radius * Math.cos(-midAngle * RADIAN);
                        const y = cy + radius * Math.sin(-midAngle * RADIAN);
                        return (
                          <text x={x} y={y} fill="#fff" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={800} style={{ textShadow: "0 1px 3px rgba(0,0,0,0.8)" }}>
                            {fmPct(pct, 0)}
                          </text>
                        );
                      }}
                    >
                      {composicion.dataIngresos.map((entry, i) => (
                        <Cell key={i} fill={entry.color} stroke={T.card} strokeWidth={2} />
                      ))}
                    </Pie>
                    {/* 4-oct-2026: el tooltip por defecto de Recharts pinta el
                        texto en negro sobre nuestro fondo oscuro ("no se lee
                        nada"). Se usa el del sistema como el resto de gráficos. */}
                    <Tooltip content={<ChartTooltip formatter={(v, n, p) =>
                      `${fmMonto(v)}${p?.payload?.pct != null ? ` (${fmPct(p.payload.pct, 1)})` : ""}`} />} />
                  </PieChart>
                </ResponsiveContainer>

                {/* Leyenda mejorada (18-jul-2026 noche): nombre en línea propia
                    con truncate, % y valor en línea inferior con espacio flexible.
                    Evita el problema de textos cortados cuando el ancho es limitado. */}
                <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 7 }}>
                  {composicion.dataIngresos.map((d, i) => (
                    <div key={i} style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 12, paddingBottom: 5, borderBottom: i === composicion.dataIngresos.length - 1 ? "none" : `1px solid ${T.border}` }}>
                      {/* Fila 1: cuadrado color + nombre (con truncate si es largo) */}
                      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                        <div style={{ width: 10, height: 10, borderRadius: 3, background: d.color, flexShrink: 0 }}></div>
                        <span title={nomCat(d.name)} style={{ color: T.txt, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 600 }}>{nomCat(d.name)}</span>
                      </div>
                      {/* Fila 2: % + valor absoluto — siempre visibles */}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", paddingLeft: 16 }}>
                        <span style={{ color: T.txt2, fontWeight: 700, fontFamily: "monospace" }}>{fmPct(d.pct, 1)}</span>
                        <span style={{ color: T.txt3, fontFamily: "monospace", fontSize: 11 }}>{fmMonto(d.value)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* ─── EGRESOS ─── */}
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10, paddingBottom: 8, borderBottom: `1px solid ${T.border}`, flexWrap: "wrap", gap: 8 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: T.rd }}>{L.egresos}</div>
              <div style={{ fontSize: 12, color: T.txt3, fontFamily: "monospace" }}>
                Total: <span style={{ color: T.rd, fontWeight: 700 }}>{fmMonto(composicion.totalEgr)}</span>
              </div>
            </div>

            {composicion.dataEgresos.length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: T.txt3, fontSize: 12 }}>
                {tx("Aún no hay egresos registrados", "No outflows added yet")}
              </div>
            ) : (
              <>
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={composicion.dataEgresos}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={2}
                      labelLine={false}
                      label={({ cx, cy, midAngle, innerRadius, outerRadius, pct }) => {
                        if (pct < 7) return null;
                        const RADIAN = Math.PI / 180;
                        const radius = innerRadius + (outerRadius - innerRadius) / 2;
                        const x = cx + radius * Math.cos(-midAngle * RADIAN);
                        const y = cy + radius * Math.sin(-midAngle * RADIAN);
                        return (
                          <text x={x} y={y} fill="#fff" textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={800} style={{ textShadow: "0 1px 3px rgba(0,0,0,0.8)" }}>
                            {fmPct(pct, 0)}
                          </text>
                        );
                      }}
                    >
                      {composicion.dataEgresos.map((entry, i) => (
                        <Cell key={i} fill={entry.color} stroke={T.card} strokeWidth={2} />
                      ))}
                    </Pie>
                    {/* 4-oct-2026: el tooltip por defecto de Recharts pinta el
                        texto en negro sobre nuestro fondo oscuro ("no se lee
                        nada"). Se usa el del sistema como el resto de gráficos. */}
                    <Tooltip content={<ChartTooltip formatter={(v, n, p) =>
                      `${fmMonto(v)}${p?.payload?.pct != null ? ` (${fmPct(p.payload.pct, 1)})` : ""}`} />} />
                  </PieChart>
                </ResponsiveContainer>

                <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 7 }}>
                  {composicion.dataEgresos.map((d, i) => (
                    <div key={i} style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 12, paddingBottom: 5, borderBottom: i === composicion.dataEgresos.length - 1 ? "none" : `1px solid ${T.border}` }}>
                      {/* Fila 1: cuadrado color + nombre (con truncate si es largo) */}
                      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                        <div style={{ width: 10, height: 10, borderRadius: 3, background: d.color, flexShrink: 0 }}></div>
                        <span title={nomCat(d.name)} style={{ color: T.txt, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 600 }}>{nomCat(d.name)}</span>
                      </div>
                      {/* Fila 2: % + valor absoluto */}
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", paddingLeft: 16 }}>
                        <span style={{ color: T.txt2, fontWeight: 700, fontFamily: "monospace" }}>{fmPct(d.pct, 1)}</span>
                        <span style={{ color: T.txt3, fontFamily: "monospace", fontSize: 11 }}>{fmMonto(d.value)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Nota final: ratio ahorro */}
        {composicion.totalIng > 0 && (
          <div style={{ marginTop: 16, padding: "12px 14px", background: T.bg3, borderRadius: 10, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ fontSize: 12, color: T.txt3 }}>
              <span style={{ fontWeight: 700, color: T.txt2 }}>{tx("Excedente/Déficit del año:", "Year surplus/deficit:")}</span>
              {" "}{tx("el", "")} {fmPct(composicion.totalIng > 0 ? ((composicion.totalIng - composicion.totalEgr) / composicion.totalIng * 100) : 0, 1)} {tx("de tus ingresos queda libre después de todos los egresos.", "of your income is left after all outflows.")}
            </div>
            <div style={{ fontSize: 14, fontWeight: 700, fontFamily: "monospace", color: (composicion.totalIng - composicion.totalEgr) >= 0 ? T.gn : T.rd }}>
              {fmMonto(composicion.totalIng - composicion.totalEgr)}
            </div>
          </div>
        )}
      </div>

      {/* ═══ TABLA DE DETALLE POR MES ═══ */}
      <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: T.txt }}>{tx("Detalle mes a mes", "Month-by-month detail")}</div>
          <div style={{ fontSize: 12, color: T.txt3, marginTop: 2 }}>{tx("Desglose completo: ingresos, egresos por categoría, cash flow y saldo acumulado.", "Full breakdown: income, outflows by category, cash flow and running balance.")}</div>
        </div>
        {/* 14-nov-2026: columna de aportes a inversiones solo si hubo alguno en el año, para que la fila cuadre con Egresos. */}
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead>
              <tr style={{ background: T.bg3 }}>
                {[L.mes, L.ingresos, L.aportes, L.gastosFam, L.cuotas, L.impuesto, ...(hayInv ? [tx("Inversiones", "Investments")] : []), L.egresos, L.cashflow, L.saldo].map((h, i) => (
                  <th key={h} style={{ padding: "10px 12px", textAlign: i === 0 ? "left" : "right", color: T.txt3, fontSize: 11, fontWeight: 700, letterSpacing: 0.5, whiteSpace: "nowrap" }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {datosMensuales.map((d, i) => {
                const saldo = highlights.saldoAcumulado[i]?.saldo || 0;
                return (
                  <tr key={d.mes} style={{ borderBottom: `1px solid ${T.border}`, background: d.esMesActual ? "rgba(59,130,246,0.05)" : "transparent" }}>
                    <td style={{ padding: "10px 12px", fontWeight: 600, color: T.txt, whiteSpace: "nowrap" }}>
                      {d.mesLabelFull}
                      {d.esMesActual && <span style={{ fontSize: 11, color: T.bl, marginLeft: 6, fontWeight: 700 }}>{tx("(actual)", "(current)")}</span>}
                    </td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "monospace", color: T.gn }}>{fm(d.ingresos)}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "monospace", color: T.or }}>{fm(d.aportesObligatorios)}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "monospace", color: T.txt2 }}>{fm(d.gastosFamiliares)}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "monospace", color: T.txt2 }}>{fm(d.cuotasDeudas)}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "monospace", color: T.pr }}>{fm(d.impuestoNeto)}</td>
                    {hayInv && <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "monospace", color: T.bl }}>{fm(d.inversiones)}</td>}
                    <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "monospace", color: T.rd, fontWeight: 600 }}>{fm(d.egresos)}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "monospace", color: d.cashFlow >= 0 ? T.gn : T.rd, fontWeight: 700 }}>{fm(d.cashFlow)}</td>
                    <td style={{ padding: "10px 12px", textAlign: "right", fontFamily: "monospace", color: saldo >= 0 ? T.txt : T.rd, fontWeight: 600 }}>{fm(saldo)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <Disclaimer variante="general" T={T} idioma={isEN ? "en" : "es"} />
    </div>
  );
}
