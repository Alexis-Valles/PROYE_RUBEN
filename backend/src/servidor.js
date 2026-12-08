/**
 * Servidor HTTP de Bison Delivery (solo módulos de Node + mysql2).
 *   /api/...  → API REST JSON
 *   /...      → archivos estáticos de ../frontend
 */
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { cerrarConexiones, consultarUno, NOMBRE_MOTOR } from './db.js';
import { cerrarSupabase } from './supabase.js';
import { Enrutador } from './enrutador.js';
import { ErrorApi, traducirError } from './errores.js';
import { leerToken } from './seguridad.js';
import { Archivo, registrar as rutasReportes } from './rutas/reportes.js';
import { registrar as rutasAuth } from './rutas/auth.js';
import { registrar as rutasCatalogo } from './rutas/catalogo.js';
import { registrar as rutasPedidos } from './rutas/pedidos.js';
import { registrar as rutasUsuarios } from './rutas/usuarios.js';
import { registrar as rutasDiagnostico } from './rutas/diagnostico.js';
import { registrar as rutasConectividad } from './rutas/conectividad.js';

const CARPETA_FRONTEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend');
const LIMITE_CUERPO = 1024 * 1024;
const TIPOS_MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.ttf': 'font/ttf', '.ico': 'image/x-icon',
};

const enrutador = new Enrutador();
[rutasAuth, rutasCatalogo, rutasPedidos, rutasUsuarios, rutasReportes, rutasDiagnostico, rutasConectividad].forEach(registrar => registrar(enrutador));
enrutador.get('/api', {}, async () => ({ nombre: 'Bison Delivery API', rutas: enrutador.listar() }));

function enviar(respuesta, estado, cuerpo, encabezados = {}) {
  respuesta.writeHead(estado, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'X-Content-Type-Options': 'nosniff',
    ...encabezados,
  });
  respuesta.end(typeof cuerpo === 'string' || Buffer.isBuffer(cuerpo) ? cuerpo : JSON.stringify(cuerpo));
}

async function leerCuerpo(solicitud) {
  if (!['POST', 'PUT', 'PATCH'].includes(solicitud.method)) return {};
  const partes = [];
  let tamano = 0;
  for await (const parte of solicitud) {
    tamano += parte.length;
    if (tamano > LIMITE_CUERPO) throw new ErrorApi(413, 'Cuerpo de la solicitud demasiado grande');
    partes.push(parte);
  }
  if (!tamano) return {};
  try {
    const cuerpo = JSON.parse(Buffer.concat(partes).toString('utf8'));
    if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) throw new Error();
    return cuerpo;
  } catch {
    throw new ErrorApi(400, 'El cuerpo debe ser un objeto JSON válido');
  }
}

/** Valida el token y que la cuenta siga activa en la BD (desactivar corta la sesión al instante). */
async function autenticar(solicitud, rutaPublica = false) {
  const encabezado = solicitud.headers.authorization ?? '';
  if (!encabezado.startsWith('Bearer ')) return null;
  const datos = leerToken(encabezado.slice(7));
  // En rutas públicas un token inválido se trata como solicitud anónima.
  if (!datos) {
    if (rutaPublica) return null;
    throw new ErrorApi(401, 'Sesión inválida o vencida. Inicia sesión de nuevo.');
  }
  const fila = await consultarUno('publico',
    'SELECT id_usuario, nombre, correo, rol, activo FROM v_credenciales WHERE id_usuario = ?', [datos.id]);
  if (!fila || !fila.activo) {
    if (rutaPublica) return null;
    throw new ErrorApi(401, 'Cuenta desactivada o inexistente');
  }
  return { id: fila.id_usuario, nombre: fila.nombre, correo: fila.correo, rol: fila.rol };
}

async function atenderApi(solicitud, respuesta, url) {
  const encontrada = enrutador.buscar(solicitud.method, url.pathname);
  if (!encontrada) throw new ErrorApi(404, `Ruta no encontrada: ${solicitud.method} ${url.pathname}`);
  if (encontrada.metodoNoPermitido) throw new ErrorApi(405, 'Método no permitido para esta ruta');
  const { ruta, parametros } = encontrada;

  const usuario = await autenticar(solicitud, ruta.roles === undefined);
  if (ruta.roles !== undefined) {
    if (!usuario) throw new ErrorApi(401, 'Inicia sesión para usar esta función');
    if (!usuario.rol) {
      throw new ErrorApi(403, 'Tu cuenta no tiene un rol asignado (estudiante, repartidor, etc.). Contacta al administrador.');
    }
    if (ruta.roles.length && !ruta.roles.includes(usuario.rol)) {
      throw new ErrorApi(403, `Tu rol (${usuario.rol}) no tiene acceso a esta función`);
    }
  }

  const cuerpo = await leerCuerpo(solicitud);
  const resultado = await ruta.manejador({ solicitud, parametros, consulta: url.searchParams, cuerpo, usuario });

  if (resultado instanceof Archivo) {
    return enviar(respuesta, 200, resultado.contenido, {
      'Content-Type': resultado.tipo,
      'Content-Disposition': `attachment; filename="${resultado.nombre}"`,
    });
  }
  if (resultado && typeof resultado === 'object' && 'estado' in resultado && 'datos' in resultado) {
    return enviar(respuesta, resultado.estado, resultado.datos);
  }
  return enviar(respuesta, 200, resultado ?? {});
}

async function servirEstatico(respuesta, url) {
  const rutaRelativa = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const rutaArchivo = path.resolve(CARPETA_FRONTEND, `.${rutaRelativa}`);
  if (!rutaArchivo.startsWith(CARPETA_FRONTEND + path.sep)) return enviar(respuesta, 403, { error: 'Ruta no permitida' });
  try {
    const contenido = await fs.readFile(rutaArchivo);
    respuesta.writeHead(200, {
      'Content-Type': TIPOS_MIME[path.extname(rutaArchivo).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    respuesta.end(contenido);
  } catch {
    enviar(respuesta, 404, { error: 'Archivo no encontrado' });
  }
}

const servidor = http.createServer(async (solicitud, respuesta) => {
  const inicio = Date.now();
  const url = new URL(solicitud.url, `http://${solicitud.headers.host ?? 'localhost'}`);
  try {
    if (solicitud.method === 'OPTIONS') return enviar(respuesta, 204, '');
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) await atenderApi(solicitud, respuesta, url);
    else await servirEstatico(respuesta, url);
  } catch (error) {
    const errorApi = traducirError(error);
    if (!respuesta.headersSent) enviar(respuesta, errorApi.estado, { error: errorApi.message, origen: errorApi.origen });
  } finally {
    if (url.pathname.startsWith('/api')) {
      console.log(`${solicitud.method} ${url.pathname} → ${respuesta.statusCode} (${Date.now() - inicio} ms)`);
    }
  }
});

servidor.listen(config.puerto, () => {
  console.log(`Bison Delivery listo en http://localhost:${config.puerto}`);
  const destino = config.motor === 'supabase'
    ? `esquema ${config.supabase.esquema}@${config.supabase.host || '(falta SUPABASE_HOST)'}`
    : `${config.bd.nombre}@${config.bd.host}:${config.bd.puerto}`;
  console.log(`API: http://localhost:${config.puerto}/api · BD ${NOMBRE_MOTOR}: ${destino}`);
});

for (const senal of ['SIGINT', 'SIGTERM']) {
  process.on(senal, async () => {
    servidor.close();
    await cerrarConexiones();
    await cerrarSupabase();
    process.exit(0);
  });
}
