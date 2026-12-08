/**
 * Vista de pedidos (estudiante, cafetería, administrador) y de entregas (repartidor).
 * Los pedidos vienen de la API; cada cambio de estado lo valida la base de datos (sp_cambiar_estado).
 * Depende de: utilidades.js, estado-aplicacion.js, logica/pedidos.js, calificaciones.js
 */

/* ---------- Consulta ---------- */

/**
 * Pedidos que el perfil actual tiene derecho a ver. La API ya filtra por rol; aquí solo se
 * ocultan al repartidor las entregas sin asignar que haya rechazado o si no está disponible.
 */
function obtenerPedidosDelPerfil() {
  if (!esPerfilActual(PERFILES.repartidor)) return estadoAplicacion.pedidos;
  const identificadorRepartidor = obtenerUsuarioActual().identificador;
  return estadoAplicacion.pedidos.filter((pedido) => esPedidoVisibleParaRepartidor(pedido, identificadorRepartidor));
}

/**
 * Un repartidor ve sus entregas asignadas y, si está disponible, las entregas
 * sin asignar que no haya rechazado antes.
 */
function esPedidoVisibleParaRepartidor(pedido, identificadorRepartidor) {
  if (pedido.repartidorAsignado) return pedido.repartidorAsignado === identificadorRepartidor;
  return (
    estadoAplicacion.disponibilidadRepartidor &&
    !estadoAplicacion.entregasRechazadas.includes(pedido.identificador)
  );
}

function obtenerPedidosFiltrados() {
  const filtroEstado = obtenerElemento('filtro-pedidos').value;
  const esHistorial = estadoInterfaz.vistaActual === 'historial';
  return obtenerPedidosDelPerfil().filter(
    (pedido) =>
      (filtroEstado === 'todos' || pedido.estado === filtroEstado) &&
      (!esHistorial || pedido.estado === 'entregado'),
  );
}

/* ---------- Textos según contexto ---------- */

function obtenerTituloDeVistaPedidos() {
  if (estadoInterfaz.vistaActual === 'historial') return 'Historial de entregas';
  if (esPerfilActual(PERFILES.repartidor)) return 'Entregas';
  if (esPerfilActual(PERFILES.estudiante)) return 'Mis pedidos';
  return 'Pedidos';
}

function obtenerTextoDePago(pedido) {
  if (pedido.estado === 'rechazado') return 'Pedido rechazado · sin cobro.';
  if (pedido.estadoPago === 'pagado') return 'Entrega y pago en efectivo registrados en la BD.';
  return 'Pago en efectivo al recibir o recoger.';
}

function obtenerTextoDelBotonAvanzar(siguienteEstado, pedido) {
  switch (siguienteEstado) {
    case 'preparacion':
      return 'Aceptar y preparar';
    case 'listo':
      return pedido.modalidad === MODALIDADES_ENTREGA.recogida
        ? 'Marcar listo para recoger'
        : 'Marcar listo para reparto';
    case 'entregado':
      return 'Confirmar entrega y pago en efectivo';
    default:
      return 'Iniciar entrega';
  }
}

/** Fecha del pedido, con los minutos estimados mientras el pedido sigue abierto. */
function obtenerTextoDeFechaDelPedido(pedido) {
  if (!pedido.fecha) return '';
  const estaAbierto = !ESTADOS_FINALES.includes(pedido.estado);
  const minutosEstimados = pedido.minutosEstimados && estaAbierto ? ` · ~${pedido.minutosEstimados} min` : '';
  return `${FORMATO_FECHA.format(new Date(pedido.fecha))}${minutosEstimados}`;
}

/* ---------- Representación ---------- */

function representarPedidos() {
  obtenerElemento('titulo-pedidos').textContent = obtenerTituloDeVistaPedidos();
  representarDisponibilidadDelRepartidor();

  const pedidosFiltrados = obtenerPedidosFiltrados();
  obtenerElemento('pedidos-vacios').hidden = pedidosFiltrados.length > 0;
  obtenerElemento('pedidos-vacios').querySelector('p').textContent = estadoAplicacion.sesion
    ? 'No hay pedidos para la selección actual.'
    : 'Inicia sesión para ver tus pedidos.';
  obtenerElemento('lista-pedidos').replaceChildren(...pedidosFiltrados.map(crearTarjetaDePedido));
}

function representarDisponibilidadDelRepartidor() {
  const botonDisponibilidad = obtenerElemento('disponibilidad-repartidor');
  const estaDisponible = estadoAplicacion.disponibilidadRepartidor;
  botonDisponibilidad.hidden = !esPerfilActual(PERFILES.repartidor);
  botonDisponibilidad.textContent = estaDisponible ? '● Disponible' : 'No disponible';
  botonDisponibilidad.setAttribute('aria-pressed', String(estaDisponible));
}

