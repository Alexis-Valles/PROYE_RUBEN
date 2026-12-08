-- =====================================================================
--  Bison Delivery · SQL procedural de cafeteria_tec2 (PostgreSQL 17 / Supabase)
--  Taller de Bases de Datos SCA-1025 · ITCH II · Tema 5
--
--  Conjunto final: 7 triggers, 2 funciones y 1 procedimiento.
--
--    Triggers (todos BEFORE ... FOR EACH ROW; 6 funciones de trigger):
--      1. inventario_antes_actualizar  BEFORE UPDATE ON inventario
--         -> trg_inventario_fecha(): fecha_actualizacion := LOCALTIMESTAMP
--      2. pedido_antes_insertar        BEFORE INSERT ON pedido
--         -> trg_pedido_insertar(): todo pedido nace 'pendiente'
--      3. detalle_antes_insertar       BEFORE INSERT ON detalle_pedido
--         -> trg_detalle_insertar(): solo pedidos pendientes; precio del producto
--      4. detalle_antes_actualizar     BEFORE UPDATE ON detalle_pedido
--         -> trg_detalle_modificar(): solo pedidos pendientes
--      5. detalle_antes_eliminar       BEFORE DELETE ON detalle_pedido
--         -> trg_detalle_modificar() (compartida con el 4)
--      6. opcion_antes_insertar        BEFORE INSERT ON opcion_detalle_pedido
--         -> trg_opcion_insertar(): solo pedidos pendientes; precio de la opción
--      7. opcion_antes_eliminar        BEFORE DELETE ON opcion_detalle_pedido
--         -> trg_opcion_eliminar(): solo pedidos pendientes
--
--    Funciones (STABLE):
--      fn_total_pedido(p_id_pedido)    subtotal + extras de opciones + envío
--      fn_minutos_espera(p_id_pedido)  tiempo de preparación + cola + entrega
--
--    Procedimiento:
--      sp_crear_pedido(...)            crea pedido, detalle, entrega y pago;
--                                      descuenta inventario y deja el historial inicial
--
--  El cambio de estado, la asignación de repartidor y las reseñas ya no son
--  procedimientos: los hace la API (backend/src/rutas/pedidos.js) con
--  transacciones READ COMMITTED y SQL parametrizado.
--
--  Orden de instalación: DESPUÉS de seed.sql. El trigger 2 forzaría
--  'pendiente' en los pedidos del seed y el trigger 3 bloquearía los detalles
--  de los pedidos que ya no están pendientes. Este archivo es re-ejecutable
--  (CREATE OR REPLACE y DROP TRIGGER IF EXISTS).
--
--  Todas las funciones (también las de trigger) son SECURITY DEFINER con
--  SET search_path = cafeteria_tec2: corren con los privilegios de su dueño,
--  no del rol que las dispara. Así rol_estudiante no necesita INSERT en
--  pedido y solo puede crear pedidos con CALL sp_crear_pedido (ver roles.sql).
--
--  Transacciones: un procedimiento PL/pgSQL no hace ROLLBACK propio; si
--  falla, la excepción aborta la transacción del llamador y deshace todo
--  (lo hecho por el SP y por los triggers que disparó). El cliente abre y
--  cierra la transacción y fija el aislamiento:
--      BEGIN ISOLATION LEVEL SERIALIZABLE;
--      CALL sp_crear_pedido(1, 'entrega', 1, NULL, '[{"id_producto":6,"cantidad":2}]', NULL, NULL);
--      COMMIT;
--  Con SERIALIZABLE, PostgreSQL puede abortar con SQLSTATE 40001: el
--  cliente debe reintentar la transacción.
--
--  Notas de sintaxis:
--    - Reglas de negocio: RAISE EXCEPTION '%', msg USING ERRCODE = 'P0001'
--    - Parámetros OUT: se pasa NULL en esas posiciones del CALL y se
--      obtiene una fila con p_id_pedido y p_total.
--    - Fechas: LOCALTIMESTAMP, la misma convención que los DEFAULT de las tablas.
-- =====================================================================

SET client_min_messages = warning;
SET search_path TO cafeteria_tec2;

-- ---------------------------------------------------------------------
-- TRIGGERS Y SUS FUNCIONES
-- ---------------------------------------------------------------------

