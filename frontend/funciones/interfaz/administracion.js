/**
 * Administración del catálogo (productos y categorías) y de usuarios de prueba.
 * Depende de: utilidades.js, estado-aplicacion.js, interfaz/carrito.js
 */

/* ---------- Productos ---------- */

function representarProductosAdministracion() {
  obtenerElemento('tabla-productos').replaceChildren(...estadoAplicacion.productos.map(crearFilaDeProducto));
  representarCategoriasAdministracion();
}

/** Guarda y redibuja las vistas afectadas por un cambio en el catálogo. */
function finalizarCambioDeCatalogo() {
  guardarEstadoDeAplicacion();
  representarProductosAdministracion();
  representarCarrito();
}

function crearFilaDeProducto(producto) {
  const filaProducto = clonarPlantilla('plantilla-fila-producto');
  asignarTexto(filaProducto, '.celda-nombre', producto.nombre);
  asignarTexto(filaProducto, '.celda-categoria', producto.categoria);
  asignarTexto(filaProducto, '.celda-precio', formatearMoneda(producto.precio));

  const botonDisponibilidad = filaProducto.querySelector('[data-alternar-producto]');
  botonDisponibilidad.textContent = producto.disponible ? 'Disponible' : 'Agotado';
  botonDisponibilidad.classList.add(producto.disponible ? 'insignia--correcta' : 'insignia--rechazado');
  botonDisponibilidad.setAttribute('aria-pressed', String(producto.disponible));
  botonDisponibilidad.setAttribute('aria-label', `Disponibilidad: ${producto.nombre}`);
  botonDisponibilidad.addEventListener('click', () => alternarDisponibilidadDelProducto(producto));

  filaProducto
    .querySelector('[data-editar-producto]')
    .addEventListener('click', () => abrirFormularioProducto(producto));
  filaProducto
    .querySelector('[data-eliminar-producto]')
    .addEventListener('click', () => confirmarEliminacionDeProducto(producto));

  return filaProducto;
}

function alternarDisponibilidadDelProducto(producto) {
  producto.disponible = !producto.disponible;
  if (!producto.disponible) quitarProductoDelCarrito(producto.identificador);
  finalizarCambioDeCatalogo();
}

function confirmarEliminacionDeProducto(producto) {
  mostrarAviso(
    'Eliminar producto',
    `Se eliminará ${producto.nombre} del catálogo. Los pedidos anteriores conservarán su resumen.`,
    () => {
      const { identificador } = producto;
      estadoAplicacion.productos = estadoAplicacion.productos.filter((actual) => actual.identificador !== identificador);
      estadoAplicacion.favoritos = estadoAplicacion.favoritos.filter((favorito) => favorito !== identificador);
      quitarProductoDelCarrito(identificador);
      finalizarCambioDeCatalogo();
      mostrarNotificacion('Producto eliminado');
    },
  );
}

/** Abre el formulario vacío (crear) o con los datos del producto indicado (editar). */
function abrirFormularioProducto(producto = null) {
  estadoInterfaz.identificadorProductoEnEdicion = producto?.identificador ?? null;
  obtenerElemento('formulario-producto').reset();
  obtenerElemento('titulo-editar-producto').textContent = producto ? 'Editar producto' : 'Crear producto';

  const selectorCategoria = obtenerElemento('categoria-producto');
  selectorCategoria.replaceChildren(
    ...estadoAplicacion.categorias.map((categoria) => new Option(categoria, categoria)),
  );

  if (producto) {
    obtenerElemento('nombre-producto').value = producto.nombre;
    obtenerElemento('descripcion-producto').value = producto.descripcion;
    obtenerElemento('precio-producto').value = producto.precio;
    obtenerElemento('categoria-producto').value = producto.categoria;
    obtenerElemento('preparacion-producto').value = producto.preparacion;
    obtenerElemento('disponibilidad-producto').checked = producto.disponible;
  }
  abrirDialogo('dialogo-editar-producto');
}

function manejarEnvioDelFormularioProducto(eventoFormulario) {
  eventoFormulario.preventDefault();
  const nombre = obtenerElemento('nombre-producto').value.trim();
  const descripcion = obtenerElemento('descripcion-producto').value.trim();
  const preparacion = obtenerElemento('preparacion-producto').value.trim();
  if (!nombre || !descripcion || !preparacion) {
    mostrarNotificacion('Completa los campos con texto válido.');
    return;
  }

  const { identificadorProductoEnEdicion } = estadoInterfaz;
  const productoAnterior = buscarProducto(identificadorProductoEnEdicion);
  const productoGuardado = {
    identificador: identificadorProductoEnEdicion ?? Date.now(),
    nombre,
    descripcion,
    precio: Number(obtenerElemento('precio-producto').value),
    categoria: obtenerElemento('categoria-producto').value,
    preparacion,
    disponible: obtenerElemento('disponibilidad-producto').checked,
    imagen: productoAnterior?.imagen || IMAGEN_PRODUCTO_SIN_IMAGEN,
  };

  if (productoAnterior) Object.assign(productoAnterior, productoGuardado);
  else estadoAplicacion.productos.push(productoGuardado);
  if (!productoGuardado.disponible) quitarProductoDelCarrito(productoGuardado.identificador);

  cerrarDialogoActual();
  finalizarCambioDeCatalogo();
  mostrarNotificacion('Producto guardado');
}

