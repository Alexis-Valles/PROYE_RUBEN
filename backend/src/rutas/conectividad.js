/**
 * Conectividad con dos SGBD: ejecuta la misma consulta lógica en MySQL (mysql2,
 * placeholders ?) y en Supabase/PostgreSQL (pg, placeholders $1) y compara.
 */
import { consultar, consultarUno } from '../db.js';
import { consultarSupabase } from '../supabase.js';
import { entero } from '../validacion.js';
import { traducirError } from '../errores.js';

const SQL_CATALOGO_MYSQL =
  'SELECT id_producto, nombre, precio FROM v_catalogo WHERE (? IS NULL OR id_categoria = ?) ORDER BY id_producto';
const SQL_CATALOGO_PG =
  'SELECT id_producto, nombre, precio FROM v_catalogo WHERE ($1::int IS NULL OR id_categoria = $1) ORDER BY id_producto';

async function medir(trabajo) {
  const inicio = performance.now();
  const resultado = await trabajo();
  return { ...resultado, ms: Math.round(performance.now() - inicio) };
}

function normalizar(filas) {
  return filas.map(f => ({ id_producto: Number(f.id_producto), nombre: f.nombre, precio: Number(f.precio) }));
}

export function registrar(enrutador) {
  enrutador.get('/api/conectividad', {}, async ({ consulta }) => {
    const categoria = entero(consulta.get('categoria') || null, 'categoria', { requerido: false, min: 1 });

    const mysql = await medir(async () => {
      const info = await consultarUno('publico', 'SELECT VERSION() AS version, CURRENT_USER() AS usuario');
      const filas = normalizar(await consultar('publico', SQL_CATALOGO_MYSQL, [categoria, categoria]));
      return { ok: true, motor: 'MySQL', version: info.version, usuario: info.usuario, sql: SQL_CATALOGO_MYSQL, filas };
    });

    let supabase;
    try {
      supabase = await medir(async () => {
        const [info] = await consultarSupabase('SELECT version() AS version, current_user AS usuario');
        const filas = normalizar(await consultarSupabase(SQL_CATALOGO_PG, [categoria]));
        return { ok: true, motor: 'PostgreSQL (Supabase)', version: info.version, usuario: info.usuario, sql: SQL_CATALOGO_PG, filas };
      });
    } catch (error) {
      supabase = { ok: false, error: traducirError(error).message };
    }

    const coinciden = Boolean(supabase.ok) && JSON.stringify(mysql.filas) === JSON.stringify(supabase.filas);
    return { mysql, supabase, coinciden };
  });
}
