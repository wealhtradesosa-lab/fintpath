// 22-nov-2026 (Santiago: "poder poner en cualquier gasto, ingreso o inversión
// los periodos que duran, o si no tiene caducidad… opcional, pero si lo pone
// ayuda mucho al sistema"). Un solo dato, opcional: ¿termina en una fecha?
// Lo leen las proyecciones (Mi futuro a 10 años) para no volver a preguntarlo.
import { tx } from "../lib/region.js";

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
            <select style={sel} value={String(finAnio)} onChange={(e) => onChange({ finAnio: e.target.value })}>{Array.from({ length: 16 }, (_, k) => String(hoy + k)).map((y) => <option key={y} value={y}>{y}</option>)}</select></div>
        </div>
        <div style={{ fontSize: 12, color: T.txt3, marginTop: 8 }}>{tx("Tus proyecciones (Mi futuro a 10 años) lo van a tener en cuenta solas: desde esa fecha deja de contar.", "Your projections (My 10-year future) will account for it automatically: it stops counting from that date.")}</div>
      </>)}
    </div>
  );
}

// 6-dic-2026 (Santiago: "después de poner todos sus ingresos o gastos, ¿en alguna parte hay un botón para un gasto futuro que está
// seguro que va a presentar? universidad de los hijos, aportes a pensión…"). El otro extremo: ¿cuándo empieza? Hoy (por defecto) o
// un año futuro. Si empieza después, no cuenta en el mes ni en el año actual; Mi futuro a 10 años lo pone en su año.
/** Normaliza lo que se guarda: { desdeAnio } solo si es un año futuro. */
export function inicioParaGuardar(form = {}) {
  const a = parseInt(form.desdeAnio, 10), hoy = new Date().getFullYear();
  return { desdeAnio: a > hoy ? a : undefined };
}

export function FechaInicio({ desdeAnio, onChange, tokens: T, que = "ingreso", desembolso = "", pagaGastos = [] }) {
  const hoy = new Date().getFullYear();
  const futuro = parseInt(desdeAnio, 10) > hoy;
  const chip = (on) => ({ flex: 1, padding: "9px 10px", borderRadius: 10, cursor: "pointer", fontSize: 13, fontWeight: 600, border: "1px solid " + (on ? T.green : T.border), background: on ? "rgba(0,200,5,0.1)" : "transparent", color: on ? T.green : T.txt2 });
  const sel = { width: "100%", background: T.bg3, border: "1px solid " + T.border, color: T.txt, padding: "10px 12px", borderRadius: 8, fontSize: 13, outline: "none" };
  return (
    <div style={{ gridColumn: "1/-1", background: T.bg3, borderRadius: 12, padding: "14px 16px" }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: T.txt2, marginBottom: 10 }}>{que === "gasto" ? tx("¿Desde cuándo pagas este gasto?", "When does this expense start?") : que === "deuda" ? tx("¿Ya la tienes o empieza en un año futuro?", "Do you already have it, or does it start in a future year?") : tx("¿Desde cuándo recibes este ingreso?", "When does this income start?")}</div>
      <div style={{ display: "flex", gap: 8, marginBottom: futuro ? 10 : 0 }}>
        <button type="button" style={chip(!futuro)} onClick={() => onChange({ desdeAnio: "" })}>{tx("Ya, desde este año", "Already, this year")}</button>
        <button type="button" style={chip(futuro)} onClick={() => { if (!futuro) onChange({ desdeAnio: String(hoy + 1) }); }}>{que === "gasto" ? tx("Empieza en un año futuro", "Starts in a future year") : tx("Empieza en un año futuro", "Starts in a future year")}</button>
      </div>
      {futuro && (<>
        <select style={sel} aria-label={tx("Año en que empieza", "Start year")} value={String(desdeAnio)} onChange={(e) => onChange({ desdeAnio: e.target.value })}>{Array.from({ length: 10 }, (_, k) => String(hoy + 1 + k)).map((y) => <option key={y} value={y}>{tx("Empieza en", "Starts in")} {y}</option>)}</select>
        {que === "deuda" && (pagaGastos.length
          ? <div style={{ fontSize: 12, color: T.txt2, marginTop: 10, lineHeight: 1.5 }}>{tx(`La plata de este crédito paga ${pagaGastos.join(", ")}: no entra a tu liquidez.`, `This loan pays for ${pagaGastos.join(", ")}: it doesn't go to your cash.`)}</div>
          : <div style={{ marginTop: 12 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: T.txt2, marginBottom: 8 }}>{tx("¿Qué haces con la plata del crédito?", "What do you do with the loan money?")}</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" style={chip(desembolso !== "liquidez")} onClick={() => onChange({ desembolso: "" })}>{tx("La uso en algo que ya anoté", "I use it on something already entered")}</button>
                <button type="button" style={chip(desembolso === "liquidez")} onClick={() => onChange({ desembolso: "liquidez" })}>{tx("Me la entregan: entra a mi liquidez", "I receive it: it goes to my cash")}</button>
              </div>
            </div>)}
        <div style={{ fontSize: 12, color: T.txt3, marginTop: 8 }}>{que === "deuda" ? (desembolso === "liquidez" && !pagaGastos.length ? tx("Hoy no cuenta. En Mi futuro a 10 años, ese año te llega la plata del crédito a tu liquidez (la repartes como cualquier plata del año) y desde ahí cuentan el saldo y la cuota.", "It doesn't count today. In My 10-year future, that year the loan money arrives as cash and its balance and payment count from then.") : tx("Por ejemplo, un crédito que vas a sacar. Hoy no cuenta; Mi futuro a 10 años la suma desde ese año: el saldo y su cuota. La plata del crédito no se suma como liquidez: se supone que se usa en lo que financia.", "E.g. a loan you'll take. It doesn't count today; My 10-year future adds its balance and payment from that year.")) : que === "gasto" ? tx("Por ejemplo, la universidad de un hijo. No cuenta en tu mes ni en tu año de hoy; Mi futuro a 10 años lo pone desde ese año. Si tiene fin, ponlo abajo.", "E.g. a child's college. It doesn't count today; My 10-year future adds it from that year.") : tx("Por ejemplo, una pensión. No cuenta en tu mes ni en tu año de hoy; Mi futuro a 10 años la pone desde ese año.", "E.g. a pension. It doesn't count today; My 10-year future adds it from that year.")}</div>
      </>)}
    </div>
  );
}
