/** Ayudas de validación de entradas. Lanzan ErrorApi 400 con un mensaje claro. */
import { ErrorApi } from './errores.js';

export function texto(valor, campo, { requerido = true, max = 255, min = 1 } = {}) {
  if (valor === undefined || valor === null || String(valor).trim() === '') {
    if (requerido) throw new ErrorApi(400, `El campo ${campo} es obligatorio`);
    return null;
  }
  const limpio = String(valor).trim();
  if (limpio.length < min) throw new ErrorApi(400, `El campo ${campo} debe tener al menos ${min} caracteres`);
  if (limpio.length > max) throw new ErrorApi(400, `El campo ${campo} admite máximo ${max} caracteres`);
  return limpio;
}

export function entero(valor, campo, { requerido = true, min = -2147483648, max = 2147483647 } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (requerido) throw new ErrorApi(400, `El campo ${campo} es obligatorio`);
    return null;
  }
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < min || numero > max) {
    throw new ErrorApi(400, `El campo ${campo} debe ser un entero entre ${min} y ${max}`);
  }
  return numero;
}

export function decimal(valor, campo, { requerido = true, min = 0, max = 1e8 } = {}) {
  if (valor === undefined || valor === null || valor === '') {
    if (requerido) throw new ErrorApi(400, `El campo ${campo} es obligatorio`);
    return null;
  }
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero < min || numero > max) {
    throw new ErrorApi(400, `El campo ${campo} debe ser un número entre ${min} y ${max}`);
  }
  return Math.round(numero * 100) / 100;
}

export function booleano(valor, campo, { requerido = true } = {}) {
  if (valor === undefined || valor === null) {
    if (requerido) throw new ErrorApi(400, `El campo ${campo} es obligatorio`);
    return null;
  }
  if (typeof valor !== 'boolean') throw new ErrorApi(400, `El campo ${campo} debe ser true o false`);
  return valor;
}

export function opcion(valor, campo, opciones) {
  if (!opciones.includes(valor)) throw new ErrorApi(400, `El campo ${campo} debe ser uno de: ${opciones.join(', ')}`);
  return valor;
}

/** Separa un nombre completo en nombres (primera palabra) y apellidos (resto). */
export function separarNombre(nombreCompleto) {
  const partes = nombreCompleto.trim().split(/\s+/);
  return { nombres: partes[0].slice(0, 60), apellidos: partes.slice(1).join(' ').slice(0, 80) };
}
