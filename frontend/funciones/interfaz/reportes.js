/**
 * Indicadores del panel, reportes de la base de datos, tabla de privilegios y exportación CSV.
 * Todo se calcula en MySQL (vistas v_reporte_*); aquí solo se dibuja lo que devuelve la API.
 * Depende de: utilidades.js, estado-aplicacion.js
 */

const NOMBRE_ARCHIVO_REPORTE = 'bison-reporte-pedidos.csv';
const INDICADORES_VACIOS = { pedidos: 0, activos: 0, entregados: 0, ventas: 0 };

function representarIndicadores() {
  const reporte = estadoAplicacion.reporte;
  const indicadores = reporte?.indicadores || INDICADORES_VACIOS;
  document.querySelectorAll('[data-indicador]').forEach((elementoIndicador) => {
    const nombreIndicador = elementoIndicador.dataset.indicador;
    const valor = indicadores[nombreIndicador];
    elementoIndicador.textContent = nombreIndicador === 'ventas' ? formatearMoneda(valor) : valor;
  });
  representarReportePorEstado(reporte?.estados || [], indicadores.pedidos);
  if (estadoInterfaz.vistaActual === 'reportes') representarDetalleDeReportes();
}

/** Barra por cada estado con la proporción de pedidos que se encuentran en él. */
function representarReportePorEstado(filasEstado, totalPedidos) {
  const lineas = filasEstado.map((filaEstado) => {
    const lineaReporte = clonarPlantilla('plantilla-estado-reporte');
    const medidor = lineaReporte.querySelector('meter');
    asignarTexto(lineaReporte, 'span', filaEstado.descripcion);
    asignarTexto(lineaReporte, 'strong', filaEstado.pedidos);
    medidor.max = Math.max(1, totalPedidos);
    medidor.value = filaEstado.pedidos;
    medidor.setAttribute(
      'aria-label',
      `${filaEstado.descripcion}: ${filaEstado.pedidos} de ${totalPedidos} pedidos`,
    );
    return lineaReporte;
  });
  obtenerElemento('reporte-estados').replaceChildren(...lineas);
}

/* ---------- Tablas de reporte ---------- */

/**
 * Construye una tarjeta con tabla a partir de filas de una vista de reporte.
 * @param {string} tituloTabla
 * @param {Array<[string, string, Function?]>} columnas [clave de la fila, encabezado, formato opcional]
 * @param {object[]} filas
 * @param {string} textoVacio Mensaje cuando no hay filas.
 */
function crearTablaDeReporte(tituloTabla, columnas, filas, textoVacio = 'Sin datos') {
  const tarjeta = document.createElement('section');
  tarjeta.className = 'tarjeta';
  const titulo = document.createElement('h2');
  titulo.textContent = tituloTabla;
  tarjeta.append(titulo);

  if (!filas.length) {
    const nota = document.createElement('p');
    nota.className = 'nota';
    nota.textContent = textoVacio;
    tarjeta.append(nota);
    return tarjeta;
  }

  const contenedor = document.createElement('div');
  contenedor.className = 'tabla-contenedor';
  const tabla = document.createElement('table');
  const encabezado = tabla.createTHead().insertRow();
  columnas.forEach(([, textoColumna]) => {
    const celda = document.createElement('th');
    celda.textContent = textoColumna;
    encabezado.append(celda);
  });
  const cuerpo = tabla.createTBody();
  filas.forEach((fila) => {
    const filaTabla = cuerpo.insertRow();
    columnas.forEach(([clave, , formato]) => {
      filaTabla.insertCell().textContent = formato ? formato(fila[clave], fila) : (fila[clave] ?? '—');
    });
  });
  contenedor.append(tabla);
  tarjeta.append(contenedor);
  return tarjeta;
}

/** Formatea una fecha 'AAAA-MM-DD' (sin hora) de las vistas de reporte. */
function formatearFechaDeReporte(fecha) {
  if (!fecha) return '—';
  return new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium' }).format(new Date(`${fecha}T12:00:00`));
}

/** Tablas de la vista «Reportes»: una por cada vista o consulta de la base de datos. */
function representarDetalleDeReportes() {
  const contenedor = obtenerElemento('reportes-detalle');
  contenedor.replaceChildren();
  const reporte = estadoAplicacion.reporte;
  if (!reporte) return;

  const moneda = (valor) => formatearMoneda(valor || 0);
  contenedor.append(
    crearTablaDeReporte(
      'Ventas por producto (v_reporte_ventas_producto)',
      [['producto', 'Producto'], ['categoria', 'Categoría'], ['unidades', 'Unidades'], ['ingresos', 'Ingresos', moneda]],
      reporte.ventasProducto,
    ),
    crearTablaDeReporte(
      'Ventas por día (v_reporte_ventas_diarias)',
      [
        ['fecha', 'Fecha', formatearFechaDeReporte],
        ['pedidos', 'Pedidos'],
        ['ventas', 'Ventas', moneda],
        ['ticket_promedio', 'Ticket promedio', moneda],
      ],
      reporte.ventasDiarias,
    ),
    crearTablaDeReporte(
      'Repartidores (v_reporte_repartidores)',
      [
        ['repartidor', 'Repartidor'],
        ['tipo_vehiculo', 'Vehículo'],
        ['entregas_completadas', 'Entregas'],
        ['calificacion_promedio', 'Calificación', (valor) => (valor ? `${valor} / 5` : '—')],
      ],
      reporte.repartidores,
    ),
    crearTablaDeReporte(
      'Inventario bajo (v_inventario_bajo)',
      [['nombre', 'Producto'], ['existencias', 'Existencias'], ['existencias_minimas', 'Mínimo']],
      reporte.inventarioBajo,
      'Ningún producto bajo el mínimo',
    ),
    crearTablaDeReporte(
      'Productos sin ventas (subconsulta NOT EXISTS)',
      [['nombre', 'Producto'], ['categoria', 'Categoría'], ['precio', 'Precio', moneda]],
      reporte.productosSinVentas,
      'Todos los productos tienen ventas',
    ),
    crearTablaDeReporte(
      'Estudiantes sobre el gasto promedio (subconsulta en HAVING)',
      [['estudiante', 'Estudiante'], ['numero_control', 'No. control'], ['pedidos', 'Pedidos'], ['gastado', 'Gastado', moneda]],
      reporte.estudiantesSobrePromedio,
    ),
  );

  if (estadoAplicacion.privilegios) contenedor.append(crearTablaDePrivilegios(estadoAplicacion.privilegios));
  if (estadoAplicacion.conectividad) contenedor.append(crearTarjetaDeConectividad(estadoAplicacion.conectividad));
}

