// 1-ene-2027: el plan para quedar libre de deudas cuenta solo las cuotas. Si Patrimonio dice que un activo se vende y esa
// venta paga su deuda (lib/lecturaDelAnio.js), esa deuda termina antes de lo que dice el plan: se avisa, para que la página
// no diga dos cosas distintas sin explicarlo.
import { tx } from "../lib/region.js";
import { textoFechaFin } from "../lib/flowHelpers.js";

export default function NotaDeudaConVenta({ deudas = [], style }) {
  const pagadas = (deudas || []).filter((d) => d && d.sim !== false && d.pagada !== true && d._seVende && d._seVende.paga);
  if (!pagadas.length) return null;
  return (
    <div data-testid="nota-deuda-con-venta" style={{ fontSize: 12, color: "var(--fp-txt2)", lineHeight: 1.5, ...style }}>
      {tx("Este plan cuenta solo tus cuotas. Según Patrimonio, ", "This plan only counts your payments. Per your Net Worth, ")}
      {pagadas.map((d, k) => <span key={k}>{k > 0 ? "; " : ""}«{d.n || d.nombre || tx("una deuda", "a debt")}» {(textoFechaFin(d) || {}).texto}</span>)}.
    </div>
  );
}
