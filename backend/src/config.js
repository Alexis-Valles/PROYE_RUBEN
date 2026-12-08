/**
 * Configuración de la API. Lee variables de entorno (archivo .env opcional).
 * Las contraseñas de las cuentas de BD no tienen valor por defecto: las genera
 * `npm run bd:instalar` y las guarda en backend/.env.
 */
const entorno = process.env;

/** Cuenta de PostgreSQL (miembro del rol de BD rol_<nombre>) para cada perfil de la app. */
function cuenta(nombre) {
  const clave = nombre.toUpperCase();
  return {
    usuario: entorno[`DB_USER_${clave}`]?.trim() || `bison_${nombre}`,
    contrasena: entorno[`DB_PASS_${clave}`] ?? '',
    rolBd: `rol_${nombre}`,
  };
}

/** Supabase (PostgreSQL 17) a través del pooler (Supavisor). */
function configSupabase() {
  return {
    host: entorno.SUPABASE_HOST?.trim() ?? '',
    puerto: Number(entorno.SUPABASE_PORT ?? 5432),
    nombre: entorno.SUPABASE_DB?.trim() || 'postgres',
    esquema: entorno.SUPABASE_SCHEMA?.trim() || 'cafeteria_tec2',
    // El pooler identifica el proyecto con el sufijo .tenant en el usuario
    tenant: entorno.SUPABASE_TENANT?.trim() ?? '',
    ssl: entorno.SUPABASE_SSL?.trim().toLowerCase() === 'false' ? false : { rejectUnauthorized: false },
  };
}

export const config = {
  puerto: Number(entorno.PORT ?? 3000),
  supabase: configSupabase(),
  cuentas: {
    publico: cuenta('publico'),
    estudiante: cuenta('estudiante'),
    cafeteria: cuenta('cafeteria'),
    repartidor: cuenta('repartidor'),
    admin: cuenta('admin'),
  },
  token: {
    secreto: entorno.TOKEN_SECRET ?? 'cambia-este-secreto',
    horas: 8,
  },
  dominioCorreo: 'itchihuahua2.edu.mx',
};

export const ROLES_APP = ['estudiante', 'cafeteria', 'repartidor', 'admin'];
