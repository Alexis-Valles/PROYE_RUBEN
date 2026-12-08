-- =====================================================================
--  Bison Delivery · consultas para la demo (PostgreSQL 17 / Supabase)
--  Ejecutar con el usuario dueño (postgres) en el SQL Editor de Supabase o
--  con psql. Cada bloque corresponde a un tema del temario.
--  OJO: varias sentencias fallan a propósito (demuestran restricciones).
--  Ejecútalas una por una; tras un error dentro de BEGIN hay que hacer ROLLBACK.
-- =====================================================================
SET search_path TO cafeteria_tec2;

-- ---------------------------------------------------------------------
-- Tema 1 · DDL e integridad: las restricciones rechazan datos inválidos
-- ---------------------------------------------------------------------
-- Definición de la tabla: columnas, tipos, NOT NULL y DEFAULT
SELECT column_name, data_type, is_nullable, column_default
  FROM information_schema.columns
 WHERE table_schema = 'cafeteria_tec2' AND table_name = 'inventario'
 ORDER BY ordinal_position;

-- Restricciones de la tabla (PK, FK, UNIQUE, CHECK)
SELECT conname, contype, pg_get_constraintdef(oid) AS definicion
  FROM pg_constraint
 WHERE conrelid = 'cafeteria_tec2.inventario'::regclass;

-- CHECK de dominio institucional (falla: 23514)
INSERT INTO usuario (nombres, apellidos, correo, contrasena_hash)
VALUES ('Intruso', 'X', 'intruso@gmail.com', 'scrypt$16384$xxxxxxxxxxxxxxxxxxxxxxxx');

-- CHECK de calificación 1-5 (falla: 23514)
INSERT INTO resena (id_pedido, calificacion) VALUES (1, 7);

-- FK: no se puede borrar un producto que está en pedidos (falla: 23503)
DELETE FROM producto WHERE id_producto = 1;

-- Trigger detalle_antes_insertar: no se agregan líneas a un pedido que ya no está pendiente (falla: P0001)
INSERT INTO detalle_pedido (id_pedido, id_producto, cantidad, precio_unitario) VALUES (1, 6, 1, 0);

-- ---------------------------------------------------------------------
-- Tema 2 · DML, JOIN, subconsultas y vistas
-- ---------------------------------------------------------------------
-- JOIN de varias tablas: pedidos con estudiante, estado y punto de entrega
SELECT p.id_pedido, CONCAT(u.nombres, ' ', u.apellidos) AS estudiante, ep.descripcion AS estado,
       me.nombre AS modalidad, CONCAT(ed.nombre, ' · ', ub.nombre) AS punto, p.total
  FROM pedido p
  JOIN usuario u         ON u.id_usuario = p.id_estudiante
  JOIN estado_pedido ep  ON ep.id_estado = p.id_estado
  JOIN metodo_entrega me ON me.id_metodo_entrega = p.id_metodo_entrega
  LEFT JOIN entrega en   ON en.id_pedido = p.id_pedido
  LEFT JOIN ubicacion ub ON ub.id_ubicacion = en.id_ubicacion
  LEFT JOIN edificio ed  ON ed.id_edificio = ub.id_edificio
 ORDER BY p.id_pedido;

-- Subconsulta: productos más caros que el promedio
SELECT nombre, precio FROM producto WHERE precio > (SELECT AVG(precio) FROM producto) ORDER BY precio DESC;

-- Subconsulta correlacionada: último cambio de estado de cada pedido
SELECT p.id_pedido,
       (SELECT h.fecha_cambio FROM historial_estado_pedido h
         WHERE h.id_pedido = p.id_pedido ORDER BY h.id_historial DESC LIMIT 1) AS ultimo_cambio
  FROM pedido p;

-- Vistas de reportes
SELECT * FROM v_reporte_indicadores;
SELECT * FROM v_reporte_estados;
SELECT * FROM v_reporte_ventas_producto ORDER BY ingresos DESC;
SELECT * FROM v_reporte_repartidores;
SELECT * FROM v_productos_sin_ventas;
SELECT * FROM v_estudiantes_sobre_promedio;
SELECT * FROM v_inventario_bajo;

-- ---------------------------------------------------------------------
-- Tema 3 · Roles y privilegios
-- ---------------------------------------------------------------------
-- Roles de la aplicación y cuentas de conexión que son miembros de cada uno
SELECT r.rolname AS rol, r.rolcanlogin AS puede_login,
       COALESCE(string_agg(m.rolname, ', ' ORDER BY m.rolname), '') AS cuentas_miembro
  FROM pg_roles r
  LEFT JOIN pg_auth_members am ON am.roleid = r.oid
  LEFT JOIN pg_roles m         ON m.oid = am.member
 WHERE r.rolname LIKE 'rol\_%'
 GROUP BY r.rolname, r.rolcanlogin
 ORDER BY r.rolname;

