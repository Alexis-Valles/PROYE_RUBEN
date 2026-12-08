-- =====================================================================
--  Bison Delivery · Roles y privilegios de cafeteria_tec2 (PostgreSQL 17 / Supabase)
--  Taller de Bases de Datos SCA-1025 · ITCH II · Tema 3
--
--  Se ejecuta DESPUÉS de procedural.sql (necesita las rutinas). Es
--  re-ejecutable: primero revoca todo a los 5 roles y luego concede.
--
--  Modelo: 5 roles de grupo NOLOGIN (rol_publico, rol_estudiante,
--  rol_cafeteria, rol_repartidor, rol_admin). Las cuentas LOGIN que usa
--  la API (bison_publico, bison_estudiante, ...) y sus contraseñas NO
--  están aquí: las crea el instalador (npm run bd:instalar) y las hace
--  miembros de su rol. La API se conecta con la cuenta del perfil de la
--  sesión, así la BD (y no solo JavaScript) decide qué puede hacer cada uno.
--
--  Crear pedidos solo vía procedimiento: sp_crear_pedido es SECURITY DEFINER;
--  el estudiante no tiene INSERT en pedido y solo puede CALL sp_crear_pedido.
--  Las funciones fn_total_pedido y fn_minutos_espera y las 6 funciones de
--  trigger también son SECURITY DEFINER y solo las invocan sp_crear_pedido y
--  los triggers (no hay GRANT EXECUTE para ellas; rol_admin las recibe con
--  EXECUTE ON ALL ROUTINES).
--  El cambio de estado, la asignación de repartidor y las reseñas los hace la
--  API con SQL directo (backend/src/rutas/pedidos.js): cada rol tiene solo los
--  privilegios de tabla y columna que esas sentencias necesitan.
--  Las vistas se ejecutan con los privilegios de su dueño, por eso un rol
--  puede leer una vista sin tener acceso a las tablas base.
-- =====================================================================

SET client_min_messages = warning;
SET search_path TO cafeteria_tec2;

-- ---------------------------------------------------------------------
-- Roles (solo se crean si no existen)
-- ---------------------------------------------------------------------
DO $$
DECLARE
  v_rol text;
BEGIN
  FOREACH v_rol IN ARRAY ARRAY['rol_publico', 'rol_estudiante', 'rol_cafeteria', 'rol_repartidor', 'rol_admin'] LOOP
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = v_rol) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', v_rol);
    END IF;
  END LOOP;
END
$$;

-- ---------------------------------------------------------------------
-- Estado limpio: se quita todo lo concedido antes (re-ejecutable).
-- REVOKE sobre una tabla también quita los privilegios por columna.
-- ---------------------------------------------------------------------
REVOKE ALL ON ALL TABLES    IN SCHEMA cafeteria_tec2 FROM rol_publico, rol_estudiante, rol_cafeteria, rol_repartidor, rol_admin;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA cafeteria_tec2 FROM rol_publico, rol_estudiante, rol_cafeteria, rol_repartidor, rol_admin;
REVOKE ALL ON ALL ROUTINES  IN SCHEMA cafeteria_tec2 FROM rol_publico, rol_estudiante, rol_cafeteria, rol_repartidor, rol_admin;

-- Las rutinas no deben ser ejecutables por PUBLIC (el valor por defecto de PostgreSQL).
-- Los triggers y las vistas las invocan con los privilegios de su dueño.
REVOKE ALL ON ALL ROUTINES IN SCHEMA cafeteria_tec2 FROM PUBLIC;

GRANT USAGE ON SCHEMA cafeteria_tec2 TO rol_publico, rol_estudiante, rol_cafeteria, rol_repartidor, rol_admin;

-- ---------------------------------------------------------------------
-- rol_publico: login y registro (sin sesión). Ve credenciales solo por la vista.
-- ---------------------------------------------------------------------
GRANT SELECT ON v_credenciales TO rol_publico;
GRANT SELECT ON v_catalogo     TO rol_publico;
GRANT SELECT ON categoria      TO rol_publico;
GRANT SELECT ON ubicacion      TO rol_publico;
GRANT SELECT ON edificio       TO rol_publico;
GRANT SELECT ON metodo_entrega TO rol_publico;
GRANT SELECT ON cafeteria      TO rol_publico;
GRANT INSERT (nombres, apellidos, correo, contrasena_hash, telefono) ON usuario TO rol_publico;
GRANT INSERT ON estudiante TO rol_publico;
-- Añadido respecto a la versión original: el registro hace
-- INSERT ... RETURNING id_usuario y PostgreSQL exige SELECT sobre la columna
-- devuelta (la llave primaria; no expone correo ni hash).
GRANT SELECT (id_usuario) ON usuario TO rol_publico;

