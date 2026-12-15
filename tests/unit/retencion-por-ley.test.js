import { describe, it, expect } from "vitest";
import { fuenteRetencion, textoRetencion, pagadorDe } from "../../src/lib/rentaDesdeDeclaracion.js";

describe("retención estimada por ley", () => {
  it("arriendo: 3,5 % de ley, con la norma", () => {
    const f = fuenteRetencion({ tipo: "arriendo", nombre: "RENTA LOCAL", monto: 100_000_000 }, false);
    expect(f.valor).toBeCloseTo(3_500_000);
    expect(textoRetencion(f)).toMatch(/3,5 %.*arriendo de inmuebles.*contador/);
  });
  it("intereses: 7 %", () => {
    expect(fuenteRetencion({ tipo: "capital", nombre: "Fondo", monto: 100 }, false).valor).toBeCloseTo(7);
  });
  it("renta corta: la pagan huéspedes, sin retención, aunque Ingresos tenga una tasa", () => {
    const it0 = { tipo: "arriendo", nombre: "RENTA LAKE HOUSE (RENTA CORTA)", monto: 122_000_000 };
    expect(pagadorDe(it0)).toBe("personas");
    expect(fuenteRetencion(it0, false, { tasa: 0.134 }).valor).toBe(0);
    expect(fuenteRetencion({ ...it0, pagador: "empresa" }, false).valor).toBeCloseTo(4_270_000);
  });
  it("lo que escribe el usuario manda; luego la de Ingresos", () => {
    expect(fuenteRetencion({ tipo: "capital", monto: 100, retencion: 5 }, false)).toMatchObject({ valor: 5, origen: "tuya" });
    expect(fuenteRetencion({ tipo: "capital", nombre: "Rapicredit", monto: 1000 }, false, { tasa: 0.01 })).toMatchObject({ valor: 10, origen: "ingresos" });
  });
});

describe("retención en personas naturales", () => {
  it("salario: con la proporción que le retuvieron en la última declaración", () => {
    const f = fuenteRetencion({ tipo: "laboral", nombre: "Salario", monto: 400_000_000 }, true, null, { tasaLaboral: 0.1 });
    expect(f).toMatchObject({ origen: "empleador" });
    expect(f.valor).toBeCloseTo(40_000_000);
    expect(textoRetencion(f)).toMatch(/Art\. 383/);
  });
  it("arriendo de una persona natural: 3,5 % de ley", () => {
    expect(fuenteRetencion({ tipo: "arriendo", nombre: "Local", monto: 100 }, true).valor).toBeCloseTo(3.5);
  });
  it("dividendos: se calculan aparte, no se duplican", () => {
    expect(fuenteRetencion({ tipo: "dividendos", monto: 100 }, true).valor).toBe(0);
  });
});
