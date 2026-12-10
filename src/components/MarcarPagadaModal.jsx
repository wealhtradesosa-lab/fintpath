import { useState } from "react";
import { MESES, getMesActual } from "../lib/flowHelpers.js";
import { tx, nombreMes } from "../lib/region.js";
import PagarCon, { cuentaInicial } from "./PagarCon.jsx";

// ═══════════════════════════════════════════════════════════════════════════
// 10-dic-2026 — «Marcar pagada» con la ventana de FINPATHIA (Santiago: "mire lo
// mal diagramado, parece de otra página, no de FINPATHIA"). Antes salía la
// ventana del navegador pidiendo un número del 1 al 12 y luego un aviso del
// navegador. Ahora: elegir el mes de la última cuota, ver cuánto se libera y
// confirmar, en el mismo diseño de «Registrar abono».
// ═══════════════════════════════════════════════════════════════════════════

export default function MarcarPagadaModal({ deuda, fm, T, onGuardar, onCerrar, cuentas = [], deudas = [], trm }) {
  const { año, mes: mesHoy } = getMesActual();
  const [mes, setMes] = useState(mesHoy);
  const [cuenta, setCuenta] = useState(() => cuentaInicial(cuentas, deuda.id));
  const saldoDeuda = Number(deuda.mt) || 0;
  const cuota = Number(deuda.pg || deuda.pago || 0) || 0;
  const restantes = 12 - mes;
  const mesL = (x) => tx((MESES[x - 1]?.l || "").toLowerCase(), nombreMes(x));
  const lbl = { fontSize: 12, color: T.txt3, marginBottom: 4, display: "block" };
  const fila = (a, b, fuerte) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "4px 0", fontSize: 13 }}>
      <span style={{ color: T.txt2 }}>{a}</span>
      <span style={{ color: fuerte ? T.txt : T.txt2, fontWeight: fuerte ? 700 : 500, fontVariantNumeric: "tabular-nums", textAlign: "right" }}>{b}</span>
    </div>
  );

  return (
    <div role="dialog" aria-modal="true" aria-label={tx("Marcar como pagada", "Mark as paid off")}
      onClick={onCerrar}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 14, padding: "20px 22px", width: "min(460px, 100%)", maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: T.txt3 }}>{tx("Marcar como pagada", "Mark as paid off")}</div>
        <div style={{ fontSize: 20, fontWeight: 700, color: T.txt, marginTop: 2 }}>{deuda.n || tx("Deuda", "Debt")}</div>
        <div style={{ fontSize: 12, color: T.txt3, marginTop: 2, marginBottom: 16 }}>
          {tx("Saldo cargado", "Balance on file")} {fm(deuda.mt || 0)}{cuota > 0 ? <> · {tx("cuota", "payment")} {fm(cuota)}</> : null}
        </div>

        <label style={lbl} htmlFor="mp-mes">{tx("¿En qué mes pagaste la última cuota?", "In which month did you make the last payment?")}</label>
        <select id="mp-mes" value={mes} onChange={(e) => setMes(Number(e.target.value))}
          style={{ width: "100%", boxSizing: "border-box", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 10px", color: T.txt, fontSize: 14 }}>
          {MESES.map((x) => <option key={x.v} value={x.v}>{tx(x.l, nombreMes(x.v))} {año}</option>)}
        </select>
        <div style={{ fontSize: 12, color: T.txt3, marginTop: 6, marginBottom: 14, lineHeight: 1.5 }}>
          {tx(`La cuota cuenta en tu flujo hasta ${mesL(mes)}. Desde el mes siguiente deja de descontarse.`, `The payment counts in your cash flow through ${mesL(mes)}. From the next month it stops being deducted.`)}
        </div>

        {saldoDeuda > 0.5 ? <PagarCon cuentas={cuentas} deudas={deudas} valor={cuenta} onChange={setCuenta} monto={saldoDeuda} moneda={deuda.moneda} trm={trm} fm={fm} T={T} id="mp-pagar-con" /> : null}

        {cuota > 0 ? <div style={{ border: `1px solid ${T.border}`, borderRadius: 10, padding: "8px 12px", marginBottom: 16 }}>
          {fila(tx("Dejas de pagar al mes", "You stop paying monthly"), fm(cuota), true)}
          {fila(tx(`Lo que queda de ${año}`, `Rest of ${año}`), restantes > 0 ? tx(`${fm(cuota * restantes)} (${restantes} ${restantes === 1 ? "mes" : "meses"})`, `${fm(cuota * restantes)} (${restantes} mo)`) : tx("El año ya estaba cubierto", "This year was already covered"))}
          {fila(tx("En un año completo", "Over a full year"), fm(cuota * 12))}
        </div> : null}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" onClick={onCerrar} style={{ background: "transparent", border: `1px solid ${T.border}`, color: T.txt2, borderRadius: 8, padding: "8px 14px", fontSize: 13, cursor: "pointer" }}>{tx("Cancelar", "Cancel")}</button>
          <button type="button" onClick={() => onGuardar(mes, saldoDeuda > 0.5 ? cuenta : null)}
            style={{ background: T.green, border: "none", color: "#000", borderRadius: 8, padding: "8px 16px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>{tx("Marcar pagada", "Mark paid")}</button>
        </div>
      </div>
    </div>
  );
}
