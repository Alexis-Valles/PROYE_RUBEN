-- =====================================================================
--  Bison Delivery · datos iniciales (seed) · versión PostgreSQL
--  Ejecutar después de cafeteria_tec2.sql (lo hace el instalador):
--    cd backend && npm run supabase:instalar
--
--  Deja los mismos datos que MySQL tras cafeteria_tec2.sql + seed.sql.
--  En MySQL los pedidos de ejemplo se crean con procedimientos y los
--  triggers generan historial, notificaciones, descuento de inventario y
--  movimientos. Aquí no hay SP ni triggers, así que esas filas se insertan
--  explícitamente (con los mismos ids que produce MySQL).
--
--  Cuentas demo (todas con contraseña  Bison2026! ):
--    alex@itchihuahua2.edu.mx     Estudiante
--    sofia@itchihuahua2.edu.mx    Estudiante
--    diego@itchihuahua2.edu.mx    Repartidor
--    luis@itchihuahua2.edu.mx     Repartidor
--    elena@itchihuahua2.edu.mx    Cafetería
--    mariana@itchihuahua2.edu.mx  Administrador
--  Los hashes se generaron con:  cd backend && npm run hash -- "Bison2026!"
-- =====================================================================
SET timezone = 'America/Chihuahua';
SET search_path = cafeteria_tec2;

-- ---------- Campus ----------
INSERT INTO edificio (id_edificio, nombre, descripcion) VALUES
  (1, 'Edificio A',            'Aulas y coordinaciones'),
  (2, 'Biblioteca',            'Centro de información'),
  (3, 'Explanada',             'Área común al aire libre'),
  (4, 'Edificio de Servicios', 'Cafetería y servicios escolares');

INSERT INTO ubicacion (id_ubicacion, id_edificio, nombre, piso, referencias) VALUES
  (1, 1, 'Entrada principal',  1, 'Junto al control de acceso'),
  (2, 2, 'Acceso principal',   1, 'Frente a la recepción'),
  (3, 3, 'Punto de encuentro', 0, 'Bajo el asta bandera'),
  (4, 4, 'Cafetería',          1, 'Planta baja');

INSERT INTO cafeteria (id_cafeteria, id_ubicacion, nombre, telefono, esta_abierta) VALUES
  (1, 4, 'Cafetería Bison', '6140000000', TRUE);

INSERT INTO horario (id_cafeteria, dia_semana, hora_apertura, hora_cierre) VALUES
  (1, 1, '07:00', '20:00'), (1, 2, '07:00', '20:00'), (1, 3, '07:00', '20:00'),
  (1, 4, '07:00', '20:00'), (1, 5, '07:00', '20:00'), (1, 6, '08:00', '14:00');

-- ---------- Catálogos ----------
INSERT INTO estado_pedido (id_estado, nombre, descripcion) VALUES
  (1, 'pendiente',   'Por confirmar'),
  (2, 'preparacion', 'En preparación'),
  (3, 'listo',       'Listo'),
  (4, 'camino',      'En camino'),
  (5, 'entregado',   'Entregado'),
  (6, 'rechazado',   'Rechazado');

INSERT INTO metodo_entrega (id_metodo_entrega, nombre, costo_envio) VALUES
  (1, 'entrega',  10.00),
  (2, 'recogida',  0.00);

INSERT INTO metodo_pago (id_metodo_pago, nombre, activo) VALUES
  (1, 'efectivo', TRUE);

