/*
 * Script clásico (sin módulos ES) para que la aplicación funcione al abrir
 * index.html directamente con el navegador (file://). Depende de que los
 * archivos de funciones/ se carguen antes en index.html en este orden:
 * datos-iniciales.js, almacenamiento-local.js, carrito.js, pedidos.js.
 */
const FORMATO_MONEDA = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const FORMATO_FECHA = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });
const SECUENCIA_ESTADOS = ['pendiente', 'preparacion', 'listo', 'camino', 'entregado'];
const ESTADO_INICIAL = {
  productos: PRODUCTOS_INICIALES,
  categorias: CATEGORIAS_INICIALES,
  usuarios: USUARIOS_INICIALES,
  pedidos: [],
  carrito: {},
  favoritos: [],
  mensajes: [],
  perfilActual: 'Estudiante',
  identificadorUsuario: 'estudiante-demostracion',
  sesionSimulada: false,
  disponibilidadRepartidor: true,
  modalidadEntrega: 'entrega',
  puntoEntrega: 'Edificio A · Entrada principal',
};
const datosRecuperados = recuperarDatosDelAlmacenamientoLocal();
const estadoAplicacion = { ...JSON.parse(JSON.stringify(ESTADO_INICIAL)), ...datosRecuperados };
let vistaActual = 'catalogo';
let categoriaSeleccionada = 'Todo';
let identificadorProductoSeleccionado = null;
let identificadorProductoEnEdicion = null;
let identificadorPedidoCalificado = null;
let accionPendienteDeConfirmacion = null;
let temporizadorNotificacion;
let elementoAntesDelDialogo = null;
let pedidoRelacionadoConChat = null;

/** Obtiene un elemento obligatorio del HTML por identificador. Devuelve el nodo del documento. */
function obtenerElemento(identificadorElemento) {
  return document.getElementById(identificadorElemento);
}

/** Clona una plantilla HTML existente. Recibe su identificador y devuelve su elemento principal. */
function clonarPlantilla(identificadorPlantilla) {
  return obtenerElemento(identificadorPlantilla).content.firstElementChild.cloneNode(true);
}

/** Comprueba el estado local mínimo antes de usarlo. No modifica servicios ni cuentas reales. */
function normalizarEstadoRecuperado() {
  for (const nombreColeccion of ['productos', 'categorias', 'usuarios', 'pedidos', 'favoritos', 'mensajes']) {
    if (!Array.isArray(estadoAplicacion[nombreColeccion])) {
      estadoAplicacion[nombreColeccion] = JSON.parse(JSON.stringify(ESTADO_INICIAL[nombreColeccion]));
    }
  }
  estadoAplicacion.productos = estadoAplicacion.productos.filter(producto =>
    producto && Number.isFinite(producto.identificador) && typeof producto.nombre === 'string'
    && Number.isFinite(producto.precio) && producto.precio > 0 && typeof producto.categoria === 'string'
  );
  estadoAplicacion.usuarios = estadoAplicacion.usuarios.filter(usuario =>
    usuario && typeof usuario.identificador === 'string' && typeof usuario.nombre === 'string'
    && Object.hasOwnProperty.call(OPCIONES_NAVEGACION, usuario.perfil)
  );
  if (!estadoAplicacion.usuarios.some(usuario => usuario.identificador === 'estudiante-demostracion')) {
    estadoAplicacion.usuarios.push({ ...USUARIOS_INICIALES[0] });
  }
  if (!datosRecuperados) estadoAplicacion.pedidos = recuperarPedidosDeVersionAnterior();
  estadoAplicacion.pedidos = estadoAplicacion.pedidos.filter(pedido =>
    pedido && typeof pedido.identificador === 'string' && Number.isFinite(pedido.total)
    && Object.hasOwnProperty.call(ESTADOS_PEDIDO, pedido.estado)
  );
  estadoAplicacion.pedidos.forEach(pedido => {
    if (!Array.isArray(pedido.repartidoresQueRechazaron)) pedido.repartidoresQueRechazaron = [];
  });
  if (!estadoAplicacion.carrito || typeof estadoAplicacion.carrito !== 'object' || Array.isArray(estadoAplicacion.carrito)) {
    estadoAplicacion.carrito = {};
  }
  for (const identificadorProducto of Object.keys(estadoAplicacion.carrito)) {
    const cantidadGuardada = Number(estadoAplicacion.carrito[identificadorProducto]);
    const productoVigente = estadoAplicacion.productos.find(producto =>
      producto.identificador === Number(identificadorProducto) && producto.disponible
    );
    if (!productoVigente || !Number.isInteger(cantidadGuardada) || cantidadGuardada < 1 || cantidadGuardada > 99) {
      delete estadoAplicacion.carrito[identificadorProducto];
    }
  }
  if (!Object.hasOwnProperty.call(OPCIONES_NAVEGACION, estadoAplicacion.perfilActual)) estadoAplicacion.perfilActual = 'Estudiante';
  if (!['entrega', 'recogida'].includes(estadoAplicacion.modalidadEntrega)) estadoAplicacion.modalidadEntrega = 'entrega';
}

/** Guarda el estado común. Avisa objetivamente si la persistencia local no está disponible. */
function guardarEstadoDeAplicacion() {
  if (!guardarDatosEnAlmacenamientoLocal(estadoAplicacion)) {
    mostrarNotificacion('Almacenamiento local no disponible. Los cambios se conservarán solo en esta sesión.');
  }
}

function obtenerUsuarioActual() {
  return estadoAplicacion.usuarios.find(usuario => usuario.identificador === estadoAplicacion.identificadorUsuario)
    || estadoAplicacion.usuarios.find(usuario => usuario.perfil === estadoAplicacion.perfilActual)
    || USUARIOS_INICIALES[0];
}

function mostrarNotificacion(mensajeEstado) {
  clearTimeout(temporizadorNotificacion);
  obtenerElemento('notificacion').textContent = mensajeEstado;
  obtenerElemento('notificacion').hidden = false;
  temporizadorNotificacion = window.setTimeout(() => { obtenerElemento('notificacion').hidden = true; }, 4000);
}

/** Abre un dialogo HTML nativo con foco contenido y Escape proporcionados por el navegador. */
function abrirDialogo(identificadorDialogo) {
  const dialogoActual = document.querySelector('dialog[open]');
  if (dialogoActual) dialogoActual.close();
  elementoAntesDelDialogo = document.activeElement;
  obtenerElemento(identificadorDialogo).showModal();
}

function cerrarDialogoActual() {
  document.querySelector('dialog[open]')?.close();
}

function mostrarAviso(tituloAviso, contenidoAviso, accionConfirmada = null) {
  obtenerElemento('titulo-aviso').textContent = tituloAviso;
  obtenerElemento('contenido-aviso').textContent = contenidoAviso;
  obtenerElemento('confirmar-accion').hidden = !accionConfirmada;
  accionPendienteDeConfirmacion = accionConfirmada;
  abrirDialogo('dialogo-aviso');
}

/** Vincula una imagen local y muestra el isotipo del HTML cuando no puede cargarse. */
function asignarImagenLocal(elementoImagen, productoSeleccionado) {
  elementoImagen.parentElement.classList.remove('imagen-fallida');
  elementoImagen.alt = productoSeleccionado.nombre;
  elementoImagen.addEventListener('error', () => {
    elementoImagen.parentElement.classList.add('imagen-fallida');
  }, { once: true });
  elementoImagen.src = productoSeleccionado.imagen || 'recursos/imagenes/producto-sin-imagen.svg';
}

