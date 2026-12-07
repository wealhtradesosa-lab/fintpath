// 6-dic-2026 (Luis: «cuando uno anota un gasto, un ingreso o una deuda, la app tiene que preguntar si es de alguno de sus activos»).
// Lógica pura detrás de la pregunta «¿Es de alguno de tus activos?» de Gastos, Ingresos y Deudas.
//
// Reglas del producto:
//   · SUGIERE, nunca conecta sola: lo que devuelve sugerirActivo() solo se usa para resaltar un botón; el vínculo se guarda cuando la persona lo confirma.
//   · Un gasto o ingreso de todos los días (mercado, sueldo, colegio) no sugiere nada.
//   · «No, es independiente» queda guardado (sinActivo) para no volver a preguntar.
//   · Quien no responde deja el ítem como estaba: sin activo y sin marca.
// Reusa las palabras de conexiones.js y la búsqueda por nombre de Mi futuro (futuro10.js, sin cambiarla).
import { sugerirActivoDeDeuda } from "./futuro10.js";
import { claseDeActivo } from "./taxonomiaActivos.js";
import { ING_DE_ACTIVO, GAS_DE_ACTIVO, DEU_DE_ACTIVO } from "./conexiones.js";
import { tx } from "./region.js";
export { nombreActivoVinculado } from "./vinculoActivo.js";

const sinTilde = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// Gastos de un inmueble: lo de conexiones.js más mantenimiento, copropiedad y seguros que nombran el inmueble.
const GAS_INMUEBLE = new RegExp(`${GAS_DE_ACTIVO.source}|admon|copropiedad|mantenimiento|reparacion|seguro.*(apto|apartamento|casa|inmueble|hogar|local|finca|bodega|lote)|incendio|terremoto`);
const VEHICULO = /carro|vehiculo|auto\b|moto\b|camioneta|soat|tecnomecanica|rodamiento|leasing|auto loan|\bcar\b/;
// Categorías de Egresos que son de un inmueble aunque el nombre no lo diga (Vivienda, Servicios o Seguros no: también son del hogar o de la vida).
const CATS_DE_INMUEBLE = new Set(["Inmueble arrendado", "Predial"]);
// Ingresos que dependen de la persona, no de un activo.
const ING_LABORAL = /^(salario|cesantias|prima|honorarios|comisiones|nomina|pension|freelance|consulting|self-employed|commissions)/;

/** El activo tiene identificador propio (solo con id se puede guardar un vínculo que no se rompa). */
export const activoConId = (a) => !!a && a.id != null && String(a.id) !== "";
const nombreDe = (a) => (a && (a.n || a.nombre || a.name)) || "";

/**
 * ¿De qué activo parece ser?
 * @param {{tipo:"gasto"|"ingreso"|"deuda", nombre?:string, categoria?:string, tp?:string}} item
 * @param {Array} activos user.inv
 * @returns {{ activoId: string|null, parece: boolean, motivo: "nombre"|"unico"|null }}
 *   parece: el ítem suena a algo de un activo (predial, arriendo, hipoteca…) aunque no se sepa de cuál.
 */
