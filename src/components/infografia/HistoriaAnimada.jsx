// ═══════════════════════════════════════════════════════════════════════════
// FINPATHIA · La historia de tus 10 años (gráfica «Mes a mes» que cobra vida)
//
// 13-dic-2026 (Santiago: «ir mostrando las líneas de ingresos y gastos como se
// van moviendo y qué va pasando en cada año, darle vida a esta gráfica»; la
// primera maqueta «no alcanza uno ni a leer y no se ve un hilo conductor»).
// Un año a la vez: la línea azul (entra) y la roja (sale) se dibujan hasta ese
// año y se detienen; una tarjeta cuenta qué pasó y qué efecto tuvo, y «El hilo
// de tu historia» suma una línea por año. Avanza con «Siguiente» o solo
// («Reproducir solo»). Sale de las mismas cifras de la gráfica: no usa IA.
// ═══════════════════════════════════════════════════════════════════════════
import { useEffect, useMemo, useRef, useState } from "react";
import { INF, fmM } from "../../lib/informeTheme.js";
import { tx } from "../../lib/region.js";
import { duracionVideo } from "../../lib/videoHistoria.js";
import { ETIQUETA_HITO, textoCambio } from "../../lib/hitosVida.js";

const AZUL = "#4D8FD6", ROJA = "#E07A5F", ORO = "#C9A962", W = 1000, H = 450, X0 = 128, X1 = 985, Y0 = 398, Y1 = 84;
const LECTURA_MS = 9000, DIBUJO_MS = 1400;

const ease = (k) => 1 - Math.pow(1 - Math.max(0, Math.min(1, k)), 3);
const quitaAnio = (s) => String(s || "").replace(/^(En|In) \d{4},? /, "").replace(/^./, (c) => c.toUpperCase());

