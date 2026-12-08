-- =====================================================================
--  Bison Delivery · Base de datos cafeteria_tec2
--  Taller de Bases de Datos SCA-1025 · ITCH II
--
--  Script limpio reconstruido a partir de database/PROYE_RUBEN1.txt
--  (transcript de MySQL Shell con errores de sintaxis). Corregido:
--    - ubicacion: '}' sobrante y FK a edificio(id_edifico)
--    - estudiante: ':' en lugar de ';'
--    - producto: coma faltante, FK a 'cafeterias' (no existe) y '}' final
--    - inventario: coma faltante, 'current_timestam' y FK a 'productos'
--
--  Contenido por tema del temario:
--    1. DDL con restricciones e integridad ........ sección 1
--    5. SQL procedural (funciones, SP, triggers) .. sección 2
--    2. Vistas para reportes (joins, subconsultas)  sección 3
--    3. Roles, usuarios y privilegios ............. sección 4
--    4. Transacciones ACID: dentro de sp_crear_pedido,
--       sp_cambiar_estado y sp_asignar_repartidor
--
--  Compatible con MySQL 8.0.16+ y MariaDB 10.4+.
--  Ejecutar como root:
--    mysql -u root -p < database/cafeteria_tec2.sql
--    mysql -u root -p < database/seed.sql
-- =====================================================================

SET NAMES utf8mb4;

DROP DATABASE IF EXISTS cafeteria_tec2;
CREATE DATABASE cafeteria_tec2 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE cafeteria_tec2;

-- =====================================================================
-- 1. DDL · 25 tablas con PK, FK, UNIQUE, CHECK, DEFAULT y NOT NULL
-- =====================================================================

-- ---------- Campus ----------
CREATE TABLE edificio (
  id_edificio  INT AUTO_INCREMENT PRIMARY KEY,
  nombre       VARCHAR(50)  NOT NULL,
  descripcion  VARCHAR(200),
  CONSTRAINT uq_edificio_nombre UNIQUE (nombre)
);

