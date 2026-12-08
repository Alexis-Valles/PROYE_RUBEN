-- =====================================================================
--  Bison Delivery · SQL procedural de cafeteria_tec2 (PostgreSQL 17 / Supabase)
--  Taller de Bases de Datos SCA-1025 · ITCH II
--
--  Port a PL/pgSQL de la sección 2 de database/cafeteria_tec2.sql (MySQL,
--  fuente de verdad): 1 función, 4 procedimientos y 5 triggers.
--  fn_rol_usuario ya está en cafeteria_tec2.sql (PG) y no se repite aquí.
--
--  Orden de instalación: DESPUÉS de seed.sql. El seed inserta explícitamente
--  el historial, los movimientos de inventario y las notificaciones que en
--  MySQL generan los triggers; si éstos existieran durante el seed, todo
--  se duplicaría. Este archivo es re-ejecutable (CREATE OR REPLACE y
--  DROP TRIGGER IF EXISTS).
--
--  Diferencias de sintaxis y de modelo de transacciones MySQL -> PostgreSQL:
--    - DELIMITER / BEGIN..END    -> CREATE ... LANGUAGE plpgsql AS $$ ... $$
--    - SIGNAL SQLSTATE '45000'   -> RAISE EXCEPTION '%', msg USING ERRCODE = 'P0001'
--                                   (P0001 = raise_exception; mismo mensaje en español)
--    - Trigger                   -> función RETURNS trigger + CREATE TRIGGER
--    - EXIT HANDLER + ROLLBACK + RESIGNAL: en PostgreSQL un procedimiento no
--      puede ni necesita hacer ROLLBACK; la excepción se propaga al llamador
--      y aborta SU transacción (todo lo hecho por el SP, y por los triggers
--      que disparó, se deshace). Es el equivalente exacto del ROLLBACK +
--      RESIGNAL. Por eso no hay START TRANSACTION / COMMIT / ROLLBACK ni
--      SET TRANSACTION aquí: el cliente abre y cierra la transacción y fija
--      el aislamiento:
--          BEGIN ISOLATION LEVEL SERIALIZABLE;
--          CALL sp_crear_pedido(1, 'entrega', 1, NULL, '[{"id_producto":6,"cantidad":2}]', NULL, NULL);
--          COMMIT;
--      Con SERIALIZABLE, PostgreSQL puede abortar con SQLSTATE 40001 en vez
--      de esperar como MySQL: el cliente debe reintentar la transacción.
--    - OUT de procedimiento      -> se pasa NULL en esas posiciones del CALL
--    - LAST_INSERT_ID()          -> INSERT ... RETURNING ... INTO
--    - ROW_COUNT()               -> GET DIAGNOSTICS ... = ROW_COUNT
--    - @id_usuario_app (sesión)  -> set_config('bison.id_usuario_app', ..., true)
--                                   (local a la transacción) + current_setting
--    - ON DUPLICATE KEY UPDATE   -> ON CONFLICT (id_pedido) DO UPDATE
--    - UPDATE ... JOIN           -> UPDATE ... FROM
--    - FOR UPDATE con LEFT JOIN  -> FOR UPDATE OF <tabla> (PG no bloquea el lado nulo)
--    - JSON_*                    -> jsonb (el parámetro sigue siendo texto)
--    - Fechas: LOCALTIMESTAMP, la misma convención que los DEFAULT de las tablas.
--    - Cada rutina fija SET search_path = cafeteria_tec2 para funcionar con
--      cualquier sesión del cliente.
-- =====================================================================

SET client_min_messages = warning;
SET search_path TO cafeteria_tec2;

-- ---------------------------------------------------------------------
-- fn_calcular_total: subtotal de líneas + extras de opciones + envío
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_calcular_total(p_id_pedido integer)
RETURNS numeric(10,2)
LANGUAGE plpgsql
SET search_path = cafeteria_tec2
AS $$
-- (VOLATILE a propósito: así ve siempre las filas que el SP acaba de insertar)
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

