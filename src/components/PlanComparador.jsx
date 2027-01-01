import { confirmar } from "../lib/dialogos.js";
// ═══════════════════════════════════════════════════════════════════════════
// FINPATHIA · Comparador de escenarios (Mi futuro a 10 años · Escenarios)
//
// 24-oct-2026 (Santiago: "se crean los escenarios y deberían poder verse como
// se ven en este HTML, que uno los ve, los compara, elige cuál quiere ver en
// detalle y lo ve con todo"). Referencia: su "Plan Patrimonial SALEM":
//   · El patrimonio en el tiempo, plan por plan (curvas con su cifra al final)
//   · Tarjetas por plan (año 10, real al año) → abren el informe completo
//   · Hoy y los planes en seis números
//   · ¿Da para vivir todos los años?
//   · El patrimonio como empresa: cuánto factura y cuánto gana al año
// ═══════════════════════════════════════════════════════════════════════════
import { tamanoCifra } from "../lib/infografia.js";
import { anioCal, rendimientoSinAhorro, patrimonioFinalHoy, inflacionDe } from "../lib/futuro10.js";
import { conAnioBaseF10 } from "../lib/anioEscenarios.js";
import { useMemo, useState } from "react";
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { ChartTooltip } from "../lib/chartTheme.jsx";
import { INF, fmM, fmEje, fmPct } from "../lib/informeTheme.js";
import { resumenEscenario } from "../lib/futuro10.js";
import { tx, esUS, inflacionDefaultPct } from "../lib/region.js";

// 3-nov-2026: textos en el idioma de la sesión y moneda del país (region.js).
const monedas = () => (esUS() ? tx("dólares", "dollars") : tx("pesos", "pesos"));

const card = { background: INF.panel, border: `1px solid ${INF.linea}`, borderRadius: 12, padding: 16, marginBottom: 14 };
const h3 = { margin: "0 0 4px", fontSize: 16, fontWeight: 600, color: INF.tx };
const lead = { margin: "0 0 12px", fontSize: 12, color: INF.tx2, lineHeight: 1.5 };
const eje = { tick: { fill: INF.tx2, fontSize: 12 }, axisLine: { stroke: INF.eje }, tickLine: { stroke: INF.eje } };
const grid = { strokeDasharray: "0", stroke: INF.grid, vertical: false };
const th = { textAlign: "right", fontWeight: 600, color: INF.tx2, padding: "6px 8px", borderBottom: `1px solid ${INF.linea}`, whiteSpace: "nowrap" };
const td = { textAlign: "right", padding: "6px 8px", borderBottom: `1px solid ${INF.linea}`, color: INF.tx, whiteSpace: "nowrap" };
// 1-ene-2027: cada escenario corre en sus propios 10 años. `anio1` es el año 1 de los planes que se comparan (todos del mismo
// período); sin él, el de la sección (anioCal).
const anioDe = (anio1) => (t) => (anio1 ? anio1 + Math.round(Number(t) || 1) - 1 : anioCal(t));
const anioTxtDe = (anio1) => (a) => (a === 0 ? tx("Hoy", "Today") : String(anioDe(anio1)(a)));

/** Métricas de un plan para comparar. */
function medir(r, inflacionPct) {
  const f = r.filas, f0 = f[0], f1 = f[1] || f0, fin = f[f.length - 1];
  // 23-nov-2026 (Finanzas): rendimiento solo de los activos; el ahorro es aporte, no rentabilidad.
  const rendSA = rendimientoSinAhorro(r, inflacionPct);
  const cagr = rendSA ? rendSA.nominalPct : null;
  const real = rendSA ? rendSA.realPct : null;
  const peor = f.slice(1).reduce((m, x) => { const s = (x.ingresos - x.gastos) / 12; return m == null || s < m.s ? { s, x } : m; }, null);
  const prom = f.slice(1).reduce((s, x) => s + (x.produce || 0), 0) / Math.max(1, f.length - 1);
  const gastoProm = f.slice(1).reduce((s, x) => s + (x.gastos || 0), 0) / Math.max(1, f.length - 1);
  const patProm = f.slice(1).reduce((s, x) => s + (x.patrimonio || 0), 0) / Math.max(1, f.length - 1);
  return {
    fin, cagr, real, peor,
    seis: { ing: f1.ingresos / 12, gas: f1.gastos / 12, exc: Math.max(0, (f1.ingresos - f1.gastos) / 12), crece: (f1.crece || 0) / 12, prod: (f1.produce || 0) / 12 },
    coberturaFin: fin.gastos > 0 ? fin.ingresos / fin.gastos * 100 : null,
    empresa: { factura: prom, gasto: Math.min(prom, gastoProm), utilidad: Math.max(0, prom - gastoProm), pct: patProm > 0 ? prom / patProm * 100 : 0 },
  };
}

