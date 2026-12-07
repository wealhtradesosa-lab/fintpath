import { describe, it, expect, vi, beforeEach } from "vitest";

// 6-dic-2026: los exportes de Deudas leían d.invId, un campo que nadie escribe (el dato es d.la): «Vinculada a» salía siempre vacío.
const filasExcel = [];
vi.mock("xlsx", () => {
  const utils = {
    book_new: () => ({ hojas: [] }),
    aoa_to_sheet: (rows) => { filasExcel.push(rows); return { rows }; },
    book_append_sheet: () => {},
  };
  return { utils, writeFile: () => {}, default: { utils, writeFile: () => {} } };
});

const tablasPdf = [];
vi.mock("jspdf", () => {
  const vivo = () => new Proxy(function () {}, { get: (_, k) => (k === "then" ? undefined : k === Symbol.toPrimitive ? () => 10 : vivo()), apply: () => vivo() });
  class Doc { constructor() { return new Proxy({ lastAutoTable: { finalY: 100 }, internal: { pageSize: { getWidth: () => 600, getHeight: () => 800 }, getNumberOfPages: () => 1 } }, { get: (t, k) => (k in t ? t[k] : (k === "then" ? undefined : vivo())) }); } }
  return { default: Doc, jsPDF: Doc };
});
vi.mock("jspdf-autotable", () => {
  const f = (doc, opts) => { tablasPdf.push(opts); };
  return { default: f, autoTable: f };
});

const inversiones = [{ id: "a2", n: "Apto arrendado Chicó" }, { id: "a3", nombre: "Carro Mazda" }];
const deudas = [
  { id: "d1", n: "Hipoteca apto", mt: 200e6, pg: 2e6, ts: 12, la: "a2" },
  { id: "d2", n: "Crédito carro", mt: 40e6, pg: 1e6, ts: 15, link: "a3" },
  { id: "d3", n: "Tarjeta", mt: 3e6, pg: 3e5, ts: 30 },
];

describe("exportes de Deudas: «Vinculada a»", () => {
  beforeEach(() => { filasExcel.length = 0; tablasPdf.length = 0; });
  it("Excel: la columna del activo sale llena con la (y con link de datos viejos)", async () => {
    const { exportDeudasExcel } = await import("../../src/lib/excelExport.js");
    await exportDeudasExcel(deudas, inversiones, [], 4000);
    const filas = filasExcel.find((r) => r.some((x) => x[0] === "Hipoteca apto"));
    const col = (nombre) => filas.find((x) => x[0] === nombre)[7];
    expect(col("Hipoteca apto")).toBe("Apto arrendado Chicó");
    expect(col("Crédito carro")).toBe("Carro Mazda");
    expect(col("Tarjeta")).toBe("");
  });
  it("PDF: la columna «Vinculada a» sale llena", async () => {
    const { exportDeudasPDF } = await import("../../src/lib/pdfSectionExport.js");
    await exportDeudasPDF(deudas, inversiones, [], 4000);
    const t = tablasPdf.find((o) => o.head && o.head[0].includes("Vinculada a"));
    expect(t).toBeTruthy();
    const col = (nombre) => t.body.find((x) => x[0] === nombre)[2];
    expect(col("Hipoteca apto")).toBe("Apto arrendado Chicó");
    expect(col("Crédito carro")).toBe("Carro Mazda");
    expect(col("Tarjeta")).toBe("");
  });
});
