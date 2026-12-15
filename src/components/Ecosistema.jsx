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

// Con un activo escogido, el resto se atenúa pero se sigue leyendo (Santiago, 15-dic-2026: «quedan del todo apagados el
// resto y no sabe uno cómo verlos todos encendidos otra vez»).
const ATENUADO = 0.4;
const ANCHO_RED = 820;
const ANCHO_FICHA = 32; // el botón que lleva a la ficha, en la esquina de cada activo            // desde aquí cabe la red en tres columnas; más angosto, un activo debajo del otro
const NODO = { anchoActivo: 280, altoNodo: 50, altoActivo: 196, paso: 58 };
const anchoNodoDe = (ancho) => Math.max(200, Math.min(300, Math.round(ancho * 0.26))); // más ancho, más nombre a la vista
const SALUD = { sano: ["Sano", C.ok], vigilar: ["Vigilar", C.warn], cuesta: ["Te cuesta", C.danger], uso: ["De uso", C.subtle] };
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
// 15-dic-2026 (Santiago, viendo «Lo que entra · Tus activos · Lo que sale»: «esos títulos ni se leen»): nada de letra pequeña
// para rotular. Los rótulos van al tamaño del texto y en negrita; los títulos de columna, como títulos.
const rotulo = { ...F.body, fontWeight: 600, color: C.muted };
const btn = (principal) => ({
  minHeight: 44, padding: `0 ${S.lg}px`, borderRadius: R.md, fontSize: F.body.fontSize, fontWeight: 600, cursor: "pointer", maxWidth: "100%",
  background: principal ? C.text : "transparent", color: principal ? C.bg : C.text, border: principal ? "none" : `1px solid ${C.borderStrong}`,
});
const enlace = { background: "none", border: "none", padding: 0, minHeight: 44, color: C.muted, textDecoration: "underline", cursor: "pointer", fontSize: F.body.fontSize, textAlign: "left" };
const campo = { minHeight: 44, padding: `0 ${S.md}px`, borderRadius: R.md, border: `1px solid ${C.borderStrong}`, background: C.raised, color: C.text, fontSize: F.body.fontSize, cursor: "pointer", maxWidth: "100%" };
// El veredicto va en una etiqueta neutra (así es en toda la app) con un punto del color que le corresponde.
const pildora = { ...F.body, flex: "0 0 auto", display: "inline-flex", alignItems: "center", gap: S.xs, fontWeight: 600, color: C.muted, border: `1px solid ${C.border}`, borderRadius: R.pill, padding: `2px ${S.sm}px`, whiteSpace: "nowrap" };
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
/** Lo conectado que empieza en un año futuro: se dice aparte, porque hoy no cuenta. */
function textoFuturo(a, fm) {
  const f = a.futuro, piezas = [];
  if (f.entra > 0.5) piezas.push(`le entrarán ${fm(f.entra)} al año`);
  if (f.sale > 0.5) piezas.push(`le saldrán ${fm(f.sale)} al año`);
  return piezas.length ? `Desde ${f.desde} ${piezas.join(" y ")}: es lo proyectado, hoy no cuenta.` : `Tiene algo que empieza en ${f.desde}: hoy no cuenta.`;
}

/** De dónde sale «rinde», en palabras y con sus cifras: lo que trae, menos lo que gasta, más lo que se valoriza, sobre lo que vale. */
function textoCuenta(a, fm) {
  const c = a.cuenta;
  if (!c || !(c.valor > 0)) return "";
  const piezas = [];
  if (c.renta > 0.5) piezas.push(`${fm(c.renta)} ${a.reinvierte > 0.5 ? "que rinde según la tasa de su ficha" : "de ingresos"}`);
  if (c.gastos > 0.5) piezas.push(`menos ${fm(c.gastos)} de gastos`);
  if (Math.abs(c.valorizacion) > 0.5) piezas.push(`${c.valorizacion > 0 ? "más" : "menos"} ${fm(Math.abs(c.valorizacion))} de valorización`);
  return piezas.length ? ` La cuenta: ${piezas.join(", ")}, sobre los ${fm(c.valor)} que vale.` : "";
}

