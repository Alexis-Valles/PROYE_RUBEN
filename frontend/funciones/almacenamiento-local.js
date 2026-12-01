const CLAVE_ALMACENAMIENTO_APLICACION = 'bison-aplicacion-local-v1';

/**
 * Recupera el estado local del prototipo.
 * No recibe parámetros. Devuelve un objeto validable o null si no está disponible.
 * Se utiliza al iniciar la aplicación; no establece sincronización entre dispositivos.
 */
function recuperarDatosDelAlmacenamientoLocal() {
  try {
    const textoGuardado = localStorage.getItem(CLAVE_ALMACENAMIENTO_APLICACION);
    const estadoGuardado = textoGuardado ? JSON.parse(textoGuardado) : null;
    return estadoGuardado && typeof estadoGuardado === 'object' && !Array.isArray(estadoGuardado)
      ? estadoGuardado : null;
  } catch {
    return null;
  }
}

/**
 * Guarda los datos del prototipo en este navegador.
 * Recibe el estado serializable. Devuelve true al guardar o false si el navegador lo impide.
 */
function guardarDatosEnAlmacenamientoLocal(estadoAplicacion) {
  try {
    localStorage.setItem(CLAVE_ALMACENAMIENTO_APLICACION, JSON.stringify(estadoAplicacion));
    return true;
  } catch {
    return false;
  }
}

/**
 * Conserva los pedidos creados en la versión React anterior.
 * No recibe parámetros y devuelve pedidos en el esquema español de la nueva interfaz.
 */
function recuperarPedidosDeVersionAnterior() {
  try {
    const pedidosAnteriores = JSON.parse(localStorage.getItem('bison-orders') || '[]');
    if (!Array.isArray(pedidosAnteriores)) return [];
    const ESTADOS_ANTERIORES = ['pendiente', 'preparacion', 'listo', 'camino', 'entregado'];
    return pedidosAnteriores.filter(pedidoAnterior =>
      pedidoAnterior && typeof pedidoAnterior.id === 'string'
      && Number.isFinite(pedidoAnterior.total)
    ).map(pedidoAnterior => ({
      identificador: pedidoAnterior.id,
      identificadorEstudiante: 'estudiante-demostracion',
      nombreEstudiante: 'Alex Martínez',
      modalidad: pedidoAnterior.mode === 'Delivery' ? 'entrega' : 'recogida',
      puntoEntrega: String(pedidoAnterior.point || 'Cafetería del campus'),
      estado: ESTADOS_ANTERIORES[pedidoAnterior.status] || 'pendiente',
      total: pedidoAnterior.total,
      resumenProductos: String(pedidoAnterior.items || 'Pedido de versión anterior'),
      fecha: null,
      repartidorAsignado: null,
      repartidoresQueRechazaron: [],
      calificacion: null,
    }));
  } catch {
    return [];
  }
}
