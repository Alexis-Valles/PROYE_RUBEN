/**
 * Conectividad con Supabase (PostgreSQL 17) mediante el driver `pg`, como segundo
 * SGBD de solo lectura. Paralelo con JDBC: Pool ≈ DataSource, y query(sql, [..])
 * con placeholders $1, $2… ≈ PreparedStatement.
 */
import pg from 'pg';
import { config } from './config.js';
import { ErrorApi } from './errores.js';

let pool = null;
// Conexiones físicas que ya tienen el search_path fijado (se fija en el primer uso).
const clientesConEsquema = new WeakSet();

const CODIGOS_CONEXION = ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', '28P01', '28000', '3D000'];

function obtenerPool() {
  if (!config.supabase.configurado) {
    throw new ErrorApi(503, 'Supabase no está configurado (variables SUPABASE_* en backend/.env)', 'conexión a Supabase');
  }
  if (pool) return pool;
  const { host, puerto, nombre, usuario, contrasena, ssl } = config.supabase;
  pool = new pg.Pool({
    host, port: puerto, database: nombre, user: usuario, password: contrasena, ssl,
    max: 3,
    connectionTimeoutMillis: 8000,
  });
  // Evita que un error en una conexión inactiva tumbe el proceso.
  pool.on('error', () => {});
  return pool;
}

/** Ejecuta una consulta parametrizada ($1, $2…) y devuelve las filas. */
export async function consultarSupabase(sql, parametros = []) {
  const grupo = obtenerPool();
  let cliente;
  let errorConexion = false;
  try {
    cliente = await grupo.connect();
    if (!clientesConEsquema.has(cliente)) {
      await cliente.query(`SET search_path TO ${pg.escapeIdentifier(config.supabase.esquema)}`);
      clientesConEsquema.add(cliente);
    }
    const resultado = await cliente.query(sql, parametros);
    return resultado.rows;
  } catch (error) {
    errorConexion = CODIGOS_CONEXION.includes(error?.code) || /timeout exceeded when trying to connect/i.test(error?.message ?? '');
    if (errorConexion) {
      throw new ErrorApi(503, `No se pudo conectar a Supabase (${error.code ?? error.message})`, 'conexión a Supabase');
    }
    throw new ErrorApi(502, `Error de Supabase: ${error.message}`, 'supabase');
  } finally {
    // release(true) descarta la conexión física si el fallo fue de conexión.
    cliente?.release(errorConexion || undefined);
  }
}

/** Cierra el pool (al apagar el servidor). */
export async function cerrarSupabase() {
  if (!pool) return;
  const actual = pool;
  pool = null;
  await actual.end().catch(() => {});
}
