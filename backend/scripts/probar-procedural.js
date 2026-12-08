/**
 * Prueba el SQL procedural (7 triggers, 2 funciones y 1 procedimiento de
 * database/procedural.sql) y los privilegios de los roles (database/roles.sql)
 * contra el seed instalado. Cada prueba corre en su propia transacción y
 * SIEMPRE termina en ROLLBACK: no deja datos. Termina con código 1 si alguna
 * prueba falla.
 *
 * Uso: npm run bd:probar
 * Variables (.env): SUPABASE_ADMIN_URL, SUPABASE_SCHEMA (cafeteria_tec2),
 *                   DB_PASS_ESTUDIANTE y SUPABASE_TENANT (prueba de privilegios)
 *
 * Ids del seed.sql: estudiante 1 (Alex, activo); ubicación 1; productos 6
 * (café, 5 min) y 4 (papas, 10 min) de la cafetería 1 con stock; Combo Bison
 * (producto 7, 15 min) con 4 existencias; pedido 4 pendiente (entrega, líneas
 * 6 y 7: detalle 6 = Combo, detalle 7 = café); pedido 1 entregado (detalles 1 y 2).
 */
import assert from 'node:assert/strict';
import pg from 'pg';

const urlAdmin = process.env.SUPABASE_ADMIN_URL;
const esquema = process.env.SUPABASE_SCHEMA || 'cafeteria_tec2';

if (!urlAdmin) {
  console.error('Falta la variable SUPABASE_ADMIN_URL en backend/.env');
  process.exit(1);
}

const cliente = new pg.Client({ connectionString: urlAdmin, ssl: { rejectUnauthorized: false } });
let fallos = 0;

/** Ejecuta `cuerpo` dentro de una transacción con el aislamiento dado y siempre hace ROLLBACK. */
async function prueba(nombre, aislamiento, cuerpo) {
  try {
    await cliente.query(`BEGIN ISOLATION LEVEL ${aislamiento}`);
    await cliente.query(`SET LOCAL search_path TO ${cliente.escapeIdentifier(esquema)}`);
    await cuerpo();
    console.log(`✓ ${nombre}`);
  } catch (error) {
    fallos += 1;
    console.error(`✗ ${nombre}\n    ${error.message}`);
  } finally {
    await cliente.query('ROLLBACK').catch(() => {});
  }
}

/** Una sola fila de una consulta. */
async function fila(sql, params = []) {
  return (await cliente.query(sql, params)).rows[0];
}

/** Espera que la consulta falle con un mensaje que cumpla `patron`. */
async function esperaError(sql, params, patron) {
  await cliente.query('SAVEPOINT antes_del_error');
  try {
    await cliente.query(sql, params);
  } catch (error) {
    await cliente.query('ROLLBACK TO SAVEPOINT antes_del_error');
    assert.match(error.message, patron);
    return;
  }
  assert.fail(`Se esperaba el error ${patron} y la consulta terminó bien`);
}

const SOLO_PENDIENTES = /Solo se modifican pedidos pendientes/;

/** Triggers (no internos), funciones normales, procedimientos y funciones de trigger del esquema. */
async function contarObjetos() {
  return fila(
    `SELECT (SELECT COUNT(*)::int FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
                JOIN pg_namespace n ON n.oid = c.relnamespace
               WHERE n.nspname = $1 AND NOT t.tgisinternal) AS triggers,
            (SELECT COUNT(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = $1 AND p.prokind = 'f' AND p.prorettype <> 'trigger'::regtype) AS funciones,
            (SELECT COUNT(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = $1 AND p.prokind = 'p') AS procedimientos,
            (SELECT COUNT(*)::int FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = $1 AND p.prokind = 'f' AND p.prorettype = 'trigger'::regtype) AS funciones_trigger`,
    [esquema]);
}

const existencias = async idProducto =>
  (await fila('SELECT existencias FROM inventario WHERE id_producto = $1', [idProducto])).existencias;

