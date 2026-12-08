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
--  Escritura solo vía procedimientos: sp_crear_pedido, sp_cambiar_estado,
--  sp_asignar_repartidor y sp_registrar_resena son SECURITY DEFINER; el
--  estudiante no tiene INSERT en pedido y solo puede CALL sp_crear_pedido.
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

-- fn_rol_usuario la llaman v_credenciales, v_usuarios y v_historial_pedido. En
-- PostgreSQL el EXECUTE de una función usada dentro de una vista se comprueba
-- con el usuario que consulta (no con el dueño de la vista, como en las tablas).
-- Se hace SECURITY DEFINER (lee usuario/estudiante/... con privilegios del dueño)
-- y se concede a todos los roles; solo devuelve el nombre del rol de un id.
ALTER FUNCTION fn_rol_usuario(integer) SECURITY DEFINER SET search_path = cafeteria_tec2;
GRANT EXECUTE ON FUNCTION fn_rol_usuario(integer) TO rol_publico, rol_estudiante, rol_cafeteria, rol_repartidor, rol_admin;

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

-- ---------------------------------------------------------------------
-- rol_repartidor: ve entregas, se asigna y avanza solo vía SP; cambia su disponibilidad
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
              ('sp_crear_pedido',        'rol_estudiante'),
              ('sp_registrar_resena',    'rol_estudiante'),
              ('fn_calcular_total',      'rol_estudiante'),
              ('sp_cambiar_estado',      'rol_cafeteria'),
              ('sp_asignar_repartidor',  'rol_repartidor'),
              ('sp_cambiar_estado',      'rol_repartidor')
           ) AS g(rutina, rol) ON g.rutina = p.proname
  LOOP
    EXECUTE format('GRANT EXECUTE ON %s %s TO %I',
                   CASE WHEN r.prokind = 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END, r.firma, r.rol);
  END LOOP;
END
$$;
