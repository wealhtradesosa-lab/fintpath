// ═══════════════════════════════════════════════════════════════════════════
// ConcentracionPatrimonio — «¿Qué tan concentrado está tu patrimonio?»
// 28-dic-2026 (Santiago: «es muy pesada y apretada»). Reemplaza el bloque
// CONCENTRACIÓN DE RIESGO del análisis detallado: una frase con la respuesta,
// los activos más grandes en barras y el índice Herfindahl plegado en
// «¿Cómo se calcula?». La composición por tipo ya está en el mapa de arriba.
// ═══════════════════════════════════════════════════════════════════════════

import { C, tarjeta, titulo, subtitulo, cifra } from "./estilos.js";
import { tx, esUS } from "../../lib/region.js";

const pctTxt = (n) => Math.round(n) + (esUS() ? "%" : " %");
const BARRAS = [C.pos, C.azul];

/** activos: [{ name, value }] en la moneda de la vista. fm: formato corto ($9.500 M). */
export default function ConcentracionPatrimonio({ activos = [], fm, tope = 30 }) {
  const lista = activos.filter((a) => a && a.value > 0).sort((a, b) => b.value - a.value);
  const total = lista.reduce((s, a) => s + a.value, 0);
  if (!(total > 0)) return null;
  const top = lista.slice(0, 3);
  const resto = lista.slice(3);
  const pctDe = (v) => (v / total) * 100;
  const mayor = top[0], pMayor = pctDe(mayor.value);
  const hhi = lista.reduce((s, a) => s + Math.pow(pctDe(a.value), 2), 0);
  const estado = hhi < 1500 ? tx("bien diversificado", "well diversified") : hhi < 2500 ? tx("moderadamente concentrado", "moderately concentrated") : tx("muy concentrado", "highly concentrated");
  const sobre = lista.filter((a) => pctDe(a.value) > tope);
  return (
    <section aria-label={tx("Concentración del patrimonio", "Net worth concentration")} style={{ ...tarjeta, display: "flex", flexDirection: "column", gap: 14, height: "100%", boxSizing: "border-box" }}>
      <div>
        <h3 style={{ ...titulo, fontSize: 17 }}>{tx("¿Qué tan concentrado está tu patrimonio?", "How concentrated is your net worth?")}</h3>
        <div style={subtitulo}>
          {sobre.length
            ? tx(`${mayor.name} es el ${pctTxt(pMayor)} de tus activos: ${estado}. Lo sano es que ninguno pase del ${pctTxt(tope)}.`, `${mayor.name} is ${pctTxt(pMayor)} of your assets: ${estado}. Ideally none is above ${pctTxt(tope)}.`)
            : tx(`Ningún activo pasa del ${pctTxt(tope)} de lo que tienes: ${estado}.`, `No asset is above ${pctTxt(tope)} of what you own: ${estado}.`)}
        </div>
      </div>
      <div style={{ display: "grid", gap: 10 }}>
        {top.map((a, i) => (
          <div key={i}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, marginBottom: 4 }}>
              <span style={{ color: C.txt, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
              <span style={{ whiteSpace: "nowrap", color: C.txt2, ...cifra }}><b style={{ color: C.txt }}>{pctTxt(pctDe(a.value))}</b> · {fm(a.value)}</span>
            </div>
            <div style={{ height: 8, borderRadius: 4, background: C.pista, overflow: "hidden" }}>
              <div style={{ height: "100%", width: `${Math.max(2, pctDe(a.value))}%`, borderRadius: 4, background: BARRAS[i] || C.neutro }} />
            </div>
          </div>
        ))}
        {resto.length > 0 && (
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: C.txt2, ...cifra }}>
            <span>{tx(`Otros ${resto.length} activos`, `${resto.length} other assets`)}</span>
            <span>{pctTxt(pctDe(resto.reduce((s, a) => s + a.value, 0)))}</span>
          </div>
        )}
      </div>
      <details style={{ fontSize: 12.5, color: C.txt3, lineHeight: 1.5 }}>
        <summary style={{ cursor: "pointer", color: C.txt2 }}>{tx("¿Cómo se calcula?", "How is it calculated?")}</summary>
        <div style={{ marginTop: 6 }}>
          {tx(`Índice Herfindahl: suma de los cuadrados del peso de cada activo. Tu índice es ${Math.round(hhi).toLocaleString("es-CO")}: menos de 1.500 es diversificado, de 1.500 a 2.500 moderado y más de 2.500 concentrado. Un solo activo que pasa del ${pctTxt(tope)} hace que una caída de su precio pese en todo tu patrimonio.`, `Herfindahl index: the sum of each asset's squared weight. Yours is ${Math.round(hhi).toLocaleString("en-US")}: under 1,500 is diversified, 1,500–2,500 moderate and over 2,500 concentrated. A single asset above ${pctTxt(tope)} means a drop in its price weighs on your whole net worth.`)}
        </div>
      </details>
    </section>
  );
}