/** Actualiza la navegación definida en HTML a partir del perfil, sin crear estructura con cadenas. */
function representarNavegacion() {
  for (const identificadorContenedor of ['navegacion-principal', 'navegacion-inferior']) {
    const contenedorNavegacion = obtenerElemento(identificadorContenedor);
    contenedorNavegacion.replaceChildren();
    OPCIONES_NAVEGACION[estadoAplicacion.perfilActual].forEach(opcionNavegacion => {
      const botonNavegacion = clonarPlantilla('plantilla-navegacion');
      botonNavegacion.dataset.vista = opcionNavegacion.vista;
      botonNavegacion.querySelector('span').textContent = opcionNavegacion.etiqueta;
      botonNavegacion.querySelector('use').setAttribute('href', `#simbolo-${opcionNavegacion.simbolo}`);
      botonNavegacion.setAttribute('aria-label', opcionNavegacion.etiqueta);
      if (vistaActual === opcionNavegacion.vista) botonNavegacion.setAttribute('aria-current', 'page');
      contenedorNavegacion.append(botonNavegacion);
    });
  }
  document.querySelectorAll('[data-selector-perfil]').forEach(selectorPerfil => {
    selectorPerfil.value = estadoAplicacion.perfilActual;
  });
  const usuarioActual = obtenerUsuarioActual();
  obtenerElemento('nombre-cabecera').textContent = usuarioActual.nombre;
  obtenerElemento('perfil-cabecera').textContent = estadoAplicacion.perfilActual;
  obtenerElemento('iniciales-perfil').textContent = usuarioActual.nombre.split(' ')
    .slice(0, 2).map(parteNombre => parteNombre[0]).join('').toUpperCase();
}

/** Cambia una pantalla permitida al perfil. Recibe su nombre y conserva búsqueda y carrito. */
function navegarAVista(nombreVista, actualizarDireccion = true) {
  const vistasPermitidas = OPCIONES_NAVEGACION[estadoAplicacion.perfilActual].map(opcion => opcion.vista);
  if (estadoAplicacion.perfilActual !== 'Estudiante') vistasPermitidas.push('perfil', 'calificaciones', 'mensajes');
  if (!vistasPermitidas.includes(nombreVista)) nombreVista = vistasPermitidas[0];
  vistaActual = nombreVista;
  const identificadorPantalla = ['catalogo', 'favoritos'].includes(nombreVista)
    ? 'catalogo' : nombreVista === 'historial' ? 'pedidos' : nombreVista;
  document.querySelectorAll('[data-pantalla]').forEach(pantalla => {
    pantalla.hidden = pantalla.id !== `vista-${identificadorPantalla}`;
  });
  const mostrarCarrito = estadoAplicacion.perfilActual === 'Estudiante' && ['catalogo', 'favoritos'].includes(nombreVista);
  obtenerElemento('distribucion-principal').classList.toggle('con-carrito', mostrarCarrito);
  obtenerElemento('ubicacion-carrito').hidden = !mostrarCarrito;
  document.querySelectorAll('[data-accion="abrir-carrito"]').forEach(botonCarrito => {
    botonCarrito.hidden = estadoAplicacion.perfilActual !== 'Estudiante';
  });
  obtenerElemento('titulo-catalogo').textContent = nombreVista === 'favoritos' ? 'Favoritos' : 'Menú de hoy';
  if (actualizarDireccion) {
    // Bajo file:// algunos navegadores bloquean replaceState con origen nulo.
    try { history.replaceState(null, '', `#${nombreVista}`); } catch { /* la vista se dibuja igual */ }
  }
  representarNavegacion();
  representarPantallaActual();
}

function manejarCambioDePerfil(perfilSeleccionado) {
  cerrarDialogoActual();
  estadoAplicacion.perfilActual = perfilSeleccionado;
  estadoAplicacion.identificadorUsuario = estadoAplicacion.usuarios.find(usuario =>
    usuario.perfil === perfilSeleccionado && usuario.activo
  )?.identificador || USUARIOS_INICIALES.find(usuario => usuario.perfil === perfilSeleccionado).identificador;
  estadoAplicacion.sesionSimulada = false;
  pedidoRelacionadoConChat = null;
  guardarEstadoDeAplicacion();
  navegarAVista(OPCIONES_NAVEGACION[perfilSeleccionado][0].vista);
}

function representarCategorias() {
  const contenedorCategorias = obtenerElemento('lista-categorias');
  contenedorCategorias.replaceChildren();
  ['Todo', ...estadoAplicacion.categorias].forEach(nombreCategoria => {
    const botonCategoria = clonarPlantilla('plantilla-categoria');
    botonCategoria.querySelector('span').textContent = nombreCategoria;
    botonCategoria.setAttribute('aria-selected', String(categoriaSeleccionada === nombreCategoria));
    botonCategoria.tabIndex = categoriaSeleccionada === nombreCategoria ? 0 : -1;
    botonCategoria.addEventListener('click', () => {
      categoriaSeleccionada = nombreCategoria;
      representarCategorias();
      representarCatalogo();
      const categoriasRepresentadas = [...contenedorCategorias.querySelectorAll('button')];
      categoriasRepresentadas.find(boton => boton.getAttribute('aria-selected') === 'true')?.focus();
    });
    contenedorCategorias.append(botonCategoria);
  });
}

function representarCatalogo() {
  const terminoBusqueda = obtenerElemento('busqueda-productos').value.trim().toLocaleLowerCase('es');
  const productosFiltrados = estadoAplicacion.productos.filter(producto =>
    (categoriaSeleccionada === 'Todo' || producto.categoria === categoriaSeleccionada)
    && producto.nombre.toLocaleLowerCase('es').includes(terminoBusqueda)
    && (vistaActual !== 'favoritos' || estadoAplicacion.favoritos.includes(producto.identificador))
  );
  const contenedorProductos = obtenerElemento('catalogo-productos');
  contenedorProductos.replaceChildren();
  obtenerElemento('cantidad-resultados').textContent = `${productosFiltrados.length} productos`;
  obtenerElemento('titulo-productos').textContent = categoriaSeleccionada === 'Todo' ? 'Productos' : categoriaSeleccionada;
  obtenerElemento('catalogo-vacio').hidden = productosFiltrados.length > 0;
  productosFiltrados.forEach(producto => {
    const tarjetaProducto = clonarPlantilla('plantilla-producto');
    asignarImagenLocal(tarjetaProducto.querySelector('img'), producto);
    tarjetaProducto.querySelector('.tarjeta-producto__nombre').textContent = producto.nombre;
    tarjetaProducto.querySelector('.tarjeta-producto__descripcion').textContent = producto.descripcion;
    tarjetaProducto.querySelector('.tarjeta-producto__tiempo span').textContent = producto.preparacion;
    tarjetaProducto.querySelector('.precio-producto').textContent = `${FORMATO_MONEDA.format(producto.precio)} MXN`;
    tarjetaProducto.querySelectorAll('[data-detalle]').forEach(botonDetalle => {
      botonDetalle.setAttribute('aria-label', `Ver ${producto.nombre}`);
      botonDetalle.addEventListener('click', () => mostrarDetalleDelProducto(producto.identificador));
    });
    const botonFavorito = tarjetaProducto.querySelector('[data-favorito]');
    botonFavorito.setAttribute('aria-label', `Favorito: ${producto.nombre}`);
    botonFavorito.setAttribute('aria-pressed', String(estadoAplicacion.favoritos.includes(producto.identificador)));
    botonFavorito.addEventListener('click', () => {
      const esFavorito = estadoAplicacion.favoritos.includes(producto.identificador);
      estadoAplicacion.favoritos = esFavorito
        ? estadoAplicacion.favoritos.filter(identificador => identificador !== producto.identificador)
        : [...estadoAplicacion.favoritos, producto.identificador];
      guardarEstadoDeAplicacion();
      if (vistaActual === 'favoritos') representarCatalogo();
      else botonFavorito.setAttribute('aria-pressed', String(!esFavorito));
    });
    const botonAgregar = tarjetaProducto.querySelector('[data-agregar]');
    botonAgregar.disabled = !producto.disponible;
    botonAgregar.setAttribute('aria-label', `Agregar ${producto.nombre}`);
    if (!producto.disponible) botonAgregar.textContent = 'Agotado';
    botonAgregar.addEventListener('click', () => agregarProductoAlCarrito(producto.identificador, 1));
    contenedorProductos.append(tarjetaProducto);
  });
}

