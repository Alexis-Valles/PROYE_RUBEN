/**
 * Navegación entre vistas, menú por perfil, acceso rápido de demostración y refresco periódico.
 * Depende de: utilidades.js, estado-aplicacion.js, perfil-y-acceso.js (iniciarSesion) y de las
 * funciones de representación de cada vista (catalogo.js, pedidos.js, administracion.js, etc.).
 */

/** Vistas que comparten una misma sección <section id="vista-…"> del HTML. */
const PANTALLA_POR_VISTA = {
  favoritos: 'catalogo',
  historial: 'pedidos',
};

/** Vistas que el refresco periódico vuelve a pedir a la API. */
const VISTAS_CON_ACTUALIZACION = ['pedidos', 'historial', 'panel', 'reportes', 'calificaciones'];

/** Función que dibuja cada vista. Se resuelve al llamarla, cuando todos los scripts ya cargaron. */
function obtenerRepresentacionDeVista(nombreVista) {
  const representaciones = {
    catalogo: representarVistaCatalogo,
    favoritos: representarVistaCatalogo,
    pedidos: representarPedidos,
    historial: representarPedidos,
    productos: representarProductosAdministracion,
    usuarios: representarUsuarios,
    mensajes: representarMensajes,
    panel: representarIndicadores,
    reportes: representarIndicadores,
    calificaciones: representarCalificaciones,
    perfil: representarPerfil,
  };
  return representaciones[nombreVista];
}

function representarPantallaActual() {
  obtenerRepresentacionDeVista(estadoInterfaz.vistaActual)?.();
}

/** Vistas a las que puede entrar el perfil activo. */
function obtenerVistasPermitidas() {
  const vistasDelMenu = OPCIONES_NAVEGACION[estadoAplicacion.perfilActual].map((opcion) => opcion.vista);
  return esPerfilActual(PERFILES.estudiante) ? vistasDelMenu : [...vistasDelMenu, ...VISTAS_COMUNES_OPERATIVAS];
}

function obtenerVistaInicialDelPerfil(perfil = estadoAplicacion.perfilActual) {
  return OPCIONES_NAVEGACION[perfil][0].vista;
}

/** Dibuja el menú lateral e inferior y los datos del usuario en la cabecera. */
function representarNavegacion() {
  for (const identificadorContenedor of ['navegacion-principal', 'navegacion-inferior']) {
    const contenedorNavegacion = obtenerElemento(identificadorContenedor);
    contenedorNavegacion.replaceChildren(
      ...OPCIONES_NAVEGACION[estadoAplicacion.perfilActual].map(crearBotonDeNavegacion),
    );
  }

  document.querySelectorAll('[data-selector-perfil]').forEach((selectorPerfil) => {
    selectorPerfil.value = estadoAplicacion.perfilActual;
  });

  const usuarioActual = obtenerUsuarioActual();
  obtenerElemento('nombre-cabecera').textContent = usuarioActual.nombre;
  obtenerElemento('perfil-cabecera').textContent = estadoAplicacion.sesion ? estadoAplicacion.perfilActual : 'Sin sesión';
  obtenerElemento('iniciales-perfil').textContent = obtenerIniciales(usuarioActual.nombre);
}

function crearBotonDeNavegacion(opcionNavegacion) {
  const botonNavegacion = clonarPlantilla('plantilla-navegacion');
  botonNavegacion.dataset.vista = opcionNavegacion.vista;
  botonNavegacion.setAttribute('aria-label', opcionNavegacion.etiqueta);
  botonNavegacion.querySelector('span').textContent = opcionNavegacion.etiqueta;
  botonNavegacion.querySelector('use').setAttribute('href', `#simbolo-${opcionNavegacion.simbolo}`);
  if (estadoInterfaz.vistaActual === opcionNavegacion.vista) {
    botonNavegacion.setAttribute('aria-current', 'page');
  }
  return botonNavegacion;
}

/** Devuelve hasta dos iniciales en mayúsculas: «Alex Martínez» → «AM». */
function obtenerIniciales(nombreCompleto) {
  return nombreCompleto
    .split(' ')
    .slice(0, 2)
    .map((parteNombre) => parteNombre[0])
    .join('')
    .toUpperCase();
}

/**
 * Muestra una vista permitida para el perfil actual (o la inicial si no lo está) y pide a la
 * API los datos que necesita. Conserva la búsqueda y el carrito.
 * @param {string} nombreVista
 * @param {boolean} actualizarDireccion Si debe reflejar la vista en el hash de la URL.
 * @param {boolean} omitirCatalogo Si el catálogo ya se cargó justo antes (arranque) y no debe repetirse.
 */
function navegarAVista(nombreVista, actualizarDireccion = true, omitirCatalogo = false) {
  const vistasPermitidas = obtenerVistasPermitidas();
  const vistaDestino = vistasPermitidas.includes(nombreVista) ? nombreVista : vistasPermitidas[0];
  estadoInterfaz.vistaActual = vistaDestino;

  const identificadorPantalla = PANTALLA_POR_VISTA[vistaDestino] || vistaDestino;
  document.querySelectorAll('[data-pantalla]').forEach((pantalla) => {
    pantalla.hidden = pantalla.id !== `vista-${identificadorPantalla}`;
  });

  actualizarVisibilidadDelCarrito();
  obtenerElemento('titulo-catalogo').textContent = vistaDestino === 'favoritos' ? 'Favoritos' : 'Menú de hoy';

  if (actualizarDireccion) {
    // Con file:// algunos navegadores bloquean replaceState (origen nulo); la vista se dibuja igual.
    try {
      history.replaceState(null, '', `#${vistaDestino}`);
    } catch {
      /* sin acción */
    }
  }

  representarNavegacion();
  representarPantallaActual();
  cargarDatosDeVista(vistaDestino, { omitirCatalogo });
}