CREATE TABLE ubicacion (
  id_ubicacion INT AUTO_INCREMENT PRIMARY KEY,
  id_edificio  INT          NOT NULL,
  nombre       VARCHAR(50)  NOT NULL,
  piso         TINYINT      NOT NULL DEFAULT 1,
  referencias  VARCHAR(200),
  CONSTRAINT uq_ubicacion UNIQUE (id_edificio, nombre),
  CONSTRAINT ck_ubicacion_piso CHECK (piso BETWEEN 0 AND 10),
  CONSTRAINT fk_ubicacion_edificio FOREIGN KEY (id_edificio)
    REFERENCES edificio (id_edificio) ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE cafeteria (
  id_cafeteria INT AUTO_INCREMENT PRIMARY KEY,
  id_ubicacion INT          NOT NULL,
  nombre       VARCHAR(80)  NOT NULL,
  telefono     VARCHAR(15),
  esta_abierta BOOLEAN      NOT NULL DEFAULT FALSE,
  CONSTRAINT uq_cafeteria_nombre UNIQUE (nombre),
  CONSTRAINT fk_cafeteria_ubicacion FOREIGN KEY (id_ubicacion)
    REFERENCES ubicacion (id_ubicacion) ON UPDATE CASCADE ON DELETE RESTRICT
);

CREATE TABLE horario (
  id_horario    INT AUTO_INCREMENT PRIMARY KEY,
  id_cafeteria  INT     NOT NULL,
  dia_semana    TINYINT NOT NULL,
  hora_apertura TIME    NOT NULL,
  hora_cierre   TIME    NOT NULL,
  CONSTRAINT uq_horario_dia UNIQUE (id_cafeteria, dia_semana),
  CONSTRAINT ck_horario_dia CHECK (dia_semana BETWEEN 1 AND 7),
  CONSTRAINT ck_horario_rango CHECK (hora_cierre > hora_apertura),
  CONSTRAINT fk_horario_cafeteria FOREIGN KEY (id_cafeteria)
    REFERENCES cafeteria (id_cafeteria) ON UPDATE CASCADE ON DELETE CASCADE
);

-- ---------- Usuarios (supertipo usuario + 4 subtipos por rol) ----------
CREATE TABLE usuario (
  id_usuario      INT AUTO_INCREMENT PRIMARY KEY,
  nombres         VARCHAR(60)  NOT NULL,
  apellidos       VARCHAR(80)  NOT NULL,
  correo          VARCHAR(120) NOT NULL,
  contrasena_hash VARCHAR(255) NOT NULL,
  telefono        VARCHAR(15),
  activo          BOOLEAN      NOT NULL DEFAULT TRUE,
  fecha_creacion  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_usuario_correo UNIQUE (correo),
  -- Solo cuentas del dominio institucional
  CONSTRAINT ck_usuario_correo CHECK (correo LIKE '_%@itchihuahua2.edu.mx'),
  CONSTRAINT ck_usuario_hash CHECK (CHAR_LENGTH(contrasena_hash) >= 20)
);

CREATE TABLE estudiante (
  id_usuario     INT          PRIMARY KEY,
  numero_control VARCHAR(15)  NOT NULL,
  carrera        VARCHAR(100) NOT NULL,
  semestre       TINYINT      NOT NULL,
  CONSTRAINT uq_estudiante_control UNIQUE (numero_control),
  CONSTRAINT ck_estudiante_semestre CHECK (semestre BETWEEN 1 AND 14),
  CONSTRAINT fk_estudiante_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE CASCADE
);

CREATE TABLE administrador (
  id_usuario   INT     PRIMARY KEY,
  nivel_acceso TINYINT NOT NULL DEFAULT 1,
  CONSTRAINT ck_admin_nivel CHECK (nivel_acceso BETWEEN 1 AND 3),
  CONSTRAINT fk_admin_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE CASCADE
);

CREATE TABLE personal_cafeteria (
  id_usuario   INT         PRIMARY KEY,
  id_cafeteria INT         NOT NULL,
  puesto       VARCHAR(50) NOT NULL,
  CONSTRAINT fk_personal_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE CASCADE,
  CONSTRAINT fk_personal_cafeteria FOREIGN KEY (id_cafeteria)
    REFERENCES cafeteria (id_cafeteria) ON DELETE RESTRICT
);

CREATE TABLE repartidor (
  id_usuario    INT         PRIMARY KEY,
  tipo_vehiculo VARCHAR(30) NOT NULL DEFAULT 'A pie',
  disponible    BOOLEAN     NOT NULL DEFAULT TRUE,
  CONSTRAINT ck_repartidor_vehiculo CHECK (tipo_vehiculo IN ('A pie', 'Bicicleta', 'Patineta', 'Motocicleta')),
  CONSTRAINT fk_repartidor_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE CASCADE
);

-- ---------- Catálogo e inventario ----------
CREATE TABLE categoria (
  id_categoria INT AUTO_INCREMENT PRIMARY KEY,
  nombre       VARCHAR(60) NOT NULL,
  descripcion  VARCHAR(255),
  CONSTRAINT uq_categoria_nombre UNIQUE (nombre)
);

CREATE TABLE producto (
  id_producto         INT AUTO_INCREMENT PRIMARY KEY,
  id_cafeteria        INT          NOT NULL,
  id_categoria        INT          NOT NULL,
  nombre              VARCHAR(100) NOT NULL,
  descripcion         VARCHAR(255),
  precio              DECIMAL(8,2) NOT NULL,
  minutos_preparacion SMALLINT     NOT NULL DEFAULT 0,
  url_imagen          VARCHAR(255),
  disponible          BOOLEAN      NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_producto_nombre UNIQUE (id_cafeteria, nombre),
  CONSTRAINT ck_producto_precio CHECK (precio > 0),
  CONSTRAINT ck_producto_minutos CHECK (minutos_preparacion BETWEEN 0 AND 180),
  CONSTRAINT fk_producto_cafeteria FOREIGN KEY (id_cafeteria)
    REFERENCES cafeteria (id_cafeteria) ON DELETE RESTRICT,
  CONSTRAINT fk_producto_categoria FOREIGN KEY (id_categoria)
    REFERENCES categoria (id_categoria) ON DELETE RESTRICT
);

CREATE TABLE opcion_producto (
  id_opcion    INT AUTO_INCREMENT PRIMARY KEY,
  id_producto  INT          NOT NULL,
  nombre       VARCHAR(80)  NOT NULL,
  precio_extra DECIMAL(8,2) NOT NULL DEFAULT 0,
  disponible   BOOLEAN      NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_opcion UNIQUE (id_producto, nombre),
  CONSTRAINT ck_opcion_precio CHECK (precio_extra >= 0),
  CONSTRAINT fk_opcion_producto FOREIGN KEY (id_producto)
    REFERENCES producto (id_producto) ON DELETE CASCADE
);

CREATE TABLE inventario (
  id_inventario       INT AUTO_INCREMENT PRIMARY KEY,
  id_producto         INT      NOT NULL,
  existencias         INT      NOT NULL DEFAULT 0,
  existencias_minimas INT      NOT NULL DEFAULT 0,
  fecha_actualizacion DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT uq_inventario_producto UNIQUE (id_producto),
  -- Integridad: nunca existencias negativas (si un pedido las agota, la transacción falla)
  CONSTRAINT ck_inventario_existencias CHECK (existencias >= 0),
  CONSTRAINT ck_inventario_minimas CHECK (existencias_minimas >= 0),
  CONSTRAINT fk_inventario_producto FOREIGN KEY (id_producto)
    REFERENCES producto (id_producto) ON DELETE CASCADE
);

CREATE TABLE movimiento_inventario (
  id_movimiento   INT AUTO_INCREMENT PRIMARY KEY,
  id_inventario   INT      NOT NULL,
  id_usuario      INT      NOT NULL,
  tipo_movimiento ENUM('entrada', 'salida', 'ajuste') NOT NULL,
  cantidad        INT      NOT NULL,
  fecha_creacion  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ck_movimiento_cantidad CHECK (cantidad <> 0),
  CONSTRAINT fk_movimiento_inventario FOREIGN KEY (id_inventario)
    REFERENCES inventario (id_inventario) ON DELETE CASCADE,
  CONSTRAINT fk_movimiento_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT
);

-- ---------- Catálogos de pedido ----------
CREATE TABLE estado_pedido (
  id_estado   INT AUTO_INCREMENT PRIMARY KEY,
  nombre      VARCHAR(30) NOT NULL,
  descripcion VARCHAR(255),
  CONSTRAINT uq_estado_nombre UNIQUE (nombre),
  CONSTRAINT ck_estado_nombre CHECK (nombre IN ('pendiente', 'preparacion', 'listo', 'camino', 'entregado', 'rechazado'))
);

CREATE TABLE metodo_entrega (
  id_metodo_entrega INT AUTO_INCREMENT PRIMARY KEY,
  nombre            VARCHAR(50)  NOT NULL,
  costo_envio       DECIMAL(8,2) NOT NULL DEFAULT 0,
  CONSTRAINT uq_metodo_entrega UNIQUE (nombre),
  CONSTRAINT ck_metodo_entrega_costo CHECK (costo_envio >= 0)
);

CREATE TABLE metodo_pago (
  id_metodo_pago INT AUTO_INCREMENT PRIMARY KEY,
  nombre         VARCHAR(50) NOT NULL,
  activo         BOOLEAN     NOT NULL DEFAULT TRUE,
  CONSTRAINT uq_metodo_pago UNIQUE (nombre)
);

-- ---------- Pedidos ----------
CREATE TABLE pedido (
  id_pedido         INT AUTO_INCREMENT PRIMARY KEY,
  id_estudiante     INT           NOT NULL,
  id_cafeteria      INT           NOT NULL,
  id_estado         INT           NOT NULL,
  id_metodo_entrega INT           NOT NULL,
  minutos_estimados SMALLINT,
  total             DECIMAL(10,2) NOT NULL DEFAULT 0,
  notas             VARCHAR(255),
  fecha_creacion    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT ck_pedido_minutos CHECK (minutos_estimados >= 0),
  CONSTRAINT ck_pedido_total CHECK (total >= 0),
  CONSTRAINT fk_pedido_estudiante FOREIGN KEY (id_estudiante)
    REFERENCES estudiante (id_usuario) ON DELETE RESTRICT,
  CONSTRAINT fk_pedido_cafeteria FOREIGN KEY (id_cafeteria)
    REFERENCES cafeteria (id_cafeteria) ON DELETE RESTRICT,
  CONSTRAINT fk_pedido_estado FOREIGN KEY (id_estado)
    REFERENCES estado_pedido (id_estado) ON DELETE RESTRICT,
  CONSTRAINT fk_pedido_metodo_entrega FOREIGN KEY (id_metodo_entrega)
    REFERENCES metodo_entrega (id_metodo_entrega) ON DELETE RESTRICT,
  INDEX ix_pedido_fecha (fecha_creacion)
);

CREATE TABLE detalle_pedido (
  id_detalle      INT AUTO_INCREMENT PRIMARY KEY,
  id_pedido       INT          NOT NULL,
  id_producto     INT          NOT NULL,
  cantidad        SMALLINT     NOT NULL,
  precio_unitario DECIMAL(8,2) NOT NULL,
  CONSTRAINT uq_detalle_producto UNIQUE (id_pedido, id_producto),
  CONSTRAINT ck_detalle_cantidad CHECK (cantidad BETWEEN 1 AND 99),
  CONSTRAINT ck_detalle_precio CHECK (precio_unitario >= 0),
  CONSTRAINT fk_detalle_pedido FOREIGN KEY (id_pedido)
    REFERENCES pedido (id_pedido) ON DELETE CASCADE,
  CONSTRAINT fk_detalle_producto FOREIGN KEY (id_producto)
    REFERENCES producto (id_producto) ON DELETE RESTRICT
);

CREATE TABLE opcion_detalle_pedido (
  id_detalle   INT          NOT NULL,
  id_opcion    INT          NOT NULL,
  precio_extra DECIMAL(8,2) NOT NULL DEFAULT 0,
  PRIMARY KEY (id_detalle, id_opcion),
  CONSTRAINT ck_opcion_detalle_precio CHECK (precio_extra >= 0),
  CONSTRAINT fk_opcion_detalle_detalle FOREIGN KEY (id_detalle)
    REFERENCES detalle_pedido (id_detalle) ON DELETE CASCADE,
  CONSTRAINT fk_opcion_detalle_opcion FOREIGN KEY (id_opcion)
    REFERENCES opcion_producto (id_opcion) ON DELETE RESTRICT
);

CREATE TABLE historial_estado_pedido (
  id_historial INT AUTO_INCREMENT PRIMARY KEY,
  id_pedido    INT      NOT NULL,
  id_estado    INT      NOT NULL,
  cambiado_por INT      NOT NULL,
  fecha_cambio DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_historial_pedido FOREIGN KEY (id_pedido)
    REFERENCES pedido (id_pedido) ON DELETE CASCADE,
  CONSTRAINT fk_historial_estado FOREIGN KEY (id_estado)
    REFERENCES estado_pedido (id_estado) ON DELETE RESTRICT,
  CONSTRAINT fk_historial_usuario FOREIGN KEY (cambiado_por)
    REFERENCES usuario (id_usuario) ON DELETE RESTRICT
);

CREATE TABLE entrega (
  id_entrega       INT AUTO_INCREMENT PRIMARY KEY,
  id_pedido        INT NOT NULL,
  id_repartidor    INT NULL,
  id_ubicacion     INT NOT NULL,
  fecha_asignacion DATETIME,
  fecha_recogido   DATETIME,
  fecha_entregado  DATETIME,
  CONSTRAINT uq_entrega_pedido UNIQUE (id_pedido),
  -- Las fechas deben seguir el orden lógico del reparto
  CONSTRAINT ck_entrega_recogido CHECK (fecha_recogido IS NULL OR fecha_asignacion IS NOT NULL),
  CONSTRAINT ck_entrega_entregado CHECK (fecha_entregado IS NULL OR fecha_recogido IS NOT NULL),
  CONSTRAINT fk_entrega_pedido FOREIGN KEY (id_pedido)
    REFERENCES pedido (id_pedido) ON DELETE CASCADE,
  CONSTRAINT fk_entrega_repartidor FOREIGN KEY (id_repartidor)
    REFERENCES repartidor (id_usuario) ON DELETE SET NULL,
  CONSTRAINT fk_entrega_ubicacion FOREIGN KEY (id_ubicacion)
    REFERENCES ubicacion (id_ubicacion) ON DELETE RESTRICT
);

CREATE TABLE pago (
  id_pago        INT AUTO_INCREMENT PRIMARY KEY,
  id_pedido      INT           NOT NULL,
  id_metodo_pago INT           NOT NULL,
  monto          DECIMAL(10,2) NOT NULL,
  estado_pago    ENUM('pendiente', 'pagado', 'rechazado', 'reembolsado') NOT NULL DEFAULT 'pendiente',
  fecha_pago     DATETIME,
  CONSTRAINT uq_pago_pedido UNIQUE (id_pedido),
  CONSTRAINT ck_pago_monto CHECK (monto > 0),
  CONSTRAINT ck_pago_fecha CHECK (estado_pago <> 'pagado' OR fecha_pago IS NOT NULL),
  CONSTRAINT fk_pago_pedido FOREIGN KEY (id_pedido)
    REFERENCES pedido (id_pedido) ON DELETE CASCADE,
  CONSTRAINT fk_pago_metodo FOREIGN KEY (id_metodo_pago)
    REFERENCES metodo_pago (id_metodo_pago) ON DELETE RESTRICT
);

CREATE TABLE resena (
  id_resena      INT AUTO_INCREMENT PRIMARY KEY,
  id_pedido      INT          NOT NULL,
  calificacion   TINYINT      NOT NULL,
  comentario     VARCHAR(500),
  fecha_creacion DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT uq_resena_pedido UNIQUE (id_pedido),
  CONSTRAINT ck_resena_calificacion CHECK (calificacion BETWEEN 1 AND 5),
  CONSTRAINT fk_resena_pedido FOREIGN KEY (id_pedido)
    REFERENCES pedido (id_pedido) ON DELETE CASCADE
);

CREATE TABLE notificacion (
  id_notificacion INT AUTO_INCREMENT PRIMARY KEY,
  id_usuario      INT          NOT NULL,
  id_pedido       INT          NULL,
  mensaje         VARCHAR(255) NOT NULL,
  leida           BOOLEAN      NOT NULL DEFAULT FALSE,
  fecha_creacion  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notificacion_usuario FOREIGN KEY (id_usuario)
    REFERENCES usuario (id_usuario) ON DELETE CASCADE,
  CONSTRAINT fk_notificacion_pedido FOREIGN KEY (id_pedido)
    REFERENCES pedido (id_pedido) ON DELETE CASCADE
);


-- =====================================================================
-- 2. SQL PROCEDURAL · funciones, procedimientos almacenados y triggers
-- =====================================================================
DELIMITER $$

-- ---------------------------------------------------------------------
-- fn_calcular_total: subtotal de líneas + extras de opciones + envío
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_calcular_total(p_id_pedido INT)
RETURNS DECIMAL(10,2)
READS SQL DATA
BEGIN
  DECLARE v_subtotal DECIMAL(10,2) DEFAULT 0;
  DECLARE v_extras   DECIMAL(10,2) DEFAULT 0;
  DECLARE v_envio    DECIMAL(10,2) DEFAULT 0;

  SET v_subtotal = (SELECT COALESCE(SUM(d.cantidad * d.precio_unitario), 0)
                      FROM detalle_pedido d
                     WHERE d.id_pedido = p_id_pedido);

  SET v_extras = (SELECT COALESCE(SUM(o.precio_extra * d.cantidad), 0)
                    FROM opcion_detalle_pedido o
                    JOIN detalle_pedido d ON d.id_detalle = o.id_detalle
                   WHERE d.id_pedido = p_id_pedido);

  SET v_envio = (SELECT me.costo_envio
                   FROM pedido p
                   JOIN metodo_entrega me ON me.id_metodo_entrega = p.id_metodo_entrega
                  WHERE p.id_pedido = p_id_pedido);

  RETURN v_subtotal + v_extras + COALESCE(v_envio, 0);
END$$

-- ---------------------------------------------------------------------
-- fn_rol_usuario: rol de la aplicación según la tabla de subtipo
-- ---------------------------------------------------------------------
CREATE FUNCTION fn_rol_usuario(p_id_usuario INT)
RETURNS VARCHAR(20)
READS SQL DATA
BEGIN
  IF EXISTS (SELECT 1 FROM administrador WHERE id_usuario = p_id_usuario) THEN RETURN 'admin'; END IF;
  IF EXISTS (SELECT 1 FROM personal_cafeteria WHERE id_usuario = p_id_usuario) THEN RETURN 'cafeteria'; END IF;
  IF EXISTS (SELECT 1 FROM repartidor WHERE id_usuario = p_id_usuario) THEN RETURN 'repartidor'; END IF;
  IF EXISTS (SELECT 1 FROM estudiante WHERE id_usuario = p_id_usuario) THEN RETURN 'estudiante'; END IF;
  RETURN NULL;
END$$

-- ---------------------------------------------------------------------
-- sp_crear_pedido: TRANSACCIÓN ACID con aislamiento SERIALIZABLE
--   crea pedido + detalle (el trigger descuenta inventario) + entrega
--   + pago, calcula el total con fn_calcular_total y hace COMMIT.
--   Cualquier error (stock insuficiente, CHECK, FK...) => ROLLBACK.
--   p_lineas: JSON '[{"id_producto":1,"cantidad":2}, ...]'
-- ---------------------------------------------------------------------
CREATE PROCEDURE sp_crear_pedido(
  IN  p_id_estudiante INT,
  IN  p_modalidad     VARCHAR(20),
  IN  p_id_ubicacion  INT,
  IN  p_notas         VARCHAR(255),
  IN  p_lineas        LONGTEXT,
  OUT p_id_pedido     INT,
  OUT p_total         DECIMAL(10,2)
)
MODIFIES SQL DATA
BEGIN
  DECLARE v_i                 INT DEFAULT 0;
  DECLARE v_n                 INT DEFAULT 0;
  DECLARE v_id_producto       INT;
  DECLARE v_cantidad          INT;
  DECLARE v_nombre            VARCHAR(100);
  DECLARE v_precio            DECIMAL(8,2);
  DECLARE v_disponible        BOOLEAN;
  DECLARE v_existencias       INT;
  DECLARE v_minutos_producto  INT;
  DECLARE v_cafeteria_producto INT;
  DECLARE v_id_cafeteria      INT;
  DECLARE v_id_metodo_entrega INT;
  DECLARE v_id_metodo_pago    INT;
  DECLARE v_id_pendiente      INT;
  DECLARE v_minutos           INT DEFAULT 0;
  DECLARE v_mensaje           VARCHAR(255);

  -- Atomicidad: cualquier excepción deshace todo lo hecho en la transacción
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    SET p_id_pedido = NULL;
    SET p_total = NULL;
    RESIGNAL;
  END;

  -- Validaciones previas (no tocan datos)
  IF p_lineas IS NULL OR JSON_VALID(p_lineas) = 0 OR JSON_LENGTH(p_lineas) = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El pedido debe tener al menos una línea';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM estudiante e JOIN usuario u ON u.id_usuario = e.id_usuario
                  WHERE e.id_usuario = p_id_estudiante AND u.activo) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Solo un estudiante activo puede crear pedidos';
  END IF;

  SET v_id_metodo_entrega = (SELECT id_metodo_entrega FROM metodo_entrega WHERE nombre = p_modalidad);
  IF v_id_metodo_entrega IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Modalidad no válida: use entrega o recogida';
  END IF;

  IF p_modalidad = 'entrega'
     AND (p_id_ubicacion IS NULL OR NOT EXISTS (SELECT 1 FROM ubicacion WHERE id_ubicacion = p_id_ubicacion)) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'La entrega requiere un punto de entrega válido';
  END IF;

  SET v_id_metodo_pago = (SELECT id_metodo_pago FROM metodo_pago WHERE nombre = 'efectivo' AND activo);
  SET v_id_pendiente   = (SELECT id_estado FROM estado_pedido WHERE nombre = 'pendiente');
  SET v_n = JSON_LENGTH(p_lineas);

  -- Aislamiento explícito: dos estudiantes pidiendo la última unidad no
  -- pueden leer el mismo stock; el segundo espera al COMMIT del primero.
  SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;
  START TRANSACTION;

  SET v_id_cafeteria = (SELECT id_cafeteria FROM producto
                         WHERE id_producto = CAST(JSON_UNQUOTE(JSON_EXTRACT(p_lineas, '$[0].id_producto')) AS SIGNED));
  IF v_id_cafeteria IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Producto inexistente en la primera línea';
  END IF;

  INSERT INTO pedido (id_estudiante, id_cafeteria, id_estado, id_metodo_entrega, notas)
  VALUES (p_id_estudiante, v_id_cafeteria, v_id_pendiente, v_id_metodo_entrega, NULLIF(TRIM(p_notas), ''));
  SET p_id_pedido = LAST_INSERT_ID();

  WHILE v_i < v_n DO
    SET v_id_producto = CAST(JSON_UNQUOTE(JSON_EXTRACT(p_lineas, CONCAT('$[', v_i, '].id_producto'))) AS SIGNED);
    SET v_cantidad    = CAST(JSON_UNQUOTE(JSON_EXTRACT(p_lineas, CONCAT('$[', v_i, '].cantidad'))) AS SIGNED);
    SET v_precio = NULL;

    -- Bloqueo de fila (FOR UPDATE) sobre producto e inventario
    SELECT p.nombre, p.precio, p.disponible, p.id_cafeteria, p.minutos_preparacion, i.existencias
      INTO v_nombre, v_precio, v_disponible, v_cafeteria_producto, v_minutos_producto, v_existencias
      FROM producto p
      JOIN inventario i ON i.id_producto = p.id_producto
     WHERE p.id_producto = v_id_producto
       FOR UPDATE;

    IF v_precio IS NULL THEN
      SET v_mensaje = CONCAT('Producto ', COALESCE(v_id_producto, '?'), ' inexistente');
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_mensaje;
    END IF;
    IF v_cantidad IS NULL OR v_cantidad NOT BETWEEN 1 AND 99 THEN
      SET v_mensaje = CONCAT('Cantidad inválida para ', v_nombre);
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_mensaje;
    END IF;
    IF NOT v_disponible THEN
      SET v_mensaje = CONCAT(v_nombre, ' está agotado');
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_mensaje;
    END IF;
    IF v_cafeteria_producto <> v_id_cafeteria THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Todos los productos deben ser de la misma cafetería';
    END IF;
    IF v_existencias < v_cantidad THEN
      SET v_mensaje = CONCAT('Existencias insuficientes de ', v_nombre, ' (quedan ', v_existencias, ')');
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_mensaje;
    END IF;

    -- trg_detalle_descuenta_inventario resta existencias y registra la salida
    INSERT INTO detalle_pedido (id_pedido, id_producto, cantidad, precio_unitario)
    VALUES (p_id_pedido, v_id_producto, v_cantidad, v_precio);

    SET v_minutos = GREATEST(v_minutos, v_minutos_producto);
    SET v_i = v_i + 1;
  END WHILE;

  IF p_modalidad = 'entrega' THEN
    INSERT INTO entrega (id_pedido, id_ubicacion) VALUES (p_id_pedido, p_id_ubicacion);
    SET v_minutos = v_minutos + 10;
  END IF;

  SET p_total = fn_calcular_total(p_id_pedido);
  UPDATE pedido SET total = p_total, minutos_estimados = v_minutos WHERE id_pedido = p_id_pedido;

  INSERT INTO pago (id_pedido, id_metodo_pago, monto) VALUES (p_id_pedido, v_id_metodo_pago, p_total);

  COMMIT;
