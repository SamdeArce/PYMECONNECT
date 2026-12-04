import { useEffect, useState } from "react";
import { supabase } from "../../supabase.js";
import { useAuth } from "../../auth.jsx";
import { limpiar, soloDigitos, telefonoOk } from "../../lib/archivos.js";

// Perfil del comerciante: datos personales (tabla perfiles) y contraseña (Supabase Auth).
// SEGURIDAD: RLS limita la edición al propio perfil; el trigger de protección impide cambiar rol, estado o correo.
export default function Perfil() {
  const { user, recargarPerfil } = useAuth();
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState({ tipo: "", texto: "" });
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from("perfiles").select("nombre,apellidos,telefono,created_at").eq("id", user.id).maybeSingle()
      .then(({ data, error }) => {
        if (error) setMsg({ tipo: "error", texto: "No pudimos cargar tu perfil. Intenta de nuevo." });
        setF({ nombre: data?.nombre || "", apellidos: data?.apellidos || "", telefono: data?.telefono || "", alta: data?.created_at || user.created_at });
      });
  }, [user]);

  if (!f) return <p className="muted" role="status">Cargando…</p>;
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); setMsg({ tipo: "", texto: "" }); };

  async function guardar(e) {
    e.preventDefault();
    const nombre = limpiar(f.nombre), apellidos = limpiar(f.apellidos), telefono = soloDigitos(f.telefono);
    if (nombre.length < 2 || nombre.length > 60) return setMsg({ tipo: "error", texto: "Tu nombre debe tener entre 2 y 60 caracteres." });
    if (apellidos.length > 80) return setMsg({ tipo: "error", texto: "Los apellidos no pueden pasar de 80 caracteres." });
    if (telefono && !telefonoOk(telefono)) return setMsg({ tipo: "error", texto: "El teléfono debe tener 10 dígitos." });
    setGuardando(true);
    const { error } = await supabase.from("perfiles").update({ nombre, apellidos, telefono: telefono || null }).eq("id", user.id);
    setGuardando(false);
    if (error) { console.error("[perfil]", error); return setMsg({ tipo: "error", texto: "No pudimos guardar tus datos. Intenta de nuevo." }); }
    setF({ ...f, nombre, apellidos, telefono });
    setMsg({ tipo: "ok", texto: "Datos guardados." });
    recargarPerfil?.();
  }

  const alta = f.alta ? new Date(f.alta).toLocaleDateString("es-MX", { day: "numeric", month: "long", year: "numeric" }) : "—";

  return (
    <>
      <div className="pn-cabecera">
        <div>
          <p className="pn-fecha">PERFIL</p>
          <h1>Mi perfil</h1>
          <p className="muted">Tus datos como responsable del negocio. No se muestran en el directorio.</p>
        </div>
      </div>

      <div className="pn-dos pn-dos-ver pf-dos">
        <form className="pn-card" onSubmit={guardar} noValidate aria-labelledby="t-datos">
          <h2 id="t-datos">Datos personales</h2>
          <div aria-live="polite" className="pn-aviso-zona">{msg.texto && <p className={`msg ${msg.tipo}`} role={msg.tipo === "error" ? "alert" : undefined}>{msg.texto}</p>}</div>
          <div className="pn-form pf-form">
            <label className="pn-campo"><span>Nombre *</span><input className="campo" value={f.nombre} onChange={set("nombre")} maxLength={60} autoComplete="given-name" /></label>
            <label className="pn-campo"><span>Apellidos</span><input className="campo" value={f.apellidos} onChange={set("apellidos")} maxLength={80} autoComplete="family-name" /></label>
            <label className="pn-campo"><span>Teléfono de contacto</span><input className="campo" type="tel" inputMode="tel" value={f.telefono} onChange={set("telefono")} maxLength={16} placeholder="55 1234 5678" autoComplete="tel" /></label>
            <label className="pn-campo pn-ancho"><span>Correo electrónico</span><input className="campo" value={user?.email || ""} readOnly aria-describedby="nota-correo" />
              <small id="nota-correo" className="muted">Es tu usuario para iniciar sesión.</small></label>
          </div>
          <div className="pn-botones pf-botones">
            <button type="submit" className="pn-btn-oscuro" disabled={guardando}>{guardando ? "Guardando…" : "Guardar datos"}</button>
          </div>
        </form>

        <div className="pf-col">
          <section className="pn-card" aria-labelledby="t-cuenta">
            <h2 id="t-cuenta">Mi cuenta</h2>
            <dl className="pf-lista">
              <div><dt>Tipo de cuenta</dt><dd>Comerciante</dd></div>
              <div><dt>Miembro desde</dt><dd>{alta}</dd></div>
            </dl>
          </section>
          <Contrasena correo={user?.email} />
        </div>
      </div>
    </>
  );
}

