import { useEffect, useRef, useState } from "react";
import { registrarHost } from "../lib/dialogos.js";
import { C } from "../lib/designTokens.js";
import { tx } from "../lib/region.js";

// 10-dic-2026 — Las ventanas de aviso, confirmación y texto con el diseño de FINPATHIA
// (mismo estilo de «Registrar abono»). Se monta una sola vez en App. Ver lib/dialogos.js.
export default function DialogosFinpathia() {
  const [cola, setCola] = useState([]);
  const [valor, setValor] = useState("");
  const btnOk = useRef(null), campo = useRef(null);
  useEffect(() => registrarHost((d) => new Promise((resolver) => setCola((q) => [...q, { ...d, resolver }]))), []);
  const d = cola[0];
  useEffect(() => {
    if (!d) return;
    setValor(d.valor || "");
    const t = setTimeout(() => { (d.tipo === "pedir" ? campo.current : btnOk.current)?.focus?.(); }, 0);
    return () => clearTimeout(t);
  }, [d]);
  if (!d) return null;
  const cerrar = (r) => { d.resolver(r); setCola((q) => q.slice(1)); };
  const cancelar = () => cerrar(d.tipo === "confirmar" ? false : d.tipo === "pedir" ? null : undefined);
  const aceptar = () => cerrar(d.tipo === "confirmar" ? true : d.tipo === "pedir" ? valor : undefined);
  const peligro = !!d.peligro;
  const lineas = String(d.texto || "").split("\n");
  return (
    <div role="dialog" aria-modal="true" aria-label={d.titulo || tx("Mensaje", "Message")}
      onKeyDown={(e) => { if (e.key === "Escape") cancelar(); if (e.key === "Enter" && d.tipo !== "pedir" && !(e.target && e.target.tagName === "BUTTON")) { e.preventDefault(); aceptar(); } /* un botón con el foco (Cancelar) responde solo a su propio Enter (Codex, PR 211) */ }}
      onClick={cancelar}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 3000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ background: C.surface, border: `1px solid ${C.borderStrong}`, borderRadius: 14, padding: "20px 22px", width: "min(460px, 100%)", maxHeight: "90vh", overflowY: "auto", color: C.text, boxShadow: "0 20px 60px rgba(0,0,0,0.45)" }}>
        {d.titulo ? <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>{d.titulo}</div> : null}
        <div style={{ fontSize: 14, lineHeight: 1.55, color: d.titulo ? C.muted : C.text }}>
          {lineas.map((l, i) => (l.trim() ? <p key={i} style={{ margin: i ? "8px 0 0" : 0 }}>{l}</p> : null))}
        </div>
        {d.tipo === "pedir" ? (
          <input ref={campo} value={valor} onChange={(e) => setValor(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); aceptar(); } }}
            inputMode={d.numerico ? "numeric" : undefined} maxLength={d.maxLength}
            style={{ marginTop: 14, width: "100%", boxSizing: "border-box", background: C.raised, border: `1px solid ${C.borderStrong}`, borderRadius: 8, padding: "10px 12px", color: C.text, fontSize: 15 }} />
        ) : null}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 18, flexWrap: "wrap" }}>
          {d.tipo !== "aviso" ? (
            <button type="button" onClick={cancelar}
              style={{ background: "transparent", border: `1px solid ${C.borderStrong}`, color: C.muted, borderRadius: 8, padding: "9px 16px", fontSize: 14, cursor: "pointer", minHeight: 40 }}>
              {d.no || tx("Cancelar", "Cancel")}</button>
          ) : null}
          <button ref={btnOk} type="button" onClick={aceptar}
            style={{ background: peligro ? C.danger : C.ok, border: "none", color: peligro ? "#fff" : "#000", borderRadius: 8, padding: "9px 18px", fontSize: 14, fontWeight: 700, cursor: "pointer", minHeight: 40 }}>
            {d.si || (d.tipo === "aviso" ? tx("Entendido", "OK") : d.tipo === "pedir" ? tx("Guardar", "Save") : tx("Sí, seguir", "Yes, continue"))}</button>
        </div>
      </div>
    </div>
  );
}
