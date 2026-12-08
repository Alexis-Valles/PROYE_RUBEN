/**
 * Autenticación: registro de estudiantes, inicio de sesión y perfil.
 * El login usa la cuenta 'publico', que solo puede leer la vista v_credenciales.
 */
import { consultarUno, consultar, transaccion } from '../db.js';
import { ErrorApi } from '../errores.js';
import { crearToken, esCorreoInstitucional, generarHash, verificarContrasena } from '../seguridad.js';
import { texto, separarNombre } from '../validacion.js';
import { config } from '../config.js';

function usuarioPublico(fila) {
  return { id: fila.id_usuario, nombre: fila.nombre, correo: fila.correo, rol: fila.rol };
}

export function registrar(enrutador) {
  enrutador.post('/api/auth/login', {}, async ({ cuerpo }) => {
    const correo = texto(cuerpo.correo, 'correo', { max: 120 }).toLowerCase();
    const contrasena = texto(cuerpo.contrasena, 'contrasena', { max: 200 });
    if (!esCorreoInstitucional(correo)) {
      throw new ErrorApi(400, `Usa tu correo institucional @${config.dominioCorreo}`);
    }
    const fila = await consultarUno('publico',
      'SELECT id_usuario, correo, contrasena_hash, activo, nombre, rol FROM v_credenciales WHERE correo = $1',
      [correo]);
    if (!fila || !verificarContrasena(contrasena, fila.contrasena_hash)) {
      throw new ErrorApi(401, 'Correo o contraseña incorrectos');
    }
    if (!fila.activo) throw new ErrorApi(403, 'Cuenta desactivada. Contacta al administrador.');
    if (!fila.rol) throw new ErrorApi(403, 'La cuenta no tiene un rol asignado');
    const usuario = usuarioPublico(fila);
    return { token: crearToken(usuario), usuario };
  });

  // Registro de estudiante: transacción del cliente (usuario + estudiante juntos o nada)
  enrutador.post('/api/auth/registro', {}, async ({ cuerpo }) => {
    const nombre = texto(cuerpo.nombre, 'nombre', { max: 140 });
    const correo = texto(cuerpo.correo, 'correo', { max: 120 }).toLowerCase();
    const contrasena = texto(cuerpo.contrasena, 'contrasena', { min: 8, max: 200 });
    if (!esCorreoInstitucional(correo)) {
      throw new ErrorApi(400, `Solo se aceptan correos @${config.dominioCorreo}`);
    }
    const numeroControl = texto(cuerpo.numero_control, 'numero_control', { requerido: false, max: 15 })
      ?? correo.split('@')[0].slice(0, 15).toUpperCase();
    const carrera = texto(cuerpo.carrera, 'carrera', { requerido: false, max: 100 }) ?? 'Sin especificar';
    const { nombres, apellidos } = separarNombre(nombre);
    const hash = generarHash(contrasena);

    const idUsuario = await transaccion('publico', 'READ COMMITTED', async conexion => {
      const { id_usuario: id } = await conexion.consultarUno(
        'INSERT INTO usuario (nombres, apellidos, correo, contrasena_hash) VALUES ($1, $2, $3, $4) RETURNING id_usuario',
        [nombres, apellidos, correo, hash]);
      await conexion.ejecutar(
        'INSERT INTO estudiante (id_usuario, numero_control, carrera, semestre) VALUES ($1, $2, $3, 1)',
        [id, numeroControl, carrera]);
      return id;
    }).catch(error => {
      if (error.code === '23505') throw new ErrorApi(409, 'El correo o número de control ya está registrado', 'restricción UNIQUE');
      throw error;
    });

    const usuario = { id: idUsuario, nombre: [nombres, apellidos].filter(Boolean).join(' '), correo, rol: 'estudiante' };
    return { estado: 201, datos: { token: crearToken(usuario), usuario } };
  });

  enrutador.get('/api/auth/yo', { roles: [] }, async ({ usuario }) => ({ usuario }));

  // Editar nombre propio: cada rol de BD tiene UPDATE solo sobre (nombres, apellidos, telefono)
  enrutador.patch('/api/auth/yo', { roles: [] }, async ({ usuario, cuerpo }) => {
    const { nombres, apellidos } = separarNombre(texto(cuerpo.nombre, 'nombre', { max: 140 }));
    await consultar(usuario.rol, 'UPDATE usuario SET nombres = $1, apellidos = $2 WHERE id_usuario = $3',
      [nombres, apellidos, usuario.id]);
    return { usuario: { ...usuario, nombre: [nombres, apellidos].filter(Boolean).join(' ') } };
  });
}
