// 1-ene-2027 (Santiago: «si [un activo] puse que se venda en agosto, ¿por qué no se ve que pare de generar ingreso en
// agosto?… se vende en enero, por tanto queda [esa plata] disponible»). Lo que está escrito en Patrimonio para vender (o
// que vence) en el año que se está mirando: en qué mes, por cuánto, qué deuda paga y cuánto queda de capital disponible.
// Las fechas y los precios se cambian en Patrimonio. La cuenta es la misma de «Año entrante» (cuentaDeVenta).
//
// Y qué se hace con ese capital (Santiago, por tercera vez: «¿se supone que tengo entonces [esa plata] disponible? ¿debo
// crear entonces un nuevo activo?… ¿se usa el saldo para pagar deudas o se crean nuevas inversiones? ¿cómo hacer esto
// lógico?»). En el año en curso (`onUsos`) se decide aquí mismo, con la misma pantalla del paso «Tu capital» de «Año
// entrante» (UsarCapital): pagar una deuda, invertirle a algo que ya tienes o crear una inversión nueva, cada cosa con su
// mes. Se guarda en tus datos (usosCapital[año]) y la lectura del año (lib/lecturaDelAnio.js) lo lleva al mes a mes. En
// otro año, lo decidido se muestra sin botones.
//
// 2-ene-2027: en un año que ya pasó («Años anteriores», `pasado`) se dice en pasado («Lo que vendiste en 2026») y sin nada
// por hacer: ni «ponle el mes en Patrimonio» ni las decisiones guardadas que no contaron.
import { tx, nombreMes, plata } from "../lib/region.js";
import { ventasDelAnioEscritas, capitalDelAnio, usosAlGuardar, motivoSinEfecto } from "../lib/lecturaDelAnio.js";
import { UsarCapital, TablaCapital } from "./AjustaAnio.jsx";

const mesTxt = (m) => tx(nombreMes(m).toLowerCase(), nombreMes(m));

