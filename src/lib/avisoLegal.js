/**
 * Aviso único de no asesoría (13-dic-2026, Santiago: «necesito ser muy claro en esta
 * plataforma con que nada de lo que se visualiza es una asesoría o recomendación… toda
 * decisión de inversión, tributaria o financiera debe ser consultada con un asesor experto»).
 * Un solo texto para el pie de cada pantalla, los PDF y las fichas. Cambiarlo solo aquí.
 */
export const AVISO_NO_ASESORIA = {
  es: "FINPATHIA es una herramienta para visualizar escenarios con tus propios datos. Nada de lo que ves es asesoría ni recomendación de inversión, tributaria, financiera o legal. Toda decisión debe consultarse con un asesor experto.",
  en: "FINPATHIA is a tool to visualize scenarios with your own data. Nothing you see is investment, tax, financial or legal advice or a recommendation. Every decision should be reviewed with a qualified advisor.",
};
export const avisoNoAsesoria = (en = false) => (en ? AVISO_NO_ASESORIA.en : AVISO_NO_ASESORIA.es);
