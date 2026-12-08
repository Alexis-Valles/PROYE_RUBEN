/**
 * Panel del carrito, modalidad de entrega y confirmación del pedido.
 * Depende de: utilidades.js, estado-aplicacion.js, logica/carrito.js, perfil-y-acceso.js (acceso)
 */

function obtenerResumenDelCarrito() {
  return calcularResumenDelCarrito(
    estadoAplicacion.productos,
    estadoAplicacion.carrito,
    estadoAplicacion.modalidadEntrega,
    estadoAplicacion.costoEntrega,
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

/** Rellena el selector con los puntos de entrega de la API y marca el elegido. */
function representarPuntosDeEntrega() {
  const selectorPunto = obtenerElemento('punto-entrega');
  if (selectorPunto.options.length !== estadoAplicacion.ubicaciones.length) {
    selectorPunto.replaceChildren(
      ...estadoAplicacion.ubicaciones.map((ubicacion) => new Option(ubicacion.nombre, ubicacion.identificador)),
    );
  }
  if (estadoAplicacion.idUbicacion !== null) selectorPunto.value = String(estadoAplicacion.idUbicacion);
}

/** Nombre del punto de entrega indicado, o «Sin punto» si ya no existe. */
function obtenerNombreDeUbicacion(identificadorUbicacion) {
  const ubicacion = estadoAplicacion.ubicaciones.find((actual) => actual.identificador === identificadorUbicacion);
  return ubicacion?.nombre || 'Sin punto';
}

function representarModalidadDeEntrega() {
  const esEntrega = estadoAplicacion.modalidadEntrega === MODALIDADES_ENTREGA.entrega;
  representarPuntosDeEntrega();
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
  if (!estadoAplicacion.sesion) {
    abrirFormularioDeAcceso('Inicia sesión con tu correo institucional para hacer el pedido.');
    return;
  }

  obtenerElemento('resumen-entrega').textContent =
    estadoAplicacion.modalidadEntrega === MODALIDADES_ENTREGA.entrega
      ? `Entrega dentro del campus\n${obtenerNombreDeUbicacion(estadoAplicacion.idUbicacion)}`
      : 'Recogida en cafetería';

  obtenerElemento('resumen-productos').replaceChildren(
    ...resumenCarrito.lineasCarrito.map((lineaCarrito) => {
      const elementoResumen = clonarPlantilla('plantilla-resumen-producto');
      asignarTexto(elementoResumen, 'span', `${lineaCarrito.cantidad} × ${lineaCarrito.nombre}`);
      asignarTexto(elementoResumen, 'strong', formatearMoneda(lineaCarrito.importe));
      return elementoResumen;
    }),
  );
  obtenerElemento('costo-envio-confirmacion').textContent = formatearMoneda(estadoAplicacion.costoEntrega);
  obtenerElemento('total-confirmacion').textContent = formatearMonedaConDivisa(resumenCarrito.totalPedido);
  abrirDialogo('dialogo-confirmacion');
}

/**
 * Envía el carrito a POST /api/pedidos, que llama al procedimiento sp_crear_pedido en la base de datos.
 * Si la BD rechaza el pedido (p. ej. sin existencias), la transacción se revierte completa
 * y se muestra el mensaje de la base de datos.
 */
async function confirmarPedido() {
  const resumenCarrito = obtenerResumenDelCarrito();
  if (!resumenCarrito.cantidadProductos) return;
  if (!esPerfilActual(PERFILES.estudiante)) {
    mostrarAviso('Solo estudiantes', 'Inicia sesión con una cuenta de estudiante para hacer pedidos.');
    return;
  }

  const botonConfirmar = obtenerElemento('confirmar-pedido');
  botonConfirmar.disabled = true;
  try {
    const esEntrega = estadoAplicacion.modalidadEntrega === MODALIDADES_ENTREGA.entrega;
    const pedidoCreado = await ejecutarApi('/pedidos', {
      metodo: 'POST',
      cuerpo: {
        modalidad: estadoAplicacion.modalidadEntrega,
        id_ubicacion: esEntrega ? estadoAplicacion.idUbicacion : null,
        lineas: resumenCarrito.lineasCarrito.map((linea) => ({
          id_producto: linea.identificador,
          cantidad: linea.cantidad,
        })),
      },
    });
    estadoAplicacion.carrito = {};
    guardarEstadoDeAplicacion();
    cerrarDialogoActual();
    representarCarrito();
    navegarAVista('pedidos');
    mostrarNotificacion(`Pedido #${pedidoCreado.id_pedido} registrado · total ${formatearMoneda(pedidoCreado.total)}`);
  } catch (error) {
    mostrarAviso(
      'La base de datos rechazó el pedido',
      `${error.message}\n\nLa transacción se revirtió (ROLLBACK): no se creó el pedido ni se descontó inventario.`,
    );
    cargarDatosDeVista('catalogo');
  } finally {
    botonConfirmar.disabled = false;
  }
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
    estadoAplicacion.idUbicacion = Number(eventoCambio.target.value);
    guardarEstadoDeAplicacion();
  });
  obtenerElemento('continuar-pedido').addEventListener('click', mostrarConfirmacionDelPedido);
  obtenerElemento('confirmar-pedido').addEventListener('click', confirmarPedido);
}
