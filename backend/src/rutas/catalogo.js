/**
 * Catálogo: categorías, productos (CRUD, disponible/agotado, inventario) y
 * puntos de entrega. Lectura con la cuenta 'publico'; escritura con la
 * cuenta del rol que inició sesión (cafeteria o admin).
 */
import { consultar, consultarUno, ejecutar, transaccion } from '../db.js';
import { ErrorApi } from '../errores.js';
import { booleano, decimal, entero, texto } from '../validacion.js';

const GESTORES = ['cafeteria', 'admin'];

const SELECT_CATALOGO = `
  SELECT id_producto, nombre, descripcion, precio, minutos_preparacion, url_imagen,
         disponible, id_categoria, categoria, id_cafeteria, cafeteria,
         existencias, existencias_minimas, se_puede_pedir
    FROM v_catalogo`;

function productoDesdeFila(fila) {
  return {
    ...fila,
    disponible: Boolean(fila.disponible),
    se_puede_pedir: Boolean(fila.se_puede_pedir),
  };
}

/** Cafetería del usuario que gestiona: la suya si es personal; la indicada o la primera si es admin. */
async function cafeteriaDelGestor(conexion, usuario, idSolicitado) {
  if (usuario.rol === 'cafeteria') {
    const fila = await conexion.consultarUno(
      'SELECT id_cafeteria FROM personal_cafeteria WHERE id_usuario = $1', [usuario.id]);
    if (!fila) throw new ErrorApi(403, 'Tu cuenta no está asignada a una cafetería');
    return fila.id_cafeteria;
  }
  if (idSolicitado) return idSolicitado;
  const fila = await conexion.consultarUno('SELECT MIN(id_cafeteria) AS id_cafeteria FROM cafeteria');
  return fila.id_cafeteria;
}

function leerProducto(cuerpo, parcial = false) {
  const requerido = !parcial;
  return {
    nombre: texto(cuerpo.nombre, 'nombre', { requerido, max: 100 }),
    descripcion: texto(cuerpo.descripcion, 'descripcion', { requerido: false, max: 255 }),
    precio: decimal(cuerpo.precio, 'precio', { requerido, min: 0.01, max: 99999 }),
    id_categoria: entero(cuerpo.id_categoria, 'id_categoria', { requerido, min: 1 }),
    minutos_preparacion: entero(cuerpo.minutos_preparacion, 'minutos_preparacion', { requerido: false, min: 0, max: 180 }),
    url_imagen: texto(cuerpo.url_imagen, 'url_imagen', { requerido: false, max: 255 }),
    disponible: booleano(cuerpo.disponible, 'disponible', { requerido: false }),
    existencias: entero(cuerpo.existencias, 'existencias', { requerido: false, min: 0, max: 100000 }),
    existencias_minimas: entero(cuerpo.existencias_minimas, 'existencias_minimas', { requerido: false, min: 0, max: 100000 }),
  };
}

/** Registra un ajuste de inventario (diferencia firmada) dentro de la transacción abierta. */
async function ajustarInventario(conexion, idProducto, existenciasNuevas, idUsuario) {
  const inventario = await conexion.consultarUno(
    'SELECT id_inventario, existencias FROM inventario WHERE id_producto = $1 FOR UPDATE', [idProducto]);
  if (!inventario) throw new ErrorApi(404, 'Producto sin inventario');
  const diferencia = existenciasNuevas - inventario.existencias;
  if (diferencia === 0) return;
  await conexion.ejecutar('UPDATE inventario SET existencias = $1 WHERE id_inventario = $2',
    [existenciasNuevas, inventario.id_inventario]);
  await conexion.ejecutar(
    "INSERT INTO movimiento_inventario (id_inventario, id_usuario, tipo_movimiento, cantidad) VALUES ($1, $2, 'ajuste', $3)",
    [inventario.id_inventario, idUsuario, diferencia]);
}

