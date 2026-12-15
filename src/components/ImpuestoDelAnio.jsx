import { useState } from "react";
import { C, F, R } from "../lib/designTokens";
import { tx, plata } from "../lib/region.js";
import { impuestoPorActivo, estimadoSociedad, CATS_OPERATIVAS } from "../lib/impuestoPorActivo.js";

/**
 * 14-dic-2026 — «Impuesto de renta de AAAA», por titular y por activo (Ajusta AAAA).
 * Santiago: «en el año entrante no veo el impuesto proyectado para uno poder poner el valor…
 * qué bueno uno poder ver sobre qué se calcula y qué gastos adicionales o ahorros pueden aplicarse»;
 * «aprovechar las conexiones de la data, no tener que llenar otra vez lo que ya se conectó».
 * Reemplaza la línea suelta «Impuesto de renta estimado» de cada titular. Lee las fichas (activoId)
 * y guarda en el escenario solo las palancas y el número del contador.
 */
const fm = (v) => plata(v);
const linea = (izq, der, extra = {}) => (
  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, color: C.muted, ...extra }}><span>{izq}</span><span style={{ ...F.mono, fontSize: 13 }}>{der}</span></div>
);

export default function ImpuestoDelAnio({ filas, owners = [], inv = [], trm, dueño, impDetalle = [], año, ajustes = {}, onAjustes, onAbrirActivo }) {
  const conImpuesto = owners.filter((o) => o && o.type !== "na" && filas.some((f) => dueño(f) === o.id));
  const [sel, setSel] = useState(() => (conImpuesto.find((o) => o.type === "juridica") || conImpuesto[0])?.id);
  const owner = conImpuesto.find((o) => o.id === sel) || conImpuesto[0];
  if (!owner) return null;
  const aj = ajustes[owner.id] || {};
  const d = impuestoPorActivo({ filas, inv, owner, trm, dueño, generalesOn: aj.generalesOn || {} });
  const set = (patch) => onAjustes && onAjustes(owner.id, { ...aj, ...patch });
  const motor = impDetalle.find((x) => x.name === owner.name);
  const motorBruto = motor ? (motor.impBruto != null ? Number(motor.impBruto) || 0 : Number(motor.impuesto) || 0) : 0;
  const est = d.esJ ? estimadoSociedad(d, aj) : null;
  const impuesto = d.esJ ? est.impuesto : (Number(aj.contador) > 0 ? Number(aj.contador) : motorBruto);
  const retencion = d.esJ ? d.retencion : (motor ? Number(motor.reteN) || 0 : 0);
  const card = { border: `1px solid ${C.border}`, borderRadius: R.lg, padding: "12px 14px", background: C.surface };
  const chip = (on) => ({ minHeight: 36, padding: "0 14px", borderRadius: 999, border: `1px solid ${on ? C.text : C.border}`, background: on ? C.text : "transparent", color: on ? C.bg : C.muted, fontWeight: 600, fontSize: 13, cursor: "pointer" });
  const rango = (id, etiqueta, valor, max, step, onCh, ayuda, ahorro) => (
    <div style={{ marginTop: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
        <label htmlFor={id} style={{ ...F.h3, fontSize: 13 }}>{etiqueta}</label><span style={{ ...F.mono, fontSize: 13, color: C.text }}>{fm(valor)}</span>
      </div>
      <input id={id} type="range" min={0} max={max} step={step} value={valor || 0} onChange={(e) => onCh(Number(e.target.value) || 0)} style={{ width: "100%", accentColor: C.ok }} />
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, ...F.caption }}><span>{ayuda}</span>{ahorro > 0 && <span style={{ color: C.ok, whiteSpace: "nowrap" }}>−{fm(ahorro)} {tx("de impuesto", "tax")}</span>}</div>
    </div>
  );

  return (
    <div data-testid="impuesto-del-anio" style={{ marginTop: 18, border: `1px solid ${C.border}`, borderRadius: R.lg, padding: "14px 16px" }}>
      <div style={F.label}>{tx(`Tu renta ${año} · la pagas en ${año + 1}`, `Your ${año} income tax · paid in ${año + 1}`)}</div>
      <div style={{ ...F.h2, marginTop: 2 }}>{tx("Sobre qué se calcula y qué puedes mover", "What it's based on and what you can change")}</div>
      <div style={{ ...F.caption, margin: "4px 0 10px", lineHeight: 1.5 }}>{tx(`Es la renta que genera ${año} y se paga en ${año + 1}: no sale de tu caja en ${año}. El impuesto que sí pagas en ${año} es la renta de ${año - 1}, que sale de Impuestos › Próxima declaración y está arriba.`, `This is the tax ${año} generates, paid in ${año + 1}. The ${año - 1} tax you pay in ${año} is above.`)}</div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {conImpuesto.map((o) => <button key={o.id} type="button" onClick={() => setSel(o.id)} style={chip(o.id === owner.id)}>{o.name} · {o.type === "juridica" ? tx("sociedad", "company") : tx("persona natural", "individual")}</button>)}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "flex-start" }}>
        <div style={{ flex: "999 1 480px", minWidth: 0, display: "grid", gap: 10 }}>
          {d.activos.map((a) => (
            <div key={a.id} data-testid="imp-activo" style={card}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
                <div><div style={{ ...F.h3, fontSize: 14 }}>{a.nombre}</div>{a.tipo && <div style={F.caption}>{a.tipo}</div>}</div>
                {onAbrirActivo && <button type="button" onClick={() => onAbrirActivo(a.id)} style={{ background: "none", border: "none", color: C.ok, textDecoration: "underline", cursor: "pointer", fontSize: 12 }}>{tx("Abrir su ficha", "Open its card")}</button>}
              </div>
              <div style={{ ...F.label, fontSize: 11, marginTop: 8 }}>{tx("Ingresos", "Income")}</div>
              {a.ingresos.map((x, i) => <div key={"i" + i}>{linea(<>{x.nombre}<span style={F.caption}>{x.gravado ? (x.tasaRet ? tx(` · retención ${(x.tasaRet * 100).toLocaleString("es-CO", { maximumFractionDigits: 2 })} %`, "") : "") : tx(" · dividendos no gravados: no suman a la renta", " · non-taxable dividends")}</span></>, fm(x.anual), { color: x.gravado ? C.text : C.subtle, padding: "2px 0" })}</div>)}
              {a.gastos.length > 0 && <div style={{ ...F.label, fontSize: 11, marginTop: 8 }}>{tx("Gastos conectados", "Linked expenses")}</div>}
              {a.gastos.map((g, i) => <div key={"g" + i}>{linea(g.nombre, "−" + fm(g.anual), { padding: "2px 0" })}</div>)}
              {linea(<b style={{ color: C.text }}>{tx("Deja para el impuesto", "Taxable net")}</b>, <b style={{ color: C.text }}>{fm(a.neto)}</b>, { marginTop: 8, paddingTop: 8, borderTop: `1px solid ${C.border}` })}
            </div>
          ))}
          {d.sinActivo.length > 0 && (
            <div style={card}>
              <div style={{ ...F.h3, fontSize: 14 }}>{tx("Ingresos que no salen de un activo", "Income not from an asset")}</div>
              {d.sinActivo.map((x, i) => <div key={i}>{linea(x.nombre, fm(x.anual), { color: x.gravado ? C.text : C.subtle, padding: "2px 0" })}</div>)}
            </div>
          )}
          {d.esJ && (
            <div style={card}>
              <div style={{ ...F.h3, fontSize: 14 }}>{tx("Gastos de la sociedad que no son de un activo", "Company expenses not tied to an asset")}</div>
              <div style={{ ...F.caption, lineHeight: 1.5 }}>{tx("Prende solo los que son de la operación de la sociedad. Los de la familia (vivienda, colegios, servicios de la casa) vienen apagados: la DIAN no los acepta aunque los pague la sociedad.", "Turn on only the company's operating expenses.")}</div>
              {(() => { const fam = d.generales.filter((g) => g.on && !CATS_OPERATIVAS.includes(g.cat)); return fam.length ? (
                <div data-testid="imp-aviso-dian" style={{ border: `1px solid ${C.danger}`, borderRadius: R.md, padding: "8px 10px", margin: "6px 0", fontSize: 12, lineHeight: 1.5 }}>
                  <b style={{ color: C.danger }}>{tx("Ojo, nota de la DIAN.", "Note.")}</b> {tx(`Prendiste gastos que parecen de la familia (${fm(fam.reduce((t, g) => t + g.anual, 0))} al año). Solo son deducibles si tienen relación de causalidad con la renta, son necesarios y proporcionales (Art. 107 E.T.). Si no, la DIAN puede rechazarlos y cobrar sanción por inexactitud (Arts. 647 y 648). Valídalo con tu contador.`, "Personal expenses are not deductible.")}
                </div>) : null; })()}
              {d.generales.length ? d.generales.map((g) => (
                <div key={g.key} style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 0" }}>
                  <button type="button" aria-pressed={g.on} aria-label={tx(`Restar ${g.nombre}`, `Deduct ${g.nombre}`)} onClick={() => set({ generalesOn: { ...(aj.generalesOn || {}), [g.key]: !g.on } })}
                    style={{ flex: "none", width: 40, height: 24, borderRadius: 999, border: "none", background: g.on ? C.ok : C.border, position: "relative", cursor: "pointer" }}>
                    <span style={{ position: "absolute", top: 3, left: g.on ? 19 : 3, width: 18, height: 18, borderRadius: "50%", background: "#fff" }} /></button>
                  <div style={{ flex: 1, minWidth: 0, fontSize: 13, color: g.on ? C.text : C.subtle }}>{g.nombre}{g.parcial ? " (50 %)" : ""} <span style={F.caption}>· {g.cat}</span></div>
                  <span style={{ ...F.mono, fontSize: 13, color: g.on ? C.text : C.subtle }}>−{fm(g.anual)}</span>
                </div>))
                : <div style={{ ...F.caption, marginTop: 4 }}>{tx("Ninguno marcado como deducible todavía: contador, bancos, ICA, 4×1000…", "None marked deductible yet.")}</div>}
            </div>
          )}
          {d.esJ && (
            <div style={card}>
              <div style={{ ...F.h3, fontSize: 14 }}>{tx("Palancas para pagar menos, dentro de la ley", "Levers to pay less, legally")}</div>
              <div style={F.caption}>{tx("Cada peso deducible baja 35 centavos de impuesto. Valídalas con tu contador.", "Each deductible peso lowers tax by 35 cents.")}</div>
              {rango("imp-extra", tx("Gastos deducibles que aún no están registrados", "Unrecorded deductible expenses"), aj.extra, 300e6, 5e6, (v) => set({ extra: v }), tx("Operación, servicios, mantenimiento, seguros, ICA, 4×1000…", ""), est.ahorro(aj.extra))}
              {rango("imp-dep", tx("Depreciación de inmuebles (construcción, no lote)", "Building depreciation"), aj.dep, 150e6, 1e6, (v) => set({ dep: v }), tx("Hasta 2,22 % al año del valor fiscal de la construcción.", ""), est.ahorro(aj.dep))}
              {rango("imp-sal", tx("Salario que te pagaría la sociedad (al mes)", "Salary the company would pay you (monthly)"), aj.sal, 25e6, 5e5, (v) => set({ sal: v }), tx(`Con prestaciones y aportes: ${fm(est.salDed)} en el año. Ese salario paga renta a tu nombre.`, ""), est.ahorro(est.salDed))}
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
                {[[1, tx("Desde enero", "From Jan")], [4, tx("Desde abril", "From Apr")], [7, tx("Desde julio", "From Jul")], [10, tx("Desde octubre", "From Oct")]].map(([m, l]) => (
                  <button key={m} type="button" onClick={() => set({ desde: m })} style={{ ...chip((aj.desde || 1) === m), minHeight: 32, fontSize: 12 }}>{l}</button>
                ))}
              </div>
            </div>
          )}
          <div style={card}>
            <label htmlFor="imp-contador" style={{ ...F.h3, fontSize: 14 }}>{tx(`¿Ya tienes el número de tu contador? Impuesto de renta de ${año}`, `Your accountant's ${año} figure`)}</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
              <input id="imp-contador" inputMode="numeric" value={Number(aj.contador) > 0 ? fm(aj.contador) : ""} placeholder="$0" onChange={(e) => set({ contador: Number(String(e.target.value).replace(/[^0-9]/g, "")) || 0 })}
                style={{ flex: "1 1 200px", minHeight: 42, padding: "0 12px", borderRadius: R.md, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
              {Number(aj.contador) > 0 && <button type="button" onClick={() => set({ contador: 0 })} style={{ ...chip(false), borderRadius: R.md, minHeight: 42 }}>{tx("Volver al cálculo", "Back to estimate")}</button>}
            </div>
          </div>
        </div>

        <div data-testid="imp-cuenta" style={{ flex: "1 1 260px", minWidth: 0, ...card, background: C.raised, display: "grid", gap: 6 }}>
          <div style={F.label}>{tx(`Así se llega al número · ${owner.name}`, `How we get there · ${owner.name}`)}</div>
          {d.esJ ? (<>
            {linea(tx("Ingresos que pagan renta", "Taxable income"), fm(d.gravados))}
            {linea(tx("− Gastos conectados a sus activos", "− Asset expenses"), fm(d.costosActivos))}
            {linea(tx("− Gastos generales deducibles", "− General deductible"), fm(d.generalesTot))}
            {est.palancas > 0 && linea(tx("− Lo que moviste", "− Your levers"), fm(est.palancas))}
            {linea(<b style={{ color: C.text }}>{tx("= Base gravable", "= Tax base")}</b>, <b style={{ color: C.text }}>{fm(est.base)}</b>, { paddingTop: 6, borderTop: `1px solid ${C.border}` })}
            {linea(tx("× 35 % (sociedades)", "× 35%"), "")}
          </>) : <div style={{ ...F.caption, lineHeight: 1.5 }}>{tx("Personas naturales: tabla del Art. 241 con sus rentas exentas y deducciones, calculada por el motor de impuestos.", "Individuals: progressive table, computed by the tax engine.")}</div>}
          <div style={{ padding: "10px 12px", borderRadius: R.md, background: C.surface }}>
            <div style={F.caption}>{(d.esJ ? est.deContador : Number(aj.contador) > 0) ? tx(`Impuesto de ${año} · de tu contador`, `${año} tax · from your accountant`) : tx(`Impuesto de ${año} · estimado`, `${año} tax · estimate`)}</div>
            <div style={{ fontSize: 26, fontWeight: 700, color: C.text, ...F.mono }}>{fm(impuesto)}</div>
            {d.esJ && est.sinPalancas - impuesto > 1 && <div style={{ ...F.caption, color: C.ok }}>{tx(`Bajas ${fm(est.sinPalancas - impuesto)} frente a ${fm(est.sinPalancas)}`, `Down ${fm(est.sinPalancas - impuesto)}`)}</div>}
          </div>
          {linea(tx(`− Ya te retienen en ${año}`, `− Withheld in ${año}`), fm(retencion))}
          {linea(<b style={{ color: C.text }}>{tx(`Pagas al declarar en ${año + 1}`, `Due when filing in ${año + 1}`)}</b>, <b style={{ color: C.text }}>{fm(Math.max(0, impuesto - retencion))}</b>, { paddingTop: 6, borderTop: `1px solid ${C.border}` })}
          {d.esJ && <div style={{ ...F.caption, lineHeight: 1.5 }}>{tx(`Más el anticipo del año siguiente. Una sociedad no puede bajar del 15 % de su utilidad depurada (tasa mínima), unos ${fm(est.minimo)}.`, "Plus next year's advance; 15% minimum tax applies.")}</div>}
          <div style={{ ...F.caption, lineHeight: 1.5 }}>{tx("Estimación para planear tu flujo de caja. Tu contador hace la declaración real.", "Planning estimate; your accountant files the real return.")}</div>
        </div>
      </div>
    </div>
  );
}
