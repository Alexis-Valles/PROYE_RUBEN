/**
 * Panel del carrito, modalidad de entrega y confirmación del pedido.
 * Depende de: utilidades.js, estado-aplicacion.js, logica/carrito.js
 */

function obtenerResumenDelCarrito() {
  return calcularResumenDelCarrito(
    estadoAplicacion.productos,
    estadoAplicacion.carrito,
    estadoAplicacion.modalidadEntrega,
    COSTO_ENTREGA_DEMOSTRACION,
  );
}

/** Suma (o resta, con variación negativa) unidades de un producto, guarda y redibuja. */
function agregarProductoAlCarrito(identificadorProducto, variacionCantidad) {
  if (!modificarCantidadDelProducto(estadoAplicacion, identificadorProducto, variacionCantidad)) {
    mostrarNotificacion('Producto no disponible');
    return;
  }
  guardarEstadoDeAplicacion();
  representarCarrito();
  if (variacionCantidad > 0) mostrarNotificacion('Producto agregado al carrito');
}

/** Quita un producto del carrito (por ejemplo, al agotarse o eliminarse). */
function quitarProductoDelCarrito(identificadorProducto) {
  delete estadoAplicacion.carrito[identificadorProducto];
}

/* ---------- Representación ---------- */

function representarCarrito() {
  const resumenCarrito = obtenerResumenDelCarrito();
  representarTotalesDelCarrito(resumenCarrito);
  representarModalidadDeEntrega();
  obtenerElemento('productos-carrito').replaceChildren(
    ...resumenCarrito.lineasCarrito.map(crearLineaDeCarrito),
  );
}

function representarTotalesDelCarrito(resumenCarrito) {
  const { cantidadProductos, subtotalPedido, costoEnvio, totalPedido } = resumenCarrito;
  document.querySelectorAll('[data-cantidad-carrito]').forEach((indicadorCantidad) => {
    indicadorCantidad.textContent = cantidadProductos;
  });
  obtenerElemento('subtotal-carrito').textContent = formatearMoneda(subtotalPedido);
  obtenerElemento('envio-carrito').textContent = formatearMoneda(costoEnvio);
  obtenerElemento('total-carrito').textContent = formatearMoneda(totalPedido);
  obtenerElemento('total-flotante').textContent = formatearMoneda(totalPedido);
  obtenerElemento('continuar-pedido').disabled = cantidadProductos === 0;
  obtenerElemento('carrito-vacio').hidden = cantidadProductos > 0;
}

function representarModalidadDeEntrega() {
  const esEntrega = estadoAplicacion.modalidadEntrega === MODALIDADES_ENTREGA.entrega;
  obtenerElemento('punto-entrega').value = estadoAplicacion.puntoEntrega;
  obtenerElemento('punto-entrega').hidden = !esEntrega;
  obtenerElemento('etiqueta-punto-entrega').hidden = !esEntrega;
  obtenerElemento('indicacion-recogida').hidden = esEntrega;

  document.querySelectorAll('[data-modalidad]').forEach((botonModalidad) => {
    const estaSeleccionado = botonModalidad.dataset.modalidad === estadoAplicacion.modalidadEntrega;
    botonModalidad.classList.toggle('seleccionado', estaSeleccionado);
    botonModalidad.setAttribute('aria-pressed', String(estaSeleccionado));
  });
}

function crearLineaDeCarrito(lineaCarrito) {
  const elementoLinea = clonarPlantilla('plantilla-linea-carrito');
  asignarImagenLocal(elementoLinea.querySelector('img'), lineaCarrito);
  asignarTexto(elementoLinea, 'h3', lineaCarrito.nombre);
  asignarTexto(elementoLinea, 'strong', formatearMoneda(lineaCarrito.importe));
  asignarTexto(elementoLinea, '.selector-cantidad span', lineaCarrito.cantidad);

  const botonQuitar = elementoLinea.querySelector('[data-quitar]');
  botonQuitar.setAttribute('aria-label', `Quitar una unidad de ${lineaCarrito.nombre}`);
  botonQuitar.addEventListener('click', () => agregarProductoAlCarrito(lineaCarrito.identificador, -1));

  const botonSumar = elementoLinea.querySelector('[data-sumar]');
  botonSumar.setAttribute('aria-label', `Añadir una unidad de ${lineaCarrito.nombre}`);
  botonSumar.addEventListener('click', () => agregarProductoAlCarrito(lineaCarrito.identificador, 1));

  return elementoLinea;
}