/**
 * Privilegios: conectado como bison_estudiante (la cuenta que usa la API), un
 * INSERT directo en pedido falla con 42501 y CALL sp_crear_pedido funciona
 * (los procedimientos son SECURITY DEFINER). Todo termina en ROLLBACK.
 */
async function pruebaPrivilegios() {
  const nombre = 'j. bison_estudiante: INSERT directo en pedido => 42501; CALL sp_crear_pedido funciona';
  const claveEstudiante = process.env.DB_PASS_ESTUDIANTE;
  if (!claveEstudiante) {
    fallos += 1;
    console.error(`✗ ${nombre}
    Falta DB_PASS_ESTUDIANTE (lo genera npm run bd:instalar)`);
    return;
  }
  const destino = new URL(urlAdmin);
  const tenant = process.env.SUPABASE_TENANT?.trim() || decodeURIComponent(destino.username).split('.').slice(1).join('.');
  const usuario = process.env.DB_USER_ESTUDIANTE?.trim() || 'bison_estudiante';
  const estudiante = new pg.Client({
    host: destino.hostname, port: Number(destino.port || 5432), database: destino.pathname.slice(1) || 'postgres',
    user: tenant ? `${usuario}.${tenant}` : usuario, password: claveEstudiante, ssl: { rejectUnauthorized: false },
  });
  try {
    await estudiante.connect();
    await estudiante.query(`SET search_path TO ${estudiante.escapeIdentifier(esquema)}`);
    assert.equal((await estudiante.query('SELECT current_user AS u')).rows[0].u, usuario);

    await estudiante.query('BEGIN');
    await assert.rejects(
      estudiante.query('INSERT INTO pedido (id_estudiante, id_cafeteria, id_estado, id_metodo_entrega) VALUES (1, 1, 1, 1)'),
      error => error.code === '42501');
    await estudiante.query('ROLLBACK');

    await estudiante.query('BEGIN');
    await assert.rejects(estudiante.query('SELECT * FROM usuario'), error => error.code === '42501');
    await estudiante.query('ROLLBACK');

    await estudiante.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    const salida = (await estudiante.query(CALL_CREAR, [1, 'recogida', null, null,
      JSON.stringify([{ id_producto: 6, cantidad: 1 }])])).rows[0];
    assert.ok(Number.isInteger(salida.p_id_pedido), 'sin p_id_pedido');
    await estudiante.query('ROLLBACK');
    console.log(`✓ ${nombre}`);
  } catch (error) {
    fallos += 1;
    console.error(`✗ ${nombre}
    ${error.message}`);
  } finally {
    await estudiante.query('ROLLBACK').catch(() => {});
    await estudiante.end().catch(() => {});
  }
}

const CALL_CREAR = 'CALL sp_crear_pedido($1, $2, $3, $4, $5, NULL, NULL)';

