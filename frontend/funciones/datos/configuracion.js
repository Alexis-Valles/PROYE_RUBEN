/**
 * Constantes de configuración de la aplicación.
 * Reglas de negocio fijas, catálogos de estados y menús por perfil.
 */

const COSTO_ENTREGA_DEMOSTRACION = 10;
const CANTIDAD_MAXIMA_POR_PRODUCTO = 99;
/** Valores sugeridos al crear un producto. */
const MINUTOS_PREPARACION_INICIALES = 10;
const EXISTENCIAS_INICIALES = 20;
/** Con estas existencias o menos, el catálogo avisa «quedan N». */
const EXISTENCIAS_BAJAS_VISIBLES = 5;
const DOMINIO_INSTITUCIONAL_DEMOSTRACION = 'itchihuahua2.edu.mx';
const IMAGEN_PRODUCTO_SIN_IMAGEN = 'recursos/imagenes/producto-sin-imagen.svg';
const DURACION_NOTIFICACION_MS = 4000;
/** Cada cuánto se piden de nuevo a la API las vistas que cambian por acciones de otros perfiles. */
const INTERVALO_ACTUALIZACION_MS = 8000;

const PERFILES = {
  estudiante: 'Estudiante',
  repartidor: 'Repartidor',
  cafeteria: 'Cafetería',
  administrador: 'Administrador',
};

/** Rol que devuelve la API (columna calculada en la BD) → perfil de la interfaz. */
const PERFIL_POR_ROL = {
  estudiante: PERFILES.estudiante,
  cafeteria: PERFILES.cafeteria,
  repartidor: PERFILES.repartidor,
  admin: PERFILES.administrador,
};

/** Perfil de la interfaz → rol que espera la API. */
const ROL_POR_PERFIL = {
  [PERFILES.estudiante]: 'estudiante',
  [PERFILES.cafeteria]: 'cafeteria',
  [PERFILES.repartidor]: 'repartidor',
  [PERFILES.administrador]: 'admin',
};

/** Perfiles que gestionan pedidos y catálogo desde la cafetería. */
const PERFILES_OPERADORES = [PERFILES.cafeteria, PERFILES.administrador];

const MODALIDADES_ENTREGA = {
  entrega: 'entrega',
  recogida: 'recogida',
};

/** Etiqueta visible de cada estado de pedido, indexada por su código interno. */
const ESTADOS_PEDIDO = {
  pendiente: 'Por confirmar',
  preparacion: 'En preparación',
  listo: 'Listo',
  camino: 'En camino',
  entregado: 'Entregado',
  rechazado: 'Rechazado',
};

/** Orden de avance de un pedido (el estado «rechazado» queda fuera del flujo). */
const SECUENCIA_ESTADOS = ['pendiente', 'preparacion', 'listo', 'camino', 'entregado'];

/** Estados en los que un pedido ya está cerrado y no avanza más. */
const ESTADOS_FINALES = ['entregado', 'rechazado'];

/** Opciones del menú lateral e inferior para cada perfil. La primera es la vista de inicio. */
const OPCIONES_NAVEGACION = {
  [PERFILES.estudiante]: [
    { vista: 'catalogo', etiqueta: 'Inicio', simbolo: 'inicio' },
    { vista: 'pedidos', etiqueta: 'Mis pedidos', simbolo: 'pedido' },
    { vista: 'favoritos', etiqueta: 'Favoritos', simbolo: 'favorito' },
    { vista: 'mensajes', etiqueta: 'Mensajes', simbolo: 'mensaje' },
    { vista: 'perfil', etiqueta: 'Mi perfil', simbolo: 'perfil' },
  ],
  [PERFILES.repartidor]: [
    { vista: 'pedidos', etiqueta: 'Entregas', simbolo: 'reparto' },
    { vista: 'historial', etiqueta: 'Historial', simbolo: 'pedido' },
    { vista: 'calificaciones', etiqueta: 'Calificaciones', simbolo: 'favorito' },
    { vista: 'mensajes', etiqueta: 'Mensajes', simbolo: 'mensaje' },
    { vista: 'perfil', etiqueta: 'Mi perfil', simbolo: 'perfil' },
  ],
  [PERFILES.cafeteria]: [
    { vista: 'panel', etiqueta: 'Panel principal', simbolo: 'categorias' },
    { vista: 'pedidos', etiqueta: 'Pedidos', simbolo: 'pedido' },
    { vista: 'productos', etiqueta: 'Productos', simbolo: 'categorias' },
    { vista: 'calificaciones', etiqueta: 'Calificaciones', simbolo: 'favorito' },
    { vista: 'mensajes', etiqueta: 'Mensajes', simbolo: 'mensaje' },
  ],
  [PERFILES.administrador]: [
    { vista: 'panel', etiqueta: 'Panel principal', simbolo: 'categorias' },
    { vista: 'pedidos', etiqueta: 'Pedidos', simbolo: 'pedido' },
    { vista: 'productos', etiqueta: 'Productos', simbolo: 'categorias' },
    { vista: 'usuarios', etiqueta: 'Usuarios', simbolo: 'perfil' },
    { vista: 'reportes', etiqueta: 'Reportes', simbolo: 'categorias' },
  ],
};

/** Vistas accesibles para todos los perfiles distintos de estudiante, aunque no estén en su menú. */
const VISTAS_COMUNES_OPERATIVAS = ['perfil', 'calificaciones', 'mensajes'];
