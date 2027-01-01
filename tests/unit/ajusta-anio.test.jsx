// 29-dic-2026 (Santiago: «necesito un trabajo de experto en UX, que sea lógico y fluido… el objetivo es tener la posibilidad
// de crear el escenario que se viene a un año futuro»; «se hace difícil diferenciar por grupos o bloques, todo se ve igual…
// no hay jerarquías claras»).
// «Ajusta el año» en tres pasos: 1 · Lo que tienes, 2 · Tu capital, 3 · Lo que cambia (src/components/AjustaAnio.jsx).
import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { construirBase, aplicarCambios, pagoDe, eventosDeCapital, masPesanYLoNuevo } from "../../src/components/SimuladorFuturo.jsx";
import { activosDelAnio, aplicarVentas, usosDelAnio } from "../../src/lib/ventaEnAnio.js";
import AjustaAnio, { TablaCapital, formularioDeCambio, cambioDelFormulario, periodoDe, totalDe, parcheNoVender, formularioDeCapital, pagaDesde, alMoverDeMes } from "../../src/components/AjustaAnio.jsx";

const Y = new Date().getFullYear() + 1;
const user = {
  trm: 4200, owners: [{ id: "own_1", name: "Santiago", type: "natural" }],
  inv: [
    { id: "cac", n: "Cacadas", tp: "Real Estate", va: 700e6, vc: 300e6, ventaAnio: Y, ventaPrecio: 800e6 },
    { id: "pm", n: "Puerto Madero", va: 1e9 },
    { id: "lote", n: "Lote", va: 200e6 },
  ],
  deudas: [
    { id: "h", n: "Hipoteca Cacadas", mt: 100e6, pg: 3e6, la: "cac", owner: "own_1" },
    { id: "mo", n: "Mortgage Puerto Madero", mt: 50e6, pg: 2e6, la: "pm", owner: "own_1" },
    { id: "lc", n: "Crédito local", mt: 437e6, pg: 9e6, owner: "own_1" },
  ],
  ingresos: [
    { id: "ar", nombre: "Arriendo Cacadas", categoria: "Arriendo", m: 5e6, frecuencia: "mensual", activoId: "cac", owner: "own_1" },
    { id: "rp", nombre: "Renta Puerto Madero", categoria: "Arriendo", m: 8e6, frecuencia: "mensual", activoId: "pm", owner: "own_1" },
    { id: "sal", nombre: "Salario", categoria: "Salario", m: 40e6, frecuencia: "mensual", owner: "own_1" },
  ],
  gastos: { Hogar: [
    { id: "adm", c: "Administración Cacadas", m: 1e6, frecuencia: "mensual", activoId: "cac", owner: "own_1" },
    { id: "mer", c: "Mercado", m: 3e6, frecuencia: "mensual", owner: "own_1" },
  ] },
};

/** Arma las cuentas igual que SimuladorFuturo y devuelve lo que recibe la pantalla. */
function armar(esc = {}, u = user) {
  const base = construirBase(u);
  const cambios = esc.cambios || [], activos = esc.activos || {}, cfgVentas = esc.ventas || {}, usosCapital = esc.usosCapital || [];
  const incluidos = new Set(base.filter((b) => (activos[b.key] !== undefined ? !!activos[b.key] : !b.vig?.termina)).map((b) => b.key));
  const saldos = Object.fromEntries(base.filter((b) => b.kind === "deu").map((b) => [b.key, Number(b.ref?.mt) || 0]));
  const activosAnio = activosDelAnio(u, Y, base, () => 1, cfgVentas, usosCapital);
  const ventas = activosAnio.filter((a) => a.estado !== "sigue");
  const previa = (key, cambio) => { const b = base.find((x) => x.key === key); if (!b) return null; const r = aplicarCambios([b], cambio ? [{ ...cambio, ref: key }] : [], Y, new Set([key])); return r[0] ? r[0].meses : null; };
  const filas = aplicarVentas(aplicarCambios(base, cambios, Y, incluidos), ventas, cfgVentas, usosCapital, saldos);
  return {
    base, filas, ventas, clave: (nombre) => base.find((b) => b.nombre === nombre).key, fila: (nombre) => filas.find((f) => f.nombre === nombre),
    props: {
      año: Y, filas, excluidos: base.filter((b) => !incluidos.has(b.key)), cambios, cfgVentas, activosAnio,
      usos: usosDelAnio(ventas, cfgVentas, usosCapital, saldos),
      clavesDeActivo: new Set(activosAnio.flatMap((a) => [...a.ligados.map((l) => l.key), ...a.deudas.map((d) => d.key)])),
      owners: u.owners, catsIngreso: ["Salario", "Arriendo"], catsGasto: Object.keys(u.gastos || {}),
      deudasParaPagar: base.filter((b) => b.kind === "deu" && incluidos.has(b.key)).map((b) => ({ key: b.key, nombre: b.nombre, saldo: Number(b.ref?.mt) || 0 })),
      pagoDe, previa,
    },
  };
}
const pinta = (props, extra = {}) => renderToStaticMarkup(React.createElement(AjustaAnio, { ...props, ...extra }));
const cuenta = (html, txt) => html.split(txt).length - 1;

describe("Paso 1 · Lo que tienes: cada activo es un bloque con lo suyo pegado", () => {
  const { props } = armar();
  const html = pinta(props, { sub: 1 });

  it("dice en qué paso estás y qué pregunta responde", () => {
    expect(html).toContain("Paso 1 de 4 · Lo que tienes");
    expect(html).toContain(`¿Qué tienes en ${Y} y qué vendes?`);
  });
  it("todos los activos aparecen, con lo que vale cada uno y lo que tiene conectado", () => {
    ["activo-cac", "activo-pm", "activo-lote"].forEach((id) => expect(html).toContain(`data-testid="${id}"`));
    expect(html).toContain("Vale hoy $1.000.000.000 · Tiene: 1 ingreso, 1 deuda");
    expect(html).toContain("Vale hoy $200.000.000");
  });
  it("una sola lista, en el orden de Patrimonio (Santiago: «es desordenado… es un proceso que sube, baja»)", () => {
    const lista = html.slice(html.indexOf('data-testid="seccion-activos"'));
    expect(lista).toContain(`Tus activos en ${Y}`);
    expect(lista).toContain("3 activos · vendes 1 · sigues con 2");
    // El mismo orden de Patrimonio: Cacadas, Puerto Madero, Lote.
    const orden = ["cac", "pm", "lote"].map((id) => lista.indexOf(`data-testid="activo-${id}"`));
    expect(orden.every((x) => x > -1)).toBe(true);
    expect([...orden].sort((x, y) => x - y)).toEqual(orden);
    // Ya no hay secciones que muevan el activo de sitio.
    ["seccion-vendes", "seccion-sigues", "sin-nada", "seccion-nuevo"].forEach((t) => expect(html).not.toContain(`data-testid="${t}"`));
  });
  it("al vender un activo se queda en su lugar: el orden es el mismo antes y después de venderlo", () => {
    const posicion = (esc) => { const h = pinta(armar(esc).props, { sub: 1 }); return ["cac", "pm", "lote"].map((id) => h.indexOf(`data-testid="activo-${id}"`)); };
    const enOrden = (o) => o.every((x) => x > -1) && [...o].sort((x, y) => x - y).join() === o.join();
    expect(enOrden(posicion({}))).toBe(true);
    // Vender el último (Lote) o el del medio (Puerto Madero), o no vender Cacadas: nadie cambia de puesto.
    expect(enOrden(posicion({ ventas: { lote: { vende: true, mes: 5 } } }))).toBe(true);
    expect(enOrden(posicion({ ventas: { pm: { vende: true, mes: 3 }, cac: { noVende: true } } }))).toBe(true);
    const h = pinta(armar({ ventas: { lote: { vende: true, mes: 5 } } }).props, { sub: 1 });
    expect(h).toContain(`Lote: se vende en mayo de ${Y}`);
  });
  it("el panorama del año va en una frase: qué vendes, cuándo y cuánto capital te deja", () => {
    const panorama = html.slice(html.indexOf('data-testid="panorama"'), html.indexOf('data-testid="seccion-activos"')).replace(/<[^>]+>/g, "");
    expect(panorama).toContain(`En ${Y} vendes: Cacadas (enero). Te quedan $700.000.000 de capital disponible.`);
    const nada = pinta(armar({ ventas: { cac: { noVende: true } } }).props, { sub: 1 });
    expect(nada).toContain(`En ${Y} no vendes nada: sigues con tus 3 activos.`);
    // Con dos ventas van en orden de mes.
    const dos = pinta(armar({ ventas: { lote: { vende: true, mes: 9 }, cac: { vende: true, mes: 12, precio: 800e6 } } }).props, { sub: 1 }).replace(/<[^>]+>/g, "");
    expect(dos).toContain(`En ${Y} vendes: Lote (septiembre) y Cacadas (diciembre).`);
  });
  it("un activo sin nada conectado es una tarjeta igual a las demás, sin flecha (no hay nada que abrir)", () => {
    const lote = html.slice(html.indexOf('data-testid="activo-lote"'));
    expect(lote).toContain("Sin nada conectado");
    expect(lote).toContain(`aria-label="Vender Lote en ${Y}"`);
    expect(lote).not.toContain("aria-expanded");
  });
  it("lo que vendes dice cuándo se vende y cuánto capital deja", () => {
    expect(html).toContain(`Cacadas: se vende en enero de ${Y}`);
    expect(html).toContain("Lo dijiste en Patrimonio");
    expect(html).toContain("Capital disponible");
    expect(html).toContain("$700.000.000");
  });
  it("el botón de vender está en el encabezado de cada activo que sigue; el vendido ofrece cambiar la venta o no venderlo", () => {
    expect(html).toContain(`aria-label="Vender Puerto Madero en ${Y}"`);
    expect(html).toContain(`aria-label="Vender Lote en ${Y}"`);
    expect(html).not.toContain(`aria-label="Vender Cacadas en ${Y}"`);
    expect(html).toContain("Cambiar la venta");
    expect(html).toContain("No venderlo");
  });
  it("lo que deja un activo se dice al mes solo si los 12 meses son iguales", () => {
    expect(html).toContain(`Te deja en ${Y}`);
    expect(html).toContain("$6.000.000"); // Puerto Madero: renta 8 − cuota 2
  });
  it("los bloques empiezan cerrados: no hay renglones sueltos ni formularios a la vista", () => {
    expect(html).not.toContain('aria-label="Cambiar Renta Puerto Madero"');
    expect(html).not.toContain("Confirmar la venta");
    expect(cuenta(html, 'aria-expanded="true"')).toBe(0);
  });
  it("la acción principal del paso lleva al capital cuando hay ventas", () => {
    expect(html).toContain("Seguir con tu capital →");
  });
  it("sin ventas, el paso siguiente es lo que cambia", () => {
    const sin = pinta(armar({ ventas: { cac: { noVende: true } } }).props, { sub: 1 });
    expect(sin).toContain("Seguir sin vender nada →");
    expect(sin).toContain(`En Patrimonio dijiste que lo vendes en ${Y}. En este escenario lo conservas.`);
    expect(sin).toContain(`aria-label="Vender Cacadas en ${Y}"`);
  });
  it("sin activos lo dice y manda al paso 3", () => {
    expect(pinta(armar({}, { ...user, inv: [] }).props, { sub: 1 })).toContain("No tienes activos registrados en Patrimonio");
  });
});

