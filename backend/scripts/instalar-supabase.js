/**
 * Instala la versión PostgreSQL de cafeteria_tec2 en Supabase (tablas, vistas,
 * datos, el SQL procedural y los roles por perfil) y crea las cuentas:
 *   - bison_app (SUPABASE_APP_PASS): la usa la API con DB_MOTOR=supabase.
 *     Es miembro de rol_publico… rol_admin sin heredar sus privilegios: cada
 *     conexión hace SET ROLE, como en MySQL.
 *   - bison_lectura (SUPABASE_PASS): solo lectura, para la tarjeta de
 *     conectividad cuando MySQL es la base principal.
 * Pruebas del SQL procedural: npm run supabase:probar
 *
 * Uso: npm run supabase:instalar
 * Variables (.env): SUPABASE_ADMIN_URL y al menos una de SUPABASE_APP_PASS o SUPABASE_PASS;
 *                   SUPABASE_SCHEMA (cafeteria_tec2), SUPABASE_USER (bison_lectura),
 *                   SUPABASE_APP_USER (bison_app)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const carpetaSql = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../database/postgres');
const urlAdmin = process.env.SUPABASE_ADMIN_URL;
const esquema = process.env.SUPABASE_SCHEMA || 'cafeteria_tec2';
const usuario = process.env.SUPABASE_USER || 'bison_lectura';
const contrasena = process.env.SUPABASE_PASS;
const usuarioApp = process.env.SUPABASE_APP_USER || 'bison_app';
const contrasenaApp = process.env.SUPABASE_APP_PASS;
const ROLES_APP = ['rol_publico', 'rol_estudiante', 'rol_cafeteria', 'rol_repartidor', 'rol_admin'];

if (!urlAdmin || !(contrasena || contrasenaApp)) {
  console.error('Faltan variables: define SUPABASE_ADMIN_URL y SUPABASE_APP_PASS (o SUPABASE_PASS) en backend/.env');
  process.exit(1);
}

/** Crea la cuenta LOGIN o le cambia la contraseña si ya existe. */
async function cuentaLogin(nombre, clave) {
  const rol = cliente.escapeIdentifier(nombre);
  const literal = cliente.escapeLiteral(clave);
  const existe = await cliente.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [nombre]);
  if (existe.rowCount === 0) {
    await cliente.query(`CREATE ROLE ${rol} LOGIN PASSWORD ${literal} NOSUPERUSER NOCREATEDB NOCREATEROLE`);
  } else {
    await cliente.query(`ALTER ROLE ${rol} PASSWORD ${literal}`);
  }
  return rol;
}

const cliente = new pg.Client({ connectionString: urlAdmin, ssl: { rejectUnauthorized: false } });

try {
  await cliente.connect();

  // Esquema, tablas, vistas, datos y SQL procedural en una sola transacción.
  // procedural.sql va DESPUÉS de seed.sql a propósito: el seed ya inserta de
  // forma explícita el historial, los movimientos de inventario y las
  // notificaciones que los triggers generarían; si los triggers existieran
  // durante el seed, esas filas se duplicarían.
  await cliente.query('BEGIN');
  try {
    for (const archivo of ['cafeteria_tec2.sql', 'seed.sql', 'procedural.sql', 'roles.sql']) {
      await cliente.query(fs.readFileSync(path.join(carpetaSql, archivo), 'utf8'));
      console.log(`✓ ${archivo}`);
    }
    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  }

  const sch = cliente.escapeIdentifier(esquema);

  // Cuenta de la API (DB_MOTOR=supabase): sin privilegios propios; solo puede
  // activar (SET ROLE) uno de los 5 roles de roles.sql.
  if (contrasenaApp) {
    const rolApp = await cuentaLogin(usuarioApp, contrasenaApp);
    await cliente.query(`ALTER ROLE ${rolApp} NOINHERIT`);
    for (const rolBd of ROLES_APP) {
      await cliente.query(`GRANT ${cliente.escapeIdentifier(rolBd)} TO ${rolApp} WITH INHERIT FALSE, SET TRUE`);
    }
    console.log(`✓ Cuenta de la API "${usuarioApp}" lista (SET ROLE a ${ROLES_APP.join(', ')})`);
  } else {
    console.log('· Sin SUPABASE_APP_PASS: no se creó la cuenta de la API (necesaria para DB_MOTOR=supabase)');
  }

  // Cuenta de solo lectura: LOGIN, sin otros atributos ni privilegios
  if (contrasena) {
    const rol = await cuentaLogin(usuario, contrasena);
    await cliente.query(`GRANT USAGE ON SCHEMA ${sch} TO ${rol}`);
    await cliente.query(`GRANT SELECT ON ALL TABLES IN SCHEMA ${sch} TO ${rol}`);
    // Tres vistas llaman a fn_rol_usuario, que roles.sql quitó a PUBLIC.
    await cliente.query(`GRANT EXECUTE ON FUNCTION ${sch}.fn_rol_usuario(integer) TO ${rol}`);
    console.log(`✓ Cuenta de solo lectura "${usuario}" lista`);
  }

  // Resumen: filas por tabla y número de vistas
  const tablas = await cliente.query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = $1 AND table_type = 'BASE TABLE' ORDER BY table_name`, [esquema]);
  const resumen = [];
  for (const { table_name: nombre } of tablas.rows) {
    const { rows } = await cliente.query(`SELECT COUNT(*)::int AS filas FROM ${sch}.${cliente.escapeIdentifier(nombre)}`);
    resumen.push({ tabla: nombre, filas: rows[0].filas });
  }
  console.table(resumen);
  const vistas = await cliente.query('SELECT COUNT(*)::int AS n FROM information_schema.views WHERE table_schema = $1', [esquema]);
  console.log(`${resumen.length} tablas y ${vistas.rows[0].n} vistas en el esquema ${esquema}`);
  const rutinas = await cliente.query(
    `SELECT COUNT(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = $1`, [esquema]);
  const triggers = await cliente.query(
    `SELECT COUNT(*)::int AS n FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = $1 AND NOT t.tgisinternal`, [esquema]);
  console.log(`${rutinas.rows[0].n} rutinas (funciones y procedimientos) y ${triggers.rows[0].n} triggers en el esquema ${esquema}`);
} catch (error) {
  console.error(`✗ Falló la instalación: ${error.message}`);
  process.exitCode = 1;
} finally {
  await cliente.end().catch(() => {});
}