function mostrarDetalleDelProducto(identificadorProducto) {
  const productoSeleccionado = estadoAplicacion.productos.find(producto => producto.identificador === identificadorProducto);
  if (!productoSeleccionado) return;
  identificadorProductoSeleccionado = identificadorProducto;
  asignarImagenLocal(obtenerElemento('imagen-detalle-producto'), productoSeleccionado);
  obtenerElemento('nombre-detalle-producto').textContent = productoSeleccionado.nombre;
  obtenerElemento('descripcion-detalle-producto').textContent = productoSeleccionado.descripcion;
  obtenerElemento('tiempo-detalle-producto').textContent = `Preparación estimada: ${productoSeleccionado.preparacion}`;
  obtenerElemento('agregar-desde-detalle').textContent = productoSeleccionado.disponible
    ? `Agregar · ${FORMATO_MONEDA.format(productoSeleccionado.precio)}` : 'Producto agotado';
  obtenerElemento('agregar-desde-detalle').disabled = !productoSeleccionado.disponible;
  abrirDialogo('dialogo-producto');
}

function obtenerResumenDelCarrito() {
  return calcularResumenDelCarrito(estadoAplicacion.productos, estadoAplicacion.carrito,
    estadoAplicacion.modalidadEntrega, COSTO_ENTREGA_DEMOSTRACION);
}

/** Ajusta el carrito compartido y persiste el cambio. Recibe identificador y variación entera. */
function agregarProductoAlCarrito(identificadorProducto, variacionCantidad) {
  if (!modificarCantidadDelProducto(estadoAplicacion, identificadorProducto, variacionCantidad)) {
    mostrarNotificacion('Producto no disponible');
    return;
  }
  guardarEstadoDeAplicacion();
  representarCarrito();
  if (variacionCantidad > 0) mostrarNotificacion('Producto agregado al carrito');
}

function representarCarrito() {
  const resumenCarrito = obtenerResumenDelCarrito();
  document.querySelectorAll('[data-cantidad-carrito]').forEach(indicadorCantidad => {
    indicadorCantidad.textContent = resumenCarrito.cantidadProductos;
  });
  obtenerElemento('subtotal-carrito').textContent = FORMATO_MONEDA.format(resumenCarrito.subtotalPedido);
  obtenerElemento('envio-carrito').textContent = FORMATO_MONEDA.format(resumenCarrito.costoEnvio);
  obtenerElemento('total-carrito').textContent = FORMATO_MONEDA.format(resumenCarrito.totalPedido);
  obtenerElemento('total-flotante').textContent = FORMATO_MONEDA.format(resumenCarrito.totalPedido);
  obtenerElemento('continuar-pedido').disabled = !resumenCarrito.cantidadProductos;
  obtenerElemento('carrito-vacio').hidden = !!resumenCarrito.cantidadProductos;
  obtenerElemento('punto-entrega').value = estadoAplicacion.puntoEntrega;
  obtenerElemento('punto-entrega').hidden = estadoAplicacion.modalidadEntrega !== 'entrega';
  obtenerElemento('indicacion-recogida').hidden = estadoAplicacion.modalidadEntrega !== 'recogida';
  obtenerElemento('etiqueta-punto-entrega').hidden = estadoAplicacion.modalidadEntrega !== 'entrega';
  document.querySelectorAll('[data-modalidad]').forEach(botonModalidad => {
    const estaSeleccionado = botonModalidad.dataset.modalidad === estadoAplicacion.modalidadEntrega;
    botonModalidad.classList.toggle('seleccionado', estaSeleccionado);
    botonModalidad.setAttribute('aria-pressed', String(estaSeleccionado));
  });
  const contenedorCarrito = obtenerElemento('productos-carrito');
  contenedorCarrito.replaceChildren();
  resumenCarrito.lineasCarrito.forEach(lineaCarrito => {
    const elementoLinea = clonarPlantilla('plantilla-linea-carrito');
    asignarImagenLocal(elementoLinea.querySelector('img'), lineaCarrito);
    elementoLinea.querySelector('h3').textContent = lineaCarrito.nombre;
    elementoLinea.querySelector('strong').textContent = FORMATO_MONEDA.format(lineaCarrito.importe);
    elementoLinea.querySelector('.selector-cantidad span').textContent = lineaCarrito.cantidad;
    const botonQuitar = elementoLinea.querySelector('[data-quitar]');
    const botonSumar = elementoLinea.querySelector('[data-sumar]');
    botonQuitar.setAttribute('aria-label', `Quitar una unidad de ${lineaCarrito.nombre}`);
    botonSumar.setAttribute('aria-label', `Añadir una unidad de ${lineaCarrito.nombre}`);
    botonQuitar.addEventListener('click', () => agregarProductoAlCarrito(lineaCarrito.identificador, -1));
    botonSumar.addEventListener('click', () => agregarProductoAlCarrito(lineaCarrito.identificador, 1));
    contenedorCarrito.append(elementoLinea);
  });
}

function abrirCarritoMovil() {
  obtenerElemento('contenido-dialogo-carrito').append(obtenerElemento('panel-carrito'));
  abrirDialogo('dialogo-carrito');
}

function mostrarConfirmacionDelPedido() {
  const resumenCarrito = obtenerResumenDelCarrito();
  if (!resumenCarrito.cantidadProductos) return;
  obtenerElemento('resumen-entrega').textContent = estadoAplicacion.modalidadEntrega === 'entrega'
    ? `Entrega dentro del campus\n${estadoAplicacion.puntoEntrega}` : 'Recogida en cafetería';
  const contenedorResumen = obtenerElemento('resumen-productos');
  contenedorResumen.replaceChildren();
  resumenCarrito.lineasCarrito.forEach(lineaCarrito => {
    const elementoResumen = clonarPlantilla('plantilla-resumen-producto');
    elementoResumen.querySelector('span').textContent = `${lineaCarrito.cantidad} × ${lineaCarrito.nombre}`;
    elementoResumen.querySelector('strong').textContent = FORMATO_MONEDA.format(lineaCarrito.importe);
    contenedorResumen.append(elementoResumen);
  });
  obtenerElemento('total-confirmacion').textContent = `${FORMATO_MONEDA.format(resumenCarrito.totalPedido)} MXN`;
  abrirDialogo('dialogo-confirmacion');
}

