// ═══════════════════════════════════════════════════════════════════════════
// BenchmarkPatrimonio — «¿Cómo rinde tu patrimonio frente a otras opciones?»
// 28-dic-2026 (Santiago: «el comparativo de lo que uno puede generar con el
// patrimonio vs S&P 500 o un CDT… se perdió»; «se ve muy pesado gráficamente»).
// Versión compacta, a la vista en el Resumen: tu rendimiento total (valorización
// + renta neta) contra S&P 500, CDT, inflación y cuenta de ahorros, y cuánto
// generaría tu patrimonio en un año a cada tasa. Mismas cifras que el bloque
// detallado (BENCHMARK) del análisis plegado.
// ═══════════════════════════════════════════════════════════════════════════

import { C, tarjeta, titulo, subtitulo, cifra, CSS_INFOGRAFIA } from "./estilos.js";
import { tx, esUS } from "../../lib/region.js";

const pctTxt = (n) => {
  const v = Math.round((Number(n) || 0) * 10) / 10;
  const s = esUS() ? v.toFixed(1) : v.toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (v > 0 ? "+" : "") + s + (esUS() ? "%" : " %");
};

/** filas: [{ nombre, pct, tuyo?, color? }]; base: patrimonio sobre el que se calcula lo que genera en un año. */
export default function BenchmarkPatrimonio({ filas = [], base = 0, fm, nota = null, onVerMas = null }) {
  if (!filas.length) return null;
  const max = Math.max(1, ...filas.map((f) => Math.abs(Number(f.pct) || 0)));
  const tuyo = filas.find((f) => f.tuyo);
  const mejores = tuyo ? filas.filter((f) => !f.tuyo && (Number(f.pct) || 0) > (Number(tuyo.pct) || 0)).map((f) => f.nombre) : [];
  return (
    <section aria-label={tx("Rendimiento frente a alternativas", "Return vs. alternatives")} style={{ ...tarjeta, marginTop: 20, display: "flex", flexDirection: "column", gap: 14 }}>
      <style>{CSS_INFOGRAFIA}</style>
      <div>
        <h3 style={titulo}>{tx("¿Cómo rinde tu patrimonio frente a otras opciones?", "How does your net worth perform vs. other options?")}</h3>
        <div style={subtitulo}>
          {tuyo
            ? mejores.length
              ? tx(`Rindes ${pctTxt(tuyo.pct)} al año. Te ganan: ${mejores.join(", ")}.`, `You earn ${pctTxt(tuyo.pct)} a year. Beating you: ${mejores.join(", ")}.`)
              : tx(`Rindes ${pctTxt(tuyo.pct)} al año: por encima de todas las alternativas.`, `You earn ${pctTxt(tuyo.pct)} a year: above every alternative.`)
            : tx("Tu rendimiento contra el mercado, renta fija e inflación.", "Your return vs. the market, fixed income and inflation.")}
        </div>
      </div>
      <div style={{ display: "grid", gap: 10 }}>
        {filas.map((f, i) => {
          const p = Number(f.pct) || 0;
          const color = f.tuyo ? (p >= 0 ? C.pos : C.neg) : f.color || C.azul;
          return (
            <div key={i}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, marginBottom: 4 }}>
                <span style={{ color: f.tuyo ? C.txt : C.txt2, fontWeight: f.tuyo ? 600 : 400, minWidth: 0 }}>{f.nombre}</span>
                <span style={{ whiteSpace: "nowrap", ...cifra }}>
                  <b style={{ color: f.tuyo ? color : C.txt }}>{pctTxt(p)}</b>
                  {(f.monto != null || base > 0) && <span style={{ color: C.txt3 }}> · {fm(f.monto != null ? f.monto : base * p / 100)}{tx("/año", "/yr")}</span>}
                </span>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: C.pista, overflow: "hidden" }}>
                <div className="fpi-barra-h" style={{ height: "100%", width: `${Math.max(2, (Math.abs(p) / max) * 100)}%`, borderRadius: 4, background: color, opacity: f.tuyo ? 1 : 0.55 }} />
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ fontSize: 12, color: C.txt3, lineHeight: 1.5 }}>
        {base > 0 && tx(`«/año» es lo que generarían tus activos (${fm(base)}) en un año a esa tasa. `, `"/yr" is what your assets (${fm(base)}) would generate in a year at that rate. `)}
        {nota}
        {onVerMas && <button type="button" onClick={onVerMas} style={{ background: "none", border: "none", padding: 0, color: C.azul, cursor: "pointer", font: "inherit", textDecoration: "underline" }}>{tx("Ver el detalle", "See details")}</button>}
      </div>
    </section>
  );
}
