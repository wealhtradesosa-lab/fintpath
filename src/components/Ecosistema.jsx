// 15-dic-2026 · Ecosistema de conexiones (Mi dinero).
// Santiago: «una sección que se llame ecosistema de conexiones, donde uno ve a modo de nodos o flujos cada activo con sus
// ingresos, gastos y deudas… bien potente, medio nodos animado; lo que no tenga conexiones queda solo, pero desde ahí se
// puede conectar»; «qué ecosistema es rentable o sano y cuál no».
//
// Esta pantalla no guarda datos propios ni calcula por su cuenta: dibuja la red que arma lib/ecosistema.js con lo que ya
// existe (conexiones, rentabilidad de Patrimonio, revisión de conexiones). Conectar algo aquí cambia el dato de siempre,
// así que lo ven su ficha, Impuestos y la proyección. Reemplaza el panel que estuvo en Resumen.
import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { C, F, R, S, card } from "../lib/designTokens";
import { ecosistema, geometriaActivo } from "../lib/ecosistema.js";
import { resolverAlerta } from "../lib/red.js";
import { fmtPctEs } from "../lib/formato.js";
import { useRole, guardEdit } from "../lib/RoleContext.jsx";

const ConexionesPorRevisar = lazy(() => import("./ConexionesPorRevisar.jsx"));

const ANCHO_RED = 820;            // desde aquí cabe la red en tres columnas; más angosto, un activo debajo del otro
const NODO = { anchoActivo: 272, altoNodo: 50, altoActivo: 148, paso: 58 };
const anchoNodoDe = (ancho) => Math.max(200, Math.min(300, Math.round(ancho * 0.26))); // más ancho, más nombre a la vista
const SALUD = { sano: ["Sano", C.ok], vigilar: ["Vigilar", C.warn], cuesta: ["Te cuesta", C.danger] };
const COLOR = { ingreso: C.ok, gasto: C.danger, deuda: C.warn, otros: C.danger };
const TIPO = { ingreso: "Ingreso", gasto: "Gasto", deuda: "Deuda" };
const TIPO_TITULAR = { juridica: "Sociedad", natural: "Persona natural", exterior: "No se declara aquí", "sin-titular": "Falta decir de quién son" };
const pct = (v) => fmtPctEs(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1).replace("%", " %").replace("-", "−");
const deQuien = (a) => (a.titularId === "na" ? "En el exterior" : !a.titularId ? "Sin titular" : `de ${a.titular}`);

const CSS = `
@keyframes fp-eco-fluye { to { stroke-dashoffset: -22.1; } }
.fp-eco-flujo { animation: fp-eco-fluye 1.6s linear infinite; }
@keyframes fp-eco-pulso { 0%, 100% { opacity: .3; } 50% { opacity: 1; } }
.fp-eco-pulso { animation: fp-eco-pulso 1.2s ease-in-out infinite; }
.fp-eco-banda { transition: opacity .3s; }
@media (prefers-reduced-motion: reduce) { .fp-eco-flujo, .fp-eco-pulso { animation: none; } }
`;

const corta = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const tab = { fontVariantNumeric: "tabular-nums" };
const btn = (principal) => ({
  minHeight: 44, padding: `0 ${S.lg}px`, borderRadius: R.md, fontSize: F.body.fontSize, fontWeight: 600, cursor: "pointer", maxWidth: "100%",
  background: principal ? C.text : "transparent", color: principal ? C.bg : C.text, border: principal ? "none" : `1px solid ${C.borderStrong}`,
});
const enlace = { background: "none", border: "none", padding: 0, minHeight: 44, color: C.muted, textDecoration: "underline", cursor: "pointer", fontSize: F.body.fontSize, textAlign: "left" };
const campo = { minHeight: 44, padding: `0 ${S.md}px`, borderRadius: R.md, border: `1px solid ${C.borderStrong}`, background: C.raised, color: C.text, fontSize: F.body.fontSize, cursor: "pointer", maxWidth: "100%" };
// El veredicto va en una etiqueta neutra (así es en toda la app) con un punto del color que le corresponde.
const pildora = { ...F.caption, flex: "0 0 auto", display: "inline-flex", alignItems: "center", gap: S.xs, fontWeight: 600, color: C.muted, border: `1px solid ${C.border}`, borderRadius: R.pill, padding: `2px ${S.sm}px`, whiteSpace: "nowrap" };
const Veredicto = ({ texto, color }) => <span style={pildora}><span aria-hidden="true" style={{ width: S.sm, height: S.sm, borderRadius: R.pill, background: color, flex: "none" }} />{texto}</span>;

