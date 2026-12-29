// 29-dic-2026 — Campos de nómina de un empleado dentro del formulario de Gastos.
// Santiago: «pongo el salario, el sistema calcula porcentualmente los parafiscales;
// uno pone el valor de la liquidación anual si la hace, y que estén estimadas las
// primas y cuándo se paga cada una». El cálculo vive en lib/nomina.js.
import { costoNomina, smmlvDe, auxilioTransporteDe, topeExoneracionSMMLV, SMMLV_POR_AÑO } from "../lib/nomina.js";

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const pesos = (v) => "$" + Math.round(Number(v) || 0).toLocaleString("es-CO");
const leer = (s) => Number(String(s ?? "").replace(/\D/g, "")) || 0;

export default function NominaCampos({ nomina, onChange, año, T }) {
  const n = nomina || {};
  const activa = !!n.activa;
  const set = (patch) => onChange({ ...n, ...patch });
  const caja = { width: "100%", boxSizing: "border-box", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "8px 10px", color: T.txt, fontSize: 13 };
  const etiqueta = { fontSize: 12, fontWeight: 600, color: T.txt2, display: "block", marginBottom: 6 };
  const c = activa && leer(n.salarioBasico) > 0 ? costoNomina({ ...n, salarioBasico: leer(n.salarioBasico), liquidacionAnual: leer(n.liquidacionAnual) }, año) : null;
  const fila = (k, v, fuerte) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "3px 0", fontWeight: fuerte ? 700 : 400, color: fuerte ? T.txt : T.txt2 }}>
      <span>{k}</span><span style={{ fontFamily: "monospace" }}>{pesos(v)}</span>
    </div>
  );
  return (
    <div style={{ gridColumn: "1/-1", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 10, padding: "12px 14px", marginBottom: 12 }}>
      <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13, color: T.txt, cursor: "pointer" }}>
        <input type="checkbox" checked={activa} onChange={(e) => set({ activa: e.target.checked })} />
        Es el salario de un empleado: calcular aportes y primas
      </label>
      {activa && (
        <div style={{ marginTop: 10, fontSize: 12, color: T.txt, lineHeight: 1.5, border: "1px solid #f59e0b", borderRadius: 8, padding: "8px 10px" }}>
          {/* 29-dic-2026 (Santiago: «ser muy claros que esos cálculos son simulaciones estimadas… debe ser validado por su contador»). */}
          <b>Es una estimación.</b> Los aportes, las primas y el neto se calculan con los porcentajes generales de ley para que veas cuánto te cuesta y cuándo sale la plata. No reemplazan la liquidación de nómina: valídalos con tu contador.
          <div style={{ marginTop: 6, color: T.txt2 }}>
            <b style={{ color: T.txt }}>¿Se descuenta en impuestos?</b> En una sociedad, sí. En una persona natural, solo si esta nómina pertenece a un activo que genera ingresos (una finca arrendada o productiva, una bodega o un local arrendados): ahí se resta de esa renta. El empleado de la casa o de una finca de recreo no se descuenta. Para descontarla, la DIAN exige la nómina electrónica y los aportes pagados a tiempo (Arts. 108 y 616-1 E.T.).
          </div>
        </div>
      )}
      {activa && (
        <div style={{ marginTop: 10, fontSize: 12, color: T.txt2, lineHeight: 1.6 }}>
          {[Number(año), Number(año) + 1].filter((y) => SMMLV_POR_AÑO[y]).map((y) => (
            <div key={y}>Salario mínimo Colombia {y}: <b style={{ color: T.txt }}>{pesos(smmlvDe(y))}</b> · auxilio de transporte {pesos(auxilioTransporteDe(y))}{y === Number(año) ? " (vigente)" : " (desde el 1 de enero)"}</div>
          ))}
        </div>
      )}
      {activa && (
        <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
          <div>
            <label style={etiqueta}>Salario básico mensual (el del contrato)</label>
            <input inputMode="numeric" placeholder="0" style={caja} value={leer(n.salarioBasico) ? leer(n.salarioBasico).toLocaleString("es-CO") : ""} onChange={(e) => set({ salarioBasico: leer(e.target.value) })} />
          </div>
          <div>
            <label style={etiqueta}>Riesgo ARL</label>
            <select style={caja} value={Number(n.claseRiesgo) || 1} onChange={(e) => set({ claseRiesgo: Number(e.target.value) })}>
              <option value={1}>Clase I (oficina, casa)</option>
              <option value={2}>Clase II</option>
              <option value={3}>Clase III (finca, agrícola)</option>
              <option value={4}>Clase IV</option>
              <option value={5}>Clase V (alto riesgo)</option>
            </select>
          </div>
          <div>
            <label style={etiqueta}>Auxilio de transporte</label>
            <select style={caja} value={n.auxilio === "si" || n.auxilio === "no" ? n.auxilio : "auto"} onChange={(e) => set({ auxilio: e.target.value })}>
              <option value="auto">Automático (si gana hasta 2 salarios mínimos)</option>
              <option value="si">Sí se lo pago</option>
              <option value="no">No se lo pago</option>
            </select>
            <div style={{ fontSize: 11, color: T.txt3, marginTop: 4 }}>Quien vive en el lugar de trabajo (como un mayordomo que vive en la finca) no tiene derecho.</div>
          </div>
          <div>
            <label style={etiqueta}>Liquidación anual que le pagas (opcional)</label>
            <input inputMode="numeric" placeholder="0" style={caja} value={leer(n.liquidacionAnual) ? leer(n.liquidacionAnual).toLocaleString("es-CO") : ""} onChange={(e) => set({ liquidacionAnual: leer(e.target.value) })} />
            <div style={{ fontSize: 11, color: T.txt3, marginTop: 4 }}>Cesantías, intereses y vacaciones. Sin las primas: esas ya van calculadas.</div>
          </div>
          <div>
            <label style={etiqueta}>Mes en que la pagas</label>
            <select style={caja} value={Number(n.mesLiquidacion) || 12} onChange={(e) => set({ mesLiquidacion: Number(e.target.value) })}>
              {MESES.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
          </div>
          <label style={{ gridColumn: "1/-1", display: "flex", gap: 8, alignItems: "flex-start", fontSize: 12, color: T.txt2, cursor: "pointer" }}>
            <input type="checkbox" checked={n.exonerado !== false} onChange={(e) => set({ exonerado: e.target.checked })} style={{ marginTop: 2 }} />
            <span>Exonerado de salud, SENA e ICBF (sociedades, o persona natural con 2 o más empleados). En {año} aplica si el salario es {Number(año) >= 2027 ? "hasta" : "menor de"} {topeExoneracionSMMLV(año)} salarios mínimos ({pesos(topeExoneracionSMMLV(año) * smmlvDe(año))}).</span>
          </label>
          {c && (
            <div style={{ gridColumn: "1/-1", fontSize: 13, borderTop: `1px solid ${T.border}`, paddingTop: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: T.txt, marginBottom: 6 }}>Lo que te cuesta en {año} (estimado)</div>
              {fila("Salario básico", c.basico)}
              {c.auxilio > 0 && fila("Auxilio de transporte", c.auxilio)}
              {fila(`Pensión 12 %, caja 4 % y ARL ${(c.arlTasa * 100).toLocaleString("es-CO", { maximumFractionDigits: 3 })} %`, c.aportes.pension + c.aportes.caja + c.aportes.arl)}
              {!c.exonerado && fila("Salud 8,5 %, SENA 2 % e ICBF 3 %", c.aportes.salud + c.aportes.sena + c.aportes.icbf)}
              {fila("Cada mes", c.mensual, true)}
              {fila("Prima de junio (a más tardar el 30)", c.prima)}
              {fila("Prima de diciembre (a más tardar el 20)", c.prima)}
              {c.liquidacion > 0 && fila(`Liquidación anual (${MESES[c.mesLiquidacion - 1].toLowerCase()})`, c.liquidacion)}
              {fila(`Total del año`, c.total, true)}
              <div style={{ fontSize: 11, color: T.txt3, marginTop: 6 }}>Al empleado le llegan unos {pesos(c.neto)} al mes (descontado su 4 % de salud y 4 % de pensión{c.fsp ? " y el Fondo de Solidaridad" : ""}{c.auxilio ? ", más el auxilio" : ""}).</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
