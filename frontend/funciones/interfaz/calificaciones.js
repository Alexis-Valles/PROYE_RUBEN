/**
 * Calificaciones de pedidos entregados: formulario del estudiante y listado (reseñas de la API).
 * Depende de: utilidades.js, estado-aplicacion.js, interfaz/pedidos.js
 */

function abrirFormularioCalificacion(pedido) {
  estadoInterfaz.identificadorPedidoCalificado = pedido.identificador;
  obtenerElemento('estrellas-calificacion').value = pedido.calificacion?.estrellas || '';
  obtenerElemento('resena-calificacion').value = pedido.calificacion?.resena || '';
  abrirDialogo('dialogo-calificacion');
}

/** POST /pedidos/:id/resena: la base de datos valida que el pedido esté entregado y sea del estudiante. */
async function manejarEnvioDelFormularioCalificacion(eventoFormulario) {
  eventoFormulario.preventDefault();
  try {
    await ejecutarApi(`/pedidos/${estadoInterfaz.identificadorPedidoCalificado}/resena`, {
      metodo: 'POST',
      cuerpo: {
        calificacion: Number(obtenerElemento('estrellas-calificacion').value),
        comentario: obtenerElemento('resena-calificacion').value.trim(),
      },
    });
    cerrarDialogoActual();
    await recargarPedidos();
    mostrarNotificacion('Calificación guardada');
  } catch (error) {
    mostrarErrorApi('No se pudo guardar la calificación', error);
  }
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
  asignarTexto(tarjeta, 'h2', `Pedido #${pedido.identificador} · ${pedido.nombreEstudiante}`);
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
