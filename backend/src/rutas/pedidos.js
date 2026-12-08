/**
 * Pedidos. Crear un pedido llama al procedimiento sp_crear_pedido
 * (CallableStatement). Cambiar de estado, asignar repartidor y reseñar son
 * transacciones READ COMMITTED con SQL parametrizado: las reglas de quién
 * puede avanzar cada estado se validan aquí y los privilegios por columna
 * de cada rol de BD (roles.sql) limitan lo que cada cuenta puede escribir.
 */
import { consultar, consultarUno, ejecutar, transaccion } from '../db.js';
import { ErrorApi } from '../errores.js';
import { entero, opcion, texto } from '../validacion.js';

const ESTADOS = ['pendiente', 'preparacion', 'listo', 'camino', 'entregado', 'rechazado'];

const SELECT_PEDIDOS = `
  SELECT id_pedido, id_estudiante, estudiante, id_cafeteria, cafeteria, estado, estado_descripcion,
         modalidad, costo_envio, id_ubicacion, punto_entrega, id_repartidor, repartidor, total,
         minutos_estimados, notas, fecha_creacion, estado_pago, metodo_pago, resumen_productos,
         calificacion, resena, fecha_resena
    FROM v_pedidos_detalle`;

/**
 * Filtro por rol: cada perfil solo ve lo que le corresponde. `desde` es el
 * número del primer placeholder ($n) que puede usar el filtro.
 */
function filtroPorRol(usuario, desde = 1) {
  switch (usuario.rol) {
    case 'estudiante':
      return { sql: `id_estudiante = $${desde}`, parametros: [usuario.id] };
    case 'repartidor':
      return {
        sql: `modalidad = 'entrega' AND (id_repartidor = $${desde} OR (id_repartidor IS NULL AND estado IN ('preparacion', 'listo')))`,
        parametros: [usuario.id],
      };
    case 'cafeteria':
      return {
        sql: `id_cafeteria IN (SELECT pc.id_cafeteria FROM personal_cafeteria pc WHERE pc.id_usuario = $${desde})`,
        parametros: [usuario.id],
      };
    default:
      return { sql: '1 = 1', parametros: [] };
  }
}

/** Regla de negocio incumplida: 409, igual que un RAISE de la base de datos. */
function reglaDeNegocio(mensaje) {
  return new ErrorApi(409, mensaje, 'regla de negocio');
}

/**
 * Cambio de estado (una sola transacción): bloquea el pedido, valida rol,
 * actor y transición, actualiza el estado y deja historial, avisos, fechas
 * de entrega, pago y, si se rechaza, la devolución del inventario.
 *   Cafetería/Admin: pendiente->preparacion|rechazado, preparacion->listo,
 *                    listo->entregado (solo recogida)
 *   Repartidor asignado: listo->camino, camino->entregado (solo entrega)
 */
