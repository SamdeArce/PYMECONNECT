import { Suspense, lazy, useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import DirectorioLayout from "./pages/directorio/DirectorioLayout.jsx";
import Explorar from "./pages/Explorar.jsx";
import Comercio from "./pages/Comercio.jsx";
import Login from "./pages/Login.jsx";
import Registro from "./pages/Registro.jsx";
import RutaProtegida from "./RutaProtegida.jsx";
import PanelLayout from "./pages/panel/PanelLayout.jsx";
import Inicio from "./pages/panel/Inicio.jsx";
const MiNegocio = lazy(() => import("./pages/panel/MiNegocio.jsx")); // carga el mapa (Leaflet) solo cuando se necesita
import Catalogo from "./pages/panel/Catalogo.jsx";
import Verificacion from "./pages/panel/Verificacion.jsx";
import Proximamente from "./pages/panel/Proximamente.jsx";
import Perfil from "./pages/panel/Perfil.jsx";
import Ayuda from "./pages/panel/Ayuda.jsx";
const Ubicacion = lazy(() => import("./pages/panel/Ubicacion.jsx")); // también usa el mapa (Leaflet)
import AdminLayout from "./pages/admin/AdminLayout.jsx";
import Resumen from "./pages/admin/Resumen.jsx";
import Usuarios from "./pages/admin/Usuarios.jsx";
import Comercios from "./pages/admin/Comercios.jsx";
import Verificaciones from "./pages/admin/Verificaciones.jsx";
import Reportes from "./pages/admin/Reportes.jsx";
import Entrevistas from "./pages/admin/Entrevistas.jsx";
import { aplicarPrefs, leerPrefs } from "./lib/accesibilidad.js";

export default function App() {
  // Preferencias de accesibilidad (letra, colores, animaciones, enlaces): se guardan en el navegador
  const [prefs, setPrefs] = useState(leerPrefs);
  const { pathname } = useLocation();
  const pantallaCompleta = pathname === "/login" || pathname === "/registro" || pathname.startsWith("/panel") || pathname.startsWith("/admin");

  useEffect(() => aplicarPrefs(prefs), [prefs]);

  // Login y panel tienen su propio diseño de pantalla completa: sin encabezado público.
  if (pantallaCompleta) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/registro" element={<Registro />} />
        <Route element={<RutaProtegida rol="administrador" />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<Resumen />} />
            <Route path="usuarios" element={<Usuarios />} />
            <Route path="comercios" element={<Comercios />} />
            <Route path="verificaciones" element={<Verificaciones />} />
            <Route path="reportes" element={<Reportes />} />
            <Route path="entrevistas" element={<Entrevistas />} />
            <Route path="*" element={<Proximamente titulo="Página no encontrada" />} />
          </Route>
        </Route>
        <Route element={<RutaProtegida rol="comerciante" />}>
          <Route path="/panel" element={<PanelLayout />}>
            <Route index element={<Inicio />} />
            <Route path="negocio" element={<Suspense fallback={<p className="muted" role="status">Cargando…</p>}><MiNegocio /></Suspense>} />
            <Route path="productos" element={<Catalogo />} />
            <Route path="ubicacion" element={<Suspense fallback={<p className="muted" role="status">Cargando…</p>}><Ubicacion /></Suspense>} />
            <Route path="verificacion" element={<Verificacion />} />
            <Route path="perfil" element={<Perfil />} />
            <Route path="ayuda" element={<Ayuda />} />
            <Route path="*" element={<Proximamente titulo="Página no encontrada" />} />
          </Route>
        </Route>
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<DirectorioLayout prefs={prefs} setPrefs={setPrefs} />}>
        <Route path="/" element={<Explorar />} />
        <Route path="/comercio" element={<Navigate to="/" replace />} />  {/* sin id no hay qué mostrar: vuelve al directorio */}
        <Route path="/comercio/:id" element={<Comercio />} />
        <Route path="*" element={<p>Página no encontrada. <Link to="/">Volver al directorio</Link></p>} />
      </Route>
    </Routes>
  );
}
