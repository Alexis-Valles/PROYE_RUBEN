# Bison Delivery

App de pedidos de la cafetería del campus ITCH II.
Proyecto final de Taller de Bases de Datos (SCA-1025), Prof. Rubén Hernández.

- **Base de datos:** Supabase (PostgreSQL 17), esquema `cafeteria_tec2` (25 tablas, 13 vistas)
- **Backend:** Node.js 22.9+ con el driver `pg`, API REST en `backend/`
- **Frontend:** HTML, CSS y JavaScript sin frameworks en `frontend/`, servido por el backend

```
database/
  cafeteria_tec2.sql   DDL (25 tablas con restricciones), fn_rol_usuario y vistas
  seed.sql             datos iniciales (7 productos, 6 usuarios, 4 pedidos de ejemplo)
  procedural.sql       fn_calcular_total, 4 procedimientos y 5 triggers (PL/pgSQL)
  roles.sql            roles rol_* y privilegios (GRANT) por rol
  consultas_demo.sql   consultas para mostrar cada tema en clase
  PROYE_RUBEN1.txt     transcript original de MySQL Shell (solo referencia)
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

> Historia: el proyecto empezó en MySQL y se migró por completo a Supabase (PostgreSQL). Los mismos
> objetos se portaron a PostgreSQL: `AUTO_INCREMENT` → `IDENTITY`, `ENUM` → `VARCHAR` + `CHECK`,
> `SIGNAL` → `RAISE EXCEPTION`, `SET ROLE` → cuentas de conexión miembros de cada rol, y los SP pasaron
> a `SECURITY DEFINER`. El transcript `PROYE_RUBEN1.txt` conserva el origen.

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

`npm run bd:instalar` ejecuta en una sola transacción `cafeteria_tec2.sql`, `seed.sql`, `procedural.sql` y `roles.sql`, en ese orden. `procedural.sql` va después del seed porque el seed ya inserta a mano el historial y los movimientos de inventario: si los triggers existieran antes, se duplicarían. Después crea o actualiza las 5 cuentas `bison_*` y, para cada `DB_PASS_*` que falte en el entorno, genera una contraseña aleatoria y la añade al final de `backend/.env` (imprime `contraseña generada para bison_x y guardada en backend/.env`). Al terminar muestra el resumen de tablas, vistas, rutinas, triggers, roles y cuentas. Trabaja solo en el esquema `cafeteria_tec2`: no toca `public`.

Es re-ejecutable: `DROP SCHEMA cafeteria_tec2 CASCADE` y vuelve a crear todo, así que la BD regresa al estado del seed (útil para reiniciar antes de la demo).

`npm run bd:probar` ejecuta 10 pruebas contra la BD instalada: función de total, `sp_crear_pedido` con sus triggers, stock insuficiente, cambio de estado y actor, transición inválida, devolución de inventario, reseñas, asignación de repartidor y privilegios de `bison_estudiante`. Cada prueba termina en `ROLLBACK` y no deja datos.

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
| `rol_estudiante` | `SELECT` en `v_catalogo`, `v_pedidos_detalle`, `v_historial_pedido`, `detalle_pedido`, `notificacion` y tablas de campus. `UPDATE (leida)` en `notificacion`; `UPDATE (nombres, apellidos, telefono)` en `usuario`. `EXECUTE` en `sp_crear_pedido`, `sp_registrar_resena` y `fn_calcular_total`. Sin `INSERT` en `pedido`. |
| `rol_cafeteria` | CRUD en `producto`, `categoria` y `opcion_producto`; `SELECT`, `INSERT` y `UPDATE` en `inventario`; `SELECT` e `INSERT` en `movimiento_inventario`. `SELECT` en las vistas de pedidos y de reportes. `EXECUTE` en `sp_cambiar_estado`. Mismos privilegios por columna que el estudiante. |
| `rol_repartidor` | `SELECT` en `v_pedidos_detalle`, `v_historial_pedido`, `detalle_pedido`, `repartidor` y `notificacion`. `UPDATE (disponible)` en `repartidor`. `EXECUTE` en `sp_asignar_repartidor` y `sp_cambiar_estado`. |
| `rol_admin` | `ALL` en todas las tablas y secuencias del esquema y `EXECUTE` en todas las rutinas (sin `CREATE` sobre el esquema). |

Todos los roles tienen `USAGE` en el esquema, y `PUBLIC` no puede ejecutar ninguna rutina.

**Por qué `SECURITY DEFINER`:** las funciones y procedimientos de PostgreSQL se ejecutan por defecto con los privilegios de quien los llama (en MySQL corrían con los del definidor). Los 4 procedimientos, `fn_calcular_total`, `fn_rol_usuario` y las funciones de los triggers se declaran `SECURITY DEFINER` con `SET search_path = cafeteria_tec2`. Así el estudiante no necesita `INSERT` en `pedido` y solo puede escribir con `CALL sp_crear_pedido`. `fn_rol_usuario` también lo es porque PostgreSQL comprueba el `EXECUTE` de una función usada dentro de una vista con el usuario que consulta, no con el dueño de la vista.

## Conectividad y transacciones desde la API

- Un `pg.Pool` por perfil (máximo 2 conexiones cada uno, por los pocos cupos del session pooler), con TLS y `search_path` fijado en cada conexión. El usuario llega al pooler como `bison_x.<SUPABASE_TENANT>`.
- `NUMERIC` y `BIGINT` se convierten a número, y `TIMESTAMP` a texto `AAAA-MM-DD HH:MM:SS`.
- `transaccion(perfil, nivel, trabajo)` hace `BEGIN ISOLATION LEVEL <nivel>`, `COMMIT` y, si algo falla, `ROLLBACK`.
- **Niveles:** `sp_crear_pedido` se llama en `SERIALIZABLE`; `sp_cambiar_estado` y las altas, ediciones y ajustes de inventario en `READ COMMITTED`.
- **Reintento:** en `SERIALIZABLE`, PostgreSQL puede abortar con SQLSTATE `40001` en vez de esperar; `transaccion()` repite el trabajo hasta 3 veces y, si sigue fallando, responde 409.
- Los parámetros `OUT` de los procedimientos se pasan como `NULL`: `CALL sp_crear_pedido(…, NULL, NULL)` devuelve una fila con `p_id_pedido` y `p_total`.

### Errores de la BD → HTTP

| SQLSTATE | HTTP | Significado |
|----------|------|-------------|
| `P0001` | 409 | Regla de negocio (`RAISE EXCEPTION` de un SP o trigger); el mensaje llega tal cual al cliente |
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
| **4. Transacciones ACID** | Cada SP corre dentro de la transacción de quien lo llama: `BEGIN ISOLATION LEVEL SERIALIZABLE; CALL sp_crear_pedido(…); COMMIT;`. `sp_crear_pedido` usa `SELECT … FOR UPDATE`, inserta pedido, detalle, entrega y pago; si algo falla, la excepción aborta la transacción y se revierte todo (incluido lo que hicieron los triggers). `sp_cambiar_estado` usa `READ COMMITTED`. `db.js → transaccion()` hace `BEGIN ISOLATION LEVEL`, `COMMIT` y `ROLLBACK`, y reintenta el `40001` en `SERIALIZABLE`. |
| **5. SQL procedural** | `procedural.sql` (PL/pgSQL): funciones `fn_calcular_total` y `fn_rol_usuario`; procedimientos `sp_crear_pedido`, `sp_cambiar_estado`, `sp_asignar_repartidor` y `sp_registrar_resena`; triggers `trg_pedido_historial_inicial`, `trg_pedido_valida_transicion`, `trg_pedido_audita_estado` (historial más devolución de inventario al rechazar), `trg_detalle_descuenta_inventario` y `trg_resena_valida_entregado`. Los comprueba `npm run bd:probar`. |
| **6. Conectividad** | `backend/src/db.js` usa el driver `pg`, que en Node.js cumple el papel de JDBC u ODBC: `Pool` (≈ `DataSource`), `query` con `$1` (≈ `PreparedStatement`), `CALL` con parámetros `OUT` (≈ `CallableStatement`) y `BEGIN`, `COMMIT`, `ROLLBACK` con nivel de aislamiento (≈ `Connection`). `GET /api/conectividad` muestra motor, versión y la cuenta de BD de cada perfil. |

## Reglas de negocio implementadas

- Solo se aceptan correos `@itchihuahua2.edu.mx`. Lo validan la API y un `CHECK` en la BD. La contraseña se guarda con scrypt y sal.
- El pedido tiene líneas, modalidad entrega o recogida y punto de entrega. El envío cuesta $10 (`metodo_entrega`) y el pago es en efectivo.
- Estados: `pendiente → preparacion → listo → camino → entregado`, más `rechazado`.
  - Cafetería y Admin: pendiente → preparación o rechazado, preparación → listo, y listo → entregado solo si es para recoger.
  - Solo el repartidor asignado: listo → camino → entregado.
  - Lo hace cumplir `sp_cambiar_estado`, y también el trigger `BEFORE UPDATE`, aunque alguien haga el `UPDATE` a mano.
- Al confirmar, el pedido descuenta inventario. Si el stock no alcanza, todo se revierte. Rechazar el pedido devuelve el inventario. Cuando el stock llega a 0, el producto queda como agotado.
- Reseñas de 1 a 5, solo en pedidos entregados y solo por el estudiante dueño.
- El admin activa y desactiva usuarios. Un usuario desactivado pierde la sesión de inmediato.
- Reportes desde vistas y exportación CSV.

## Qué sigue siendo local

El chat de **Mensajes**, los **favoritos** y el **carrito** se guardan en `localStorage`: son preferencias de la interfaz, no datos de negocio.
