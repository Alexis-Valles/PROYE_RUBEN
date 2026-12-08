/**
 * Cliente de la API REST de Bison Delivery y conversión de sus filas al esquema de la interfaz.
 * Si index.html se abre con file:// o desde GitHub Pages (*.github.io) apunta a
 * http://localhost:3000; si lo sirve el backend (npm start en backend/), usa la misma dirección.
 * Depende de: configuracion.js, almacenamiento-local.js (leerSesionGuardada)
 */

const SIN_BACKEND_PROPIO = location.protocol === 'file:' || location.hostname.endsWith('github.io');
const URL_API = SIN_BACKEND_PROPIO ? 'http://localhost:3000/api' : '/api';

/**
 * Llama a la API con el token de la sesión guardada.
 * @param {string} ruta Ruta relativa a /api (por ejemplo '/productos').
 * @param {{metodo?: string, cuerpo?: object, comoArchivo?: boolean}} opciones
 * @returns {Promise<any>} El JSON de la respuesta (o un Blob si `comoArchivo`).
 * @throws {Error} Con el mensaje del servidor; `estado` es el código HTTP (0 sin conexión).
 */
async function llamarApi(ruta, { metodo = 'GET', cuerpo, comoArchivo = false } = {}) {
  const sesion = leerSesionGuardada();
  const encabezados = {};
  if (cuerpo !== undefined) encabezados['Content-Type'] = 'application/json';
  if (sesion) encabezados.Authorization = `Bearer ${sesion.token}`;

  let respuesta;
  try {
    respuesta = await fetch(URL_API + ruta, {
      method: metodo,
      headers: encabezados,
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
  } catch {
    const errorConexion = new Error('No hay conexión con la API. ¿Está corriendo el backend (npm start)?');
    errorConexion.estado = 0;
    throw errorConexion;
  }

  if (respuesta.ok && comoArchivo) return respuesta.blob();
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    const errorApi = new Error(datos.error || `Error ${respuesta.status}`);
    errorApi.estado = respuesta.status;
    errorApi.origen = datos.origen;
    throw errorApi;
  }
  return datos;
}

/* ---------- Conversión de filas de la API ---------- */

/** Convierte 'AAAA-MM-DD HH:MM:SS' de la API a ISO para `new Date()`. */
function fechaDesdeBd(textoFecha) {
  return textoFecha ? String(textoFecha).replace(' ', 'T') : null;
}

function productoDesdeApi(fila) {
  return {
    identificador: fila.id_producto,
    nombre: fila.nombre,
    descripcion: fila.descripcion || '',
    precio: Number(fila.precio),
    categoria: fila.categoria,
    idCategoria: fila.id_categoria,
    imagen: fila.url_imagen,
    minutos: fila.minutos_preparacion,
    preparacion: `${fila.minutos_preparacion} min aprox.`,
    // `disponible`: se puede pedir ahora (marcado disponible y con existencias).
    disponible: Boolean(fila.se_puede_pedir),
    marcadoDisponible: Boolean(fila.disponible),
    existencias: fila.existencias,
    existenciasMinimas: fila.existencias_minimas,
  };
}

function categoriaDesdeApi(fila) {
  return { identificador: fila.id_categoria, nombre: fila.nombre };
}

function ubicacionDesdeApi(fila) {
  return { identificador: fila.id_ubicacion, nombre: fila.nombre };
}

function pedidoDesdeApi(fila) {
  return {
    identificador: fila.id_pedido,
    identificadorEstudiante: fila.id_estudiante,
    nombreEstudiante: fila.estudiante,
    modalidad: fila.modalidad,
    puntoEntrega: fila.punto_entrega,
    estado: fila.estado,
    total: Number(fila.total),
    resumenProductos: fila.resumen_productos || '',
    notas: fila.notas,
    fecha: fechaDesdeBd(fila.fecha_creacion),
    minutosEstimados: fila.minutos_estimados,
    estadoPago: fila.estado_pago,
    repartidorAsignado: fila.id_repartidor,
    nombreRepartidor: fila.repartidor,
    calificacion: fila.calificacion
      ? { estrellas: fila.calificacion, resena: fila.resena || '', fecha: fechaDesdeBd(fila.fecha_resena) }
      : null,
  };
}

function usuarioDesdeApi(fila) {
  return {
    identificador: fila.id_usuario,
    nombre: fila.nombre,
    correo: fila.correo,
    perfil: PERFIL_POR_ROL[fila.rol] || fila.rol,
    activo: Boolean(fila.activo),
  };
}
