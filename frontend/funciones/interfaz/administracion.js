/**
 * Administración del catálogo (productos y categorías) y de usuarios, con la API.
 * Cada cambio se envía a la base de datos y después se vuelve a leer el catálogo.
 * Depende de: utilidades.js, estado-aplicacion.js, interfaz/carrito.js
 */

/* ---------- Productos ---------- */

function representarProductosAdministracion() {
  obtenerElemento('tabla-productos').replaceChildren(...estadoAplicacion.productos.map(crearFilaDeProducto));
  representarCategoriasAdministracion();
}

/** Vuelve a leer el catálogo y redibuja las vistas afectadas por un cambio. */
async function finalizarCambioDeCatalogo() {
  await cargarCatalogo();
  representarProductosAdministracion();
  representarCarrito();
}

function obtenerTextoDeExistencias(producto) {
  const existencias = String(producto.existencias);
  return producto.existencias <= producto.existenciasMinimas ? `${existencias} (bajo)` : existencias;
}

function obtenerTextoDeDisponibilidad(producto) {
  if (!producto.marcadoDisponible) return 'Agotado';
  return producto.existencias > 0 ? 'Disponible' : 'Sin existencias';
}

function crearFilaDeProducto(producto) {
  const filaProducto = clonarPlantilla('plantilla-fila-producto');
  asignarTexto(filaProducto, '.celda-nombre', producto.nombre);
  asignarTexto(filaProducto, '.celda-categoria', producto.categoria);
  asignarTexto(filaProducto, '.celda-precio', formatearMoneda(producto.precio));
  asignarTexto(filaProducto, '.celda-existencias', obtenerTextoDeExistencias(producto));

  const botonDisponibilidad = filaProducto.querySelector('[data-alternar-producto]');
  botonDisponibilidad.textContent = obtenerTextoDeDisponibilidad(producto);
  botonDisponibilidad.classList.add(producto.disponible ? 'insignia--correcta' : 'insignia--rechazado');
  botonDisponibilidad.setAttribute('aria-pressed', String(producto.marcadoDisponible));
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

/** PATCH /productos/:id/disponibilidad: marca o desmarca el producto como disponible. */
async function alternarDisponibilidadDelProducto(producto) {
  try {
    await ejecutarApi(`/productos/${producto.identificador}/disponibilidad`, {
      metodo: 'PATCH',
      cuerpo: { disponible: !producto.marcadoDisponible },
    });
    await finalizarCambioDeCatalogo();
  } catch (error) {
    mostrarErrorApi('No se pudo cambiar la disponibilidad', error);
  }
}

function confirmarEliminacionDeProducto(producto) {
  mostrarAviso('Eliminar producto', `Se eliminará ${producto.nombre} del catálogo.`, async () => {
    try {
      await ejecutarApi(`/productos/${producto.identificador}`, { metodo: 'DELETE' });
      const { identificador } = producto;
      estadoAplicacion.favoritos = estadoAplicacion.favoritos.filter((favorito) => favorito !== identificador);
      quitarProductoDelCarrito(identificador);
      guardarEstadoDeAplicacion();
      await finalizarCambioDeCatalogo();
      mostrarNotificacion('Producto eliminado');
    } catch (error) {
      mostrarErrorApi('No se pudo eliminar', error);
    }
  });
}

/** Abre el formulario vacío (crear) o con los datos del producto indicado (editar). */
function abrirFormularioProducto(producto = null) {
  estadoInterfaz.identificadorProductoEnEdicion = producto?.identificador ?? null;
  obtenerElemento('formulario-producto').reset();
  obtenerElemento('titulo-editar-producto').textContent = producto ? 'Editar producto' : 'Crear producto';

  const selectorCategoria = obtenerElemento('categoria-producto');
  selectorCategoria.replaceChildren(
    ...estadoAplicacion.categorias.map((categoria) => new Option(categoria.nombre, categoria.identificador)),
  );
  obtenerElemento('preparacion-producto').value = MINUTOS_PREPARACION_INICIALES;
  obtenerElemento('existencias-producto').value = EXISTENCIAS_INICIALES;

  if (producto) {
    obtenerElemento('nombre-producto').value = producto.nombre;
    obtenerElemento('descripcion-producto').value = producto.descripcion;
    obtenerElemento('precio-producto').value = producto.precio;
    obtenerElemento('categoria-producto').value = String(producto.idCategoria);
    obtenerElemento('preparacion-producto').value = producto.minutos;
    obtenerElemento('existencias-producto').value = producto.existencias;
    obtenerElemento('disponibilidad-producto').checked = producto.marcadoDisponible;
  }
  abrirDialogo('dialogo-editar-producto');
}

/** POST o PUT de /productos: la base de datos valida precio, existencias y categoría. */
async function manejarEnvioDelFormularioProducto(eventoFormulario) {
  eventoFormulario.preventDefault();
  const datosProducto = {
    nombre: obtenerElemento('nombre-producto').value.trim(),
    descripcion: obtenerElemento('descripcion-producto').value.trim(),
    precio: Number(obtenerElemento('precio-producto').value),
    id_categoria: Number(obtenerElemento('categoria-producto').value),
    minutos_preparacion: Number(obtenerElemento('preparacion-producto').value),
    existencias: Number(obtenerElemento('existencias-producto').value),
    disponible: obtenerElemento('disponibilidad-producto').checked,
  };
  if (!datosProducto.nombre || !datosProducto.descripcion) {
    mostrarNotificacion('Completa los campos con texto válido.');
    return;
  }

  const { identificadorProductoEnEdicion } = estadoInterfaz;
  try {
    if (identificadorProductoEnEdicion) {
      await ejecutarApi(`/productos/${identificadorProductoEnEdicion}`, { metodo: 'PUT', cuerpo: datosProducto });
    } else {
      await ejecutarApi('/productos', { metodo: 'POST', cuerpo: datosProducto });
    }
    cerrarDialogoActual();
    await finalizarCambioDeCatalogo();
    mostrarNotificacion('Producto guardado en la BD');
  } catch (error) {
    mostrarErrorApi('No se pudo guardar el producto', error);
  }
}

/* ---------- Categorías ---------- */

function representarCategoriasAdministracion() {
  obtenerElemento('categorias-administracion').replaceChildren(
    ...estadoAplicacion.categorias.map(crearBotonEliminarCategoria),
  );
}

function crearBotonEliminarCategoria(categoria) {
  const botonCategoria = clonarPlantilla('plantilla-categoria-administracion');
  botonCategoria.textContent = `${categoria.nombre} · Eliminar`;
  botonCategoria.addEventListener('click', () => confirmarEliminacionDeCategoria(categoria));
  return botonCategoria;
}

function confirmarEliminacionDeCategoria(categoria) {
  mostrarAviso('Eliminar categoría', `Se eliminará la categoría ${categoria.nombre}.`, async () => {
    try {
      await ejecutarApi(`/categorias/${categoria.identificador}`, { metodo: 'DELETE' });
      await cargarCatalogo();
      representarCategoriasAdministracion();
      mostrarNotificacion('Categoría eliminada');
    } catch (error) {
      mostrarErrorApi('No se pudo eliminar la categoría', error);
    }
  });
}

async function manejarEnvioDelFormularioCategoria(eventoFormulario) {
  eventoFormulario.preventDefault();
  const nombreCategoria = obtenerElemento('nombre-categoria').value.trim();
  if (!nombreCategoria) return;
  try {
    await ejecutarApi('/categorias', { metodo: 'POST', cuerpo: { nombre: nombreCategoria } });
    obtenerElemento('formulario-categoria').reset();
    await cargarCatalogo();
    representarCategoriasAdministracion();
    mostrarNotificacion('Categoría agregada');
  } catch (error) {
    mostrarErrorApi('No se pudo agregar la categoría', error);
  }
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
  botonEstado.addEventListener('click', () => alternarActivacionDelUsuario(usuario));
  return filaUsuario;
}

/** PATCH /usuarios/:id/activo: un usuario desactivado ya no puede iniciar sesión. */
async function alternarActivacionDelUsuario(usuario) {
  try {
    await ejecutarApi(`/usuarios/${usuario.identificador}/activo`, {
      metodo: 'PATCH',
      cuerpo: { activo: !usuario.activo },
    });
    await cargarUsuarios();
    representarUsuarios();
    mostrarNotificacion(usuario.activo ? 'Usuario desactivado: ya no puede iniciar sesión' : 'Usuario activado');
  } catch (error) {
    mostrarErrorApi('No se pudo actualizar el usuario', error);
  }
}

function abrirFormularioUsuario() {
  obtenerElemento('formulario-usuario').reset();
  obtenerElemento('error-usuario').textContent = '';
  abrirDialogo('dialogo-usuario');
}

/** POST /usuarios (solo administrador): crea la cuenta con el rol y la contraseña indicados. */
async function manejarEnvioDelFormularioUsuario(eventoFormulario) {
  eventoFormulario.preventDefault();
  try {
    await ejecutarApi('/usuarios', {
      metodo: 'POST',
      cuerpo: {
        nombre: obtenerElemento('nombre-usuario').value.trim(),
        correo: obtenerElemento('correo-usuario').value.trim().toLowerCase(),
        rol: ROL_POR_PERFIL[obtenerElemento('perfil-usuario').value],
        contrasena: obtenerElemento('contrasena-usuario').value,
      },
    });
    cerrarDialogoActual();
    await cargarUsuarios();
    representarUsuarios();
    mostrarNotificacion('Usuario creado en la BD');
  } catch (error) {
    obtenerElemento('error-usuario').textContent = error.message;
  }
}

function registrarEventosDeAdministracion() {
  obtenerElemento('formulario-producto').addEventListener('submit', manejarEnvioDelFormularioProducto);
  obtenerElemento('formulario-categoria').addEventListener('submit', manejarEnvioDelFormularioCategoria);
  obtenerElemento('formulario-usuario').addEventListener('submit', manejarEnvioDelFormularioUsuario);
  obtenerElemento('filtro-usuarios').addEventListener('change', representarUsuarios);
}
