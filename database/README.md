# Database

Esquema `cafeteria_tec2` en Supabase (PostgreSQL 17). Lo instala `npm run bd:instalar` (en `backend/`), que ejecuta en una transacción, en este orden:

1. `cafeteria_tec2.sql`: DDL (25 tablas con PK, FK, UNIQUE, CHECK, DEFAULT), `fn_rol_usuario` y 13 vistas.
2. `seed.sql`: datos iniciales (incluye historial, movimientos y notificaciones ya insertados).
3. `procedural.sql`: `fn_calcular_total`, 4 procedimientos y 5 triggers (PL/pgSQL, `SECURITY DEFINER`). Va después del seed para que los triggers no dupliquen sus filas.
4. `roles.sql`: roles `rol_*` (sin login) y sus privilegios. Las cuentas `bison_*` con login y sus contraseñas las crea el instalador.

- `consultas_demo.sql`: consultas por tema para la demo; se ejecuta con el usuario administrador (SQL Editor de Supabase o `psql`). Algunas fallan a propósito.
- `PROYE_RUBEN1.txt`: transcript original (solo referencia).