END$$

-- ---------------------------------------------------------------------
-- sp_cambiar_estado: valida en la BD quién puede mover cada estado
--   Cafetería/Admin: pendiente->preparacion|rechazado, preparacion->listo,
--                    listo->entregado (solo recogida)
--   Repartidor asignado: listo->camino, camino->entregado (solo entrega)
-- ---------------------------------------------------------------------
CREATE PROCEDURE sp_cambiar_estado(
  IN p_id_pedido    INT,
  IN p_nuevo_estado VARCHAR(30),
  IN p_id_usuario   INT
)
MODIFIES SQL DATA
BEGIN
  DECLARE v_rol           VARCHAR(20);
  DECLARE v_estado_actual VARCHAR(30);
  DECLARE v_modalidad     VARCHAR(50);
  DECLARE v_id_cafeteria  INT;
  DECLARE v_id_repartidor INT;
  DECLARE v_id_nuevo      INT;
  DECLARE v_permitido     BOOLEAN DEFAULT FALSE;
  DECLARE v_mensaje       VARCHAR(255);

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    SET @id_usuario_app = NULL;
    RESIGNAL;
  END;

  SET v_rol = fn_rol_usuario(p_id_usuario);
  IF v_rol IS NULL OR NOT EXISTS (SELECT 1 FROM usuario WHERE id_usuario = p_id_usuario AND activo) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Usuario inexistente o desactivado';
  END IF;

  SET v_id_nuevo = (SELECT id_estado FROM estado_pedido WHERE nombre = p_nuevo_estado);
  IF v_id_nuevo IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Estado de pedido desconocido';
  END IF;

  SET TRANSACTION ISOLATION LEVEL READ COMMITTED;
  START TRANSACTION;

  SELECT ep.nombre, me.nombre, p.id_cafeteria, en.id_repartidor
    INTO v_estado_actual, v_modalidad, v_id_cafeteria, v_id_repartidor
    FROM pedido p
    JOIN estado_pedido ep  ON ep.id_estado = p.id_estado
    JOIN metodo_entrega me ON me.id_metodo_entrega = p.id_metodo_entrega
    LEFT JOIN entrega en   ON en.id_pedido = p.id_pedido
   WHERE p.id_pedido = p_id_pedido
     FOR UPDATE;

  IF v_estado_actual IS NULL THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Pedido inexistente';
  END IF;

  IF v_rol IN ('admin', 'cafeteria') THEN
    IF v_rol = 'cafeteria' AND NOT EXISTS (SELECT 1 FROM personal_cafeteria
                                            WHERE id_usuario = p_id_usuario AND id_cafeteria = v_id_cafeteria) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El pedido pertenece a otra cafetería';
    END IF;
    SET v_permitido = (v_estado_actual = 'pendiente'   AND p_nuevo_estado IN ('preparacion', 'rechazado'))
                   OR (v_estado_actual = 'preparacion' AND p_nuevo_estado = 'listo')
                   OR (v_estado_actual = 'listo'       AND p_nuevo_estado = 'entregado' AND v_modalidad = 'recogida');
  ELSEIF v_rol = 'repartidor' THEN
    IF v_modalidad <> 'entrega' OR v_id_repartidor IS NULL OR v_id_repartidor <> p_id_usuario THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Solo el repartidor asignado puede avanzar este pedido';
    END IF;
    SET v_permitido = (v_estado_actual = 'listo'  AND p_nuevo_estado = 'camino')
                   OR (v_estado_actual = 'camino' AND p_nuevo_estado = 'entregado');
  END IF;

  IF NOT v_permitido THEN
    SET v_mensaje = CONCAT('Transición no permitida para ', v_rol, ': ', v_estado_actual, ' -> ', p_nuevo_estado);
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_mensaje;
  END IF;

  -- El trigger trg_pedido_audita_estado lee @id_usuario_app para el historial
  SET @id_usuario_app = p_id_usuario;
  UPDATE pedido SET id_estado = v_id_nuevo WHERE id_pedido = p_id_pedido;

  IF p_nuevo_estado = 'camino' THEN
    UPDATE entrega SET fecha_recogido = NOW() WHERE id_pedido = p_id_pedido;
  ELSEIF p_nuevo_estado = 'entregado' THEN
    UPDATE entrega SET fecha_entregado = NOW() WHERE id_pedido = p_id_pedido;
    UPDATE pago SET estado_pago = 'pagado', fecha_pago = NOW() WHERE id_pedido = p_id_pedido;
  ELSEIF p_nuevo_estado = 'rechazado' THEN
    UPDATE pago SET estado_pago = 'rechazado' WHERE id_pedido = p_id_pedido;
  END IF;

  COMMIT;
  SET @id_usuario_app = NULL;
