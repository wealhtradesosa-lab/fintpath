// ═══════════════════════════════════════════════════════════════════════════
// PagoGuiado — «¿Cuánto vale al año?» → «¿Cómo lo pagas?»
// 9-dic-2026 (Santiago, propuesto el 7-dic y aprobado: "Adelante"). Mucha gente
// sabe lo que le cuesta algo en el año (Brookfort US$12.000, una matrícula, un
// seguro) pero no cómo meterlo como «cada mes / una vez al año / varía». Aquí se
// escribe el total y luego se elige cómo se paga:
//   · De una vez        → frecuencia "anual", m = total, mesPago
//   · Igual cada mes    → frecuencia "mensual", m = total ÷ meses (de qué mes a qué mes)
//   · En cuotas         → frecuencia "variable", N cuotas iguales desde un mes
//   · Con abonos        → frecuencia "variable", casillas por mes y cuánto falta
// Se guarda en el mismo modelo de siempre (el motor no cambia) más `guiado`
// para reabrir el formulario como se llenó.
// ═══════════════════════════════════════════════════════════════════════════

import { MESES } from "../lib/flowHelpers.js";

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const MODOS = [
  { v: "unaVez", l: "De una vez", d: "Un solo pago en el año" },
  { v: "cadaMes", l: "Igual cada mes", d: "El total repartido en partes iguales" },
  { v: "cuotas", l: "En cuotas", d: "Un número de cuotas iguales desde un mes" },
  { v: "abonos", l: "Con abonos", d: "Pones cuánto pagas cada mes" },
];

/** Total del año de un gasto ya cargado (para reabrirlo en este formulario). */
export function totalAnualDe(form = {}) {
  const f = form.frecuencia || "mensual";
  if (f === "variable") return (form.montosMensuales || []).reduce((s, v) => s + num(v), 0);
  if (f === "mensual") { const d = num(form.desdeMes) || 1, h = num(form.hastaMes) || 12; return num(form.m) * Math.max(1, h - d + 1); }
  if (f === "anual" || f === "unico") return num(form.m);
  if (f === "semestral") return num(form.m) * 2;
  if (f === "trimestral") return num(form.m) * 4;
  return num(form.m) * 12;
}

/** Lo que se escribe en el formulario de gasto para un total y un modo. Pura, se prueba aparte. */
export function patchDeGuiado(g) {
  const total = Math.max(0, num(g.total));
  const modo = g.modo || "unaVez";
  const base = { guiado: { total, modo, mes: num(g.mes) || 1, desdeMes: num(g.desdeMes) || 1, hastaMes: num(g.hastaMes) || 12, cuotas: Math.max(1, Math.min(12, Math.round(num(g.cuotas)) || 1)), abonos: Array.isArray(g.abonos) ? g.abonos.map(num) : new Array(12).fill(0) }, t: "f" };
  const G = base.guiado;
  if (modo === "unaVez") return { ...base, frecuencia: "anual", m: String(total), mesPago: G.mes, desdeMes: 1, hastaMes: 12, vigenciaModo: undefined };
  if (modo === "cadaMes") {
    const d = Math.min(G.desdeMes, G.hastaMes), h = Math.max(G.desdeMes, G.hastaMes), meses = h - d + 1;
    return { ...base, frecuencia: "mensual", m: String(Math.round(total / meses)), desdeMes: d, hastaMes: h, vigenciaModo: d === 1 && h === 12 ? undefined : "limitada" };
  }
  if (modo === "cuotas") {
    const n = Math.min(G.cuotas, 13 - G.mes), cada = Math.floor(total / n), arr = new Array(12).fill(0);
    for (let k = 0; k < n; k++) arr[G.mes - 1 + k] = cada;
    arr[G.mes - 1 + n - 1] += total - cada * n; // el redondeo va en la última cuota
    return { ...base, frecuencia: "variable", montosMensuales: arr, desdeMes: 1, hastaMes: 12, vigenciaModo: undefined };
  }
  const arr = Array.from({ length: 12 }, (_, i) => num(G.abonos[i]));
  return { ...base, frecuencia: "variable", montosMensuales: arr, desdeMes: 1, hastaMes: 12, vigenciaModo: undefined };
}

