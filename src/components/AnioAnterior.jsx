// ═══════════════════════════════════════════════════════════════════════════
// AnioAnterior — «Años anteriores · Resultado AAAA»: un año que ya pasó, como cerró y solo para ver.
//
// 1-ene-2027 (Santiago: «¿dónde queda entonces el año 2026 como histórico, como años pasados?»). La pantalla es la misma
// de «Resultado» (FlujoAnual) en su modo de año cerrado, pintada con la copia de ese año (lib/aniosAnteriores.js):
//   · si el año ya está guardado, con lo guardado: lo que se cambie en Mi dinero no lo mueve;
//   · si todavía no, con una copia automática del navegador (si existe) o con lo escrito hoy, para que la persona lo revise
//     y lo guarde. Lo que ve es exactamente lo que queda guardado.
//
// 2-ene-2027 (revisión independiente): una copia automática son los datos a una hora; no se sabe si es «el cierre». Por eso
// se dice el día y la hora de cada una (la última del año que pasó y la primera del año nuevo) y la persona escoge con cuál
// se arma el año. Una copia solo se usa para el año que lleva escrito, y el año guardado lleva su tasa del dólar.
// ═══════════════════════════════════════════════════════════════════════════

import { useMemo, useState } from "react";
import FlujoAnual from "./FlujoAnual.jsx";
import { tx, esEN, esUS, nombreMes } from "../lib/region.js";
import { MESES } from "../lib/flowHelpers.js";
import { fotoDelAnio, fotoGuardada, alGuardarFoto, esFotoDe, tasaDeFoto, fotoSinTasa, fotoTieneDolares } from "../lib/aniosAnteriores.js";
import { TRM_PROVISIONAL } from "../lib/trm.js";
import { useRole, guardEdit } from "../lib/RoleContext.jsx";
import { confirmar } from "../lib/dialogos.js";

const T = { card: "var(--fp-card)", linea: "var(--fp-line)", txt: "var(--fp-txt)", txt2: "var(--fp-txt2)", alerta: "rgba(245,181,68,0.45)" };

/** «1 de enero de 2027» a partir de una fecha local «2027-01-01» o de una fecha y hora ISO. */
export function fechaLarga(valor) {
  const s = String(valor || "");
  const soloDia = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const d = soloDia ? new Date(Number(soloDia[1]), Number(soloDia[2]) - 1, Number(soloDia[3])) : new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  const mes = d.getMonth() + 1;
  return esEN() ? `${nombreMes(mes)} ${d.getDate()}, ${d.getFullYear()}`
    : `${d.getDate()} de ${(MESES.find((m) => m.v === mes)?.l || "").toLowerCase()} de ${d.getFullYear()}`;
}

/** «3:05 p. m.» (hora local del equipo) a partir de una fecha y hora ISO. Los espacios no se parten al final del renglón. */
export function horaCorta(valor) {
  const d = new Date(String(valor || ""));
  if (Number.isNaN(d.getTime())) return "";
  const h = d.getHours(), min = String(d.getMinutes()).padStart(2, "0"), h12 = h % 12 || 12;
  return esEN() ? `${h12}:${min}\u00a0${h < 12 ? "AM" : "PM"}` : `${h12}:${min}\u00a0${h < 12 ? "a.\u00a0m." : "p.\u00a0m."}`;
}

/** «31 de diciembre de 2026, 3:05 p. m.»: el día y la hora de una copia automática. */
export function fechaYHora(valor) {
  const dia = fechaLarga(valor), hora = /T\d/.test(String(valor || "")) ? horaCorta(valor) : "";
  return dia && hora ? `${dia}, ${hora}` : dia;
}

/** Cierra la frase con punto, sin repetirlo si ya termina en uno («…3:05 p. m.» ya lo trae). */
const conPunto = (t) => (/\.$/.test(t) ? t : `${t}.`);

const enlace = { background: "none", border: "none", padding: 0, marginTop: 8, color: T.txt, textDecoration: "underline", fontSize: 13, cursor: "pointer", textAlign: "left", display: "block" };

/**
 * @param user          los datos de la persona, como están guardados (sin la lectura del año)
 * @param año           el año que se mira
 * @param trm           la tasa del dólar de hoy (para armar la vista con lo escrito hoy); 0 si hoy no hay
 * @param fotosDeCopia  { cierre, inicio }: las fotos armadas con las copias automáticas de ese año que tiene el navegador
 *                      (la última del año que pasó y la primera del año nuevo), o null
 * @param onGuardar     (foto) => void · guarda el año
 * @param onQuitar      () => void · quita lo guardado
 * @param seVuelveAArmar  ¿la app vuelve a armar este año si se quita lo guardado? Solo el año que acaba de pasar; uno más
 *                        viejo, al quitarlo, sale de «Años anteriores» para siempre (y la confirmación lo dice)
 */
