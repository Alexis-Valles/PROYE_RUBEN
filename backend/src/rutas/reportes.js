/**
 * Reportes (cafeteria y admin): leen las vistas de reporte de la BD y
 * exportan los pedidos a CSV.
 */
import { consultar, consultarUno } from '../db.js';

export class Archivo {
  constructor(contenido, nombre, tipo) {
    this.contenido = contenido;
    this.nombre = nombre;
    this.tipo = tipo;
  }
}

/** Celda CSV entre comillas y protegida contra inyección de fórmulas en Excel. */
function celdaCsv(valor) {
  const textoCelda = String(valor ?? '');
  const seguro = /^[=+\-@\t\r]/.test(textoCelda) ? `'${textoCelda}` : textoCelda;
  return `"${seguro.replace(/"/g, '""')}"`;
}

export function aCsv(encabezados, filas) {
  const lineas = [encabezados.map(([, titulo]) => celdaCsv(titulo)).join(',')];
  for (const fila of filas) lineas.push(encabezados.map(([clave]) => celdaCsv(fila[clave])).join(','));
  return `﻿${lineas.join('\r\n')}\r\n`;
}

export function registrar(enrutador) {
  enrutador.get('/api/reportes/resumen', { roles: ['cafeteria', 'admin'] }, async ({ usuario }) => {
    const rol = usuario.rol;
    const [indicadores, estados, ventasProducto, ventasDiarias, repartidores, inventarioBajo, sinVentas, estudiantes] =
      await Promise.all([
        consultarUno(rol, 'SELECT pedidos, activos, entregados, ventas, calificacion_promedio FROM v_reporte_indicadores'),
        consultar(rol, 'SELECT estado, descripcion, pedidos FROM v_reporte_estados ORDER BY id_estado'),
        consultar(rol, 'SELECT producto, categoria, unidades, ingresos FROM v_reporte_ventas_producto ORDER BY ingresos DESC'),
        consultar(rol, 'SELECT fecha, pedidos, ventas, ticket_promedio FROM v_reporte_ventas_diarias ORDER BY fecha DESC'),
        consultar(rol, 'SELECT repartidor, tipo_vehiculo, entregas_completadas, calificacion_promedio FROM v_reporte_repartidores ORDER BY entregas_completadas DESC'),
        consultar(rol, 'SELECT nombre, existencias, existencias_minimas FROM v_inventario_bajo ORDER BY existencias'),
        consultar(rol, 'SELECT nombre, categoria, precio FROM v_productos_sin_ventas ORDER BY nombre'),
        consultar(rol, 'SELECT estudiante, numero_control, pedidos, gastado FROM v_estudiantes_sobre_promedio ORDER BY gastado DESC'),
      ]);
    return { indicadores, estados, ventasProducto, ventasDiarias, repartidores, inventarioBajo, productosSinVentas: sinVentas, estudiantesSobrePromedio: estudiantes };
  });

  enrutador.get('/api/reportes/pedidos.csv', { roles: ['cafeteria', 'admin'] }, async ({ usuario }) => {
    const filas = await consultar(usuario.rol, `
      SELECT id_pedido, fecha_creacion, estudiante, modalidad, punto_entrega, resumen_productos,
             total, estado_descripcion, estado_pago, repartidor, calificacion
        FROM v_pedidos_detalle
       ORDER BY fecha_creacion DESC, id_pedido DESC`);
    const csv = aCsv([
      ['id_pedido', 'Pedido'], ['fecha_creacion', 'Fecha'], ['estudiante', 'Estudiante'],
      ['modalidad', 'Modalidad'], ['punto_entrega', 'Punto de entrega'], ['resumen_productos', 'Productos'],
      ['total', 'Total MXN'], ['estado_descripcion', 'Estado'], ['estado_pago', 'Pago'],
      ['repartidor', 'Repartidor'], ['calificacion', 'Calificación'],
    ], filas);
    return new Archivo(csv, 'bison-reporte-pedidos.csv', 'text/csv; charset=utf-8');
  });
}
