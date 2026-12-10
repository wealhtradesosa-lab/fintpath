import { tx } from "../lib/region.js";
import { convertir, textoUso } from "../lib/efectivo.js";

// 10-dic-2026 — «¿Con qué dinero la pagaste?» en «Marcar pagada» y «Registrar abono».
// Si sale de una cuenta de Efectivo y cuentas, esa cuenta baja en Patrimonio.
export const PAGO_INGRESOS = "_ingresos", PAGO_OTRO = "_otro";

export function cuentaInicial(cuentas, deudaId) {
  const d = (cuentas || []).find((c) => c.uso === "destinado" && c.destinoDeudaId === deudaId);
  return d ? d.id : PAGO_INGRESOS;
}

export default function PagarCon({ cuentas = [], deudas = [], valor, onChange, monto = 0, moneda = "COP", trm, fm, T, id = "pagar-con" }) {
  const c = cuentas.find((x) => x.id === valor);
  const pedido = c ? convertir(monto, moneda, c.moneda, trm) : 0;
  const saldo = c ? Number(c.va) || 0 : 0;
  const fmC = (v) => (c && c.moneda === "USD" ? "US$" + Math.round(v).toLocaleString("en-US") : fm(v));
  return (
    <div style={{ marginBottom: 14 }}>
      <label htmlFor={id} style={{ fontSize: 12, color: T.txt3, marginBottom: 4, display: "block" }}>{tx("¿Con qué dinero lo pagaste?", "What money did you pay it with?")}</label>
      <select id={id} value={valor} onChange={(e) => onChange(e.target.value)}
        style={{ width: "100%", boxSizing: "border-box", background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: "9px 10px", color: T.txt, fontSize: 14 }}>
        {cuentas.map((x) => <option key={x.id} value={x.id}>{(x.n || x.nombre || tx("Cuenta", "Account"))} · {x.moneda === "USD" ? "US$" + Math.round(Number(x.va) || 0).toLocaleString("en-US") : fm(Number(x.va) || 0)} · {textoUso(x, deudas)}</option>)}
        <option value={PAGO_INGRESOS}>{tx("Con mis ingresos del mes", "With this month's income")}</option>
        <option value={PAGO_OTRO}>{tx("Con otro dinero que no está registrado", "With other money not recorded here")}</option>
      </select>
      <div style={{ fontSize: 12, color: T.txt3, marginTop: 6, lineHeight: 1.5 }}>
        {c
          ? (pedido > saldo + 0.5
            ? tx(`${c.n || "Esta cuenta"} tiene ${fmC(saldo)}: se usa completa y queda en $0. Los ${fmC(pedido - saldo)} restantes salieron de otro dinero.`, `${c.n || "This account"} has ${fmC(saldo)}: it is used in full. The remaining ${fmC(pedido - saldo)} came from other money.`)
            : tx(`${c.n || "Esta cuenta"} pasa de ${fmC(saldo)} a ${fmC(saldo - pedido)} en Patrimonio.`, `${c.n || "This account"} goes from ${fmC(saldo)} to ${fmC(saldo - pedido)} in Net worth.`))
          : cuentas.length
            ? tx("No se descuenta de ninguna cuenta de Patrimonio.", "No Net worth account is reduced.")
            : tx("No tienes cuentas de Efectivo y cuentas en Patrimonio. Si el dinero salió de una, regístrala allí primero.", "You have no cash accounts in Net worth.")}
      </div>
    </div>
  );
}
