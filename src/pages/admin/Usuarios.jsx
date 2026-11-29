import { useEffect, useMemo, useState } from "react";
import { supabase } from "../../supabase.js";
import { useAuth } from "../../auth.jsx";
import Icono from "../../components/Icono.jsx";
import { registrarLog } from "../../lib/admin.js";
import { ESTADO_CUENTA, ROL, fecha, nombreCompleto, tono } from "../../lib/etiquetas.js";

export default function Usuarios() {
  const { user } = useAuth();
  const [filas, setFilas] = useState(null);
  const [q, setQ] = useState("");
  const [estado, setEstado] = useState("todos");
  const [abierto, setAbierto] = useState(null);
  const [confirmar, setConfirmar] = useState(null);
  const [aviso, setAviso] = useState({ tipo: "", texto: "" });
  const [invitacion, setInvitacion] = useState(null);
  const [generando, setGenerando] = useState(false);

  // Código de un solo uso para registrar a otro administrador (válido 48 h). Solo se muestra una vez.
  async function invitar() {
    setGenerando(true); setAviso({ tipo: "", texto: "" });
    const { data, error } = await supabase.rpc("crear_invitacion_admin", { p_horas: 48 });
    setGenerando(false);
    if (error) { console.error(error); return setAviso({ tipo: "error", texto: error.code === "PGRST202" ? "Falta instalar supabase/flujo_registro_automatico.sql en la base de datos." : "No pudimos generar la invitación." }); }
    setInvitacion(data);
    await registrarLog(user.id, "crear_invitacion_admin", "admin_invitaciones", "-", { expira_en: data.expira_en });
  }
  const copiar = async () => { try { await navigator.clipboard.writeText(invitacion.codigo); setAviso({ tipo: "ok", texto: "Código copiado." }); } catch { /* sin portapapeles */ } };

  const cargar = async () => {
    const cols = "id,nombre,apellidos,telefono,rol,estado,nivel_acceso,created_at";
    let { data, error } = await supabase.from("perfiles").select(cols + ",correo").order("created_at", { ascending: false });
    // Si aún no se instala supabase/flujo_registro_automatico.sql no existe la columna correo
    if (error) ({ data, error } = await supabase.from("perfiles").select(cols).order("created_at", { ascending: false }));
    if (error) setAviso({ tipo: "error", texto: "No pudimos cargar los usuarios." });
    setFilas(data || []);
  };
  useEffect(() => { cargar(); }, []);

  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (filas || []).filter((u) => (estado === "todos" || u.estado === estado) && (!t || `${nombreCompleto(u)} ${u.telefono || ""} ${u.correo || ""}`.toLowerCase().includes(t)));
  }, [filas, q, estado]);

  async function cambiar(u, nuevo) {
    setConfirmar(null);
    if (u.id === user.id) return setAviso({ tipo: "error", texto: "No puedes cambiar el estado de tu propia cuenta." });
    if (u.rol === "admin") return setAviso({ tipo: "error", texto: "Las cuentas de administrador no se suspenden desde aquí." });
    const { error } = await supabase.from("perfiles").update({ estado: nuevo }).eq("id", u.id);
    if (error) { console.error(error); return setAviso({ tipo: "error", texto: "No pudimos actualizar la cuenta." }); }
    await registrarLog(user.id, nuevo === "suspendido" ? "suspender_usuario" : "reactivar_usuario", "perfiles", u.id, { nombre: nombreCompleto(u) });
    setAviso({ tipo: "ok", texto: nuevo === "suspendido" ? "Cuenta suspendida." : "Cuenta reactivada." });
    cargar();
  }

  return (
    <>
      <div className="pn-cabecera"><div>
        <p className="pn-fecha">ADMINISTRACIÓN</p><h1>Gestión de usuarios</h1>
        <p className="muted">{filas ? `${lista.length} de ${filas.length} registros en esta vista.` : "Cargando…"}</p>
      </div>
      <button className="pn-btn-oscuro" onClick={invitar} disabled={generando}><Icono n="usuario" /> {generando ? "Generando…" : "Invitar administrador"}</button></div>
      {invitacion && (
        <section className="pn-card fg-invitacion" aria-live="polite">
          <h2>Código de invitación para administrador</h2>
          <p className="fg-codigo"><code>{invitacion.codigo}</code> <button className="pn-link" onClick={copiar}>Copiar</button></p>
          <p className="muted">Compártelo solo con la persona que será administradora. Es de un solo uso y caduca el {new Date(invitacion.expira_en).toLocaleString("es-MX")}. No se volverá a mostrar.</p>
          <button className="pn-link" onClick={() => setInvitacion(null)}>Cerrar</button>
        </section>
      )}
      <div aria-live="polite" className="pn-aviso-zona">{aviso.texto && <p className={`msg ${aviso.tipo}`} role={aviso.tipo === "error" ? "alert" : undefined}>{aviso.texto}</p>}</div>

      <section className="pn-card">
        <div className="pn-filtros">
          <label className="pn-buscar"><Icono n="busca" /><input type="search" placeholder="Buscar por nombre, correo o teléfono" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar usuarios" maxLength={80} /></label>
          <select className="campo" value={estado} onChange={(e) => setEstado(e.target.value)} aria-label="Filtrar por estado">
            <option value="todos">Todos los estados</option><option value="activo">Activo</option><option value="suspendido">Suspendido</option>
          </select>
        </div>
        <div className="pn-tabla-caja">
          <table className="pn-tabla">
            <thead><tr><th>Nombre</th><th>Teléfono</th><th>Tipo</th><th>Estado</th><th>Registro</th><th>Acciones</th></tr></thead>
            <tbody>
              {(filas === null) && <tr><td colSpan={6} className="muted">Cargando…</td></tr>}
              {filas && lista.length === 0 && <tr><td colSpan={6} className="muted">No hay usuarios con ese filtro.</td></tr>}
              {lista.map((u) => (
                <FilaUsuario key={u.id} u={u} yo={u.id === user.id} abierto={abierto === u.id} confirmar={confirmar === u.id}
                  onVer={() => setAbierto(abierto === u.id ? null : u.id)} onPedir={() => setConfirmar(u.id)} onNo={() => setConfirmar(null)} onCambiar={(n) => cambiar(u, n)} />
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function FilaUsuario({ u, yo, abierto, confirmar, onVer, onPedir, onNo, onCambiar }) {
  const protegido = yo || u.rol === "admin";
  return (
    <>
      <tr>
        <td><strong>{nombreCompleto(u)}</strong>{yo && <small className="muted"> (tú)</small>}</td>
        <td>{u.telefono || "—"}</td><td>{ROL[u.rol]}</td>
        <td><span className={`pn-estado ${tono(u.estado)}`}>{ESTADO_CUENTA[u.estado]}</span></td>
        <td>{fecha(u.created_at)}</td>
        <td><div className="pn-acciones">
          <button className="pn-link" onClick={onVer} aria-expanded={abierto}>{abierto ? "Ocultar" : "Ver"}</button>
          {!protegido && (u.estado === "activo"
            ? (confirmar ? <><button className="pn-link peligro" onClick={() => onCambiar("suspendido")}>Sí, suspender</button><button className="pn-link" onClick={onNo}>No</button></> : <button className="pn-link peligro" onClick={onPedir}>Suspender</button>)
            : <button className="pn-link" onClick={() => onCambiar("activo")}>Reactivar</button>)}
        </div></td>
      </tr>
      {abierto && (
        <tr className="pn-detalle"><td colSpan={6}>
          <dl className="pn-datos">
            <div><dt>Nombre completo</dt><dd>{nombreCompleto(u)}</dd></div>
            <div><dt>Correo</dt><dd>{u.correo || "—"}</dd></div>
            <div><dt>Teléfono</dt><dd>{u.telefono || "—"}</dd></div>
            <div><dt>Tipo de cuenta</dt><dd>{ROL[u.rol]}{u.nivel_acceso ? ` · acceso ${u.nivel_acceso}` : ""}</dd></div>
            <div><dt>Registro</dt><dd>{fecha(u.created_at)}</dd></div>
          </dl>
        </td></tr>
      )}
    </>
  );
}
