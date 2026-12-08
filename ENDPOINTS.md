# Endpoints de la API

Base: `http://localhost:3000/api`. Todas las respuestas son JSON (excepto el CSV).
`GET /api` lista todas las rutas con su nivel de acceso.

**Autenticación:** `POST /auth/login` devuelve un `token`. Envíalo en cada llamada como
`Authorization: Bearer <token>`. El token dura 8 h; si la cuenta se desactiva, deja de servir al instante.

**Errores:** `{ "error": "mensaje", "origen": "..." }`. El `origen` indica qué capa rechazó la operación:

| HTTP | Origen | Ejemplo |
|------|--------|---------|
| 400 | validación, `restricción CHECK`, `restricción NOT NULL`, `longitud de columna`, `llave foránea (referencia inexistente)` | precio 0, calificación 6 |
| 401 | sesión | token vencido o cuenta desactivada |
| 403 | rol de la app o `privilegios del rol de BD` (SQLSTATE 42501) | estudiante creando productos |
| 409 | `regla de negocio` (validada por la API) o `regla de negocio en la BD (RAISE)` (P0001), `restricción UNIQUE`, `llave foránea (registro en uso)`, conflicto de serialización (40001) | stock insuficiente, transición no permitida |
| 503 | `conexión` | Supabase inalcanzable, credenciales inválidas o falta la contraseña de una cuenta `bison_*` |