function crearTarjetaDePedido(pedido) {
  const tarjetaPedido = clonarPlantilla('plantilla-pedido');
  const descripcionEstado = describirEstadoDelPedido(pedido);
  const textoModalidad = pedido.modalidad === MODALIDADES_ENTREGA.entrega ? 'Delivery' : 'Pick-up';
  const textoRepartidor = pedido.nombreRepartidor ? ` · Repartidor: ${pedido.nombreRepartidor}` : '';

  asignarTexto(tarjetaPedido, 'h2', `Pedido #${pedido.identificador}`);
  asignarTexto(tarjetaPedido, '.pedido__productos', pedido.resumenProductos);
  asignarTexto(
    tarjetaPedido,
    '.pedido__entrega',
    `${pedido.nombreEstudiante} · ${textoModalidad} · ${pedido.puntoEntrega}${textoRepartidor}`,
  );
  asignarTexto(tarjetaPedido, '.pedido__total', formatearMonedaConDivisa(pedido.total));
  asignarTexto(tarjetaPedido, '.pedido__fecha', obtenerTextoDeFechaDelPedido(pedido));
  asignarTexto(tarjetaPedido, '.pedido__pago', obtenerTextoDePago(pedido));

  const insigniaEstado = tarjetaPedido.querySelector('.estado-pedido');
  insigniaEstado.textContent = descripcionEstado;
  insigniaEstado.classList.toggle('insignia--pendiente', pedido.estado === 'pendiente');
  insigniaEstado.classList.toggle('insignia--correcta', pedido.estado === 'entregado');
  insigniaEstado.classList.toggle('insignia--rechazado', pedido.estado === 'rechazado');

  const progresoPedido = tarjetaPedido.querySelector('progress');
  progresoPedido.value = Math.max(0, SECUENCIA_ESTADOS.indexOf(pedido.estado));
  progresoPedido.setAttribute('aria-label', descripcionEstado);
  progresoPedido.hidden = pedido.estado === 'rechazado';

  configurarAccionesDelPedido(tarjetaPedido, pedido);
  return tarjetaPedido;
}

/* ---------- Acciones ---------- */

/** Vuelve a pedir los pedidos a la API y redibuja la lista tras modificar uno. */
async function recargarPedidos() {
  await cargarPedidos();
  representarPedidos();
}

/** PATCH /pedidos/:id/estado: sp_cambiar_estado valida el rol y la transición en la base de datos. */
async function cambiarEstadoDelPedido(pedido, estadoNuevo) {
  try {
    const pedidoActualizado = pedidoDesdeApi(
      await ejecutarApi(`/pedidos/${pedido.identificador}/estado`, {
        metodo: 'PATCH',
        cuerpo: { estado: estadoNuevo },
      }),
    );
    await recargarPedidos();
    mostrarNotificacion(`Pedido #${pedidoActualizado.identificador}: ${describirEstadoDelPedido(pedidoActualizado)}`);
  } catch (error) {
    mostrarErrorApi('La base de datos rechazó el cambio', error);
  }
}

/** Muestra el historial de estados que registran los triggers de la base de datos. */
async function mostrarHistorialDelPedido(pedido) {
  try {
    const historial = await ejecutarApi(`/pedidos/${pedido.identificador}/historial`);
    const lineas = historial.map((registro) => {
      const fecha = FORMATO_FECHA.format(new Date(fechaDesdeBd(registro.fecha_cambio)));
      const perfil = PERFIL_POR_ROL[registro.rol] || registro.rol;
      return `${fecha} · ${registro.descripcion} · ${registro.cambiado_por} (${perfil})`;
    });
    mostrarAviso(
      `Historial del pedido #${pedido.identificador}`,
      `${lineas.join('\n')}\n\nRegistrado por los triggers en historial_estado_pedido.`,
    );
  } catch (error) {
    mostrarErrorApi('No se pudo leer el historial', error);
  }
}

function configurarAccionesDelPedido(tarjetaPedido, pedido) {
  configurarBotonAvanzar(tarjetaPedido.querySelector('[data-avanzar-pedido]'), pedido);
  configurarBotonRechazarPedido(tarjetaPedido.querySelector('[data-rechazar-pedido]'), pedido);
  configurarBotonesDeAsignacion(tarjetaPedido, pedido);
  configurarBotonCalificar(tarjetaPedido.querySelector('[data-calificar-pedido]'), pedido);

  tarjetaPedido
    .querySelector('[data-historial-pedido]')
    .addEventListener('click', () => mostrarHistorialDelPedido(pedido));
  const botonChat = tarjetaPedido.querySelector('[data-chat-pedido]');
  botonChat.hidden = esPerfilActual(PERFILES.cafeteria);
  botonChat.addEventListener('click', () => {
    estadoInterfaz.pedidoRelacionadoConChat = pedido.identificador;
    navegarAVista('mensajes');
  });
}