-- ---------------------------------------------------------------------
-- rol_estudiante: consulta catálogo y sus pedidos; crea pedidos SOLO vía SP
-- ---------------------------------------------------------------------
GRANT SELECT ON v_catalogo         TO rol_estudiante;
GRANT SELECT ON categoria          TO rol_estudiante;
GRANT SELECT ON ubicacion          TO rol_estudiante;
GRANT SELECT ON edificio           TO rol_estudiante;
GRANT SELECT ON metodo_entrega     TO rol_estudiante;
GRANT SELECT ON v_pedidos_detalle  TO rol_estudiante;
GRANT SELECT ON v_historial_pedido TO rol_estudiante;
GRANT SELECT ON detalle_pedido     TO rol_estudiante;
GRANT SELECT ON notificacion       TO rol_estudiante;
GRANT UPDATE (leida) ON notificacion TO rol_estudiante;
GRANT SELECT (id_usuario) ON usuario TO rol_estudiante;
GRANT UPDATE (nombres, apellidos, telefono) ON usuario TO rol_estudiante;
-- Reseñas (la API comprueba que el pedido sea suyo y esté 'entregado'):
-- lectura de las columnas del pedido que usa esa comprobación, y alta/edición de resena.
GRANT SELECT (id_pedido, id_estudiante, id_estado) ON pedido TO rol_estudiante;
GRANT SELECT ON estado_pedido TO rol_estudiante;
GRANT SELECT ON resena TO rol_estudiante;
GRANT INSERT (id_pedido, calificacion, comentario) ON resena TO rol_estudiante;
GRANT UPDATE (calificacion, comentario, fecha_creacion) ON resena TO rol_estudiante;

-- ---------------------------------------------------------------------
-- rol_cafeteria: CRUD de catálogo e inventario, avanza pedidos vía SP, reportes
-- ---------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON producto              TO rol_cafeteria;
GRANT SELECT, INSERT, UPDATE, DELETE ON categoria             TO rol_cafeteria;
GRANT SELECT, INSERT, UPDATE, DELETE ON opcion_producto       TO rol_cafeteria;
GRANT SELECT, INSERT, UPDATE         ON inventario            TO rol_cafeteria;
GRANT SELECT, INSERT                 ON movimiento_inventario TO rol_cafeteria;
GRANT SELECT ON v_catalogo                   TO rol_cafeteria;
GRANT SELECT ON ubicacion                    TO rol_cafeteria;
GRANT SELECT ON edificio                     TO rol_cafeteria;
GRANT SELECT ON metodo_entrega               TO rol_cafeteria;
GRANT SELECT ON personal_cafeteria           TO rol_cafeteria;
GRANT SELECT ON detalle_pedido               TO rol_cafeteria;
GRANT SELECT ON notificacion                 TO rol_cafeteria;
GRANT UPDATE (leida) ON notificacion         TO rol_cafeteria;
GRANT SELECT ON v_pedidos_detalle            TO rol_cafeteria;
GRANT SELECT ON v_historial_pedido           TO rol_cafeteria;
GRANT SELECT ON v_reporte_indicadores        TO rol_cafeteria;
GRANT SELECT ON v_reporte_estados            TO rol_cafeteria;
GRANT SELECT ON v_reporte_ventas_producto    TO rol_cafeteria;
GRANT SELECT ON v_reporte_ventas_diarias     TO rol_cafeteria;
GRANT SELECT ON v_reporte_repartidores       TO rol_cafeteria;
GRANT SELECT ON v_productos_sin_ventas       TO rol_cafeteria;
GRANT SELECT ON v_estudiantes_sobre_promedio TO rol_cafeteria;
GRANT SELECT ON v_inventario_bajo            TO rol_cafeteria;
GRANT SELECT (id_usuario) ON usuario         TO rol_cafeteria;
GRANT UPDATE (nombres, apellidos, telefono) ON usuario TO rol_cafeteria;
-- Cambio de estado hecho por la API (SELECT ... FOR UPDATE del pedido, UPDATE del
-- estado, historial, avisos, fechas de entrega, pago y devolución de inventario al rechazar)
GRANT SELECT (id_pedido, id_estudiante, id_cafeteria, id_estado, id_metodo_entrega) ON pedido TO rol_cafeteria;
GRANT UPDATE (id_estado) ON pedido TO rol_cafeteria;
GRANT SELECT ON estado_pedido TO rol_cafeteria;
GRANT SELECT (id_pedido, id_repartidor) ON entrega TO rol_cafeteria;
GRANT UPDATE (fecha_recogido, fecha_entregado) ON entrega TO rol_cafeteria;
GRANT SELECT (id_pedido) ON pago TO rol_cafeteria;
GRANT UPDATE (estado_pago, fecha_pago) ON pago TO rol_cafeteria;
GRANT INSERT (id_pedido, id_estado, cambiado_por) ON historial_estado_pedido TO rol_cafeteria;
GRANT INSERT (id_usuario, id_pedido, mensaje) ON notificacion TO rol_cafeteria;

