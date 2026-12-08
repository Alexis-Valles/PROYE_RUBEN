/**
 * Diagnóstico para la demo: estado de la conexión y prueba en vivo de los
 * privilegios de cada rol de BD (la propia BD acepta o niega cada operación).
 */
import { consultarUno, conConexion } from '../db.js';
import { config } from '../config.js';

// Operaciones de prueba. Las de escritura usan WHERE 1 = 0: MySQL revisa los
// privilegios antes de ejecutar, pero si se permiten no modifican nada.
const PRUEBAS = [
  { clave: 'leer_catalogo', descripcion: 'SELECT a v_catalogo', sql: 'SELECT COUNT(*) AS n FROM v_catalogo' },
  { clave: 'leer_usuarios', descripcion: 'SELECT de correo y hash en usuario', sql: 'SELECT correo, contrasena_hash FROM usuario LIMIT 1' },
  { clave: 'insertar_pedido', descripcion: 'INSERT directo en pedido (sin SP)', sql: 'INSERT INTO pedido (id_estudiante, id_cafeteria, id_estado, id_metodo_entrega) SELECT 1, 1, 1, 1 FROM DUAL WHERE 1 = 0' },
  { clave: 'editar_precios', descripcion: 'UPDATE a producto', sql: 'UPDATE producto SET precio = precio WHERE 1 = 0' },
  { clave: 'borrar_historial', descripcion: 'DELETE en historial_estado_pedido', sql: 'DELETE FROM historial_estado_pedido WHERE 1 = 0' },
  { clave: 'ver_reportes', descripcion: 'SELECT a v_reporte_indicadores', sql: 'SELECT * FROM v_reporte_indicadores' },
];

export function registrar(enrutador) {
  enrutador.get('/api/salud', {}, async () => {
    const fila = await consultarUno('publico',
      'SELECT VERSION() AS version, CURRENT_USER() AS usuario_bd, CURRENT_ROLE() AS rol_bd, DATABASE() AS base_datos');
    return { ok: true, ...fila };
  });

  enrutador.get('/api/diagnostico/privilegios', { roles: ['admin'] }, async () => {
    const resultados = [];
    for (const rolApp of Object.keys(config.cuentas)) {
      const fila = { rol_app: rolApp, cuenta: config.cuentas[rolApp].usuario, rol_bd: config.cuentas[rolApp].rolBd, pruebas: {} };
      await conConexion(rolApp, async conexion => {
        for (const prueba of PRUEBAS) {
          try {
            await conexion.query(prueba.sql);
            fila.pruebas[prueba.clave] = { permitido: true };
          } catch (error) {
            fila.pruebas[prueba.clave] = { permitido: false, error: error.sqlMessage ?? error.message };
          }
        }
      });
      resultados.push(fila);
    }
    return { pruebas: PRUEBAS.map(({ clave, descripcion }) => ({ clave, descripcion })), roles: resultados };
  });
}
