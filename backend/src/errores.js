/**
 * Traduce errores de PostgreSQL (SQLSTATE) a respuestas HTTP con mensajes claros.
 * Los RAISE EXCEPTION del procedimiento y los triggers (SQLSTATE P0001) llegan
 * con su mensaje en español tal como se escribió en la BD.
 */
export class ErrorApi extends Error {
  constructor(estado, mensaje, origen = 'api') {
    super(mensaje);
    this.estado = estado;
    this.origen = origen;
  }
}

const ERRORES_BD = {
  P0001: [409, 'regla de negocio en la BD (RAISE)'],
  '23505': [409, 'restricción UNIQUE'],
  '23503': [409, 'llave foránea'],              // se afina en traducirError según el mensaje
  '23514': [400, 'restricción CHECK'],
  '23502': [400, 'restricción NOT NULL'],
  '22001': [400, 'longitud de columna'],
  '42501': [403, 'privilegios del rol de BD'],
  '40001': [409, 'conflicto de serialización; reintenta'],
  '40P01': [409, 'interbloqueo (deadlock); reintenta'],
  '28P01': [503, 'credenciales de la API en la BD'],
  '28000': [503, 'credenciales de la API en la BD'],
  '3D000': [503, 'base de datos inexistente'],
};

const CODIGOS_CONEXION = ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', '57P01'];

export function traducirError(error) {
  if (error instanceof ErrorApi) return error;
  const codigo = error?.code;
  const conocido = ERRORES_BD[codigo];
  if (conocido) {
    let [estado, origen] = conocido;
    let mensaje = error.message;
    if (codigo === '23503') {
      // Borrar o actualizar un registro referenciado (409) vs. referencia inexistente (400)
      if (/^update or delete on table/i.test(error.message)) {
        origen = 'llave foránea (registro en uso)';
      } else {
        estado = 400;
        origen = 'llave foránea (referencia inexistente)';
      }
    } else if (estado === 503) {
      mensaje = codigo === '3D000'
        ? 'La base de datos configurada no existe. Revisa SUPABASE_DB en backend/.env.'
        : 'La API no pudo autenticarse en Supabase. Revisa backend/.env y ejecuta npm run bd:instalar.';
    }
    return new ErrorApi(estado, mensaje, origen);
  }
  if (CODIGOS_CONEXION.includes(codigo)
      || /timeout exceeded when trying to connect|tenant or user not found|connection terminated/i.test(error?.message ?? '')) {
    return new ErrorApi(503, 'No hay conexión con Supabase (PostgreSQL).', 'conexión');
  }
  console.error('[api] Error no controlado:', error);
  return new ErrorApi(500, 'Error interno del servidor', 'api');
}
