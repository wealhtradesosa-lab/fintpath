// 22-nov-2026 (Santiago: "poder poner en cualquier gasto, ingreso o inversión
// los periodos que duran, o si no tiene caducidad… opcional, pero si lo pone
// ayuda mucho al sistema"). Un solo dato, opcional: ¿termina en una fecha?
// Lo leen las proyecciones (Mi futuro a 10 años) para no volver a preguntarlo.
// 1-ene-2027: y el año en curso. Las listas de Ingresos y Gastos lo dicen en cada renglón (flowHelpers.labelVigenciaBadge).
import { tx } from "../lib/region.js";
import { opcionesAnio, anioEscrito } from "../lib/opcionesAnio.js";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Normaliza lo que se guarda: { finAnio, finMes } o ambos undefined. */
export function finParaGuardar(form = {}) {
  const a = parseInt(form.finAnio, 10);
  if (!(a > 0)) return { finAnio: undefined, finMes: undefined };
  return { finAnio: a, finMes: Math.max(1, Math.min(12, parseInt(form.finMes, 10) || 12)) };
}

export default function FechaFin({ finAnio, finMes, onChange, tokens: T, que = "ingreso" }) {
  const hoy = new Date().getFullYear();
  const tiene = parseInt(finAnio, 10) > 0;
  const chip = (on) => ({ flex: 1, padding: "9px 10px", borderRadius: 10, cursor: "pointer", fontSize: 13, fontWeight: 600, border: "1px solid " + (on ? T.green : T.border), background: on ? "rgba(0,200,5,0.1)" : "transparent", color: on ? T.green : T.txt2 });
  const sel = { width: "100%", background: T.bg3, border: "1px solid " + T.border, color: T.txt, padding: "10px 12px", borderRadius: 8, fontSize: 13, outline: "none" };
  const lbl = { fontSize: 11, fontWeight: 600, color: T.txt3, letterSpacing: "0.06em", display: "block", marginBottom: 4 };
  return (
    <div style={{ gridColumn: "1/-1", background: T.bg3, borderRadius: 12, padding: "14px 16px" }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: T.txt2, marginBottom: 10 }}>{que === "gasto" ? tx("¿Este gasto tiene fecha de fin? (opcional)", "Does this expense have an end date? (optional)") : tx("¿Este ingreso tiene fecha de fin? (opcional)", "Does this income have an end date? (optional)")}</div>
      <div style={{ display: "flex", gap: 8, marginBottom: tiene ? 10 : 0 }}>
        <button type="button" style={chip(!tiene)} onClick={() => onChange({ finAnio: "", finMes: "" })}>{tx("No, sigue indefinidamente", "No, it's ongoing")}</button>
        <button type="button" style={chip(tiene)} onClick={() => { if (!tiene) onChange({ finAnio: String(hoy + 1), finMes: "12" }); }}>{tx("Sí, termina", "Yes, it ends")}</button>
      </div>
      {tiene && (<>
        <div style={{ display: "flex", gap: 8 }}>
          <div style={{ flex: 1 }}><label style={lbl}>{tx("Último mes", "Last month")}</label>
            <select style={sel} value={String(finMes || "12")} onChange={(e) => onChange({ finMes: e.target.value })}>{MESES.map((m, k) => <option key={k} value={String(k + 1)}>{tx(m, MONTHS[k])}</option>)}</select></div>
          <div style={{ flex: 1 }}><label style={lbl}>{tx("Año", "Year")}</label>
            <select style={sel} value={String(finAnio)} onChange={(e) => onChange({ finAnio: e.target.value })}>{opcionesAnio(hoy, 16, finAnio).map((y) => <option key={y} value={String(y)}>{y}</option>)}</select></div>
        </div>
        <div style={{ fontSize: 12, color: T.txt3, marginTop: 8 }}>{tx("Cuenta hasta ese mes, incluido. Después deja de contar: este año y en tus proyecciones.", "It counts through that month, included. After that it stops counting: this year and in your projections.")}</div>
      </>)}
    </div>
  );
}

