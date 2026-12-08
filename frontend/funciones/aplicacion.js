/**
 * Punto de entrada: registra los eventos y dibuja la primera vista.
 *
 * Se usan scripts clásicos (sin módulos ES) para que la aplicación funcione al
 * abrir index.html directamente en el navegador (file://). Por eso el orden de
 * los <script> en index.html importa: primero datos, luego lógica, después
 * interfaz y, al final, este archivo.
 */

function iniciarAplicacion() {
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

  representarCarrito();
  navegarAVista(location.hash.slice(1) || obtenerVistaInicialDelPerfil());
  // Persiste de inmediato el estado normalizado (y los pedidos migrados, si los hubo).
  guardarEstadoDeAplicacion();
}

iniciarAplicacion();