function lecturaDeActivo(a, e, fm) {
  const partes = [];
  if (a.totalEntra > 0.5 && a.totalSale > 0.5) partes.push(`Le entran ${fm(a.totalEntra)} y le salen ${fm(a.totalSale)} al año: ${a.deja >= 0 ? "deja" : "le faltan"} ${fm(Math.abs(a.deja))}.`);
  else if (a.totalEntra > 0.5) partes.push(`Le entran ${fm(a.totalEntra)} al año y no tiene gastos ni deudas conectados.`);
  else if (a.totalSale > 0.5) partes.push(`${a.futuro ? "Hoy no" : "No"} trae ingresos y le salen ${fm(a.totalSale)} al año.`);
  else if (a.totalEntra < 0.5 && a.totalSale < 0.5) partes.push(a.futuro ? "Hoy no mueve plata." : "No mueve plata al mes: no tiene ingresos, gastos ni deudas, y no tiene por qué tenerlos.");
  if (a.futuro) partes.push(textoFuturo(a, fm));
  if (Math.abs(a.crece) > 0.5) partes.push(`${textoCrece(a, fm)}.${a.crece > 0 ? " Esa plata se queda en el activo: no te llega al bolsillo." : ""}`);
  if (a.deUso) partes.push("Es de uso: cuesta tenerlo y no se mide contra tu vara.");
  else if (a.pct != null) partes.push(`Rinde ${pct(a.pct)} al año, ${a.pct >= e.vara ? "más" : "menos"} que tu vara de ${pct(e.vara)}${a.bajoInflacion ? ` y menos que la inflación (${pct(e.inflacion)})` : ""}.${textoCuenta(a, fm)}`);
  else partes.push(a.conexiones === 0 ? "Si rinde o se valoriza, escríbelo en su ficha y aquí se verá cuánto crece." : "Faltan datos para saber cuánto rinde.");
  if (a.porConectar > 0) partes.push(a.porConectar === 1 ? "Tiene una cosa sin conectar que parece suya: conéctala abajo para medirlo bien." : `Tiene ${a.porConectar} cosas sin conectar que parecen suyas: conéctalas abajo para medirlo bien.`);
  if (a.debes > 0.5) partes.push(`Debe ${fm(a.debes)}.`);
  if (a.pendienteTasa) partes.push(`${a.pendienteTasa === 1 ? "Un monto está" : `${a.pendienteTasa} montos están`} en dólares y falta la tasa: no suman.`);
  return partes.join(" ");
}

/** Lo que se queda en el activo al año: se reinvierte, se valoriza, o pierde valor. */
function textoCrece(a, fm) {
  if (a.crece < -0.5) return `Pierde valor: ${fm(-a.crece)} al año`;
  if (a.reinvierte > 0.5 && a.valoriza > 0.5) return `Crece ${fm(a.crece)} al año: se reinvierte y se valoriza`;
  if (a.reinvierte > 0.5) return a.financiero ? `Crece ${fm(a.crece)} al año: se reinvierte` : `Crece ${fm(a.crece)} al año, según la tasa de su ficha`;
  return `Se valoriza ${fm(a.crece)} al año`;
}