export default function VentasDelAnio({ user, año, fm, tokens: T, onUsos = null, pasado = false }) {
  const ventas = ventasDelAnioEscritas(user, año);
  const c = capitalDelAnio(user, año);
  if (!ventas.length && (pasado || !c.guardadas.length)) return null;
  const fila = { display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, lineHeight: 1.7 };
  const boton = { background: "rgba(var(--fp-ink),0.1)", color: T.txt, border: "1px solid rgba(var(--fp-ink),0.28)", borderRadius: 8, padding: "6px 12px", fontSize: 13, fontWeight: 600, cursor: "pointer", minHeight: 36, whiteSpace: "nowrap" };
  const queEs = (u) => (u.tipo === "deuda" ? tx(`Pagar ${u.nombre || "una deuda"}`, `Pay off ${u.nombre || "a debt"}`) : u.tipo === "aporta" ? tx(`Invertir más en ${u.nombre || "un activo"}`, `Invest more in ${u.nombre || "an asset"}`) : tx(`Crear la inversión ${u.nombre || ""}`, `Create the investment ${u.nombre || ""}`).trim());
  // Sin ninguna venta ese año, ninguna decisión cuenta y el motivo es uno solo: se dice una vez, arriba de la lista.
  const sinVentas = ventas.length === 0;
  const porQue = (u) => ({
    sinVenta: tx(`en Patrimonio ya no hay nada escrito para vender ni que venza en ${año}, así que no hay capital`, `nothing is written to sell or mature in ${año} anymore, so there is no capital`),
    deudaNoEsta: tx("esa deuda ya no está entre tus deudas por pagar", "that debt is no longer among your debts to pay"),
    laPagaLaVenta: tx("a esa deuda ya la paga la venta de su activo, en ese mes o antes", "the sale of its asset already pays that debt, that month or earlier"),
    activoNoEsta: tx("ese activo ya no está en Patrimonio", "that asset is no longer in your Net Worth"),
    activoSeVende: tx("ese activo se vende en ese mes o antes", "that asset is sold that month or earlier"),
    otro: tx("no hay capital de dónde sacarla", "there is no capital to take it from"),
  }[motivoSinEfecto(u, c)]);
  const quitarGuardada = (u) => onUsos && onUsos(año, c.guardadas.filter((x) => x.id !== u.id));
  return (
    <div data-testid="ventas-del-anio" style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: 16, marginBottom: 20 }}>
      {ventas.length > 0 ? (<>
        <div style={{ fontSize: 15, fontWeight: 600, color: T.txt }}>{pasado ? tx(`Lo que vendiste en ${año}`, `What you sold in ${año}`) : tx(`Lo que vendes en ${año}, según Patrimonio`, `What you sell in ${año}, per your Net Worth`)}</div>
        <div style={{ fontSize: 13, color: T.txt2, marginTop: 4, marginBottom: 12, lineHeight: 1.5 }}>
          {pasado
            ? tx("Desde el mes de cada venta no contaron su renta, sus gastos ni la cuota de la deuda que esa venta pagó. Lo que quedó fue capital disponible desde ese mes.",
              "From the month of each sale, its rent, its expenses and the payment of the debt that the sale paid off stopped counting. What was left was available capital from that month.")
            : tx("Desde el mes de cada venta no cuentan su renta, sus gastos ni la cuota de la deuda que esa venta paga. Lo que queda es capital disponible desde ese mes.",
              "From the month of each sale, its rent, its expenses and the payment of the debt that the sale pays off stop counting. What is left is available capital from that month.")}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 440px))", gap: 12 }}>
          {ventas.map((v) => {
            // Una deuda que en Deudas ya está marcada como pagada no «sigue con su cuota», aunque la venta no alcance para ella.
            const siguen = v.deudas.filter((d) => !d.pagada && !d.pagadaAntes && !d.yaMarcada);
            return (
              <div key={v.activoId} data-testid="venta-del-anio" style={{ background: T.bg3, borderRadius: 10, padding: "12px 14px" }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: T.txt, marginBottom: 6 }}>
                  {v.nombre} <span style={{ fontWeight: 400, color: T.txt2 }}>· {v.tipo === "vence" ? (pasado ? tx("venció en", "matured in") : tx("vence en", "matures in")) : tx("venta en", "sale in")} {mesTxt(v.mes)}{v.sinMes ? tx(" (sin mes escrito)", " (no month written)") : ""}</span>
                </div>
                <div style={fila}><span style={{ color: T.txt2 }}>{v.tipo === "vence" ? (pasado ? tx("Lo que devolvió", "What it returned") : tx("Lo que devuelve", "What it returns")) : tx("Precio de venta", "Sale price")}</span><span style={{ color: T.txt, fontVariantNumeric: "tabular-nums" }}>{fm(v.precio)}</span></div>
                {v.pagoDeudas > 0 && <div style={fila}><span style={{ color: T.txt2 }}>{pasado ? tx("Pagó su deuda", "Paid off its debt") : tx("Paga su deuda", "Pays off its debt")}</span><span style={{ color: T.txt, fontVariantNumeric: "tabular-nums" }}>−{fm(v.pagoDeudas)}</span></div>}
                <div style={{ ...fila, borderTop: `1px solid ${T.border}`, marginTop: 6, paddingTop: 6, fontWeight: 600 }}><span style={{ color: T.txt }}>{pasado ? tx("= Te quedó de capital disponible", "= Available capital left") : tx("= Te queda de capital disponible", "= Available capital left")}</span><span style={{ color: T.txt, fontVariantNumeric: "tabular-nums" }}>{fm(v.disponible)}</span></div>
                {v.sinMes && <div data-testid="venta-sin-mes" style={{ fontSize: 12, color: "var(--fp-alerta)", marginTop: 6, lineHeight: 1.5 }}>{pasado
                  ? (v.tipo === "vence" ? tx("No tenía mes escrito: cuenta en diciembre.", "No month was written: it counts in December.") : tx("No tenía mes escrito: cuenta desde enero.", "No month was written: it counts from January."))
                  : (v.tipo === "vence" ? tx("No tiene mes escrito: cuenta en diciembre. Ponle el mes en Patrimonio.", "No month written: it counts in December. Set the month in Net Worth.") : tx("No tiene mes escrito: cuenta desde enero. Ponle el mes en Patrimonio.", "No month written: it counts from January. Set the month in Net Worth."))}</div>}
                {v.deudas.filter((d) => d.pagadaAntes).map((d) => <div key={d.k} style={{ fontSize: 12, color: T.txt2, marginTop: 6, lineHeight: 1.5 }}>{pasado ? tx(`«${d.nombre}» ya la habías pagado antes con tu capital: esta venta no la descontó.`, `You had paid off “${d.nombre}” earlier with your capital: this sale didn't deduct it.`) : tx(`«${d.nombre}» ya la pagas antes con tu capital: esta venta no la descuenta.`, `You pay off “${d.nombre}” earlier with your capital: this sale doesn't deduct it.`)}</div>)}
                {/* Lo que se supone se dice: una deuda de este activo que en Deudas ya está marcada como pagada, desde el mes
                    anterior a la venta, se toma como pagada con esta venta (si no, al marcarla el capital subiría solo). */}
                {v.deudas.filter((d) => d.yaMarcada && d.pagada).map((d) => <div key={d.k} data-testid="venta-deuda-ya-marcada" style={{ fontSize: 12, color: T.txt2, marginTop: 6, lineHeight: 1.5 }}>{pasado ? tx(`«${d.nombre}» estaba marcada como pagada en Deudas: se tomó como pagada con esta venta (${fm(d.saldo)}).`, `“${d.nombre}” was marked as paid in Debts: it counted as paid with this sale (${fm(d.saldo)}).`) : tx(`«${d.nombre}» ya está marcada como pagada en Deudas: se toma como pagada con esta venta (${fm(d.saldo)}).`, `“${d.nombre}” is already marked as paid in Debts: it counts as paid with this sale (${fm(d.saldo)}).`)}</div>)}
                {siguen.map((d) => <div key={d.k} style={{ fontSize: 12, color: "var(--fp-alerta)", marginTop: 6, lineHeight: 1.5 }}>{pasado ? tx(`La venta no alcanzó para pagar «${d.nombre}» (${fm(d.saldo)}): esa deuda siguió con su cuota.`, `The sale didn't cover “${d.nombre}” (${fm(d.saldo)}): that debt kept its payment.`) : tx(`La venta no alcanza para pagar «${d.nombre}» (${fm(d.saldo)}): esa deuda sigue con su cuota.`, `The sale doesn't cover “${d.nombre}” (${fm(d.saldo)}): that debt keeps its payment.`)}</div>)}
              </div>
            );
          })}
        </div>
        {/* El capital: en el año en curso se decide aquí; en otro año solo se muestra lo decidido. */}
        {/* Sin capital (la venta alcanza justo para su deuda) y sin decisiones no hay nada que decidir: no se pregunta.
            `key`: al pasar a otro año, un formulario abierto no se queda abierto sobre el capital de ese otro año. */}
        {onUsos ? (c.cap.disponible > 0.5 || c.usos.length > 0) && (
          <div data-testid="capital-del-anio" style={{ borderTop: `1px solid ${T.border}`, marginTop: 16, paddingTop: 16 }}>
            <UsarCapital key={año} año={año} ventas={c.ventas} usos={c.usos} deudasParaPagar={c.deudasParaPagar} siguen={c.siguen} owners={(user && user.owners) || []}
              onUsos={(lista) => onUsos(año, usosAlGuardar(c, lista))} tablaSinDecisiones={false}
              notaTipoRenta={tx("Con ese tipo se ve en Ingresos.", "It shows with that type in Income.")}
              notaFinal={tx("El capital no es un ingreso del mes: no entra en el mes a mes de esta página. Lo que pagas o inviertes con él sí cambia tus cuotas y tus rentas, desde su mes. El impuesto estimado del año todavía no cuenta la renta de lo que inviertes.",
                "Capital isn't monthly income: it doesn't enter this page's month by month. What you pay or invest with it does change your payments and income, from its month. The year's estimated tax doesn't count the income from what you invest yet.")} />
          </div>
        ) : c.usos.length > 0 ? (
          <div data-testid="capital-del-anio" style={{ borderTop: `1px solid ${T.border}`, marginTop: 16, paddingTop: 16 }}>
            <div style={{ fontSize: 15, fontWeight: 600, color: T.txt, marginBottom: 2 }}>{tx(`Tu capital en ${año}, mes a mes`, `Your capital in ${año}, month by month`)}</div>
            <TablaCapital ventas={c.ventas} usos={c.usos} año={año} pasado={pasado} />
          </div>
        ) : null}
      </>) : (
        <div style={{ fontSize: 15, fontWeight: 600, color: T.txt }}>{tx(`Tu capital en ${año}`, `Your capital in ${año}`)}</div>
      )}
      {/* Lo guardado que hoy no cuenta no se esconde ni se borra solo: se dice por qué, y la persona decide. Si el motivo es
          el mismo para todas (ya no hay venta ese año), se dice una sola vez. */}
      {!pasado && c.sinEfecto.length > 0 && (
        <div data-testid="capital-sin-efecto" style={{ marginTop: 12, fontSize: 13, color: T.txt2, lineHeight: 1.5 }}>
          <div style={{ color: "var(--fp-alerta)", fontWeight: 600 }}>
            {sinVentas
              ? (c.sinEfecto.length === 1 ? tx(`Tienes una decisión guardada con el capital de ${año}, pero en Patrimonio ya no hay nada escrito para vender ni que venza en ${año}: no hay capital, y hoy no cuenta.`, `You have one saved decision with the ${año} capital, but nothing is written to sell or mature in ${año} anymore: there is no capital, so it doesn't count today.`)
                : tx(`Tienes ${c.sinEfecto.length} decisiones guardadas con el capital de ${año}, pero en Patrimonio ya no hay nada escrito para vender ni que venza en ${año}: no hay capital, y hoy no cuentan.`, `You have ${c.sinEfecto.length} saved decisions with the ${año} capital, but nothing is written to sell or mature in ${año} anymore: there is no capital, so they don't count today.`))
              : (c.sinEfecto.length === 1 ? tx("Una decisión con tu capital hoy no cuenta:", "One decision with your capital doesn't count today:") : tx(`${c.sinEfecto.length} decisiones con tu capital hoy no cuentan:`, `${c.sinEfecto.length} decisions with your capital don't count today:`))}
          </div>
          {c.sinEfecto.map((u) => (
            <div key={u.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "8px 0", borderTop: `1px solid ${T.border}`, marginTop: 8 }}>
              <span style={{ minWidth: 0 }}><span style={{ color: T.txt }}>{queEs(u)} · {plata(u.monto)} {tx("en", "in")} {mesTxt(Math.min(12, Math.max(1, Math.round(Number(u.mes)) || 1)))}</span>{sinVentas ? "" : <>: {porQue(u)}.</>}</span>
              {onUsos && <button type="button" style={boton} aria-label={tx(`Quitar ${u.nombre || "la decisión"}`, `Remove ${u.nombre || "the decision"}`)} onClick={() => quitarGuardada(u)}>{tx("Quitar", "Remove")}</button>}
            </div>
          ))}
          {sinVentas && <div style={{ marginTop: 8 }}>{tx("Si vuelves a escribir la venta en Patrimonio, vuelven a contar tal como las dejaste.", "If you write the sale again in Net Worth, they count again just as you left them.")}</div>}
        </div>
      )}
    </div>
  );
}
