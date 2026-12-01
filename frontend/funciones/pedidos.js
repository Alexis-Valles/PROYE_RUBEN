/**
 * Resuelve la siguiente etapa según el perfil y la modalidad.
 * Recibe un pedido y el perfil operativo. Devuelve el código de etapa o null.
 * Impide al repartidor preparar pedidos y a cafetería iniciar entregas no asignadas.
 */
function obtenerSiguienteEstadoDelPedido(pedidoSeleccionado, perfilActual) {
  if (perfilActual === 'Cafetería' || perfilActual === 'Administrador') {
    if (pedidoSeleccionado.estado === 'pendiente') return 'preparacion';
    if (pedidoSeleccionado.estado === 'preparacion') return 'listo';
    if (pedidoSeleccionado.estado === 'listo' && pedidoSeleccionado.modalidad === 'recogida') return 'entregado';
  }
  if (perfilActual === 'Repartidor' && pedidoSeleccionado.repartidorAsignado) {
    if (pedidoSeleccionado.estado === 'listo') return 'camino';
    if (pedidoSeleccionado.estado === 'camino') return 'entregado';
  }
  return null;
}

/** Recibe un pedido y devuelve su estado visible, diferenciando recogida y reparto. */
function describirEstadoDelPedido(pedidoSeleccionado, estadosPedido) {
  if (pedidoSeleccionado.estado === 'listo') {
    return pedidoSeleccionado.modalidad === 'recogida' ? 'Listo para recoger' : 'Listo para reparto';
  }
  return estadosPedido[pedidoSeleccionado.estado] || 'Estado no disponible';
}

/** Recibe pedidos y devuelve indicadores derivados de los mismos registros del seguimiento. */
function calcularIndicadoresDePedidos(listaPedidos) {
  const pedidosEntregados = listaPedidos.filter(pedido => pedido.estado === 'entregado');
  return {
    pedidos: listaPedidos.length,
    activos: listaPedidos.filter(pedido => !['entregado', 'rechazado'].includes(pedido.estado)).length,
    entregados: pedidosEntregados.length,
    ventas: pedidosEntregados.reduce((importeAcumulado, pedido) => importeAcumulado + pedido.total, 0),
  };
}
