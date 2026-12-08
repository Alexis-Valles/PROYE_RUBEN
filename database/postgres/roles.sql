-- =====================================================================
--  Bison Delivery · Roles de la aplicación en cafeteria_tec2 (PostgreSQL / Supabase)
--  Taller de Bases de Datos SCA-1025 · ITCH II
--
--  Equivalente a la sección 4 de database/cafeteria_tec2.sql (MySQL):
--  los mismos 5 roles con los mismos privilegios, para que con
--  DB_MOTOR=supabase la base de datos siga imponiendo qué puede hacer
--  cada perfil.
--
--  Diferencias con MySQL:
--    - En MySQL hay una cuenta por rol (bison_estudiante, ...). Aquí hay una
--      sola cuenta LOGIN (bison_app, la crea scripts/instalar-supabase.js con
--      la contraseña de SUPABASE_APP_PASS) que es miembro de los 5 roles sin
--      heredar sus privilegios (INHERIT FALSE). Cada conexión del backend
--      hace SET ROLE rol_x, igual que en MySQL; sin SET ROLE no puede nada.
--    - En MySQL los SP son SQL SECURITY DEFINER por defecto; en PostgreSQL son
--      SECURITY INVOKER. Se cambian a DEFINER para que el rol solo necesite
--      EXECUTE y no privilegios sobre las tablas que el SP modifica.
--    - fn_rol_usuario la usan 3 vistas. Las vistas leen tablas con los
--      privilegios de su dueño, pero las funciones que llaman se ejecutan con
--      los del usuario actual; por eso también pasa a SECURITY DEFINER.
--    - INSERT ... RETURNING id_usuario exige SELECT sobre esa columna, así que
--      rol_publico recibe SELECT (id_usuario) en usuario.
--    - USAGE en el esquema: en PostgreSQL hace falta además de cada GRANT.
--
--  Orden de instalación: después de procedural.sql. Re-ejecutable.
-- =====================================================================

SET client_min_messages = warning;
SET search_path TO cafeteria_tec2;

-- ---------------------------------------------------------------------
-- Roles (sin LOGIN)
-- ---------------------------------------------------------------------
DO $$
DECLARE
  v_rol text;
BEGIN
  FOREACH v_rol IN ARRAY ARRAY['rol_publico', 'rol_estudiante', 'rol_cafeteria', 'rol_repartidor', 'rol_admin'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = v_rol) THEN
      EXECUTE format('CREATE ROLE %I NOLOGIN', v_rol);
    END IF;
  END LOOP;
END
$$;

-- Al reinstalar el esquema se borra y se vuelve a crear, así que los GRANT
-- anteriores ya no existen; aquí se otorgan de nuevo.
GRANT USAGE ON SCHEMA cafeteria_tec2 TO rol_publico, rol_estudiante, rol_cafeteria, rol_repartidor, rol_admin;

-- ---------------------------------------------------------------------
-- Rutinas: SECURITY DEFINER (como en MySQL) y EXECUTE solo a quien toca
-- ---------------------------------------------------------------------
ALTER FUNCTION fn_rol_usuario SECURITY DEFINER SET search_path = cafeteria_tec2;
ALTER PROCEDURE sp_crear_pedido SECURITY DEFINER;
ALTER PROCEDURE sp_cambiar_estado SECURITY DEFINER;
ALTER PROCEDURE sp_asignar_repartidor SECURITY DEFINER;
ALTER PROCEDURE sp_registrar_resena SECURITY DEFINER;

REVOKE EXECUTE ON ALL FUNCTIONS  IN SCHEMA cafeteria_tec2 FROM PUBLIC;
REVOKE EXECUTE ON ALL PROCEDURES IN SCHEMA cafeteria_tec2 FROM PUBLIC;
-- Las vistas llaman a fn_rol_usuario con el rol de quien consulta.
GRANT EXECUTE ON FUNCTION fn_rol_usuario TO rol_publico, rol_estudiante, rol_cafeteria, rol_repartidor, rol_admin;

