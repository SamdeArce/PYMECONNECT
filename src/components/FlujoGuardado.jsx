// Indicador del flujo de guardado: capturado → listo para subir → subiendo → guardado en la base de datos.
// etapa: "editando" | "revision" | "subiendo" | "guardado" | "error"
const PASOS = [
  ["editando", "Datos capturados"],
  ["revision", "Listos para subir"],
  ["subiendo", "Subiendo"],
  ["guardado", "Guardados en la base de datos"],
];

export default function FlujoGuardado({ etapa, className = "" }) {
  const actual = etapa === "error" ? 2 : PASOS.findIndex(([k]) => k === etapa);
  return (
    <ol className={`fg-pasos ${className}`} aria-label="Estado del guardado">
      {PASOS.map(([k, txt], i) => {
        const est = etapa === "error" && i === 2 ? "fallo" : i < actual || etapa === "guardado" ? "hecho" : i === actual ? "actual" : "";
        return (
          <li key={k} className={est} aria-current={i === actual ? "step" : undefined}>
            <span aria-hidden="true">{est === "hecho" ? "✓" : est === "fallo" ? "!" : i + 1}</span>
            {txt}
          </li>
        );
      })}
    </ol>
  );
}

// Lista de "campo: valor" para la pantalla de revisión
export function Resumen({ filas }) {
  return (
    <dl className="fg-resumen">
      {filas.filter(([, v]) => v !== undefined).map(([k, v]) => (
        <div key={k}><dt>{k}</dt><dd>{v || <span className="muted">—</span>}</dd></div>
      ))}
    </dl>
  );
}
