# Bison Delivery

App de pedidos de la cafetería del campus ITCH II.
Proyecto final de Taller de Bases de Datos (SCA-1025), Prof. Rubén Hernández.

- **Base de datos:** MySQL 8.0.16+ o MariaDB 10.4+, esquema `cafeteria_tec2` (25 tablas)
- **Backend:** Node.js 22.9+ con el driver `mysql2`, API REST en `backend/`
- **Frontend:** HTML, CSS y JavaScript sin frameworks en `frontend/`, servido por el backend

```
database/
  cafeteria_tec2.sql   script limpio: DDL, funciones, SP, triggers, vistas, roles
  seed.sql             datos iniciales (7 productos, 6 usuarios, 4 pedidos de ejemplo)
  consultas_demo.sql   consultas para mostrar cada tema en clase
  instalar.ps1         ejecuta los dos scripts pidiendo la contraseña de root una vez
  PROYE_RUBEN1.txt     transcript original de MySQL Shell (solo referencia)
backend/
  src/servidor.js      servidor HTTP: /api/* y archivos de frontend/
  src/db.js            pools por rol, consultas preparadas y transacciones
  src/rutas/*.js       auth, catálogo, pedidos, usuarios, reportes, diagnóstico
  scripts/             verificar sintaxis, prueba de punta a punta, generar hash
frontend/
  index.html, funciones/*.js, estilos/, recursos/
ENDPOINTS.md           lista de endpoints con ejemplos para la demo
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

Recorre el flujo completo (login, catálogo, pedido rechazado por stock con ROLLBACK, estados por rol, reseñas, desactivar usuario, reportes y privilegios) y marca cada comprobación con ✓ o ✗.

## Cómo cubre cada tema del temario

| Tema | Dónde está |
|------|------------|
| **1. DDL e integridad** | `cafeteria_tec2.sql` sección 1: 25 tablas con PK, FK con `ON DELETE` explícito, `UNIQUE`, `CHECK` (dominio de correo, precio > 0, existencias ≥ 0, calificación 1-5, fechas de entrega en orden, pago con fecha), `DEFAULT`, `NOT NULL` y `ENUM`. |
| **2. DML, joins, subconsultas y vistas** | Sección 3: `v_pedidos_detalle` (JOIN de 11 tablas y subconsulta correlacionada), `v_reporte_*`, `v_productos_sin_ventas` (`NOT EXISTS`), `v_estudiantes_sobre_promedio` (subconsulta en `HAVING`). La API hace los `INSERT`, `UPDATE` y `DELETE` con consultas preparadas. |
| **3. Roles y privilegios** | Sección 4: roles `rol_publico`, `rol_estudiante`, `rol_cafeteria`, `rol_repartidor` y `rol_admin`, y una cuenta `bison_*` por rol. Hay privilegios por columna, como `UPDATE (leida)` y `UPDATE (disponible)`. El estudiante no puede hacer `INSERT` en `pedido`: solo puede ejecutar `sp_crear_pedido`. La API abre la conexión con la cuenta del rol de la sesión y ejecuta `SET ROLE`. La pantalla **Reportes** del admin prueba los privilegios en vivo. |
| **4. Transacciones ACID** | `sp_crear_pedido` usa `SET TRANSACTION ISOLATION LEVEL SERIALIZABLE`, `START TRANSACTION`, `SELECT … FOR UPDATE`, inserta pedido, detalle, entrega y pago, y termina en `COMMIT`. Si algo falla, un `EXIT HANDLER` hace `ROLLBACK` y `RESIGNAL`. `sp_cambiar_estado` usa `READ COMMITTED`. Del lado del cliente, `db.js → transaccion()` (registro, alta de usuario o producto, ajuste de inventario) hace `SET TRANSACTION ISOLATION LEVEL`, `beginTransaction`, `commit` y `rollback`. |
| **5. SQL procedural** | Funciones `fn_calcular_total` y `fn_rol_usuario`. Procedimientos `sp_crear_pedido`, `sp_cambiar_estado`, `sp_asignar_repartidor` y `sp_registrar_resena`. Triggers: `trg_pedido_historial_inicial`, `trg_pedido_valida_transicion`, `trg_pedido_audita_estado` (historial más devolución de inventario al rechazar), `trg_detalle_descuenta_inventario` y `trg_resena_valida_entregado`. |
| **6. Conectividad** | `backend/src/db.js` usa el driver `mysql2`, que en Node.js cumple el papel de JDBC u ODBC: pool de conexiones (`DataSource`), `execute` con `?` (`PreparedStatement`), `CALL` con parámetros `OUT` (`CallableStatement`), y `beginTransaction`, `commit`, `rollback` y nivel de aislamiento (`Connection`). |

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
