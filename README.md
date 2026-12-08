# Bison Delivery

App de pedidos de la cafetería del campus ITCH II.
Proyecto final de Taller de Bases de Datos (SCA-1025), Prof. Rubén Hernández.

- **Base de datos:** Supabase (PostgreSQL 17), esquema `cafeteria_tec2` (25 tablas, 13 vistas)
- **Backend:** Node.js 22.9+ con el driver `pg`, API REST en `backend/`
- **Frontend:** HTML, CSS y JavaScript sin frameworks en `frontend/`, servido por el backend

```
database/
  cafeteria_tec2.sql   DDL (25 tablas con restricciones) y 13 vistas
  seed.sql             datos iniciales (7 productos, 6 usuarios, 4 pedidos de ejemplo)
  procedural.sql       7 triggers, 2 funciones y 1 procedimiento (PL/pgSQL)
  roles.sql            roles rol_* y privilegios (GRANT) por rol
  consultas_demo.sql   consultas para mostrar cada tema en clase
backend/
  src/servidor.js      servidor HTTP: /api/* y archivos de frontend/
  src/db.js            un pool `pg` por perfil, consultas preparadas y transacciones
  src/errores.js       SQLSTATE de PostgreSQL → código HTTP
  src/rutas/*.js       auth, catálogo, pedidos, usuarios, reportes, diagnóstico, conectividad
  scripts/             instalar-bd.js, probar-procedural.js, prueba de punta a punta, verificar sintaxis, generar hash
frontend/
  index.html, funciones/*.js, estilos/, recursos/
ENDPOINTS.md           lista de endpoints con ejemplos para la demo
```


## Cómo correrlo

Necesitas un proyecto de Supabase y Node.js 22.9 o superior.

### 1. Configurar `backend/.env`

```powershell
cd backend
copy .env.example .env
```

Llena en `backend/.env` las variables de Supabase (Connect → Session pooler):

```
SUPABASE_HOST=aws-<n>-<región>.pooler.supabase.com
SUPABASE_TENANT=<id-del-proyecto>
SUPABASE_ADMIN_URL=postgresql://postgres.<id-del-proyecto>:<contraseña-admin>@aws-<n>-<región>.pooler.supabase.com:5432/postgres
```

`SUPABASE_PORT`, `SUPABASE_DB`, `SUPABASE_SCHEMA` y `SUPABASE_SSL` traen valor por defecto. `SUPABASE_ADMIN_URL` (usuario `postgres`) solo la usan el instalador y las pruebas, nunca la API.

> `backend/.env` está en `.gitignore`. Nunca subas contraseñas ni la URL de administración al repositorio.

### 2. Instalar la base de datos

```powershell
npm install
npm run bd:instalar
npm run bd:probar
```

`npm run bd:instalar` ejecuta en una sola transacción `cafeteria_tec2.sql`, `seed.sql`, `procedural.sql` y `roles.sql`, en ese orden. `procedural.sql` va después del seed porque el trigger `pedido_antes_insertar` forzaría `pendiente` en los pedidos del seed y `detalle_antes_insertar` bloquearía los detalles de los pedidos que ya no están pendientes. Antes del `COMMIT` comprueba que el esquema tenga exactamente 7 triggers, 2 funciones y 1 procedimiento; si no, hace `ROLLBACK`. Después crea o actualiza las 5 cuentas `bison_*` y, para cada `DB_PASS_*` que falte en el entorno, genera una contraseña aleatoria y la añade al final de `backend/.env` (imprime `contraseña generada para bison_x y guardada en backend/.env`). Al terminar muestra el resumen: tablas, vistas, "7 triggers, 2 funciones y 1 procedimiento (más 6 funciones de trigger)", roles y cuentas. Trabaja solo en el esquema `cafeteria_tec2`: no toca `public`.

Es re-ejecutable: `DROP SCHEMA cafeteria_tec2 CASCADE` y vuelve a crear todo, así que la BD regresa al estado del seed (útil para reiniciar antes de la demo).

`npm run bd:probar` ejecuta 10 pruebas contra la BD instalada: `fn_total_pedido`, `sp_crear_pedido` con los triggers de pedido, detalle e inventario, stock insuficiente, `fn_minutos_espera`, los triggers de detalle y de opción (insertar, actualizar y eliminar solo en pedidos pendientes), el conteo 7/2/1 y los privilegios de `bison_estudiante`. Cada prueba termina en `ROLLBACK` y no deja datos.

