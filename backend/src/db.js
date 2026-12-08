/**
 * Conectividad con MySQL/MariaDB mediante el driver mysql2 (equivalente en
 * Node.js a JDBC/ODBC: Connection, PreparedStatement, CallableStatement,
 * commit/rollback y nivel de aislamiento).
 *
 * Hay un pool por rol de la aplicación. Cada pool entra con su propia cuenta
 * de MySQL y activa su rol de BD con SET ROLE, de modo que los privilegios
 * los impone el servidor de base de datos.
 */
import mysql from 'mysql2/promise';
import { config } from './config.js';

const pools = new Map();

export const NIVELES_AISLAMIENTO = ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE'];

/** Devuelve (y crea la primera vez) el pool de conexiones del rol indicado. */
export function obtenerPool(rolApp) {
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

/** Consulta preparada (PreparedStatement): el SQL y los datos viajan por separado. */
export async function consultar(rolApp, sql, parametros = []) {
  const [filas] = await obtenerPool(rolApp).execute(sql, parametros.map(valor => valor ?? null));
  return filas;
}

/** Primera fila de una consulta o null. */
export async function consultarUno(rolApp, sql, parametros = []) {
  const filas = await consultar(rolApp, sql, parametros);
  return filas[0] ?? null;
}

/** Presta una conexión del pool y la devuelve siempre, aunque haya error. */
export async function conConexion(rolApp, trabajo) {
  const conexion = await obtenerPool(rolApp).getConnection();
  try {
    return await trabajo(conexion);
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
  if (!NIVELES_AISLAMIENTO.includes(nivelAislamiento)) throw new Error('Nivel de aislamiento inválido');
  return conConexion(rolApp, async conexion => {
    await conexion.query(`SET TRANSACTION ISOLATION LEVEL ${nivelAislamiento}`);
    await conexion.beginTransaction();
    try {
      const resultado = await trabajo(conexion);
      await conexion.commit();
      return resultado;
    } catch (error) {
      await conexion.rollback();
      throw error;
    }
  });
}

/** Cierra todos los pools (al apagar el servidor o al terminar un script). */
export async function cerrarConexiones() {
  await Promise.all([...pools.values()].map(pool => pool.end()));
  pools.clear();
}
