/**
 * Datos ficticios iniciales.
 * No representan cuentas ni operaciones institucionales reales.
 * Depende de: configuracion.js
 */

const IDENTIFICADOR_ESTUDIANTE_DEMOSTRACION = 'estudiante-demostracion';
const PUNTO_ENTREGA_INICIAL = 'Edificio A · Entrada principal';
const PUNTO_RECOGIDA = 'Cafetería del campus';

const PRODUCTOS_INICIALES = [
  {
    identificador: 1,
    nombre: 'Hamburguesa clásica',
    descripcion: 'Carne de res, queso, lechuga y tomate.',
    precio: 65,
    categoria: 'Hamburguesas',
    imagen: 'recursos/imagenes/hamburguesa.jpg',
    preparacion: '10–15 min',
    disponible: true,
  },
  {
    identificador: 2,
    nombre: 'Burrito de deshebrada',
    descripcion: 'Tortilla de harina, deshebrada y frijoles.',
    precio: 40,
    categoria: 'Burritos',
    imagen: 'recursos/imagenes/burrito.jpg',
    preparacion: '5–10 min',
    disponible: true,
  },
  {
    identificador: 3,
    nombre: 'Sincronizadas',
    descripcion: 'Jamón y queso fundido.',
    precio: 45,
    categoria: 'Antojitos',
    imagen: 'recursos/imagenes/sincronizadas.jpg',
    preparacion: '5–10 min',
    disponible: true,
  },
  {
    identificador: 4,
    nombre: 'Papas a la francesa',
    descripcion: 'Papas fritas con aderezo.',
    precio: 35,
    categoria: 'Snacks',
    imagen: 'recursos/imagenes/papas.jpg',
    preparacion: '5–10 min',
    disponible: true,
  },
  {
    identificador: 5,
    nombre: 'Sándwich de pollo',
    descripcion: 'Pollo, vegetales frescos y pan tostado.',
    precio: 55,
    categoria: 'Antojitos',
    imagen: 'recursos/imagenes/sandwich.jpg',
    preparacion: '5–10 min',
    disponible: true,
  },
  {
    identificador: 6,
    nombre: 'Café americano',
    descripcion: 'Café americano caliente.',
    precio: 25,
    categoria: 'Bebidas',
    imagen: 'recursos/imagenes/cafe.jpg',
    preparacion: '3–5 min',
    disponible: true,
  },
  {
    identificador: 7,
    nombre: 'Combo Bison',
    descripcion: 'Hamburguesa clásica, papas y refresco. Precio de demostración.',
    precio: 95,
    categoria: 'Hamburguesas',
    imagen: 'recursos/imagenes/hamburguesa.jpg',
    preparacion: '10–15 min',
    disponible: true,
  },
];

const CATEGORIAS_INICIALES = ['Hamburguesas', 'Burritos', 'Antojitos', 'Snacks', 'Bebidas'];

const USUARIOS_INICIALES = [
  {
    identificador: IDENTIFICADOR_ESTUDIANTE_DEMOSTRACION,
    nombre: 'Alex Martínez',
    correo: 'alex@itchihuahua2.edu.mx',
    perfil: PERFILES.estudiante,
    activo: true,
  },
  {
    identificador: 'repartidor-demostracion',
    nombre: 'Diego Ríos',
    correo: 'diego@example.com',
    perfil: PERFILES.repartidor,
    activo: true,
  },
  {
    identificador: 'cafeteria-demostracion',
    nombre: 'Elena Torres',
    correo: 'elena@example.com',
    perfil: PERFILES.cafeteria,
    activo: true,
  },
  {
    identificador: 'administrador-demostracion',
    nombre: 'Mariana Vega',
    correo: 'mariana@example.com',
    perfil: PERFILES.administrador,
    activo: true,
  },
];

/** Estado con el que arranca la aplicación cuando no hay datos guardados. */
const ESTADO_INICIAL = {
  productos: PRODUCTOS_INICIALES,
  categorias: CATEGORIAS_INICIALES,
  usuarios: USUARIOS_INICIALES,
  pedidos: [],
  carrito: {},
  favoritos: [],
  mensajes: [],
  perfilActual: PERFILES.estudiante,
  identificadorUsuario: IDENTIFICADOR_ESTUDIANTE_DEMOSTRACION,
  sesionSimulada: false,
  disponibilidadRepartidor: true,
  modalidadEntrega: MODALIDADES_ENTREGA.entrega,
  puntoEntrega: PUNTO_ENTREGA_INICIAL,
};