/**
 * Trae de la API lo que necesita la vista y la vuelve a dibujar.
 * @param {string} nombreVista
 * @param {{esRefresco?: boolean, omitirCatalogo?: boolean}} opciones `esRefresco`: llamada del
 *   refresco periódico (no repite los privilegios); `omitirCatalogo`: el catálogo ya está cargado.
 */
async function cargarDatosDeVista(nombreVista, { esRefresco = false, omitirCatalogo = false } = {}) {
  try {
    if (!omitirCatalogo && ['catalogo', 'favoritos', 'productos'].includes(nombreVista)) await cargarCatalogo();
    if (['pedidos', 'historial', 'calificaciones'].includes(nombreVista)) await cargarPedidos();
    if (nombreVista === 'usuarios') await cargarUsuarios();
    if (['panel', 'reportes'].includes(nombreVista)) await cargarReporte({ incluirPrivilegios: !esRefresco });
    if (nombreVista === estadoInterfaz.vistaActual) representarPantallaActual();
    representarCarrito();
  } catch (error) {
    mostrarNotificacion(error.message);
  }
}

/** Refresca cada pocos segundos las vistas que cambian por acciones de otros perfiles. */
function iniciarActualizacionPeriodica() {
  window.setInterval(() => {
    if (document.visibilityState !== 'visible' || document.querySelector('dialog[open]')) return;
    if (VISTAS_CON_ACTUALIZACION.includes(estadoInterfaz.vistaActual) && estadoAplicacion.sesion) {
      cargarDatosDeVista(estadoInterfaz.vistaActual, { esRefresco: true });
    }
  }, INTERVALO_ACTUALIZACION_MS);
}

/** El panel de carrito solo aparece para estudiantes en el catálogo o en favoritos. */
function actualizarVisibilidadDelCarrito() {
  const esEstudiante = esPerfilActual(PERFILES.estudiante);
  const mostrarCarrito = esEstudiante && esVistaDeCatalogo();
  obtenerElemento('distribucion-principal').classList.toggle('con-carrito', mostrarCarrito);
  obtenerElemento('ubicacion-carrito').hidden = !mostrarCarrito;
  document.querySelectorAll('[data-accion="abrir-carrito"]').forEach((botonCarrito) => {
    botonCarrito.hidden = !esEstudiante;
  });
}

function esVistaDeCatalogo() {
  return ['catalogo', 'favoritos'].includes(estadoInterfaz.vistaActual);
}

/**
 * El selector de perfil hace un inicio de sesión rápido con la cuenta de demostración de ese perfil.
 * Sin cuenta de demostración (ACCESOS_DEMO borrado) abre el formulario de acceso.
 */
async function manejarCambioDePerfil(perfilSeleccionado) {
  cerrarDialogoActual();
  const acceso = ACCESOS_DEMO[perfilSeleccionado];
  if (!acceso) {
    representarNavegacion();
    abrirFormularioDeAcceso();
    return;
  }
  try {
    await iniciarSesion(acceso.correo, acceso.contrasena);
  } catch (error) {
    representarNavegacion();
    mostrarErrorApi('No se pudo iniciar sesión', error);
  }
}

/** Acciones genéricas lanzadas desde botones con atributo data-accion. */
function obtenerAccionesGenerales() {
  return {
    'abrir-carrito': abrirCarritoMovil,
    'crear-producto': () => abrirFormularioProducto(),
    'crear-usuario': abrirFormularioUsuario,
    acceso: abrirFormularioDeAcceso,
    notificaciones: mostrarNotificacionesDelUsuario,
    ayuda: () =>
      mostrarAviso(
        'Ayuda y soporte',
        'Entregas únicamente dentro del campus. Pago en efectivo al recibir o recoger. ' +
          'Puntos de entrega ilustrativos. El chat de Mensajes es simulado.',
      ),
  };
}

function registrarEventosDeNavegacion() {
  // Delegación de clics: [data-vista], [data-cerrar-dialogo] y [data-accion].
  document.addEventListener('click', (eventoClic) => {
    const botonVista = eventoClic.target.closest('[data-vista]');
    if (botonVista) {
      navegarAVista(botonVista.dataset.vista);
      return;
    }
    if (eventoClic.target.closest('[data-cerrar-dialogo]')) {
      cerrarDialogoActual();
      return;
    }
    const botonAccion = eventoClic.target.closest('[data-accion]');
    if (botonAccion) obtenerAccionesGenerales()[botonAccion.dataset.accion]?.();
  });

  document.querySelectorAll('[data-selector-perfil]').forEach((selectorPerfil) => {
    selectorPerfil.addEventListener('change', (eventoCambio) => manejarCambioDePerfil(eventoCambio.target.value));
  });

  window.addEventListener('hashchange', () => {
    const vista = location.hash.slice(1);
    // Ignora los hashes que no son vistas del perfil (p. ej. el enlace «Ir al contenido»).
    if (!obtenerVistasPermitidas().includes(vista)) return;
    navegarAVista(vista, false);
  });
}