describe("Paso 1 · un activo abierto", () => {
  it("el que sigue muestra sus renglones en una línea, con un solo botón «Cambiar», y lo que deja", () => {
    const html = pinta(armar().props, { sub: 1, inicial: { abierto: "pm" } });
    expect(html).toContain('aria-label="Cambiar Renta Puerto Madero"');
    expect(html).toContain('aria-label="Cambiar Mortgage Puerto Madero"');
    expect(html).toContain("+$8.000.000");
    expect(html).toContain("−$2.000.000");
    expect(html).toContain(`= Te deja en ${Y}`);
    expect(html).toContain("$72.000.000 en el año");
    expect(cuenta(html, 'aria-expanded="true"')).toBe(1);
  });
  it("el vendido muestra la cuenta de la venta: precio − su deuda = capital disponible", () => {
    const html = pinta(armar().props, { sub: 1, inicial: { abierto: "cac" } });
    expect(html).toContain("Precio de venta");
    expect(html).toContain("$800.000.000");
    expect(html).toContain("− Se paga su deuda: Hipoteca Cacadas");
    expect(html).toContain("−$100.000.000");
    expect(html).toContain("= Capital disponible de esta venta");
    expect(html).toContain("Desde enero deja de contar lo suyo");
    expect(html).toContain("Arriendo Cacadas");
    expect(html).toContain("Administración Cacadas");
  });
  it("la acción que sigue a una venta está dentro del activo vendido, donde se acaba de confirmar (no arriba, en otra parte)", () => {
    const html = pinta(armar().props, { sub: 1, inicial: { abierto: "cac" } });
    const bloque = html.slice(html.indexOf('data-testid="activo-cac"'), html.indexOf('data-testid="activo-pm"'));
    expect(bloque).toContain("= Capital disponible de esta venta");
    expect(bloque).toContain(">Decidir qué haces con ese capital →</button>");
    expect(bloque.indexOf("= Capital disponible de esta venta")).toBeLessThan(bloque.indexOf("Decidir qué haces con ese capital →"));
  });
  it("al entrar, el panorama dice cuánto capital falta por decidir y trae el botón para decidirlo; con todo decidido, ya no", () => {
    const html = pinta(armar().props, { sub: 1 });
    const panorama = html.slice(html.indexOf('data-testid="panorama"'), html.indexOf('data-testid="seccion-activos"'));
    expect(panorama.replace(/<[^>]+>/g, "")).toContain("Te falta decidir qué haces con $700.000.000.");
    expect(panorama).toContain(">Decidir qué haces con ese capital →</button>");
    // Con todos los activos cerrados el botón sale una sola vez (arriba).
    expect(cuenta(html, "Decidir qué haces con ese capital →")).toBe(1);
    const todo = armar({ usosCapital: [{ id: "btg", tipo: "invierte", nombre: "Fondo BTG", monto: 700e6, mes: 3 }] });
    const h2 = pinta(todo.props, { sub: 1, inicial: { abierto: "cac" } });
    expect(h2.replace(/<[^>]+>/g, "")).toContain("Ya decidiste qué hacer con todo.");
    expect(h2).not.toContain("Decidir qué haces con ese capital →");
    expect(h2).toContain(">Ver lo que decidiste con tu capital →</button>");
    // Sin ventas no hay capital ni botón.
    expect(pinta(armar({ ventas: { cac: { noVende: true } } }).props, { sub: 1 })).not.toContain("con ese capital →");
  });
  it("el impuesto de la venta va plegado, con su cuenta y la nota del contador", () => {
    const html = pinta(armar().props, { sub: 1, inicial: { abierto: "cac" } });
    // El renglón que lo abre ya trae la cifra y cuándo se paga; la cuenta completa va adentro.
    expect(html).toContain(`Impuesto estimado por esta venta (ganancia ocasional): $75.000.000 · se paga en ${Y + 1}`);
    expect(html).toContain("($800.000.000 − costo fiscal $300.000.000) × 15 % = $75.000.000");
    expect(html).toContain(`Se paga en ${Y + 1}`);
    expect(html).toContain("Valídalo con tu contador");
  });
  it("si la venta no alcanza para su deuda, lo dice y la cuota sigue", () => {
    const u = { ...user, inv: [{ ...user.inv[0], ventaPrecio: 80e6 }, user.inv[1]] };
    const html = pinta(armar({}, u).props, { sub: 1, inicial: { abierto: "cac" } });
    expect(html).toContain("Hipoteca Cacadas: la venta no alcanza para pagarla; sigue con su cuota");
    expect(html).toContain("· sigue con su cuota");
  });
  it("el formulario de venta pregunta mes y precio, con puntos de miles, y avisa qué deja de contar", () => {
    const html = pinta(armar().props, { sub: 1, inicial: { fv: { id: "pm", mes: 3, precio: "1000000000" } } });
    expect(html).toContain('data-testid="form-venta-pm"');
    expect(html).toContain(`Vender Puerto Madero en ${Y}`);
    expect(html).toContain("¿En qué mes lo vendes?");
    expect(html).toContain("¿En cuánto lo vendes?");
    expect(html).toContain('value="1.000.000.000"');
    expect(html).toContain("Hoy vale $1.000.000.000.");
    expect(html).toContain("Confirmar la venta");
  });
  it("antes de confirmar la venta dice, con nombre y valor, qué deja de contar desde ese mes", () => {
    const html = pinta(armar().props, { sub: 1, inicial: { fv: { id: "pm", mes: 3, precio: "1000000000" } } });
    const lista = html.slice(html.indexOf('data-testid="deja-de-contar"'), html.indexOf("Confirmar la venta")).replace(/<[^>]+>/g, " ");
    expect(lista).toContain("Desde marzo deja de contar:");
    expect(lista).toContain("Renta Puerto Madero");
    expect(lista).toContain("+$8.000.000 al mes");
    expect(lista).toContain("Mortgage Puerto Madero");
    expect(lista).toContain("−$2.000.000 al mes");
    // Un activo sin nada conectado lo dice: venderlo no cambia ningún ingreso, gasto ni deuda.
    const lote = pinta(armar().props, { sub: 1, inicial: { fv: { id: "lote", mes: 3, precio: "200000000" } } });
    expect(lote).toContain("No tiene nada conectado: al venderlo no cambia ningún ingreso, gasto ni deuda.");
    // Si el precio no alcanza para la hipoteca, la hipoteca no sale en la lista de lo que deja de contar.
    const corta = pinta(armar().props, { sub: 1, inicial: { fv: { id: "pm", mes: 3, precio: "40000000" } } });
    const listaCorta = corta.slice(corta.indexOf('data-testid="deja-de-contar"'), corta.indexOf("Confirmar la venta"));
    expect(listaCorta).toContain("Renta Puerto Madero");
    expect(listaCorta).not.toContain("Mortgage Puerto Madero");
  });
  it("el formulario de venta dice de una vez cuánto capital deja: precio − su deuda", () => {
    const cuenta = (fv) => { const h = pinta(armar().props, { sub: 1, inicial: { fv } }); const i = h.indexOf('data-testid="cuenta-venta"'); return h.slice(i, h.indexOf("</div>", i)).replace(/<[^>]+>/g, ""); };
    // Puerto Madero vale 1.000 y debe 50 de hipoteca: quedan 950.
    expect(cuenta({ id: "pm", mes: 3, precio: "1000000000" })).toContain("$1.000.000.000 − $50.000.000 de su deuda (Mortgage Puerto Madero) = $950.000.000 de capital disponible.");
    // El lote no debe nada: queda todo.
    expect(cuenta({ id: "lote", mes: 3, precio: "200000000" })).toContain("Te quedan $200.000.000 de capital disponible.");
    // Si el precio no alcanza para la hipoteca, lo dice antes de guardar.
    const corta = cuenta({ id: "pm", mes: 3, precio: "40000000" });
    expect(corta).toContain("Te quedan $40.000.000 de capital disponible.");
    expect(corta).toContain("No alcanza para pagar Mortgage Puerto Madero ($50.000.000): sigue con su cuota.");
  });
  it("el formulario de venta también se abre en un activo de la lista corta", () => {
    const html = pinta(armar().props, { sub: 1, inicial: { fv: { id: "lote", mes: 5, precio: "200000000" } } });
    expect(html).toContain('data-testid="form-venta-lote"');
    expect(html).not.toContain(`aria-label="Vender Lote en ${Y}"`);
  });
  it("vender en el escenario algo que Patrimonio no vende: queda vendido con su mes y su precio", () => {
    const html = pinta(armar({ ventas: { pm: { vende: true, mes: 3, precio: 900e6 } } }).props, { sub: 1 });
    expect(html).toContain(`Puerto Madero: se vende en marzo de ${Y}`);
    expect(html).toContain("$850.000.000"); // 900 − su hipoteca de 50
  });
  it("un CDT que vence dice «vence» y ofrece renovarlo", () => {
    const u = { ...user, inv: [{ id: "cdt", n: "CDT Bancolombia", tp: "CDT", va: 200e6, venceAnio: Y, venceMes: 6 }], deudas: [], ingresos: [user.ingresos[2]], gastos: {} };
    const html = pinta(armar({}, u).props, { sub: 1, inicial: { abierto: "cdt" } });
    expect(html).toContain(`CDT Bancolombia: vence en junio de ${Y}`);
    expect(html).toContain("Renovarlo");
    expect(html).toContain("Lo que te devuelven");
    expect(html).not.toContain("ganancia ocasional");
  });
  it("un activo apagado del simulador en Patrimonio se muestra si tiene algo conectado, y lo dice", () => {
    const u = { ...user, inv: [{ id: "loc", n: "Local comercial", va: 437e6, sim: false }], deudas: [], gastos: {}, ingresos: [{ id: "rl", nombre: "Arriendo local", categoria: "Arriendo", m: 4e6, frecuencia: "mensual", activoId: "loc", owner: "own_1" }] };
    const html = pinta(armar({}, u).props, { sub: 1 });
    expect(html).toContain("Local comercial");
    expect(html).toContain("Apagado del simulador en Patrimonio");
    expect(html).toContain("Tiene: 1 ingreso");
  });
});

describe("Paso 1 · lo que creas o inviertes con tu capital se ve como nuevo (Santiago: «si se crean se deben ver como nuevas»)", () => {
  const esc = { usosCapital: [
    { id: "btg", tipo: "invierte", nombre: "Fondo BTG", monto: 250e6, mes: 3, renta: 2.5e6, rentaDesde: 4, cat: "Rendimiento" },
    { id: "ap", tipo: "aporta", activoId: "pm", nombre: "Puerto Madero", monto: 437e6, mes: 11, renta: 3.5e6, rentaDesde: 12, cat: "Arriendo" },
  ] };
  it("una inversión nueva aparece en la lista de lo nuevo, marcada, con desde cuándo paga", () => {
    const html = pinta(armar(esc).props, { sub: 1 });
    expect(html).toContain(`Lo nuevo que creas en ${Y} con tu capital`);
    expect(html).toContain("1 inversión nueva");
    // Lo nuevo va después de los activos que ya tienes: tampoco mueve a nadie de su lugar.
    expect(html.indexOf('data-testid="seccion-activos"')).toBeLessThan(html.indexOf('data-testid="seccion-nuevo"'));
    expect(html.replace(/<[^>]+>/g, "")).toContain("Con tu capital creas: Fondo BTG.");
    expect(html).toContain('data-testid="nueva-btg"');
    expect(html).toContain("Fondo BTG");
    expect(html).toContain(`Nueva en ${Y}`);
    expect(html).toContain("La creas en marzo con $250.000.000 del capital de tus ventas.");
    expect(html).toContain("Te paga desde abril");
    expect(html).toContain("+$2.500.000");
  });
  it("lo que inviertes en algo que ya tienes queda dentro de ese activo y suma a lo que deja", () => {
    const html = pinta(armar(esc).props, { sub: 1, inicial: { abierto: "pm" } });
    expect(html).toContain(`Tiene: 1 ingreso, 1 deuda · En ${Y} le inviertes $437.000.000`);
    expect(html).toContain("En noviembre le inviertes $437.000.000 del capital de tus ventas.");
    expect(html).toContain("+$3.500.000");
    expect(html).toContain("al mes desde diciembre");
    // Renta 8 × 12 − cuota 2 × 12 + 3,5 en diciembre: los meses no son iguales, se dice el total del año.
    expect(html).toContain("$75.500.000");
    expect(html).toContain("en el año");
  });
  it("un activo sin nada conectado al que le inviertes pasa a ser un bloque que se abre", () => {
    const html = pinta(armar({ usosCapital: [{ id: "ap", tipo: "aporta", activoId: "lote", nombre: "Lote", monto: 100e6, mes: 2 }] }).props, { sub: 1, inicial: { abierto: "lote" } });
    expect(html).not.toContain('data-testid="sin-nada"');
    expect(html).toContain(`Vale hoy $200.000.000 · En ${Y} le inviertes $100.000.000`);
    expect(html).toContain("En febrero le inviertes $100.000.000 del capital de tus ventas.");
    expect(html).toContain("sin renta");
  });
  it("sin nada nuevo no aparece esa lista", () => {
    expect(pinta(armar().props, { sub: 1 })).not.toContain("Lo nuevo que creas en");
  });
});

describe("Lo que parece de un activo y no está conectado (la venta solo apaga lo conectado)", () => {
  const { base } = armar();
  const sal = base.find((b) => b.nombre === "Salario"), cred = base.find((b) => b.nombre === "Crédito local");
  const sugeridos = { lote: [{ key: cred.key, kind: "deu", nombre: "Crédito del lote", cat: "", montoTipico: 9e6, ref: cred.ref }], pm: [{ key: sal.key, kind: "ing", nombre: "Arriendo parqueadero Puerto Madero", cat: "Arriendo", montoTipico: 1e6, ref: sal.ref }] };
  const con = (extra = {}) => pinta(armar().props, { sub: 1, sugeridos, onConectar: () => {}, ...extra });

  it("el activo lo avisa en su encabezado, también si no tenía nada conectado (deja de estar en la lista corta)", () => {
    const html = con();
    expect(html).toContain("Tiene: 1 ingreso, 1 deuda");
    expect(html.replace(/<[^>]+>/g, "")).toContain("Sin nada conectado · 1 cosa parece suya");
    expect(html).not.toContain('data-testid="sin-nada"');
    expect(html.indexOf('data-testid="activo-lote"')).toBeGreaterThan(html.indexOf('data-testid="seccion-sigues"'));
  });
  it("abierto, ofrece conectarlo ahí mismo o decir que no es suyo, y dice que conectar sí cambia tus datos", () => {
    const html = con({ inicial: { abierto: "lote" } });
    const caja = html.slice(html.indexOf('data-testid="parecen-lote"'));
    expect(caja).toContain("Esto parece de este activo y no está conectado");
    expect(caja).toContain("Conectar sí cambia tus datos: queda guardado aunque no guardes el escenario.");
    expect(caja).toContain("Crédito del lote");
    expect(caja).toContain('aria-label="Conectar Crédito del lote a Lote"');
    expect(caja).toContain(">Sí, conectarlo</button>");
    expect(caja).toContain('aria-label="Crédito del lote no es de Lote"');
    expect(caja).toContain(">No es suyo</button>");
  });
  it("también sale en el formulario de venta, antes de confirmar", () => {
    const html = con({ inicial: { fv: { id: "pm", mes: 3, precio: "1000000000" } } });
    const form = html.slice(html.indexOf('data-testid="form-venta-pm"'), html.indexOf("Confirmar la venta"));
    expect(form).toContain('data-testid="parecen-pm"');
    expect(form).toContain("Arriendo parqueadero Puerto Madero");
  });
  it("si conectar no se puede guardar (solo lectura), no se ofrece", () => {
    const html = pinta(armar().props, { sub: 1, sugeridos });
    expect(html).not.toContain("parece suya");
    expect(html).not.toContain('data-testid="parecen-');
  });
});

