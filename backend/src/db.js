/**
 * Acceso a la base de datos principal. DB_MOTOR (backend/.env) elige el motor:
 *   mysql    → bd/mysql.js (mysql2), por defecto
 *   supabase → bd/postgres.js (pg)
 * Los dos exponen la misma interfaz, así que las rutas no cambian de motor a motor:
 *   consultar(rol, sql, [..])            filas, o { affectedRows } en INSERT/UPDATE/DELETE
 *   consultarUno(rol, sql, [..])         primera fila o null
 *   insertar(rol, sql, [..], 'id_x')     id generado (LAST_INSERT_ID / RETURNING)
 *   llamar(rol, 'sp_x', [..], {salidas, aislamiento})   CALL con parámetros OUT
 *   conConexion(rol, trabajo), transaccion(rol, nivel, trabajo)
 *     el trabajo recibe una conexión con consultar, consultarUno, insertar y ejecutarSql
 * El SQL se escribe con placeholders ? y en la sintaxis común a los dos motores.
 */
import { config } from './config.js';
import * as mysql from './bd/mysql.js';
import * as postgres from './bd/postgres.js';

const motor = config.motor === 'supabase' ? postgres : mysql;

export const NIVELES_AISLAMIENTO = ['READ UNCOMMITTED', 'READ COMMITTED', 'REPEATABLE READ', 'SERIALIZABLE'];
export const NOMBRE_MOTOR = motor.NOMBRE_MOTOR;

export const consultar = (rolApp, sql, parametros) => motor.consultar(rolApp, sql, parametros);
export const consultarUno = (rolApp, sql, parametros) => motor.consultarUno(rolApp, sql, parametros);
export const insertar = (rolApp, sql, parametros, columnaId) => motor.insertar(rolApp, sql, parametros, columnaId);
export const conConexion = (rolApp, trabajo) => motor.conConexion(rolApp, trabajo);
export const llamar = (rolApp, procedimiento, entradas, opciones) => motor.llamar(rolApp, procedimiento, entradas, opciones);
export const infoServidor = rolApp => motor.infoServidor(rolApp);

export function transaccion(rolApp, nivelAislamiento, trabajo) {
  if (!NIVELES_AISLAMIENTO.includes(nivelAislamiento)) throw new Error('Nivel de aislamiento inválido');
  return motor.transaccion(rolApp, nivelAislamiento, trabajo);
}

/** Cierra los pools de los dos motores (al apagar el servidor o al terminar un script). */
export async function cerrarConexiones() {
  await Promise.all([mysql.cerrarConexiones(), postgres.cerrarConexiones()]);
}

/** Para la tarjeta de conectividad: el motor que no es el principal. */
export const motores = { mysql, postgres };
