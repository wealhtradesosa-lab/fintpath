import { confirmar } from "../../lib/dialogos.js";
// ═══════════════════════════════════════════════════════════════════════════
// EscenariosCreados — «Mi futuro a 10 años › Escenarios creados»
// 1-nov-2026 (Santiago: «los escenarios deberían tener una sección donde se
// ven los escenarios futuros creados… como están dentro del proceso de
// creación solo se ven cuando uno escarba»; «es una subsección de Mi futuro
// en 10 años»; «si no hay nada, dice: debes crear un escenario»).
//
// Arriba, la pregunta que decide: ¿cuál deja más patrimonio en 10 años?
// (barras contra «Hoy», la línea punteada). Debajo, una tarjeta por
// escenario con su curva de 10 años, el patrimonio al final, el crecimiento
// real y si las rentas alcanzan. Ver completo abre el informe; Editar lleva
// al proceso de creación.
// planes = planesComparar de MiFuturo10: [{ nombre, esHoy?, id?, descripcion,
// recomendado, r: proyectarFuturo10(...) }]
// ═══════════════════════════════════════════════════════════════════════════

import { tamanoCifra } from "../../lib/infografia.js";
import { C, trama, tarjeta, titulo, subtitulo, cifra, CSS_INFOGRAFIA } from "./estilos.js";
import { resumenEscenario, anioCal, desglosePatrimonio, rendimientoSinAhorro, hayVenta, rotuloVenta, loQueVieneDelPlan, inflacionDe } from "../../lib/futuro10.js";
import { conAnioBaseF10, agruparPorAnioBase, textoAniosDeProyeccion } from "../../lib/anioEscenarios.js";
import { tx, esUS, plataCorta, num } from "../../lib/region.js";

import { fmtPlataEs } from "../../lib/formato.js";
// 3-nov-2026: en EE. UU. las cifras van con el formato del país ($2.5M); en
// Colombia se queda exactamente como estaba ($2,5 MM).
const fm = (n) => (esUS() ? plataCorta(n) : fmtPlataEs(n));
const pct = (n, d = 1) => (n == null ? "—" : esUS() ? num(n, d) + "%" : n.toLocaleString("es-CO", { minimumFractionDigits: d, maximumFractionDigits: d }) + " %");

// 23-nov-2026 (Finanzas): el patrimonio final va en pesos de hoy con la inflación
// del escenario, igual que la barra en vivo y el informe, y el «crece al año» ya no mete tu ahorro como si
// fuera rentabilidad: es lo que rinden tus activos, sin el ahorro. Debajo, de
// dónde sale el patrimonio final: hoy + ahorro + lo que rinden tus activos.
// 1-ene-2027: cada escenario corre en sus propios 10 años. `anio1` es el año 1 del plan (p.anioBase); sin él, el de la sección.
function medir(r, anio1 = null) {
  const f = (r && r.filas) || [];
  if (!f.length) return null;
  const anio = (t) => (anio1 ? anio1 + Math.round(Number(t) || 1) - 1 : anioCal(t));
  const fin = f[f.length - 1];
  const infl = inflacionDe(r);
  const dp = desglosePatrimonio(r, infl);
  const rend = rendimientoSinAhorro(r, infl);
  const cobertura = fin.gastos > 0 ? (fin.ingresos / fin.gastos) * 100 : null;
  const peor = f.slice(1).reduce((m, x) => Math.min(m, (x.ingresos - x.gastos) / 12), Infinity);
  return { serie: f.map((x) => (x.patrimonio || 0) / (x.deflactor || Math.pow(1 + infl / 100, x.anio || 0))), inflacionPct: infl, fin: dp.fin, anioFin: anio(fin.anio), real: rend ? rend.realPct : null, desglose: dp, conVenta: hayVenta(r), viene: loQueVieneDelPlan(r).map((x) => ({ ...x, texto: textoViene(x, anio) })), cobertura, peorMes: Number.isFinite(peor) ? peor : 0 };
}