describe("El efectivo y las cuentas no se venden: se usan", () => {
  const u = { ...user, inv: [...user.inv, { id: "efe", n: "Efectivo por invertir", tp: "Efectivo", va: 300e6 }] };
  it("el botón dice «Usar en el año», no «Vender»", () => {
    const html = pinta(armar({ ventas: { cac: { noVende: true } } }, u).props, { sub: 1 });
    expect(html).toContain(`aria-label="Usar Efectivo por invertir en ${Y}"`);
    expect(html).toContain(`>Usar en ${Y}</button>`);
    expect(html).not.toContain(`aria-label="Vender Efectivo por invertir en ${Y}"`);
  });
  it("usado, entra al capital sin precio de venta ni impuesto de ganancia ocasional, y la sección lo dice", () => {
    const esc = { ventas: { cac: { noVende: true }, efe: { vende: true, mes: 4, precio: 200e6 } } };
    const html = pinta(armar(esc, u).props, { sub: 1, inicial: { abierto: "efe" } });
    expect(html.replace(/<[^>]+>/g, "")).toContain(`En ${Y} usas: Efectivo por invertir (abril).`);
    expect(html).toContain(`Efectivo por invertir: lo usas en abril de ${Y}`);
    expect(html).toContain("Lo que usas");
    expect(html).not.toContain("Precio de venta");
    expect(html).not.toContain("ganancia ocasional");
    expect(html).toContain(">No usarlo</button>");
    const { props, ventas } = armar(esc, u);
    expect(renderToStaticMarkup(React.createElement(TablaCapital, { ventas, usos: props.usos, cfg: esc.ventas, año: Y }))).toContain("Pasa a tu capital: Efectivo por invertir");
  });
  it("si además vendes algo, el panorama dice las dos cosas", () => {
    const html = pinta(armar({ ventas: { efe: { vende: true, mes: 4, precio: 200e6 } } }, u).props, { sub: 1 }).replace(/<[^>]+>/g, "");
    expect(html).toContain(`En ${Y} vendes o usas: Cacadas (enero) y Efectivo por invertir (abril).`);
    expect(html).toContain("4 activos · vendes o usas 2 · sigues con 2");
  });
});

describe("Paso 2 · Tu capital: lo que queda de las ventas y qué haces con él, cada cosa en su mes", () => {
  it("avisa el impuesto por vender (ganancia ocasional), que se paga el año siguiente y sale de este capital", () => {
    const html = pinta(armar().props, { sub: 2 });
    const nota = html.slice(html.indexOf('data-testid="nota-impuesto-venta"'));
    expect(nota).toContain(`Por estas ventas pagarías cerca de $75.000.000 de impuesto (ganancia ocasional) en ${Y + 1}: conviene dejarlos sin usar. Es un estimado; valídalo con tu contador.`);
    // Sin valor de compra no se inventa la cifra: se dice qué falta.
    const u = { ...user, inv: [{ ...user.inv[0], vc: 0 }, user.inv[1]] };
    const sin = pinta(armar({}, u).props, { sub: 2 });
    expect(sin).toContain("Puede haber impuesto (ganancia ocasional) por Cacadas: falta su valor de compra en Patrimonio para estimarlo.");
    expect(sin).not.toContain("pagarías cerca de");
  });
  it("el formulario pide lo esencial; el tipo de renta y de quién es van plegados en «Más opciones»", () => {
    const u = { ...user, owners: [...user.owners, { id: "own_2", name: "Salem SAS", type: "juridica" }] };
    const html = pinta(armar({}, u).props, { sub: 2, inicial: { fu: { tipo: "invierte", mes: 1, nombre: "BTG", monto: "100000000", rentaModo: "valor", renta: "1000000" } } });
    const plegado = html.slice(html.indexOf("<details"), html.indexOf("</details>"));
    expect(plegado).toContain("Más opciones: qué tipo de renta es y de quién");
    expect(plegado).toContain("¿Qué tipo de renta es?");
    expect(plegado).toContain("¿De quién es?");
    expect(plegado.slice(0, plegado.indexOf(">"))).not.toContain("open");
    // Sin renta no hay nada que preguntar de la renta.
    expect(pinta(armar().props, { sub: 2, inicial: { fu: { tipo: "invierte", mes: 1, nombre: "Lote", monto: "1", rentaModo: "no" } } })).not.toContain("Más opciones");
  });
  it("un solo orden, de arriba hacia abajo: lo que llega y lo decidido → cuánto queda → qué haces con eso (Santiago: «sube, baja»)", () => {
    const html = pinta(armar({ usosCapital: [{ id: "btg", tipo: "invierte", nombre: "Fondo BTG", monto: 250e6, mes: 3, renta: 2.5e6 }] }).props, { sub: 2 });
    expect(html).toContain("Paso 2 de 4 · Tu capital");
    expect(html).toContain("¿Qué haces con el capital de tus ventas?");
    const orden = ["Te llega la venta de Cacadas", "Creas la inversión Fondo BTG", `= Por usar al terminar ${Y}`, 'data-testid="que-haces"', "¿Qué haces con los $450.000.000 que te quedan por usar?", ">Pagar una deuda</button>"].map((t) => html.indexOf(t));
    expect(orden.every((x) => x > -1)).toBe(true);
    expect([...orden].sort((x, y) => x - y)).toEqual(orden);
    // Las cuentas cuadran: 700 llegan, 250 decididos, 450 por usar.
    ["+$700.000.000", "−$250.000.000", "$450.000.000"].forEach((t) => expect(html).toContain(t));
  });
  it("ya no hay tres cajas de cifras arriba (decían lo mismo que la tabla y se confundían con los botones)", () => {
    const html = pinta(armar().props, { sub: 2 });
    ["Ya decidiste", "Todavía nada", "De Cacadas (enero)"].forEach((t) => expect(html).not.toContain(t));
  });
  it("las tres cosas que puedes hacer con el capital son botones llenos, con «+», mientras quede capital (Santiago: «uno no sabe que es botón»)", () => {
    const html = pinta(armar().props, { sub: 2 });
    const zona = html.slice(html.indexOf('data-testid="que-haces"'));
    const botones = [...zona.matchAll(/<button[^>]*>(?:<svg[\s\S]*?<\/svg>)?(Pagar una deuda|Invertir en algo que ya tienes|Crear una inversión nueva)<\/button>/g)];
    expect(botones.map((b) => b[1])).toEqual(["Pagar una deuda", "Invertir en algo que ya tienes", "Crear una inversión nueva"]);
    // Llenos: el mismo relleno del botón principal (tema.css lo pinta blanco sobre oscuro y negro sobre claro), y con ícono.
    botones.forEach((b) => { expect(b[0]).toContain("background:#00c805"); expect(b[0]).toContain("<svg"); expect(b[0]).toContain("min-height:48px"); });
  });
  it("con todo el capital decidido lo dice, y los tres botones dejan de ser los protagonistas", () => {
    const html = pinta(armar({ usosCapital: [{ id: "btg", tipo: "invierte", nombre: "Fondo BTG", monto: 700e6, mes: 3 }] }).props, { sub: 2 });
    const zona = html.slice(html.indexOf('data-testid="que-haces"'));
    expect(zona).toContain("Ya decidiste qué hacer con todo tu capital.");
    expect(zona).toContain("Si quieres hacer otra cosa, cambia o quita una de las decisiones de arriba.");
    const botones = [...zona.matchAll(/<button[^>]*>(?:<svg[\s\S]*?<\/svg>)?(Pagar una deuda|Invertir en algo que ya tienes|Crear una inversión nueva)<\/button>/g)];
    expect(botones).toHaveLength(3);
    botones.forEach((b) => { expect(b[0]).not.toContain("background:#00c805"); expect(b[0]).toContain("background:rgba(var(--fp-ink),0.1)"); });
  });
  it("ningún botón es un recuadro de línea delgada: los secundarios también llevan relleno", () => {
    const html = pinta(armar({ usosCapital: [{ id: "btg", tipo: "invierte", nombre: "Fondo BTG", monto: 250e6, mes: 3 }] }).props, { sub: 2 });
    const cambiar = (html.match(/<button[^>]*aria-label="Cambiar Fondo BTG"[^>]*>/) || [""])[0];
    expect(cambiar).toContain("background:rgba(var(--fp-ink),0.1)");
    expect(cambiar).not.toContain("background:transparent");
    const p1 = pinta(armar().props, { sub: 1 });
    const vender = (p1.match(new RegExp(`<button[^>]*aria-label="Vender Puerto Madero en ${Y}"[^>]*>`)) || [""])[0];
    expect(vender).toContain("background:rgba(var(--fp-ink),0.1)");
  });
  it("cambiar una decisión abre su formulario debajo de su renglón, no en otra parte de la página", () => {
    const { props } = armar({ usosCapital: [{ id: "btg", tipo: "invierte", nombre: "Fondo BTG", monto: 250e6, mes: 3, renta: 2.5e6 }] });
    const html = pinta(props, { sub: 2, inicial: { fu: { ...props.usos[0], rentaModo: "valor" } } });
    const renglon = html.indexOf("Creas la inversión Fondo BTG"), form = html.indexOf('data-testid="form-capital"'), total = html.indexOf(`= Por usar al terminar ${Y}`), pregunta = html.indexOf('data-testid="que-haces"');
    expect(renglon).toBeLessThan(form);
    expect(form).toBeLessThan(total);
    expect(total).toBeLessThan(pregunta);
    expect(cuenta(html, 'data-testid="form-capital"')).toBe(1);
    // Mientras se cambia, ese renglón no repite sus botones.
    expect(html).not.toContain('aria-label="Cambiar Fondo BTG"');
  });
  it("una decisión nueva abre su formulario donde estaban los tres botones, debajo de la pregunta", () => {
    const html = pinta(armar().props, { sub: 2, inicial: { fu: formularioDeCapital("invierte", 700e6, 1) } });
    const pregunta = html.indexOf("¿Qué haces con los $700.000.000 que te quedan por usar?"), form = html.indexOf('data-testid="form-capital"'), total = html.indexOf(`= Por usar al terminar ${Y}`);
    expect(total).toBeLessThan(pregunta);
    expect(pregunta).toBeLessThan(form);
    expect(html).not.toContain(">Pagar una deuda</button>");
  });
  it("mes a mes: llega la venta, cada decisión en su mes, y lo que queda por usar al final", () => {
    const ref = armar().clave("Crédito local");
    const { props, clave } = armar({ usosCapital: [
      { id: "btg", tipo: "invierte", nombre: "Fondo BTG", monto: 250e6, mes: 3, renta: 2.5e6, rentaDesde: 4 },
      { id: "p", tipo: "deuda", ref, nombre: "Crédito local", monto: 437e6, saldo: 437e6, mes: 11 },
    ] });
    const html = pinta(props, { sub: 2 });
    expect(clave("Crédito local")).toBeTruthy();
    expect(html).toContain(`Tu capital en ${Y}, mes a mes`);
    expect(html).toContain("Te llega la venta de Cacadas");
    expect(html).toContain("Creas la inversión Fondo BTG. Te paga $2.500.000 al mes desde abril.");
    expect(html).toContain("Pagas Crédito local. Su cuota deja de salir desde noviembre.");
    expect(html).toContain("te quedan $450.000.000");
    expect(html).toContain(`= Por usar al terminar ${Y}`);
    expect(html).toContain("$13.000.000");
    expect(html.indexOf("Te llega la venta de Cacadas")).toBeLessThan(html.indexOf("Creas la inversión Fondo BTG"));
    expect(html.indexOf("Creas la inversión Fondo BTG")).toBeLessThan(html.indexOf("Pagas Crédito local"));
  });
  it("un abono que no cubre la deuda lo dice, con lo que queda debiendo: la cuota sigue igual", () => {
    const html = pinta(armar({ usosCapital: [{ id: "p", tipo: "deuda", ref: armar().clave("Crédito local"), nombre: "Crédito local", monto: 100e6, saldo: 437e6, mes: 2 }] }).props, { sub: 2 });
    expect(html).toContain("Abonas a Crédito local. Te faltan $337.000.000 para pagarla: la cuota sigue igual.");
  });
  it("pagar con tu capital una deuda que ya no está en tus datos (la marcaste como pagada o la borraste) no cuenta: ese capital queda por usar", () => {
    const html = pinta(armar({ usosCapital: [{ id: "p", tipo: "deuda", ref: "deu:id:ya-no-existe", nombre: "Crédito viejo", monto: 100e6, saldo: 100e6, mes: 2 }] }).props, { sub: 2 });
    expect(html).not.toContain("Crédito viejo");
    expect(html).toContain("¿Qué haces con los $700.000.000 que te quedan por usar?");
  });
  it("dos abonos a la misma deuda se suman: el segundo la termina de pagar y la cuota se acaba ese mes", () => {
    const { clave } = armar();
    const ref = clave("Crédito local");
    const { props, fila } = armar({ usosCapital: [
      { id: "a", tipo: "deuda", ref, nombre: "Crédito local", monto: 300e6, saldo: 437e6, mes: 2 },
      { id: "b", tipo: "deuda", ref, nombre: "Crédito local", monto: 137e6, saldo: 437e6, mes: 6 },
    ] });
    const html = pinta(props, { sub: 2 });
    expect(html).toContain("Abonas a Crédito local. Te faltan $137.000.000 para pagarla: la cuota sigue igual.");
    expect(html).toContain("Terminas de pagar Crédito local. Su cuota deja de salir desde junio.");
    expect(fila("Crédito local").meses).toEqual([9e6, 9e6, 9e6, 9e6, 9e6, 0, 0, 0, 0, 0, 0, 0]);
    // Ya pagada, no se vuelve a ofrecer para pagar.
    const form = pinta(props, { sub: 2, inicial: { fu: formularioDeCapital("deuda", 100e6, 1) } });
    expect(form).not.toContain("Crédito local ·");
  });
  it("a una deuda con un abono se le ofrece pagar lo que le falta, no el saldo completo otra vez", () => {
    const { clave } = armar();
    const ref = clave("Crédito local");
    const { props } = armar({ usosCapital: [{ id: "a", tipo: "deuda", ref, nombre: "Crédito local", monto: 300e6, saldo: 437e6, mes: 2 }] });
    const html = pinta(props, { sub: 2, inicial: { fu: { ...formularioDeCapital("deuda", 400e6, 1), ref, monto: "137000000" } } });
    expect(html).toContain("Crédito local · te falta pagar $137.000.000");
    expect(html).toContain("Le faltan $137.000.000. Si pagas menos, la cuota sigue igual.");
    expect(html).not.toContain("Pagarla completa:"); // ya está escrito lo que le falta
  });
  it("si decides más de lo que llega, lo dice en rojo: te faltan", () => {
    const html = pinta(armar({ usosCapital: [{ id: "a", tipo: "invierte", nombre: "Bodega", monto: 800e6, mes: 1 }] }).props, { sub: 2 });
    expect(html).toContain("Decidiste $100.000.000 más de lo que te llega.");
    expect(html).toContain("Cambia o quita una de las decisiones de arriba para que te alcance.");
    expect(html).toContain("te faltan $100.000.000");
    expect(html).toContain(`= Te faltan en ${Y}`);
  });
  it("aclara que el capital no es un ingreso del mes", () => {
    const html = pinta(armar().props, { sub: 2 });
    expect(html).toContain("El capital no es un ingreso del mes: no entra en «Tu mes».");
    expect(html).toContain("las rentas nuevas entran a «Tu mes» después de impuestos");
  });
  it("sin ventas no hay capital por repartir, y manda al paso 1", () => {
    const html = pinta(armar({ ventas: { cac: { noVende: true } } }).props, { sub: 2 });
    expect(html).toContain(`En ${Y} no vendes nada ni se te vence nada, así que no hay capital por repartir.`);
    expect(html).toContain("Volver al paso 1 para vender algo");
    expect(html).not.toContain("Crear una inversión nueva");
  });
  it("crear una inversión: el valor puede ser un porcentaje de lo que hay por usar, y la renta un % anual; las dos cuentas se ven", () => {
    const fu = { tipo: "invierte", mes: 1, nombre: "Fondo BTG", montoModo: "pct", montoPct: "50", rentaModo: "pct", rentaPct: "12", cat: "Rendimiento" };
    const html = pinta(armar().props, { sub: 2, inicial: { fu } });
    expect(html).toContain('data-testid="form-capital"');
    expect(html).toContain("Crear una inversión nueva");
    expect(html).toContain("Tienes $700.000.000 por usar.");
    expect(html).toContain("¿Cómo se llama la inversión?");
    expect(html).toContain("En pesos");
    expect(html).toContain("En %");
    expect(html.replace(/<[^>]+>/g, "")).toContain("50 % de los $700.000.000 por usar = $350.000.000");
    expect(html).toContain("$350.000.000");
    expect(html).toContain("$350.000.000 × 12 % ÷ 12 = ");
    expect(html).toContain("$3.500.000 al mes");
    expect(html).toContain("¿Desde qué mes te paga?");
    expect(html).toContain("Tu capital llega en enero.");
  });
  it("invertir en algo que ya tienes: solo ofrece los activos que siguen", () => {
    const html = pinta(armar().props, { sub: 2, inicial: { fu: { tipo: "aporta", mes: 1, activoId: "", rentaModo: "no" } } });
    expect(html).toContain("¿En cuál de tus activos inviertes?");
    expect(html).toContain('<option value="pm">Puerto Madero</option>');
    expect(html).toContain('<option value="lote">Lote</option>');
    expect(html).not.toContain('<option value="cac">');
    expect(html).toContain("¿Te paga más renta por lo que le inviertes?");
  });
  it("pagar una deuda: ofrece las que no se pagan ya con una venta, con su saldo, y el valor con puntos de miles", () => {
    const { props, clave } = armar();
    const html = pinta(props, { sub: 2, inicial: { fu: { tipo: "deuda", mes: 1, ref: clave("Crédito local"), monto: "437000000" } } });
    expect(html).toContain("Pagar una deuda con tu capital");
    expect(html).toContain("Crédito local · debes $437.000.000");
    expect(html).toContain("Mortgage Puerto Madero · debes $50.000.000");
    expect(html).not.toContain("Hipoteca Cacadas · debes");
    expect(html).toContain('value="437.000.000"');
    expect(html).toContain("Le faltan $437.000.000. Si pagas menos, la cuota sigue igual.");
  });
  it("el monto viene cargado con todo lo que queda por usar (Santiago: «que lo cargue por defecto, así no tiene uno que escribir todo»)", () => {
    // Cacadas deja $700.000.000 de capital; ya se usaron $250.000.000: quedan $450.000.000 con sus pesos sueltos.
    expect(formularioDeCapital("invierte", 814683420, 8)).toMatchObject({ tipo: "invierte", mes: 8, monto: "814683420", rentaModo: "pct" });
    expect(formularioDeCapital("aporta", 450e6 + 0.4, 1)).toMatchObject({ monto: "450000000", rentaModo: "no" });
    // La deuda se carga al elegirla; sin nada por usar no se inventa un monto.
    expect(formularioDeCapital("deuda", 450e6, 1).monto).toBe("");
    expect(formularioDeCapital("invierte", 0, 1).monto).toBe("");
    expect(formularioDeCapital("invierte", -5, 1).monto).toBe("");
    const { props } = armar();
    const html = pinta(props, { sub: 2, inicial: { fu: { ...formularioDeCapital("invierte", 700e6, 1), nombre: "BTG" } } });
    expect(html).toContain('value="700.000.000"');
    expect(html).not.toContain("Usar todo lo que queda"); // ya está todo
  });
  it("si escribes menos, un toque carga todo lo que queda; en una deuda, lo que le falta o todo lo que queda", () => {
    const { props, clave } = armar();
    const menos = pinta(props, { sub: 2, inicial: { fu: { ...formularioDeCapital("invierte", 700e6, 1), nombre: "BTG", monto: "699316580" } } });
    expect(menos).toContain(">Usar todo lo que queda: $700.000.000</button>");
    const enPct = pinta(props, { sub: 2, inicial: { fu: { ...formularioDeCapital("invierte", 700e6, 1), nombre: "BTG", montoModo: "pct", montoPct: "50" } } });
    expect(enPct).toContain(">Usar todo lo que queda: $700.000.000</button>");
    // La deuda del local vale menos que el capital: se ofrece pagarla completa.
    const deuda = pinta(props, { sub: 2, inicial: { fu: { ...formularioDeCapital("deuda", 700e6, 1), ref: clave("Crédito local"), monto: "100000000" } } });
    expect(deuda).toContain(">Pagarla completa: $437.000.000</button>");
    expect(deuda).toContain("Con este pago quedas debiendo $337.000.000: la cuota sigue igual.");
    // Si queda menos capital que deuda, se ofrece abonar todo lo que queda.
    const { props: p2, clave: c2 } = armar({ usosCapital: [{ id: "btg", tipo: "invierte", nombre: "BTG", monto: 500e6, mes: 1 }] });
    const abono = pinta(p2, { sub: 2, inicial: { fu: { ...formularioDeCapital("deuda", 200e6, 1), ref: c2("Crédito local"), monto: "50000000" } } });
    expect(abono).toContain(">Abonar todo lo que queda: $200.000.000</button>");
  });
  it("la tabla del capital en el resultado es de solo lectura", () => {
    const { props, ventas } = armar({ usosCapital: [{ id: "btg", tipo: "invierte", nombre: "Fondo BTG", monto: 250e6, mes: 3 }] });
    const soloLectura = renderToStaticMarkup(React.createElement(TablaCapital, { ventas, usos: props.usos, cfg: {}, año: Y }));
    expect(soloLectura).toContain("Creas la inversión Fondo BTG. No le pusiste renta.");
    expect(soloLectura).not.toContain("Quitar");
    expect(renderToStaticMarkup(React.createElement(TablaCapital, { ventas: [], usos: [], cfg: {}, año: Y }))).toBe("");
    expect(pinta(props, { sub: 2 })).toContain('aria-label="Quitar Fondo BTG"');
  });
});