### 3. Arrancar el backend

```powershell
npm run verificar
npm start
```

`npm run verificar` revisa la sintaxis de todos los `.js` (JavaScript no se compila; este es el equivalente). Si falta la contraseña de alguna cuenta `bison_*`, la API responde 503 con un mensaje claro al usar ese perfil.

### 4. Abrir la app

<http://localhost:3000>

En el menú lateral, **Acceso rápido (demo)** inicia sesión con la cuenta demo de cada perfil. También puedes usar **Mi perfil → Acceso institucional** para iniciar sesión o registrarte.

| Perfil        | Correo                        | Contraseña   |
|---------------|-------------------------------|--------------|
| Estudiante    | `alex@itchihuahua2.edu.mx`    | `Bison2026!` |
| Estudiante    | `sofia@itchihuahua2.edu.mx`   | `Bison2026!` |
| Cafetería     | `elena@itchihuahua2.edu.mx`   | `Bison2026!` |
| Repartidor    | `diego@itchihuahua2.edu.mx`   | `Bison2026!` |
| Repartidor    | `luis@itchihuahua2.edu.mx`    | `Bison2026!` |
| Administrador | `mariana@itchihuahua2.edu.mx` | `Bison2026!` |

### 5. Prueba automática (opcional)

Con el backend corriendo y la BD recién instalada, en otra terminal:

```powershell
cd backend
npm run prueba
```

Recorre el flujo completo (login, catálogo, pedido rechazado por stock con ROLLBACK, estados por rol, reseñas, desactivar usuario, reportes, privilegios y conectividad) y marca cada comprobación con ✓ o ✗.

## Modelo de roles y privilegios

La base tiene 5 roles de grupo sin login (`rol_publico`, `rol_estudiante`, `rol_cafeteria`, `rol_repartidor`, `rol_admin`) y 5 cuentas con login (`bison_publico`, `bison_estudiante`, `bison_cafeteria`, `bison_repartidor`, `bison_admin`), cada una miembro de su rol. `roles.sql` crea los roles y los privilegios; el instalador crea las cuentas y sus contraseñas. La API abre la conexión con la cuenta del perfil del usuario de la sesión (un pool `pg` por perfil), así que la base, y no solo JavaScript, decide qué puede hacer cada uno.

| Rol | Privilegios |
|-----|-------------|
| `rol_publico` | `SELECT` en `v_credenciales`, `v_catalogo`, `categoria`, `ubicacion`, `edificio`, `metodo_entrega`, `cafeteria`. `INSERT` por columna en `usuario` y `INSERT` en `estudiante` (registro). `SELECT (id_usuario)` en `usuario`, necesario para `RETURNING`. |
| `rol_estudiante` | `SELECT` en `v_catalogo`, `v_pedidos_detalle`, `v_historial_pedido`, `detalle_pedido`, `notificacion` y tablas de campus. `UPDATE (leida)` en `notificacion`; `UPDATE (nombres, apellidos, telefono)` en `usuario`. `EXECUTE` en `sp_crear_pedido`. Lectura de sus pedidos y `INSERT`/`UPDATE` por columna en `resena` (reseñas). Sin `INSERT` en `pedido`. |
| `rol_cafeteria` | CRUD en `producto`, `categoria` y `opcion_producto`; `SELECT`, `INSERT` y `UPDATE` en `inventario`; `SELECT` e `INSERT` en `movimiento_inventario`. `SELECT` en las vistas de pedidos y de reportes. Por columna: `UPDATE (id_estado)` en `pedido`, `UPDATE` de fechas en `entrega` y de estado y fecha en `pago`, e `INSERT` en `historial_estado_pedido` y `notificacion` (cambio de estado hecho por la API). Mismos privilegios por columna que el estudiante. |
| `rol_repartidor` | `SELECT` en `v_pedidos_detalle`, `v_historial_pedido`, `detalle_pedido`, `repartidor` y `notificacion`. `UPDATE (disponible)` en `repartidor`. Por columna: `UPDATE (id_estado)` en `pedido`; `UPDATE` en `entrega` (asignación y fechas) y en `pago`; `INSERT` en `historial_estado_pedido` y `notificacion`. |
| `rol_admin` | `ALL` en todas las tablas y secuencias del esquema y `EXECUTE` en todas las rutinas (sin `CREATE` sobre el esquema). |

Todos los roles tienen `USAGE` en el esquema, y `PUBLIC` no puede ejecutar ninguna rutina.