END$$

-- ---------------------------------------------------------------------
-- sp_asignar_repartidor: un repartidor disponible toma una entrega libre
--   (UPDATE condicional + ROW_COUNT evita que dos lo tomen a la vez)
-- ---------------------------------------------------------------------
CREATE PROCEDURE sp_asignar_repartidor(
  IN p_id_pedido     INT,
  IN p_id_repartidor INT
)
MODIFIES SQL DATA
BEGIN
  DECLARE v_estado      VARCHAR(30);
  DECLARE v_estudiante  INT;
  DECLARE v_nombre      VARCHAR(150);

  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  IF NOT EXISTS (SELECT 1 FROM repartidor r JOIN usuario u ON u.id_usuario = r.id_usuario
                  WHERE r.id_usuario = p_id_repartidor AND r.disponible AND u.activo) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Repartidor inexistente o no disponible';
  END IF;

  START TRANSACTION;

  SELECT ep.nombre, p.id_estudiante INTO v_estado, v_estudiante
    FROM pedido p JOIN estado_pedido ep ON ep.id_estado = p.id_estado
   WHERE p.id_pedido = p_id_pedido
     FOR UPDATE;

  IF v_estado IS NULL OR v_estado NOT IN ('preparacion', 'listo') THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El pedido no está disponible para asignación';
  END IF;

  UPDATE entrega
     SET id_repartidor = p_id_repartidor, fecha_asignacion = NOW()
   WHERE id_pedido = p_id_pedido AND id_repartidor IS NULL;

  IF ROW_COUNT() = 0 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'El pedido ya tiene repartidor o es para recoger';
  END IF;

  SET v_nombre = (SELECT CONCAT(nombres, ' ', apellidos) FROM usuario WHERE id_usuario = p_id_repartidor);
  INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
  VALUES (v_estudiante, p_id_pedido, CONCAT('Tu pedido #', p_id_pedido, ' lo entregará ', v_nombre));

  COMMIT;
