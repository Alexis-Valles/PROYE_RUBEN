/**
 * Traduce errores de la BD a respuestas HTTP con mensajes claros.
 * Los SIGNAL (MySQL) o RAISE EXCEPTION (PostgreSQL) de los procedimientos y
 * triggers llegan con su mensaje. bd/postgres.js convierte las SQLSTATE de
 * PostgreSQL al errno de MySQL equivalente, así que esta tabla sirve para los dos.
 */
import { config } from './config.js';

const EN_SUPABASE = config.motor === 'supabase';
export class ErrorApi extends Error {
  constructor(estado, mensaje, origen = 'api') {
    super(mensaje);
    this.estado = estado;
    this.origen = origen;
  }
}

const ERRORES_BD = {
  1644: [409, 'regla de negocio en la BD (SIGNAL)'],        // ER_SIGNAL_EXCEPTION
  1062: [409, 'restricción UNIQUE'],                         // ER_DUP_ENTRY
  1451: [409, 'llave foránea (registro en uso)'],            // ER_ROW_IS_REFERENCED_2
  1452: [400, 'llave foránea (referencia inexistente)'],     // ER_NO_REFERENCED_ROW_2
  3819: [400, 'restricción CHECK'],                          // MySQL ER_CHECK_CONSTRAINT_VIOLATED
  4025: [400, 'restricción CHECK'],                          // MariaDB ER_CONSTRAINT_FAILED
  1048: [400, 'restricción NOT NULL'],                       // ER_BAD_NULL_ERROR
  1406: [400, 'longitud de columna'],                        // ER_DATA_TOO_LONG
  1142: [403, 'privilegios del rol de BD'],                  // ER_TABLEACCESS_DENIED_ERROR
  1143: [403, 'privilegios del rol de BD'],                  // ER_COLUMNACCESS_DENIED_ERROR
  1370: [403, 'privilegios del rol de BD'],                  // ER_PROCACCESS_DENIED_ERROR
  1227: [403, 'privilegios del rol de BD'],                  // ER_SPECIFIC_ACCESS_DENIED_ERROR
  1205: [409, 'bloqueo (lock wait timeout)'],
  1213: [409, 'interbloqueo (deadlock); reintenta'],
  1045: [503, 'credenciales de la API en MySQL'],
  1044: [503, 'acceso de la cuenta de BD a la base'],        // ER_DBACCESS_DENIED_ERROR
};

export function traducirError(error) {
  if (error instanceof ErrorApi) return error;
  const conocido = ERRORES_BD[error?.errno];
  if (conocido) {
    const [estado, origen] = conocido;
    const mensaje = error.errno === 1044
      ? (EN_SUPABASE
        ? 'La base de datos de Supabase indicada en SUPABASE_DB no existe.'
        : 'La cuenta de BD de la API no tiene acceso a la base de datos. Revisa que el rol esté concedido y activo, o reinstala con instalar.ps1.')
      : estado === 503
      ? (EN_SUPABASE
        ? 'La API no pudo autenticarse en Supabase. Revisa SUPABASE_HOST, SUPABASE_TENANT y SUPABASE_APP_PASS en backend/.env, y que npm run supabase:instalar se haya ejecutado.'
        : 'La API no pudo autenticarse en MySQL. Revisa backend/.env y que database/cafeteria_tec2.sql se haya ejecutado.')
      : error.sqlMessage || error.message;
    return new ErrorApi(estado, mensaje, origen);
  }
  if (error?.code === 'PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED') {
    return new ErrorApi(
      503,
      'MySQL exige la llave pública RSA para autenticar (caching_sha2_password sin TLS). Activa BD_PERMITIR_LLAVE_PUBLICA=true en backend/.env (solo en conexión local) o usa TLS.',
      'conexión',
    );
  }
  if (['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT'].includes(error?.code)) {
    return new ErrorApi(503, EN_SUPABASE
      ? 'No hay conexión con Supabase. Revisa SUPABASE_HOST y tu conexión a internet.'
      : 'No hay conexión con el servidor MySQL.', 'conexión');
  }
  console.error('[api] Error no controlado:', error);
  return new ErrorApi(500, 'Error interno del servidor', 'api');
}
