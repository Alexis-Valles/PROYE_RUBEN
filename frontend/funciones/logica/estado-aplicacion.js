/**
 * Estado compartido de la aplicación.
 *
 * - `estadoAplicacion`: datos persistentes (catálogo, pedidos, carrito, usuarios…).
 * - `estadoInterfaz`: selección y contexto de la pantalla; no se guarda.
 *
 * Depende de: configuracion.js, datos-iniciales.js, almacenamiento-local.js
 */

const CATEGORIA_TODAS = 'Todo';
const COLECCIONES_DEL_ESTADO = ['productos', 'categorias', 'usuarios', 'pedidos', 'favoritos', 'mensajes'];

const estadoAplicacion = crearEstadoAplicacion();

const estadoInterfaz = {
  vistaActual: 'catalogo',
  categoriaSeleccionada: CATEGORIA_TODAS,
  identificadorProductoSeleccionado: null,
  identificadorProductoEnEdicion: null,
  identificadorPedidoCalificado: null,
  pedidoRelacionadoConChat: null,
};

/** Copia profunda de datos serializables en JSON. */
function clonarDatos(datos) {
  return JSON.parse(JSON.stringify(datos));
}

/**
 * Combina el estado inicial con lo guardado en el navegador y lo valida.
 * Si no hay datos guardados, intenta migrar los pedidos de la versión anterior.
 */
function crearEstadoAplicacion() {
  const datosRecuperados = recuperarDatosDelAlmacenamientoLocal();
  const estado = { ...clonarDatos(ESTADO_INICIAL), ...datosRecuperados };
  if (!datosRecuperados) estado.pedidos = recuperarPedidosDeVersionAnterior();
  normalizarEstado(estado);
  return estado;
}

/** Descarta o corrige los datos recuperados que no cumplen el esquema mínimo. */
function normalizarEstado(estado) {
  for (const nombreColeccion of COLECCIONES_DEL_ESTADO) {
    if (!Array.isArray(estado[nombreColeccion])) {
      estado[nombreColeccion] = clonarDatos(ESTADO_INICIAL[nombreColeccion]);
    }
  }

  estado.productos = estado.productos.filter(esProductoValido);
  estado.usuarios = estado.usuarios.filter(esUsuarioValido);
  if (!estado.usuarios.some((usuario) => usuario.identificador === IDENTIFICADOR_ESTUDIANTE_DEMOSTRACION)) {
    estado.usuarios.push({ ...USUARIOS_INICIALES[0] });
  }

  estado.pedidos = estado.pedidos.filter(esPedidoValido);
  estado.pedidos.forEach((pedido) => {
    if (!Array.isArray(pedido.repartidoresQueRechazaron)) pedido.repartidoresQueRechazaron = [];
  });

  normalizarCarrito(estado);

  if (!esPerfilValido(estado.perfilActual)) estado.perfilActual = PERFILES.estudiante;
  if (!Object.values(MODALIDADES_ENTREGA).includes(estado.modalidadEntrega)) {
    estado.modalidadEntrega = MODALIDADES_ENTREGA.entrega;
  }
}

/** Elimina del carrito productos inexistentes, agotados o con cantidades fuera de rango. */
function normalizarCarrito(estado) {
  const carritoEsObjeto =
    estado.carrito && typeof estado.carrito === 'object' && !Array.isArray(estado.carrito);
  if (!carritoEsObjeto) estado.carrito = {};

  for (const identificadorProducto of Object.keys(estado.carrito)) {
    const cantidadGuardada = Number(estado.carrito[identificadorProducto]);
    const productoVigente = estado.productos.find(
      (producto) => producto.identificador === Number(identificadorProducto) && producto.disponible,
    );
    const cantidadValida =
      Number.isInteger(cantidadGuardada) &&
      cantidadGuardada >= 1 &&
      cantidadGuardada <= CANTIDAD_MAXIMA_POR_PRODUCTO;
    if (!productoVigente || !cantidadValida) delete estado.carrito[identificadorProducto];
  }
}

function esPerfilValido(perfil) {
  return Object.hasOwn(OPCIONES_NAVEGACION, perfil);
}

function esProductoValido(producto) {
  return (
    producto &&
    Number.isFinite(producto.identificador) &&
    typeof producto.nombre === 'string' &&
    Number.isFinite(producto.precio) &&
    producto.precio > 0 &&
    typeof producto.categoria === 'string'
  );
}

function esUsuarioValido(usuario) {
  return (
    usuario &&
    typeof usuario.identificador === 'string' &&
    typeof usuario.nombre === 'string' &&
    esPerfilValido(usuario.perfil)
  );
}

function esPedidoValido(pedido) {
  return (
    pedido &&
    typeof pedido.identificador === 'string' &&
    Number.isFinite(pedido.total) &&
    Object.hasOwn(ESTADOS_PEDIDO, pedido.estado)
  );
}

/** Usuario de la sesión actual; si no existe, el primero del perfil activo o el estudiante de demostración. */
function obtenerUsuarioActual() {
  return (
    estadoAplicacion.usuarios.find((usuario) => usuario.identificador === estadoAplicacion.identificadorUsuario) ||
    estadoAplicacion.usuarios.find((usuario) => usuario.perfil === estadoAplicacion.perfilActual) ||
    USUARIOS_INICIALES[0]
  );
}

function buscarProducto(identificadorProducto) {
  return estadoAplicacion.productos.find((producto) => producto.identificador === identificadorProducto);
}

function buscarPedido(identificadorPedido) {
  return estadoAplicacion.pedidos.find((pedido) => pedido.identificador === identificadorPedido);
}

function esPerfilActual(perfil) {
  return estadoAplicacion.perfilActual === perfil;
}

function esPerfilOperador() {
  return PERFILES_OPERADORES.includes(estadoAplicacion.perfilActual);
}
