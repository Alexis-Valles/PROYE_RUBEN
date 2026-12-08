/**
 * Hash de contraseñas (scrypt con sal aleatoria) y tokens de sesión firmados
 * con HMAC-SHA256. Solo usa el módulo crypto de Node.
 */
import crypto from 'node:crypto';
import { config } from './config.js';

const PARAMETROS_SCRYPT = { N: 16384, r: 8, p: 1 };
const LONGITUD_HASH = 64;

/** Devuelve 'scrypt$N$sal$hash' (base64). Nunca se guarda la contraseña en claro. */
export function generarHash(contrasena) {
  const sal = crypto.randomBytes(16);
  const hash = crypto.scryptSync(contrasena, sal, LONGITUD_HASH, PARAMETROS_SCRYPT);
  return `scrypt$${PARAMETROS_SCRYPT.N}$${sal.toString('base64')}$${hash.toString('base64')}`;
}

/** Compara en tiempo constante la contraseña recibida con el hash guardado. */
export function verificarContrasena(contrasena, hashGuardado) {
  const partes = String(hashGuardado ?? '').split('$');
  if (partes.length !== 4 || partes[0] !== 'scrypt') return false;
  const [, n, salBase64, hashBase64] = partes;
  const esperado = Buffer.from(hashBase64, 'base64');
  const calculado = crypto.scryptSync(contrasena, Buffer.from(salBase64, 'base64'), esperado.length, {
    ...PARAMETROS_SCRYPT,
    N: Number(n),
  });
  return calculado.length === esperado.length && crypto.timingSafeEqual(calculado, esperado);
}

function firmar(texto) {
  return crypto.createHmac('sha256', config.token.secreto).update(texto).digest('base64url');
}

/** Token 'cuerpo.firma' con id, rol y vencimiento. */
export function crearToken(usuario) {
  const cuerpo = Buffer.from(JSON.stringify({
    id: usuario.id,
    rol: usuario.rol,
    exp: Date.now() + config.token.horas * 3600 * 1000,
  })).toString('base64url');
  return `${cuerpo}.${firmar(cuerpo)}`;
}

/** Devuelve { id, rol } si el token es auténtico y vigente; si no, null. */
export function leerToken(token) {
  const [cuerpo, firma] = String(token ?? '').split('.');
  if (!cuerpo || !firma) return null;
  const firmaEsperada = Buffer.from(firmar(cuerpo));
  const firmaRecibida = Buffer.from(firma);
  if (firmaEsperada.length !== firmaRecibida.length || !crypto.timingSafeEqual(firmaEsperada, firmaRecibida)) return null;
  try {
    const datos = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8'));
    return datos.exp > Date.now() ? { id: datos.id, rol: datos.rol } : null;
  } catch {
    return null;
  }
}

/** Valida que el correo pertenezca al dominio institucional. */
export function esCorreoInstitucional(correo) {
  const partes = String(correo ?? '').trim().toLowerCase().split('@');
  return partes.length === 2 && /^[a-z0-9._-]+$/.test(partes[0]) && partes[1] === config.dominioCorreo;
}
