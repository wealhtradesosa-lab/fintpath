import { useState } from "react";
import { MESES, getMesActual } from "../lib/flowHelpers.js";
import { resumenVenta } from "../lib/yaLoVendi.js";

// ═══════════════════════════════════════════════════════════════════════════
// 1-ene-2027 — «Ya lo vendí» (Santiago: «se vende [un activo] en enero, por tanto queda [esa plata] disponible en cash…
// ¿cómo maneja uno eso en el año presente?»). La venta como un hecho: la persona pone el mes y el precio reales y ve, antes
// de confirmar, todo lo que cambia junto. La cuenta sale de lib/yaLoVendi.js (la misma que se guarda). Mismo diseño de
// «Marcar pagada».
// ═══════════════════════════════════════════════════════════════════════════

const soloDigitos = (v) => String(v ?? "").replace(/\D/g, "");
const lista = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

export default function YaLoVendiModal({ user, activoId, fm, T, onConfirmar, onCerrar }) {
  const { año, mes: mesHoy } = getMesActual();
  const activo = ((user && user.inv) || []).find((a) => a && a.id === activoId);
  // El mes que la persona ya había escrito para esta venta, si era de este año y ya llegó; si no, el mes en curso.
  const mesEscrito = activo && Number(activo.ventaAnio) === año && Number(activo.ventaMes) >= 1 && Number(activo.ventaMes) <= mesHoy ? Number(activo.ventaMes) : mesHoy;
  const [mes, setMes] = useState(mesEscrito);
  const [precio, setPrecio] = useState("");
  const r = resumenVenta(user, { activoId, mes, precio: precio === "" ? undefined : Number(precio) });
  if (!r) return null;
  const mesL = (x) => (MESES[x - 1]?.l || "").toLowerCase();
  const plata = (v) => fm(Math.round(v));
  const lbl = { fontSize: 12, color: T.txt3, marginBottom: 4, display: "block" };
  const campo = { width: "100%", boxSizing: "border-box", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 10px", color: T.txt, fontSize: 14 };
  const fila = (a, b, fuerte) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "4px 0", fontSize: 13 }}>
      <span style={{ color: T.txt2 }}>{a}</span>
      <span style={{ color: fuerte ? T.txt : T.txt2, fontWeight: fuerte ? 700 : 500, fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{b}</span>
    </div>
  );
  const punto = (txt, k) => (
    <div key={k} style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "3px 0", fontSize: 13, color: T.txt, lineHeight: 1.5 }}>
      <span aria-hidden="true" style={{ color: T.green, fontWeight: 700, flexShrink: 0 }}>✓</span><span>{txt}</span>
    </div>
  );
  const conectados = [...r.ingresos, ...r.gastos].map((x) => x.nombre);
  const pagadas = r.deudas.filter((d) => d.pagada), siguen = r.deudas.filter((d) => !d.pagada);
  const cambios = [
    `${r.nombre} sale de tu Patrimonio.`,
    conectados.length ? `Desde ${mesL(mes)} dejan de contar: ${lista(conectados)}.` : "No tiene renta ni gastos conectados: nada más deja de contar.",
    ...pagadas.map((d) => `${d.nombre} queda pagada con la venta: ${plata(d.saldo)}.`),
    ...siguen.map((d) => `La venta no alcanza para pagar ${d.nombre} (${plata(d.saldo)}): sigue como deuda.`),
    r.disponible > 0.5 ? `Te quedan ${plata(r.disponible)} de capital disponible, a la vista en Patrimonio.` : "No queda capital disponible.",
  ];

  return (
    <div role="dialog" aria-modal="true" aria-label="Ya lo vendí" data-testid="ya-lo-vendi"
      onClick={onCerrar}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 14, padding: "20px 22px", width: "min(520px, 100%)", maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: T.txt3 }}>Ya lo vendí</div>
        <div style={{ fontSize: 20, fontWeight: 700, color: T.txt, marginTop: 2 }}>¿Ya vendiste {r.nombre}?</div>
        <div style={{ fontSize: 12, color: T.txt3, marginTop: 2, marginBottom: 16 }}>Pon el mes y el precio reales. Finpathia hace el resto.</div>

        <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 10, marginBottom: 14 }}>
          <div>
            <label style={lbl} htmlFor="ylv-mes">¿En qué mes lo vendiste?</label>
            <select id="ylv-mes" value={mes} onChange={(e) => setMes(Number(e.target.value))} style={campo}>
              {MESES.filter((x) => x.v <= mesHoy).map((x) => <option key={x.v} value={x.v}>{x.l} {año}</option>)}
            </select>
          </div>
          <div>
            <label style={lbl} htmlFor="ylv-precio">¿En cuánto lo vendiste?</label>
            <input id="ylv-precio" inputMode="numeric" value={precio === "" ? "" : Number(precio).toLocaleString("es-CO")} placeholder={Math.round(r.sugerido).toLocaleString("es-CO")}
              onChange={(e) => setPrecio(soloDigitos(e.target.value))} style={campo} />
          </div>
        </div>
        {precio === "" ? <div data-testid="ylv-precio-nota" style={{ fontSize: 12, color: T.txt3, marginTop: -8, marginBottom: 14, lineHeight: 1.5 }}>
          Si no escribes el precio, se toma {plata(r.sugerido)}: {Number(r.activo.ventaPrecio) > 0 ? "el precio que estimaste en Patrimonio" : "lo que vale hoy en Patrimonio"}.</div> : null}

        <div style={{ border: `1px solid ${T.border}`, borderRadius: 10, padding: "8px 12px", marginBottom: 12 }}>
          {fila("Precio de venta", plata(r.precio))}
          {pagadas.map((d) => <div key={d.k}>{fila(`− ${d.nombre}`, plata(d.saldo))}</div>)}
          {fila("= Te quedan de capital disponible", plata(r.disponible), true)}
        </div>

        <div style={{ background: T.bg3, borderRadius: 10, padding: "10px 12px", marginBottom: 12 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: T.txt2, marginBottom: 4 }}>Al confirmar, todo esto pasa junto</div>
          {cambios.map(punto)}
        </div>

        <div style={{ fontSize: 12, color: T.txt3, marginBottom: 16, lineHeight: 1.5 }}>
          El impuesto de la venta (ganancia ocasional) no se resta aquí: valídalo con tu contador. Si te equivocas, lo puedes deshacer.
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" onClick={onCerrar} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.txt2, borderRadius: 8, padding: "8px 14px", fontSize: 13, cursor: "pointer" }}>Todavía no</button>
          <button type="button" onClick={() => onConfirmar({ activoId, año, mes, precio: r.precio })}
            style={{ background: T.green, border: "none", color: "#000", borderRadius: 8, padding: "8px 16px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Confirmar venta</button>
        </div>
      </div>
    </div>
  );
}