-- ---------------------------------------------------------------------
-- rol_repartidor: ve entregas, se asigna y avanza sus pedidos (SQL de la API); cambia su disponibilidad
-- ---------------------------------------------------------------------
GRANT SELECT ON v_pedidos_detalle  TO rol_repartidor;
GRANT SELECT ON v_catalogo         TO rol_repartidor;
GRANT SELECT ON v_historial_pedido TO rol_repartidor;
GRANT SELECT ON detalle_pedido     TO rol_repartidor;
GRANT SELECT ON repartidor         TO rol_repartidor;
GRANT UPDATE (disponible) ON repartidor TO rol_repartidor;
GRANT SELECT ON notificacion       TO rol_repartidor;
GRANT UPDATE (leida) ON notificacion TO rol_repartidor;
GRANT SELECT (id_usuario) ON usuario TO rol_repartidor;
GRANT UPDATE (nombres, apellidos, telefono) ON usuario TO rol_repartidor;
-- Asignación y avance de estado hechos por la API
GRANT SELECT (id_pedido, id_estudiante, id_cafeteria, id_estado, id_metodo_entrega) ON pedido TO rol_repartidor;
GRANT UPDATE (id_estado) ON pedido TO rol_repartidor;
GRANT SELECT ON estado_pedido TO rol_repartidor;
GRANT SELECT ON metodo_entrega TO rol_repartidor;
GRANT SELECT (id_pedido, id_repartidor) ON entrega TO rol_repartidor;
GRANT UPDATE (id_repartidor, fecha_asignacion, fecha_recogido, fecha_entregado) ON entrega TO rol_repartidor;
GRANT SELECT (id_pedido) ON pago TO rol_repartidor;
GRANT UPDATE (estado_pago, fecha_pago) ON pago TO rol_repartidor;
GRANT INSERT (id_pedido, id_estado, cambiado_por) ON historial_estado_pedido TO rol_repartidor;
GRANT INSERT (id_usuario, id_pedido, mensaje) ON notificacion TO rol_repartidor;

-- ---------------------------------------------------------------------
-- rol_admin: control total de los datos del esquema (sin GRANT OPTION).
-- No recibe CREATE sobre el esquema: el DDL lo ejecuta el dueño al instalar.
-- ---------------------------------------------------------------------
GRANT ALL ON ALL TABLES    IN SCHEMA cafeteria_tec2 TO rol_admin;
GRANT ALL ON ALL SEQUENCES IN SCHEMA cafeteria_tec2 TO rol_admin;
GRANT EXECUTE ON ALL ROUTINES IN SCHEMA cafeteria_tec2 TO rol_admin;

-- ---------------------------------------------------------------------
-- EXECUTE sobre procedimientos y funciones. La firma se toma de pg_proc
-- (oid::regprocedure) para no depender de cómo se escriban los parámetros
-- OUT de los procedimientos; el resultado equivale a:
--   GRANT EXECUTE ON PROCEDURE sp_crear_pedido(...) TO rol_estudiante; etc.
-- ---------------------------------------------------------------------
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS firma, p.prokind, g.rol
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace AND n.nspname = 'cafeteria_tec2'
      JOIN (VALUES
              ('sp_crear_pedido', 'rol_estudiante')
           ) AS g(rutina, rol) ON g.rutina = p.proname
  LOOP
    EXECUTE format('GRANT EXECUTE ON %s %s TO %I',
                   CASE WHEN r.prokind = 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END, r.firma, r.rol);
  END LOOP;
END
$$;
