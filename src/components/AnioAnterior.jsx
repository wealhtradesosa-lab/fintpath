// ═══════════════════════════════════════════════════════════════════════════
// AnioAnterior — «Años anteriores · Resultado AAAA»: un año que ya pasó, como cerró y solo para ver.
//
// 1-ene-2027 (Santiago: «¿dónde queda entonces el año 2026 como histórico, como años pasados?»). La pantalla es la misma
// de «Resultado» (FlujoAnual) en su modo de año cerrado, pintada con la copia de ese año (lib/aniosAnteriores.js):
//   · si el año ya está guardado, con lo guardado: lo que se cambie en Mi dinero no lo mueve;
//   · si todavía no, con la copia automática del navegador de ese año (si existe) o con lo escrito hoy, para que la
//     persona lo revise y lo guarde. Lo que ve es exactamente lo que queda guardado.
// ═══════════════════════════════════════════════════════════════════════════

import { useMemo, useState } from "react";
import FlujoAnual from "./FlujoAnual.jsx";
import { tx, esEN, nombreMes } from "../lib/region.js";
import { MESES } from "../lib/flowHelpers.js";
import { fotoDelAnio, fotoGuardada, alGuardarFoto } from "../lib/aniosAnteriores.js";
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

const enlace = { background: "none", border: "none", padding: 0, marginTop: 8, color: T.txt, textDecoration: "underline", fontSize: 13, cursor: "pointer", textAlign: "left" };

/**
 * @param user         los datos de la persona, como están guardados (sin la lectura del año)
 * @param año          el año que se mira
 * @param trm          la TRM de hoy (para armar la vista con lo escrito hoy)
 * @param fotoDeCopia  la foto armada con la copia automática de ese año, si el navegador la tiene
 * @param onGuardar    (foto) => void · guarda el año
 * @param onQuitar     () => void · quita lo guardado
 */
