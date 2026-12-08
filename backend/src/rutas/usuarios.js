/**
 * Administración de usuarios (solo admin): listar, crear con rol y
 * activar/desactivar. El alta es una transacción: usuario + tabla de subtipo.
 */
import { consultar, consultarUno, ejecutar, transaccion } from '../db.js';
import { ErrorApi } from '../errores.js';
import { ROLES_APP, config } from '../config.js';
import { esCorreoInstitucional, generarHash } from '../seguridad.js';
import { booleano, entero, opcion, separarNombre, texto } from '../validacion.js';

const SELECT_USUARIOS = `
  SELECT id_usuario, nombre, correo, telefono, activo, fecha_creacion, rol,
         numero_control, id_cafeteria, repartidor_disponible
    FROM v_usuarios`;

function usuarioDesdeFila(fila) {
  return { ...fila, activo: Boolean(fila.activo) };
}

export function registrar(enrutador) {
  enrutador.get('/api/usuarios', { roles: ['admin'] }, async ({ usuario, consulta }) => {
    const rol = consulta.get('rol');
    const filas = rol && rol !== 'todos'
      ? await consultar(usuario.rol, `${SELECT_USUARIOS} WHERE rol = $1 ORDER BY nombre`, [opcion(rol, 'rol', ROLES_APP)])
      : await consultar(usuario.rol, `${SELECT_USUARIOS} ORDER BY rol, nombre`);
    return filas.map(usuarioDesdeFila);
  });

  enrutador.post('/api/usuarios', { roles: ['admin'] }, async ({ usuario, cuerpo }) => {
    const nombre = texto(cuerpo.nombre, 'nombre', { max: 140 });
    const correo = texto(cuerpo.correo, 'correo', { max: 120 }).toLowerCase();
    const rol = opcion(cuerpo.rol, 'rol', ROLES_APP);
    const contrasena = texto(cuerpo.contrasena, 'contrasena', { min: 8, max: 200 });
    if (!esCorreoInstitucional(correo)) throw new ErrorApi(400, `Solo se aceptan correos @${config.dominioCorreo}`);
    const { nombres, apellidos } = separarNombre(nombre);

    const idUsuario = await transaccion(usuario.rol, 'READ COMMITTED', async conexion => {
      const { id_usuario: id } = await conexion.consultarUno(
        'INSERT INTO usuario (nombres, apellidos, correo, contrasena_hash) VALUES ($1, $2, $3, $4) RETURNING id_usuario',
        [nombres, apellidos, correo, generarHash(contrasena)]);
      if (rol === 'estudiante') {
        await conexion.ejecutar(
          'INSERT INTO estudiante (id_usuario, numero_control, carrera, semestre) VALUES ($1, $2, $3, $4)',
          [id, texto(cuerpo.numero_control, 'numero_control', { requerido: false, max: 15 }) ?? correo.split('@')[0].slice(0, 15).toUpperCase(),
            texto(cuerpo.carrera, 'carrera', { requerido: false, max: 100 }) ?? 'Sin especificar',
            entero(cuerpo.semestre, 'semestre', { requerido: false, min: 1, max: 14 }) ?? 1]);
      } else if (rol === 'cafeteria') {
        const idCafeteria = entero(cuerpo.id_cafeteria, 'id_cafeteria', { requerido: false, min: 1 })
          ?? (await conexion.consultarUno('SELECT MIN(id_cafeteria) AS id FROM cafeteria')).id;
        await conexion.ejecutar('INSERT INTO personal_cafeteria (id_usuario, id_cafeteria, puesto) VALUES ($1, $2, $3)',
          [id, idCafeteria, texto(cuerpo.puesto, 'puesto', { requerido: false, max: 50 }) ?? 'Personal']);
      } else if (rol === 'repartidor') {
        await conexion.ejecutar('INSERT INTO repartidor (id_usuario, tipo_vehiculo) VALUES ($1, $2)',
          [id, texto(cuerpo.tipo_vehiculo, 'tipo_vehiculo', { requerido: false, max: 30 }) ?? 'A pie']);
      } else {
        await conexion.ejecutar('INSERT INTO administrador (id_usuario, nivel_acceso) VALUES ($1, 1)', [id]);
      }
      return id;
    }).catch(error => {
      if (error.code === '23505') throw new ErrorApi(409, 'El correo o número de control ya está registrado', 'restricción UNIQUE');
      throw error;
    });

    return { estado: 201, datos: usuarioDesdeFila(await consultarUno(usuario.rol, `${SELECT_USUARIOS} WHERE id_usuario = $1`, [idUsuario])) };
  });

  enrutador.patch('/api/usuarios/:id/activo', { roles: ['admin'] }, async ({ usuario, cuerpo, parametros }) => {
    const id = entero(parametros.id, 'id', { min: 1 });
    const activo = booleano(cuerpo.activo, 'activo');
    if (id === usuario.id && !activo) throw new ErrorApi(400, 'No puedes desactivar tu propia cuenta');
    const resultado = await ejecutar(usuario.rol, 'UPDATE usuario SET activo = $1 WHERE id_usuario = $2', [activo, id]);
    if (!resultado.rowCount) throw new ErrorApi(404, 'Usuario no encontrado');
    return usuarioDesdeFila(await consultarUno(usuario.rol, `${SELECT_USUARIOS} WHERE id_usuario = $1`, [id]));
  });
}