-- Privilegios sobre tablas y vistas de un rol (equivalente a SHOW GRANTS)
SELECT table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privilegios
  FROM information_schema.role_table_grants
 WHERE table_schema = 'cafeteria_tec2' AND grantee = 'rol_estudiante'
 GROUP BY table_name ORDER BY table_name;

SELECT table_name, string_agg(privilege_type, ', ' ORDER BY privilege_type) AS privilegios
  FROM information_schema.role_table_grants
 WHERE table_schema = 'cafeteria_tec2' AND grantee = 'rol_cafeteria'
 GROUP BY table_name ORDER BY table_name;

-- Privilegios por columna (el estudiante solo edita su nombre y teléfono)
SELECT table_name, column_name, privilege_type
  FROM information_schema.column_privileges
 WHERE table_schema = 'cafeteria_tec2' AND grantee = 'rol_estudiante'
   AND table_name IN ('usuario', 'notificacion')
 ORDER BY table_name, column_name, privilege_type;

-- Rutinas que puede ejecutar cada rol (solo sp_crear_pedido para el estudiante; el admin todas)
SELECT grantee, routine_name, routine_type
  FROM information_schema.routine_privileges
 WHERE routine_schema = 'cafeteria_tec2' AND grantee LIKE 'rol\_%'
 ORDER BY grantee, routine_name;

-- Comprobaciones puntuales con funciones de privilegios
SELECT has_table_privilege('rol_estudiante', 'cafeteria_tec2.usuario', 'SELECT')      AS estudiante_lee_usuario,
       has_table_privilege('rol_estudiante', 'cafeteria_tec2.pedido', 'INSERT')       AS estudiante_inserta_pedido,
       has_table_privilege('rol_estudiante', 'cafeteria_tec2.v_catalogo', 'SELECT')   AS estudiante_lee_catalogo,
       has_column_privilege('rol_estudiante', 'cafeteria_tec2.usuario', 'telefono', 'UPDATE') AS estudiante_edita_telefono,
       has_function_privilege('rol_estudiante', 'cafeteria_tec2.sp_crear_pedido(integer, varchar, integer, varchar, text)', 'EXECUTE') AS estudiante_ejecuta_sp;

-- Demostración en vivo con SET ROLE (el dueño asume el rol; RESET ROLE regresa).
-- Si SET ROLE falla por falta de membresía, ejecuta antes: GRANT rol_estudiante TO CURRENT_USER;
-- o conéctate directamente como bison_estudiante.
BEGIN;
SET LOCAL ROLE rol_estudiante;
SELECT * FROM v_catalogo LIMIT 3;                       -- permitido
SELECT * FROM usuario;                                  -- ERROR 42501: permiso denegado
ROLLBACK;

BEGIN;
SET LOCAL ROLE rol_estudiante;
INSERT INTO pedido (id_estudiante, id_cafeteria, id_estado, id_metodo_entrega)
VALUES (1, 1, 1, 1);                                    -- ERROR 42501: INSERT directo denegado
ROLLBACK;

-- Con la cuenta de conexión real (psql "…" como bison_estudiante) es lo mismo:
--   SELECT current_user;                                -- bison_estudiante
--   CALL sp_crear_pedido(1, 'recogida', NULL, NULL, '[{"id_producto":6,"cantidad":1}]', NULL, NULL);  -- permitido (vía SP SECURITY DEFINER)

-- ---------------------------------------------------------------------
-- Tema 4 · Transacciones ACID
-- ---------------------------------------------------------------------
-- a) Rollback atómico: la segunda línea excede el stock, así que tampoco
--    se descuenta el café de la primera línea (la excepción aborta la transacción).
SELECT id_producto, existencias FROM inventario WHERE id_producto IN (6, 7);
BEGIN ISOLATION LEVEL SERIALIZABLE;
CALL sp_crear_pedido(1, 'entrega', 1, NULL, '[{"id_producto":6,"cantidad":1},{"id_producto":7,"cantidad":99}]', NULL, NULL);  -- ERROR P0001
ROLLBACK;
SELECT id_producto, existencias FROM inventario WHERE id_producto IN (6, 7);  -- sin cambios

-- b) Transacción manual con nivel de aislamiento explícito
BEGIN ISOLATION LEVEL REPEATABLE READ;
  UPDATE inventario SET existencias = existencias + 10 WHERE id_producto = 7;
  SELECT existencias FROM inventario WHERE id_producto = 7;
