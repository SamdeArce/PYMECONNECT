import { useEffect, useRef } from "react";
import Icono from "./Icono.jsx";
import { PREDETERMINADAS, TAMANOS, esPredeterminado } from "../lib/accesibilidad.js";
import "./accesibilidad.css";

// Panel lateral de accesibilidad: tamaño de letra, tema (claro / oscuro / alto contraste),
// reducir animaciones y subrayar enlaces. Se cierra con la X, con Esc o tocando fuera.
const TEMAS = [
  { id: "claro", nombre: "Claro", colores: ["#fffef8", "#a1b168", "#553a22"] },
  { id: "oscuro", nombre: "Oscuro", colores: ["#211b16", "#33361f", "#e2dfb4"] },
  { id: "contraste", nombre: "Alto contraste", colores: ["#ffffff", "#000000", "#ffe14d"] },
];

export default function Accesibilidad({ abierto, cerrar, prefs, setPrefs }) {
  const panel = useRef(null);
  const btnCerrar = useRef(null);
  const alCerrar = useRef(cerrar);
  alCerrar.current = cerrar; // así el efecto no se reinicia (ni mueve el foco) cada vez que cambia un ajuste
  const set = (k, v) => setPrefs({ ...prefs, [k]: v });

  // Foco al abrir, Esc para cerrar y el Tab se queda dentro del panel mientras está abierto
  useEffect(() => {
    if (!abierto) return;
    const antes = document.activeElement;
    btnCerrar.current?.focus();
    const tecla = (e) => {
      if (e.key === "Escape") { e.preventDefault(); alCerrar.current(); return; }
      if (e.key !== "Tab" || !panel.current) return;
      const f = panel.current.querySelectorAll("button, input, [tabindex]:not([tabindex='-1'])");
      const primero = f[0], ultimo = f[f.length - 1];
      if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
    };
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("keydown", tecla); antes?.focus?.(); };
  }, [abierto]);

  if (!abierto) return null;

  return (
    <>
      <div className="ac-velo" onClick={cerrar} aria-hidden="true" />
      <div className="ac-panel" role="dialog" aria-modal="true" aria-labelledby="ac-titulo" ref={panel}>
        <div className="ac-cab">
          <span className="ac-cab-ico" aria-hidden="true"><Icono n="accesibilidad" size={24} /></span>
          <div>
            <h2 id="ac-titulo">Accesibilidad</h2>
            <p>Ajusta la página para leerla con más comodidad.</p>
          </div>
          <button type="button" className="ac-cerrar" onClick={cerrar} ref={btnCerrar} aria-label="Cerrar ajustes de accesibilidad">
            <Icono n="cerrar" size={22} /></button>
        </div>

        <div className="ac-cuerpo">
          <fieldset className="ac-grupo">
            <legend><Icono n="texto" size={20} /> Tamaño de la letra</legend>
            <div className="ac-tamanos">
              {TAMANOS.map((t) => (
                <label key={t} className={`ac-opcion ${prefs.texto === t ? "activa" : ""}`}>
                  <input type="radio" name="ac-texto" checked={prefs.texto === t} onChange={() => set("texto", t)} />
                  <span className="ac-muestra" style={{ fontSize: `${t / 100}rem` }} aria-hidden="true">Aa</span>
                  <span>{t === 100 ? "Normal" : t === 115 ? "Grande" : "Muy grande"}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="ac-grupo">
            <legend><Icono n="sol" size={20} /> Colores</legend>
            <div className="ac-temas">
              {TEMAS.map((t) => (
                <label key={t.id} className={`ac-opcion ac-tema ${prefs.tema === t.id ? "activa" : ""}`}>
                  <input type="radio" name="ac-tema" checked={prefs.tema === t.id} onChange={() => set("tema", t.id)} />
                  <span className="ac-colores" aria-hidden="true">{t.colores.map((c) => <i key={c} style={{ background: c }} />)}</span>
                  <span>{t.nombre}</span>
                </label>
              ))}
            </div>
            <p className="ac-nota">“Alto contraste” usa negro, blanco y amarillo para leer mejor con baja visión.</p>
          </fieldset>

          <fieldset className="ac-grupo">
            <legend><Icono n="check" size={20} /> Lectura</legend>
            <label className="ac-switch">
              <span><strong>Reducir animaciones</strong><small>Quita movimientos y transiciones.</small></span>
              <input type="checkbox" role="switch" checked={prefs.animaciones} onChange={(e) => set("animaciones", e.target.checked)} />
              <i aria-hidden="true" />
            </label>
            <label className="ac-switch">
              <span><strong>Subrayar enlaces</strong><small>Para distinguirlos sin depender del color.</small></span>
              <input type="checkbox" role="switch" checked={prefs.subrayar} onChange={(e) => set("subrayar", e.target.checked)} />
              <i aria-hidden="true" />
            </label>
          </fieldset>
        </div>

        <div className="ac-pie">
          <button type="button" className="btn btn-borde" onClick={() => setPrefs({ ...PREDETERMINADAS })} disabled={esPredeterminado(prefs)}>
            Restablecer</button>
          <button type="button" className="btn btn-primario" onClick={cerrar}>Listo</button>
        </div>
        <p className="ac-guardado">Tus ajustes se guardan en este dispositivo.</p>
      </div>
    </>
  );
}
