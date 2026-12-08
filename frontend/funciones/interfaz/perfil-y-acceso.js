/**
 * Sesión, perfil del usuario, acceso institucional (inicio de sesión y registro) y notificaciones.
 * La autenticación la hace la API: la contraseña se guarda como hash en la base de datos y la
 * sesión es un token que se conserva en el navegador.
 * Depende de: utilidades.js, estado-aplicacion.js, api.js, navegacion.js
 */

/* ---------- Sesión ---------- */

/** Guarda la sesión recibida de la API, carga lo propio del rol y abre la vista inicial del perfil. */
async function establecerSesion({ token, usuario }) {
  estadoAplicacion.sesion = { token, usuario };
  guardarSesion(estadoAplicacion.sesion);
  estadoAplicacion.perfilActual = PERFIL_POR_ROL[usuario.rol] || PERFILES.estudiante;
  reiniciarDatosDeLaSesion();
  estadoInterfaz.pedidoRelacionadoConChat = null;
  if (usuario.rol === ROL_POR_PERFIL[PERFILES.repartidor]) {
    const disponibilidad = await ejecutarApi('/repartidor/disponibilidad').catch(() => ({ disponible: true }));
    estadoAplicacion.disponibilidadRepartidor = disponibilidad.disponible;
  }
  navegarAVista(obtenerVistaInicialDelPerfil());
}

function cerrarSesionLocal() {
  estadoAplicacion.sesion = null;
  guardarSesion(null);
  estadoAplicacion.perfilActual = PERFILES.estudiante;
  reiniciarDatosDeLaSesion();
  navegarAVista('catalogo');
}

/** Descarta los datos que dependen de quién tiene la sesión. */
function reiniciarDatosDeLaSesion() {
  estadoAplicacion.pedidos = [];
  estadoAplicacion.usuarios = [];
  estadoAplicacion.reporte = null;
  estadoAplicacion.privilegios = null;
  estadoAplicacion.conectividad = null;
}

async function iniciarSesion(correo, contrasena) {
  const datosSesion = await llamarApi('/auth/login', { metodo: 'POST', cuerpo: { correo, contrasena } });
  await establecerSesion(datosSesion);
  mostrarNotificacion(`Sesión iniciada: ${datosSesion.usuario.nombre} (${PERFIL_POR_ROL[datosSesion.usuario.rol]})`);
}

/**
 * Al arrancar, comprueba con la API que la sesión guardada siga vigente.
 * Si el servidor responde 401 la descarta; si no hay conexión la conserva.
 */
async function restaurarSesionGuardada() {
  if (!estadoAplicacion.sesion) return;
  try {
    const { usuario } = await llamarApi('/auth/yo');
    estadoAplicacion.sesion.usuario = usuario;
    guardarSesion(estadoAplicacion.sesion);
    estadoAplicacion.perfilActual = PERFIL_POR_ROL[usuario.rol] || PERFILES.estudiante;
    if (usuario.rol === ROL_POR_PERFIL[PERFILES.repartidor]) {
      estadoAplicacion.disponibilidadRepartidor = (await llamarApi('/repartidor/disponibilidad')).disponible;
    }
  } catch (error) {
    if (error.estado === 401) {
      estadoAplicacion.sesion = null;
      guardarSesion(null);
      estadoAplicacion.perfilActual = PERFILES.estudiante;
    }
  }
}

/* ---------- Perfil ---------- */

function representarPerfil() {
  const { sesion } = estadoAplicacion;
  obtenerElemento('nombre-estudiante').value = obtenerUsuarioActual().nombre;
  obtenerElemento('nombre-estudiante').disabled = !sesion;
  obtenerElemento('estado-sesion').textContent = sesion
    ? `Sesión: ${sesion.usuario.correo} · ${estadoAplicacion.perfilActual}. ` +
      `La API usa la cuenta de BD bison_${sesion.usuario.rol} con el rol rol_${sesion.usuario.rol}.`
    : 'Sin sesión. Usa «Acceso institucional» o el acceso rápido del menú.';
  obtenerElemento('cerrar-sesion').hidden = !sesion;
}

/** PATCH /auth/yo: guarda el nombre del usuario en la base de datos. */
async function manejarEnvioDelFormularioPerfil(eventoFormulario) {
  eventoFormulario.preventDefault();
  const nombre = obtenerElemento('nombre-estudiante').value.trim();
  if (!nombre || !estadoAplicacion.sesion) return;
  try {
    const { usuario } = await ejecutarApi('/auth/yo', { metodo: 'PATCH', cuerpo: { nombre } });
    estadoAplicacion.sesion.usuario = usuario;
    guardarSesion(estadoAplicacion.sesion);
    representarNavegacion();
    mostrarNotificacion('Perfil guardado');
  } catch (error) {
    mostrarErrorApi('No se pudo guardar el perfil', error);
  }
}

function cerrarSesion() {
  cerrarSesionLocal();
  mostrarNotificacion('Sesión cerrada');
}

/* ---------- Acceso institucional ---------- */

