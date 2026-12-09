// ═══════════════════════════════════════════════════════════════════════════
// TemplateSelector — Selector de plantillas de ingreso/gasto (18-jul-2026)
//
// Motivación (Santiago 18-jul-2026):
//   "El sistema es confuso" — feature creep al agregar frecuencia + mesPago +
//   modo (porPago/anual) + vigencia (desde/hasta) + toggle pagado.
//
// Solución: en vez de mostrar todo al principio, el user elige UN template
// visual y solo se le piden los campos esenciales. Reduce 5 decisiones
// técnicas a 1 elección visual.
//
// El motor sigue siendo poderoso: los templates auto-configuran los campos
// avanzados (frecuencia, desdeMes, hastaMes, mesPago) para que el user solo
// tenga que llenar monto + nombre + fechas relevantes.
//
// Uso:
//   <TemplateSelector
//     tipo="ingreso"  // o "gasto"
//     onSelect={(template) => { ... }}
//     tokens={T}
//   />
//
// El callback onSelect recibe un objeto con la config preseleccionada:
//   {
//     id: "mensual-todo-año",
//     label: "Mensual todo el año",
//     preset: { frecuencia: "mensual", desdeMes: 1, hastaMes: 12, ... },
//     camposVisibles: ["monto"]  // qué campos mostrar en el form
//   }
// ═══════════════════════════════════════════════════════════════════════════

