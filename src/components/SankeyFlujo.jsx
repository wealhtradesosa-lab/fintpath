import { useState } from "react";

/**
 * SankeyFlujo — "¿Por dónde se va tu plata?"
 *
 * Diagrama de flujo: fuentes de ingreso → ingreso bruto → todo lo que sale
 * (retención, impuesto, aportes, cuotas de deuda, gastos por categoría) y lo
 * que queda como ahorro. El ancho de cada cinta ES la plata.
 *
 * Vive en el SIMULADOR y no en el dashboard por una razón (25-jul-2026,
 * Santiago): ahí el diagrama deja de ser un póster y se vuelve herramienta —
 * reacciona al MES seleccionado y a los toggles de encendido/apagado. Ver las
 * cintas encogerse al cambiar de mes, o el ahorro engordar al apagar un gasto,
 * es lo que convierte el gráfico en una decisión.
 *
 * El componente NO conoce el motor: recibe datos ya normalizados, así que la
 * vista que lo monta decide si son del mes o del promedio del año.
 */

const CINTA = (x0, y0, x1, y1, h) => {
  const cx = (x0 + x1) / 2;
  return `M ${x0} ${y0} C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1} L ${x1} ${y1 + h} C ${cx} ${y1 + h}, ${cx} ${y0 + h}, ${x0} ${y0 + h} Z`;
};

const COLOR_GASTO = ["#3b82f6", "#64748b", "#94a3b8", "#475569", "#7a8699"];

