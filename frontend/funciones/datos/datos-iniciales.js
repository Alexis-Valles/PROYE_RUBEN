/**
 * Valores iniciales de la aplicación.
 * Los productos, categorías, usuarios y pedidos ya no se definen aquí: vienen de la API
 * (base de datos cafeteria_tec2). Solo quedan las preferencias locales de la interfaz y
 * las cuentas de demostración del acceso rápido.
 * Depende de: configuracion.js
 */

/**
 * Preferencias que sí se guardan en el navegador (ver almacenamiento-local.js).
 * Es la lista completa de claves de `estadoAplicacion` que se persisten.
 */
const PREFERENCIAS_INICIALES = {
  carrito: {},
  favoritos: [],
  mensajes: [],
  modalidadEntrega: MODALIDADES_ENTREGA.entrega,
  idUbicacion: null,
  entregasRechazadas: [],
};

/**
 * Acceso rápido para la demostración: el selector de perfil inicia sesión con estas
 * cuentas del seed de la base de datos. Son cuentas de prueba; borra este objeto
 * para desactivar el acceso rápido.
 */
const ACCESOS_DEMO = {
  [PERFILES.estudiante]: { correo: 'alex@itchihuahua2.edu.mx', contrasena: 'Bison2026!' },
  [PERFILES.cafeteria]: { correo: 'elena@itchihuahua2.edu.mx', contrasena: 'Bison2026!' },
  [PERFILES.repartidor]: { correo: 'diego@itchihuahua2.edu.mx', contrasena: 'Bison2026!' },
  [PERFILES.administrador]: { correo: 'mariana@itchihuahua2.edu.mx', contrasena: 'Bison2026!' },
};
