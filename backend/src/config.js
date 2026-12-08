/**
 * Configuración de la API. Lee variables de entorno (archivo .env opcional)
 * y usa por defecto las cuentas creadas en database/cafeteria_tec2.sql.
 */
const entorno = process.env;

/** Cuenta de MySQL + rol de BD que se activa con SET ROLE para cada rol de la app. */
function cuenta(nombre, contrasenaPorDefecto) {
  const clave = nombre.toUpperCase();
  return {
    usuario: entorno[`DB_USER_${clave}`] ?? `bison_${nombre}`,
    contrasena: entorno[`DB_PASS_${clave}`] ?? contrasenaPorDefecto,
    rolBd: `rol_${nombre}`,
  };
}

const hostBd = entorno.DB_HOST ?? 'localhost';

/**
 * Permite que el driver pida la llave pública RSA al servidor (necesario con
 * caching_sha2_password sin TLS). Por defecto solo se activa en conexión local.
 */
function permitirLlavePublica() {
  const valor = entorno.BD_PERMITIR_LLAVE_PUBLICA?.trim().toLowerCase();
  if (valor === 'true') return true;
  if (valor === 'false') return false;
  return ['localhost', '127.0.0.1', '::1'].includes(hostBd);
}

export const config = {
  puerto: Number(entorno.PORT ?? 3000),
  bd: {
    host: hostBd,
    puerto: Number(entorno.DB_PORT ?? 3306),
    nombre: entorno.DB_NAME ?? 'cafeteria_tec2',
    permitirLlavePublica: permitirLlavePublica(),
  },
  cuentas: {
    publico: cuenta('publico', 'Bison_Publico_2026!'),
    estudiante: cuenta('estudiante', 'Bison_Estudiante_2026!'),
    cafeteria: cuenta('cafeteria', 'Bison_Cafeteria_2026!'),
    repartidor: cuenta('repartidor', 'Bison_Repartidor_2026!'),
    admin: cuenta('admin', 'Bison_Admin_2026!'),
  },
  token: {
    secreto: entorno.TOKEN_SECRET ?? 'cambia-este-secreto',
    horas: 8,
  },
  dominioCorreo: 'itchihuahua2.edu.mx',
};

export const ROLES_APP = ['estudiante', 'cafeteria', 'repartidor', 'admin'];
