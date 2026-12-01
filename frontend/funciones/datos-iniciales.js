/** Datos ficticios iniciales. No representan cuentas ni operaciones institucionales reales. */
const PRODUCTOS_INICIALES = [
  { identificador: 1, nombre: 'Hamburguesa clásica', descripcion: 'Carne de res, queso, lechuga y tomate.', precio: 65, categoria: 'Hamburguesas', imagen: 'recursos/imagenes/hamburguesa.jpg', preparacion: '10–15 min', disponible: true },
  { identificador: 2, nombre: 'Burrito de deshebrada', descripcion: 'Tortilla de harina, deshebrada y frijoles.', precio: 40, categoria: 'Burritos', imagen: 'recursos/imagenes/burrito.jpg', preparacion: '5–10 min', disponible: true },
  { identificador: 3, nombre: 'Sincronizadas', descripcion: 'Jamón y queso fundido.', precio: 45, categoria: 'Antojitos', imagen: 'recursos/imagenes/sincronizadas.jpg', preparacion: '5–10 min', disponible: true },
  { identificador: 4, nombre: 'Papas a la francesa', descripcion: 'Papas fritas con aderezo.', precio: 35, categoria: 'Snacks', imagen: 'recursos/imagenes/papas.jpg', preparacion: '5–10 min', disponible: true },
  { identificador: 5, nombre: 'Sándwich de pollo', descripcion: 'Pollo, vegetales frescos y pan tostado.', precio: 55, categoria: 'Antojitos', imagen: 'recursos/imagenes/sandwich.jpg', preparacion: '5–10 min', disponible: true },
  { identificador: 6, nombre: 'Café americano', descripcion: 'Café americano caliente.', precio: 25, categoria: 'Bebidas', imagen: 'recursos/imagenes/cafe.jpg', preparacion: '3–5 min', disponible: true },
  { identificador: 7, nombre: 'Combo Bison', descripcion: 'Hamburguesa clásica, papas y refresco. Precio de demostración.', precio: 95, categoria: 'Hamburguesas', imagen: 'recursos/imagenes/hamburguesa.jpg', preparacion: '10–15 min', disponible: true },
];
const CATEGORIAS_INICIALES = ['Hamburguesas', 'Burritos', 'Antojitos', 'Snacks', 'Bebidas'];
const USUARIOS_INICIALES = [
  { identificador: 'estudiante-demostracion', nombre: 'Alex Martínez', correo: 'alex@itchihuahua2.edu.mx', perfil: 'Estudiante', activo: true },
  { identificador: 'repartidor-demostracion', nombre: 'Diego Ríos', correo: 'diego@example.com', perfil: 'Repartidor', activo: true },
  { identificador: 'cafeteria-demostracion', nombre: 'Elena Torres', correo: 'elena@example.com', perfil: 'Cafetería', activo: true },
  { identificador: 'administrador-demostracion', nombre: 'Mariana Vega', correo: 'mariana@example.com', perfil: 'Administrador', activo: true },
];
const ESTADOS_PEDIDO = {
  pendiente: 'Por confirmar',
  preparacion: 'En preparación',
  listo: 'Listo',
  camino: 'En camino',
  entregado: 'Entregado',
  rechazado: 'Rechazado',
};
const COSTO_ENTREGA_DEMOSTRACION = 10;
const DOMINIO_INSTITUCIONAL_DEMOSTRACION = 'itchihuahua2.edu.mx';
const OPCIONES_NAVEGACION = {
  Estudiante: [
    { vista: 'catalogo', etiqueta: 'Inicio', simbolo: 'inicio' },
    { vista: 'pedidos', etiqueta: 'Mis pedidos', simbolo: 'pedido' },
    { vista: 'favoritos', etiqueta: 'Favoritos', simbolo: 'favorito' },
    { vista: 'mensajes', etiqueta: 'Mensajes', simbolo: 'mensaje' },
    { vista: 'perfil', etiqueta: 'Mi perfil', simbolo: 'perfil' },
  ],
  Repartidor: [
    { vista: 'pedidos', etiqueta: 'Entregas', simbolo: 'reparto' },
    { vista: 'historial', etiqueta: 'Historial', simbolo: 'pedido' },
    { vista: 'calificaciones', etiqueta: 'Calificaciones', simbolo: 'favorito' },
    { vista: 'mensajes', etiqueta: 'Mensajes', simbolo: 'mensaje' },
    { vista: 'perfil', etiqueta: 'Mi perfil', simbolo: 'perfil' },
  ],
  Cafetería: [
    { vista: 'panel', etiqueta: 'Panel principal', simbolo: 'categorias' },
    { vista: 'pedidos', etiqueta: 'Pedidos', simbolo: 'pedido' },
    { vista: 'productos', etiqueta: 'Productos', simbolo: 'categorias' },
    { vista: 'calificaciones', etiqueta: 'Calificaciones', simbolo: 'favorito' },
    { vista: 'mensajes', etiqueta: 'Mensajes', simbolo: 'mensaje' },
  ],
  Administrador: [
    { vista: 'panel', etiqueta: 'Panel principal', simbolo: 'categorias' },
    { vista: 'pedidos', etiqueta: 'Pedidos', simbolo: 'pedido' },
    { vista: 'productos', etiqueta: 'Productos', simbolo: 'categorias' },
    { vista: 'usuarios', etiqueta: 'Usuarios', simbolo: 'perfil' },
    { vista: 'reportes', etiqueta: 'Reportes', simbolo: 'categorias' },
  ],
};