// 24-oct-2026 (Santiago: "me falta esta gráfica que es muy buena" — «Cómo se
// reparte el patrimonio en cada camino» de su plan SALEM). Una franja por plan
// que suma 100 % de sus activos (al final del plan o hoy, ver foto()). Las
// inversiones que pesan ≥ 5 % en algún plan van con su nombre; el resto se
// agrupa por tipo. Tocar un tramo lo resalta en todos los caminos.
// 3-nov-2026: función (no constante) para que el idioma se lea al pintar.
const GRUPO_CLASE = () => ({ inmueble: tx("Otros inmuebles", "Other real estate"), liquido: tx("Efectivo y liquidez", "Cash and liquid assets"), acciones: tx("Bolsa", "Stocks"), nueva: tx("Otras inversiones nuevas", "Other new investments"), otro: tx("Otros activos", "Other assets"), vehiculo: tx("Vehículos", "Vehicles"), canasta: tx("Lo que sobra, reinvertido", "Surplus, reinvested") });
// 24-nov-2026 (Santiago: "esta sección no está bien porque no toma la foto de cómo queda al final de los 10 años sino el primer año,
// entonces todo se ve igual"; "¿debería ser la foto del último año?"). Por defecto va la foto del último año del plan, en pesos de hoy
// como las tarjetas: ahí se ve en qué se diferencia cada escenario. Un botón deja ver también cómo arranca cada uno hoy, después de sus
// decisiones. Debajo de cada franja, activos − deudas = patrimonio neto, la misma cifra de su tarjeta.
function foto(p, cuando) {
  const fs = p.r.filas || [], f = (cuando === "hoy" ? fs[0] : fs[fs.length - 1]) || {};
  const d = cuando === "hoy" ? 1 : Math.pow(1 + inflacionDe(p.r) / 100, Math.max(0, f.anio || 0));
  return { lista: (f.porActivo || []).map((a) => ({ ...a, valor: a.valor / d })), patrimonio: (f.patrimonio || 0) / d, deuda: (f.deuda || 0) / d };
}
function reparto(planes, cuando = "fin") {
  const fotos = planes.map((p) => foto(p, cuando));
  const filas = fotos.map((x) => x.lista);
  const totales = filas.map((l) => l.filter((a) => a.valor > 0).reduce((s, a) => s + a.valor, 0));
  const grande = new Set();
  filas.forEach((l, i) => l.forEach((a) => { if (a.valor > 0 && totales[i] > 0 && a.valor / totales[i] >= 0.05 && a.clase !== "canasta") grande.add(a.id); }));
  const grupoDe = (a) => (grande.has(a.id) ? { k: a.id, nombre: a.nombre } : { k: "g_" + (a.clase || "otro"), nombre: GRUPO_CLASE()[a.clase] || tx("Otros activos", "Other assets") });
  const grupos = {}; const orden = [];
  const porPlan = filas.map((l) => { const m = {}; l.filter((a) => a.valor > 0).forEach((a) => { const g = grupoDe(a); if (!grupos[g.k]) { grupos[g.k] = { k: g.k, nombre: g.nombre }; orden.push(g.k); } (m[g.k] = m[g.k] || { valor: 0, items: [] }); m[g.k].valor += a.valor; m[g.k].items.push(a); }); return m; });
  // Orden estable: primero los grupos con nombre (por peso total), luego los agrupados.
  const peso = (k) => porPlan.reduce((s, m) => s + (m[k]?.valor || 0), 0);
  orden.sort((a, b) => (a.startsWith("g_") - b.startsWith("g_")) || peso(b) - peso(a));
  orden.forEach((k, i) => { grupos[k].color = k.startsWith("g_") ? (k === "g_canasta" ? INF.sobra : INF.gris) : INF.serie[i % INF.serie.length]; });
  return { orden, grupos, porPlan, totales, fotos };
}