// Templates disponibles — SUPER SIMPLES (Santiago 18-jul-2026 iter 2):
// "si simplemente uno pone el valor total o mensual y uno dice si el pago
// es cada mes o solo unos meses". 3 opciones nada más + avanzado oculto.
export const TEMPLATES = [
  // 9-dic-2026 (Santiago, aprobado: "Adelante"): primero «¿cuánto vale al año?» y luego «¿cómo lo pagas?»
  // (de una vez, igual cada mes, en cuotas o con abonos). Ver PagoGuiado.jsx. Solo gastos.
  {
    id: "por-ano",
    soloTipo: "gasto",
    emoji: "",
    titulo: () => "Sé cuánto vale en el año",
    descripcion: () => "Escribes el total del año y luego cómo lo pagas: de una vez, cada mes, en cuotas o con abonos",
    ejemplo: () => "Ej: Brookfort US$12.000 al año, una matrícula, un seguro",
    preset: {},
    camposVisibles: ["guiado"],
    modoIngresoDefault: "porPago",
    color: "#00c805",
  },
  {
    id: "mensual-todo-año",
    emoji: "",
    titulo: () => "Cada mes",
    // 14-nov-2026: "Cada mes" ahora pregunta de qué mes a qué mes (enero → diciembre
    // por defecto), así que "Solo algunos meses" deja de ser una opción aparte.
    descripcion: (tipo) => tipo === "ingreso" ? "Entra cada mes. Eliges de qué mes a qué mes" : "Lo pagas cada mes. Eliges de qué mes a qué mes",
    ejemplo: (tipo) => tipo === "ingreso" ? "Ej: sueldo, arriendo, dividendo mensual" : "Ej: arriendo, servicios, gimnasio, mercado",
    preset: { frecuencia: "mensual", desdeMes: 1, hastaMes: 12, mesPago: 1 },
    // El toggle "Mensual/Total del año" también aplica acá
    // 26-jul-2026 (Santiago: "por qué el ingreso de bodega no puedo poner
    // ingresos por unos meses como en otros ingresos").
    // Esta plantilla —"cada mes durante todo el año"— no ofrecía vigencia,
    // así que para acotar unos meses había que volver al selector y CAMBIAR DE
    // TIPO, con el riesgo de perder lo ya configurado (capital × rentabilidad,
    // clasificación DIAN). Ajustar un rango de meses no debería costar
    // reelegir la plantilla.
    // El default sigue siendo 1-12, así que quien no lo toque no ve diferencia.
    camposVisibles: ["monto", "vigencia"], // 14-nov-2026: sin «¿Mensual o Total del año?»: el valor es el de cada mes
    modoIngresoDefault: "porPago",
    color: "#00c805",
  },
  {
    id: "mensual-limitado",
    emoji: "",
    titulo: () => "Solo algunos meses",
    descripcion: (tipo) => tipo === "ingreso" ? "Lo recibes cada mes, pero solo de un mes a otro" : "Lo pagas cada mes, pero solo de un mes a otro",
    ejemplo: (tipo) => tipo === "ingreso" ? "Ej: Rapicredit jul–dic, contrato por proyecto" : "Ej: colegio por cuotas de febrero a noviembre, un curso",
    // Preset arranca ene-jun: la mayoría de rangos empiezan en enero
    // (salario parcial, contrato). Así el user típico solo toca "Hasta"
    // (18-jul-2026 noche, Santiago: elegir Desde primero lo sacaba).
    preset: { frecuencia: "mensual", desdeMes: 1, hastaMes: 6, mesPago: 1 },
    camposVisibles: ["monto", "vigencia"], // 14-nov-2026: sin «¿Mensual o Total del año?»: el valor es el de cada mes
    modoIngresoDefault: "porPago",
    color: "#3b82f6",
  },
  {
    id: "anual",
    emoji: "",
    // 14-nov-2026 (Santiago: "¿o anual es eso? No se entiende"): «Solo una vez al
    // año» se leía como un pago único. Es un pago que se repite cada año.
    titulo: () => "Una vez al año, todos los años",
    descripcion: () => "Se repite cada año en el mismo mes",
    ejemplo: (tipo) => tipo === "ingreso" ? "Ej: prima de diciembre, bono anual, cesantías" : "Ej: las vacaciones de cada año, colegio pagado de contado, seguro anual, predial",
    preset: { frecuencia: "anual", desdeMes: 1, hastaMes: 12, mesPago: 6 },
    camposVisibles: ["monto", "mesPago"],
    modoIngresoDefault: "porPago",
    color: "#3b82f6",
  },
  // 14-nov-2026 (Santiago: "fui a registrar unas vacaciones, no veo dónde pone
  // uno único pago"). Estaba en un botón aparte («+ Extraordinario»). Ahora es
  // una opción más; abre el formulario de pago único (lib/gastosExtra.js).
  {
    id: "unico",
    soloTipo: "gasto",
    emoji: "",
    titulo: () => "Un solo pago (no se repite)",
    descripcion: () => "Pasa una vez. Eliges el mes y si lo pagas de contado, con tarjeta o a cuotas",
    ejemplo: () => "Ej: el viaje de este diciembre, una compra grande, una reparación",
    preset: {},
    camposVisibles: [],
    color: "#f59e0b",
  },
  {
    id: "variable-mensual",
    emoji: "",
    titulo: () => "Cambia mes a mes",
    descripcion: (tipo) => tipo === "ingreso"
      ? "Diferente monto cada mes (ej: comisiones, honorarios variables)"
      : "Diferente monto cada mes (ej: gastos irregulares)",
    ejemplo: (tipo) => tipo === "ingreso"
      ? "Ej: $15M en ene-feb, $8M en mar-abr, $40M pico en may..."
      : "Ej: servicios que varían, gastos de temporada",
    // Preset: 12 meses en 0 — el user los llena en la tabla
    preset: {
      frecuencia: "variable",
      desdeMes: 1,
      hastaMes: 12,
      mesPago: 1,
      montosMensuales: new Array(12).fill(0),
    },
    // UX ampliación (18-jul-2026 noche): también soporta vigencia limitada.
    // Ej: contrato temporal variable jul-dic con montos diferentes cada mes.
    camposVisibles: ["tablaMensual", "vigencia"],
    modoIngresoDefault: "porPago",
    color: "#94a3b8",
  },
  {
    id: "avanzado",
    emoji: "",
    titulo: () => "Otras opciones",
    // 25-jul-2026: se quitaron trimestral y semestral de los selectores (nadie
    // las usaba y confundían). El texto las seguía prometiendo, así que el
    // enlace mandaba a un lugar donde ya no estaban.
    descripcion: () => "Vigencia por meses, pagos ya realizados y otros ajustes",
    ejemplo: () => "Ej: dividendos trimestrales, seguro semestral",
    preset: { frecuencia: "mensual", desdeMes: 1, hastaMes: 12, mesPago: 1 },
    camposVisibles: ["monto", "frecuencia", "vigencia", "mesPago", "modoIngreso"],
    modoIngresoDefault: "porPago",
    color: "var(--fp-txt3)",
  },
];

// Detecta cuál template corresponde a un item existente al editarlo.
// Devuelve el template que mejor calza con la frecuencia/vigencia del item.
// Fallback: template "avanzado" que muestra todos los campos.
export function detectarTemplate(item) {
  if (item && item.guiado) return TEMPLATES.find(t => t.id === "por-ano");
  const freq = item?.frecuencia || "mensual";
  if (freq === "variable") {
    return TEMPLATES.find(t => t.id === "variable-mensual") || TEMPLATES[TEMPLATES.length - 1];
  }
  if (freq === "mensual") {
    const desde = Number(item?.desdeMes) || 1;
    const hasta = Number(item?.hastaMes) || 12;
    if (desde === 1 && hasta === 12) {
      return TEMPLATES.find(t => t.id === "mensual-todo-año") || TEMPLATES[0];
    }
    return TEMPLATES.find(t => t.id === "mensual-limitado") || TEMPLATES[0];
  }
  if (freq === "anual" || freq === "unico") {
    return TEMPLATES.find(t => t.id === "anual") || TEMPLATES[0];
  }
  // Cualquier otro caso → avanzado
  return TEMPLATES.find(t => t.id === "avanzado") || TEMPLATES[TEMPLATES.length - 1];
}