-- ---------- Usuarios (supertipo + subtipo) ----------
INSERT INTO usuario (id_usuario, nombres, apellidos, correo, contrasena_hash, telefono) VALUES
  (1, 'Alex',    'Martínez', 'alex@itchihuahua2.edu.mx',    'scrypt$16384$ULLhKW9zOvYTvtCMxkcGug==$+5HP3cr6gSfjjR/j/Zv7ecCy1STZ8k8lZTcRNn8iRcs5Rx3Tkw+8ezDTd0xnKkhO1QODUYDfbcpZ2nj2AdgF3A==', '6141000001'),
  (2, 'Diego',   'Ríos',     'diego@itchihuahua2.edu.mx',   'scrypt$16384$72ZWAR8lQd9Ka27ZZUD/3A==$RC8x0YLF1AlIUSgGSqJBVCgGNM2xb7ulCYSsrLAdpu9uVOzeykVO01J85sam5onMVP64Eq2zs7aJFHK2RS0Zjw==', '6141000002'),
  (3, 'Elena',   'Torres',   'elena@itchihuahua2.edu.mx',   'scrypt$16384$dflElO56IouyXQxV1dx9/w==$rRnJjRt4sSXkNk1e5g+ZaldUTIGRC5iEc51s7cCMwNHqCJ4iKTJAGkikJSje0li6M8nQuQs8NNVPsVrYzhiZmw==', '6141000003'),
  (4, 'Mariana', 'Vega',     'mariana@itchihuahua2.edu.mx', 'scrypt$16384$tLLfjxJepGFpcfxhE9wcig==$5yzlvfPs5u0Eq7SsO6eg81JFTyS1sVWcL2BtOwV6jCs1exvHpVrU2aCoK83/NrbWpoFB6F76dsYghLw/HI7Xsg==', '6141000004'),
  (5, 'Sofía',   'Herrera',  'sofia@itchihuahua2.edu.mx',   'scrypt$16384$mh3t/VokOvHnjP7IrniJ7A==$DMMhfT7/RJT2M6tQbJ20d7y6cwaPRd158UI558AgKZ9xUHYPXjhAwIHlyWcCcySq+9qtNaHzgaBJcCTd6M7OSg==', '6141000005'),
  (6, 'Luis',    'Ortega',   'luis@itchihuahua2.edu.mx',    'scrypt$16384$6m8AY6ds2pHZKHjfBk3btw==$D1Cy8/3FhQrofRQ4Iy7v07Rq30z27IBXXEOyFw0Ubw0gzEiJ6DcTTR7rQHw+6efFi7LfnIl8DC/n8hEwtbUOwA==', '6141000006');

INSERT INTO estudiante (id_usuario, numero_control, carrera, semestre) VALUES
  (1, 'L21550001', 'Ingeniería en Sistemas Computacionales', 7),
  (5, 'L22550002', 'Ingeniería Industrial', 5);

INSERT INTO repartidor (id_usuario, tipo_vehiculo, disponible) VALUES
  (2, 'Bicicleta', TRUE),
  (6, 'A pie',     TRUE);

INSERT INTO personal_cafeteria (id_usuario, id_cafeteria, puesto) VALUES
  (3, 1, 'Encargada de turno');

INSERT INTO administrador (id_usuario, nivel_acceso) VALUES
  (4, 3);

-- ---------- Categorías y los 7 productos de frontend/funciones/datos-iniciales.js ----------
INSERT INTO categoria (id_categoria, nombre, descripcion) VALUES
  (1, 'Hamburguesas', 'Hamburguesas y combos'),
  (2, 'Burritos',     'Burritos de harina'),
  (3, 'Antojitos',    'Sincronizadas, sándwiches y similares'),
  (4, 'Snacks',       'Botanas y acompañamientos'),
  (5, 'Bebidas',      'Bebidas calientes y frías');

INSERT INTO producto (id_producto, id_cafeteria, id_categoria, nombre, descripcion, precio, minutos_preparacion, url_imagen, disponible) VALUES
  (1, 1, 1, 'Hamburguesa clásica',   'Carne de res, queso, lechuga y tomate.',                          65.00, 15, 'recursos/imagenes/hamburguesa.jpg',   TRUE),
  (2, 1, 2, 'Burrito de deshebrada', 'Tortilla de harina, deshebrada y frijoles.',                      40.00, 10, 'recursos/imagenes/burrito.jpg',       TRUE),
  (3, 1, 3, 'Sincronizadas',         'Jamón y queso fundido.',                                          45.00, 10, 'recursos/imagenes/sincronizadas.jpg', TRUE),
  (4, 1, 4, 'Papas a la francesa',   'Papas fritas con aderezo.',                                       35.00, 10, 'recursos/imagenes/papas.jpg',         TRUE),
  (5, 1, 3, 'Sándwich de pollo',     'Pollo, vegetales frescos y pan tostado.',                         55.00, 10, 'recursos/imagenes/sandwich.jpg',      TRUE),
  (6, 1, 5, 'Café americano',        'Café americano caliente.',                                        25.00,  5, 'recursos/imagenes/cafe.jpg',          TRUE),
  (7, 1, 1, 'Combo Bison',           'Hamburguesa clásica, papas y refresco. Precio de demostración.',  95.00, 15, 'recursos/imagenes/hamburguesa.jpg',   TRUE);

