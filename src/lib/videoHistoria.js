// ═══════════════════════════════════════════════════════════════════════════
// FINPATHIA · Video de «La historia de tus 10 años»
//
// 13-dic-2026 (Santiago: «sería bueno uno poder bajar el video»). Arma en el
// navegador un MP4 (1280×720, 30 fps) con las cifras del escenario: entrada,
// la gráfica Mes a mes dibujándose año por año con cámara que sigue el año,
// el hito de cada año abajo y un cierre. Sin servidor ni IA: WebCodecs +
// mp4-muxer; si el navegador no tiene WebCodecs, graba el lienzo en tiempo real.
// ═══════════════════════════════════════════════════════════════════════════
import { fmM } from "./informeTheme.js";
import { tx } from "./region.js";
import { textoCambio } from "./hitosVida.js";

const BW = 1920, BH = 1080, FPS = 30, INTRO = 4.5, YT = 6.5, OUTRO = 8;
const L = 300, R = 1820, T = 300, B = 800;
const C = { bg: "#0B0E12", verde: "#00C805", verde2: "#3DFF52", azul: "#4DA3FF", roja: "#FF6B5E", oro: "#F5C542", tx: "#F2F4F7", tx2: "#A3ACB9", grid: "#1F2630", panel: "#12161C", efecto: "#C9EBD1" };
const FONT = "Inter, 'Helvetica Neue', Arial, sans-serif";
const ease = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const eout = (x) => { x = Math.max(0, Math.min(1, x)); return 1 - Math.pow(1 - x, 3); };
const lerp = (a, b, k) => a + (b - a) * k;

const EXTRA_HITO = 3.5; // segundos de más en un año con un hito de vida
const durAnio = (a) => YT + (a && a.hitos && a.hitos.length ? EXTRA_HITO : 0);
/** Duración del video: acepta el número de años o la lista de años (con sus hitos). */
export function duracionVideo(años) { const xs = Array.isArray(años) ? años : Array.from({ length: Number(años) || 0 }, () => ({})); return INTRO + xs.reduce((s, a) => s + durAnio(a), 0) + OUTRO; }

/** Escala del eje Y: tope «bonito» y paso con 5 rayas o menos. */
function escala(años) {
  const m = Math.max(1, ...años.map((x) => Math.max(x.entra, x.sale))) * 1.05, e = Math.pow(10, Math.floor(Math.log10(m)));
  const st = [0.1, 0.2, 0.25, 0.5, 1, 2].map((k) => k * e).find((x) => Math.ceil(m / x) <= 5) || 2 * e;
  return { maxV: Math.ceil(m / st) * st, paso: st };
}

