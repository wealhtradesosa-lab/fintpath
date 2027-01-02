// ═══════════════════════════════════════════════════════════════════════════
// FINPATHIA · Ajusta el año entrante, paso a paso
//
// 29-dic-2026 (Santiago: «necesito un trabajo de experto en UX, que sea lógico y fluido el proceso… el objetivo es tener
// la posibilidad de crear el escenario que se viene a un año futuro»; «cada año cambian cosas: se venden activos o no; si
// se venden quedan recursos y se pagan deudas o se invierte en inversiones actuales o se crean nuevas; si estas se crean
// se deben ver como nuevas en ese nuevo panorama; una venta trae que se deje de recibir ingresos o de pagar deudas o
// gastos; también en un año algunas cosas se modifican o cambian. Por favor lógica»; «se hace difícil diferenciar por
// grupos o bloques, todo se ve igual… no hay jerarquías claras»).
//
// Tres pasos, en el orden en que se piensa el año (el cuarto, el resultado, lo pinta SimuladorFuturo):
//   1 · Lo que tienes          → lo que vendes, lo nuevo que creas y lo que sigues teniendo, cada activo con lo suyo.
//   2 · Tu capital             → lo que queda de las ventas y qué haces con él, cada cosa en su mes.
//   3 · Lo demás que cambia    → lo que no está conectado a un activo, y lo nuevo.
//
// Jerarquía (sistema de diseño): título de sección 20/600 fuera de las tarjetas («Lo que vendes en 2027»); título de
// tarjeta 15/600 (un activo, un grupo); renglón 15/400. Se abre un bloque a la vez; el abierto lleva borde fuerte y su
// encabezado se queda arriba al bajar.
//
// Reglas de la pantalla:
//   · Cada renglón va en una línea con un solo botón «Cambiar»; un solo editor para todo («¿Qué pasa con esto en 2027?»).
//   · «Guardar» es solo del escenario (la barra de arriba y la tira de abajo, en SimuladorFuturo). Aquí los botones dicen
//     la acción («Aplicar el cambio», «Confirmar la venta», «Pagar esta deuda»…), para que nadie crea que ya guardó.
//   · El blanco lleno es solo del botón principal; lo «elegido» va con borde y relleno tenue.
//   · Los totales dicen primero «al mes» (o «en promedio … al mes» si los meses no son iguales) y después el año.
//   · Conectar algo a un activo SÍ cambia los datos del usuario: va aparte, con su botón y dicho con esas palabras.
// Este archivo solo pinta: las cuentas vienen de SimuladorFuturo (aplicarCambios) y de lib/ventaEnAnio.js.
// ═══════════════════════════════════════════════════════════════════════════
import { useState, useRef, useEffect } from "react";
import { ChevronRight, ChevronDown, Plus } from "lucide-react";
import { tx, esEN, plata, miles, nombreMes } from "../lib/region.js";
import { C, R } from "../lib/designTokens";
import { soloDigitos, aNumero, pctNum, montoUso, rentaUso, pagaCompleta, mesRenta, resumenCapital, hiloCapital, cuentaDeVenta, pendienteDeDeuda } from "../lib/ventaEnAnio.js";
import { cambioViejo, tieneCambio, cuentaCambios } from "../lib/escenariosAnio.js";

const mesL = (m) => (m >= 1 && m <= 12 ? nombreMes(m) : "");
// Mes dentro de una frase: en español en minúscula («desde marzo»).
const mesF = (m) => (esEN() ? mesL(m) : mesL(m).toLowerCase());
// Mes corto para rangos: «mar», «dic».
const mesC = (m) => { const t = nombreMes(m, true).slice(0, 3); return esEN() ? t : t.toLowerCase(); };
const suma = (a) => (a || []).reduce((x, y) => x + (Number(y) || 0), 0);
const ceros = () => Array.from({ length: 12 }, () => 0);
const uidU = () => "u_" + Math.random().toString(36).slice(2, 10);
// Lo que se escribe en el formulario llega como texto: el capital puede traer puntos de miles y la tasa, coma decimal («10,5»).
const rentaDe = (cap, tasa, modo) => { const c = aNumero(cap), t = pctNum(tasa); return c > 0 && t > 0 ? Math.round(modo === "mensual" ? c * t / 100 : c * t / 100 / 12) : 0; };
const SIGNO = { ing: 1, gas: -1, deu: -1 };

/** «a, b y c». Con «e» cuando lo último empieza por el sonido «i»: «pagar el crédito e invertirle…» (no «y invertirle»). */
export const enListaConY = (l = []) => (l.length > 1
  ? `${l.slice(0, -1).join(", ")} ${tx(/^(i|hi(?!e))/i.test(String(l[l.length - 1]).trim()) ? "e" : "y", "and")} ${l[l.length - 1]}`
  : l[0] || "");

/** En qué meses cuenta un renglón, dicho corto: «mar–dic», «jun», «5 meses» (salteados), o "" si son los 12 o ninguno. */
export function periodoDe(meses = []) {
  const idx = (meses || []).map((x, i) => (x > 0.5 ? i + 1 : 0)).filter(Boolean);
  if (!idx.length || idx.length === 12) return "";
  if (idx.length === 1) return mesC(idx[0]);
  return idx[idx.length - 1] - idx[0] + 1 === idx.length ? `${mesC(idx[0])}–${mesC(idx[idx.length - 1])}` : tx(`${idx.length} meses`, `${idx.length} mo`);
}
/** El total de un grupo de renglones: lo del año y si los 12 meses son iguales (si no, «al mes» es un promedio y se dice). */
export function totalDe(rows = [], signo = () => 1) {
  const pm = ceros().map((_, i) => rows.reduce((t, f) => t + signo(f) * (Number((f.meses || [])[i]) || 0), 0));
  return { anual: suma(pm), parejo: Math.max(...pm) - Math.min(...pm) < 1 };
}

// ─── Estilos (sistema de diseño: Inter, sin mayúsculas sostenidas, cifras en Texto 1) ───
const E = {
  tarjeta: { background: C.surface, border: `1px solid ${C.border}`, borderRadius: R.lg, padding: "clamp(16px, 4vw, 24px)", marginBottom: 16 },
  paso: { fontSize: 13, color: C.muted, fontWeight: 600, marginBottom: 2 },
  pregunta: { fontSize: 15, fontWeight: 600, color: C.text, margin: 0, lineHeight: 1.35 },
  sub: { fontSize: 13, color: C.muted, lineHeight: 1.5, margin: "2px 0 0", maxWidth: 760 },
  seccion: { fontSize: 20, fontWeight: 600, color: C.text, letterSpacing: "-0.01em", margin: 0, lineHeight: 1.25 },
  nombre: { fontSize: 15, fontWeight: 600, color: C.text, lineHeight: 1.35 },
  texto: { fontSize: 15, color: C.text, lineHeight: 1.4 },
  nota: { fontSize: 13, color: C.muted, lineHeight: 1.5 },
  chico: { fontSize: 12, color: C.muted, lineHeight: 1.45 },
  etiqueta: { fontSize: 13, fontWeight: 600, color: C.muted },
  cifra: { fontSize: 15, fontWeight: 600, color: C.text, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
  campo: { background: C.raised, border: `1px solid ${C.borderStrong}`, borderRadius: R.md, color: C.text, padding: "10px 12px", fontSize: 15, width: "100%", boxSizing: "border-box", minHeight: 42 },
  principal: { background: C.ok, color: "#000", border: "1px solid transparent", borderRadius: R.md, padding: "10px 18px", fontSize: 14, fontWeight: 600, cursor: "pointer", minHeight: 42 },
  // 29-dic-2026 (Santiago, con captura: «lo de pagar una deuda uno no sabe que es botón»). Un botón secundario era un recuadro
  // de línea delgada, igual a una caja de cifras. Ahora todo botón lleva relleno; las cajas de datos no llevan borde de botón.
  secundario: { background: "rgba(var(--fp-ink),0.1)", color: C.text, border: "1px solid rgba(var(--fp-ink),0.28)", borderRadius: R.md, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer", minHeight: 36, whiteSpace: "nowrap" },
  // Las tres decisiones con el capital: botones grandes, con «+», llenos mientras quede capital por usar.
  accion: (lleno) => ({ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: R.md, padding: "12px 18px", fontSize: 15, fontWeight: 600, cursor: "pointer", minHeight: 48, whiteSpace: "nowrap",
    ...(lleno ? { background: C.ok, color: "#000", border: "1px solid transparent" } : { background: "rgba(var(--fp-ink),0.1)", color: C.text, border: "1px solid rgba(var(--fp-ink),0.28)" }) }),
  enlace: { background: "none", border: "none", color: C.text, textDecoration: "underline", cursor: "pointer", fontSize: 13, padding: "4px 0", fontWeight: 500 },
  marca: { fontSize: 12, fontWeight: 600, marginLeft: 8, padding: "2px 8px", borderRadius: R.pill, border: `1px solid ${C.borderStrong}`, color: C.muted, whiteSpace: "nowrap" },
  // Los formularios ocupan el ancho de su tarjeta; los campos no se estiran: columnas de unos 280 px (una sola en el celular)
  // y los botones contra el borde derecho, en la misma columna del «Cambiar» que se acaba de tocar.
  panel: { marginTop: 12, padding: 16, borderRadius: R.md, border: `1px solid ${C.borderStrong}`, background: C.raised, display: "flex", flexDirection: "column", gap: 14, boxSizing: "border-box", scrollMarginTop: 132, scrollMarginBottom: 96 },
  rejilla: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))", gap: 12, alignItems: "start" },
  pie: { display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" },
  linea: { borderTop: `1px solid ${C.border}` },
  // Cada activo y cada grupo es un bloque aparte: tarjeta con su encabezado. El abierto se marca con borde fuerte y su
  // encabezado se queda arriba mientras bajas por lo suyo, para saber siempre en cuál estás.
  bloque: (abierto) => ({ background: C.surface, border: `1px solid ${abierto ? C.text : C.border}`, borderRadius: R.lg, marginBottom: 12 }),
  // `fuerte`: el encabezado va resaltado aunque el bloque esté cerrado (un activo que vendes se distingue de los que siguen).
  bloqueCabeza: (abierto, fuerte = false) => ({ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "14px 16px", background: abierto || fuerte ? C.raised : C.surface,
    borderTopLeftRadius: R.lg, borderTopRightRadius: R.lg, borderBottomLeftRadius: abierto ? 0 : R.lg, borderBottomRightRadius: abierto ? 0 : R.lg,
    borderBottomWidth: 1, borderBottomStyle: "solid", borderBottomColor: abierto ? C.border : "transparent", ...(abierto ? { position: "sticky", top: 52, zIndex: 5 } : {}) }),
  bloqueCuerpo: { padding: "4px 16px 16px" },
};

// ─── Piezas de formulario ───
/**
 * El recuadro de un formulario. Se abre donde se tocó y, si no cabe en la pantalla, la página se mueve lo justo para verlo
 * completo (29-dic-2026, Santiago: «es un proceso que sube, baja…»: nada se abre lejos de donde uno está).
 */
function Panel({ estilo, children, ...resto }) {
  const ref = useRef(null);
  useEffect(() => { const el = ref.current; if (el && typeof el.scrollIntoView === "function") el.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, []);
  return <div ref={ref} style={{ ...E.panel, ...(estilo || {}) }} {...resto}>{children}</div>;
}
/** Un campo con su pregunta arriba. `ancho`: ocupa la fila entera (nombres largos), sin pasar de dos columnas. */
function Campo({ etiqueta, nota, ancho, children }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0, ...(ancho ? { gridColumn: "1 / -1", maxWidth: 572 } : {}) }}>
      <span style={E.etiqueta}>{etiqueta}</span>
      {children}
      {nota ? <span style={E.chico}>{nota}</span> : null}
    </label>
  );
}
/** El signo que dice qué se escribe en el campo: «$» a la izquierda en los de plata, «%» a la derecha en los de porcentaje. */
const signo = (lado) => ({ position: "absolute", top: "50%", transform: "translateY(-50%)", [lado]: 12, color: C.muted, fontSize: 15, pointerEvents: "none" });
/** Monto con «$» y separador de miles mientras se escribe. */
function CampoPlata({ valor, onChange, placeholder, etiquetaAria, autoFocus }) {
  const d = typeof valor === "number" ? String(Math.round(valor)) : soloDigitos(valor);
  return (
    <span style={{ position: "relative", display: "block" }}>
      <span aria-hidden="true" style={signo("left")}>$</span>
      <input style={{ ...E.campo, paddingLeft: 26 }} inputMode="numeric" autoFocus={autoFocus} aria-label={etiquetaAria} placeholder={placeholder} value={d ? miles(Number(d)) : ""} onChange={(e) => onChange(soloDigitos(e.target.value))} />
    </span>
  );
}
/** Porcentaje, con «%» a la vista. Acepta coma decimal. */
function CampoPct({ valor, onChange, placeholder, etiquetaAria }) {
  return (
    <span style={{ position: "relative", display: "block" }}>
      <input style={{ ...E.campo, paddingRight: 30 }} inputMode="decimal" aria-label={etiquetaAria} placeholder={placeholder} value={valor ?? ""} onChange={(e) => onChange(e.target.value)} />
      <span aria-hidden="true" style={signo("right")}>%</span>
    </span>
  );
}
function SelMes({ valor, onChange, desde = 1, hasta = 12 }) {
  const lista = Array.from({ length: Math.max(0, hasta - desde + 1) }, (_, i) => desde + i);
  return <select style={E.campo} value={valor} onChange={(e) => onChange(Number(e.target.value))}>{lista.map((m) => <option key={m} value={m}>{mesL(m)}</option>)}</select>;
}
/** Opciones excluyentes en línea. La elegida va con borde y relleno tenue: el blanco lleno es solo del botón principal. */
function Opciones({ valor, opciones, onChange, etiqueta, juntoACampo = false }) {
  return (
    <div role="group" aria-label={etiqueta} style={{ display: "flex", gap: 6, flexWrap: juntoACampo ? "nowrap" : "wrap", flexShrink: 0 }}>
      {opciones.map(([v, l]) => {
        const on = valor === v;
        return <button key={String(v)} type="button" aria-pressed={on} onClick={() => onChange(v)} style={{ padding: juntoACampo ? "8px 12px" : "8px 14px", borderRadius: juntoACampo ? R.md : R.pill, fontSize: 13, cursor: "pointer", minHeight: juntoACampo ? 42 : 36, whiteSpace: "nowrap", border: `1px solid ${on ? C.text : C.borderStrong}`, background: on ? C.borderStrong : "transparent", color: C.text, fontWeight: on ? 600 : 400 }}>{l}</button>;
      })}
    </div>
  );
}
/** El botón es la zona de toque (en el celular todo botón mide al menos 40 px de alto); el interruptor se dibuja adentro. */
function Interruptor({ on, onClick, titulo }) {
  return (
    <button type="button" role="switch" aria-checked={!!on} onClick={onClick} title={titulo} aria-label={titulo}
      style={{ background: "none", border: "none", cursor: "pointer", padding: "6px 0", flexShrink: 0, display: "flex", alignItems: "center" }}>
      {/* Sin «padding: 2px» en la pista: tema.css vuelve neutras las pastillas (999px + 2px) y el verde de «prendido» se perdería. */}
      <span style={{ width: 36, height: 22, borderRadius: R.pill, background: on ? C.ok : C.borderStrong, display: "flex", alignItems: "center", justifyContent: on ? "flex-end" : "flex-start" }}>
        <span style={{ width: 18, height: 18, borderRadius: R.pill, background: "#fff", display: "block", margin: "0 2px" }} />
      </span>
    </button>
  );
}
/** Los 12 meses como una barra de segmentos (no son botones): lleno = ese mes cuenta. */
function TiraMeses({ meses }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(12, minmax(0, 1fr))", gap: 4, maxWidth: 432 }} aria-hidden="true">
      {(meses || ceros()).map((v, i) => {
        const on = v > 0.5;
        return (
          <span key={i} title={`${mesL(i + 1)}: ${plata(v)}`} style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: "center" }}>
            <span style={{ display: "block", width: "100%", height: 6, borderRadius: R.sm, background: on ? C.text : C.borderStrong }} />
            <span style={{ fontSize: 11, color: on ? C.text : C.muted }}>{mesC(i + 1)}</span>
          </span>
        );
      })}
    </div>
  );
}

/**
 * El capital de las ventas mes a mes: cuándo llega, en qué lo usas y cuánto va quedando.
 * Con `onCambiar`/`onQuitar` cada decisión trae sus botones (paso 2); sin ellos es solo lectura (resultado).
 * `formularioDe(uso)` devuelve el formulario de la decisión que se está cambiando: se pinta debajo de su renglón, no en otra
 * parte de la página.
 * La fila es una rejilla con clases de tema.css: en ancho, una línea; en el celular, mes y monto arriba y lo demás debajo.
 */
export function TablaCapital({ ventas = [], usos = [], cfg = {}, año, onCambiar = null, onQuitar = null, onPagaDesde = null, formularioDe = null }) {
  const hilo = hiloCapital(ventas, usos, cfg);
  if (!hilo.length) return null;
  const cap = resumenCapital(ventas, usos, cfg);
  const queHace = (e) => {
    if (e.tipo === "llega") return e.liquidez ? tx(`Pasa a tu capital: ${e.nombre}`, `Moves into your capital: ${e.nombre}`) : tx(`Te llega la venta de ${e.nombre}`, `Sale of ${e.nombre} comes in`);
    if (e.tipo === "vence") return tx(`Vence ${e.nombre}: te devuelven su valor`, `${e.nombre} matures`);
    const u = e.uso || {};
    if (e.tipo === "deuda") {
      // Varios abonos a la misma deuda se suman: el que completa el saldo la deja pagada.
      const falta = Math.max(0, (Number(u.saldo) || 0) - (Number(u.abonadoAntes) || 0) - (Number(u.monto) || 0));
      return pagaCompleta(u)
        ? tx(`${Number(u.abonadoAntes) > 0 ? "Terminas de pagar" : "Pagas"} ${e.nombre}. Su cuota deja de salir desde ${mesF(e.mes)}.`, `You pay off ${e.nombre}. Its payment stops from ${mesL(e.mes)}.`)
        : tx(`Abonas a ${e.nombre}. Te faltan ${plata(falta)} para pagarla: la cuota sigue igual.`, `Partial payment to ${e.nombre} (${plata(falta)} still owed): the payment stays the same.`);
    }
    const renta = Number(u.renta) > 0 ? tx(` Te paga ${plata(u.renta)} al mes desde ${mesF(mesRenta(u))}.`, ` Pays you ${plata(u.renta)}/mo from ${mesL(mesRenta(u))}.`) : tx(" No le pusiste renta.", " No income set.");
    return e.tipo === "aporta" ? tx(`Inviertes más en ${e.nombre}.${renta}`, `You invest more in ${e.nombre}.${renta}`) : tx(`Creas la inversión ${e.nombre}.${renta}`, `You create the investment ${e.nombre}.${renta}`);
  };
  return (
    <div data-testid="tabla-capital">
      {hilo.map((e, i) => {
        const form = e.uso && formularioDe ? formularioDe(e.uso) : null;
        return (
          <div key={e.uso ? e.uso.id : `v${i}`} style={i ? E.linea : undefined}>
            <div className="fp-capital-fila" style={{ padding: "10px 0" }}>
              <span className="fp-cf-mes" style={E.nombre}>{mesL(e.mes)}</span>
              <span className="fp-cf-txt" style={{ ...E.texto, minWidth: 0 }}>{queHace(e)}</span>
              {/* Lo que entra va en verde (sube); lo que sale y los saldos, en el color del texto. */}
              <span className="fp-cf-monto" style={{ ...E.cifra, color: e.monto >= 0 ? C.ok : C.text, textAlign: "right" }}>{e.monto >= 0 ? "+" : ""}{plata(e.monto)}</span>
              <span className="fp-cf-queda" style={{ ...E.chico, color: e.saldo < -0.5 ? C.danger : C.muted }}>{e.saldo < -0.5 ? tx(`te faltan ${plata(-e.saldo)}`, `short ${plata(-e.saldo)}`) : tx(`te quedan ${plata(e.saldo)}`, `${plata(e.saldo)} left`)}</span>
            </div>
            {e.uso && onCambiar && !form ? (
              <div className="fp-cf-acc" style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingBottom: 12 }}>
                <button type="button" style={E.secundario} aria-label={tx(`Cambiar ${e.nombre}`, `Edit ${e.nombre}`)} onClick={() => onCambiar(e.uso)}>{tx("Cambiar", "Edit")}</button>
                <button type="button" style={E.secundario} aria-label={tx(`Quitar ${e.nombre}`, `Remove ${e.nombre}`)} onClick={() => onQuitar(e.uso)}>{tx("Quitar", "Remove")}</button>
                {/* 30-dic-2026 (Santiago: «yo la cambié para octubre y no se ve»): si la renta arranca después del mes de la
                    inversión, se puede adelantar a ese mes de un toque, aquí mismo donde lo dice. */}
                {onPagaDesde && e.tipo !== "deuda" && Number(e.uso.renta) > 0 && mesRenta(e.uso) > e.mes ? (
                  <button type="button" style={E.secundario} aria-label={tx(`Que ${e.nombre} pague desde ${mesF(e.mes)}`, `Have ${e.nombre} pay from ${mesL(e.mes)}`)} onClick={() => onPagaDesde(e.uso)}>{tx(`Que pague desde ${mesF(e.mes)}`, `Pay from ${mesL(e.mes)}`)}</button>
                ) : null}
              </div>
            ) : null}
            {form ? <div style={{ paddingBottom: 12 }}>{form}</div> : null}
          </div>
        );
      })}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "2px 12px", flexWrap: "wrap", padding: "12px 0 0", ...E.linea }}>
        <span style={E.nombre}>{cap.porUsar >= -0.5 ? tx(`= Por usar al terminar ${año}`, `= Left to use at the end of ${año}`) : tx(`= Te faltan en ${año}`, `= Short in ${año}`)}</span>
        <span style={{ ...E.cifra, fontSize: 20, marginLeft: "auto", color: cap.porUsar >= -0.5 ? C.text : C.danger }}>{plata(Math.abs(cap.porUsar))}</span>
      </div>
    </div>
  );
}

