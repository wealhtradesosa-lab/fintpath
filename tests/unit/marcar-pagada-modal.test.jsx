// 10-dic-2026 (Santiago: "mire lo mal diagramado, parece de otra página"): «Marcar pagada» usa la ventana de FINPATHIA.
import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import MarcarPagadaModal from "../../src/components/MarcarPagadaModal.jsx";

const T = { bg2: "#111", bg3: "#222", border: "#333", txt: "#fff", txt2: "#ccc", txt3: "#999", green: "#0c0" };
const fm = (v) => "$" + Math.round(v).toLocaleString("es-CO");

describe("MarcarPagadaModal", () => {
  const html = renderToString(<MarcarPagadaModal deuda={{ n: "Crédito de Consumo Sufi", mt: 10e6, pg: 2e6 }} fm={fm} T={T} onGuardar={() => {}} onCerrar={() => {}} />);
  it("pregunta el mes con una lista de meses, no un número", () => {
    expect(html).toContain("¿En qué mes pagaste la última cuota?");
    expect(html).toContain("<select");
    expect(html).not.toContain("1 = enero");
  });
  it("muestra cuánto se deja de pagar", () => {
    expect(html).toContain("Dejas de pagar al mes");
    expect(html).toContain("Crédito de Consumo Sufi");
    expect(html).toContain("Marcar pagada");
  });
});
