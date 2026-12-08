/**
 * Motor MySQL/MariaDB mediante el driver mysql2 (equivalente en Node.js a
 * JDBC/ODBC: Connection, PreparedStatement, CallableStatement,
 * commit/rollback y nivel de aislamiento).
 *
 * Hay un pool por rol de la aplicación. Cada pool entra con su propia cuenta
 * de MySQL y activa su rol de BD con SET ROLE, de modo que los privilegios
 * los impone el servidor de base de datos.
 *
 * Expone la misma interfaz que postgres.js; db.js elige uno según DB_MOTOR.
 */
import mysql from 'mysql2/promise';
import { config } from '../config.js';

export const NOMBRE_MOTOR = 'MySQL';

const pools = new Map();

/** Devuelve (y crea la primera vez) el pool de conexiones del rol indicado. */
function obtenerPool(rolApp) {
  if (pools.has(rolApp)) return pools.get(rolApp);
  const cuenta = config.cuentas[rolApp];
  if (!cuenta) throw new Error(`Rol de aplicación desconocido: ${rolApp}`);

  const pool = mysql.createPool({
    host: config.bd.host,
    port: config.bd.puerto,
    allowPublicKeyRetrieval: config.bd.permitirLlavePublica,
    user: cuenta.usuario,
    password: cuenta.contrasena,
    charset: 'utf8mb4',
    connectionLimit: 5,
    waitForConnections: true,
    decimalNumbers: true,
    dateStrings: true,
  });

  // No se envía `database` en el handshake: los privilegios vienen del rol, que
  // aún no está activo en ese momento. Al abrir cada conexión física se activa
  // el rol y después se selecciona la BD. Los comandos de una conexión se
  // ejecutan en orden, así que esto corre antes de cualquier consulta.
  pool.on('connection', conexion => {
    conexion.query(`SET ROLE ${cuenta.rolBd}`, error => {
      if (error) console.error(`[bd] No se pudo activar ${cuenta.rolBd}:`, error.message);
    });
    const nombreBd = `\`${String(config.bd.nombre).replace(/`/g, '``')}\``;
    conexion.query(`USE ${nombreBd}`, error => {
      if (error) console.error(`[bd] No se pudo seleccionar la base ${config.bd.nombre}:`, error.message);
    });
  });

  pools.set(rolApp, pool);
  return pool;
}

const limpiar = parametros => parametros.map(valor => valor ?? null);

/**
 * Envuelve una conexión de mysql2 con la interfaz común:
 *   consultar  → filas (SELECT) o { affectedRows } (INSERT/UPDATE/DELETE)
 *   insertar   → id generado (LAST_INSERT_ID)
 *   ejecutarSql → SQL sin parámetros (diagnóstico)
 */
function envolver(conexion) {
  return {
    async consultar(sql, parametros = []) {
      const [resultado] = await conexion.execute(sql, limpiar(parametros));
      return resultado;
    },
    async consultarUno(sql, parametros = []) {
      const [filas] = await conexion.execute(sql, limpiar(parametros));
      return filas[0] ?? null;
    },
    async insertar(sql, parametros = []) {
      const [resultado] = await conexion.execute(sql, limpiar(parametros));
      return resultado.insertId;
    },
    async ejecutarSql(sql) {
      const [resultado] = await conexion.query(sql);
      return resultado;
    },
    nativa: conexion,
  };
}

/** Consulta preparada (PreparedStatement): el SQL y los datos viajan por separado. */
export async function consultar(rolApp, sql, parametros = []) {
  const [resultado] = await obtenerPool(rolApp).execute(sql, limpiar(parametros));
  return resultado;
}

/** Primera fila de una consulta o null. */
export async function consultarUno(rolApp, sql, parametros = []) {
  const filas = await consultar(rolApp, sql, parametros);
  return filas[0] ?? null;
}

/** INSERT que devuelve el id autonumérico generado. */
export async function insertar(rolApp, sql, parametros = []) {
  const resultado = await consultar(rolApp, sql, parametros);
  return resultado.insertId;
}

/** Presta una conexión del pool y la devuelve siempre, aunque haya error. */
export async function conConexion(rolApp, trabajo) {
  const conexion = await obtenerPool(rolApp).getConnection();
  try {
    return await trabajo(envolver(conexion));
  } finally {
    conexion.release();
  }
}

/**
 * Transacción controlada desde el cliente: fija el nivel de aislamiento,
 * desactiva autocommit (BEGIN), ejecuta el trabajo y hace COMMIT; si algo
 * falla hace ROLLBACK y propaga el error.
 */
export async function transaccion(rolApp, nivelAislamiento, trabajo) {
  return conConexion(rolApp, async conexion => {
    await conexion.nativa.query(`SET TRANSACTION ISOLATION LEVEL ${nivelAislamiento}`);
    await conexion.nativa.beginTransaction();
    try {
      const resultado = await trabajo(conexion);
      await conexion.nativa.commit();
      return resultado;
    } catch (error) {
      await conexion.nativa.rollback();
      throw error;
    }
  });
}

/**
 * Procedimiento almacenado (CallableStatement). En MySQL los parámetros OUT
 * se reciben en variables de sesión (@salida) y la transacción la abre el SP,
 * así que aquí no se abre ninguna (se ignora `aislamiento`).
 * @returns {Promise<object>} Valores OUT con los nombres de `salidas`.
 */
export async function llamar(rolApp, procedimiento, entradas, { salidas = [] } = {}) {
  return conConexion(rolApp, async conexion => {
    const marcadores = [...entradas.map(() => '?'), ...salidas.map(nombre => `@${nombre}`)];
    await conexion.nativa.query(`CALL ${procedimiento}(${marcadores.join(', ')})`, limpiar(entradas));
    if (!salidas.length) return {};
    const [[fila]] = await conexion.nativa.query(`SELECT ${salidas.map(nombre => `@${nombre} AS ${nombre}`).join(', ')}`);
    return fila;
  });
}

/** Versión, cuenta y rol activo de la conexión del rol indicado. */
export function infoServidor(rolApp) {
  return consultarUno(rolApp,
    'SELECT VERSION() AS version, CURRENT_USER() AS usuario_bd, CURRENT_ROLE() AS rol_bd, DATABASE() AS base_datos');
}

/** Cierra todos los pools (al apagar el servidor o al terminar un script). */
export async function cerrarConexiones() {
  await Promise.all([...pools.values()].map(pool => pool.end()));
  pools.clear();
}