export function registrar(enrutador) {
  // ---------- Categorías ----------
  enrutador.get('/api/categorias', {}, async () =>
    consultar('publico', 'SELECT id_categoria, nombre, descripcion FROM categoria ORDER BY nombre'));

  enrutador.post('/api/categorias', { roles: GESTORES }, async ({ usuario, cuerpo }) => {
    const nombre = texto(cuerpo.nombre, 'nombre', { max: 60 });
    const descripcion = texto(cuerpo.descripcion, 'descripcion', { requerido: false });
    const { id_categoria: idCategoria } = await consultarUno(usuario.rol,
      'INSERT INTO categoria (nombre, descripcion) VALUES ($1, $2) RETURNING id_categoria', [nombre, descripcion]);
    return { estado: 201, datos: { id_categoria: idCategoria, nombre, descripcion } };
  });

  enrutador.put('/api/categorias/:id', { roles: GESTORES }, async ({ usuario, cuerpo, parametros }) => {
    const id = entero(parametros.id, 'id', { min: 1 });
    const nombre = texto(cuerpo.nombre, 'nombre', { max: 60 });
    const descripcion = texto(cuerpo.descripcion, 'descripcion', { requerido: false });
    const resultado = await ejecutar(usuario.rol,
      'UPDATE categoria SET nombre = $1, descripcion = $2 WHERE id_categoria = $3', [nombre, descripcion, id]);
    if (!resultado.rowCount) throw new ErrorApi(404, 'Categoría no encontrada');
    return { id_categoria: id, nombre, descripcion };
  });

  enrutador.delete('/api/categorias/:id', { roles: GESTORES }, async ({ usuario, parametros }) => {
    const id = entero(parametros.id, 'id', { min: 1 });
    try {
      const resultado = await ejecutar(usuario.rol, 'DELETE FROM categoria WHERE id_categoria = $1', [id]);
      if (!resultado.rowCount) throw new ErrorApi(404, 'Categoría no encontrada');
    } catch (error) {
      if (error.code === '23503') throw new ErrorApi(409, 'Categoría en uso: reasigna o elimina sus productos primero', 'llave foránea');
      throw error;
    }
    return { eliminado: true };
  });

  // ---------- Puntos de entrega ----------
  enrutador.get('/api/ubicaciones', {}, async () => consultar('publico', `
    SELECT u.id_ubicacion, CONCAT(e.nombre, ' · ', u.nombre) AS nombre, u.piso, u.referencias
      FROM ubicacion u
      JOIN edificio e ON e.id_edificio = u.id_edificio
     WHERE NOT EXISTS (SELECT 1 FROM cafeteria c WHERE c.id_ubicacion = u.id_ubicacion)
     ORDER BY e.nombre, u.nombre`));

  // El costo de envío que muestra el carrito es el mismo que cobra fn_calcular_total.
  enrutador.get('/api/metodos-entrega', {}, async () =>
    consultar('publico', 'SELECT nombre, costo_envio FROM metodo_entrega ORDER BY nombre'));

  // ---------- Productos ----------
  enrutador.get('/api/productos', {}, async ({ consulta }) => {
    const condiciones = [];
    const parametros = [];
    if (consulta.get('categoria')) { parametros.push(consulta.get('categoria')); condiciones.push(`categoria = $${parametros.length}`); }
    if (consulta.get('q')) { parametros.push(`%${consulta.get('q')}%`); condiciones.push(`nombre ILIKE $${parametros.length}`); }
    if (consulta.get('solo_disponibles') === 'true') condiciones.push('se_puede_pedir');
    const donde = condiciones.length ? ` WHERE ${condiciones.join(' AND ')}` : '';
    const filas = await consultar('publico', `${SELECT_CATALOGO}${donde} ORDER BY categoria, nombre`, parametros);
    return filas.map(productoDesdeFila);
  });

  enrutador.get('/api/productos/:id', {}, async ({ parametros }) => {
    const fila = await consultarUno('publico', `${SELECT_CATALOGO} WHERE id_producto = $1`,
      [entero(parametros.id, 'id', { min: 1 })]);
    if (!fila) throw new ErrorApi(404, 'Producto no encontrado');
    return productoDesdeFila(fila);
  });

  // Alta: producto + inventario + movimiento de entrada en una sola transacción
  enrutador.post('/api/productos', { roles: GESTORES }, async ({ usuario, cuerpo }) => {
    const datos = leerProducto(cuerpo);
    const producto = await transaccion(usuario.rol, 'READ COMMITTED', async conexion => {
      const idCafeteria = await cafeteriaDelGestor(conexion, usuario, entero(cuerpo.id_cafeteria, 'id_cafeteria', { requerido: false, min: 1 }));
      const { id_producto: idProducto } = await conexion.consultarUno(
        `INSERT INTO producto (id_cafeteria, id_categoria, nombre, descripcion, precio, minutos_preparacion, url_imagen, disponible)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id_producto`,
        [idCafeteria, datos.id_categoria, datos.nombre, datos.descripcion, datos.precio,
          datos.minutos_preparacion ?? 0, datos.url_imagen ?? 'recursos/imagenes/producto-sin-imagen.svg',
          datos.disponible ?? true]);
      const inventario = await conexion.consultarUno(
        'INSERT INTO inventario (id_producto, existencias, existencias_minimas) VALUES ($1, $2, $3) RETURNING id_inventario',
        [idProducto, datos.existencias ?? 0, datos.existencias_minimas ?? 5]);
      if (datos.existencias) {
        await conexion.ejecutar(
          "INSERT INTO movimiento_inventario (id_inventario, id_usuario, tipo_movimiento, cantidad) VALUES ($1, $2, 'entrada', $3)",
          [inventario.id_inventario, usuario.id, datos.existencias]);
      }
      return conexion.consultarUno(`${SELECT_CATALOGO} WHERE id_producto = $1`, [idProducto]);
    });
    return { estado: 201, datos: productoDesdeFila(producto) };
  });

  enrutador.put('/api/productos/:id', { roles: GESTORES }, async ({ usuario, cuerpo, parametros }) => {
    const id = entero(parametros.id, 'id', { min: 1 });
    const datos = leerProducto(cuerpo);
    const producto = await transaccion(usuario.rol, 'READ COMMITTED', async conexion => {
      const resultado = await conexion.ejecutar(
        `UPDATE producto
            SET nombre = $1, descripcion = $2, precio = $3, id_categoria = $4,
                minutos_preparacion = COALESCE($5::int, minutos_preparacion),
                url_imagen = COALESCE($6::varchar, url_imagen),
                disponible = COALESCE($7::boolean, disponible)
          WHERE id_producto = $8`,
        [datos.nombre, datos.descripcion, datos.precio, datos.id_categoria,
          datos.minutos_preparacion, datos.url_imagen, datos.disponible, id]);
      if (!resultado.rowCount) throw new ErrorApi(404, 'Producto no encontrado');
      if (datos.existencias !== null) await ajustarInventario(conexion, id, datos.existencias, usuario.id);
      return conexion.consultarUno(`${SELECT_CATALOGO} WHERE id_producto = $1`, [id]);
    });
    return productoDesdeFila(producto);
  });

  enrutador.patch('/api/productos/:id/disponibilidad', { roles: GESTORES }, async ({ usuario, cuerpo, parametros }) => {
    const id = entero(parametros.id, 'id', { min: 1 });
    const disponible = booleano(cuerpo.disponible, 'disponible');
    const resultado = await ejecutar(usuario.rol, 'UPDATE producto SET disponible = $1 WHERE id_producto = $2', [disponible, id]);
    if (!resultado.rowCount) throw new ErrorApi(404, 'Producto no encontrado');
    return { id_producto: id, disponible };
  });

  enrutador.patch('/api/productos/:id/inventario', { roles: GESTORES }, async ({ usuario, cuerpo, parametros }) => {
    const id = entero(parametros.id, 'id', { min: 1 });
    const existencias = entero(cuerpo.existencias, 'existencias', { min: 0, max: 100000 });
    await transaccion(usuario.rol, 'READ COMMITTED', conexion => ajustarInventario(conexion, id, existencias, usuario.id));
    return productoDesdeFila(await consultarUno('publico', `${SELECT_CATALOGO} WHERE id_producto = $1`, [id]));
  });

  enrutador.delete('/api/productos/:id', { roles: GESTORES }, async ({ usuario, parametros }) => {
    const id = entero(parametros.id, 'id', { min: 1 });
    try {
      const resultado = await ejecutar(usuario.rol, 'DELETE FROM producto WHERE id_producto = $1', [id]);
      if (!resultado.rowCount) throw new ErrorApi(404, 'Producto no encontrado');
    } catch (error) {
      if (error.code === '23503') {
        throw new ErrorApi(409, 'El producto aparece en pedidos y no puede eliminarse (FK). Márcalo como agotado.', 'llave foránea');
      }
      throw error;
    }
    return { eliminado: true };
  });
}