-- 1. fecha_actualizacion del inventario se actualiza sola
CREATE OR REPLACE FUNCTION trg_inventario_fecha()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = cafeteria_tec2
AS $$
BEGIN
  NEW.fecha_actualizacion := LOCALTIMESTAMP;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS inventario_antes_actualizar ON inventario;
CREATE TRIGGER inventario_antes_actualizar
BEFORE UPDATE ON inventario
FOR EACH ROW EXECUTE FUNCTION trg_inventario_fecha();

-- 2. Todo pedido nuevo nace 'pendiente', sin importar lo que traiga el INSERT
CREATE OR REPLACE FUNCTION trg_pedido_insertar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = cafeteria_tec2
AS $$
BEGIN
  NEW.id_estado := (SELECT id_estado FROM estado_pedido WHERE nombre = 'pendiente');
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS pedido_antes_insertar ON pedido;
CREATE TRIGGER pedido_antes_insertar
BEFORE INSERT ON pedido
FOR EACH ROW EXECUTE FUNCTION trg_pedido_insertar();

-- 3. Solo se agregan líneas a pedidos pendientes; el precio es el del producto
CREATE OR REPLACE FUNCTION trg_detalle_insertar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = cafeteria_tec2
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pedido o JOIN estado_pedido s ON s.id_estado = o.id_estado
                  WHERE o.id_pedido = NEW.id_pedido AND s.nombre = 'pendiente') THEN
    RAISE EXCEPTION '%', 'Solo se modifican pedidos pendientes' USING ERRCODE = 'P0001';
  END IF;
  NEW.precio_unitario := (SELECT precio FROM producto WHERE id_producto = NEW.id_producto);
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS detalle_antes_insertar ON detalle_pedido;
CREATE TRIGGER detalle_antes_insertar
BEFORE INSERT ON detalle_pedido
FOR EACH ROW EXECUTE FUNCTION trg_detalle_insertar();

-- 4 y 5. Las líneas solo se modifican o eliminan mientras el pedido está pendiente
CREATE OR REPLACE FUNCTION trg_detalle_modificar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = cafeteria_tec2
AS $$
BEGIN
  -- Si el pedido ya no existe, es un borrado en cascada y se permite
  IF EXISTS (SELECT 1 FROM pedido WHERE id_pedido = OLD.id_pedido)
     AND NOT EXISTS (SELECT 1 FROM pedido o JOIN estado_pedido s ON s.id_estado = o.id_estado
                      WHERE o.id_pedido = OLD.id_pedido AND s.nombre = 'pendiente') THEN
    RAISE EXCEPTION '%', 'Solo se modifican pedidos pendientes' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS detalle_antes_actualizar ON detalle_pedido;
CREATE TRIGGER detalle_antes_actualizar
BEFORE UPDATE ON detalle_pedido
FOR EACH ROW EXECUTE FUNCTION trg_detalle_modificar();

DROP TRIGGER IF EXISTS detalle_antes_eliminar ON detalle_pedido;
CREATE TRIGGER detalle_antes_eliminar
BEFORE DELETE ON detalle_pedido
FOR EACH ROW EXECUTE FUNCTION trg_detalle_modificar();

-- 6. Las opciones solo se agregan a líneas de pedidos pendientes; el extra es el de la opción
CREATE OR REPLACE FUNCTION trg_opcion_insertar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = cafeteria_tec2
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM detalle_pedido d
                   JOIN pedido o ON o.id_pedido = d.id_pedido
                   JOIN estado_pedido s ON s.id_estado = o.id_estado
                  WHERE d.id_detalle = NEW.id_detalle AND s.nombre = 'pendiente') THEN
    RAISE EXCEPTION '%', 'Solo se modifican pedidos pendientes' USING ERRCODE = 'P0001';
  END IF;
  NEW.precio_extra := (SELECT precio_extra FROM opcion_producto WHERE id_opcion = NEW.id_opcion);
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS opcion_antes_insertar ON opcion_detalle_pedido;
CREATE TRIGGER opcion_antes_insertar
BEFORE INSERT ON opcion_detalle_pedido
FOR EACH ROW EXECUTE FUNCTION trg_opcion_insertar();

