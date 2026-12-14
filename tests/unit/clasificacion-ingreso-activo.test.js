// 14-dic-2026 — Clasificación del ingreso que genera un activo (Santiago: «cada activo que genere un
// ingreso debería poder especificarse cómo se clasifica»). RAPICREDTI FONDEO estaba como «Fondo de
// Inversión» y su ingreso salía como dividendos: a la sociedad casi no se le calculaba renta.
import { describe, it, expect } from "vitest";
import { clasificacionIngreso, clasificacionPorTipo, CLASIFICACIONES } from "../../src/lib/clasificacionIngreso.js";
import { estimarImpuesto } from "../../src/lib/taxCO.js";

describe("clasificación del ingreso de un activo", () => {
  it("sin escoger, queda exactamente como antes según el tipo", () => {
    expect(clasificacionIngreso("Real Estate", "")).toMatchObject({ categoria: "Arriendo", fiscalCode: "NOL_ARRIENDO_INMUEBLE", clasificacion: undefined });
    expect(clasificacionIngreso("Fondo de Inversión", "")).toMatchObject({ categoria: "Dividendos", fiscalCode: "DIV_ART49_GRAVADOS", clasificacion: undefined });
    expect(clasificacionIngreso("Acciones", undefined)).toMatchObject({ categoria: "Dividendos", fiscalCode: "DIV_ART49_GRAVADOS" });
    expect(clasificacionIngreso("CDT", "")).toMatchObject({ categoria: "Rentas de capital", fiscalCode: "CAP_RENDIMIENTO_GENERICO" });
    expect(clasificacionPorTipo("Bodega").v).toBe("Arriendo");
  });

  it("lo que escoge el usuario manda sobre el tipo", () => {
    expect(clasificacionIngreso("Fondo de Inversión", "Rendimiento")).toEqual({ categoria: "Rendimiento", fiscalCode: "CAP_RENDIMIENTO_GENERICO", v: "Rendimiento", clasificacion: "Rendimiento" });
    expect(clasificacionIngreso("Real Estate", "Negocio")).toMatchObject({ categoria: "Negocio", fiscalCode: "NOL_NEGOCIO", clasificacion: "Negocio" });
  });

  it("los códigos son los mismos de la página Ingresos", async () => {
    const { DEFAULT_FISCAL_CODE } = await import("../../src/components/IngresosModule.jsx");
    CLASIFICACIONES.forEach((c) => expect(DEFAULT_FISCAL_CODE[c.v]).toBe(c.fiscalCode));
  });

  it("la clasificación llega al motor de renta (persona natural: dividendos e intereses tributan distinto)", () => {
    const owners = [{ id: "o1", name: "Luis", type: "natural" }];
    const ing = (c) => ({ id: "rf", owner: "o1", nombre: "Fondeo", tipo: "fijo", frecuencia: "mensual", mensual: 30_000_000, ...clasificacionIngreso("Fondo de Inversión", c) });
    const imp = (c) => { const d = estimarImpuesto({ owners, ingresos: [ing(c)], gas: {}, deu: [], inv: [], trm: 3500 }).detalle.find((x) => x.name === "Luis"); return d.impBruto != null ? d.impBruto : d.impuesto; };
    expect(imp("Rendimiento")).not.toBe(imp(""));
  });

  it("en una sociedad, el motor grava igual intereses y dividendos gravados (35 %): la clasificación no baja la renta de Lagoon", () => {
    const owners = [{ id: "lag", name: "inversiones lagoon", type: "juridica" }];
    const ing = (c) => ({ id: "rf", owner: "lag", nombre: "FONDO HOY RAPICREDIT", tipo: "fijo", frecuencia: "mensual", mensual: 54_800_000, ...clasificacionIngreso("Fondo de Inversión", c) });
    const imp = (c) => { const d = estimarImpuesto({ owners, ingresos: [ing(c)], gas: {}, deu: [], inv: [], trm: 3500 }).detalle.find((x) => x.name === "inversiones lagoon"); return d.impBruto != null ? d.impBruto : d.impuesto; };
    expect(imp("Rendimiento")).toBe(imp(""));
    expect(imp("Rendimiento")).toBeGreaterThan(200_000_000); // 657.600.000 al año al 35 %
  });
});
