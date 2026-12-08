# Database

Esquema `cafeteria_tec2` en Supabase (PostgreSQL 17). Lo instala `npm run bd:instalar` (en `backend/`), que ejecuta en una transacción, en este orden:

1. `cafeteria_tec2.sql`: DDL (25 tablas con PK, FK, UNIQUE, CHECK, DEFAULT), y 13 vistas (el rol de cada usuario se calcula en línea con `CASE WHEN EXISTS`).
2. `seed.sql`: datos iniciales (incluye historial, movimientos y notificaciones ya insertados).
3. `procedural.sql`: 7 triggers (`inventario_antes_actualizar`, `pedido_antes_insertar`, `detalle_antes_insertar`, `detalle_antes_actualizar`, `detalle_antes_eliminar`, `opcion_antes_insertar`, `opcion_antes_eliminar`), 2 funciones (`fn_total_pedido`, `fn_minutos_espera`) y 1 procedimiento (`sp_crear_pedido`), todo `SECURITY DEFINER`; además 6 funciones de trigger. Va después del seed porque `pedido_antes_insertar` forzaría `pendiente` en los pedidos del seed y `detalle_antes_insertar` bloquearía los detalles de pedidos no pendientes.
4. `roles.sql`: roles `rol_*` (sin login) y sus privilegios. Las cuentas `bison_*` con login y sus contraseñas las crea el instalador.

- `consultas_demo.sql`: consultas por tema para la demo; se ejecuta con el usuario administrador (SQL Editor de Supabase o `psql`). Algunas fallan a propósito.