**Por qué `SECURITY DEFINER`:** las funciones y procedimientos de PostgreSQL se ejecutan por defecto con los privilegios de quien los llama. `sp_crear_pedido`, `fn_total_pedido`, `fn_minutos_espera` y las 6 funciones de trigger se declaran `SECURITY DEFINER` con `SET search_path = cafeteria_tec2`: corren con los privilegios de su dueño. Así el estudiante no necesita `INSERT` en `pedido` y solo puede escribir con `CALL sp_crear_pedido`; el procedimiento y los triggers hacen el resto con los privilegios del dueño. Solo `sp_crear_pedido` tiene `EXECUTE` para un rol de aplicación (`rol_estudiante`); `rol_admin` recibe `EXECUTE` en todas las rutinas.

## Conectividad y transacciones desde la API

- Un `pg.Pool` por perfil (máximo 2 conexiones cada uno, por los pocos cupos del session pooler), con TLS y `search_path` fijado en cada conexión. El usuario llega al pooler como `bison_x.<SUPABASE_TENANT>`.
- `NUMERIC` y `BIGINT` se convierten a número, y `TIMESTAMP` a texto `AAAA-MM-DD HH:MM:SS`.
- `transaccion(perfil, nivel, trabajo)` hace `BEGIN ISOLATION LEVEL <nivel>`, `COMMIT` y, si algo falla, `ROLLBACK`.
- **Niveles:** `sp_crear_pedido` se llama en `SERIALIZABLE`; el cambio de estado, la asignación de repartidor, las reseñas y las altas, ediciones y ajustes de inventario van en `READ COMMITTED`.
- **Reintento:** en `SERIALIZABLE`, PostgreSQL puede abortar con SQLSTATE `40001` en vez de esperar; `transaccion()` repite el trabajo hasta 3 veces y, si sigue fallando, responde 409.
- Los parámetros `OUT` de los procedimientos se pasan como `NULL`: `CALL sp_crear_pedido(…, NULL, NULL)` devuelve una fila con `p_id_pedido` y `p_total`.

### Errores de la BD → HTTP

| SQLSTATE | HTTP | Significado |
|----------|------|-------------|
| `P0001` | 409 | Regla de negocio: `RAISE EXCEPTION` del procedimiento o de un trigger, o regla validada por la API (cambio de estado, asignación, reseña); el mensaje llega tal cual al cliente |
| `23505` | 409 | `UNIQUE` |
| `23503` | 409 / 400 | Llave foránea: 409 si se borra algo en uso, 400 si la referencia no existe |
| `23514` | 400 | `CHECK` |
| `23502` | 400 | `NOT NULL` |
| `22001` | 400 | Texto más largo que la columna |
| `42501` | 403 | Privilegios del rol de BD |
| `40001`, `40P01` | 409 | Conflicto de serialización o interbloqueo; reintentar |
| `ECONNREFUSED`, `ENOTFOUND`, `ETIMEDOUT`, `28P01`, `28000`, `3D000` | 503 | Sin conexión, credenciales o base inexistente |

## Cómo cubre cada tema del temario