async function cambiarEstado(conexion, usuario, idPedido, nuevoEstado) {
  const rol = usuario.rol;
  const nuevo = await conexion.consultarUno(
    'SELECT id_estado, descripcion FROM estado_pedido WHERE nombre = $1', [nuevoEstado]);
  if (!nuevo) throw reglaDeNegocio('Estado de pedido desconocido');

  // Bloqueo del pedido (FOR UPDATE OF p: entrega va en LEFT JOIN y no se puede bloquear)
  const pedido = await conexion.consultarUno(`
    SELECT ep.nombre AS estado, me.nombre AS modalidad, p.id_cafeteria, p.id_estudiante, en.id_repartidor
      FROM pedido p
      JOIN estado_pedido ep  ON ep.id_estado = p.id_estado
      JOIN metodo_entrega me ON me.id_metodo_entrega = p.id_metodo_entrega
      LEFT JOIN entrega en   ON en.id_pedido = p.id_pedido
     WHERE p.id_pedido = $1
       FOR UPDATE OF p`, [idPedido]);
  if (!pedido) throw reglaDeNegocio('Pedido inexistente');

  let permitido = false;
  if (rol === 'admin' || rol === 'cafeteria') {
    if (rol === 'cafeteria') {
      const personal = await conexion.consultarUno(
        'SELECT 1 AS ok FROM personal_cafeteria WHERE id_usuario = $1 AND id_cafeteria = $2',
        [usuario.id, pedido.id_cafeteria]);
      if (!personal) throw reglaDeNegocio('El pedido pertenece a otra cafetería');
    }
    permitido = (pedido.estado === 'pendiente' && ['preparacion', 'rechazado'].includes(nuevoEstado))
      || (pedido.estado === 'preparacion' && nuevoEstado === 'listo')
      || (pedido.estado === 'listo' && nuevoEstado === 'entregado' && pedido.modalidad === 'recogida');
  } else if (rol === 'repartidor') {
    if (pedido.modalidad !== 'entrega' || pedido.id_repartidor === null || pedido.id_repartidor !== usuario.id) {
      throw reglaDeNegocio('Solo el repartidor asignado puede avanzar este pedido');
    }
    permitido = (pedido.estado === 'listo' && nuevoEstado === 'camino')
      || (pedido.estado === 'camino' && nuevoEstado === 'entregado');
  }
  if (!permitido) {
    throw reglaDeNegocio(`Transición no permitida para ${rol}: ${pedido.estado} -> ${nuevoEstado}`);
  }

  await conexion.ejecutar('UPDATE pedido SET id_estado = $1 WHERE id_pedido = $2', [nuevo.id_estado, idPedido]);

  // Historial (actor = quien hace el cambio) y aviso al estudiante
  await conexion.ejecutar(
    'INSERT INTO historial_estado_pedido (id_pedido, id_estado, cambiado_por) VALUES ($1, $2, $3)',
    [idPedido, nuevo.id_estado, usuario.id]);
  await conexion.ejecutar(
    'INSERT INTO notificacion (id_usuario, id_pedido, mensaje) VALUES ($1, $2, $3)',
    [pedido.id_estudiante, idPedido, `Tu pedido #${idPedido}: ${nuevo.descripcion}`]);

  if (nuevoEstado === 'listo') {
    await conexion.ejecutar(`
      INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
      SELECT en.id_repartidor, $1::int, 'Pedido #' || $1::int || ' listo para recoger en cafetería'
        FROM entrega en
       WHERE en.id_pedido = $1 AND en.id_repartidor IS NOT NULL`, [idPedido]);
  }

  if (nuevoEstado === 'camino') {
    await conexion.ejecutar('UPDATE entrega SET fecha_recogido = LOCALTIMESTAMP WHERE id_pedido = $1', [idPedido]);
  } else if (nuevoEstado === 'entregado') {
    await conexion.ejecutar('UPDATE entrega SET fecha_entregado = LOCALTIMESTAMP WHERE id_pedido = $1', [idPedido]);
    await conexion.ejecutar(
      "UPDATE pago SET estado_pago = 'pagado', fecha_pago = LOCALTIMESTAMP WHERE id_pedido = $1", [idPedido]);
  } else if (nuevoEstado === 'rechazado') {
    await conexion.ejecutar("UPDATE pago SET estado_pago = 'rechazado' WHERE id_pedido = $1", [idPedido]);
    // Devuelve el inventario y registra la entrada
    await conexion.ejecutar(`
      UPDATE inventario i
         SET existencias = i.existencias + d.cantidad
        FROM detalle_pedido d
       WHERE d.id_producto = i.id_producto AND d.id_pedido = $1`, [idPedido]);
    await conexion.ejecutar(`
      INSERT INTO movimiento_inventario (id_inventario, id_usuario, tipo_movimiento, cantidad)
      SELECT i.id_inventario, $2, 'entrada', d.cantidad
        FROM detalle_pedido d
        JOIN inventario i ON i.id_producto = d.id_producto
       WHERE d.id_pedido = $1`, [idPedido, usuario.id]);
  }
}

/** Un repartidor disponible toma una entrega libre (el UPDATE condicional evita que dos la tomen). */
async function asignarRepartidor(conexion, usuario, idPedido) {
  const repartidor = await conexion.consultarUno(
    'SELECT disponible FROM repartidor WHERE id_usuario = $1', [usuario.id]);
  if (!repartidor?.disponible) throw reglaDeNegocio('Repartidor inexistente o no disponible');

  const pedido = await conexion.consultarUno(`
    SELECT ep.nombre AS estado, p.id_estudiante
      FROM pedido p JOIN estado_pedido ep ON ep.id_estado = p.id_estado
     WHERE p.id_pedido = $1
       FOR UPDATE OF p`, [idPedido]);
  if (!pedido || !['preparacion', 'listo'].includes(pedido.estado)) {
    throw reglaDeNegocio('El pedido no está disponible para asignación');
  }

  const resultado = await conexion.ejecutar(
    'UPDATE entrega SET id_repartidor = $1, fecha_asignacion = LOCALTIMESTAMP WHERE id_pedido = $2 AND id_repartidor IS NULL',
    [usuario.id, idPedido]);
  if (resultado.rowCount === 0) throw reglaDeNegocio('El pedido ya tiene repartidor o es para recoger');

  await conexion.ejecutar(
    'INSERT INTO notificacion (id_usuario, id_pedido, mensaje) VALUES ($1, $2, $3)',
    [pedido.id_estudiante, idPedido, `Tu pedido #${idPedido} lo entregará ${usuario.nombre}`]);
}