export function sugerirActivo(item = {}, activos = []) {
  const lista = (activos || []).filter((a) => activoConId(a) && a.sim !== false);
  const nombre = String(item.nombre || ""), cat = String(item.categoria || "");
  const texto = sinTilde(`${nombre} ${cat} ${item.tp || ""}`);
  let parece = false;
  if (item.tipo === "deuda") parece = DEU_DE_ACTIVO.test(texto);
  else if (item.tipo === "ingreso") parece = !ING_LABORAL.test(sinTilde(cat)) && ING_DE_ACTIVO.test(texto);
  else parece = GAS_INMUEBLE.test(texto) || VEHICULO.test(texto) || CATS_DE_INMUEBLE.has(cat);
  const sinPista = !nombre.trim() && !cat;
  if (!lista.length || sinPista) return { activoId: null, parece, motivo: null };

  // 1) Un solo activo cuyas palabras propias aparecen en el nombre («Predial apto Chicó»). Lo de todos los días no entra: un gasto
  //    tiene que sonar a inmueble o carro; un ingreso, no ser del trabajo de la persona; una deuda siempre puede llevar el nombre del activo.
  const puedePorNombre = item.tipo === "deuda" || (item.tipo === "ingreso" ? !ING_LABORAL.test(sinTilde(cat)) : parece);
  if (puedePorNombre) {
    const id = sugerirActivoDeDeuda(nombre, lista.map((a) => ({ id: a.id, nombre: nombreDe(a) })));
    if (id && lista.some((a) => a.id === id)) return { activoId: id, parece: true, motivo: "nombre" };
  }
  // 2) Si suena a algo de un inmueble (o de un carro) y solo tienes uno de ese tipo, ese. Dividendos e intereses no: no dicen de qué activo son.
  if (parece) {
    const clase = VEHICULO.test(texto) ? "vehiculo" : (item.tipo === "ingreso" && /dividend|interes|rendimient|interest|utilidad/.test(texto)) ? null : "inmueble";
    if (clase) {
      const delTipo = lista.filter((a) => claseDeActivo(a.tp || a.tipo).clase === clase);
      if (delTipo.length === 1) return { activoId: delTipo[0].id, parece: true, motivo: "unico" };
    }
  }
  return { activoId: null, parece, motivo: null };
}

/**
 * Opciones del selector de activos. Solo los que tienen id se pueden elegir: antes, uno sin id se guardaba con su posición en la lista
 * (String(idx)), que cambia si se borra o se agrega otro activo y el vínculo apuntaba a otro. Los que no tienen id salen avisando por qué
 * no se pueden conectar. Un vínculo ya guardado (aunque sea de esos viejos) se conserva tal cual, sin reescribirlo.
 */
export function opcionesActivo(activos = [], valorActual = "") {
  const out = [];
  (activos || []).forEach((a) => {
    if (!a || (!a.id && !nombreDe(a))) return;
    const nom = nombreDe(a) || tx("Activo sin nombre", "Unnamed asset"), tp = a.tp ? ` — ${a.tp}` : "";
    if (activoConId(a)) out.push({ value: String(a.id), label: `${nom}${tp}`, disabled: false });
    else out.push({ value: "", label: `${nom}${tp} ${tx("(ábrelo en Patrimonio y guárdalo para poder conectarlo)", "(open it in Net worth and save it so it can be connected)")}`, disabled: true });
  });
  const actual = valorActual == null ? "" : String(valorActual);
  if (actual && !out.some((o) => o.value === actual)) out.push({ value: actual, label: tx("Conexión anterior (el activo ya no está o no tiene identificador)", "Previous connection (the asset is gone or has no identifier)"), disabled: false });
  return out;
}

/** Respuestas de la pregunta → los campos que cambian en el formulario. Nada se guarda hasta que la persona guarda el formulario. */
export const respuestaActivo = {
  conectar: (id) => ({ activoId: String(id), sinActivo: false }),
  independiente: () => ({ activoId: "", sinActivo: true }),
  deshacer: () => ({ activoId: "", sinActivo: false }),
};

/** Los dos campos tal como se guardan: el vínculo manda; sin vínculo, solo queda la marca si se dijo «es independiente». */
export function camposDeVinculo({ activoId, sinActivo } = {}) {
  const id = activoId ? String(activoId) : "";
  return { activoId: id || undefined, sinActivo: !id && sinActivo === true ? true : undefined };
}

/**
 * Categoría de Egresos que suena al concepto escrito, solo para sugerirla (un clic). Antes, la lista mostraba «Aporte tributario» como si
 * estuviera elegida (era la primera opción, sin nada elegido de verdad), y quien escribía «Predial» y no tocaba la categoría la veía así.
 */
export function categoriaSugeridaGasto(concepto = "") {
  const t = sinTilde(concepto);
  if (!t.trim()) return null;
  if (/predial/.test(t)) return "Impuesto";
  if (/administracion|admon|copropiedad|property management|hoa\b/.test(t)) return "Vivienda";
  if (/mantenimiento|reparacion/.test(t)) return "Mantenimiento";
  if (/seguro/.test(t)) return "Seguros";
  if (/hipoteca/.test(t)) return null;
  return null;
}
