// 14-dic-2026 · Ontología, fase 3 (claude/spec-2026-12-14-ontologia-finpathia.md).
// Santiago: «que el sistema comprenda las conexiones entre los datos de cada sección» · «no quiero llenar esto de cosas».
// Un solo lugar para lo que está sin conectar o no coincide entre Patrimonio, Ingresos, Gastos e Impuestos.
// Cerrado es una línea; abierto, cada caso se corrige ahí mismo y el cambio queda en los datos (no en esta pantalla),
// así que lo ven todas las secciones. El último cambio se puede deshacer. Si no hay nada por revisar, no se muestra.
// 15-dic-2026 (Santiago: «no me parece muy adecuado eso de conexiones en la parte donde uno ve el dashboard de todo»):
// salió de Resumen y vive en Mi dinero › Ecosistema, que muestra lo suelto en su propia bandeja (aquí se excluye).
import { Component, useMemo, useState } from "react";
import { C, F, R, S, card } from "../lib/designTokens";
import { alertasRed, resolverAlerta, resolverVarias, red, TIPOS_ALERTA } from "../lib/red.js";
import { useRole, guardEdit } from "../lib/RoleContext.jsx";

const TOPE = 5; // filas a la vista por grupo; el resto se abre al pedirlo

const corta = { maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
// Relleno solo para «Revisar» (la acción de la tarjeta); las acciones de cada fila van con borde, para que la lista se lea tranquila.
const btn = (principal) => ({
  ...corta, minHeight: 34, padding: `0 ${S.md}px`, borderRadius: R.md, fontSize: F.body.fontSize, fontWeight: 600, cursor: "pointer",
  background: principal ? C.text : "transparent", color: principal ? C.bg : C.text, border: principal ? "none" : `1px solid ${C.borderStrong}`,
});
const enlace = { background: "none", border: "none", padding: 0, color: C.muted, textDecoration: "underline", cursor: "pointer", fontSize: F.body.fontSize, textAlign: "left" };
const campo = { minHeight: 34, padding: `0 ${S.sm}px`, borderRadius: R.md, border: `1px solid ${C.borderStrong}`, background: C.raised, color: C.text, fontSize: F.body.fontSize, cursor: "pointer", maxWidth: 240 };

const TIPO_ITEM = { ingreso: "Ingreso", gasto: "Gasto", deuda: "Deuda" };
const TEXTO = {
  "sin-titular": () => ["Activos sin titular", "Un activo sin titular no entra en la declaración de renta de nadie. Escoge de quién es."],
  "titular-choca": () => ["Ingresos y gastos con un titular distinto al de su activo", "El titular de un ingreso o de un gasto es el dueño del activo del que sale."],
  suelto: () => ["Ingresos, gastos y deudas que parecen de un activo", "Sin conectar, el activo no muestra todo lo que renta, cuesta o debe, y sus gastos no se restan con él."],
  "personal-deducible": (g) => [`Gastos que suelen ser personales y hoy se restan del impuesto de ${g.titular}`,
    `Solo se restan los gastos de la operación de la sociedad (Art. 107 del Estatuto Tributario). Los personales o de la familia no se restan aunque los pague la sociedad. Si dejas de restarlos, el impuesto de renta estimado de ${g.titular} sube. Valídalo con tu contador.`],
  moneda: () => ["Activos que rentan en un año más de lo que valen", "Suele pasar cuando un valor quedó en pesos y era en dólares, o al revés."],
};

// Si algo en este panel falla, no se muestra, y la pantalla que lo contiene sigue en pie.
class SiFallaNoSeMuestra extends Component {
  constructor(props) { super(props); this.state = { fallo: false }; }
  static getDerivedStateFromError() { return { fallo: true }; }
  componentDidCatch(e) { try { console.error("[conexiones por revisar]", e); } catch { /* sin consola */ } }
  render() { return this.state.fallo ? null : this.props.children; }
}

export default function ConexionesPorRevisar(props) {
  return <SiFallaNoSeMuestra><Panel {...props} /></SiFallaNoSeMuestra>;
}

function Panel({ user, fm, onAplicar, onAbrirActivo, excluir, titulo }) {
  const { role } = useRole();
  const [abierto, setAbierto] = useState(false);
  const [verTodo, setVerTodo] = useState({});
  const [ultimo, setUltimo] = useState(null); // { texto, previo } del último cambio, para deshacerlo
  const fuera = (excluir || []).join(",");
  const alertas = useMemo(() => alertasRed(user || {}).filter((a) => !fuera.split(",").includes(a.tipo)), [user?.inv, user?.ingresos, user?.gas, user?.deu, user?.owners, user?.estimadoRenta, user?.auditDismissed, user?.trm, fuera]); // eslint-disable-line react-hooks/exhaustive-deps
  const r = useMemo(() => red(user || {}), [user?.inv, user?.ingresos, user?.owners]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!alertas.length && !ultimo) return null;

  const aplicar = (cambios, texto) => {
    if (!cambios || !onAplicar || !guardEdit(role)) return;
    const previo = Object.fromEntries(Object.keys(cambios).map((k) => [k, user[k]]));
    if (onAplicar(cambios) === false) return; // no se guardó (cuenta de solo consulta): no se anuncia un cambio que no pasó
    setUltimo({ texto, previo });
  };
  const deshacer = () => { if (ultimo && onAplicar && guardEdit(role)) { onAplicar(ultimo.previo); setUltimo(null); } };
  const resolver = (a, accion, valor, texto) => aplicar(resolverAlerta(user, a, accion, valor), texto);
  const activos = Object.values(r.activos).filter((a) => a.sim !== false);
  const nombreActivo = (id) => { const a = r.activos[id]; return a ? a.n || a.nombre || "" : ""; };
  const tipoTitular = (o) => (o.type === "juridica" ? "sociedad" : "persona natural");

  // Un grupo por tipo; los gastos personales, uno por sociedad.
  const grupos = [];
  TIPOS_ALERTA.forEach((tipo) => {
    const l = alertas.filter((a) => a.tipo === tipo);
    if (!l.length) return;
    if (tipo !== "personal-deducible") { grupos.push({ key: tipo, tipo, items: l }); return; }
    [...new Set(l.map((a) => a.titularId))].forEach((id) => { const it = l.filter((a) => a.titularId === id); grupos.push({ key: `${tipo}:${id}`, tipo, items: it, titular: it[0].titular }); });
  });

  const fila = (a) => {
    let detalle = null, acciones = null;
    if (a.tipo === "sin-titular") {
      detalle = <>Valor registrado: {fm(a.valor)}</>;
      acciones = (
        <select aria-label={`Titular de ${a.nombre}`} value="" style={campo}
          onChange={(e) => { const v = e.target.value; if (v) resolver(a, "titular", v, `${a.nombre} quedó a nombre de ${v === "na" ? "«No aplica (exterior)»" : (r.titular[v] || {}).name}.`); }}>
          <option value="">Escoger titular…</option>
          {r.owners.map((o) => <option key={o.id} value={o.id}>{o.name} · {tipoTitular(o)}</option>)}
          <option value="na">No aplica (exterior)</option>
        </select>);
    } else if (a.tipo === "titular-choca") {
      detalle = <>{TIPO_ITEM[a.item]} a nombre de {a.de}. Su activo, {a.activo}, es de {a.del}.</>;
      acciones = (<>
        <button type="button" onClick={() => resolver(a, "pasar", null, `${a.nombre} quedó a nombre de ${a.del}.`)} style={btn(false)}>Pasarlo a {a.del}</button>
        {onAbrirActivo && <button type="button" onClick={() => onAbrirActivo(a.activoId)} style={enlace}>Abrir {a.activo}</button>}
        <button type="button" onClick={() => resolver(a, "ok", null, `${a.nombre} quedó como estaba y no se vuelve a preguntar.`)} style={enlace}>Está bien así</button>
      </>);
    } else if (a.tipo === "suelto") {
      detalle = <>{TIPO_ITEM[a.item]}{a.pendienteTasa ? null : a.item === "deuda" ? <> · saldo {fm(a.saldo)}</> : <> · {fm(a.mensual)} al mes</>}{a.sugiere ? <> · parece de {a.sugiereNombre}</> : null}</>;
      const conectar = (id) => resolver(a, "conectar", id, `${a.nombre} quedó conectado a ${nombreActivo(id)}.`);
      acciones = (<>
        {a.sugiere && <button type="button" onClick={() => conectar(a.sugiere)} style={btn(false)}>Conectar a {a.sugiereNombre}</button>}
        <select aria-label={`Otra opción para ${a.nombre}`} value="" style={campo}
          onChange={(e) => { const v = e.target.value; if (v === "_libre") resolver(a, "libre", null, `${a.nombre} quedó marcado como independiente de tus activos.`); else if (v) conectar(v); }}>
          <option value="">{a.sugiere ? "Otra opción…" : "Escoger su activo…"}</option>
          {activos.filter((x) => x.id !== a.sugiere).map((x) => <option key={x.id} value={x.id}>{x.n || x.nombre}</option>)}
          <option value="_libre">No es de un activo</option>
        </select>
      </>);
    } else if (a.tipo === "personal-deducible") {
      detalle = <>{a.cat} · {fm(a.anual)} al año</>;
      acciones = (<>
        <button type="button" onClick={() => resolver(a, "no", null, `${a.nombre} ya no se resta del impuesto de ${a.titular}.`)} style={btn(false)}>No restarlo</button>
        <button type="button" onClick={() => resolver(a, "si", null, `${a.nombre} quedó confirmado como gasto de la operación de ${a.titular}.`)} style={btn(false)}>Es de la operación</button>
      </>);
    } else if (a.tipo === "moneda") {
      detalle = <>Ingresos de {fm(a.renta)} al año con un valor registrado de {fm(a.valor)}.</>;
      acciones = (<>
        {onAbrirActivo && <button type="button" onClick={() => onAbrirActivo(a.activoId)} style={btn(false)}>Abrir su ficha</button>}
        <button type="button" onClick={() => resolver(a, "ok", null, `${a.nombre} quedó como estaba y no se vuelve a preguntar.`)} style={enlace}>Está bien así</button>
      </>);
    }
    return (
      <div key={a.id} data-testid="cpr-fila" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: S.md, padding: `${S.md}px 0`, borderTop: `1px solid ${C.border}` }}>
        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
          <div style={{ ...F.h3, fontWeight: 600 }}>{a.nombre}</div>
          <div style={{ ...F.body, fontVariantNumeric: "tabular-nums" }}>{detalle}</div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: S.md, minWidth: 0, maxWidth: "100%" }}>{acciones}</div>
      </div>);
  };

  const hecho = ultimo && (
    <div data-testid="cpr-ultimo" role="status" style={{ ...F.body, display: "flex", flexWrap: "wrap", gap: S.sm, alignItems: "baseline", marginTop: alertas.length ? S.md : 0, color: C.text }}>
      <span>{ultimo.texto}</span>
      <button type="button" onClick={deshacer} style={enlace}>Deshacer</button>
    </div>);

  if (!alertas.length) return <section data-testid="conexiones-por-revisar" aria-label="Conexiones por revisar" style={card()}>{hecho}</section>;

  return (
    <section data-testid="conexiones-por-revisar" aria-label="Conexiones por revisar" style={card()}>
      <div style={{ display: "flex", alignItems: "center", gap: S.md, flexWrap: "wrap" }}>
        <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: R.pill, background: C.warn, flex: "none" }} />
        <div style={{ flex: "1 1 280px", minWidth: 0 }}>
          <div style={F.h2}>{titulo ? `${titulo} · ${alertas.length}` : alertas.length === 1 ? "1 conexión por revisar" : `${alertas.length} conexiones por revisar`}</div>
          <div style={F.body}>{titulo ? "Datos" : "Datos sin conectar o"} que no coinciden entre Patrimonio, Ingresos, Gastos e Impuestos. Lo que corrijas aquí queda igual en todas las secciones.</div>
        </div>
        <button type="button" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)} style={btn(!abierto)}>{abierto ? "Ocultar" : "Revisar"}</button>
      </div>
      {hecho}
      {abierto && grupos.map((g) => {
        const [titulo, explica] = TEXTO[g.tipo](g);
        const todo = verTodo[g.key] || g.items.length <= TOPE;
        const total = g.tipo === "personal-deducible" ? g.items.reduce((t, a) => t + a.anual, 0) : 0;
        return (
          <div key={g.key} data-testid={`cpr-grupo-${g.tipo}`} style={{ marginTop: S.xl }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: S.md, flexWrap: "wrap" }}>
              <div style={{ ...F.h3, fontSize: F.h2.fontSize, fontWeight: 600 }}>{titulo} · {g.items.length}</div>
              {g.tipo === "personal-deducible" && g.items.length > 1 && <button type="button" onClick={() => aplicar(resolverVarias(user, g.items, "no"), `${g.items.length} gastos ya no se restan del impuesto de ${g.titular}.`)} style={btn(false)}>No restar ninguno</button>}
            </div>
            <div style={{ ...F.body, margin: `${S.xs}px 0 ${S.sm}px`, maxWidth: 820 }}>{explica}{total > 0 ? <span style={{ fontVariantNumeric: "tabular-nums" }}> Suman {fm(total)} al año.</span> : null}</div>
            {(todo ? g.items : g.items.slice(0, TOPE)).map(fila)}
            {!todo && <button type="button" onClick={() => setVerTodo((v) => ({ ...v, [g.key]: true }))} style={{ ...enlace, marginTop: S.sm }}>Ver los {g.items.length}</button>}
          </div>);
      })}
    </section>
  );
}
