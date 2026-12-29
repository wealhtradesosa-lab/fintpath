// 29-dic-2026 (Santiago: «si me voy a Año entrante debía mostrarme que tengo un saldo a favor de x plata y con ese saldo
// definir qué hacer ese año: pagar deudas, invertir, etc.»). Una tarjeta por cada activo que en Patrimonio dijiste que
// vendes este año: lo que te llega, la deuda conectada que se paga, lo disponible, y qué haces con esa plata.
// 29-dic-2026 (Santiago: «para el año siguiente debería primero mostrar qué activos se tienen para dicho año, y lo que se
// venda o cambie altera gastos, deudas e ingresos»). Ahora es la sección A del Año entrante: todos tus activos, lo que tienen
// conectado y si siguen, se venden (en Patrimonio o en este escenario) o vencen.
import { useState } from "react";
import { tx, plata, nombreMes } from "../lib/region.js";
import { C, F, R } from "../lib/designTokens";
import { resumenUsos, pagaCompleta, hiloVenta, mesUso } from "../lib/ventaEnAnio.js";

const uid = () => "uv_" + Math.random().toString(36).slice(2, 10);
const num = (v) => { if (typeof v === "number") return Number.isFinite(v) ? v : 0; const x = Number(String(v ?? "").replace(/\D/g, "")); return Number.isFinite(x) ? x : 0; };
// 29-dic-2026 (Santiago: «que separe por miles y que además permita poner valor o porcentaje»).
const miles = (v) => { const d = String(v ?? "").replace(/\D/g, ""); return d ? Number(d).toLocaleString("es-CO") : ""; };
const pctNum = (v) => { const x = Number(String(v ?? "").replace(",", ".").replace(/[^\d.]/g, "")); return Number.isFinite(x) ? x : 0; };
/** Monto de un uso: en pesos, o en % de lo disponible. */
export const montoUso = (f, disponible) => (f.montoModo === "pct" ? Math.round(disponible * pctNum(f.montoPct) / 100) : num(f.monto));
/** Renta al mes: en pesos, o % de rentabilidad anual sobre lo que pones. */
export const rentaUso = (f, monto) => (f.rentaModo === "no" ? 0 : f.rentaModo === "pct" ? Math.round(monto * pctNum(f.rentaPct) / 100 / 12) : num(f.renta));
const mesTxt = (m) => nombreMes(m).toLowerCase();

