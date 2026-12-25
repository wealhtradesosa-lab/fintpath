import { C, Cα, F, R } from "../lib/designTokens";
import { card } from "./RentaUI";
import { mm } from "../lib/rentaDesdeDeclaracion.js";

/**
 * Ficha para tu contador (13-dic-2026): lo mismo que trae el PDF, en pantalla.
 * Se usa en la Calculadora de declaración y en el Informe para el contador.
 * `ficha` sale de lib/fichaContador.js → armarFicha().
 */
export default function FichaContador({ titular, ficha, fechaPago, estado, estadoTono = "ok", accion, children, id, titulo }) {
  if (!ficha) return null;
  const k = ficha.cuenta, sig = ficha.anoEst + 1, aFavor = k.saldo < 0;
  const fila = (texto, v, { signo = "", fuerte = false, sub, color } = {}) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", padding: fuerte ? "8px 0" : "5px 0", borderTop: fuerte ? `1px solid ${C.borderStrong || C.border}` : "none" }}>
      <div>
        <div style={{ ...(fuerte ? F.h3 : F.body), color: fuerte ? C.text : C.muted }}>{texto}</div>
        {sub && <div style={F.caption}>{sub}</div>}
      </div>
      <div style={{ ...F.mono, color: color || (fuerte ? C.text : C.muted), whiteSpace: "nowrap", fontWeight: fuerte ? 700 : 400 }}>{signo}{mm(Math.abs(v))}</div>
    </div>
  );
  const bloque = (t, items, vacio) => (
    <div style={{ marginTop: 14 }}>
      <div style={{ ...F.label, marginBottom: 4 }}>{t}</div>
      {items.length ? (
        <ul style={{ ...F.body, color: C.text, margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>{items}</ul>
      ) : <div style={F.caption}>{vacio}</div>}
    </div>
  );
  const pat = ficha.patrimonio;
  return (
    <section id={id} style={{ ...card, borderColor: Cα.ok25 }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
        <div style={{ flex: "1 1 260px" }}>
          <h2 style={{ ...F.h2, margin: 0 }}>{titulo || `Ficha para tu contador · renta ${ficha.anoEst}`}</h2>
          <div style={{ ...F.caption, marginTop: 4 }}>{titular} · renta del año {ficha.anoEst}, que se declara y paga en {sig}. Es lo mismo que trae el PDF.</div>
        </div>
        {accion}
      </div>
      {estado && (
        <div style={{ ...F.caption, display: "flex", alignItems: "center", gap: 8, marginTop: 10, padding: "8px 10px", borderRadius: R.md, background: estadoTono === "warn" ? Cα.warn08 : Cα.ok08, color: C.text }}>
          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: R.pill, flex: "none", background: estadoTono === "warn" ? C.warn : C.ok }} />
          <span>{estado}</span>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))", gap: 16, marginTop: 14 }}>
        <div>
          <div style={F.label}>Total a pagar al declarar en {sig}</div>
          <div style={{ ...F.monoXl, color: C.warn }}>{mm(k.totalAlDeclarar)}</div>
          {fechaPago && <div style={F.caption}>Se paga {fechaPago} de {sig}</div>}
          {ficha.ahorro > 0 && <div style={{ ...F.caption, color: C.ok, fontWeight: 600, marginTop: 4 }}>Ya incluye las estrategias marcadas (ahorro estimado {mm(ficha.ahorro)}){k.sinEstrategias != null ? ` · sin ellas: ${mm(k.sinEstrategias)}` : ""}</div>}
        </div>
        <div style={{ background: C.raised, borderRadius: R.lg, padding: "6px 14px 8px" }}>
          {fila(`Impuesto de renta estimado ${ficha.anoEst}`, k.impuesto, { sub: k.rango ? `Rango probable ${mm(k.rango[0])} – ${mm(k.rango[1])}` : undefined })}
          {fila(ficha.nat ? "Ya retenido durante el año" : "Autorretenciones del año", k.retenido, { signo: "− " })}
          {fila(`Anticipo que ya pagaste para ${ficha.anoEst}`, k.anticipoPagado, { signo: "− " })}
          {fila(aFavor ? "Saldo a tu favor" : "Saldo del impuesto", k.saldo, { signo: "= ", fuerte: true, color: aFavor ? C.ok : undefined })}
          {fila(`Anticipo del año ${sig} (Art. 807)`, k.anticipoSiguiente, { signo: "+ " })}
          {fila("Total a pagar al declarar", k.totalAlDeclarar, { signo: "= ", fuerte: true, sub: k.saldo + k.anticipoSiguiente < 0 ? "El saldo a favor es mayor que el anticipo: no pagas al declarar." : undefined })}
        </div>
      </div>

      {bloque(`Lo que cambió frente a ${ficha.anoBase}`, ficha.cambios.map((c, i) => <li key={i}>{c}</li>), "Sin cambios reportados: misma base que el año pasado.")}
      {bloque("Estrategias que vas a aplicar",
        ficha.estrategias.map((s, i) => <li key={i}>{s.titulo} · {s.valor} <span style={{ color: C.ok }}>· ahorro estimado {mm(s.ahorro)}</span><div style={F.caption}>{s.norma}</div></li>),
        "Ninguna marcada todavía. Puedes marcarlas en «Oportunidades para pagar menos».")}
      {pat && (pat.aplica || pat.cerca || pat.impB > 0) && bloque("Impuesto al patrimonio", [
        <li key="a">Patrimonio líquido al 1 de enero de {pat.anoA}: {mm(pat.patA)} (umbral {mm(pat.umbral)}).</li>,
        <li key="b">{pat.aplica ? `Impuesto ${pat.anoA} estimado: ${mm(pat.impA)}.` : `En ${pat.anoA} no aplica.`}</li>,
        <li key="c">{pat.impB > 0 ? `Impuesto ${pat.anoB} estimado: ${mm(pat.impB)}.` : `En ${pat.anoB} seguiría por debajo del umbral.`}</li>,
      ], "")}
      {bloque("Preguntas para tu contador", ficha.preguntas.map((p, i) => <li key={i}>{p}</li>), "")}
      {children}
    </section>
  );
}