/** Crea o edita la reseña del estudiante dueño, solo de pedidos entregados. */
async function registrarResena(conexion, usuario, idPedido, calificacion, comentario) {
  const pedido = await conexion.consultarUno(`
    SELECT ep.nombre AS estado
      FROM pedido p JOIN estado_pedido ep ON ep.id_estado = p.id_estado
     WHERE p.id_pedido = $1 AND p.id_estudiante = $2`, [idPedido, usuario.id]);
  if (!pedido) throw reglaDeNegocio('Solo el estudiante del pedido puede reseñarlo');
  if (pedido.estado !== 'entregado') throw reglaDeNegocio('Solo se pueden reseñar pedidos entregados');

  await conexion.ejecutar(`
    INSERT INTO resena (id_pedido, calificacion, comentario)
    VALUES ($1, $2, $3)
    ON CONFLICT (id_pedido) DO UPDATE
       SET calificacion = EXCLUDED.calificacion,
           comentario = EXCLUDED.comentario,
           fecha_creacion = LOCALTIMESTAMP`, [idPedido, calificacion, comentario]);
}

async function buscarPedidoVisible(usuario, idPedido) {
  const filtro = filtroPorRol(usuario, 2);
  const pedido = await consultarUno(usuario.rol, `${SELECT_PEDIDOS} WHERE id_pedido = $1 AND ${filtro.sql}`,
    [idPedido, ...filtro.parametros]);
  if (!pedido) throw new ErrorApi(404, 'Pedido no encontrado');
  return pedido;
}

