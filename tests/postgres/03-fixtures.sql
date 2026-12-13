\set ON_ERROR_STOP on
\echo 'Cargando fixture mínima de producto y mesa para tests locales.'

INSERT INTO productos (
    id, nombre, tipo, variedad, tamano, gramos,
    precio_base, precio_por_gramo, descripcion, activo
) VALUES (
    12, 'Espresso Pocillo Colombia', 'espresso', 'Colombia', 'Pocillo', 18,
    2500, 180, 'Fixture de pedidos.', TRUE
)
ON CONFLICT (id) DO UPDATE SET
    nombre = EXCLUDED.nombre,
    tipo = EXCLUDED.tipo,
    variedad = EXCLUDED.variedad,
    tamano = EXCLUDED.tamano,
    gramos = EXCLUDED.gramos,
    precio_base = EXCLUDED.precio_base,
    precio_por_gramo = EXCLUDED.precio_por_gramo,
    descripcion = EXCLUDED.descripcion,
    activo = EXCLUDED.activo;

SELECT setval(pg_get_serial_sequence('productos', 'id'), GREATEST((SELECT MAX(id) FROM productos), 1));

INSERT INTO mesas(numero) VALUES (3) ON CONFLICT (numero) DO NOTHING;