/**
 * Confirma una compra simulada a partir de los importes y productos vigentes.
 * No recibe parámetros. Guarda el pedido, vacía el carrito y abre seguimiento.
 * No envía datos a cafetería ni registra pagos reales.
 */
function confirmarPedido() {
  const resumenCarrito = obtenerResumenDelCarrito();
  if (!resumenCarrito.cantidadProductos) return;
  const usuarioActual = obtenerUsuarioActual();
  estadoAplicacion.pedidos.unshift({
    identificador: `BD-${Date.now().toString(36).toUpperCase()}`,
    identificadorEstudiante: usuarioActual.identificador,
    nombreEstudiante: usuarioActual.nombre,
    modalidad: estadoAplicacion.modalidadEntrega,
    puntoEntrega: estadoAplicacion.modalidadEntrega === 'entrega' ? estadoAplicacion.puntoEntrega : 'Cafetería del campus',
    total: resumenCarrito.totalPedido,
    lineas: resumenCarrito.lineasCarrito.map(lineaCarrito => ({ nombre: lineaCarrito.nombre, cantidad: lineaCarrito.cantidad, precio: lineaCarrito.precio })),
    resumenProductos: resumenCarrito.lineasCarrito.map(lineaCarrito => `${lineaCarrito.cantidad} × ${lineaCarrito.nombre}`).join(', '),
    estado: 'pendiente',
    fecha: new Date().toISOString(),
    repartidorAsignado: null,
    repartidoresQueRechazaron: [],
    calificacion: null,
  });
  estadoAplicacion.carrito = {};
  guardarEstadoDeAplicacion();
  cerrarDialogoActual();
  representarCarrito();
  navegarAVista('pedidos');
  mostrarNotificacion('Pedido enviado · pendiente de confirmación');
}

function obtenerPedidosDelPerfil() {
  const usuarioActual = obtenerUsuarioActual();
  return estadoAplicacion.pedidos.filter(pedido => {
    if (estadoAplicacion.perfilActual === 'Estudiante') return pedido.identificadorEstudiante === usuarioActual.identificador;
    if (estadoAplicacion.perfilActual !== 'Repartidor') return true;
    if (pedido.modalidad !== 'entrega') return false;
    if (pedido.repartidorAsignado) return pedido.repartidorAsignado === usuarioActual.identificador;
    return estadoAplicacion.disponibilidadRepartidor && ['preparacion', 'listo'].includes(pedido.estado)
      && !pedido.repartidoresQueRechazaron.includes(usuarioActual.identificador);
  });
}

function representarPedidos() {
  const esRepartidor = estadoAplicacion.perfilActual === 'Repartidor';
  obtenerElemento('titulo-pedidos').textContent = vistaActual === 'historial'
    ? 'Historial de entregas' : esRepartidor ? 'Entregas' : estadoAplicacion.perfilActual === 'Estudiante' ? 'Mis pedidos' : 'Pedidos';
  obtenerElemento('disponibilidad-repartidor').hidden = !esRepartidor;
  obtenerElemento('disponibilidad-repartidor').textContent = estadoAplicacion.disponibilidadRepartidor ? '● Disponible' : 'No disponible';
  obtenerElemento('disponibilidad-repartidor').setAttribute('aria-pressed', String(estadoAplicacion.disponibilidadRepartidor));
  const filtroEstado = obtenerElemento('filtro-pedidos').value;
  const pedidosFiltrados = obtenerPedidosDelPerfil().filter(pedido =>
    (filtroEstado === 'todos' || pedido.estado === filtroEstado)
    && (vistaActual !== 'historial' || pedido.estado === 'entregado')
  );
  const contenedorPedidos = obtenerElemento('lista-pedidos');
  contenedorPedidos.replaceChildren();
  obtenerElemento('pedidos-vacios').hidden = !!pedidosFiltrados.length;
  pedidosFiltrados.forEach(pedido => {
    const tarjetaPedido = clonarPlantilla('plantilla-pedido');
    tarjetaPedido.querySelector('h2').textContent = `Pedido #${pedido.identificador}`;
    const insigniaEstado = tarjetaPedido.querySelector('.estado-pedido');
    insigniaEstado.textContent = describirEstadoDelPedido(pedido, ESTADOS_PEDIDO);
    insigniaEstado.classList.toggle('insignia--pendiente', pedido.estado === 'pendiente');
    insigniaEstado.classList.toggle('insignia--correcta', pedido.estado === 'entregado');
    insigniaEstado.classList.toggle('insignia--rechazado', pedido.estado === 'rechazado');
    tarjetaPedido.querySelector('.pedido__productos').textContent = pedido.resumenProductos;
    tarjetaPedido.querySelector('.pedido__entrega').textContent = `${pedido.nombreEstudiante} · ${pedido.modalidad === 'entrega' ? 'Delivery' : 'Pick-up'} · ${pedido.puntoEntrega}`;
    tarjetaPedido.querySelector('.pedido__total').textContent = `${FORMATO_MONEDA.format(pedido.total)} MXN`;
    tarjetaPedido.querySelector('.pedido__fecha').textContent = pedido.fecha
      ? FORMATO_FECHA.format(new Date(pedido.fecha)) : 'Pedido importado · fecha original no disponible';
    const progresoPedido = tarjetaPedido.querySelector('progress');
    progresoPedido.value = Math.max(0, SECUENCIA_ESTADOS.indexOf(pedido.estado));
    progresoPedido.setAttribute('aria-label', describirEstadoDelPedido(pedido, ESTADOS_PEDIDO));
    progresoPedido.hidden = pedido.estado === 'rechazado';
    tarjetaPedido.querySelector('.pedido__pago').textContent = pedido.estado === 'entregado'
      ? 'Entrega y pago en efectivo registrados en la simulación.'
      : pedido.estado === 'rechazado' ? 'Pedido rechazado · sin cobro.' : 'Pago en efectivo al recibir o recoger.';
    configurarAccionesDelPedido(tarjetaPedido, pedido);
    contenedorPedidos.append(tarjetaPedido);
  });
}

