/**
 * Persistencia en el localStorage de este navegador.
 * Solo se guardan las preferencias de la interfaz (carrito, favoritos, chat simulado,
 * modalidad y punto de entrega) y la sesión (token). Los datos de negocio viven en la base de datos.
 * Depende de: configuracion.js, datos-iniciales.js
 */

const CLAVE_ALMACENAMIENTO_APLICACION = 'bison-preferencias-v2';
const CLAVE_SESION = 'bison-sesion-v2';

/**
 * Recupera las preferencias guardadas.
 * @returns {object|null} El objeto guardado, o null si no existe o no es válido.
 */
function recuperarDatosDelAlmacenamientoLocal() {
  try {
    const textoGuardado = localStorage.getItem(CLAVE_ALMACENAMIENTO_APLICACION);
    const estadoGuardado = textoGuardado ? JSON.parse(textoGuardado) : null;
    const esObjetoValido =
      estadoGuardado && typeof estadoGuardado === 'object' && !Array.isArray(estadoGuardado);
    return esObjetoValido ? estadoGuardado : null;
  } catch {
    return null;
  }
}

/**
 * Guarda las preferencias de la interfaz.
 * @param {object} preferencias Objeto serializable con las claves de PREFERENCIAS_INICIALES.
 * @returns {boolean} true si se guardó; false si el navegador lo impide.
 */
function guardarDatosEnAlmacenamientoLocal(preferencias) {
  try {
    localStorage.setItem(CLAVE_ALMACENAMIENTO_APLICACION, JSON.stringify(preferencias));
    return true;
  } catch {
    return false;
  }
}

/**
 * Lee la sesión guardada ({ token, usuario }).
 * @returns {object|null} La sesión, o null si no existe o no es válida.
 */
function leerSesionGuardada() {
  try {
    const sesion = JSON.parse(localStorage.getItem(CLAVE_SESION) || 'null');
    return sesion && typeof sesion.token === 'string' && sesion.usuario ? sesion : null;
  } catch {
    return null;
  }
}

/** Guarda la sesión, o la borra si se recibe null. Sin almacenamiento, la sesión dura lo que la pestaña. */
function guardarSesion(sesion) {
  try {
    if (sesion) localStorage.setItem(CLAVE_SESION, JSON.stringify(sesion));
    else localStorage.removeItem(CLAVE_SESION);
  } catch {
    /* sin acción */
  }
}