function configurarBotonAvanzar(botonAvanzar, pedido) {
  const siguienteEstado = obtenerSiguienteEstadoDelPedido(
    pedido,
    estadoAplicacion.perfilActual,
    obtenerUsuarioActual().identificador,
  );
  botonAvanzar.hidden = !siguienteEstado;
  botonAvanzar.textContent = obtenerTextoDelBotonAvanzar(siguienteEstado, pedido);

  botonAvanzar.addEventListener('click', () => {
    const aplicarEstado = () => cambiarEstadoDelPedido(pedido, siguienteEstado);
    if (siguienteEstado === 'entregado') {
      mostrarAviso(
        'Confirmar entrega',
        'Se registrará la entrega y el pago en efectivo en la base de datos.',
        aplicarEstado,
      );
    } else {
      aplicarEstado();
    }
  });
}

function configurarBotonRechazarPedido(botonRechazar, pedido) {
  botonRechazar.hidden = !(esPerfilOperador() && pedido.estado === 'pendiente');
  botonRechazar.addEventListener('click', () =>
    mostrarAviso(
      'Rechazar pedido',
      'El pedido se marcará como rechazado, sin cobro. Un trigger devolverá sus productos al inventario.',
      () => cambiarEstadoDelPedido(pedido, 'rechazado'),
    ),
  );
}

/** Botones del repartidor para aceptar o rechazar una entrega sin asignar. */
function configurarBotonesDeAsignacion(tarjetaPedido, pedido) {
  const puedeAsignarse =
    esPerfilActual(PERFILES.repartidor) &&
    !pedido.repartidorAsignado &&
    estadoAplicacion.disponibilidadRepartidor &&
    ['preparacion', 'listo'].includes(pedido.estado);

  const botonAceptarEntrega = tarjetaPedido.querySelector('[data-aceptar-entrega]');
  const botonRechazarEntrega = tarjetaPedido.querySelector('[data-rechazar-entrega]');
  botonAceptarEntrega.hidden = !puedeAsignarse;
  botonRechazarEntrega.hidden = !puedeAsignarse;

  botonAceptarEntrega.addEventListener('click', () => asignarEntrega(pedido));
  botonRechazarEntrega.addEventListener('click', () => {
    // El rechazo solo oculta la entrega a este repartidor en este navegador; la API no lo registra.
    estadoAplicacion.entregasRechazadas.push(pedido.identificador);
    guardarEstadoDeAplicacion();
    representarPedidos();
    mostrarNotificacion('Entrega ocultada para este repartidor');
  });
}

/** POST /pedidos/:id/asignar: el repartidor se queda con la entrega. */
async function asignarEntrega(pedido) {
  try {
    await ejecutarApi(`/pedidos/${pedido.identificador}/asignar`, { metodo: 'POST' });
    await recargarPedidos();
    mostrarNotificacion('Entrega asignada');
  } catch (error) {
    mostrarErrorApi('No se pudo asignar', error);
  }
}

function configurarBotonCalificar(botonCalificar, pedido) {
  botonCalificar.hidden = !esPerfilActual(PERFILES.estudiante) || pedido.estado !== 'entregado';
  botonCalificar.textContent = pedido.calificacion ? 'Editar calificación' : 'Calificar';
  botonCalificar.addEventListener('click', () => abrirFormularioCalificacion(pedido));
}

/** PATCH /repartidor/disponibilidad: alterna si el repartidor recibe entregas nuevas. */
async function alternarDisponibilidadDelRepartidor() {
  try {
    const respuesta = await ejecutarApi('/repartidor/disponibilidad', {
      metodo: 'PATCH',
      cuerpo: { disponible: !estadoAplicacion.disponibilidadRepartidor },
    });
    estadoAplicacion.disponibilidadRepartidor = respuesta.disponible;
    representarPedidos();
  } catch (error) {
    mostrarErrorApi('No se pudo cambiar la disponibilidad', error);
  }
}

function registrarEventosDePedidos() {
  obtenerElemento('filtro-pedidos').addEventListener('change', representarPedidos);
  obtenerElemento('disponibilidad-repartidor').addEventListener('click', alternarDisponibilidadDelRepartidor);
}