/* ---------- Carrito en pantallas pequeñas ---------- */

/** En móvil/tableta el mismo panel se mueve dentro de un diálogo. */
function abrirCarritoMovil() {
  obtenerElemento('contenido-dialogo-carrito').append(obtenerElemento('panel-carrito'));
  abrirDialogo('dialogo-carrito');
}

/** Devuelve el panel del carrito a la columna lateral al cerrar el diálogo. */
function devolverCarritoASuUbicacion() {
  obtenerElemento('ubicacion-carrito').append(obtenerElemento('panel-carrito'));
}

/* ---------- Confirmación del pedido ---------- */

function mostrarConfirmacionDelPedido() {
  const resumenCarrito = obtenerResumenDelCarrito();
  if (!resumenCarrito.cantidadProductos) return;

  obtenerElemento('resumen-entrega').textContent =
    estadoAplicacion.modalidadEntrega === MODALIDADES_ENTREGA.entrega
      ? `Entrega dentro del campus\n${estadoAplicacion.puntoEntrega}`
      : 'Recogida en cafetería';

  obtenerElemento('resumen-productos').replaceChildren(
    ...resumenCarrito.lineasCarrito.map((lineaCarrito) => {
      const elementoResumen = clonarPlantilla('plantilla-resumen-producto');
      asignarTexto(elementoResumen, 'span', `${lineaCarrito.cantidad} × ${lineaCarrito.nombre}`);
      asignarTexto(elementoResumen, 'strong', formatearMoneda(lineaCarrito.importe));
      return elementoResumen;
    }),
  );
  obtenerElemento('total-confirmacion').textContent = formatearMonedaConDivisa(resumenCarrito.totalPedido);
  abrirDialogo('dialogo-confirmacion');
}

/**
 * Registra un pedido simulado con el carrito actual, vacía el carrito y abre el seguimiento.
 * No envía datos a la cafetería ni registra pagos reales.
 */
function confirmarPedido() {
  const resumenCarrito = obtenerResumenDelCarrito();
  if (!resumenCarrito.cantidadProductos) return;

  estadoAplicacion.pedidos.unshift(crearPedido(resumenCarrito, obtenerUsuarioActual()));
  estadoAplicacion.carrito = {};
  guardarEstadoDeAplicacion();
  cerrarDialogoActual();
  representarCarrito();
  navegarAVista('pedidos');
  mostrarNotificacion('Pedido enviado · pendiente de confirmación');
}

function crearPedido(resumenCarrito, estudiante) {
  const { lineasCarrito, totalPedido } = resumenCarrito;
  const esEntrega = estadoAplicacion.modalidadEntrega === MODALIDADES_ENTREGA.entrega;
  return {
    identificador: `BD-${Date.now().toString(36).toUpperCase()}`,
    identificadorEstudiante: estudiante.identificador,
    nombreEstudiante: estudiante.nombre,
    modalidad: estadoAplicacion.modalidadEntrega,
    puntoEntrega: esEntrega ? estadoAplicacion.puntoEntrega : PUNTO_RECOGIDA,
    total: totalPedido,
    lineas: lineasCarrito.map(({ nombre, cantidad, precio }) => ({ nombre, cantidad, precio })),
    resumenProductos: lineasCarrito.map((linea) => `${linea.cantidad} × ${linea.nombre}`).join(', '),
    estado: 'pendiente',
    fecha: new Date().toISOString(),
    repartidorAsignado: null,
    repartidoresQueRechazaron: [],
    calificacion: null,
  };
}

function registrarEventosDeCarrito() {
  document.querySelectorAll('[data-modalidad]').forEach((botonModalidad) => {
    botonModalidad.addEventListener('click', () => {
      estadoAplicacion.modalidadEntrega = botonModalidad.dataset.modalidad;
      guardarEstadoDeAplicacion();
      representarCarrito();
    });
  });
  obtenerElemento('punto-entrega').addEventListener('change', (eventoCambio) => {
    estadoAplicacion.puntoEntrega = eventoCambio.target.value;
    guardarEstadoDeAplicacion();
  });
  obtenerElemento('continuar-pedido').addEventListener('click', mostrarConfirmacionDelPedido);
  obtenerElemento('confirmar-pedido').addEventListener('click', confirmarPedido);
}