// ─── Decisiones del paso 1 y del paso 2, en funciones puras (probadas en tests/unit/ajusta-anio.test.jsx) ───
/**
 * «No venderlo» (o «Renovarlo», «No usarlo»): lo que se guarda en el escenario para ese activo. Si Patrimonio dice que este
 * año se vende o vence, es una decisión del escenario (noVende); si la venta solo existía en el escenario, se quita.
 * 29-dic-2026 (revisión del código): antes miraba quién editó la venta por última vez y, después de «Cambiar la venta»,
 * «No venderlo» dejaba volver la venta de Patrimonio.
 */
export const parcheNoVender = (a, conservado = false) => (a && (a.enPatrimonio || conservado) ? { vende: false, noVende: true } : { vende: false });
/**
 * 1-ene-2027. Los activos a los que se puede conectar un renglón de Mi dinero: los de Patrimonio. Una inversión creada con el
 * capital antes del año del plan existe solo al leer (lib/inicioDelAnio.js): aparece en el plan, pero no se le conecta nada.
 */
export const activosConectables = (activosAnio = [], antes = null) => activosAnio.filter((a) => !(antes && antes.notaActivo && antes.notaActivo[a.id] && antes.notaActivo[a.id].tipo === "invierte"));
/**
 * Con qué abre el formulario de una decisión con el capital. 29-dic-2026 (Santiago: «que sea fácil utilizar todo el sobrante
 * de una venta, que lo cargue por defecto, así no tiene uno que escribir todo… me quedaron 614.000 pesos ahí como
 * pendientes»): el monto viene cargado con todo lo que queda por usar, igual que en «Próximos 10 años». En una deuda se
 * carga al elegirla (lo que le falta, sin pasar de lo que queda).
 */
export function formularioDeCapital(tipo, porUsar = 0, primerMes = 1) {
  return { tipo, mes: primerMes, monto: tipo === "deuda" || !(porUsar > 0.5) ? "" : String(Math.round(porUsar)), nombre: "", ref: "", activoId: "", renta: "", rentaModo: tipo === "invierte" ? "pct" : "no", cat: "Rendimiento" };
}

/**
 * Mes desde el que paga la inversión que se está escribiendo: el que elegiste o, si no, el mismo mes en que la creas.
 * 30-dic-2026 (Santiago: «creé una nueva inversión y no queda… activada desde el mes que inicia»): antes proponía el
 * mes siguiente, y en el mes de la inversión no se veía su renta.
 */
export const pagaDesde = (f, mes) => Math.min(12, Math.max(mes, Number(f && f.rentaDesde) || mes));
/**
 * Al mover de mes una decisión con el capital, el mes desde el que paga se mueve con ella y conserva la distancia que tenía.
 * 30-dic-2026 (Santiago: «yo la cambié para octubre y no se ve»): la inversión pasaba a octubre y «¿Desde qué mes te paga?»
 * se quedaba en diciembre.
 * @param f          el formulario (con `rentaDesde` si ya se había elegido o guardado)
 * @param mesNuevo   el mes que se acaba de elegir
 * @param mesActual  el mes que tenía
 */
export function alMoverDeMes(f, mesNuevo, mesActual) {
  const desde = Number(f && f.rentaDesde) || 0;
  return desde > 0 ? { mes: mesNuevo, rentaDesde: Math.min(12, Math.max(mesNuevo, desde + (mesNuevo - mesActual))) } : { mes: mesNuevo };
}

// ─── El editor de un renglón, en funciones puras (probadas en tests/unit/ajusta-anio.test.jsx) ───
/**
 * Del renglón (con su cambio guardado, si lo tiene) al formulario del editor.
 * @param f   renglón del año (aplicarCambios)
 * @param p   pago anual, semestral o trimestral: { n, factor, mes } (o null si es mensual)
 * @param up  con qué arranca «un solo pago en el año»: { monto, mes }
 */
export function formularioDeCambio(f, p = null, up = null) {
  const c = f.cambio && f.cambio.tipo !== "continua" ? f.cambio : null, fac = p ? p.factor : 1;
  const baseV = Math.round((f.montoTipico || 0) * fac);
  const pago = up || { monto: baseV, mes: p ? p.mes : 12 };
  const comun = { key: f.key, monto: String(baseV), montoPago: String(Math.round(pago.monto || 0) || ""), desdeMes: 1, hastaMes: 12, mes: pago.mes || 12, modo: f.kind === "ing" && Number(f.capital) > 0 ? "capital" : "monto", capital: f.capital || "", tasa: f.tasa || "", tasaModo: f.tasaModo || "anual" };
  if (c && c.tipo === "cambia") return { ...comun, opcion: "valor", monto: String(Math.round((Number(c.monto) || 0) * fac)), desdeMes: Number(c.desdeMes) || 1, modo: c.modo === "capital" ? "capital" : "monto", capital: c.capital ?? comun.capital, tasa: c.tasa ?? comun.tasa, tasaModo: c.tasaModo || comun.tasaModo };
  if (c && c.tipo === "meses") return { ...comun, opcion: "meses", desdeMes: Number(c.desdeMes) || 1, hastaMes: Number(c.hastaMes) || 12, monto: c.monto != null && c.monto !== "" ? String(Math.round(Number(c.monto))) : comun.monto };
  if (c && c.tipo === "termina") return { ...comun, opcion: "termina", desdeMes: Number(c.desdeMes) || 1 };
  if (c && c.tipo === "unPago") return { ...comun, opcion: "unPago", montoPago: String(Math.round(Number(c.monto) || 0)), mes: Number(c.mes) || 12 };
  return { ...comun, opcion: "igual" };
}
/** Del formulario al cambio que guarda el escenario (null = sigue igual que hoy). */
export function cambioDelFormulario(e, f, p = null) {
  const fac = p ? p.factor : 1, baseV = Math.round((f.montoTipico || 0) * fac);
  const cab = { kind: f.kind, ref: f.key, nombre: f.nombre };
  if (e.opcion === "valor") {
    const porCapital = f.kind === "ing" && !p && e.modo === "capital" && rentaDe(e.capital, e.tasa, e.tasaModo) > 0;
    const valor = porCapital ? rentaDe(e.capital, e.tasa, e.tasaModo) : aNumero(e.monto);
    const desde = p ? 1 : Number(e.desdeMes) || 1;
    if (!porCapital && Math.abs(valor - baseV) < 1 && desde <= 1) return null;
    return { ...cab, tipo: "cambia", desdeMes: desde, monto: valor / fac, modo: porCapital ? "capital" : "monto", ...(porCapital ? { capital: aNumero(e.capital), tasa: pctNum(e.tasa), tasaModo: e.tasaModo || "anual" } : {}), base: Math.round(f.montoTipico || 0) };
  }
  if (e.opcion === "meses") {
    const desde = Number(e.desdeMes) || 1, hasta = Math.max(desde, Number(e.hastaMes) || 12), valor = aNumero(e.monto);
    if (desde <= 1 && hasta >= 12 && (p || Math.abs(valor - baseV) < 1)) return null;
    return { ...cab, tipo: "meses", desdeMes: desde, hastaMes: hasta, ...(!p && Math.abs(valor - baseV) >= 1 ? { monto: valor } : {}) };
  }
  if (e.opcion === "termina") return { ...cab, tipo: "termina", desdeMes: Number(e.desdeMes) || 1 };
  if (e.opcion === "unPago") return { ...cab, tipo: "unPago", mes: Number(e.mes) || 12, monto: aNumero(e.montoPago) };
  return null;
}

// ═══ Tu capital: qué haces con lo que queda de tus ventas ═══
/**
 * El capital de las ventas de un año mes a mes, cuánto queda por usar y las tres cosas que se pueden hacer con él (pagar una
 * deuda, invertir en algo que ya tienes, crear una inversión nueva), cada una con su mes.
 * 1-ene-2027 (Santiago: «si vendí [un activo] en enero, ¿se supone que tengo entonces [esa plata] disponible?… ¿cómo hacer
 * esto lógico?»): lo usan el paso 2 de «Año entrante» (guarda en el escenario) y «Resultado» del año en curso (guarda en tus
 * datos). Es la misma pantalla con las mismas cuentas (lib/ventaEnAnio.js): antes vivía dentro del paso 2.
 * @param ventas           lo que vendes, usas o se te vence ese año
 * @param usos             las decisiones que cuentan (usosDelAnio)
 * @param cfg              esc.ventas (en el año en curso no hay: {})
 * @param deudasParaPagar  [{ key, nombre, saldo }]
 * @param siguen           [{ id, nombre }] los activos que sigues teniendo: a esos se les puede invertir
 * @param onUsos           (usos) => void · recibe la lista completa de decisiones
 * @param fu, setFu        el formulario abierto, cuando lo lleva quien llama (el paso 2 lo abre también desde el paso 1);
 *                         si no llegan, lo lleva este componente
 * @param alAbrir          () => void · para cerrar los otros formularios de la pantalla
 * @param notaFinal        qué pasa con el capital en el mes a mes, dicho con las palabras de la pantalla que lo muestra
 * @param tablaSinDecisiones  false: la tabla mes a mes sale solo cuando ya hay al menos una decisión (en «Resultado» las
 *                            ventas ya están dichas arriba, cada una con su cuenta, y repetirlas sin nada más es ruido)
 * @param notaTipoRenta    para qué sirve «¿Qué tipo de renta es?» en la pantalla que lo muestra
 */
