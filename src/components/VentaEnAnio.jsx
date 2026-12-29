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
export const rentaUso = (f, monto) => (f.rentaModo === "pct" ? Math.round(monto * pctNum(f.rentaPct) / 100 / 12) : num(f.renta));
const mesTxt = (m) => nombreMes(m).toLowerCase();

export default function VentaEnAnio({ activos = [], cfg = {}, año, deudas = [], onChange, soloResumen = false, renderLigados = null }) {
  const [form, setForm] = useState(null); // { ventaId, tipo, ... }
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
      : (() => { const v = ventas.find((x) => x.id === f.ventaId) || {}; const monto = montoUso(f, v.disponible || 0); return { id: f.id || uid(), tipo: "invierte", nombre: f.nombre || tx("Inversión nueva", "New investment"), monto, renta: rentaUso(f, monto), rentaModo: f.rentaModo, rentaPct: f.rentaModo === "pct" ? pctNum(f.rentaPct) : undefined, montoModo: f.montoModo, montoPct: f.montoModo === "pct" ? pctNum(f.montoPct) : undefined, cat: f.cat || "Rendimiento", rentaDesde: num(f.rentaDesde) || undefined, mes: Number(f.mes) || undefined }; })();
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
                  {!soloResumen && <>{" "}<button type="button" onClick={() => setForm({ ventaId: v.id, ...u })} style={{ background: "none", border: "none", color: C.accent, cursor: "pointer", fontSize: 12, padding: "4px 2px" }}>{tx("Cambiar", "Edit")}</button>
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
              <button type="button" style={btn(true)} onClick={() => setForm({ ventaId: v.id, tipo: "invierte", nombre: "", monto: "", renta: "", cat: "Rendimiento" })}>{tx("Invertir, comprar o construir", "Invest, buy or build")}</button>
              {v.origen === "escenario"
                ? <button type="button" style={btn(false)} onClick={() => poner(v.id, { vende: false, usos: [] })}>{tx("Quitar la venta", "Undo the sale")}</button>
                : <button type="button" style={btn(false)} onClick={() => poner(v.id, { noVende: true })}>{v.estado === "vence" ? tx("En este escenario lo renuevo", "I renew it in this scenario") : tx("En este escenario no lo vendo", "I don't sell it in this scenario")}</button>}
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
                <label><div style={F.label}>{tx("Cuánto pagas (saldo de hoy)", "How much (today's balance)")}</div><input style={input} inputMode="numeric" value={miles(form.monto)} onChange={(e) => setForm({ ...form, monto: e.target.value.replace(/\D/g, "") })} /></label>
              </>) : (<>
                <label><div style={F.label}>{tx("¿En qué? (nombre)", "In what? (name)")}</div><input style={input} placeholder={tx("Ej.: construir la bodega", "E.g.: build the warehouse")} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} /></label>
                <div><div style={{ ...F.label, display: "flex", justifyContent: "space-between", gap: 8 }}>{tx("Cuánto pones", "How much")}{modo("montoModo", tx("Valor", "Amount"), tx("% de lo disponible", "% of available"))}</div>
                  {form.montoModo === "pct"
                    ? <><input style={input} inputMode="decimal" placeholder="Ej.: 50" value={form.montoPct ?? ""} onChange={(e) => setForm({ ...form, montoPct: e.target.value })} aria-label={tx("Porcentaje de lo disponible", "Percent of available")} />
                      <div style={{ ...F.caption, marginTop: 4 }}>{pctNum(form.montoPct)} % × {plata(v.disponible)} = <b style={{ color: C.text }}>{plata(montoUso(form, v.disponible))}</b></div></>
                    : <input style={input} inputMode="numeric" placeholder="Ej.: 350.000.000" value={miles(form.monto)} onChange={(e) => setForm({ ...form, monto: e.target.value.replace(/\D/g, "") })} />}
                </div>
                <div><div style={{ ...F.label, display: "flex", justifyContent: "space-between", gap: 8 }}>{tx("¿Te paga una renta? (opcional)", "Does it pay you? (optional)")}{modo("rentaModo", tx("Valor al mes", "Monthly amount"), tx("% anual", "% yearly"))}</div>
                  {form.rentaModo === "pct"
                    ? <><input style={input} inputMode="decimal" placeholder="Ej.: 12" value={form.rentaPct ?? ""} onChange={(e) => setForm({ ...form, rentaPct: e.target.value })} aria-label={tx("Rentabilidad anual en %", "Yearly return %")} />
                      <div style={{ ...F.caption, marginTop: 4 }}>{plata(montoUso(form, v.disponible))} × {pctNum(form.rentaPct)} % ÷ 12 = <b style={{ color: C.text }}>{plata(rentaUso(form, montoUso(form, v.disponible)))}{tx("/mes", "/mo")}</b></div></>
                    : <input style={input} inputMode="numeric" placeholder="Ej.: 4.000.000" value={miles(form.renta)} onChange={(e) => setForm({ ...form, renta: e.target.value.replace(/\D/g, "") })} />}
                </div>
                {rentaUso(form, montoUso(form, v.disponible)) > 0 && (<>
                  <label><div style={F.label}>{tx("¿Qué tipo de renta?", "Income type")}</div>
                    <select style={input} value={form.cat} onChange={(e) => setForm({ ...form, cat: e.target.value })}>
                      <option value="Rendimiento">{tx("Rendimientos", "Returns")}</option>
                      <option value="Arriendo">{tx("Arriendo", "Rent")}</option>
                    </select></label>
                  <label><div style={F.label}>{tx("Desde qué mes", "From which month")}</div>
                    <select style={input} value={form.rentaDesde || Math.min(12, (Number(form.mes) || v.mes) + 1)} onChange={(e) => setForm({ ...form, rentaDesde: e.target.value })}>
                      {Array.from({ length: 13 - (Number(form.mes) || v.mes) }, (_, i) => (Number(form.mes) || v.mes) + i).map((m) => <option key={m} value={m}>{nombreMes(m)}</option>)}
                    </select></label>
                </>)}
              </>)}
              <label><div style={F.label}>{tx("¿En qué mes?", "Which month?")}</div>
                <select style={input} value={form.mes || v.mes} onChange={(e) => setForm({ ...form, mes: Number(e.target.value) })}>
                  {Array.from({ length: 13 - v.mes }, (_, i) => v.mes + i).map((m) => <option key={m} value={m}>{nombreMes(m)}{m === v.mes ? tx(" (mes de la venta)", " (sale month)") : ""}</option>)}
                </select></label>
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
  // 29-dic-2026 (Santiago: «cada uno de estos activos al venderse queda un saldo, entonces ahí qué pasa?»). La suma de todas
  // las ventas del año: lo que llega, lo que ya decidiste usar y lo que queda libre en tus cuentas.
  const vendidos = ventas.filter((v) => v.estado !== "sigue");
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
  if (soloResumen) return <>{items}{total}</>;
  return (
    <div style={card}>
      <div style={{ marginBottom: 6 }}>
        <div style={{ fontSize: 12, color: C.subtle, fontWeight: 600, marginBottom: 2 }}>{tx("A · Tus activos", "A · Your assets")}</div>
        <div style={{ fontSize: 20, fontWeight: 600, color: C.text, letterSpacing: "-0.01em" }}>{tx(`¿Qué activos tienes en ${año}?`, `Which assets do you have in ${año}?`)}</div>
        <div style={{ ...F.caption, marginTop: 2 }}>{tx(`Cada activo con lo que tiene pegado: su renta, sus gastos y su deuda, que aquí mismo puedes ajustar. Si lo vendes (en Patrimonio o aquí), desde ese mes se apaga todo lo suyo y ves la plata que te queda para decidir qué hacer. ¿Falta algo pegado a un activo? Conéctalo en Ingresos, Egresos o Deudas eligiendo ese activo.`, `Each asset with what's attached: its income, expenses and debt, which you can adjust here. If you sell it, everything attached turns off from that month.`)}</div>
      </div>
      {items}
      {total}
    </div>
  );
}