-- ---------------------------------------------------------------------
-- sp_crear_pedido: crea pedido + detalle (el trigger descuenta inventario)
--   + entrega + pago y calcula el total con fn_calcular_total.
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
  v_minutos_producto   integer;
  v_cafeteria_producto integer;
  v_id_cafeteria       integer;
  v_id_metodo_entrega  integer;
  v_id_metodo_pago     integer;
  v_id_pendiente       integer;
  v_minutos            integer := 0;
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

  INSERT INTO pedido (id_estudiante, id_cafeteria, id_estado, id_metodo_entrega, notas)
  VALUES (p_id_estudiante, v_id_cafeteria, v_id_pendiente, v_id_metodo_entrega, NULLIF(TRIM(p_notas), ''))
  RETURNING id_pedido INTO p_id_pedido;

  WHILE v_i < v_n LOOP
    v_texto := v_lineas -> v_i ->> 'id_producto';
    v_id_producto := CASE WHEN v_texto ~ '^\s*-?[0-9]{1,9}\s*$' THEN trim(v_texto)::integer END;
    v_texto := v_lineas -> v_i ->> 'cantidad';
    v_cantidad := CASE WHEN v_texto ~ '^\s*-?[0-9]{1,9}\s*$' THEN trim(v_texto)::integer END;
    v_precio := NULL;

    -- Bloqueo de fila (FOR UPDATE) sobre producto e inventario
    SELECT p.nombre, p.precio, p.disponible, p.id_cafeteria, p.minutos_preparacion, i.existencias
      INTO v_nombre, v_precio, v_disponible, v_cafeteria_producto, v_minutos_producto, v_existencias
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

    -- trg_detalle_descuenta_inventario resta existencias y registra la salida
    INSERT INTO detalle_pedido (id_pedido, id_producto, cantidad, precio_unitario)
    VALUES (p_id_pedido, v_id_producto, v_cantidad, v_precio);

    v_minutos := GREATEST(v_minutos, v_minutos_producto);
    v_i := v_i + 1;
  END LOOP;

  IF p_modalidad = 'entrega' THEN
    INSERT INTO entrega (id_pedido, id_ubicacion) VALUES (p_id_pedido, p_id_ubicacion);
    v_minutos := v_minutos + 10;
  END IF;

  p_total := fn_calcular_total(p_id_pedido);
  UPDATE pedido SET total = p_total, minutos_estimados = v_minutos WHERE id_pedido = p_id_pedido;

  INSERT INTO pago (id_pedido, id_metodo_pago, monto) VALUES (p_id_pedido, v_id_metodo_pago, p_total);
END
$$;

-- ---------------------------------------------------------------------
-- sp_cambiar_estado: valida en la BD quién puede mover cada estado
--   Cafetería/Admin: pendiente->preparacion|rechazado, preparacion->listo,
--                    listo->entregado (solo recogida)
--   Repartidor asignado: listo->camino, camino->entregado (solo entrega)
--   Llamar con: BEGIN ISOLATION LEVEL READ COMMITTED; CALL ...; COMMIT;
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_cambiar_estado(
  IN p_id_pedido    integer,
  IN p_nuevo_estado varchar,
  IN p_id_usuario   integer
)
LANGUAGE plpgsql
SET search_path = cafeteria_tec2
AS $$
DECLARE
  v_rol           varchar(20);
  v_estado_actual varchar(30);
  v_modalidad     varchar(50);
  v_id_cafeteria  integer;
  v_id_repartidor integer;
  v_id_nuevo      integer;
  v_permitido     boolean := FALSE;
  v_mensaje       varchar(255);