END$$

-- ---------------------------------------------------------------------
-- sp_registrar_resena: crea o edita la reseña del estudiante dueño
--   (trg_resena_valida_entregado rechaza pedidos no entregados)
-- ---------------------------------------------------------------------
CREATE PROCEDURE sp_registrar_resena(
  IN p_id_pedido     INT,
  IN p_id_estudiante INT,
  IN p_calificacion  TINYINT,
  IN p_comentario    VARCHAR(500)
)
MODIFIES SQL DATA
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pedido WHERE id_pedido = p_id_pedido AND id_estudiante = p_id_estudiante) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Solo el estudiante del pedido puede reseñarlo';
  END IF;

  INSERT INTO resena (id_pedido, calificacion, comentario)
  VALUES (p_id_pedido, p_calificacion, NULLIF(TRIM(p_comentario), ''))
  ON DUPLICATE KEY UPDATE calificacion = VALUES(calificacion),
                          comentario = VALUES(comentario),
                          fecha_creacion = CURRENT_TIMESTAMP;
END$$

-- ---------------------------------------------------------------------
-- TRIGGERS
-- ---------------------------------------------------------------------

-- Historial: estado inicial de cada pedido + aviso al estudiante
CREATE TRIGGER trg_pedido_historial_inicial
AFTER INSERT ON pedido
FOR EACH ROW
BEGIN
  INSERT INTO historial_estado_pedido (id_pedido, id_estado, cambiado_por)
  VALUES (NEW.id_pedido, NEW.id_estado, NEW.id_estudiante);

  INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
  VALUES (NEW.id_estudiante, NEW.id_pedido, CONCAT('Pedido #', NEW.id_pedido, ' recibido; pendiente de confirmación'));

  -- Aviso al personal de la cafetería del pedido
  INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
  SELECT pc.id_usuario, NEW.id_pedido, CONCAT('Nuevo pedido #', NEW.id_pedido, ' por confirmar')
    FROM personal_cafeteria pc
   WHERE pc.id_cafeteria = NEW.id_cafeteria;
END$$

-- Integridad: la máquina de estados se respeta aunque el UPDATE no venga del SP
CREATE TRIGGER trg_pedido_valida_transicion
BEFORE UPDATE ON pedido
FOR EACH ROW
BEGIN
  DECLARE v_anterior VARCHAR(30);
  DECLARE v_nuevo    VARCHAR(30);
  DECLARE v_mensaje  VARCHAR(255);

  IF NEW.id_estado <> OLD.id_estado THEN
    SET v_anterior = (SELECT nombre FROM estado_pedido WHERE id_estado = OLD.id_estado);
    SET v_nuevo    = (SELECT nombre FROM estado_pedido WHERE id_estado = NEW.id_estado);
    IF NOT ((v_anterior = 'pendiente'   AND v_nuevo IN ('preparacion', 'rechazado'))
         OR (v_anterior = 'preparacion' AND v_nuevo = 'listo')
         OR (v_anterior = 'listo'       AND v_nuevo IN ('camino', 'entregado'))
         OR (v_anterior = 'camino'      AND v_nuevo = 'entregado')) THEN
      SET v_mensaje = CONCAT('Transición de estado inválida: ', v_anterior, ' -> ', v_nuevo);
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = v_mensaje;
    END IF;
  END IF;
