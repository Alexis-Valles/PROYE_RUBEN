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

/** Supabase (PostgreSQL): SGBD adicional de solo lectura. Sin credenciales por defecto. */
function configSupabase() {
  const usuarioBase = entorno.SUPABASE_USER?.trim() ?? '';
  const tenant = entorno.SUPABASE_TENANT?.trim() ?? '';
  return {
    configurado: Boolean(entorno.SUPABASE_HOST?.trim() && entorno.SUPABASE_PASS),
    host: entorno.SUPABASE_HOST?.trim() ?? '',
    puerto: Number(entorno.SUPABASE_PORT ?? 5432),
    nombre: entorno.SUPABASE_DB?.trim() || 'postgres',
    esquema: entorno.SUPABASE_SCHEMA?.trim() || 'cafeteria_tec2',
    // El pooler de Supabase identifica el proyecto con el sufijo .tenant
    usuario: tenant ? `${usuarioBase}.${tenant}` : usuarioBase,
    contrasena: entorno.SUPABASE_PASS ?? '',
    ssl: entorno.SUPABASE_SSL?.trim().toLowerCase() === 'false' ? false : { rejectUnauthorized: false },
  };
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
  supabase: configSupabase(),
  token: {
    secreto: entorno.TOKEN_SECRET ?? 'cambia-este-secreto',
    horas: 8,
  },
  dominioCorreo: 'itchihuahua2.edu.mx',
};

export const ROLES_APP = ['estudiante', 'cafeteria', 'repartidor', 'admin'];