BEGIN
  v_rol := fn_rol_usuario(p_id_usuario);
  IF v_rol IS NULL OR NOT EXISTS (SELECT 1 FROM usuario WHERE id_usuario = p_id_usuario AND activo) THEN
    RAISE EXCEPTION '%', 'Usuario inexistente o desactivado' USING ERRCODE = 'P0001';
  END IF;

  v_id_nuevo := (SELECT id_estado FROM estado_pedido WHERE nombre = p_nuevo_estado);
  IF v_id_nuevo IS NULL THEN
    RAISE EXCEPTION '%', 'Estado de pedido desconocido' USING ERRCODE = 'P0001';
  END IF;

  -- Bloqueo del pedido (FOR UPDATE OF p: entrega va en LEFT JOIN y no se puede bloquear)
  SELECT ep.nombre, me.nombre, p.id_cafeteria, en.id_repartidor
    INTO v_estado_actual, v_modalidad, v_id_cafeteria, v_id_repartidor
    FROM pedido p
    JOIN estado_pedido ep  ON ep.id_estado = p.id_estado
    JOIN metodo_entrega me ON me.id_metodo_entrega = p.id_metodo_entrega
    LEFT JOIN entrega en   ON en.id_pedido = p.id_pedido
   WHERE p.id_pedido = p_id_pedido
     FOR UPDATE OF p;

  IF v_estado_actual IS NULL THEN
    RAISE EXCEPTION '%', 'Pedido inexistente' USING ERRCODE = 'P0001';
  END IF;

  IF v_rol IN ('admin', 'cafeteria') THEN
    IF v_rol = 'cafeteria' AND NOT EXISTS (SELECT 1 FROM personal_cafeteria
                                            WHERE id_usuario = p_id_usuario AND id_cafeteria = v_id_cafeteria) THEN
      RAISE EXCEPTION '%', 'El pedido pertenece a otra cafetería' USING ERRCODE = 'P0001';
    END IF;
    v_permitido := (v_estado_actual = 'pendiente'   AND p_nuevo_estado IN ('preparacion', 'rechazado'))
                OR (v_estado_actual = 'preparacion' AND p_nuevo_estado = 'listo')
                OR (v_estado_actual = 'listo'       AND p_nuevo_estado = 'entregado' AND v_modalidad = 'recogida');
  ELSIF v_rol = 'repartidor' THEN
    IF v_modalidad <> 'entrega' OR v_id_repartidor IS NULL OR v_id_repartidor <> p_id_usuario THEN
      RAISE EXCEPTION '%', 'Solo el repartidor asignado puede avanzar este pedido' USING ERRCODE = 'P0001';
    END IF;
    v_permitido := (v_estado_actual = 'listo'  AND p_nuevo_estado = 'camino')
                OR (v_estado_actual = 'camino' AND p_nuevo_estado = 'entregado');
  END IF;

  IF NOT v_permitido THEN
    v_mensaje := 'Transición no permitida para ' || v_rol || ': ' || v_estado_actual || ' -> ' || p_nuevo_estado;
    RAISE EXCEPTION '%', v_mensaje USING ERRCODE = 'P0001';
  END IF;

  -- El trigger trg_pedido_audita_estado lee bison.id_usuario_app para el historial
  -- (is_local = true: vale solo hasta el fin de la transacción)
  PERFORM set_config('bison.id_usuario_app', p_id_usuario::text, true);
  UPDATE pedido SET id_estado = v_id_nuevo WHERE id_pedido = p_id_pedido;

  IF p_nuevo_estado = 'camino' THEN
    UPDATE entrega SET fecha_recogido = LOCALTIMESTAMP WHERE id_pedido = p_id_pedido;
  ELSIF p_nuevo_estado = 'entregado' THEN
    UPDATE entrega SET fecha_entregado = LOCALTIMESTAMP WHERE id_pedido = p_id_pedido;
    UPDATE pago SET estado_pago = 'pagado', fecha_pago = LOCALTIMESTAMP WHERE id_pedido = p_id_pedido;
  ELSIF p_nuevo_estado = 'rechazado' THEN
    UPDATE pago SET estado_pago = 'rechazado' WHERE id_pedido = p_id_pedido;
  END IF;

  -- Se limpia para que el resto de la transacción del llamador no herede al actor
  PERFORM set_config('bison.id_usuario_app', '', true);