END$$

-- Auditoría de cambios de estado + devolución de inventario al rechazar
CREATE TRIGGER trg_pedido_audita_estado
AFTER UPDATE ON pedido
FOR EACH ROW
BEGIN
  DECLARE v_actor  INT;
  DECLARE v_estado VARCHAR(30);
  DECLARE v_texto  VARCHAR(255);

  IF NEW.id_estado <> OLD.id_estado THEN
    SET v_actor = COALESCE(@id_usuario_app, NEW.id_estudiante);
    SELECT nombre, descripcion INTO v_estado, v_texto FROM estado_pedido WHERE id_estado = NEW.id_estado;

    INSERT INTO historial_estado_pedido (id_pedido, id_estado, cambiado_por)
    VALUES (NEW.id_pedido, NEW.id_estado, v_actor);

    INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
    VALUES (NEW.id_estudiante, NEW.id_pedido, CONCAT('Tu pedido #', NEW.id_pedido, ': ', v_texto));

    IF v_estado = 'listo' THEN
      INSERT INTO notificacion (id_usuario, id_pedido, mensaje)
      SELECT en.id_repartidor, NEW.id_pedido, CONCAT('Pedido #', NEW.id_pedido, ' listo para recoger en cafetería')
        FROM entrega en
       WHERE en.id_pedido = NEW.id_pedido AND en.id_repartidor IS NOT NULL;
    END IF;

    IF v_estado = 'rechazado' THEN
      UPDATE inventario i
        JOIN detalle_pedido d ON d.id_producto = i.id_producto
         SET i.existencias = i.existencias + d.cantidad
       WHERE d.id_pedido = NEW.id_pedido;

      INSERT INTO movimiento_inventario (id_inventario, id_usuario, tipo_movimiento, cantidad)
      SELECT i.id_inventario, v_actor, 'entrada', d.cantidad
        FROM detalle_pedido d
        JOIN inventario i ON i.id_producto = d.id_producto
       WHERE d.id_pedido = NEW.id_pedido;
    END IF;
  END IF;
END$$

-- Inventario: cada línea de pedido descuenta existencias y deja su movimiento
CREATE TRIGGER trg_detalle_descuenta_inventario
AFTER INSERT ON detalle_pedido
FOR EACH ROW
BEGIN
  DECLARE v_estudiante INT;

  SET v_estudiante = (SELECT id_estudiante FROM pedido WHERE id_pedido = NEW.id_pedido);

  -- Si no alcanza, ck_inventario_existencias falla y el SP hace ROLLBACK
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
END$$

-- Reseñas: solo sobre pedidos entregados
CREATE TRIGGER trg_resena_valida_entregado
BEFORE INSERT ON resena
FOR EACH ROW
BEGIN
  IF (SELECT ep.nombre FROM pedido p JOIN estado_pedido ep ON ep.id_estado = p.id_estado
       WHERE p.id_pedido = NEW.id_pedido) <> 'entregado' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Solo se pueden reseñar pedidos entregados';
  END IF;
END$$

DELIMITER ;


-- =====================================================================
-- 3. VISTAS · joins, subconsultas y agregados para la API y reportes
-- =====================================================================

-- Catálogo para el menú (JOIN de 4 tablas)
CREATE VIEW v_catalogo AS
SELECT p.id_producto,
       p.nombre,
       p.descripcion,
       p.precio,
       p.minutos_preparacion,
       p.url_imagen,
       p.disponible,
       c.id_categoria,
       c.nombre                                     AS categoria,
       p.id_cafeteria,
       caf.nombre                                   AS cafeteria,
       COALESCE(i.existencias, 0)                   AS existencias,
       COALESCE(i.existencias_minimas, 0)           AS existencias_minimas,
       (p.disponible AND COALESCE(i.existencias, 0) > 0) AS se_puede_pedir
  FROM producto p
  JOIN categoria c   ON c.id_categoria = p.id_categoria
  JOIN cafeteria caf ON caf.id_cafeteria = p.id_cafeteria
  LEFT JOIN inventario i ON i.id_producto = p.id_producto;

-- Credenciales para el login (la cuenta pública solo ve esto, no la tabla)
CREATE VIEW v_credenciales AS
SELECT u.id_usuario,
       u.correo,
       u.contrasena_hash,
       u.activo,
       CONCAT_WS(' ', u.nombres, NULLIF(u.apellidos, '')) AS nombre,
       fn_rol_usuario(u.id_usuario)                       AS rol
  FROM usuario u;

-- Usuarios para administración (sin hash)
CREATE VIEW v_usuarios AS
SELECT u.id_usuario,
       CONCAT_WS(' ', u.nombres, NULLIF(u.apellidos, '')) AS nombre,
       u.correo,
       u.telefono,
       u.activo,
       u.fecha_creacion,
       fn_rol_usuario(u.id_usuario) AS rol,
       e.numero_control,
       pc.id_cafeteria,
       r.disponible                 AS repartidor_disponible
  FROM usuario u
  LEFT JOIN estudiante e          ON e.id_usuario = u.id_usuario
  LEFT JOIN personal_cafeteria pc ON pc.id_usuario = u.id_usuario
  LEFT JOIN repartidor r          ON r.id_usuario = u.id_usuario;

-- Pedido completo en una fila (JOIN de 11 tablas + subconsulta correlacionada)
CREATE VIEW v_pedidos_detalle AS
SELECT p.id_pedido,
       p.id_estudiante,
       CONCAT_WS(' ', ue.nombres, NULLIF(ue.apellidos, ''))  AS estudiante,
       p.id_cafeteria,
       caf.nombre                                           AS cafeteria,
       ep.nombre                                            AS estado,
       ep.descripcion                                       AS estado_descripcion,
       me.nombre                                            AS modalidad,
       me.costo_envio,
       en.id_ubicacion,
       CASE WHEN en.id_ubicacion IS NULL THEN caf.nombre
            ELSE CONCAT(ed.nombre, ' · ', ub.nombre) END   AS punto_entrega,
       en.id_repartidor,
       CONCAT_WS(' ', ur.nombres, NULLIF(ur.apellidos, ''))  AS repartidor,
       p.total,
       p.minutos_estimados,
       p.notas,
       p.fecha_creacion,
       pg.estado_pago,
       mp.nombre                                            AS metodo_pago,
       (SELECT GROUP_CONCAT(CONCAT(d.cantidad, ' × ', pr.nombre) ORDER BY d.id_detalle SEPARATOR ', ')
          FROM detalle_pedido d
          JOIN producto pr ON pr.id_producto = d.id_producto
         WHERE d.id_pedido = p.id_pedido)                   AS resumen_productos,
       r.calificacion,
       r.comentario                                         AS resena,
       r.fecha_creacion                                     AS fecha_resena
  FROM pedido p
  JOIN usuario ue         ON ue.id_usuario = p.id_estudiante
  JOIN cafeteria caf      ON caf.id_cafeteria = p.id_cafeteria
  JOIN estado_pedido ep   ON ep.id_estado = p.id_estado
  JOIN metodo_entrega me  ON me.id_metodo_entrega = p.id_metodo_entrega
  LEFT JOIN entrega en    ON en.id_pedido = p.id_pedido
  LEFT JOIN ubicacion ub  ON ub.id_ubicacion = en.id_ubicacion
  LEFT JOIN edificio ed   ON ed.id_edificio = ub.id_edificio
  LEFT JOIN usuario ur    ON ur.id_usuario = en.id_repartidor
  LEFT JOIN pago pg       ON pg.id_pedido = p.id_pedido
  LEFT JOIN metodo_pago mp ON mp.id_metodo_pago = pg.id_metodo_pago
  LEFT JOIN resena r      ON r.id_pedido = p.id_pedido;