function configurarAccionesDelPedido(tarjetaPedido, pedidoSeleccionado) {
  const siguienteEstado = obtenerSiguienteEstadoDelPedido(pedidoSeleccionado, estadoAplicacion.perfilActual);
  const botonAvanzar = tarjetaPedido.querySelector('[data-avanzar-pedido]');
  botonAvanzar.hidden = !siguienteEstado;
  botonAvanzar.textContent = siguienteEstado === 'entregado' ? 'Confirmar entrega y pago en efectivo'
    : siguienteEstado === 'preparacion' ? 'Aceptar y preparar' : siguienteEstado === 'listo'
      ? pedidoSeleccionado.modalidad === 'recogida' ? 'Marcar listo para recoger' : 'Marcar listo para reparto' : 'Iniciar entrega';
  botonAvanzar.addEventListener('click', () => {
    const aplicarEstado = () => {
      pedidoSeleccionado.estado = siguienteEstado;
      guardarEstadoDeAplicacion();
      representarPedidos();
      mostrarNotificacion(describirEstadoDelPedido(pedidoSeleccionado, ESTADOS_PEDIDO));
    };
    if (siguienteEstado === 'entregado') {
      mostrarAviso('Confirmar entrega', 'Esta acción registra la entrega y la recepción del efectivo en la simulación.', aplicarEstado);
    } else aplicarEstado();
  });
  const esOperador = ['Cafetería', 'Administrador'].includes(estadoAplicacion.perfilActual);
  const botonRechazar = tarjetaPedido.querySelector('[data-rechazar-pedido]');
  botonRechazar.hidden = !(esOperador && pedidoSeleccionado.estado === 'pendiente');
  botonRechazar.addEventListener('click', () => mostrarAviso('Rechazar pedido', 'El pedido se marcará como rechazado, sin cobro.', () => {
    pedidoSeleccionado.estado = 'rechazado';
    guardarEstadoDeAplicacion();
    representarPedidos();
    mostrarNotificacion('Pedido rechazado');
  }));
  const puedeAsignarse = estadoAplicacion.perfilActual === 'Repartidor' && !pedidoSeleccionado.repartidorAsignado
    && estadoAplicacion.disponibilidadRepartidor && ['preparacion', 'listo'].includes(pedidoSeleccionado.estado);
  const botonAceptarEntrega = tarjetaPedido.querySelector('[data-aceptar-entrega]');
  const botonRechazarEntrega = tarjetaPedido.querySelector('[data-rechazar-entrega]');
  botonAceptarEntrega.hidden = !puedeAsignarse;
  botonRechazarEntrega.hidden = !puedeAsignarse;
  botonAceptarEntrega.addEventListener('click', () => {
    pedidoSeleccionado.repartidorAsignado = obtenerUsuarioActual().identificador;
    guardarEstadoDeAplicacion();
    representarPedidos();
    mostrarNotificacion('Entrega asignada');
  });
  botonRechazarEntrega.addEventListener('click', () => {
    pedidoSeleccionado.repartidoresQueRechazaron.push(obtenerUsuarioActual().identificador);
    guardarEstadoDeAplicacion();
    representarPedidos();
    mostrarNotificacion('Entrega rechazada por este repartidor');
  });
  tarjetaPedido.querySelector('[data-chat-pedido]').addEventListener('click', () => {
    pedidoRelacionadoConChat = pedidoSeleccionado.identificador;
    navegarAVista('mensajes');
  });
  const botonCalificar = tarjetaPedido.querySelector('[data-calificar-pedido]');
  botonCalificar.hidden = estadoAplicacion.perfilActual !== 'Estudiante' || pedidoSeleccionado.estado !== 'entregado';
  botonCalificar.textContent = pedidoSeleccionado.calificacion ? 'Editar calificación' : 'Calificar';
  botonCalificar.addEventListener('click', () => {
    identificadorPedidoCalificado = pedidoSeleccionado.identificador;
    obtenerElemento('estrellas-calificacion').value = pedidoSeleccionado.calificacion?.estrellas || '';
    obtenerElemento('resena-calificacion').value = pedidoSeleccionado.calificacion?.resena || '';
    abrirDialogo('dialogo-calificacion');
  });
}

function representarProductosAdministracion() {
  const cuerpoTabla = obtenerElemento('tabla-productos');
  cuerpoTabla.replaceChildren();
  estadoAplicacion.productos.forEach(producto => {
    const filaProducto = clonarPlantilla('plantilla-fila-producto');
    filaProducto.querySelector('.celda-nombre').textContent = producto.nombre;
    filaProducto.querySelector('.celda-categoria').textContent = producto.categoria;
    filaProducto.querySelector('.celda-precio').textContent = FORMATO_MONEDA.format(producto.precio);
    const botonDisponibilidad = filaProducto.querySelector('[data-alternar-producto]');
    botonDisponibilidad.textContent = producto.disponible ? 'Disponible' : 'Agotado';
    botonDisponibilidad.classList.add(producto.disponible ? 'insignia--correcta' : 'insignia--rechazado');
    botonDisponibilidad.setAttribute('aria-pressed', String(producto.disponible));
    botonDisponibilidad.setAttribute('aria-label', `Disponibilidad: ${producto.nombre}`);
    botonDisponibilidad.addEventListener('click', () => {
      producto.disponible = !producto.disponible;
      if (!producto.disponible) delete estadoAplicacion.carrito[producto.identificador];
      guardarEstadoDeAplicacion();
      representarProductosAdministracion();
      representarCarrito();
    });
    filaProducto.querySelector('[data-editar-producto]').addEventListener('click', () => abrirFormularioProducto(producto));
    filaProducto.querySelector('[data-eliminar-producto]').addEventListener('click', () => {
      mostrarAviso('Eliminar producto', `Se eliminará ${producto.nombre} del catálogo. Los pedidos anteriores conservarán su resumen.`, () => {
        estadoAplicacion.productos = estadoAplicacion.productos.filter(productoActual => productoActual.identificador !== producto.identificador);
        delete estadoAplicacion.carrito[producto.identificador];
        estadoAplicacion.favoritos = estadoAplicacion.favoritos.filter(identificador => identificador !== producto.identificador);
        guardarEstadoDeAplicacion();
        representarProductosAdministracion();
        representarCarrito();
        mostrarNotificacion('Producto eliminado');
      });
    });
    cuerpoTabla.append(filaProducto);
  });
  representarCategoriasAdministracion();
}

function representarCategoriasAdministracion() {
  const contenedorCategorias = obtenerElemento('categorias-administracion');
  contenedorCategorias.replaceChildren();
  estadoAplicacion.categorias.forEach(categoria => {
    const botonCategoria = clonarPlantilla('plantilla-categoria-administracion');
    botonCategoria.textContent = `${categoria} · Eliminar`;
    botonCategoria.addEventListener('click', () => {
      if (estadoAplicacion.productos.some(producto => producto.categoria === categoria)) {
        mostrarNotificacion('Categoría en uso. Reasigna o elimina sus productos antes de eliminarla.');
        return;
      }
      mostrarAviso('Eliminar categoría', `Se eliminará la categoría ${categoria}.`, () => {
        estadoAplicacion.categorias = estadoAplicacion.categorias.filter(nombreCategoria => nombreCategoria !== categoria);
        guardarEstadoDeAplicacion();
        representarCategoriasAdministracion();
      });
    });
    contenedorCategorias.append(botonCategoria);
  });
}

function abrirFormularioProducto(productoSeleccionado = null) {
  identificadorProductoEnEdicion = productoSeleccionado?.identificador ?? null;
  obtenerElemento('formulario-producto').reset();
  obtenerElemento('titulo-editar-producto').textContent = productoSeleccionado ? 'Editar producto' : 'Crear producto';
  const selectorCategoria = obtenerElemento('categoria-producto');
  selectorCategoria.replaceChildren();
  estadoAplicacion.categorias.forEach(categoria => selectorCategoria.add(new Option(categoria, categoria)));
  if (productoSeleccionado) {
    obtenerElemento('nombre-producto').value = productoSeleccionado.nombre;
    obtenerElemento('descripcion-producto').value = productoSeleccionado.descripcion;
    obtenerElemento('precio-producto').value = productoSeleccionado.precio;
    obtenerElemento('categoria-producto').value = productoSeleccionado.categoria;
    obtenerElemento('preparacion-producto').value = productoSeleccionado.preparacion;
    obtenerElemento('disponibilidad-producto').checked = productoSeleccionado.disponible;
  }
  abrirDialogo('dialogo-editar-producto');
}

