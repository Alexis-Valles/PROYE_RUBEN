/**
 * Estado compartido de la aplicación y carga de datos desde la API.
 *
 * - `estadoAplicacion`: preferencias guardadas en el navegador (carrito, favoritos, chat,
 *   modalidad…) y los datos que llegan de la API (catálogo, pedidos, usuarios, reportes, sesión).
 * - `estadoInterfaz`: selección y contexto de la pantalla; no se guarda.
 *
 * Depende de: configuracion.js, datos-iniciales.js, almacenamiento-local.js. Las funciones
 * `cargar…` usan `ejecutarApi` (interfaz/utilidades.js), que ya existe cuando se llaman.
 */

const CATEGORIA_TODAS = 'Todo';
const COLECCIONES_DE_PREFERENCIAS = ['favoritos', 'mensajes', 'entregasRechazadas'];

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
 * Combina las preferencias iniciales con las guardadas en el navegador, las valida y
 * añade los datos de la API (vacíos hasta que se carguen) y la sesión guardada.
 */
function crearEstadoAplicacion() {
  const estado = {
    ...clonarDatos(PREFERENCIAS_INICIALES),
    ...recuperarDatosDelAlmacenamientoLocal(),
    productos: [],
    categorias: [],
    ubicaciones: [],
    costoEntrega: 0,
    pedidos: [],
    usuarios: [],
    reporte: null,
    privilegios: null,
    conectividad: null,
    sesion: leerSesionGuardada(),
    perfilActual: PERFILES.estudiante,
    disponibilidadRepartidor: true,
  };
  normalizarPreferencias(estado);
  return estado;
}

/** Corrige las preferencias dañadas o de versiones anteriores y fija el perfil de la sesión. */
function normalizarPreferencias(estado) {
  for (const nombreColeccion of COLECCIONES_DE_PREFERENCIAS) {
    if (!Array.isArray(estado[nombreColeccion])) estado[nombreColeccion] = [];
  }
  normalizarCarrito(estado);

  if (!Object.values(MODALIDADES_ENTREGA).includes(estado.modalidadEntrega)) {
    estado.modalidadEntrega = MODALIDADES_ENTREGA.entrega;
  }
  estado.perfilActual = estado.sesion
    ? PERFIL_POR_ROL[estado.sesion.usuario.rol] || PERFILES.estudiante
    : PERFILES.estudiante;
}

/** Elimina del carrito las cantidades fuera de rango (los productos se validan al cargar el catálogo). */
function normalizarCarrito(estado) {
  const carritoEsObjeto =
    estado.carrito && typeof estado.carrito === 'object' && !Array.isArray(estado.carrito);
  if (!carritoEsObjeto) estado.carrito = {};

  for (const identificadorProducto of Object.keys(estado.carrito)) {
    const cantidadGuardada = Number(estado.carrito[identificadorProducto]);
    const cantidadValida =
      Number.isInteger(cantidadGuardada) &&
      cantidadGuardada >= 1 &&
      cantidadGuardada <= CANTIDAD_MAXIMA_POR_PRODUCTO;
    if (!cantidadValida) delete estado.carrito[identificadorProducto];
  }
}

/** Usuario de la sesión actual; sin sesión, un invitado sin identificador. */
function obtenerUsuarioActual() {
  const usuarioSesion = estadoAplicacion.sesion?.usuario;
  if (!usuarioSesion) return { identificador: null, nombre: 'Invitado', correo: '', rol: null };
  return {
    identificador: usuarioSesion.id,
    nombre: usuarioSesion.nombre,
    correo: usuarioSesion.correo,
    rol: usuarioSesion.rol,
  };
}

function buscarProducto(identificadorProducto) {
  return estadoAplicacion.productos.find((producto) => producto.identificador === identificadorProducto);
}

function esPerfilActual(perfil) {
  return estadoAplicacion.perfilActual === perfil;
}

function esPerfilOperador() {
  return PERFILES_OPERADORES.includes(estadoAplicacion.perfilActual);
}

/* ---------- Carga de datos desde la API ---------- */

/** Trae productos, categorías, puntos de entrega y costo de envío, y depura el carrito y la selección. */
async function cargarCatalogo() {
  const [productos, categorias, ubicaciones, metodosEntrega] = await Promise.all([
    ejecutarApi('/productos'),
    ejecutarApi('/categorias'),
    ejecutarApi('/ubicaciones'),
    ejecutarApi('/metodos-entrega'),
  ]);
  estadoAplicacion.productos = productos.map(productoDesdeApi);
  estadoAplicacion.categorias = categorias.map(categoriaDesdeApi);
  estadoAplicacion.ubicaciones = ubicaciones.map(ubicacionDesdeApi);
  const envio = metodosEntrega.find((metodo) => metodo.nombre === MODALIDADES_ENTREGA.entrega);
  estadoAplicacion.costoEntrega = Number(envio?.costo_envio ?? 0);

  const ubicacionVigente = estadoAplicacion.ubicaciones.some(
    (ubicacion) => ubicacion.identificador === estadoAplicacion.idUbicacion,
  );
  if (!ubicacionVigente) estadoAplicacion.idUbicacion = estadoAplicacion.ubicaciones[0]?.identificador ?? null;

  for (const identificadorProducto of Object.keys(estadoAplicacion.carrito)) {
    const productoVigente = estadoAplicacion.productos.some(
      (producto) => producto.identificador === Number(identificadorProducto) && producto.disponible,
    );
    if (!productoVigente) delete estadoAplicacion.carrito[identificadorProducto];
  }

  const categoriaVigente = estadoAplicacion.categorias.some(
    (categoria) => categoria.nombre === estadoInterfaz.categoriaSeleccionada,
  );
  if (estadoInterfaz.categoriaSeleccionada !== CATEGORIA_TODAS && !categoriaVigente) {
    estadoInterfaz.categoriaSeleccionada = CATEGORIA_TODAS;
  }
}

/** Trae los pedidos que la API permite ver al usuario de la sesión. */
async function cargarPedidos() {
  estadoAplicacion.pedidos = estadoAplicacion.sesion ? (await ejecutarApi('/pedidos')).map(pedidoDesdeApi) : [];
}

async function cargarUsuarios() {
  estadoAplicacion.usuarios = (await ejecutarApi('/usuarios')).map(usuarioDesdeApi);
}

/**
 * Trae el resumen de reportes. La tabla de privilegios abre una conexión con cada rol de la BD,
 * así que solo se pide al entrar a la vista (`incluirPrivilegios`), no en el refresco periódico.
 */
async function cargarReporte({ incluirPrivilegios = true } = {}) {
  estadoAplicacion.reporte = await ejecutarApi('/reportes/resumen');
  if (!esPerfilActual(PERFILES.administrador)) {
    estadoAplicacion.privilegios = null;
    estadoAplicacion.conectividad = null;
  } else if (incluirPrivilegios) {
    estadoAplicacion.privilegios = await ejecutarApi('/diagnostico/privilegios');
    // La comparación entre motores es informativa: si falla no debe romper los reportes.
    estadoAplicacion.conectividad = await ejecutarApi('/conectividad').catch(() => null);
  }
}
