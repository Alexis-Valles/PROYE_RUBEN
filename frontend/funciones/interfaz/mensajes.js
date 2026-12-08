/**
 * Chat simulado con la cafetería. Los mensajes se guardan solo en este navegador.
 * Depende de: utilidades.js, estado-aplicacion.js
 */

const RESPUESTA_AUTOMATICA = 'Mensaje de prueba recibido. Sin envío real a cafetería.';

function representarMensajes() {
  const { pedidoRelacionadoConChat } = estadoInterfaz;
  const mensajesFiltrados = estadoAplicacion.mensajes.filter(
    (mensaje) => !pedidoRelacionadoConChat || mensaje.pedidoRelacionado === pedidoRelacionadoConChat,
  );

  const contenedorMensajes = obtenerElemento('lista-mensajes');
  const elementos = mensajesFiltrados.length
    ? mensajesFiltrados.map(crearBurbujaDeMensaje)
    : [crearMensajeVacio(pedidoRelacionadoConChat)];
  contenedorMensajes.replaceChildren(...elementos);
  contenedorMensajes.scrollTop = contenedorMensajes.scrollHeight;
}

function crearBurbujaDeMensaje(mensaje) {
  const elementoMensaje = clonarPlantilla('plantilla-mensaje');
  elementoMensaje.classList.toggle('burbuja-mensaje--propia', mensaje.esPropio);
  asignarTexto(elementoMensaje, 'p', mensaje.texto);
  asignarFecha(elementoMensaje.querySelector('time'), mensaje.fecha);
  return elementoMensaje;
}

function crearMensajeVacio(pedidoRelacionado) {
  const elementoVacio = clonarPlantilla('plantilla-mensaje');
  asignarTexto(elementoVacio, 'p', pedidoRelacionado ? `Pedido ${pedidoRelacionado} · sin mensajes` : 'Sin mensajes');
  elementoVacio.querySelector('time').remove();
  return elementoVacio;
}

/** Guarda el mensaje del usuario junto con una respuesta automática simulada. */
function manejarEnvioDeMensaje(eventoFormulario) {
  eventoFormulario.preventDefault();
  const textoMensaje = obtenerElemento('texto-mensaje').value.trim();
  if (!textoMensaje) return;

  const fecha = new Date().toISOString();
  const pedidoRelacionado = estadoInterfaz.pedidoRelacionadoConChat;
  estadoAplicacion.mensajes.push(
    { texto: textoMensaje, esPropio: true, fecha, pedidoRelacionado },
    { texto: RESPUESTA_AUTOMATICA, esPropio: false, fecha, pedidoRelacionado },
  );
  guardarEstadoDeAplicacion();
  obtenerElemento('formulario-mensaje').reset();
  representarMensajes();
}

function registrarEventosDeMensajes() {
  obtenerElemento('formulario-mensaje').addEventListener('submit', manejarEnvioDeMensaje);
}
