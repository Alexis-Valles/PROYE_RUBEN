/**
 * Pedidos. Las operaciones que modifican datos llaman procedimientos
 * almacenados (CallableStatement): la lógica, la transacción y las reglas
 * de quién puede avanzar cada estado viven en la base de datos.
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

  // Avanzar o rechazar: CALL sp_cambiar_estado en transacción READ COMMITTED (la BD valida rol y transición)
  enrutador.patch('/api/pedidos/:id/estado', { roles: ['cafeteria', 'admin', 'repartidor'] }, async ({ usuario, cuerpo, parametros }) => {
    const idPedido = entero(parametros.id, 'id', { min: 1 });
    const estado = opcion(cuerpo.estado, 'estado', ESTADOS);
    await transaccion(usuario.rol, 'READ COMMITTED', conexion =>
      conexion.ejecutar('CALL sp_cambiar_estado($1, $2, $3)', [idPedido, estado, usuario.id]));
    return buscarPedidoVisible(usuario, idPedido);
  });

  // Repartidor toma una entrega libre: CALL sp_asignar_repartidor
  enrutador.post('/api/pedidos/:id/asignar', { roles: ['repartidor'] }, async ({ usuario, parametros }) => {
    const idPedido = entero(parametros.id, 'id', { min: 1 });
    await consultar(usuario.rol, 'CALL sp_asignar_repartidor($1, $2)', [idPedido, usuario.id]);
    return buscarPedidoVisible(usuario, idPedido);
  });

  // Reseña 1-5: CALL sp_registrar_resena (el trigger exige estado 'entregado')
  enrutador.post('/api/pedidos/:id/resena', { roles: ['estudiante'] }, async ({ usuario, cuerpo, parametros }) => {
    const idPedido = entero(parametros.id, 'id', { min: 1 });
    const calificacion = entero(cuerpo.calificacion, 'calificacion', { min: 1, max: 5 });
    const comentario = texto(cuerpo.comentario, 'comentario', { requerido: false, max: 500 });
    await consultar(usuario.rol, 'CALL sp_registrar_resena($1, $2, $3, $4)', [idPedido, usuario.id, calificacion, comentario]);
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

  // ---------- Notificaciones (las generan los triggers) ----------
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