END
$$;

-- ---------------------------------------------------------------------
-- sp_asignar_repartidor: un repartidor disponible toma una entrega libre
--   (UPDATE condicional + ROW_COUNT evita que dos lo tomen a la vez)
--   Llamar con: BEGIN; CALL ...; COMMIT;  (READ COMMITTED, el valor por defecto)
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_asignar_repartidor(
  IN p_id_pedido     integer,
  IN p_id_repartidor integer
)
LANGUAGE plpgsql
SET search_path = cafeteria_tec2
AS $$
DECLARE
  v_estado      varchar(30);
  v_estudiante  integer;
  v_nombre      varchar(150);
  v_filas       integer;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM repartidor r JOIN usuario u ON u.id_usuario = r.id_usuario
                  WHERE r.id_usuario = p_id_repartidor AND r.disponible AND u.activo) THEN
    RAISE EXCEPTION '%', 'Repartidor inexistente o no disponible' USING ERRCODE = 'P0001';
  END IF;

  SELECT ep.nombre, p.id_estudiante INTO v_estado, v_estudiante
    FROM pedido p JOIN estado_pedido ep ON ep.id_estado = p.id_estado
   WHERE p.id_pedido = p_id_pedido
     FOR UPDATE OF p;

  IF v_estado IS NULL OR v_estado NOT IN ('preparacion', 'listo') THEN
    RAISE EXCEPTION '%', 'El pedido no está disponible para asignación' USING ERRCODE = 'P0001';
  END IF;

  UPDATE entrega
     SET id_repartidor = p_id_repartidor, fecha_asignacion = LOCALTIMESTAMP
   WHERE id_pedido = p_id_pedido AND id_repartidor IS NULL;
  GET DIAGNOSTICS v_filas = ROW_COUNT;

  IF v_filas = 0 THEN
    RAISE EXCEPTION '%', 'El pedido ya tiene repartidor o es para recoger' USING ERRCODE = 'P0001';
  END IF;

  v_nombre := (SELECT nombres || ' ' || apellidos FROM usuario WHERE id_usuario = p_id_repartidor);
  INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
  VALUES (v_estudiante, p_id_pedido, 'Tu pedido #' || p_id_pedido || ' lo entregará ' || v_nombre);
END
$$;

-- ---------------------------------------------------------------------
-- sp_registrar_resena: crea o edita la reseña del estudiante dueño
--   (trg_resena_valida_entregado rechaza pedidos no entregados)
--   Llamar con: BEGIN; CALL ...; COMMIT;  (READ COMMITTED)
-- ---------------------------------------------------------------------
CREATE OR REPLACE PROCEDURE sp_registrar_resena(
  IN p_id_pedido     integer,
  IN p_id_estudiante integer,
  IN p_calificacion  smallint,
  IN p_comentario    varchar
)
LANGUAGE plpgsql
SET search_path = cafeteria_tec2
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pedido WHERE id_pedido = p_id_pedido AND id_estudiante = p_id_estudiante) THEN
    RAISE EXCEPTION '%', 'Solo el estudiante del pedido puede reseñarlo' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO resena (id_pedido, calificacion, comentario)
  VALUES (p_id_pedido, p_calificacion, NULLIF(TRIM(p_comentario), ''))
  ON CONFLICT (id_pedido) DO UPDATE
     SET calificacion   = EXCLUDED.calificacion,
         comentario     = EXCLUDED.comentario,
         fecha_creacion = LOCALTIMESTAMP;
END
$$;

-- ---------------------------------------------------------------------
-- TRIGGERS (función RETURNS trigger + CREATE TRIGGER)
-- ---------------------------------------------------------------------