INSERT INTO opcion_producto (id_producto, nombre, precio_extra) VALUES
  (1, 'Extra queso', 10.00),
  (1, 'Tocino',      15.00),
  (6, 'Leche',        5.00);

-- Combo Bison con pocas existencias para demostrar el ROLLBACK por stock insuficiente
INSERT INTO inventario (id_inventario, id_producto, existencias, existencias_minimas) VALUES
  (1, 1, 40, 5), (2, 2, 40, 5), (3, 3, 40, 5), (4, 4, 60, 10),
  (5, 5, 30, 5), (6, 6, 80, 10), (7, 7, 5, 2);

INSERT INTO movimiento_inventario (id_inventario, id_usuario, tipo_movimiento, cantidad)
SELECT id_inventario, 4, 'entrada', existencias FROM inventario;

-- ---------- Pedidos de ejemplo (resultado final de los SP + triggers de MySQL) ----------
-- Inventario final: el descuento por cada línea y la devolución del pedido 3
-- (rechazado) ya están aplicados; el Combo Bison queda en 4 existencias.
UPDATE inventario SET existencias = CASE id_inventario
  WHEN 1 THEN 38 WHEN 2 THEN 40 WHEN 3 THEN 39 WHEN 4 THEN 59
  WHEN 5 THEN 30 WHEN 6 THEN 77 WHEN 7 THEN 4 END;

-- Pedido 1: Alex, a domicilio, entregado por Diego y reseñado
-- Pedido 2: Sofía, recoge en cafetería (entregado y reseñado)
-- Pedido 3: Sofía, rechazado por la cafetería
-- Pedido 4: Alex, pendiente (para avanzarlo en vivo durante la demo)
-- Los pedidos cerrados (1 a 3) llevan fecha de ayer para el reporte de ventas diarias.
INSERT INTO pedido (id_pedido, id_estudiante, id_cafeteria, id_estado, id_metodo_entrega, minutos_estimados, total, notas, fecha_creacion) VALUES
  (1, 1, 1, 5, 1, 25, 175.00, 'Sin cebolla', LOCALTIMESTAMP - INTERVAL '1 day'),
  (2, 5, 1, 5, 2, 10,  95.00, NULL,          LOCALTIMESTAMP - INTERVAL '1 day'),
  (3, 5, 1, 6, 1, 20, 130.00, NULL,          LOCALTIMESTAMP - INTERVAL '1 day'),
  (4, 1, 1, 1, 1, 25, 130.00, NULL,          LOCALTIMESTAMP);

INSERT INTO detalle_pedido (id_detalle, id_pedido, id_producto, cantidad, precio_unitario) VALUES
  (1, 1, 1, 2, 65.00),
  (2, 1, 4, 1, 35.00),
  (3, 2, 3, 1, 45.00),
  (4, 2, 6, 2, 25.00),
  (5, 3, 2, 3, 40.00),
  (6, 4, 7, 1, 95.00),
  (7, 4, 6, 1, 25.00);

INSERT INTO entrega (id_entrega, id_pedido, id_repartidor, id_ubicacion, fecha_asignacion, fecha_recogido, fecha_entregado) VALUES
  (1, 1, 2,    1, LOCALTIMESTAMP, LOCALTIMESTAMP, LOCALTIMESTAMP),
  (2, 3, NULL, 3, NULL, NULL, NULL),
  (3, 4, NULL, 2, NULL, NULL, NULL);

INSERT INTO pago (id_pago, id_pedido, id_metodo_pago, monto, estado_pago, fecha_pago) VALUES
  (1, 1, 1, 175.00, 'pagado',    LOCALTIMESTAMP),
  (2, 2, 1,  95.00, 'pagado',    LOCALTIMESTAMP),
  (3, 3, 1, 130.00, 'rechazado', NULL),
  (4, 4, 1, 130.00, 'pendiente', NULL);