-- Historial de estados legible
CREATE VIEW v_historial_pedido AS
SELECT h.id_historial,
       h.id_pedido,
       ep.nombre AS estado,
       ep.descripcion,
       CONCAT_WS(' ', u.nombres, NULLIF(u.apellidos, '')) AS cambiado_por,
       fn_rol_usuario(u.id_usuario) AS rol,
       h.fecha_cambio
  FROM historial_estado_pedido h
  JOIN estado_pedido ep ON ep.id_estado = h.id_estado
  JOIN usuario u        ON u.id_usuario = h.cambiado_por;

-- Reporte: indicadores generales (subconsultas escalares)
CREATE VIEW v_reporte_indicadores AS
SELECT (SELECT COUNT(*) FROM pedido) AS pedidos,
       (SELECT COUNT(*) FROM pedido p JOIN estado_pedido ep ON ep.id_estado = p.id_estado
         WHERE ep.nombre NOT IN ('entregado', 'rechazado')) AS activos,
       (SELECT COUNT(*) FROM pedido p JOIN estado_pedido ep ON ep.id_estado = p.id_estado
         WHERE ep.nombre = 'entregado') AS entregados,
       (SELECT COALESCE(SUM(p.total), 0) FROM pedido p JOIN estado_pedido ep ON ep.id_estado = p.id_estado
         WHERE ep.nombre = 'entregado') AS ventas,
       (SELECT ROUND(AVG(calificacion), 2) FROM resena) AS calificacion_promedio;

-- Reporte: pedidos por estado (LEFT JOIN para incluir estados en cero)
CREATE VIEW v_reporte_estados AS
SELECT ep.id_estado, ep.nombre AS estado, ep.descripcion, COUNT(p.id_pedido) AS pedidos
  FROM estado_pedido ep
  LEFT JOIN pedido p ON p.id_estado = ep.id_estado
 GROUP BY ep.id_estado, ep.nombre, ep.descripcion;

-- Reporte: ventas por producto (solo pedidos entregados)
CREATE VIEW v_reporte_ventas_producto AS
SELECT pr.id_producto,
       pr.nombre      AS producto,
       c.nombre       AS categoria,
       SUM(d.cantidad) AS unidades,
       SUM(d.cantidad * d.precio_unitario) AS ingresos
  FROM detalle_pedido d
  JOIN pedido p        ON p.id_pedido = d.id_pedido
  JOIN estado_pedido ep ON ep.id_estado = p.id_estado
  JOIN producto pr     ON pr.id_producto = d.id_producto
  JOIN categoria c     ON c.id_categoria = pr.id_categoria
 WHERE ep.nombre = 'entregado'
 GROUP BY pr.id_producto, pr.nombre, c.nombre;

-- Reporte: ventas por día
CREATE VIEW v_reporte_ventas_diarias AS
SELECT DATE(p.fecha_creacion) AS fecha,
       COUNT(*)               AS pedidos,
       SUM(p.total)           AS ventas,
       ROUND(AVG(p.total), 2) AS ticket_promedio
  FROM pedido p
  JOIN estado_pedido ep ON ep.id_estado = p.id_estado
 WHERE ep.nombre = 'entregado'
 GROUP BY DATE(p.fecha_creacion);

-- Reporte: desempeño de repartidores (entregas y calificación promedio)
CREATE VIEW v_reporte_repartidores AS
SELECT r.id_usuario AS id_repartidor,
       CONCAT_WS(' ', u.nombres, NULLIF(u.apellidos, '')) AS repartidor,
       r.tipo_vehiculo,
       r.disponible,
       COUNT(en.fecha_entregado)    AS entregas_completadas,
       ROUND(AVG(rs.calificacion), 2) AS calificacion_promedio
  FROM repartidor r
  JOIN usuario u        ON u.id_usuario = r.id_usuario
  LEFT JOIN entrega en  ON en.id_repartidor = r.id_usuario
  LEFT JOIN resena rs   ON rs.id_pedido = en.id_pedido
 GROUP BY r.id_usuario, u.nombres, u.apellidos, r.tipo_vehiculo, r.disponible;

-- Reporte: productos que nunca se han vendido (subconsulta NOT EXISTS)
CREATE VIEW v_productos_sin_ventas AS
SELECT p.id_producto, p.nombre, c.nombre AS categoria, p.precio
  FROM producto p
  JOIN categoria c ON c.id_categoria = p.id_categoria
 WHERE NOT EXISTS (SELECT 1 FROM detalle_pedido d WHERE d.id_producto = p.id_producto);

-- Reporte: estudiantes que gastan más que el ticket promedio (subconsulta en HAVING)
CREATE VIEW v_estudiantes_sobre_promedio AS
SELECT e.id_usuario,
       CONCAT_WS(' ', u.nombres, NULLIF(u.apellidos, '')) AS estudiante,
       e.numero_control,
       COUNT(p.id_pedido) AS pedidos,
       SUM(p.total)       AS gastado
  FROM estudiante e
  JOIN usuario u ON u.id_usuario = e.id_usuario
  JOIN pedido p  ON p.id_estudiante = e.id_usuario
 WHERE p.id_estado = (SELECT id_estado FROM estado_pedido WHERE nombre = 'entregado')
 GROUP BY e.id_usuario, u.nombres, u.apellidos, e.numero_control
HAVING SUM(p.total) > (SELECT AVG(p2.total) FROM pedido p2
                         WHERE p2.id_estado = (SELECT id_estado FROM estado_pedido WHERE nombre = 'entregado'));

-- Reporte: inventario en o bajo el mínimo
CREATE VIEW v_inventario_bajo AS
SELECT p.id_producto, p.nombre, i.existencias, i.existencias_minimas, p.disponible
  FROM inventario i
  JOIN producto p ON p.id_producto = i.id_producto
 WHERE i.existencias <= i.existencias_minimas;


-- =====================================================================
-- 4. ROLES, USUARIOS DE BD Y PRIVILEGIOS
--    La API se conecta con una cuenta distinta según el rol del usuario
--    que inició sesión y activa su rol con SET ROLE. Así la BD, y no solo
--    JavaScript, decide qué puede hacer cada perfil.
-- =====================================================================
DROP USER IF EXISTS 'bison_publico'@'localhost', 'bison_estudiante'@'localhost',
                    'bison_cafeteria'@'localhost', 'bison_repartidor'@'localhost',
                    'bison_admin'@'localhost';
DROP ROLE IF EXISTS rol_publico;
DROP ROLE IF EXISTS rol_estudiante;
DROP ROLE IF EXISTS rol_cafeteria;
DROP ROLE IF EXISTS rol_repartidor;
DROP ROLE IF EXISTS rol_admin;

CREATE ROLE rol_publico;
CREATE ROLE rol_estudiante;
CREATE ROLE rol_cafeteria;
CREATE ROLE rol_repartidor;
CREATE ROLE rol_admin;