-- 7. Las opciones solo se eliminan de pedidos pendientes
CREATE OR REPLACE FUNCTION trg_opcion_eliminar()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = cafeteria_tec2
AS $$
BEGIN
  -- Si la línea ya no existe, es un borrado en cascada y se permite
  IF EXISTS (SELECT 1 FROM detalle_pedido WHERE id_detalle = OLD.id_detalle)
     AND NOT EXISTS (SELECT 1 FROM detalle_pedido d
                       JOIN pedido o ON o.id_pedido = d.id_pedido
                       JOIN estado_pedido s ON s.id_estado = o.id_estado
                      WHERE d.id_detalle = OLD.id_detalle AND s.nombre = 'pendiente') THEN
    RAISE EXCEPTION '%', 'Solo se modifican pedidos pendientes' USING ERRCODE = 'P0001';
  END IF;
  RETURN OLD;
END
$$;

DROP TRIGGER IF EXISTS opcion_antes_eliminar ON opcion_detalle_pedido;
CREATE TRIGGER opcion_antes_eliminar
BEFORE DELETE ON opcion_detalle_pedido
FOR EACH ROW EXECUTE FUNCTION trg_opcion_eliminar();

-- ---------------------------------------------------------------------
-- FUNCIONES
-- ---------------------------------------------------------------------

-- fn_total_pedido: subtotal de líneas + extras de opciones + envío
CREATE OR REPLACE FUNCTION fn_total_pedido(p_id_pedido integer)
RETURNS numeric(10,2)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = cafeteria_tec2
AS $$
DECLARE
  v_subtotal numeric(10,2) := 0;
  v_extras   numeric(10,2) := 0;
  v_envio    numeric(10,2) := 0;
BEGIN
  v_subtotal := (SELECT COALESCE(SUM(d.cantidad * d.precio_unitario), 0)
                   FROM detalle_pedido d
                  WHERE d.id_pedido = p_id_pedido);

  v_extras := (SELECT COALESCE(SUM(o.precio_extra * d.cantidad), 0)
                 FROM opcion_detalle_pedido o
                 JOIN detalle_pedido d ON d.id_detalle = o.id_detalle
                WHERE d.id_pedido = p_id_pedido);

  v_envio := (SELECT me.costo_envio
                FROM pedido p
                JOIN metodo_entrega me ON me.id_metodo_entrega = p.id_metodo_entrega
               WHERE p.id_pedido = p_id_pedido);

  RETURN v_subtotal + v_extras + COALESCE(v_envio, 0);
END
$$;

-- fn_minutos_espera: el producto más tardado + 3 min por cada pedido anterior
-- de la misma cafetería que sigue pendiente o en preparación + 10 si es entrega
CREATE OR REPLACE FUNCTION fn_minutos_espera(p_id_pedido integer)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = cafeteria_tec2
AS $$
DECLARE
  v_preparacion integer;
  v_cola        integer;
  v_entrega     integer;
BEGIN
  v_preparacion := (SELECT COALESCE(MAX(p.minutos_preparacion), 0)
                      FROM detalle_pedido d
                      JOIN producto p ON p.id_producto = d.id_producto
                     WHERE d.id_pedido = p_id_pedido);

  v_cola := (SELECT COUNT(*)
               FROM pedido o
               JOIN estado_pedido s ON s.id_estado = o.id_estado
              WHERE s.nombre IN ('pendiente', 'preparacion')
                AND o.id_pedido < p_id_pedido
                AND o.id_cafeteria = (SELECT id_cafeteria FROM pedido WHERE id_pedido = p_id_pedido));

  v_entrega := (SELECT CASE WHEN me.nombre = 'entrega' THEN 10 ELSE 0 END
                  FROM pedido o
                  JOIN metodo_entrega me ON me.id_metodo_entrega = o.id_metodo_entrega
                 WHERE o.id_pedido = p_id_pedido);

  RETURN v_preparacion + 3 * v_cola + COALESCE(v_entrega, 0);
END
$$;