describe("Paso 3 · Lo que cambia: lo que no depende de un activo, en grupos que se abren", () => {
  it("cada grupo es un bloque con su total; empiezan cerrados y lo de los activos no se repite aquí", () => {
    const html = pinta(armar().props, { sub: 3 });
    expect(html).toContain("Paso 3 de 4 · Lo demás que cambia");
    expect(html).toContain(`¿Qué más cambia en ${Y}?`);
    ["grupo-own_1:ing", "grupo-own_1:gas", "grupo-own_1:deu"].forEach((g) => expect(html).toContain(`data-testid="${g}"`));
    expect(html.replace(/<[^>]+>/g, "")).toContain(`$40.000.000 al mes · $480.000.000 en ${Y}`); // ingresos: solo el salario
    expect(html).not.toContain('aria-label="Cambiar Salario"');
    expect(html).not.toContain("Renta Puerto Madero");
    expect(html).not.toContain("Arriendo Cacadas");
    expect(cuenta(html, 'aria-expanded="true"')).toBe(0);
  });
  it("un grupo abierto muestra cada renglón en una línea: interruptor, nombre, valor y «Cambiar»", () => {
    const html = pinta(armar().props, { sub: 3, inicial: { grupo: "own_1:ing" } });
    expect(html).toContain('role="switch"');
    expect(html).toContain(`aria-label="No contar Salario en ${Y}"`);
    expect(html).toContain("+$40.000.000");
    expect(html).toContain(`$480.000.000 en ${Y}`);
    expect(html).toContain('aria-label="Cambiar Salario"');
    expect(html).not.toContain('aria-label="Cambiar Mercado"');
  });
  it("un renglón apagado en el escenario se ve tachado, dice por qué y no ofrece «Cambiar»", () => {
    const { clave } = armar();
    const html = pinta(armar({ activos: { [clave("Mercado")]: false } }).props, { sub: 3, inicial: { grupo: "own_1:gas" }, motivoExcluido: () => "apagado en este escenario" });
    expect(html).toContain(`aria-label="Contar Mercado en ${Y}"`);
    expect(html).toContain("line-through");
    expect(html).toContain("apagado en este escenario");
    expect(html).toContain("0 de 1 cuentan");
    expect(html).not.toContain('aria-label="Cambiar Mercado"');
  });
  it("cada cambio guardado se lee en una frase, con «Deshacer»", () => {
    const { clave } = armar();
    const cambios = [
      { id: "1", tipo: "cambia", kind: "ing", ref: clave("Salario"), desdeMes: 3, monto: 45e6, modo: "monto", base: 40e6 },
      { id: "2", tipo: "termina", kind: "gas", ref: clave("Mercado"), desdeMes: 7 },
      { id: "3", tipo: "meses", kind: "deu", ref: clave("Crédito local"), desdeMes: 1, hastaMes: 6 },
    ];
    const ing = pinta(armar({ cambios }).props, { sub: 3, inicial: { grupo: "own_1:ing" } });
    expect(ing).toContain("Cambia a $45.000.000 al mes desde marzo. Antes: $40.000.000.");
    expect(ing).toContain("Deshacer");
    expect(pinta(armar({ cambios }).props, { sub: 3, inicial: { grupo: "own_1:gas" } })).toContain("Cuenta hasta junio; después termina.");
    expect(pinta(armar({ cambios }).props, { sub: 3, inicial: { grupo: "own_1:deu" } })).toContain("Cuenta solo de enero a junio.");
  });
  it("«solo unos meses» con otro valor y «un solo pago» también se leen claros", () => {
    const { clave } = armar();
    const cambios = [
      { id: "1", tipo: "meses", kind: "ing", ref: clave("Salario"), desdeMes: 3, hastaMes: 5, monto: 50e6 },
      { id: "2", tipo: "unPago", kind: "gas", ref: clave("Mercado"), mes: 12, monto: 9e6 },
    ];
    const ing = pinta(armar({ cambios }).props, { sub: 3, inicial: { grupo: "own_1:ing" } });
    expect(ing).toContain("Cuenta solo de marzo a mayo, a $50.000.000 al mes.");
    expect(ing).toContain(`$150.000.000 en ${Y}`);
    const gas = pinta(armar({ cambios }).props, { sub: 3, inicial: { grupo: "own_1:gas" } });
    expect(gas).toContain("Un solo pago de $9.000.000 en diciembre.");
    expect(gas).toContain("−$9.000.000");
    expect(gas).toContain(" en diciembre");
  });
  it("una deuda que pagas con tu capital lo dice en su renglón y no ofrece «Cambiar»", () => {
    const { clave } = armar();
    const html = pinta(armar({ usosCapital: [{ id: "p", tipo: "deuda", ref: clave("Crédito local"), nombre: "Crédito local", monto: 437e6, saldo: 437e6, mes: 11 }] }).props, { sub: 3, inicial: { grupo: "own_1:deu" } });
    expect(html).toContain("La pagas en noviembre con tu capital: su cuota sale hasta octubre.");
    expect(html).not.toContain('aria-label="Cambiar Crédito local"');
  });
  it("lo nuevo del año tiene su tarjeta: agregar un ingreso, un gasto o una deuda", () => {
    const html = pinta(armar().props, { sub: 3 });
    expect(html).toContain(`Lo nuevo de ${Y}`);
    ["Agregar un ingreso", "Agregar un gasto", "Agregar una deuda"].forEach((t) => expect(html).toContain(t));
  });
  it("lo nuevo que ya agregaste se lista con «Cambiar» y «Quitar», y no se mezcla con los grupos de hoy", () => {
    const cambios = [{ id: "n1", tipo: "nuevo", kind: "gas", nombre: "Universidad", cat: "Educación", monto: 4e6, desdeMes: 2, hastaMes: 11 }, { id: "n2", tipo: "nuevo", kind: "gas", nombre: "Matrícula", monto: 12e6, desdeMes: 1, hastaMes: 1, unPago: true }];
    const html = pinta(armar({ cambios }).props, { sub: 3, inicial: { grupo: "own_1:gas" } });
    expect(html).toContain('data-testid="nuevo-n1"');
    expect(html).toContain("De febrero a noviembre");
    expect(html).toContain("Un solo pago en enero");
    expect(html).toContain('aria-label="Quitar Universidad"');
    expect(html).not.toContain('aria-label="Cambiar Universidad"');
  });
  it("el formulario de algo nuevo: cada mes o un solo pago, con el valor en miles", () => {
    const html = pinta(armar().props, { sub: 3, inicial: { fn: { kind: "gas", nombre: "Universidad", cat: "", monto: "4000000", desdeMes: 2, hastaMes: 11, unPago: false } } });
    expect(html).toContain('data-testid="form-nuevo"');
    expect(html).toContain("Gasto nuevo");
    expect(html).toContain("Cada mes");
    expect(html).toContain("Un solo pago en el año");
    expect(html).toContain('value="4.000.000"');
    expect(html).toContain("Agregar el gasto");
  });
  it("lo que registraste después de armar el escenario pregunta si lo sumas", () => {
    const { base, props } = armar();
    const html = pinta(props, { sub: 3, nuevosHoy: [base.find((b) => b.nombre === "Mercado")] });
    expect(html).toContain(`¿Sumamos esto a tu ${Y}?`);
    expect(html).toContain(`Sumar a ${Y}`);
    expect(html).toContain("Dejar por fuera");
  });
  it("el total de un grupo dice siempre primero «al mes»; si los meses no son iguales, dice que es un promedio", () => {
    const parejo = pinta(armar().props, { sub: 3 }).replace(/<[^>]+>/g, "");
    expect(parejo).toContain(`$3.000.000 al mes · $36.000.000 en ${Y}`); // gastos: mercado, 3 al mes
    const { clave } = armar();
    const disparejo = pinta(armar({ cambios: [{ id: "1", tipo: "termina", kind: "gas", ref: clave("Mercado"), desdeMes: 7 }] }).props, { sub: 3 }).replace(/<[^>]+>/g, "");
    expect(disparejo).toContain(`en promedio $1.500.000 al mes · $18.000.000 en ${Y}`);
  });
  it("los impuestos van en una línea con la respuesta; el detalle queda plegado", () => {
    const html = pinta(armar().props, { sub: 3, impuestos: React.createElement("div", null, "DETALLE-DE-IMPUESTOS"), impuestosResumen: "Se calculan solos: con este escenario pesan $10.000.000 en " + Y + "." });
    const i = html.indexOf('data-testid="impuestos-anio"');
    const etiqueta = html.slice(html.lastIndexOf("<", i), i);
    expect(etiqueta.startsWith("<details")).toBe(true);
    expect(etiqueta).not.toContain(" open");
    expect(html).toContain(`Impuestos de ${Y}`);
    expect(html).toContain("Se calculan solos: con este escenario pesan $10.000.000");
    expect(html).toContain("Ver el detalle");
    expect(html).toContain("DETALLE-DE-IMPUESTOS");
    expect(pinta(armar().props, { sub: 3 })).not.toContain('data-testid="impuestos-anio"');
  });
  it("lo que cambiaste se ve sin abrir nada: el grupo lo cuenta y el renglón lleva la marca «Cambiado» y sus meses", () => {
    const { clave } = armar();
    const cambios = [{ id: "1", tipo: "meses", kind: "gas", ref: clave("Mercado"), desdeMes: 1, hastaMes: 6 }];
    const cerrado = pinta(armar({ cambios }).props, { sub: 3 });
    const grupo = cerrado.slice(cerrado.indexOf('data-testid="grupo-own_1:gas"'), cerrado.indexOf('data-testid="grupo-own_1:deu"')).replace(/<[^>]+>/g, "");
    expect(grupo).toContain("1 · 1 cambio");
    expect(cerrado).toContain("Ver solo lo que cambiaste (1)");
    const abierto = pinta(armar({ cambios }).props, { sub: 3, inicial: { grupo: "own_1:gas" } });
    expect(abierto).toContain(">Cambiado</span>");
    expect(abierto.replace(/<[^>]+>/g, "")).toContain("−$3.000.000 al mes · ene–jun");
  });
  it("«Ver solo lo que cambiaste» deja a la vista solo esos renglones, con sus grupos abiertos", () => {
    const { clave } = armar();
    const cambios = [{ id: "1", tipo: "termina", kind: "gas", ref: clave("Mercado"), desdeMes: 7 }];
    const html = pinta(armar({ cambios }).props, { sub: 3, inicial: { soloCambios: true } });
    expect(html).toContain('aria-label="Cambiar Mercado"');
    expect(html).not.toContain('data-testid="grupo-own_1:ing"');
    expect(html).not.toContain('data-testid="grupo-own_1:deu"');
    expect(html).toContain(">Ver todo</button>");
    // Lo que pagas con tu capital también es un cambio de este paso.
    const pago = pinta(armar({ usosCapital: [{ id: "p", tipo: "deuda", ref: clave("Crédito local"), nombre: "Crédito local", monto: 437e6, saldo: 437e6, mes: 11 }] }).props, { sub: 3, inicial: { soloCambios: true } });
    expect(pago).toContain('data-testid="grupo-own_1:deu"');
    expect(pago).not.toContain('data-testid="grupo-own_1:gas"');
  });
  it("con un solo titular los grupos van bajo «Lo que ya tienes hoy»; lo nuevo tiene su propia sección", () => {
    const html = pinta(armar().props, { sub: 3 });
    expect(html).toContain("Lo que ya tienes hoy");
    expect(html.indexOf("Lo que ya tienes hoy")).toBeLessThan(html.indexOf('data-testid="grupo-own_1:ing"'));
    expect(html.indexOf('data-testid="grupo-own_1:deu"')).toBeLessThan(html.indexOf(`Lo nuevo de ${Y}`));
    expect(html.indexOf(`Lo nuevo de ${Y}`)).toBeLessThan(html.indexOf('data-testid="lo-nuevo"'));
  });
  it("un gasto nuevo elige su categoría de las que ya tienes; «Otra» deja escribirla", () => {
    const html = pinta(armar().props, { sub: 3, inicial: { fn: { kind: "gas", nombre: "Universidad", cat: "", monto: "", desdeMes: 1, hastaMes: 12 } } });
    expect(html).toContain("¿En qué categoría va?");
    expect(html).toContain('<option value="Hogar">Hogar</option>');
    expect(html).toContain("Otra (escribirla)");
    expect(html).not.toContain('aria-label="Nombre de la categoría"');
    const otra = pinta(armar().props, { sub: 3, inicial: { fn: { kind: "gas", nombre: "Universidad", cat: "Educación", monto: "", desdeMes: 1, hastaMes: 12 } } });
    expect(otra).toContain('aria-label="Nombre de la categoría"');
    expect(otra).toContain('value="Educación"');
  });
  it("el final del paso lleva al resultado y deja volver al capital", () => {
    const html = pinta(armar().props, { sub: 3 });
    expect(html).toContain(`Ver la proyección de ${Y} →`);
    expect(html).toContain("← Volver a tu capital");
    expect(pinta(armar({ ventas: { cac: { noVende: true } } }).props, { sub: 3 })).toContain("← Volver a lo que tienes");
  });
  it("con dos titulares, cada uno tiene su encabezado y sus grupos", () => {
    const u = { ...user, owners: [...user.owners, { id: "own_2", name: "Salem SAS", type: "juridica" }], ingresos: [...user.ingresos, { id: "hon", nombre: "Honorarios Salem", categoria: "Honorarios", m: 20e6, frecuencia: "mensual", owner: "own_2" }] };
    const html = pinta(armar({}, u).props, { sub: 3 });
    expect(html).toContain("Persona natural");
    expect(html).toContain("Salem SAS");
    expect(html).toContain("Persona jurídica");
    expect(html).toContain('data-testid="grupo-own_2:ing"');
    // El encabezado del grupo abierto se queda pegado arriba al bajar: dice de quién es, porque hay dos «Ingresos».
    const abierto = pinta(armar({}, u).props, { sub: 3, inicial: { grupo: "own_2:ing" } });
    expect(abierto).toContain("Ingresos de Salem SAS");
    expect(abierto).not.toContain("Ingresos de Santiago");
  });
});

