import { Link, useLocation } from "react-router-dom";

// Página no encontrada dentro de los paneles (comerciante y administrador).
export default function Proximamente({ titulo = "Página no encontrada" }) {
  const { pathname } = useLocation();
  const inicio = pathname.startsWith("/admin") ? "/admin" : "/panel";
  return (
    <section className="pn-vacio">
      <h1>{titulo}</h1>
      <p className="muted">La página que buscas no existe o cambió de lugar.</p>
      <Link to={inicio} className="btn btn-primario">Volver al inicio</Link>
    </section>
  );
}