export default function AnioAnterior({ user, año, trm = 0, fotosDeCopia = null, onGuardar = null, onQuitar = null, seVuelveAArmar = true }) {
  const { role } = useRole();
  const guardada = fotoGuardada(user, año);
  // Una copia solo vale para el año que lleva escrito (con la app abierta en el cambio de año podría llegar la de otro año).
  const cierre = fotosDeCopia && esFotoDe(fotosDeCopia.cierre, año) ? fotosDeCopia.cierre : null;
  const inicio = fotosDeCopia && esFotoDe(fotosDeCopia.inicio, año) ? fotosDeCopia.inicio : null;
  const [elegida, setElegida] = useState(null);
  // Con lo escrito hoy: se arma solo si hace falta (no hay nada guardado), igual que se armaría al guardar.
  const fotoHoy = useMemo(() => (guardada ? null : fotoDelAnio(user, año, { trm })), [guardada, user, año, trm]);
  const fuentes = { cierre, inicio, hoy: fotoHoy };
  // Sin escoger: la última copia del año que pasó; si no hay, la primera del año nuevo; si no hay ninguna, lo escrito hoy.
  const fuente = guardada ? "guardado" : (elegida && fuentes[elegida] ? elegida : cierre ? "cierre" : inicio ? "inicio" : "hoy");
  const vista = guardada || fuentes[fuente];
  if (!vista) return null;

  // Con montos en dólares y sin tasa del dólar no se guarda: quedaría convertido con una tasa que no es de verdad.
  const sinTasa = !guardada && fotoSinTasa(vista);
  // Lo que se ve tiene que ser una copia sana de ESTE año para poder guardarse (con un dato dañado en Mi dinero no lo es):
  // si no, no se ofrece el botón y se dice, en vez de un botón que no hace nada.
  const guardable = guardada || esFotoDe(vista, año);
  const guardar = () => { if (onGuardar && !sinTasa && guardable && guardEdit(role)) onGuardar(alGuardarFoto(vista)); };
  const quitar = async () => {
    if (!onQuitar || !guardEdit(role)) return;
    const ok = await confirmar(seVuelveAArmar
      ? tx(`¿Quitar lo guardado de ${año}? El año deja de estar fijo hasta que lo guardes otra vez.`,
        `Remove the saved copy of ${año}? The year stops being fixed until you save it again.`)
      : tx(`¿Quitar lo guardado de ${año}? Se borra de «Años anteriores» y no se puede volver a armar: la app solo arma el año que acaba de pasar.`,
        `Remove the saved copy of ${año}? It is deleted from “Past years” and cannot be rebuilt: the app only builds the year that just ended.`));
    if (ok) onQuitar();
  };

  const origen = (f) => (f.copiaDel
    ? conPunto(tx(`Sale de la copia automática de tus datos del ${fechaYHora(f.copiaDel)}`, `It comes from the automatic copy of your data from ${fechaYHora(f.copiaDel)}`))
    : tx("Sale de lo que estaba escrito en Mi dinero ese día.", "It comes from what was in My money that day."));
  const verCon = (cual) => {
    if (cual === fuente || !fuentes[cual]) return null;
    const rotulo = cual === "hoy" ? tx("Verlo con lo que está escrito hoy en Mi dinero", "See it with what is in My money today")
      : tx(`Verlo con la copia del ${fechaYHora(fuentes[cual].copiaDel)}`, `See it with the copy from ${fechaYHora(fuentes[cual].copiaDel)}`);
    return <button key={cual} type="button" data-testid={`anio-anterior-ver-${cual}`} style={enlace} onClick={() => setElegida(cual)}>{rotulo}</button>;
  };

  let titulo, texto, mas = null;
  if (guardada) {
    titulo = tx(`Guardado el ${fechaLarga(guardada.guardadoEl)} · solo para ver`, `Saved on ${fechaLarga(guardada.guardadoEl)} · view only`);
    // Se guardó con lo escrito ese día (por ejemplo, desde otro equipo) y este navegador sí tiene una copia: se dice.
    const copiaAqui = !guardada.copiaDel ? (cierre || inicio) : null;
    texto = <>{tx("Lo que cambies ahora en Mi dinero no mueve este año.", "What you change now in My money does not move this year.")} {origen(guardada)}
      {copiaAqui ? <span data-testid="anio-anterior-copia-sin-usar"> {tx(`En este navegador hay una copia automática de tus datos del ${fechaYHora(copiaAqui.copiaDel)}: para usarla, quita lo guardado y guárdalo de nuevo.`,
        `This browser has an automatic copy of your data from ${fechaYHora(copiaAqui.copiaDel)}: to use it, remove the saved copy and save it again.`)}</span> : null}</>;
    mas = onQuitar ? <button type="button" data-testid="anio-anterior-quitar" style={enlace} onClick={quitar}>{tx("Quitar lo guardado", "Remove the saved copy")}</button> : null;
  } else {
    titulo = tx(`${año} todavía no está guardado`, `${año} is not saved yet`);
    // Se dice el plazo: pasado el año siguiente, este año ya no se ofrece para guardar.
    const revisalo = tx(`Revísalo: cuando lo guardes, queda fijo. Se puede guardar hasta que termine ${año + 1}.`, `Review it: once you save it, it stays fixed. It can be saved until ${año + 1} ends.`);
    // Con lo escrito hoy siempre se advierte: un monto cambiado o una deuda pagada este año salen aquí con el cambio.
    const conLoDeHoy = tx(`Lo que ves se arma con lo que tienes escrito hoy en Mi dinero, contando solo lo de ${año}. Si ya cambiaste algo este año, aquí sale con el cambio. ${revisalo}`,
      `What you see is built from what is in My money today, counting only ${año}. If you already changed something this year, it shows here with the change. ${revisalo}`);
    if (fuente === "cierre") {
      texto = tx(`Lo que ves sale de la copia automática de tus datos del ${fechaYHora(cierre.copiaDel)}: lo que cambiaste después de esa hora no está. ${revisalo}`,
        `What you see comes from the automatic copy of your data from ${fechaYHora(cierre.copiaDel)}: what you changed after that time is not in it. ${revisalo}`);
    } else if (fuente === "inicio") {
      texto = tx(`Lo que ves sale de la copia automática de tus datos del ${fechaYHora(inicio.copiaDel)}: trae lo que tenías escrito hasta esa hora; si ya habías cambiado algo para ${año + 1}, aquí sale con el cambio. ${revisalo}`,
        `What you see comes from the automatic copy of your data from ${fechaYHora(inicio.copiaDel)}: it has what you had written up to that time; if you had already changed something for ${año + 1}, it shows here with the change. ${revisalo}`);
    } else {
      texto = conLoDeHoy;
    }
    mas = <>{["cierre", "inicio", "hoy"].map(verCon)}</>;
  }

  // Con qué tasa quedó pasado a pesos lo que está en dólares: arriba de la pantalla se ve la tasa de hoy, y la del año
  // guardado (o la de la copia) puede ser otra.
  const tasa = tasaDeFoto(vista);
  const conQueTasa = tasa > 0 && !esUS() && fotoTieneDolares(vista)
    ? tx(`Lo que está en dólares va pasado a pesos a $${tasa.toLocaleString("es-CO", { maximumFractionDigits: 2 })} por dólar.`,
      `Amounts in dollars are converted to pesos at $${tasa.toLocaleString("en-US", { maximumFractionDigits: 2 })} per dollar.`)
    : null;

  const aviso = (
    <div data-testid="anio-anterior-aviso" data-estado={fuente}
      style={{ background: T.card, border: `1px solid ${guardada ? T.linea : T.alerta}`, borderRadius: 12, padding: "clamp(16px, 4vw, 20px) clamp(16px, 4vw, 24px)", marginBottom: 20, display: "flex", gap: "12px 24px", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 420px", minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: T.txt }}>{titulo}</div>
        <div style={{ fontSize: 13, color: T.txt2, marginTop: 6, lineHeight: 1.5 }}>{texto}</div>
        {conQueTasa ? <div data-testid="anio-anterior-tasa" style={{ fontSize: 13, color: T.txt2, marginTop: 6, lineHeight: 1.5 }}>{conQueTasa}</div> : null}
        {sinTasa ? (
          <div data-testid="anio-anterior-sin-tasa" style={{ fontSize: 13, color: "var(--fp-alerta)", marginTop: 6, lineHeight: 1.5 }}>
            {tx(`Tienes montos en dólares y todavía no cargó la tasa del dólar: ${año} se puede guardar cuando cargue, para que quede con una tasa de verdad.`,
              `You have amounts in dollars and the exchange rate has not loaded yet: ${año} can be saved once it loads, so it keeps a real rate.`)}
          </div>
        ) : null}
        {!guardable ? (
          <div data-testid="anio-anterior-no-guardable" style={{ fontSize: 13, color: "var(--fp-alerta)", marginTop: 6, lineHeight: 1.5 }}>
            {tx(`${año} no se puede guardar así: en Mi dinero hay un dato con una forma que la app no reconoce.`,
              `${año} cannot be saved like this: something in My money has a shape the app does not recognize.`)}
          </div>
        ) : null}
        {mas}
      </div>
      {!guardada && onGuardar && !sinTasa && guardable && (
        <button type="button" data-testid="anio-anterior-guardar" onClick={guardar}
          style={{ padding: "10px 14px", borderRadius: 8, border: "1px solid #00c805", background: "#00c805", color: "#000", cursor: "pointer", fontSize: 14, fontWeight: 600, whiteSpace: "nowrap" }}>
          {tx(`Guardar ${año} como quedó`, `Save ${año} as it ended`)}
        </button>
      )}
    </div>
  );

  // La tasa es la de la foto: una guardada nunca se convierte con la de hoy. Una foto sin tasa o no tiene montos en dólares
  // (la tasa no entra en ninguna cuenta) o todavía no se puede guardar: mientras tanto se ve como se ve «Resultado» cuando
  // no ha cargado la tasa, con el respaldo provisional.
  return <FlujoAnual user={vista.datos} trm={tasaDeFoto(vista) || TRM_PROVISIONAL} añoFijo={año} impuestoFijo={vista.impuesto} cabeza={aviso} />;
}