export function Reparto({ m, anio1 = null }) {
  const [sel, setSel] = useState(null);
  const [cuando, setCuando] = useState("fin");
  const { orden, grupos, porPlan, totales, fotos } = useMemo(() => reparto(m, cuando), [m, cuando]);
  const A = anioDe(anio1)(10), A1 = anioDe(anio1)(1);
  const enHoy = esUS() ? tx("en dólares de hoy", "in today's dollars") : tx("en pesos de hoy", "in today's pesos");
  return (
    <div style={card}>
      <h3 style={h3}>{cuando === "fin" ? tx(`Cómo queda repartido tu patrimonio en ${A}, escenario por escenario`, `How your net worth is split in ${A}, scenario by scenario`) : tx(`Cómo arranca repartido tu patrimonio en ${A1}, escenario por escenario`, `How your net worth starts out in ${A1}, scenario by scenario`)}</h3>
      <p style={lead}>{cuando === "fin" ? tx(`Cada franja suma 100 % de los activos de ese escenario al terminar ${A}, ${enHoy}, como las tarjetas de arriba. Toca un tramo: se resalta esa inversión en todos los escenarios y abajo ves cuánto vale en cada uno.`, `Each bar adds up to 100% of that scenario's assets at the end of ${A}, ${enHoy}, like the cards above. Tap a segment to highlight that investment across all scenarios and see what it's worth in each one below.`)
        : tx("Cada franja suma 100 % de los activos de ese escenario hoy, justo después de sus decisiones: ventas, deudas que pagas e inversiones nuevas. Toca un tramo: se resalta esa inversión en todos los escenarios y abajo ves cuánto vale en cada uno.", "Each bar adds up to 100% of that scenario's assets today, right after its decisions. Tap a segment to highlight that investment across all scenarios and see what it's worth in each one below.")}</p>
      <div style={{ display: "flex", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>{[["fin", tx(`Al final del plan (${A})`, `End of the plan (${A})`)], ["hoy", tx(`Hoy, después de tus decisiones (${A1})`, `Today, after your decisions (${A1})`)]].map(([k, l]) => <button key={k} type="button" aria-pressed={cuando === k} onClick={() => { setCuando(k); setSel(null); }} style={{ padding: "6px 12px", borderRadius: 999, border: `1px solid ${cuando === k ? INF.tx : INF.linea}`, background: cuando === k ? INF.tx : "transparent", color: cuando === k ? INF.panel : INF.tx2, fontSize: 12, cursor: "pointer" }}>{l}</button>)}</div>
      {/* El nombre va encima de su franja: completo y con la franja a todo lo ancho, también en el celular. */}
      {m.map((p, i) => <div key={p.k} style={{ margin: "10px 0" }}>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4 }}>{p.nombre}</div>
        <div>
          <div style={{ display: "flex", height: 30, gap: 2, minWidth: 0, overflow: "hidden" }}>
            {orden.filter((k) => porPlan[i][k]).map((k) => { const v = porPlan[i][k].valor, pct = totales[i] > 0 ? v / totales[i] * 100 : 0; const g = grupos[k];
              return <button key={k} onClick={() => setSel(sel === k ? null : k)} title={`${g.nombre} ${fmPct(pct, 0)} · ${fmM(v)}`}
                style={{ flex: `${pct} 0 0`, minWidth: 3, background: g.color, opacity: sel && sel !== k ? 0.25 : 1, border: "none", borderRadius: 3, padding: 0, color: INF.sobreColor, fontSize: 12, fontWeight: 700, cursor: "pointer", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "clip" }}>
                {pct >= 12 ? `${g.nombre.length > 14 ? g.nombre.slice(0, 13) + "…" : g.nombre} ${fmPct(pct, 0)}` : pct >= 4 ? fmPct(pct, 0) : ""}</button>; })}
          </div>
          <div style={{ textAlign: "right", fontSize: 12, color: INF.tx2, marginTop: 2 }}>{(() => { const act = Math.round(totales[i]), pat = Math.round(fotos[i].patrimonio), deu = act - pat, soloDeuda = Math.abs(deu - fotos[i].deuda) < 1;
            return deu > 0.5 ? tx(`Activos ${fmM(act)} − ${soloDeuda ? "deudas" : "deudas y caja negativa"} ${fmM(deu)} = patrimonio neto ${fmM(pat)}`, `Assets ${fmM(act)} − ${soloDeuda ? "debt" : "debt and negative cash"} ${fmM(deu)} = net worth ${fmM(pat)}`) : tx(`Activos y patrimonio neto: ${fmM(pat)}`, `Assets and net worth: ${fmM(pat)}`); })()}</div>
        </div>
      </div>)}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", fontSize: 12, color: INF.tx2, marginTop: 10 }}>
        {orden.map((k) => <button key={k} onClick={() => setSel(sel === k ? null : k)} style={{ background: "none", border: "none", padding: 0, color: sel === k ? INF.tx : INF.tx2, cursor: "pointer", fontSize: 12 }}><span style={{ display: "inline-block", width: 10, height: 10, background: grupos[k].color, marginRight: 5, borderRadius: 3 }} />{grupos[k].nombre}</button>)}
      </div>
      {sel && <div style={{ marginTop: 12, borderTop: `1px solid ${INF.linea}`, paddingTop: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}><span style={{ display: "inline-block", width: 10, height: 10, background: grupos[sel].color, marginRight: 6, borderRadius: 3 }} />{grupos[sel].nombre}</div>
        {m.map((p, i) => { const g = porPlan[i][sel]; return <div key={p.k} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5, padding: "3px 0" }}>
          <span>{p.nombre}{g && g.items.length > 1 ? <span style={{ color: INF.tx2, fontSize: 12 }}> · {g.items.map((a) => `${a.nombre} ${fmM(a.valor)}`).join(", ")}</span> : null}</span>
          <b style={{ whiteSpace: "nowrap" }}>{g ? `${fmM(g.valor)} · ${fmPct(totales[i] > 0 ? g.valor / totales[i] * 100 : 0, 0)}` : "—"}</b></div>; })}
      </div>}
    </div>
  );
}

