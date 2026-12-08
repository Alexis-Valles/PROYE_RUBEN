/**
 * Punto de entrada: registra los eventos, restaura la sesión, carga el catálogo desde la API
 * y dibuja la primera vista.
 *
 * Se usan scripts clásicos (sin módulos ES). Por eso el orden de los <script> en
 * index.html importa: primero datos, luego lógica, después interfaz y, al final, este archivo.
 * Los datos de negocio llegan de la API (backend/); abre la página desde ese servidor
 * (npm start en backend/) o, con file://, con el backend corriendo en localhost:3000.
 */

async function iniciarAplicacion() {
  registrarEventosDeNavegacion();
  registrarEventosDeDialogos();
  registrarEventosDeCatalogo();
  registrarEventosDeCarrito();
  registrarEventosDePedidos();
  registrarEventosDeCalificaciones();
  registrarEventosDeMensajes();
  registrarEventosDeAdministracion();
  registrarEventosDeReportes();
  registrarEventosDePerfilYAcceso();

  await restaurarSesionGuardada();
  try {
    await cargarCatalogo();
  } catch (error) {
    mostrarAviso(
      'Sin conexión con la API',
      `${error.message}\n\nArranca el backend con: cd backend && npm start`,
    );
  }

  representarCarrito();
  // El catálogo ya se cargó arriba: navegarAVista no lo repite.
  navegarAVista(location.hash.slice(1) || obtenerVistaInicialDelPerfil(), true, true);
  iniciarActualizacionPeriodica();
}

iniciarAplicacion();
