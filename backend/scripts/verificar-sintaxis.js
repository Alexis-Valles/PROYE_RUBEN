/**
 * "Compilación" del proyecto: revisa la sintaxis de todos los .js del backend
 * y del frontend con `node --check`. Termina con código 1 si alguno falla.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const carpetas = ['backend/src', 'backend/scripts', 'frontend/funciones'];
let errores = 0;
let revisados = 0;

function recorrer(carpeta) {
  for (const entrada of fs.readdirSync(carpeta, { withFileTypes: true })) {
    const ruta = path.join(carpeta, entrada.name);
    if (entrada.isDirectory()) recorrer(ruta);
    else if (entrada.name.endsWith('.js')) {
      revisados += 1;
      try {
        execFileSync(process.execPath, ['--check', ruta], { stdio: 'pipe' });
      } catch (error) {
        errores += 1;
        console.error(`✗ ${path.relative(raiz, ruta)}\n${error.stderr}`);
      }
    }
  }
}

carpetas.forEach(carpeta => recorrer(path.join(raiz, carpeta)));
console.log(`${revisados - errores}/${revisados} archivos sin errores de sintaxis`);
process.exit(errores ? 1 : 0);