try {
  await cliente.connect();

  await prueba('a. fn_total_pedido coherente con el seed (pedido 1 = 175, pedido 4 = 130)', 'READ COMMITTED', async () => {
    assert.equal(Number((await fila('SELECT fn_total_pedido(1) AS total')).total), 175);
    assert.equal(Number((await fila('SELECT fn_total_pedido(4) AS total')).total), 130);
  });

  await prueba('b. sp_crear_pedido: pendiente (trigger 2), precio del producto (3), inventario y fecha (1), historial', 'SERIALIZABLE', async () => {
    const cafeAntes = await existencias(6);
    const papasAntes = await existencias(4);
    const salida = await fila(CALL_CREAR, [1, 'entrega', 1, null,
      JSON.stringify([{ id_producto: 6, cantidad: 2 }, { id_producto: 4, cantidad: 1 }])]);
    assert.ok(Number.isInteger(salida.p_id_pedido), 'sin p_id_pedido');
    assert.equal(Number(salida.p_total), 95);   // 2 x 25 + 35 + 10 de envío

    const pedido = await fila(
      `SELECT ep.nombre AS estado, p.total, p.minutos_estimados FROM pedido p
         JOIN estado_pedido ep ON ep.id_estado = p.id_estado WHERE p.id_pedido = $1`, [salida.p_id_pedido]);
    assert.equal(pedido.estado, 'pendiente');
    assert.equal(Number(pedido.total), 95);
    assert.equal(pedido.minutos_estimados, 23);   // máx(5, 10) + 3 x 1 pedido pendiente anterior + 10 de entrega

    const precios = await cliente.query(
      'SELECT id_producto, precio_unitario FROM detalle_pedido WHERE id_pedido = $1 ORDER BY id_producto', [salida.p_id_pedido]);
    assert.deepEqual(precios.rows.map(f => [f.id_producto, Number(f.precio_unitario)]), [[4, 35], [6, 25]]);

    assert.equal(await existencias(6), cafeAntes - 2);
    assert.equal(await existencias(4), papasAntes - 1);
    const fecha = await fila(`SELECT fecha_actualizacion = LOCALTIMESTAMP AS actualizada FROM inventario WHERE id_producto = 6`);
    assert.equal(fecha.actualizada, true, 'inventario_antes_actualizar no actualizó fecha_actualizacion');
    const mov = await fila(   // el seed termina en el movimiento 15
      `SELECT COUNT(*)::int AS n FROM movimiento_inventario
        WHERE tipo_movimiento = 'salida' AND id_usuario = 1 AND id_movimiento > 15`);
    assert.equal(mov.n, 2);

    const historial = await fila(
      'SELECT COUNT(*)::int AS n, MIN(cambiado_por) AS actor FROM historial_estado_pedido WHERE id_pedido = $1', [salida.p_id_pedido]);
    assert.equal(historial.n, 1);
    assert.equal(historial.actor, 1);   // el estudiante dueño

    // Trigger 2 directo: aunque el INSERT diga 'entregado' (5), el pedido nace pendiente
    const directo = await fila(
      `WITH nuevo AS (INSERT INTO pedido (id_estudiante, id_cafeteria, id_estado, id_metodo_entrega) VALUES (1, 1, 5, 2) RETURNING id_estado)
       SELECT ep.nombre AS estado FROM nuevo JOIN estado_pedido ep ON ep.id_estado = nuevo.id_estado`);
    assert.equal(directo.estado, 'pendiente');
  });

  await prueba('c. sp_crear_pedido con cantidad mayor al stock => mensaje del procedimiento', 'SERIALIZABLE', async () => {
    await esperaError(CALL_CREAR, [1, 'recogida', null, null, JSON.stringify([{ id_producto: 7, cantidad: 50 }])],
      /Existencias insuficientes de Combo Bison \(quedan \d+\)/);
  });

  await prueba('d. fn_minutos_espera: pedido 4 = 15 + 0 de cola + 10 de entrega; un pedido nuevo suma 3 por la cola', 'READ COMMITTED', async () => {
    assert.equal((await fila('SELECT fn_minutos_espera(4) AS m')).m, 25);
    const salida = await fila(CALL_CREAR, [1, 'recogida', null, null, JSON.stringify([{ id_producto: 6, cantidad: 1 }])]);
    assert.equal((await fila('SELECT fn_minutos_espera($1) AS m', [salida.p_id_pedido])).m, 8);   // 5 + 3 x 1 (pedido 4) + 0
    assert.equal((await fila('SELECT minutos_estimados AS m FROM pedido WHERE id_pedido = $1', [salida.p_id_pedido])).m, 8);
  });

  await prueba('e. detalle_antes_insertar rechaza líneas en un pedido que no está pendiente', 'READ COMMITTED', async () => {
    await esperaError('INSERT INTO detalle_pedido (id_pedido, id_producto, cantidad, precio_unitario) VALUES (1, 6, 1, 0)',
      [], SOLO_PENDIENTES);
    // En un pedido pendiente sí, y el precio es el del producto aunque se pase otro
    await cliente.query('INSERT INTO detalle_pedido (id_pedido, id_producto, cantidad, precio_unitario) VALUES (4, 4, 1, 999)');
    assert.equal(Number((await fila('SELECT precio_unitario FROM detalle_pedido WHERE id_pedido = 4 AND id_producto = 4')).precio_unitario), 35);
  });

  await prueba('f. detalle_antes_actualizar y detalle_antes_eliminar: rechazan en pedido no pendiente, permiten en pendiente', 'READ COMMITTED', async () => {
    await esperaError('UPDATE detalle_pedido SET cantidad = 3 WHERE id_detalle = 1', [], SOLO_PENDIENTES);
    await esperaError('DELETE FROM detalle_pedido WHERE id_detalle = 1', [], SOLO_PENDIENTES);
    assert.equal((await cliente.query('UPDATE detalle_pedido SET cantidad = 2 WHERE id_detalle = 7')).rowCount, 1);
    assert.equal((await cliente.query('DELETE FROM detalle_pedido WHERE id_detalle = 7')).rowCount, 1);
    // Borrado en cascada de un pedido completo: se permite aunque ya no esté pendiente
    assert.equal((await cliente.query('DELETE FROM pedido WHERE id_pedido = 2')).rowCount, 1);
  });

  await prueba('g. opcion_antes_insertar (precio_extra) y opcion_antes_eliminar', 'READ COMMITTED', async () => {
    const leche = (await fila(`SELECT id_opcion FROM opcion_producto WHERE nombre = 'Leche'`)).id_opcion;
    const queso = (await fila(`SELECT id_opcion FROM opcion_producto WHERE nombre = 'Extra queso'`)).id_opcion;
    // detalle 1 es del pedido 1 (entregado): rechaza
    await esperaError('INSERT INTO opcion_detalle_pedido (id_detalle, id_opcion, precio_extra) VALUES (1, $1, 0)', [queso], SOLO_PENDIENTES);
    // detalle 7 (café) es del pedido 4 (pendiente): pone el precio de la opción (5) y se refleja en el total
    await cliente.query('INSERT INTO opcion_detalle_pedido (id_detalle, id_opcion, precio_extra) VALUES (7, $1, 0)', [leche]);
    assert.equal(Number((await fila('SELECT precio_extra FROM opcion_detalle_pedido WHERE id_detalle = 7')).precio_extra), 5);
    assert.equal(Number((await fila('SELECT fn_total_pedido(4) AS total')).total), 135);
    // Con el pedido ya en preparación, la opción no se puede eliminar
    await cliente.query('UPDATE pedido SET id_estado = 2 WHERE id_pedido = 4');
    await esperaError('DELETE FROM opcion_detalle_pedido WHERE id_detalle = 7', [], SOLO_PENDIENTES);
    await cliente.query('UPDATE pedido SET id_estado = 1 WHERE id_pedido = 4');
    assert.equal((await cliente.query('DELETE FROM opcion_detalle_pedido WHERE id_detalle = 7')).rowCount, 1);
  });

  await prueba('h. el esquema tiene exactamente 7 triggers, 2 funciones y 1 procedimiento (más 6 funciones de trigger)', 'READ COMMITTED', async () => {
    const n = await contarObjetos();
    assert.deepEqual({ ...n }, { triggers: 7, funciones: 2, procedimientos: 1, funciones_trigger: 6 });
    const nombres = await cliente.query(
      `SELECT tgname FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = $1 AND NOT t.tgisinternal ORDER BY tgname`, [esquema]);
    assert.deepEqual(nombres.rows.map(f => f.tgname), [
      'detalle_antes_actualizar', 'detalle_antes_eliminar', 'detalle_antes_insertar', 'inventario_antes_actualizar',
      'opcion_antes_eliminar', 'opcion_antes_insertar', 'pedido_antes_insertar']);
  });

  await pruebaPrivilegios();
} catch (error) {
  console.error(`✗ No se pudo ejecutar las pruebas: ${error.message}`);
  fallos += 1;
} finally {
  await cliente.end().catch(() => {});
}

console.log(fallos ? `\n${fallos} prueba(s) con fallo` : '\nTodas las pruebas pasaron');
process.exitCode = fallos ? 1 : 0;