describe("El editor único: «¿Qué pasa con esto en el año?»", () => {
  const abre = (nombre, grupo, esc = {}, extra = {}) => {
    const a = armar(esc), f = a.fila(nombre);
    return pinta(a.props, { sub: 3, inicial: { grupo, ed: formularioDeCambio(f, pagoDe(f, Y)) }, ...extra });
  };
  it("pregunta por el renglón con su nombre, dice lo de hoy y que tus datos no se tocan", () => {
    const html = abre("Salario", "own_1:ing");
    expect(html).toContain(`¿Qué pasa con «Salario» en ${Y}?`);
    expect(html).toContain("Hoy: $40.000.000 al mes. Solo cambia este escenario; tus datos no se tocan.");
  });
  it("las opciones son excluyentes y una sola está elegida", () => {
    const html = abre("Salario", "own_1:ing");
    ["Sigue igual", "Cambia de valor", "Solo unos meses", "Termina", "Un solo pago en el año"].forEach((t) => expect(html).toContain(`>${t}</button>`));
    expect(cuenta(html, 'aria-pressed="true"')).toBe(1);
  });
  it("una deuda no ofrece «un solo pago en el año»", () => {
    expect(abre("Crédito local", "own_1:deu")).not.toContain("Un solo pago en el año");
  });
  it("muestra cómo queda el año antes de guardar", () => {
    const html = abre("Salario", "own_1:ing");
    expect(html).toContain(`Así queda en ${Y}`);
    expect(html).toContain("Suma $480.000.000 en el año.");
    expect(html).toContain("Aplicar el cambio");
  });
  it("con un cambio guardado se abre en esa opción y dice cuánto sumaría sin cambios", () => {
    const { clave } = armar();
    const html = abre("Salario", "own_1:ing", { cambios: [{ id: "1", tipo: "meses", kind: "ing", ref: clave("Salario"), desdeMes: 3, hastaMes: 5, monto: 50e6 }] });
    expect(html).toContain("¿Cuánto vale al mes en esos meses?");
    expect(html).toContain('value="50.000.000"');
    expect(html).toContain("Suma $150.000.000 en el año. Sin cambios sumaría $480.000.000.");
  });
  it("conectar a un activo va aparte del cambio, con su botón, y dice que eso sí cambia tus datos", () => {
    const con = abre("Salario", "own_1:ing", {}, { onConectar: () => {} });
    const bloque = con.slice(con.indexOf('data-testid="conectar-activo"'));
    // Va después de «Aplicar el cambio»: no es parte del cambio del escenario.
    expect(con.indexOf("Aplicar el cambio")).toBeLessThan(con.indexOf('data-testid="conectar-activo"'));
    expect(bloque).toContain("¿Es de uno de tus activos?");
    expect(bloque).toContain("Esto sí cambia tus datos: queda guardado aunque no guardes el escenario.");
    expect(bloque).toContain('<option value="pm">Puerto Madero</option>');
    expect(bloque).toContain(">Conectar a este activo</button>");
    // El editor sigue diciendo que el cambio es solo del escenario, y ahora es cierto.
    expect(con).toContain("Solo cambia este escenario; tus datos no se tocan.");
    expect(abre("Salario", "own_1:ing")).not.toContain('data-testid="conectar-activo"');
  });
  it("el paso 1 dice cómo pegarle algo a un activo cuando se puede conectar", () => {
    expect(pinta(armar().props, { sub: 1, onConectar: () => {} })).toContain("¿Falta algo de un activo? Búscalo en el paso 3, toca «Cambiar» y conéctalo a su activo.");
    expect(pinta(armar().props, { sub: 1 })).not.toContain("¿Falta algo de un activo?");
  });
});

