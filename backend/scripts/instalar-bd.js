/**
 * Instala la base de datos cafeteria_tec2 en Supabase (PostgreSQL 17):
 *   1. En UNA transacción: cafeteria_tec2.sql (DDL + vistas), seed.sql (datos),
 *      procedural.sql (7 triggers, 2 funciones y 1 procedimiento) y roles.sql
 *      (roles rol_* y privilegios). Antes del COMMIT verifica que el esquema
 *      tenga exactamente 7 triggers, 2 funciones y 1 procedimiento; si no,
 *      hace ROLLBACK.
 *   2. Crea o actualiza las 5 cuentas LOGIN de la API (bison_publico, ...),
 *      miembros de su rol rol_*. Si falta la contraseña de alguna en el entorno
 *      (DB_PASS_PUBLICO, DB_PASS_ESTUDIANTE, DB_PASS_CAFETERIA,
 *      DB_PASS_REPARTIDOR, DB_PASS_ADMIN) se genera una aleatoria y se AÑADE
 *      al final de backend/.env (sin leer ni mostrar el resto del archivo).
 *   3. Elimina la antigua cuenta de solo lectura bison_lectura, si existe.
 *
 * procedural.sql va DESPUÉS de seed.sql a propósito: el trigger pedido_antes_insertar
 * forzaría 'pendiente' en los pedidos del seed y detalle_antes_insertar
 * bloquearía los detalles de los pedidos que no están pendientes.
 *
 * Uso: npm run bd:instalar   (pruebas del SQL procedural: npm run bd:probar)
 * Variables (.env): SUPABASE_ADMIN_URL (usuario administrador),
 *                   SUPABASE_SCHEMA (cafeteria_tec2), DB_PASS_* (opcionales)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const carpetaScripts = path.dirname(fileURLToPath(import.meta.url));
const carpetaSql = path.resolve(carpetaScripts, '../../database');
const archivoEnv = path.resolve(carpetaScripts, '../.env');
const urlAdmin = process.env.SUPABASE_ADMIN_URL;
const esquema = process.env.SUPABASE_SCHEMA || 'cafeteria_tec2';
const PERFILES = ['publico', 'estudiante', 'cafeteria', 'repartidor', 'admin'];

if (!urlAdmin) {
  console.error('Falta la variable SUPABASE_ADMIN_URL en backend/.env');
  process.exit(1);
}
if (esquema !== 'cafeteria_tec2') {
  console.error('Los archivos SQL usan el esquema cafeteria_tec2; deja SUPABASE_SCHEMA sin definir o igual a cafeteria_tec2.');
  process.exit(1);
}

/** Contraseña de la cuenta: la del entorno o una aleatoria que se guarda (solo append) en backend/.env. */
function contrasenaDeCuenta(perfil, usuario) {
  const variable = `DB_PASS_${perfil.toUpperCase()}`;
  if (process.env[variable]) return process.env[variable];
  const generada = crypto.randomBytes(24).toString('base64url');
  fs.appendFileSync(archivoEnv, `\n${variable}=${generada}\n`);
  process.env[variable] = generada;
  console.log(`contraseña generada para ${usuario} y guardada en backend/.env`);
  return generada;
}

const cliente = new pg.Client({ connectionString: urlAdmin, ssl: { rejectUnauthorized: false } });

/** Cuenta triggers, funciones y procedimientos del esquema (sin contar los triggers internos de las FK). */
async function contarObjetos() {
  const { rows } = await cliente.query(
    `SELECT (SELECT COUNT(*)::int FROM pg_trigger t
                JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
               WHERE n.nspname = $1 AND NOT t.tgisinternal)                                   AS triggers,
            (SELECT COUNT(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = $1 AND p.prokind = 'f' AND p.prorettype <> 'trigger'::regtype) AS funciones,
            (SELECT COUNT(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = $1 AND p.prokind = 'p')                                      AS procedimientos,
            (SELECT COUNT(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = $1 AND p.prokind = 'f' AND p.prorettype = 'trigger'::regtype) AS funciones_trigger`,
    [esquema]);
  return rows[0];
}

