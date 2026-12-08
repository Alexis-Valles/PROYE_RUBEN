/**
 * Persistencia del prototipo en el localStorage de este navegador.
 * No hay sincronización entre dispositivos ni servidor.
 * Depende de: configuracion.js, datos-iniciales.js
 */

const CLAVE_ALMACENAMIENTO_APLICACION = 'bison-aplicacion-local-v1';
const CLAVE_PEDIDOS_VERSION_ANTERIOR = 'bison-orders';

/**
 * Recupera el estado guardado.
 * @returns {object|null} El objeto guardado, o null si no existe o no es válido.
 */
function recuperarDatosDelAlmacenamientoLocal() {
  try {
    const textoGuardado = localStorage.getItem(CLAVE_ALMACENAMIENTO_APLICACION);
    const estadoGuardado = textoGuardado ? JSON.parse(textoGuardado) : null;
    const esObjetoValido =
      estadoGuardado && typeof estadoGuardado === 'object' && !Array.isArray(estadoGuardado);
    return esObjetoValido ? estadoGuardado : null;
  } catch {
    return null;
  }
}

/**
 * Guarda el estado serializable de la aplicación.
 * @param {object} estadoAplicacion
 * @returns {boolean} true si se guardó; false si el navegador lo impide.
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
 * Convierte los pedidos guardados por la versión React anterior al esquema actual.
 * @returns {object[]} Pedidos migrados (lista vacía si no hay o no son válidos).
 */
function recuperarPedidosDeVersionAnterior() {
  try {
    const pedidosAnteriores = JSON.parse(localStorage.getItem(CLAVE_PEDIDOS_VERSION_ANTERIOR) || '[]');
    if (!Array.isArray(pedidosAnteriores)) return [];

    return pedidosAnteriores
      .filter(
        (pedidoAnterior) =>
          pedidoAnterior &&
          typeof pedidoAnterior.id === 'string' &&
          Number.isFinite(pedidoAnterior.total),
      )
      .map(convertirPedidoDeVersionAnterior);
  } catch {
    return [];
  }
}

/** Traduce un pedido con el esquema anterior (en inglés) al esquema actual. */
function convertirPedidoDeVersionAnterior(pedidoAnterior) {
  const estudianteDemostracion = USUARIOS_INICIALES[0];
  return {
    identificador: pedidoAnterior.id,
    identificadorEstudiante: estudianteDemostracion.identificador,
    nombreEstudiante: estudianteDemostracion.nombre,
    modalidad:
      pedidoAnterior.mode === 'Delivery' ? MODALIDADES_ENTREGA.entrega : MODALIDADES_ENTREGA.recogida,
    puntoEntrega: String(pedidoAnterior.point || PUNTO_RECOGIDA),
    // La versión anterior guardaba el estado como índice numérico de la secuencia.
    estado: SECUENCIA_ESTADOS[pedidoAnterior.status] || 'pendiente',
    total: pedidoAnterior.total,
    resumenProductos: String(pedidoAnterior.items || 'Pedido de versión anterior'),
    fecha: null,
    repartidorAsignado: null,
    repartidoresQueRechazaron: [],
    calificacion: null,
  };
}