-- Historial: estado inicial de cada pedido + aviso al estudiante
CREATE OR REPLACE FUNCTION fn_trg_pedido_historial_inicial()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = cafeteria_tec2
AS $$
BEGIN
  INSERT INTO historial_estado_pedido (id_pedido, id_estado, cambiado_por)
  VALUES (NEW.id_pedido, NEW.id_estado, NEW.id_estudiante);

  INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
  VALUES (NEW.id_estudiante, NEW.id_pedido, 'Pedido #' || NEW.id_pedido || ' recibido; pendiente de confirmación');

  -- Aviso al personal de la cafetería del pedido
  INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
  SELECT pc.id_usuario, NEW.id_pedido, 'Nuevo pedido #' || NEW.id_pedido || ' por confirmar'
    FROM personal_cafeteria pc
   WHERE pc.id_cafeteria = NEW.id_cafeteria;

  RETURN NULL;   -- AFTER: el valor de retorno se ignora
END
$$;

DROP TRIGGER IF EXISTS trg_pedido_historial_inicial ON pedido;
CREATE TRIGGER trg_pedido_historial_inicial
AFTER INSERT ON pedido
FOR EACH ROW EXECUTE FUNCTION fn_trg_pedido_historial_inicial();

-- Integridad: la máquina de estados se respeta aunque el UPDATE no venga del SP
CREATE OR REPLACE FUNCTION fn_trg_pedido_valida_transicion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = cafeteria_tec2
AS $$
DECLARE
  v_anterior varchar(30);
  v_nuevo    varchar(30);
  v_mensaje  varchar(255);
BEGIN
  IF NEW.id_estado <> OLD.id_estado THEN
    v_anterior := (SELECT nombre FROM estado_pedido WHERE id_estado = OLD.id_estado);
    v_nuevo    := (SELECT nombre FROM estado_pedido WHERE id_estado = NEW.id_estado);
    IF NOT ((v_anterior = 'pendiente'   AND v_nuevo IN ('preparacion', 'rechazado'))
         OR (v_anterior = 'preparacion' AND v_nuevo = 'listo')
         OR (v_anterior = 'listo'       AND v_nuevo IN ('camino', 'entregado'))
         OR (v_anterior = 'camino'      AND v_nuevo = 'entregado')) THEN
      v_mensaje := 'Transición de estado inválida: ' || v_anterior || ' -> ' || v_nuevo;
      RAISE EXCEPTION '%', v_mensaje USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS trg_pedido_valida_transicion ON pedido;
CREATE TRIGGER trg_pedido_valida_transicion
BEFORE UPDATE ON pedido
FOR EACH ROW EXECUTE FUNCTION fn_trg_pedido_valida_transicion();

-- Auditoría de cambios de estado + devolución de inventario al rechazar
CREATE OR REPLACE FUNCTION fn_trg_pedido_audita_estado()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = cafeteria_tec2
AS $$
DECLARE
  v_actor  integer;
  v_estado varchar(30);
  v_texto  varchar(255);