export default function VentaEnAnio({ activos = [], cfg = {}, año, deudas = [], onChange, soloResumen = false, renderLigados = null, formInicial = null }) {
  const [form, setForm] = useState(formInicial); // { ventaId, tipo, ... }
  // Primero lo que se vende o vence, luego lo que tiene renta, gastos o deudas conectadas, y al final el resto.
  const peso = (a) => (a.estado !== "sigue" ? 0 : a.ligados.length + a.deudas.length > 0 ? 1 : 2);
  const ventas = soloResumen ? activos.filter((a) => a.estado !== "sigue") : [...activos].sort((a, b) => peso(a) - peso(b));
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
      ? { id: f.id || uid(), tipo: "deuda", ref: f.ref, nombre: (deudas.find((d) => d.key === f.ref) || {}).nombre || "", monto: num(f.monto), saldo: (deudas.find((d) => d.key === f.ref) || {}).saldo || num(f.saldo) || undefined, mes: Number(f.mes) || undefined }
      : (() => { const v = ventas.find((x) => x.id === f.ventaId) || {}; const monto = montoUso(f, v.disponible || 0); return { id: f.id || uid(), tipo: "invierte", nombre: f.nombre || tx("Inversión nueva", "New investment"), monto, renta: rentaUso(f, monto), rentaModo: f.rentaModo === "pct" ? "pct" : undefined, rentaPct: f.rentaModo === "pct" ? pctNum(f.rentaPct) : undefined, montoModo: f.montoModo, montoPct: f.montoModo === "pct" ? pctNum(f.montoPct) : undefined, cat: f.cat || "Rendimiento", rentaDesde: num(f.rentaDesde) || undefined, mes: Number(f.mes) || undefined }; })();
    if (!(uso.monto > 0) || (uso.tipo === "deuda" && !uso.ref)) return;
    const usos = (c.usos || []).filter((u) => u.id !== uso.id);
    poner(f.ventaId, { usos: [...usos, uso] });
    setForm(null);
  };
  const modo = (campo, a, b) => (
    <span role="group" style={{ display: "inline-flex", gap: 4, textTransform: "none", letterSpacing: 0 }}>
      {[["", a], ["pct", b]].map(([m, l]) => (
        <button key={m || "v"} type="button" aria-pressed={(form?.[campo] || "") === m} onClick={() => setForm({ ...form, [campo]: m || undefined })}
          style={{ fontSize: 11, padding: "2px 8px", borderRadius: R.pill, cursor: "pointer", border: `1px solid ${(form?.[campo] || "") === m ? C.text : C.border}`, background: (form?.[campo] || "") === m ? C.raised : "transparent", color: (form?.[campo] || "") === m ? C.text : C.muted, fontWeight: (form?.[campo] || "") === m ? 700 : 500 }}>{l}</button>
      ))}
    </span>
  );
  const quitarUso = (vid, id) => poner(vid, { usos: ((cfg[vid] || {}).usos || []).filter((u) => u.id !== id) });

  const KIND = { ing: tx("ingreso", "income"), gas: tx("gasto", "expense") };
  const conectados = (v) => [...v.ligados.map((l) => `${l.nombre} (${KIND[l.kind] || ""})`), ...v.deudas.map((d) => `${d.nombre} (${tx("deuda", "debt")})`)];
  const venderAqui = () => {
    const f = form;
    poner(f.ventaId, { vende: true, noVende: false, mes: Number(f.mes) || 1, precio: num(f.precio) || undefined });
    setForm(null);
  };
  // 29-dic-2026 (Santiago: «muchos problemas de diagramación en los campos de formularios»). El formulario va en filas
  // ordenadas: qué, cuánto y cuándo, si te paga renta, y abajo los botones.
  const campo = (label, control, nota, ancho) => (
    <label style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0, gridColumn: ancho ? "1 / -1" : undefined }}>
      <span style={F.label}>{label}</span>{control}{nota ? <span style={F.caption}>{nota}</span> : null}
    </label>
  );
  const segmento = (campoF, opciones) => (
    <div role="group" style={{ display: "flex", gap: 6, flexWrap: "wrap", gridColumn: "1 / -1" }}>
      {opciones.map(([val, l]) => { const on = (form?.[campoF] ?? opciones[0][0]) === val; return (
        <button key={val} type="button" aria-pressed={on} onClick={() => setForm({ ...form, [campoF]: val })}
          style={{ padding: "6px 12px", borderRadius: R.pill, fontSize: 13, cursor: "pointer", border: `1px solid ${on ? C.text : C.border}`, background: on ? C.raised : "transparent", color: on ? C.text : C.muted, fontWeight: on ? 700 : 500 }}>{l}</button>); })}
    </div>
  );
  const meses = (desde) => Array.from({ length: 13 - desde }, (_, i) => desde + i);
  const formUso = (v, deudasLibres) => {
    const mesF = Number(form.mes) || v.mes, monto = form.tipo === "invierte" ? montoUso(form, v.disponible) : num(form.monto), renta = form.tipo === "invierte" ? rentaUso(form, monto) : 0;
    const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, alignItems: "start" };
    return (
      <div style={{ marginTop: 12, padding: 16, borderRadius: R.md, border: `1px solid ${C.border}`, background: C.surface, display: "flex", flexDirection: "column", gap: 14, maxWidth: 720 }}>
        <div style={F.h3}>{form.tipo === "deuda" ? tx("Pagar una deuda con esta plata", "Pay off a debt with this money") : tx("Invertir, comprar o construir con esta plata", "Invest, buy or build with this money")}</div>
        {form.tipo === "deuda" ? (
          <div style={grid}>
            {campo(tx("¿Qué deuda pagas?", "Which debt?"), <select style={input} value={form.ref} onChange={(e) => { const d = deudas.find((x) => x.key === e.target.value); setForm({ ...form, ref: e.target.value, monto: d ? Math.round(d.saldo) : "" }); }}>
              <option value="">{tx("Elige una deuda", "Choose a debt")}</option>
              {deudasLibres.map((d) => <option key={d.key} value={d.key}>{d.nombre} · {tx("saldo", "balance")} {plata(d.saldo)}</option>)}
            </select>, null, true)}
            {campo(tx("Cuánto pagas", "How much"), <input style={input} inputMode="numeric" value={miles(form.monto)} onChange={(e) => setForm({ ...form, monto: e.target.value.replace(/\D/g, "") })} />, tx("Saldo de hoy; si pagas menos, la cuota sigue.", "Today's balance; if you pay less, the payment continues."))}
            {campo(tx("¿En qué mes?", "Which month?"), <select style={input} value={mesF} onChange={(e) => setForm({ ...form, mes: Number(e.target.value) })}>{meses(v.mes).map((m) => <option key={m} value={m}>{nombreMes(m)}{m === v.mes ? tx(" (mes de la venta)", " (sale month)") : ""}</option>)}</select>, tx("Desde ese mes deja de salir la cuota.", "The payment stops from that month."))}
          </div>
        ) : (<>
          <div style={grid}>
            {campo(tx("¿En qué?", "In what?"), <input style={input} placeholder={tx("Ej.: BTG, construir la bodega", "E.g.: fund, build the warehouse")} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />, null, true)}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={F.label}>{tx("Cuánto pones", "How much")}</span>
              {segmento("montoModo", [["", tx("Valor", "Amount")], ["pct", tx("% de lo disponible", "% of available")]])}
              {form.montoModo === "pct"
                ? <input style={input} inputMode="decimal" placeholder="Ej.: 50" value={form.montoPct ?? ""} onChange={(e) => setForm({ ...form, montoPct: e.target.value })} aria-label={tx("Porcentaje de lo disponible", "Percent of available")} />
                : <input style={input} inputMode="numeric" placeholder="Ej.: 800.000.000" value={miles(form.monto)} onChange={(e) => setForm({ ...form, monto: e.target.value.replace(/\D/g, "") })} aria-label={tx("Cuánto pones", "How much")} />}
              <span style={F.caption}>{form.montoModo === "pct" ? <>{pctNum(form.montoPct)} % × {plata(v.disponible)} = <b style={{ color: C.text }}>{plata(monto)}</b></> : tx(`Tienes disponible ${plata(v.disponible)}.`, `You have ${plata(v.disponible)} available.`)}</span>
            </div>
            {campo(tx("¿En qué mes la pones?", "Which month?"), <select style={input} value={mesF} onChange={(e) => setForm({ ...form, mes: Number(e.target.value) })}>{meses(v.mes).map((m) => <option key={m} value={m}>{nombreMes(m)}{m === v.mes ? tx(" (mes de la venta)", " (sale month)") : ""}</option>)}</select>)}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={F.label}>{tx("¿Te paga una renta?", "Does it pay you income?")}</span>
            {segmento("rentaModo", [["pct", tx("Sí, un % anual", "Yes, a yearly %")], ["valor", tx("Sí, un valor al mes", "Yes, a monthly amount")], ["no", tx("No", "No")]])}
            {form.rentaModo !== "no" && (
              <div style={grid}>
                {form.rentaModo === "pct"
                  ? campo(tx("Rentabilidad anual (%)", "Yearly return (%)"), <input style={input} inputMode="decimal" placeholder="Ej.: 12" value={form.rentaPct ?? ""} onChange={(e) => setForm({ ...form, rentaPct: e.target.value })} />, <>{plata(monto)} × {pctNum(form.rentaPct)} % ÷ 12 = <b style={{ color: C.text }}>{plata(renta)}{tx("/mes", "/mo")}</b></>)
                  : campo(tx("Renta al mes", "Monthly income"), <input style={input} inputMode="numeric" placeholder="Ej.: 8.000.000" value={miles(form.renta)} onChange={(e) => setForm({ ...form, renta: e.target.value.replace(/\D/g, "") })} />)}
                {campo(tx("Empieza a pagar en", "Starts paying in"), <select style={input} value={Math.max(mesF, Number(form.rentaDesde) || Math.min(12, mesF + 1))} onChange={(e) => setForm({ ...form, rentaDesde: e.target.value })}>{meses(mesF).map((m) => <option key={m} value={m}>{nombreMes(m)}</option>)}</select>)}
                {campo(tx("Tipo de renta (para el impuesto)", "Income type (for tax)"), <select style={input} value={form.cat} onChange={(e) => setForm({ ...form, cat: e.target.value })}><option value="Rendimiento">{tx("Rendimientos financieros", "Financial returns")}</option><option value="Arriendo">{tx("Arriendo", "Rent")}</option></select>)}
              </div>
            )}
          </div>
        </>)}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", borderTop: `1px solid ${C.border}`, paddingTop: 12 }}>
          <button type="button" style={btn(false)} onClick={() => setForm(null)}>{tx("Cancelar", "Cancel")}</button>
          <button type="button" style={btn(true)} onClick={guardarUso}>{tx("Guardar", "Save")}</button>
        </div>
      </div>
    );
  };
  const items = ventas.map((v) => {
    const c = cfg[v.id] || {};
    const { usado, libre } = resumenUsos(v, c);
    const pagadas = new Set([...v.deudas.map((d) => d.key), ...(c.usos || []).filter((u) => u.tipo === "deuda").map((u) => u.ref)]);
    const deudasLibres = deudas.filter((d) => !pagadas.has(d.key) || (form && form.ref === d.key));
    const enForm = form && form.ventaId === v.id;
    return (
      <div key={v.id} style={soloResumen ? card : { padding: "14px 0", borderTop: `1px solid ${C.border}` }} data-testid={`venta-${v.id}`}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ fontSize: v.estado === "sigue" ? 15 : 18, fontWeight: 600, color: C.text, flex: "1 1 240px", minWidth: 0 }}>
            {v.estado === "vende" ? tx(`Vendes ${v.nombre} en ${mesTxt(v.mes)} de ${año}`, `You sell ${v.nombre} in ${nombreMes(v.mes)} ${año}`)
              : v.estado === "vence" ? tx(`${v.nombre} vence en ${mesTxt(v.mes)} de ${año}: te devuelven su valor`, `${v.nombre} matures in ${nombreMes(v.mes)} ${año}`)
              : v.nombre}
          </div>
          {/* 29-dic-2026 (Santiago: «el botón de vender dicha propiedad debe estar visible arriba, al lado del título»). */}
          {!soloResumen && v.estado === "sigue" && !(form && form.ventaId === v.id && form.tipo === "vender") && (c.noVende
            ? <button type="button" style={{ ...btn(true), padding: "6px 14px" }} onClick={() => poner(v.id, { noVende: false })}>{tx("Sí lo vendo, como en Patrimonio", "I do sell it, as in Net worth")}</button>
            : <button type="button" style={{ ...btn(true), padding: "6px 14px" }} onClick={() => setForm({ ventaId: v.id, tipo: "vender", mes: 1, precio: Math.round(v.valorHoy) || "" })}>{tx("Vender en este escenario", "Sell in this scenario")}</button>)}
          <span style={{ fontSize: 12, fontWeight: 700, padding: "2px 10px", borderRadius: R.pill, color: v.estado === "sigue" ? C.ok : C.warn, border: `1px solid ${v.estado === "sigue" ? C.ok : C.warn}` }}>
            {v.estado === "sigue" ? tx(`Sigue todo ${año}`, `Stays all ${año}`) : v.origen === "escenario" ? tx("Venta en este escenario", "Sale in this scenario") : v.estado === "vence" ? tx("Fecha de Patrimonio", "Date from Net worth") : tx("Venta estimada en Patrimonio", "Estimated sale from Net worth")}
          </span>
        </div>
        {v.estado === "sigue" && (
          <div style={{ marginTop: 6 }}>
            <div style={F.caption}>{v.oculto ? tx("En Patrimonio está apagado del simulador (no suma a tu patrimonio aquí); se muestra porque tiene cosas conectadas. ", "Hidden from the simulator in Net worth; shown because it has linked items. ") : ""}{tx(`Vale hoy ${plata(v.valorHoy)}.`, `Worth ${plata(v.valorHoy)} today.`)}{c.noVende ? tx(` En Patrimonio está su venta en ${año}; en este escenario no lo vendes: su renta, sus gastos y su deuda siguen.`, ` Net worth has it sold in ${año}; in this scenario you keep it.`) : ""}</div>
            {!soloResumen && form && form.ventaId === v.id && form.tipo === "vender" && (
              <div style={{ marginTop: 10, padding: 12, borderRadius: R.md, border: `1px solid ${C.border}`, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
                <label><div style={F.label}>{tx(`En qué mes de ${año}`, `Which month of ${año}`)}</div>
                  <select style={input} value={form.mes} onChange={(e) => setForm({ ...form, mes: Number(e.target.value) })}>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => <option key={m} value={m}>{nombreMes(m)}</option>)}
                  </select></label>
                <label><div style={F.label}>{tx("Precio estimado de venta", "Estimated sale price")}</div><input style={input} inputMode="numeric" value={miles(form.precio)} onChange={(e) => setForm({ ...form, precio: e.target.value.replace(/\D/g, "") })} /></label>
                <div style={{ ...F.caption, gridColumn: "1 / -1" }}>{tx("Desde ese mes se apagan solos su renta, sus gastos y su deuda conectados. Solo en este escenario: Patrimonio no cambia.", "From that month its linked income, expenses and debt turn off. Only in this scenario.")}</div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" style={btn(true)} onClick={venderAqui}>{tx("Vender en este escenario", "Sell in this scenario")}</button>
                  <button type="button" style={btn(false)} onClick={() => setForm(null)}>{tx("Cancelar", "Cancel")}</button>
                </div>
              </div>
            )}
          </div>
        )}
        {renderLigados ? renderLigados(v) : conectados(v).length > 0 && <div style={{ ...F.caption, marginTop: 4 }}>{tx("Conectado a este activo: ", "Linked to this asset: ")}{conectados(v).join(" · ")}</div>}
        {v.estado !== "sigue" && (<>
          <div style={{ marginTop: 12 }}>
            {fila(v.estado === "vence" ? tx("Lo que te devuelven (valor de hoy)", "What you get back (today's value)") : v.conPrecio ? tx("Precio estimado de venta", "Estimated sale price") : tx("Lo que vale hoy (no escribiste precio de venta)", "What it's worth today (no sale price entered)"), plata(v.precio))}
            {v.deudas.map((d) => (d.pagada
              ? fila(tx(`− Se paga ${d.nombre} (deuda de este activo, saldo de hoy)`, `− ${d.nombre} is paid off (this asset's debt, today's balance)`), plata(-d.saldo), C.warn)
              : fila(tx(`${d.nombre} (deuda de este activo): la venta no alcanza para pagarla completa; sigue con su cuota`, `${d.nombre} (this asset's debt): the sale doesn't cover it; its payment continues`), plata(d.saldo), C.danger)))}
            {fila(tx("Te queda disponible", "Available to you"), plata(v.disponible), C.ok, true)}
            {(c.usos || []).map((u) => (
              <div key={u.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "6px 0", borderTop: `1px solid ${C.border}` }}>
                <span style={{ ...F.body, color: C.muted }}>
                  {u.tipo === "deuda" ? (pagaCompleta(u) ? tx(`− En ${mesTxt(mesUso(u, v))} pagas ${u.nombre}: su cuota deja de salir desde ese mes`, `− In ${nombreMes(mesUso(u, v))} you pay off ${u.nombre}`) : tx(`− Abonas a ${u.nombre} (no la pagas completa: la cuota sigue igual)`, `− Partial payment to ${u.nombre} (not paid off: the payment stays the same)`))
                    : tx(`− En ${mesTxt(mesUso(u, v))}: ${u.nombre}${u.renta > 0 ? ` · te paga ${plata(u.renta)}/mes` : ""}`, `− In ${nombreMes(mesUso(u, v))}: ${u.nombre}${u.renta > 0 ? ` · pays you ${plata(u.renta)}/mo` : ""}`)}
                  {!soloResumen && <>{" "}<button type="button" onClick={() => setForm({ ventaId: v.id, ...u, ...(u.tipo === "invierte" ? { rentaModo: u.renta > 0 ? (u.rentaModo === "pct" ? "pct" : "valor") : "no" } : {}) })} style={{ background: "none", border: "none", color: C.accent, cursor: "pointer", fontSize: 12, padding: "4px 2px" }}>{tx("Cambiar", "Edit")}</button>
                  <button type="button" onClick={() => quitarUso(v.id, u.id)} aria-label={tx(`Quitar ${u.nombre}`, `Remove ${u.nombre}`)} style={{ background: "none", border: "none", color: C.accent, cursor: "pointer", fontSize: 12, padding: "4px 2px" }}>{tx("Quitar", "Remove")}</button></>}
                </span>
                <span style={{ ...F.mono, whiteSpace: "nowrap" }}>{plata(-u.monto)}</span>
              </div>
            ))}
            {(c.usos || []).length > 0 && (
              <div style={{ marginTop: 8, padding: "8px 12px", borderRadius: R.md, background: C.raised }} data-testid={`hilo-${v.id}`}>
                <div style={{ ...F.label, marginBottom: 4 }}>{tx("El hilo de esta plata, mes a mes", "This money, month by month")}</div>
                {hiloVenta(v, c).map((e, i) => (
                  <div key={i} style={{ display: "grid", gridTemplateColumns: "90px 1fr auto auto", gap: 10, alignItems: "baseline", padding: "3px 0", ...F.caption }}>
                    <span style={{ color: C.text, fontWeight: 600 }}>{nombreMes(e.mes)}</span>
                    <span>{e.tipo === "llega" ? tx(`Te llega (venta de ${e.nombre})`, `You receive (sale of ${e.nombre})`) : e.tipo === "deuda" ? tx(`Pagas ${e.nombre}`, `You pay ${e.nombre}`) : e.nombre}</span>
                    <span style={{ ...F.mono, fontSize: 12, color: e.monto >= 0 ? C.ok : C.text }}>{e.monto >= 0 ? "+" : ""}{plata(e.monto)}</span>
                    <span style={{ ...F.mono, fontSize: 12, color: e.saldo >= 0 ? C.muted : C.danger }}>{tx("queda", "left")} {plata(e.saldo)}</span>
                  </div>
                ))}
              </div>
            )}
            {(c.usos || []).length > 0 && fila(libre >= 0 ? tx("Queda libre en tus cuentas", "Left free in your accounts") : tx("Te falta (usas más de lo que te llega)", "Short (you use more than you get)"), plata(libre), libre >= 0 ? C.ok : C.danger, true)}
          </div>
          <div style={{ ...F.caption, marginTop: 8, lineHeight: 1.5 }}>
            {v.ligados.length > 0 ? tx(`Desde ${mesTxt(v.mes)} dejan de contar ${v.ligados.map((l) => l.nombre).join(", ")}, que están conectados a este activo. `, `From ${nombreMes(v.mes)}, ${v.ligados.map((l) => l.nombre).join(", ")} stop counting (linked to this asset). `) : ""}
            {tx("Esta plata no entra como ingreso del mes: es capital que tienes disponible para decidir.", "This money isn't monthly income: it's capital you decide what to do with.")}
          </div>
          {v.estado === "vende" && <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: R.md, border: `1px solid ${C.border}`, background: C.raised, ...F.caption, lineHeight: 1.5 }}>
            {v.ganancia != null
              ? tx(`Ganancia ocasional estimada: (${plata(v.precio)} − costo fiscal ${plata(v.costo)}) × 15 % ≈ ${plata(v.impuestoGO)}. Se paga en la declaración de ${año} (en ${año + 1}). Es una estimación: el costo fiscal puede ser mayor (reajuste del Art. 73); valídalo con tu contador.`, `Estimated capital gains tax: (${plata(v.precio)} − cost ${plata(v.costo)}) × 15 % ≈ ${plata(v.impuestoGO)}, paid in the ${año} return (in ${año + 1}). Estimate only; check with your accountant.`)
              : tx(`Sobre la ganancia de la venta pagarías ganancia ocasional (15 %) en la declaración de ${año}. Para estimarla escribe en Patrimonio el costo fiscal o el valor de compra. Valídalo con tu contador.`, `You'd pay capital gains tax (15 %) on the gain in the ${año} return. Enter the purchase cost in Net worth to estimate it.`)}
          </div>}
          {!soloResumen && !enForm && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
              <div style={{ ...F.label, flex: "1 1 100%" }}>{tx("¿Qué haces con esa plata?", "What do you do with that money?")}</div>
              <button type="button" style={btn(true)} disabled={!deudasLibres.length} onClick={() => setForm({ ventaId: v.id, tipo: "deuda", ref: "", monto: "" })}>{tx("Pagar una deuda", "Pay off a debt")}</button>
              <button type="button" style={btn(true)} onClick={() => setForm({ ventaId: v.id, tipo: "invierte", nombre: "", monto: "", renta: "", cat: "Rendimiento", rentaModo: "pct", mes: v.mes })}>{tx("Invertir, comprar o construir", "Invest, buy or build")}</button>
              {v.origen === "escenario"
                ? <button type="button" style={btn(false)} onClick={() => poner(v.id, { vende: false, usos: [] })}>{tx("Quitar la venta", "Undo the sale")}</button>
                : <button type="button" style={btn(false)} onClick={() => poner(v.id, { noVende: true })}>{v.estado === "vence" ? tx("En este escenario lo renuevo", "I renew it in this scenario") : tx("En este escenario no lo vendo", "I don't sell it in this scenario")}</button>}
            </div>
          )}
          {!soloResumen && enForm && form.lugar !== "nueva" && formUso(v, deudasLibres)}
        </>)}
      </div>
    );
  });
  // 29-dic-2026 (Santiago: «cada uno de estos activos al venderse queda un saldo, entonces ahí qué pasa?»). La suma de todas
  // las ventas del año: lo que llega, lo que ya decidiste usar y lo que queda libre en tus cuentas.
  const vendidos = ventas.filter((v) => v.estado !== "sigue");
  // 29-dic-2026 (Santiago: «vendí Orlando y creé una nueva inversión de BTG y no queda como ingreso nuevo de 2027 ni activada
  // desde el mes que inicia»). Cada inversión hecha con la plata de una venta se ve como un activo nuevo del año, con su renta.
  const nuevas = vendidos.flatMap((v) => ((cfg[v.id] || {}).usos || []).filter((u) => u.tipo === "invierte").map((u) => ({ u, v })));
  const bloquesNuevos = nuevas.map(({ u, v }) => {
    const mesU = mesUso(u, v), desde = Math.min(12, Math.max(mesU, Number(u.rentaDesde) || mesU + 1));
    return (
      <div key={u.id} style={soloResumen ? card : { padding: "14px 0", borderTop: `1px solid ${C.border}` }} data-testid={`nueva-${u.id}`}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: C.text, flex: "1 1 240px" }}>{u.nombre}</div>
          {!soloResumen && <button type="button" style={{ ...btn(false), padding: "6px 14px" }} onClick={() => setForm({ ventaId: v.id, lugar: "nueva", rentaModo: u.renta > 0 ? (u.rentaModo === "pct" ? "pct" : "valor") : "no", ...u })}>{tx("Cambiar", "Edit")}</button>}
          <span style={{ fontSize: 12, fontWeight: 700, padding: "2px 10px", borderRadius: R.pill, color: C.ok, border: `1px solid ${C.ok}` }}>{tx(`Nueva en ${año}`, `New in ${año}`)}</span>
        </div>
        <div style={{ ...F.caption, marginTop: 4 }}>{tx(`Pones ${plata(u.monto)} en ${mesTxt(mesU)} con la plata de la venta de ${v.nombre}.`, `You put ${plata(u.monto)} in ${nombreMes(mesU)} from the sale of ${v.nombre}.`)}</div>
        <div style={{ marginTop: 8, padding: "8px 12px", borderRadius: R.md, border: `1px solid ${C.border}`, display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          {u.renta > 0
            ? <><span style={F.body}><span style={{ ...F.label, color: C.ok, marginRight: 6 }}>{tx("Ingreso", "Income")}</span>{tx(`Renta de ${u.nombre} · desde ${mesTxt(desde)}`, `${u.nombre} income · from ${nombreMes(desde)}`)}</span>
                <span style={{ ...F.mono, color: C.ok }}>+{plata(u.renta)}{tx("/mes", "/mo")} <span style={F.caption}>· {plata(u.renta * (13 - desde))} {tx(`en ${año}`, `in ${año}`)}</span></span></>
            : <span style={F.caption}>{tx("No le pusiste renta: no suma ingreso. Si te paga algo, tócala en «Cambiar».", "No income set. If it pays you, use Edit.")}</span>}
        </div>
        {!soloResumen && form && form.lugar === "nueva" && form.id === u.id && formUso(v, [])}
      </div>
    );
  });
  const tot = vendidos.reduce((a, v) => { const r = resumenUsos(v, cfg[v.id] || {}); return { disp: a.disp + v.disponible, usado: a.usado + r.usado, libre: a.libre + r.libre }; }, { disp: 0, usado: 0, libre: 0 });
  const total = vendidos.length > 0 && (
    <div style={{ marginTop: 14, padding: "12px 14px", borderRadius: R.md, border: `1px solid ${tot.libre >= 0 ? C.ok : C.danger}` }} data-testid="total-ventas">
      <div style={{ ...F.h3, marginBottom: 4 }}>{tx(`La plata de tus ventas de ${año}`, `Money from your ${año} sales`)}{vendidos.length > 1 ? ` (${vendidos.length})` : ""}</div>
      {fila(tx("Te queda disponible (después de pagar sus deudas)", "Available (after paying their debts)"), plata(tot.disp), C.ok)}
      {fila(tx("− Lo que decidiste hacer con ella", "− What you decided to do with it"), plata(-tot.usado))}
      {fila(tot.libre >= 0 ? tx("Queda libre en tus cuentas", "Left free in your accounts") : tx("Te falta", "Short"), plata(tot.libre), tot.libre >= 0 ? C.ok : C.danger, true)}
      <div style={{ ...F.caption, marginTop: 6, lineHeight: 1.5 }}>
        {tot.libre > 0.5
          ? tx(`Lo libre se queda en tus cuentas y no se cuenta como renta. Si quieres que te pague algo, ponlo en «Invertir, comprar o construir» en la venta, con su % anual. En «Próximos 10 años» esa plata sigue contigo.`, `Free money stays in your accounts and isn't counted as income. To make it earn, use "Invest, buy or build" with its yearly %.`)
          : tot.libre < -0.5 ? tx("Estás usando más de lo que te llega de las ventas: baja algún uso o la diferencia tendría que salir de tus cuentas.", "You're using more than the sales bring in.") : tx("Ya decidiste qué hacer con toda la plata de las ventas.", "You've decided what to do with all of it.")}
      </div>
    </div>
  );
  if (soloResumen) return <>{items}{bloquesNuevos}{total}</>;
  return (
    <div style={card}>
      <div style={{ marginBottom: 6 }}>
        <div style={{ fontSize: 12, color: C.subtle, fontWeight: 600, marginBottom: 2 }}>{tx("A · Tus activos", "A · Your assets")}</div>
        <div style={{ fontSize: 20, fontWeight: 600, color: C.text, letterSpacing: "-0.01em" }}>{tx(`¿Qué activos tienes en ${año}?`, `Which assets do you have in ${año}?`)}</div>
        <div style={{ ...F.caption, marginTop: 2 }}>{tx(`Cada activo con lo que tiene pegado: su renta, sus gastos y su deuda, que aquí mismo puedes ajustar. Si lo vendes (en Patrimonio o aquí), desde ese mes se apaga todo lo suyo y ves la plata que te queda para decidir qué hacer. ¿Falta algo pegado a un activo? Conéctalo en Ingresos, Egresos o Deudas eligiendo ese activo.`, `Each asset with what's attached: its income, expenses and debt, which you can adjust here. If you sell it, everything attached turns off from that month.`)}</div>
      </div>
      {items}
      {bloquesNuevos.length > 0 && <div style={{ ...F.label, marginTop: 18 }}>{tx(`Lo nuevo que compras o inviertes en ${año}`, `What you buy or invest in ${año}`)}</div>}
      {bloquesNuevos}
      {total}
    </div>
  );
}
