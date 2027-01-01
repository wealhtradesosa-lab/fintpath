// 1-ene-2027 (Santiago: «si se vende un activo no tiene sentido que pregunte si el ingreso también se acaba… es como preguntar
// dos veces lo mismo», y después: «sigue igual»). Con la venta escrita, la ficha del activo solo muestra la fecha de fin de
// la renta cuando esa fecha llega ANTES de la venta. Si es la misma o posterior, manda la venta. Datos inventados.
import { describe, it, expect } from "vitest";
import { finPropioAntesDeLaVenta } from "../../src/components/InversionesModule.jsx";

describe("la ficha no pregunta dos veces cuándo termina la renta", () => {
  const venta = { vende: "si", ventaAnio: "2027", ventaMes: "8" };   // la renta cuenta hasta julio
  it("sin fecha de fin propia no hay nada que mostrar", () => {
    expect(finPropioAntesDeLaVenta({ ...venta })).toBe(false);
    expect(finPropioAntesDeLaVenta({ ...venta, finAnio: "", finMes: "" })).toBe(false);
  });
  it("una fecha de fin igual o posterior a la venta no se pregunta: manda la venta", () => {
    expect(finPropioAntesDeLaVenta({ ...venta, finAnio: "2027", finMes: "8" })).toBe(false);   // la escribió para que parara en agosto
    expect(finPropioAntesDeLaVenta({ ...venta, finAnio: "2027", finMes: "7" })).toBe(false);   // el mismo último mes
    expect(finPropioAntesDeLaVenta({ ...venta, finAnio: "2029", finMes: "3" })).toBe(false);
  });
  it("una fecha de fin anterior a la venta sí se muestra: la renta para antes", () => {
    expect(finPropioAntesDeLaVenta({ ...venta, finAnio: "2027", finMes: "4" })).toBe(true);
    expect(finPropioAntesDeLaVenta({ ...venta, finAnio: "2026", finMes: "12" })).toBe(true);
  });
  it("venta sin mes (cuenta desde enero) o en enero: la renta cuenta hasta diciembre del año anterior", () => {
    expect(finPropioAntesDeLaVenta({ vende: "si", ventaAnio: "2027", ventaMes: "", finAnio: "2026", finMes: "12" })).toBe(false);
    expect(finPropioAntesDeLaVenta({ vende: "si", ventaAnio: "2027", ventaMes: "1", finAnio: "2026", finMes: "10" })).toBe(true);
  });
  it("sin venta escrita no aplica", () => {
    expect(finPropioAntesDeLaVenta({ finAnio: "2027", finMes: "4" })).toBe(false);
  });
});