BEGIN
  IF NEW.id_estado <> OLD.id_estado THEN
    -- Actor fijado por sp_cambiar_estado; si no hay, el estudiante dueño
    v_actor := COALESCE(NULLIF(current_setting('bison.id_usuario_app', true), '')::integer, NEW.id_estudiante);
    SELECT nombre, descripcion INTO v_estado, v_texto FROM estado_pedido WHERE id_estado = NEW.id_estado;

    INSERT INTO historial_estado_pedido (id_pedido, id_estado, cambiado_por)
    VALUES (NEW.id_pedido, NEW.id_estado, v_actor);

    INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
    VALUES (NEW.id_estudiante, NEW.id_pedido, 'Tu pedido #' || NEW.id_pedido || ': ' || v_texto);

    IF v_estado = 'listo' THEN
      INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
      SELECT en.id_repartidor, NEW.id_pedido, 'Pedido #' || NEW.id_pedido || ' listo para recoger en cafetería'
        FROM entrega en
       WHERE en.id_pedido = NEW.id_pedido AND en.id_repartidor IS NOT NULL;
    END IF;

    IF v_estado = 'rechazado' THEN
      UPDATE inventario i
         SET existencias = i.existencias + d.cantidad
        FROM detalle_pedido d
       WHERE d.id_producto = i.id_producto
         AND d.id_pedido = NEW.id_pedido;

      INSERT INTO movimiento_inventario (id_inventario, id_usuario, tipo_movimiento, cantidad)
      SELECT i.id_inventario, v_actor, 'entrada', d.cantidad
        FROM detalle_pedido d
        JOIN inventario i ON i.id_producto = d.id_producto
       WHERE d.id_pedido = NEW.id_pedido;
    END IF;
  END IF;
  RETURN NULL;
END
$$;

DROP TRIGGER IF EXISTS trg_pedido_audita_estado ON pedido;
CREATE TRIGGER trg_pedido_audita_estado
AFTER UPDATE ON pedido
FOR EACH ROW EXECUTE FUNCTION fn_trg_pedido_audita_estado();

-- Inventario: cada línea de pedido descuenta existencias y deja su movimiento
CREATE OR REPLACE FUNCTION fn_trg_detalle_descuenta_inventario()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = cafeteria_tec2
AS $$
DECLARE
  v_estudiante integer;
BEGIN
  v_estudiante := (SELECT id_estudiante FROM pedido WHERE id_pedido = NEW.id_pedido);

  -- Si no alcanza, ck_inventario_existencias falla y toda la transacción se aborta
  UPDATE inventario
     SET existencias = existencias - NEW.cantidad
   WHERE id_producto = NEW.id_producto;

  INSERT INTO movimiento_inventario (id_inventario, id_usuario, tipo_movimiento, cantidad)
  SELECT id_inventario, v_estudiante, 'salida', NEW.cantidad
    FROM inventario
   WHERE id_producto = NEW.id_producto;

  IF (SELECT existencias FROM inventario WHERE id_producto = NEW.id_producto) = 0 THEN
    UPDATE producto SET disponible = FALSE WHERE id_producto = NEW.id_producto;
  END IF;
  RETURN NULL;
END
$$;

DROP TRIGGER IF EXISTS trg_detalle_descuenta_inventario ON detalle_pedido;
CREATE TRIGGER trg_detalle_descuenta_inventario
AFTER INSERT ON detalle_pedido
FOR EACH ROW EXECUTE FUNCTION fn_trg_detalle_descuenta_inventario();

-- Reseñas: solo sobre pedidos entregados
CREATE OR REPLACE FUNCTION fn_trg_resena_valida_entregado()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = cafeteria_tec2
AS $$
BEGIN
  IF (SELECT ep.nombre FROM pedido p JOIN estado_pedido ep ON ep.id_estado = p.id_estado
       WHERE p.id_pedido = NEW.id_pedido) <> 'entregado' THEN
    RAISE EXCEPTION '%', 'Solo se pueden reseñar pedidos entregados' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS trg_resena_valida_entregado ON resena;
CREATE TRIGGER trg_resena_valida_entregado
BEFORE INSERT ON resena
FOR EACH ROW EXECUTE FUNCTION fn_trg_resena_valida_entregado();

-- ---------------------------------------------------------------------
-- Privilegios: en PostgreSQL las rutinas son ejecutables por PUBLIC por
-- defecto. Los 4 procedimientos (los que escriben) solo los ejecuta el
-- dueño del esquema; así bison_lectura sigue siendo de solo lectura.
-- fn_calcular_total puede quedar ejecutable (solo lee).
-- ---------------------------------------------------------------------
REVOKE EXECUTE ON ALL PROCEDURES IN SCHEMA cafeteria_tec2 FROM PUBLIC;
