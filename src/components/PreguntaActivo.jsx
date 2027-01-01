import { useState } from "react";
import { sugerirActivo, opcionesActivo, respuestaActivo, activoConId } from "../lib/sugerenciaActivo.js";
import { tx } from "../lib/region.js";

/**
 * 6-dic-2026 (Luis: «la app tiene que llevarlo de la mano: si anota un gasto, que le pregunte si es de alguno de sus activos»).
 * La pregunta «¿Es de alguno de tus activos?» en los formularios de Gastos, Ingresos y Deudas.
 *   · Sugiere el activo por el nombre (predial, administración, arriendo, hipoteca…) pero NO lo conecta: la persona confirma con un clic.
 *   · «No, es independiente» queda marcado (sinActivo) para no insistir.
 *   · Sin activos cargados no se esconde: ofrece «Crear activo».
 *   · No obliga: quien no responde guarda el ítem como siempre.
 * El formulario guarda los campos activoId (la en deudas) y sinActivo; este componente solo cambia el estado del formulario.
 * Deudas es una pantalla compartida con EE. UU., por eso los textos pasan por tx().
 */
export default function PreguntaActivo({ tipo = "gasto", activos = [], activoId = "", sinActivo = false, nombre = "", categoria = "", tp = "", esArriendo = false, onChange, onCrearActivo, T = {} }) {
  const [otro, setOtro] = useState(false);
  const [sel, setSel] = useState("");
  const c = { txt: T.txt || "var(--fp-txt)", txt2: T.txt2 || "var(--fp-txt2)", txt3: T.txt3 || "var(--fp-txt3)", bg: T.bg3 || "var(--fp-raised)", bd: T.border || "rgba(var(--fp-ink),0.08)", ok: T.green || "#00c805", am: "#f59e0b" };
  const lista = (activos || []).filter((a) => a && (a.id || a.n || a.nombre));
  const conId = lista.filter(activoConId);
  const opts = opcionesActivo(lista, activoId);
  const sug = sugerirActivo({ tipo, nombre, categoria, tp }, lista);
  const nom = (id) => { const a = lista.find((q) => activoConId(q) && String(q.id) === String(id)); return a ? (a.n || a.nombre || tx("Activo sin nombre", "Unnamed asset")) : ""; };
  const cambia = (patch) => { if (onChange) onChange(patch); setOtro(false); setSel(""); };

  // 29-dic-2026 (Santiago: «¿esto aplica para nóminas?… que la plataforma lo explique bien»). Sí aplica: el
  // mayordomo de una finca o el portero de un edificio trabajan para un activo. Con nómina la pregunta se dice así.
  const esNomina = tipo === "gasto" && categoria === "Nómina";
  const NO = esNomina ? tx("No pertenece a un activo", "Doesn't belong to an asset") : tx("No, es independiente", "No, it's independent");
  const TITULO = {
    gasto: esNomina ? tx("¿Esta nómina pertenece a un activo? Por ejemplo, un local, una bodega o una finca", "Does this payroll belong to an asset? For example, a shop, a warehouse or a farm") : tx("¿Es de alguno de tus activos?", "Does it belong to one of your assets?"),
    ingreso: esArriendo ? tx("¿De qué propiedad sale?", "Which property does it come from?") : tx("¿Sale de alguno de tus activos?", "Does it come from one of your assets?"),
    deuda: tx("¿Es la deuda de alguno de tus activos?", "Is this the debt of one of your assets?"),
  }[tipo];
  const PARA = {
    gasto: esNomina
      ? tx("Como el mayordomo de una finca o el celador de una bodega. Si ese activo genera ingresos (arriendo, cosechas, ganado), el salario se resta de lo que te deja y de su renta en la declaración. Si no genera ingresos, ves cuánto te cuesta tenerlo al año. Y si algún día lo vendes, el salario deja de contar en tus proyecciones. Si el empleado trabaja para ti en general (empleada del hogar, oficina), elige «No pertenece a un activo».",
          "For example, the caretaker of a farm or a building's doorman. If you connect it, its cost is subtracted from what that asset leaves you, and if you ever sell the asset the salary stops counting in your projections. If they work for you in general, you don't need to connect it.")
      : tx("Así sabes cuánto te deja cada activo al mes: su renta menos lo que cuesta mantenerlo.", "This way you see what each asset leaves you per month: its income minus what it costs to keep."),
    ingreso: tx("Así ves cuánto renta cada activo y cuáles no te están pagando nada.", "This way you see what each asset earns and which ones pay you nothing."),
    deuda: tx("Así ves cuánto del activo es tuyo y cuánto es del banco.", "This way you see how much of the asset is yours and how much is the lender's."),
  }[tipo];
  const EJ = {
    gasto: tx("predial, administración, seguro o mantenimiento de un apartamento, o el seguro de un carro", "property tax, HOA, insurance or upkeep of a property, or car insurance"),
    ingreso: tx("el arriendo de un apartamento, los dividendos de unas acciones, los intereses de un CDT", "rent from a property, dividends from stocks, interest from a deposit"),
    deuda: tx("la hipoteca de un apartamento o el crédito de un carro", "the mortgage of a property or a car loan"),
  }[tipo];
  const caja = { gridColumn: "1/-1", border: `1px solid ${c.bd}`, borderRadius: 10, padding: "12px 14px", background: c.bg, marginBottom: 4 };
  const btn = (p) => ({ background: p ? c.ok : "transparent", color: p ? "#000" : c.txt, border: p ? "none" : `1px solid ${c.bd}`, borderRadius: 8, padding: "8px 12px", fontSize: 13, fontWeight: p ? 700 : 600, cursor: "pointer", textAlign: "left" });
  const lnk = { background: "none", border: "none", padding: 0, color: c.ok, cursor: "pointer", fontSize: 12, textDecoration: "underline" };
  const select = (valor, on) => (
    <select value={valor} onChange={(e) => on(e.target.value)} aria-label={tx("Elige el activo", "Pick the asset")} style={{ width: "100%", padding: "9px 12px", borderRadius: 8, background: "var(--fp-card)", color: c.txt, border: `1px solid ${c.bd}`, fontSize: 13 }}>
      <option value="">{tx("Elige el activo…", "Pick the asset…")}</option>
      {opts.map((o, i) => <option key={`${o.value}|${i}`} value={o.value} disabled={o.disabled}>{o.label}</option>)}
    </select>
  );

  // 1) Ya está conectado: se dice a qué y se puede cambiar o quitar.
  if (activoId) {
    const n = nom(activoId);
    return (
      <div style={{ ...caja, borderColor: c.ok }} data-pregunta-activo="conectado">
        <div style={{ fontSize: 13, fontWeight: 700, color: c.txt }}>{n ? tx(`✓ Conectado a «${n}»`, `✓ Connected to "${n}"`) : tx("✓ Conectado a un activo (el vínculo viene de antes)", "✓ Connected to an asset (the link was saved earlier)")}</div>
        <div style={{ fontSize: 12, color: c.txt3, marginTop: 4 }}>{PARA}</div>
        {otro ? <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
          {select(sel || String(activoId), (v) => setSel(v))}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" style={btn(true)} disabled={!sel} onClick={() => cambia(respuestaActivo.conectar(sel))}>{tx("Cambiar", "Change")}</button>
            <button type="button" style={btn(false)} onClick={() => setOtro(false)}>{tx("Cancelar", "Cancel")}</button>
          </div></div>
          : <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
            <button type="button" style={lnk} onClick={() => setOtro(true)}>{tx("Cambiar de activo", "Change asset")}</button>
            <button type="button" style={lnk} onClick={() => cambia(respuestaActivo.deshacer())}>{tx("Quitar la conexión", "Remove the connection")}</button>
          </div>}
      </div>
    );
  }
  // 2) Dijo que es independiente.
  if (sinActivo) {
    return (
      <div style={caja} data-pregunta-activo="independiente">
        <div style={{ fontSize: 13, color: c.txt }}>{esNomina ? tx("Marcaste que esta nómina no pertenece a un activo: su costo cuenta en tus gastos generales.", "You marked that this payroll doesn't belong to an asset: the cost counts in your general expenses.") : tx("Marcaste que es independiente: no sale de ningún activo.", "You marked it as independent: it doesn't belong to any asset.")} <button type="button" style={lnk} onClick={() => cambia(respuestaActivo.deshacer())}>{tx("Deshacer", "Undo")}</button></div>
      </div>
    );
  }
  // 3) Sin activos con los que conectar: la pregunta se queda, con el camino para crear el primero.
  if (!conId.length) {
    return (
      <div style={caja} data-pregunta-activo="sin-activos">
        <div style={{ fontSize: 13, fontWeight: 700, color: c.txt }}>{TITULO}</div>
        <div style={{ fontSize: 12, color: c.txt2, marginTop: 4, lineHeight: 1.5 }}>
          {tx("Todavía no tienes activos para conectar. Si es de un apartamento, un carro o una inversión, créalo en Patrimonio y vuelve.", "You don't have assets to connect yet. If it belongs to a property, a car or an investment, create it in Net worth and come back.")} {PARA}
          {onCrearActivo ? " " + tx("«Crear activo» te lleva a Patrimonio: si ya escribiste algo aquí, guárdalo antes.", "\"Create asset\" takes you to Net worth: if you already typed something here, save it first.") : ""}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          {onCrearActivo ? <button type="button" style={btn(false)} onClick={onCrearActivo}>{tx("Crear activo", "Create asset")}</button> : null}
          <button type="button" style={btn(false)} onClick={() => cambia(respuestaActivo.independiente())}>{NO}</button>
        </div>
      </div>
    );
  }
  // 4) Sin responder. Si suena a algo de un activo (o es un arriendo) la pregunta va completa; si no, discreta.
  const destacada = esNomina || sug.parece || esArriendo || (tipo === "deuda" && !!sug.activoId);
  const sugerido = sug.activoId && nom(sug.activoId) ? sug.activoId : "";
  return (
    <div style={destacada ? { ...caja, borderColor: c.am } : { ...caja, background: "transparent", padding: "8px 14px" }} data-pregunta-activo={destacada ? "pregunta" : "discreta"}>
      <div style={{ fontSize: destacada ? 13 : 12, fontWeight: destacada ? 700 : 600, color: destacada ? c.txt : c.txt2 }}>{TITULO}</div>
      <div style={{ fontSize: 12, color: c.txt3, marginTop: 3, lineHeight: 1.5 }}>
        {destacada ? PARA : tx(`Si es de todos los días (el mercado, el colegio, tu sueldo), no hace falta. Si es de un activo (${EJ}), conéctalo.`, `If it's an everyday item (groceries, school, your salary) you can skip this. If it belongs to an asset (${EJ}), connect it.`)}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8, alignItems: "center" }}>
        {sugerido ? <button type="button" style={btn(true)} onClick={() => cambia(respuestaActivo.conectar(sugerido))}>{tx(`Sí, es de «${nom(sugerido)}»`, `Yes, it's "${nom(sugerido)}"`)}</button> : null}
        {!otro ? <button type="button" style={btn(false)} onClick={() => setOtro(true)}>{sugerido ? tx("Es de otro activo", "It's another asset") : tx("Elegir el activo", "Pick the asset")}</button> : null}
        <button type="button" style={btn(false)} onClick={() => cambia(respuestaActivo.independiente())}>{NO}</button>
      </div>
      {otro ? <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 8 }}>
        {select(sel, setSel)}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" style={{ ...btn(true), opacity: sel ? 1 : 0.5 }} disabled={!sel} onClick={() => cambia(respuestaActivo.conectar(sel))}>{tx("Conectar", "Connect")}</button>
          <button type="button" style={btn(false)} onClick={() => { setOtro(false); setSel(""); }}>{tx("Cancelar", "Cancel")}</button>
        </div></div> : null}
      {onCrearActivo && destacada ? <div style={{ marginTop: 8 }}><button type="button" style={lnk} onClick={onCrearActivo}>{tx("¿Todavía no lo cargas? Crear activo", "Haven't added it yet? Create asset")}</button></div> : null}
    </div>
  );
}