export default function AnioAnterior({ user, año, trm = 0, fotoDeCopia = null, onGuardar = null, onQuitar = null }) {
  const { role } = useRole();
  const guardada = fotoGuardada(user, año);
  const [verHoy, setVerHoy] = useState(false);
  // Con lo escrito hoy: se arma solo si hace falta (no hay nada guardado), igual que se armaría al guardar.
  const fotoHoy = useMemo(() => (guardada ? null : fotoDelAnio(user, año, { trm })), [guardada, user, año, trm]);
  const deCopia = !guardada && !!fotoDeCopia && !verHoy;
  const vista = guardada || (deCopia ? fotoDeCopia : fotoHoy);
  if (!vista) return null;

  const guardar = () => { if (onGuardar && guardEdit(role)) onGuardar(alGuardarFoto(vista)); };
  const quitar = async () => {
    if (!onQuitar || !guardEdit(role)) return;
    const ok = await confirmar(tx(`¿Quitar lo guardado de ${año}? El año deja de estar fijo: vuelve a armarse con lo que haya escrito en Mi dinero hasta que lo guardes otra vez.`,
      `Remove the saved copy of ${año}? The year stops being fixed: it is rebuilt from what is in My money until you save it again.`));
    if (ok) onQuitar();
  };

  const origen = (f) => (f.copiaDel
    ? tx(`Sale de la copia automática de tus datos del ${fechaLarga(f.copiaDel)}.`, `It comes from the automatic copy of your data from ${fechaLarga(f.copiaDel)}.`)
    : tx("Sale de lo que estaba escrito en Mi dinero ese día.", "It comes from what was in My money that day."));

  let titulo, texto, mas = null;
  if (guardada) {
    titulo = tx(`Guardado el ${fechaLarga(guardada.guardadoEl)} · solo para ver`, `Saved on ${fechaLarga(guardada.guardadoEl)} · view only`);
    // Se guardó con lo escrito ese día (por ejemplo, desde otro equipo) y este navegador sí tiene la copia del cierre: se dice.
    const copiaSinUsar = !!fotoDeCopia && !guardada.copiaDel;
    texto = <>{tx("Lo que cambies ahora en Mi dinero no mueve este año.", "What you change now in My money does not move this year.")} {origen(guardada)}
      {copiaSinUsar ? <span data-testid="anio-anterior-copia-sin-usar"> {tx(`En este navegador hay una copia automática de tus datos del ${fechaLarga(fotoDeCopia.copiaDel)}: para usarla, quita lo guardado y guárdalo de nuevo.`,
        `This browser has an automatic copy of your data from ${fechaLarga(fotoDeCopia.copiaDel)}: to use it, remove the saved copy and save it again.`)}</span> : null}</>;
    mas = onQuitar ? <button type="button" data-testid="anio-anterior-quitar" style={enlace} onClick={quitar}>{tx("Quitar lo guardado", "Remove the saved copy")}</button> : null;
  } else {
    titulo = tx(`${año} todavía no está guardado`, `${año} is not saved yet`);
    if (deCopia) {
      texto = tx(`Lo que ves sale de la copia automática de tus datos del ${fechaLarga(fotoDeCopia.copiaDel)}: así estaba tu ${año} antes de los cambios de este año. Revísalo. Cuando lo guardes, queda fijo.`,
        `What you see comes from the automatic copy of your data from ${fechaLarga(fotoDeCopia.copiaDel)}: that is how your ${año} was before this year's changes. Review it. Once you save it, it stays fixed.`);
      mas = <button type="button" data-testid="anio-anterior-ver-hoy" style={enlace} onClick={() => setVerHoy(true)}>{tx("Verlo con lo que está escrito hoy en Mi dinero", "See it with what is in My money today")}</button>;
    } else if (fotoDeCopia) {
      texto = tx(`Lo que ves se arma con lo que tienes escrito hoy en Mi dinero, contando solo lo de ${año}. Si ya cambiaste algo para este año, aquí sale con el cambio.`,
        `What you see is built from what is in My money today, counting only ${año}. If you already changed something for this year, it shows here with the change.`);
      mas = <button type="button" data-testid="anio-anterior-ver-copia" style={enlace} onClick={() => setVerHoy(false)}>{tx(`Volver a la copia del ${fechaLarga(fotoDeCopia.copiaDel)}`, `Back to the copy from ${fechaLarga(fotoDeCopia.copiaDel)}`)}</button>;
    } else {
      texto = tx(`Hoy se arma con lo que tienes escrito en Mi dinero, contando solo lo de ${año}. Revísalo. Cuando lo guardes, queda fijo.`,
        `Today it is built from what is in My money, counting only ${año}. Review it. Once you save it, it stays fixed.`);
    }
  }

  const aviso = (
    <div data-testid="anio-anterior-aviso" data-estado={guardada ? "guardado" : deCopia ? "copia" : "hoy"}
      style={{ background: T.card, border: `1px solid ${guardada ? T.linea : T.alerta}`, borderRadius: 12, padding: "clamp(16px, 4vw, 20px) clamp(16px, 4vw, 24px)", marginBottom: 20, display: "flex", gap: "12px 24px", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 420px", minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 600, color: T.txt }}>{titulo}</div>
        <div style={{ fontSize: 13, color: T.txt2, marginTop: 6, lineHeight: 1.5 }}>{texto}</div>
        {mas}
      </div>
      {!guardada && onGuardar && (
        <button type="button" data-testid="anio-anterior-guardar" onClick={guardar}
          style={{ padding: "10px 14px", borderRadius: 8, border: "1px solid #00c805", background: "#00c805", color: "#000", cursor: "pointer", fontSize: 14, fontWeight: 600, whiteSpace: "nowrap" }}>
          {tx(`Guardar ${año} como quedó`, `Save ${año} as it ended`)}
        </button>
      )}
    </div>
  );

  return <FlujoAnual user={vista.datos} trm={vista.trm || trm || 4200} añoFijo={año} impuestoFijo={vista.impuesto} cabeza={aviso} />;
}