/* ---------- Categorías ---------- */

function representarCategoriasAdministracion() {
  obtenerElemento('categorias-administracion').replaceChildren(
    ...estadoAplicacion.categorias.map(crearBotonEliminarCategoria),
  );
}

function crearBotonEliminarCategoria(categoria) {
  const botonCategoria = clonarPlantilla('plantilla-categoria-administracion');
  botonCategoria.textContent = `${categoria} · Eliminar`;
  botonCategoria.addEventListener('click', () => confirmarEliminacionDeCategoria(categoria));
  return botonCategoria;
}

function confirmarEliminacionDeCategoria(categoria) {
  const categoriaEnUso = estadoAplicacion.productos.some((producto) => producto.categoria === categoria);
  if (categoriaEnUso) {
    mostrarNotificacion('Categoría en uso. Reasigna o elimina sus productos antes de eliminarla.');
    return;
  }
  mostrarAviso('Eliminar categoría', `Se eliminará la categoría ${categoria}.`, () => {
    estadoAplicacion.categorias = estadoAplicacion.categorias.filter((nombre) => nombre !== categoria);
    guardarEstadoDeAplicacion();
    representarCategoriasAdministracion();
  });
}

function manejarEnvioDelFormularioCategoria(eventoFormulario) {
  eventoFormulario.preventDefault();
  const nombreCategoria = obtenerElemento('nombre-categoria').value.trim();
  const yaExiste = estadoAplicacion.categorias.some(
    (categoria) => categoria.toLowerCase() === nombreCategoria.toLowerCase(),
  );
  if (!nombreCategoria || yaExiste) {
    mostrarNotificacion('Nombre vacío o categoría existente.');
    return;
  }
  estadoAplicacion.categorias.push(nombreCategoria);
  guardarEstadoDeAplicacion();
  obtenerElemento('formulario-categoria').reset();
  representarCategoriasAdministracion();
  mostrarNotificacion('Categoría agregada');
}

/* ---------- Usuarios ---------- */

function representarUsuarios() {
  const filtroPerfil = obtenerElemento('filtro-usuarios').value;
  const usuariosFiltrados = estadoAplicacion.usuarios.filter(
    (usuario) => filtroPerfil === 'todos' || usuario.perfil === filtroPerfil,
  );
  obtenerElemento('tabla-usuarios').replaceChildren(...usuariosFiltrados.map(crearFilaDeUsuario));
}

function crearFilaDeUsuario(usuario) {
  const filaUsuario = clonarPlantilla('plantilla-fila-usuario');
  asignarTexto(filaUsuario, '.celda-nombre', usuario.nombre);
  asignarTexto(filaUsuario, '.celda-correo', usuario.correo);
  asignarTexto(filaUsuario, '.celda-perfil', usuario.perfil);
  asignarTexto(filaUsuario, '.celda-estado', usuario.activo ? 'Activo' : 'Desactivado');

  const botonEstado = filaUsuario.querySelector('[data-alternar-usuario]');
  botonEstado.textContent = usuario.activo ? 'Desactivar' : 'Activar';
  // Evita que la persona desactive su propia cuenta en uso.
  botonEstado.disabled = usuario.identificador === obtenerUsuarioActual().identificador;
  botonEstado.addEventListener('click', () => {
    usuario.activo = !usuario.activo;
    guardarEstadoDeAplicacion();
    representarUsuarios();
  });
  return filaUsuario;
}

function abrirFormularioUsuario() {
  obtenerElemento('formulario-usuario').reset();
  obtenerElemento('error-usuario').textContent = '';
  abrirDialogo('dialogo-usuario');
}

function manejarEnvioDelFormularioUsuario(eventoFormulario) {
  eventoFormulario.preventDefault();
  const nombre = obtenerElemento('nombre-usuario').value.trim();
  const correo = obtenerElemento('correo-usuario').value.trim().toLowerCase();
  const correoExistente = estadoAplicacion.usuarios.some((usuario) => usuario.correo === correo);
  if (!nombre || correoExistente) {
    obtenerElemento('error-usuario').textContent = 'Nombre vacío o correo existente.';
    return;
  }

  estadoAplicacion.usuarios.push({
    identificador: `usuario-${Date.now()}`,
    nombre,
    correo,
    perfil: obtenerElemento('perfil-usuario').value,
    activo: true,
  });
  guardarEstadoDeAplicacion();
  cerrarDialogoActual();
  representarUsuarios();
  mostrarNotificacion('Usuario de prueba creado');
}

function registrarEventosDeAdministracion() {
  obtenerElemento('formulario-producto').addEventListener('submit', manejarEnvioDelFormularioProducto);
  obtenerElemento('formulario-categoria').addEventListener('submit', manejarEnvioDelFormularioCategoria);
  obtenerElemento('formulario-usuario').addEventListener('submit', manejarEnvioDelFormularioUsuario);
  obtenerElemento('filtro-usuarios').addEventListener('change', representarUsuarios);
}
