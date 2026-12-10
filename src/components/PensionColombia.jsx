import { confirmar } from "../lib/dialogos.js";
// ═══════════════════════════════════════════════════════════════════════════
// Ahorro en Bitcoin (Colombia) — paso a paso.
//
// 04-nov-2026, primera vuelta (Santiago: "uno arranca como perdido"; "el
// resumen al final"; "si ya hizo su pensión, compararla sin hacerla otra vez"):
// preguntas en orden y nada se calcula antes de tener monto y años.
//
// 04-nov-2026, segunda vuelta (Santiago: "se perdió mucho en las proyecciones:
// lo que pasó con el BTC en los últimos 10 años y lo que se proyecta; cuántos
// BTC faltan por minar; los escenarios fijos no me gustan, que uno pueda decir
// 25 % o 30 %; poder retirar 10 % o 20 % y ver cuánto queda heredable; un
// comparativo claro de pensión vs BTC con lo que se hereda; guardar el
// escenario").
//   1 ¿Cuánto?  2 ¿Años?  3 ¿Cuánto crees que sube? (con la historia y la
//   oferta a la vista)  4 ¿Cuánto retirarías?  5 ¿Contra qué pensión?
//   → Resultado: cuánto tendrías, qué recibes y qué heredan, proyección año a
//   año y "Guardar escenario".
// Motor en lib/ahorroBTC.js. Respuestas y escenarios en u.ahorroBTC.
// ═══════════════════════════════════════════════════════════════════════════

import { useState, useEffect, useMemo, useRef } from "react";
import { fmtNumEs, fmtPctEs, fmtPlataEs, fmtDolaresEs } from "../lib/formato.js";
import Disclaimer from "./Disclaimer";
import NumberInput from "./NumberInput";
import PageHeader from "./PageHeader.jsx";
import HistoriaBTC from "./infografia/HistoriaBTC.jsx";
import HerenciaPensionBTC from "./infografia/HerenciaPensionBTC.jsx";
import {
  simularAhorroBTC, pensionParaComparar, INFLACION_USD, cagrHistorico, ofertaBTC, alturaEstimada,
  proyeccionPrecio, simularRetiro, comparativoHerencia, HISTORICO_BTC, PROYECCIONES_ANALISTAS, cagrHacia,
  ESCENARIOS_CURVA, tasaCurva, trayectoria, techoPersonalizado, CAIDA_ESTRES, FUENTES_EXPERTOS, curvaPorId, curvaPersonal, maxR0Realista, personalizarDesde, PRECIO_TECHO_REALISTA,
} from "../lib/ahorroBTC.js";

const T = { card: "var(--fp-card)", bg3: "var(--fp-raised)", border: "rgba(var(--fp-ink),0.08)", txt: "var(--fp-txt)", txt2: "var(--fp-txt2)", txt3: "var(--fp-txt3)", green: "#00c805", red: "#ff5000", blue: "#3b82f6", orange: "#f59e0b" };
const PRECIO_RESPALDO = 77_647; // USD, cierre del 3-nov-2026 (Yahoo); solo si no se pudo traer el de hoy

const fCLocal = (v) => fmtPlataEs(v);
const fU = (v) => "US$" + Math.round(v || 0).toLocaleString("es-CO"); // 9-nov-2026: puntos de miles, igual que los pesos

const Paso = ({ n, titulo, listo, children }) => (
  <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 20, marginBottom: 12 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
      <span style={{ width: 24, height: 24, borderRadius: 999, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, background: listo ? T.green : T.bg3, color: listo ? "#fff" : T.txt2, flexShrink: 0 }}>{listo ? "✓" : n}</span>
      <span style={{ fontSize: 16, fontWeight: 700, color: T.txt }}>{titulo}</span>
    </div>
    {children}
  </div>
);
const Chip = ({ activo, onClick, children, sub }) => (
  <button type="button" onClick={onClick} style={{ flex: "1 1 120px", textAlign: "left", background: activo ? "rgba(245,158,11,0.12)" : T.bg3, border: `1px solid ${activo ? T.orange : T.border}`, borderRadius: 10, padding: "10px 12px", cursor: "pointer", color: T.txt }}>
    <div style={{ fontSize: 14, fontWeight: 700 }}>{children}</div>
    {sub && <div style={{ fontSize: 12, color: T.txt3, marginTop: 2 }}>{sub}</div>}
  </button>
);
const inputSt = { width: "100%", maxWidth: 320, background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 10, padding: "10px 12px", color: T.txt, fontSize: 16 };
const Pct = ({ value, onChange, placeholder }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
    <NumberInput value={value} onChange={(v) => onChange(v === "" ? "" : Number(v))} placeholder={placeholder} style={{ ...inputSt, maxWidth: 140 }} />
    <span style={{ fontSize: 14, color: T.txt2 }}>% al año</span>
  </div>
);

