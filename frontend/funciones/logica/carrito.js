/**
 * Lógica pura del carrito: cálculos sin acceso al DOM.
 * Depende de: configuracion.js
 */

/**
 * Calcula las líneas y los importes del carrito sin modificar los datos recibidos.
 * @param {object[]} productosDisponibles Catálogo completo.
 * @param {Object<string, number>} cantidadesCarrito Cantidad por identificador de producto.
 * @param {string} modalidadEntrega 'entrega' o 'recogida'.
 * @param {number} costoEntrega Tarifa de envío.
 * @returns {{lineasCarrito: object[], cantidadProductos: number, subtotalPedido: number, costoEnvio: number, totalPedido: number}}
 */
function calcularResumenDelCarrito(productosDisponibles, cantidadesCarrito, modalidadEntrega, costoEntrega) {
  const lineasCarrito = productosDisponibles
    .filter((producto) => producto.disponible && cantidadesCarrito[producto.identificador] > 0)
    .map((producto) => {
      const cantidad = cantidadesCarrito[producto.identificador];
      return { ...producto, cantidad, importe: producto.precio * cantidad };
    });

  const subtotalPedido = sumar(lineasCarrito.map((linea) => linea.importe));
  const cantidadProductos = sumar(lineasCarrito.map((linea) => linea.cantidad));
  const requiereEnvio = cantidadProductos > 0 && modalidadEntrega === MODALIDADES_ENTREGA.entrega;
  const costoEnvio = requiereEnvio ? costoEntrega : 0;

  return {
    lineasCarrito,
    cantidadProductos,
    subtotalPedido,
    costoEnvio,
    totalPedido: subtotalPedido + costoEnvio,
  };
}

/**
 * Ajusta la cantidad de un producto en el carrito (entre 0 y el máximo permitido).
 * Modifica `estadoAplicacion.carrito`, pero no guarda los datos.
 * @returns {boolean} true si el catálogo admite el cambio.
 */
function modificarCantidadDelProducto(estadoAplicacion, identificadorProducto, variacionCantidad) {
  const producto = estadoAplicacion.productos.find(
    (productoActual) => productoActual.identificador === identificadorProducto,
  );
  const intentaAgregarAgotado = producto && !producto.disponible && variacionCantidad > 0;
  if (!producto || intentaAgregarAgotado) return false;

  const cantidadActual = estadoAplicacion.carrito[identificadorProducto] || 0;
  const cantidadNueva = Math.min(
    CANTIDAD_MAXIMA_POR_PRODUCTO,
    Math.max(0, cantidadActual + variacionCantidad),
  );

  if (cantidadNueva > 0) estadoAplicacion.carrito[identificadorProducto] = cantidadNueva;
  else delete estadoAplicacion.carrito[identificadorProducto];
  return true;
}

/** Suma una lista de números. */
function sumar(numeros) {
  return numeros.reduce((acumulado, numero) => acumulado + numero, 0);
}
