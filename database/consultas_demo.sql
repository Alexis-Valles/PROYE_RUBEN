-- =====================================================================
--  Bison Delivery · consultas para la demo (ejecutar como root o bison_admin)
--  Cada bloque corresponde a un tema del temario.
--  OJO: varias sentencias fallan a propósito (demuestran restricciones).
--  Ejecútalas una por una en Workbench, o todo con:  mysql -u root -p --force < consultas_demo.sql
-- =====================================================================
USE cafeteria_tec2;

-- ---------------------------------------------------------------------
-- Tema 1 · DDL e integridad: las restricciones rechazan datos inválidos
-- ---------------------------------------------------------------------
SHOW CREATE TABLE inventario;

-- CHECK de dominio institucional (falla)
INSERT INTO usuario (nombres, apellidos, correo, contrasena_hash)
VALUES ('Intruso', 'X', 'intruso@gmail.com', 'scrypt$16384$xxxxxxxxxxxxxxxxxxxxxxxx');

-- CHECK de calificación 1-5 (falla)
INSERT INTO resena (id_pedido, calificacion) VALUES (1, 7);

-- FK: no se puede borrar un producto que está en pedidos (falla)
DELETE FROM producto WHERE id_producto = 1;

-- Trigger: la máquina de estados no permite saltos (falla)
UPDATE pedido SET id_estado = (SELECT id_estado FROM estado_pedido WHERE nombre = 'entregado') WHERE id_pedido = 4;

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
SHOW GRANTS FOR rol_estudiante;
SHOW GRANTS FOR rol_cafeteria;
SHOW GRANTS FOR 'bison_estudiante'@'localhost';
-- En otra terminal:  mysql -u bison_estudiante -p cafeteria_tec2
--   SET ROLE rol_estudiante;
--   SELECT * FROM usuario;                  -- ERROR 1142: SELECT denegado
--   INSERT INTO pedido (...) VALUES (...);  -- ERROR 1142: INSERT denegado
--   SELECT * FROM v_catalogo;               -- permitido
--   CALL sp_crear_pedido(1, 'recogida', NULL, NULL, '[{"id_producto":6,"cantidad":1}]', @id, @total);  -- permitido (vía SP)

-- ---------------------------------------------------------------------
-- Tema 4 · Transacciones ACID
-- ---------------------------------------------------------------------
-- a) ROLLBACK automático dentro del SP: la segunda línea excede el stock,
--    así que tampoco se descuenta el café de la primera línea.
SELECT existencias FROM inventario WHERE id_producto IN (6, 7);
CALL sp_crear_pedido(1, 'entrega', 1, NULL, '[{"id_producto":6,"cantidad":1},{"id_producto":7,"cantidad":99}]', @id, @total);
SELECT existencias FROM inventario WHERE id_producto IN (6, 7);  -- sin cambios

-- b) Transacción manual con nivel de aislamiento explícito
SET TRANSACTION ISOLATION LEVEL REPEATABLE READ;
START TRANSACTION;
  UPDATE inventario SET existencias = existencias + 10 WHERE id_producto = 7;
  SELECT existencias FROM inventario WHERE id_producto = 7;
ROLLBACK;
SELECT existencias FROM inventario WHERE id_producto = 7;        -- volvió al valor anterior

-- c) Concurrencia (dos terminales):
--    T1: SET TRANSACTION ISOLATION LEVEL SERIALIZABLE; START TRANSACTION;
--        SELECT existencias FROM inventario WHERE id_producto = 7 FOR UPDATE;
--    T2: CALL sp_crear_pedido(5, 'recogida', NULL, NULL, '[{"id_producto":7,"cantidad":1}]', @id, @t);
--        -> T2 espera hasta que T1 haga COMMIT o ROLLBACK

-- ---------------------------------------------------------------------
-- Tema 5 · SQL procedural
-- ---------------------------------------------------------------------
SHOW PROCEDURE STATUS WHERE Db = 'cafeteria_tec2';
SHOW FUNCTION STATUS WHERE Db = 'cafeteria_tec2';
SHOW TRIGGERS FROM cafeteria_tec2;

SELECT id_pedido, total, fn_calcular_total(id_pedido) AS total_recalculado FROM pedido;
SELECT id_usuario, correo, fn_rol_usuario(id_usuario) AS rol FROM usuario;

-- Flujo completo con SP: crear, avanzar (cafetería), asignar y entregar (repartidor)
CALL sp_crear_pedido(1, 'entrega', 3, 'Demo en vivo', '[{"id_producto":5,"cantidad":1}]', @id, @total);
SELECT @id AS pedido, @total AS total;
CALL sp_cambiar_estado(@id, 'preparacion', 3);
CALL sp_asignar_repartidor(@id, 2);
CALL sp_cambiar_estado(@id, 'listo', 3);
CALL sp_cambiar_estado(@id, 'camino', 3);       -- falla: solo el repartidor asignado
CALL sp_cambiar_estado(@id, 'camino', 2);
CALL sp_cambiar_estado(@id, 'entregado', 2);

-- Auditoría generada por triggers
SELECT * FROM v_historial_pedido WHERE id_pedido = @id;
SELECT * FROM movimiento_inventario ORDER BY id_movimiento DESC LIMIT 5;
SELECT * FROM notificacion WHERE id_pedido = @id;