export function registrar(enrutador) {
  // Crear pedido: CALL sp_crear_pedido dentro de una transacción SERIALIZABLE (reintenta si PostgreSQL responde 40001)
  enrutador.post('/api/pedidos', { roles: ['estudiante'] }, async ({ usuario, cuerpo }) => {
    const modalidad = opcion(cuerpo.modalidad, 'modalidad', ['entrega', 'recogida']);
    const idUbicacion = modalidad === 'entrega'
      ? entero(cuerpo.id_ubicacion, 'id_ubicacion', { min: 1 })
      : null;
    const notas = texto(cuerpo.notas, 'notas', { requerido: false, max: 255 });
    if (!Array.isArray(cuerpo.lineas) || cuerpo.lineas.length === 0 || cuerpo.lineas.length > 50) {
      throw new ErrorApi(400, 'lineas debe ser un arreglo de 1 a 50 elementos');
    }
    const lineas = cuerpo.lineas.map((linea, indice) => ({
      id_producto: entero(linea?.id_producto, `lineas[${indice}].id_producto`, { min: 1 }),
      cantidad: entero(linea?.cantidad, `lineas[${indice}].cantidad`, { min: 1, max: 99 }),
    }));

    // Los parámetros OUT se pasan como NULL y el CALL devuelve una fila (p_id_pedido, p_total)
    const { p_id_pedido: idPedido } = await transaccion(usuario.rol, 'SERIALIZABLE', conexion =>
      conexion.consultarUno('CALL sp_crear_pedido($1, $2, $3, $4, $5, NULL, NULL)',
        [usuario.id, modalidad, idUbicacion, notas, JSON.stringify(lineas)]));
    return { estado: 201, datos: await buscarPedidoVisible(usuario, idPedido) };
  });

  enrutador.get('/api/pedidos', { roles: [] }, async ({ usuario, consulta }) => {
    const filtro = filtroPorRol(usuario, 1);
    const condiciones = [filtro.sql];
    const parametros = [...filtro.parametros];
    const estado = consulta.get('estado');
    if (estado && estado !== 'todos') {
      parametros.push(opcion(estado, 'estado', ESTADOS));
      condiciones.push(`estado = $${parametros.length}`);
    }
    return consultar(usuario.rol,
      `${SELECT_PEDIDOS} WHERE ${condiciones.join(' AND ')} ORDER BY fecha_creacion DESC, id_pedido DESC`,
      parametros);
  });

  // Detalle con líneas (JOIN detalle_pedido + v_catalogo) e historial (vista de auditoría)
  enrutador.get('/api/pedidos/:id', { roles: [] }, async ({ usuario, parametros }) => {
    const idPedido = entero(parametros.id, 'id', { min: 1 });
    const pedido = await buscarPedidoVisible(usuario, idPedido);
    const lineas = await consultar(usuario.rol, `
      SELECT d.id_producto, c.nombre, d.cantidad, d.precio_unitario, d.cantidad * d.precio_unitario AS importe
        FROM detalle_pedido d
        JOIN v_catalogo c ON c.id_producto = d.id_producto
       WHERE d.id_pedido = $1
       ORDER BY d.id_detalle`, [idPedido]);
    const historial = await consultar(usuario.rol,
      'SELECT estado, descripcion, cambiado_por, rol, fecha_cambio FROM v_historial_pedido WHERE id_pedido = $1 ORDER BY id_historial',
      [idPedido]);
    return { ...pedido, lineas, historial };
  });

  enrutador.get('/api/pedidos/:id/historial', { roles: [] }, async ({ usuario, parametros }) => {
    const idPedido = entero(parametros.id, 'id', { min: 1 });
    await buscarPedidoVisible(usuario, idPedido);
    return consultar(usuario.rol,
      'SELECT estado, descripcion, cambiado_por, rol, fecha_cambio FROM v_historial_pedido WHERE id_pedido = $1 ORDER BY id_historial',
      [idPedido]);
  });

  // Avanzar o rechazar: transacción READ COMMITTED (se valida rol, actor y transición)
  enrutador.patch('/api/pedidos/:id/estado', { roles: ['cafeteria', 'admin', 'repartidor'] }, async ({ usuario, cuerpo, parametros }) => {
    const idPedido = entero(parametros.id, 'id', { min: 1 });
    const estado = opcion(cuerpo.estado, 'estado', ESTADOS);
    await transaccion(usuario.rol, 'READ COMMITTED', conexion => cambiarEstado(conexion, usuario, idPedido, estado));
    return buscarPedidoVisible(usuario, idPedido);
  });

  // Repartidor toma una entrega libre (transacción READ COMMITTED)
  enrutador.post('/api/pedidos/:id/asignar', { roles: ['repartidor'] }, async ({ usuario, parametros }) => {
    const idPedido = entero(parametros.id, 'id', { min: 1 });
    await transaccion(usuario.rol, 'READ COMMITTED', conexion => asignarRepartidor(conexion, usuario, idPedido));
    return buscarPedidoVisible(usuario, idPedido);
  });

  // Reseña 1-5 (solo pedidos entregados, solo el estudiante dueño)
  enrutador.post('/api/pedidos/:id/resena', { roles: ['estudiante'] }, async ({ usuario, cuerpo, parametros }) => {
    const idPedido = entero(parametros.id, 'id', { min: 1 });
    const calificacion = entero(cuerpo.calificacion, 'calificacion', { min: 1, max: 5 });
    const comentario = texto(cuerpo.comentario, 'comentario', { requerido: false, max: 500 });
    await transaccion(usuario.rol, 'READ COMMITTED', conexion =>
      registrarResena(conexion, usuario, idPedido, calificacion, comentario));
    return { estado: 201, datos: await buscarPedidoVisible(usuario, idPedido) };
  });

  // ---------- Repartidor ----------
  enrutador.get('/api/repartidor/disponibilidad', { roles: ['repartidor'] }, async ({ usuario }) => {
    const fila = await consultarUno(usuario.rol, 'SELECT disponible, tipo_vehiculo FROM repartidor WHERE id_usuario = $1', [usuario.id]);
    return { disponible: Boolean(fila?.disponible), tipo_vehiculo: fila?.tipo_vehiculo ?? null };
  });

  enrutador.patch('/api/repartidor/disponibilidad', { roles: ['repartidor'] }, async ({ usuario, cuerpo }) => {
    if (typeof cuerpo.disponible !== 'boolean') throw new ErrorApi(400, 'disponible debe ser true o false');
    await consultar(usuario.rol, 'UPDATE repartidor SET disponible = $1 WHERE id_usuario = $2', [cuerpo.disponible, usuario.id]);
    return { disponible: cuerpo.disponible };
  });

  // ---------- Notificaciones (las genera la lógica de pedidos) ----------
  enrutador.get('/api/notificaciones', { roles: [] }, async ({ usuario }) => consultar(usuario.rol, `
    SELECT id_notificacion, id_pedido, mensaje, leida, fecha_creacion
      FROM notificacion
     WHERE id_usuario = $1
     ORDER BY fecha_creacion DESC, id_notificacion DESC
     LIMIT 30`, [usuario.id]));

  enrutador.patch('/api/notificaciones/leidas', { roles: [] }, async ({ usuario }) => {
    const resultado = await ejecutar(usuario.rol,
      'UPDATE notificacion SET leida = TRUE WHERE id_usuario = $1 AND leida = FALSE', [usuario.id]);
    return { marcadas: resultado.rowCount };
  });
}