function manejarEnvioDelFormularioProducto(eventoFormulario) {
  eventoFormulario.preventDefault();
  const nombreProducto = obtenerElemento('nombre-producto').value.trim();
  const descripcionProducto = obtenerElemento('descripcion-producto').value.trim();
  const preparacionProducto = obtenerElemento('preparacion-producto').value.trim();
  if (!nombreProducto || !descripcionProducto || !preparacionProducto) {
    mostrarNotificacion('Completa los campos con texto válido.');
    return;
  }
  const productoAnterior = estadoAplicacion.productos.find(producto => producto.identificador === identificadorProductoEnEdicion);
  const productoGuardado = {
    identificador: identificadorProductoEnEdicion ?? Date.now(),
    nombre: nombreProducto,
    descripcion: descripcionProducto,
    precio: Number(obtenerElemento('precio-producto').value),
    categoria: obtenerElemento('categoria-producto').value,
    preparacion: preparacionProducto,
    disponible: obtenerElemento('disponibilidad-producto').checked,
    imagen: productoAnterior?.imagen || 'recursos/imagenes/producto-sin-imagen.svg',
  };
  if (productoAnterior) Object.assign(productoAnterior, productoGuardado);
  else estadoAplicacion.productos.push(productoGuardado);
  if (!productoGuardado.disponible) delete estadoAplicacion.carrito[productoGuardado.identificador];
  guardarEstadoDeAplicacion();
  cerrarDialogoActual();
  representarProductosAdministracion();
  representarCarrito();
  mostrarNotificacion('Producto guardado');
}

function representarUsuarios() {
  const filtroPerfil = obtenerElemento('filtro-usuarios').value;
  const cuerpoTabla = obtenerElemento('tabla-usuarios');
  cuerpoTabla.replaceChildren();
  estadoAplicacion.usuarios.filter(usuario => filtroPerfil === 'todos' || usuario.perfil === filtroPerfil).forEach(usuario => {
    const filaUsuario = clonarPlantilla('plantilla-fila-usuario');
    filaUsuario.querySelector('.celda-nombre').textContent = usuario.nombre;
    filaUsuario.querySelector('.celda-correo').textContent = usuario.correo;
    filaUsuario.querySelector('.celda-perfil').textContent = usuario.perfil;
    filaUsuario.querySelector('.celda-estado').textContent = usuario.activo ? 'Activo' : 'Desactivado';
    const botonEstado = filaUsuario.querySelector('[data-alternar-usuario]');
    botonEstado.textContent = usuario.activo ? 'Desactivar' : 'Activar';
    botonEstado.disabled = usuario.identificador === obtenerUsuarioActual().identificador;
    botonEstado.addEventListener('click', () => {
      usuario.activo = !usuario.activo;
      guardarEstadoDeAplicacion();
      representarUsuarios();
    });
    cuerpoTabla.append(filaUsuario);
  });
}

function representarIndicadores() {
  const indicadoresPedidos = calcularIndicadoresDePedidos(estadoAplicacion.pedidos);
  document.querySelectorAll('[data-indicador]').forEach(elementoIndicador => {
    const nombreIndicador = elementoIndicador.dataset.indicador;
    elementoIndicador.textContent = nombreIndicador === 'ventas'
      ? FORMATO_MONEDA.format(indicadoresPedidos.ventas) : indicadoresPedidos[nombreIndicador];
  });
  const contenedorReporte = obtenerElemento('reporte-estados');
  contenedorReporte.replaceChildren();
  Object.entries(ESTADOS_PEDIDO).forEach(([codigoEstado, etiquetaEstado]) => {
    const cantidadPedidos = estadoAplicacion.pedidos.filter(pedido => pedido.estado === codigoEstado).length;
    const lineaReporte = clonarPlantilla('plantilla-estado-reporte');
    lineaReporte.querySelector('span').textContent = etiquetaEstado;
    lineaReporte.querySelector('strong').textContent = cantidadPedidos;
    lineaReporte.querySelector('meter').max = Math.max(1, estadoAplicacion.pedidos.length);
    lineaReporte.querySelector('meter').value = cantidadPedidos;
    lineaReporte.querySelector('meter').setAttribute('aria-label', `${etiquetaEstado}: ${cantidadPedidos} de ${estadoAplicacion.pedidos.length} pedidos`);
    contenedorReporte.append(lineaReporte);
  });
}

function representarMensajes() {
  const contenedorMensajes = obtenerElemento('lista-mensajes');
  contenedorMensajes.replaceChildren();
  const mensajesFiltrados = estadoAplicacion.mensajes.filter(mensaje =>
    !pedidoRelacionadoConChat || mensaje.pedidoRelacionado === pedidoRelacionadoConChat
  );
  if (!mensajesFiltrados.length) {
    const estadoVacio = clonarPlantilla('plantilla-mensaje');
    estadoVacio.querySelector('p').textContent = pedidoRelacionadoConChat
      ? `Pedido ${pedidoRelacionadoConChat} · sin mensajes` : 'Sin mensajes';
    estadoVacio.querySelector('time').remove();
    contenedorMensajes.append(estadoVacio);
  }
  mensajesFiltrados.forEach(mensaje => {
    const elementoMensaje = clonarPlantilla('plantilla-mensaje');
    elementoMensaje.classList.toggle('burbuja-mensaje--propia', mensaje.esPropio);
    elementoMensaje.querySelector('p').textContent = mensaje.texto;
    elementoMensaje.querySelector('time').dateTime = mensaje.fecha;
    elementoMensaje.querySelector('time').textContent = FORMATO_FECHA.format(new Date(mensaje.fecha));
    contenedorMensajes.append(elementoMensaje);
  });
  contenedorMensajes.scrollTop = contenedorMensajes.scrollHeight;
}

function representarCalificaciones() {
  const contenedorCalificaciones = obtenerElemento('lista-calificaciones');
  contenedorCalificaciones.replaceChildren();
  const pedidosCalificados = obtenerPedidosDelPerfil().filter(pedido => pedido.calificacion);
  if (!pedidosCalificados.length) {
    const tarjetaVacia = clonarPlantilla('plantilla-calificacion');
    tarjetaVacia.querySelector('h2').textContent = 'Sin calificaciones';
    tarjetaVacia.querySelector('p').textContent = 'Las calificaciones de pedidos entregados aparecerán aquí.';
    contenedorCalificaciones.append(tarjetaVacia);
  }
  pedidosCalificados.forEach(pedido => {
    const tarjetaCalificacion = clonarPlantilla('plantilla-calificacion');
    tarjetaCalificacion.querySelector('h2').textContent = `Pedido ${pedido.identificador}`;
    tarjetaCalificacion.querySelector('strong').textContent = `${pedido.calificacion.estrellas}/5`;
    tarjetaCalificacion.querySelector('p').textContent = pedido.calificacion.resena || 'Sin reseña';
    tarjetaCalificacion.querySelector('time').dateTime = pedido.calificacion.fecha;
    tarjetaCalificacion.querySelector('time').textContent = FORMATO_FECHA.format(new Date(pedido.calificacion.fecha));
    contenedorCalificaciones.append(tarjetaCalificacion);
  });
}

function representarPantallaActual() {
  if (['catalogo', 'favoritos'].includes(vistaActual)) { representarCategorias(); representarCatalogo(); }
  if (['pedidos', 'historial'].includes(vistaActual)) representarPedidos();
  if (vistaActual === 'productos') representarProductosAdministracion();
  if (vistaActual === 'usuarios') representarUsuarios();
  if (vistaActual === 'mensajes') representarMensajes();
  if (['panel', 'reportes'].includes(vistaActual)) representarIndicadores();
  if (vistaActual === 'calificaciones') representarCalificaciones();
  if (vistaActual === 'perfil') {
    obtenerElemento('nombre-estudiante').value = obtenerUsuarioActual().nombre;
    obtenerElemento('estado-sesion').textContent = estadoAplicacion.sesionSimulada ? 'Sesión simulada en este navegador.' : 'Perfil de demostración · sin sesión real.';
  }
}

