// 1-ene-2027 (Santiago: «si [un activo] puse que se venda en agosto, ¿por qué no se ve que pare de generar ingreso en
// agosto?… se vende en enero, por tanto queda [esa plata] disponible»). Lo que está escrito en Patrimonio para vender (o
// que vence) en el año que se está mirando: en qué mes, por cuánto, qué deuda paga y cuánto queda de capital disponible.
// Solo lee: las fechas y los precios se cambian en Patrimonio. La cuenta es la misma de «Año entrante» (cuentaDeVenta).
import { tx, nombreMes } from "../lib/region.js";
import { ventasDelAnioEscritas } from "../lib/lecturaDelAnio.js";

export default function VentasDelAnio({ user, año, fm, tokens: T }) {
  const ventas = ventasDelAnioEscritas(user, año);
  if (!ventas.length) return null;
  const fila = { display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, lineHeight: 1.7 };
  return (
    <div data-testid="ventas-del-anio" style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
      <div style={{ fontSize: 15, fontWeight: 600, color: T.txt }}>{tx(`Lo que vendes en ${año}, según Patrimonio`, `What you sell in ${año}, per your Net Worth`)}</div>
      <div style={{ fontSize: 13, color: T.txt2, marginTop: 4, marginBottom: 12, lineHeight: 1.5 }}>
        {tx("Desde el mes de cada venta no cuentan su renta, sus gastos ni la cuota de la deuda que esa venta paga. Lo que queda es capital disponible desde ese mes.",
          "From the month of each sale, its rent, its expenses and the payment of the debt that the sale pays off stop counting. What is left is available capital from that month.")}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 440px))", gap: 12 }}>
        {ventas.map((v) => {
          const siguen = v.deudas.filter((d) => !d.pagada && !d.pagadaAntes);
          return (
            <div key={v.activoId} data-testid="venta-del-anio" style={{ background: T.bg3, borderRadius: 10, padding: "12px 14px" }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: T.txt, marginBottom: 6 }}>
                {v.nombre} <span style={{ fontWeight: 400, color: T.txt2 }}>· {v.tipo === "vence" ? tx("vence en", "matures in") : tx("venta en", "sale in")} {tx(nombreMes(v.mes).toLowerCase(), nombreMes(v.mes))}{v.sinMes ? tx(" (sin mes escrito)", " (no month written)") : ""}</span>
              </div>
              <div style={fila}><span style={{ color: T.txt2 }}>{v.tipo === "vence" ? tx("Lo que devuelve", "What it returns") : tx("Precio de venta", "Sale price")}</span><span style={{ color: T.txt, fontVariantNumeric: "tabular-nums" }}>{fm(v.precio)}</span></div>
              {v.pagoDeudas > 0 && <div style={fila}><span style={{ color: T.txt2 }}>{tx("Paga su deuda", "Pays off its debt")}</span><span style={{ color: T.txt, fontVariantNumeric: "tabular-nums" }}>−{fm(v.pagoDeudas)}</span></div>}
              <div style={{ ...fila, borderTop: `1px solid ${T.border}`, marginTop: 6, paddingTop: 6, fontWeight: 600 }}><span style={{ color: T.txt }}>{tx("= Te queda de capital disponible", "= Available capital left")}</span><span style={{ color: T.txt, fontVariantNumeric: "tabular-nums" }}>{fm(v.disponible)}</span></div>
              {v.sinMes && <div data-testid="venta-sin-mes" style={{ fontSize: 12, color: "var(--fp-alerta)", marginTop: 6, lineHeight: 1.5 }}>{v.tipo === "vence" ? tx("No tiene mes escrito: cuenta en diciembre. Ponle el mes en Patrimonio.", "No month written: it counts in December. Set the month in Net Worth.") : tx("No tiene mes escrito: cuenta desde enero. Ponle el mes en Patrimonio.", "No month written: it counts from January. Set the month in Net Worth.")}</div>}
              {siguen.map((d) => <div key={d.k} style={{ fontSize: 12, color: "var(--fp-alerta)", marginTop: 6, lineHeight: 1.5 }}>{tx(`La venta no alcanza para pagar «${d.nombre}» (${fm(d.saldo)}): esa deuda sigue con su cuota.`, `The sale doesn't cover “${d.nombre}” (${fm(d.saldo)}): that debt keeps its payment.`)}</div>)}
            </div>
          );
        })}
      </div>
    </div>
  );
}