describe("Del formulario del editor al cambio que guarda el escenario", () => {
  const f = { key: "ing:id:sal", kind: "ing", nombre: "Salario", montoTipico: 40e6, meses: Array(12).fill(40e6) };
  const form = (patch) => ({ ...formularioDeCambio(f), ...patch });

  it("sin tocar nada: «sigue igual» y no guarda cambio", () => {
    expect(formularioDeCambio(f)).toMatchObject({ key: "ing:id:sal", opcion: "igual", monto: "40000000", desdeMes: 1, hastaMes: 12 });
    expect(cambioDelFormulario(formularioDeCambio(f), f)).toBeNull();
  });
  it("«cambia de valor»: guarda el valor nuevo, desde qué mes y cuánto valía hoy en tus datos", () => {
    expect(cambioDelFormulario(form({ opcion: "valor", monto: "45.000.000", desdeMes: 3 }), f))
      .toEqual({ kind: "ing", ref: "ing:id:sal", nombre: "Salario", tipo: "cambia", desdeMes: 3, monto: 45e6, modo: "monto", base: 40e6 });
  });
  it("el mismo valor desde enero no es un cambio", () => {
    expect(cambioDelFormulario(form({ opcion: "valor", monto: "40000000", desdeMes: 1 }), f)).toBeNull();
  });
  it("«solo unos meses»: guarda el rango y, si lo cambiaste, el valor de esos meses", () => {
    expect(cambioDelFormulario(form({ opcion: "meses", desdeMes: 3, hastaMes: 5 }), f)).toEqual({ kind: "ing", ref: "ing:id:sal", nombre: "Salario", tipo: "meses", desdeMes: 3, hastaMes: 5 });
    expect(cambioDelFormulario(form({ opcion: "meses", desdeMes: 3, hastaMes: 5, monto: "50000000" }), f)).toMatchObject({ tipo: "meses", desdeMes: 3, hastaMes: 5, monto: 50e6 });
    expect(cambioDelFormulario(form({ opcion: "meses", desdeMes: 6, hastaMes: 2 }), f)).toMatchObject({ desdeMes: 6, hastaMes: 6 });
    expect(cambioDelFormulario(form({ opcion: "meses", desdeMes: 1, hastaMes: 12 }), f)).toBeNull();
  });
  it("«termina» y «un solo pago»", () => {
    expect(cambioDelFormulario(form({ opcion: "termina", desdeMes: 7 }), f)).toMatchObject({ tipo: "termina", desdeMes: 7 });
    expect(cambioDelFormulario(form({ opcion: "unPago", montoPago: "9.000.000", mes: 12 }), f)).toMatchObject({ tipo: "unPago", mes: 12, monto: 9e6 });
  });
  it("con capital y % de rentabilidad: guarda el capital, la tasa y la renta que sale", () => {
    const inv = { key: "ing:id:btg", kind: "ing", nombre: "BTG", montoTipico: 5e6, capital: 600e6, tasa: 10, tasaModo: "anual" };
    expect(formularioDeCambio(inv)).toMatchObject({ modo: "capital", capital: 600e6, tasa: 10 });
    expect(cambioDelFormulario({ ...formularioDeCambio(inv), opcion: "valor", capital: "800.000.000", tasa: "12" }, inv))
      .toMatchObject({ tipo: "cambia", modo: "capital", capital: 800e6, tasa: 12, tasaModo: "anual", monto: 8e6, base: 5e6 });
  });
  it("la tasa se puede escribir con coma decimal («10,5»)", () => {
    const inv = { key: "ing:id:btg", kind: "ing", nombre: "BTG", montoTipico: 5e6, capital: 600e6, tasa: 10, tasaModo: "anual" };
    expect(cambioDelFormulario({ ...formularioDeCambio(inv), opcion: "valor", capital: "600000000", tasa: "10,5" }, inv)).toMatchObject({ modo: "capital", tasa: 10.5, monto: 5.25e6 });
  });
  it("un pago anual se escribe por pago, no por mes: el cambio guarda el promedio que usa la cuenta", () => {
    const predial = { key: "gas:id:pre", kind: "gas", nombre: "Predial", montoTipico: 1e6 };
    const p = { n: 1, factor: 12, mes: 4 };
    expect(formularioDeCambio(predial, p)).toMatchObject({ monto: "12000000", mes: 4 });
    expect(cambioDelFormulario({ ...formularioDeCambio(predial, p), opcion: "valor", monto: "15.000.000" }, predial, p)).toMatchObject({ tipo: "cambia", desdeMes: 1, monto: 1.25e6, base: 1e6 });
  });
  it("abrir un renglón que ya tiene cambio trae ese cambio al formulario (ida y vuelta)", () => {
    const casos = [
      { tipo: "cambia", desdeMes: 3, monto: 45e6, modo: "monto", base: 40e6 },
      { tipo: "meses", desdeMes: 3, hastaMes: 5, monto: 50e6 },
      { tipo: "termina", desdeMes: 7 },
      { tipo: "unPago", mes: 12, monto: 9e6 },
    ];
    casos.forEach((c) => {
      const cambio = { kind: "ing", ref: "ing:id:sal", nombre: "Salario", ...c };
      expect(cambioDelFormulario(formularioDeCambio({ ...f, cambio }), f)).toEqual(cambio);
    });
  });
});

// ═══ 29-dic-2026 · Revisión independiente del código antes de publicar ═══
describe("«No venderlo» deshace la venta, venga de Patrimonio o del escenario", () => {
  it("lo que guarda depende de si Patrimonio ya lo vende este año, no de quién lo editó de último", () => {
    // Cacadas: Patrimonio la vende este año. Puerto Madero: solo la vende el escenario.
    const esc = { ventas: { cac: { vende: true, mes: 9, precio: 700e6 }, pm: { vende: true, mes: 3, precio: 1e9 } } };
    const { props } = armar(esc);
    const cac = props.activosAnio.find((a) => a.id === "cac"), pm = props.activosAnio.find((a) => a.id === "pm");
    expect(parcheNoVender(cac)).toEqual({ vende: false, noVende: true });
    expect(parcheNoVender(pm)).toEqual({ vende: false });
    // Aplicado como lo hace la pantalla (se mezcla con lo que ya había), ninguno de los dos queda vendido.
    const despues = { ventas: { cac: { ...esc.ventas.cac, ...parcheNoVender(cac) }, pm: { ...esc.ventas.pm, ...parcheNoVender(pm) } } };
    expect(armar(despues).props.activosAnio.map((a) => [a.id, a.estado])).toEqual([["cac", "sigue"], ["pm", "sigue"], ["lote", "sigue"]]);
    // Cacadas dice que en este escenario la conservas; Puerto Madero queda como si nada.
    const html = pinta(armar(despues).props, { sub: 1 });
    expect(cuenta(html, `En Patrimonio dijiste que lo vendes en ${Y}. En este escenario lo conservas.`)).toBe(1);
  });
  it("al volver a venderlo, el formulario abre con el mes y el precio que ya se sabían", () => {
    // Sin vender en el escenario: abre con lo de Patrimonio ($800.000.000), no con lo que vale hoy ($700.000.000).
    const { props } = armar({ ventas: { cac: { noVende: true } } });
    const cac = props.activosAnio.find((a) => a.id === "cac");
    expect(cac).toMatchObject({ estado: "sigue", mes: 1, precio: 800e6 });
  });
});

describe("Usar efectivo: una parte no apaga lo conectado; todo, sí", () => {
  const u = { ...user, inv: [...user.inv, { id: "cta", n: "Cuenta de ahorros", tp: "Cuenta de ahorros", va: 100e6 }],
    ingresos: [...user.ingresos, { id: "int", nombre: "Intereses de la cuenta", categoria: "Rendimiento", m: 1e6, frecuencia: "mensual", activoId: "cta", owner: "own_1" }] };
  const form = (precio) => { const html = pinta(armar({ ventas: { cac: { noVende: true } } }, u).props, { sub: 1, inicial: { fv: { id: "cta", mes: 3, precio } } }); return html.slice(html.indexOf('data-testid="form-venta-cta"'), html.indexOf("Confirmar el uso")); };
  it("una parte: el formulario dice que lo conectado sigue igual", () => {
    const f = form("20000000");
    expect(f).toContain("Te quedan <b>$20.000.000</b> de capital disponible.");
    expect(f).toContain("Usas solo una parte: lo que tiene conectado sigue igual.");
    expect(f).not.toContain("deja de contar:");
  });
  it("todo: dice, con nombre, que sus intereses dejan de contar desde ese mes", () => {
    const f = form("100000000");
    expect(f).toContain("Desde marzo deja de contar:");
    expect(f).toContain("Intereses de la cuenta");
  });
  it("más de lo que hay: se toma lo que hay y se dice", () => {
    const f = form("250000000");
    expect(f).toContain("Tienes $100.000.000: no puedes usar más. Se toma ese valor.");
    expect(f).toContain("Te quedan <b>$100.000.000</b> de capital disponible.");
  });
  it("usado en parte, el bloque del activo muestra que sus intereses siguen", () => {
    const html = pinta(armar({ ventas: { cac: { noVende: true }, cta: { vende: true, mes: 3, precio: 20e6 } } }, u).props, { sub: 1, inicial: { abierto: "cta" } });
    const bloque = html.slice(html.indexOf('data-testid="activo-cta"'), html.indexOf('data-testid="seccion-sigues"')).replace(/<[^>]+>/g, " ");
    expect(bloque).toContain("Intereses de la cuenta  · sigue igual");
  });
});

describe("Pagar una deuda con capital y después vender su activo: nada se cuenta dos veces", () => {
  const u = { ...user, inv: [{ id: "lote", n: "Lote", va: 300e6 }, { id: "casa", n: "Casa", va: 500e6 }],
    deudas: [{ id: "h", n: "Hipoteca casa", mt: 100e6, pg: 2e6, la: "casa", owner: "own_1" }], ingresos: [{ id: "sal", nombre: "Salario", categoria: "Salario", m: 40e6, frecuencia: "mensual", owner: "own_1" }], gastos: {} };
  const hipo = armar({}, u).clave("Hipoteca casa");
  const esc = { ventas: { lote: { vende: true, mes: 1 }, casa: { vende: true, mes: 11 } }, usosCapital: [{ id: "p", tipo: "deuda", ref: hipo, nombre: "Hipoteca casa", monto: 100e6, saldo: 100e6, mes: 3 }] };
  it("el paso 2 muestra el pago una vez y lo que queda por usar cuadra", () => {
    const html = pinta(armar(esc, u).props, { sub: 2 }).replace(/<[^>]+>/g, " ");
    expect(cuenta(html, "Pagas Hipoteca casa. Su cuota deja de salir desde marzo.")).toBe(1);
    expect(html).toContain(`= Por usar al terminar ${Y}`);
    expect(html).toContain("te quedan $700.000.000"); // 300 + 500 − 100
  });
  it("la venta de la casa dice que su deuda ya la pagas antes, y que todo el precio queda de capital", () => {
    const html = pinta(armar(esc, u).props, { sub: 1, inicial: { abierto: "casa" } });
    const bloque = html.slice(html.indexOf('data-testid="activo-casa"')).replace(/<[^>]+>/g, " ");
    expect(bloque).toContain("Hipoteca casa: ya la pagas antes con tu capital");
    expect(bloque).toContain("= Capital disponible de esta venta");
    expect(bloque).toContain("· la pagas antes, en marzo, con tu capital");
    expect(armar(esc, u).props.activosAnio.find((a) => a.id === "casa").disponible).toBe(500e6);
  });
  it("lo que le inviertes a un activo antes de venderlo sigue a la vista en ese activo, con su renta hasta la venta", () => {
    const e2 = { ventas: esc.ventas, usosCapital: [{ id: "ap", tipo: "aporta", activoId: "casa", nombre: "Casa", monto: 50e6, mes: 2, renta: 1e6 }] };
    const html = pinta(armar(e2, u).props, { sub: 1, inicial: { abierto: "casa" } }).replace(/<[^>]+>/g, "");
    expect(html).toContain("En febrero le inviertes $50.000.000 del capital de tus ventas.");
    expect(html).toContain("+$1.000.000 al mes, de marzo a octubre");
  });
});

describe("Lo que se ve en un renglón cuadra con lo que dice", () => {
  it("si cambia de valor a mitad de año, la cifra es un promedio y lo dice (antes: «$44.166.667 al mes» junto a «cambia a $45.000.000»)", () => {
    const { clave } = armar();
    const cambios = [{ id: "1", tipo: "cambia", kind: "ing", ref: clave("Salario"), desdeMes: 3, monto: 45e6, base: 40e6 }];
    const html = pinta(armar({ cambios }).props, { sub: 3, inicial: { grupo: "own_1:ing" } }).replace(/<[^>]+>/g, "");
    expect(html).toContain("en promedio +$44.166.667 al mes");
    expect(html).toContain("Cambia a $45.000.000 al mes desde marzo. Antes: $40.000.000.");
  });
  it("si vale lo mismo los meses que cuenta, no dice «en promedio»", () => {
    const { clave } = armar();
    const todoElAnio = pinta(armar({ cambios: [{ id: "1", tipo: "cambia", kind: "ing", ref: clave("Salario"), desdeMes: 1, monto: 45e6, base: 40e6 }] }).props, { sub: 3, inicial: { grupo: "own_1:ing" } }).replace(/<[^>]+>/g, "");
    expect(todoElAnio).toContain("+$45.000.000 al mes");
    expect(todoElAnio).not.toContain("en promedio +");
    const unosMeses = pinta(armar({ cambios: [{ id: "1", tipo: "meses", kind: "gas", ref: clave("Mercado"), desdeMes: 1, hastaMes: 6 }] }).props, { sub: 3, inicial: { grupo: "own_1:gas" } }).replace(/<[^>]+>/g, "");
    expect(unosMeses).toContain("−$3.000.000 al mes · ene–jun");
    expect(unosMeses).not.toContain("en promedio −");
  });
  it("lo conectado a un activo que ya no está en Patrimonio lo avisa en su renglón", () => {
    const u = { ...user, ingresos: [...user.ingresos, { id: "hu", nombre: "Renta de la bodega", categoria: "Arriendo", m: 2e6, frecuencia: "mensual", activoId: "borrado", owner: "own_1" }] };
    const html = pinta(armar({}, u).props, { sub: 3, inicial: { grupo: "own_1:ing" } });
    expect(cuenta(html, 'data-testid="activo-perdido"')).toBe(1);
    expect(html).toContain("Está conectado a un activo que no aparece en Patrimonio");
    expect(pinta(armar().props, { sub: 3, inicial: { grupo: "own_1:ing" } })).not.toContain('data-testid="activo-perdido"');
  });
});