// Cambio de contraseña: primero confirma la actual (evita que alguien con la sesión abierta la cambie).
function Contrasena({ correo }) {
  const [p, setP] = useState({ actual: "", nueva: "", repetir: "" });
  const [msg, setMsg] = useState({ tipo: "", texto: "" });
  const [ocupado, setOcupado] = useState(false);
  const set = (k) => (e) => { setP({ ...p, [k]: e.target.value }); setMsg({ tipo: "", texto: "" }); };

  async function cambiar(e) {
    e.preventDefault();
    if (!p.actual) return setMsg({ tipo: "error", texto: "Escribe tu contraseña actual." });
    if (p.nueva.length < 8) return setMsg({ tipo: "error", texto: "La nueva contraseña debe tener al menos 8 caracteres." });
    if (!/[A-Za-z]/.test(p.nueva) || !/\d/.test(p.nueva)) return setMsg({ tipo: "error", texto: "Usa letras y números en la nueva contraseña." });
    if (p.nueva !== p.repetir) return setMsg({ tipo: "error", texto: "Las contraseñas nuevas no coinciden." });
    if (p.nueva === p.actual) return setMsg({ tipo: "error", texto: "La nueva contraseña debe ser distinta a la actual." });
    setOcupado(true);
    const ok = await supabase.auth.signInWithPassword({ email: correo, password: p.actual });
    if (ok.error) { setOcupado(false); return setMsg({ tipo: "error", texto: "La contraseña actual no es correcta." }); }
    const { error } = await supabase.auth.updateUser({ password: p.nueva });
    setOcupado(false);
    if (error) { console.error("[contraseña]", error); return setMsg({ tipo: "error", texto: "No pudimos cambiar la contraseña. Intenta de nuevo." }); }
    setP({ actual: "", nueva: "", repetir: "" });
    setMsg({ tipo: "ok", texto: "Contraseña actualizada." });
  }

  return (
    <form className="pn-card" onSubmit={cambiar} noValidate aria-labelledby="t-pass">
      <h2 id="t-pass">Cambiar contraseña</h2>
      <div aria-live="polite" className="pn-aviso-zona">{msg.texto && <p className={`msg ${msg.tipo}`} role={msg.tipo === "error" ? "alert" : undefined}>{msg.texto}</p>}</div>
      <div className="pf-pass">
        <label className="pn-campo"><span>Contraseña actual</span><input className="campo" type="password" value={p.actual} onChange={set("actual")} autoComplete="current-password" /></label>
        <label className="pn-campo"><span>Nueva contraseña</span><input className="campo" type="password" value={p.nueva} onChange={set("nueva")} autoComplete="new-password" aria-describedby="reglas-pass" />
          <small id="reglas-pass" className="muted">Mínimo 8 caracteres, con letras y números.</small></label>
        <label className="pn-campo"><span>Repite la nueva contraseña</span><input className="campo" type="password" value={p.repetir} onChange={set("repetir")} autoComplete="new-password" /></label>
      </div>
      <div className="pn-botones pf-botones"><button type="submit" className="btn btn-borde" disabled={ocupado}>{ocupado ? "Cambiando…" : "Cambiar contraseña"}</button></div>
    </form>
  );
}