function textoLectura(l, fm) {
  if (l.tipo === "mejor") return ["Tu plata mejor puesta", `${l.activo} rinde ${pct(l.pct)} al año${l.deFicha ? ", según la tasa de su ficha" : ""}${l.sobreVara ? `, más que tu vara de ${pct(l.vara)}` : `, aunque menos que tu vara de ${pct(l.vara)}`}.`];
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

  useEffect(() => {
    if (!foco) return undefined;
    const alSoltar = (ev) => { if (ev.key === "Escape") setFoco(null); };
    window.addEventListener("keydown", alSoltar); return () => window.removeEventListener("keydown", alSoltar);
  }, [foco]);

  const grupos = filtro === "todos" ? e.grupos : e.grupos.filter((g) => g.id === filtro);
  const activos = grupos.flatMap((g) => g.activos);
  const enfocado = grupos.flatMap((g) => [...g.activos, ...g.quietos]).find((a) => a.id === foco) || null;
  // Cuánto suma lo que se está viendo: todo, o solo lo del dueño escogido.
  const deUno = filtro !== "todos" && grupos.length === 1 ? grupos[0] : null;
  const sm = deUno ? deUno.resumen : e.resumen.total;
  const porActivos = deUno ? { entra: deUno.entraActivos, sale: deUno.saleActivos } : e.totales;
  const elegido = e.sueltos.find((s) => s.id === pick) || null;
  const maximo = Math.max(1, ...[...activos, ...grupos.map((g) => g.directo).filter(Boolean)].flatMap((a) => [...a.entra, ...a.sale].map((x) => x.anual)));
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
      <div style={rotulo}>{etq}</div>
      <div style={{ ...F.h1, ...tab, color, marginTop: 2 }}>{valor}</div>
    </div>);

  const cuantos = (n, uno, varios) => (n === 1 ? `1 ${uno}` : `${n} ${varios}`);
  // Un renglón de la suma: qué es a la izquierda, cuánto a la derecha. El último de cada cuenta es el resultado.
  const renglon = (etq, monto, o = {}) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: S.md, minWidth: 0, ...(o.total ? { paddingTop: S.sm, borderTop: `1px solid ${C.border}` } : null) }}>
      <span style={{ ...(o.total ? F.h2 : F.body), minWidth: 0 }}>{etq}{o.nota ? <span style={{ ...F.body, color: C.subtle }}> · {o.nota}</span> : null}</span>
      <span style={{ ...(o.total ? F.h1 : F.h2), ...tab, color: o.color || C.text, whiteSpace: "nowrap" }}>{monto}</span>
    </div>);
  const cuenta = (titulo, hijos) => (
    <section style={{ ...card(), flex: "1 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: S.sm }}>
      <h2 style={F.h2}>{titulo}{deUno ? <span style={{ ...F.body, color: C.subtle }}> · solo {deUno.nombre}</span> : null}</h2>
      {hijos}
    </section>);

  // Un activo que no mueve plata ni tiene datos de rendimiento: es de su dueño y va con él, en corto.
  const quieto = (a) => {
    const sel = foco === a.id, sugerido = elegido && elegido.sugiere === a.id;
    return (
      <div key={a.id} className="fp-eco-banda" style={{ position: "relative", flex: enRed ? `0 1 ${NODO.anchoActivo}px` : "1 1 100%", minWidth: 0, opacity: foco && !sel ? ATENUADO : 1 }}>
      <button type="button" data-testid="eco-quieto" aria-pressed={sel} onClick={() => setFoco(sel ? null : a.id)}
        style={{ boxSizing: "border-box", width: "100%", height: "100%", minWidth: 0, padding: `${S.md}px ${S.lg}px`, borderRadius: R.lg, border: `1px solid ${sel ? C.text : C.border}`, outline: sugerido ? `2px solid ${C.warn}` : "none", outlineOffset: 2, background: C.surface, color: C.text, textAlign: "left", fontFamily: "inherit", cursor: "pointer", display: "flex", flexDirection: "column", gap: 2 }}>
        <span style={{ ...F.h2, ...lugarFicha, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{a.nombre}</span>
        <span style={{ ...F.body, ...tab, ...corta }}>Vale {fm(a.valor)}</span>
        {a.porConectar > 0 && <span><Veredicto texto={`Falta conectar ${a.porConectar}`} color={C.warn} /></span>}
      </button>
      {aFicha(a)}
      </div>);
  };

  const nodo = (n, estilo) => (
    <div key={n.id} data-futuro={n.desde ? "1" : undefined} title={n.desde ? `${n.nombre}: empieza en ${n.desde}, hoy no cuenta` : n.nombre} style={{ boxSizing: "border-box", height: NODO.altoNodo, padding: `${S.xs}px ${S.md}px`, borderRadius: R.md, border: `1px ${n.desde ? "dashed" : "solid"} ${C.border}`, background: C.surface, display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0, ...estilo }}>
      <span style={{ ...F.h3, fontWeight: 600, ...(n.desde ? { color: C.muted } : null), ...corta }}>{n.nombre}</span>
      {n.desde
        ? <span style={{ ...F.body, ...tab, color: C.subtle, ...corta }}>Desde {n.desde} · {n.tipo === "ingreso" ? "" : "−"}{fm(n.anualFuturo)} al año</span>
        : <span style={{ ...F.body, ...tab, color: COLOR[n.tipo], ...corta }}>{n.tipo === "ingreso" ? "" : "−"}{fm(n.anual)} al año{n.tipo === "deuda" ? " · cuota" : ""}{n.pendienteTasa ? " · falta la tasa" : ""}</span>}
    </div>);

  // A la ficha con un solo toque, desde la tarjeta misma (Santiago, 15-dic-2026: «uno debería poder dar click e ir a la
  // ficha del activo»). Va al lado de la tarjeta, no adentro: un botón no puede llevar otro botón.
  const aFicha = (a) => (onAbrirActivo ? (
    <button type="button" data-testid="eco-ficha" title="Abrir su ficha" aria-label={`Abrir la ficha de ${a.nombre}`} onClick={(ev) => { ev.stopPropagation(); onAbrirActivo(a.id); }}
      style={{ position: "absolute", top: S.sm, right: S.sm, width: ANCHO_FICHA, height: ANCHO_FICHA, display: "grid", placeItems: "center", padding: 0, borderRadius: R.md, border: `1px solid ${C.border}`, background: C.surface, color: C.muted, cursor: "pointer" }}>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" style={{ fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" }}><path d="M7 17 17 7" /><path d="M8 7h9v9" /></svg>
    </button>) : null);
  const lugarFicha = onAbrirActivo ? { paddingRight: ANCHO_FICHA } : null; // el nombre no se mete debajo del botón

  const tarjetaActivo = (a, estilo) => {
    const s = a.salud ? SALUD[a.salud] : null, sel = foco === a.id;
    const { outline, outlineOffset, ...marco } = estilo || {};
    return (
      <div key={a.id} style={{ position: "relative", minWidth: 0, ...marco }}>
      <button type="button" data-testid="eco-activo" aria-pressed={sel} onClick={() => setFoco(sel ? null : a.id)}
        style={{ boxSizing: "border-box", padding: `${S.md}px ${S.lg}px`, borderRadius: R.lg, border: `1px solid ${sel ? C.text : C.borderStrong}`, background: C.raised, color: C.text, textAlign: "left", fontFamily: "inherit", cursor: "pointer", display: "flex", flexDirection: "column", gap: 2, justifyContent: "center", minWidth: 0, width: "100%", height: "100%", outline, outlineOffset }}>
        <span style={{ ...F.h2, ...lugarFicha, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{a.nombre}</span>
        <span style={{ ...F.body, ...corta }}>{deQuien(a)}</span>
        <span style={{ ...F.body, ...tab, ...corta }}>Vale {fm(a.valor)}</span>
        {(a.totalEntra > 0.5 || a.totalSale > 0.5) && <span style={{ ...F.body, ...tab, fontWeight: 600, color: a.deja < -0.5 ? C.danger : C.ok, ...corta }}>{a.deja < -0.5 ? `Le faltan ${fm(-a.deja)} al año` : `Deja ${fm(a.deja)} al año`}</span>}
        {Math.abs(a.crece) > 0.5 && (
          <span data-testid="eco-crece" style={{ display: "flex", alignItems: "center", gap: S.sm, minWidth: 0 }}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" style={{ flex: "none" }}>
              <circle cx="9" cy="9" r="7" style={{ fill: "none", stroke: a.crece > 0 ? C.ok : C.danger, strokeWidth: 3, strokeOpacity: 0.3 }} />
              {a.crece > 0 && <circle className="fp-eco-flujo" cx="9" cy="9" r="7" style={{ fill: "none", stroke: C.ok, strokeWidth: 3, strokeLinecap: "round", strokeDasharray: "0.1 5.3975" }} />}
            </svg>
            <span style={{ ...F.body, ...tab, fontWeight: 600, color: a.crece > 0 ? C.ok : C.danger, ...corta }} title={textoCrece(a, fm)}>{a.crece < -0.5 ? `Pierde valor ${fm(-a.crece)} al año` : a.reinvierte > 0.5 && a.valoriza > 0.5 ? `Crece ${fm(a.crece)} al año` : a.reinvierte > 0.5 ? `${a.financiero ? "Reinvierte" : "Crece"} ${fm(a.crece)} al año` : `Se valoriza ${fm(a.crece)} al año`}</span>
          </span>)}
        <span style={{ display: "flex", justifyContent: "space-between", gap: `${S.xs}px ${S.sm}px`, alignItems: "center", flexWrap: "wrap", minWidth: 0 }}>
          <span style={{ ...F.body, ...tab, fontWeight: 600, color: C.text, ...corta }}>{a.pct == null ? "Sin datos de cuánto rinde" : `Rinde ${pct(a.pct)} al año`}</span>
          {s ? <Veredicto texto={s[0]} color={s[1]} /> : a.porConectar > 0 ? <Veredicto texto={`Falta conectar ${a.porConectar}`} color={C.warn} /> : null}
        </span>
      </button>
      {aFicha(a)}
      </div>);
  };

  // Lo que entra y sale a nombre del dueño sin pasar por un activo: su nómina, su salario, el arriendo de la casa, una tarjeta.
  const tarjetaDirecto = (g, estilo) => (
    <div key={g.directo.id} data-testid="eco-directo" style={{ boxSizing: "border-box", padding: `${S.md}px ${S.lg}px`, borderRadius: R.lg, border: `1px dashed ${C.borderStrong}`, background: C.surface, display: "flex", flexDirection: "column", gap: 2, justifyContent: "center", minWidth: 0, ...estilo }}>
      <span style={{ ...F.h2, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>Directo de {g.nombre}</span>
      <span style={F.body}>Sin pasar por un activo</span>
      <span style={{ ...F.body, ...tab, ...corta }}>Entra {fm(g.directo.totalEntra)} al año</span>
      <span style={{ ...F.body, ...tab, ...corta }}>Sale {fm(g.directo.totalSale)} al año</span>
      <span style={{ ...F.body, ...tab, fontWeight: 600, color: g.directo.deja < -0.5 ? C.danger : C.ok, ...corta }}>{g.directo.deja < -0.5 ? `Faltan ${fm(-g.directo.deja)} al año` : `Queda ${fm(g.directo.deja)} al año`}</span>
    </div>);

  // ── La red en tres columnas (pantallas anchas) ──
  const banda = (a, directoDe = null) => {
    const g = geometriaActivo(a, { ...NODO, anchoNodo, ancho, grosor });
    const apagado = foco && foco !== a.id;
    const centro = (estilo) => (directoDe ? tarjetaDirecto(directoDe, estilo) : tarjetaActivo(a, estilo));
    const linea = (n, k) => (n.desde ? (
      <path key={n.id} d={n.d} style={{ fill: "none", stroke: C.subtle, strokeWidth: 1.5, strokeLinecap: "round", strokeDasharray: "3 7", strokeOpacity: 0.7 }} />
    ) : (
      <g key={n.id}>
        <path d={n.d} style={{ fill: "none", stroke: COLOR[n.tipo], strokeWidth: n.grosor, strokeLinecap: "round", strokeOpacity: 0.3 }} />
        <path className="fp-eco-flujo" d={n.d} style={{ fill: "none", stroke: COLOR[n.tipo], strokeWidth: Math.min(n.grosor, 3.6), strokeLinecap: "round", strokeDasharray: "0.1 22", animationDuration: `${1.3 + ((k * 37) % 9) / 10}s` }} />
      </g>));
    return (
      <div key={a.id} className="fp-eco-banda" data-testid="eco-banda" data-foco={foco === a.id ? "1" : undefined} style={{ position: "relative", height: g.alto, opacity: apagado ? ATENUADO : 1 }}>
        <svg aria-hidden="true" width={ancho} height={g.alto} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible" }}>
          {g.entra.map(linea)}{g.sale.map((n, k) => linea(n, k + 5))}
          {!directoDe && a.crece > 0.5 && <rect className="fp-eco-flujo" x={g.activo.x - 5} y={g.activo.y - 5} width={NODO.anchoActivo + 10} height={NODO.altoActivo + 10} rx={R.xl} style={{ fill: "none", stroke: C.ok, strokeWidth: 3, strokeLinecap: "round", strokeDasharray: "0.1 22", animationDuration: "2.4s" }} />}
        </svg>
        {g.entra.map((n) => nodo(n, { position: "absolute", left: n.x, top: n.y, width: anchoNodo }))}
        {elegido && elegido.sugiere === a.id && <div className="fp-eco-pulso" aria-hidden="true" style={{ position: "absolute", left: g.activo.x - 6, top: g.activo.y - 6, width: NODO.anchoActivo + 12, height: NODO.altoActivo + 12, boxSizing: "border-box", borderRadius: R.xl, border: `2px solid ${C.warn}`, pointerEvents: "none" }} />}
        {centro({ position: "absolute", left: g.activo.x, top: g.activo.y, width: NODO.anchoActivo, height: NODO.altoActivo })}
        {g.sale.map((n) => nodo(n, { position: "absolute", left: n.x, top: n.y, width: anchoNodo }))}
      </div>);
  };

  // ── Un activo debajo del otro (celular) ──
  const riel = (n, sale) => (
    <div key={n.id} style={{ display: "flex", alignItems: "center", gap: S.sm, minWidth: 0 }}>
      <svg aria-hidden="true" width="28" height="12" style={{ flex: "none" }}>
        {n.desde
          ? <path d="M 2 6 L 26 6" style={{ fill: "none", stroke: C.subtle, strokeWidth: 1.5, strokeLinecap: "round", strokeDasharray: "3 5", strokeOpacity: 0.7 }} />
          : <>
            <path d="M 2 6 L 26 6" style={{ fill: "none", stroke: COLOR[n.tipo], strokeWidth: Math.max(2, Math.min(10, grosor(n.anual) / 2.6)), strokeLinecap: "round", strokeOpacity: 0.3 }} />
            <path className="fp-eco-flujo" d={sale ? "M 2 6 L 26 6" : "M 26 6 L 2 6"} style={{ fill: "none", stroke: COLOR[n.tipo], strokeWidth: 3, strokeLinecap: "round", strokeDasharray: "0.1 11" }} />
          </>}
      </svg>
      {nodo(n, { flex: "1 1 0" })}
    </div>);
  const apilado = (a, directoDe = null) => (
    <div key={a.id} className="fp-eco-banda" data-testid="eco-banda" data-foco={foco === a.id ? "1" : undefined} style={{ display: "flex", flexDirection: "column", gap: S.sm, opacity: foco && foco !== a.id ? ATENUADO : 1 }}>
      {directoDe ? tarjetaDirecto(directoDe, { width: "100%" }) : tarjetaActivo(a, { width: "100%", outline: elegido && elegido.sugiere === a.id ? `2px solid ${C.warn}` : "none", outlineOffset: 2 })}
      {a.entra.length > 0 && <div style={{ ...rotulo, ...tab }}>{a.totalEntra < 0.5 && a.entra.some((n) => n.desde) ? "Hoy no le entra · lo proyectado" : `Le entra · ${fm(a.totalEntra)} al año`}</div>}
      {a.entra.map((n) => riel(n, false))}
      {a.sale.length > 0 && <div style={{ ...rotulo, ...tab }}>{a.totalSale < 0.5 && a.sale.some((n) => n.desde) ? "Hoy no le sale · lo proyectado" : `Le sale · ${fm(a.totalSale)} al año`}</div>}
      {a.sale.map((n) => riel(n, true))}
    </div>);

  const vacio = e.activos.length === 0 && e.sinConexion.length === 0;
  return (
    <div data-testid="ecosistema" style={{ display: "flex", flexDirection: "column", gap: S.xl, maxWidth: 1280, margin: "0 auto", width: "100%" }}>
      <style>{CSS}</style>
      <div style={{ display: "flex", flexDirection: "column", gap: S.xs }}>
        <div style={rotulo}>Mi dinero · Ecosistema</div>
        <h1 style={F.display}>Así se conecta tu plata</h1>
        <p style={{ ...F.body, maxWidth: 780 }}>Cada dueño con sus activos y con lo que entra y sale directo a su nombre, en pesos al año. De cada activo: lo que te llega, lo que cuesta y lo que crece adentro. Toca uno para ver solo su red.</p>
      </div>

      {vacio ? (
        <div style={{ ...card(), ...F.body }}>Aún no tienes activos en Patrimonio. Cuando registres uno y lo unas a sus ingresos y gastos, aquí verás su red.</div>
      ) : (<>
        {e.titulares.length > 1 && (
          <div role="group" aria-label="Ver los activos de" style={{ display: "flex", gap: S.sm, flexWrap: "wrap" }}>
            {[{ id: "todos", nombre: "Todos" }, ...e.titulares].map((t) => { const on = filtro === t.id; return (
              <button type="button" key={t.id || "sin"} aria-pressed={on} onClick={() => { setFiltro(t.id); setFoco(null); }} style={{ ...btn(on), borderRadius: R.pill }}>{t.nombre}</button>); })}
          </div>
        )}

        <div data-testid="eco-suma" style={{ display: "flex", gap: S.md, flexWrap: "wrap" }}>
          {cuenta("Lo que tienes hoy", <>
            {renglon(cuantos(sm.nActivos, "activo", "activos"), fm(sm.activos))}
            {renglon(sm.nDeudas ? cuantos(sm.nDeudas, "deuda", "deudas") : "Sin deudas", `${sm.deudas > 0.5 ? "−" : ""}${fm(sm.deudas)}`)}
            {renglon("Patrimonio neto", `${sm.neto < -0.5 ? "−" : ""}${fm(Math.abs(sm.neto))}`, { total: true, color: sm.neto < -0.5 ? C.danger : C.text })}
            {sm.crece > 0.5 && <div style={{ ...F.body, ...tab }}>Además, {deUno ? "sus" : "tus"} activos crecen adentro {fm(sm.crece)} al año, según sus fichas: lo que se reinvierte y lo que se valoriza. No te llega al bolsillo.</div>}
          </>)}
          {cuenta("Lo que se mueve al año", <>
            {renglon(sm.nIngresos ? cuantos(sm.nIngresos, "ingreso", "ingresos") : "Sin ingresos", fm(sm.ingresos))}
            {renglon(sm.nGastos ? cuantos(sm.nGastos, "gasto", "gastos") : "Sin gastos", `${sm.gastos > 0.5 ? "−" : ""}${fm(sm.gastos)}`)}
            {renglon("Cuotas de deudas", `${sm.cuotas > 0.5 ? "−" : ""}${fm(sm.cuotas)}`)}
            {renglon(sm.queda < -0.5 ? "Faltan" : "Queda", fm(Math.abs(sm.queda)), { total: true, color: sm.queda < -0.5 ? C.danger : C.ok, nota: "antes del impuesto de renta" })}
            <div style={{ ...F.body, ...tab }}>Por {deUno ? "sus" : "tus"} activos entran {fm(porActivos.entra)} y salen {fm(porActivos.sale)} al año.{sm.sinConectar > 0 ? ` La suma incluye ${sm.sinConectar === 1 ? "una cosa que está" : `${sm.sinConectar} cosas que están`} sin conectar.` : ""}</div>
          </>)}
        </div>

        <div style={{ display: "flex", gap: S.md, flexWrap: "wrap" }}>
          {cifra("Sin conectar", e.sueltos.length ? `${e.sueltos.length}` : "Nada", e.sueltos.length ? C.warn : C.ok, 140)}
          <div style={{ ...card(), flex: "1 1 140px", minWidth: 0 }}>
            <div style={rotulo}>Tu vara para comparar</div>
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

        <div data-testid="eco-lectura" style={{ ...card(), display: "flex", flexWrap: "wrap", gap: `${S.sm}px ${S.lg}px`, alignItems: "center" }}>
          <div style={{ ...F.body, color: C.text, flex: "1 1 320px", minWidth: 0 }}>
            {enfocado ? (<><b>{enfocado.nombre}{enfocado.salud ? ` · ${SALUD[enfocado.salud][0]}` : ""}.</b> {lecturaDeActivo(enfocado, e, fm)}</>) : "Toca un activo para ver solo su red: cuánto vale, cuánto le entra, cuánto le sale y cuánto rinde."}
          </div>
          {enfocado && (
            <div style={{ display: "flex", gap: S.md, alignItems: "center", flexWrap: "wrap" }}>
              {onAbrirActivo && <button type="button" onClick={() => onAbrirActivo(enfocado.id)} style={btn(true)}>Abrir su ficha</button>}
              <button type="button" onClick={() => setFoco(null)} style={btn(false)}>Ver todos los activos</button>
            </div>
          )}
        </div>

        {/* Tocar el fondo también devuelve la vista completa. */}
        <div style={{ ...card(), minWidth: 0 }} onClick={(ev) => { if (foco && !ev.target.closest("button, [data-foco]")) setFoco(null); }}><div ref={caja} style={{ display: "flex", flexDirection: "column", gap: enRed ? S.xxl : S.xl, minWidth: 0 }}>
          {grupos.length === 0 && <div style={F.body}>Aún no hay ingresos, gastos ni deudas registrados para dibujar.</div>}
          {enRed && grupos.length > 0 && (
            <div aria-hidden="true" style={{ position: "relative", height: S.xl }}>
              {[["Lo que entra", 0], ["Por dónde pasa", Math.round((ancho - NODO.anchoActivo) / 2)], ["Lo que sale", ancho - anchoNodo]].map(([t, x]) => <span key={t} style={{ ...F.h2, position: "absolute", left: x, top: 0, whiteSpace: "nowrap" }}>{t}</span>)}
            </div>
          )}
          {ancho > 0 && grupos.map((g) => (
            <section key={g.id || "sin"} data-testid="eco-grupo" aria-label={g.nombre} style={{ display: "flex", flexDirection: "column", gap: enRed ? S.xl : S.lg, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: `${S.xs}px ${S.lg}px`, flexWrap: "wrap", paddingBottom: S.sm, borderBottom: `1px solid ${C.border}` }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: S.sm, flexWrap: "wrap", minWidth: 0 }}>
                  <h2 style={F.h1}>{g.nombre}</h2>
                  <span style={{ ...F.body, ...tab }}>{TIPO_TITULAR[g.tipo]}{g.activos.length + g.quietos.length ? ` · ${cuantos(g.activos.length + g.quietos.length, "activo vale", "activos valen")} ${fm(g.valor)}` : ""}</span>
                </div>
                {g.entra > 0.5 || g.sale > 0.5
                  ? <div style={{ ...F.body, ...tab }}>Entra {fm(g.entra)} · sale {fm(g.sale)} · <b style={{ color: g.deja < -0.5 ? C.danger : C.text }}>{g.deja < -0.5 ? `faltan ${fm(-g.deja)}` : `queda ${fm(g.deja)}`}</b> al año</div>
                  : <div style={F.body}>No mueve plata al mes</div>}
              </div>
              {g.activos.map((a) => (enRed ? banda(a) : apilado(a)))}
              {g.directo && (enRed ? banda(g.directo, g) : apilado(g.directo, g))}
              {g.quietos.length > 0 && (
                <div data-testid="eco-quietos" style={{ display: "flex", flexDirection: "column", gap: S.sm }}>
                  <div style={{ ...rotulo, ...tab, textAlign: enRed ? "center" : "left" }}>{g.quietos.length === 1 ? "1 activo sin movimiento al mes · vale" : `${g.quietos.length} activos sin movimiento al mes · valen`} {fm(g.quietos.reduce((t, a) => t + a.valor, 0))}</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: S.md, justifyContent: "center" }}>{g.quietos.map(quieto)}</div>
                </div>)}
            </section>))}
          {/* Pegada al borde de abajo mientras se recorre la red: arriba la taparía el encabezado de la app. */}
          {enfocado && (
            <div data-testid="eco-foco" role="status" style={{ position: "sticky", bottom: S.sm, zIndex: 3, display: "flex", justifyContent: "space-between", alignItems: "center", gap: `${S.sm}px ${S.md}px`, flexWrap: "wrap", padding: `${S.sm}px ${S.md}px ${S.sm}px ${S.lg}px`, borderRadius: R.lg, border: `1px solid ${C.borderStrong}`, background: C.raised }}>
              <span style={{ ...F.body, color: C.text, minWidth: 0 }}>Estás viendo solo <b>{enfocado.nombre}</b>. Lo demás queda atenuado.</span>
              <span style={{ display: "flex", gap: S.sm, flexWrap: "wrap" }}>
                {onAbrirActivo && <button type="button" onClick={() => onAbrirActivo(enfocado.id)} style={btn(false)}>Abrir su ficha</button>}
                <button type="button" onClick={() => setFoco(null)} style={btn(true)}>Ver todos los activos</button>
              </span>
            </div>)}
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
              {[["sano", "Rinde más que tu vara y se sostiene solo."], ["vigilar", "Se sostiene solo, pero rinde menos que tu vara."], ["cuesta", "Le sale más de lo que le entra."], ["uso", "Un carro o algo que usas: cuesta, y no se mide contra la vara."]].map(([k, t]) => (
                <div key={k} style={{ display: "flex", gap: S.sm, alignItems: "center" }}><Veredicto texto={SALUD[k][0]} color={SALUD[k][1]} /><span style={F.body}>{t}</span></div>))}
            </div>
            {e.sueltos.length > 0 && <div style={{ ...F.body, color: C.warn }}>Hay {e.sueltos.length === 1 ? "una cosa" : `${e.sueltos.length} cosas`} sin conectar: estas lecturas pueden cambiar cuando las conectes.</div>}
            <div style={F.body}>«Rinde» es la misma cifra de Patrimonio: lo que deja más su valorización, sobre lo que vale hoy. Todo es de hoy: lo que empieza en un año futuro sale con línea punteada y no suma. Si una cifra no te cuadra, toca el activo: ahí está la cuenta, y el botón para corregir su ficha. La vara la pones tú. Son lecturas de tus datos, no recomendaciones de inversión.</div>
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

      </>)}
    </div>
  );
}