-- ---------------------------------------------------------------------
-- rol_publico: login y registro de estudiantes
-- ---------------------------------------------------------------------
GRANT SELECT ON v_credenciales, v_catalogo, categoria, ubicacion, edificio, metodo_entrega, cafeteria TO rol_publico;
GRANT INSERT (nombres, apellidos, correo, contrasena_hash, telefono) ON usuario TO rol_publico;
GRANT SELECT (id_usuario) ON usuario TO rol_publico;
GRANT INSERT ON estudiante TO rol_publico;

-- ---------------------------------------------------------------------
-- rol_estudiante
-- ---------------------------------------------------------------------
GRANT SELECT ON v_catalogo, categoria, ubicacion, edificio, metodo_entrega,
                v_pedidos_detalle, v_historial_pedido, detalle_pedido, notificacion TO rol_estudiante;
GRANT UPDATE (leida) ON notificacion TO rol_estudiante;
GRANT SELECT (id_usuario), UPDATE (nombres, apellidos, telefono) ON usuario TO rol_estudiante;
GRANT EXECUTE ON PROCEDURE sp_crear_pedido TO rol_estudiante;
GRANT EXECUTE ON PROCEDURE sp_registrar_resena TO rol_estudiante;
GRANT EXECUTE ON FUNCTION fn_calcular_total TO rol_estudiante;

-- ---------------------------------------------------------------------
-- rol_cafeteria
-- ---------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON producto, categoria, opcion_producto TO rol_cafeteria;
GRANT SELECT, INSERT, UPDATE         ON inventario                          TO rol_cafeteria;
GRANT SELECT, INSERT                 ON movimiento_inventario               TO rol_cafeteria;
GRANT SELECT ON v_catalogo, ubicacion, edificio, metodo_entrega, personal_cafeteria, detalle_pedido,
                notificacion, v_pedidos_detalle, v_historial_pedido,
                v_reporte_indicadores, v_reporte_estados, v_reporte_ventas_producto, v_reporte_ventas_diarias,
                v_reporte_repartidores, v_productos_sin_ventas, v_estudiantes_sobre_promedio, v_inventario_bajo
             TO rol_cafeteria;
GRANT UPDATE (leida) ON notificacion TO rol_cafeteria;
GRANT EXECUTE ON PROCEDURE sp_cambiar_estado TO rol_cafeteria;
GRANT SELECT (id_usuario), UPDATE (nombres, apellidos, telefono) ON usuario TO rol_cafeteria;

-- ---------------------------------------------------------------------
-- rol_repartidor
-- ---------------------------------------------------------------------
GRANT SELECT ON v_pedidos_detalle, v_catalogo, v_historial_pedido, detalle_pedido, repartidor, notificacion TO rol_repartidor;
GRANT UPDATE (disponible) ON repartidor   TO rol_repartidor;
GRANT UPDATE (leida)      ON notificacion TO rol_repartidor;
GRANT EXECUTE ON PROCEDURE sp_asignar_repartidor TO rol_repartidor;
GRANT EXECUTE ON PROCEDURE sp_cambiar_estado TO rol_repartidor;
GRANT SELECT (id_usuario), UPDATE (nombres, apellidos, telefono) ON usuario TO rol_repartidor;

-- ---------------------------------------------------------------------
-- rol_admin: control total del esquema (sin GRANT OPTION)
-- ---------------------------------------------------------------------
GRANT ALL PRIVILEGES ON ALL TABLES     IN SCHEMA cafeteria_tec2 TO rol_admin;
GRANT EXECUTE        ON ALL FUNCTIONS  IN SCHEMA cafeteria_tec2 TO rol_admin;
GRANT EXECUTE        ON ALL PROCEDURES IN SCHEMA cafeteria_tec2 TO rol_admin;