function actualizarFormularioDeAcceso() {
  const operacionSeleccionada = obtenerElemento('operacion-acceso').value;
  obtenerElemento('etiqueta-nombre-registro').hidden = operacionSeleccionada !== 'registro';
  obtenerElemento('nombre-registro').required = operacionSeleccionada === 'registro';
  const requiereContrasena = ['inicio', 'registro'].includes(operacionSeleccionada);
  obtenerElemento('etiqueta-contrasena').hidden = !requiereContrasena;
  obtenerElemento('contrasena-acceso').required = requiereContrasena;
  obtenerElemento('etiqueta-codigo').hidden = operacionSeleccionada !== 'verificacion';
  obtenerElemento('codigo-verificacion').required = operacionSeleccionada === 'verificacion';
  obtenerElemento('error-acceso').textContent = '';
}

/** Valida únicamente el dominio de demostración. Recibe el correo y devuelve un booleano. */
function validarCorreoInstitucional(correoInstitucional) {
  const partesCorreo = correoInstitucional.toLowerCase().split('@');
  return partesCorreo.length === 2 && partesCorreo[0].length > 0
    && partesCorreo[1] === DOMINIO_INSTITUCIONAL_DEMOSTRACION;
}

function manejarEnvioDelFormularioDeAcceso(eventoFormulario) {
  eventoFormulario.preventDefault();
  const correoInstitucional = obtenerElemento('correo-institucional').value.trim().toLowerCase();
  const operacionSeleccionada = obtenerElemento('operacion-acceso').value;
  const elementoError = obtenerElemento('error-acceso');
  if (!validarCorreoInstitucional(correoInstitucional)) {
    elementoError.textContent = 'Correo institucional no válido para el dominio de demostración.';
    return;
  }
  const usuarioRegistrado = estadoAplicacion.usuarios.find(usuario => usuario.correo === correoInstitucional);
  if (usuarioRegistrado && !usuarioRegistrado.activo) {
    elementoError.textContent = 'Cuenta de prueba desactivada.';
    return;
  }
  if (operacionSeleccionada === 'recuperacion') {
    mostrarAviso('Recuperación simulada', 'No se envió un correo ni se modificó una contraseña. El prototipo no almacena credenciales.');
    return;
  }
  if (operacionSeleccionada === 'registro') {
    if (usuarioRegistrado) { elementoError.textContent = 'Correo ya registrado en este navegador.'; return; }
    const nombreRegistro = obtenerElemento('nombre-registro').value.trim();
    if (!nombreRegistro) { elementoError.textContent = 'Nombre requerido.'; return; }
    estadoAplicacion.usuarios.push({
      identificador: `estudiante-${Date.now()}`, nombre: nombreRegistro, correo: correoInstitucional,
      perfil: 'Estudiante', activo: true, verificado: false,
    });
    guardarEstadoDeAplicacion();
    obtenerElemento('operacion-acceso').value = 'verificacion';
    actualizarFormularioDeAcceso();
    mostrarNotificacion('Registro local creado · verificación de prueba pendiente');
    return;
  }
  if (!usuarioRegistrado) { elementoError.textContent = 'Cuenta no registrada en este navegador.'; return; }
  if (operacionSeleccionada === 'verificacion') {
    if (obtenerElemento('codigo-verificacion').value !== '123456') {
      elementoError.textContent = 'Código de prueba incorrecto.';
      return;
    }
    usuarioRegistrado.verificado = true;
  } else if (usuarioRegistrado.verificado === false) {
    elementoError.textContent = 'Verificación de correo pendiente. Selecciona Verificar correo.';
    return;
  }
  estadoAplicacion.identificadorUsuario = usuarioRegistrado.identificador;
  estadoAplicacion.perfilActual = usuarioRegistrado.perfil;
  estadoAplicacion.sesionSimulada = true;
  guardarEstadoDeAplicacion();
  obtenerElemento('contrasena-acceso').value = '';
  cerrarDialogoActual();
  navegarAVista('perfil');
  mostrarNotificacion('Sesión simulada iniciada');
}

