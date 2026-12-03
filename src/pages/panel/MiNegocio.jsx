import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { supabase } from "../../supabase.js";
import { useAuth } from "../../auth.jsx";
import Icono from "../../components/Icono.jsx";
import MapaPicker from "../../components/MapaPicker.jsx";
import FlujoGuardado, { Resumen } from "../../components/FlujoGuardado.jsx";
import { subir, IMAGENES, BUCKET_FOTOS, limpiar, soloDigitos, telefonoOk } from "../../lib/archivos.js";

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
const ORDEN = [1, 2, 3, 4, 5, 6, 0];
const hhmm = (t) => (t ? String(t).slice(0, 5) : "");
const horarioBase = () => DIAS.map((_, i) => ({ dia_semana: i, abre: "09:00", cierra: "18:00", cerrado: i === 0 }));

export default function MiNegocio() {
  const { user } = useAuth();
  const d = useOutletContext();
  const n = d.negocio;
  const [f, setF] = useState(null);
  const [cats, setCats] = useState([]);
  const [horas, setHoras] = useState(horarioBase());
  const [msg, setMsg] = useState({ tipo: "", texto: "" });
  const [etapa, setEtapa] = useState("editando");   // editando | revision | subiendo | guardado | error
  const [guardadoId, setGuardadoId] = useState(null);
  const guardando = etapa === "subiendo";
  const [subiendo, setSubiendo] = useState("");

  useEffect(() => { supabase?.from("categorias").select("id,nombre").order("id").then(({ data }) => setCats(data || [])); }, []);

  // Cargar formulario cuando llega el negocio (o se abre por primera vez sin negocio)
  useEffect(() => {
    if (d.cargando) return;
    // Sin negocio todavía: precarga lo que el comerciante escribió al registrarse
    const meta = n ? {} : user?.user_metadata || {};
    setF({
      nombre: n?.nombre || limpiar(meta.negocio), categoria_id: n?.categoria_id ?? (/^\d+$/.test(meta.categoria_id || "") ? Number(meta.categoria_id) : ""), descripcion: n?.descripcion || "", direccion: n?.direccion || limpiar(meta.direccion),
      telefono: n?.telefono || soloDigitos(meta.telefono), whatsapp: n?.whatsapp || "", redes: n?.redes_sociales || "",
      foto_url: n?.foto_url || "", logo_url: n?.logo_url || "", latitud: n?.latitud ?? null, longitud: n?.longitud ?? null,
    });
    if (n?.id) supabase.from("horarios").select("*").eq("comercio_id", n.id).then(({ data }) => {
      if (data?.length) {
        const base = horarioBase();
        data.forEach((h) => { base[h.dia_semana] = { dia_semana: h.dia_semana, abre: hhmm(h.abre) || "09:00", cierra: hhmm(h.cierra) || "18:00", cerrado: !!h.cerrado }; });
        setHoras(base);
      }
    });
  }, [d.cargando, n]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!f) return <p className="muted" role="status">Cargando…</p>;
  // Cualquier cambio vuelve a "Datos capturados": hay que revisarlos otra vez antes de subir
  const editar = () => { if (etapa !== "editando" && etapa !== "subiendo") setEtapa("editando"); };
  const set = (k) => (e) => { editar(); setF({ ...f, [k]: e.target.value }); };
  const setH = (i, k, v) => { editar(); setHoras(horas.map((h) => (h.dia_semana === i ? { ...h, [k]: v } : h))); };

  async function archivo(campo, file, etiqueta) {
    if (!file) return;
    setSubiendo(campo); setMsg({ tipo: "", texto: "" });
    const r = await subir(BUCKET_FOTOS, user.id, file, { tipos: IMAGENES, maxMB: 5 });
    setSubiendo("");
    if (r.error) return setMsg({ tipo: "error", texto: `${etiqueta}: ${r.error}` });
    editar();
    setF((p) => ({ ...p, [campo]: r.url }));
    setMsg({ tipo: "ok", texto: `${etiqueta} lista. Pulsa “Revisar cambios” y luego “Subir” para publicarla.` });
  }

  function validar() {
    const nombre = limpiar(f.nombre);
    if (nombre.length < 2 || nombre.length > 120) return "El nombre del negocio debe tener entre 2 y 120 caracteres.";
    if (!f.categoria_id) return "Selecciona una categoría.";
    if (limpiar(f.descripcion).length > 600) return "La descripción no puede pasar de 600 caracteres.";
    if (limpiar(f.direccion).length < 5) return "Escribe la dirección (calle, número y colonia).";
    if (!telefonoOk(f.telefono)) return "El teléfono debe tener 10 dígitos.";
    if (f.whatsapp && !telefonoOk(f.whatsapp)) return "El WhatsApp debe tener 10 dígitos.";
    if (limpiar(f.redes).length > 100) return "Las redes sociales no pueden pasar de 100 caracteres.";
    for (const h of horas) if (!h.cerrado && h.abre >= h.cierra) return `${DIAS[h.dia_semana]}: la hora de cierre debe ser después de la apertura.`;
    return "";
  }

  // Paso 1 → 2: validar y mostrar el resumen de lo que se va a subir
  function revisar(e) {
    e.preventDefault();
    const problema = validar();
    if (problema) return setMsg({ tipo: "error", texto: problema });
    setMsg({ tipo: "", texto: "" });
    setEtapa("revision");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // Paso 2 → 3 → 4: la función segura guardar_mi_negocio valida otra vez y guarda comercio + horario
  async function subirDatos() {
    if (guardando) return;
    setEtapa("subiendo"); setMsg({ tipo: "", texto: "" });
    const datos = {
      nombre: limpiar(f.nombre), categoria_id: String(f.categoria_id), descripcion: limpiar(f.descripcion),
      direccion: limpiar(f.direccion), telefono: soloDigitos(f.telefono), whatsapp: soloDigitos(f.whatsapp),
      redes_sociales: limpiar(f.redes), foto_url: f.foto_url || null, logo_url: f.logo_url || null,
      latitud: f.latitud ?? null, longitud: f.longitud ?? null,
      horarios: horas.map((h) => ({ dia_semana: h.dia_semana, abre: h.abre, cierra: h.cierra, cerrado: h.cerrado })),
    };
    const { data, error } = await supabase.rpc("guardar_mi_negocio", { p: datos });
    if (error) {
      console.error("[mi negocio]", error);
      setEtapa("error");
      // PGRST202 = la API no encuentra la función (no se ha corrido el SQL o la API no recargó su esquema).
      // P0001 / 42501 = validaciones y permisos que la propia función explica con un mensaje claro.
      // 42703 / 42P01 = falta una columna o tabla en tu esquema: corre supabase/diagnostico_guardado.sql.
      const textos = {
        PGRST202: "La base de datos aún no tiene instalado el flujo de guardado (supabase/flujo_registro_automatico.sql).",
        "42703": "A la base de datos le falta una columna que usa el guardado. Revisa supabase/diagnostico_guardado.sql.",
        "42P01": "A la base de datos le falta una tabla que usa el guardado. Revisa supabase/diagnostico_guardado.sql.",
      };
      const propio = (error.code === "P0001" || error.code === "42501") && error.message;
      return setMsg({ tipo: "error", texto: textos[error.code] || (propio ? error.message + "." : "No pudimos subir los datos. Intenta de nuevo.") });
    }
    setGuardadoId(data?.id || null);
    setEtapa("guardado");
    setMsg({ tipo: "ok", texto: data?.en_directorio ? "Datos guardados en la base de datos. Tu negocio ya se ve en el directorio." : "Datos guardados en la base de datos." });
    d.recargar();
  }

  return (
    <form onSubmit={revisar} noValidate>
      <div className="pn-cabecera">
        <div>
          <p className="pn-fecha">MI NEGOCIO</p>
          <h1>Información del negocio</h1>
          <p className="muted">Mantén tus datos actualizados para que puedan encontrarte.</p>
        </div>
        <button type="submit" className="pn-btn-oscuro" disabled={guardando || !!subiendo}>Revisar cambios</button>
      </div>
      <FlujoGuardado etapa={etapa} />
      <div aria-live="polite" className="pn-aviso-zona">{msg.texto && <p className={`msg ${msg.tipo}`} role={msg.tipo === "error" ? "alert" : undefined}>{msg.texto}</p>}</div>
      {etapa === "guardado" && guardadoId && (
        <p><Link className="pn-link" to={`/comercio/${guardadoId}`} target="_blank" rel="noreferrer">Ver mi negocio en el directorio →</Link></p>
      )}

      {(etapa === "revision" || etapa === "subiendo" || etapa === "error") && (
        <section className="pn-card fg-revision" aria-labelledby="t-rev">
          <h2 id="t-rev">Datos listos para subir</h2>
          <p className="muted">Revisa la información. Al pulsar “Subir” se guarda en la base de datos y se actualiza el directorio.</p>
          <Resumen filas={[
            ["Nombre", limpiar(f.nombre)],
            ["Categoría", cats.find((c) => String(c.id) === String(f.categoria_id))?.nombre],
            ["Descripción", limpiar(f.descripcion)],
            ["Dirección", limpiar(f.direccion)],
            ["Teléfono", soloDigitos(f.telefono)],
            ["WhatsApp", soloDigitos(f.whatsapp)],
            ["Redes sociales", limpiar(f.redes)],
            ["Horario", ORDEN.map((i) => `${DIAS[i].slice(0, 3)} ${horas[i].cerrado ? "cerrado" : `${horas[i].abre}–${horas[i].cierra}`}`).join(" · ")],
            ["Fotografía", f.foto_url ? "Sí" : "No"],
            ["Ubicación", f.latitud ? `${f.latitud}, ${f.longitud}` : "Sin marcar"],
          ]} />
          <div className="pn-botones">
            <button type="button" className="btn btn-borde" disabled={guardando} onClick={() => setEtapa("editando")}>Seguir editando</button>
            <button type="button" className="pn-btn-oscuro" disabled={guardando} onClick={subirDatos}>
              {guardando ? "Subiendo…" : etapa === "error" ? "Intentar de nuevo" : "Subir"}</button>
          </div>
        </section>
      )}

      <section className="pn-card pn-form">
        <label className="pn-campo"><span>Nombre del negocio *</span><input className="campo" value={f.nombre} onChange={set("nombre")} maxLength={120} /></label>
        <label className="pn-campo"><span>Categoría *</span>
          <select className="campo" value={f.categoria_id} onChange={set("categoria_id")}>
            <option value="" disabled>Selecciona una categoría</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select></label>
        <label className="pn-campo pn-ancho"><span>Descripción</span>
          <textarea className="campo" rows={4} maxLength={600} value={f.descripcion} onChange={set("descripcion")} placeholder="Cuéntales a tus clientes qué ofreces" />
          <small className="muted">{f.descripcion.length}/600</small></label>
        <label className="pn-campo"><span>Dirección *</span><input className="campo" value={f.direccion} onChange={set("direccion")} maxLength={160} placeholder="Av. Central 124" autoComplete="street-address" /></label>
        <label className="pn-campo"><span>Teléfono *</span><input className="campo" type="tel" inputMode="tel" value={f.telefono} onChange={set("telefono")} maxLength={16} placeholder="55 1234 5678" /></label>
        <label className="pn-campo"><span>WhatsApp</span><input className="campo" type="tel" inputMode="tel" value={f.whatsapp} onChange={set("whatsapp")} maxLength={16} placeholder="55 1234 5678" /></label>
        <label className="pn-campo"><span>Redes sociales</span><input className="campo" value={f.redes} onChange={set("redes")} maxLength={100} placeholder="@panlaespiga" /></label>
      </section>

      <section className="pn-card" aria-labelledby="t-hor">
        <h2 id="t-hor">Horario</h2>
        <ul className="pn-horas">
          {ORDEN.map((i) => { const h = horas[i]; return (
            <li key={i}>
              <strong>{DIAS[i]}</strong>
              <label className="pn-chk"><input type="checkbox" checked={h.cerrado} onChange={(e) => setH(i, "cerrado", e.target.checked)} /> Cerrado</label>
              <input className="campo" type="time" aria-label={`${DIAS[i]} abre`} value={h.abre} disabled={h.cerrado} onChange={(e) => setH(i, "abre", e.target.value)} />
              <span aria-hidden="true">–</span>
              <input className="campo" type="time" aria-label={`${DIAS[i]} cierra`} value={h.cierra} disabled={h.cerrado} onChange={(e) => setH(i, "cierra", e.target.value)} />
            </li>); })}
        </ul>
      </section>

      <section className="pn-card" aria-labelledby="t-img">
        <h2 id="t-img">Imágenes</h2>
        <div className="pn-subidas">
          {[["foto_url", "Subir fotografía", "Fotografía"], ["logo_url", "Subir logotipo (opcional)", "Logotipo"]].map(([campo, titulo, et]) => (
            <label key={campo} className="pn-subida">
              {campo === "logo_url" && <span className="pn-opcional">Opcional</span>}
              {f[campo] ? <img src={f[campo]} alt={`${et} actual`} /> : <Icono n={campo === "foto_url" ? "negocio" : "inicio"} size={28} />}
              <strong>{subiendo === campo ? "Subiendo…" : f[campo] ? `Cambiar ${et.toLowerCase()}` : titulo}</strong>
              <small>JPG o PNG · máximo 5 MB</small>
              <input type="file" className="sr-only" accept="image/jpeg,image/png" onChange={(e) => { archivo(campo, e.target.files?.[0], et); e.target.value = ""; }} />
            </label>
          ))}
        </div>
      </section>

      <section className="pn-card" aria-labelledby="t-ubi">
        <h2 id="t-ubi">Ubicación en el mapa</h2>
        <p className="muted">Arrastra el marcador (o toca el mapa) para ajustar la ubicación exacta.</p>
        <MapaPicker lat={f.latitud} lng={f.longitud} onChange={(la, lo) => { editar(); setF((p) => ({ ...p, latitud: la, longitud: lo })); }} />
        <small className="muted">{f.latitud ? `Coordenadas: ${f.latitud}, ${f.longitud}` : "Aún no has marcado la ubicación."}</small>
      </section>
    </form>
  );
}