export function UsarCapital({ año, ventas = [], usos = [], cfg = {}, deudasParaPagar = [], siguen = [], owners = [], onUsos = () => {}, fu: fuDeAfuera, setFu: setFuDeAfuera, alAbrir = null, notaFinal = null, tablaSinDecisiones = true, notaTipoRenta = null }) {
  const [fuPropio, setFuPropio] = useState(null);
  const deAfuera = typeof setFuDeAfuera === "function";
  const fu = deAfuera ? fuDeAfuera : fuPropio, setFu = deAfuera ? setFuDeAfuera : setFuPropio;
  const cap = resumenCapital(ventas, usos, cfg);
  const primerMes = ventas.length ? Math.min(...ventas.map((v) => v.mes || 1)) : 1;
  const conTabla = tablaSinDecisiones || usos.length > 0;
  // Deudas que todavía se pueden pagar con el capital: las que no paga ya la venta de su activo y a las que les falta algo
  // después de los abonos decididos (sin contar el que se está cambiando). Sin saldo en tus datos, un solo pago la cierra.
  const pagaLaVenta = new Set(ventas.flatMap((v) => v.deudas.filter((d) => d.pagada).map((d) => d.key)));
  const faltaDe = (d) => pendienteDeDeuda(d.saldo, usos, d.key, fu ? fu.id : null);
  const conAbonos = (d) => usos.some((u) => u.tipo === "deuda" && u.ref === d.key && !(fu && fu.id === u.id));
  // 1-ene-2027 (revisión independiente del PR 278): el valor guardado siempre está en la lista. Al cambiar una decisión, su
  // deuda o su activo se ofrecen aunque ya no salgan para una decisión nueva (la deuda cuyo resto paga una venta posterior o
  // que ya quedó marcada como pagada; el activo que después se vende). Antes el selector quedaba en «Elige…» y, con un
  // activo, la decisión no se podía volver a guardar.
  const enCambio = fu && fu.id ? usos.find((x) => x.id === fu.id) || null : null;
  const deudasDelForm = enCambio && enCambio.tipo === "deuda" && enCambio.ref && !deudasParaPagar.some((d) => d.key === enCambio.ref)
    ? [...deudasParaPagar, { key: enCambio.ref, nombre: enCambio.nombre || tx("Deuda", "Debt"), saldo: Number(enCambio.saldo) || 0 }] : deudasParaPagar;
  const esLaGuardada = (d) => !!enCambio && enCambio.tipo === "deuda" && enCambio.ref === d.key;
  const deudasLibres = deudasDelForm.filter((d) => esLaGuardada(d) || (!pagaLaVenta.has(d.key) && (d.saldo > 0 ? faltaDe(d) > 1 : !conAbonos(d))));
  const activosDelForm = enCambio && enCambio.tipo === "aporta" && enCambio.activoId != null && !siguen.some((a) => String(a.id) === String(enCambio.activoId))
    ? [...siguen, { id: enCambio.activoId, nombre: enCambio.nombre || tx("Activo", "Asset") }] : siguen;
  // Lo que se guarda es la decisión; lo que el motor le anota al leerla (de qué venta venía, si completa la deuda) no.
  const limpio = ({ deVenta, completa, abonadoAntes, ...u }) => u; // eslint-disable-line no-unused-vars
  const abrir = (tipo) => { setFu(formularioDeCapital(tipo, cap.porUsar, primerMes)); if (alAbrir) alAbrir(); };
  const quitar = (u) => onUsos(usos.filter((x) => x.id !== u.id).map(limpio));
  // Al abrir una decisión ya guardada, el mes desde el que paga es el que se está usando en las cuentas (mesRenta).
  const cambiar = (u) => { setFu({ ...u, ...(Number(u.renta) > 0 ? { rentaDesde: mesRenta(u) } : {}), rentaModo: Number(u.renta) > 0 ? (u.rentaModo === "pct" ? "pct" : "valor") : "no" }); };
  // La renta de esa inversión arranca en el mismo mes en que la creas (o en que le inviertes).
  const pagaDesdeSuMes = (u) => onUsos(usos.map((x) => limpio(x.id === u.id ? { ...x, rentaDesde: x.mes } : x)));
  const porUsarForm = fu ? cap.porUsar + (fu.id ? Number((usos.find((x) => x.id === fu.id) || {}).monto) || 0 : 0) : cap.porUsar;
  // El impuesto por vender (ganancia ocasional) se paga el año siguiente y sale de este capital: se dice aquí, antes de repartirlo.
  const conGO = ventas.filter((v) => v.estado === "vende" && !v.liquidez);
  const goTotal = conGO.reduce((t, v) => t + (v.impuestoGO != null ? v.impuestoGO : 0), 0), goSinCosto = conGO.filter((v) => v.impuestoGO == null).map((v) => v.nombre);
  const guardar = () => {
    const f = fu; let uso = null;
    // «Aplicar el cambio» sin haber tocado nada no guarda nada: la decisión queda exactamente como estaba escrita (el
    // formulario la muestra con el mes y el saldo de hoy, y guardarla así la cambiaría sin que nadie lo pidiera).
    if (f.id && !f.tocado) return setFu(null);
    const mes = Math.min(12, Math.max(primerMes, Number(f.mes) || primerMes));
    if (f.tipo === "deuda") {
      const d = deudasDelForm.find((x) => x.key === f.ref), monto = aNumero(f.monto);
      if (!d) return setFu({ ...f, error: tx("Elige la deuda que pagas.", "Choose the debt you pay.") });
      if (!(monto > 0)) return setFu({ ...f, error: tx("Escribe cuánto pagas.", "Enter how much you pay.") });
      if (d.saldo > 0 && monto > faltaDe(d) + 1) return setFu({ ...f, error: tx(`A esa deuda le faltan ${plata(faltaDe(d))}: no pagues más que eso.`, `That debt has ${plata(faltaDe(d))} left: don't pay more than that.`) });
      // `todo`: con este pago la deuda queda pagada y es el ÚLTIMO pago en el tiempo a esa deuda («el resto»). Quien la lee
      // (lib/lecturaDelAnio.js, en el año en curso) paga lo que falte ese día, no este monto: así sigue quedando pagada si el
      // saldo cambia (una deuda en dólares, con la TRM). Un pago anterior que completa la suma no lo lleva: si lo llevara,
      // pagaría la deuda entera y los pagos siguientes se sumarían encima (revisión independiente del PR 278).
      const esElUltimo = usos.every((x) => x.tipo !== "deuda" || x.ref !== d.key || x.id === f.id || (Number(x.mes) || 1) <= mes);
      uso = { id: f.id || uidU(), tipo: "deuda", ref: d.key, nombre: d.nombre, monto, saldo: Math.round(d.saldo), mes, ...(d.saldo > 0 && esElUltimo && monto >= faltaDe(d) - 1 ? { todo: true } : {}) };
    } else {
      const monto = montoUso(f, porUsarForm);
      const a = f.tipo === "aporta" ? activosDelForm.find((x) => String(x.id) === String(f.activoId)) : null;
      if (f.tipo === "aporta" && !a) return setFu({ ...f, error: tx("Elige en cuál de tus activos inviertes.", "Choose which asset you invest in.") });
      if (f.tipo === "invierte" && !String(f.nombre || "").trim()) return setFu({ ...f, error: tx("Ponle un nombre a la inversión.", "Name the investment.") });
      if (!(monto > 0)) return setFu({ ...f, error: tx("Escribe cuánto inviertes.", "Enter how much you invest.") });
      const renta = rentaUso(f, monto);
      uso = { id: f.id || uidU(), tipo: f.tipo, nombre: a ? a.nombre : String(f.nombre).trim(), ...(a ? { activoId: a.id } : {}), monto, mes, renta,
        ...(f.montoModo === "pct" ? { montoModo: "pct", montoPct: pctNum(f.montoPct) } : {}), ...(renta > 0 && f.rentaModo === "pct" ? { rentaModo: "pct", rentaPct: pctNum(f.rentaPct) } : {}),
        ...(renta > 0 ? { rentaDesde: pagaDesde(f, mes), cat: f.cat || "Rendimiento" } : {}), ...(f.owner ? { owner: f.owner } : {}) };
    }
    onUsos([...usos.filter((x) => x.id !== uso.id).map(limpio), uso]);
    setFu(null);
  };
  const formulario = () => {
    const f = fu, pon = (patch) => setFu({ ...f, ...patch, error: undefined, tocado: true });
    const mes = Math.min(12, Math.max(primerMes, Number(f.mes) || primerMes));
    const monto = f.tipo === "deuda" ? aNumero(f.monto) : montoUso(f, porUsarForm), renta = f.tipo === "deuda" ? 0 : rentaUso(f, monto);
    const llegaTxt = tx(`Tu capital llega en ${[...new Set(ventas.map((v) => mesF(v.mes)))].join(" y ")}.`, `Your capital comes in ${[...new Set(ventas.map((v) => mesL(v.mes)))].join(" and ")}.`);
    const titulo = f.tipo === "deuda" ? tx("Pagar una deuda con tu capital", "Pay off a debt with your capital") : f.tipo === "aporta" ? tx("Invertir en algo que ya tienes", "Invest in something you already have") : tx("Crear una inversión nueva", "Create a new investment");
    const conRenta = (f.rentaModo || "no") !== "no";
    // 1-ene-2027: si Patrimonio ya dice que este año le inviertes a ese activo (con su mes), esa plata sale del mes a mes. Se
    // avisa al elegirlo, para que la misma inversión no quede contada dos veces (una del mes y otra del capital).
    const aSel = f.tipo === "aporta" ? activosDelForm.find((x) => String(x.id) === String(f.activoId)) : null;
    const yaAnotadoTxt = aSel && (aSel.yaAnotado || []).length
      ? tx(`En Patrimonio ya tienes anotado invertirle a este activo ${aSel.yaAnotado.map((x) => `${plata(x.monto)} en ${mesF(x.mes)}`).join(" y ")} de ${año}. Eso sale de tu mes, no de este capital. Si es la misma plata, quítalo en Patrimonio para no contarla dos veces.`,
        `Your Net Worth already says you invest ${aSel.yaAnotado.map((x) => `${plata(x.monto)} in ${mesL(x.mes)}`).join(" and ")} ${año} in this asset. That comes out of your month, not this capital. If it's the same money, remove it there so it isn't counted twice.`)
      : null;
    const dSel = f.tipo === "deuda" ? deudasDelForm.find((x) => x.key === f.ref) : null, faltaSel = dSel ? faltaDe(dSel) : 0;
    // Lo mismo con una deuda: los abonos que ya registraste en Deudas ese año salen de tu mes.
    const yaAbonadoTxt = dSel && (dSel.yaAbonado || []).length
      ? tx(`En Deudas ya registraste ${dSel.yaAbonado.length === 1 ? "un abono" : "abonos"} a esta deuda: ${dSel.yaAbonado.map((x) => `${plata(x.monto)} en ${mesF(x.mes)}`).join(" y ")} de ${año}. Eso sale de tu mes, no de este capital. Si es el mismo pago, quítalo en Deudas para no contarlo dos veces.`,
        `You already recorded ${dSel.yaAbonado.map((x) => `${plata(x.monto)} in ${mesL(x.mes)}`).join(" and ")} ${año} as extra payments to this debt. That comes out of your month, not this capital. If it's the same payment, remove it there so it isn't counted twice.`)
      : null;
    // Lo más que tiene sentido pagar o invertir ahora: lo que queda por usar (y, en una deuda, lo que le falta).
    const tope = Math.max(0, porUsarForm), sugerido = f.tipo === "deuda" ? (dSel && dSel.saldo > 0 ? (tope > 0.5 ? Math.min(faltaSel, tope) : faltaSel) : 0) : tope;
    const usarTodo = sugerido > 0.5 && (f.montoModo === "pct" || Math.abs(monto - sugerido) >= 1)
      ? <button type="button" style={{ ...E.enlace, alignSelf: "flex-start" }} onClick={() => pon({ montoModo: undefined, monto: String(Math.round(sugerido)) })}>{f.tipo === "deuda" ? (sugerido >= faltaSel - 1 ? tx(`Pagarla completa: ${plata(sugerido)}`, `Pay it off: ${plata(sugerido)}`) : tx(`Abonar todo lo que queda: ${plata(sugerido)}`, `Pay all that's left: ${plata(sugerido)}`)) : tx(`Usar todo lo que queda: ${plata(sugerido)}`, `Use all that's left: ${plata(sugerido)}`)}</button>
      : null;
    return (
      <Panel data-testid="form-capital">
        <div><div style={E.nombre}>{titulo}</div><div style={{ ...E.chico, marginTop: 2 }}>{tx(`Tienes ${plata(Math.max(0, porUsarForm))} por usar.`, `You have ${plata(Math.max(0, porUsarForm))} left to use.`)}</div></div>
        {f.tipo === "deuda" ? (
          <div style={E.rejilla}>
            <Campo ancho etiqueta={tx("¿Cuál deuda pagas?", "Which debt do you pay?")} nota={yaAbonadoTxt}>
              <select style={E.campo} value={f.ref} onChange={(ev) => { const d = deudasDelForm.find((x) => x.key === ev.target.value), falta = d ? faltaDe(d) : 0; pon({ ref: ev.target.value, monto: d && falta > 0.5 ? String(Math.round(tope > 0.5 ? Math.min(falta, tope) : falta)) : "" }); }}>
                <option value="">{tx("Elige una deuda", "Choose a debt")}</option>
                {deudasLibres.map((d) => <option key={d.key} value={d.key}>{d.nombre} · {conAbonos(d) ? tx(`te falta pagar ${plata(faltaDe(d))}`, `${plata(faltaDe(d))} left to pay`) : tx(`debes ${plata(d.saldo)}`, `you owe ${plata(d.saldo)}`)}</option>)}
              </select>
            </Campo>
            <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
              <Campo etiqueta={tx("¿Cuánto pagas?", "How much?")} nota={dSel && dSel.saldo > 0
                ? (monto > 0 && monto < faltaSel - 1 ? tx(`Le faltan ${plata(faltaSel)}. Con este pago quedas debiendo ${plata(faltaSel - monto)}: la cuota sigue igual.`, `${plata(faltaSel)} left. After this you still owe ${plata(faltaSel - monto)}: the payment stays the same.`) : tx(`Le faltan ${plata(faltaSel)}. Si pagas menos, la cuota sigue igual.`, `${plata(faltaSel)} left. If you pay less, the payment stays the same.`))
                : tx("Si pagas menos de lo que debes, la cuota sigue igual.", "If you pay less than you owe, the payment stays the same.")}><CampoPlata valor={f.monto} onChange={(v) => pon({ monto: v })} etiquetaAria={tx("Cuánto pagas", "How much you pay")} /></Campo>
              {usarTodo}
            </div>
            <Campo etiqueta={tx("¿En qué mes?", "Which month?")} nota={tx(`Desde ese mes deja de salir su cuota. ${llegaTxt}`, `Its payment stops from that month. ${llegaTxt}`)}><SelMes valor={mes} desde={primerMes} onChange={(v) => pon(alMoverDeMes(f, v, mes))} /></Campo>
          </div>
        ) : (<>
          <div style={E.rejilla}>
            {f.tipo === "aporta"
              ? <Campo ancho etiqueta={tx("¿En cuál de tus activos inviertes?", "Which of your assets?")} nota={yaAnotadoTxt}>
                  <select style={E.campo} value={f.activoId} onChange={(ev) => pon({ activoId: ev.target.value })}>
                    <option value="">{tx("Elige un activo", "Choose an asset")}</option>
                    {activosDelForm.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                  </select>
                </Campo>
              : <Campo ancho etiqueta={tx("¿Cómo se llama la inversión?", "What's the investment called?")}><input style={E.campo} placeholder={tx("Por ejemplo: fondo BTG, bodega nueva", "For example: BTG fund, new warehouse")} value={f.nombre || ""} onChange={(ev) => pon({ nombre: ev.target.value })} /></Campo>}
            <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
              <span style={E.etiqueta}>{tx("¿Cuánto inviertes?", "How much do you invest?")}</span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 120px", minWidth: 0 }}>
                  {f.montoModo === "pct"
                    ? <CampoPct placeholder={tx("Por ejemplo: 50", "e.g. 50")} etiquetaAria={tx("Porcentaje de lo que hay por usar", "Percent of what's left")} valor={f.montoPct} onChange={(v) => pon({ montoPct: v })} />
                    : <CampoPlata valor={f.monto} onChange={(v) => pon({ monto: v })} etiquetaAria={tx("Cuánto inviertes", "How much you invest")} />}
                </div>
                <Opciones juntoACampo etiqueta={tx("Cómo lo escribes", "How to enter it")} valor={f.montoModo || ""} opciones={[["", tx("En pesos", "Amount")], ["pct", tx("En %", "In %")]]} onChange={(v) => pon({ montoModo: v || undefined })} />
              </div>
              {f.montoModo === "pct" ? <span style={E.chico}>{pctNum(f.montoPct)} % {tx("de los", "of the")} {plata(Math.max(0, porUsarForm))} {tx("por usar", "left to use")} = <b style={{ color: C.text }}>{plata(monto)}</b></span> : null}
              {usarTodo}
            </div>
            <Campo etiqueta={tx("¿En qué mes?", "Which month?")} nota={llegaTxt}><SelMes valor={mes} desde={primerMes} onChange={(v) => pon(alMoverDeMes(f, v, mes))} /></Campo>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={E.etiqueta}>{f.tipo === "aporta" ? tx("¿Te paga más renta por lo que le inviertes?", "Does it pay you more for what you invest?") : tx("¿Te paga una renta?", "Does it pay you income?")}</span>
            <Opciones etiqueta={tx("Renta", "Income")} valor={f.rentaModo || "no"} opciones={[["pct", tx("Sí, un % anual", "Yes, a yearly %")], ["valor", tx("Sí, un valor al mes", "Yes, a monthly amount")], ["no", tx("No", "No")]]} onChange={(v) => pon({ rentaModo: v })} />
            {conRenta && (<>
              <div style={E.rejilla}>
                {f.rentaModo === "pct"
                  ? <Campo etiqueta={tx("¿Qué rentabilidad anual?", "What yearly return?")} nota={<>{plata(monto)} × {pctNum(f.rentaPct)} % ÷ 12 = <b style={{ color: C.text }}>{plata(renta)} {tx("al mes", "/mo")}</b></>}><CampoPct placeholder={tx("Por ejemplo: 12", "e.g. 12")} valor={f.rentaPct} onChange={(v) => pon({ rentaPct: v })} /></Campo>
                  : <Campo etiqueta={tx("¿Cuánta renta al mes?", "How much income a month?")}><CampoPlata valor={f.renta} onChange={(v) => pon({ renta: v })} /></Campo>}
                <Campo etiqueta={tx("¿Desde qué mes te paga?", "From which month does it pay?")}><SelMes valor={pagaDesde(f, mes)} desde={mes} onChange={(v) => pon({ rentaDesde: v })} /></Campo>
              </div>
              {/* Lo que casi nunca cambia va plegado, para no pedir ocho datos de entrada. */}
              <details className="fp-detalle">
                <summary style={{ ...E.nota, cursor: "pointer", listStyle: "none" }}>{owners.length > 1 ? tx("Más opciones: qué tipo de renta es y de quién", "More options: income type and owner") : tx("Más opciones: qué tipo de renta es", "More options: income type")}</summary>
                <div style={{ ...E.rejilla, marginTop: 10 }}>
                  <Campo etiqueta={tx("¿Qué tipo de renta es?", "What type of income is it?")} nota={notaTipoRenta || tx("Sirve para estimar el impuesto.", "Used to estimate the tax.")}><select style={E.campo} value={f.cat || "Rendimiento"} onChange={(ev) => pon({ cat: ev.target.value })}><option value="Rendimiento">{tx("Rendimientos financieros", "Financial returns")}</option><option value="Arriendo">{tx("Arriendo", "Rent")}</option><option value="Dividendos">{tx("Dividendos", "Dividends")}</option></select></Campo>
                  {owners.length > 1 && <Campo etiqueta={tx("¿De quién es?", "Whose is it?")}><select style={E.campo} value={f.owner || owners[0].id} onChange={(ev) => pon({ owner: ev.target.value })}>{owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Campo>}
                </div>
              </details>
            </>)}
          </div>
        </>)}
        {f.error && <div role="alert" style={{ ...E.nota, color: C.danger }}>{f.error}</div>}
        <div style={E.pie}>
          <button type="button" style={E.secundario} onClick={() => setFu(null)}>{tx("Cancelar", "Cancel")}</button>
          <button type="button" style={E.principal} onClick={guardar}>{f.id ? tx("Aplicar el cambio", "Apply the change") : f.tipo === "deuda" ? tx("Pagar esta deuda", "Pay off this debt") : f.tipo === "aporta" ? tx("Invertir en este activo", "Invest in this asset") : tx("Crear la inversión", "Create the investment")}</button>
        </div>
      </Panel>
    );
  };
  return (<>
    {/* 29-dic-2026 (Santiago: «es desordenado… sube, baja»; «lo de pagar una deuda uno no sabe que es botón»). Un solo orden,
        de arriba hacia abajo: lo que te llega y lo que ya decidiste → cuánto te queda → qué haces con eso. Las tres cajas de
        cifras se quitaron: decían lo mismo que esta tabla y se confundían con los botones. */}
    {conTabla && <div style={{ ...E.nombre, marginBottom: 2 }}>{tx(`Tu capital en ${año}, mes a mes`, `Your capital in ${año}, month by month`)}</div>}
    {conTabla && <TablaCapital ventas={ventas} usos={usos} cfg={cfg} año={año} onCambiar={cambiar} onQuitar={quitar} onPagaDesde={pagaDesdeSuMes} formularioDe={(u) => (fu && fu.id === u.id ? formulario() : null)} />}
    <div data-testid="que-haces" style={{ ...(conTabla ? { ...E.linea, marginTop: 20, paddingTop: 20 } : {}), display: "flex", flexDirection: "column", gap: 12 }}>
      <div>
        <div style={{ ...E.seccion, color: cap.porUsar < -0.5 ? C.danger : C.text }}>
          {cap.porUsar > 0.5 ? tx(`¿Qué haces con los ${plata(cap.porUsar)} que te quedan por usar?`, `What do you do with the ${plata(cap.porUsar)} you have left?`)
            : cap.porUsar < -0.5 ? tx(`Decidiste ${plata(-cap.porUsar)} más de lo que te llega.`, `You decided ${plata(-cap.porUsar)} more than comes in.`)
            : tx("Ya decidiste qué hacer con todo tu capital.", "You've decided what to do with all your capital.")}
        </div>
        <div style={{ ...E.nota, marginTop: 4 }}>
          {cap.porUsar > 0.5 ? tx("Elige una opción. Puedes hacer varias cosas, cada una en su mes. Lo que no uses se queda en tus cuentas.", "Choose an option. You can do several things, each in its month. What you don't use stays in your accounts.")
            : cap.porUsar < -0.5 ? tx("Cambia o quita una de las decisiones de arriba para que te alcance.", "Change or remove one of the decisions above so it adds up.")
            : tx("Si quieres hacer otra cosa, cambia o quita una de las decisiones de arriba.", "To do something else, change or remove one of the decisions above.")}
        </div>
      </div>
      {fu && !fu.id ? formulario() : (
        <div className="fp-fila-botones" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" style={{ ...E.accion(cap.porUsar > 0.5), opacity: deudasLibres.length ? 1 : 0.5 }} disabled={!deudasLibres.length} title={deudasLibres.length ? undefined : tx("No tienes deudas por pagar", "No debts to pay")} onClick={() => abrir("deuda")}><Plus size={18} aria-hidden="true" />{tx("Pagar una deuda", "Pay off a debt")}</button>
          <button type="button" style={{ ...E.accion(cap.porUsar > 0.5), opacity: siguen.length ? 1 : 0.5 }} disabled={!siguen.length} onClick={() => abrir("aporta")}><Plus size={18} aria-hidden="true" />{tx("Invertir en algo que ya tienes", "Invest in something you have")}</button>
          <button type="button" style={E.accion(cap.porUsar > 0.5)} onClick={() => abrir("invierte")}><Plus size={18} aria-hidden="true" />{tx("Crear una inversión nueva", "Create a new investment")}</button>
        </div>
      )}
      {(goTotal > 0 || goSinCosto.length > 0) && (
        <div style={E.nota} data-testid="nota-impuesto-venta">
          {goTotal > 0 ? tx(`Por estas ventas pagarías cerca de ${plata(goTotal)} de impuesto (ganancia ocasional) en ${año + 1}: conviene dejarlos sin usar. Es un estimado; valídalo con tu contador.`, `On these sales you'd pay about ${plata(goTotal)} in tax (capital gains) in ${año + 1}: best leave that unused. It's an estimate; check with your accountant.`) : ""}
          {goSinCosto.length > 0 ? tx(`${goTotal > 0 ? " No incluye" : "Puede haber impuesto (ganancia ocasional) por"} ${goSinCosto.join(" ni ")}: falta su valor de compra en Patrimonio para estimarlo.`, ` Not included: ${goSinCosto.join(", ")} (purchase cost missing in Net worth).`) : ""}
        </div>
      )}
      <div style={E.chico}>{notaFinal || tx("El capital no es un ingreso del mes: no entra en «Tu mes». Lo que pagas o inviertes con él sí cambia tus cuotas y tus rentas; las rentas nuevas entran a «Tu mes» después de impuestos.", "Capital isn't monthly income. What you pay or invest with it does change your payments and income; new income counts after tax.")}</div>
    </div>
  </>);
}

// ═══════════════════════════════════════════════════════════════════════════
export default function AjustaAnio({
  año, sub = 1, setSub = () => {}, onVerResultado = () => {},
  filas = [], excluidos = [], nuevosHoy = [], cambios = [], clavesDeActivo = new Set(),
  activosAnio = [], cfgVentas = {}, usos = [], sugeridos = {},
  owners = [], catsIngreso = [], catsGasto = [], catTxt = (c) => c, deudasParaPagar = [],
  pagoDe = () => null, previa = () => null, motivoExcluido = () => "", unPagoInicial = null,
  onInterruptor = () => {}, onCambio = () => {}, onNuevo = () => {}, onQuitarCambio = () => {}, onVenta = () => {}, onUsos = () => {}, onConectar = null,
  impuestos = null, impuestosResumen = "", inicial = null,
  // 1-ene-2027: lo que ya está escrito que pasa ANTES del año del plan (lib/inicioDelAnio.js) y el año en curso.
  antes = null, añoHoy = null, onNavigate = null,
  // Lo que este escenario había cambiado o decidido y que ya no corre por lo que pasa antes del año (se dice; sigue guardado).
  yaNoAplica = [], onOlvidar = null,
  // Los pagos extraordinarios que caen en el año (un solo renglón, ya en las cuentas del plan; no se cambia aquí).
  extraordinarios = null,
}) {
  // Los activos a los que se puede conectar un renglón en Mi dinero: los de Patrimonio. Una inversión creada con el capital
  // antes de este año existe solo al leer (no está en Patrimonio): aparece en el plan, pero no se le conecta nada.
  const activosDePatrimonio = activosConectables(activosAnio, antes);
  // Un cambio guardado que ya no coincide con tus datos se avisa en el paso, en su bloque y en su renglón.
  const dueñoDe = (f) => { const o = f.ref?.owner ?? f.cambio?.owner; return o && owners.some((x) => x.id === o) ? o : "na"; };
  const porRevisar = filas.filter(cambioViejo);
  const revisarEn = (keys) => porRevisar.filter((f) => keys.includes(f.key)).length;
  const txtRevisar = (n) => tx(`${n} ${n === 1 ? "cambio" : "cambios"} por revisar`, `${n} ${n === 1 ? "change" : "changes"} to review`);
  const clavesDe = (a) => [...a.ligados.map((l) => l.key), ...a.deudas.map((d) => d.key)];
  // Lo que parece de un activo y no está conectado: solo se ofrece si conectar se puede guardar.
  const parecen = (a) => (onConectar ? sugeridos[a.id] || [] : []);
  const [abierto1, setAbierto1] = useState(() => (inicial && inicial.abierto) || (activosAnio.find((a) => a.estado === "sigue" && revisarEn(clavesDe(a)) > 0) || {}).id || null);   // el activo abierto (paso 1)
  const [ed, setEd] = useState((inicial && inicial.ed) || null);   // editor de un renglón
  const [fv, setFv] = useState((inicial && inicial.fv) || null);   // formulario de venta
  const [fu, setFu] = useState((inicial && inicial.fu) || null);   // una decisión con el capital
  const [fn, setFn] = useState((inicial && inicial.fn) || null);   // algo nuevo
  const [buscar, setBuscar] = useState("");
  const [soloCambios, setSoloCambios] = useState(!!(inicial && inicial.soloCambios));   // paso 3: ver solo lo que cambiaste
  const [grupo3, setGrupo3] = useState(() => { if (inicial && inicial.grupo) return inicial.grupo; const f = porRevisar.find((x) => !clavesDeActivo.has(x.key)); return f ? `${dueñoDe(f)}:${f.kind}` : null; });   // el grupo abierto (paso 3)

  const ventas = activosAnio.filter((a) => a.estado !== "sigue");
  const cap = resumenCapital(ventas, usos, cfgVentas);
  const primerMes = ventas.length ? Math.min(...ventas.map((v) => v.mes || 1)) : 1;
  const filaDe = (key) => filas.find((f) => f.key === key) || (() => { const b = excluidos.find((x) => x.key === key); return b ? { ...b, excluido: true, meses: ceros() } : null; })();
  const irA = (n) => { setSub(n); setEd(null); setFv(null); setFu(null); setFn(null); };
  const TIPO = { ing: tx("Ingreso", "Income"), gas: tx("Gasto", "Expense"), deu: tx("Deuda", "Debt") };
  const chico = (t) => <span style={{ ...E.chico, fontWeight: 400 }}>{t}</span>;
  /** «$X al mes» o, si los meses no son iguales, «en promedio $X al mes»: siempre la misma unidad en negrilla. */
  const alMes = (anual, parejo) => (parejo
    ? <>{plata(Math.abs(anual) / 12)}{chico(tx(" al mes", "/mo"))}</>
    : <>{chico(tx("en promedio ", "avg. "))}{plata(Math.abs(anual) / 12)}{chico(tx(" al mes", "/mo"))}</>);

  // ─── Un renglón: lo que vale en el año, en una línea ───
  const visible = (f) => {
    const p = pagoDe(f, año), c = f.cambio, anual = suma(f.meses);
    if (f.excluido) return { v: (f.montoTipico || 0) * (p ? p.factor : 1), suf: p ? (p.n === 1 ? tx(` en ${mesF(p.mes)}`, ` in ${mesL(p.mes)}`) : tx(" por pago", " per payment")) : tx(" al mes", "/mo"), anual: 0, n: 0 };
    const idx = (f.meses || []).map((x, i) => (x > 0.5 ? i + 1 : 0)).filter(Boolean);
    const dePago = !!p || (c && c.tipo === "unPago");
    // Si no cuenta los 12 meses, la cifra dice cuáles: «−$27.600.000 al mes · ene–jun».
    const per = dePago ? "" : periodoDe(f.meses);
    // Si los meses que cuentan no valen lo mismo (cambia de valor en marzo), la cifra es un promedio y se dice.
    const conValor = (f.meses || []).filter((x) => x > 0.5);
    const prom = !dePago && conValor.length > 1 && Math.max(...conValor) - Math.min(...conValor) >= 1;
    return { v: idx.length ? anual / idx.length : 0, prom, suf: dePago ? (idx.length === 1 ? tx(` en ${mesF(idx[0])}`, ` in ${mesL(idx[0])}`) : tx(" por pago", " per payment")) : tx(" al mes", "/mo") + (per ? ` · ${per}` : ""), anual, n: idx.length, dePago };
  };
  const estadoDe = (f) => {
    const c = f.cambio, v = f.vendido;
    if (v) {
      if (v.conCapital) return { txt: v.mes <= 1 ? tx(`La pagas en enero con tu capital: no pagas cuota en ${año}.`, `Paid off in January with your capital: no payments in ${año}.`) : tx(`La pagas en ${mesF(v.mes)} con tu capital: su cuota sale hasta ${mesF(v.mes - 1)}.`, `Paid off in ${mesL(v.mes)} with your capital: payments through ${mesL(v.mes - 1)}.`) };
      if (v.pagada) return { txt: v.mes <= 1 ? tx(`Se paga con la venta de ${v.nombre}: no pagas cuota en ${año}.`, `Paid off with the sale of ${v.nombre}: no payments in ${año}.`) : tx(`Se paga con la venta de ${v.nombre}: su cuota sale hasta ${mesF(v.mes - 1)}.`, `Paid off with the sale of ${v.nombre}: payments through ${mesL(v.mes - 1)}.`) };
      return { txt: tx(`Deja de contar desde ${mesF(v.mes)}: vendes ${v.nombre}.`, `Stops from ${mesL(v.mes)}: you sell ${v.nombre}.`) };
    }
    if (!c) return null;
    if (c.tipo === "termina") return { deshacer: true, txt: Number(c.desdeMes) <= 1 ? tx(`No cuenta en ${año}.`, `Doesn't count in ${año}.`) : tx(`Cuenta hasta ${mesF(Number(c.desdeMes) - 1)}; después termina.`, `Counts through ${mesL(Number(c.desdeMes) - 1)}, then ends.`) };
    if (c.tipo === "meses") return { deshacer: true, txt: tx(`Cuenta solo de ${mesF(Number(c.desdeMes) || 1)} a ${mesF(Number(c.hastaMes) || 12)}${c.monto != null && c.monto !== "" ? `, a ${plata(c.monto)} al mes` : ""}.`, `Counts only ${mesL(Number(c.desdeMes) || 1)} to ${mesL(Number(c.hastaMes) || 12)}.`) };
    if (c.tipo === "unPago") return { deshacer: true, txt: tx(`Un solo pago de ${plata(c.monto)} en ${mesF(Number(c.mes) || 12)}.`, `One payment of ${plata(c.monto)} in ${mesL(Number(c.mes) || 12)}.`) };
    if (c.tipo === "cambia") {
      const p = pagoDe(f, año), fac = p ? p.factor : 1, antes = (f.montoTipico || 0) * fac, ahora = (Number(c.monto) || 0) * fac;
      const cap2 = c.modo === "capital" && rentaDe(c.capital, c.tasa, c.tasaModo) > 0 ? tx(` (${plata(Number(c.capital))} al ${c.tasa} % ${c.tasaModo === "mensual" ? "mensual" : "anual"})`, ` (${plata(Number(c.capital))} at ${c.tasa}% ${c.tasaModo === "mensual" ? "monthly" : "yearly"})`) : "";
      return { deshacer: true, txt: p
        ? tx(`Cambia a ${plata(ahora)}${p.n === 1 ? ` en ${mesF(p.mes)}` : " por pago"}. Antes: ${plata(antes)}.`, `Changes to ${plata(ahora)}. Was ${plata(antes)}.`)
        : tx(`Cambia a ${plata(ahora)} al mes${(Number(c.desdeMes) || 1) > 1 ? ` desde ${mesF(Number(c.desdeMes))}` : ""}${cap2}. Antes: ${plata(antes)}.`, `Changes to ${plata(ahora)}/mo${(Number(c.desdeMes) || 1) > 1 ? ` from ${mesL(Number(c.desdeMes))}` : ""}${cap2}. Was ${plata(antes)}.`) };
    }
    return null;
  };

  // ─── El editor único: «¿Qué pasa con esto en 2027?» ───
  const abrirEditor = (f) => { setEd(formularioDeCambio(f, pagoDe(f, año), unPagoInicial ? unPagoInicial(f) : null)); setFv(null); setFu(null); setFn(null); };
  // Un cambio que deja el año igual que sin él no es un cambio: no se guarda.
  const cambioDe = (e, f) => {
    const c = cambioDelFormulario(e, f, pagoDe(f, año));
    if (!c) return null;
    const con = previa(f.key, c), sin = previa(f.key, null);
    return con && sin && con.every((v, i) => Math.abs(v - (sin[i] || 0)) < 1) ? null : c;
  };
  const editor = (f, de = null) => {
    const e = ed, p = pagoDe(f, año), fac = p ? p.factor : 1, baseV = Math.round((f.montoTipico || 0) * fac);
    const pon = (patch) => setEd({ ...e, ...patch });
    const nuevo = cambioDe(e, f);
    const mesesPrev = previa(f.key, nuevo) || f.meses;
    const total = suma(mesesPrev), totalHoy = suma(previa(f.key, null) || f.meses);
    const opciones = [["igual", tx("Sigue igual", "Stays the same")], ["valor", tx("Cambia de valor", "Changes amount")], ["meses", tx("Solo unos meses", "Only some months")], ["termina", tx("Termina", "Ends")], ...(f.kind !== "deu" ? [["unPago", tx("Un solo pago en el año", "One payment a year")]] : [])];
    const etqValor = f.kind === "deu" ? tx("¿De cuánto queda la cuota al mes?", "New monthly payment?") : p ? (p.n === 1 ? tx(`¿De cuánto queda el pago de ${mesF(p.mes)}?`, `New amount for the ${mesL(p.mes)} payment?`) : tx("¿De cuánto queda cada pago?", "New amount per payment?")) : tx("¿Cuánto pasa a valer al mes?", "New monthly amount?");
    const conCapital = f.kind === "ing" && Number(f.capital) > 0 && !p;
    return (
      <Panel data-testid={`editor-${f.key}`}>
        <div>
          {de ? <div style={E.chico}>{de}</div> : null}
          <div style={E.nombre}>{tx(`¿Qué pasa con «${f.nombre}» en ${año}?`, `What happens to "${f.nombre}" in ${año}?`)}</div>
          <div style={{ ...E.chico, marginTop: 2 }}>{tx(`Hoy: ${plata(baseV)}${p ? (p.n === 1 ? ` en ${mesF(p.mes)}` : " por pago") : " al mes"}. Solo cambia este escenario; tus datos no se tocan.`, `Today: ${plata(baseV)}${p ? "" : "/mo"}. Only this scenario changes.`)}</div>
        </div>
        <Opciones etiqueta={tx("Qué pasa", "What happens")} valor={e.opcion} opciones={opciones} onChange={(v) => pon({ opcion: v })} />
        {e.opcion === "valor" && (<>
          {conCapital && (
            <Opciones etiqueta={tx("Cómo lo escribes", "How to enter it")} valor={e.modo} opciones={[["capital", tx("Con capital y % de rentabilidad", "Capital and % return")], ["monto", tx("Escribir el valor", "Enter the amount")]]} onChange={(v) => pon({ modo: v })} />
          )}
          <div style={E.rejilla}>
            {conCapital && e.modo === "capital" ? (<>
              <Campo etiqueta={tx("¿Cuánto capital?", "How much capital?")}><CampoPlata valor={e.capital} onChange={(v) => pon({ capital: v })} /></Campo>
              <Campo etiqueta={tx("¿Qué rentabilidad?", "What return?")}><CampoPct valor={e.tasa} onChange={(v) => pon({ tasa: v })} /></Campo>
              <Campo etiqueta={tx("¿La tasa es anual o mensual?", "Yearly or monthly rate?")}><select style={E.campo} value={e.tasaModo || "anual"} onChange={(ev) => pon({ tasaModo: ev.target.value })}><option value="anual">{tx("Anual", "Yearly")}</option><option value="mensual">{tx("Mensual", "Monthly")}</option></select></Campo>
            </>) : (
              <Campo etiqueta={etqValor}><CampoPlata autoFocus valor={e.monto} onChange={(v) => pon({ monto: v })} etiquetaAria={etqValor} /></Campo>
            )}
            {!p && <Campo etiqueta={tx("¿Desde qué mes?", "From which month?")}><SelMes valor={e.desdeMes} onChange={(v) => pon({ desdeMes: v })} /></Campo>}
          </div>
          {conCapital && e.modo === "capital" && rentaDe(e.capital, e.tasa, e.tasaModo) > 0 && <div style={E.nota}>{plata(aNumero(e.capital))} × {pctNum(e.tasa)} % {e.tasaModo === "mensual" ? tx("mensual", "monthly") : tx("anual ÷ 12", "yearly ÷ 12")} = <b style={{ color: C.text }}>{plata(rentaDe(e.capital, e.tasa, e.tasaModo))} {tx("al mes", "/mo")}</b></div>}
        </>)}
        {e.opcion === "meses" && (
          <div style={E.rejilla}>
            <Campo etiqueta={tx("¿Desde qué mes?", "From which month?")}><SelMes valor={e.desdeMes} onChange={(v) => pon({ desdeMes: v, hastaMes: Math.max(v, Number(e.hastaMes) || 12) })} /></Campo>
            <Campo etiqueta={tx("¿Hasta qué mes?", "Until which month?")}><SelMes valor={e.hastaMes} desde={Number(e.desdeMes) || 1} onChange={(v) => pon({ hastaMes: v })} /></Campo>
            {!p && <Campo etiqueta={f.kind === "deu" ? tx("¿De cuánto es la cuota en esos meses?", "Payment in those months?") : tx("¿Cuánto vale al mes en esos meses?", "Monthly amount in those months?")}><CampoPlata valor={e.monto} onChange={(v) => pon({ monto: v })} /></Campo>}
          </div>
        )}
        {e.opcion === "termina" && (
          <div style={E.rejilla}>
            <Campo etiqueta={tx(`¿Cuál es el último mes que cuenta en ${año}?`, `Last month it counts in ${año}?`)}>
              <select style={E.campo} value={e.desdeMes} onChange={(ev) => pon({ desdeMes: Number(ev.target.value) })}>
                <option value={1}>{tx(`Ninguno: no cuenta en ${año}`, `None: doesn't count in ${año}`)}</option>
                {Array.from({ length: 11 }, (_, i) => i + 1).map((m) => <option key={m} value={m + 1}>{mesL(m)}</option>)}
              </select>
            </Campo>
          </div>
        )}
        {e.opcion === "unPago" && (
          <div style={E.rejilla}>
            <Campo etiqueta={tx("¿De cuánto es el pago?", "How much is the payment?")}><CampoPlata autoFocus valor={e.montoPago} onChange={(v) => pon({ montoPago: v })} /></Campo>
            <Campo etiqueta={tx("¿En qué mes?", "Which month?")}><SelMes valor={e.mes} onChange={(v) => pon({ mes: v })} /></Campo>
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={E.etiqueta}>{tx(`Así queda en ${año}`, `How ${año} looks`)}</span>
          <TiraMeses meses={mesesPrev} />
          <span style={E.nota}>{tx(`Suma ${plata(total)} en el año.`, `Adds up to ${plata(total)} for the year.`)}{Math.abs(total - totalHoy) >= 1 ? tx(` Sin cambios sumaría ${plata(totalHoy)}.`, ` Unchanged it would be ${plata(totalHoy)}.`) : ""}</span>
        </div>
        <div style={E.pie}>
          <button type="button" style={E.secundario} onClick={() => setEd(null)}>{tx("Cancelar", "Cancel")}</button>
          <button type="button" style={E.principal} onClick={() => { onCambio(f.key, nuevo); setEd(null); }}>{tx("Aplicar el cambio", "Apply the change")}</button>
        </div>
        {/* Conectar a un activo no es un cambio del escenario: se guarda en los datos. Va aparte, con su botón y dicho así. */}
        {onConectar && f.ref && !clavesDeActivo.has(f.key) && !f.deActivoIdo && activosDePatrimonio.length > 0 && (
          <div style={{ ...E.linea, paddingTop: 12, display: "flex", flexDirection: "column", gap: 8 }} data-testid="conectar-activo">
            <span style={E.etiqueta}>{tx("¿Es de uno de tus activos?", "Does it belong to one of your assets?")}</span>
            <span style={E.chico}>{tx("Conéctalo y pasa al paso 1, dentro de ese activo: si vendes el activo, deja de contar. Esto sí cambia tus datos: queda guardado aunque no guardes el escenario.", "Link it and it moves to step 1, inside that asset. This does change your data: it's saved even if you don't save the scenario.")}</span>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <select style={{ ...E.campo, flex: "1 1 220px", maxWidth: 360 }} value={e.conectarA || ""} aria-label={tx(`Activo al que conectas ${f.nombre}`, `Asset to link ${f.nombre} to`)} onChange={(ev) => pon({ conectarA: ev.target.value })}>
                <option value="">{tx("Elige el activo", "Choose the asset")}</option>
                {activosDePatrimonio.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
              </select>
              <button type="button" style={{ ...E.secundario, opacity: e.conectarA ? 1 : 0.5 }} disabled={!e.conectarA} onClick={() => { onConectar(f.kind, f.ref, e.conectarA); setEd(null); }}>{tx("Conectar a este activo", "Link to this asset")}</button>
            </div>
          </div>
        )}
      </Panel>
    );
  };

  const renglon = (f, { conTipo = false, primero = false, de = null, sinCat = false } = {}) => {
    const vis = visible(f), est = estadoDe(f), c = f.cambio, abierto = ed && ed.key === f.key;
    const viejo = cambioViejo(f);
    const detalle = f.excluido ? motivoExcluido(f)
      : [Number(f.capital) > 0 && Number(f.tasa) > 0 && !(c && c.tipo === "cambia") ? tx(`Capital ${plata(f.capital)} al ${f.tasa} % ${f.tasaModo === "mensual" ? "mensual" : "anual"}`, `Capital ${plata(f.capital)} at ${f.tasa}%`) : null,
        tx(`${plata(vis.anual)} en ${año}`, `${plata(vis.anual)} in ${año}`), !est && f.supuesto ? f.supuesto : null].filter(Boolean).join(" · ");
    return (
      <div key={f.key} style={{ padding: "12px 0", ...(primero ? {} : E.linea) }} data-testid={`fila-${f.key}`}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", opacity: f.excluido ? 0.6 : 1 }}>
          <Interruptor on={!f.excluido} onClick={() => onInterruptor([f.key], !!f.excluido)} titulo={f.excluido ? tx(`Contar ${f.nombre} en ${año}`, `Count ${f.nombre} in ${año}`) : tx(`No contar ${f.nombre} en ${año}`, `Don't count ${f.nombre} in ${año}`)} />
          <div style={{ flex: "1 1 200px", minWidth: 0 }}>
            <div style={{ ...E.texto, overflowWrap: "anywhere" }}>
              {conTipo ? <span style={{ ...E.chico, marginRight: 6 }}>{TIPO[f.kind]}</span> : null}<span style={{ textDecoration: f.excluido ? "line-through" : "none" }}>{f.nombre}</span>{f.cat && !sinCat ? <span style={E.chico}> · {catTxt(f.cat)}</span> : null}
              {tieneCambio(f) && !f.excluido ? <span style={E.marca}>{tx("Cambiado", "Changed")}</span> : null}
            </div>
            <div style={E.chico}>{detalle}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginLeft: "auto" }}>
            <div style={{ ...E.cifra, textAlign: "right" }}>{vis.prom ? chico(tx("en promedio ", "avg. ")) : null}{f.kind === "ing" ? "+" : "−"}{plata(vis.v)}{chico(vis.suf)}</div>
            {!f.excluido && !f.vendido && <button type="button" style={E.secundario} aria-expanded={!!abierto} aria-label={tx(`Cambiar ${f.nombre}`, `Change ${f.nombre}`)} onClick={() => (abierto ? setEd(null) : abrirEditor(f))}>{tx("Cambiar", "Change")}</button>}
          </div>
        </div>
        {est && <div style={{ ...E.nota, color: C.text, marginTop: 6, paddingLeft: 48 }}>{est.txt}{est.deshacer ? <>{" "}<button type="button" style={E.enlace} onClick={() => onCambio(f.key, null)}>{tx("Deshacer", "Undo")}</button></> : null}</div>}
        {viejo && (
          <div role="note" style={{ ...E.nota, marginTop: 6, marginLeft: 48, padding: "8px 12px", borderRadius: R.md, border: `1px solid ${C.warn}`, color: C.text }}>
            {tx(`En este escenario lo cambiaste a ${plata(Number(c.monto) || 0)} al mes cuando en tus datos era ${plata(Number(c.base))}. Hoy en tus datos es ${plata(f.montoTipico || 0)} al mes.`, `In this scenario you set it to ${plata(Number(c.monto) || 0)}/mo when your data said ${plata(Number(c.base))}. Today your data says ${plata(f.montoTipico || 0)}/mo.`)}{" "}
            <button type="button" style={E.enlace} onClick={() => onCambio(f.key, null)}>{tx("Usar el de hoy", "Use today's")}</button>
          </div>
        )}
        {/* La deuda de un activo que vendes antes de este año y que esa venta no alcanza a pagar: se dice de qué era. */}
        {f.deActivoIdo && !f.excluido ? (
          <div style={{ ...E.chico, marginTop: 6, paddingLeft: 48 }} data-testid="de-activo-vendido-antes">
            {Number(añoHoy) > 0 && f.deActivoIdo.anio < Number(añoHoy)
              ? tx(`Era de ${f.deActivoIdo.activo}, que vendiste ${f.deActivoIdo.sinMes ? `en ${f.deActivoIdo.anio}` : `en ${mesF(f.deActivoIdo.mes)} de ${f.deActivoIdo.anio}`}: la venta no alcanzó para pagarla y sigue con su cuota.`, `It belonged to ${f.deActivoIdo.activo}, sold in ${f.deActivoIdo.anio}: the sale didn't cover it and its payment continues.`)
              : tx(`Es de ${f.deActivoIdo.activo}, que vendes ${f.deActivoIdo.sinMes ? `en ${f.deActivoIdo.anio}` : `en ${mesF(f.deActivoIdo.mes)} de ${f.deActivoIdo.anio}`}: la venta no alcanza para pagarla y sigue con su cuota.`, `It belongs to ${f.deActivoIdo.activo}, sold in ${f.deActivoIdo.anio}: the sale doesn't cover it and its payment continues.`)}
          </div>
        ) : null}
        {/* Conectado a un activo que ya no está en Patrimonio: por eso no sale dentro de ningún activo del paso 1. */}
        {f.ref && !f.excluido && !f.deActivoIdo && !clavesDeActivo.has(f.key) && (f.ref.activoId || f.ref.la || f.ref.link) ? (
          <div style={{ ...E.chico, marginTop: 6, paddingLeft: 48 }} data-testid="activo-perdido">{tx("Está conectado a un activo que no aparece en Patrimonio (quizá se borró o es una compra de «Próximos 10 años»). Toca «Cambiar» para conectarlo a otro.", "Linked to an asset that isn't in Net worth. Tap \"Change\" to link it to another.")}</div>
        ) : null}
        {abierto && editor(f, de)}
      </div>
    );
  };

  const navegar = (atras, adelante) => (
    <div className="fp-fila-botones fp-principal-primero" style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", margin: "20px 0 16px" }}>
      {atras ? <button type="button" style={E.secundario} onClick={atras[1]}>{atras[0]}</button> : <span />}
      <button type="button" style={E.principal} onClick={adelante[1]}>{adelante[0]}</button>
    </div>
  );
  /** Encabezado del paso: en cuál estás, la pregunta que responde y una línea de cómo se usa. */
  const cabeza = (n, pregunta, intro) => (
    <div style={{ marginBottom: 4 }}>
      <div style={E.paso}>{n}</div>
      <h2 style={E.pregunta}>{pregunta}</h2>
      <p style={E.sub}>{intro}</p>
    </div>
  );
  /** Título de sección (20/600, fuera de las tarjetas): qué es y cuánto hay. */
  const seccion = (titulo, resumen, { primera = false } = {}) => (
    <div style={{ display: "flex", alignItems: "baseline", gap: "2px 12px", flexWrap: "wrap", margin: primera ? "24px 0 12px" : "40px 0 12px" }}>
      <h3 style={E.seccion}>{titulo}</h3>
      {resumen ? <span style={E.nota}>{resumen}</span> : null}
    </div>
  );

  // ═══ Paso 1 · Lo que tienes ═══
  // ═══ 1-ene-2027 · «Antes de AAAA»: con qué empieza el año del plan, según lo escrito en Mi dinero ═══
  // (Santiago: «para el año siguiente debería primero mostrar qué activos se tienen para dicho año».) Lo que Patrimonio dice
  // que se vende antes, y lo decidido con ese capital en «Resultado», ya está aplicado: aquí se dice, para que se entienda por
  // qué un activo no aparece o por qué aparece una inversión nueva.
  const enFecha = (e) => (e.sinMes ? tx(`en ${e.anio}`, `in ${e.anio}`) : tx(`en ${mesF(e.mes)} de ${e.anio}`, `in ${mesL(e.mes)} ${e.anio}`));
  const textoDeAntes = (e) => {
    // Lo de un año que ya pasó se dice en pasado; lo del año en curso o de después, como plan («vendes»), igual que en «Resultado».
    const ya = Number(añoHoy) > 0 && e.anio < Number(añoHoy);
    const lista = enListaConY;
    // «su ingreso (Arriendo)», «sus gastos (Predial y Administración)» o, si son muchos, «sus 6 gastos».
    const sus = (l, uno, varios) => (!l || !l.length ? "" : l.length > 3 ? tx(`sus ${l.length} ${varios}`, `its ${l.length} ${varios}`) : tx(`${l.length === 1 ? "su" : "sus"} ${l.length === 1 ? uno : varios} (${lista(l)})`, `its ${l.length === 1 ? uno : varios} (${lista(l)})`));
    // Lo que se va con el activo: solo lo que de verdad tiene conectado.
    const seVa = () => {
      const partes = [sus(e.ingresos, tx("ingreso", "income"), tx("ingresos", "incomes")), sus(e.gastos, tx("gasto", "expense"), tx("gastos", "expenses")), sus(e.deudas, tx("deuda", "debt"), tx("deudas", "debts"))].filter(Boolean);
      const cuantos = (e.ingresos || []).length + (e.gastos || []).length + (e.deudas || []).length;
      const ni = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} ${tx("ni", "and")} ${partes[partes.length - 1]}` : partes[0] || "";
      const fin = tx(`En ${año} ya no está`, `In ${año} it is gone`);
      const sigue = e.deudasSiguen && e.deudasSiguen.length
        ? (e.deudasSiguen.length === 1 ? tx(` La venta no alcanza para pagar ${e.deudasSiguen[0]}: esa deuda sigue con su cuota.`, ` The sale doesn't cover ${e.deudasSiguen[0]}: that debt keeps its payment.`)
          : tx(` La venta no alcanza para pagar ${lista(e.deudasSiguen)}: esas deudas siguen con su cuota.`, ` The sale doesn't cover ${lista(e.deudasSiguen)}: those debts keep their payments.`))
        : "";
      return `${partes.length ? tx(`${fin}; tampoco ${cuantos === 1 ? "cuenta" : "cuentan"} ${ni}.`, `${fin}; ${ni} no longer ${cuantos === 1 ? "counts" : "count"} either.`) : `${fin}.`}${sigue}`;
    };
    if (e.tipo === "vende") return `${ya ? tx(`Vendiste ${e.nombre} ${enFecha(e)}.`, `You sold ${e.nombre} ${enFecha(e)}.`) : tx(`Vendes ${e.nombre} ${enFecha(e)}.`, `You sell ${e.nombre} ${enFecha(e)}.`)} ${seVa()}`;
    if (e.tipo === "vence") return `${ya ? tx(`Se te venció ${e.nombre} ${enFecha(e)}.`, `${e.nombre} matured ${enFecha(e)}.`) : tx(`Se te vence ${e.nombre} ${enFecha(e)}.`, `${e.nombre} matures ${enFecha(e)}.`)} ${seVa()}`;
    if (e.tipo === "usa") return e.parte
      ? (ya ? tx(`Usaste ${plata(e.monto)} de ${e.nombre} ${enFecha(e)}. En ${año} te queda el resto.`, `You used ${plata(e.monto)} of ${e.nombre} ${enFecha(e)}. In ${año} you have the rest.`)
        : tx(`Usas ${plata(e.monto)} de ${e.nombre} ${enFecha(e)}. En ${año} te queda el resto.`, `You use ${plata(e.monto)} of ${e.nombre} ${enFecha(e)}. In ${año} you have the rest.`))
      : `${ya ? tx(`Usaste todo ${e.nombre} ${enFecha(e)}.`, `You used all of ${e.nombre} ${enFecha(e)}.`) : tx(`Usas todo ${e.nombre} ${enFecha(e)}.`, `You use all of ${e.nombre} ${enFecha(e)}.`)} ${seVa()}`;
    if (e.tipo === "paga") return ya ? tx(`Pagaste ${e.nombre} con tu capital ${enFecha(e)}. En ${año} ya no tiene cuota.`, `You paid off ${e.nombre} with your capital ${enFecha(e)}. In ${año} it has no payment.`)
      : tx(`Pagas ${e.nombre} con tu capital ${enFecha(e)}. En ${año} ya no tiene cuota.`, `You pay off ${e.nombre} with your capital ${enFecha(e)}. In ${año} it has no payment.`);
    if (e.tipo === "abona") return ya ? tx(`Abonaste ${plata(e.monto)} a ${e.nombre} con tu capital ${enFecha(e)}: sigue con su cuota.`, `You paid ${plata(e.monto)} toward ${e.nombre} with your capital ${enFecha(e)}: it keeps its payment.`)
      : tx(`Abonas ${plata(e.monto)} a ${e.nombre} con tu capital ${enFecha(e)}: sigue con su cuota.`, `You pay ${plata(e.monto)} toward ${e.nombre} with your capital ${enFecha(e)}: it keeps its payment.`);
    const paga = e.renta > 0 ? tx(` En ${año} te paga ${plata(e.renta)} al mes.`, ` In ${año} it pays you ${plata(e.renta)} a month.`) : "";
    if (e.tipo === "invierte") return `${ya ? tx(`Creaste la inversión ${e.nombre} con ${plata(e.monto)} ${enFecha(e)}.`, `You created the investment ${e.nombre} with ${plata(e.monto)} ${enFecha(e)}.`) : tx(`Creas la inversión ${e.nombre} con ${plata(e.monto)} ${enFecha(e)}.`, `You create the investment ${e.nombre} with ${plata(e.monto)} ${enFecha(e)}.`)}${paga}`;
    if (e.tipo === "aporta") {
      const frase = ya ? tx(`Le invertiste ${plata(e.monto)} a ${e.nombre} ${enFecha(e)}`, `You invested ${plata(e.monto)} in ${e.nombre} ${enFecha(e)}`) : tx(`Le inviertes ${plata(e.monto)} a ${e.nombre} ${enFecha(e)}`, `You invest ${plata(e.monto)} in ${e.nombre} ${enFecha(e)}`);
      if (e.yaNoEsta) return `${frase} ${ya ? tx("(después lo vendiste).", "(you sold it later).") : tx("(después lo vendes).", "(you sell it later).")}`;
      return `${frase}.${e.renta > 0 ? tx(` En ${año} te paga ${plata(e.renta)} más al mes.`, ` In ${año} it pays you ${plata(e.renta)} more a month.`) : ""}`;
    }
    return "";
  };
  // El escenario decide (29-dic, Santiago: «los escenarios se pueden hacer a gusto… en uno puede decir que sí se vende o
  // cambiarla a otro año o decir no se vende»). Lo que Patrimonio vende antes se puede conservar en este escenario, y volver.
  const conservadoDe = (id) => ((antes && antes.conservados) || []).find((v) => String(v.activoId) === String(id)) || null;
  /** Lo que Patrimonio dice de ese activo. En su propia tarjeta va sin el nombre (`corto`): ya es el título. */
  const diceEnPatrimonio = (v, corto = false) => {
    const ya = Number(añoHoy) > 0 && v.anio < Number(añoHoy);
    const cuando = enFecha(v);
    if (v.tipo === "vence") return corto ? (ya ? tx(`En Patrimonio dice que se te venció ${cuando}.`, `Net worth says it matured ${cuando}.`) : tx(`En Patrimonio dice que se te vence ${cuando}.`, `Net worth says it matures ${cuando}.`))
      : (ya ? tx(`En Patrimonio dice que ${v.nombre} se te venció ${cuando}.`, `Net worth says ${v.nombre} matured ${cuando}.`) : tx(`En Patrimonio dice que ${v.nombre} se te vence ${cuando}.`, `Net worth says ${v.nombre} matures ${cuando}.`));
    const que = corto ? tx("lo", "it") : v.nombre;
    if (v.liquidez) return ya ? tx(`En Patrimonio dice que ${corto ? "lo usaste" : `usaste ${que}`} ${cuando}.`, `Net worth says you used ${que} ${cuando}.`) : tx(`En Patrimonio dice que ${corto ? "lo usas" : `usas ${que}`} ${cuando}.`, `Net worth says you use ${que} ${cuando}.`);
    return ya ? tx(`En Patrimonio dice que ${corto ? "lo vendiste" : `vendiste ${que}`} ${cuando}.`, `Net worth says you sold ${que} ${cuando}.`) : tx(`En Patrimonio dice que ${corto ? "lo vendes" : `vendes ${que}`} ${cuando}.`, `Net worth says you sell ${que} ${cuando}.`);
  };
  /** Qué hace este escenario con un activo que Patrimonio vende antes: lo conserva, o lo vende (o usa) en el año del plan. */
  const enEsteEscenario = (v) => {
    const a = activosAnio.find((x) => String(x.id) === String(v.activoId));
    if (a && a.estado !== "sigue") return a.liquidez ? tx(`En este escenario lo usas en ${mesF(a.mes)} de ${año}.`, `In this scenario you use it in ${mesL(a.mes)} ${año}.`) : tx(`En este escenario lo vendes en ${mesF(a.mes)} de ${año}.`, `In this scenario you sell it in ${mesL(a.mes)} ${año}.`);
    return v.tipo === "vence" ? tx("En este escenario lo renuevas.", "In this scenario you renew it.") : v.liquidez ? tx("En este escenario no lo usas.", "In this scenario you don't use it.") : tx("En este escenario lo conservas.", "In this scenario you keep it.");
  };
  // ¿Hay algo que decir de «antes del año»? (lo aplicado, lo que el escenario decidió distinto, o lo suyo que ya no aplica)
  const hayBloqueAntes = !!(antes && ((antes.hay && antes.lista.length) || (antes.conservados || []).length)) || (yaNoAplica || []).length > 0;
  const antesDelAnio = () => {
    const hayLista = !!(antes && antes.hay && antes.lista.length), conservados = (antes && antes.conservados) || [], sinCapital = (antes && antes.sinCapital) || [];
    const enListaAntes = enListaConY;
    const decisionTxt = (e) => (e.tipo === "paga" ? tx(`pagar ${e.nombre}`, `paying off ${e.nombre}`) : e.tipo === "abona" ? tx(`abonar ${plata(e.monto)} a ${e.nombre}`, `paying ${plata(e.monto)} toward ${e.nombre}`)
      : e.tipo === "invierte" ? tx(`crear la inversión ${e.nombre}`, `creating the investment ${e.nombre}`) : tx(`invertirle ${plata(e.monto)} a ${e.nombre}`, `investing ${plata(e.monto)} in ${e.nombre}`));
    if (!hayBloqueAntes) return null;
    const hoyA = Number(añoHoy) > 0 ? Number(añoHoy) : null;
    // El capital sin decidir, año por año. El de un año que ya pasó no se puede decidir ya: no se dice. El del año en curso se
    // decide en «Resultado» de este año. El de un año que todavía no llega (un plan de dos años adelante) no se puede decidir
    // en ninguna parte todavía: se dice así, sin mandar a una pantalla que no deja (revisión independiente del PR 280).
    const sinDecidir = hayLista ? (antes.porUsarDe || []).filter((x) => hoyA == null || x.anio >= hoyA) : [];
    const textoSinDecidir = (x) => (x.enEscenario
      // En este escenario ese año se cuenta distinto de Mi dinero (se conserva algo que ahí se vende): no se manda a «Resultado».
      ? tx(`En este escenario, de lo que te llega en ${x.anio} quedan ${plata(x.monto)} sin usar: no cuentan en ${año}.`, `In this scenario, ${plata(x.monto)} of what comes in during ${x.anio} is left unused: it does not count in ${año}.`)
      : hoyA != null && x.anio > hoyA
      ? tx(`De lo que vendes en ${x.anio} te quedan ${plata(x.monto)} que todavía no se pueden decidir: eso se decide en «Resultado ${x.anio}», cuando empiece ese año. No cuentan en ${año}.`,
        `From what you sell in ${x.anio} you have ${plata(x.monto)} that can't be decided yet: that is decided in "Result ${x.anio}" once that year starts. It does not count in ${año}.`)
      : tx(`Te quedan ${plata(x.monto)} del capital de ${x.anio} sin decidir: todavía no cuentan en ${año}. Se decide en «Resultado ${x.anio}».`,
        `You have ${plata(x.monto)} of the ${x.anio} capital still undecided: it does not count in ${año} yet. It is decided in "Result ${x.anio}".`));
    // ¿Algo de lo que se dice aquí es del año en curso? (una venta, una decisión, un capital sin decidir o una venta conservada)
    const esteAño = hoyA != null && ((hayLista && (antes.lista.some((e) => e.anio === hoyA) || sinDecidir.some((x) => x.anio === hoyA))) || conservados.some((v) => v.anio === hoyA));
    // Una venta del año en curso (o de después) todavía es un plan: este escenario puede no hacerla. Una de un año que ya pasó, no.
    const sePuedeConservar = (e) => e.activoId != null && !e.parte && !(hoyA != null && e.anio < hoyA);
    const conservar = (e) => (e.tipo === "vence" ? tx("Renovarlo en este escenario", "Renew it in this scenario") : e.tipo === "usa" ? tx("No usarlo en este escenario", "Don't use it in this scenario") : tx("Conservarlo en este escenario", "Keep it in this scenario"));
    // El impuesto por lo vendido el año anterior se paga en el año del plan, y las cuentas del plan no lo traen: se dice.
    const go = hayLista ? antes.impuestoPorVender : null;
    const goPasado = go && hoyA != null && go.anio < hoyA;
    const textoGO = !go ? "" : [
      go.total > 0.5 ? (goPasado
        ? tx(`Por lo que vendiste en ${go.anio} pagarías cerca de ${plata(go.total)} de impuesto (ganancia ocasional) en ${año}.`, `On what you sold in ${go.anio} you'd pay about ${plata(go.total)} in tax (capital gains) in ${año}.`)
        : tx(`Por lo que vendes en ${go.anio} pagarías cerca de ${plata(go.total)} de impuesto (ganancia ocasional) en ${año}.`, `On what you sell in ${go.anio} you'd pay about ${plata(go.total)} in tax (capital gains) in ${año}.`)) : "",
      go.sinCosto.length ? tx(`${go.total > 0.5 ? "No incluye" : `Puede haber impuesto (ganancia ocasional) en ${año} por`} ${go.sinCosto.join(" ni ")}: falta su valor de compra en Patrimonio para estimarlo.`, `${go.total > 0.5 ? "Not included" : `There may be tax (capital gains) in ${año} on`}: ${go.sinCosto.join(", ")} (purchase cost missing in Net worth).`) : "",
      go.total > 0.5 || go.sinCosto.length ? tx("No está en las cuentas de este plan. Es un estimado; valídalo con tu contador.", "It is not in this plan's numbers. It's an estimate; check with your accountant.") : "",
    ].filter(Boolean).join(" ");
    // Lo que este escenario había cambiado o decidido y que ya no corre por lo que pasa antes (sigue guardado).
    const noAplicaTxt = (x) => {
      if (x.tipo === "cambio") return x.causa === "pagada" ? tx(`El cambio que le hiciste a ${x.nombre}: esa deuda ya queda pagada antes.`, `Your change to ${x.nombre}: that debt is already paid off earlier.`)
        : tx(`El cambio que le hiciste a ${x.nombre}: se va con ${x.activo || "su activo"}.`, `Your change to ${x.nombre}: it goes with ${x.activo || "its asset"}.`);
      if (x.tipo === "paga") return tx(`Pagar ${x.nombre} con tu capital de ${año}: esa deuda ya queda pagada antes.`, `Paying off ${x.nombre} with your ${año} capital: that debt is already paid off earlier.`);
      if (x.tipo === "vende") return tx(`Vender ${x.nombre || "una inversión"} en ${año}: en este escenario esa inversión no existe.`, `Selling ${x.nombre || "an investment"} in ${año}: that investment doesn't exist in this scenario.`);
      return x.causa === "vendido" ? tx(`Invertirle ${plata(x.monto)} a ${x.nombre}: ese activo ya no está en ${año}.`, `Investing ${plata(x.monto)} in ${x.nombre}: that asset is gone in ${año}.`)
        : tx(`Invertirle ${plata(x.monto)} a ${x.nombre}: en este escenario esa inversión no existe.`, `Investing ${plata(x.monto)} in ${x.nombre}: that investment doesn't exist in this scenario.`);
    };
    return (
      <section data-testid="antes-del-anio">
        {seccion(tx(`Antes de ${año}`, `Before ${año}`), tx("según lo que tienes escrito en Mi dinero", "from what is written in My money"), { primera: true })}
        {hayLista && <>
          <div style={{ ...E.nota, marginBottom: 8 }}>{tx(`Tu ${año} empieza como termina el año anterior. Esto ya está aplicado abajo:`, `Your ${año} starts the way the previous year ends. This is already applied below:`)}</div>
          <ul style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 6 }}>
            {antes.lista.map((e, i) => (
              <li key={i} style={E.texto}>
                {textoDeAntes(e)}
                {sePuedeConservar(e) ? <> <button type="button" data-testid={`conservar-${e.activoId}`} style={{ ...E.enlace, fontSize: 13 }} aria-label={`${conservar(e)}: ${e.nombre}`} onClick={() => onVenta(e.activoId, { vende: false, noVende: true })}>{conservar(e)}</button></> : null}
              </li>
            ))}
            {sinDecidir.map((x) => <li key={`resta${x.anio}`} style={E.texto} data-testid="antes-por-usar">{textoSinDecidir(x)}</li>)}
            {/* Si lo decidido pasa de lo que llega (también lo avisa «Resultado» de ese año), aquí se dice: todo eso está contado. */}
            {(antes.faltaDe || []).map((x) => <li key={`falta${x.anio}`} style={{ ...E.texto, color: C.danger }} data-testid="antes-falta">{hoyA != null && x.anio < hoyA
              ? tx(`En ${x.anio} lo que decidiste con tu capital pasó en ${plata(x.monto)} de lo que te llegó de tus ventas.`, `In ${x.anio} what you decided with your capital exceeded your sales proceeds by ${plata(x.monto)}.`)
              : tx(`En ${x.anio} lo que decides con tu capital pasa en ${plata(x.monto)} de lo que te llega de tus ventas.`, `In ${x.anio} what you decide with your capital exceeds your sales proceeds by ${plata(x.monto)}.`)}</li>)}
            {textoGO ? <li style={E.texto} data-testid="antes-impuesto-venta">{textoGO}</li> : null}
          </ul>
        </>}
        {conservados.length > 0 && (
          <div data-testid="distinto-de-patrimonio" style={{ marginTop: hayLista ? 12 : 0 }}>
            <div style={{ ...E.nota, marginBottom: 8 }}>{tx("En este escenario decidiste algo distinto de lo que dice Patrimonio:", "In this scenario you decided something different from Net worth:")}</div>
            <ul style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 6 }}>
              {conservados.map((v) => (
                <li key={String(v.activoId)} style={E.texto}>
                  {diceEnPatrimonio(v)} {enEsteEscenario(v)}{" "}
                  <button type="button" data-testid={`volver-a-patrimonio-${v.activoId}`} style={{ ...E.enlace, fontSize: 13 }} aria-label={tx(`Volver a lo que dice Patrimonio: ${v.nombre}`, `Back to what Net worth says: ${v.nombre}`)} onClick={() => onVenta(v.activoId, { vende: false, noVende: false })}>{tx("Volver a lo que dice Patrimonio", "Back to what Net worth says")}</button>
                </li>
              ))}
              {/* Sin esa venta el capital de ese año es otro: si lo decidido con él ya no alcanza, aquí no corre, y se dice (la deuda vuelve, la inversión no existe). */}
              {sinCapital.length > 0 && (
                <li style={E.texto} data-testid="sin-capital">
                  {/* En singular o plural y en el tiempo que toca; si lo que deja de contar es de varios años, cada cosa dice el suyo. */}
                  {/* Tercera revisión: no siempre es que no alcance. Sin esa venta el capital puede llegar completo pero más tarde, y
                      lo decidido para antes ya no corre: se dice lo que cambia (cuánto o desde cuándo), sin afirmar que «no alcanza». */}
                  {tx(`${conservados.length > 1 ? "Sin esas ventas" : "Sin esa venta"} cambia el capital con el que contabas (cuánto llega o desde qué mes), así que en este escenario no cuenta lo que ${sinCapital.every((e) => hoyA != null && e.anio < hoyA) ? "decidiste" : "decides"} con él: `,
                    `Without ${conservados.length > 1 ? "those sales" : "that sale"} the capital you counted on changes (how much arrives, or from which month), so in this scenario what you ${sinCapital.every((e) => hoyA != null && e.anio < hoyA) ? "decided" : "decide"} with it doesn't count: `)}
                  {enListaAntes(sinCapital.map((e) => (new Set(sinCapital.map((z) => z.anio)).size > 1 ? tx(`${decisionTxt(e)} en ${e.anio}`, `${decisionTxt(e)} in ${e.anio}`) : decisionTxt(e))))}.
                </li>
              )}
            </ul>
          </div>
        )}
        {(yaNoAplica || []).length > 0 && (
          <div data-testid="ya-no-aplica" style={{ marginTop: hayLista || conservados.length ? 12 : 0 }}>
            <div style={{ ...E.nota, marginBottom: 8 }}>{tx(`De este escenario ya no cuenta, por lo que pasa antes de ${año}:`, `From this scenario, no longer counted because of what happens before ${año}:`)}</div>
            <ul style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 6 }}>
              {yaNoAplica.map((x, i) => (
                <li key={x.id ?? i} style={E.texto}>
                  {noAplicaTxt(x)}
                  {onOlvidar ? <> <button type="button" style={{ ...E.enlace, fontSize: 13 }} aria-label={tx(`Quitar del escenario: ${x.nombre}`, `Remove from the scenario: ${x.nombre}`)} onClick={() => onOlvidar(x)}>{tx("Quitar", "Remove")}</button></> : null}
                </li>
              ))}
            </ul>
            <div style={{ ...E.chico, marginTop: 6 }}>{tx("Sigue guardado en el escenario: si eso cambia, vuelve a contar.", "It stays saved in the scenario: if that changes, it counts again.")}</div>
          </div>
        )}
        <div style={{ ...E.chico, marginTop: 8, display: "flex", gap: "2px 14px", flexWrap: "wrap", alignItems: "center" }}>
          {/* «Resultado» de este año solo se nombra si algo de lo dicho arriba es de este año (en un plan de dos años adelante puede no haber nada). */}
          <span>{esteAño
            ? tx(`La venta se cambia en Patrimonio; lo que haces con el capital de ${hoyA}, en «Resultado ${hoyA}».`, `The sale is changed in Net worth; what you do with the ${hoyA} capital, in "Result ${hoyA}".`)
            : tx("La venta se cambia en Patrimonio.", "The sale is changed in Net worth.")}</span>
          {onNavigate ? <button type="button" style={{ ...E.enlace, fontSize: 12 }} onClick={() => onNavigate("inv")}>{tx("Ir a Patrimonio", "Go to Net worth")}</button> : null}
          {onNavigate && esteAño ? <button type="button" style={{ ...E.enlace, fontSize: 12 }} onClick={() => onNavigate("flujo")}>{tx(`Ir a Resultado ${hoyA}`, `Go to Result ${hoyA}`)}</button> : null}
        </div>
      </section>
    );
  };
  /** En el activo que creas con tu capital, al que le inviertes o del que usas una parte antes de este año: por qué su valor no es el de hoy. */
  const notaDeAntes = (a) => {
    const n = antes && antes.notaActivo ? antes.notaActivo[a.id] : null;
    if (!n) return null;
    const ya = Number(añoHoy) > 0 && n.anio < Number(añoHoy);
    const cuando = n.sinMes ? tx(`en ${n.anio}`, `in ${n.anio}`) : tx(`en ${mesF(n.mes)} de ${n.anio}`, `in ${mesL(n.mes)} ${n.anio}`);
    if (n.tipo === "invierte") return ya ? tx(` · La creaste con tu capital ${cuando}`, ` · You created it with your capital ${cuando}`) : tx(` · La creas con tu capital ${cuando}`, ` · You create it with your capital ${cuando}`);
    if (n.tipo === "usa") return ya ? tx(` · Ya sin los ${plata(n.monto)} que usaste ${cuando}`, ` · Without the ${plata(n.monto)} you used ${cuando}`) : tx(` · Ya sin los ${plata(n.monto)} que usas ${cuando}`, ` · Without the ${plata(n.monto)} you use ${cuando}`);
    return ya ? tx(` · Incluye ${plata(n.monto)} que le invertiste con tu capital ${cuando}`, ` · Includes ${plata(n.monto)} you invested with your capital ${cuando}`)
      : tx(` · Incluye ${plata(n.monto)} que le inviertes con tu capital ${cuando}`, ` · Includes ${plata(n.monto)} you invest with your capital ${cuando}`);
  };

  const paso1 = () => {
    const nuevas = usos.filter((u) => u.tipo === "invierte");
    const aportesDe = (a) => usos.filter((u) => u.tipo === "aporta" && u.activoId === a.id);
    // 29-dic-2026 (Santiago: «es desordenado… es un proceso que sube, baja»). Los activos van en una sola lista, en el orden de
    // Patrimonio, y no cambian de lugar: al vender uno se queda donde está, se marca como vendido y ahí mismo sale el botón
    // para decidir qué hacer con el capital. (Antes saltaba a otra sección, arriba, y había que subir a buscarlo.)
    const vendidos = activosAnio.filter((a) => a.estado !== "sigue"), siguen = activosAnio.filter((a) => a.estado === "sigue");
    const filasDeActivo = (a) => [...a.ligados.map((l) => filaDe(l.key)), ...a.deudas.map((d) => filaDe(d.key))].filter(Boolean);
    const alternar = (id) => { setAbierto1((x) => (x === id ? null : id)); setEd(null); };
    // El formulario abre con lo que ya se sabe: el mes y el precio de la venta (de este escenario o de Patrimonio) o, si no hay, enero y lo que vale hoy.
    const abrirVenta = (a) => { setFv({ id: a.id, mes: a.mes || 1, precio: String(Math.round(a.precio || a.valorHoy) || "") }); setAbierto1(null); setEd(null); setFu(null); setFn(null); };
    // Si Patrimonio lo vende antes de este año y aquí se conserva, «no venderlo» es seguir conservándolo (no que desaparezca).
    const noVender = (a) => onVenta(a.id, parcheNoVender(a, !!conservadoDe(a.id)));
    const guardarVenta = () => { onVenta(fv.id, { vende: true, noVende: false, mes: Number(fv.mes) || 1, precio: aNumero(fv.precio) || undefined }); setAbierto1(fv.id); setFv(null); };
    // El efectivo y las cuentas no «se venden»: se usan.
    const botonVender = (a) => <button type="button" style={E.secundario} aria-label={a.liquidez ? tx(`Usar ${a.nombre} en ${año}`, `Use ${a.nombre} in ${año}`) : tx(`Vender ${a.nombre} en ${año}`, `Sell ${a.nombre} in ${año}`)} onClick={() => abrirVenta(a)}>{a.liquidez ? tx(`Usar en ${año}`, `Use in ${año}`) : tx(`Vender en ${año}`, `Sell in ${año}`)}</button>;
    const notaConserva = tx(`En Patrimonio dijiste que lo vendes en ${año}. En este escenario lo conservas.`, `Net worth has it sold in ${año}. In this scenario you keep it.`);
    const txtParecen = (k) => (k === 1 ? tx("1 cosa parece suya", "1 item looks like its own") : tx(`${k} cosas parecen suyas`, `${k} items look like its own`));
    /** Lo que parece de este activo y no está conectado: se conecta aquí mismo, o se dice que no es suyo. */
    const listaParecen = (a) => {
      const l = parecen(a);
      if (!l.length) return null;
      return (
        <div role="note" data-testid={`parecen-${a.id}`} style={{ marginTop: 8, padding: "10px 12px", borderRadius: R.md, border: `1px solid ${C.warn}` }}>
          <div style={{ ...E.etiqueta, color: C.text }}>{l.length === 1 ? tx("Esto parece de este activo y no está conectado", "This looks like it belongs to this asset and isn't linked") : tx("Esto parece de este activo y no está conectado", "These look like they belong to this asset and aren't linked")}</div>
          <div style={E.chico}>{tx("Conectado, cuenta con el activo: si lo vendes, deja de contar. Conectar sí cambia tus datos: queda guardado aunque no guardes el escenario.", "Once linked it goes with the asset: if you sell it, it stops counting. Linking does change your data.")}</div>
          {l.map((x) => (
            <div key={x.key} style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "8px 0 0" }}>
              <span style={{ ...E.texto, flex: "1 1 200px", minWidth: 0, overflowWrap: "anywhere" }}><span style={{ ...E.chico, marginRight: 6 }}>{TIPO[x.kind]}</span>{x.nombre}{chico(tx(` · ${plata(x.montoTipico)} al mes`, ` · ${plata(x.montoTipico)}/mo`))}</span>
              <span style={{ display: "flex", gap: 6, flexWrap: "wrap", marginLeft: "auto" }}>
                <button type="button" style={E.secundario} aria-label={tx(`Conectar ${x.nombre} a ${a.nombre}`, `Link ${x.nombre} to ${a.nombre}`)} onClick={() => onConectar(x.kind, x.ref, a.id)}>{tx("Sí, conectarlo", "Yes, link it")}</button>
                <button type="button" style={E.secundario} aria-label={tx(`${x.nombre} no es de ${a.nombre}`, `${x.nombre} isn't ${a.nombre}'s`)} onClick={() => onConectar(x.kind, x.ref, "", true)}>{tx("No es suyo", "Not its own")}</button>
              </span>
            </div>
          ))}
        </div>
      );
    };
    // El formulario de venta dice antes de confirmar cuánto capital deja (precio − su deuda) y qué deja de contar, con nombre.
    const formVenta = (a) => {
      const usa = a.liquidez, mes = Number(fv.mes) || 1;
      const escrito = aNumero(fv.precio) || a.valorHoy;
      // Del efectivo y las cuentas no se usa más de lo que hay. La cuenta es la misma del motor (cuentaDeVenta).
      const pasaDe = usa && a.valorHoy > 0 && escrito > a.valorHoy + 0.5;
      const precio = pasaDe ? a.valorHoy : escrito;
      const cta = cuentaDeVenta(a.deudas, precio, mes, usos);
      const pagadas = cta.deudas.filter((d) => d.pagada), pendientes = cta.deudas.filter((d) => !d.pagada && !d.pagadaAntes);
      // Usar una parte del efectivo no apaga lo que tiene conectado; usarlo todo (o vender), sí.
      const apaga = !usa || precio >= a.valorHoy - 1;
      const seVan = [...(apaga ? a.ligados.map((l) => filaDe(l.key)) : []), ...pagadas.map((d) => filaDe(d.key))].filter(Boolean);
      const tieneConectado = a.ligados.length + a.deudas.length > 0;
      return (
        <Panel estilo={{ margin: "12px 16px 16px" }} data-testid={`form-venta-${a.id}`}>
          <div style={E.nombre}>{usa ? tx(`Usar ${a.nombre} en ${año}`, `Use ${a.nombre} in ${año}`) : tx(`Vender ${a.nombre} en ${año}`, `Sell ${a.nombre} in ${año}`)}</div>
          <div style={E.rejilla}>
            <Campo etiqueta={usa ? tx("¿En qué mes lo usas?", "Which month do you use it?") : tx("¿En qué mes lo vendes?", "Which month do you sell it?")}><SelMes valor={fv.mes} onChange={(v) => setFv({ ...fv, mes: v })} /></Campo>
            <Campo etiqueta={usa ? tx("¿Cuánto usas?", "How much do you use?") : tx("¿En cuánto lo vendes?", "For how much?")} nota={usa ? (pasaDe ? tx(`Tienes ${plata(a.valorHoy)}: no puedes usar más. Se toma ese valor.`, `You have ${plata(a.valorHoy)}: you can't use more.`) : tx(`Tienes ${plata(a.valorHoy)}.`, `You have ${plata(a.valorHoy)}.`)) : notaDeAntes(a) ? tx(`Vale ${plata(a.valorHoy)} al empezar ${año}.`, `Worth ${plata(a.valorHoy)} at the start of ${año}.`) : tx(`Hoy vale ${plata(a.valorHoy)}.`, `Worth ${plata(a.valorHoy)} today.`)}><CampoPlata valor={fv.precio} onChange={(v) => setFv({ ...fv, precio: v })} /></Campo>
          </div>
          <div style={E.texto} data-testid="cuenta-venta">
            {cta.pagoDeudas > 0
              ? <>{plata(precio)} − {plata(cta.pagoDeudas)} {tx(`de su deuda (${pagadas.map((d) => d.nombre).join(", ")})`, `of its debt (${pagadas.map((d) => d.nombre).join(", ")})`)} = <b>{plata(cta.disponible)}</b> {tx("de capital disponible.", "available capital.")}</>
              : <>{tx("Te quedan ", "You keep ")}<b>{plata(cta.disponible)}</b>{tx(" de capital disponible.", " as available capital.")}</>}
            {pendientes.length > 0 ? <span style={{ color: C.danger }}>{" "}{tx(`No alcanza para pagar ${pendientes.map((d) => `${d.nombre} (${plata(d.saldo)})`).join(" ni ")}: sigue con su cuota.`, `Not enough to pay off ${pendientes.map((d) => d.nombre).join(", ")}: the payment continues.`)}</span> : null}
          </div>
          {/* Con nombre y valor, lo que deja de contar desde ese mes (lo mismo que hará el motor al confirmar). */}
          {(!usa || tieneConectado) && (
            <div data-testid="deja-de-contar">
              {seVan.length > 0 ? (<>
                <div style={E.etiqueta}>{tx(`Desde ${mesF(mes)} deja de contar:`, `From ${mesL(mes)} these stop counting:`)}</div>
                {seVan.map((f) => (
                  <div key={f.key} style={{ display: "flex", justifyContent: "space-between", columnGap: 12, rowGap: 0, padding: "6px 0", flexWrap: "wrap" }}>
                    <span style={E.texto}><span style={{ ...E.chico, marginRight: 6 }}>{TIPO[f.kind]}</span>{f.nombre}</span>
                    <span style={E.nota}>{f.kind === "ing" ? "+" : "−"}{plata(f.montoTipico || 0)}{tx(" al mes", "/mo")}</span>
                  </div>
                ))}
              </>) : <div style={E.nota}>{usa
                ? tx("Usas solo una parte: lo que tiene conectado sigue igual.", "You use only part of it: what's linked to it stays the same.")
                : tx("No tiene nada conectado: al venderlo no cambia ningún ingreso, gasto ni deuda.", "Nothing is linked to it: selling it changes no income, expense or debt.")}</div>}
            </div>
          )}
          {listaParecen(a)}
          <div style={E.chico}>{tx("Solo cambia este escenario; en Patrimonio no se toca nada.", "Only this scenario changes; Net worth is untouched.")}</div>
          <div style={E.pie}>
            <button type="button" style={E.secundario} onClick={() => setFv(null)}>{tx("Cancelar", "Cancel")}</button>
            <button type="button" style={E.principal} onClick={guardarVenta}>{usa ? tx("Confirmar el uso", "Confirm") : tx("Confirmar la venta", "Confirm the sale")}</button>
          </div>
        </Panel>
      );
    };
    /** Lo que le inviertes a un activo con tu capital. Si después lo vendes, su renta extra llega hasta el mes anterior a la venta. */
    const lineaAporte = (u, conLinea, hastaMes = 12) => {
      const desde = mesRenta(u), paga = Number(u.renta) > 0 && desde <= hastaMes;
      return (
        <div key={u.id} style={{ padding: "12px 0", ...(conLinea ? E.linea : {}), display: "flex", justifyContent: "space-between", gap: "4px 12px", flexWrap: "wrap" }}>
          <span style={E.texto}><span style={{ ...E.chico, marginRight: 6 }}>{tx(`Nuevo en ${año}`, `New in ${año}`)}</span>{tx(`En ${mesF(u.mes)} le inviertes ${plata(u.monto)} del capital de tus ventas.`, `In ${mesL(u.mes)} you invest ${plata(u.monto)} from your sales capital.`)} <button type="button" style={E.enlace} onClick={() => irA(2)}>{tx("Cambiar en el paso 2", "Edit in step 2")}</button></span>
          <span style={{ ...E.cifra, marginLeft: "auto" }}>{paga
            ? <>+{plata(u.renta)}{chico(hastaMes < 12 ? tx(` al mes, de ${mesF(desde)} a ${mesF(hastaMes)}`, `/mo, ${mesL(desde)} to ${mesL(hastaMes)}`) : tx(` al mes desde ${mesF(desde)}`, `/mo from ${mesL(desde)}`))}</>
            : chico(Number(u.renta) > 0 ? tx("no alcanza a pagarte renta antes de la venta", "no income before the sale") : tx("sin renta", "no income"))}</span>
        </div>
      );
    };
    // Un activo con algo suyo (o vendido): bloque con encabezado que se abre.
    const activo = (a) => {
      const c = cfgVentas[a.id] || {};
      const rows = filasDeActivo(a), aportes = aportesDe(a), suyos = parecen(a);
      const rentaAportes = filas.filter((f) => f.origen === "venta" && f.activoId === a.id);
      const netoMes = ceros().map((_, i) => rows.filter((f) => !f.excluido).reduce((t, f) => t + SIGNO[f.kind] * (Number(f.meses[i]) || 0), 0) + rentaAportes.reduce((t, f) => t + (Number(f.meses[i]) || 0), 0));
      const neto = suma(netoMes), parejo = Math.max(...netoMes) - Math.min(...netoMes) < 1;
      const vendido = a.estado !== "sigue", enVenta = fv && fv.id === a.id, seAbre = vendido || rows.length > 0 || aportes.length > 0 || suyos.length > 0, abierto = abierto1 === a.id && seAbre;
      const cuenta = (k, uno, varios) => { const n = rows.filter((f) => f.kind === k).length; return n ? `${n} ${n === 1 ? uno : varios}` : null; };
      const tiene = [cuenta("ing", tx("ingreso", "income"), tx("ingresos", "incomes")), cuenta("gas", tx("gasto", "expense"), tx("gastos", "expenses")), cuenta("deu", tx("deuda", "debt"), tx("deudas", "debts"))].filter(Boolean);
      const totalAportes = aportes.reduce((t, u) => t + (Number(u.monto) || 0), 0);
      const partes = [tiene.length ? `${tx("Tiene", "Has")}: ${tiene.join(", ")}` : null, aportes.length ? tx(`En ${año} le inviertes ${plata(totalAportes)}`, `In ${año} you invest ${plata(totalAportes)} in it`) : null].filter(Boolean);
      const nRevisar = revisarEn(clavesDe(a));
      const titulo = a.estado === "vende"
        ? (a.liquidez ? tx(`${a.nombre}: lo usas en ${mesF(a.mes)} de ${año}`, `${a.nombre}: used in ${mesL(a.mes)} ${año}`) : tx(`${a.nombre}: se vende en ${mesF(a.mes)} de ${año}`, `${a.nombre}: sold in ${mesL(a.mes)} ${año}`))
        : a.estado === "vence" ? tx(`${a.nombre}: vence en ${mesF(a.mes)} de ${año}`, `${a.nombre}: matures in ${mesL(a.mes)} ${año}`) : a.nombre;
      return (
        <div key={a.id} style={E.bloque(abierto || enVenta)} data-testid={`activo-${a.id}`}>
          <div style={E.bloqueCabeza(abierto || enVenta, vendido)}>
            {/* Sin nada que mostrar adentro no hay flecha (un espacio igual, para que los nombres queden alineados). */}
            {seAbre
              ? <button type="button" onClick={() => alternar(a.id)} aria-expanded={abierto} aria-label={abierto ? tx(`Ocultar lo de ${a.nombre}`, `Hide ${a.nombre}`) : tx(`Ver lo de ${a.nombre}`, `Show ${a.nombre}`)}
                  style={{ background: "none", border: "none", color: C.text, cursor: "pointer", padding: 4, display: "flex" }}>
                  {abierto ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                </button>
              : <span style={{ width: 26, flexShrink: 0 }} />}
            <div style={{ flex: "1 1 240px", minWidth: 0, cursor: seAbre ? "pointer" : "default" }} onClick={() => { if (seAbre) alternar(a.id); }}>
              <div style={{ ...E.nombre, overflowWrap: "anywhere" }}>{titulo}</div>
              <div style={E.chico}>
                {/* Con algo escrito antes de este año (lo creas, le inviertes, usas una parte) su valor ya no es el de hoy. */}
                {notaDeAntes(a) ? tx(`Vale ${plata(a.valorHoy)}`, `Worth ${plata(a.valorHoy)}`) : tx(`Vale hoy ${plata(a.valorHoy)}`, `Worth ${plata(a.valorHoy)} today`)}{partes.length ? ` · ${partes.join(" · ")}` : tx(" · Sin nada conectado", " · Nothing linked")}
                {a.origen === "patrimonio" && vendido ? tx(" · Lo dijiste en Patrimonio", " · Set in Net worth") : ""}{a.oculto ? tx(" · Apagado del simulador en Patrimonio", " · Hidden from the simulator in Net worth") : ""}
                {notaDeAntes(a)}
                {suyos.length > 0 ? <span style={{ color: C.warn, fontWeight: 600 }}> · {txtParecen(suyos.length)}</span> : null}
                {nRevisar > 0 ? <span style={{ color: C.warn, fontWeight: 600 }}> · {txtRevisar(nRevisar)}</span> : null}
              </div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", justifyContent: "flex-end", marginLeft: "auto" }}>
              {vendido
                ? <div style={{ textAlign: "right" }}><div style={E.chico}>{tx("Capital disponible", "Available capital")}</div><div style={E.cifra}>{plata(a.disponible)}</div></div>
                : rows.length || rentaAportes.length ? <div style={{ textAlign: "right" }}><div style={E.chico}>{neto >= 0 ? tx(`Te deja en ${año}`, `Leaves you in ${año}`) : tx(`Te cuesta en ${año}`, `Costs you in ${año}`)}</div><div style={{ ...E.cifra, color: neto >= 0 ? C.ok : C.danger }}>{alMes(neto, parejo)}</div></div> : null}
              {!enVenta && (vendido
                ? <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                    <button type="button" style={E.secundario} onClick={() => abrirVenta(a)}>{a.liquidez ? tx("Cambiar el uso", "Edit") : tx("Cambiar la venta", "Edit the sale")}</button>
                    <button type="button" style={E.secundario} onClick={() => noVender(a)}>{a.estado === "vence" ? tx("Renovarlo", "Renew it") : a.liquidez ? tx("No usarlo", "Don't use it") : tx("No venderlo", "Don't sell it")}</button>
                  </div>
                : botonVender(a))}
            </div>
          </div>
          {/* Solo si Patrimonio de verdad lo vende (antes, o en el año del plan): una decisión vieja de «conservarlo» cuando Patrimonio
              ya no dice nada no debe afirmar que sí (revisión independiente del PR 280). */}
          {c.noVende && !vendido && (conservadoDe(a.id) || a.enPatrimonio) && <div style={{ ...E.nota, padding: "0 16px 12px 54px" }}>{conservadoDe(a.id) ? `${diceEnPatrimonio(conservadoDe(a.id), true)} ${enEsteEscenario(conservadoDe(a.id))}` : notaConserva}</div>}
          {enVenta && formVenta(a)}
          {abierto && vendido && (
            <div style={E.bloqueCuerpo}>
              {[[a.liquidez ? tx("Lo que usas", "What you use") : a.estado === "vence" ? tx("Lo que te devuelven", "What you get back") : a.conPrecio ? tx("Precio de venta", "Sale price") : notaDeAntes(a) ? tx(`Precio de venta (lo que vale al empezar ${año})`, `Sale price (value at the start of ${año})`) : tx("Precio de venta (lo que vale hoy)", "Sale price (today's value)"), plata(a.precio)],
                ...a.deudas.map((d) => (d.pagadaAntes ? [tx(`${d.nombre}: ya la pagas antes con tu capital`, `${d.nombre}: already paid off earlier with your capital`), plata(0)]
                  : d.pagada ? [tx(`− Se paga su deuda: ${d.nombre}`, `− Its debt is paid: ${d.nombre}`), plata(-d.saldo)] : [tx(`${d.nombre}: la venta no alcanza para pagarla; sigue con su cuota`, `${d.nombre}: the sale doesn't cover it; its payment continues`), plata(d.saldo), C.danger])),
                [tx("= Capital disponible de esta venta", "= Available capital from this sale"), plata(a.disponible), C.text, true]].map(([l, v, col, fuerte], i) => (
                <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "2px 12px", padding: "8px 0", flexWrap: "wrap", ...(i ? E.linea : {}) }}>
                  <span style={fuerte ? E.nombre : E.texto}>{l}</span><span style={{ ...E.cifra, marginLeft: "auto", color: col || C.text }}>{v}</span>
                </div>
              ))}
              {aportes.map((u) => lineaAporte(u, true, a.mes - 1))}
              {rows.length > 0 && (
                <div style={{ marginTop: 8, padding: "10px 12px", borderRadius: R.md, border: `1px solid ${C.border}` }}>
                  <div style={{ ...E.etiqueta, marginBottom: 4 }}>{tx(`Desde ${mesF(a.mes)} deja de contar lo suyo`, `From ${mesL(a.mes)} what's attached stops counting`)}</div>
                  {rows.map((f) => {
                    // Lo que no se apaga con esta venta: la deuda que no alcanza a pagar, o lo conectado a un efectivo del que usas una parte.
                    const sigue = !f.vendido, antes = f.vendido && f.vendido.conCapital;
                    return (
                      <div key={f.key} style={{ display: "flex", justifyContent: "space-between", columnGap: 12, rowGap: 0, padding: "6px 0", flexWrap: "wrap" }}>
                        <span style={E.nota}><span style={{ ...E.chico, marginRight: 6 }}>{TIPO[f.kind]}</span><span style={{ textDecoration: sigue ? "none" : "line-through", color: C.text }}>{f.nombre}</span>{sigue ? (f.kind === "deu" ? tx(" · sigue con su cuota", " · payment continues") : tx(" · sigue igual", " · stays the same")) : antes ? tx(` · la pagas antes, en ${mesF(f.vendido.mes)}, con tu capital`, ` · paid off earlier, in ${mesL(f.vendido.mes)}`) : ""}</span>
                        <span style={E.nota}>{f.kind === "ing" ? "+" : "−"}{plata(f.montoTipico || 0)}{tx(" al mes", "/mo")}</span>
                      </div>
                    );
                  })}
                </div>
              )}
              {listaParecen(a)}
              {a.estado === "vende" && !a.liquidez && (
                <details className="fp-detalle" style={{ marginTop: 8 }}>
                  <summary style={{ ...E.nota, cursor: "pointer", listStyle: "none" }}>
                    {a.ganancia != null
                      ? tx(`Impuesto estimado por esta venta (ganancia ocasional): ${plata(a.impuestoGO)} · se paga en ${año + 1}`, `Estimated tax on this sale (capital gains): ${plata(a.impuestoGO)} · paid in ${año + 1}`)
                      : tx(`Impuesto por esta venta (ganancia ocasional): falta el valor de compra para estimarlo · se paga en ${año + 1}`, `Tax on this sale (capital gains): purchase cost needed to estimate it · paid in ${año + 1}`)}
                  </summary>
                  <div style={{ ...E.nota, marginTop: 6 }}>
                    {a.ganancia != null
                      ? tx(`Estimado: (${plata(a.precio)} − costo fiscal ${plata(a.costo)}) × 15 % = ${plata(a.impuestoGO)}. Se paga en ${año + 1}, con la declaración de ${año}. El costo fiscal puede ser mayor (reajuste del Art. 73). Valídalo con tu contador.`, `Estimate: (${plata(a.precio)} − cost ${plata(a.costo)}) × 15% = ${plata(a.impuestoGO)}, paid in ${año + 1}. Check with your accountant.`)
                      : tx(`Sobre la ganancia pagarías 15 % en ${año + 1}, con la declaración de ${año}. Para estimarlo, escribe en Patrimonio el costo fiscal o el valor de compra. Valídalo con tu contador.`, `You'd pay 15% on the gain in ${año + 1}. Enter the purchase cost in Net worth to estimate it.`)}
                  </div>
                </details>
              )}
              {/* El paso que sigue, aquí mismo (donde se acaba de confirmar la venta). */}
              <div style={{ ...E.pie, marginTop: 12 }}>
                <button type="button" style={Math.abs(cap.porUsar) > 0.5 ? E.principal : E.secundario} onClick={() => irA(2)}>{Math.abs(cap.porUsar) > 0.5 ? tx("Decidir qué haces con ese capital →", "Decide what to do with that capital →") : tx("Ver lo que decidiste con tu capital →", "See what you decided with your capital →")}</button>
              </div>
            </div>
          )}
          {abierto && !vendido && (
            <div style={E.bloqueCuerpo}>
              {rows.map((f, i) => renglon(f, { conTipo: true, primero: i === 0, de: a.nombre }))}
              {aportes.map((u, i) => lineaAporte(u, i > 0 || rows.length > 0))}
              {/* Con un solo renglón el total repetiría la misma cifra del encabezado y del renglón: no se pone. */}
              {rows.length + aportes.length > 1 && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "2px 12px", flexWrap: "wrap", padding: "12px 0 0", ...E.linea }}>
                  <span style={{ ...E.nombre, whiteSpace: "nowrap" }}>{neto >= 0 ? tx(`= Te deja en ${año}`, `= Leaves you in ${año}`) : tx(`= Te cuesta en ${año}`, `= Costs you in ${año}`)}</span>
                  <span style={{ ...E.cifra, whiteSpace: "normal", textAlign: "right", marginLeft: "auto", color: neto >= 0 ? C.ok : C.danger }}>{alMes(neto, parejo)}{chico(tx(` · ${plata(Math.abs(neto))} en el año`, ` · ${plata(Math.abs(neto))} for the year`))}</span>
                </div>
              )}
              {listaParecen(a)}
            </div>
          )}
        </div>
      );
    };
    // El panorama del año, en una frase: qué sale, cuánto capital deja y qué se crea con él.
    const verbos = [vendidos.some((a) => a.estado === "vende" && !a.liquidez) ? tx("vendes", "you sell") : null, vendidos.some((a) => a.estado === "vende" && a.liquidez) ? tx("usas", "you use") : null, vendidos.some((a) => a.estado === "vence") ? tx("se te vence", "matures") : null].filter(Boolean);
    const verbo = verbos.length > 1 ? `${verbos.slice(0, -1).join(", ")} ${tx("o", "or")} ${verbos[verbos.length - 1]}` : verbos[0];
    const enLista = enListaConY;
    const salen = [...vendidos].sort((x, y) => x.mes - y.mes).map((a) => `${a.nombre} (${mesF(a.mes)})`);
    const n = (k, uno, varios) => `${k} ${k === 1 ? uno : varios}`;
    return (<>
      <div data-testid="paso-1">
        {cabeza(tx("Paso 1 de 4 · Lo que tienes", "Step 1 of 4 · What you have"), tx(`¿Qué tienes en ${año} y qué vendes?`, `What do you have in ${año}, and what do you sell?`), tx(`Estos son tus activos, en el mismo orden de Patrimonio. Toca «Vender en ${año}» en el que vayas a vender. Abre un activo para cambiar su renta, sus gastos o su deuda.`, `These are your assets, in the same order as Net worth. Tap "Sell in ${año}" on the one you'll sell. Open an asset to change its income, expenses or debt.`))}
        {activosAnio.length === 0 && <div style={{ ...E.nota, marginTop: 12 }}>{tx("No tienes activos registrados en Patrimonio. Sigue con el paso 3.", "You have no assets in Net worth. Continue with step 3.")}</div>}
        {activosAnio.length > 0 && (
          <div data-testid="panorama" style={{ display: "flex", alignItems: "center", gap: "12px 16px", flexWrap: "wrap", marginTop: 16 }}>
            <div style={{ ...E.texto, flex: "1 1 320px", minWidth: 0 }}>
              {vendidos.length > 0
                ? <>{tx(`En ${año} ${verbo}: ${enLista(salen)}.`, `In ${año} ${verbo}: ${enLista(salen)}.`)} {tx("Te quedan ", "You keep ")}<b>{plata(cap.disponible)}</b>{tx(" de capital disponible.", " as available capital.")}</>
                : tx(`En ${año} no vendes nada: sigues con tus ${n(activosAnio.length, "activo", "activos")}.`, `In ${año} you sell nothing: you keep your ${activosAnio.length} assets.`)}
              {nuevas.length > 0 ? <> {tx(`Con tu capital creas: ${enLista(nuevas.map((u) => u.nombre))}.`, `With your capital you create: ${enLista(nuevas.map((u) => u.nombre))}.`)}</> : null}
              {/* Lo que sigue, dicho: si queda capital sin decidir, cuánto. */}
              {vendidos.length > 0 ? <> {cap.porUsar > 0.5 ? <>{tx("Te falta decidir qué haces con ", "You still have to decide what to do with ")}<b>{plata(cap.porUsar)}</b>.</> : cap.porUsar < -0.5 ? <span style={{ color: C.danger }}>{tx(`Decidiste ${plata(-cap.porUsar)} más de lo que te llega.`, `You decided ${plata(-cap.porUsar)} more than comes in.`)}</span> : tx("Ya decidiste qué hacer con todo.", "You've decided what to do with all of it.")}</> : null}
            </div>
            {vendidos.length > 0 && Math.abs(cap.porUsar) > 0.5 ? <button type="button" style={E.principal} onClick={() => irA(2)}>{tx("Decidir qué haces con ese capital →", "Decide what to do with that capital →")}</button> : null}
          </div>
        )}
        {antesDelAnio()}
        {activosAnio.length > 0 && (
          <section data-testid="seccion-activos">
            {seccion(tx(`Tus activos en ${año}`, `Your assets in ${año}`), vendidos.length ? tx(`${n(activosAnio.length, "activo", "activos")} · ${verbo} ${vendidos.length} · sigues con ${siguen.length}`, `${activosAnio.length} assets · ${vendidos.length} out · ${siguen.length} kept`) : n(activosAnio.length, "activo", "activos"), { primera: !hayBloqueAntes })}
            {/* 1-ene-2027 (Santiago: «no me deja decir que un activo pienso venderlo este año, solo me deja venderlos en 2028»).
                Va arriba de la lista, donde se busca el botón de vender. */}
            {Number(añoHoy) > 0 && año > añoHoy && (
              <div data-testid="vender-antes" style={{ ...E.nota, margin: "0 0 10px" }}>
                {tx(`Aquí dices qué vendes en ${año}. Lo que vendes antes se escribe en Patrimonio, con su año y su mes: en ${año} ya no aparece.`,
                  `Here you say what you sell in ${año}. What you sell earlier goes in Net worth, with its year and month: it no longer shows in ${año}.`)}
                {onNavigate ? <> <button type="button" style={{ ...E.enlace, fontSize: 13 }} onClick={() => onNavigate("inv")}>{tx("Ir a Patrimonio", "Go to Net worth")}</button></> : null}
              </div>
            )}
            {activosAnio.map(activo)}
            {onConectar && <div style={{ ...E.chico, marginTop: 4 }}>{tx("¿Falta algo de un activo? Búscalo en el paso 3, toca «Cambiar» y conéctalo a su activo.", "Something of an asset missing? Find it in step 3, tap \"Change\" and link it to its asset.")}</div>}
          </section>
        )}
        {nuevas.length > 0 && (
          <section data-testid="seccion-nuevo">
            {seccion(tx(`Lo nuevo que creas en ${año} con tu capital`, `What you create in ${año} with your capital`), n(nuevas.length, tx("inversión nueva", "new investment"), tx("inversiones nuevas", "new investments")))}
            {nuevas.map((u) => (
              <div key={u.id} style={E.bloque(false)} data-testid={`nueva-${u.id}`}><div style={E.bloqueCabeza(false)}>
                <span style={{ width: 26, flexShrink: 0 }} />
                <div style={{ flex: "1 1 240px", minWidth: 0 }}>
                  <div style={E.nombre}>{u.nombre}<span style={E.marca}>{tx(`Nueva en ${año}`, `New in ${año}`)}</span></div>
                  <div style={E.chico}>{tx(`La creas en ${mesF(u.mes)} con ${plata(u.monto)} del capital de tus ventas.`, `Created in ${mesL(u.mes)} with ${plata(u.monto)} from your sales capital.`)}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginLeft: "auto" }}>
                  <div style={{ textAlign: "right" }}>
                    {Number(u.renta) > 0 ? <><div style={E.chico}>{tx(`Te paga desde ${mesF(mesRenta(u))}`, `Pays you from ${mesL(mesRenta(u))}`)}</div><div style={{ ...E.cifra, color: C.ok }}>+{plata(u.renta)}{chico(tx(" al mes", "/mo"))}</div></> : <div style={E.chico}>{tx("Sin renta", "No income")}</div>}
                  </div>
                  <button type="button" style={E.secundario} aria-label={tx(`Cambiar ${u.nombre}`, `Change ${u.nombre}`)} onClick={() => { irA(2); setFu({ ...u, rentaModo: Number(u.renta) > 0 ? (u.rentaModo === "pct" ? "pct" : "valor") : "no" }); }}>{tx("Cambiar", "Change")}</button>
                </div>
              </div></div>
            ))}
          </section>
        )}
      </div>
      {navegar(null, ventas.length ? [tx("Seguir con tu capital →", "Continue with your capital →"), () => irA(2)] : [tx("Seguir sin vender nada →", "Continue without selling →"), () => irA(3)])}
    </>);
  };

  // ═══ Paso 2 · Tu capital ═══
  // Lo que se hace con el capital (la tabla mes a mes, las tres opciones y su formulario) es UsarCapital, arriba: el mismo
  // componente que usa «Resultado» del año en curso.
  const paso2 = () => {
    return (<>
      <div data-testid="paso-2">
        {cabeza(tx("Paso 2 de 4 · Tu capital", "Step 2 of 4 · Your capital"), tx("¿Qué haces con el capital de tus ventas?", "What do you do with the capital from your sales?"), tx(`Es lo que te queda de lo que vendes, usas o se te vence en ${año}, después de pagar la deuda de cada activo. Decide en qué mes usas cada parte.`, `What's left from what you sell, use or what matures in ${año}, after paying each asset's debt. Decide which month you use each part.`))}
        <div style={{ ...E.tarjeta, marginTop: 16 }}>
        {ventas.length === 0 ? (
          <div style={{ ...E.nota, padding: "12px 0" }}>
            {tx(`En ${año} no vendes nada ni se te vence nada, así que no hay capital por repartir.`, `In ${año} you sell nothing and nothing matures, so there's no capital to allocate.`)}
            <div style={{ marginTop: 10 }}><button type="button" style={E.secundario} onClick={() => irA(1)}>{tx("Volver al paso 1 para vender algo", "Back to step 1 to sell something")}</button></div>
          </div>
        ) : (
          <UsarCapital año={año} ventas={ventas} usos={usos} cfg={cfgVentas} deudasParaPagar={deudasParaPagar} siguen={activosAnio.filter((a) => a.estado === "sigue")} owners={owners}
            onUsos={onUsos} fu={fu} setFu={setFu} alAbrir={() => { setEd(null); setFv(null); }} />
        )}
        </div>
      </div>
      {navegar([tx("← Volver a lo que tienes", "← Back to what you have"), () => irA(1)], [tx("Seguir con lo demás que cambia →", "Continue with what else changes →"), () => irA(3)])}
    </>);
  };

  // ═══ Paso 3 · Lo demás que cambia ═══
  const paso3 = () => {
    const titulares = [...owners, { id: "na", name: tx("Sin asignar o del exterior", "Unassigned or abroad"), type: "na" }];
    const propias = filas.filter((f) => !clavesDeActivo.has(f.key) && f.origen !== "nuevo" && f.origen !== "venta");
    const apagadas = excluidos.filter((b) => !clavesDeActivo.has(b.key)).map((b) => ({ ...b, excluido: true, meses: ceros() }));
    // «Cambiado» en este paso: tiene un cambio, o lo pagas con tu capital (la cuota se acaba).
    const cambiada = (f) => tieneCambio(f) || !!f.vendido;
    const nCambiadas = cuentaCambios(filas, clavesDeActivo, cambios).propios;
    // El buscador y el filtro solo valen mientras su control está a la vista: si deshaces el último cambio (el botón del filtro
    // desaparece) o quedan pocos renglones (el buscador desaparece), se ve todo otra vez.
    const hayBuscador = propias.length + apagadas.length > 8;
    const q = hayBuscador ? buscar.trim().toLowerCase() : "";
    const solo = soloCambios && nCambiadas > 0;
    const filtra = q || solo;
    const pasa = (f) => (!q || `${f.nombre} ${f.cat || ""}`.toLowerCase().includes(q)) && (!solo || cambiada(f));
    const KIND = { ing: tx("Ingresos", "Income"), gas: tx("Gastos", "Expenses"), deu: tx("Deudas", "Debts") };
    const nuevos = cambios.filter((c) => c.tipo === "nuevo");
    const abrirNuevo = (kind, c) => { setFn(c ? { ...c, monto: String(Math.round(Number(c.monto) || 0)), capital: c.capital ?? "", tasa: c.tasa ?? "" } : { kind, nombre: "", cat: kind === "ing" ? (catsIngreso[0] || "Salario") : "", monto: "", desdeMes: 1, hastaMes: 12, unPago: false }); setEd(null); };
    const guardarNuevo = () => {
      const f = fn, porCapital = f.kind === "ing" && rentaDe(f.capital, f.tasa, f.tasaModo) > 0;
      const monto = porCapital ? rentaDe(f.capital, f.tasa, f.tasaModo) : aNumero(f.monto);
      if (!String(f.nombre || "").trim()) return setFn({ ...f, error: tx("Ponle un nombre.", "Give it a name.") });
      if (!(monto > 0)) return setFn({ ...f, error: tx("Escribe el valor.", "Enter the amount.") });
      const desde = Number(f.desdeMes) || 1;
      onNuevo({ tipo: "nuevo", kind: f.kind, nombre: String(f.nombre).trim(), cat: String(f.cat || "").trim(), monto, desdeMes: desde, hastaMes: f.unPago ? desde : Math.max(desde, Number(f.hastaMes) || 12), ...(f.unPago ? { unPago: true } : {}),
        ...(porCapital ? { capital: aNumero(f.capital), tasa: pctNum(f.tasa), tasaModo: f.tasaModo || "anual" } : {}), ...(f.kind === "deu" && aNumero(f.saldo) > 0 ? { saldo: aNumero(f.saldo) } : {}), ...(f.owner ? { owner: f.owner } : {}) }, f.id);
      setFn(null);
    };
    const formNuevo = () => {
      const f = fn, pon = (patch) => setFn({ ...f, ...patch, error: undefined });
      const titulo = f.kind === "ing" ? tx("Ingreso nuevo", "New income") : f.kind === "gas" ? tx("Gasto nuevo", "New expense") : tx("Deuda nueva", "New debt");
      const porCapital = f.kind === "ing" && rentaDe(f.capital, f.tasa, f.tasaModo) > 0;
      // La categoría de un gasto se elige de las que ya tienes; «Otra» deja escribirla.
      const otraCat = f.catOtra || (!!f.cat && !catsGasto.includes(f.cat)) || catsGasto.length === 0;
      return (
        <Panel data-testid="form-nuevo">
          <div style={E.nombre}>{f.id ? tx(`Cambiar «${f.nombre}»`, `Edit "${f.nombre}"`) : titulo}</div>
          <div style={E.rejilla}>
            <Campo ancho etiqueta={tx("¿Cómo se llama?", "What's it called?")}><input style={E.campo} value={f.nombre || ""} onChange={(ev) => pon({ nombre: ev.target.value })} placeholder={f.kind === "ing" ? tx("Por ejemplo: contrato nuevo", "e.g. new contract") : f.kind === "gas" ? tx("Por ejemplo: universidad", "e.g. tuition") : tx("Por ejemplo: crédito del carro", "e.g. car loan")} /></Campo>
            {f.kind === "ing" && <Campo etiqueta={tx("¿Qué tipo de ingreso es?", "What type of income?")}><select style={E.campo} value={f.cat} onChange={(ev) => pon({ cat: ev.target.value })}>{catsIngreso.map((c) => <option key={c} value={c}>{catTxt(c)}</option>)}</select></Campo>}
            {f.kind === "gas" && (
              <Campo etiqueta={tx("¿En qué categoría va?", "Which category?")}>
                {catsGasto.length > 0 && (
                  <select style={E.campo} value={otraCat ? "__otra" : f.cat || ""} onChange={(ev) => (ev.target.value === "__otra" ? pon({ catOtra: true, cat: "" }) : pon({ catOtra: false, cat: ev.target.value }))}>
                    <option value="">{tx("Elige una categoría", "Choose a category")}</option>
                    {catsGasto.map((c) => <option key={c} value={c}>{catTxt(c)}</option>)}
                    <option value="__otra">{tx("Otra (escribirla)", "Other (type it)")}</option>
                  </select>
                )}
                {otraCat && <input style={E.campo} value={f.cat || ""} aria-label={tx("Nombre de la categoría", "Category name")} onChange={(ev) => pon({ cat: ev.target.value, catOtra: true })} placeholder={tx("Por ejemplo: Educación", "e.g. Education")} />}
              </Campo>
            )}
            {owners.length > 1 && <Campo etiqueta={tx("¿De quién es?", "Whose is it?")}><select style={E.campo} value={f.owner || owners[0].id} onChange={(ev) => pon({ owner: ev.target.value })}>{owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></Campo>}
          </div>
          {f.kind !== "deu" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={E.etiqueta}>{tx("¿Cada cuánto?", "How often?")}</span>
              <Opciones etiqueta={tx("Cada cuánto", "How often")} valor={!!f.unPago} opciones={[[false, tx("Cada mes", "Every month")], [true, tx("Un solo pago en el año", "One payment in the year")]]} onChange={(v) => pon({ unPago: v })} />
            </div>
          )}
          <div style={E.rejilla}>
            <Campo etiqueta={f.kind === "deu" ? tx("¿De cuánto es la cuota al mes?", "Monthly payment?") : f.unPago ? tx("¿De cuánto es el pago?", "Payment amount?") : tx("¿Cuánto al mes?", "How much a month?")} nota={porCapital ? tx("Sale del capital y la rentabilidad de abajo.", "Comes from the capital and return below.") : null}>
              <CampoPlata valor={porCapital ? rentaDe(f.capital, f.tasa, f.tasaModo) : f.monto} onChange={(v) => pon({ monto: v, capital: "", tasa: "" })} />
            </Campo>
            <Campo etiqueta={f.unPago ? tx("¿En qué mes?", "Which month?") : tx("¿Desde qué mes?", "From which month?")}><SelMes valor={Number(f.desdeMes) || 1} onChange={(v) => pon({ desdeMes: v, hastaMes: Math.max(v, Number(f.hastaMes) || 12) })} /></Campo>
            {!f.unPago && <Campo etiqueta={tx("¿Hasta qué mes?", "Until which month?")}><SelMes valor={Number(f.hastaMes) || 12} desde={Number(f.desdeMes) || 1} onChange={(v) => pon({ hastaMes: v })} /></Campo>}
            {f.kind === "deu" && <Campo etiqueta={tx("¿Cuánto debes? (opcional)", "How much do you owe? (optional)")}><CampoPlata valor={f.saldo || ""} onChange={(v) => pon({ saldo: v })} /></Campo>}
          </div>
          {f.kind === "ing" && !f.unPago && (
            <details className="fp-detalle" open={!!f.verCapital || porCapital || undefined} onToggle={(ev) => { const abierto = !!ev.currentTarget.open; if (abierto !== !!f.verCapital) setFn((x) => (x ? { ...x, verCapital: abierto } : x)); }}>
              <summary style={{ ...E.nota, cursor: "pointer", listStyle: "none" }}>{tx("Calcularlo con capital y % de rentabilidad", "Work it out from capital and % return")}</summary>
              <div style={{ ...E.rejilla, marginTop: 10 }}>
                <Campo etiqueta={tx("¿Cuánto capital?", "How much capital?")}><CampoPlata valor={f.capital || ""} onChange={(v) => pon({ capital: v })} /></Campo>
                <Campo etiqueta={tx("¿Qué rentabilidad?", "What return?")}><CampoPct valor={f.tasa} onChange={(v) => pon({ tasa: v })} /></Campo>
                <Campo etiqueta={tx("¿La tasa es anual o mensual?", "Yearly or monthly rate?")}><select style={E.campo} value={f.tasaModo || "anual"} onChange={(ev) => pon({ tasaModo: ev.target.value })}><option value="anual">{tx("Anual", "Yearly")}</option><option value="mensual">{tx("Mensual", "Monthly")}</option></select></Campo>
              </div>
            </details>
          )}
          {f.error && <div role="alert" style={{ ...E.nota, color: C.danger }}>{f.error}</div>}
          <div style={E.pie}>
            <button type="button" style={E.secundario} onClick={() => setFn(null)}>{tx("Cancelar", "Cancel")}</button>
            <button type="button" style={E.principal} onClick={guardarNuevo}>{f.id ? tx("Aplicar el cambio", "Apply the change") : f.kind === "ing" ? tx("Agregar el ingreso", "Add the income") : f.kind === "gas" ? tx("Agregar el gasto", "Add the expense") : tx("Agregar la deuda", "Add the debt")}</button>
          </div>
        </Panel>
      );
    };
    const variosTitulares = titulares.filter((ow) => [...propias, ...apagadas].some((f) => dueñoDe(f) === ow.id)).length > 1;
    return (<>
      <div data-testid="paso-3">
        {cabeza(tx("Paso 3 de 4 · Lo demás que cambia", "Step 3 of 4 · What else changes"), tx(`¿Qué más cambia en ${año}?`, `What else changes in ${año}?`), tx(`Lo que no está conectado a un activo: tu salario, tus gastos y tus deudas. Abre un grupo y toca «Cambiar» en lo que vaya a ser distinto. Apaga el interruptor de lo que no vaya a contar en ${año}.`, `What isn't linked to an asset: your salary, expenses and debts. Open a group and tap "Change" on what will be different. Switch off what won't count in ${año}.`))}
        {nuevosHoy.length > 0 && (
          <div style={{ margin: "16px 0 0", padding: "12px 14px", borderRadius: R.md, border: `1px solid ${C.borderStrong}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <div style={E.nombre}>{tx(`¿Sumamos ${nuevosHoy.length === 1 ? "esto" : `estas ${nuevosHoy.length} cosas`} a tu ${año}?`, `Add ${nuevosHoy.length === 1 ? "this" : `these ${nuevosHoy.length} items`} to your ${año}?`)}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" style={E.secundario} onClick={() => onInterruptor(nuevosHoy.map((b) => b.key), true)}>{tx("Sumar todas", "Add all")}</button>
                <button type="button" style={E.secundario} onClick={() => onInterruptor(nuevosHoy.map((b) => b.key), false)}>{tx("Dejar todas por fuera", "Leave all out")}</button>
              </div>
            </div>
            <div style={{ ...E.nota, margin: "4px 0 6px" }}>{tx(`Las registraste después de armar tu ${año}, así que todavía no están en estas cuentas.`, `You added them after building your ${año}, so they aren't in these numbers yet.`)}</div>
            {nuevosHoy.map((f) => (
              <div key={f.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", ...E.linea, flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 200px", minWidth: 0 }}><span style={{ ...E.chico, marginRight: 6 }}>{TIPO[f.kind]}</span><span style={E.texto}>{f.nombre}</span> <span style={E.chico}>· {plata(f.montoTipico)}{tx(" al mes", "/mo")}</span></div>
                <button type="button" style={E.secundario} onClick={() => onInterruptor([f.key], true)}>{tx(`Sumar a ${año}`, `Add to ${año}`)}</button>
                <button type="button" style={E.secundario} onClick={() => onInterruptor([f.key], false)}>{tx("Dejar por fuera", "Leave out")}</button>
              </div>
            ))}
          </div>
        )}
        {(hayBuscador || nCambiadas > 0) && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 16 }}>
            {hayBuscador && <input style={{ ...E.campo, flex: "1 1 240px", maxWidth: 360 }} type="search" value={buscar} onChange={(ev) => setBuscar(ev.target.value)} placeholder={tx("Buscar por nombre, por ejemplo: seguro", "Search by name, e.g. insurance")} aria-label={tx("Buscar un ingreso, gasto o deuda", "Search an income, expense or debt")} />}
            {nCambiadas > 0 && <button type="button" aria-pressed={solo} onClick={() => setSoloCambios((v) => !v)} style={{ ...E.secundario, minHeight: 42, borderColor: solo ? C.text : C.borderStrong, background: solo ? C.borderStrong : "transparent", fontWeight: solo ? 600 : 500 }}>{solo ? tx("Ver todo", "Show all") : tx(`Ver solo lo que cambiaste (${nCambiadas})`, `Show only what you changed (${nCambiadas})`)}</button>}
          </div>
        )}
        {titulares.map((ow, oi) => {
          const deEste = (f) => dueñoDe(f) === ow.id;
          const todas = [...propias.filter(deEste), ...apagadas.filter(deEste)];
          if (!todas.length || (filtra && !todas.some(pasa))) return null;
          const esJ = ow.type === "juridica", esNa = ow.type === "na";
          const conNombre = variosTitulares || esNa;
          return (
            <section key={ow.id} data-testid={`titular-${ow.id}`}>
              {seccion(conNombre ? ow.name : tx("Lo que ya tienes hoy", "What you have today"), conNombre ? (esJ ? tx("Persona jurídica", "Company") : esNa ? tx("No calcula impuesto", "No tax computed") : tx("Persona natural", "Individual")) : tx("Tus ingresos, gastos y deudas que no son de un activo", "Your income, expenses and debts that aren't an asset's"), { primera: oi === 0 || !conNombre })}
              {["ing", "gas", "deu"].map((k) => {
                const grupo = todas.filter((f) => f.kind === k), vistas = grupo.filter(pasa);
                if (!grupo.length || (filtra && !vistas.length)) return null;
                const tot = totalDe(grupo), kp = `${ow.id}:${k}`, cerrado = filtra ? false : grupo3 !== kp;
                const porCat = {};
                vistas.forEach((f) => { const cat = f.cat || tx("Sin categoría", "Uncategorized"); (porCat[cat] = porCat[cat] || []).push(f); });
                const cats = Object.entries(porCat).map(([cat, fs]) => ({ cat, fs, tot: totalDe(fs) })).sort((x, y) => y.tot.anual - x.tot.anual);
                const de = conNombre ? `${KIND[k]} · ${ow.name}` : KIND[k];
                const nCamb = grupo.filter(cambiada).length, nRev = revisarEn(grupo.map((f) => f.key));
                return (
                  <div key={k} style={E.bloque(!cerrado)} data-testid={`grupo-${kp}`}>
                    <button type="button" onClick={() => { setGrupo3((x) => (x === kp ? null : kp)); setEd(null); }} aria-expanded={!cerrado} style={{ ...E.bloqueCabeza(!cerrado), width: "100%", borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0, cursor: "pointer", color: C.text, textAlign: "left", justifyContent: "space-between" }}>
                      <span style={{ display: "flex", alignItems: "baseline", gap: "2px 8px", flexWrap: "wrap", minWidth: 0 }}>
                        <span style={{ alignSelf: "center", display: "flex" }}>{cerrado ? <ChevronRight size={18} /> : <ChevronDown size={18} />}</span>
                        {/* Abierto se queda pegado arriba: dice también de quién es, porque puede haber tres «Gastos». */}
                        <span style={E.nombre}>{!cerrado && conNombre ? tx(`${KIND[k]} de ${ow.name}`, `${ow.name} · ${KIND[k]}`) : KIND[k]}</span>
                        <span style={E.chico}>
                          {grupo.filter((f) => !f.excluido).length}{grupo.some((f) => f.excluido) ? tx(` de ${grupo.length} cuentan`, ` of ${grupo.length} count`) : ""}
                          {nCamb > 0 ? <span style={{ color: C.text, fontWeight: 600 }}> · {tx(`${nCamb} ${nCamb === 1 ? "cambio" : "cambios"}`, `${nCamb} ${nCamb === 1 ? "change" : "changes"}`)}</span> : null}
                          {nRev > 0 ? <span style={{ color: C.warn, fontWeight: 600 }}> · {txtRevisar(nRev)}</span> : null}
                        </span>
                      </span>
                      <span style={{ ...E.cifra, whiteSpace: "normal", textAlign: "right", marginLeft: "auto" }}>{alMes(tot.anual, tot.parejo)}{chico(tx(` · ${plata(tot.anual)} en ${año}`, ` · ${plata(tot.anual)} in ${año}`))}</span>
                    </button>
                    {!cerrado && (
                      <div style={E.bloqueCuerpo}>
                        {cats.map(({ cat, fs, tot: tCat }, ci) => (
                          <div key={cat}>
                            {cats.length > 1 && <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0 2px", marginTop: ci ? 8 : 4 }}><span style={E.etiqueta}>{catTxt(cat)} · {fs.length}</span><span style={E.chico}>{tCat.parejo ? "" : tx("en promedio ", "avg. ")}{plata(tCat.anual / 12)}{tx(" al mes", "/mo")}</span></div>}
                            {fs.map((f, i) => renglon(f, { primero: i === 0 && cats.length <= 1, de, sinCat: cats.length > 1 }))}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}
        {propias.length + apagadas.length === 0 && <div style={{ ...E.nota, marginTop: 16 }}>{tx("No hay ingresos, gastos ni deudas fuera de tus activos.", "No income, expenses or debts outside your assets.")}</div>}
        {filtra && ![...propias, ...apagadas].some(pasa) && propias.length + apagadas.length > 0 && <div style={{ ...E.nota, marginTop: 16 }}>{q ? tx("Nada con ese nombre.", "Nothing with that name.") : tx("Todavía no has cambiado nada aquí.", "You haven't changed anything here yet.")}</div>}

        {/* Lo extraordinario que cae en el año: compras ya hechas (su tarjeta o sus cuotas) y gastos extraordinarios con fecha.
            Está en las cuentas del plan, pero no es algo que el escenario cambie: se dice aparte, con de qué es y en qué meses. */}
        {extraordinarios && extraordinarios.de && extraordinarios.de.length > 0 && (
          <div data-testid="extraordinarios-del-anio" style={{ ...E.tarjeta, padding: "12px 16px", marginTop: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "2px 12px", flexWrap: "wrap" }}>
              <span style={E.nombre}>{tx(`Pagos extraordinarios que caen en ${año}`, `One-off payments falling in ${año}`)}</span>
              <span style={{ ...E.cifra, marginLeft: "auto" }}>−{plata(suma(extraordinarios.meses))}{chico(tx(` en ${año}`, ` in ${año}`))}</span>
            </div>
            <ul style={{ margin: "8px 0 0", paddingLeft: 20, display: "grid", gap: 4 }}>
              {extraordinarios.de.map((x, i) => (
                <li key={i} style={E.texto}>{x.nombre}: {plata(x.total)}<span style={E.chico}>{periodoDe(x.meses) ? ` · ${periodoDe(x.meses)}` : ""}</span></li>
              ))}
            </ul>
            <div style={{ ...E.nota, marginTop: 8 }}>
              {tx(`Son gastos extraordinarios que escribiste en Gastos y se pagan en ${año} (por ejemplo, las cuotas de una compra de antes). Ya están en las cuentas de este plan; se cambian en Gastos.`,
                `These are one-off expenses you wrote in Expenses that are paid in ${año} (for example, installments of an earlier purchase). They are already in this plan's numbers; change them in Expenses.`)}
              {onNavigate ? <> <button type="button" style={{ ...E.enlace, fontSize: 13 }} onClick={() => onNavigate("gas")}>{tx("Ir a Gastos", "Go to Expenses")}</button></> : null}
            </div>
          </div>
        )}

        {seccion(tx(`Lo nuevo de ${año}`, `What's new in ${año}`), tx("Lo que hoy no tienes y va a empezar: un ingreso, un gasto o una deuda", "What you don't have today and will start: an income, an expense or a debt"))}
        <div style={{ ...E.tarjeta, padding: "4px 16px 16px" }} data-testid="lo-nuevo">
          {nuevos.map((c, i) => (
            <div key={c.id} style={{ padding: "12px 0", ...(i ? E.linea : {}) }} data-testid={`nuevo-${c.id}`}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                  <div style={E.texto}><span style={{ ...E.chico, marginRight: 6 }}>{TIPO[c.kind]}</span>{c.nombre}{c.cat ? <span style={E.chico}> · {catTxt(c.cat)}</span> : null}</div>
                  <div style={E.chico}>{c.unPago || Number(c.desdeMes) === Number(c.hastaMes || 12) ? tx(`Un solo pago en ${mesF(Number(c.desdeMes) || 1)}`, `One payment in ${mesL(Number(c.desdeMes) || 1)}`) : tx(`De ${mesF(Number(c.desdeMes) || 1)} a ${mesF(Number(c.hastaMes) || 12)}`, `${mesL(Number(c.desdeMes) || 1)} to ${mesL(Number(c.hastaMes) || 12)}`)}{Number(c.capital) > 0 && Number(c.tasa) > 0 ? tx(` · Capital ${plata(Number(c.capital))} al ${c.tasa} % ${c.tasaModo === "mensual" ? "mensual" : "anual"}`, ` · Capital ${plata(Number(c.capital))} at ${c.tasa}%`) : ""}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", justifyContent: "flex-end", marginLeft: "auto" }}>
                  <div style={{ ...E.cifra, marginRight: 4 }}>{c.kind === "ing" ? "+" : "−"}{plata(Number(c.monto) || 0)}{chico(c.unPago ? "" : tx(" al mes", "/mo"))}</div>
                  <button type="button" style={E.secundario} aria-label={tx(`Cambiar lo nuevo: ${c.nombre}`, `Change new item: ${c.nombre}`)} onClick={() => abrirNuevo(c.kind, c)}>{tx("Cambiar", "Change")}</button>
                  <button type="button" style={E.secundario} aria-label={tx(`Quitar ${c.nombre}`, `Remove ${c.nombre}`)} onClick={() => onQuitarCambio(c.id)}>{tx("Quitar", "Remove")}</button>
                </div>
              </div>
              {fn && fn.id === c.id && formNuevo()}
            </div>
          ))}
          {!(fn && fn.id) && (fn ? formNuevo() : (
            <div className="fp-fila-botones" style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 12, ...(nuevos.length ? E.linea : {}) }}>
              <button type="button" style={E.accion(false)} onClick={() => abrirNuevo("ing")}><Plus size={18} aria-hidden="true" />{tx("Agregar un ingreso", "Add an income")}</button>
              <button type="button" style={E.accion(false)} onClick={() => abrirNuevo("gas")}><Plus size={18} aria-hidden="true" />{tx("Agregar un gasto", "Add an expense")}</button>
              <button type="button" style={E.accion(false)} onClick={() => abrirNuevo("deu")}><Plus size={18} aria-hidden="true" />{tx("Agregar una deuda", "Add a debt")}</button>
            </div>
          ))}
        </div>
        {impuestos ? (
          <details className="fp-detalle" style={{ ...E.tarjeta, padding: 16 }} data-testid="impuestos-anio">
            <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", alignItems: "baseline", gap: "2px 10px", flexWrap: "wrap" }}>
              <span style={E.nombre}>{tx(`Impuestos de ${año}`, `${año} taxes`)}</span>
              <span style={{ ...E.nota, flex: "1 1 260px" }}>{impuestosResumen || tx("Se calculan solos con lo que dejes en este escenario.", "Worked out automatically from this scenario.")}</span>
              <span style={{ ...E.enlace, padding: 0 }}>{tx("Ver el detalle", "See the detail")}</span>
            </summary>
            {impuestos}
          </details>
        ) : null}
      </div>
      {navegar(ventas.length ? [tx("← Volver a tu capital", "← Back to your capital"), () => irA(2)] : [tx("← Volver a lo que tienes", "← Back to what you have"), () => irA(1)], [tx(`Ver la proyección de ${año} →`, `See the ${año} projection →`), onVerResultado])}
    </>);
  };

  // `fp-ajusta` (tema.css): todo botón de estos pasos responde al pasar el cursor y al enfocarlo con el teclado.
  return <div className="fp-ajusta">{sub === 2 ? paso2() : sub === 3 ? paso3() : paso1()}</div>;
}
