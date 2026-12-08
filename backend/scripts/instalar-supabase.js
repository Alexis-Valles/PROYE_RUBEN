/**
 * Instala la versión PostgreSQL de cafeteria_tec2 en Supabase (tablas, vistas,
 * datos y el SQL procedural: funciones, procedimientos y triggers) y crea una
 * cuenta de solo lectura. MySQL sigue siendo la fuente de verdad; esto es un
 * SGBD adicional. Pruebas del SQL procedural: npm run supabase:probar
 *
 * Uso: npm run supabase:instalar
 * Variables (.env): SUPABASE_ADMIN_URL, SUPABASE_PASS,
 *                   SUPABASE_SCHEMA (cafeteria_tec2), SUPABASE_USER (bison_lectura)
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

if (!urlAdmin || !contrasena) {
  console.error('Faltan variables: define SUPABASE_ADMIN_URL y SUPABASE_PASS en backend/.env');
  process.exit(1);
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
    for (const archivo of ['cafeteria_tec2.sql', 'seed.sql', 'procedural.sql']) {
      await cliente.query(fs.readFileSync(path.join(carpetaSql, archivo), 'utf8'));
      console.log(`✓ ${archivo}`);
    }
    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  }

  // Cuenta de solo lectura: LOGIN, sin otros atributos ni privilegios
  const rol = cliente.escapeIdentifier(usuario);
  const clave = cliente.escapeLiteral(contrasena);
  const existe = await cliente.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [usuario]);
  if (existe.rowCount === 0) {
    await cliente.query(`CREATE ROLE ${rol} LOGIN PASSWORD ${clave} NOSUPERUSER NOCREATEDB NOCREATEROLE`);
  } else {
    await cliente.query(`ALTER ROLE ${rol} PASSWORD ${clave}`);
  }
  const sch = cliente.escapeIdentifier(esquema);
  await cliente.query(`GRANT USAGE ON SCHEMA ${sch} TO ${rol}`);
  await cliente.query(`GRANT SELECT ON ALL TABLES IN SCHEMA ${sch} TO ${rol}`);
  console.log(`✓ Cuenta de solo lectura "${usuario}" lista`);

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