function texto(ctx, s, x, y, size, col, bold, align = "left", alpha = 1) {
  if (alpha <= 0.002) return 0;
  ctx.font = `${bold ? 700 : 400} ${size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
  ctx.globalAlpha = alpha; ctx.fillStyle = col; ctx.fillText(s, x, y); ctx.globalAlpha = 1;
  return ctx.measureText(s).width;
}
function envolver(ctx, s, size, maxw, bold) {
  ctx.font = `${bold ? 700 : 400} ${size}px ${FONT}`; const out = []; let linea = "";
  String(s || "").split(/\s+/).forEach((w) => { const t = (linea + " " + w).trim(); if (ctx.measureText(t).width > maxw && linea) { out.push(linea); linea = w; } else linea = t; });
  if (linea) out.push(linea); return out;
}
function cortarTitulo(ctx, s, size, maxw) {
  ctx.font = `700 ${size}px ${FONT}`; if (ctx.measureText(s).width <= maxw) return s;
  let t = s; while (t.length > 4 && ctx.measureText(t + "…").width > maxw) t = t.slice(0, -1); return t.trimEnd() + "…";
}
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

/**
 * Dibuja el cuadro del segundo t. datos = { titulo, años: [{ anio, entra, sale, neto, num, titulo, efecto }] }
 */
export function dibujarCuadro(ctx, t, datos) {
  const A = datos.años, N = A.length, { maxV, paso } = datos._escala || (datos._escala = escala(A));
  const ini = datos._ini || (datos._ini = A.reduce((acc, a, j) => { acc.push(j ? acc[j - 1] + durAnio(A[j - 1]) : INTRO); return acc; }, []));
  const endT = ini[N - 1] + durAnio(A[N - 1]);
  const bx = (i) => L + (R - L) * i / N, by = (v) => B - (B - T) * v / maxV;
  ctx.setTransform(ctx.canvas.width / BW, 0, 0, ctx.canvas.height / BH, 0, 0);
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, BW, BH);
  let c, i, lt;
  if (t < INTRO) { c = 0; i = 0; lt = 0; } else if (t < endT) { i = 0; while (i < N - 1 && t >= ini[i + 1]) i++; lt = t - ini[i]; c = i + ease(lt / 1.6); } else { c = N; i = N - 1; lt = YT + (t - endT); }

  // ── Entrada ──
  if (t < INTRO + 0.8) {
    const a = 1 - ease((t - (INTRO - 0.4)) / 1.2), k1 = eout(t / 0.9), k2 = eout((t - 0.6) / 0.9), k3 = eout((t - 1.3) / 0.9), k4 = eout((t - 2) / 0.8);
    texto(ctx, `FINPATHIA · ${String(datos.titulo || "").toUpperCase()}`, BW / 2, 380, 26, C.verde, true, "center", a * k1);
    texto(ctx, tx(`Tus próximos ${N} años`, `Your next ${N} years`), BW / 2, 500 + 30 * (1 - k2), 110, C.tx, true, "center", a * k2);
    texto(ctx, tx("Así se mueve tu plata, año por año", "How your money moves, year by year"), BW / 2, 580 + 20 * (1 - k3), 40, C.tx2, false, "center", a * k3);
    texto(ctx, tx(`Hoy tienes ${fmM(A[0].neto)}`, `Today you have ${fmM(A[0].neto)}`), BW / 2, 690, 44, C.verde, true, "center", a * k4);
    if (t < INTRO - 0.4) return;
  }
  const ca = ease((t - (INTRO - 0.4)) / 1.0), oa = 1 - 0.55 * ease((t - endT - 1.6) / 1.2), al = ca * oa;

  // ── Cámara ──
  const z = t < INTRO + 1.5 ? lerp(1, 1.35, ease((t - INTRO) / 1.5)) : t < endT ? 1.35 : lerp(1.35, 1, ease((t - endT) / 1.8));
  const win = (R - L) / z, ox = Math.min(Math.max(bx(c) - win * 0.62, L), R - win), cy = (T + B) / 2 + 40, oy = Math.min(Math.max(cy - (B - T) / z / 2, T), B - (B - T) / z);
  const X = (x) => L + (x - ox) * z, Y = (y) => T + (y - oy) * z;

  // ── Cifras de arriba ──
  const a0 = t >= endT ? A[N - 1] : A[Math.max(0, i - 1)], a1 = A[i], k = i === 0 || t >= endT ? 1 : eout((lt - 0.2) / 1.4);
  const m = (f) => lerp(a0[f], a1[f], k);
  texto(ctx, `FINPATHIA · ${String(datos.titulo || "").toUpperCase()}`, 120, 92, 22, C.verde, true, "left", al);
  [[tx("AÑO", "YEAR"), String(a1.anio), C.verde, 74, 120], [tx("TE ENTRA AL MES", "IN PER MONTH"), fmM(m("entra")), C.azul, 50, 430], [tx("TE SALE AL MES", "OUT PER MONTH"), fmM(m("sale")), C.roja, 50, 900],
    [tx("TE SOBRA AL MES", "LEFT PER MONTH"), (m("entra") - m("sale") >= 0 ? "+" : "") + fmM(m("entra") - m("sale")), C.verde2, 50, 1370]].forEach(([lab, val, col, sz, x0]) => {
    texto(ctx, lab, x0, 150, 20, C.tx2, true, "left", al); texto(ctx, val, x0, 168 + sz, sz, col, true, "left", al); });

  // ── Gráfica ──
  ctx.save(); ctx.beginPath(); ctx.rect(L - 10, T - 50, R - L + 60, B - T + 60); ctx.clip();
  for (let v = 0; v <= maxV + 1; v += paso) { const yy = Y(by(v)); if (yy >= T - 5 && yy <= B + 5) { ctx.globalAlpha = al; ctx.strokeStyle = C.grid; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(R + 40, yy); ctx.stroke(); } }
  if (t < endT) { ctx.globalAlpha = 0.035 * ca; ctx.fillStyle = "#FFFFFF"; ctx.fillRect(X(bx(i)), T - 50, X(bx(i + 1)) - X(bx(i)), B - T + 60); }
  const xc = bx(c);
  const pts = (f) => { const p = [[bx(0), by(A[0][f])]]; A.forEach((r, j) => { p.push([bx(j), by(r[f])], [bx(j + 1), by(r[f])]); }); return p; };
  const corta = (p) => { const out = [p[0]]; for (let q = 1; q < p.length; q++) { const pr = out[out.length - 1], pt = p[q];
    if (pt[0] < xc - 1e-6 || (pt[0] <= xc + 1e-6 && pt[0] !== pr[0])) out.push(pt); else { if (pr[0] < xc) out.push([xc, pr[1]]); break; } } return out; };
  const pe = corta(pts("entra")), ps = corta(pts("sale"));
  if (pe.length > 1) { ctx.globalAlpha = 0.13 * al; ctx.fillStyle = C.verde; ctx.beginPath(); pe.forEach((p, q) => (q ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); [...ps].reverse().forEach((p) => ctx.lineTo(X(p[0]), Y(p[1]))); ctx.closePath(); ctx.fill(); }
  const linea = (p, col, w, dash) => { if (p.length < 2) return; ctx.globalAlpha = al; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.setLineDash(dash || []); ctx.beginPath(); p.forEach((pt, q) => (q ? ctx.lineTo(X(pt[0]), Y(pt[1])) : ctx.moveTo(X(pt[0]), Y(pt[1])))); ctx.stroke(); ctx.setLineDash([]); };
  linea(ps, C.roja, 5, [14, 11]); linea(pe, C.azul, 6);
  A.forEach((r, j) => { const hx = r.hitos && r.hitos[0]; if (!r.num && !hx) return; const ap = ini[j] + 1.5; if (t < ap) return; const kk = eout((t - ap) / 0.5), xx = X(bx(j)); if (xx < L - 20 || xx > R + 40) return;
    const cur = j === i && t < endT;
    ctx.globalAlpha = 0.55 * al * kk; ctx.strokeStyle = C.oro; ctx.lineWidth = 2; ctx.setLineDash([5, 8]); ctx.beginPath(); ctx.moveTo(xx, T - 8); ctx.lineTo(xx, B); ctx.stroke(); ctx.setLineDash([]);
    const rad = 20 + (kk < 1 ? 8 * (1 - kk) : 0);
    if (cur) { const pu = (Math.sin((t - ap) * 3) + 1) / 2; ctx.globalAlpha = 0.25 * (1 - pu) * ca; ctx.fillStyle = C.oro; ctx.beginPath(); ctx.arc(xx, T - 30, rad + 10 + 8 * pu, 0, 2 * Math.PI); ctx.fill(); }
    const col = hx ? hx.color : C.oro, rr = hx ? rad + 6 : rad;
    ctx.globalAlpha = al * kk; ctx.fillStyle = cur ? col : "#12161C"; ctx.beginPath(); ctx.arc(xx, T - 30, rr, 0, 2 * Math.PI); ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke();
    if (hx && typeof Path2D !== "undefined") { ctx.save(); ctx.translate(xx - 15, T - 45); ctx.scale(30 / 24, 30 / 24); ctx.strokeStyle = cur ? "#12161C" : col; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(new Path2D(hx.icono)); ctx.restore(); }
    else texto(ctx, String(r.num), xx, T - 22, 22, cur ? "#12161C" : C.oro, true, "center", al * kk); });
  const ci = c > 0 ? Math.min(N - 1, Math.max(0, Math.ceil(c) - 1)) : 0;
  [[A[ci].entra, C.azul], [A[ci].sale, C.roja]].forEach(([v, col]) => { const xx = X(xc), yy = Y(by(v)); const g = ctx.createRadialGradient(xx, yy, 0, xx, yy, 34);
    g.addColorStop(0, col + "8C"); g.addColorStop(1, col + "00"); ctx.globalAlpha = al; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(xx, yy, 34, 0, 2 * Math.PI); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(xx, yy, 9, 0, 2 * Math.PI); ctx.fill(); });
  ctx.restore(); ctx.globalAlpha = 1;
  for (let v = 0; v <= maxV + 1; v += paso) { const yy = Y(by(v)); if (yy >= T - 5 && yy <= B + 5) texto(ctx, fmM(v), L - 22, yy + 7, 20, C.tx2, false, "right", al); }
  A.forEach((r, j) => { const xx = X(bx(j)); if (xx >= L - 30 && xx <= R + 30) texto(ctx, String(r.anio), xx, B + 44, j === i ? 26 : 22, j === i ? C.verde : C.tx2, j === i, "center", al); });

  // ── Franja de abajo: el hito del año ──
  if (t >= INTRO && t < endT + 0.6) {
    const panel = (j, kk, dy) => { if (kk <= 0.01) return; const r = A[j], x0 = 120, y0 = 885 + dy, w = 1680;
      // Lo que de verdad cambia: una línea para lo que entra y otra para lo que sale (si no hay cambios, la frase del efecto).
      const cm = r.cambios, parte = (xs, ent) => xs.slice(0, 2).map((x) => textoCambio(x, ent)).join("  ·  ");
      const lineas = cm && (cm.entra.length || cm.sale.length)
        ? [...(cm.entra.length ? [`${tx("Entra", "In")} → ${parte(cm.entra, true)}`] : []), ...(cm.sale.length ? [`${tx("Sale", "Out")} → ${parte(cm.sale, false)}`] : [])].map((ln) => cortarTitulo(ctx, ln, 28, w - 150))
        : envolver(ctx, r.efecto, 30, w - 150, false).slice(0, 2);
      const h = 70 + 42 * lineas.length + 20;
      ctx.globalAlpha = 0.96 * kk; ctx.fillStyle = C.panel; rrect(ctx, x0, y0, w, h, 22); ctx.fill(); ctx.globalAlpha = 0.9 * kk; ctx.strokeStyle = C.oro; ctx.lineWidth = 2; ctx.stroke();
      const hx = r.hitos && r.hitos[0];
      ctx.globalAlpha = kk; ctx.fillStyle = hx ? hx.color : C.oro; ctx.beginPath(); ctx.arc(x0 + 58, y0 + 48, 26, 0, 2 * Math.PI); ctx.fill();
      if (hx && typeof Path2D !== "undefined") { ctx.save(); ctx.translate(x0 + 58 - 16, y0 + 48 - 16); ctx.scale(32 / 24, 32 / 24); ctx.strokeStyle = "#10141A"; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(new Path2D(hx.icono)); ctx.restore(); }
      else texto(ctx, r.num ? String(r.num) : "·", x0 + 58, y0 + 57, 24, "#12161C", true, "center", kk);
      const wy = texto(ctx, `${r.anio} · `, x0 + 104, y0 + 60, 40, C.oro, true, "left", kk);
      texto(ctx, cortarTitulo(ctx, r.titulo, 40, w - 140 - wy), x0 + 104 + wy, y0 + 60, 40, C.tx, true, "left", kk);
      lineas.forEach((ln, q) => texto(ctx, ln, x0 + 104, y0 + 108 + 42 * q, 30, C.efecto, false, "left", kk)); };
    const sale = i > 0 && lt < 0.4 && t < endT ? 1 - eout(lt / 0.35) : 0;
    let entra = i > 0 ? eout((lt - 1.3) / 0.6) : eout((t - INTRO - 0.3) / 0.7); if (t >= endT) entra = 1 - ease((t - endT) / 0.6);
    if (sale > 0) panel(i - 1, sale, 30 * (1 - sale));
    panel(i, entra, 40 * (1 - entra));
  }

  // ── Hito de vida: tarjeta grande en el centro ──
  if (t >= INTRO && t < endT && A[i].hitos && A[i].hitos.length) {
    const t0 = 1.7, k = eout((lt - t0) / 0.5) * (1 - eout((lt - t0 - EXTRA_HITO + 0.4) / 0.4));
    if (k > 0.01) {
      const hs = A[i].hitos.slice(0, 3), w = 1560, h = 120 + 140 * hs.length, x0 = (BW - w) / 2, y0 = Math.max(170, 540 - h / 2) - 30 * (1 - k);
      ctx.globalAlpha = 0.55 * k; ctx.fillStyle = "#0B0E12"; ctx.fillRect(0, 0, BW, BH);
      ctx.globalAlpha = 0.97 * k; ctx.fillStyle = C.panel; rrect(ctx, x0, y0, w, h, 28); ctx.fill(); ctx.strokeStyle = hs[0].color; ctx.lineWidth = 3; ctx.stroke();
      texto(ctx, `${A[i].anio} · ${hs.length > 1 ? tx("HITOS DEL AÑO", "MILESTONES OF THE YEAR") : tx("HITO DEL AÑO", "MILESTONE OF THE YEAR")}`, BW / 2, y0 + 58, 28, hs[0].color, true, "center", k);
      hs.forEach((hh, q) => { const yy = y0 + 100 + q * 140;
        if (hh.clase) texto(ctx, hh.clase.toUpperCase(), x0 + 175, yy + 4, 20, hh.color, true, "left", k);
        ctx.globalAlpha = k; ctx.fillStyle = hh.color; ctx.beginPath(); ctx.arc(x0 + 100, yy + 45, 44, 0, 2 * Math.PI); ctx.fill();
        if (typeof Path2D !== "undefined") { ctx.save(); ctx.translate(x0 + 100 - 27, yy + 45 - 27); ctx.scale(54 / 24, 54 / 24); ctx.strokeStyle = "#10141A"; ctx.lineWidth = 2.2; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(new Path2D(hh.icono)); ctx.restore(); }
        texto(ctx, cortarTitulo(ctx, hh.titulo, 42, w - 240), x0 + 175, yy + 48, 42, C.tx, true, "left", k);
        if (hh.detalle) texto(ctx, cortarTitulo(ctx, hh.detalle, 30, w - 240), x0 + 175, yy + 92, 30, C.efecto, false, "left", k); });
      ctx.globalAlpha = 1;
    }
  }

  // ── Cierre ──
  if (t >= endT + 1.6) {
    const [k1, k2, k3, k4] = [0, 0.5, 1, 1.8].map((d) => eout((t - endT - 1.8 - d) / 0.8));
    ctx.globalAlpha = 0.78 * k1; ctx.fillStyle = "#0B0E12"; ctx.fillRect(0, 0, BW, BH); ctx.globalAlpha = 1;
    const so0 = A[0].entra - A[0].sale, so1 = A[N - 1].entra - A[N - 1].sale;
    texto(ctx, tx(`En ${N} años`, `In ${N} years`), BW / 2, 330, 44, C.tx2, false, "center", k1);
    texto(ctx, tx("Lo que te sobra al mes", "What's left each month"), BW / 2, 450, 30, C.tx2, true, "center", k2);
    texto(ctx, `${fmM(so0)}  →  ${fmM(so1)}`, BW / 2, 530, 64, so1 >= 0 ? C.verde2 : C.roja, true, "center", k2);
    texto(ctx, tx("Tu patrimonio neto", "Your net worth"), BW / 2, 650, 30, C.tx2, true, "center", k3);
    texto(ctx, `${fmM(A[0].neto)}  →  ${fmM(A[N - 1].neto)}`, BW / 2, 730, 64, C.tx, true, "center", k3);
    texto(ctx, tx("FINPATHIA · La libertad financiera no es tener más. Es saber exactamente cuánto te falta.", "FINPATHIA · Financial freedom isn't having more. It's knowing exactly how far you are."), BW / 2, 880, 26, C.verde, true, "center", k4);
    texto(ctx, tx("Proyección ilustrativa con supuestos; no es asesoría ni recomendación de inversión.", "Illustrative projection based on assumptions; not advice or an investment recommendation."), BW / 2, 930, 20, C.tx2, false, "center", k4);
  }
}

/** Arma el video. Devuelve { blob, ext }. onProgreso(0..1). */
export async function generarVideoHistoria(datos, { ancho = 1280, alto = 720, onProgreso } = {}) {
  const N = datos.años.length, dur = duracionVideo(datos.años), total = Math.round(dur * FPS);
  const canvas = document.createElement("canvas"); canvas.width = ancho; canvas.height = alto;
  const ctx = canvas.getContext("2d");
  try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch { /* sigue */ }
  const prog = (k) => { try { onProgreso && onProgreso(Math.max(0, Math.min(1, k))); } catch { /* nada */ } };

  if (typeof window !== "undefined" && "VideoEncoder" in window) {
    const cfg = { codec: "avc1.4d0028", width: ancho, height: alto, bitrate: 3_000_000, framerate: FPS };
    const soporte = await window.VideoEncoder.isConfigSupported(cfg).catch(() => ({ supported: false }));
    if (soporte && soporte.supported) {
      const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");
      const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: "avc", width: ancho, height: alto }, fastStart: "in-memory" });
      let fallo = null;
      const enc = new window.VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { fallo = e; } });
      enc.configure(cfg);
      for (let f = 0; f < total; f++) {
        if (fallo) throw fallo;
        dibujarCuadro(ctx, f / FPS, datos);
        const vf = new window.VideoFrame(canvas, { timestamp: Math.round(f * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
        enc.encode(vf, { keyFrame: f % (FPS * 2) === 0 }); vf.close();
        if (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 0));
        if (f % 15 === 0) { prog(f / total); await new Promise((r) => setTimeout(r, 0)); }
      }
      await enc.flush(); enc.close(); muxer.finalize(); prog(1);
      return { blob: new Blob([muxer.target.buffer], { type: "video/mp4" }), ext: "mp4" };
    }
  }
  // Sin WebCodecs: se graba el lienzo mientras se reproduce (tarda lo que dura el video).
  const tipos = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"];
  const tipo = tipos.find((x) => window.MediaRecorder && window.MediaRecorder.isTypeSupported && window.MediaRecorder.isTypeSupported(x));
  if (!tipo) throw new Error("sin-soporte");
  const stream = canvas.captureStream(FPS), rec = new window.MediaRecorder(stream, { mimeType: tipo, videoBitsPerSecond: 3_000_000 }), partes = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) partes.push(e.data); };
  const listo = new Promise((r) => { rec.onstop = r; });
  rec.start(1000);
  const t0 = performance.now();
  await new Promise((resolve) => { const paso = () => { const t = (performance.now() - t0) / 1000; dibujarCuadro(ctx, Math.min(t, dur), datos); prog(t / dur); if (t < dur) requestAnimationFrame(paso); else resolve(); }; requestAnimationFrame(paso); });
  rec.stop(); await listo; prog(1);
  const ext = tipo.startsWith("video/mp4") ? "mp4" : "webm";
  return { blob: new Blob(partes, { type: tipo.split(";")[0] }), ext };
}
