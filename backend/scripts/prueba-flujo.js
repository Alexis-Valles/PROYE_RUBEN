/**
 * Prueba de punta a punta contra la API en marcha (npm start en otra terminal).
 * Recorre el flujo de la demo y verifica cada regla. Uso: npm run prueba
 * Requiere la BD recién instalada con seed.sql.
 */
const BASE = process.env.API_URL ?? `http://localhost:${process.env.PORT ?? 3000}/api`;
const CONTRASENA = 'Bison2026!';
let fallos = 0;

async function api(ruta, { metodo = 'GET', cuerpo, token } = {}) {
  const respuesta = await fetch(BASE + ruta, {
    method: metodo,
    headers: {
      ...(cuerpo ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const texto = await respuesta.text();
  let datos;
  try { datos = JSON.parse(texto); } catch { datos = texto; }
  return { estado: respuesta.status, datos };
}

function comprobar(descripcion, condicion, detalle = '') {
  console.log(`${condicion ? '✓' : '✗'} ${descripcion}${!condicion && detalle ? `\n    ${detalle}` : ''}`);
  if (!condicion) fallos += 1;
}

async function entrar(correo) {
  const { estado, datos } = await api('/auth/login', { metodo: 'POST', cuerpo: { correo, contrasena: CONTRASENA } });
  if (estado !== 200) throw new Error(`No se pudo entrar como ${correo}: ${JSON.stringify(datos)}`);
  return datos.token;
}

const salud = await api('/salud');
comprobar('API y BD responden (GET /salud)', salud.estado === 200, JSON.stringify(salud.datos));
console.log(`    ${salud.datos.version} · ${salud.datos.usuario_bd} · rol activo ${salud.datos.rol_bd}`);

// ---------- Auth ----------
const malDominio = await api('/auth/login', { metodo: 'POST', cuerpo: { correo: 'alex@gmail.com', contrasena: CONTRASENA } });
comprobar('Rechaza correos fuera de @itchihuahua2.edu.mx', malDominio.estado === 400);
const malaClave = await api('/auth/login', { metodo: 'POST', cuerpo: { correo: 'alex@itchihuahua2.edu.mx', contrasena: 'incorrecta' } });
comprobar('Rechaza contraseña incorrecta', malaClave.estado === 401);

const tokenAlex = await entrar('alex@itchihuahua2.edu.mx');
const tokenElena = await entrar('elena@itchihuahua2.edu.mx');
const tokenDiego = await entrar('diego@itchihuahua2.edu.mx');
const tokenLuis = await entrar('luis@itchihuahua2.edu.mx');
const tokenMariana = await entrar('mariana@itchihuahua2.edu.mx');
comprobar('Inician sesión los 4 roles', true);

const correoNuevo = `prueba${Date.now()}@itchihuahua2.edu.mx`;
const registro = await api('/auth/registro', { metodo: 'POST', cuerpo: { nombre: 'Prueba Automática', correo: correoNuevo, contrasena: 'Secreta123' } });
comprobar('Registro de estudiante (transacción usuario + estudiante)', registro.estado === 201 && registro.datos.usuario.rol === 'estudiante', JSON.stringify(registro.datos));
const duplicado = await api('/auth/registro', { metodo: 'POST', cuerpo: { nombre: 'Otra', correo: correoNuevo, contrasena: 'Secreta123' } });
comprobar('Correo duplicado → 409 (UNIQUE)', duplicado.estado === 409);

// ---------- Catálogo ----------
const productos = await api('/productos');
comprobar('Catálogo con los 7 productos del seed', productos.datos.length >= 7);
const combo = productos.datos.find(producto => producto.nombre === 'Combo Bison');
const cafe = productos.datos.find(producto => producto.nombre === 'Café americano');

const sinPermiso = await api('/productos', { metodo: 'POST', token: tokenAlex, cuerpo: { nombre: 'X', precio: 1, id_categoria: 1 } });
comprobar('Estudiante no puede crear productos → 403', sinPermiso.estado === 403);
const nuevo = await api('/productos', { metodo: 'POST', token: tokenElena, cuerpo: { nombre: `Agua ${Date.now()}`, descripcion: 'Botella 600 ml', precio: 15, id_categoria: 5, minutos_preparacion: 0, existencias: 12 } });
comprobar('Cafetería crea producto + inventario (transacción)', nuevo.estado === 201 && nuevo.datos.existencias === 12, JSON.stringify(nuevo.datos));
const agotar = await api(`/productos/${nuevo.datos.id_producto}/disponibilidad`, { metodo: 'PATCH', token: tokenElena, cuerpo: { disponible: false } });
comprobar('Marcar producto como agotado', agotar.estado === 200 && agotar.datos.disponible === false);
const precioInvalido = await api(`/productos/${nuevo.datos.id_producto}`, { metodo: 'PUT', token: tokenMariana, cuerpo: { nombre: 'Agua', precio: 0, id_categoria: 5 } });
comprobar('Precio 0 rechazado', precioInvalido.estado === 400);
const borrar = await api(`/productos/${nuevo.datos.id_producto}`, { metodo: 'DELETE', token: tokenMariana });
comprobar('Admin elimina producto sin pedidos', borrar.estado === 200);
const borrarConPedidos = await api('/productos/1', { metodo: 'DELETE', token: tokenMariana });
comprobar('No se elimina un producto con pedidos (FK) → 409', borrarConPedidos.estado === 409);

// ---------- Pedido con ROLLBACK por stock ----------
const antes = (await api('/productos')).datos.find(producto => producto.id_producto === cafe.id_producto).existencias;
const sinStock = await api('/pedidos', { metodo: 'POST', token: tokenAlex, cuerpo: {
  modalidad: 'entrega', id_ubicacion: 1,
  lineas: [{ id_producto: cafe.id_producto, cantidad: 1 }, { id_producto: combo.id_producto, cantidad: 50 }],
} });
const despues = (await api('/productos')).datos.find(producto => producto.id_producto === cafe.id_producto).existencias;
comprobar('Pedido sin existencias → 409 con mensaje del SIGNAL', sinStock.estado === 409 && /Existencias insuficientes/.test(sinStock.datos.error), JSON.stringify(sinStock.datos));
comprobar('ROLLBACK: el café de la primera línea no se descontó', antes === despues, `antes ${antes}, después ${despues}`);

// ---------- Pedido válido y flujo de estados ----------
const pedido = await api('/pedidos', { metodo: 'POST', token: tokenAlex, cuerpo: {
  modalidad: 'entrega', id_ubicacion: 2, lineas: [{ id_producto: 2, cantidad: 2 }, { id_producto: 6, cantidad: 1 }],
} });
comprobar('Crea pedido con sp_crear_pedido', pedido.estado === 201, JSON.stringify(pedido.datos));
const idPedido = pedido.datos.id_pedido;
comprobar('Total = 2×40 + 25 + envío 10 = 115 (fn_calcular_total)', pedido.datos.total === 115, `total ${pedido.datos.total}`);
const stockBurrito = (await api('/productos/2')).datos.existencias;

const repartidorAntes = await api(`/pedidos/${idPedido}/estado`, { metodo: 'PATCH', token: tokenDiego, cuerpo: { estado: 'preparacion' } });
comprobar('Repartidor no puede pasar a preparación → 409', repartidorAntes.estado === 409, JSON.stringify(repartidorAntes.datos));
const saltar = await api(`/pedidos/${idPedido}/estado`, { metodo: 'PATCH', token: tokenElena, cuerpo: { estado: 'entregado' } });
comprobar('Cafetería no puede saltar a entregado → 409', saltar.estado === 409);
const prep = await api(`/pedidos/${idPedido}/estado`, { metodo: 'PATCH', token: tokenElena, cuerpo: { estado: 'preparacion' } });
comprobar('Cafetería: pendiente → preparacion', prep.estado === 200 && prep.datos.estado === 'preparacion');
const asignar = await api(`/pedidos/${idPedido}/asignar`, { metodo: 'POST', token: tokenDiego });
comprobar('Diego se asigna la entrega', asignar.estado === 200 && asignar.datos.id_repartidor === 2, JSON.stringify(asignar.datos));
const asignarOtro = await api(`/pedidos/${idPedido}/asignar`, { metodo: 'POST', token: tokenLuis });
comprobar('Luis ya no puede tomarla → 409', asignarOtro.estado === 409 || asignarOtro.estado === 404);
const listo = await api(`/pedidos/${idPedido}/estado`, { metodo: 'PATCH', token: tokenElena, cuerpo: { estado: 'listo' } });
comprobar('Cafetería: preparacion → listo', listo.estado === 200);
const cafeteriaCamino = await api(`/pedidos/${idPedido}/estado`, { metodo: 'PATCH', token: tokenElena, cuerpo: { estado: 'camino' } });
comprobar('Cafetería no puede poner en camino → 409', cafeteriaCamino.estado === 409);
const camino = await api(`/pedidos/${idPedido}/estado`, { metodo: 'PATCH', token: tokenDiego, cuerpo: { estado: 'camino' } });
comprobar('Repartidor asignado: listo → camino', camino.estado === 200);
const resenaTemprana = await api(`/pedidos/${idPedido}/resena`, { metodo: 'POST', token: tokenAlex, cuerpo: { calificacion: 5 } });
comprobar('Reseña antes de entregar → 409 (trigger)', resenaTemprana.estado === 409, JSON.stringify(resenaTemprana.datos));
const entregado = await api(`/pedidos/${idPedido}/estado`, { metodo: 'PATCH', token: tokenDiego, cuerpo: { estado: 'entregado' } });
comprobar('Repartidor asignado: camino → entregado y pago registrado', entregado.estado === 200 && entregado.datos.estado_pago === 'pagado');
const resenaMala = await api(`/pedidos/${idPedido}/resena`, { metodo: 'POST', token: tokenAlex, cuerpo: { calificacion: 6 } });
comprobar('Calificación 6 rechazada', resenaMala.estado === 400);
const resena = await api(`/pedidos/${idPedido}/resena`, { metodo: 'POST', token: tokenAlex, cuerpo: { calificacion: 4, comentario: 'Prueba automática' } });
comprobar('Reseña 1-5 sobre pedido entregado', resena.estado === 201 && resena.datos.calificacion === 4);

const detalle = await api(`/pedidos/${idPedido}`, { token: tokenAlex });
const estadosHistorial = detalle.datos.historial?.map(registro => registro.estado).join(' → ');
comprobar('Historial auditado por triggers', estadosHistorial === 'pendiente → preparacion → listo → camino → entregado', estadosHistorial);
const ajeno = await api(`/pedidos/${idPedido}`, { token: registro.datos.token });
comprobar('Otro estudiante no ve el pedido → 404', ajeno.estado === 404);

// ---------- Rechazo devuelve inventario ----------
const pedido2 = await api('/pedidos', { metodo: 'POST', token: tokenAlex, cuerpo: { modalidad: 'recogida', lineas: [{ id_producto: 2, cantidad: 3 }] } });
const stockTrasPedido = (await api('/productos/2')).datos.existencias;
const rechazo = await api(`/pedidos/${pedido2.datos.id_pedido}/estado`, { metodo: 'PATCH', token: tokenMariana, cuerpo: { estado: 'rechazado' } });
const stockTrasRechazo = (await api('/productos/2')).datos.existencias;
comprobar('Pedido de recogida: total sin envío', pedido2.datos.total === 120, `total ${pedido2.datos.total}`);
comprobar('Rechazo devuelve existencias (trigger)', rechazo.estado === 200 && stockTrasPedido === stockBurrito - 3 && stockTrasRechazo === stockBurrito,
  `${stockBurrito} → ${stockTrasPedido} → ${stockTrasRechazo}`);

// ---------- Usuarios ----------
const usuarios = await api('/usuarios', { token: tokenMariana });
comprobar('Admin lista usuarios', usuarios.estado === 200 && usuarios.datos.length >= 6);
const usuariosEstudiante = await api('/usuarios', { token: tokenAlex });
comprobar('Estudiante no lista usuarios → 403', usuariosEstudiante.estado === 403);
const idNuevo = registro.datos.usuario.id;
const desactivar = await api(`/usuarios/${idNuevo}/activo`, { metodo: 'PATCH', token: tokenMariana, cuerpo: { activo: false } });
comprobar('Admin desactiva usuario', desactivar.estado === 200 && desactivar.datos.activo === false);
const tokenViejo = await api('/pedidos', { token: registro.datos.token });
comprobar('Usuario desactivado pierde la sesión → 401', tokenViejo.estado === 401);
const loginDesactivado = await api('/auth/login', { metodo: 'POST', cuerpo: { correo: correoNuevo, contrasena: 'Secreta123' } });
comprobar('Usuario desactivado no puede entrar → 403', loginDesactivado.estado === 403);

// ---------- Reportes ----------
const resumen = await api('/reportes/resumen', { token: tokenElena });
comprobar('Reportes desde vistas', resumen.estado === 200 && resumen.datos.indicadores.entregados >= 3, JSON.stringify(resumen.datos.indicadores));
const csv = await api('/reportes/pedidos.csv', { token: tokenMariana });
comprobar('CSV de pedidos', csv.estado === 200 && typeof csv.datos === 'string' && csv.datos.includes('Pedido'));
const privilegios = await api('/diagnostico/privilegios', { token: tokenMariana });
const fila = rol => privilegios.datos.roles.find(r => r.rol_app === rol).pruebas;
comprobar('BD niega a estudiante leer usuario e insertar pedido directo',
  !fila('estudiante').leer_usuarios.permitido && !fila('estudiante').insertar_pedido.permitido);
comprobar('BD niega a cafetería borrar historial y permite editar precios',
  !fila('cafeteria').borrar_historial.permitido && fila('cafeteria').editar_precios.permitido);
comprobar('BD permite todo al admin', Object.values(fila('admin')).every(prueba => prueba.permitido));

// ---------- Conectividad (motor principal + el otro, opcional) ----------
const conectividad = await api('/conectividad');
const enSupabase = String(salud.datos.motor ?? '').includes('Supabase');
const [principal, secundario] = enSupabase ? ['supabase', 'mysql'] : ['mysql', 'supabase'];
const nombres = { mysql: 'MySQL', supabase: 'Supabase' };
comprobar(`Conectividad: ${nombres[principal]} (principal) responde`,
  conectividad.estado === 200 && conectividad.datos[principal]?.ok === true, JSON.stringify(conectividad.datos));
if (conectividad.datos[secundario]?.ok) {
  comprobar('Conectividad: MySQL y Supabase devuelven el mismo catálogo', conectividad.datos.coinciden === true);
} else {
  console.log(`⚠ ${nombres[secundario]} no disponible (aviso, no fallo): ${conectividad.datos[secundario]?.error ?? 'sin respuesta'}`);
}

console.log(fallos ? `\n${fallos} comprobaciones fallaron` : '\nTodas las comprobaciones pasaron');
process.exit(fallos ? 1 : 0);
