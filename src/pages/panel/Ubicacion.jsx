import { useEffect, useState } from "react";
import { Link, useOutletContext } from "react-router-dom";
import { supabase } from "../../supabase.js";
import Icono from "../../components/Icono.jsx";
import MapaPicker from "../../components/MapaPicker.jsx";
import { limpiar } from "../../lib/archivos.js";

// Ubicación del negocio: dirección + punto en el mapa. Es lo que usa el botón "Cómo llegar" del directorio.
// SEGURIDAD: se actualiza solo el comercio propio (RLS: propietario_id = auth.uid()); los triggers impiden tocar otros campos sensibles.
export default function Ubicacion() {
  const d = useOutletContext();
  const n = d.negocio;
  const [dir, setDir] = useState("");
  const [lat, setLat] = useState(null);
  const [lng, setLng] = useState(null);
  const [msg, setMsg] = useState({ tipo: "", texto: "" });
  const [guardando, setGuardando] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const [cambios, setCambios] = useState(false);

  useEffect(() => {
    if (!n) return;
    setDir(n.direccion || ""); setLat(n.latitud ?? null); setLng(n.longitud ?? null); setCambios(false);
  }, [n]);

  if (d.cargando) return <p className="muted" role="status">Cargando…</p>;
  if (!n) return (
    <section className="pn-card pn-vacio-int">
      <h1>Ubicación</h1>
      <p><strong>Primero registra tu negocio.</strong></p>
      <p className="muted">Cuando tengas tu negocio dado de alta podrás marcar su ubicación en el mapa.</p>
      <Link to="/panel/negocio" className="btn btn-primario">Registrar mi negocio</Link>
    </section>
  );

  const mover = (la, lo) => { setLat(la); setLng(lo); setCambios(true); setMsg({ tipo: "", texto: "" }); };

  function miUbicacion() {
    if (!navigator.geolocation) return setMsg({ tipo: "error", texto: "Tu navegador no permite obtener la ubicación. Marca el punto en el mapa." });
    setBuscando(true); setMsg({ tipo: "", texto: "" });
    navigator.geolocation.getCurrentPosition(
      (p) => { setBuscando(false); mover(+p.coords.latitude.toFixed(6), +p.coords.longitude.toFixed(6));
        setMsg({ tipo: "ok", texto: "Listo. Revisa que el marcador esté justo en tu negocio y pulsa “Guardar ubicación”." }); },
      () => { setBuscando(false); setMsg({ tipo: "error", texto: "No pudimos obtener tu ubicación. Revisa el permiso del navegador o marca el punto en el mapa." }); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function guardar(e) {
    e.preventDefault();
    const direccion = limpiar(dir);
    if (direccion.length < 5 || direccion.length > 160) return setMsg({ tipo: "error", texto: "Escribe la dirección (calle, número y colonia)." });
    if (lat === null || lng === null) return setMsg({ tipo: "error", texto: "Marca la ubicación de tu negocio en el mapa." });
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return setMsg({ tipo: "error", texto: "La ubicación no es válida." });
    setGuardando(true); setMsg({ tipo: "", texto: "" });
    const { error } = await supabase.from("comercios").update({ direccion, latitud: lat, longitud: lng }).eq("id", n.id);
    setGuardando(false);
    if (error) { console.error("[ubicacion]", error); return setMsg({ tipo: "error", texto: "No pudimos guardar la ubicación. Intenta de nuevo." }); }
    setCambios(false);
    setMsg({ tipo: "ok", texto: "Ubicación guardada. El botón “Cómo llegar” del directorio ya lleva a este punto." });
    d.recargar();
  }

  const destino = lat !== null && lng !== null
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(limpiar(dir) || n.nombre)}`;

  return (
    <form onSubmit={guardar} noValidate>
      <div className="pn-cabecera">
        <div>
          <p className="pn-fecha">UBICACIÓN</p>
          <h1>¿Dónde está tu negocio?</h1>
          <p className="muted">Así tus clientes pueden llegar con el botón “Cómo llegar” del directorio.</p>
        </div>
        <button type="submit" className="pn-btn-oscuro" disabled={guardando || !cambios}>{guardando ? "Guardando…" : "Guardar ubicación"}</button>
      </div>

      <div aria-live="polite" className="pn-aviso-zona">{msg.texto && <p className={`msg ${msg.tipo}`} role={msg.tipo === "error" ? "alert" : undefined}>{msg.texto}</p>}</div>

      <div className="pn-dos pn-dos-ver">
        <section className="pn-card" aria-labelledby="t-mapa">
          <div className="pn-card-cab">
            <h2 id="t-mapa">Punto en el mapa</h2>
            <button type="button" className="btn btn-borde" onClick={miUbicacion} disabled={buscando}>
              <Icono n="pin" size={18} /> {buscando ? "Buscando…" : "Usar mi ubicación actual"}</button>
          </div>
          <p className="muted">Arrastra el marcador o toca el mapa para ponerlo justo en la entrada de tu negocio.</p>
          <MapaPicker lat={lat} lng={lng} onChange={mover} />
          <small className="muted">{lat !== null ? `Coordenadas: ${lat}, ${lng}` : "Aún no has marcado la ubicación."}</small>
        </section>

        <section className="pn-card" aria-labelledby="t-dir">
          <h2 id="t-dir">Dirección</h2>
          <label className="pn-campo ub-campo"><span>Calle, número y colonia *</span>
            <textarea className="campo" rows={3} maxLength={160} value={dir} autoComplete="street-address"
              onChange={(e) => { setDir(e.target.value); setCambios(true); }} placeholder="Av. Melchor Ocampo 124, Centro, Maravatío" />
            <small className="muted">{dir.length}/160</small></label>

          <div className={`ub-estado ${n.latitud !== null && n.latitud !== undefined ? "ok" : ""}`}>
            <Icono n={n.latitud !== null && n.latitud !== undefined ? "check" : "pin"} size={18} />
            <span>{n.latitud !== null && n.latitud !== undefined ? "Tu negocio ya tiene ubicación guardada." : "Tu negocio todavía no tiene ubicación guardada."}</span>
          </div>

          <h3 className="ub-sub">Prueba cómo llegarán tus clientes</h3>
          <a className="btn btn-borde" href={destino} target="_blank" rel="noreferrer">🧭 Abrir en Google Maps</a>
          {cambios && <small className="muted ub-nota">Estás viendo cambios sin guardar.</small>}
        </section>
      </div>
    </form>
  );
}