// ─── Los nombres del diagrama, completos ────────────────────────────────────
// 30-dic-2026 (Santiago, con captura: «aquí se cortan algunos textos… en el cuadro»). Los nombres se cortaban a 18 letras
// («RENTA CASA DEL LA…», «Retención en la fu…») y, en mayúsculas, se salían por el borde izquierdo. Ahora tienen más
// espacio, se parten en dos líneas si no caben en una y solo se recortan si ni así caben. Cada etiqueta queda frente a su
// nodo y ninguna pisa a la de al lado.
/** Ancho aproximado de un texto en Inter 600 (unidades del viewBox): las mayúsculas y las cifras son más anchas. */
export const anchoTexto = (t, px = 15) => [...String(t || "")].reduce((w, ch) => w + (ch === " " ? 0.28 : /[mwMW@%]/.test(ch) ? 0.92 : /[A-ZÁÉÍÓÚÜÑ0-9$]/.test(ch) ? 0.72 : /[iljI.,:;·'|()!]/.test(ch) ? 0.33 : 0.58), 0) * px;
/** Parte un nombre en hasta `n` líneas que quepan en `max`; si ni así cabe, la última termina en «…». */
export function lineasDeNombre(nombre, max, n = 2) {
  const palabras = String(nombre || "").trim().split(/\s+/).filter(Boolean);
  if (!palabras.length) return [""];
  const lineas = [];
  let i = 0;
  while (i < palabras.length && lineas.length < n) {
    let linea = palabras[i++];
    while (i < palabras.length && anchoTexto(`${linea} ${palabras[i]}`) <= max) linea += ` ${palabras[i++]}`;
    // Lo que no alcanzó a entrar va a la última línea, que se recorta abajo.
    if (lineas.length === n - 1 && i < palabras.length) { linea += ` ${palabras.slice(i).join(" ")}`; i = palabras.length; }
    lineas.push(linea);
  }
  return lineas.map((l) => {
    if (anchoTexto(l) <= max) return l;
    let t = l;
    while (t.length > 1 && anchoTexto(`${t}…`) > max) t = t.slice(0, -1);
    return `${t.trimEnd()}…`;
  });
}
/**
 * Las fuentes que salen con nombre: las 5 más grandes y, además, lo nuevo (`nuevo: true`), aunque sea pequeño. El resto va
 * junto en «Otros (n)». 30-dic-2026 (Santiago: «si en octubre empieza a ingresar una renta nueva… ¿por qué no se ve en el
 * gráfico?»): una renta nueva que no estuviera entre las 5 más grandes quedaba escondida dentro de «Otros».
 * @param fuentes  [{ nombre, valor, nuevo? }]
 * @param otros    cómo se llama el grupo: (n) => "Otros (n)"
 */
export function juntarCola(fuentes = [], otros = (n) => `Otros (${n})`) {
  const F = fuentes.filter((f) => f.valor > 0).sort((a, b) => b.valor - a.valor);
  if (F.length <= 6) return F;
  const nuevas = F.slice(5).filter((f) => f.nuevo).slice(0, 3);
  const resto = F.slice(5).filter((f) => !nuevas.includes(f));
  // Un «Otros (1)» no ahorra espacio: ese va con su nombre.
  return [...F.slice(0, 5), ...nuevas, ...(resto.length > 1 ? [{ nombre: otros(resto.length), valor: resto.reduce((s, f) => s + f.valor, 0) }] : resto)];
}
const ALTO_LINEA = 17, ALTO_CIFRA = 15;
/** Alto de una etiqueta: sus líneas de nombre y, debajo, la cifra. */
export const altoEtiqueta = (n) => n.lineas.length * ALTO_LINEA + ALTO_CIFRA;
/**
 * Dónde va cada nodo de una columna y dónde su etiqueta. Cada nodo ocupa una casilla tan alta como él o como su etiqueta
 * (lo que sea mayor): así la etiqueta queda siempre centrada frente a su nodo, por delgado que sea, y ninguna pisa a otra.
 * @param lista  [{ valor, lineas }]
 * @param alto   (valor) => alto del nodo
 * @returns {{ nodos: Array<{ y: number, h: number, yEtq: number }>, fin: number }}  `fin` = dónde termina la columna
 */
export function colocarNodos(lista, alto, y0 = 24, pad = 12) {
  let y = y0;
  const nodos = lista.map((n) => {
    const h = alto(n.valor), etq = altoEtiqueta(n), casilla = Math.max(h, etq);
    const nodo = { ...n, h, y: y + (casilla - h) / 2, yEtq: y + (casilla - etq) / 2 };
    y += casilla + pad;
    return nodo;
  });
  return { nodos, fin: y - (lista.length ? pad : 0) };
}

export default function SankeyFlujo({
  bruto = 0,
  fuentes = [],          // [{nombre, valor}]
  retencion = 0,
  impuesto = 0,
  aportes = 0,
  cuotas = 0,
  gastosCats = [],       // [[categoria, valor]]
  cashFlow = 0,
  subtitulo = "",
  baseNeta = null,       // ingreso neto de retención: base del % de cada destino (salvo la retención)
  labels = null,
  fmt,
  T,
}) {
  const [hover, setHover] = useState(null);

  if (!(bruto > 0)) {
    return (
      <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 20, textAlign: "center", color: T.tx3, fontSize: 13 }}>
        Sin ingresos en este mes — no hay flujo que mostrar.
      </div>
    );
  }

  // ── Fuentes: agrupar la cola para no saturar
  let F = juntarCola(fuentes, (labels && labels.otros) || undefined);

  // ── Destinos
  const D = [];
  const push = (nombre, valor, color, nota) => { if (valor > 0.5) D.push({ nombre, valor, color, nota }); };
  // 02-ago-2026 — etiquetas por jurisdicción. El componente ya era genérico
  // en su cálculo; solo estos cuatro rótulos estaban fijos en conceptos
  // colombianos. Con `labels` el mismo Sankey sirve para US sin duplicar código.
  const L = {
    retencion: "Retención en la fuente", retencionNota: "no llega a tu cuenta",
    impuesto: "Impuesto de renta",       impuestoNota: "saldo a pagar",
    aportes: "Aportes obligatorios",     aportesNota: "salud y pensión",
    cuotas: "Cuotas de deuda",           cuotasNota: "capital + interés",
    titulo: "¿Por dónde se va tu plata?", bruto: "Ingreso bruto", nuevo: "nuevo",
    pie: (monto) => `El ancho de cada cinta es la plata: entran ${monto}.`,
    ...(labels || {}),
  };
  push(L.retencion, retencion, "#f59e0b", L.retencionNota);
  push(L.impuesto, impuesto, "#ff5000", L.impuestoNota);
  push(L.aportes, aportes, "#f59e0b", L.aportesNota);
  push(L.cuotas, cuotas, "#64748b", L.cuotasNota);

  let cats = (gastosCats || []).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (cats.length > 5) {
    const resto = cats.slice(4).reduce((s, [, v]) => s + v, 0);
    cats = [...cats.slice(0, 4), [`Otros gastos (${cats.length - 4})`, resto]];
  }
  cats.forEach(([cat, v], i) => push(cat, v, COLOR_GASTO[i % COLOR_GASTO.length], "gasto"));

  if (cashFlow > 0) push("Te queda (ahorro)", cashFlow, "#00c805", "esto sí es tuyo");
  const deficit = cashFlow < 0 ? Math.abs(cashFlow) : 0;

  // ── Geometría: los nombres llevan 219 unidades a cada lado (antes 169 y 177) y las cintas, 113.
  const W = 720, PAD = 12, NODO_W = 10;
  const xF = 232, xHub = 355, xD = 478;
  const ANCHO_NOMBRE = xF - 13;
  F = F.map((f) => ({ ...f, lineas: lineasDeNombre(f.nombre, ANCHO_NOMBRE) }));
  const Dn = D.map((d) => ({ ...d, lineas: lineasDeNombre(d.nombre, W - (xD + NODO_W + 9) - 4) }));
  const filas = Math.max(F.length, Dn.length);
  // El grosor de las cintas es el de siempre. Si una columna tiene muchos nodos delgados, el diagrama crece hacia abajo
  // para que cada etiqueta quepa frente al suyo.
  const H0 = Math.max(300, filas * 50 + 56);
  const disponible = H0 - PAD * (filas - 1) - 44;
  const alto = (v) => Math.max(3, (v / bruto) * disponible);
  const hubY = 24;
  const colF = colocarNodos(F, alto, hubY, PAD), colD = colocarNodos(Dn, alto, hubY, PAD);
  const nF = colF.nodos, nD = colD.nodos;
  const hubH = nF.reduce((s, n) => s + n.h, 0);
  const H = Math.max(H0, colF.fin + 20, colD.fin + 20, hubY + hubH + 30);
  let anclaIn = hubY, anclaOut = hubY;
  // % de cada destino sobre el ingreso NETO de retención (misma base que ahorro y
  // carga de deuda en metrics.js); la retención y las fuentes, sobre el bruto.
  const neto = baseNeta != null && baseNeta > 0 ? baseNeta : bruto;
  const pctNodo = (n, esDestino) => {
    const base = esDestino && n.nombre !== L.retencion ? neto : bruto;
    const v = (n.valor / base) * 100;
    return v.toLocaleString("es-CO", { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + "%";
  };

  return (
    <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: "16px 18px" }}>
      {/* 03-ago-2026 (captura de Santiago en móvil): el título y el pie estaban
          fijos en español, así que en la vista US salía "¿Por dónde se va tu
          plata?" seguido de "Where your money goes". Ahora vienen en `labels`
          como los demás rótulos. */}
      <div style={{ fontSize: 15, fontWeight: 700, color: T.tx }}>{L.titulo}</div>
      <div style={{ fontSize: 12, color: T.tx3, marginTop: 2, marginBottom: 12 }}>
        {subtitulo} {L.pie(fmt(Math.round(bruto)))}
      </div>

      <div style={{ overflowX: "auto" }}>
        <svg viewBox={`0 0 ${W} ${H}`} // 03-ago-2026 — minWidth:380 desbordaba la página en pantallas de 375px.
        // 300 entra en cualquier teléfono y el overflowX del padre resuelve el resto.
        style={{ width: "100%", minWidth: 300, height: "auto" }}>
          {nF.map((n, i) => {
            const d = CINTA(xF + NODO_W, n.y, xHub, anclaIn, n.h); anclaIn += n.h;
            return <path key={`lf${i}`} d={d} fill="#00c805" opacity={hover === null || hover === `f${i}` ? 0.26 : 0.06}
              onMouseEnter={() => setHover(`f${i}`)} onMouseLeave={() => setHover(null)} />;
          })}
          {nD.map((n, i) => {
            const d = CINTA(xHub + NODO_W, anclaOut, xD, n.y, n.h); anclaOut += n.h;
            return <path key={`ld${i}`} d={d} fill={n.color} opacity={hover === null || hover === `d${i}` ? 0.3 : 0.06}
              onMouseEnter={() => setHover(`d${i}`)} onMouseLeave={() => setHover(null)} />;
          })}

          {nF.map((n, i) => (
            <g key={`nf${i}`} onMouseEnter={() => setHover(`f${i}`)} onMouseLeave={() => setHover(null)}>
              <title>{`${n.nombre}: ${fmt(Math.round(n.valor))}`}</title>
              <rect x={xF} y={n.y} width={NODO_W} height={n.h} rx={2} fill="#00c805" />
              {n.lineas.map((l, j) => (
                <text key={j} x={xF - 9} y={n.yEtq + 13 + j * ALTO_LINEA} textAnchor="end" fontSize="15" fontWeight="600" fill={T.tx}>{l}</text>
              ))}
              <text x={xF - 9} y={n.yEtq + n.lineas.length * ALTO_LINEA + 11} textAnchor="end" fontSize="13" fill={T.tx3} style={{ fontVariantNumeric: "tabular-nums" }}>
                {fmt(Math.round(n.valor))}{n.nuevo ? <tspan fill={T.tx2}> · {L.nuevo}</tspan> : null}
              </text>
            </g>
          ))}

          <rect x={xHub} y={hubY} width={NODO_W} height={hubH} rx={2} fill={T.tx} opacity={0.85} />
          <text x={xHub + NODO_W / 2} y={hubY - 9} textAnchor="middle" fontSize="12" fontWeight="600" fill={T.tx2}>{L.bruto}</text>
          <text x={xHub + NODO_W / 2} y={hubY + hubH + 19} textAnchor="middle" fontSize="14" fontWeight="600" fill={T.tx} style={{ fontVariantNumeric: "tabular-nums" }}>
            {fmt(Math.round(bruto))}
          </text>

          {nD.map((n, i) => (
            <g key={`nd${i}`} onMouseEnter={() => setHover(`d${i}`)} onMouseLeave={() => setHover(null)}>
              <title>{`${n.nombre}: ${fmt(Math.round(n.valor))} · ${pctNodo(n, true)}`}</title>
              <rect x={xD} y={n.y} width={NODO_W} height={n.h} rx={2} fill={n.color} />
              {n.lineas.map((l, j) => (
                <text key={j} x={xD + NODO_W + 9} y={n.yEtq + 13 + j * ALTO_LINEA} fontSize="15" fontWeight="600" fill={T.tx}>{l}</text>
              ))}
              <text x={xD + NODO_W + 9} y={n.yEtq + n.lineas.length * ALTO_LINEA + 11} fontSize="13" fill={T.tx3} style={{ fontVariantNumeric: "tabular-nums" }}>
                {fmt(Math.round(n.valor))} <tspan fill={T.tx2}>· {pctNodo(n, true)}</tspan>
              </text>
            </g>
          ))}
        </svg>
      </div>

      {deficit > 0 && (
        <div style={{ marginTop: 10, fontSize: 12, color: "#fca5a5", background: "rgba(255,80,0,0.08)", border: "1px solid rgba(255,80,0,0.25)", borderRadius: 8, padding: "9px 12px" }}>
          Este mes sale más de lo que entra: faltan <strong>{fmt(Math.round(deficit))}</strong>. Esa diferencia se cubre con ahorros o con más deuda.
        </div>
      )}
    </div>
  );
}