El mensaje de un `RAISE EXCEPTION` de la BD (SQLSTATE `P0001`) llega al cliente tal cual. Los códigos de PostgreSQL → HTTP están en el [README](README.md#errores-de-la-bd--http).

En PowerShell, los ejemplos se pueden correr así (ajusta el método, la ruta y el cuerpo):

```powershell
$api = "http://localhost:3000/api"
$t = (Invoke-RestMethod "$api/auth/login" -Method Post -ContentType "application/json" -Body '{"correo":"alex@itchihuahua2.edu.mx","contrasena":"Bison2026!"}').token
Invoke-RestMethod "$api/pedidos" -Headers @{ Authorization = "Bearer $t" }
```

---

## Salud y diagnóstico

| Método | Ruta | Acceso | Qué hace |
|--------|------|--------|----------|
| GET | `/salud` | público | Versión de PostgreSQL, cuenta de BD (`bison_publico`), base y esquema |
| GET | `/diagnostico/privilegios` | admin | Ejecuta las mismas operaciones con cada cuenta `bison_*` y muestra cuáles permite o niega la BD (`42501`) |
| GET | `/conectividad?categoria=` | público | Conectividad con Supabase (driver `pg`): motor y versión, `current_user` y `session_user` de cada perfil y una consulta preparada con `$1` sobre `v_catalogo` |

```http
GET /api/salud
→ 200 { "ok": true, "version": "PostgreSQL 17.x …", "usuario_bd": "bison_publico", "base_datos": "postgres", "esquema": "cafeteria_tec2" }

GET /api/conectividad
→ 200 { "ok": true, "motor": "PostgreSQL (Supabase)", "driver": "pg", "version": "PostgreSQL 17.x …",
        "base_datos": "postgres", "esquema": "cafeteria_tec2", "ms": 170,
        "sql": "SELECT id_producto, nombre, precio FROM v_catalogo WHERE ($1::int IS NULL OR id_categoria = $1) ORDER BY id_producto",
        "filas": [ { "id_producto": 1, "nombre": "…", "precio": … }, … 7 filas ],
        "cuentas": [ { "rol_app": "publico", "rol_bd": "rol_publico", "ok": true, "usuario_actual": "bison_publico", "usuario_sesion": "bison_publico" },
                     … estudiante, cafeteria, repartidor y admin ] }

GET /api/conectividad?categoria=2
→ 200 { "ok": true, …, "filas": [ … 1 fila ], "cuentas": [ … ] }

GET /api/conectividad          (Supabase inalcanzable)
→ 200 { "ok": false, "motor": "PostgreSQL (Supabase)", "error": "No hay conexión con Supabase (PostgreSQL).", "filas": [], "cuentas": [ { "ok": false, "error": "…" }, … ] }
```

## Autenticación

| Método | Ruta | Acceso | Qué hace |
|--------|------|--------|----------|
| POST | `/auth/login` | público | Inicia sesión (lee `v_credenciales`, verifica el hash scrypt) |
| POST | `/auth/registro` | público | Registra un estudiante (transacción: `usuario` + `estudiante`) |
| GET | `/auth/yo` | sesión | Datos del usuario de la sesión |
| PATCH | `/auth/yo` | sesión | Cambia el nombre propio (`UPDATE` por columna) |

```http
POST /api/auth/login
{ "correo": "alex@itchihuahua2.edu.mx", "contrasena": "Bison2026!" }
→ 200 { "token": "eyJpZCI6...", "usuario": { "id": 1, "nombre": "Alex Martínez", "correo": "alex@itchihuahua2.edu.mx", "rol": "estudiante" } }

POST /api/auth/login
{ "correo": "alex@gmail.com", "contrasena": "x" }
→ 400 { "error": "Usa tu correo institucional @itchihuahua2.edu.mx" }

POST /api/auth/registro
{ "nombre": "Ana López", "correo": "l23550010@itchihuahua2.edu.mx", "contrasena": "Segura2026" }
→ 201 { "token": "...", "usuario": { "id": 7, "rol": "estudiante", ... } }
```

## Catálogo

| Método | Ruta | Acceso | Qué hace |
|--------|------|--------|----------|
| GET | `/productos?categoria=&q=&solo_disponibles=true` | público | Lista desde `v_catalogo` (incluye existencias) |
| GET | `/productos/:id` | público | Un producto |
| POST | `/productos` | cafetería, admin | Alta: producto + inventario + movimiento de entrada (transacción) |
| PUT | `/productos/:id` | cafetería, admin | Edita datos; si trae `existencias`, registra un ajuste |
| PATCH | `/productos/:id/disponibilidad` | cafetería, admin | Disponible o agotado |
| PATCH | `/productos/:id/inventario` | cafetería, admin | Fija existencias (movimiento tipo `ajuste`) |
| DELETE | `/productos/:id` | cafetería, admin | Elimina; 409 si el producto ya está en pedidos (FK) |
| GET | `/categorias` | público | Lista de categorías |
| POST | `/categorias` | cafetería, admin | Crea una categoría |
| PUT | `/categorias/:id` | cafetería, admin | Renombra |
| DELETE | `/categorias/:id` | cafetería, admin | 409 si tiene productos (FK) |
| GET | `/ubicaciones` | público | Puntos de entrega (edificio · lugar) |
| GET | `/metodos-entrega` | público | Modalidades y su costo de envío |

```http
POST /api/productos            (token de elena)
{ "nombre": "Agua natural", "descripcion": "600 ml", "precio": 15, "id_categoria": 5,
  "minutos_preparacion": 0, "existencias": 24 }
→ 201 { "id_producto": 8, "nombre": "Agua natural", "existencias": 24, "se_puede_pedir": true, ... }

PATCH /api/productos/8/disponibilidad
{ "disponible": false }
→ 200 { "id_producto": 8, "disponible": false }

DELETE /api/productos/1        (ya tiene pedidos)
→ 409 { "error": "El producto aparece en pedidos y no puede eliminarse (FK). Márcalo como agotado.", "origen": "llave foránea" }
```

## Pedidos

| Método | Ruta | Acceso | Qué hace |
|--------|------|--------|----------|
| POST | `/pedidos` | estudiante | `CALL sp_crear_pedido` (transacción `SERIALIZABLE`; reintenta hasta 3 veces si PostgreSQL responde `40001`) |
| GET | `/pedidos?estado=` | sesión | Estudiante: los suyos. Cafetería: los de su cafetería. Repartidor: asignados y libres. Admin: todos |
| GET | `/pedidos/:id` | sesión | Pedido con líneas e historial |
| GET | `/pedidos/:id/historial` | sesión | Auditoría (`v_historial_pedido`, la llena `sp_crear_pedido` y el cambio de estado de la API) |
| PATCH | `/pedidos/:id/estado` | cafetería, admin, repartidor | Transacción `READ COMMITTED`: valida rol, actor y transición; deja historial, avisos, fechas, pago y, si se rechaza, devuelve el inventario |
| POST | `/pedidos/:id/asignar` | repartidor | `UPDATE` condicional en una transacción `READ COMMITTED` (solo si la entrega no tiene repartidor) |
| POST | `/pedidos/:id/resena` | estudiante | Alta o edición de la reseña (1-5, solo pedidos entregados del propio estudiante) |
| GET | `/repartidor/disponibilidad` | repartidor | Disponibilidad propia |
| PATCH | `/repartidor/disponibilidad` | repartidor | `{ "disponible": true/false }` |
| GET | `/notificaciones` | sesión | Avisos generados al crear el pedido y al cambiar de estado o asignar repartidor |
| PATCH | `/notificaciones/leidas` | sesión | Marca los avisos como leídos |

```http
POST /api/pedidos              (token de alex)
{ "modalidad": "entrega", "id_ubicacion": 2, "notas": "Sin cebolla",
  "lineas": [ { "id_producto": 2, "cantidad": 2 }, { "id_producto": 6, "cantidad": 1 } ] }
→ 201 { "id_pedido": 5, "estado": "pendiente", "total": 115, "costo_envio": 10,
        "punto_entrega": "Biblioteca · Acceso principal", "resumen_productos": "2 × Burrito de deshebrada, 1 × Café americano", ... }

POST /api/pedidos              (stock insuficiente: Combo Bison tiene 4)
{ "modalidad": "recogida", "lineas": [ { "id_producto": 6, "cantidad": 1 }, { "id_producto": 7, "cantidad": 10 } ] }
→ 409 { "error": "Existencias insuficientes de Combo Bison (quedan 4)", "origen": "regla de negocio en la BD (RAISE)" }
   (ROLLBACK: tampoco se descontó el café de la primera línea)

PATCH /api/pedidos/5/estado    (token de elena)
{ "estado": "preparacion" }
→ 200 { "id_pedido": 5, "estado": "preparacion", ... }

POST /api/pedidos/5/asignar    (token de diego)
→ 200 { "id_pedido": 5, "id_repartidor": 2, "repartidor": "Diego Ríos", ... }

PATCH /api/pedidos/5/estado    (token de elena intentando "camino")
{ "estado": "camino" }
→ 409 { "error": "Transición no permitida para cafeteria: listo -> camino", "origen": "regla de negocio" }

PATCH /api/pedidos/5/estado    (token de diego, el repartidor asignado)
{ "estado": "camino" }   y luego   { "estado": "entregado" }
→ 200 { "estado": "entregado", "estado_pago": "pagado", ... }

POST /api/pedidos/5/resena     (token de alex)
{ "calificacion": 5, "comentario": "Excelente" }
→ 201 { "calificacion": 5, "resena": "Excelente", ... }

GET /api/pedidos/5/historial
→ 200 [ { "estado": "pendiente", "cambiado_por": "Alex Martínez", "rol": "estudiante", ... },
        { "estado": "preparacion", "cambiado_por": "Elena Torres", "rol": "cafeteria", ... }, ... ]
```

## Usuarios (admin)

| Método | Ruta | Qué hace |
|--------|------|----------|
| GET | `/usuarios?rol=estudiante\|cafeteria\|repartidor\|admin` | Lista desde `v_usuarios` (sin hash) |
| POST | `/usuarios` | Crea un usuario con rol (transacción: `usuario` + tabla de subtipo) |
| PATCH | `/usuarios/:id/activo` | Activa o desactiva una cuenta |

```http
POST /api/usuarios             (token de mariana)
{ "nombre": "Pedro Salas", "correo": "pedro@itchihuahua2.edu.mx", "rol": "repartidor", "contrasena": "Reparto2026" }
→ 201 { "id_usuario": 8, "rol": "repartidor", "activo": true, ... }

PATCH /api/usuarios/8/activo
{ "activo": false }
→ 200 { "id_usuario": 8, "activo": false, ... }
```

## Reportes (cafetería, admin)

| Método | Ruta | Qué hace |
|--------|------|----------|
| GET | `/reportes/resumen` | Indicadores, pedidos por estado, ventas por producto y por día, repartidores, inventario bajo, productos sin ventas y estudiantes sobre el promedio |
| GET | `/reportes/pedidos.csv` | Descarga de pedidos en CSV (UTF-8 con BOM, protegido contra inyección de fórmulas) |

```http
GET /api/reportes/resumen
→ 200 { "indicadores": { "pedidos": 4, "activos": 1, "entregados": 2, "ventas": 225, "calificacion_promedio": 4.5 },
        "estados": [ { "estado": "pendiente", "descripcion": "Por confirmar", "pedidos": 1 }, ... ],
        "ventasProducto": [ ... ], "repartidores": [ ... ], ... }
```

---

## Guion sugerido para la demo (15 min)

Antes de la demo: reinstalar la BD con `npm run bd:instalar` dentro de `backend` (y opcionalmente `npm run bd:probar`).

1. **(1 min)** `GET /api/salud` y la tabla de privilegios en **Reportes** como admin: la BD niega a cada rol lo que no le corresponde.
2. **(3 min)** Estudiante (Alex): catálogo, carrito, pedido a domicilio. Luego un pedido de 10 Combo Bison: `sp_crear_pedido` responde con el `RAISE` y hace ROLLBACK.
3. **(3 min)** Cafetería (Elena): acepta y marca como listo. Intenta "camino" y la BD lo rechaza. Rechaza otro pedido y el inventario regresa.
4. **(2 min)** Repartidor (Diego): acepta la entrega, la pone en camino y la entrega. El pago queda en `pagado`.
5. **(1 min)** Estudiante: califica el pedido. Abre **Historial** y la campana de notificaciones.
6. **(2 min)** Admin: desactiva a un usuario y muestra que pierde la sesión. Reportes y CSV.
7. **(1 min)** Conectividad: como admin en **Reportes**, la tarjeta *Conectividad: Supabase (driver pg)* muestra la cuenta de BD de cada perfil y la consulta preparada con `$1`. Opcional: correr `npm run bd:probar` para mostrar el procedimiento, las funciones y los triggers funcionando, o abrir en Supabase el esquema `cafeteria_tec2` (Database → Functions y Triggers).
8. **(2 min)** En el SQL Editor de Supabase: `consultas_demo.sql` (vistas, objetos procedurales, privilegios con `information_schema` y `has_table_privilege`, transacción manual con ROLLBACK).
