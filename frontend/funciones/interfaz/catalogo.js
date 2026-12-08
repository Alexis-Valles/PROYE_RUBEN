/**
 * Vista de catálogo y favoritos: categorías, búsqueda, tarjetas y detalle de producto.
 * Depende de: utilidades.js, estado-aplicacion.js, interfaz/carrito.js
 */

function representarVistaCatalogo() {
  representarCategorias();
  representarCatalogo();
}

/* ---------- Categorías ---------- */

function representarCategorias() {
  const contenedorCategorias = obtenerElemento('lista-categorias');
  // Solo las categorías que tienen algún producto en el menú.
  const conProductos = new Set(obtenerProductosDelMenu().map((producto) => producto.categoria));
  const nombresCategorias = [
    CATEGORIA_TODAS,
    ...estadoAplicacion.categorias.map((categoria) => categoria.nombre).filter((nombre) => conProductos.has(nombre)),
  ];
  contenedorCategorias.replaceChildren(...nombresCategorias.map(crearBotonDeCategoria));
}

function crearBotonDeCategoria(nombreCategoria) {
  const botonCategoria = clonarPlantilla('plantilla-categoria');
  const estaSeleccionada = estadoInterfaz.categoriaSeleccionada === nombreCategoria;
  botonCategoria.querySelector('span').textContent = nombreCategoria;
  botonCategoria.setAttribute('aria-selected', String(estaSeleccionada));
  botonCategoria.tabIndex = estaSeleccionada ? 0 : -1;
  botonCategoria.addEventListener('click', () => seleccionarCategoria(nombreCategoria));
  return botonCategoria;
}

function seleccionarCategoria(nombreCategoria) {
  estadoInterfaz.categoriaSeleccionada = nombreCategoria;
  representarVistaCatalogo();
  obtenerElemento('lista-categorias').querySelector('[aria-selected="true"]')?.focus();
}

/** Navegación con teclado entre pestañas de categoría (flechas, Inicio y Fin). */
function manejarTecladoEnCategorias(eventoTeclado) {
  const teclasAdmitidas = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
  if (!teclasAdmitidas.includes(eventoTeclado.key)) return;
  eventoTeclado.preventDefault();

  const botonesCategorias = [...obtenerElemento('lista-categorias').querySelectorAll('button')];
  const total = botonesCategorias.length;
  const indiceActual = botonesCategorias.indexOf(document.activeElement);

  let indiceSiguiente;
  if (eventoTeclado.key === 'Home') indiceSiguiente = 0;
  else if (eventoTeclado.key === 'End') indiceSiguiente = total - 1;
  else {
    const desplazamiento = eventoTeclado.key === 'ArrowRight' ? 1 : -1;
    indiceSiguiente = (indiceActual + desplazamiento + total) % total;
  }
  botonesCategorias[indiceSiguiente].click();
}

/* ---------- Productos ---------- */

/** Tiempo de preparación, con aviso cuando el producto está agotado o quedan pocas existencias. */
function obtenerTextoTiempoDelProducto(producto) {
  if (!producto.disponible) return `${producto.preparacion} · agotado`;
  const quedanPocas = producto.existencias <= EXISTENCIAS_BAJAS_VISIBLES;
  return quedanPocas ? `${producto.preparacion} · quedan ${producto.existencias}` : producto.preparacion;
}

/** Los productos desactivados por la cafetería no salen en el menú; los agotados sí, marcados. */
function obtenerProductosDelMenu() {
  return estadoAplicacion.productos.filter((producto) => producto.marcadoDisponible || producto.existencias === 0);
}

function obtenerProductosFiltrados() {
  const terminoBusqueda = obtenerElemento('busqueda-productos').value.trim().toLocaleLowerCase('es');
  const { categoriaSeleccionada, vistaActual } = estadoInterfaz;

  return obtenerProductosDelMenu().filter((producto) => {
    const coincideCategoria =
      categoriaSeleccionada === CATEGORIA_TODAS || producto.categoria === categoriaSeleccionada;
    const coincideBusqueda = producto.nombre.toLocaleLowerCase('es').includes(terminoBusqueda);
    const coincideFavoritos =
      vistaActual !== 'favoritos' || estadoAplicacion.favoritos.includes(producto.identificador);
    return coincideCategoria && coincideBusqueda && coincideFavoritos;
  });
}

