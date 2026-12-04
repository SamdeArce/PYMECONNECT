import { Link } from "react-router-dom";
import Icono from "../../components/Icono.jsx";

// Centro de ayuda del comerciante: guía de primeros pasos y preguntas frecuentes.
const PASOS = [
  ["negocio", "Completa tu negocio", "Nombre, categoría, teléfono, horario y una buena foto de tu fachada.", "/panel/negocio"],
  ["capas", "Agrega tus productos", "Sube lo que vendes con precio y foto: aparecerán en la ficha de tu negocio.", "/panel/productos"],
  ["pin", "Marca tu ubicación", "Pon el punto exacto en el mapa para que el botón “Cómo llegar” funcione.", "/panel/ubicacion"],
  ["check", "Verifica tu negocio", "Envía tus documentos y obtén la insignia de negocio verificado.", "/panel/verificacion"],
];

const PREGUNTAS = [
  ["¿Por qué mi negocio no aparece en el directorio?",
    "Tu negocio aparece cuando tiene nombre, categoría y está activo. Entra a “Mi negocio”, pulsa “Revisar cambios” y luego “Subir”. Al terminar verás el aviso “Tu negocio ya se ve en el directorio”. Si el equipo de PYMECONNECT suspendió tu negocio (por ejemplo, después de revisar un reporte), no se mostrará hasta que lo reactive."],
  ["¿Cómo guardo los cambios de “Mi negocio”?",
    "Los cambios se guardan en dos pasos para evitar errores: primero “Revisar cambios” (te muestra un resumen) y después “Subir”. Si modificas algo después de revisar, tendrás que revisar de nuevo."],
  ["¿Qué fotos puedo subir?",
    "Imágenes JPG o PNG de máximo 5 MB. Usa fotos claras y con buena luz: la fachada en “Mi negocio” y una foto por producto en “Productos y servicios”. La foto del producto es opcional."],
  ["¿Para qué sirve la verificación?",
    "Confirma que tu negocio es real y que tú eres el responsable. Los negocios verificados muestran la insignia “✔ Verificado”, lo que da más confianza a los clientes. Tus documentos se guardan en un espacio privado: solo el equipo de PYMECONNECT puede verlos."],
  ["¿Cuánto tarda la verificación?",
    "El equipo revisa las solicitudes en orden de llegada. Puedes ver el estado en la sección “Verificación”. Si te piden información adicional, aparecerá ahí mismo."],
  ["¿Qué son los reportes?",
    "Los visitantes pueden reportar información incorrecta (por ejemplo, un teléfono que ya no existe). En tu inicio verás cuántos reportes tienes pendientes. Mantén tus datos al día para evitarlos."],
  ["¿Cómo cambio mi contraseña o mis datos personales?",
    "En “Perfil” puedes actualizar tu nombre, apellidos y teléfono de contacto, y cambiar tu contraseña. Tu correo es tu usuario para iniciar sesión y no se puede cambiar desde aquí."],
  ["¿Mis datos personales se muestran al público?",
    "No. En el directorio solo se ven los datos de tu negocio (nombre, dirección, teléfono, horario, productos). Tu nombre, apellidos y correo personal no se publican."],
];

export default function Ayuda() {
  return (
    <>
      <div className="pn-cabecera">
        <div>
          <p className="pn-fecha">AYUDA</p>
          <h1>¿En qué te ayudamos?</h1>
          <p className="muted">Guía rápida y respuestas a las dudas más comunes.</p>
        </div>
      </div>

      <section className="pn-card" aria-labelledby="t-pasos">
        <h2 id="t-pasos">Primeros pasos</h2>
        <ol className="ay-pasos">
          {PASOS.map(([ico, titulo, texto, to], i) => (
            <li key={to}>
              <Link to={to} className="ay-paso">
                <span className="ay-num" aria-hidden="true">{i + 1}</span>
                <span className="ay-ico" aria-hidden="true"><Icono n={ico} /></span>
                <strong>{titulo}</strong>
                <span className="muted">{texto}</span>
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="pn-card" aria-labelledby="t-faq">
        <h2 id="t-faq">Preguntas frecuentes</h2>
        <div className="ay-faq">
          {PREGUNTAS.map(([p, r]) => (
            <details key={p}>
              <summary>{p}</summary>
              <p>{r}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="pn-card ay-consejos" aria-labelledby="t-tips">
        <h2 id="t-tips">Consejos para atraer más clientes</h2>
        <ul>
          <li>Una foto de fachada ayuda a que te reconozcan al llegar.</li>
          <li>Mantén tu horario al día, sobre todo en días festivos.</li>
          <li>Agrega WhatsApp: es el medio que más usan tus clientes para preguntar.</li>
          <li>Escribe una descripción corta que diga qué te hace especial.</li>
        </ul>
      </section>
    </>
  );
}