class SiFalla extends Component {
  constructor(props) { super(props); this.state = { fallo: false }; }
  static getDerivedStateFromError() { return { fallo: true }; }
  componentDidCatch(e) { try { console.error("[ecosistema]", e); } catch { /* sin consola */ } }
  render() {
    if (!this.state.fallo) return this.props.children;
    return <div style={{ ...card(), ...F.body }}>No pudimos dibujar tu ecosistema. Tus datos están bien: recarga la página y, si sigue igual, escríbenos.</div>;
  }
}

export default function Ecosistema(props) {
  return <SiFalla><Vista {...props} /></SiFalla>;
}

/** Lo que se lee de un activo, en una frase con sus cifras. */
function lecturaDeActivo(a, e, fm) {
  const partes = [];
  if (a.totalEntra > 0.5 && a.totalSale > 0.5) partes.push(`Le entran ${fm(a.totalEntra)} y le salen ${fm(a.totalSale)} al año: ${a.deja >= 0 ? "deja" : "le faltan"} ${fm(Math.abs(a.deja))}.`);
  else if (a.totalEntra > 0.5) partes.push(`Le entran ${fm(a.totalEntra)} al año y no tiene gastos ni deudas conectados.`);
  else if (a.totalSale > 0.5) partes.push(`No trae ingresos y le salen ${fm(a.totalSale)} al año.`);
  if (a.pct != null) partes.push(`Rinde ${pct(a.pct)} al año, ${a.pct >= e.vara ? "más" : "menos"} que tu vara de ${pct(e.vara)}${a.bajoInflacion ? ` y menos que la inflación (${pct(e.inflacion)})` : ""}.`);
  else partes.push("Faltan datos para saber cuánto rinde.");
  if (a.porConectar > 0) partes.push(a.porConectar === 1 ? "Tiene una cosa sin conectar que parece suya: conéctala abajo para medirlo bien." : `Tiene ${a.porConectar} cosas sin conectar que parecen suyas: conéctalas abajo para medirlo bien.`);
  if (a.debes > 0.5) partes.push(`Debe ${fm(a.debes)}.`);
  if (a.pendienteTasa) partes.push(`${a.pendienteTasa === 1 ? "Un monto está" : `${a.pendienteTasa} montos están`} en dólares y falta la tasa: no suman.`);
  return partes.join(" ");
}

function textoLectura(l, fm) {
  if (l.tipo === "mejor") return ["Tu plata mejor puesta", `${l.activo} rinde ${pct(l.pct)} al año${l.sobreVara ? `, más que tu vara de ${pct(l.vara)}` : `, aunque menos que tu vara de ${pct(l.vara)}`}.`];
  if (l.tipo === "valor-quieto") return ["Mucho valor, poca renta", `${l.activo} tiene el ${fmtPctEs(l.pctValor, 0).replace("%", " %")} del valor de tus activos y trae el ${fmtPctEs(l.pctEntra, 0).replace("%", " %")} de lo que entra por ellos.`];
  if (l.tipo === "dependencia") return ["Dependes de un solo ingreso", `${l.ingreso} es el ${fmtPctEs(l.pct, 0).replace("%", " %")} de lo que entra por tus activos. Si se frena, se frena esa parte.`];
  return ["Te cuesta tenerlo", `${l.sinIngresos ? `${l.activo} no trae ingresos y le salen ${fm(l.sale)} al año` : `A ${l.activo} le salen ${fm(l.falta)} más de lo que le entra al año`}${l.otros > 0 ? `. Hay ${l.otros} más así` : ""}.`];
}