// 6-dic-2026 (Santiago: "después de poner todos sus ingresos o gastos, ¿en alguna parte hay un botón para un gasto futuro que está
// seguro que va a presentar? universidad de los hijos, aportes a pensión…"). El otro extremo: ¿cuándo empieza? Hoy (por defecto) o
// un año futuro. Si empieza después, no cuenta en el mes ni en el año actual; Mi futuro a 10 años lo pone en su año.
/**
 * Normaliza lo que se guarda: { desdeAnio } con el año escrito.
 * 1-ene-2027 (Santiago: «si en Mi dinero yo dije [una fecha], usted no tiene por qué moverla o cambiarla»). Antes solo valía un
 * año posterior al año en curso: al cambiar de año, guardar un ingreso que «empieza en 2027» le quitaba ese año, y en los
 * escenarios armados en 2026 pasaba a contar desde 2026. Ahora el año escrito se guarda tal cual.
 */
export function inicioParaGuardar(form = {}) {
  return { desdeAnio: anioEscrito(form.desdeAnio) ?? undefined };
}

export function FechaInicio({ desdeAnio, onChange, tokens: T, que = "ingreso" }) {
  const hoy = new Date().getFullYear();
  // `guardado`: un año de inicio que ya es este año o uno anterior. Sigue escrito (no se borra por tocar la ficha) y se dice abajo.
  const a = anioEscrito(desdeAnio), futuro = a != null && a > hoy, guardado = a != null && !futuro;
  const chip = (on) => ({ flex: 1, padding: "9px 10px", borderRadius: 10, cursor: "pointer", fontSize: 13, fontWeight: 600, border: "1px solid " + (on ? T.green : T.border), background: on ? "rgba(0,200,5,0.1)" : "transparent", color: on ? T.green : T.txt2 });
  const sel = { width: "100%", background: T.bg3, border: "1px solid " + T.border, color: T.txt, padding: "10px 12px", borderRadius: 8, fontSize: 13, outline: "none" };
  return (
    <div style={{ gridColumn: "1/-1", background: T.bg3, borderRadius: 12, padding: "14px 16px" }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: T.txt2, marginBottom: 10 }}>{que === "gasto" ? tx("¿Desde cuándo pagas este gasto?", "When does this expense start?") : que === "deuda" ? tx("¿Ya la tienes o empieza en un año futuro?", "Do you already have it, or does it start in a future year?") : tx("¿Desde cuándo recibes este ingreso?", "When does this income start?")}</div>
      <div style={{ display: "flex", gap: 8, marginBottom: futuro ? 10 : 0 }}>
        <button type="button" style={chip(!futuro)} onClick={() => { if (futuro) onChange({ desdeAnio: "" }); }}>{tx("Ya, desde este año", "Already, this year")}</button>
        <button type="button" style={chip(futuro)} onClick={() => { if (!futuro) onChange({ desdeAnio: String(hoy + 1) }); }}>{que === "gasto" ? tx("Empieza en un año futuro", "Starts in a future year") : tx("Empieza en un año futuro", "Starts in a future year")}</button>
      </div>
      {guardado ? <div data-testid="inicio-guardado" style={{ fontSize: 12, color: T.txt3, marginTop: 8 }}>{a === hoy ? tx(`Empieza en ${a}, como lo escribiste.`, `Starts in ${a}, as you wrote it.`) : tx(`Empezó en ${a}, como lo escribiste.`, `Started in ${a}, as you wrote it.`)}</div> : null}
      {futuro && (<>
        <select style={sel} aria-label={tx("Año en que empieza", "Start year")} value={String(desdeAnio)} onChange={(e) => onChange({ desdeAnio: e.target.value })}>{opcionesAnio(hoy + 1, 10, a).map((y) => <option key={y} value={String(y)}>{tx("Empieza en", "Starts in")} {y}</option>)}</select>
        <div style={{ fontSize: 12, color: T.txt3, marginTop: 8 }}>{que === "deuda" ? tx("Por ejemplo, un crédito que vas a sacar. Hoy no cuenta; Mi futuro a 10 años la suma desde ese año: el saldo y su cuota. La plata del crédito no se suma como liquidez: se supone que se usa en lo que financia.", "E.g. a loan you'll take. It doesn't count today; My 10-year future adds its balance and payment from that year.") : que === "gasto" ? tx("Por ejemplo, la universidad de un hijo. No cuenta en tu mes ni en tu año de hoy; Mi futuro a 10 años lo pone desde ese año. Si tiene fin, ponlo abajo.", "E.g. a child's college. It doesn't count today; My 10-year future adds it from that year.") : tx("Por ejemplo, una pensión. No cuenta en tu mes ni en tu año de hoy; Mi futuro a 10 años la pone desde ese año.", "E.g. a pension. It doesn't count today; My 10-year future adds it from that year.")}</div>
      </>)}
    </div>
  );
}