export default function TemplateSelector({ tipo = "ingreso", onSelect, tokens: T, onCancel }) {
  const ORDEN = ["por-ano", "mensual-todo-año", "anual", "variable-mensual", "unico"];
  const templatesPrincipales = TEMPLATES.filter(t => t.id !== "avanzado" && t.id !== "mensual-limitado" && (!t.soloTipo || t.soloTipo === tipo)).sort((a, b) => ORDEN.indexOf(a.id) - ORDEN.indexOf(b.id));
  const templateAvanzado = TEMPLATES.find(t => t.id === "avanzado");

  return (
    <div>
      <div style={{ marginBottom: 16 }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: T.txt, letterSpacing: "-0.02em", marginBottom: 4 }}>
          ¿Cuándo se {tipo === "ingreso" ? "recibe" : "paga"}?
        </div>
        <div style={{ fontSize: 13, color: T.txt3, lineHeight: 1.5 }}>
          Elige una opción. Solo llenas lo esencial.
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}>
        {/* 14-nov-2026 (Santiago: "un gasto que es una vez al año, unas vacaciones… ¿cuál se elige? Es
            confuso"). Dos grupos con la pregunta que decide: ¿se repite el próximo año? */}
        {[["repite", tipo === "ingreso" ? "Se repite (lo recibes también el próximo año)" : "Se repite (lo pagas también el próximo año)"], ["unaVez", "Pasa una sola vez"]].map(([grupo, rotulo]) => {
          const lista = templatesPrincipales.filter((t) => (t.id === "unico" ? "unaVez" : "repite") === grupo);
          if (!lista.length) return null;
          return (<div key={grupo} style={{ display: "grid", gap: 8 }}>
            {templatesPrincipales.some((t) => t.id === "unico") && <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.6, color: T.txt3, textTransform: "uppercase", marginTop: grupo === "unaVez" ? 10 : 0 }}>{rotulo}</div>}
        {lista.map(tpl => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => onSelect(tpl)}
            style={{
              background: T.card,
              border: `1px solid ${T.border}`,
              borderRadius: 12,
              padding: "14px 16px",
              cursor: "pointer",
              textAlign: "left",
              display: "flex",
              alignItems: "center",
              gap: 14,
              transition: "all 0.15s ease",
              color: T.txt,
              fontFamily: "inherit",
              width: "100%",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = tpl.color;
              e.currentTarget.style.background = tpl.color + "08";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = T.border;
              e.currentTarget.style.background = T.card;
            }}
          >
            {tpl.emoji ? <div style={{ fontSize: 28, flexShrink: 0, width: 40, textAlign: "center" }}>{tpl.emoji}</div> : null}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: T.txt, marginBottom: 2 }}>
                {tpl.titulo(tipo)}
              </div>
              <div style={{ fontSize: 12, color: T.txt2, marginBottom: 3 }}>
                {tpl.descripcion(tipo)}
              </div>
              <div style={{ fontSize: 12, color: T.txt3, fontStyle: "italic" }}>
                {tpl.ejemplo(tipo)}
              </div>
            </div>
            <div style={{ fontSize: 16, color: T.txt3, flexShrink: 0 }}>→</div>
          </button>
        ))}
          </div>);
        })}
      </div>

      {/* Link chiquito para casos avanzados */}
      {templateAvanzado && (
        <div style={{ marginTop: 14, textAlign: "center" }}>
          <button
            type="button"
            onClick={() => onSelect(templateAvanzado)}
            style={{ background: "transparent", border: "none", color: T.txt3, fontSize: 12, cursor: "pointer", padding: "6px 12px", textDecoration: "underline" }}
          >
            ¿Otro caso? Ver opciones avanzadas
          </button>
        </div>
      )}

      {onCancel && (
        <div style={{ marginTop: 8, textAlign: "center" }}>
          <button
            type="button"
            onClick={onCancel}
            style={{ background: "transparent", border: "none", color: T.txt3, fontSize: 12, cursor: "pointer", padding: "8px 16px" }}
          >
            Cancelar
          </button>
        </div>
      )}
    </div>
  );
}
