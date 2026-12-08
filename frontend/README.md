# Bison Delivery

Prototipo web de pedidos para la cafetería del campus ITCH II. El frontend no
tiene dependencias ni paso de compilación, pero los datos de negocio (usuarios,
productos, categorías, pedidos, reseñas, reportes) vienen de la API REST del
backend y se guardan en Supabase (PostgreSQL, esquema `cafeteria_tec2`).

Para usarlo, arranca el backend (`cd backend && npm start`) y abre
<http://localhost:3000>: el servidor también sirve esta carpeta como estática.
Abriendo `index.html` con `file://` la aplicación llama a `http://localhost:3000/api`,
así que el backend debe estar corriendo igualmente.

En el `localStorage` del navegador solo quedan las preferencias de la interfaz
(carrito, favoritos, chat simulado, modalidad y punto de entrega, clave
`bison-preferencias-v2`) y la sesión (token, clave `bison-sesion-v2`).

## Estructura

```
index.html                  Estructura de la página, diálogos y plantillas <template>
favicon.png
estilos/                    (se cargan en este orden)
  base.css                  Tipografías, variables, reinicio y utilidades
  componentes.css           Botones, campos, tarjetas, insignias, tablas, diálogos…
  distribucion.css          Barra lateral, cabecera, contenido y navegación inferior
  vistas.css                Estilos propios de cada vista (catálogo, carrito, pedidos…)
  adaptable.css             Media queries; va al final para prevalecer
funciones/
  datos/
    configuracion.js        Constantes: perfiles y roles de la API, estados de pedido, menús, tarifas
    datos-iniciales.js      Preferencias iniciales y cuentas del acceso rápido de demostración
    almacenamiento-local.js Lectura/escritura en localStorage: preferencias y sesión (token)
    api.js                  Cliente de la API (llamarApi) y conversión de sus filas al esquema de la interfaz
  logica/                   Reglas de negocio sin acceso al DOM
    carrito.js              Cálculo de importes y cantidades
    pedidos.js              Flujo de estados (qué perfil puede avanzar cada pedido)
    estado-aplicacion.js    Estado global (estadoAplicacion / estadoInterfaz) y carga de datos desde la API
  interfaz/                 Representación de cada vista y sus eventos
    utilidades.js           DOM, formatos, notificaciones, diálogos y errores de la API
    navegacion.js           Cambio de vista, menú, acceso rápido y refresco periódico
    catalogo.js             Catálogo, categorías, favoritos y detalle de producto
    carrito.js              Panel del carrito y confirmación del pedido
    pedidos.js              Lista de pedidos y acciones por perfil
    calificaciones.js       Calificación de pedidos entregados
    mensajes.js             Chat simulado
    administracion.js       Productos, categorías, existencias y usuarios (CRUD contra la API)
    reportes.js             Indicadores, tablas de reportes, privilegios por rol y CSV
    perfil-y-acceso.js      Sesión, inicio de sesión, registro, perfil y notificaciones
  aplicacion.js             Punto de entrada: registra eventos y dibuja la primera vista
recursos/
  fuentes/                  Inter (TTF)
  imagenes/                 Fotos de productos
```

## Convenciones

- **Scripts clásicos, no módulos ES**, para que la página cargue también con `file://`.
  Todas las funciones son globales y el orden de los `<script>` en `index.html` importa:
  datos → lógica → interfaz → `aplicacion.js`.
- **Los datos de negocio vienen de la API**: cada acción llama a `ejecutarApi()`
  (`/api/...`, con el token de la sesión) y la base de datos valida las reglas; el
  frontend solo muestra lo que devuelve. `obtenerSiguienteEstadoDelPedido()` es una
  ayuda visual: la regla definitiva la aplica el backend al cambiar el estado.
- Las vistas con datos que cambian por acciones de otros perfiles (pedidos, historial,
  panel, reportes, calificaciones) se refrescan cada 8 s mientras hay sesión.
- El selector «Acceso rápido (demo)» inicia sesión con las cuentas de `ACCESOS_DEMO`
  (`datos-iniciales.js`); bórralo para desactivarlo.
- Cada archivo indica en su cabecera de qué otros depende.
- Cada módulo de interfaz expone `representar…()` para dibujar su vista y
  `registrarEventosDe…()` para conectar sus eventos; `aplicacion.js` los llama al iniciar.
- El HTML dinámico se crea clonando `<template>` con `clonarPlantilla()` y
  asignando `textContent` (nunca `innerHTML`), lo que evita inyección de HTML.
- Nombres en español y descriptivos, igual que en el resto del proyecto.
