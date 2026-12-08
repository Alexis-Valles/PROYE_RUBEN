# Endpoints de la API

Base: `http://localhost:3000/api`. Todas las respuestas son JSON (excepto el CSV).
`GET /api` lista todas las rutas con su nivel de acceso.

**Autenticación:** `POST /auth/login` devuelve un `token`. Envíalo en cada llamada como
`Authorization: Bearer <token>`. El token dura 8 h; si la cuenta se desactiva, deja de servir al instante.

**Errores:** `{ "error": "mensaje", "origen": "..." }`. El `origen` indica qué capa rechazó la operación:

| HTTP | Origen | Ejemplo |
|------|--------|---------|
| 400 | validación, `restricción CHECK`, `llave foránea` | precio 0, calificación 6 |
| 401 | sesión | token vencido o cuenta desactivada |
| 403 | rol de la app o `privilegios del rol de BD` | estudiante creando productos |
| 409 | `regla de negocio en la BD (SIGNAL)`, `restricción UNIQUE`, `llave foránea` | stock insuficiente, transición no permitida |
| 502 | `supabase` | error devuelto por PostgreSQL/Supabase |
| 503 | `conexión a Supabase` | Supabase no configurado o inalcanzable |

Los 502 y 503 de Supabase solo ocurren dentro del bloque `supabase` de `/conectividad` (como `{ "ok": false, "error": "…" }`): MySQL nunca se ve afectado y la ruta responde 200 igual.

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
| GET | `/salud` | público | Versión de MySQL, cuenta (`bison_publico`) y rol activo (`rol_publico`) |
| GET | `/diagnostico/privilegios` | admin | Ejecuta las mismas operaciones con cada cuenta `bison_*` y muestra cuáles permite o niega la BD |
| GET | `/conectividad?categoria=` | público | Ejecuta la misma consulta sobre `v_catalogo` en MySQL (`?`) y en Supabase/PostgreSQL (`$1`) y compara las filas |

```http
GET /api/salud
→ 200 { "ok": true, "version": "8.0.45", "usuario_bd": "bison_publico@localhost", "rol_bd": "`rol_publico`@`%`", "base_datos": "cafeteria_tec2" }

GET /api/conectividad
→ 200 { "mysql":    { "ok": true, "motor": "MySQL", "version": "8.0.45", "usuario": "bison_publico@localhost", "ms": 1,
                      "sql": "SELECT id_producto, nombre, precio FROM v_catalogo WHERE (? IS NULL OR id_categoria = ?) ORDER BY id_producto",
                      "filas": [ { "id_producto": 1, "nombre": "…", "precio": … }, … 7 filas ] },
        "supabase": { "ok": true, "motor": "PostgreSQL (Supabase)", "version": "PostgreSQL 17.12 …", "usuario": "bison_lectura", "ms": 170,
                      "sql": "SELECT id_producto, nombre, precio FROM v_catalogo WHERE ($1::int IS NULL OR id_categoria = $1) ORDER BY id_producto",
                      "filas": [ … 7 filas ] },
        "coinciden": true }

GET /api/conectividad?categoria=2
→ 200 { "mysql": { …, "filas": [ … 1 fila ] }, "supabase": { …, "filas": [ … 1 fila ] }, "coinciden": true }

GET /api/conectividad          (sin variables SUPABASE_*)
→ 200 { "mysql": { "ok": true, … }, "supabase": { "ok": false, "error": "Supabase no está configurado (variables SUPABASE_* en backend/.env)" }, "coinciden": false }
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
| POST | `/pedidos` | estudiante | `CALL sp_crear_pedido` (transacción `SERIALIZABLE`) |
| GET | `/pedidos?estado=` | sesión | Estudiante: los suyos. Cafetería: los de su cafetería. Repartidor: asignados y libres. Admin: todos |
| GET | `/pedidos/:id` | sesión | Pedido con líneas e historial |
| GET | `/pedidos/:id/historial` | sesión | Auditoría (`v_historial_pedido`, llenada por triggers) |
| PATCH | `/pedidos/:id/estado` | cafetería, admin, repartidor | `CALL sp_cambiar_estado`: la BD valida el rol y la transición |
| POST | `/pedidos/:id/asignar` | repartidor | `CALL sp_asignar_repartidor` |
| POST | `/pedidos/:id/resena` | estudiante | `CALL sp_registrar_resena` (1-5, solo entregados) |
| GET | `/repartidor/disponibilidad` | repartidor | Disponibilidad propia |
| PATCH | `/repartidor/disponibilidad` | repartidor | `{ "disponible": true/false }` |
| GET | `/notificaciones` | sesión | Avisos generados por triggers |
| PATCH | `/notificaciones/leidas` | sesión | Marca los avisos como leídos |

```http
POST /api/pedidos              (token de alex)
{ "modalidad": "entrega", "id_ubicacion": 2, "notas": "Sin cebolla",
  "lineas": [ { "id_producto": 2, "cantidad": 2 }, { "id_producto": 6, "cantidad": 1 } ] }
