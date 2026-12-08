/**
 * Conectividad con Supabase (PostgreSQL 17) mediante el driver `pg` (equivalente
 * en Node.js a JDBC/ODBC: Pool ≈ DataSource, query(sql, [..]) con $1, $2…
 * ≈ PreparedStatement, BEGIN/COMMIT/ROLLBACK y nivel de aislamiento).
 *
 * Hay un pool por perfil de la aplicación. Cada pool entra con su propia cuenta
 * (bison_publico, bison_estudiante, ...), miembro del rol rol_* correspondiente,
 * de modo que los privilegios los impone el servidor de base de datos.
 */
import pg from 'pg';
import { config } from './config.js';
import { ErrorApi } from './errores.js';

// pg devuelve NUMERIC y BIGINT como texto; la API siempre los entregó como número.
pg.types.setTypeParser(1700, valor => (valor === null ? null : Number(valor)));
pg.types.setTypeParser(20, valor => (valor === null ? null : Number(valor)));
// Fechas como texto 'YYYY-MM-DD HH:MM:SS' (sin zona ni fracción), igual que antes.
pg.types.setTypeParser(1114, valor => (valor === null ? null : valor.replace(/\.\d+$/, '')));
pg.types.setTypeParser(1082, valor => valor);

const pools = new Map();

export const NIVELES_AISLAMIENTO = ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE'];
const REINTENTOS_SERIALIZABLE = 3;
const CODIGOS_CONEXION = ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', '28P01', '28000', '3D000', '57P01'];

function esErrorDeConexion(error) {
  return CODIGOS_CONEXION.includes(error?.code) || /timeout exceeded when trying to connect/i.test(error?.message ?? '');
}

/** Devuelve (y crea la primera vez) el pool de conexiones del perfil indicado. */
export function obtenerPool(rolApp) {
  if (pools.has(rolApp)) return pools.get(rolApp);
  const cuenta = config.cuentas[rolApp];
  if (!cuenta) throw new Error(`Rol de aplicación desconocido: ${rolApp}`);
  const { host, puerto, nombre, tenant, ssl, esquema } = config.supabase;
  if (!host) {
    throw new ErrorApi(503, 'Falta SUPABASE_HOST en backend/.env', 'conexión');
  }
  if (!cuenta.contrasena) {
    throw new ErrorApi(503,
      `Falta la contraseña de la cuenta ${cuenta.usuario} (DB_PASS_${rolApp.toUpperCase()} en backend/.env). Ejecuta npm run bd:instalar.`,
      'conexión');
  }

  const pool = new pg.Pool({
    host,
    port: puerto,
    database: nombre,
    // El pooler de Supabase identifica el proyecto con el sufijo .tenant
    user: tenant ? `${cuenta.usuario}.${tenant}` : cuenta.usuario,
    password: cuenta.contrasena,
    ssl,
    max: 2, // el session pooler tiene pocas conexiones: 5 perfiles x 2
    connectionTimeoutMillis: 8000,
    idleTimeoutMillis: 30000,
  });
  // Cada conexión física fija el esquema antes de cualquier consulta (se encola en orden).
  pool.on('connect', cliente => {
    cliente.query(`SET search_path TO ${pg.escapeIdentifier(esquema)}`).catch(() => {});
  });
  // Evita que un error en una conexión inactiva tumbe el proceso.
  pool.on('error', () => {});

  pools.set(rolApp, pool);
  return pool;
}

/** Ejecuta una consulta parametrizada ($1, $2…) y devuelve el resultado completo (rows, rowCount). */
export async function ejecutar(rolApp, sql, parametros = []) {
  return obtenerPool(rolApp).query(sql, parametros.map(valor => valor ?? null));
}

/** Consulta preparada (PreparedStatement): el SQL y los datos viajan por separado. Devuelve las filas. */
export async function consultar(rolApp, sql, parametros = []) {
  return (await ejecutar(rolApp, sql, parametros)).rows;
}

/** Primera fila de una consulta o null. */
export async function consultarUno(rolApp, sql, parametros = []) {
  const filas = await consultar(rolApp, sql, parametros);
  return filas[0] ?? null;
}

/** Envoltorio de una conexión con la misma forma de consultar/consultarUno/ejecutar. */
function envolver(cliente) {
  const ejecutarEn = async (sql, parametros = []) => cliente.query(sql, parametros.map(valor => valor ?? null));
  return {
    ejecutar: ejecutarEn,
    consultar: async (sql, parametros) => (await ejecutarEn(sql, parametros)).rows,
    consultarUno: async (sql, parametros) => (await ejecutarEn(sql, parametros)).rows[0] ?? null,
  };
}

/** Presta una conexión del pool y la devuelve siempre, aunque haya error. */
export async function conConexion(rolApp, trabajo) {
  const cliente = await obtenerPool(rolApp).connect();
  let descartar = false;
  try {
    return await trabajo(envolver(cliente));
  } catch (error) {
    descartar = esErrorDeConexion(error);
    throw error;
  } finally {
    // release(true) descarta la conexión física si el fallo fue de conexión.
    cliente.release(descartar || undefined);
  }
}

/**
 * Transacción controlada desde el cliente: BEGIN ISOLATION LEVEL x, ejecuta el
 * trabajo y hace COMMIT; si algo falla hace ROLLBACK y propaga el error. En
 * SERIALIZABLE, PostgreSQL puede abortar con 40001: se reintenta hasta 3 veces
 * (el trabajo debe poder repetirse completo).
 */
export async function transaccion(rolApp, nivelAislamiento, trabajo) {
  if (!NIVELES_AISLAMIENTO.includes(nivelAislamiento)) throw new Error('Nivel de aislamiento inválido');
  const intentos = nivelAislamiento === 'SERIALIZABLE' ? REINTENTOS_SERIALIZABLE : 1;
  for (let intento = 1; ; intento += 1) {
    try {
      return await conConexion(rolApp, async conexion => {
        await conexion.ejecutar(`BEGIN ISOLATION LEVEL ${nivelAislamiento}`);
        try {
          const resultado = await trabajo(conexion);
          await conexion.ejecutar('COMMIT');
          return resultado;
        } catch (error) {
          await conexion.ejecutar('ROLLBACK').catch(() => {});
          throw error;
        }
      });
    } catch (error) {
      if (error?.code === '40001' && intento < intentos) continue;
      throw error;
    }
  }
}

/** Cierra todos los pools (al apagar el servidor o al terminar un script). */
export async function cerrarConexiones() {
  const actuales = [...pools.values()];
  pools.clear();
  await Promise.all(actuales.map(pool => pool.end().catch(() => {})));
}
