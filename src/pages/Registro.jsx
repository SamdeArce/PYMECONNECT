import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase, configurado, recordarSesion } from "../supabase.js";
import Sello from "../components/Sello.jsx";
import FlujoGuardado, { Resumen } from "../components/FlujoGuardado.jsx";
import { limpiar, telefonoOk, soloDigitos } from "../lib/archivos.js";
import "./login.css";

const EMAIL_OK = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
const CODIGO_OK = /^[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/;
const VACIO = { nombre: "", negocio: "", correo: "", telefono: "", categoria: "", direccion: "", codigo: "", clave: "", clave2: "", acepto: false };

// Flujo: el usuario captura sus datos → los revisa ("listos para subir") → se envían → Supabase los guarda
// automáticamente (trigger pc_registrar_usuario: crea perfil y, si es comerciante, su negocio en el directorio).
// El rol lo decide la base de datos: administrador SOLO con un código de invitación válido.
export default function Registro() {
  const nav = useNavigate();
  const [tipo, setTipo] = useState("comerciante");            // "comerciante" | "admin"
  const [cats, setCats] = useState([]);
  const [f, setF] = useState(VACIO);
  const [ver, setVer] = useState(false);
  const [errores, setErrores] = useState({});
  const [msg, setMsg] = useState("");
  const [etapa, setEtapa] = useState("editando");             // editando | revision | subiendo | guardado | error
  const [confirmarCorreo, setConfirmarCorreo] = useState(false);
  const trampa = useRef(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const esAdmin = tipo === "admin";

  useEffect(() => {
    if (!supabase) return;
    supabase.from("categorias").select("id,nombre").order("id").then(({ data }) => setCats(data || []));
  }, []);

  function validar() {
    const e = {};
    const nombre = limpiar(f.nombre), negocio = limpiar(f.negocio), dir = limpiar(f.direccion);
    if (nombre.length < 3 || nombre.length > 80) e.nombre = "Escribe tu nombre completo (3 a 80 caracteres).";
    if (!EMAIL_OK.test(f.correo.trim()) || f.correo.length > 254) e.correo = "Escribe un correo electrónico válido.";
    if (!telefonoOk(f.telefono)) e.telefono = "Escribe un teléfono de 10 dígitos.";
    if (esAdmin) {
      if (!CODIGO_OK.test(f.codigo.trim().toUpperCase())) e.codigo = "Escribe el código de invitación (formato XXXX-XXXX-XXXX).";
    } else {
      if (negocio.length < 2 || negocio.length > 80) e.negocio = "Escribe el nombre de tu negocio (2 a 80 caracteres).";
      if (!f.categoria) e.categoria = "Selecciona una categoría.";
      if (dir.length < 5 || dir.length > 160) e.direccion = "Escribe calle, número y colonia.";
    }
    if (f.clave.length < 8 || f.clave.length > 128 || !/[A-Za-z]/.test(f.clave) || !/\d/.test(f.clave)) e.clave = "Mínimo 8 caracteres, con letras y números.";
    if (f.clave2 !== f.clave) e.clave2 = "Las contraseñas no coinciden.";
    if (!f.acepto) e.acepto = "Debes aceptar el aviso de privacidad y los términos.";
    return e;
  }

  // Paso 1 → 2: validar y mostrar los datos listos para subir
  function revisar(ev) {
    ev.preventDefault();
    if (trampa.current?.value) return;                         // honeypot anti-bots
    const e = validar(); setErrores(e); setMsg("");
    if (Object.keys(e).length) return;
    setEtapa("revision");
  }

  // Paso 2 → 3 → 4: enviar a Supabase
  async function subir() {
    if (etapa === "subiendo") return;
    if (!supabase) return setMsg("Falta conectar Supabase (.env).");
    setEtapa("subiendo"); setMsg("");
    recordarSesion(false);
    const partes = limpiar(f.nombre).split(/\s+/);
    const datos = { nombre: partes.shift() || "", apellidos: partes.join(" "), telefono: soloDigitos(f.telefono) };
    if (esAdmin) datos.codigo_admin = f.codigo.trim().toUpperCase();
    else Object.assign(datos, { negocio: limpiar(f.negocio), direccion: limpiar(f.direccion), categoria_id: String(f.categoria) });

    let data, error;
    try {
      ({ data, error } = await supabase.auth.signUp({
        email: f.correo.trim().toLowerCase(),
        password: f.clave,
        options: { emailRedirectTo: `${window.location.origin}${window.location.pathname}#/login`, data: datos },
      }));
    } catch (err) {
      console.error("[registro] No se pudo contactar Supabase", err);
      setEtapa("error");
      return setMsg("No pudimos conectar con el servicio de registro. Intenta de nuevo en unos minutos.");
    }
    if (error) {
      const c = error.code || "";
      setEtapa("error");
      setMsg(c === "weak_password" ? "Esa contraseña es muy fácil de adivinar. Elige otra."
        : c.includes("rate_limit") || error.status === 429 ? "Demasiados intentos. Espera unos minutos."
        : c === "signup_disabled" ? "El registro está desactivado por ahora."
        : esAdmin ? "No pudimos crear la cuenta. Verifica que el código de invitación sea correcto, no esté usado ni caducado."
        : "No pudimos crear tu cuenta. Revisa los datos e intenta de nuevo.");
      if (c !== "weak_password") console.error("[registro]", error);
      return;
    }
    setF((p) => ({ ...p, clave: "", clave2: "" }));            // no dejar la contraseña en memoria
    setEtapa("guardado");
    // Con confirmación de correo activa no hay sesión todavía. La respuesta es igual si el correo ya existía
    // (Supabase lo oculta), así no se revela qué correos están registrados.
    if (data.session) setTimeout(() => nav(esAdmin ? "/admin" : "/panel", { replace: true }), 1200);
    else setConfirmarCorreo(true);
  }

  const Err = ({ k }) => (errores[k] ? <small className="lg-err" role="alert">{errores[k]}</small> : null);
  const inv = (k) => (errores[k] ? true : undefined);
  const nombreCat = cats.find((c) => String(c.id) === String(f.categoria))?.nombre;

  return (
    <div className="lg-pagina">
      <aside className="lg-lado">
        <span className="lg-insignia"><span aria-hidden="true">🏪</span> {esAdmin ? "Acceso para administrador" : "Acceso para comerciante"}</span>
        <h1 className="lg-titulo">Haz crecer tu negocio dentro de tu comunidad.</h1>
        <p className="lg-texto">Actualiza tu perfil, publica productos y responde a tus clientes desde un solo lugar.</p>
        <ul className="lg-puntos">
          {["Perfil comercial completo", "Catálogo de productos y servicios", "Proceso de verificación"].map((p) => <li key={p}><span aria-hidden="true">✓</span> {p}</li>)}
        </ul>
        <Link to="/" className="lg-regresar"><span aria-hidden="true">←</span> Regresar</Link>
      </aside>

      <main className="lg-form-zona">
        <div className="lg-caja ancha">
          <Sello />
          <hr className="lg-linea" />
          <Link to="/" className="lg-volver">← Volver al directorio</Link>

          {etapa === "guardado" ? (
            <section className="lg-exito" role="status">
              <FlujoGuardado etapa="guardado" />
              <span aria-hidden="true">✓</span>
              <h1>{confirmarCorreo ? "Revisa tu correo" : "¡Cuenta creada!"}</h1>
              <p>{confirmarCorreo
                ? "Tus datos ya están guardados. Te enviamos un enlace para confirmar tu cuenta; después podrás iniciar sesión."
                : esAdmin ? "Tus datos se guardaron. Entrando al panel de administración…"
                : "Tus datos y tu negocio se guardaron y ya aparecen en el directorio. Entrando a tu panel…"}</p>
              <Link to="/login" className="lg-enviar lg-enlace-btn">Ir a iniciar sesión</Link>
            </section>
          ) : (
            <>
              <p className="lg-eyebrow">CREAR CUENTA · {esAdmin ? "ADMINISTRADOR" : "COMERCIANTE"}</p>
              <h1 className="lg-h2">{esAdmin ? "Registro de administrador" : "Registro de comerciante"}</h1>
              <FlujoGuardado etapa={etapa} />
              {!configurado && <div className="aviso" role="alert">Falta conectar Supabase (.env).</div>}

              {etapa === "editando" && (
                <>
                  <div className="lg-tipo" role="radiogroup" aria-label="Tipo de cuenta">
                    {[["comerciante", "Soy comerciante"], ["admin", "Soy administrador"]].map(([v, t]) => (
                      <button key={v} type="button" role="radio" aria-checked={tipo === v} className={tipo === v ? "activo" : ""}
                        onClick={() => { setTipo(v); setErrores({}); }}>{t}</button>
                    ))}
                  </div>
                  <p className="lg-sub">{esAdmin
                    ? "Necesitas un código de invitación que te comparta un administrador de la plataforma."
                    : "Completa todos los campos obligatorios marcados con un asterisco."}</p>

                  <form onSubmit={revisar} noValidate>
                    <div className="lg-grid">
                      <label className="lg-campo"><span>Nombre completo *</span>
                        <input className="campo" autoComplete="name" placeholder="Nombre y apellidos" value={f.nombre} onChange={set("nombre")} maxLength={80} aria-invalid={inv("nombre")} /><Err k="nombre" /></label>
                      {esAdmin ? (
                        <label className="lg-campo"><span>Código de invitación *</span>
                          <input className="campo" autoComplete="off" spellCheck={false} placeholder="XXXX-XXXX-XXXX" value={f.codigo} onChange={set("codigo")} maxLength={14} aria-invalid={inv("codigo")} /><Err k="codigo" /></label>
                      ) : (
                        <label className="lg-campo"><span>Nombre del negocio *</span>
                          <input className="campo" placeholder="Ej. Panadería La Espiga" value={f.negocio} onChange={set("negocio")} maxLength={80} aria-invalid={inv("negocio")} /><Err k="negocio" /></label>
                      )}
                      <label className="lg-campo"><span>Correo electrónico *</span>
                        <input className="campo" type="email" autoComplete="email" inputMode="email" placeholder="tu@correo.com" value={f.correo} onChange={set("correo")} maxLength={254} aria-invalid={inv("correo")} /><Err k="correo" /></label>
                      <label className="lg-campo"><span>Teléfono *</span>
                        <input className="campo" type="tel" autoComplete="tel-national" inputMode="tel" placeholder="55 1234 5678" value={f.telefono} onChange={set("telefono")} maxLength={16} aria-invalid={inv("telefono")} /><Err k="telefono" /></label>
                      {!esAdmin && (
                        <>
                          <label className="lg-campo"><span>Categoría del negocio *</span>
                            <select className="campo" value={f.categoria} onChange={set("categoria")} aria-invalid={inv("categoria")}>
                              <option value="" disabled>Selecciona una categoría</option>
                              {cats.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                            </select><Err k="categoria" /></label>
                          <label className="lg-campo"><span>Dirección del negocio *</span>
                            <input className="campo" autoComplete="street-address" placeholder="Calle, número y colonia" value={f.direccion} onChange={set("direccion")} maxLength={160} aria-invalid={inv("direccion")} /><Err k="direccion" /></label>
                        </>
                      )}
                      <label className="lg-campo"><span>Contraseña *</span>
                        <span className="lg-clave">
                          <input className="campo" type={ver ? "text" : "password"} autoComplete="new-password" placeholder="Mínimo 8 caracteres" value={f.clave} onChange={set("clave")} maxLength={128} aria-invalid={inv("clave")} />
                          <button type="button" className="lg-mostrar" aria-pressed={ver} onClick={() => setVer(!ver)}>{ver ? "Ocultar" : "Mostrar"}</button>
                        </span><Err k="clave" /></label>
                      <label className="lg-campo"><span>Confirmar contraseña *</span>
                        <input className="campo" type={ver ? "text" : "password"} autoComplete="new-password" placeholder="Repite tu contraseña" value={f.clave2} onChange={set("clave2")} maxLength={128} aria-invalid={inv("clave2")} /><Err k="clave2" /></label>
                    </div>

                    <input ref={trampa} className="trampa" type="text" name="sitio_web" tabIndex={-1} autoComplete="off" aria-hidden="true" />

                    <label className="lg-check lg-acepto">
                      <input type="checkbox" checked={f.acepto} onChange={set("acepto")} aria-invalid={inv("acepto")} />
                      Acepto el aviso de privacidad y los términos de uso
                    </label>
                    <Err k="acepto" />
                    <div aria-live="polite" className="lg-estado">{msg && <p className="msg error" role="alert">{msg}</p>}</div>
                    <button type="submit" className="lg-enviar">Revisar mis datos</button>
                  </form>
                </>
              )}

              {(etapa === "revision" || etapa === "subiendo" || etapa === "error") && (
                <section className="lg-revision" aria-labelledby="t-rev">
                  <h2 id="t-rev">{etapa === "error" ? "No se pudieron subir tus datos" : "Revisa tus datos antes de subirlos"}</h2>
                  <Resumen filas={[
                    ["Tipo de cuenta", esAdmin ? "Administrador" : "Comerciante"],
                    ["Nombre", limpiar(f.nombre)],
                    ["Correo", f.correo.trim().toLowerCase()],
                    ["Teléfono", soloDigitos(f.telefono)],
                    esAdmin ? ["Código de invitación", "•••• ••••" + f.codigo.trim().slice(-4).toUpperCase()] : ["Negocio", limpiar(f.negocio)],
                    !esAdmin ? ["Categoría", nombreCat] : ["", undefined],
                    !esAdmin ? ["Dirección", limpiar(f.direccion)] : ["", undefined],
                    ["Contraseña", "•••••••• (no se muestra)"],
                  ]} />
                  <div aria-live="polite" className="lg-estado">{msg && <p className="msg error" role="alert">{msg}</p>}</div>
                  <div className="lg-acciones">
                    <button type="button" className="lg-secundario" disabled={etapa === "subiendo"} onClick={() => { setEtapa("editando"); setMsg(""); }}>Corregir datos</button>
                    <button type="button" className="lg-enviar" disabled={etapa === "subiendo"} onClick={subir}>
                      {etapa === "subiendo" ? "Subiendo datos…" : etapa === "error" ? "Intentar de nuevo" : "Confirmar y subir"}
                    </button>
                  </div>
                </section>
              )}
              <p className="lg-pie">¿Ya tienes una cuenta? <Link to="/login">Iniciar sesión</Link></p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