/** Genera un CSV local a partir de pedidos, sin transferir información fuera del navegador. */
function descargarReporteDePedidos() {
  const convertirCeldaCsv = contenidoCelda => {
    const textoCelda = String(contenidoCelda ?? '');
    const textoSeguro = /^[=+\-@\t\r]/.test(textoCelda) ? `'${textoCelda}` : textoCelda;
    return `\"${textoSeguro.replace(/\"/g, '\"\"')}\"`;
  };
  const filasReporte = [['Pedido', 'Estudiante', 'Modalidad', 'Total MXN', 'Estado', 'Fecha'],
    ...estadoAplicacion.pedidos.map(pedido => [
      pedido.identificador, pedido.nombreEstudiante, pedido.modalidad, pedido.total,
      describirEstadoDelPedido(pedido, ESTADOS_PEDIDO), pedido.fecha || 'No disponible',
    ])];
  const archivoReporte = new Blob(['\ufeff' + filasReporte.map(fila => fila.map(convertirCeldaCsv).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const direccionArchivo = URL.createObjectURL(archivoReporte);
  const enlaceDescarga = document.createElement('a');
  enlaceDescarga.href = direccionArchivo;
  enlaceDescarga.download = 'bison-reporte-pedidos.csv';
  enlaceDescarga.click();
  window.setTimeout(() => URL.revokeObjectURL(direccionArchivo), 1000);
  mostrarNotificacion('Reporte CSV generado');
}

function registrarEventosDeNavegacion() {
  document.addEventListener('click', eventoClic => {
    const botonVista = eventoClic.target.closest('[data-vista]');
    if (botonVista) { navegarAVista(botonVista.dataset.vista); return; }
    if (eventoClic.target.closest('[data-cerrar-dialogo]')) { cerrarDialogoActual(); return; }
    const botonAccion = eventoClic.target.closest('[data-accion]');
    if (!botonAccion) return;
    const accionSeleccionada = botonAccion.dataset.accion;
    if (accionSeleccionada === 'abrir-carrito') abrirCarritoMovil();
    if (accionSeleccionada === 'crear-producto') abrirFormularioProducto();
    if (accionSeleccionada === 'crear-usuario') {
      obtenerElemento('formulario-usuario').reset();
      obtenerElemento('error-usuario').textContent = '';
      abrirDialogo('dialogo-usuario');
    }
    if (accionSeleccionada === 'acceso') {
      obtenerElemento('formulario-acceso').reset();
      actualizarFormularioDeAcceso();
      abrirDialogo('dialogo-acceso');
    }
    if (accionSeleccionada === 'notificaciones') mostrarAviso('Sin notificaciones', 'Estado del pedido disponible en la sección de pedidos.');
    if (accionSeleccionada === 'ayuda') mostrarAviso('Ayuda y soporte', 'Entregas únicamente dentro del campus. Pago en efectivo al recibir o recoger. Puntos de entrega ilustrativos. El chat está disponible en Mensajes.');
  });
  document.querySelectorAll('[data-selector-perfil]').forEach(selectorPerfil => {
    selectorPerfil.addEventListener('change', eventoCambio => manejarCambioDePerfil(eventoCambio.target.value));
  });
  window.addEventListener('hashchange', () => navegarAVista(location.hash.slice(1), false));
  obtenerElemento('lista-categorias').addEventListener('keydown', eventoTeclado => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(eventoTeclado.key)) return;
    eventoTeclado.preventDefault();
    const botonesCategorias = [...obtenerElemento('lista-categorias').querySelectorAll('button')];
    const indiceActual = botonesCategorias.indexOf(document.activeElement);
    const indiceSiguiente = eventoTeclado.key === 'Home' ? 0 : eventoTeclado.key === 'End'
      ? botonesCategorias.length - 1
      : (indiceActual + (eventoTeclado.key === 'ArrowRight' ? 1 : -1) + botonesCategorias.length) % botonesCategorias.length;
    botonesCategorias[indiceSiguiente].click();
  });
  document.querySelectorAll('dialog').forEach(dialogo => {
    dialogo.addEventListener('close', () => {
      if (dialogo.id === 'dialogo-carrito') obtenerElemento('ubicacion-carrito').append(obtenerElemento('panel-carrito'));
      if (!document.querySelector('dialog[open]') && elementoAntesDelDialogo?.isConnected) elementoAntesDelDialogo.focus();
    });
  });
}

function registrarEventosDeCarritoYPedidos() {
  obtenerElemento('busqueda-productos').addEventListener('input', representarCatalogo);
  obtenerElemento('filtro-pedidos').addEventListener('change', representarPedidos);
  document.querySelectorAll('[data-modalidad]').forEach(botonModalidad => {
    botonModalidad.addEventListener('click', () => {
      estadoAplicacion.modalidadEntrega = botonModalidad.dataset.modalidad;
      guardarEstadoDeAplicacion();
      representarCarrito();
    });
  });
  obtenerElemento('punto-entrega').addEventListener('change', eventoCambio => {
    estadoAplicacion.puntoEntrega = eventoCambio.target.value;
    guardarEstadoDeAplicacion();
  });
  obtenerElemento('agregar-desde-detalle').addEventListener('click', () => {
    agregarProductoAlCarrito(identificadorProductoSeleccionado, 1);
    cerrarDialogoActual();
  });
  obtenerElemento('continuar-pedido').addEventListener('click', mostrarConfirmacionDelPedido);
  obtenerElemento('confirmar-pedido').addEventListener('click', confirmarPedido);
  obtenerElemento('disponibilidad-repartidor').addEventListener('click', () => {
    estadoAplicacion.disponibilidadRepartidor = !estadoAplicacion.disponibilidadRepartidor;
    guardarEstadoDeAplicacion();
    representarPedidos();
  });
  obtenerElemento('confirmar-accion').addEventListener('click', () => {
    const accionConfirmada = accionPendienteDeConfirmacion;
    accionPendienteDeConfirmacion = null;
    cerrarDialogoActual();
    accionConfirmada?.();
  });
}

function registrarEventosDeFormularios() {
  obtenerElemento('formulario-producto').addEventListener('submit', manejarEnvioDelFormularioProducto);
  obtenerElemento('formulario-acceso').addEventListener('submit', manejarEnvioDelFormularioDeAcceso);
  obtenerElemento('operacion-acceso').addEventListener('change', actualizarFormularioDeAcceso);
  obtenerElemento('filtro-usuarios').addEventListener('change', representarUsuarios);
  obtenerElemento('descargar-reporte').addEventListener('click', descargarReporteDePedidos);
  obtenerElemento('formulario-categoria').addEventListener('submit', eventoFormulario => {
    eventoFormulario.preventDefault();
    const nombreCategoria = obtenerElemento('nombre-categoria').value.trim();
    if (!nombreCategoria || estadoAplicacion.categorias.some(categoria => categoria.toLowerCase() === nombreCategoria.toLowerCase())) {
      mostrarNotificacion('Nombre vacío o categoría existente.');
      return;
    }
    estadoAplicacion.categorias.push(nombreCategoria);
    guardarEstadoDeAplicacion();
    obtenerElemento('formulario-categoria').reset();
    representarCategoriasAdministracion();
    mostrarNotificacion('Categoría agregada');
  });
  obtenerElemento('formulario-perfil').addEventListener('submit', eventoFormulario => {
    eventoFormulario.preventDefault();
    const nombreEstudiante = obtenerElemento('nombre-estudiante').value.trim();
    if (!nombreEstudiante) return;
    obtenerUsuarioActual().nombre = nombreEstudiante;
    guardarEstadoDeAplicacion();
    representarNavegacion();
    mostrarNotificacion('Perfil guardado');
  });
  obtenerElemento('cerrar-sesion').addEventListener('click', () => {
    estadoAplicacion.sesionSimulada = false;
    guardarEstadoDeAplicacion();
    representarPantallaActual();
    mostrarNotificacion('Sesión simulada cerrada');
  });
  obtenerElemento('formulario-mensaje').addEventListener('submit', eventoFormulario => {
    eventoFormulario.preventDefault();
    const textoMensaje = obtenerElemento('texto-mensaje').value.trim();
    if (!textoMensaje) return;
    const fechaActual = new Date().toISOString();
    estadoAplicacion.mensajes.push(
      { texto: textoMensaje, esPropio: true, fecha: fechaActual, pedidoRelacionado: pedidoRelacionadoConChat },
      { texto: 'Mensaje de prueba recibido. Sin envío real a cafetería.', esPropio: false, fecha: fechaActual, pedidoRelacionado: pedidoRelacionadoConChat },
    );
    guardarEstadoDeAplicacion();
    obtenerElemento('formulario-mensaje').reset();
    representarMensajes();
  });
  obtenerElemento('formulario-calificacion').addEventListener('submit', eventoFormulario => {
    eventoFormulario.preventDefault();
    const pedidoSeleccionado = estadoAplicacion.pedidos.find(pedido => pedido.identificador === identificadorPedidoCalificado);
    if (!pedidoSeleccionado || pedidoSeleccionado.estado !== 'entregado') return;
    pedidoSeleccionado.calificacion = {
      estrellas: Number(obtenerElemento('estrellas-calificacion').value),
      resena: obtenerElemento('resena-calificacion').value.trim(),
      fecha: new Date().toISOString(),
    };
    guardarEstadoDeAplicacion();
    cerrarDialogoActual();
    representarPedidos();
    mostrarNotificacion('Calificación guardada');
  });
  obtenerElemento('formulario-usuario').addEventListener('submit', eventoFormulario => {
    eventoFormulario.preventDefault();
    const nombreUsuario = obtenerElemento('nombre-usuario').value.trim();
    const correoUsuario = obtenerElemento('correo-usuario').value.trim().toLowerCase();
    if (!nombreUsuario || estadoAplicacion.usuarios.some(usuario => usuario.correo === correoUsuario)) {
      obtenerElemento('error-usuario').textContent = 'Nombre vacío o correo existente.';
      return;
    }
    estadoAplicacion.usuarios.push({
      identificador: `usuario-${Date.now()}`, nombre: nombreUsuario, correo: correoUsuario,
      perfil: obtenerElemento('perfil-usuario').value, activo: true,
    });
    guardarEstadoDeAplicacion();
    cerrarDialogoActual();
    representarUsuarios();
    mostrarNotificacion('Usuario de prueba creado');
  });
}

normalizarEstadoRecuperado();
registrarEventosDeNavegacion();
registrarEventosDeCarritoYPedidos();
registrarEventosDeFormularios();
representarCarrito();
navegarAVista(location.hash.slice(1) || OPCIONES_NAVEGACION[estadoAplicacion.perfilActual][0].vista);
guardarEstadoDeAplicacion();
