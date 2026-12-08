/**
 * Indicadores del panel y reportes, incluida la exportación CSV local.
 * Depende de: utilidades.js, estado-aplicacion.js, logica/pedidos.js
 */

const NOMBRE_ARCHIVO_REPORTE = 'bison-reporte-pedidos.csv';

function representarIndicadores() {
  const indicadoresPedidos = calcularIndicadoresDePedidos(estadoAplicacion.pedidos);
  document.querySelectorAll('[data-indicador]').forEach((elementoIndicador) => {
    const nombreIndicador = elementoIndicador.dataset.indicador;
    const valor = indicadoresPedidos[nombreIndicador];
    elementoIndicador.textContent = nombreIndicador === 'ventas' ? formatearMoneda(valor) : valor;
  });
  representarReportePorEstado();
}

/** Barra por cada estado con la proporción de pedidos que se encuentran en él. */
function representarReportePorEstado() {
  const totalPedidos = estadoAplicacion.pedidos.length;
  const lineas = Object.entries(ESTADOS_PEDIDO).map(([codigoEstado, etiquetaEstado]) => {
    const cantidadPedidos = estadoAplicacion.pedidos.filter((pedido) => pedido.estado === codigoEstado).length;
    const lineaReporte = clonarPlantilla('plantilla-estado-reporte');
    const medidor = lineaReporte.querySelector('meter');
    asignarTexto(lineaReporte, 'span', etiquetaEstado);
    asignarTexto(lineaReporte, 'strong', cantidadPedidos);
    medidor.max = Math.max(1, totalPedidos);
    medidor.value = cantidadPedidos;
    medidor.setAttribute('aria-label', `${etiquetaEstado}: ${cantidadPedidos} de ${totalPedidos} pedidos`);
    return lineaReporte;
  });
  obtenerElemento('reporte-estados').replaceChildren(...lineas);
}

/* ---------- CSV ---------- */

/**
 * Escapa una celda para CSV. Antepone un apóstrofo a los valores que empiezan
 * por = + - @ para evitar la inyección de fórmulas al abrirlo en una hoja de cálculo.
 */
function convertirCeldaCsv(contenidoCelda) {
  const textoCelda = String(contenidoCelda ?? '');
  const textoSeguro = /^[=+\-@\t\r]/.test(textoCelda) ? `'${textoCelda}` : textoCelda;
  return `"${textoSeguro.replace(/"/g, '""')}"`;
}

function generarContenidoCsv() {
  const encabezados = ['Pedido', 'Estudiante', 'Modalidad', 'Total MXN', 'Estado', 'Fecha'];
  const filas = estadoAplicacion.pedidos.map((pedido) => [
    pedido.identificador,
    pedido.nombreEstudiante,
    pedido.modalidad,
    pedido.total,
    describirEstadoDelPedido(pedido),
    pedido.fecha || 'No disponible',
  ]);
  const lineas = [encabezados, ...filas].map((fila) => fila.map(convertirCeldaCsv).join(','));
  // El BOM (﻿) hace que Excel reconozca la codificación UTF-8.
  return '﻿' + lineas.join('\r\n');
}

/** Descarga el CSV generado en el navegador; no se envía información a ningún servidor. */
function descargarReporteDePedidos() {
  const archivoReporte = new Blob([generarContenidoCsv()], { type: 'text/csv;charset=utf-8' });
  const direccionArchivo = URL.createObjectURL(archivoReporte);
  const enlaceDescarga = document.createElement('a');
  enlaceDescarga.href = direccionArchivo;
  enlaceDescarga.download = NOMBRE_ARCHIVO_REPORTE;
  enlaceDescarga.click();
  window.setTimeout(() => URL.revokeObjectURL(direccionArchivo), 1000);
  mostrarNotificacion('Reporte CSV generado');
}

function registrarEventosDeReportes() {
  obtenerElemento('descargar-reporte').addEventListener('click', descargarReporteDePedidos);
}
