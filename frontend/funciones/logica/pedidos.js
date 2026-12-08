/**
 * Lógica pura de pedidos: flujo de estados, sin acceso al DOM.
 * Los indicadores y reportes los calcula la base de datos (ver interfaz/reportes.js).
 * Depende de: configuracion.js
 */

/**
 * Resuelve la siguiente etapa del pedido según el perfil que actúa.
 * Impide al repartidor preparar pedidos y a la cafetería iniciar entregas.
 * Es solo una ayuda visual: la regla definitiva la aplica sp_cambiar_estado en la base de datos.
 * @param {object} pedido
 * @param {string} perfilActual
 * @param {number|null} identificadorUsuario Usuario que actúa (el repartidor solo avanza sus entregas).
 * @returns {string|null} Código del siguiente estado, o null si el perfil no puede avanzarlo.
 */
function obtenerSiguienteEstadoDelPedido(pedido, perfilActual, identificadorUsuario) {
  if (PERFILES_OPERADORES.includes(perfilActual)) {
    if (pedido.estado === 'pendiente') return 'preparacion';
    if (pedido.estado === 'preparacion') return 'listo';
    if (pedido.estado === 'listo' && pedido.modalidad === MODALIDADES_ENTREGA.recogida) return 'entregado';
  }
  if (perfilActual === PERFILES.repartidor && pedido.repartidorAsignado === identificadorUsuario) {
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