/** Lo que pasa en el año t: eventos del plan + ventas, obras y pagos únicos de las alertas. */
export function hechosDelAnio(t, ev = [], alertas = []) {
  const deEv = ev.filter((e) => (e.anio <= 0 ? 1 : e.anio) === t).map((e) => ({ corto: e.corto, texto: e.texto }));
  const deAl = alertas.filter((a) => a.anio === t && ["activo_termina", "valorizacion_obra"].includes(a.tipo)).map((a) => {
    const nom = (/[«"]([^»"]+)[»"]/.exec(a.texto) || [])[1] || "";
    return { corto: a.tipo === "activo_termina" && nom ? `${tx("Vendes", "You sell")} ${nom}` : nom || quitaAnio(a.texto), texto: quitaAnio(a.texto) };
  });
  const vistos = new Set();
  return [...deAl, ...deEv].filter((x) => { const k = x.texto; if (vistos.has(k)) return false; vistos.add(k); return true; });
}

/** Una frase con lo que cambió en las líneas frente al año anterior. */
export function efectoDelAnio(m, prev) {
  const cmp = (a, b) => (!b ? null : Math.abs(a - b) < Math.max(1, b * 0.01) ? "igual" : a > b ? "sube" : "baja");
  const ce = cmp(m.entra, prev && prev.entra), cs = cmp(m.sale, prev && prev.sale);
  const verbo = (c, sujeto, v) => (c === "sube" ? tx(`${sujeto} sube a ${fmM(v)}`, `${sujeto} rises to ${fmM(v)}`) : c === "baja" ? tx(`${sujeto} baja a ${fmM(v)}`, `${sujeto} falls to ${fmM(v)}`) : tx(`${sujeto} se mantiene en ${fmM(v)}`, `${sujeto} holds at ${fmM(v)}`));
  const so = m.entra - m.sale;
  const cola = so >= 0 ? tx(`te sobran ${fmM(so)} al mes.`, `${fmM(so)} left over each month.`) : tx(`te faltan ${fmM(-so)} al mes.`, `${fmM(-so)} short each month.`);
  if (!prev) return tx(`Te entran ${fmM(m.entra)} y salen ${fmM(m.sale)}: ${cola}`, `${fmM(m.entra)} in and ${fmM(m.sale)} out: ${cola}`);
  return `${verbo(ce, tx("Lo que entra", "Income"), m.entra)} y ${verbo(cs, tx("lo que sale", "spending"), m.sale).replace(/^./, (c) => c.toLowerCase())}: ${cola}`;
}

export default function HistoriaAnimada({ nombre = "", mes = [], netos = [], ev = [], alertas = [], hitos = [], cambios = [], onCerrar, completa = false }) {
  const N = mes.length;
  // completa: abre con los 10 años ya dibujados; la barra y «Reproducir» la recorren.
  const [idx, setIdx] = useState(() => (completa ? Math.max(0, mes.length - 1) : 0));
  const [c, setC] = useState(() => (completa ? mes.length : 0));
  const [auto, setAuto] = useState(false);
  const [video, setVideo] = useState(null); // null | { pct } | { error }
  const meta = useRef(completa ? mes.length : 1), raf = useRef(0), last = useRef(0), cRef = useRef(completa ? mes.length : 0);
  useEffect(() => { meta.current = idx + 1;
    // Si la pestaña está oculta o la persona pidió menos movimiento, la línea llega de una vez.
    const quieto = typeof document !== "undefined" && (document.hidden || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches));
    if (quieto) { cRef.current = idx + 1; setC(idx + 1); } }, [idx]);
  useEffect(() => {
    const tick = (t) => { const dt = Math.min(64, t - (last.current || t)); last.current = t;
      const m = meta.current, cur = cRef.current;
      if (Math.abs(cur - m) > 0.001) { const vel = Math.max(1, Math.abs(m - cur)); const nc = cur < m ? Math.min(m, cur + vel * dt / DIBUJO_MS) : Math.max(m, cur - 2 * vel * dt / DIBUJO_MS); cRef.current = nc; setC(nc); }
      raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, []);
  useEffect(() => { if (!auto || idx >= N - 1) { if (idx >= N - 1) setAuto(false); return undefined; } const id = setTimeout(() => setIdx((i) => Math.min(N - 1, i + 1)), LECTURA_MS); return () => clearTimeout(id); }, [auto, idx, N]);

  const [maxV, paso] = useMemo(() => { const m = Math.max(1, ...mes.map((x) => Math.max(x.entra, x.sale))) * 1.05, e = Math.pow(10, Math.floor(Math.log10(m)));
    const st = [0.1, 0.2, 0.25, 0.5, 1, 2].map((k) => k * e).find((x) => Math.ceil(m / x) <= 5) || 2 * e; return [Math.ceil(m / st) * st, st]; }, [mes]);
  const xs = (i) => X0 + (X1 - X0) * i / Math.max(1, N), ys = (v) => Y0 - (Y0 - Y1) * v / maxV;
  const escalon = (k) => mes.reduce((d, m, i) => `${d} V${ys(m[k]).toFixed(1)} H${xs(i + 1).toFixed(1)}`, `M${xs(0)},${N ? ys(mes[0][k]).toFixed(1) : Y0}`);
  const area = useMemo(() => { if (!N) return ""; let d = escalon("entra"); for (let i = N - 1; i >= 0; i--) d += ` V${ys(mes[i].sale).toFixed(1)} H${xs(i).toFixed(1)}`; return d + " Z"; }, [mes, maxV]); // eslint-disable-line react-hooks/exhaustive-deps
  const hechos = useMemo(() => mes.map((_, i) => hechosDelAnio(i + 1, ev, alertas)), [mes, ev, alertas]);
  // Igual que la gráfica de abajo: lo de hoy (año 1) no lleva número; los cambios se numeran desde el año 2.
  const numeros = useMemo(() => { let n = 0; return hechos.map((h, i) => (i > 0 && h.length ? ++n : 0)); }, [hechos]);
  if (!N) return null;

  const m = mes[idx], prev = idx > 0 ? mes[idx - 1] : null;
  const kNum = ease((c - idx) / 1); // las cifras llegan con la línea
  const de = prev || m, mezcla = (a, b) => a + (b - a) * (idx === 0 ? 1 : kNum);
  const cx = X0 + (X1 - X0) * c / N, ci = Math.max(0, Math.min(N - 1, Math.ceil(c) - 1));
  const hitoDe = (i) => (hitos[i] || []);
  const tituloDe = (i) => (hitoDe(i).length ? hitoDe(i)[0].titulo : i === 0 && !hechos[0].length ? tx("Hoy: el punto de partida", "Today: the starting point") : hechos[i].length ? hechos[i].slice(0, 2).map((x) => (String(x.corto || "").trim().includes(" ") ? x.corto : x.texto)).join(" · ") : tx("El plan sigue su curso", "The plan stays on course"));
  // Sin hitos, el título ya cuenta lo primero que pasa: no se repite abajo como viñeta.
  const h = hitoDe(idx).length ? hechos[idx] : hechos[idx].filter((x) => !(x.texto && tituloDe(idx).includes(x.texto)) && !(x.corto && x.corto.includes(" ") && tituloDe(idx).includes(x.corto)));
  // 13-dic-2026 (Santiago: «sería bueno uno poder bajar el video»): el MP4 se arma aquí mismo, con estas cifras.
  const bajarVideo = async () => {
    if (video && video.pct != null) return;
    setVideo({ pct: 0 });
    try {
      const { generarVideoHistoria } = await import("../../lib/videoHistoria.js");
      const datos = { titulo: nombre || tx("Mi escenario", "My scenario"), años: mes.map((x, i) => ({ anio: x.anio, entra: x.entra, sale: x.sale, neto: netos[i] ?? 0, num: numeros[i], hitos: hitoDe(i).slice(0, 3), titulo: tituloDe(i), efecto: efectoDelAnio(x, i > 0 ? mes[i - 1] : null), cambios: cambios[i] || null })) };
      const { blob, ext } = await generarVideoHistoria(datos, { onProgreso: (k) => setVideo({ pct: Math.round(k * 100) }) });
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = `${tx("Historia 10 anos", "10-year story")} - ${String(nombre || "FINPATHIA").replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "FINPATHIA"}.${ext}`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
      setVideo(null);
    } catch (e) { setVideo({ error: true }); }
  };
  const corto = (i) => (hechos[i].length ? hechos[i].slice(0, 2).map((x) => (String(x.corto || "").trim().includes(" ") ? x.corto : x.texto)).join(" · ") : i === 0 ? tx("Punto de partida", "Starting point") : tx("Sin cambios grandes", "No big changes"));
  const fin = idx >= N - 1;
  const ir = (i) => setIdx(Math.max(0, Math.min(N - 1, i)));
  // 13-dic-2026 (Santiago: «funcionaría muy bien con un slider que uno mueva la línea de tiempo; se anima a medida que muevo el
  // slider»). La barra de tiempo va año por año.
  // («más como un slider por año»): cada paso de la barra es un año, y la línea se dibuja hasta el año elegido.
  const cifra = (lab, v, col, fondo) => <div style={{ background: fondo || "var(--fp-raised)", borderRadius: 12, padding: "10px 14px", minWidth: 0 }}><div style={{ fontSize: 12, color: INF.tx2 }}>{lab}</div><div style={{ fontSize: 19, fontWeight: 800, color: col, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{v}</div></div>;
  const boton = (txt, on, principal, label) => <button type="button" onClick={on} aria-label={label} style={{ minHeight: 44, padding: "0 18px", borderRadius: 999, border: principal ? "none" : "1px solid var(--fp-line)", background: principal ? "var(--fp-pos)" : "transparent", color: principal ? "#04140A" : INF.tx, fontWeight: principal ? 700 : 600, fontSize: 14, cursor: "pointer" }}>{txt}</button>;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: 8 }}>
        {cifra(tx("Año", "Year"), m.anio, "var(--fp-pos)")}
        {cifra(tx("Te entra al mes", "In per month"), fmM(mezcla(de.entra, m.entra)), AZUL)}
        {cifra(tx("Te sale al mes", "Out per month"), fmM(mezcla(de.sale, m.sale)), ROJA)}
        {cifra(tx("Te sobra al mes", "Left per month"), fmM(mezcla(de.entra - de.sale, m.entra - m.sale)), m.entra >= m.sale ? "var(--fp-pos)" : "var(--fp-neg)")}
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "stretch" }}>
        <div style={{ flex: "1 1 100%", minWidth: 0 }}>
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label={tx(`Lo que entra y lo que sale al mes, hasta ${m.anio}`, `Monthly income and spending, up to ${m.anio}`)}>
            <defs><clipPath id="hist-corte"><rect x="0" y="0" height={H} width={Math.max(X0, cx - 2)} /></clipPath></defs>
            {Array.from({ length: Math.round(maxV / paso) + 1 }, (_, k) => k * paso).map((v) => <g key={v}><line x1={X0} x2={X1} y1={ys(v)} y2={ys(v)} stroke="#8A8F98" strokeOpacity="0.18" /><text x={X0 - 10} y={ys(v) + 4} textAnchor="end" fontSize="12" style={{ fill: INF.tx2 }}>{fmM(v)}</text></g>)}
            {mes.map((x, i) => <text key={x.anio} x={xs(i)} y={Y0 + 26} textAnchor="middle" fontSize={i === idx ? 14 : 12} fontWeight={i === idx ? 800 : 500} style={{ fill: i === idx ? "var(--fp-pos)" : i <= idx ? INF.tx : INF.tx2 }}>{x.anio}</text>)}
            <rect x={xs(idx)} y={Y1 - 20} width={xs(idx + 1) - xs(idx)} height={Y0 - Y1 + 20} fill="#8A8F98" fillOpacity="0.07" />
            <g clipPath="url(#hist-corte)">
              <path d={area} fill="#6CC58F" fillOpacity="0.16" />
              <path d={escalon("sale")} fill="none" stroke={ROJA} strokeWidth="3" strokeDasharray="8 6" />
              <path d={escalon("entra")} fill="none" stroke={AZUL} strokeWidth="3.5" />
            </g>
            {mes.map((x, i) => { const hx = hitoDe(i)[0]; if (!numeros[i] && !hx) return null; const col = hx ? hx.color : ORO, on = i === idx;
              return <g key={"h" + i} style={{ opacity: c > i ? 1 : 0, transition: "opacity .5s" }}>
                <line x1={xs(i)} x2={xs(i)} y1={Y1 - 18} y2={Y0} stroke={col} strokeWidth={hx ? 2 : 1.2} strokeDasharray={hx ? "6 4" : "3 5"} />
                {hx ? <>
                  <circle cx={xs(i)} cy={Y1 - 38} r={on ? 19 : 16} fill={on ? col : "#1A1F27"} stroke={col} strokeWidth="2.5" />
                  <g transform={`translate(${xs(i) - (on ? 11 : 9.5)},${Y1 - 38 - (on ? 11 : 9.5)}) scale(${on ? 22 / 24 : 19 / 24})`}><path d={hx.icono} fill="none" stroke={on ? "#1A1F27" : col} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></g>
                  <text x={xs(i)} y={Y1 - 64} textAnchor="middle" fontSize="12" fontWeight="800" fill={col}>{ETIQUETA_HITO[hx.tipo] ? ETIQUETA_HITO[hx.tipo]() : ""}</text>
                </> : <>
                  <circle cx={xs(i)} cy={Y1 - 38} r="12" fill={on ? ORO : "#1A1F27"} stroke={ORO} strokeWidth="2" />
                  <text x={xs(i)} y={Y1 - 34} textAnchor="middle" fontSize="12" fontWeight="800" fill={on ? "#1A1F27" : ORO}>{numeros[i]}</text>
                </>}
              </g>; })}
            <circle cx={Math.min(X1, Math.max(X0, cx))} cy={ys(mes[ci].entra)} r="6" fill={AZUL} />
            <circle cx={Math.min(X1, Math.max(X0, cx))} cy={ys(mes[ci].sale)} r="6" fill={ROJA} />
          </svg>
          <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap", marginTop: 14, padding: "16px 20px", borderRadius: 16, background: "var(--fp-raised)" }}>
            {/* 13-dic-2026 (Santiago: «teniendo el slider, año anterior y año siguiente sobrarían»; «se ve súper apretado»). Una sola barra:
                reproducir, la línea de tiempo con sus años y, a la derecha, el año y la descarga. */}
            <button type="button" onClick={() => { if (auto) { setAuto(false); return; } if (fin) { cRef.current = 0; setC(0); ir(0); } setAuto(true); }}
              aria-label={auto ? tx("Pausar", "Pause") : fin ? tx("Volver a reproducir", "Play again") : tx("Reproducir solo", "Play on its own")}
              title={auto ? tx("Pausar", "Pause") : fin ? tx("Volver a reproducir", "Play again") : tx("Reproducir solo", "Play on its own")}
              style={{ flex: "none", minHeight: 48, padding: "0 20px", borderRadius: 999, border: "none", background: "var(--fp-pos)", color: "#04140A", fontSize: 15, fontWeight: 800, cursor: "pointer", whiteSpace: "nowrap" }}>{auto ? tx("❚❚ Pausar", "❚❚ Pause") : fin ? tx("↺ Reproducir", "↺ Play") : tx("▶ Reproducir", "▶ Play")}</button>
            <div style={{ flex: "1 1 320px", minWidth: 0 }}>
              <input type="range" min={1} max={N} step={1} value={idx + 1} aria-label={tx("Línea de tiempo: elige el año", "Timeline: pick the year")}
                aria-valuetext={String(m.anio)} onChange={(e) => { setAuto(false); ir(Number(e.target.value) - 1); }}
                className="fp-range" style={{ "--fp-r-c": "var(--fp-pos)", "--fp-r-p": `${N > 1 ? (idx / (N - 1)) * 100 : 100}%`, margin: "9px 0", display: "block" }} />
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 11.5, fontVariantNumeric: "tabular-nums" }}>
                {mes.map((x, i) => <button key={x.anio} type="button" onClick={() => { setAuto(false); ir(i); }} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: i === idx ? "var(--fp-pos)" : INF.tx2, fontWeight: i === idx ? 800 : 500, fontSize: "inherit" }}>{x.anio}</button>)}
              </div>
            </div>
            <div style={{ flex: "none", display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <span style={{ fontSize: 13, color: INF.tx2, whiteSpace: "nowrap" }}>{tx(`Año ${idx + 1} de ${N}`, `Year ${idx + 1} of ${N}`)}</span>
              {boton(video && video.pct != null ? tx(`Armando tu video… ${video.pct} %`, `Making your video… ${video.pct}%`) : tx("⬇ Descargar video", "⬇ Download video"), bajarVideo, false, tx(`Descargar la historia como video de ${Math.round(duracionVideo(mes.map((_, i) => ({ hitos: hitoDe(i) }))))} segundos`, `Download the story as a ${Math.round(duracionVideo(mes.map((_, i) => ({ hitos: hitoDe(i) }))))}-second video`))}
              {onCerrar ? <button type="button" onClick={onCerrar} style={{ minHeight: 44, padding: "0 18px", borderRadius: 999, border: "1px solid var(--fp-line)", background: "transparent", color: INF.tx, fontWeight: 600, fontSize: 14, cursor: "pointer" }}>{tx("✕ Volver a la gráfica", "✕ Back to the chart")}</button> : null}
            </div>
          </div>
          {video && video.error ? <div role="alert" style={{ fontSize: 13, color: "var(--fp-neg)", marginTop: 8 }}>{tx("Este navegador no pudo armar el video. Prueba en Chrome, Edge o Safari actualizado.", "This browser couldn't make the video. Try an updated Chrome, Edge or Safari.")}</div> : null}
        </div>
        <div style={{ flex: "1 1 100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
          <div key={idx} style={{ border: `1px solid ${ORO}`, borderRadius: 16, padding: 18, display: "flex", flexDirection: "column", gap: 10, animation: "fpHistEntra .6s ease both" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ flex: "none", width: 30, height: 30, borderRadius: "50%", background: ORO, color: "#1A1F27", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 13 }}>{numeros[idx] || "·"}</span>
              <span style={{ fontSize: 13, color: INF.txDorado, fontWeight: 600 }}>{m.anio} · {tx("Qué pasa este año", "What happens this year")}</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", gap: 10 }}>
            {hitoDe(idx).slice(0, 3).map((hh, k) => <div key={"hit" + k} style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: 14, borderRadius: 14, background: hh.color + "22", border: `1.5px solid ${hh.color}` }}>
              <span style={{ flex: "none", width: 42, height: 42, borderRadius: "50%", background: hh.color, display: "inline-flex", alignItems: "center", justifyContent: "center" }}><svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d={hh.icono} fill="none" stroke="#10141A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
              <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".08em", color: hh.color }}>{tx("HITO", "MILESTONE")}{hh.clase ? ` · ${hh.clase.toUpperCase()}` : ""}</span>
                <span style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.25, color: INF.tx }}>{hh.titulo}</span>
                {hh.detalle ? <span style={{ fontSize: 13, lineHeight: 1.45, color: INF.tx2 }}>{hh.detalle}</span> : null}
              </span>
            </div>)}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(320px,1fr))", gap: 18, alignItems: "start" }}>
              {hitoDe(idx).length > 3 || !hitoDe(idx).length || h.length ? <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 0 }}>
            {hitoDe(idx).length > 3 ? <div style={{ fontSize: 12, color: INF.tx2 }}>{tx(`y ${hitoDe(idx).length - 3} hitos más este año`, `and ${hitoDe(idx).length - 3} more milestones this year`)}</div> : null}
            {!hitoDe(idx).length ? <div style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.25, color: INF.tx }}>{tituloDe(idx)}</div> : h.length ? <div style={{ fontSize: 12, color: INF.tx2, marginTop: 2 }}>{tx("Además este año", "Also this year")}</div> : null}
            {h.slice(0, 4).map((x, k) => <div key={k} style={{ display: "flex", gap: 8, fontSize: 13.5, lineHeight: 1.5, color: INF.tx2 }}><span style={{ flex: "none", width: 6, height: 6, marginTop: 8, borderRadius: "50%", background: ORO }} /><span>{x.texto}</span></div>)}
            {h.length > 4 ? <div style={{ fontSize: 12, color: INF.tx2 }}>{tx(`y ${h.length - 4} más en la lista de abajo`, `and ${h.length - 4} more in the list below`)}</div> : null}
              </div> : null}
            {cambios[idx] && (cambios[idx].entra.length || cambios[idx].sale.length) ? <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: INF.tx2 }}>{tx(`Lo que de verdad cambia en ${m.anio}, al mes`, `What really changes in ${m.anio}, per month`)}</div>
              {[...cambios[idx].entra.map((x) => [x, true]), ...cambios[idx].sale.map((x) => [x, false])].map(([x, ent], k) => { const bueno = ent ? x.delta > 0 : x.delta < 0;
                return <div key={k} style={{ display: "grid", gridTemplateColumns: "64px 1fr auto", gap: 8, alignItems: "baseline", fontSize: 13, lineHeight: 1.4 }}>
                  <span style={{ fontSize: 11, fontWeight: 800, color: ent ? AZUL : ROJA }}>{ent ? tx("INGRESO", "INCOME") : tx("GASTO", "EXPENSE")}</span>
                  <span style={{ color: INF.tx, minWidth: 0 }}>{textoCambio(x, ent, false)}</span>
                  <b style={{ color: bueno ? "var(--fp-pos)" : "var(--fp-neg)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{x.delta > 0 ? "+" : "−"}{fmM(Math.abs(x.delta))}</b></div>; })}
            </div> : null}
            </div>
            <div style={{ paddingTop: 10, borderTop: "1px solid var(--fp-raised)", fontSize: 13.5, lineHeight: 1.5, color: INF.txOk }}>{efectoDelAnio(m, prev)}{netos[idx] != null ? ` ${tx(`Patrimonio neto al terminar el año: ${fmM(netos[idx])}.`, `Net worth at year end: ${fmM(netos[idx])}.`)}` : ""}</div>
          </div>
          <div style={{ marginTop: 4, display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(260px,1fr))", columnGap: 24, rowGap: 2, alignContent: "start" }}>
            <div style={{ gridColumn: "1 / -1", fontSize: 12, color: INF.tx2, marginBottom: 4 }}>{tx("El hilo de tu historia", "The thread of your story")}</div>
            {mes.slice(0, idx + 1).map((x, i) => <button key={x.anio} type="button" onClick={() => { setAuto(false); ir(i); }} style={{ display: "flex", gap: 10, alignItems: "flex-start", textAlign: "left", background: "none", border: "none", padding: "5px 0", cursor: "pointer", color: i === idx ? INF.tx : INF.tx2, fontSize: 13, lineHeight: 1.4 }}>
              <span style={{ flex: "none", width: 9, height: 9, marginTop: 4, borderRadius: "50%", background: hitoDe(i).length ? hitoDe(i)[0].color : i === idx ? ORO : "var(--fp-line)" }} /><span><b>{x.anio}</b> · {hitoDe(i).length ? <b style={{ color: hitoDe(i)[0].color }}>{hitoDe(i)[0].titulo}</b> : corto(i)}</span></button>)}
          </div>
        </div>
      </div>
      <style>{"@keyframes fpHistEntra{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}"}</style>
    </div>
  );
}
