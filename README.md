# Bison Delivery

App de pedidos de la cafetería del campus ITCH II.
Proyecto final de Taller de Bases de Datos (SCA-1025), Prof. Rubén Hernández.

- **Base de datos:** MySQL 8.0.16+ o MariaDB 10.4+, esquema `cafeteria_tec2` (25 tablas)
- **SGBD adicional:** Supabase (PostgreSQL 17), mismo esquema y datos, de solo lectura (ver [MySQL y Supabase](#mysql-y-supabase))
- **Backend:** Node.js 22.9+ con el driver `mysql2` (y `pg` para Supabase), API REST en `backend/`
- **Frontend:** HTML, CSS y JavaScript sin frameworks en `frontend/`, servido por el backend

```
database/
  cafeteria_tec2.sql   script limpio: DDL, funciones, SP, triggers, vistas, roles
  seed.sql             datos iniciales (7 productos, 6 usuarios, 4 pedidos de ejemplo)
  consultas_demo.sql   consultas para mostrar cada tema en clase
  instalar.ps1         ejecuta los dos scripts pidiendo la contraseña de root una vez
  PROYE_RUBEN1.txt     transcript original de MySQL Shell (solo referencia)
  postgres/
    cafeteria_tec2.sql   versión PostgreSQL: DDL, 25 tablas y 13 vistas (sin roles de aplicación)
    seed.sql             los mismos datos que el seed de MySQL
    procedural.sql       funciones, procedimientos y triggers portados a PL/pgSQL
backend/
  src/servidor.js      servidor HTTP: /api/* y archivos de frontend/
  src/db.js            pools por rol, consultas preparadas y transacciones
  src/supabase.js      pool `pg` hacia Supabase (solo lectura)
  src/rutas/*.js       auth, catálogo, pedidos, usuarios, reportes, diagnóstico, conectividad
  scripts/             verificar sintaxis, prueba de punta a punta, generar hash, instalar-supabase.js, probar-procedural-supabase.js
frontend/
  index.html, funciones/*.js, estilos/, recursos/
ENDPOINTS.md           lista de endpoints con ejemplos para la demo
.github/workflows/
  pages.yml            publica frontend/ en GitHub Pages
```

## Cómo correrlo

### 1. Instalar la base de datos

Necesitas un usuario con permisos para crear bases de datos, usuarios y roles (normalmente `root`).

```powershell
powershell -ExecutionPolicy Bypass -File database\instalar.ps1
```

O a mano, con cualquier cliente (`mysql`, MySQL Workbench, phpMyAdmin con la pestaña SQL):

```powershell
mysql -u root -p --default-character-set=utf8mb4 -e "source database/cafeteria_tec2.sql; source database/seed.sql;"
```

Con XAMPP o MariaDB, pasa la ruta de su cliente:

```powershell
powershell -ExecutionPolicy Bypass -File database\instalar.ps1 -Mysql "C:\xampp\mysql\bin\mysql.exe"
```

> El script hace `DROP DATABASE IF EXISTS cafeteria_tec2` y vuelve a crear los usuarios `bison_*`. Si lo vuelves a correr, la BD regresa al estado del seed, lo cual sirve para reiniciar antes de la demo.

### 2. Arrancar el backend

```powershell
cd backend
npm install
npm run verificar
npm start
```

`npm run verificar` revisa la sintaxis de todos los `.js` (JavaScript no se compila; este es el equivalente). Sin archivo `.env` se usan las contraseñas de `database/cafeteria_tec2.sql`. Si las cambias, copia `.env.example` como `.env` y ajústalo.

Con MySQL 8 en `localhost` se permite pedir la llave pública RSA del servidor (`allowPublicKeyRetrieval`) para autenticar con `caching_sha2_password` sin TLS; se controla con `BD_PERMITIR_LLAVE_PUBLICA` (`true`/`false`).

### 3. Abrir la app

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

### 4. Prueba automática (opcional)

Con el backend corriendo y la BD recién instalada, en otra terminal:

```powershell
cd backend
npm run prueba
```

Recorre el flujo completo (login, catálogo, pedido rechazado por stock con ROLLBACK, estados por rol, reseñas, desactivar usuario, reportes y privilegios) y marca cada comprobación con ✓ o ✗. También consulta `/api/conectividad`; si Supabase no responde lo marca como aviso ⚠, no como fallo.

### GitHub Pages

El workflow `.github/workflows/pages.yml` publica solo la carpeta `frontend/` en cada push a `main` que la toque (o a mano desde la pestaña **Actions → Run workflow**).

Configuración, una sola vez: en el repositorio, **Settings → Pages → Build and deployment → Source: GitHub Actions**. Si queda en "Deploy from a branch", GitHub publica la raíz del repo y solo se ve este README.

GitHub Pages solo sirve archivos estáticos, no puede correr el backend ni MySQL. Desde `*.github.io` la app llama a `http://localhost:3000/api`, así que funciona en la máquina donde esté corriendo `npm start`; en otra, la interfaz carga pero avisa que no hay conexión con la API.

## MySQL y Supabase

| Motor | Papel |
|-------|-------|
| **MySQL 8** | Base principal y fuente de verdad. Toda la lógica del temario (SP, triggers, funciones, roles y privilegios, transacciones) y la app entera usan MySQL. |
| **Supabase (PostgreSQL 17)** | El mismo esquema `cafeteria_tec2` y los mismos datos, solo lectura. Sirve para demostrar la instalación de un segundo SGBD, el mismo SQL procedural en PL/pgSQL (`fn_calcular_total`, los 4 SP y los 5 triggers) y la conectividad con un segundo driver (`pg`). La app no escribe en Supabase y no hay roles de aplicación ni grants por perfil. |

### Configurarlo localmente (opcional)

1. Copia `backend/.env.example` como `backend/.env` y llena las variables `SUPABASE_*`: `SUPABASE_HOST` (Supabase → Connect → Session pooler), `SUPABASE_TENANT`, `SUPABASE_PASS` (contraseña de la cuenta `bison_lectura`) y `SUPABASE_ADMIN_URL` (conexión del usuario `postgres`, solo para instalar). Los demás (`SUPABASE_PORT`, `SUPABASE_DB`, `SUPABASE_SCHEMA`, `SUPABASE_SSL`, `SUPABASE_USER`) traen valor por defecto.

   ```
   SUPABASE_HOST=aws-<n>-<región>.pooler.supabase.com
   SUPABASE_TENANT=<id-del-proyecto>
   SUPABASE_PASS=<contraseña-de-bison_lectura>
   SUPABASE_ADMIN_URL=postgresql://postgres.<id-del-proyecto>:<contraseña-admin>@aws-<n>-<región>.pooler.supabase.com:5432/postgres
   ```

2. Instala el esquema y los datos en Supabase:

   ```powershell
   cd backend
   npm run supabase:instalar
   npm run supabase:probar
   npm start
   ```

   El script ejecuta `database/postgres/cafeteria_tec2.sql`, `seed.sql` y `procedural.sql`, en ese orden y en una sola transacción. `procedural.sql` va al final porque el seed ya inserta a mano el historial y los movimientos de inventario: si los triggers existieran antes, se duplicarían. Además crea o actualiza el rol `bison_lectura` (solo `USAGE` en el esquema y `SELECT`) e imprime los conteos de tablas, rutinas y triggers. Instala en el esquema `cafeteria_tec2` y no toca el esquema `public`.

   `npm run supabase:probar` ejecuta 9 pruebas de las funciones, los SP y los triggers en Supabase: historial inicial, descuento y devolución de inventario, transición inválida, stock insuficiente, actor del cambio de estado, asignación de repartidor y reseñas. Cada prueba termina en `ROLLBACK` y no deja datos.
3. Abre <http://localhost:3000/api/conectividad> o, como admin, **Reportes → Conectividad: MySQL y Supabase**. La tarjeta ejecuta la misma consulta con `?` en MySQL y con `$1` en Supabase y compara el resultado.

Sin variables `SUPABASE_*` la app funciona igual: MySQL responde normal y la tarjeta muestra el error de Supabase.

> `backend/.env` está en `.gitignore`. Nunca subas contraseñas ni la URL de administración al repositorio.

### Diferencias de sintaxis MySQL vs PostgreSQL

| Tema | MySQL | PostgreSQL (Supabase) |
|------|-------|-----------------------|
| Placeholders | `?` (`mysql2`) | `$1`, `$2` (`pg`), con casts como `$1::int` |
| Autonumérico | `AUTO_INCREMENT` | `GENERATED BY DEFAULT AS IDENTITY` |
| Enumerados | `ENUM(...)` | `VARCHAR` + `CHECK (... IN (...))` |
| Fecha y hora | `DATETIME` | `TIMESTAMP` (`DEFAULT LOCALTIMESTAMP`) |
| Tipos numéricos | `DECIMAL`, `TINYINT` | `NUMERIC`, `SMALLINT` |
| Índices | `INDEX` dentro de `CREATE TABLE` | `CREATE INDEX` aparte |
| Concatenar filas | `GROUP_CONCAT(... SEPARATOR)` | `STRING_AGG(..., sep ORDER BY ...)` |
| Solo fecha | `DATE(x)` | `CAST(x AS DATE)` |
| Errores de negocio | `SIGNAL SQLSTATE` | `RAISE EXCEPTION` |
| Aislamiento | `SET TRANSACTION` + `START TRANSACTION` dentro del SP | Lo fija quien llama: `BEGIN ISOLATION LEVEL SERIALIZABLE; CALL sp_crear_pedido(…); COMMIT;` |
| Errores dentro de un SP | `EXIT HANDLER` → `ROLLBACK` + `RESIGNAL` | La excepción aborta la transacción del llamador; no hace falta handler |
| Parámetros `OUT` | `CALL sp(…, @id, @total)` y luego `SELECT @id` | `CALL sp(…, NULL, NULL)` devuelve una fila con los `OUT` |
| Variable de sesión | `@id_usuario_app` | `set_config('bison.id_usuario_app', …, true)` y `current_setting(…, true)` |
| Triggers | El cuerpo va dentro de `CREATE TRIGGER` | Función `RETURNS trigger` + `CREATE TRIGGER … EXECUTE FUNCTION` |
| `UPDATE` con `JOIN` / upsert | `UPDATE a JOIN b` / `ON DUPLICATE KEY UPDATE` | `UPDATE a … FROM b` / `ON CONFLICT (…) DO UPDATE` |
| Permiso de ejecución | Solo quien recibe `EXECUTE` | Las rutinas son de `PUBLIC` por defecto: se hace `REVOKE EXECUTE` de los SP |
| Códigos de error | `errno` (1062, 1452, 1644…) | SQLSTATE (23505, 23503, P0001…) |
| Actualización automática | `ON UPDATE CURRENT_TIMESTAMP` | No existe: `inventario.fecha_actualizacion` no se actualiza sola sin trigger |
| `fn_rol_usuario` | Función almacenada de MySQL | Función SQL pura (la usan 3 vistas) |

### Qué cambió y qué no

- **Cambió:** hay un SGBD adicional, de solo lectura para la app, con el mismo SQL procedural portado a PL/pgSQL (`procedural.sql`, que se comprueba con `npm run supabase:probar`), el endpoint `GET /api/conectividad`, la tarjeta en Reportes del admin, el script `instalar-supabase.js`, la dependencia `pg` y el botón "Contactar cafetería" ya no aparece para el perfil cafetería.
- **No cambió:** el esquema MySQL, los SP, triggers, roles, transacciones, los endpoints existentes y el seed de MySQL.
- Supabase no usa Auth, Realtime, Storage ni Edge Functions: es solo PostgreSQL.

## Cómo cubre cada tema del temario

| Tema | Dónde está |
|------|------------|
| **1. DDL e integridad** | `cafeteria_tec2.sql` sección 1: 25 tablas con PK, FK con `ON DELETE` explícito, `UNIQUE`, `CHECK` (dominio de correo, precio > 0, existencias ≥ 0, calificación 1-5, fechas de entrega en orden, pago con fecha), `DEFAULT`, `NOT NULL` y `ENUM`. El mismo DDL se instaló en un segundo SGBD (PostgreSQL/Supabase, `database/postgres/`) con sus diferencias de sintaxis: `IDENTITY`, `VARCHAR` + `CHECK` en lugar de `ENUM`, `TIMESTAMP`. |
| **2. DML, joins, subconsultas y vistas** | Sección 3: `v_pedidos_detalle` (JOIN de 11 tablas y subconsulta correlacionada), `v_reporte_*`, `v_productos_sin_ventas` (`NOT EXISTS`), `v_estudiantes_sobre_promedio` (subconsulta en `HAVING`). La API hace los `INSERT`, `UPDATE` y `DELETE` con consultas preparadas. |
| **3. Roles y privilegios** | Sección 4: roles `rol_publico`, `rol_estudiante`, `rol_cafeteria`, `rol_repartidor` y `rol_admin`, y una cuenta `bison_*` por rol. Hay privilegios por columna, como `UPDATE (leida)` y `UPDATE (disponible)`. El estudiante no puede hacer `INSERT` en `pedido`: solo puede ejecutar `sp_crear_pedido`. La API abre la conexión con la cuenta del rol de la sesión y ejecuta `SET ROLE`. La pantalla **Reportes** del admin prueba los privilegios en vivo. |
| **4. Transacciones ACID** | `sp_crear_pedido` usa `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE`, `START TRANSACTION`, `SELECT … FOR UPDATE`, inserta pedido, detalle, entrega y pago, y termina en `COMMIT`. Si algo falla, un `EXIT HANDLER` hace `ROLLBACK` y `RESIGNAL`. `sp_cambiar_estado` usa `READ COMMITTED`. Del lado del cliente, `db.js → transaccion()` (registro, alta de usuario o producto, ajuste de inventario) hace `SET TRANSACTION ISOLATION LEVEL`, `beginTransaction`, `commit` y `rollback`. |
| **5. SQL procedural** | Funciones `fn_calcular_total` y `fn_rol_usuario`. Procedimientos `sp_crear_pedido`, `sp_cambiar_estado`, `sp_asignar_repartidor` y `sp_registrar_resena`. Triggers: `trg_pedido_historial_inicial`, `trg_pedido_valida_transicion`, `trg_pedido_audita_estado` (historial más devolución de inventario al rechazar), `trg_detalle_descuenta_inventario` y `trg_resena_valida_entregado`. Los mismos objetos están portados a PL/pgSQL en Supabase (`database/postgres/procedural.sql`) y los comprueba `npm run supabase:probar`. |
| **6. Conectividad** | `backend/src/db.js` usa el driver `mysql2`, que en Node.js cumple el papel de JDBC u ODBC: pool de conexiones (`DataSource`), `execute` con `?` (`PreparedStatement`), `CALL` con parámetros `OUT` (`CallableStatement`), y `beginTransaction`, `commit`, `rollback` y nivel de aislamiento (`Connection`). Un segundo driver, `pg` (`backend/src/supabase.js`), conecta con Supabase: `Pool` (≈ `DataSource`) y `query` con `$1` (≈ `PreparedStatement`). `GET /api/conectividad` ejecuta la misma consulta en ambos motores y compara los resultados. |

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
