/**
 * Vista de pedidos (estudiante, cafetería, administrador) y de entregas (repartidor).
 * Depende de: utilidades.js, estado-aplicacion.js, logica/pedidos.js
 */

/* ---------- Consulta ---------- */

/** Pedidos que el perfil actual tiene derecho a ver. */
function obtenerPedidosDelPerfil() {
  const usuarioActual = obtenerUsuarioActual();
  return estadoAplicacion.pedidos.filter((pedido) => {
    if (esPerfilActual(PERFILES.estudiante)) return pedido.identificadorEstudiante === usuarioActual.identificador;
    if (!esPerfilActual(PERFILES.repartidor)) return true;
    return esPedidoVisibleParaRepartidor(pedido, usuarioActual.identificador);
  });
}

/**
 * Un repartidor ve sus entregas asignadas y, si está disponible, las entregas
 * sin asignar en preparación o listas que no haya rechazado antes.
 */
function esPedidoVisibleParaRepartidor(pedido, identificadorRepartidor) {
  if (pedido.modalidad !== MODALIDADES_ENTREGA.entrega) return false;
  if (pedido.repartidorAsignado) return pedido.repartidorAsignado === identificadorRepartidor;
  return (
    estadoAplicacion.disponibilidadRepartidor &&
    ['preparacion', 'listo'].includes(pedido.estado) &&
    !pedido.repartidoresQueRechazaron.includes(identificadorRepartidor)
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
  if (pedido.estado === 'entregado') return 'Entrega y pago en efectivo registrados en la simulación.';
  if (pedido.estado === 'rechazado') return 'Pedido rechazado · sin cobro.';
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

/* ---------- Representación ---------- */

function representarPedidos() {
  obtenerElemento('titulo-pedidos').textContent = obtenerTituloDeVistaPedidos();
  representarDisponibilidadDelRepartidor();

  const pedidosFiltrados = obtenerPedidosFiltrados();
  obtenerElemento('pedidos-vacios').hidden = pedidosFiltrados.length > 0;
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

  asignarTexto(tarjetaPedido, 'h2', `Pedido #${pedido.identificador}`);
  asignarTexto(tarjetaPedido, '.pedido__productos', pedido.resumenProductos);
  asignarTexto(tarjetaPedido, '.pedido__entrega', `${pedido.nombreEstudiante} · ${textoModalidad} · ${pedido.puntoEntrega}`);
  asignarTexto(tarjetaPedido, '.pedido__total', formatearMonedaConDivisa(pedido.total));
  asignarTexto(
    tarjetaPedido,
    '.pedido__fecha',
    pedido.fecha ? FORMATO_FECHA.format(new Date(pedido.fecha)) : 'Pedido importado · fecha original no disponible',
  );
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

/** Guarda, redibuja la lista y muestra un mensaje tras modificar un pedido. */
function finalizarCambioDePedido(mensaje) {
  guardarEstadoDeAplicacion();
  representarPedidos();
  mostrarNotificacion(mensaje);
}

function configurarAccionesDelPedido(tarjetaPedido, pedido) {
  configurarBotonAvanzar(tarjetaPedido.querySelector('[data-avanzar-pedido]'), pedido);
  configurarBotonRechazarPedido(tarjetaPedido.querySelector('[data-rechazar-pedido]'), pedido);
  configurarBotonesDeAsignacion(tarjetaPedido, pedido);
  configurarBotonCalificar(tarjetaPedido.querySelector('[data-calificar-pedido]'), pedido);

  tarjetaPedido.querySelector('[data-chat-pedido]').addEventListener('click', () => {
    estadoInterfaz.pedidoRelacionadoConChat = pedido.identificador;
    navegarAVista('mensajes');
  });
}

function configurarBotonAvanzar(botonAvanzar, pedido) {
  const siguienteEstado = obtenerSiguienteEstadoDelPedido(pedido, estadoAplicacion.perfilActual);
  botonAvanzar.hidden = !siguienteEstado;
  botonAvanzar.textContent = obtenerTextoDelBotonAvanzar(siguienteEstado, pedido);

  botonAvanzar.addEventListener('click', () => {
    const aplicarEstado = () => {
      pedido.estado = siguienteEstado;
      finalizarCambioDePedido(describirEstadoDelPedido(pedido));
    };
    if (siguienteEstado === 'entregado') {
      mostrarAviso(
        'Confirmar entrega',
        'Esta acción registra la entrega y la recepción del efectivo en la simulación.',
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
    mostrarAviso('Rechazar pedido', 'El pedido se marcará como rechazado, sin cobro.', () => {
      pedido.estado = 'rechazado';
      finalizarCambioDePedido('Pedido rechazado');
    }),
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

  botonAceptarEntrega.addEventListener('click', () => {
    pedido.repartidorAsignado = obtenerUsuarioActual().identificador;
    finalizarCambioDePedido('Entrega asignada');
  });
  botonRechazarEntrega.addEventListener('click', () => {
    pedido.repartidoresQueRechazaron.push(obtenerUsuarioActual().identificador);
    finalizarCambioDePedido('Entrega rechazada por este repartidor');
  });
}

function configurarBotonCalificar(botonCalificar, pedido) {
  botonCalificar.hidden = !esPerfilActual(PERFILES.estudiante) || pedido.estado !== 'entregado';
  botonCalificar.textContent = pedido.calificacion ? 'Editar calificación' : 'Calificar';
  botonCalificar.addEventListener('click', () => abrirFormularioCalificacion(pedido));
}

function registrarEventosDePedidos() {
  obtenerElemento('filtro-pedidos').addEventListener('change', representarPedidos);
  obtenerElemento('disponibilidad-repartidor').addEventListener('click', () => {
    estadoAplicacion.disponibilidadRepartidor = !estadoAplicacion.disponibilidadRepartidor;
    guardarEstadoDeAplicacion();
    representarPedidos();
  });
}