-- Historial de estados (inicial + un renglón por cambio); ids 1 a 11 son de ayer
INSERT INTO historial_estado_pedido (id_historial, id_pedido, id_estado, cambiado_por, fecha_cambio) VALUES
  (1,  1, 1, 1, LOCALTIMESTAMP - INTERVAL '1 day'),
  (2,  1, 2, 3, LOCALTIMESTAMP - INTERVAL '1 day'),
  (3,  1, 3, 3, LOCALTIMESTAMP - INTERVAL '1 day'),
  (4,  1, 4, 2, LOCALTIMESTAMP - INTERVAL '1 day'),
  (5,  1, 5, 2, LOCALTIMESTAMP - INTERVAL '1 day'),
  (6,  2, 1, 5, LOCALTIMESTAMP - INTERVAL '1 day'),
  (7,  2, 2, 4, LOCALTIMESTAMP - INTERVAL '1 day'),
  (8,  2, 3, 3, LOCALTIMESTAMP - INTERVAL '1 day'),
  (9,  2, 5, 3, LOCALTIMESTAMP - INTERVAL '1 day'),
  (10, 3, 1, 5, LOCALTIMESTAMP - INTERVAL '1 day'),
  (11, 3, 6, 3, LOCALTIMESTAMP - INTERVAL '1 day'),
  (12, 4, 1, 1, LOCALTIMESTAMP);

-- Movimientos de inventario: salidas por línea de pedido y la entrada por el rechazo
INSERT INTO movimiento_inventario (id_movimiento, id_inventario, id_usuario, tipo_movimiento, cantidad) VALUES
  (8,  1, 1, 'salida',  2),
  (9,  4, 1, 'salida',  1),
  (10, 3, 5, 'salida',  1),
  (11, 6, 5, 'salida',  2),
  (12, 2, 5, 'salida',  3),
  (13, 2, 3, 'entrada', 3),
  (14, 7, 1, 'salida',  1),
  (15, 6, 1, 'salida',  1);

INSERT INTO resena (id_resena, id_pedido, calificacion, comentario) VALUES
  (1, 1, 5, 'Llegó caliente y rápido'),
  (2, 2, 4, 'Bien, el café algo tibio');

INSERT INTO notificacion (id_notificacion, id_usuario, id_pedido, mensaje) VALUES
  (1,  1, 1, 'Pedido #1 recibido; pendiente de confirmación'),
  (2,  3, 1, 'Nuevo pedido #1 por confirmar'),
  (3,  1, 1, 'Tu pedido #1: En preparación'),
  (4,  1, 1, 'Tu pedido #1 lo entregará Diego Ríos'),
  (5,  1, 1, 'Tu pedido #1: Listo'),
  (6,  2, 1, 'Pedido #1 listo para recoger en cafetería'),
  (7,  1, 1, 'Tu pedido #1: En camino'),
  (8,  1, 1, 'Tu pedido #1: Entregado'),
  (9,  5, 2, 'Pedido #2 recibido; pendiente de confirmación'),
  (10, 3, 2, 'Nuevo pedido #2 por confirmar'),
  (11, 5, 2, 'Tu pedido #2: En preparación'),
  (12, 5, 2, 'Tu pedido #2: Listo'),
  (13, 5, 2, 'Tu pedido #2: Entregado'),
  (14, 5, 3, 'Pedido #3 recibido; pendiente de confirmación'),
  (15, 3, 3, 'Nuevo pedido #3 por confirmar'),
  (16, 5, 3, 'Tu pedido #3: Rechazado'),
  (17, 1, 4, 'Pedido #4 recibido; pendiente de confirmación'),
  (18, 3, 4, 'Nuevo pedido #4 por confirmar');

-- ---------- Identidades: la siguiente clave generada parte del máximo ----------
-- (el seed insertó ids explícitos, que no avanzan la secuencia en PostgreSQL)
DO $$
DECLARE
  v_col RECORD;
  v_max BIGINT;
BEGIN
  FOR v_col IN
    SELECT table_name, column_name
      FROM information_schema.columns
     WHERE table_schema = 'cafeteria_tec2' AND is_identity = 'YES'
  LOOP
    EXECUTE format('SELECT max(%I) FROM cafeteria_tec2.%I', v_col.column_name, v_col.table_name) INTO v_max;
    IF v_max IS NOT NULL THEN
      PERFORM setval(pg_get_serial_sequence(format('cafeteria_tec2.%I', v_col.table_name), v_col.column_name), v_max);
    END IF;
  END LOOP;
END
$$;

SELECT 'Seed cargado' AS resultado,
       (SELECT COUNT(*) FROM producto) AS productos,
       (SELECT COUNT(*) FROM usuario)  AS usuarios,
       (SELECT COUNT(*) FROM pedido)   AS pedidos;