describe("El caso de Santiago: quedaron $683.420 sueltos de una venta", () => {
  // Captura del 29-dic-2026: vende en agosto por $1.914.683.420, se paga el mortgage ($1.100.000.000), le quedan
  // $814.683.420, invirtió $814.000.000 en «btg» y quedaron $683.420 «ahí como pendientes». Esa decisión está guardada
  // dentro de la venta (versión anterior).
  const u = { trm: 4200, owners: [{ id: "own_1", name: "Santiago", type: "natural" }],
    inv: [{ id: "or", n: "Casa orlando", tp: "Real Estate", va: 1914683420, vc: 1573034400, ventaAnio: Y, ventaMes: 8 }],
    deudas: [{ id: "mo", n: "mortage orlando", mt: 1100e6, pg: 11.172e6, la: "or", owner: "own_1" }],
    ingresos: [{ id: "ro", nombre: "RENTA ORLANDO", categoria: "Arriendo", m: 29.4e6, frecuencia: "mensual", activoId: "or", owner: "own_1" }], gastos: {} };
  const btg = { id: "u1", tipo: "invierte", nombre: "btg", monto: 814e6, renta: 9496667, mes: 8 };
  const esc = { ventas: { or: { usos: [btg] } } };
  it("la decisión guardada con la versión anterior se lee igual: capital, lo decidido y lo que quedó suelto", () => {
    const html = pinta(armar(esc, u).props, { sub: 2 }).replace(/<[^>]+>/g, " ");
    expect(html).toContain("$814.683.420");
    expect(html).toContain("Creas la inversión btg. Te paga $9.496.667 al mes desde septiembre.");
    expect(html).toContain("te quedan $683.420");
  });
  it("al cambiarla, un toque carga todo lo que queda ($814.683.420) y no queda nada suelto", () => {
    const { props } = armar(esc, u);
    const html = pinta(props, { sub: 2, inicial: { fu: { ...props.usos[0], rentaModo: "valor" } } });
    expect(html).toContain("Tienes $814.683.420 por usar.");
    expect(html).toContain(">Usar todo lo que queda: $814.683.420</button>");
    // Con todo usado: por usar $0.
    const todo = armar({ ventas: { or: {} }, usosCapital: [{ ...btg, monto: 814683420 }] }, u);
    expect(pinta(todo.props, { sub: 2 }).replace(/<[^>]+>/g, " ")).toContain("te quedan $0");
  });
  it("una decisión nueva abre con todo cargado: no hay que escribir el monto", () => {
    const { props } = armar({ ventas: { or: {} } }, u);
    const html = pinta(props, { sub: 2, inicial: { fu: formularioDeCapital("invierte", 814683420, 8) } });
    expect(html).toContain('value="814.683.420"');
  });
});

describe("El filtro del paso 3 no deja la pantalla vacía", () => {
  it("con «Ver solo lo que cambiaste» prendido y ningún cambio, se ve todo (el botón ya no está para apagarlo)", () => {
    const html = pinta(armar().props, { sub: 3, inicial: { soloCambios: true } });
    expect(html).not.toContain("Ver solo lo que cambiaste");
    expect(html).not.toContain(">Ver todo</button>");
    expect(html).not.toContain("Todavía no has cambiado nada aquí.");
    ["own_1:ing", "own_1:gas", "own_1:deu"].forEach((g) => expect(html).toContain(`data-testid="grupo-${g}"`));
  });
});

describe("En qué meses cuenta un renglón y cuánto suma un grupo", () => {
  const m = (...idx) => Array.from({ length: 12 }, (_, i) => (idx.includes(i + 1) ? 100 : 0));
  it("el periodo se dice corto: un rango, un mes, o cuántos meses si están salteados; los 12 meses no se dicen", () => {
    expect(periodoDe(m(3, 4, 5))).toBe("mar–may");
    expect(periodoDe(m(1, 2, 3, 4, 5, 6))).toBe("ene–jun");
    expect(periodoDe(m(12))).toBe("dic");
    expect(periodoDe(m(1, 6, 12))).toBe("3 meses");
    expect(periodoDe(Array(12).fill(100))).toBe("");
    expect(periodoDe(Array(12).fill(0))).toBe("");
    expect(periodoDe()).toBe("");
  });
  it("el total dice si los 12 meses son iguales (si no, «al mes» es un promedio)", () => {
    expect(totalDe([{ meses: Array(12).fill(10) }, { meses: Array(12).fill(5) }])).toEqual({ anual: 180, parejo: true });
    expect(totalDe([{ meses: Array(12).fill(10) }, { meses: m(4) }])).toEqual({ anual: 220, parejo: false });
    expect(totalDe([])).toEqual({ anual: 0, parejo: true });
  });
});

describe("Un cambio guardado que ya no coincide con tus datos (Santiago: «me salió un valor muy diferente… lo tuve que deshacer»)", () => {
  const armarViejo = (base) => { const { clave } = armar(); return armar({ cambios: [{ id: "c", tipo: "cambia", kind: "ing", ref: clave("Salario"), nombre: "Salario", desdeMes: 1, monto: 55e6, modo: "monto", ...(base === undefined ? {} : { base }) }] }); };
  it("se avisa en el grupo, que se abre solo, y en el renglón, con el botón para usar el de hoy", () => {
    const html = pinta(armarViejo(30e6).props, { sub: 3 });
    expect(html).toContain("1 cambio por revisar");
    expect(html).toContain("En este escenario lo cambiaste a $55.000.000 al mes cuando en tus datos era $30.000.000. Hoy en tus datos es $40.000.000 al mes.");
    expect(html).toContain("Usar el de hoy");
  });
  it("sin diferencia, o si el cambio es viejo y no guardó cuánto valía, no avisa", () => {
    expect(pinta(armarViejo(40e6).props, { sub: 3, inicial: { grupo: "own_1:ing" } })).not.toContain("Usar el de hoy");
    expect(pinta(armarViejo(undefined).props, { sub: 3, inicial: { grupo: "own_1:ing" } })).not.toContain("por revisar");
  });
  it("si el renglón es de un activo, se avisa en el bloque de ese activo (paso 1), que se abre solo", () => {
    const { clave } = armar();
    const a = armar({ cambios: [{ id: "c", tipo: "cambia", kind: "ing", ref: clave("Renta Puerto Madero"), nombre: "Renta Puerto Madero", desdeMes: 1, monto: 20e6, modo: "monto", base: 5e6 }] });
    const html = pinta(a.props, { sub: 1 });
    expect(html).toContain("1 cambio por revisar");
    expect(html).toContain("cuando en tus datos era $5.000.000. Hoy en tus datos es $8.000.000 al mes.");
    expect(html).toContain("Usar el de hoy");
  });
});