function Vista({ user, fm, onAplicar, onAbrirActivo, onGuardarVara }) {
  const { role } = useRole();
  const e = useMemo(() => ecosistema(user || {}), [user?.inv, user?.ingresos, user?.gas, user?.deu, user?.owners, user?.trm, user?.auditDismissed, user?.ecosistema, user?.inflacionPct]); // eslint-disable-line react-hooks/exhaustive-deps
  const [foco, setFoco] = useState(null);
  const [filtro, setFiltro] = useState("todos");
  const [pick, setPick] = useState(null);
  const [ultimo, setUltimo] = useState(null); // { texto, previo }
  const [verSin, setVerSin] = useState(false);
  const [vara, setVara] = useState(null);     // texto mientras se edita; null = sin editar
  const caja = useRef(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    const el = caja.current; if (!el) return undefined;
    const medir = () => setAncho(Math.floor(el.clientWidth));
    medir();
    if (typeof ResizeObserver === "undefined") { window.addEventListener("resize", medir); return () => window.removeEventListener("resize", medir); }
    const ro = new ResizeObserver(medir); ro.observe(el); return () => ro.disconnect();
  }, []);

  const grupos = filtro === "todos" ? e.grupos : e.grupos.filter((g) => g.id === filtro);
  const activos = grupos.flatMap((g) => g.activos);
  const enfocado = activos.find((a) => a.id === foco) || null;
  const elegido = e.sueltos.find((s) => s.id === pick) || null;
  const maximo = Math.max(1, ...activos.flatMap((a) => [...a.entra, ...a.sale].map((x) => x.anual)));
  const grosor = (anual) => Math.max(2, Math.min(26, Math.round(26 * Math.sqrt(Math.max(0, anual) / maximo) * 10) / 10));
  const enRed = ancho >= ANCHO_RED, anchoNodo = anchoNodoDe(ancho);

  const aplicar = (cambios, texto, despues) => {
    if (!cambios || !onAplicar || !guardEdit(role)) return;
    const previo = Object.fromEntries(Object.keys(cambios).map((k) => [k, user[k]]));
    if (onAplicar(cambios) === false) return; // cuenta de solo consulta: no se anuncia un cambio que no pasó
    setUltimo({ texto, previo }); setPick(null); if (despues) despues();
  };
  const conectar = (s, id) => { const n = (e.activos.concat(e.sinConexion).find((a) => a.id === id) || {}).nombre || ""; aplicar(resolverAlerta(user, s, "conectar", id), `Conectaste ${s.nombre} a ${n}. Ya cuenta en su ficha, en Impuestos y en la proyección.`, () => setFoco(id)); };
  const dejarLibre = (s) => aplicar(resolverAlerta(user, s, "libre"), `Marcaste ${s.nombre} como ${TIPO[s.item].toLowerCase()} que no es de un activo.`);
  const deshacer = () => { if (ultimo && onAplicar && guardEdit(role)) { onAplicar(ultimo.previo); setUltimo(null); setFoco(null); } };
  const guardarVara = () => { const v = Number(String(vara).replace(",", ".")); if (Number.isFinite(v) && v > 0 && v <= 100 && onGuardarVara && guardEdit(role)) onGuardarVara(v); setVara(null); };

  const cifra = (etq, valor, color = C.text, base = 240) => (
    <div style={{ ...card(), flex: `1 1 ${base}px`, minWidth: 0 }}>
      <div style={{ ...F.caption, fontWeight: 600, color: C.muted }}>{etq}</div>
      <div style={{ ...F.h1, ...tab, color, marginTop: 2 }}>{valor}</div>
    </div>);

  const nodo = (n, estilo) => (
    <div key={n.id} title={n.nombre} style={{ boxSizing: "border-box", height: NODO.altoNodo, padding: `${S.xs}px ${S.md}px`, borderRadius: R.md, border: `1px solid ${C.border}`, background: C.surface, display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0, ...estilo }}>
      <span style={{ ...F.h3, fontWeight: 600, ...corta }}>{n.nombre}</span>
      <span style={{ ...F.body, ...tab, color: COLOR[n.tipo], ...corta }}>{n.tipo === "ingreso" ? "" : "−"}{fm(n.anual)} al año{n.tipo === "deuda" ? " · cuota" : ""}{n.pendienteTasa ? " · falta la tasa" : ""}</span>
    </div>);

  const tarjetaActivo = (a, estilo) => {
    const s = a.salud ? SALUD[a.salud] : null, sel = foco === a.id;
    return (
      <button type="button" key={a.id} data-testid="eco-activo" aria-pressed={sel} onClick={() => setFoco(sel ? null : a.id)}
        style={{ boxSizing: "border-box", padding: `${S.md}px ${S.lg}px`, borderRadius: R.lg, border: `1px solid ${sel ? C.text : C.borderStrong}`, background: C.raised, color: C.text, textAlign: "left", fontFamily: "inherit", cursor: "pointer", display: "flex", flexDirection: "column", gap: 2, justifyContent: "center", minWidth: 0, ...estilo }}>
        <span style={{ ...F.h2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{a.nombre}</span>
        <span style={{ ...F.body, ...corta }}>{deQuien(a)}</span>
        <span style={{ ...F.body, ...tab, ...corta }}>Vale {fm(a.valor)}</span>
        <span style={{ ...F.body, ...tab, fontWeight: 600, color: a.deja < -0.5 ? C.danger : C.ok, ...corta }}>{a.deja < -0.5 ? `Le faltan ${fm(-a.deja)} al año` : `Deja ${fm(a.deja)} al año`}</span>
        <span style={{ display: "flex", justifyContent: "space-between", gap: S.sm, alignItems: "center", minWidth: 0 }}>
          <span style={{ ...F.body, ...tab, fontWeight: 600, color: C.text, ...corta }}>{a.pct != null ? `Rinde ${pct(a.pct)} al año` : "Sin datos de cuánto rinde"}</span>
          {s ? <Veredicto texto={s[0]} color={s[1]} /> : a.porConectar > 0 ? <Veredicto texto={`Falta conectar ${a.porConectar}`} color={C.warn} /> : null}
        </span>
      </button>);
  };

  // ── La red en tres columnas (pantallas anchas) ──
  const banda = (a) => {
    const g = geometriaActivo(a, { ...NODO, anchoNodo, ancho, grosor });
    const apagado = foco && foco !== a.id;
    const linea = (n, k) => (
      <g key={n.id}>
        <path d={n.d} style={{ fill: "none", stroke: COLOR[n.tipo], strokeWidth: n.grosor, strokeLinecap: "round", strokeOpacity: 0.3 }} />
        <path className="fp-eco-flujo" d={n.d} style={{ fill: "none", stroke: COLOR[n.tipo], strokeWidth: Math.min(n.grosor, 3.6), strokeLinecap: "round", strokeDasharray: "0.1 22", animationDuration: `${1.3 + ((k * 37) % 9) / 10}s` }} />
      </g>);
    return (
      <div key={a.id} className="fp-eco-banda" data-testid="eco-banda" style={{ position: "relative", height: g.alto, opacity: apagado ? 0.16 : 1 }}>
        <svg aria-hidden="true" width={ancho} height={g.alto} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}>
          {g.entra.map(linea)}{g.sale.map((n, k) => linea(n, k + 5))}
        </svg>
        {g.entra.map((n) => nodo(n, { position: "absolute", left: n.x, top: n.y, width: anchoNodo }))}
        {elegido && elegido.sugiere === a.id && <div className="fp-eco-pulso" aria-hidden="true" style={{ position: "absolute", left: g.activo.x - 6, top: g.activo.y - 6, width: NODO.anchoActivo + 12, height: NODO.altoActivo + 12, boxSizing: "border-box", borderRadius: R.xl, border: `2px solid ${C.warn}`, pointerEvents: "none" }} />}
        {tarjetaActivo(a, { position: "absolute", left: g.activo.x, top: g.activo.y, width: NODO.anchoActivo, height: NODO.altoActivo })}
        {g.sale.map((n) => nodo(n, { position: "absolute", left: n.x, top: n.y, width: anchoNodo }))}
      </div>);
  };

  // ── Un activo debajo del otro (celular) ──
  const riel = (n, sale) => (
    <div key={n.id} style={{ display: "flex", alignItems: "center", gap: S.sm, minWidth: 0 }}>
      <svg aria-hidden="true" width="28" height="12" style={{ flex: "none" }}>
        <path d="M 2 6 L 26 6" style={{ fill: "none", stroke: COLOR[n.tipo], strokeWidth: Math.max(2, Math.min(10, grosor(n.anual) / 2.6)), strokeLinecap: "round", strokeOpacity: 0.3 }} />
        <path className="fp-eco-flujo" d={sale ? "M 2 6 L 26 6" : "M 26 6 L 2 6"} style={{ fill: "none", stroke: COLOR[n.tipo], strokeWidth: 3, strokeLinecap: "round", strokeDasharray: "0.1 11" }} />
      </svg>
      {nodo(n, { flex: "1 1 0" })}
    </div>);
  const apilado = (a) => (
    <div key={a.id} className="fp-eco-banda" data-testid="eco-banda" style={{ display: "flex", flexDirection: "column", gap: S.sm, opacity: foco && foco !== a.id ? 0.35 : 1 }}>
      {tarjetaActivo(a, { width: "100%", outline: elegido && elegido.sugiere === a.id ? `2px solid ${C.warn}` : "none", outlineOffset: 2 })}
      {a.entra.length > 0 && <div style={{ ...F.caption, fontWeight: 600, color: C.muted }}>Le entra · {fm(a.totalEntra)} al año</div>}
      {a.entra.map((n) => riel(n, false))}
      {a.sale.length > 0 && <div style={{ ...F.caption, fontWeight: 600, color: C.muted }}>Le sale · {fm(a.totalSale)} al año</div>}
      {a.sale.map((n) => riel(n, true))}
    </div>);

  const vacio = e.activos.length === 0 && e.sinConexion.length === 0;
  return (
    <div data-testid="ecosistema" style={{ display: "flex", flexDirection: "column", gap: S.xl, maxWidth: 1280, margin: "0 auto", width: "100%" }}>
      <style>{CSS}</style>
      <div style={{ display: "flex", flexDirection: "column", gap: S.xs }}>
        <div style={{ ...F.caption, fontWeight: 600, color: C.muted }}>Mi dinero · Ecosistema</div>
        <h1 style={F.display}>Así se conecta tu plata</h1>
        <p style={{ ...F.body, maxWidth: 780 }}>Cada activo con lo que le entra y lo que le sale, en pesos al año. Toca un activo para ver solo su red. Lo que no está conectado queda abajo, y se conecta con un toque.</p>
      </div>

      {vacio ? (
        <div style={{ ...card(), ...F.body }}>Aún no tienes activos en Patrimonio. Cuando registres uno y lo unas a sus ingresos y gastos, aquí verás su red.</div>
      ) : (<>
        <div style={{ display: "flex", gap: S.md, flexWrap: "wrap" }}>
          {cifra("Entra por tus activos, al año", fm(e.totales.entra), C.ok)}
          {cifra("Sale por ellos, al año", fm(e.totales.sale), C.danger)}
          {cifra("Sin conectar", e.sueltos.length ? `${e.sueltos.length}` : "Nada", e.sueltos.length ? C.warn : C.ok, 140)}
          <div style={{ ...card(), flex: "1 1 140px", minWidth: 0 }}>
            <div style={{ ...F.caption, fontWeight: 600, color: C.muted }}>Tu vara para comparar</div>
            {vara == null ? (
              <div style={{ display: "flex", alignItems: "baseline", gap: S.md, flexWrap: "wrap" }}>
                <span style={{ ...F.h1, ...tab, marginTop: 2 }}>{pct(e.vara)} al año</span>
                {onGuardarVara && <button type="button" onClick={() => setVara(String(e.vara).replace(".", ","))} style={{ ...enlace, minHeight: 0 }}>Cambiar</button>}
              </div>
            ) : (
              <div style={{ display: "flex", alignItems: "center", gap: S.sm, flexWrap: "wrap", marginTop: S.xs }}>
                <input aria-label="Tu vara, en porcentaje al año" inputMode="decimal" value={vara} onChange={(ev) => setVara(ev.target.value)} onKeyDown={(ev) => { if (ev.key === "Enter") guardarVara(); }} style={{ ...campo, width: 84, cursor: "text" }} />
                <span style={F.body}>% al año</span>
                <button type="button" onClick={guardarVara} style={btn(true)}>Guardar</button>
              </div>
            )}
          </div>
        </div>

        {e.titulares.length > 1 && (
          <div role="group" aria-label="Ver los activos de" style={{ display: "flex", gap: S.sm, flexWrap: "wrap" }}>
            {[{ id: "todos", nombre: "Todos" }, ...e.titulares].map((t) => { const on = filtro === t.id; return (
              <button type="button" key={t.id || "sin"} aria-pressed={on} onClick={() => { setFiltro(t.id); setFoco(null); }} style={{ ...btn(on), borderRadius: R.pill }}>{t.nombre}</button>); })}
          </div>
        )}

        <div data-testid="eco-lectura" style={{ ...card(), display: "flex", flexWrap: "wrap", gap: `${S.sm}px ${S.lg}px`, alignItems: "center" }}>
          <div style={{ ...F.body, color: C.text, flex: "1 1 320px", minWidth: 0 }}>
            {enfocado ? (<><b>{enfocado.nombre}{enfocado.salud ? ` · ${SALUD[enfocado.salud][0]}` : ""}.</b> {lecturaDeActivo(enfocado, e, fm)}</>) : "Toca un activo para ver solo su red: cuánto vale, cuánto le entra, cuánto le sale y cuánto rinde."}
          </div>
          {enfocado && (
            <div style={{ display: "flex", gap: S.md, alignItems: "center", flexWrap: "wrap" }}>
              {onAbrirActivo && <button type="button" onClick={() => onAbrirActivo(enfocado.id)} style={btn(true)}>Abrir su ficha</button>}
              <button type="button" onClick={() => setFoco(null)} style={btn(false)}>Ver todo</button>
            </div>
          )}
        </div>

        <div style={{ ...card(), minWidth: 0 }}><div ref={caja} style={{ display: "flex", flexDirection: "column", gap: enRed ? S.xxl : S.xl, minWidth: 0 }}>
          {activos.length === 0 && <div style={F.body}>{filtro === "todos" ? "Ningún activo tiene ingresos, gastos o deudas conectados todavía." : "Este titular no tiene activos con algo conectado."}</div>}
          {enRed && activos.length > 0 && (
            <div aria-hidden="true" style={{ position: "relative", height: 16 }}>
              {[["Lo que entra", 0], ["Tus activos", Math.round((ancho - NODO.anchoActivo) / 2)], ["Lo que sale", ancho - anchoNodo]].map(([t, x]) => <span key={t} style={{ ...F.caption, fontWeight: 600, color: C.muted, position: "absolute", left: x, top: 0 }}>{t}</span>)}
            </div>
          )}
          {ancho > 0 && grupos.map((g) => (
            <section key={g.id || "sin"} data-testid="eco-grupo" aria-label={g.nombre} style={{ display: "flex", flexDirection: "column", gap: enRed ? S.xl : S.lg, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: `${S.xs}px ${S.lg}px`, flexWrap: "wrap", paddingBottom: S.sm, borderBottom: `1px solid ${C.border}` }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: S.sm, flexWrap: "wrap", minWidth: 0 }}>
                  <h2 style={F.h1}>{g.nombre}</h2>
                  <span style={F.body}>{TIPO_TITULAR[g.tipo]} · {g.activos.length === 1 ? "1 activo" : `${g.activos.length} activos`}</span>
                </div>
                <div style={{ ...F.body, ...tab }}>Entra {fm(g.entra)} · sale {fm(g.sale)} · <b style={{ color: g.deja < -0.5 ? C.danger : C.text }}>{g.deja < -0.5 ? `faltan ${fm(-g.deja)}` : `deja ${fm(g.deja)}`}</b> al año</div>
              </div>
              {g.activos.map((a) => (enRed ? banda(a) : apilado(a)))}
            </section>))}
        </div></div>

        {e.lecturas.length > 0 && (
          <section style={{ display: "flex", flexDirection: "column", gap: S.md }}>
            <h2 style={F.h1}>Lo que vería un experto</h2>
            <div style={{ display: "flex", flexWrap: "wrap", gap: S.md }}>
              {e.lecturas.map((l) => { const [t, x] = textoLectura(l, fm); return (
                <button type="button" key={l.tipo} onClick={() => { if (l.activoId) { setFiltro("todos"); setFoco(l.activoId); } }} style={{ ...card(), boxSizing: "border-box", flex: "1 1 240px", minWidth: 0, textAlign: "left", fontFamily: "inherit", cursor: "pointer", color: C.text }}>
                  <div style={F.h2}>{t}</div>
                  <div style={{ ...F.body, marginTop: S.xs }}>{x}</div>
                </button>); })}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: `${S.sm}px ${S.xl}px` }}>
              {[["sano", "Rinde más que tu vara y se sostiene solo."], ["vigilar", "Se sostiene solo, pero rinde menos que tu vara."], ["cuesta", "Le sale más de lo que le entra."]].map(([k, t]) => (
                <div key={k} style={{ display: "flex", gap: S.sm, alignItems: "center" }}><Veredicto texto={SALUD[k][0]} color={SALUD[k][1]} /><span style={F.body}>{t}</span></div>))}
            </div>
            {e.sueltos.length > 0 && <div style={{ ...F.body, color: C.warn }}>Hay {e.sueltos.length === 1 ? "una cosa" : `${e.sueltos.length} cosas`} sin conectar: estas lecturas pueden cambiar cuando las conectes.</div>}
            <div style={F.caption}>«Rinde» es la misma cifra de Patrimonio: lo que deja más su valorización, sobre lo que vale hoy. La vara la pones tú. Son lecturas de tus datos, no recomendaciones de inversión.</div>
          </section>
        )}

        {(e.sueltos.length > 0 || ultimo) && (
          <section data-testid="eco-sueltos" style={{ ...card(), borderStyle: "dashed", borderColor: C.borderStrong, display: "flex", flexDirection: "column", gap: S.md }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: S.md, alignItems: "baseline", flexWrap: "wrap" }}>
              <h2 style={F.h1}>Sin conectar</h2>
              <div style={F.body}>{e.sueltos.length ? "Toca uno para ver de qué activo parece." : "Todo está conectado."}</div>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: S.sm }}>
              {e.sueltos.map((s) => { const on = pick === s.id; return (
                <button type="button" key={s.id} aria-pressed={on} onClick={() => { setPick(on ? null : s.id); setUltimo(null); setFoco(null); if (!on && s.sugiere) setFiltro("todos"); }}
                  style={{ ...btn(false), borderRadius: R.pill, borderStyle: "dashed", borderColor: on ? C.warn : C.borderStrong, ...corta }}>{s.nombre} <span style={{ color: C.subtle, fontWeight: 400, marginLeft: S.xs }}>{TIPO[s.item].toLowerCase()}</span></button>); })}
            </div>
            {elegido && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: S.md, alignItems: "center", paddingTop: S.md, borderTop: `1px solid ${C.border}` }}>
                <div style={{ ...F.body, color: C.text, flex: "1 1 260px", minWidth: 0 }}>
                  <b>{elegido.nombre}</b>{elegido.pendienteTasa ? "" : elegido.item === "deuda" ? ` · saldo ${fm(elegido.saldo)}` : ` · ${fm(elegido.mensual)} al mes`}{elegido.sugiere ? ` · parece de ${elegido.sugiereNombre}.` : " · no sabemos de qué activo es."}
                </div>
                {elegido.sugiere && <button type="button" onClick={() => conectar(elegido, elegido.sugiere)} style={btn(true)}>Conectarlo a {elegido.sugiereNombre}</button>}
                <select aria-label={`Otro activo para ${elegido.nombre}`} value="" onChange={(ev) => { if (ev.target.value) conectar(elegido, ev.target.value); }} style={campo}>
                  <option value="">{elegido.sugiere ? "Es de otro activo…" : "Escoger su activo…"}</option>
                  {[...e.activos, ...e.sinConexion].filter((a) => a.id !== elegido.sugiere).map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                </select>
                <button type="button" onClick={() => dejarLibre(elegido)} style={btn(false)}>No es de un activo</button>
              </div>
            )}
            {ultimo && (
              <div data-testid="eco-ultimo" role="status" style={{ ...F.body, color: C.text, display: "flex", gap: S.md, alignItems: "center", flexWrap: "wrap" }}>
                <span>{ultimo.texto}</span>
                <button type="button" onClick={deshacer} style={{ ...enlace, color: C.text }}>Deshacer</button>
              </div>
            )}
          </section>
        )}

        <Suspense fallback={null}>
          <ConexionesPorRevisar user={user} fm={fm} onAplicar={onAplicar} onAbrirActivo={onAbrirActivo} excluir={["suelto"]} titulo="Otras cosas por revisar" />
        </Suspense>

        {e.sinConexion.length > 0 && (
          <section style={{ ...card(), display: "flex", flexDirection: "column", gap: S.sm }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: S.md, alignItems: "center", flexWrap: "wrap" }}>
              <div style={{ minWidth: 0 }}>
                <h2 style={F.h2}>{e.sinConexion.length === 1 ? "1 activo sin nada conectado" : `${e.sinConexion.length} activos sin nada conectado`}</h2>
                <div style={F.body}>No tienen ingresos, gastos ni deudas unidos. Valen {fm(e.sinConexion.reduce((t, a) => t + a.valor, 0))}.</div>
              </div>
              <button type="button" aria-expanded={verSin} onClick={() => setVerSin(!verSin)} style={btn(false)}>{verSin ? "Ocultar" : "Verlos"}</button>
            </div>
            {verSin && e.sinConexion.map((a) => (
              <div key={a.id} style={{ display: "flex", justifyContent: "space-between", gap: S.md, alignItems: "center", flexWrap: "wrap", paddingTop: S.sm, borderTop: `1px solid ${C.border}` }}>
                <div style={{ minWidth: 0, flex: "1 1 220px" }}>
                  <div style={{ ...F.h3, ...corta }}>{a.nombre}</div>
                  <div style={{ ...F.body, ...tab }}>{deQuien(a)} · vale {fm(a.valor)}{a.pct != null ? ` · rinde ${pct(a.pct)} al año` : ""}</div>
                </div>
                {onAbrirActivo && <button type="button" onClick={() => onAbrirActivo(a.id)} style={enlace}>Abrir su ficha</button>}
              </div>))}
          </section>
        )}

        {(e.fuera.entra > 0.5 || e.fuera.sale > 0.5) && (
          <div style={F.body}>Además, al año te entran {fm(e.fuera.entra)} y te salen {fm(e.fuera.sale)} que no son de un activo (un salario, el mercado, una tarjeta). No van en esta red.</div>
        )}
      </>)}
    </div>
  );
}
