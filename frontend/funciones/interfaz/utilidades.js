/**
 * Utilidades de interfaz compartidas: acceso al DOM, formatos, notificaciones y diálogos.
 * Depende de: configuracion.js, almacenamiento-local.js, estado-aplicacion.js
 */

const FORMATO_MONEDA = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const FORMATO_FECHA = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short' });

let temporizadorNotificacion = null;
let elementoEnfocadoAntesDelDialogo = null;
let accionPendienteDeConfirmacion = null;

/* ---------- DOM ---------- */

/** Atajo de document.getElementById. */
function obtenerElemento(identificadorElemento) {
  return document.getElementById(identificadorElemento);
}

/** Clona el primer elemento de un <template> del HTML. */
function clonarPlantilla(identificadorPlantilla) {
  return obtenerElemento(identificadorPlantilla).content.firstElementChild.cloneNode(true);
}

/** Asigna texto a un elemento descendiente localizado por selector. */
function asignarTexto(elementoPadre, selector, texto) {
  elementoPadre.querySelector(selector).textContent = texto;
}

/** Muestra el elemento <time> con la fecha ISO indicada. */
function asignarFecha(elementoTiempo, fechaIso) {
  elementoTiempo.dateTime = fechaIso;
  elementoTiempo.textContent = FORMATO_FECHA.format(new Date(fechaIso));
}

/** Formatea un importe como moneda local. */
function formatearMoneda(importe) {
  return FORMATO_MONEDA.format(importe);
}

/** Formatea un importe con el sufijo «MXN» visible. */
function formatearMonedaConDivisa(importe) {
  return `${formatearMoneda(importe)} MXN`;
}

/**
 * Carga la imagen de un producto y, si falla, muestra el isotipo alternativo del contenedor.
 */
function asignarImagenLocal(elementoImagen, producto) {
  const contenedor = elementoImagen.parentElement;
  contenedor.classList.remove('imagen-fallida');
  elementoImagen.alt = producto.nombre;
  elementoImagen.addEventListener('error', () => contenedor.classList.add('imagen-fallida'), { once: true });
  elementoImagen.src = producto.imagen || IMAGEN_PRODUCTO_SIN_IMAGEN;
}

/* ---------- Persistencia ---------- */

/** Guarda el estado y avisa si el navegador no permite persistirlo. */
function guardarEstadoDeAplicacion() {
  if (!guardarDatosEnAlmacenamientoLocal(estadoAplicacion)) {
    mostrarNotificacion('Almacenamiento local no disponible. Los cambios se conservarán solo en esta sesión.');
  }
}

/* ---------- Notificaciones ---------- */

/** Muestra un mensaje temporal en la parte superior de la pantalla. */
function mostrarNotificacion(mensaje) {
  const elementoNotificacion = obtenerElemento('notificacion');
  clearTimeout(temporizadorNotificacion);
  elementoNotificacion.textContent = mensaje;
  elementoNotificacion.hidden = false;
  temporizadorNotificacion = window.setTimeout(() => {
    elementoNotificacion.hidden = true;
  }, DURACION_NOTIFICACION_MS);
}

/* ---------- Diálogos ---------- */

/**
 * Abre un <dialog> nativo en modo modal (el navegador gestiona foco y tecla Escape).
 * Cierra antes cualquier otro diálogo abierto.
 */
function abrirDialogo(identificadorDialogo) {
  cerrarDialogoActual();
  elementoEnfocadoAntesDelDialogo = document.activeElement;
  obtenerElemento(identificadorDialogo).showModal();
}

function cerrarDialogoActual() {
  document.querySelector('dialog[open]')?.close();
}

/**
 * Muestra un aviso. Si se pasa `accionConfirmada`, aparece el botón «Confirmar»
 * y la acción se ejecuta al pulsarlo.
 */
function mostrarAviso(titulo, contenido, accionConfirmada = null) {
  obtenerElemento('titulo-aviso').textContent = titulo;
  obtenerElemento('contenido-aviso').textContent = contenido;
  obtenerElemento('confirmar-accion').hidden = !accionConfirmada;
  accionPendienteDeConfirmacion = accionConfirmada;
  abrirDialogo('dialogo-aviso');
}

function registrarEventosDeDialogos() {
  document.querySelectorAll('dialog').forEach((dialogo) => {
    dialogo.addEventListener('close', () => {
      if (dialogo.id === 'dialogo-carrito') devolverCarritoASuUbicacion();
      const hayOtroDialogoAbierto = document.querySelector('dialog[open]');
      if (!hayOtroDialogoAbierto && elementoEnfocadoAntesDelDialogo?.isConnected) {
        elementoEnfocadoAntesDelDialogo.focus();
      }
    });
  });

  obtenerElemento('confirmar-accion').addEventListener('click', () => {
    const accionConfirmada = accionPendienteDeConfirmacion;
    accionPendienteDeConfirmacion = null;
    cerrarDialogoActual();
    accionConfirmada?.();
  });
}