-- ---------------------------------------------------------------------
-- PROCEDIMIENTO sp_crear_pedido: crea pedido + detalle + entrega + pago,
--   descuenta el inventario, deja el historial inicial y calcula total y
--   minutos con fn_total_pedido y fn_minutos_espera.
--   Llamar con: BEGIN ISOLATION LEVEL SERIALIZABLE; CALL ...; COMMIT;
--   (dos estudiantes pidiendo la última unidad no leen el mismo stock).
--   Cualquier error (stock insuficiente, CHECK, FK...) aborta la
--   transacción del llamador => ROLLBACK de todo.
--   p_lineas: JSON '[{"id_producto":1,"cantidad":2}, ...]'
--   CALL sp_crear_pedido(..., NULL, NULL) devuelve p_id_pedido y p_total.
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_crear_pedido(
  IN  p_id_estudiante integer,
  IN  p_modalidad     varchar,
  IN  p_id_ubicacion  integer,
  IN  p_notas         varchar,
  IN  p_lineas        text,
  OUT p_id_pedido     integer,
  OUT p_total         numeric(10,2)
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = cafeteria_tec2
AS $$
DECLARE
  v_lineas             jsonb;
  v_i                  integer := 0;
  v_n                  integer := 0;
  v_texto              text;
  v_id_producto        integer;
  v_cantidad           integer;
  v_nombre             varchar(100);
  v_precio             numeric(8,2);
  v_disponible         boolean;
  v_existencias        integer;
  v_cafeteria_producto integer;
  v_id_cafeteria       integer;
  v_id_metodo_entrega  integer;
  v_id_metodo_pago     integer;
  v_id_pendiente       integer;
  v_mensaje            varchar(255);
BEGIN
  -- Validaciones previas (no tocan datos)
  BEGIN
    v_lineas := p_lineas::jsonb;
  EXCEPTION WHEN OTHERS THEN
    v_lineas := NULL;   -- texto que no es JSON válido
  END;
  v_n := CASE WHEN jsonb_typeof(v_lineas) = 'array' THEN jsonb_array_length(v_lineas) ELSE 0 END;
  IF v_n = 0 THEN
    RAISE EXCEPTION '%', 'El pedido debe tener al menos una línea' USING ERRCODE = 'P0001';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM estudiante e JOIN usuario u ON u.id_usuario = e.id_usuario
                  WHERE e.id_usuario = p_id_estudiante AND u.activo) THEN
    RAISE EXCEPTION '%', 'Solo un estudiante activo puede crear pedidos' USING ERRCODE = 'P0001';
  END IF;

  v_id_metodo_entrega := (SELECT id_metodo_entrega FROM metodo_entrega WHERE nombre = p_modalidad);
  IF v_id_metodo_entrega IS NULL THEN
    RAISE EXCEPTION '%', 'Modalidad no válida: use entrega o recogida' USING ERRCODE = 'P0001';
  END IF;

  IF p_modalidad = 'entrega'
     AND (p_id_ubicacion IS NULL OR NOT EXISTS (SELECT 1 FROM ubicacion WHERE id_ubicacion = p_id_ubicacion)) THEN
    RAISE EXCEPTION '%', 'La entrega requiere un punto de entrega válido' USING ERRCODE = 'P0001';
  END IF;

  v_id_metodo_pago := (SELECT id_metodo_pago FROM metodo_pago WHERE nombre = 'efectivo' AND activo);
  v_id_pendiente   := (SELECT id_estado FROM estado_pedido WHERE nombre = 'pendiente');

  -- Cafetería del pedido = la de la primera línea (id no numérico => NULL)
  v_texto := v_lineas -> 0 ->> 'id_producto';
  v_id_producto := CASE WHEN v_texto ~ '^\s*-?[0-9]{1,9}\s*$' THEN trim(v_texto)::integer END;
  v_id_cafeteria := (SELECT id_cafeteria FROM producto WHERE id_producto = v_id_producto);
  IF v_id_cafeteria IS NULL THEN
    RAISE EXCEPTION '%', 'Producto inexistente en la primera línea' USING ERRCODE = 'P0001';
  END IF;

  -- Sin id_estado: el trigger pedido_antes_insertar lo deja en 'pendiente'
  INSERT INTO pedido (id_estudiante, id_cafeteria, id_metodo_entrega, notas)
  VALUES (p_id_estudiante, v_id_cafeteria, v_id_metodo_entrega, NULLIF(TRIM(p_notas), ''))
  RETURNING id_pedido INTO p_id_pedido;

  -- Historial inicial y avisos (al estudiante y al personal de la cafetería)
  INSERT INTO historial_estado_pedido (id_pedido, id_estado, cambiado_por)
  VALUES (p_id_pedido, v_id_pendiente, p_id_estudiante);

  INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
  VALUES (p_id_estudiante, p_id_pedido, 'Pedido #' || p_id_pedido || ' recibido; pendiente de confirmación');

  INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
  SELECT pc.id_usuario, p_id_pedido, 'Nuevo pedido #' || p_id_pedido || ' por confirmar'
    FROM personal_cafeteria pc
   WHERE pc.id_cafeteria = v_id_cafeteria;

  WHILE v_i < v_n LOOP
    v_texto := v_lineas -> v_i ->> 'id_producto';
    v_id_producto := CASE WHEN v_texto ~ '^\s*-?[0-9]{1,9}\s*$' THEN trim(v_texto)::integer END;
    v_texto := v_lineas -> v_i ->> 'cantidad';
    v_cantidad := CASE WHEN v_texto ~ '^\s*-?[0-9]{1,9}\s*$' THEN trim(v_texto)::integer END;
    v_precio := NULL;

    -- Bloqueo de fila (FOR UPDATE) sobre producto e inventario
    SELECT p.nombre, p.precio, p.disponible, p.id_cafeteria, i.existencias
      INTO v_nombre, v_precio, v_disponible, v_cafeteria_producto, v_existencias
      FROM producto p
      JOIN inventario i ON i.id_producto = p.id_producto
     WHERE p.id_producto = v_id_producto
       FOR UPDATE OF p, i;

    IF v_precio IS NULL THEN
      v_mensaje := 'Producto ' || COALESCE(v_id_producto::text, '?') || ' inexistente';
      RAISE EXCEPTION '%', v_mensaje USING ERRCODE = 'P0001';
    END IF;
    IF v_cantidad IS NULL OR v_cantidad NOT BETWEEN 1 AND 99 THEN
      v_mensaje := 'Cantidad inválida para ' || v_nombre;
      RAISE EXCEPTION '%', v_mensaje USING ERRCODE = 'P0001';
    END IF;
    IF NOT v_disponible THEN
      v_mensaje := v_nombre || ' está agotado';
      RAISE EXCEPTION '%', v_mensaje USING ERRCODE = 'P0001';
    END IF;
    IF v_cafeteria_producto <> v_id_cafeteria THEN
      RAISE EXCEPTION '%', 'Todos los productos deben ser de la misma cafetería' USING ERRCODE = 'P0001';
    END IF;
    IF v_existencias < v_cantidad THEN
      v_mensaje := 'Existencias insuficientes de ' || v_nombre || ' (quedan ' || v_existencias || ')';
      RAISE EXCEPTION '%', v_mensaje USING ERRCODE = 'P0001';
    END IF;

    -- El precio_unitario que se pasa (0) lo reemplaza el trigger detalle_antes_insertar
    -- con el precio vigente del producto; el mismo trigger exige que el pedido esté pendiente.
    INSERT INTO detalle_pedido (id_pedido, id_producto, cantidad, precio_unitario)
    VALUES (p_id_pedido, v_id_producto, v_cantidad, 0);

    -- Descuento de inventario (dispara inventario_antes_actualizar) y su movimiento
    UPDATE inventario
       SET existencias = existencias - v_cantidad
     WHERE id_producto = v_id_producto;

    INSERT INTO movimiento_inventario (id_inventario, id_usuario, tipo_movimiento, cantidad)
    SELECT id_inventario, p_id_estudiante, 'salida', v_cantidad
      FROM inventario
     WHERE id_producto = v_id_producto;

    -- Si el producto se agotó, deja de estar disponible
    IF v_existencias - v_cantidad = 0 THEN
      UPDATE producto SET disponible = FALSE WHERE id_producto = v_id_producto;
    END IF;

    v_i := v_i + 1;
  END LOOP;

  IF p_modalidad = 'entrega' THEN
    INSERT INTO entrega (id_pedido, id_ubicacion) VALUES (p_id_pedido, p_id_ubicacion);
  END IF;

  p_total := fn_total_pedido(p_id_pedido);
  UPDATE pedido
     SET total = p_total, minutos_estimados = fn_minutos_espera(p_id_pedido)
   WHERE id_pedido = p_id_pedido;

  INSERT INTO pago (id_pedido, id_metodo_pago, monto) VALUES (p_id_pedido, v_id_metodo_pago, p_total);
END
$$;

-- ---------------------------------------------------------------------
-- Privilegios: en PostgreSQL las rutinas son ejecutables por PUBLIC por
-- defecto. El procedimiento (el que escribe) se quita de PUBLIC aquí;
-- roles.sql concede EXECUTE solo a rol_estudiante (y rol_admin).
-- ---------------------------------------------------------------------
REVOKE EXECUTE ON ALL PROCEDURES IN SCHEMA cafeteria_tec2 FROM PUBLIC;