| Tema | Dónde está |
|------|------------|
| **1. DDL e integridad** | `cafeteria_tec2.sql` sección 1: 25 tablas con PK, `GENERATED BY DEFAULT AS IDENTITY`, FK con `ON DELETE` explícito, `UNIQUE`, `CHECK` (dominio de correo, precio > 0, existencias ≥ 0, calificación 1-5, fechas de entrega en orden, pago con fecha, dominios que antes eran `ENUM`), `DEFAULT` y `NOT NULL`. |
| **2. DML, joins, subconsultas y vistas** | `cafeteria_tec2.sql` sección 3: `v_pedidos_detalle` (JOIN de 11 tablas y subconsulta correlacionada), `v_reporte_*`, `v_productos_sin_ventas` (`NOT EXISTS`), `v_estudiantes_sobre_promedio` (subconsulta en `HAVING`). La API hace los `INSERT`, `UPDATE` y `DELETE` con consultas preparadas. |
| **3. Roles y privilegios** | `roles.sql`: roles `rol_publico`, `rol_estudiante`, `rol_cafeteria`, `rol_repartidor` y `rol_admin` (sin login) y una cuenta `bison_*` por rol, creada por el instalador. Hay privilegios por columna, como `UPDATE (leida)` y `UPDATE (disponible)`. El estudiante no puede hacer `INSERT` en `pedido`: solo puede ejecutar `sp_crear_pedido` (`SECURITY DEFINER`). La API abre la conexión con la cuenta del rol de la sesión. La pantalla **Reportes** del admin prueba los privilegios en vivo (`has_table_privilege` en `consultas_demo.sql`, y la operación real con `42501` si se niega). |
| **4. Transacciones ACID** | `sp_crear_pedido` corre dentro de la transacción de quien lo llama: `BEGIN ISOLATION LEVEL SERIALIZABLE; CALL sp_crear_pedido(…); COMMIT;`. `sp_crear_pedido` usa `SELECT … FOR UPDATE`, inserta pedido, detalle, entrega y pago; si algo falla, la excepción aborta la transacción y se revierte todo (incluido lo que hicieron los triggers). El cambio de estado de la API (`SELECT … FOR UPDATE` del pedido, actualización, historial y avisos) usa `READ COMMITTED`. `db.js → transaccion()` hace `BEGIN ISOLATION LEVEL`, `COMMIT` y `ROLLBACK`, y reintenta el `40001` en `SERIALIZABLE`. |
| **5. SQL procedural** | `procedural.sql` (PL/pgSQL, todo `SECURITY DEFINER`). **7 triggers** (todos `BEFORE ... FOR EACH ROW`): `inventario_antes_actualizar`, `pedido_antes_insertar`, `detalle_antes_insertar`, `detalle_antes_actualizar`, `detalle_antes_eliminar`, `opcion_antes_insertar` y `opcion_antes_eliminar`. **2 funciones**: `fn_total_pedido` y `fn_minutos_espera`. **1 procedimiento**: `sp_crear_pedido`. Los comprueba `npm run bd:probar`. Para verificarlo, pega esto en el SQL Editor de Supabase: `SELECT (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'cafeteria_tec2' AND NOT t.tgisinternal) AS triggers, (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'cafeteria_tec2' AND p.prokind = 'f' AND p.prorettype <> 'trigger'::regtype) AS funciones, (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'cafeteria_tec2' AND p.prokind = 'p') AS procedimientos;` (devuelve 7, 2 y 1). En **Database → Functions** de Supabase aparecen además 6 funciones de trigger (`trg_inventario_fecha`, `trg_pedido_insertar`, `trg_detalle_insertar`, `trg_detalle_modificar`, `trg_opcion_insertar` y `trg_opcion_eliminar`, con tipo de retorno `trigger`): pertenecen a los triggers y no cuentan como funciones. |
| **6. Conectividad** | `backend/src/db.js` usa el driver `pg`, que en Node.js cumple el papel de JDBC u ODBC: `Pool` (≈ `DataSource`), `query` con `$1` (≈ `PreparedStatement`), `CALL` con parámetros `OUT` (≈ `CallableStatement`) y `BEGIN`, `COMMIT`, `ROLLBACK` con nivel de aislamiento (≈ `Connection`). `GET /api/conectividad` muestra motor, versión y la cuenta de BD de cada perfil. |

## Reglas de negocio implementadas

- Solo se aceptan correos `@itchihuahua2.edu.mx`. Lo validan la API y un `CHECK` en la BD. La contraseña se guarda con scrypt y sal.
- El pedido tiene líneas, modalidad entrega o recogida y punto de entrega. El envío cuesta $10 (`metodo_entrega`) y el pago es en efectivo.
- Estados: `pendiente → preparacion → listo → camino → entregado`, más `rechazado`.
  - Cafetería y Admin: pendiente → preparación o rechazado, preparación → listo, y listo → entregado solo si es para recoger.
  - Solo el repartidor asignado: listo → camino → entregado.
  - Lo hace cumplir la API en una transacción (`backend/src/rutas/pedidos.js`) con la regla de rol, actor y transición.
- Al confirmar, el pedido descuenta inventario. Si el stock no alcanza, todo se revierte. Rechazar el pedido devuelve el inventario. Cuando el stock llega a 0, el producto queda como agotado.
- Reseñas de 1 a 5, solo en pedidos entregados y solo por el estudiante dueño.
- El admin activa y desactiva usuarios. Un usuario desactivado pierde la sesión de inmediato.
- Reportes desde vistas y exportación CSV.

## Qué sigue siendo local

El chat de **Mensajes**, los **favoritos** y el **carrito** se guardan en `localStorage`: son preferencias de la interfaz, no datos de negocio.
