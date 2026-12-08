/**
 * Motor PostgreSQL (Supabase) mediante el driver pg, con la misma interfaz que
 * mysql.js. Paralelo con JDBC: Pool ≈ DataSource, query(sql, [..]) ≈
 * PreparedStatement, CALL ≈ CallableStatement.
 *
 * Igual que en MySQL hay un pool por rol de la aplicación. Todos entran con la
 * cuenta bison_app (miembro de los 5 roles sin heredar sus privilegios) y cada
 * conexión física hace SET ROLE rol_x al abrirse, así que los privilegios los
 * impone PostgreSQL (database/postgres/roles.sql).
 *
 * Las rutas escriben el SQL con placeholders ? (estilo MySQL); aquí se
 * convierten a $1, $2… Los errores de PostgreSQL (SQLSTATE) se traducen al
 * código de MySQL equivalente (errno) para que errores.js y las rutas los
 * manejen igual con los dos motores.
 */
import pg from 'pg';
import { config } from '../config.js';
import { ErrorApi } from '../errores.js';

export const NOMBRE_MOTOR = 'PostgreSQL (Supabase)';

// Tipos: mismos valores que mysql2 con decimalNumbers y dateStrings.
pg.types.setTypeParser(pg.types.builtins.NUMERIC, valor => Number(valor));
pg.types.setTypeParser(pg.types.builtins.INT8, valor => Number(valor));            // COUNT(*)
pg.types.setTypeParser(pg.types.builtins.TIMESTAMP, valor => valor.replace(/\.\d+$/, ''));
pg.types.setTypeParser(pg.types.builtins.DATE, valor => valor);

const pools = new Map();

/** Conexiones físicas de Supabase: el pooler en modo sesión (puerto 5432) mantiene SET ROLE. */
function obtenerPool(rolApp) {
  if (pools.has(rolApp)) return pools.get(rolApp);
  const cuenta = config.cuentas[rolApp];
  if (!cuenta) throw new Error(`Rol de aplicación desconocido: ${rolApp}`);
  const { host, puerto, nombre, esquema, ssl, app } = config.supabase;
  if (!app.configurado) {
    throw new ErrorApi(503,
      'DB_MOTOR=supabase pero faltan SUPABASE_HOST o SUPABASE_APP_PASS en backend/.env', 'conexión a Supabase');
  }

  const pool = new pg.Pool({
    host, port: puerto, database: nombre, user: app.usuario, password: app.contrasena, ssl,
    max: 2,                       // 5 roles × 2: dentro del límite del pooler de Supabase
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
  });
  // Las consultas de un cliente de pg se ejecutan en orden: esto corre antes de cualquier otra.
  pool.on('connect', cliente => {
    cliente.query(`SET ROLE ${pg.escapeIdentifier(cuenta.rolBd)}`)
      .catch(error => console.error(`[bd] No se pudo activar ${cuenta.rolBd}:`, error.message));
    cliente.query(`SET search_path TO ${pg.escapeIdentifier(esquema)}`)
      .catch(error => console.error(`[bd] No se pudo fijar el esquema ${esquema}:`, error.message));
  });
  // Evita que un error en una conexión inactiva tumbe el proceso.
  pool.on('error', error => console.error('[bd] Conexión de Supabase cerrada:', error.message));

  pools.set(rolApp, pool);
  return pool;
}

/** Convierte los ? del SQL a $1, $2… (sin tocar los que estén dentro de comillas). */
function aPlaceholdersPg(sql) {
  let resultado = '';
  let numero = 0;
  let comilla = null;
  for (const caracter of sql) {
    if (comilla) {
      if (caracter === comilla) comilla = null;
    } else if (caracter === "'" || caracter === '"') {
      comilla = caracter;
    } else if (caracter === '?') {
      numero += 1;
      resultado += `$${numero}`;
      continue;
    }
    resultado += caracter;
  }
  return resultado;
}

// SQLSTATE de PostgreSQL → errno de MySQL con el mismo significado (ver errores.js)
const SQLSTATE_A_ERRNO = {
  P0001: 1644,   // RAISE EXCEPTION ≈ SIGNAL
  23505: 1062,   // unique_violation
  23001: 1451,   // restrict_violation (FK con ON DELETE RESTRICT: registro en uso)
  23514: 3819,   // check_violation
  23502: 1048,   // not_null_violation
  22001: 1406,   // string_data_right_truncation
  42501: 1142,   // insufficient_privilege
  '55P03': 1205,  // lock_not_available
  '40P01': 1213, // deadlock_detected
  40001: 1213,   // serialization_failure (SERIALIZABLE): reintentar
  '28P01': 1045, // invalid_password
  28000: 1045,   // invalid_authorization_specification
  '3D000': 1044, // invalid_catalog_name
};

const CODIGOS_CONEXION = ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', '57P01'];

function esErrorDeConexion(error) {
  return CODIGOS_CONEXION.includes(error?.code) || /timeout exceeded when trying to connect|Connection terminated/i.test(error?.message ?? '');
}

