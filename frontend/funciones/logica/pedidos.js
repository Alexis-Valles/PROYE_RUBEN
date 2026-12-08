/**
 * Lógica pura de pedidos: flujo de estados e indicadores, sin acceso al DOM.
 * Depende de: configuracion.js, logica/carrito.js (sumar)
 */

/**
 * Resuelve la siguiente etapa del pedido según el perfil que actúa.
 * Impide al repartidor preparar pedidos y a la cafetería iniciar entregas.
 * @returns {string|null} Código del siguiente estado, o null si el perfil no puede avanzarlo.
 */
function obtenerSiguienteEstadoDelPedido(pedido, perfilActual) {
  if (PERFILES_OPERADORES.includes(perfilActual)) {
    if (pedido.estado === 'pendiente') return 'preparacion';
    if (pedido.estado === 'preparacion') return 'listo';
    if (pedido.estado === 'listo' && pedido.modalidad === MODALIDADES_ENTREGA.recogida) return 'entregado';
  }
  if (perfilActual === PERFILES.repartidor && pedido.repartidorAsignado) {
    if (pedido.estado === 'listo') return 'camino';
    if (pedido.estado === 'camino') return 'entregado';
  }
  return null;
}

/** Devuelve la etiqueta visible del estado, distinguiendo recogida y reparto cuando está listo. */
function describirEstadoDelPedido(pedido) {
  if (pedido.estado === 'listo') {
    return pedido.modalidad === MODALIDADES_ENTREGA.recogida ? 'Listo para recoger' : 'Listo para reparto';
  }
  return ESTADOS_PEDIDO[pedido.estado] || 'Estado no disponible';
}

/** Calcula los indicadores del panel y los reportes a partir de la lista de pedidos. */
function calcularIndicadoresDePedidos(listaPedidos) {
  const pedidosEntregados = listaPedidos.filter((pedido) => pedido.estado === 'entregado');
  return {
    pedidos: listaPedidos.length,
    activos: listaPedidos.filter((pedido) => !ESTADOS_FINALES.includes(pedido.estado)).length,
    entregados: pedidosEntregados.length,
    ventas: sumar(pedidosEntregados.map((pedido) => pedido.total)),
  };
}