/** Dentro de la transacción: si el conjunto no es exactamente 7/2/1, lanza error (=> ROLLBACK). */
async function verificarObjetos() {
  const n = await contarObjetos();
  if (n.triggers !== 7 || n.funciones !== 2 || n.procedimientos !== 1) {
    throw new Error(`Se esperaban 7 triggers, 2 funciones y 1 procedimiento y hay ${n.triggers} triggers, `
      + `${n.funciones} funciones y ${n.procedimientos} procedimientos`);
  }
  console.log('✓ 7 triggers, 2 funciones y 1 procedimiento');
}

try {
  await cliente.connect();

  await cliente.query('BEGIN');
  try {
    for (const archivo of ['cafeteria_tec2.sql', 'seed.sql', 'procedural.sql', 'roles.sql']) {
      await cliente.query(fs.readFileSync(path.join(carpetaSql, archivo), 'utf8'));
      console.log(`✓ ${archivo}`);
    }
    await verificarObjetos();
    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  }

  // Cuentas LOGIN de la API: sin atributos especiales, miembros de su rol rol_*
  for (const perfil of PERFILES) {
    const usuario = process.env[`DB_USER_${perfil.toUpperCase()}`]?.trim() || `bison_${perfil}`;
    const rol = cliente.escapeIdentifier(`rol_${perfil}`);
    const cuenta = cliente.escapeIdentifier(usuario);
    const clave = cliente.escapeLiteral(contrasenaDeCuenta(perfil, usuario));
    const existe = await cliente.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [usuario]);
    if (existe.rowCount === 0) {
      await cliente.query(`CREATE ROLE ${cuenta} LOGIN PASSWORD ${clave} NOSUPERUSER NOCREATEDB NOCREATEROLE IN ROLE ${rol}`);
    } else {
      await cliente.query(`ALTER ROLE ${cuenta} LOGIN PASSWORD ${clave}`); // NOSUPERUSER/etc. en ALTER exige superusuario; se fijaron al crearla
      await cliente.query(`GRANT ${rol} TO ${cuenta}`);
    }
    console.log(`✓ Cuenta ${usuario} (miembro de rol_${perfil})`);
  }

  // La antigua cuenta de solo lectura ya no se usa
  const lectura = await cliente.query(`SELECT 1 FROM pg_roles WHERE rolname = 'bison_lectura'`);
  if (lectura.rowCount > 0) {
    // DROP OWNED BY exige ser miembro del rol; en Supabase postgres no es superusuario,
    // así que se revocan a mano los privilegios que le dio el instalador anterior.
    await cliente.query(`REVOKE ALL ON ALL TABLES IN SCHEMA cafeteria_tec2 FROM bison_lectura;
      REVOKE ALL ON ALL ROUTINES IN SCHEMA cafeteria_tec2 FROM bison_lectura;
      REVOKE ALL ON SCHEMA cafeteria_tec2 FROM bison_lectura`);
    await cliente.query('DROP ROLE bison_lectura');
    console.log('✓ Cuenta bison_lectura eliminada');
  }

  // Resumen: filas por tabla y objetos del esquema
  const sch = cliente.escapeIdentifier(esquema);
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
  const objetos = await contarObjetos();
  const roles = await cliente.query(`SELECT COUNT(*)::int AS n FROM pg_roles WHERE rolname LIKE 'rol\\_%'`);
  const cuentas = await cliente.query(`SELECT COUNT(*)::int AS n FROM pg_roles WHERE rolname LIKE 'bison\\_%' AND rolcanlogin`);
  console.log(`${resumen.length} tablas, ${vistas.rows[0].n} vistas, `
    + `${objetos.triggers} triggers, ${objetos.funciones} funciones y ${objetos.procedimientos} procedimiento (más ${objetos.funciones_trigger} funciones de trigger), ${roles.rows[0].n} roles rol_* y ${cuentas.rows[0].n} cuentas bison_* en el esquema ${esquema}`);
} catch (error) {
  console.error(`✗ Falló la instalación: ${error.message}`);
  process.exitCode = 1;
} finally {
  await cliente.end().catch(() => {});
}