// 23-nov-2026 (Soporte): aviso del cambio de cálculo junto a las tarjetas. Se
// quita solo después de AVISO_CALCULO_HASTA (o poniendo la fecha en null).
export const AVISO_CALCULO_HASTA = "2026-12-31";
// Fecha del día en Colombia (no UTC): el aviso se ve todo el 31-dic hora Colombia.
export const fechaBogota = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export const mostrarAvisoCalculo = (hoy = new Date(), hasta = AVISO_CALCULO_HASTA) => !!hasta && fechaBogota(hoy) <= hasta;
// 24-nov-2026 (indexación, Finanzas + Luis): texto exacto del aviso.
export const avisoCalculo = () => tx("Ajustamos el cálculo y tu cifra puede cambiar. Todo se muestra en pesos de hoy. Tus ingresos y gastos suben cada año (5% por defecto; puedes cambiarlo), y lo que anotas para años futuros (compras, aportes) sube con la inflación hasta ese año.", `We adjusted the math and your figure may change. Everything is shown in today's money. Your income and expenses rise every year (${esUS() ? 3 : 5}% by default; you can change it), and what you enter for future years (purchases, contributions) rises with inflation until that year.`);
// 23-nov-2026: el aviso sale también arriba de la barra del creador (Soporte),
// no solo en Escenarios creados. Un solo componente para los dos lugares.
export const AvisoCalculo = ({ testId = "f10-aviso-calculo", style }) => (mostrarAvisoCalculo()
  ? <div role="note" data-testid={testId} style={{ fontSize: 12.5, color: C.txt2, lineHeight: 1.45, padding: "8px 12px", border: `1px solid rgba(var(--fp-ink),0.14)`, borderRadius: 10, ...(style || {}) }}>{avisoCalculo()}</div>
  : null);

// Supuesto de las compras de «Lo que viene» (Finanzas). Sin valorización propia,
// la compra sube con la inflación del escenario: propiedad raíz con
// valorizacionSpread 0 (o otrosRealSpread 0), es decir 0 % real.
export const supuestoCompras = (compras = []) => {
  const quien = compras.length && compras.every((x) => x.vivienda) ? tx("la vivienda", "the home") : tx("lo que compras", "what you buy");
  const todasDefault = compras.every((x) => x.valorizacionDefault !== false);
  const algunaDefault = compras.some((x) => x.valorizacionDefault !== false);
  const val = todasDefault
    ? tx(`, y ${quien} se valoriza al ritmo de la inflación (0 % real)`, `, and ${quien} appreciates with inflation (0% real)`)
    : algunaDefault
      ? tx(", y se valoriza al ritmo de la inflación (0 % real), salvo donde pusiste cuánto sube su valor al año", ", and it appreciates with inflation (0% real), except where you set its yearly appreciation")
      : tx(", y se valoriza a la tasa que pusiste en «¿Cuánto sube su valor al año?»", ", and it appreciates at the rate you set");
  return tx(`Supuesto: las compras se pagan de contado, sin gastos de escritura, registro ni impuestos${val}.`, `Assumption: purchases are paid in cash, with no closing costs, recording fees or taxes${val}.`);
};

const textoViene = (x, anio = anioCal) => {
  const anios = x.anioFin && x.anioFin > x.anio ? `${anio(x.anio)}–${anio(x.anioFin)}` : `${anio(x.anio)}`;
  if (x.tipo === "ingreso") return { anios, monto: `+${fm(x.monto)} ${tx("al mes", "a month")}`, pos: true };
  if (x.tipo === "gasto") return { anios, monto: `−${fm(x.monto)} ${tx("al año", "a year")}`, pos: false };
  return { anios, monto: `−${fm(x.monto)}`, pos: false };
};

function Curva({ serie, min = 0, max, color, id }) {
  const W = 240, H = 64;
  if (!serie.length || !(max > min)) return null;
  const pts = serie.map((v, i) => [(i / Math.max(1, serie.length - 1)) * W, H - 4 - ((v - min) / (max - min)) * (H - 10)]);
  const linea = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ width: "100%", height: 64, display: "block" }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: color, stopOpacity: 0.35 }} />
          <stop offset="1" style={{ stopColor: color, stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      <path d={`${linea} L${W},${H} L0,${H} Z`} style={{ fill: `url(#${id})` }} />
      <path className="fpi-arco" d={linea} fill="none" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: color, "--fpi-largo": 400 }} />
      <circle cx={pts[pts.length - 1][0] - 3} cy={pts[pts.length - 1][1]} r="4" style={{ fill: color }} />
    </svg>
  );
}