const OPERACIONES_ACCESO = {
  inicio: 'inicio',
  registro: 'registro',
  recuperacion: 'recuperacion',
};

/** Abre el formulario de acceso; `mensaje` opcional explica por qué se pidió iniciar sesión. */
function abrirFormularioDeAcceso(mensaje = '') {
  obtenerElemento('formulario-acceso').reset();
  actualizarFormularioDeAcceso();
  mostrarErrorDeAcceso(mensaje);
  abrirDialogo('dialogo-acceso');
}

/** Muestra y hace obligatorios solo los campos que necesita la operación elegida. */
function actualizarFormularioDeAcceso() {
  const operacion = obtenerElemento('operacion-acceso').value;
  const esRegistro = operacion === OPERACIONES_ACCESO.registro;
  const requiereContrasena = [OPERACIONES_ACCESO.inicio, OPERACIONES_ACCESO.registro].includes(operacion);

  obtenerElemento('etiqueta-nombre-registro').hidden = !esRegistro;
  obtenerElemento('nombre-registro').required = esRegistro;
  obtenerElemento('etiqueta-contrasena').hidden = !requiereContrasena;
  obtenerElemento('contrasena-acceso').required = requiereContrasena;
  obtenerElemento('error-acceso').textContent = '';
}

/** Valida que el correo pertenezca al dominio institucional (la API vuelve a validarlo). */
function validarCorreoInstitucional(correo) {
  const [usuario, dominio, ...resto] = correo.toLowerCase().split('@');
  return resto.length === 0 && Boolean(usuario) && dominio === DOMINIO_INSTITUCIONAL_DEMOSTRACION;
}

function mostrarErrorDeAcceso(mensaje) {
  obtenerElemento('error-acceso').textContent = mensaje;
}

async function manejarEnvioDelFormularioDeAcceso(eventoFormulario) {
  eventoFormulario.preventDefault();
  const correo = obtenerElemento('correo-institucional').value.trim().toLowerCase();
  const contrasena = obtenerElemento('contrasena-acceso').value;
  const operacion = obtenerElemento('operacion-acceso').value;

  if (!validarCorreoInstitucional(correo)) {
    mostrarErrorDeAcceso(`Usa tu correo @${DOMINIO_INSTITUCIONAL_DEMOSTRACION}.`);
    return;
  }
  if (operacion === OPERACIONES_ACCESO.recuperacion) {
    mostrarAviso(
      'Recuperar contraseña',
      'Pide al administrador que restablezca tu contraseña. No se envían correos desde el prototipo.',
    );
    return;
  }

  try {
    if (operacion === OPERACIONES_ACCESO.registro) await registrarEstudiante(correo, contrasena);
    else await iniciarSesion(correo, contrasena);
    obtenerElemento('contrasena-acceso').value = '';
    cerrarDialogoActual();
  } catch (error) {
    mostrarErrorDeAcceso(error.message);
  }
}

/** POST /auth/registro: crea la cuenta de estudiante (usuario + estudiante en una transacción) y abre sesión. */
async function registrarEstudiante(correo, contrasena) {
  const datosSesion = await llamarApi('/auth/registro', {
    metodo: 'POST',
    cuerpo: { nombre: obtenerElemento('nombre-registro').value.trim(), correo, contrasena },
  });
  await establecerSesion(datosSesion);
  mostrarNotificacion('Cuenta de estudiante creada en la BD');
}

/* ---------- Notificaciones ---------- */

/** Lista las notificaciones que generan los triggers de la BD y las marca como leídas. */
async function mostrarNotificacionesDelUsuario() {
  if (!estadoAplicacion.sesion) {
    mostrarAviso('Sin sesión', 'Inicia sesión para ver tus notificaciones.');
    return;
  }
  try {
    const notificaciones = await ejecutarApi('/notificaciones');
    const lineas = notificaciones.map((notificacion) => {
      const marcaNoLeida = notificacion.leida ? '' : '● ';
      const fecha = FORMATO_FECHA.format(new Date(fechaDesdeBd(notificacion.fecha_creacion)));
      return `${marcaNoLeida}${fecha} · ${notificacion.mensaje}`;
    });
    mostrarAviso(
      'Notificaciones',
      lineas.length ? `${lineas.join('\n')}\n\nGeneradas por triggers de la BD.` : 'Sin notificaciones.',
    );
    if (notificaciones.some((notificacion) => !notificacion.leida)) {
      await ejecutarApi('/notificaciones/leidas', { metodo: 'PATCH' });
    }
  } catch (error) {
    mostrarErrorApi('No se pudieron leer las notificaciones', error);
  }
}

function registrarEventosDePerfilYAcceso() {
  obtenerElemento('formulario-perfil').addEventListener('submit', manejarEnvioDelFormularioPerfil);
  obtenerElemento('cerrar-sesion').addEventListener('click', cerrarSesion);
  obtenerElemento('formulario-acceso').addEventListener('submit', manejarEnvioDelFormularioDeAcceso);
  obtenerElemento('operacion-acceso').addEventListener('change', actualizarFormularioDeAcceso);
}
