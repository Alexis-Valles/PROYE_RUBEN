/**
 * Calificaciones de pedidos entregados: formulario del estudiante y listado.
 * Depende de: utilidades.js, estado-aplicacion.js, interfaz/pedidos.js
 */

function abrirFormularioCalificacion(pedido) {
  estadoInterfaz.identificadorPedidoCalificado = pedido.identificador;
  obtenerElemento('estrellas-calificacion').value = pedido.calificacion?.estrellas || '';
  obtenerElemento('resena-calificacion').value = pedido.calificacion?.resena || '';
  abrirDialogo('dialogo-calificacion');
}

function manejarEnvioDelFormularioCalificacion(eventoFormulario) {
  eventoFormulario.preventDefault();
  const pedido = buscarPedido(estadoInterfaz.identificadorPedidoCalificado);
  if (!pedido || pedido.estado !== 'entregado') return;

  pedido.calificacion = {
    estrellas: Number(obtenerElemento('estrellas-calificacion').value),
    resena: obtenerElemento('resena-calificacion').value.trim(),
    fecha: new Date().toISOString(),
  };
  guardarEstadoDeAplicacion();
  cerrarDialogoActual();
  representarPedidos();
  mostrarNotificacion('Calificación guardada');
}

function representarCalificaciones() {
  const pedidosCalificados = obtenerPedidosDelPerfil().filter((pedido) => pedido.calificacion);
  const tarjetas = pedidosCalificados.length
    ? pedidosCalificados.map(crearTarjetaDeCalificacion)
    : [crearTarjetaSinCalificaciones()];
  obtenerElemento('lista-calificaciones').replaceChildren(...tarjetas);
}

function crearTarjetaDeCalificacion(pedido) {
  const tarjeta = clonarPlantilla('plantilla-calificacion');
  asignarTexto(tarjeta, 'h2', `Pedido ${pedido.identificador}`);
  asignarTexto(tarjeta, 'strong', `${pedido.calificacion.estrellas}/5`);
  asignarTexto(tarjeta, 'p', pedido.calificacion.resena || 'Sin reseña');
  asignarFecha(tarjeta.querySelector('time'), pedido.calificacion.fecha);
  return tarjeta;
}

function crearTarjetaSinCalificaciones() {
  const tarjeta = clonarPlantilla('plantilla-calificacion');
  asignarTexto(tarjeta, 'h2', 'Sin calificaciones');
  asignarTexto(tarjeta, 'p', 'Las calificaciones de pedidos entregados aparecerán aquí.');
  return tarjeta;
}

function registrarEventosDeCalificaciones() {
  obtenerElemento('formulario-calificacion').addEventListener('submit', manejarEnvioDelFormularioCalificacion);
}