-- rol_publico: login y registro (sin sesión). Ve credenciales solo por la vista.
GRANT SELECT ON cafeteria_tec2.v_credenciales TO rol_publico;
GRANT SELECT ON cafeteria_tec2.v_catalogo     TO rol_publico;
GRANT SELECT ON cafeteria_tec2.categoria      TO rol_publico;
GRANT SELECT ON cafeteria_tec2.ubicacion      TO rol_publico;
GRANT SELECT ON cafeteria_tec2.edificio       TO rol_publico;
GRANT SELECT ON cafeteria_tec2.metodo_entrega TO rol_publico;
GRANT SELECT ON cafeteria_tec2.cafeteria      TO rol_publico;
GRANT INSERT (nombres, apellidos, correo, contrasena_hash, telefono) ON cafeteria_tec2.usuario TO rol_publico;
GRANT INSERT ON cafeteria_tec2.estudiante TO rol_publico;

-- rol_estudiante: consulta catálogo y sus pedidos; crea pedidos SOLO vía SP
GRANT SELECT ON cafeteria_tec2.v_catalogo        TO rol_estudiante;
GRANT SELECT ON cafeteria_tec2.categoria         TO rol_estudiante;
GRANT SELECT ON cafeteria_tec2.ubicacion         TO rol_estudiante;
GRANT SELECT ON cafeteria_tec2.edificio          TO rol_estudiante;
GRANT SELECT ON cafeteria_tec2.metodo_entrega    TO rol_estudiante;
GRANT SELECT ON cafeteria_tec2.v_pedidos_detalle TO rol_estudiante;
GRANT SELECT ON cafeteria_tec2.v_historial_pedido TO rol_estudiante;
GRANT SELECT ON cafeteria_tec2.detalle_pedido    TO rol_estudiante;
GRANT SELECT ON cafeteria_tec2.notificacion      TO rol_estudiante;
GRANT UPDATE (leida) ON cafeteria_tec2.notificacion TO rol_estudiante;
GRANT SELECT (id_usuario), UPDATE (nombres, apellidos, telefono) ON cafeteria_tec2.usuario TO rol_estudiante;
GRANT EXECUTE ON PROCEDURE cafeteria_tec2.sp_crear_pedido     TO rol_estudiante;
GRANT EXECUTE ON PROCEDURE cafeteria_tec2.sp_registrar_resena TO rol_estudiante;
GRANT EXECUTE ON FUNCTION  cafeteria_tec2.fn_calcular_total   TO rol_estudiante;

-- rol_cafeteria: CRUD de catálogo e inventario, avanza pedidos vía SP, reportes
GRANT SELECT, INSERT, UPDATE, DELETE ON cafeteria_tec2.producto              TO rol_cafeteria;
GRANT SELECT, INSERT, UPDATE, DELETE ON cafeteria_tec2.categoria             TO rol_cafeteria;
GRANT SELECT, INSERT, UPDATE, DELETE ON cafeteria_tec2.opcion_producto       TO rol_cafeteria;
GRANT SELECT, INSERT, UPDATE         ON cafeteria_tec2.inventario            TO rol_cafeteria;
GRANT SELECT, INSERT                 ON cafeteria_tec2.movimiento_inventario TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.v_catalogo                TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.ubicacion                 TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.edificio                  TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.metodo_entrega            TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.personal_cafeteria        TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.detalle_pedido            TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.notificacion              TO rol_cafeteria;
GRANT UPDATE (leida) ON cafeteria_tec2.notificacion      TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.v_pedidos_detalle         TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.v_historial_pedido        TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.v_reporte_indicadores     TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.v_reporte_estados         TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.v_reporte_ventas_producto TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.v_reporte_ventas_diarias  TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.v_reporte_repartidores    TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.v_productos_sin_ventas    TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.v_estudiantes_sobre_promedio TO rol_cafeteria;
GRANT SELECT ON cafeteria_tec2.v_inventario_bajo         TO rol_cafeteria;
GRANT EXECUTE ON PROCEDURE cafeteria_tec2.sp_cambiar_estado TO rol_cafeteria;
GRANT SELECT (id_usuario), UPDATE (nombres, apellidos, telefono) ON cafeteria_tec2.usuario TO rol_cafeteria;

-- rol_repartidor: ve entregas, se asigna y avanza solo vía SP; cambia su disponibilidad
GRANT SELECT ON cafeteria_tec2.v_pedidos_detalle  TO rol_repartidor;
GRANT SELECT ON cafeteria_tec2.v_catalogo         TO rol_repartidor;
GRANT SELECT ON cafeteria_tec2.v_historial_pedido TO rol_repartidor;
GRANT SELECT ON cafeteria_tec2.detalle_pedido     TO rol_repartidor;
GRANT SELECT ON cafeteria_tec2.repartidor         TO rol_repartidor;
GRANT UPDATE (disponible) ON cafeteria_tec2.repartidor TO rol_repartidor;
GRANT SELECT ON cafeteria_tec2.notificacion       TO rol_repartidor;
GRANT UPDATE (leida) ON cafeteria_tec2.notificacion TO rol_repartidor;
GRANT EXECUTE ON PROCEDURE cafeteria_tec2.sp_asignar_repartidor TO rol_repartidor;
GRANT EXECUTE ON PROCEDURE cafeteria_tec2.sp_cambiar_estado     TO rol_repartidor;
GRANT SELECT (id_usuario), UPDATE (nombres, apellidos, telefono) ON cafeteria_tec2.usuario TO rol_repartidor;

-- rol_admin: control total del esquema (sin GRANT OPTION)
GRANT ALL PRIVILEGES ON cafeteria_tec2.* TO rol_admin;

-- Cuentas de conexión de la API (contraseñas de prueba: cámbialas en producción
-- y en backend/.env)
CREATE USER 'bison_publico'@'localhost'    IDENTIFIED BY 'Bison_Publico_2026!';
CREATE USER 'bison_estudiante'@'localhost' IDENTIFIED BY 'Bison_Estudiante_2026!';
CREATE USER 'bison_cafeteria'@'localhost'  IDENTIFIED BY 'Bison_Cafeteria_2026!';
CREATE USER 'bison_repartidor'@'localhost' IDENTIFIED BY 'Bison_Repartidor_2026!';
CREATE USER 'bison_admin'@'localhost'      IDENTIFIED BY 'Bison_Admin_2026!';

GRANT rol_publico    TO 'bison_publico'@'localhost';
GRANT rol_estudiante TO 'bison_estudiante'@'localhost';
GRANT rol_cafeteria  TO 'bison_cafeteria'@'localhost';
GRANT rol_repartidor TO 'bison_repartidor'@'localhost';
GRANT rol_admin      TO 'bison_admin'@'localhost';

-- Rol activo por defecto al iniciar sesión (p. ej. desde Workbench).
-- Variante MariaDB 10.4: SET DEFAULT ROLE rol_x FOR 'bison_x'@'localhost';
SET DEFAULT ROLE rol_publico    TO 'bison_publico'@'localhost';
SET DEFAULT ROLE rol_estudiante TO 'bison_estudiante'@'localhost';
SET DEFAULT ROLE rol_cafeteria  TO 'bison_cafeteria'@'localhost';
SET DEFAULT ROLE rol_repartidor TO 'bison_repartidor'@'localhost';
SET DEFAULT ROLE rol_admin      TO 'bison_admin'@'localhost';

-- Nota: el rol se activa en cada conexión con SET ROLE (lo hace la API).
-- Desde la terminal:  mysql -u bison_estudiante -p  y luego  SET ROLE rol_estudiante;

FLUSH PRIVILEGES;
