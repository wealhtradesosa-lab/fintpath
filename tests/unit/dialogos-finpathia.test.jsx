// 10-dic-2026 (Santiago: "saca mensajes en otro diseño, nada que ver; en varias partes pasa esto").
import { describe, it, expect, vi } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { avisar, confirmar, pedir, registrarHost } from "../../src/lib/dialogos.js";

const archivos = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? archivos(p) : /\.(jsx?|tsx?)$/.test(f) ? [p] : []; });

describe("Ventanas de FINPATHIA", () => {
  it("con la ventana montada, confirmar, pedir y avisar pasan por ella", async () => {
    const vistas = [];
    const soltar = registrarHost((d) => { vistas.push(d); return Promise.resolve(d.tipo === "confirmar" ? true : d.tipo === "pedir" ? "1234" : undefined); });
    expect(await confirmar("¿Eliminar esta deuda?", { peligro: true })).toBe(true);
    expect(await pedir("Crea un PIN de 4 dígitos:")).toBe("1234");
    await avisar("Listo");
    expect(vistas.map((v) => v.tipo)).toEqual(["confirmar", "pedir", "aviso"]);
    expect(vistas[0].peligro).toBe(true);
    soltar();
  });
  it("sin la ventana montada, usa la del navegador como respaldo", async () => {
    const w = globalThis.window; globalThis.window = { confirm: vi.fn(() => false), alert: vi.fn(), prompt: vi.fn(() => null) };
    expect(await confirmar("¿Seguro?")).toBe(false);
    expect(await pedir("PIN")).toBeNull();
    globalThis.window = w;
  });
  it("ningún archivo de la app usa alert, confirm o prompt del navegador", () => {
    const malos = archivos("src").filter((p) => !p.endsWith("dialogos.js")).filter((p) => /(^|[^\w.])(window\.)?(alert|confirm|prompt)\(/m.test(readFileSync(p, "utf8").replace(/deferredPrompt\.prompt\(\)/g, "")));
    expect(malos).toEqual([]);
  });
});