export default function PagoGuiado({ form, setForm, T }) {
  const mon = form.moneda || "COP";
  const fm = (n) => (mon === "USD" ? "US$" : "$") + Math.round(n).toLocaleString("es-CO");
  const g = form.guiado || { total: totalAnualDe(form) || "", modo: "unaVez", mes: num(form.mesPago) || 1, desdeMes: 1, hastaMes: 12, cuotas: 2, abonos: Array.isArray(form.montosMensuales) ? form.montosMensuales.map(num) : new Array(12).fill(0) };
  const pon = (cambio) => setForm((p) => ({ ...p, ...patchDeGuiado({ ...g, ...cambio }) }));
  const total = num(g.total);
  const lbl = { fontSize: 12, fontWeight: 600, color: T.txt2, display: "block", marginBottom: 6 };
  const inp = { width: "100%", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "10px 12px", color: T.txt, fontSize: 14, outline: "none", boxSizing: "border-box" };
  const sel = { ...inp, padding: "8px 12px", fontSize: 13 };
  const selMes = (v, on) => <select value={v} onChange={(e) => on(Number(e.target.value))} style={sel}>{MESES.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}</select>;
  const abonos = Array.from({ length: 12 }, (_, i) => num((g.abonos || [])[i]));
  const asignado = abonos.reduce((s, v) => s + v, 0), dif = total - asignado;

  return (
    <div style={{ gridColumn: "1/-1", display: "grid", gap: 14 }}>
      <div>
        <label style={lbl}>1. ¿Cuánto vale en el año? ({mon === "USD" ? "US$" : "$ pesos"})</label>
        <input id="pg-total" type="number" inputMode="numeric" value={num(g.total) > 0 ? g.total : ""} placeholder="0" style={inp}
          onChange={(e) => pon({ total: e.target.value })} />
        <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
          {["COP", "USD"].map((m) => <button key={m} type="button" onClick={() => setForm((p) => ({ ...p, moneda: m }))}
            style={{ flex: 1, minHeight: 36, borderRadius: 8, border: `1px solid ${mon === m ? "#00c805" : T.border}`, background: mon === m ? "rgba(0,200,5,0.08)" : "transparent", color: mon === m ? "#00c805" : T.txt2, fontSize: 12, cursor: "pointer" }}>{m === "COP" ? "Pesos (COP)" : "Dólares (USD)"}</button>)}
        </div>
      </div>

      <div>
        <label style={lbl}>2. ¿Cómo lo pagas?</label>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 6 }}>
          {MODOS.map((m) => { const on = (g.modo || "unaVez") === m.v; return (
            <button key={m.v} type="button" id={`pg-modo-${m.v}`} onClick={() => pon({ modo: m.v })}
              style={{ textAlign: "left", minHeight: 56, padding: "8px 10px", borderRadius: 8, border: `1px solid ${on ? "#00c805" : T.border}`, background: on ? "rgba(0,200,5,0.08)" : T.bg3, color: on ? "#00c805" : T.txt, cursor: "pointer" }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>{m.l}</div>
              <div style={{ fontSize: 11, color: T.txt3, marginTop: 2 }}>{m.d}</div>
            </button>); })}
        </div>
      </div>

      {g.modo === "unaVez" || !g.modo ? (
        <div><label style={lbl}>¿En qué mes lo pagas?</label>{selMes(g.mes || 1, (v) => pon({ mes: v }))}
          {total > 0 && <div style={{ fontSize: 12, color: T.txt2, marginTop: 6 }}>Pagas {fm(total)} en {MESES.find((x) => x.v === (g.mes || 1))?.l}.</div>}</div>
      ) : g.modo === "cadaMes" ? (
        <div><label style={lbl}>¿De qué mes a qué mes?</label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>{selMes(g.desdeMes || 1, (v) => pon({ desdeMes: v }))}{selMes(g.hastaMes || 12, (v) => pon({ hastaMes: v }))}</div>
          {total > 0 && (() => { const d = Math.min(g.desdeMes || 1, g.hastaMes || 12), h = Math.max(g.desdeMes || 1, g.hastaMes || 12), n = h - d + 1; return <div style={{ fontSize: 12, color: T.txt2, marginTop: 6 }}>Pagas {fm(total / n)} al mes durante {n} {n === 1 ? "mes" : "meses"}.</div>; })()}</div>
      ) : g.modo === "cuotas" ? (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div><label style={lbl}>¿Cuántas cuotas?</label>
            <select value={g.cuotas || 2} onChange={(e) => pon({ cuotas: Number(e.target.value) })} style={sel}>{Array.from({ length: 12 }, (_, i) => i + 1).map((k) => <option key={k} value={k}>{k}</option>)}</select></div>
          <div><label style={lbl}>¿Desde qué mes?</label>{selMes(g.mes || 1, (v) => pon({ mes: v }))}</div>
          {total > 0 && (() => { const n = Math.min(g.cuotas || 2, 13 - (g.mes || 1)); return <div style={{ gridColumn: "1/-1", fontSize: 12, color: T.txt2 }}>
            {n} {n === 1 ? "cuota" : "cuotas"} de {fm(total / n)}, de {MESES.find((x) => x.v === (g.mes || 1))?.l} a {MESES.find((x) => x.v === (g.mes || 1) + n - 1)?.l}.
            {n < (g.cuotas || 2) && <span style={{ color: "#f59e0b" }}> Solo caben {n} en lo que queda del año.</span>}</div>; })()}
        </div>
      ) : (
        <div><label style={lbl}>¿Cuánto abonas cada mes?</label>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(96px, 1fr))", gap: 6 }}>
            {MESES.map((m, i) => <label key={m.v} style={{ fontSize: 11, color: T.txt3 }}>{m.l.slice(0, 3)}
              <input type="number" inputMode="numeric" value={abonos[i] || ""} placeholder="0" style={{ ...inp, padding: "8px", fontSize: 13, marginTop: 2 }}
                onChange={(e) => { const a = abonos.slice(); a[i] = num(e.target.value); pon({ abonos: a }); }} /></label>)}
          </div>
          {total > 0 && <div style={{ fontSize: 13, marginTop: 8, color: Math.abs(dif) < 1 ? "#00c805" : dif > 0 ? "#f59e0b" : "#ff5000" }}>
            {Math.abs(dif) < 1 ? `Listo: abonas los ${fm(total)} completos.` : dif > 0 ? `Llevas ${fm(asignado)} de ${fm(total)}: te falta asignar ${fm(dif)}.` : `Te pasaste ${fm(-dif)} del total (${fm(asignado)} de ${fm(total)}).`}
            {Math.abs(dif) >= 1 && dif > 0 && <button type="button" onClick={() => { const a = abonos.slice(); const libres = a.map((v, i) => (v > 0 ? -1 : i)).filter((i) => i >= 0); if (!libres.length) return; const c = Math.floor(dif / libres.length); libres.forEach((i, k) => { a[i] = c + (k === libres.length - 1 ? dif - c * libres.length : 0); }); pon({ abonos: a }); }}
              style={{ marginLeft: 8, background: "none", border: "none", padding: 0, color: "#3b82f6", cursor: "pointer", fontSize: 12, textDecoration: "underline" }}>Repartir lo que falta en los meses vacíos</button>}
          </div>}
        </div>
      )}
    </div>
  );
}
