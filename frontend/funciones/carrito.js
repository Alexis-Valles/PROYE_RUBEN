/**
 * Calcula las líneas y los importes del carrito sin modificar los datos recibidos.
 * Recibe catálogo, cantidades por identificador, modalidad y tarifa de prueba.
 * Devuelve líneas válidas, cantidad, subtotal, envío y total para estudiante y checkout.
 */
function calcularResumenDelCarrito(productosDisponibles, cantidadesCarrito, modalidadEntrega, costoEntrega) {
  const lineasCarrito = productosDisponibles
    .filter(producto => cantidadesCarrito[producto.identificador] > 0 && producto.disponible)
    .map(producto => ({
      ...producto,
      cantidad: cantidadesCarrito[producto.identificador],
      importe: producto.precio * cantidadesCarrito[producto.identificador],
    }));
  const subtotalPedido = lineasCarrito.reduce((importeAcumulado, lineaCarrito) => importeAcumulado + lineaCarrito.importe, 0);
  const cantidadProductos = lineasCarrito.reduce((cantidadAcumulada, lineaCarrito) => cantidadAcumulada + lineaCarrito.cantidad, 0);
  const costoEnvio = cantidadProductos && modalidadEntrega === 'entrega' ? costoEntrega : 0;
  return { lineasCarrito, cantidadProductos, subtotalPedido, costoEnvio, totalPedido: subtotalPedido + costoEnvio };
}

/**
 * Ajusta una cantidad respetando disponibilidad y enteros positivos.
 * Recibe el estado, el identificador y la variación solicitada.
 * Devuelve true si el catálogo admite el cambio; no guarda datos por sí misma.
 */
function modificarCantidadDelProducto(estadoAplicacion, identificadorProducto, variacionCantidad) {
  const productoSeleccionado = estadoAplicacion.productos.find(producto => producto.identificador === identificadorProducto);
  if (!productoSeleccionado || (!productoSeleccionado.disponible && variacionCantidad > 0)) return false;
  const cantidadActual = estadoAplicacion.carrito[identificadorProducto] || 0;
  const cantidadNueva = Math.min(99, Math.max(0, cantidadActual + variacionCantidad));
  if (cantidadNueva) estadoAplicacion.carrito[identificadorProducto] = cantidadNueva;
  else delete estadoAplicacion.carrito[identificadorProducto];
  return true;
}