export default function PensionBTC({ trm: pTrm, guardado, onGuardar, pensiones = {}, owners = [], irAPensiones, fm, enDolares = false }) {
  // 4-nov-2026 (Santiago: "que uno pueda ver el valor en dólares también"; "le
  // di al botón dólares/pesos y no cambió nada"): las cifras usan el
  // formateador de la app, que respeta el botón COP/USD.
  const trmV = pTrm || 4200;
  // En dólares, con "US$" y la palabra "millones" para que no se confunda con pesos.
  const fC = enDolares
    ? (v) => fmtDolaresEs((v || 0) / trmV)
    : (fm || fCLocal);
  // Compatibilidad: antes u.ahorroBTC eran las respuestas sueltas; ahora { borrador, escenarios }.
  const g0 = guardado || {};
  const g = g0.borrador || (g0.escenarios ? {} : g0);
  const escenariosGuardados = Array.isArray(g0.escenarios) ? g0.escenarios : [];

  const guardadas = Object.entries(pensiones || {})
    .filter(([, v]) => v?.resultado?.neta > 0)
    .map(([id, v]) => ({ id, nombre: (owners || []).find((o) => o.id === id)?.name || v.nombre || "Tú", neta: v.resultado.neta, edadPension: v.resultado.edadPension }));

  const [frecuencia, setFrecuencia] = useState(g.frecuencia || "mensual");
  const [monto, setMonto] = useState(g.monto || "");
  const [años, setAños] = useState(g.años || "");
  const [cagr, setCagr] = useState(g.cagr ?? "");
  // 9-nov-2026: escenario con crecimiento que baja (prudente/base/optimista) o
  // «personal» (tasa fija que escribe el usuario). Lo guardado antes, con cagr, abre como personal.
  const [escBTC, setEscBTC] = useState(g.escBTC || (g.cagr !== undefined && g.cagr !== "" ? "personal" : "base"));
  const [retiroPct, setRetiroPct] = useState(g.retiroPct ?? 4);
  const [crecRetiro, setCrecRetiro] = useState(g.crecRetiro ?? 10);
  // Personalizado (curva): lo guardado antes con tasa fija entra como «empieza en cagr, termina en crecRetiro».
  const legado = g.cagr !== undefined && g.cagr !== "" && g.pR0 == null;
  const [pR0, setPR0] = useState(g.pR0 ?? (legado ? Number(g.cagr) : 25));
  const [pRt, setPRt] = useState(g.pRt ?? (legado ? Math.min(Number(g.cagr), Number(g.crecRetiro ?? 10)) : 5));
  // 4-nov-2026 (Santiago: "que uno pueda calcular hasta qué edad va a vivir:
  // 80, 90, 100 años"). Los años de retiro salen de la edad de hoy, los años de
  // ahorro y la edad hasta la que se calcula. La edad se toma de Pensiones si
  // está guardada.
  const edadGuardada = Math.floor(Object.values(pensiones || {}).find((v) => v?.datos?.edad)?.datos?.edad || 0) || "";
  const [edadHoy, setEdadHoy] = useState(g.edadHoy || edadGuardada);
  const [hastaEdad, setHastaEdad] = useState(g.hastaEdad || 90);
  const [pensionFuente, setPensionFuente] = useState(g.pensionFuente || (guardadas[0] ? "calc:" + guardadas[0].id : ""));
  const [pensionManual, setPensionManual] = useState(g.pensionManual || "");
  const [precio, setPrecio] = useState(null);
  const [altura, setAltura] = useState(null);
  const [verProyeccion, setVerProyeccion] = useState(false);
  const [nombreEsc, setNombreEsc] = useState("");
  // 4-nov-2026 (Santiago: "diligencié mi escenario y usted pone otro"; "¿cuál es
  // el sentido del botón Abrir si no abre nada?"). Un escenario guardado era una
  // foto: lo que se cambiaba después (p. ej. retirar 6 % en vez de 10 %) quedaba
  // solo en el formulario y la tarjeta seguía con lo viejo. Ahora el escenario
  // abierto se actualiza solo con cada cambio, Abrir baja al resultado y lo dice.
  const [escAbierto, setEscAbierto] = useState(g0.abierto && escenariosGuardados.some((x) => x.id === g0.abierto) ? g0.abierto : null);
  const resultadoRef = useRef(null);
  const trm = pTrm || 4200;

  // Precio de hoy (misma función de precios del portafolio) y altura de bloque (mempool.space).
  useEffect(() => {
    let vivo = true;
    fetch("/api/stock-price?tickers=BTC").then((r) => r.json()).then((d) => { const p = d?.prices?.BTC?.price; if (vivo && p > 0) setPrecio(p); }).catch(() => {});
    fetch("https://mempool.space/api/blocks/tip/height").then((r) => r.text()).then((t) => { const h = parseInt(t, 10); if (vivo && h > 800_000) setAltura(h); }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  const precioHoy = precio || PRECIO_RESPALDO;
  const oferta = useMemo(() => ofertaBTC(altura || alturaEstimada()), [altura]);

  const edadRetiro = Number(edadHoy) > 0 ? Number(edadHoy) + (Number(años) || 0) : null;
  const añosRetiro = edadRetiro ? Math.max(1, Number(hastaEdad) - edadRetiro) : 25;
  // 4-nov-2026 (Santiago: "¿cómo ponemos valores del dinero de hoy y proyectado
  // en el tiempo con X inflación proyectada?"). Todo se calcula en pesos de hoy;
  // con la inflación que el usuario escribe se muestra también en pesos de cada año.
  const [inflacionCOP, setInflacionCOP] = useState(g.inflacionCOP ?? 4);
  const infN = Number(inflacionCOP) || 0;
  const aPesosDe = (valorHoy, añosAdelante) => valorHoy * Math.pow(1 + infN / 100, añosAdelante);
  const añoHoy = new Date().getFullYear();
  const datos = { frecuencia, monto, años, cagr, escBTC, pR0, pRt, retiroPct, crecRetiro, edadHoy, hastaEdad, pensionFuente, pensionManual, inflacionCOP };
  const guardar = (extra = {}) => onGuardar && onGuardar({ borrador: datos, escenarios: escenariosGuardados, abierto: escAbierto, ...extra });
  useEffect(() => {
    if (!onGuardar) return;
    const abiertoE = escenariosGuardados.find((x) => x.id === escAbierto);
    const alDia = JSON.stringify(g) === JSON.stringify({ ...g, ...datos }) && g0.borrador && (g0.abierto || null) === (escAbierto || null) && (!abiertoE || JSON.stringify(abiertoE.datos) === JSON.stringify(datos));
    if (alDia) return;
    const t = setTimeout(() => guardar(abiertoE ? { escenarios: escenariosGuardados.map((x) => (x.id === escAbierto ? { ...x, datos, fecha: new Date().toISOString().slice(0, 10) } : x)) } : {}), 600);
    return () => clearTimeout(t);
  }, [JSON.stringify(datos), escAbierto]); // eslint-disable-line react-hooks/exhaustive-deps

  const montoN = Number(monto) || 0;
  const añosN = Number(años) || 0;
  const cagrN = cagr === "" ? null : Number(cagr);
  const curva = escBTC === "personal" ? curvaPersonal(pR0, pRt) : (curvaPorId(escBTC, precioHoy) || ESCENARIOS_CURVA[1]);
  const listo1 = montoN > 0, listo2 = añosN > 0, listo3 = !!curva, listo4 = Number(retiroPct) > 0;
  const r = useMemo(() => (listo3 ? simularAhorroBTC({ frecuencia, monto: montoN, años: añosN, precioHoy, trm, cagr: cagrN, curva, retiroPct: Number(retiroPct) || 4 }) : null),
    [frecuencia, montoN, añosN, precioHoy, trm, cagrN, escBTC, retiroPct, pR0, pRt]); // eslint-disable-line react-hooks/exhaustive-deps
  const elegida = guardadas.find((p) => "calc:" + p.id === pensionFuente);
  const pension = pensionParaComparar({ fuente: elegida ? "calculada" : pensionFuente, calculada: elegida, manual: pensionManual });
  const listo5 = pensionFuente === "ninguna" || !!pension;
  const argsRetiro = r ? { capital: r.valorCOPHoy, retiroPct: Number(retiroPct) || 4, años: añosRetiro, cagr: Number(crecRetiro) || 0, curva, desdeAño: añosN, precioInicial: r.precioFinal } : null;
  const retiro = useMemo(() => (argsRetiro ? simularRetiro(argsRetiro) : null), [r, retiroPct, añosRetiro, crecRetiro, escBTC, pR0, pRt]); // eslint-disable-line react-hooks/exhaustive-deps
  // Prueba de estrés: el bitcoin cae 60 % justo al empezar a retirar.
  const estres = useMemo(() => (argsRetiro ? simularRetiro({ ...argsRetiro, caidaInicial: CAIDA_ESTRES }) : null), [r, retiroPct, añosRetiro, crecRetiro, escBTC, pR0, pRt]); // eslint-disable-line react-hooks/exhaustive-deps
  const precioAlFinal = precioHoy * trayectoria({ curva }).f((añosN + añosRetiro) * 12);
  const precioAlRetiro = precioHoy * trayectoria({ curva }).f(añosN * 12);
  const persIrreal = escBTC === "personal" && precioAlFinal > PRECIO_TECHO_REALISTA;
  const personalizar = () => { const v = personalizarDesde(curva, precioHoy); setPR0(v.r0); setPRt(v.rt); setEscBTC("personal"); };
  const comp = retiro ? comparativoHerencia({ pensionMes: pension?.mesada || 0, añosVida: añosRetiro, retiro }) : null;
  const proy = useMemo(() => (r ? proyeccionPrecio({ precioHoy, cagr: cagrN, curva, años: añosN }) : []), [r, precioHoy, cagrN, añosN, escBTC, pR0, pRt]); // eslint-disable-line react-hooks/exhaustive-deps

  const c10 = cagrHistorico(10), c5 = cagrHistorico(5);
  const textoFrecuencia = frecuencia === "mensual" ? "cada mes" : frecuencia === "anual" ? "cada año" : "una sola vez";

  const guardarEscenario = () => {
    if (!r) return;
    const nombre = nombreEsc.trim() || `${fC(montoN)} ${textoFrecuencia} · ${añosN} años · ${curva ? curva.nombre : fmtNumEs(cagrN, 0) + " %"}`;
    const nuevo = { id: "b" + Date.now(), nombre, fecha: new Date().toISOString().slice(0, 10), datos,
      resultado: { valor: Math.round(r.valorCOPHoy), btc: r.btc, retiroMes: Math.round(retiro.retiroMes), heredable: Math.round(retiro.capitalFinal), invertido: r.invertido } };
    guardar({ escenarios: [nuevo, ...escenariosGuardados].slice(0, 20), abierto: nuevo.id });
    setNombreEsc(""); setEscAbierto(nuevo.id);
  };
  const abrir = (e) => {
    const d = e.datos || {};
    setFrecuencia(d.frecuencia || "mensual"); setMonto(d.monto || ""); setAños(d.años || ""); setCagr(d.cagr ?? ""); setEscBTC(d.escBTC || (d.cagr !== undefined && d.cagr !== "" ? "personal" : "base"));
    { const lg = d.cagr !== undefined && d.cagr !== "" && d.pR0 == null; setPR0(d.pR0 ?? (lg ? Number(d.cagr) : 25)); setPRt(d.pRt ?? (lg ? Math.min(Number(d.cagr), Number(d.crecRetiro ?? 10)) : 5)); }
    setRetiroPct(d.retiroPct ?? 4); setCrecRetiro(d.crecRetiro ?? 10); setInflacionCOP(d.inflacionCOP ?? 4); if (d.edadHoy) setEdadHoy(d.edadHoy); setHastaEdad(d.hastaEdad || 90); setPensionFuente(d.pensionFuente || ""); setPensionManual(d.pensionManual || "");
    setEscAbierto(e.id);
    setTimeout(() => { try { resultadoRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); } catch { /* sin scroll */ } }, 200);
  };
  const borrar = (id) => { if (id === escAbierto) setEscAbierto(null); guardar({ escenarios: escenariosGuardados.filter((e) => e.id !== id), abierto: id === escAbierto ? null : escAbierto }); };
  const abiertoEsc = escenariosGuardados.find((x) => x.id === escAbierto) || null;

  return (
    <div style={{ maxWidth: 860, margin: "0 auto" }}>
      <PageHeader label="Bitcoin" title="Ahorro en Bitcoin" subtitle="Cuánto podrías tener si ahorras en bitcoin, cuánto podrías retirar y qué quedaría para los tuyos." />

      {escenariosGuardados.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 13, color: T.txt3, marginBottom: 8 }}>Tus escenarios guardados</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {escenariosGuardados.map((e) => (
              <div key={e.id} style={{ background: T.card, border: `1px solid ${e.id === escAbierto ? T.green : T.border}`, borderRadius: 12, padding: "14px 16px", minWidth: 280, flex: "1 1 320px" }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: T.txt }}>{e.nombre}{e.id === escAbierto && <span style={{ fontSize: 12, fontWeight: 500, color: T.green, marginLeft: 8 }}>abierto · se actualiza con lo que cambies abajo</span>}</div>
                {/* 4-nov-2026 (Santiago: "¿qué son los 3.590 MM?"): cada cifra con su rótulo. */}
                {(() => {
                  // 4-nov-2026 (Santiago: "sigo viendo este error, no quedan 400 MM de
                  // dólares"): la tarjeta mostraba el resultado congelado al guardar,
                  // calculado con el 30 % también en el retiro. Ahora se recalcula con
                  // el motor de hoy y, si el escenario es de antes de poder elegir el
                  // crecimiento del retiro, usa el prudente (10 %) y lo dice.
                  const d = e.datos || {};
                  const crecR = d.crecRetiro != null ? Number(d.crecRetiro) : 10;
                  const lgc = d.cagr !== undefined && d.cagr !== "" && d.pR0 == null;
                  const cv = d.escBTC && d.escBTC !== "personal" ? curvaPorId(d.escBTC, precioHoy)
                    : (d.escBTC === "personal" || lgc) ? curvaPersonal(d.pR0 ?? Number(d.cagr), d.pRt ?? Math.min(Number(d.cagr), Number(d.crecRetiro ?? 10)))
                    : ESCENARIOS_CURVA[1];
                  const rv = simularAhorroBTC({ frecuencia: d.frecuencia || "mensual", monto: Number(d.monto) || 0, años: Number(d.años) || 0, precioHoy, trm, cagr: Number(d.cagr) || 0, curva: cv, retiroPct: Number(d.retiroPct) || 4 });
                  const edadIni = Number(d.edadHoy) > 0 ? Number(d.edadHoy) + Number(d.años || 0) : null;
                  const añosRet = edadIni && d.hastaEdad ? Math.max(1, Number(d.hastaEdad) - edadIni) : 25;
                  const ret = rv ? simularRetiro({ capital: rv.valorCOPHoy, retiroPct: Number(d.retiroPct) || 4, años: añosRet, cagr: crecR, curva: cv, desdeAño: Number(d.años) || 0, precioInicial: rv.precioFinal }) : null;
                  const r = rv && ret ? { valor: rv.valorCOPHoy, retiroMes: ret.retiroMes, heredable: ret.capitalFinal, agotaEn: ret.agotaEn, irreal: ret.irreal || rv.irreal } : (e.resultado || {});
                  const frec = d.frecuencia === "anual" ? "cada año" : d.frecuencia === "unico" ? "una sola vez" : "cada mes";
                  const edadFin = Number(d.edadHoy) > 0 ? Number(d.edadHoy) + Number(d.años || 0) : null;
                  const finAño = new Date().getFullYear() + Number(d.años || 0);
                  const Fila = ({ l, v, c }) => (
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, padding: "4px 0", borderTop: `1px solid ${T.border}` }}>
                      <span style={{ color: T.txt3, flex: "1 1 auto", minWidth: 0 }}>{l}</span><strong style={{ color: c || T.txt, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{v}</strong>
                    </div>
                  );
                  return (
                    <div style={{ marginTop: 8 }}>
                      {Number(d.monto) > 0 && <Fila l={`Ahorras ${frec}${d.frecuencia === "unico" ? "" : `, ${d.años} años`}`} v={fC(Number(d.monto))} />}
                      {cv ? <Fila l="Escenario de crecimiento" v={cv.experto ? `${cv.nombre}: ${fU(cv.experto.precio)} en ${cv.experto.año}` : `${cv.nombre} (${fmtNumEs(cv.r0, 0)} % → ${fmtNumEs(cv.rt, 0)} %)`} /> : <>
                        {d.cagr !== "" && d.cagr != null && <Fila l="Supones que el bitcoin sube mientras ahorras" v={`${fmtNumEs(Number(d.cagr), 0)} % al año`} />}
                        <Fila l={d.crecRetiro != null ? "Y mientras retiras" : "Y mientras retiras (prudente; guardado antes de poder elegirlo)"} v={`${fmtNumEs(crecR, 0)} % al año`} />
                      </>}
                      <Fila l={`Tienes al terminar de ahorrar (${finAño}${edadFin ? `, a los ${edadFin}` : ""}), en pesos de hoy`} v={fC(r.valor)} />
                      <Fila l="Retiras del capital cada año" v={`${fmtNumEs(Number(d.retiroPct) || 4, 0)} %`} />
                      <Fila l={`Retiras cada mes${edadFin && d.hastaEdad ? `, de los ${edadFin} a los ${d.hastaEdad}` : ""}`} v={fC(r.retiroMes)} />
                      <Fila l={`Les queda a tus herederos${d.hastaEdad ? ` a los ${d.hastaEdad}` : " al final"}`} v={fC(r.heredable)} c={r.irreal ? T.txt3 : r.heredable > 0 ? T.green : T.txt} />
                      {r.agotaEn != null && edadIni && <div style={{ fontSize: 12, color: T.orange, marginTop: 4 }}>El bitcoin se acaba a los {Math.round(edadIni + r.agotaEn)}: desde ahí no hay retiro.</div>}
                      {r.irreal && <div style={{ fontSize: 12, color: T.red, marginTop: 4 }}>Escenario no realista: con estos crecimientos un bitcoin valdría más de lo que el mundo puede pagar.</div>}
                    </div>
                  );
                })()}
                <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                  {/* 4-nov-2026 (Santiago: "el botón Borrar parece apagado"): dos botones
                      con borde; Borrar en naranja y con confirmación. */}
                  <button type="button" onClick={() => abrir(e)} disabled={e.id === escAbierto} style={{ background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 999, padding: "6px 16px", color: T.txt, cursor: "pointer", fontSize: 13, fontWeight: 600, opacity: e.id === escAbierto ? 0.5 : 1 }}>{e.id === escAbierto ? "Abierto" : "Abrir"}</button>
                  <button type="button" onClick={() => { confirmar(`¿Borrar el escenario "${e.nombre}"?`).then((ok) => { if (ok) borrar(e.id); }); }} style={{ background: "transparent", border: "1px solid rgba(255,80,0,0.45)", borderRadius: 999, padding: "6px 16px", color: "var(--fp-neg)", cursor: "pointer", fontSize: 13, fontWeight: 600 }}>Borrar</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div style={{ fontSize: 14, color: T.txt2, lineHeight: 1.6, marginBottom: 16 }}>
        Responde cinco preguntas. El resultado aparece al final, en {enDolares ? "dólares (convertidos a la TRM de hoy, " + fCLocal(trm) + ")" : "pesos de hoy"}. Cambias pesos o dólares con el botón COP/USD de arriba.
      </div>

      <Paso n={1} titulo="¿Cuánto vas a poner?" listo={listo1}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <Chip activo={frecuencia === "mensual"} onClick={() => setFrecuencia("mensual")}>Cada mes</Chip>
          <Chip activo={frecuencia === "anual"} onClick={() => setFrecuencia("anual")}>Una vez al año</Chip>
          <Chip activo={frecuencia === "unico"} onClick={() => setFrecuencia("unico")}>Una sola vez</Chip>
        </div>
        <div style={{ fontSize: 13, color: T.txt3, marginBottom: 6 }}>Monto en pesos, {textoFrecuencia}</div>
        <NumberInput value={monto} onChange={(v) => setMonto(v === "" ? "" : v)} placeholder="Ej. 1.000.000" style={inputSt} />
      </Paso>

      {listo1 && (
        <Paso n={2} titulo={frecuencia === "unico" ? "¿Cuántos años lo dejas quieto?" : "¿Por cuántos años?"} listo={listo2}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
            {[5, 10, 15, 20].map((a) => <Chip key={a} activo={añosN === a} onClick={() => setAños(a)}>{a} años</Chip>)}
          </div>
          <NumberInput value={años} onChange={(v) => setAños(v === "" ? "" : Math.min(40, Number(v)))} placeholder="Otro número de años" style={{ ...inputSt, maxWidth: 200 }} />
        </Paso>
      )}

      {listo1 && listo2 && <>
        <HistoriaBTC precioHoy={precioHoy} oferta={oferta} fuentePrecio={precio ? "precio de hoy en vivo" : "precio de referencia del 3-nov-2026"} />
        <Paso n={3} titulo="¿Cómo crees que va a crecer el bitcoin?" listo={listo3}>
          {/* 9-nov-2026 (Santiago: "¿cómo podemos poner escenarios que sí sean realistas?").
              Tres escenarios cuyo crecimiento baja con los años, como cualquier activo
              que madura; el personalizado (tasa fija) queda para quien quiera escribirla. */}
          <div style={{ fontSize: 13, color: T.txt3, lineHeight: 1.5, marginBottom: 10 }}>Ningún activo crece igual por décadas: el bitcoin creció cerca de {fmtNumEs(c10, 0)} % al año en sus primeros 10 años y {fmtNumEs(c5, 0)} % en los últimos 5. En cada escenario el crecimiento empieza alto y se va reduciendo a medida que el bitcoin se hace más grande.</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            {ESCENARIOS_CURVA.map((e) => {
              const pf = precioHoy * trayectoria({ curva: e }).f(añosN * 12);
              return <Chip key={e.id} activo={escBTC === e.id} onClick={() => setEscBTC(e.id)} sub={`Empieza en ${e.r0} % y baja hasta ${e.rt} %. 1 BTC en ${añoHoy + añosN}: ${fU(pf)}`}>{e.nombre}</Chip>;
            })}
            <Chip activo={escBTC === "personal"} onClick={() => setEscBTC("personal")} sub="Ajustas con cuánto empieza y en cuánto termina">Personalizado</Chip>
          </div>
          {/* 9-nov-2026 (Santiago: "además los de los expertos"): metas públicas verificadas, elegibles como escenario. */}
          <div style={{ fontSize: 13, fontWeight: 600, color: T.txt2, margin: "4px 0 8px" }}>Según los expertos</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            {FUENTES_EXPERTOS.map((f) => {
              const c = curvaPorId("exp:" + f.id, precioHoy);
              if (!c) return null;
              return <Chip key={f.id} activo={escBTC === "exp:" + f.id} onClick={() => setEscBTC("exp:" + f.id)} sub={`${fU(f.precio)} en ${f.año} (${fmtNumEs(c.r0, 0)} % al año)`}>{f.fuente}</Chip>;
            })}
          </div>
          <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.6, marginBottom: 12 }}>
            Metas de terceros, no de FINPATHIA, calculadas desde el precio de hoy ({fU(precioHoy)}). Después del año de cada meta, que ellos no proyectan, se sigue el escenario Base. VanEck y ARK emiten fondos de bitcoin, y las metas pasadas se han quedado largas: Standard Chartered proyectó US$200.000 para 2025 y el año cerró en {fU(HISTORICO_BTC.find((h) => h.año === 2025)?.cierre || 87508)}. Fuentes:{" "}
            {FUENTES_EXPERTOS.filter((p, i, a) => a.findIndex((x) => x.url === p.url) === i).map((p, i) => (
              <span key={p.id}>{i ? " · " : ""}<a href={p.url} target="_blank" rel="noopener noreferrer" style={{ color: T.txt2 }}>{p.fuente.split(" · ")[0]} ({p.detalle})</a></span>
            ))}.
          </div>
          {curva?.experto && <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.5 }}>{curva.nombre}: crece {fmtNumEs(curva.r0, 0)} % al año hasta {curva.experto.año} para llegar a su meta de {fU(curva.experto.precio)}; después sigue el escenario Base ({fmtNumEs(tasaCurva(curva, curva.añosMeta + 1), 0)} % y bajando). 1 BTC en {añoHoy + añosN}: {fU(precioHoy * trayectoria({ curva }).f(añosN * 12))}.</div>}
          {curva && !curva.experto && <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.5 }}>Escenario {curva.nombre}: {fmtNumEs(tasaCurva(curva, 1), 0)} % este año, {fmtNumEs(tasaCurva(curva, añosN), 0)} % en {añoHoy + añosN}{edadRetiro ? ` (a los ${edadRetiro})` : ""} y {fmtNumEs(tasaCurva(curva, añosN + añosRetiro), 0)} % al final. La parte por encima de {curva.rt} % se reduce a la mitad cada 4 años, al ritmo del ciclo de halving. Es un modelo, no una predicción.</div>}
          {escBTC !== "personal" && <button type="button" onClick={personalizar} style={{ marginTop: 10, background: "transparent", border: `1px solid ${T.border}`, borderRadius: 999, padding: "6px 14px", color: T.txt, cursor: "pointer", fontSize: 13 }}>Personalizar este escenario</button>}
          {escBTC === "personal" && <div style={{ marginTop: 12, padding: 14, border: `1px solid ${T.border}`, borderRadius: 12 }}>
            <div style={{ fontSize: 13, color: T.txt2, lineHeight: 1.5, marginBottom: 10 }}>Parte de un escenario o de la meta de un experto (arriba, elígelo y toca «Personalizar este escenario») o de la historia, y ajústalo.</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: T.txt2, marginBottom: 8 }}>Lo que pasó</div>
            <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.6, marginBottom: 12 }}>Últimos 10 años: {fmtNumEs(c10, 0)} % al año ({HISTORICO_BTC.at(-11).año}–{HISTORICO_BTC.at(-1).año}) · últimos 5 años: {fmtNumEs(c5, 0)} % al año ({HISTORICO_BTC.at(-6).año}–{HISTORICO_BTC.at(-1).año}). Ha caído más de 70 % en varios años.</div>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <div><div style={{ fontSize: 13, color: T.txt3, marginBottom: 6 }}>Empieza creciendo</div><Pct value={pR0} onChange={(v) => setPR0(v === "" ? "" : Math.min(300, v))} placeholder="25" /></div>
              <div><div style={{ fontSize: 13, color: T.txt3, marginBottom: 6 }}>Y termina en</div><Pct value={pRt} onChange={(v) => setPRt(v === "" ? "" : Math.min(100, v))} placeholder="5" /></div>
            </div>
            <div style={{ fontSize: 12, color: T.txt3, marginTop: 8, lineHeight: 1.5 }}>La parte por encima del final se reduce a la mitad cada 4 años. Si pones el mismo número en los dos, es una tasa fija para todos los años.{Number(pRt) > Number(pR0) && " El final no puede ser mayor que el inicio: se usa el inicio."}</div>
            <div style={{ fontSize: 13, color: persIrreal ? T.orange : T.txt2, marginTop: 10, lineHeight: 1.5 }}>
              Con esto, 1 BTC valdría {fU(precioAlRetiro)} en {añoHoy + añosN} y {fU(precioAlFinal)} {edadRetiro ? `a los ${hastaEdad}` : `en ${añoHoy + añosN + añosRetiro}`}.
              {persIrreal && <> Está fuera de lo realista. <button type="button" onClick={() => setPR0(maxR0Realista({ precioHoy, rt: Math.min(Number(pRt) || 0, Number(pR0) || 0), años: añosN + añosRetiro }))} style={{ background: "none", border: 0, padding: 0, color: T.blue, cursor: "pointer", fontSize: 13, textDecoration: "underline" }}>Ajustar al máximo realista</button></>}
            </div>
            <div style={{ fontSize: 12, color: T.txt3, marginTop: 8 }}>En dólares. El resultado se trae a pesos de hoy descontando {fmtPctEs(INFLACION_USD, 0)} de inflación del dólar.</div>
          </div>}
        </Paso>
      </>}

      {listo1 && listo2 && listo3 && (
        <Paso n={4} titulo="¿Cuánto retirarías al año para vivir?" listo={listo4}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            {[{ v: 4, s: "Regla del 4 %: suele cuidar el capital" }, { v: 6 }, { v: 10 }, { v: 20 }].map((o) => (
              <Chip key={o.v} activo={Number(retiroPct) === o.v} onClick={() => setRetiroPct(o.v)} sub={o.s}>{o.v} %</Chip>
            ))}
          </div>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-end" }}>
            <div>
              <div style={{ fontSize: 13, color: T.txt3, marginBottom: 6 }}>Porcentaje del capital</div>
              <Pct value={retiroPct} onChange={setRetiroPct} placeholder="4" />
            </div>
            <div>
              <div style={{ fontSize: 13, color: T.txt3, marginBottom: 6 }}>¿Qué edad tienes hoy?</div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <NumberInput value={edadHoy} onChange={(v) => setEdadHoy(v === "" ? "" : Math.min(100, Number(v)))} placeholder="Ej. 45" style={{ ...inputSt, maxWidth: 100 }} />
                <span style={{ fontSize: 14, color: T.txt2 }}>años</span>
              </div>
            </div>
          </div>
          <div style={{ fontSize: 13, color: T.txt3, margin: "14px 0 6px" }}>¿Hasta qué edad calculamos?</div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[80, 90, 100].map((e) => <Chip key={e} activo={Number(hastaEdad) === e} onClick={() => setHastaEdad(e)}>{e} años</Chip>)}
          </div>
          {edadRetiro && (
            <div style={{ fontSize: 14, color: T.txt, marginTop: 12, lineHeight: 1.5 }}>
              Dejas de ahorrar a los <strong>{edadRetiro}</strong> y calculamos el retiro hasta los <strong>{hastaEdad}</strong>: <strong>{añosRetiro} años</strong> retirando.
              {Number(hastaEdad) <= edadRetiro && <span style={{ color: T.orange }}> Sube la edad: ya pasaste de los {hastaEdad} al terminar de ahorrar.</span>}
            </div>
          )}
          <div style={{ fontSize: 12, color: T.txt3, marginTop: 8, lineHeight: 1.5 }}>Retiras ese porcentaje del capital con que empiezas, en pesos fijos cada mes; lo demás sigue invertido. Con 4 % el capital suele durar; con 10 % o 20 % puede acabarse.</div>
        </Paso>
      )}

      {listo1 && listo2 && listo3 && listo4 && (
        <Paso n={5} titulo="¿Contra qué pensión lo comparas?" listo={listo5}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
            {guardadas.map((p) => (
              <Chip key={p.id} activo={pensionFuente === "calc:" + p.id} onClick={() => setPensionFuente("calc:" + p.id)} sub={fC(p.neta) + " al mes · a los " + p.edadPension}>{guardadas.length > 1 ? "La de " + p.nombre : "La que ya calculé"}</Chip>
            ))}
            <Chip activo={pensionFuente === "manual"} onClick={() => setPensionFuente("manual")} sub="Ya estoy pensionado o la conozco">Escribirla</Chip>
            <Chip activo={pensionFuente === "ninguna"} onClick={() => setPensionFuente("ninguna")} sub="Solo quiero ver el ahorro">No comparar</Chip>
          </div>
          {pensionFuente === "manual" && <>
            <div style={{ fontSize: 13, color: T.txt3, marginBottom: 6 }}>Mesada neta al mes, en pesos de hoy</div>
            <NumberInput value={pensionManual} onChange={(v) => setPensionManual(v === "" ? "" : v)} placeholder="Ej. 8.000.000" style={inputSt} />
          </>}
          {guardadas.length === 0 && irAPensiones && (
            <div style={{ fontSize: 12, color: T.txt3, marginTop: 10 }}>
              ¿No sabes cuánto sería tu pensión? <button type="button" onClick={irAPensiones} style={{ background: "none", border: 0, padding: 0, color: T.blue, cursor: "pointer", fontSize: 12, textDecoration: "underline" }}>Calcúlala en Pensiones</button> y aquí aparece sola.
            </div>
          )}
        </Paso>
      )}

      {/* ═══ RESULTADO — al final ═══ */}
      {r && listo4 && listo5 && (
        <div ref={resultadoRef} style={{ marginTop: 24, scrollMarginTop: 80 }}>
          {abiertoEsc && (
            <div style={{ border: `1px solid ${T.green}`, borderRadius: 12, padding: "10px 14px", marginBottom: 12, fontSize: 14, color: T.txt2, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
              <span>Estás viendo <strong style={{ color: T.txt }}>{abiertoEsc.nombre}</strong>. Lo que cambies arriba se guarda en este escenario.</span>
              <button type="button" onClick={() => setEscAbierto(null)} style={{ background: "transparent", border: `1px solid ${T.border}`, borderRadius: 999, padding: "6px 14px", color: T.txt, cursor: "pointer", fontSize: 13 }}>Cerrar escenario</button>
            </div>
          )}
          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: 24, marginBottom: 12 }}>
            {/* 9-nov-2026 (Santiago): con una compra única «Pones $350 MM en 10 años» se leía como aportes durante 10 años. */}
            <div style={{ fontSize: 14, color: T.txt2 }}>{frecuencia === "unico"
              ? <>Pones {fC(r.invertido)} hoy y, {escBTC === "personal" ? "con tu escenario personalizado" : `con el escenario ${curva.nombre}`}, en {añosN} años {edadRetiro ? `(a los ${edadRetiro}) ` : ""}terminas con</>
              : <>Pones {fC(r.invertido)} en {añosN} años y, {escBTC === "personal" ? "con tu escenario personalizado" : `con el escenario ${curva.nombre}`}, terminas con</>}</div>
            {/* Cifra completa (9-nov-2026): el tamaño baja en pantallas angostas para que quepa en una línea. */}
            <div style={{ fontSize: "clamp(26px, 8vw, 48px)", fontWeight: 700, color: T.txt, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{fC(r.valorCOPHoy)}</div>
            <div style={{ fontSize: 14, color: T.txt2 }}>{fmtNumEs(r.btc, 4)} BTC · {fmtNumEs(r.multiplo, 1)} veces lo que pusiste · <strong style={{ color: T.txt }}>{enDolares ? "en dólares de hoy" : "en pesos de hoy"}</strong></div>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginTop: 14, padding: "12px 14px", background: T.bg3, borderRadius: 10, fontSize: 14, color: T.txt2 }}>
              <span>En pesos de {añoHoy + añosN}, con inflación de</span>
              <NumberInput value={inflacionCOP} onChange={(v) => setInflacionCOP(v === "" ? "" : Math.min(30, Number(v)))} style={{ width: 64, background: "var(--fp-card)", border: `1px solid ${T.border}`, borderRadius: 8, padding: "4px 8px", color: T.txt, fontSize: 14, textAlign: "right" }} />
              <span>% al año, serían</span>
              <strong style={{ color: T.txt, fontSize: 16, fontVariantNumeric: "tabular-nums" }}>{fC(aPesosDe(r.valorCOPHoy, añosN))}</strong>
              <span style={{ fontSize: 12, color: T.txt3, flexBasis: "100%" }}>Es la misma plata: los pesos de {añoHoy + añosN} valen menos. Para comparar con lo de hoy, mira la cifra grande.</span>
            </div>
            {/* 9-nov-2026 (Santiago: "¿ese 20 % se suma al 35 %?"): los dos tramos, uno detrás del otro. */}
            {curva && <div style={{ fontSize: 13, color: T.txt2, marginTop: 10 }}>Crecimiento ({curva.nombre}): <strong style={{ color: T.txt }}>{fmtNumEs(tasaCurva(curva, 1), 0)} % este año</strong> → <strong style={{ color: T.txt }}>{fmtNumEs(tasaCurva(curva, añosN), 0)} % {edadRetiro ? `a los ${edadRetiro}` : `en ${añoHoy + añosN}`}</strong> → <strong style={{ color: T.txt }}>{fmtNumEs(tasaCurva(curva, añosN + añosRetiro), 0)} % {edadRetiro ? `a los ${hastaEdad}` : "al final"}</strong>. Baja a medida que el bitcoin se hace más grande.</div>}
            {!curva && edadRetiro && <div style={{ fontSize: 13, color: T.txt2, marginTop: 10 }}>Crecimiento: <strong style={{ color: T.txt }}>{fmtPctEs(cagrN, 0)} al año hasta los {edadRetiro}</strong> → <strong style={{ color: T.txt }}>{fmtPctEs(Number(crecRetiro) || 0, 0)} al año de los {edadRetiro} a los {hastaEdad}</strong>. El segundo reemplaza al primero; no se suman.</div>}
            {/* 9-nov-2026: prueba de estrés del retiro (riesgo de secuencia). La curva sube suave;
                el bitcoin ha caído más de 70 % varias veces, y una caída al empezar a retirar pesa más que el promedio. */}
            {estres && <div style={{ fontSize: 13, color: estres.agotaEn != null ? T.orange : T.txt2, marginTop: 10, lineHeight: 1.5, padding: "10px 12px", border: `1px solid ${T.border}`, borderRadius: 10 }}>
              <strong style={{ color: T.txt }}>Prueba de estrés:</strong> si el bitcoin cae {fmtNumEs(CAIDA_ESTRES * 100, 0)} % justo cuando empiezas a retirar y desde ahí sigue el escenario, sin rebote,{" "}
              {estres.agotaEn != null
                ? <>retirando {fC(estres.retiroMes)} al mes el capital se acaba {edadRetiro ? `a los ${Math.round(edadRetiro + estres.agotaEn)}` : `en ${fmtNumEs(estres.agotaEn, 0)} años`}.</>
                : <>a {edadRetiro ? `los ${hastaEdad}` : "el final"} quedan {fC(estres.capitalFinal)} para tus herederos (en vez de {fC(retiro.capitalFinal)}).</>}
              {" "}Ha caído más de 70 % varias veces.
            </div>}
            {r.irreal && <div style={{ fontSize: 12, color: T.red, marginTop: 10 }}>Ojo: con este crecimiento el bitcoin valdría más que una cuarta parte de toda la riqueza del mundo. Tómalo con pinzas.</div>}
          </div>

          <HerenciaPensionBTC comp={comp} retiro={retiro} retiroPct={Number(retiroPct)} añosRetiro={añosRetiro} edadRetiro={edadRetiro} hastaEdad={edadRetiro ? Number(hastaEdad) : null} fm={fC}
            irreal={!!(r.irreal || retiro?.irreal)} precioHoy={precioHoy}
            nombrePension={elegida ? (guardadas.length > 1 ? "Pensión de " + elegida.nombre : "Tu pensión") : "Tu pensión"} />

          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: 20, marginBottom: 12 }}>
            <button type="button" onClick={() => setVerProyeccion((v) => !v)} style={{ background: "none", border: 0, padding: 0, color: T.txt, cursor: "pointer", fontSize: 16, fontWeight: 600 }}>
              {verProyeccion ? "▾" : "▸"} Lo que se proyecta, año por año
            </button>
            {verProyeccion && (
              <div style={{ overflowX: "auto", marginTop: 12 }}>
                <table style={{ width: "100%", minWidth: 560, borderCollapse: "collapse", fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
                  <thead><tr>{["Año", "Precio del BTC", "Tus BTC", "Lo que vale en pesos de hoy", `En pesos de ese año (${fmtNumEs(infN, 1)} % inflación)`].map((h, i) => <th key={h} style={{ textAlign: i ? "right" : "left", padding: "6px 8px", color: T.txt3, fontWeight: 500, fontSize: 12, borderBottom: `1px solid ${T.border}` }}>{h}</th>)}</tr></thead>
                  <tbody>{proy.map((p, i) => (
                    <tr key={p.año} style={{ borderBottom: `1px solid ${T.border}` }}>
                      <td style={{ padding: "8px" }}>{p.año}</td>
                      <td style={{ padding: "8px", textAlign: "right" }}>{fU(p.precio)}</td>
                      <td style={{ padding: "8px", textAlign: "right", color: T.txt2 }}>{fmtNumEs(r.serie[i]?.btc || 0, 4)}</td>
                      <td style={{ padding: "8px", textAlign: "right", fontWeight: 600 }}>{fC(r.serie[i]?.valorCOPHoy || 0)}</td>
                      <td style={{ padding: "8px", textAlign: "right", color: T.txt2 }}>{fC(aPesosDe(r.serie[i]?.valorCOPHoy || 0, i + 1))}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>

          <div style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 16, padding: 20, marginBottom: 12, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <input value={nombreEsc} onChange={(e) => setNombreEsc(e.target.value)} placeholder="Nombre del escenario (opcional)" style={{ ...inputSt, maxWidth: 360, fontSize: 14 }} />
            <button type="button" onClick={guardarEscenario} disabled={!onGuardar} style={{ padding: "10px 18px", borderRadius: 999, border: 0, background: T.txt, color: "var(--fp-bg)", fontSize: 14, fontWeight: 600, cursor: "pointer" }}>{abiertoEsc ? "Guardar como escenario nuevo" : "Guardar escenario"}</button>
          </div>
        </div>
      )}

      <div style={{ fontSize: 12, color: T.txt3, lineHeight: 1.6, margin: "16px 0 8px" }}>Informativo, no es asesoría financiera. Antes de invertir o dejar de cotizar, valídalo con un experto.</div>
      <Disclaimer variante="cripto" idioma="es" T={T} />
    </div>
  );
}
