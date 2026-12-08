/**
 * Perfil del usuario y acceso institucional simulado (registro, verificación e inicio de sesión).
 * No hay autenticación real ni se guardan contraseñas.
 * Depende de: utilidades.js, estado-aplicacion.js, navegacion.js
 */

/* ---------- Perfil ---------- */

function representarPerfil() {
  obtenerElemento('nombre-estudiante').value = obtenerUsuarioActual().nombre;
  obtenerElemento('estado-sesion').textContent = estadoAplicacion.sesionSimulada
    ? 'Sesión simulada en este navegador.'
    : 'Perfil de demostración · sin sesión real.';
}

function manejarEnvioDelFormularioPerfil(eventoFormulario) {
  eventoFormulario.preventDefault();
  const nombre = obtenerElemento('nombre-estudiante').value.trim();
  if (!nombre) return;
  obtenerUsuarioActual().nombre = nombre;
  guardarEstadoDeAplicacion();
  representarNavegacion();
  mostrarNotificacion('Perfil guardado');
}

function cerrarSesionSimulada() {
  estadoAplicacion.sesionSimulada = false;
  guardarEstadoDeAplicacion();
  representarPantallaActual();
  mostrarNotificacion('Sesión simulada cerrada');
}

/* ---------- Acceso institucional ---------- */

const OPERACIONES_ACCESO = {
  inicio: 'inicio',
  registro: 'registro',
  recuperacion: 'recuperacion',
  verificacion: 'verificacion',
};

function abrirFormularioDeAcceso() {
  obtenerElemento('formulario-acceso').reset();
  actualizarFormularioDeAcceso();
  abrirDialogo('dialogo-acceso');
}

/** Muestra y hace obligatorios solo los campos que necesita la operación elegida. */
function actualizarFormularioDeAcceso() {
  const operacion = obtenerElemento('operacion-acceso').value;
  const esRegistro = operacion === OPERACIONES_ACCESO.registro;
  const esVerificacion = operacion === OPERACIONES_ACCESO.verificacion;
  const requiereContrasena = [OPERACIONES_ACCESO.inicio, OPERACIONES_ACCESO.registro].includes(operacion);

  obtenerElemento('etiqueta-nombre-registro').hidden = !esRegistro;
  obtenerElemento('nombre-registro').required = esRegistro;
  obtenerElemento('etiqueta-contrasena').hidden = !requiereContrasena;
  obtenerElemento('contrasena-acceso').required = requiereContrasena;
  obtenerElemento('etiqueta-codigo').hidden = !esVerificacion;
  obtenerElemento('codigo-verificacion').required = esVerificacion;
  obtenerElemento('error-acceso').textContent = '';
}

/** Valida únicamente que el correo pertenezca al dominio institucional de demostración. */
function validarCorreoInstitucional(correo) {
  const [usuario, dominio, ...resto] = correo.toLowerCase().split('@');
  return resto.length === 0 && Boolean(usuario) && dominio === DOMINIO_INSTITUCIONAL_DEMOSTRACION;
}

function mostrarErrorDeAcceso(mensaje) {
  obtenerElemento('error-acceso').textContent = mensaje;
}

function manejarEnvioDelFormularioDeAcceso(eventoFormulario) {
  eventoFormulario.preventDefault();
  const correo = obtenerElemento('correo-institucional').value.trim().toLowerCase();
  const operacion = obtenerElemento('operacion-acceso').value;

  if (!validarCorreoInstitucional(correo)) {
    mostrarErrorDeAcceso('Correo institucional no válido para el dominio de demostración.');
    return;
  }

  const usuarioRegistrado = estadoAplicacion.usuarios.find((usuario) => usuario.correo === correo);
  if (usuarioRegistrado && !usuarioRegistrado.activo) {
    mostrarErrorDeAcceso('Cuenta de prueba desactivada.');
    return;
  }

  switch (operacion) {
    case OPERACIONES_ACCESO.recuperacion:
      mostrarAviso(
        'Recuperación simulada',
        'No se envió un correo ni se modificó una contraseña. El prototipo no almacena credenciales.',
      );
      return;
    case OPERACIONES_ACCESO.registro:
      registrarEstudiante(correo, usuarioRegistrado);
      return;
    default:
      iniciarSesionSimulada(operacion, usuarioRegistrado);
  }
}

/** Crea una cuenta local de estudiante pendiente de verificación. */
function registrarEstudiante(correo, usuarioRegistrado) {
  if (usuarioRegistrado) {
    mostrarErrorDeAcceso('Correo ya registrado en este navegador.');
    return;
  }
  const nombre = obtenerElemento('nombre-registro').value.trim();
  if (!nombre) {
    mostrarErrorDeAcceso('Nombre requerido.');
    return;
  }

  estadoAplicacion.usuarios.push({
    identificador: `estudiante-${Date.now()}`,
    nombre,
    correo,
    perfil: PERFILES.estudiante,
    activo: true,
    verificado: false,
  });
  guardarEstadoDeAplicacion();
  obtenerElemento('operacion-acceso').value = OPERACIONES_ACCESO.verificacion;
  actualizarFormularioDeAcceso();
  mostrarNotificacion('Registro local creado · verificación de prueba pendiente');
}

/** Inicia sesión (o verifica el correo y luego inicia sesión) con una cuenta local. */
function iniciarSesionSimulada(operacion, usuarioRegistrado) {
  if (!usuarioRegistrado) {
    mostrarErrorDeAcceso('Cuenta no registrada en este navegador.');
    return;
  }

  if (operacion === OPERACIONES_ACCESO.verificacion) {
    if (obtenerElemento('codigo-verificacion').value !== CODIGO_VERIFICACION_DEMOSTRACION) {
      mostrarErrorDeAcceso('Código de prueba incorrecto.');
      return;
    }
    usuarioRegistrado.verificado = true;
  } else if (usuarioRegistrado.verificado === false) {
    mostrarErrorDeAcceso('Verificación de correo pendiente. Selecciona Verificar correo.');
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

function registrarEventosDePerfilYAcceso() {
  obtenerElemento('formulario-perfil').addEventListener('submit', manejarEnvioDelFormularioPerfil);
  obtenerElemento('cerrar-sesion').addEventListener('click', cerrarSesionSimulada);
  obtenerElemento('formulario-acceso').addEventListener('submit', manejarEnvioDelFormularioDeAcceso);
  obtenerElemento('operacion-acceso').addEventListener('change', actualizarFormularioDeAcceso);
}
