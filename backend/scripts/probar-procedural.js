/**
 * Prueba el SQL procedural (funciones, procedimientos y triggers de
 * database/procedural.sql) y los privilegios de los roles (database/roles.sql)
 * contra el seed instalado. Cada prueba corre en su propia transacción y
 * SIEMPRE termina en ROLLBACK: no deja datos. Termina con código 1 si alguna
 * prueba falla.
 *
 * Uso: npm run bd:probar
 * Variables (.env): SUPABASE_ADMIN_URL, SUPABASE_SCHEMA (cafeteria_tec2),
 *                   DB_PASS_ESTUDIANTE y SUPABASE_TENANT (prueba de privilegios)
 *
 * Ids del seed.sql: estudiante 1 (Alex, activo); personal de cafetería 3
 * (Elena, cafetería 1); repartidor 6 (Luis, disponible); ubicación 1;
 * productos 6 (café) y 4 (papas) de la cafetería 1 con stock; Combo Bison
 * (producto 7) con pocas existencias; pedido 4 pendiente (entrega, línea
 * de productos 7 y 6); pedido 1 entregado; pedido 4 no está entregado.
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
  try {
    await cliente.query(sql, params);
  } catch (error) {
    assert.match(error.message, patron);
    return;
  }
  assert.fail(`Se esperaba el error ${patron} y la consulta terminó bien`);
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

  await prueba('a. fn_calcular_total coherente con el seed (pedido 1 = 175, pedido 4 = 130)', 'READ COMMITTED', async () => {
    const p1 = await fila('SELECT fn_calcular_total(1) AS total');
    const p4 = await fila('SELECT fn_calcular_total(4) AS total');
    assert.equal(Number(p1.total), 175);
    assert.equal(Number(p4.total), 130);
  });

  await prueba('b. sp_crear_pedido devuelve id y total; trigger de historial e inventario', 'SERIALIZABLE', async () => {
    const cafeAntes = await existencias(6);
    const papasAntes = await existencias(4);
    const lineas = JSON.stringify([{ id_producto: 6, cantidad: 2 }, { id_producto: 4, cantidad: 1 }]);
    const salida = await fila(CALL_CREAR, [1, 'entrega', 1, null, lineas]);
    assert.ok(Number.isInteger(salida.p_id_pedido), 'sin p_id_pedido');
    assert.equal(Number(salida.p_total), 95);   // 2 x 25 + 35 + 10 de envío

    const historial = await fila(
      'SELECT COUNT(*)::int AS n, MIN(cambiado_por) AS actor FROM historial_estado_pedido WHERE id_pedido = $1',
      [salida.p_id_pedido]);
    assert.equal(historial.n, 1);
    assert.equal(historial.actor, 1);   // el estudiante dueño
    assert.equal(await existencias(6), cafeAntes - 2);
    assert.equal(await existencias(4), papasAntes - 1);
    const mov = await fila(   // el seed termina en el movimiento 15
      `SELECT COUNT(*)::int AS n FROM movimiento_inventario
        WHERE tipo_movimiento = 'salida' AND id_usuario = 1 AND id_movimiento > 15`);
    assert.equal(mov.n, 2);
    const pedido = await fila('SELECT total, minutos_estimados FROM pedido WHERE id_pedido = $1', [salida.p_id_pedido]);
    assert.equal(Number(pedido.total), 95);
    assert.equal(pedido.minutos_estimados, 20);   // máx(5, 10) min + 10 de entrega
  });

  await prueba('c. sp_crear_pedido con cantidad mayor al stock => mensaje del SP', 'SERIALIZABLE', async () => {
    const lineas = JSON.stringify([{ id_producto: 7, cantidad: 50 }]);
    await esperaError(CALL_CREAR, [1, 'recogida', null, null, lineas],
      /Existencias insuficientes de Combo Bison \(quedan \d+\)/);
  });

  await prueba('d. sp_cambiar_estado pendiente->preparacion por la cafetería registra al actor', 'READ COMMITTED', async () => {
    await cliente.query('CALL sp_cambiar_estado($1, $2, $3)', [4, 'preparacion', 3]);
    const h = await fila(
      `SELECT h.cambiado_por, e.nombre FROM historial_estado_pedido h
         JOIN estado_pedido e ON e.id_estado = h.id_estado
        WHERE h.id_pedido = 4 ORDER BY h.id_historial DESC LIMIT 1`);
    assert.equal(h.nombre, 'preparacion');
    assert.equal(h.cambiado_por, 3);   // sin set_config sería 1 (el estudiante)
    const resto = await fila(`SELECT current_setting('bison.id_usuario_app', true) AS v`);
    assert.ok(!resto.v, 'bison.id_usuario_app debió limpiarse');
  });

  await prueba('e. UPDATE directo pendiente->entregado lo rechaza trg_pedido_valida_transicion', 'READ COMMITTED', async () => {
    await esperaError('UPDATE pedido SET id_estado = 5 WHERE id_pedido = 4', [],
      /Transición de estado inválida: pendiente -> entregado/);
  });

  await prueba('f. rechazar un pedido devuelve el inventario (trg_pedido_audita_estado)', 'READ COMMITTED', async () => {
    const comboAntes = await existencias(7);
    const cafeAntes = await existencias(6);
    await cliente.query('CALL sp_cambiar_estado($1, $2, $3)', [4, 'rechazado', 3]);
    assert.equal(await existencias(7), comboAntes + 1);
    assert.equal(await existencias(6), cafeAntes + 1);
    const pago = await fila('SELECT estado_pago FROM pago WHERE id_pedido = 4');
    assert.equal(pago.estado_pago, 'rechazado');
    const mov = await fila(
      `SELECT COUNT(*)::int AS n FROM movimiento_inventario
        WHERE tipo_movimiento = 'entrada' AND id_usuario = 3 AND id_movimiento > 15`);
    assert.equal(mov.n, 2);
  });

  await prueba('g. reseña de un pedido no entregado se rechaza', 'READ COMMITTED', async () => {
    await esperaError('INSERT INTO resena (id_pedido, calificacion) VALUES (4, 5)', [],
      /Solo se pueden reseñar pedidos entregados/);
  });

  await prueba('h. sp_asignar_repartidor asigna una vez y rechaza la segunda', 'READ COMMITTED', async () => {
    await cliente.query('CALL sp_cambiar_estado($1, $2, $3)', [4, 'preparacion', 3]);
    await cliente.query('CALL sp_asignar_repartidor($1, $2)', [4, 6]);
    const entrega = await fila('SELECT id_repartidor FROM entrega WHERE id_pedido = 4');
    assert.equal(entrega.id_repartidor, 6);
    await esperaError('CALL sp_asignar_repartidor($1, $2)', [4, 2], /ya tiene repartidor/);
  });

  await pruebaPrivilegios();

  await prueba('i. sp_registrar_resena edita la reseña de un pedido entregado', 'READ COMMITTED', async () => {
    await cliente.query('CALL sp_registrar_resena($1, $2, $3, $4)', [1, 1, 3, 'Editada por la prueba']);
    const r = await fila('SELECT calificacion, comentario FROM resena WHERE id_pedido = 1');
    assert.equal(r.calificacion, 3);
    assert.equal(r.comentario, 'Editada por la prueba');
  });
} catch (error) {
  console.error(`✗ No se pudo ejecutar las pruebas: ${error.message}`);
  fallos += 1;
} finally {
  await cliente.end().catch(() => {});
}

console.log(fallos ? `\n${fallos} prueba(s) con fallo` : '\nTodas las pruebas pasaron');
process.exitCode = fallos ? 1 : 0;