// 22-nov-2026 (Santiago: "me va llenando de botones… el nombre se cambia en el
// título al editar; eliminar puede ser un ícono de caneca"). Borrar = caneca
// discreta junto al título; el nombre se cambia en el título del escenario.
const Caneca = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 6h18" /><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" />
  </svg>);
// Los escenarios de un mismo período: la barra de «¿cuál deja más patrimonio?» y sus tarjetas. `anio1` es el año 1 de todos ellos.
function Grupo({ planes, inflacionPct, onVer, onEditar, onBorrar, onCrear, demo = false, anio1 = null, anioHoy = null, conCrear = true }) {
  const hoy = (planes || []).find((p) => p.esHoy);
  const creados = (planes || []).filter((p) => p.id);
  const mHoy = hoy ? medir(hoy.r, anio1) : null;
  // Los textos que arma el motor (el resumen del escenario) también dicen años: se arman con los de este grupo.
  const conSusAnios = (fn) => (anio1 ? conAnioBaseF10(anio1, fn) : fn());
  const infTxt = (v) => String(Math.round(Number(v) * 10) / 10).replace(".", esUS() ? "." : ",");
  const infHdr = infTxt(inflacionPct != null ? inflacionPct : (mHoy ? mHoy.inflacionPct : (creados[0] ? inflacionDe(creados[0].r) : inflacionDe(null))));

  if (!creados.length) return null;

  // 22-nov-2026 (Santiago: "uno de los escenarios a comparar es el de hoy: si me
  // quedo como estoy, ¿qué pasa?"). «Quedarme como estoy» entra como un escenario
  // más: su barra, su tarjeta y su informe completo. No se edita ni se borra.
  const planHoy = hoy ? { ...hoy, nombre: tx("Si me quedo como estoy", "If I stay as I am"), descripcion: tx("Sin vender ni invertir en nada nuevo: tus activos, rentas, gastos y deudas siguen como hoy.", "No selling and no new investments: your assets, income, expenses and debt continue as they are today.") } : null;
  const medidos = [...(planHoy ? [planHoy] : []), ...creados].map((p) => ({ p, m: medir(p.r, anio1), resumen: p.descripcion || conSusAnios(() => resumenEscenario(p.r)) })).filter((x) => x.m);
  const ranking = [...medidos].sort((a, b) => b.m.fin - a.m.fin);
  const maxFin = Math.max(mHoy ? mHoy.fin : 0, ...medidos.map((x) => x.m.fin), 1);
  // Curvas de tendencia: escala al rango real de todos los escenarios (no desde
  // cero), para que se vea la forma; las barras de arriba sí arrancan en cero.
  const todos = medidos.flatMap((x) => x.m.serie).concat(mHoy ? mHoy.serie : []);
  const maxSerie = Math.max(...todos, 1);
  const minSerie = Math.min(...todos) * 0.96;
  const mejor = ranking[0];
  const anioFin = mejor.m.anioFin;
  const posHoy = mHoy ? (mHoy.fin / maxFin) * 100 : null;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, marginBottom: 16 }}>
      <style>{CSS_INFOGRAFIA}</style>

      <section aria-label={tx("Cuál escenario deja más patrimonio", "Which scenario leaves the most net worth")} style={{ ...tarjeta, display: "flex", flexDirection: "column", gap: 18 }}>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 12, alignItems: "flex-end" }}>
          <div>
            <h3 style={titulo}>{tx(`¿Cuál deja más patrimonio en ${anioFin}?`, `Which leaves the most net worth in ${anioFin}?`)}</h3>
            <div style={subtitulo}>
              {esUS() ? tx(`Patrimonio neto en dólares de hoy (inflación ${infHdr} % al año). `, `Net worth in today's dollars (${infHdr}% yearly inflation). `) : tx(`Patrimonio neto en pesos de hoy (inflación ${infHdr} % al año). `, `Net worth in today's pesos (${infHdr}% yearly inflation). `)}
              {mHoy ? tx(<>La línea punteada es quedarte como estás ({fm(mHoy.fin)}). </>, <>The dashed line is staying as you are ({fm(mHoy.fin)}). </>) : null}
              {mejor.p.esHoy ? tx("Por ahora, quedarte como estás deja más patrimonio que los escenarios que creaste.", "For now, staying as you are leaves more net worth than the scenarios you created.") : tx(<>«{mejor.p.nombre}» lleva la delantera{mHoy ? <> con <b style={{ color: C.txt, ...cifra }}>{mejor.m.fin >= mHoy.fin ? "+" : "−"}{fm(Math.abs(mejor.m.fin - mHoy.fin))}</b> frente a hoy</> : null}.</>,
                <>"{mejor.p.nombre}" is ahead{mHoy ? <> by <b style={{ color: C.txt, ...cifra }}>{mejor.m.fin >= mHoy.fin ? "+" : "−"}{fm(Math.abs(mejor.m.fin - mHoy.fin))}</b> vs. today</> : null}.</>)}
            </div>
          </div>
          {/* 10-dic-2026 (Santiago: "no es muy visible ni intuitivo cómo crear un escenario nuevo"). La acción principal, arriba a la derecha y en verde. */}
          {!demo && conCrear && <button type="button" onClick={onCrear} data-testid="f10-crear-nuevo" style={{ minHeight: 44, padding: "0 20px", borderRadius: 10, border: "none", background: "#00c805", color: "#000", fontSize: 14, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>{tx("+ Crear escenario nuevo", "+ Create new scenario")}</button>}
        </div>
        <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 12 }}>
          {ranking.map(({ p, m }, i) => {
            const ancho = (m.fin / maxFin) * 100;
            const dif = mHoy ? m.fin - mHoy.fin : null;
            return (
              <div key={`${p.id || "hoy"}-${i}`} className="fpi-rank">
                <div className="fpi-rank-nombre" style={{ fontSize: 13, color: C.txt, fontWeight: i === 0 ? 600 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }} title={p.nombre}>{p.nombre}</div>
                <div className="fpi-rank-barra" style={{ position: "relative", height: 22 }}>
                  <div className="fpi-barra-h" style={{ height: "100%", width: `${Math.max(1, ancho)}%`, borderRadius: 6, background: p.esHoy ? "rgba(var(--fp-ink),0.28)" : i === 0 ? C.azul : trama(C.azul, 40), animationDelay: `${i * 50}ms`, boxShadow: i === 0 && !p.esHoy ? "0 0 14px color-mix(in srgb, var(--fp-azul) 35%, transparent)" : "none" }} />
                  {posHoy != null && <div aria-hidden="true" style={{ position: "absolute", top: -4, bottom: -4, left: `${posHoy}%`, borderLeft: `2px dashed ${C.txt3}` }} />}
                </div>
                <div className="fpi-rank-valor" style={{ textAlign: "right", minWidth: 120 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: C.txt, ...cifra }}>{fm(m.fin)}</div>
                  {p.esHoy && <div style={{ fontSize: 11.5, color: C.txt2 }}>{tx("sin mover nada", "changing nothing")}</div>}
                  {dif != null && !p.esHoy && <div style={{ fontSize: 11.5, color: dif >= 0 ? C.pos : C.neg, ...cifra }}>{dif >= 0 ? "+" : "−"}{fm(Math.abs(dif))} {tx("vs hoy", "vs. today")}</div>}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <AvisoCalculo />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))", gap: 16 }}>
        {medidos.map(({ p, m, resumen }, i) => {
          const esMejor = p === mejor.p;
          const alcanza = m.peorMes >= 0;
          return (
            <article key={`${p.id || "hoy"}-${i}`} style={{ ...tarjeta, padding: 20, display: "flex", flexDirection: "column", gap: 12,
              // 23-nov-2026 (Santiago: "antes cada escenario tenía como un recuadrito, ya no tienen líneas"). Una clave de estilo en
              // undefined borra esa parte del borde (React la pone en ''): el borde va completo, siempre.
              border: `1px ${p.esHoy ? "dashed" : "solid"} ${esMejor && !p.esHoy ? "color-mix(in srgb, var(--fp-azul) 70%, transparent)" : "rgba(var(--fp-ink),0.32)"}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
                <h4 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: C.txt, lineHeight: 1.3 }}>{p.nombre}</h4>
                <span style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
                  {p.esHoy && <span style={{ fontSize: 11, fontWeight: 600, color: C.txt2, border: `1px solid rgba(var(--fp-ink),0.2)`, borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>{tx("Punto de partida", "Baseline")}</span>}
                  {p.recomendado && <span style={{ fontSize: 11, fontWeight: 600, color: C.pos, border: `1px solid ${C.pos}`, borderRadius: 999, padding: "2px 8px", whiteSpace: "nowrap" }}>{tx("Recomendado", "Recommended")}</span>}
                  {onBorrar && !p.esHoy && <button type="button" className="fpi-caneca" title={tx("Borrar escenario", "Delete scenario")} aria-label={tx(`Borrar «${p.nombre}»`, `Delete "${p.nombre}"`)} onClick={async () => { if (await confirmar(tx(`¿Borrar «${p.nombre}»? No se puede deshacer.`, `Delete "${p.nombre}"? This can't be undone.`), { peligro: true, si: tx("Borrar", "Delete") })) onBorrar(p.id); }}><Caneca /></button>}
                </span>
              </div>
              {/* 24-nov-2026 (Santiago: tres escenarios con la misma cifra). Si uno da exactamente lo mismo que otro, se dice: suele ser una copia. */}
              {(() => { const gemelo = !p.esHoy && medidos.slice(0, i).find((x) => !x.p.esHoy && Math.round(x.m.fin) === Math.round(m.fin)); return gemelo ? <div role="note" style={{ fontSize: 12, color: C.txt, lineHeight: 1.45, border: `1px solid rgba(var(--fp-ink),0.2)`, borderRadius: 8, padding: "6px 8px" }}>{tx(`Da exactamente lo mismo que «${gemelo.p.nombre}». Si es una copia, edítalo o bórralo.`, `It gives exactly the same as "${gemelo.p.nombre}". If it's a copy, edit or delete it.`)}</div> : null; })()}
              <div title={p.descripcion || ""} style={{ fontSize: 12.5, color: C.txt2, lineHeight: 1.45, minHeight: 54, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{resumen}</div>
              <Curva serie={m.serie} min={minSerie} max={maxSerie} color={esMejor ? "var(--fp-azul)" : "color-mix(in srgb, var(--fp-azul) 60%, var(--fp-txt3))"} id={"fpi-esc-" + (anio1 || "a") + "-" + i} />
              <div>
                <div style={{ fontSize: 12, color: C.txt2 }}>{tx(`Patrimonio neto en ${m.anioFin}`, `Net worth in ${m.anioFin}`)}</div>
                <div style={{ containerType: "inline-size" }}><div style={{ fontSize: tamanoCifra(fm(m.fin), 22), whiteSpace: "nowrap", fontWeight: 600, color: C.txt, ...cifra }}>{fm(m.fin)}</div></div>
                <div style={{ fontSize: 11.5, color: C.txt2 }}>{esUS() ? tx(`en dólares de hoy (inflación ${infTxt(m.inflacionPct)} % al año)`, `in today's dollars (${infTxt(m.inflacionPct)}% yearly inflation)`) : tx(`en pesos de hoy (inflación ${infTxt(m.inflacionPct)} % al año)`, `in today's pesos (${infTxt(m.inflacionPct)}% yearly inflation)`)}{m.conVenta ? <> · <b data-testid="f10-card-venta" style={{ color: C.txt }}>{rotuloVenta()}</b></> : null}</div>
                {m.desglose && <div data-testid="f10-card-desglose" style={{ fontSize: 11.5, color: C.txt2, marginTop: 4, lineHeight: 1.45 }}>{tx(<>Hoy {fm(m.desglose.hoy)} · tu ahorro {m.desglose.ahorro >= 0 ? "+" : "−"}{fm(Math.abs(m.desglose.ahorro))} · lo que rinden tus activos {m.desglose.rendimientoReal >= 0 ? "+" : "−"}{fm(Math.abs(m.desglose.rendimientoReal))}{Math.abs(m.desglose.propiedadesReal || 0) > 0.5 || m.desglose.hayPropiedades ? <> (de eso, tus propiedades por encima de la inflación: {(m.desglose.propiedadesReal || 0) >= 0 ? "+" : "−"}{fm(Math.abs(m.desglose.propiedadesReal || 0))})</> : null}</>, <>Today {fm(m.desglose.hoy)} · your savings {m.desglose.ahorro >= 0 ? "+" : "−"}{fm(Math.abs(m.desglose.ahorro))} · what your assets earn {m.desglose.rendimientoReal >= 0 ? "+" : "−"}{fm(Math.abs(m.desglose.rendimientoReal))}</>)}</div>}
              </div>
              {m.viene.length > 0 && <div data-testid="f10-card-viene" style={{ paddingTop: 10, borderTop: `1px solid ${C.linea}` }}>
                <div style={{ fontSize: 11.5, color: C.txt2, marginBottom: 4 }}>{tx("Lo que viene (ya restado o sumado en su año)", "What's coming (already counted in its year)")}</div>
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                  {m.viene.map((x, k) => { const t = x.texto; return (
                    <li key={k} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12.5, color: C.txt }}>
                      <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.nombre} · {t.anios}</span>
                      <span style={{ whiteSpace: "nowrap", color: t.pos ? C.pos : C.txt, ...cifra }}>{t.monto}</span>
                    </li>); })}
                </ul>
                {m.viene.some((x) => x.tipo === "compra") && <div data-testid="f10-card-supuesto-compra" style={{ fontSize: 11.5, color: C.txt2, marginTop: 4, lineHeight: 1.4 }}>{supuestoCompras(m.viene.filter((x) => x.tipo === "compra"))}</div>}
              </div>}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, paddingTop: 10, borderTop: `1px solid ${C.linea}` }}>
                <div><div style={{ fontSize: 11.5, color: C.txt2 }}>{tx("Rinden tus activos al año (real, sin tu ahorro)", "Your assets earn per year (real, excluding savings)")}</div><div style={{ fontSize: 15, fontWeight: 600, color: m.real != null && m.real < 0 ? C.neg : C.txt, ...cifra }}>{pct(m.real)}</div></div>
                <div><div style={{ fontSize: 11.5, color: C.txt2 }}>{alcanza ? tx("Te alcanza", "It's enough") : tx("Hay años justos", "Some years are tight")}</div><div style={{ fontSize: 15, fontWeight: 600, color: alcanza ? C.pos : C.neg }}>{alcanza ? tx("Todos los años", "Every year") : tx("Revisa el flujo", "Check cash flow")}</div></div>
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
                <button type="button" onClick={() => onVer && onVer(p)} style={{ flex: 1, minHeight: 44, borderRadius: 10, border: "none", background: C.txt, color: "var(--fp-card)", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>{tx("Ver completo", "View full report")}</button>
                {onEditar && !p.esHoy && <button type="button" onClick={() => onEditar(p.id)} style={{ minHeight: 44, padding: "0 16px", borderRadius: 10, border: `1px solid rgba(var(--fp-ink),0.14)`, background: "transparent", color: C.txt, fontSize: 13, cursor: "pointer" }}>{tx("Editar", "Edit")}</button>}
              </div>
            </article>
          );
        })}
        {!demo && onCrear && conCrear && <button type="button" onClick={onCrear} data-testid="f10-crear-tarjeta" style={{ minHeight: 220, borderRadius: 14, border: "2px dashed rgba(0,200,5,0.55)", background: "rgba(0,200,5,0.05)", color: C.txt, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8, padding: 20, textAlign: "center" }}>
          <span aria-hidden="true" style={{ fontSize: 34, lineHeight: 1, color: "#00c805", fontWeight: 300 }}>+</span>
          <span style={{ fontSize: 15, fontWeight: 700 }}>{tx("Crear escenario nuevo", "Create new scenario")}</span>
          <span style={{ fontSize: 12.5, color: C.txt2, maxWidth: 240, lineHeight: 1.45 }}>{anioHoy ? tx(`Parte de lo que tienes hoy y va de ${anioHoy} a ${anioHoy + 9}. Decide qué vendes, en qué inviertes o qué deuda pagas.`, `Starts from what you have today and runs from ${anioHoy} to ${anioHoy + 9}. Decide what to sell, invest in or pay off.`) : tx("Parte de lo que tienes hoy. Decide qué vendes, en qué inviertes o qué deuda pagas, y compáralo con los demás.", "Starts from what you have today. Decide what to sell, invest in or pay off, and compare it with the rest.")}</span>
        </button>}
      </div>
    </div>
  );
}

// 1-ene-2027 (Santiago: «yo puedo hacer proyecciones desde el 2026 por 10 años o desde el 2027 por 10 años, por tanto cada una
// corre en 10 años distintos»). Los escenarios se juntan por período: solo se comparan entre sí los que corren en los mismos 10
// años, y cada grupo dice de qué año a qué año va. Con un solo período la pantalla queda igual que antes.
// planes: [{ id, nombre, descripcion, recomendado, anioBase, r: proyectarFuturo10(...) }]; anioBase es el año 1 de cada uno.
export default function EscenariosCreados({ planes, inflacionPct, onVer, onEditar, onBorrar, onCrear, demo = false, anioHoy = null }) {
  const creados = (planes || []).filter((p) => p.id);
  if (!creados.length) {
    return (
      <section aria-label={tx("Escenarios creados", "Saved scenarios")} style={{ ...tarjeta, textAlign: "center", padding: "40px 24px", display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
        <h3 style={titulo}>{tx("Todavía no tienes escenarios creados", "You don't have any scenarios yet")}</h3>
        <div style={{ ...subtitulo, maxWidth: 520 }}>
          {tx("Un escenario es una forma de mover tu plata: vender algo, invertir en otra cosa, pagar una deuda. Arma el primero en cuatro pasos y aquí lo vas a ver junto a «seguir como vas».", "A scenario is a way to move your money: sell something, invest in something else, pay off a debt. Build your first one in four steps and you'll see it here next to \"staying the course.\"")}
        </div>
        {!demo && <button type="button" onClick={onCrear} style={{ marginTop: 8, minHeight: 44, padding: "0 22px", borderRadius: 10, border: "none", background: C.txt, color: "var(--fp-card)", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>{tx("Crear mi primer escenario", "Create my first scenario")}</button>}
      </section>
    );
  }

  const comun = { inflacionPct, onVer, onEditar, onBorrar, onCrear, demo, anioHoy };
  const grupos = agruparPorAnioBase(creados, null);
  if (grupos.length <= 1) return <Grupo planes={planes} anio1={grupos[0] ? grupos[0][0] : null} {...comun} />;
  const hoyAnio = anioHoy || new Date().getFullYear();
  return (
    <div data-testid="f10-periodos" style={{ display: "flex", flexDirection: "column", gap: 32 }}>
      {grupos.map(([a1, ps], i) => {
        const nota = a1 ? textoAniosDeProyeccion(a1, hoyAnio, 10, { uno: ps.length === 1 }) : null;
        return (
          <section key={a1 ?? "sin"} data-testid={`f10-periodo-${a1}`} aria-label={tx(`Proyección ${a1}–${a1 + 9}`, `Projection ${a1}–${a1 + 9}`)}>
            <h3 style={{ margin: "0 0 4px", fontSize: 20, fontWeight: 600, color: C.txt, fontVariantNumeric: "tabular-nums" }}>{tx(`Proyección ${a1}–${a1 + 9}`, `Projection ${a1}–${a1 + 9}`)}</h3>
            <div role="note" data-testid={`f10-periodo-nota-${a1}`} style={{ fontSize: 13, lineHeight: 1.5, color: C.txt2, margin: "0 0 12px" }}>
              {nota ? tx(nota.es, nota.en) : tx(ps.length === 1 ? `Este escenario empieza en ${a1} y va hasta ${a1 + 9}.` : `Estos escenarios empiezan en ${a1} y van hasta ${a1 + 9}.`, ps.length === 1 ? `This scenario starts in ${a1} and runs through ${a1 + 9}.` : `These scenarios start in ${a1} and run through ${a1 + 9}.`)}
            </div>
            <Grupo planes={ps} anio1={a1} conCrear={i === 0} {...comun} />
          </section>
        );
      })}
    </div>
  );
}
