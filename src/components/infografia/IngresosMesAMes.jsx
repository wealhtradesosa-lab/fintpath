// ═══════════════════════════════════════════════════════════════════════════
// IngresosMesAMes — «Lo que te entra cada mes»
// 28-dic-2026 (Santiago: "una cosa es ver los ingresos promedio otra cosa los
// ingresos por cada mes, algunas cosas generan ingresos en unos meses y otros
// meses no, eso no se ve aquí"). Barras: lo que entra cada mes del año (con
// los ingresos únicos). Línea punteada: el promedio. Al tocar un mes se ve
// qué entra ese mes y qué no entra.
// ═══════════════════════════════════════════════════════════════════════════
import { useState } from "react";
import { C, trama, tarjeta, titulo, subtitulo, cifra, CSS_INFOGRAFIA } from "./estilos.js";

const MES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const W = 760, H = 250, BASE = 210, TOPE = 34, BW = 36;

/**
 * meses: [{ mes: 1..12, total, items: [{ id, nombre, monto, unico }] }]
 * fuentes: [{ id, nombre }] fuentes activas (para listar las que no entran en el mes)
 * promedio: promedio mensual recurrente (sin ingresos únicos)
 */
export default function IngresosMesAMes({ meses, fuentes = [], promedio = 0, mesActual, año, fm }) {
  const [sel, setSel] = useState(mesActual);
  if (!Array.isArray(meses) || meses.length !== 12 || !meses.some((m) => m.total > 0)) return null;
  const max = Math.max(promedio, ...meses.map((m) => m.total)) || 1;
  const k = (BASE - TOPE) / max;
  const paso = W / 12;
  const cx = (i) => paso * i + paso / 2;
  const yProm = BASE - promedio * k;
  const conPlata = meses.filter((m) => m.total > 0);
  const alto = conPlata.reduce((a, b) => (b.total > a.total ? b : a), conPlata[0]);
  const bajo = meses.reduce((a, b) => (b.total < a.total ? b : a), meses[0]);
  const parejo = alto.total - bajo.total <= Math.max(1, promedio * 0.05);
  const conclusion = parejo
    ? `Te entra casi lo mismo todos los meses: cerca de ${fm(promedio)}.`
    : `El mes más alto es ${MES_LARGO[alto.mes - 1]} (${fm(alto.total)}) y el más bajo ${MES_LARGO[bajo.mes - 1]} (${fm(bajo.total)}). El promedio es ${fm(promedio)} al mes.`;

  const m = meses[sel - 1];
  const entran = [...(m.items || [])].filter((x) => x.monto > 0).sort((a, b) => b.monto - a.monto);
  const idsEntran = new Set(entran.map((x) => x.id));
  const noEntran = fuentes.filter((f) => !idsEntran.has(f.id));
  const dif = m.total - promedio;

  return (
    <section aria-label="Lo que te entra cada mes" style={{ ...tarjeta, marginBottom: 20, display: "flex", flexDirection: "column", gap: 16 }}>
      <style>{CSS_INFOGRAFIA}</style>
      <div>
        <h3 style={titulo}>Lo que te entra cada mes de {año}</h3>
        <div style={subtitulo}>{conclusion} Toca un mes para ver qué entra.</div>
      </div>
      <div style={{ overflowX: "auto" }}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={conclusion} style={{ width: "100%", minWidth: 560, height: "auto", fontFamily: "Inter, system-ui, sans-serif" }}>
          <line x1="0" y1={BASE} x2={W} y2={BASE} style={{ stroke: "rgba(var(--fp-ink),0.12)" }} />
          {meses.map((mm, i) => {
            const h = Math.max(mm.total > 0 ? 3 : 0, mm.total * k);
            const activo = mm.mes === sel;
            return (
              <g key={mm.mes} onClick={() => setSel(mm.mes)} style={{ cursor: "pointer" }}>
                <rect x={paso * i} y={TOPE - 20} width={paso} height={BASE - TOPE + 44} fill="transparent" />
                <rect className="fpi-barra" x={cx(i) - BW / 2} y={BASE - h} width={BW} height={h} rx="6"
                  style={{ animationDelay: `${i * 35}ms`, fill: activo ? C.pos : trama(C.pos, 35) }}>
                  <title>{`${MES_LARGO[mm.mes - 1]}: ${fm(mm.total)}`}</title>
                </rect>
                {activo && (
                  <text x={cx(i)} y={Math.max(14, BASE - h - 10)} textAnchor="middle" fontSize="12" fontWeight="600" style={{ fill: C.txt, ...cifra }}>{fm(mm.total)}</text>
                )}
                <text x={cx(i)} y={BASE + 22} textAnchor="middle" fontSize="11" fontWeight={activo ? 600 : 400}
                  style={{ fill: activo ? C.txt : C.txt3 }}>{MES[i]}</text>
                {mm.mes === mesActual && <text x={cx(i)} y={BASE + 37} textAnchor="middle" fontSize="11" style={{ fill: C.txt3 }}>hoy</text>}
              </g>
            );
          })}
          {promedio > 0 && <>
            <line x1="0" y1={yProm} x2={W} y2={yProm} strokeDasharray="5 5" strokeWidth="1.5" style={{ stroke: C.txt2, pointerEvents: "none" }} />
            <text x={W - 4} y={yProm - 6} textAnchor="end" fontSize="11" style={{ fill: C.txt2, pointerEvents: "none" }}>promedio {fm(promedio)}</text>
          </>}
        </svg>
      </div>

      <div style={{ borderTop: "1px solid rgba(var(--fp-ink),0.08)", paddingTop: 16 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "4px 12px" }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: C.txt }}>En {MES_LARGO[sel - 1]} te entran {fm(m.total)}</div>
          {promedio > 0 && Math.abs(dif) >= 1 && (
            <div style={{ fontSize: 13, color: dif > 0 ? C.pos : C.neg }}>{fm(Math.abs(dif))} {dif > 0 ? "más" : "menos"} que el promedio</div>
          )}
        </div>
        {entran.length > 0 && (
          <div style={{ marginTop: 12, display: "grid", gap: 6 }}>
            {entran.map((x) => (
              <div key={x.id + (x.unico ? "_u" : "")} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13 }}>
                <span style={{ color: C.txt2, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {x.nombre}{x.unico ? <span style={{ color: C.txt3 }}> · ingreso único</span> : null}
                </span>
                <span style={{ color: C.txt, ...cifra, whiteSpace: "nowrap" }}>{fm(x.monto)}</span>
              </div>
            ))}
          </div>
        )}
        {noEntran.length > 0 && (
          <div style={{ marginTop: 12, fontSize: 13, color: C.txt3, lineHeight: 1.5 }}>
            No entran en {MES_LARGO[sel - 1]}: {noEntran.map((f) => f.nombre).join(", ")}.
          </div>
        )}
      </div>
    </section>
  );
}