ROLLBACK;
SELECT existencias FROM inventario WHERE id_producto = 7;        -- volvió al valor anterior

-- c) Concurrencia (dos sesiones):
--    T1: BEGIN ISOLATION LEVEL SERIALIZABLE;
--        SELECT existencias FROM inventario WHERE id_producto = 7 FOR UPDATE;
--    T2: BEGIN ISOLATION LEVEL SERIALIZABLE;
--        CALL sp_crear_pedido(5, 'recogida', NULL, NULL, '[{"id_producto":7,"cantidad":1}]', NULL, NULL);
--        -> T2 espera hasta que T1 haga COMMIT o ROLLBACK; si T1 modificó el
--           stock, T2 puede fallar con SQLSTATE 40001 (reintentar la transacción).

-- ---------------------------------------------------------------------
-- Tema 5 · SQL procedural: 7 triggers, 2 funciones y 1 procedimiento
-- ---------------------------------------------------------------------
-- Conteo (devuelve 7, 2 y 1)
SELECT (SELECT count(*) FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE n.nspname = 'cafeteria_tec2' AND NOT t.tgisinternal) AS triggers,
       (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'cafeteria_tec2' AND p.prokind = 'f' AND p.prorettype <> 'trigger'::regtype) AS funciones,
       (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'cafeteria_tec2' AND p.prokind = 'p') AS procedimientos;

-- Rutinas del esquema (las 6 con tipo de retorno trigger pertenecen a los triggers)
SELECT p.proname AS rutina,
       CASE p.prokind WHEN 'p' THEN 'PROCEDURE' WHEN 'f' THEN 'FUNCTION' END AS tipo,
       pg_get_function_result(p.oid) AS devuelve,
       p.prosecdef AS security_definer
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'cafeteria_tec2'
 ORDER BY tipo, rutina;

SELECT c.relname AS tabla, t.tgname AS trigger, pg_get_triggerdef(t.oid) AS definicion
  FROM pg_trigger t
  JOIN pg_class c ON c.oid = t.tgrelid
  JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'cafeteria_tec2' AND NOT t.tgisinternal
 ORDER BY c.relname, t.tgname;

-- Funciones: total recalculado (pedido 1 = 175, pedido 4 = 130) y minutos de espera (pedido 4 = 25)
SELECT id_pedido, total, fn_total_pedido(id_pedido) AS total_recalculado,
       minutos_estimados, fn_minutos_espera(id_pedido) AS minutos_recalculados
  FROM pedido ORDER BY id_pedido;

-- Procedimiento y triggers en una transacción con ROLLBACK final (no deja datos).
-- Los OUT del CALL regresan como una fila (p_id_pedido, p_total).
BEGIN ISOLATION LEVEL SERIALIZABLE;
CALL sp_crear_pedido(1, 'entrega', 3, 'Demo en vivo', '[{"id_producto":5,"cantidad":1}]', NULL, NULL);

-- pedido_antes_insertar: nace pendiente; detalle_antes_insertar: el precio es el del producto
SELECT p.id_pedido, ep.nombre AS estado, p.total, p.minutos_estimados
  FROM pedido p JOIN estado_pedido ep ON ep.id_estado = p.id_estado
 WHERE p.id_pedido = (SELECT MAX(id_pedido) FROM pedido);
SELECT id_producto, cantidad, precio_unitario FROM detalle_pedido
 WHERE id_pedido = (SELECT MAX(id_pedido) FROM pedido);

-- inventario_antes_actualizar: el descuento actualizó fecha_actualizacion
SELECT id_producto, existencias, fecha_actualizacion FROM inventario WHERE id_producto = 5;
SELECT * FROM movimiento_inventario ORDER BY id_movimiento DESC LIMIT 3;
SELECT * FROM v_historial_pedido WHERE id_pedido = (SELECT MAX(id_pedido) FROM pedido);

-- Mientras está pendiente se puede modificar una línea (detalle_antes_actualizar)...
UPDATE detalle_pedido SET cantidad = 2 WHERE id_pedido = (SELECT MAX(id_pedido) FROM pedido);
-- ...pero si el pedido pasa a preparación, ya no (falla: Solo se modifican pedidos pendientes)
UPDATE pedido SET id_estado = (SELECT id_estado FROM estado_pedido WHERE nombre = 'preparacion')
 WHERE id_pedido = (SELECT MAX(id_pedido) FROM pedido);
DELETE FROM detalle_pedido WHERE id_pedido = (SELECT MAX(id_pedido) FROM pedido);
ROLLBACK;
