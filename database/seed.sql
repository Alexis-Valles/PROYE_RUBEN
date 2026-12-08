-- =====================================================================
--  Bison Delivery · datos iniciales (seed)
--  Ejecutar después de cafeteria_tec2.sql:
--    mysql -u root -p < database/seed.sql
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
SET NAMES utf8mb4;
USE cafeteria_tec2;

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

-- ---------- Pedidos de ejemplo creados con los procedimientos almacenados ----------
-- (así el seed también prueba sp_crear_pedido, sp_asignar_repartidor,
--  sp_cambiar_estado, sp_registrar_resena y todos los triggers)

-- Pedido 1: Alex, a domicilio, entregado por Diego y reseñado
CALL sp_crear_pedido(1, 'entrega', 1, 'Sin cebolla', '[{"id_producto":1,"cantidad":2},{"id_producto":4,"cantidad":1}]', @p1, @t1);
CALL sp_cambiar_estado(@p1, 'preparacion', 3);
CALL sp_asignar_repartidor(@p1, 2);
CALL sp_cambiar_estado(@p1, 'listo', 3);
CALL sp_cambiar_estado(@p1, 'camino', 2);
CALL sp_cambiar_estado(@p1, 'entregado', 2);
CALL sp_registrar_resena(@p1, 1, 5, 'Llegó caliente y rápido');

-- Pedido 2: Sofía, recoge en cafetería
CALL sp_crear_pedido(5, 'recogida', NULL, NULL, '[{"id_producto":3,"cantidad":1},{"id_producto":6,"cantidad":2}]', @p2, @t2);
CALL sp_cambiar_estado(@p2, 'preparacion', 4);
CALL sp_cambiar_estado(@p2, 'listo', 3);
CALL sp_cambiar_estado(@p2, 'entregado', 3);
CALL sp_registrar_resena(@p2, 5, 4, 'Bien, el café algo tibio');

-- Pedido 3: Sofía, rechazado por la cafetería (el trigger devuelve el inventario)
CALL sp_crear_pedido(5, 'entrega', 3, NULL, '[{"id_producto":2,"cantidad":3}]', @p3, @t3);
CALL sp_cambiar_estado(@p3, 'rechazado', 3);

-- Pedido 4: Alex, pendiente (para avanzarlo en vivo durante la demo)
CALL sp_crear_pedido(1, 'entrega', 2, NULL, '[{"id_producto":7,"cantidad":1},{"id_producto":6,"cantidad":1}]', @p4, @t4);

-- Fechas de ayer para los pedidos cerrados (para el reporte de ventas diarias)
UPDATE pedido SET fecha_creacion = fecha_creacion - INTERVAL 1 DAY WHERE id_pedido IN (@p1, @p2, @p3);
UPDATE historial_estado_pedido SET fecha_cambio = fecha_cambio - INTERVAL 1 DAY WHERE id_pedido IN (@p1, @p2, @p3);

SELECT 'Seed cargado' AS resultado,
       (SELECT COUNT(*) FROM producto) AS productos,
       (SELECT COUNT(*) FROM usuario)  AS usuarios,
       (SELECT COUNT(*) FROM pedido)   AS pedidos;
