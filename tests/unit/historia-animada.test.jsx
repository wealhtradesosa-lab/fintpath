import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import HistoriaAnimada, { hechosDelAnio, efectoDelAnio } from "../../src/components/infografia/HistoriaAnimada.jsx";

const mes = [
  { anio: "2026", entra: 158573925, sale: 102855007 },
  { anio: "2027", entra: 160725740, sale: 98291632 },
  { anio: "2028", entra: 236383794, sale: 111596325 },
];
const ev = [{ anio: 0, corto: "Vendes", texto: "Vendes Volvo: $46.105.957" }, { anio: 3, corto: "BTG", texto: "Le inviertes $6.564.349.112 a BTG" }];
const alertas = [{ anio: 3, tipo: "activo_termina", texto: "En 2028 sale «PROPIEDAD PUERTO MADERO»: recibes $10.674.200.000 y su renta deja de entrar." }, { anio: 3, tipo: "liquidez_baja", texto: "x" }];

describe("La historia de tus 10 años", () => {
  it("junta lo que pasa cada año: eventos del plan y ventas", () => {
    const h = hechosDelAnio(3, ev, alertas);
    expect(h.map((x) => x.corto)).toEqual(["Vendes PROPIEDAD PUERTO MADERO", "BTG"]);
    expect(h[0].texto.startsWith("Sale «PROPIEDAD")).toBe(true);
    expect(hechosDelAnio(1, ev, alertas)[0].corto).toBe("Vendes");
  });
  it("cuenta el efecto en las líneas frente al año anterior", () => {
    const t = efectoDelAnio(mes[2], mes[1]);
    expect(t).toContain("Lo que entra sube a $236.383.794");
    expect(t).toContain("lo que sale sube a $111.596.325");
    expect(t).toContain("te sobran $124.787.469 al mes");
  });
  it("se pinta con el primer año, la barra de tiempo y Reproducir", () => {
    const html = renderToString(<HistoriaAnimada mes={mes} netos={[1, 2, 3]} ev={ev} alertas={alertas} />);
    expect(html).toContain("Reproducir solo"); expect(html).toContain("type=\"range\""); expect(html).not.toContain("Siguiente:");
    expect(html).toContain("El hilo de tu historia");
  });
});