describe("Reglas de la pantalla (sistema de diseño)", () => {
  const todas = [1, 2, 3].map((sub) => pinta(armar({ usosCapital: [{ id: "btg", tipo: "invierte", nombre: "Fondo BTG", monto: 250e6, mes: 3, renta: 2.5e6 }] }).props, { sub, inicial: { abierto: "pm", grupo: "own_1:gas" } })).join("\n");
  it("montos con todos los ceros: nunca MM, M ni B", () => {
    expect(todas).not.toMatch(/\$\s?[\d.,]+\s?(MM|M|B)\b/);
  });
  it("sin mayúsculas sostenidas ni letra monoespaciada", () => {
    expect(todas).not.toContain("text-transform:uppercase");
    expect(todas).not.toMatch(/font-family:[^;"]*mono/i);
  });
  it("nada por debajo de 11 px", () => {
    const tamaños = [...todas.matchAll(/font-size:(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
    expect(tamaños.length).toBeGreaterThan(10);
    expect(Math.min(...tamaños)).toBeGreaterThanOrEqual(11);
  });
  it("«Guardar» es solo del escenario: los formularios dicen la acción (aplicar, confirmar, pagar, invertir, crear, agregar)", () => {
    const { props, clave, fila } = armar({ usosCapital: [{ id: "btg", tipo: "invierte", nombre: "Fondo BTG", monto: 250e6, mes: 3, renta: 2.5e6 }] });
    const f = fila("Salario");
    const formularios = [
      [pinta(props, { sub: 1, inicial: { fv: { id: "pm", mes: 3, precio: "1000000000" } } }), "Confirmar la venta"],
      [pinta(props, { sub: 2, inicial: { fu: { tipo: "invierte", mes: 1, nombre: "", rentaModo: "no" } } }), "Crear la inversión"],
      [pinta(props, { sub: 2, inicial: { fu: { tipo: "aporta", mes: 1, activoId: "pm", rentaModo: "no" } } }), "Invertir en este activo"],
      [pinta(props, { sub: 2, inicial: { fu: { tipo: "deuda", mes: 1, ref: clave("Crédito local"), monto: "437000000" } } }), "Pagar esta deuda"],
      [pinta(props, { sub: 2, inicial: { fu: { id: "btg", tipo: "invierte", nombre: "Fondo BTG", monto: 250e6, mes: 3, renta: 2.5e6, rentaModo: "valor" } } }), "Aplicar el cambio"],
      [pinta(props, { sub: 3, inicial: { grupo: "own_1:ing", ed: formularioDeCambio(f, pagoDe(f, Y)) } }), "Aplicar el cambio"],
      [pinta(props, { sub: 3, inicial: { fn: { kind: "ing", nombre: "", cat: "Salario", monto: "", desdeMes: 1, hastaMes: 12 } } }), "Agregar el ingreso"],
      [pinta(props, { sub: 3, inicial: { fn: { kind: "deu", nombre: "", monto: "", desdeMes: 1, hastaMes: 12 } } }), "Agregar la deuda"],
    ];
    formularios.forEach(([html, accion]) => {
      expect(html).toContain(`>${accion}</button>`);
      expect(html).not.toMatch(/>Guardar[^<]*<\/button>/);
    });
  });
  it("el blanco lleno es solo del botón principal: lo elegido va con borde y relleno tenue", () => {
    const elegidos = [...todas.matchAll(/<button[^>]*aria-pressed="true"[^>]*>/g)].map((x) => x[0]);
    expect(elegidos.length).toBe(0); // en estas tres vistas no hay opciones abiertas
    const { props, fila } = armar();
    const f = fila("Salario");
    const editor = pinta(props, { sub: 3, inicial: { grupo: "own_1:ing", ed: formularioDeCambio(f, pagoDe(f, Y)) } });
    const on = [...editor.matchAll(/<button[^>]*aria-pressed="true"[^>]*>/g)].map((x) => x[0]);
    expect(on).toHaveLength(1);
    expect(on[0]).not.toContain("background:var(--fp-txt)");
    expect(on[0]).toContain("border:1px solid var(--fp-txt)");
  });
  it("los campos dicen qué se escribe: «$» en los de plata y «%» en los de porcentaje", () => {
    const html = pinta(armar().props, { sub: 2, inicial: { fu: { tipo: "invierte", mes: 1, nombre: "BTG", monto: "100000000", rentaModo: "pct", rentaPct: "12" } } });
    expect(html).toContain('<span aria-hidden="true" style="position:absolute;top:50%;transform:translateY(-50%);left:12px;');
    expect(html).toContain('<span aria-hidden="true" style="position:absolute;top:50%;transform:translateY(-50%);right:12px;');
    expect(html).not.toContain("(COP)");
  });
  it("cada botón dice qué hace: ninguno queda sin texto ni etiqueta", () => {
    const botones = [...todas.matchAll(/<button\b([^>]*)>(.*?)<\/button>/gs)];
    expect(botones.length).toBeGreaterThan(10);
    botones.forEach(([, attrs, dentro]) => {
      const texto = dentro.replace(/<[^>]+>/g, "").trim();
      expect(texto.length > 0 || /aria-label="[^"]+"/.test(attrs)).toBe(true);
    });
  });
});

// 30-dic-2026 (Santiago, con captura: «ya se pagó esa deuda… vea que sí está pagada en dic… es un bug»). La deuda tenía la
// marca «✓ Pagada · diciembre» y conservaba escrito su saldo viejo. Nombres y cifras inventados.
describe("Una deuda marcada como pagada no existe el año entrante (pagada, con su activo apagado y vendido)", () => {
  const credito = { id: "cred", n: "Crédito de la camioneta", tp: "vehiculo", mt: 83_250_000, pg: 4_150_000, ts: 21, la: "cam", owner: "own_1", pagada: true, pagadaMes: 12, pagadaEl: "2026-12-15", hastaMes: 12 };
  const u = {
    ...user,
    inv: [...user.inv, { id: "cam", n: "CAMIONETA", tp: "Vehículo", va: 170e6, sim: false }],
    deudas: [...user.deudas, credito],
  };
  const esc = { ventas: { cac: { noVende: true }, cam: { vende: true, mes: 1, precio: 150e6 } } };
  const { props, base } = armar(esc, u);
  const html = pinta(props, { sub: 1, inicial: { abierto: "cam" } });
  const camioneta = html.slice(html.indexOf('data-testid="activo-cam"')).replace(/<[^>]+>/g, " ");

  it("no entra a los renglones del año: ni su cuota cuenta en el mes a mes ni se ofrece para pagarla", () => {
    expect(base.some((b) => b.nombre === "Crédito de la camioneta")).toBe(false);
    expect(props.deudasParaPagar.some((d) => d.nombre === "Crédito de la camioneta")).toBe(false);
  });
  it("la venta de la camioneta deja todo el precio como capital disponible, sin descontar esa deuda", () => {
    expect(html).toContain(`CAMIONETA: se vende en enero de ${Y}`);
    expect(camioneta).toContain("$150.000.000");
    expect(html).not.toContain("Crédito de la camioneta");
    expect(html).not.toContain("$83.250.000");
    expect(html).not.toContain("$66.750.000");
    const panorama = html.slice(html.indexOf('data-testid="panorama"'), html.indexOf('data-testid="seccion-activos"')).replace(/<[^>]+>/g, "");
    expect(panorama).toContain(`En ${Y} vendes: CAMIONETA (enero). Te quedan $150.000.000 de capital disponible.`);
  });
  it("la camioneta sigue en la lista aunque esté apagada en Patrimonio: el escenario ya decidió venderla", () => {
    expect(html).toContain('data-testid="activo-cam"');
    expect(camioneta).toContain("Sin nada conectado");
    expect(camioneta).toContain("Apagado del simulador en Patrimonio");
  });
  it("si decides no venderla, no desaparece de la lista (se puede volver a vender)", () => {
    const sin = pinta(armar({ ventas: { cac: { noVende: true }, cam: { vende: false, mes: 1, precio: 150e6 } } }, u).props, { sub: 1 });
    expect(sin).toContain('data-testid="activo-cam"');
    expect(sin).toContain(`aria-label="Vender CAMIONETA en ${Y}"`);
  });
  it("un activo apagado en Patrimonio, sin nada conectado y que el escenario no ha tocado, sigue sin mostrarse", () => {
    const limpio = pinta(armar({ ventas: { cac: { noVende: true } } }, u).props, { sub: 1 });
    expect(limpio).not.toContain('data-testid="activo-cam"');
  });
});

// 30-dic-2026 (Santiago: «se crean unas inversiones nuevas… cuando voy al detalle de ese mes no veo ese ingreso nuevo… yo la
// cambié para octubre y no se ve»). Una inversión creada con el capital de una venta no se veía en el mes en que se crea, y al
// moverla de mes su renta se quedaba en el mes viejo. Los nombres y las cifras de estas pruebas son inventados.
describe("Una inversión nueva paga desde el mes en que la creas, y si la mueves de mes, su renta se mueve con ella", () => {
  it("al crearla propone pagar desde el mismo mes (antes proponía el mes siguiente)", () => {
    expect(pagaDesde({}, 10)).toBe(10);
    expect(pagaDesde({ rentaDesde: "" }, 3)).toBe(3);
    // Lo que elijas se respeta, sin pasar de diciembre ni quedar antes de la inversión.
    expect(pagaDesde({ rentaDesde: 12 }, 10)).toBe(12);
    expect(pagaDesde({ rentaDesde: 4 }, 10)).toBe(10);
    const html = pinta(armar().props, { sub: 2, inicial: { fu: { ...formularioDeCapital("invierte", 700e6, 1), nombre: "Fondo Alfa", mes: 10, rentaPct: "14" } } });
    const campo = html.slice(html.indexOf("¿Desde qué mes te paga?"));
    expect(campo.slice(0, campo.indexOf("</select>"))).toContain('<option value="10" selected="">Octubre</option>');
  });
  it("creada en noviembre (pagaba desde diciembre) y movida a octubre → paga desde noviembre, no se queda en diciembre", () => {
    expect(alMoverDeMes({ mes: 11, rentaDesde: 12 }, 10, 11)).toEqual({ mes: 10, rentaDesde: 11 });
    // Si pagaba desde el mismo mes, sigue pagando desde el mismo mes.
    expect(alMoverDeMes({ mes: 8, rentaDesde: 8 }, 10, 8)).toEqual({ mes: 10, rentaDesde: 10 });
    // Al moverla hacia adelante tampoco se pasa de diciembre.
    expect(alMoverDeMes({ mes: 10, rentaDesde: 12 }, 12, 10)).toEqual({ mes: 12, rentaDesde: 12 });
    // Sin mes de pago elegido todavía (formulario nuevo, o una deuda) solo cambia el mes.
    expect(alMoverDeMes({ mes: 3 }, 6, 3)).toEqual({ mes: 6 });
  });
  it("la tabla del capital y el mes a mes dicen lo mismo: creada en octubre, paga desde octubre", () => {
    const { props, fila } = armar({ usosCapital: [{ id: "alfa", tipo: "invierte", nombre: "Fondo Alfa", monto: 600e6, mes: 10, renta: 7e6, rentaDesde: 10 }] });
    expect(pinta(props, { sub: 2 })).toContain("Creas la inversión Fondo Alfa. Te paga $7.000.000 al mes desde octubre.");
    expect(fila("Fondo Alfa").meses).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 7e6, 7e6, 7e6]);
  });
});

describe("El detalle de cada mes dice lo que pasa con tu capital ese mes", () => {
  const ventas = [{ id: "ln", nombre: "Lote norte", estado: "vende", mes: 2, disponible: 700e6 }, { id: "cdt", nombre: "CDT", estado: "vence", mes: 6, disponible: 50e6 }, { id: "efe", nombre: "Cuenta", estado: "vende", liquidez: true, mes: 6, disponible: 20e6 }];
  const usos = [
    { id: "b", tipo: "invierte", nombre: "Fondo Alfa", monto: 600e6, mes: 10, renta: 7e6, rentaDesde: 12 },
    { id: "c", tipo: "invierte", nombre: "fondo", monto: 50e6, mes: 3, renta: 500e3, rentaDesde: 3 },
    { id: "d", tipo: "invierte", nombre: "lote", monto: 20e6, mes: 4, renta: 0 },
    { id: "e", tipo: "deuda", nombre: "Crédito de consumo", ref: "x", monto: 30e6, saldo: 30e6, mes: 5, completa: true },
    { id: "f", tipo: "deuda", nombre: "Hipoteca", ref: "y", monto: 10e6, saldo: 90e6, mes: 5, completa: false },
    { id: "g", tipo: "aporta", nombre: "Apartamento playa", activoId: "ap", monto: 15e6, mes: 7, renta: 100e3, rentaDesde: 8 },
  ];
  const ev = eventosDeCapital(ventas, usos);
  const del = (mes) => ev[mes - 1].map((e) => e.texto);
  it("son 12 listas, una por mes; un mes sin movimientos de capital queda vacío", () => {
    expect(ev).toHaveLength(12);
    expect(del(1)).toEqual([]);
    expect(del(9)).toEqual([]);
  });
  it("el mes en que creas la inversión lo dice, con lo que le pones y desde cuándo te paga (creada en octubre, paga desde diciembre)", () => {
    expect(del(10)).toEqual(["creas la inversión Fondo Alfa con $600.000.000 de tu capital; te paga $7.000.000 al mes desde diciembre"]);
    // Y el mes en que empieza a pagar también.
    expect(del(12)).toEqual(["Fondo Alfa empieza a pagarte $7.000.000 al mes"]);
    expect(del(11)).toEqual([]);
  });
  it("si paga desde el mismo mes, se dice una sola vez; sin renta, también se dice", () => {
    expect(del(3)).toEqual(["creas la inversión fondo con $50.000.000 de tu capital; te paga $500.000 al mes desde este mes"]);
    expect(del(4)).toEqual(["creas la inversión lote con $20.000.000 de tu capital; sin renta"]);
  });
  it("lo que vendes, usas o se te vence, y lo que pagas o abonas con tu capital", () => {
    expect(del(2)).toEqual(["vendes Lote norte y te quedan $700.000.000 de capital disponible"]);
    expect(del(6)).toEqual(["vence CDT y te quedan $50.000.000 de capital disponible", "usas Cuenta y te quedan $20.000.000 de capital disponible"]);
    expect(del(5)).toEqual(["pagas Crédito de consumo con $30.000.000 de tu capital", "abonas $10.000.000 de tu capital a Hipoteca"]);
    expect(del(7)).toEqual(["inviertes $15.000.000 de tu capital en Apartamento playa; te paga $100.000 al mes desde agosto"]);
    expect(del(8)).toEqual(["Apartamento playa empieza a pagarte $100.000 al mes"]);
  });
  it("si después vendes el activo en que invertiste antes de que empiece a pagar, se dice y no se anuncia una renta que no llega", () => {
    const e2 = eventosDeCapital([{ id: "ap", nombre: "Apartamento playa", estado: "vende", mes: 8, disponible: 1e9 }, { id: "ln", nombre: "Lote norte", estado: "vende", mes: 1, disponible: 700e6 }], [usos[5]]);
    expect(e2[6].map((x) => x.texto)).toEqual(["inviertes $15.000.000 de tu capital en Apartamento playa; no alcanza a pagarte renta antes de la venta"]);
    expect(e2[7].map((x) => x.texto)).toEqual(["vendes Apartamento playa y te quedan $1.000.000.000 de capital disponible"]);
  });
});

describe("La renta de una inversión que arranca después se adelanta de un toque, en su mismo renglón", () => {
  const nueva = { id: "alfa", tipo: "invierte", nombre: "Fondo Alfa", monto: 600e6, mes: 10, renta: 7e6, rentaDesde: 12 };
  it("creada en octubre y guardada con «desde diciembre» → el renglón ofrece «Que pague desde octubre»", () => {
    const html = pinta(armar({ usosCapital: [nueva] }).props, { sub: 2 });
    expect(html).toContain("Creas la inversión Fondo Alfa. Te paga $7.000.000 al mes desde diciembre.");
    expect(html).toContain('aria-label="Que Fondo Alfa pague desde octubre"');
    expect(html).toContain(">Que pague desde octubre</button>");
  });
  it("si ya paga desde el mes en que la creas, o no tiene renta, o es el pago de una deuda, no se ofrece", () => {
    const sin = (uso) => pinta(armar({ usosCapital: [uso] }).props, { sub: 2 });
    expect(sin({ ...nueva, rentaDesde: 10 })).not.toContain("Que pague desde");
    expect(sin({ ...nueva, renta: 0, rentaDesde: undefined })).not.toContain("Que pague desde");
    expect(sin({ id: "p", tipo: "deuda", ref: armar().clave("Crédito local"), nombre: "Crédito local", monto: 100e6, saldo: 100e6, mes: 2 })).not.toContain("Que pague desde");
  });
  it("en el resultado (solo lectura) la tabla no trae botones", () => {
    const { props } = armar({ usosCapital: [nueva] });
    const html = renderToStaticMarkup(React.createElement(TablaCapital, { ventas: props.activosAnio.filter((a) => a.estado !== "sigue"), usos: props.usos, cfg: props.cfgVentas, año: Y }));
    expect(html).toContain("desde diciembre");
    expect(html).not.toContain("<button");
  });
});

describe("«¿Por qué cambia frente a hoy?» muestra lo que más pesa y, además, todo lo nuevo que creas", () => {
  const lista = [
    { nombre: "Arriendo apartamento", d: -20e6 }, { nombre: "Salario A", d: -15e6 }, { nombre: "Salario B", d: -15e6 },
    { nombre: "Fondo de crédito", d: 14e6 }, { nombre: "Arriendo casa", d: -13e6 },
    { nombre: "Fondo Alfa", d: 9e6, nuevo: true }, { nombre: "Honorarios", d: 2e6 }, { nombre: "CDT nuevo", d: 1e6, nuevo: true },
  ];
  it("la inversión nueva quedaba de sexta y no salía; ahora sale porque es nueva, sin sacar a las cinco más grandes", () => {
    const nombres = masPesanYLoNuevo(lista).map((x) => x.nombre);
    expect(nombres).toEqual(["Arriendo apartamento", "Salario A", "Salario B", "Fondo de crédito", "Arriendo casa", "Fondo Alfa", "CDT nuevo"]);
    // Lo que no es nuevo y no está entre las cinco más grandes sigue por fuera.
    expect(nombres).not.toContain("Honorarios");
  });
  it("con cinco o menos, o sin nada nuevo, queda igual que antes", () => {
    expect(masPesanYLoNuevo(lista.slice(0, 4))).toEqual(lista.slice(0, 4));
    expect(masPesanYLoNuevo(lista.filter((x) => !x.nuevo)).map((x) => x.nombre)).toEqual(["Arriendo apartamento", "Salario A", "Salario B", "Fondo de crédito", "Arriendo casa"]);
    expect(masPesanYLoNuevo([])).toEqual([]);
  });
});
