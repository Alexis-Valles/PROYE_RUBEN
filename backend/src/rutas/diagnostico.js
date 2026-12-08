/**
 * Diagnóstico para la demo: estado de la conexión y prueba en vivo de los
 * privilegios de cada cuenta de BD (la propia BD acepta o niega cada operación).
 */
import { consultarUno, conConexion } from '../db.js';
import { config } from '../config.js';
import { traducirError } from '../errores.js';

// Operaciones de prueba. Las de escritura usan WHERE false: PostgreSQL revisa los
// privilegios al iniciar la ejecución (42501 si no los hay), pero si se permiten
// no modifican nada. Cada sentencia corre en su propia transacción implícita.
const PRUEBAS = [
  { clave: 'leer_catalogo', descripcion: 'SELECT a v_catalogo', sql: 'SELECT COUNT(*) AS n FROM v_catalogo' },
  { clave: 'leer_usuarios', descripcion: 'SELECT de correo y hash en usuario', sql: 'SELECT correo, contrasena_hash FROM usuario LIMIT 1' },
  { clave: 'insertar_pedido', descripcion: 'INSERT directo en pedido (sin SP)', sql: 'INSERT INTO pedido (id_estudiante, id_cafeteria, id_estado, id_metodo_entrega) SELECT 1, 1, 1, 1 WHERE false' },
  { clave: 'editar_precios', descripcion: 'UPDATE a producto', sql: 'UPDATE producto SET precio = precio WHERE false' },
  { clave: 'borrar_historial', descripcion: 'DELETE en historial_estado_pedido', sql: 'DELETE FROM historial_estado_pedido WHERE false' },
  { clave: 'ver_reportes', descripcion: 'SELECT a v_reporte_indicadores', sql: 'SELECT * FROM v_reporte_indicadores' },
];

export function registrar(enrutador) {
  enrutador.get('/api/salud', {}, async () => {
    const fila = await consultarUno('publico',
      'SELECT version() AS version, current_user AS usuario_bd, current_database() AS base_datos, current_schema() AS esquema');
    return { ok: true, ...fila };
  });

  enrutador.get('/api/diagnostico/privilegios', { roles: ['admin'] }, async () => {
    const resultados = [];
    for (const rolApp of Object.keys(config.cuentas)) {
      const fila = { rol_app: rolApp, cuenta: config.cuentas[rolApp].usuario, rol_bd: config.cuentas[rolApp].rolBd, pruebas: {} };
      await conConexion(rolApp, async conexion => {
        for (const prueba of PRUEBAS) {
          try {
            await conexion.ejecutar(prueba.sql);
            fila.pruebas[prueba.clave] = { permitido: true };
          } catch (error) {
            fila.pruebas[prueba.clave] = { permitido: false, error: error.code === '42501' ? error.message : traducirError(error).message };
          }
        }
      });
      resultados.push(fila);
    }
    return { pruebas: PRUEBAS.map(({ clave, descripcion }) => ({ clave, descripcion })), roles: resultados };
  });
}
