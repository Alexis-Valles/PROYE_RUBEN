/**
 * Genera el hash scrypt de una contraseña para insertarlo en usuario.contrasena_hash.
 * Uso: npm run hash -- "MiContraseña123"
 */
import { generarHash } from '../src/seguridad.js';

const contrasena = process.argv[2];
if (!contrasena) {
  console.error('Uso: npm run hash -- "contraseña"');
  process.exit(1);
}
console.log(generarHash(contrasena));