/** Misma consulta contra MySQL y Supabase (PostgreSQL): versión, usuario, tiempo y catálogo. */
function crearTarjetaDeConectividad(conectividad) {
  const tarjeta = document.createElement('section');
  tarjeta.className = 'tarjeta';
  const titulo = document.createElement('h2');
  titulo.textContent = 'Conectividad: MySQL y Supabase';
  tarjeta.append(titulo);

  const motores = [conectividad.mysql, conectividad.supabase];
  const columnas = [
    ['Motor', (m) => m.motor],
    ['Versión', (m) => (m.version ? String(m.version).split(' ').slice(0, 2).join(' ') : '—')],
    ['Usuario', (m) => m.usuario ?? '—'],
    ['Tiempo', (m) => (m.ms === undefined ? '—' : `${m.ms} ms`)],
    ['Productos', (m) => (m.filas ? m.filas.length : '—')],
  ];
  const contenedor = document.createElement('div');
  contenedor.className = 'tabla-contenedor';
  const tabla = document.createElement('table');
  const encabezado = tabla.createTHead().insertRow();
  columnas.forEach(([texto]) => {
    const celda = document.createElement('th');
    celda.textContent = texto;
    encabezado.append(celda);
  });
  const cuerpo = tabla.createTBody();
  motores.forEach((motor) => {
    const fila = cuerpo.insertRow();
    if (motor.ok === false) {
      fila.insertCell().textContent = motor.motor ?? 'PostgreSQL (Supabase)';
      const celdaError = fila.insertCell();
      celdaError.colSpan = columnas.length - 1;
      celdaError.textContent = `No disponible: ${motor.error}`;
      return;
    }
    columnas.forEach(([, valor]) => { fila.insertCell().textContent = valor(motor); });
  });
  contenedor.append(tabla);
  tarjeta.append(contenedor);

  motores.filter((motor) => motor.sql).forEach((motor) => {
    const linea = document.createElement('p');
    linea.className = 'nota';
    const codigo = document.createElement('code');
    codigo.textContent = motor.sql;
    linea.append(`${motor.motor}: `, codigo);
    tarjeta.append(linea);
  });

  const coincidencia = document.createElement('p');
  coincidencia.className = 'nota';
  coincidencia.textContent = `Los dos motores devuelven el mismo catálogo: ${conectividad.coinciden ? 'sí' : 'no'}`;
  tarjeta.append(coincidencia);
  return tarjeta;
}

/** Matriz rol × operación probada en vivo contra MySQL (solo administrador). */
function crearTablaDePrivilegios(privilegios) {
  const columnas = [
    ['rol', 'Cuenta / rol de BD'],
    ...privilegios.pruebas.map((prueba) => [prueba.clave, prueba.descripcion]),
  ];
  const filas = privilegios.roles.map((rol) => {
    const fila = { rol: `${rol.cuenta} · ${rol.rol_bd}` };
    privilegios.pruebas.forEach((prueba) => {
      fila[prueba.clave] = rol.pruebas[prueba.clave].permitido ? 'Permitido' : 'Denegado';
    });
    return fila;
  });
  return crearTablaDeReporte('Privilegios por rol, probados en vivo contra MySQL', columnas, filas);
}

/* ---------- CSV ---------- */

/** Descarga el CSV que genera la API desde la vista v_pedidos_detalle. */
async function descargarReporteDePedidos() {
  try {
    const archivoReporte = await ejecutarApi('/reportes/pedidos.csv', { comoArchivo: true });
    const direccionArchivo = URL.createObjectURL(archivoReporte);
    const enlaceDescarga = document.createElement('a');
    enlaceDescarga.href = direccionArchivo;
    enlaceDescarga.download = NOMBRE_ARCHIVO_REPORTE;
    enlaceDescarga.click();
    window.setTimeout(() => URL.revokeObjectURL(direccionArchivo), 1000);
    mostrarNotificacion('Reporte CSV generado desde v_pedidos_detalle');
  } catch (error) {
    mostrarErrorApi('No se pudo generar el CSV', error);
  }
}

function registrarEventosDeReportes() {
  obtenerElemento('descargar-reporte').addEventListener('click', descargarReporteDePedidos);
}
