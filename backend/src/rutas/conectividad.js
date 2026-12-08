/**
 * Conectividad con Supabase (PostgreSQL) mediante el driver pg: motor y versión,
 * el usuario de BD con que entra cada perfil de la app (current_user y
 * session_user) y una consulta preparada con $1 sobre v_catalogo.
 */
import { consultar, consultarUno } from '../db.js';
import { config } from '../config.js';
import { entero } from '../validacion.js';
import { traducirError } from '../errores.js';

const SQL_CATALOGO =
  'SELECT id_producto, nombre, precio FROM v_catalogo WHERE ($1::int IS NULL OR id_categoria = $1) ORDER BY id_producto';

async function medir(trabajo) {
  const inicio = performance.now();
  const resultado = await trabajo();
  return { ...resultado, ms: Math.round(performance.now() - inicio) };
}

export function registrar(enrutador) {
  enrutador.get('/api/conectividad', {}, async ({ consulta }) => {
    const categoria = entero(consulta.get('categoria') || null, 'categoria', { requerido: false, min: 1 });

    let general;
    try {
      general = await medir(async () => {
        const info = await consultarUno('publico',
          'SELECT version() AS version, current_database() AS base_datos, current_schema() AS esquema');
        const filas = await consultar('publico', SQL_CATALOGO, [categoria]);
        return {
          ok: true,
          motor: 'PostgreSQL (Supabase)',
          driver: 'pg',
          version: info.version,
          base_datos: info.base_datos,
          esquema: info.esquema,
          sql: SQL_CATALOGO,
          filas: filas.map(f => ({ id_producto: f.id_producto, nombre: f.nombre, precio: f.precio })),
        };
      });
    } catch (error) {
      general = { ok: false, motor: 'PostgreSQL (Supabase)', driver: 'pg', error: traducirError(error).message, filas: [] };
    }

    // Cada perfil entra con su propia cuenta: current_user es la cuenta, session_user la conexión
    const cuentas = [];
    for (const [rolApp, cuenta] of Object.entries(config.cuentas)) {
      try {
        const fila = await consultarUno(rolApp,
          'SELECT current_user AS usuario_actual, session_user AS usuario_sesion');
        cuentas.push({ rol_app: rolApp, rol_bd: cuenta.rolBd, ok: true, ...fila });
      } catch (error) {
        cuentas.push({ rol_app: rolApp, rol_bd: cuenta.rolBd, ok: false, error: traducirError(error).message });
      }
    }
    return { ...general, cuentas };
  });
}