/** Agrega errno y sqlMessage (como mysql2) al error de pg. */
function adaptarError(error) {
  if (error instanceof ErrorApi || error?.errno) return error;
  let errno = SQLSTATE_A_ERRNO[error?.code];
  if (error?.code === '23503') {
    // La misma SQLSTATE sirve para borrar algo en uso y para referenciar algo inexistente.
    errno = /^update or delete on table/i.test(error.message) ? 1451 : 1452;
  }
  // El pooler de Supabase responde así si el usuario.tenant no existe.
  if (!errno && /Tenant or user not found/i.test(error?.message ?? '')) errno = 1045;
  if (esErrorDeConexion(error)) error.code = 'ECONNREFUSED';
  if (errno) error.errno = errno;
  error.sqlMessage ??= error.message;
  return error;
}

/** Convierte el resultado de pg a lo que devuelve mysql2: filas o { affectedRows }. */
function aResultado(resultado) {
  if (resultado.command === 'SELECT' || resultado.fields?.length) return resultado.rows;
  return { affectedRows: resultado.rowCount ?? 0 };
}

async function ejecutar(ejecutor, sql, parametros = [], { convertir = true } = {}) {
  try {
    return aResultado(await ejecutor.query(convertir ? aPlaceholdersPg(sql) : sql, parametros.map(valor => valor ?? null)));
  } catch (error) {
    throw adaptarError(error);
  }
}

/** INSERT … RETURNING <columnaId>: equivalente a LAST_INSERT_ID(). */
async function ejecutarInsert(ejecutor, sql, parametros, columnaId) {
  const filas = await ejecutar(ejecutor, `${sql} RETURNING ${pg.escapeIdentifier(columnaId)}`, parametros);
  return filas[0]?.[columnaId];
}

function envolver(cliente) {
  return {
    consultar: (sql, parametros) => ejecutar(cliente, sql, parametros),
    async consultarUno(sql, parametros) {
      const filas = await ejecutar(cliente, sql, parametros);
      return filas[0] ?? null;
    },
    insertar: (sql, parametros, columnaId) => ejecutarInsert(cliente, sql, parametros, columnaId),
    ejecutarSql: sql => ejecutar(cliente, sql),
    nativa: cliente,
  };
}

export function consultar(rolApp, sql, parametros = []) {
  return ejecutar(obtenerPool(rolApp), sql, parametros);
}

/** SQL ya escrito para PostgreSQL ($1, $2…), sin convertir placeholders. */
export function consultarNativo(rolApp, sql, parametros = []) {
  return ejecutar(obtenerPool(rolApp), sql, parametros, { convertir: false });
}

export async function consultarUno(rolApp, sql, parametros = []) {
  const filas = await consultar(rolApp, sql, parametros);
  return filas[0] ?? null;
}

export function insertar(rolApp, sql, parametros, columnaId) {
  return ejecutarInsert(obtenerPool(rolApp), sql, parametros, columnaId);
}

export async function conConexion(rolApp, trabajo) {
  let cliente;
  try {
    cliente = await obtenerPool(rolApp).connect();
  } catch (error) {
    throw adaptarError(error);
  }
  let descartar = false;
  try {
    return await trabajo(envolver(cliente));
  } catch (error) {
    descartar = esErrorDeConexion(error);
    throw error;
  } finally {
    // release(true) descarta la conexión física si se cayó.
    cliente.release(descartar || undefined);
  }
}

/** BEGIN ISOLATION LEVEL …; trabajo; COMMIT (o ROLLBACK si algo falla). */
export async function transaccion(rolApp, nivelAislamiento, trabajo) {
  return conConexion(rolApp, async conexion => {
    await conexion.nativa.query(`BEGIN ISOLATION LEVEL ${nivelAislamiento}`);
    try {
      const resultado = await trabajo(conexion);
      await conexion.nativa.query('COMMIT');
      return resultado;
    } catch (error) {
      await conexion.nativa.query('ROLLBACK').catch(() => {});
      throw adaptarError(error);
    }
  });
}

/**
 * Procedimiento almacenado. En PostgreSQL el SP no controla la transacción:
 * la abre el cliente con el nivel de aislamiento (como indica procedural.sql),
 * los OUT se pasan como NULL y el CALL los devuelve en una fila. Con
 * SERIALIZABLE, PostgreSQL puede abortar con 40001 en vez de esperar: se
 * reintenta hasta 3 veces.
 */
export async function llamar(rolApp, procedimiento, entradas, { salidas = [], aislamiento = 'READ COMMITTED' } = {}) {
  const marcadores = [...entradas.map(() => '?'), ...salidas.map(() => 'NULL')];
  const sql = `CALL ${procedimiento}(${marcadores.join(', ')})`;
  for (let intento = 1; ; intento += 1) {
    try {
      const filas = await transaccion(rolApp, aislamiento, conexion => conexion.consultar(sql, entradas));
      if (!salidas.length) return {};
      const valores = Object.values(filas[0] ?? {});
      return Object.fromEntries(salidas.map((nombre, indice) => [nombre, valores[indice]]));
    } catch (error) {
      if (error?.code !== '40001' || intento >= 3) throw error;
    }
  }
}

export function infoServidor(rolApp) {
  return consultarUno(rolApp,
    'SELECT version() AS version, session_user AS usuario_bd, current_user AS rol_bd, current_schema() AS base_datos');
}

export async function cerrarConexiones() {
  const actuales = [...pools.values()];
  pools.clear();
  await Promise.all(actuales.map(pool => pool.end().catch(() => {})));
}
