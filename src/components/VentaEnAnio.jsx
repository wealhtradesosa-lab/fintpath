// 29-dic-2026 (Santiago: «si me voy a Año entrante debía mostrarme que tengo un saldo a favor de x plata y con ese saldo
// definir qué hacer ese año: pagar deudas, invertir, etc.»). Una tarjeta por cada activo que en Patrimonio dijiste que
// vendes este año: lo que te llega, la deuda conectada que se paga, lo disponible, y qué haces con esa plata.
import { useState } from "react";
import { tx, plata, nombreMes } from "../lib/region.js";
import { C, F, R } from "../lib/designTokens";
import { resumenUsos, pagaCompleta } from "../lib/ventaEnAnio.js";

const uid = () => "uv_" + Math.random().toString(36).slice(2, 10);
const num = (v) => { const x = Number(String(v ?? "").replace(/[^\d.-]/g, "")); return Number.isFinite(x) ? x : 0; };
const mesTxt = (m) => nombreMes(m).toLowerCase();

export default function VentaEnAnio({ ventas = [], cfg = {}, año, deudas = [], onChange, soloResumen = false }) {
  const [form, setForm] = useState(null); // { ventaId, tipo, ... }
  if (!ventas.length) return null;
  const card = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: R.lg, padding: 22, marginBottom: 16 };
  const input = { background: C.raised, border: `1px solid ${C.border}`, borderRadius: R.md, color: C.text, padding: "8px 10px", fontSize: 13, width: "100%", boxSizing: "border-box" };
  const btn = (primary) => ({ background: primary ? C.accent : C.raised, color: primary ? "#fff" : C.text, border: `1px solid ${primary ? C.accent : C.border}`, borderRadius: R.md, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", minHeight: 36 });
  const fila = (etq, valor, color, fuerte) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "6px 0", borderTop: `1px solid ${C.border}` }}>
      <span style={{ ...F.body, color: fuerte ? C.text : C.muted, fontWeight: fuerte ? 600 : 400 }}>{etq}</span>
      <span style={{ ...F.mono, color: color || C.text, fontWeight: fuerte ? 600 : 400, whiteSpace: "nowrap" }}>{valor}</span>
    </div>
  );
  const poner = (id, patch) => onChange && onChange({ ...cfg, [id]: { ...(cfg[id] || {}), ...patch } });
  const guardarUso = () => {
    const f = form, c = cfg[f.ventaId] || {};
    const uso = f.tipo === "deuda"
      ? { id: f.id || uid(), tipo: "deuda", ref: f.ref, nombre: (deudas.find((d) => d.key === f.ref) || {}).nombre || "", monto: num(f.monto), saldo: (deudas.find((d) => d.key === f.ref) || {}).saldo || num(f.saldo) || undefined }
      : { id: f.id || uid(), tipo: "invierte", nombre: f.nombre || tx("Inversión nueva", "New investment"), monto: num(f.monto), renta: num(f.renta), cat: f.cat || "Rendimiento", rentaDesde: num(f.rentaDesde) || undefined };
    if (!(uso.monto > 0) || (uso.tipo === "deuda" && !uso.ref)) return;
    const usos = (c.usos || []).filter((u) => u.id !== uso.id);
    poner(f.ventaId, { usos: [...usos, uso] });
    setForm(null);
  };
  const quitarUso = (vid, id) => poner(vid, { usos: ((cfg[vid] || {}).usos || []).filter((u) => u.id !== id) });

  return ventas.map((v) => {
    const c = cfg[v.id] || {};
    const { usado, libre } = resumenUsos(v, c);
    const pagadas = new Set([...v.deudas.map((d) => d.key), ...(c.usos || []).filter((u) => u.tipo === "deuda").map((u) => u.ref)]);
    const deudasLibres = deudas.filter((d) => !pagadas.has(d.key) || (form && form.ref === d.key));
    const enForm = form && form.ventaId === v.id;
    return (
      <div key={v.id} style={card} data-testid={`venta-${v.id}`}>
        <div style={{ fontSize: 12, color: C.subtle, fontWeight: 600, marginBottom: 2 }}>{tx("Venta estimada en Patrimonio", "Estimated sale from Net worth")}</div>
        <div style={{ fontSize: 20, fontWeight: 600, color: C.text, letterSpacing: "-0.01em" }}>{tx(`Vendes ${v.nombre} en ${mesTxt(v.mes)} de ${año}`, `You sell ${v.nombre} in ${nombreMes(v.mes)} ${año}`)}</div>
        {c.noVende ? (
          <div style={{ marginTop: 10 }}>
            <div style={F.body}>{tx(`En este escenario no la vendes en ${año}: su renta, sus gastos y su deuda siguen como hoy.`, `In this scenario you don't sell it in ${año}: its income, expenses and debt stay as today.`)}</div>
            {!soloResumen && <button type="button" style={{ ...btn(false), marginTop: 10 }} onClick={() => poner(v.id, { noVende: false })}>{tx("Sí la vendo en este escenario", "I do sell it in this scenario")}</button>}
          </div>
        ) : (<>
          <div style={{ marginTop: 12 }}>
            {fila(v.conPrecio ? tx("Precio estimado de venta", "Estimated sale price") : tx("Lo que vale hoy (no escribiste precio de venta)", "What it's worth today (no sale price entered)"), plata(v.precio))}
            {v.deudas.map((d) => (d.pagada
              ? fila(tx(`− Se paga ${d.nombre} (deuda de este activo, saldo de hoy)`, `− ${d.nombre} is paid off (this asset's debt, today's balance)`), plata(-d.saldo), C.warn)
              : fila(tx(`${d.nombre} (deuda de este activo): la venta no alcanza para pagarla completa; sigue con su cuota`, `${d.nombre} (this asset's debt): the sale doesn't cover it; its payment continues`), plata(d.saldo), C.danger)))}
            {fila(tx("Te queda disponible", "Available to you"), plata(v.disponible), C.ok, true)}
            {(c.usos || []).map((u) => (
              <div key={u.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "6px 0", borderTop: `1px solid ${C.border}` }}>
                <span style={{ ...F.body, color: C.muted }}>
                  {u.tipo === "deuda" ? (pagaCompleta(u) ? tx(`− Pagas ${u.nombre}: su cuota deja de salir desde ${mesTxt(v.mes)}`, `− You pay off ${u.nombre}: its payment stops from ${nombreMes(v.mes)}`) : tx(`− Abonas a ${u.nombre} (no la pagas completa: la cuota sigue igual)`, `− Partial payment to ${u.nombre} (not paid off: the payment stays the same)`))
                    : tx(`− ${u.nombre}${u.renta > 0 ? ` · te paga ${plata(u.renta)}/mes` : ""}`, `− ${u.nombre}${u.renta > 0 ? ` · pays you ${plata(u.renta)}/mo` : ""}`)}
                  {!soloResumen && <>{" "}<button type="button" onClick={() => setForm({ ventaId: v.id, ...u })} style={{ background: "none", border: "none", color: C.accent, cursor: "pointer", fontSize: 12, padding: "4px 2px" }}>{tx("Cambiar", "Edit")}</button>
                  <button type="button" onClick={() => quitarUso(v.id, u.id)} aria-label={tx(`Quitar ${u.nombre}`, `Remove ${u.nombre}`)} style={{ background: "none", border: "none", color: C.accent, cursor: "pointer", fontSize: 12, padding: "4px 2px" }}>{tx("Quitar", "Remove")}</button></>}
                </span>
                <span style={{ ...F.mono, whiteSpace: "nowrap" }}>{plata(-u.monto)}</span>
              </div>
            ))}
            {(c.usos || []).length > 0 && fila(libre >= 0 ? tx("Queda libre en tus cuentas", "Left free in your accounts") : tx("Te falta (usas más de lo que te llega)", "Short (you use more than you get)"), plata(libre), libre >= 0 ? C.ok : C.danger, true)}
          </div>
          <div style={{ ...F.caption, marginTop: 8, lineHeight: 1.5 }}>
            {v.ligados.length > 0 ? tx(`Desde ${mesTxt(v.mes)} dejan de contar ${v.ligados.map((l) => l.nombre).join(", ")}, que están conectados a este activo. `, `From ${nombreMes(v.mes)}, ${v.ligados.map((l) => l.nombre).join(", ")} stop counting (linked to this asset). `) : ""}
            {tx("Esta plata no entra como ingreso del mes: es capital que tienes disponible para decidir.", "This money isn't monthly income: it's capital you decide what to do with.")}
          </div>
          <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: R.md, border: `1px solid ${C.border}`, background: C.raised, ...F.caption, lineHeight: 1.5 }}>
            {v.ganancia != null
              ? tx(`Ganancia ocasional estimada: (${plata(v.precio)} − costo fiscal ${plata(v.costo)}) × 15 % ≈ ${plata(v.impuestoGO)}. Se paga en la declaración de ${año} (en ${año + 1}). Es una estimación: el costo fiscal puede ser mayor (reajuste del Art. 73); valídalo con tu contador.`, `Estimated capital gains tax: (${plata(v.precio)} − cost ${plata(v.costo)}) × 15 % ≈ ${plata(v.impuestoGO)}, paid in the ${año} return (in ${año + 1}). Estimate only; check with your accountant.`)
              : tx(`Sobre la ganancia de la venta pagarías ganancia ocasional (15 %) en la declaración de ${año}. Para estimarla escribe en Patrimonio el costo fiscal o el valor de compra. Valídalo con tu contador.`, `You'd pay capital gains tax (15 %) on the gain in the ${año} return. Enter the purchase cost in Net worth to estimate it.`)}
          </div>
          {!soloResumen && !enForm && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
              <div style={{ ...F.label, flex: "1 1 100%" }}>{tx("¿Qué haces con esa plata?", "What do you do with that money?")}</div>
              <button type="button" style={btn(true)} disabled={!deudasLibres.length} onClick={() => setForm({ ventaId: v.id, tipo: "deuda", ref: "", monto: "" })}>{tx("Pagar una deuda", "Pay off a debt")}</button>
              <button type="button" style={btn(true)} onClick={() => setForm({ ventaId: v.id, tipo: "invierte", nombre: "", monto: "", renta: "", cat: "Rendimiento" })}>{tx("Invertir, comprar o construir", "Invest, buy or build")}</button>
              <button type="button" style={btn(false)} onClick={() => poner(v.id, { noVende: true })}>{tx("En este escenario no la vendo", "I don't sell it in this scenario")}</button>
            </div>
          )}
          {!soloResumen && enForm && (
            <div style={{ marginTop: 12, padding: 12, borderRadius: R.md, border: `1px solid ${C.border}`, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
              {form.tipo === "deuda" ? (<>
                <label><div style={F.label}>{tx("¿Qué deuda pagas?", "Which debt?")}</div>
                  <select style={input} value={form.ref} onChange={(e) => { const d = deudas.find((x) => x.key === e.target.value); setForm({ ...form, ref: e.target.value, monto: d ? Math.round(d.saldo) : "" }); }}>
                    <option value="">{tx("Elige una deuda", "Choose a debt")}</option>
                    {deudasLibres.map((d) => <option key={d.key} value={d.key}>{d.nombre} · {tx("saldo", "balance")} {plata(d.saldo)}</option>)}
                  </select></label>
                <label><div style={F.label}>{tx("Cuánto pagas (saldo de hoy)", "How much (today's balance)")}</div><input style={input} inputMode="numeric" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} /></label>
              </>) : (<>
                <label><div style={F.label}>{tx("¿En qué? (nombre)", "In what? (name)")}</div><input style={input} placeholder={tx("Ej.: construir la bodega", "E.g.: build the warehouse")} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></label>
                <label><div style={F.label}>{tx("Cuánto pones", "How much")}</div><input style={input} inputMode="numeric" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value })} /></label>
                <label><div style={F.label}>{tx("¿Te paga una renta al mes? (opcional)", "Monthly income from it? (optional)")}</div><input style={input} inputMode="numeric" value={form.renta} onChange={(e) => setForm({ ...form, renta: e.target.value })} /></label>
                {num(form.renta) > 0 && (<>
                  <label><div style={F.label}>{tx("¿Qué tipo de renta?", "Income type")}</div>
                    <select style={input} value={form.cat} onChange={(e) => setForm({ ...form, cat: e.target.value })}>
                      <option value="Rendimiento">{tx("Rendimientos", "Returns")}</option>
                      <option value="Arriendo">{tx("Arriendo", "Rent")}</option>
                    </select></label>
                  <label><div style={F.label}>{tx("Desde qué mes", "From which month")}</div>
                    <select style={input} value={form.rentaDesde || Math.min(12, v.mes + 1)} onChange={(e) => setForm({ ...form, rentaDesde: e.target.value })}>
                      {Array.from({ length: 13 - v.mes }, (_, i) => v.mes + i).map((m) => <option key={m} value={m}>{nombreMes(m)}</option>)}
                    </select></label>
                </>)}
              </>)}
              <div style={{ display: "flex", gap: 8, alignItems: "end" }}>
                <button type="button" style={btn(true)} onClick={guardarUso}>{tx("Guardar", "Save")}</button>
                <button type="button" style={btn(false)} onClick={() => setForm(null)}>{tx("Cancelar", "Cancel")}</button>
              </div>
            </div>
          )}
        </>)}
      </div>
    );
  });
}