export default function PlanComparador({ planes, inflacionPct = inflacionDefaultPct(), onVer, onRecomendar, onEditar, onBorrar, onGuardarBorrador, onDescartarBorrador, anio1 = null }) {
  const [modo, setModo] = useState("nominal");
  const anio = anioDe(anio1), anioTxt = anioTxtDe(anio1);
  const conSusAnios = (fn) => (anio1 ? conAnioBaseF10(anio1, fn) : fn());
  const m = useMemo(() => planes.map((p, i) => ({ ...p, color: p.esHoy ? INF.gris : INF.serie[i % INF.serie.length], k: "p" + i, med: medir(p.r, inflacionPct) })), [planes, inflacionPct]);
  const d = (f) => (modo === "real" ? f.deflactor || 1 : 1);
  const curvas = (m[0]?.r.filas || []).map((_, i) => { const row = { anio: anioTxt(i) }; m.forEach((p) => { const f = p.r.filas[i]; if (f) row[p.k] = f.patrimonio / d(f); }); return row; });
  const orden = [...m].sort((a, b) => b.med.fin.patrimonio - a.med.fin.patrimonio);
  // Etiquetas al final de cada curva sin encimarse: se ordenan por la cifra
  // final y se separan al menos 14 px (en unidades del eje, aprox.).
  const ultimo = curvas[curvas.length - 1] || {};
  const vals = m.map((p) => ultimo[p.k] || 0), rango = Math.max(1, Math.max(...vals) - Math.min(0, ...vals));
  const desp = {}; let prevV = null, acum = 0;
  [...m].sort((a, b) => (ultimo[b.k] || 0) - (ultimo[a.k] || 0)).forEach((p) => { const v = ultimo[p.k] || 0; acum = prevV != null && (prevV - v) / rango < 0.05 ? acum + 14 : 0; desp[p.k] = acum; prevV = v; });
  const cats = [["ing", tx("Ingresos", "Income")], ["gas", tx("Gastos y cuotas", "Expenses and payments")], ["exc", tx("Excedente", "Surplus")], ["crece", tx("Crece invertido", "Grows invested")], ["prod", tx("Produce en total", "Total earned")]];
  const seis = cats.map(([k, c]) => { const row = { c }; m.forEach((p) => { row[p.k] = p.med.seis[k]; }); return row; });
  const maxEmp = Math.max(1, ...m.map((p) => p.med.empresa.factura));

  return (
    <div style={{ color: INF.tx }}>
      {/* Tarjetas de los caminos (como el plan SALEM): de menor a mayor patrimonio en el año 10. */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(min(100%,210px),1fr))", gap: 10, marginBottom: 14 }}>
        {[...m].sort((a, b) => (b.esHoy - a.esHoy) || a.med.fin.patrimonio - b.med.fin.patrimonio).map((p, i, arr) => {
          const letra = p.esHoy ? null : String.fromCharCode(65 + arr.filter((x) => !x.esHoy).indexOf(p));
          return <div key={p.k} role="button" tabIndex={0} onClick={() => onVer && onVer(p)} onKeyDown={(e) => { if (e.key === "Enter" && onVer) onVer(p); }}
            style={{ position: "relative", textAlign: "left", background: INF.panel, border: `1px solid ${p.recomendado ? INF.teja : INF.linea}`, borderTop: `3px solid ${p.color}`, borderRadius: 12, padding: "14px 14px 12px", color: INF.tx, cursor: onVer ? "pointer" : "default", display: "flex", flexDirection: "column", minHeight: 170 }}>
            {p.recomendado && <span style={{ position: "absolute", top: -10, left: "50%", transform: "translateX(-50%)", background: INF.teja, color: INF.sobreColor, fontSize: 12, fontWeight: 600, borderRadius: 999, padding: "1px 10px", whiteSpace: "nowrap" }}>{tx("Recomendado", "Recommended")}</span>}
            <div style={{ fontSize: 12, color: INF.tx2, letterSpacing: 0.6 }}>{p.esHoy ? tx("Punto de partida", "Starting point") : `${tx("Escenario", "Scenario")} ${letra}`}</div>
            <div style={{ fontSize: 16, fontWeight: 600, margin: "2px 0 4px" }}>{p.nombre}</div>
            <div style={{ fontSize: 12, color: INF.tx2, lineHeight: 1.45, flex: 1 }}>{p.esHoy ? tx("Sin vender ni invertir en nada nuevo", "No selling and no new investments") : p.descripcion || conSusAnios(() => resumenEscenario(p.r))}</div>
            <div style={{ containerType: "inline-size", marginTop: 10 }}><div data-testid="f10-comp-fin" style={{ fontSize: tamanoCifra(fmM(patrimonioFinalHoy(p.r)), 22), whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.01em" }}>{fmM(patrimonioFinalHoy(p.r))}</div></div>
            <div style={{ fontSize: 11.5, color: INF.tx2 }}>{esUS() ? tx(`en dólares de hoy (inflación ${fmPct(inflacionDe(p.r), 1)} al año)`, `in today's dollars (${fmPct(inflacionDe(p.r), 1)} yearly inflation)`) : tx(`en pesos de hoy (inflación ${fmPct(inflacionDe(p.r), 1)} al año)`, `in today's pesos (${fmPct(inflacionDe(p.r), 1)} yearly inflation)`)}</div>
            <div style={{ fontSize: 12, color: p.med.real != null && p.med.real >= 0 ? INF.txOk : INF.txBad }}>{anio(10)} · {p.med.real == null ? "—" : `${p.med.real >= 0 ? "+" : ""}${fmPct(p.med.real, 1)} ${tx("real al año, sin tu ahorro", "real a year, excluding savings")}`}</div>
            {!p.esHoy && p.id && onRecomendar && <button onClick={(e) => { e.stopPropagation(); onRecomendar(p.id); }} style={{ marginTop: 8, alignSelf: "flex-start", background: "none", border: `1px solid ${INF.linea}`, borderRadius: 999, color: p.recomendado ? INF.txTeja : INF.tx2, fontSize: 12, padding: "2px 8px", cursor: "pointer" }}>{p.recomendado ? tx("Recomendado", "Recommended") : tx("Marcar como recomendado", "Mark as recommended")}</button>}
            {/* 24-oct-2026 (Santiago: "cada tarjeta debería tener su borrar, editar"). */}
            {!p.esHoy && (p.id ? (onEditar || onBorrar) : (onGuardarBorrador || onDescartarBorrador)) && <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
              {(p.id ? [["editar", tx("Editar", "Edit"), onEditar], ["borrar", tx("Borrar", "Delete"), onBorrar]] : [["guardar", tx("Guardar", "Save"), onGuardarBorrador], ["descartar", tx("Descartar", "Discard"), onDescartarBorrador]]).filter(([, , fn]) => fn).map(([k, t, fn]) => (
                <button key={k} onClick={async (e) => { e.stopPropagation(); if (k === "borrar" && !(await confirmar(tx(`¿Borrar «${p.nombre}»?`, `Delete "${p.nombre}"?`), { peligro: true, si: tx("Borrar", "Delete") }))) return; fn(p.id); }}
                  style={{ background: "none", border: `1px solid ${k === "borrar" || k === "descartar" ? INF.teja : INF.linea}`, borderRadius: 999, color: k === "borrar" || k === "descartar" ? INF.txTeja : INF.tx, fontSize: 12, padding: "4px 12px", cursor: "pointer" }}>{t}</button>))}
            </div>}
          </div>;
        })}
      </div>

      <div style={card}>
        <h3 style={h3}>{tx("El patrimonio en el tiempo, escenario por escenario", "Net worth over time, scenario by scenario")}</h3>
        <p style={lead}>{tx("Patrimonio neto año a año. Todos parten del mismo punto: lo que tienes hoy. La línea gris es seguir como vas, sin cambiar nada.", "Net worth year by year. All start from the same point: what you own today. The gray line is staying the course, changing nothing.")}</p>
        <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>{[["nominal", tx(`${monedas().charAt(0).toUpperCase() + monedas().slice(1)} de cada año`, `Each year's ${monedas()}`)], ["real", tx(`En ${monedas()} de hoy (inflación ${fmPct(inflacionPct, 1)})`, `In today's ${monedas()} (inflation ${fmPct(inflacionPct, 1)})`)]].map(([k, l]) => <button key={k} onClick={() => setModo(k)} style={{ padding: "6px 12px", borderRadius: 999, border: `1px solid ${modo === k ? INF.tx : INF.linea}`, background: modo === k ? INF.tx : "transparent", color: modo === k ? INF.panel : INF.tx2, fontSize: 12, cursor: "pointer" }}>{l}</button>)}</div>
        <div style={{ overflowX: "auto" }}><div style={{ minWidth: 560 }}><ResponsiveContainer width="100%" height={340}>
          <LineChart data={curvas} margin={{ top: 10, right: 150, left: 6, bottom: 0 }}>
            <CartesianGrid {...grid} />
            <XAxis dataKey="anio" {...eje} />
            <YAxis {...eje} tickFormatter={fmEje} width={104} />
            <Tooltip content={<ChartTooltip formatter={(v) => fmM(v)} />} />
            {m.map((p) => <Line key={p.k} type="monotone" dataKey={p.k} name={p.nombre} stroke={p.color} strokeWidth={p.esHoy ? 1.6 : 2.2} dot={false}
              label={(q) => (q.index === curvas.length - 1 ? <text x={q.x + 6} y={q.y + 4 + (desp[p.k] || 0)} fill={p.color} fontSize={11}>{`${p.nombre.length > 14 ? p.nombre.slice(0, 13) + "…" : p.nombre} ${fmM(q.value)}`}</text> : null)} />)}
          </LineChart>
        </ResponsiveContainer></div></div>
      </div>


      <Reparto m={m} anio1={anio1} />

      <div style={card}>
        <h3 style={h3}>{tx("Tus escenarios en cinco números", "Your scenarios in five numbers")}</h3>
        <p style={lead}>{tx(`Al mes, en ${anio(1)}. «Crece invertido» es lo que producen las inversiones que no recibes (se reinvierte); «Produce en total» suma la renta que llega y lo que crece.`, `Per month, in ${anio(1)}. "Grows invested" is what investments earn that you don't receive (it's reinvested); "Total earned" adds the income you receive and what grows.`)}</p>
        <div style={{ overflowX: "auto" }}><div style={{ minWidth: 560 }}><ResponsiveContainer width="100%" height={280}>
          <BarChart data={seis} margin={{ top: 10, right: 6, left: 6, bottom: 0 }}>
            <CartesianGrid {...grid} />
            <XAxis dataKey="c" {...eje} interval={0} />
            <YAxis {...eje} tickFormatter={fmEje} width={104} />
            <Tooltip content={<ChartTooltip formatter={(v) => fmM(v)} />} />
            <Legend wrapperStyle={{ fontSize: 12, color: INF.tx2 }} />
            {m.map((p) => <Bar key={p.k} dataKey={p.k} name={p.nombre} fill={p.color} />)}
          </BarChart>
        </ResponsiveContainer></div></div>
      </div>

      <div style={card}>
        <h3 style={h3}>{tx("¿Da para vivir todos los años?", "Is it enough to live on every year?")}</h3>
        <p style={lead}>{tx("El año más apretado de cada plan, contando obras, pagos y cambios de renta. Cobertura = lo que entra ÷ lo que sale; la meta es 120 % o más.", "Each plan's tightest year, counting projects, payments and income changes. Coverage = money in ÷ money out; the goal is 120% or more.")}</p>
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, minWidth: 560 }}>
          <thead><tr><th style={{ ...th, textAlign: "left" }}>{tx("Plan", "Plan")}</th><th style={th}>{tx("Año más apretado", "Tightest year")}</th><th style={th}>{tx("Ese año sobran al mes", "Monthly surplus that year")}</th><th style={th}>{tx("Cobertura ese año", "Coverage that year")}</th><th style={th}>{tx("Cobertura año 10", "Coverage year 10")}</th><th style={{ ...th, textAlign: "left" }}>{tx("¿Se sostiene?", "Does it hold?")}</th></tr></thead>
          <tbody>{m.map((p) => { const pe = p.med.peor, cob = pe && pe.x.gastos > 0 ? pe.x.ingresos / pe.x.gastos * 100 : null; return <tr key={p.k}>
            <td style={{ ...td, textAlign: "left", fontWeight: 600 }}><span style={{ display: "inline-block", width: 8, height: 8, background: p.color, marginRight: 6 }} />{p.nombre}</td>
            <td style={td}>{pe ? anioTxt(pe.x.anio) : "—"}</td>
            <td style={{ ...td, color: pe && pe.s < 0 ? INF.txBad : INF.tx }}>{pe ? fmM(pe.s) : "—"}</td>
            <td style={{ ...td, fontWeight: 700, color: cob != null && cob < 100 ? INF.txBad : INF.tx }}>{cob == null ? "—" : fmPct(cob, 0)}</td>
            <td style={td}>{p.med.coberturaFin == null ? "—" : fmPct(p.med.coberturaFin, 0)}</td>
            <td style={{ ...td, textAlign: "left", whiteSpace: "normal", color: INF.tx2 }}>{cob == null ? "—" : cob >= 120 ? tx("Sí: aun en el peor año sobra plata", "Yes: even in the worst year there's money left") : cob >= 100 ? tx("Justo: el peor año queda por debajo de la meta de 120 %", "Barely: the worst year falls below the 120% goal") : tx("No: hay años en que sale más de lo que entra", "No: some years more goes out than comes in")}</td>
          </tr>; })}</tbody>
        </table></div>
      </div>

      <div style={card}>
        <h3 style={h3}>{tx("El patrimonio como empresa: cuánto factura y cuánto gana al año", "Your net worth as a business: annual revenue and profit")}</h3>
        <p style={lead}>{tx("Cada barra es lo que produce el patrimonio en un año (rentas + lo que crece invertido), en promedio de los 10 años. La parte gris se gasta para vivir; la de color es la utilidad, lo que queda y hace crecer el patrimonio. El % es sobre el patrimonio.", "Each bar is what your net worth earns in a year (income + invested growth), averaged over 10 years. The gray part is spent on living; the colored part is profit, what's left to grow your net worth. The % is of net worth.")}</p>
        {[...m].sort((a, b) => b.med.empresa.factura - a.med.empresa.factura).map((p) => <div key={p.k} style={{ display: "grid", gridTemplateColumns: "minmax(90px,26%) 1fr", gap: 8, alignItems: "center", fontSize: 12.5, padding: "5px 0" }}>
          <span style={{ textAlign: "right", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.nombre}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
            <span style={{ display: "flex", width: `${Math.max(2, p.med.empresa.factura / maxEmp * 72)}%`, height: 16 }}><span style={{ flex: p.med.empresa.gasto, background: INF.gris }} /><span style={{ flex: p.med.empresa.utilidad, background: p.color }} /></span>
            <span style={{ whiteSpace: "nowrap" }}><b>{fmM(p.med.empresa.factura)}</b> <span style={{ color: INF.tx2, fontSize: 12 }}>{fmPct(p.med.empresa.pct, 1)} {tx("del patrimonio", "of net worth")}</span></span>
          </span>
        </div>)}
      </div>
    </div>
  );
}