→ 201 { "id_pedido": 5, "estado": "pendiente", "total": 115, "costo_envio": 10,
        "punto_entrega": "Biblioteca · Acceso principal", "resumen_productos": "2 × Burrito de deshebrada, 1 × Café americano", ... }

POST /api/pedidos              (stock insuficiente: Combo Bison tiene 4)
{ "modalidad": "recogida", "lineas": [ { "id_producto": 6, "cantidad": 1 }, { "id_producto": 7, "cantidad": 10 } ] }
→ 409 { "error": "Existencias insuficientes de Combo Bison (quedan 4)", "origen": "regla de negocio en la BD (SIGNAL)" }
   (ROLLBACK: tampoco se descontó el café de la primera línea)

PATCH /api/pedidos/5/estado    (token de elena)
{ "estado": "preparacion" }
→ 200 { "id_pedido": 5, "estado": "preparacion", ... }

POST /api/pedidos/5/asignar    (token de diego)
→ 200 { "id_pedido": 5, "id_repartidor": 2, "repartidor": "Diego Ríos", ... }

PATCH /api/pedidos/5/estado    (token de elena intentando "camino")
{ "estado": "camino" }
→ 409 { "error": "Transición no permitida para cafeteria: listo -> camino", "origen": "regla de negocio en la BD (SIGNAL)" }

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

Antes de la demo: reinstalar MySQL con `database\instalar.ps1` (y opcionalmente `npm run supabase:instalar` y `npm run supabase:probar` dentro de `backend`).

1. **(1 min)** `GET /api/salud` y la tabla de privilegios en **Reportes** como admin: la BD niega a cada rol lo que no le corresponde.
2. **(3 min)** Estudiante (Alex): catálogo, carrito, pedido a domicilio. Luego un pedido de 10 Combo Bison: la BD responde con el SIGNAL y hace ROLLBACK.
3. **(3 min)** Cafetería (Elena): acepta y marca como listo. Intenta "camino" y la BD lo rechaza. Rechaza otro pedido y el inventario regresa.
4. **(2 min)** Repartidor (Diego): acepta la entrega, la pone en camino y la entrega. El pago queda en `pagado`.
5. **(1 min)** Estudiante: califica el pedido. Abre **Historial** (trigger) y la campana de notificaciones.
6. **(2 min)** Admin: desactiva a un usuario y muestra que pierde la sesión. Reportes y CSV.
7. **(1 min)** Conectividad: como admin en **Reportes**, la tarjeta *MySQL y Supabase* ejecuta la misma consulta con `?` y con `$1` y devuelve el mismo resultado. Opcional: correr `npm run supabase:probar` para mostrar los mismos SP y triggers funcionando en PL/pgSQL, o abrir en Supabase el esquema `cafeteria_tec2` (Database → Functions y Triggers).
8. **(2 min)** En MySQL Workbench: `consultas_demo.sql` (vistas, `SHOW TRIGGERS`, `SHOW GRANTS`, transacción manual con ROLLBACK).
