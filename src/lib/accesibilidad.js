// Preferencias de accesibilidad del sitio: se guardan en el navegador y se aplican en <html>.
//   tema:        "claro" | "oscuro" | "contraste"   → html[data-theme="light" | "dark" | "contrast"]
//   texto:       100 | 115 | 130                    → html[data-texto]  (tamaño base de la letra)
//   animaciones: true = reducir animaciones        → html.sin-animaciones
//   subrayar:    true = subrayar enlaces            → html.subrayar-enlaces
const CLAVE = "accesibilidad";
export const PREDETERMINADAS = { tema: "claro", texto: 100, animaciones: false, subrayar: false };
export const TAMANOS = [100, 115, 130];
export const TEMAS = ["claro", "oscuro", "contraste"];

export function leerPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(CLAVE) || "null");
    if (p && typeof p === "object") {
      return {
        tema: TEMAS.includes(p.tema) ? p.tema : PREDETERMINADAS.tema,
        texto: TAMANOS.includes(p.texto) ? p.texto : PREDETERMINADAS.texto,
        animaciones: p.animaciones === true,
        subrayar: p.subrayar === true,
      };
    }
    // Compatibilidad con los botones anteriores ("tema" y "texto" por separado)
    return {
      ...PREDETERMINADAS,
      tema: localStorage.getItem("tema") === "oscuro" ? "oscuro" : "claro",
      texto: localStorage.getItem("texto") === "grande" ? 115 : 100,
    };
  } catch {
    return { ...PREDETERMINADAS };
  }
}

export function aplicarPrefs(p) {
  const html = document.documentElement;
  html.dataset.theme = p.tema === "oscuro" ? "dark" : p.tema === "contraste" ? "contrast" : "light";
  html.dataset.texto = String(p.texto);
  html.classList.toggle("sin-animaciones", p.animaciones);
  html.classList.toggle("subrayar-enlaces", p.subrayar);
  html.classList.remove("texto-grande"); // clase del sistema anterior
  try {
    localStorage.setItem(CLAVE, JSON.stringify(p));
    localStorage.removeItem("tema"); localStorage.removeItem("texto");
  } catch { /* sin almacenamiento: se aplica solo mientras la página esté abierta */ }
}

export const esPredeterminado = (p) =>
  p.tema === PREDETERMINADAS.tema && p.texto === PREDETERMINADAS.texto && !p.animaciones && !p.subrayar;