function representarCatalogo() {
  const productosFiltrados = obtenerProductosFiltrados();
  const { categoriaSeleccionada } = estadoInterfaz;

  obtenerElemento('cantidad-resultados').textContent = `${productosFiltrados.length} productos`;
  obtenerElemento('titulo-productos').textContent =
    categoriaSeleccionada === CATEGORIA_TODAS ? 'Productos' : categoriaSeleccionada;
  obtenerElemento('catalogo-vacio').hidden = productosFiltrados.length > 0;
  obtenerElemento('catalogo-productos').replaceChildren(...productosFiltrados.map(crearTarjetaDeProducto));
}

function crearTarjetaDeProducto(producto) {
  const tarjetaProducto = clonarPlantilla('plantilla-producto');
  asignarImagenLocal(tarjetaProducto.querySelector('img'), producto);
  asignarTexto(tarjetaProducto, '.tarjeta-producto__nombre', producto.nombre);
  asignarTexto(tarjetaProducto, '.tarjeta-producto__descripcion', producto.descripcion);
  asignarTexto(tarjetaProducto, '.tarjeta-producto__tiempo span', obtenerTextoTiempoDelProducto(producto));
  asignarTexto(tarjetaProducto, '.precio-producto', formatearMonedaConDivisa(producto.precio));

  tarjetaProducto.querySelectorAll('[data-detalle]').forEach((botonDetalle) => {
    botonDetalle.setAttribute('aria-label', `Ver ${producto.nombre}`);
    botonDetalle.addEventListener('click', () => mostrarDetalleDelProducto(producto.identificador));
  });

  configurarBotonFavorito(tarjetaProducto.querySelector('[data-favorito]'), producto);

  const botonAgregar = tarjetaProducto.querySelector('[data-agregar]');
  botonAgregar.disabled = !producto.disponible;
  botonAgregar.setAttribute('aria-label', `Agregar ${producto.nombre}`);
  if (!producto.disponible) botonAgregar.textContent = 'Agotado';
  botonAgregar.addEventListener('click', () => agregarProductoAlCarrito(producto.identificador, 1));

  return tarjetaProducto;
}

function configurarBotonFavorito(botonFavorito, producto) {
  botonFavorito.setAttribute('aria-label', `Favorito: ${producto.nombre}`);
  botonFavorito.setAttribute('aria-pressed', String(esFavorito(producto.identificador)));
  botonFavorito.addEventListener('click', () => {
    const eraFavorito = alternarFavorito(producto.identificador);
    // En la vista de favoritos, quitar uno debe hacerlo desaparecer de la lista.
    if (estadoInterfaz.vistaActual === 'favoritos') representarCatalogo();
    else botonFavorito.setAttribute('aria-pressed', String(!eraFavorito));
  });
}

function esFavorito(identificadorProducto) {
  return estadoAplicacion.favoritos.includes(identificadorProducto);
}

/** Agrega o quita un producto de favoritos y guarda. Devuelve si lo era antes del cambio. */
function alternarFavorito(identificadorProducto) {
  const eraFavorito = esFavorito(identificadorProducto);
  estadoAplicacion.favoritos = eraFavorito
    ? estadoAplicacion.favoritos.filter((identificador) => identificador !== identificadorProducto)
    : [...estadoAplicacion.favoritos, identificadorProducto];
  guardarEstadoDeAplicacion();
  return eraFavorito;
}

/* ---------- Detalle ---------- */

function mostrarDetalleDelProducto(identificadorProducto) {
  const producto = buscarProducto(identificadorProducto);
  if (!producto) return;
  estadoInterfaz.identificadorProductoSeleccionado = identificadorProducto;

  asignarImagenLocal(obtenerElemento('imagen-detalle-producto'), producto);
  obtenerElemento('nombre-detalle-producto').textContent = producto.nombre;
  obtenerElemento('descripcion-detalle-producto').textContent = producto.descripcion;
  obtenerElemento('tiempo-detalle-producto').textContent =
    `Preparación estimada: ${producto.preparacion} · existencias: ${producto.existencias}`;

  const botonAgregar = obtenerElemento('agregar-desde-detalle');
  botonAgregar.textContent = producto.disponible
    ? `Agregar · ${formatearMoneda(producto.precio)}`
    : 'Producto agotado';
  botonAgregar.disabled = !producto.disponible;

  abrirDialogo('dialogo-producto');
}

function registrarEventosDeCatalogo() {
  obtenerElemento('busqueda-productos').addEventListener('input', representarCatalogo);
  obtenerElemento('lista-categorias').addEventListener('keydown', manejarTecladoEnCategorias);
  obtenerElemento('agregar-desde-detalle').addEventListener('click', () => {
    agregarProductoAlCarrito(estadoInterfaz.identificadorProductoSeleccionado, 1);
    cerrarDialogoActual();
  });
}
