import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';

import type { Producto } from '../../src/tipos';
import { montarAplicacion } from './servidor-prueba';

const puerto = process.env.ORIGEN_CATALOGO_TEST_PORT;
const clave = process.env.ORIGEN_CATALOGO_TEST_PASSWORD;
const etiqueta = `d'abril ${randomUUID()}`;
const semilla: Omit<Producto, 'id'> = {
  activo: true, nombre: 'Café de prueba', tipo: 'espresso', variedad: 'Colombia', tamano: 'Mediano',
  gramos: 27, precio_base: '2500.00', precio_por_gramo: '180.00', descripcion: 'Café de Colombia.',
};

async function insertar(cliente: PoolClient, cambios: Partial<typeof semilla>): Promise<number> {
  const producto = { ...semilla, ...cambios };
  const { rows: [fila] } = await cliente.query<Pick<Producto, 'id'>>(
    `INSERT INTO productos (nombre, tipo, variedad, tamano, gramos, precio_base, precio_por_gramo, descripcion, activo)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [producto.nombre, producto.tipo, producto.variedad, producto.tamano, producto.gramos,
      producto.precio_base, producto.precio_por_gramo, producto.descripcion, producto.activo],
  );
  return fila.id;
}

describe.skipIf(puerto === undefined && clave === undefined)('003 · integración PostgreSQL', () => {
  let pool: Pool;
  let cliente: PoolClient;
  let consultas: MockInstance<typeof import('../../src/db').query>;
  let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;
  let porNombre: number;
  let porDescripcion: number;

  beforeAll(async () => {
    const port = Number(puerto);
    if (!Number.isInteger(port) || port < 1 || port > 65_535 || !clave) {
      throw new Error('Configurá el puerto y la contraseña de PostgreSQL de prueba para el catálogo.');
    }
    vi.stubEnv('DB_HOST', '127.0.0.1');
    vi.stubEnv('DB_PORT', String(port));
    vi.stubEnv('DB_NAME', 'origen_catalogo_test');
    vi.stubEnv('DB_USER', 'origen_app');
    vi.stubEnv('DB_PASSWORD', clave);
    const db = await import('../../src/db');
    pool = db.pool;
    cliente = await pool.connect();
    await cliente.query('BEGIN');

    porNombre = await insertar(cliente, { nombre: `Selección ${etiqueta}` });
    porDescripcion = await insertar(cliente, { nombre: `Catálogo ${randomUUID()}`, descripcion: etiqueta });
    await insertar(cliente, { nombre: `Inactivo ${etiqueta}`, activo: false });
    await insertar(cliente, { nombre: `Brasil ${etiqueta}`, variedad: 'Brasil' });
    await insertar(cliente, { nombre: `Filtrado ${etiqueta}`, tipo: 'filtrado' });
    await insertar(cliente, { nombre: `Mayor ${etiqueta}`, precio_base: '2501.00' });
    await insertar(cliente, { nombre: `Fuera ${randomUUID()}` });

    consultas = vi.spyOn(db, 'query').mockImplementation((sql, parametros) => cliente.query(sql, parametros));
    aplicacion = await montarAplicacion();
  });

  beforeEach(() => {
    consultas.mockClear();
  });

  afterAll(async () => {
    try {
      await aplicacion?.cerrar();
      await cliente?.query('ROLLBACK');
    } finally {
      vi.restoreAllMocks();
      cliente?.release();
      try {
        await pool?.end();
      } finally {
        vi.unstubAllEnvs();
      }
    }
  });

  test('003 CA-1 a CA-4 · filtra por nombre y descripción con SQL parametrizado y conserva orden y total', async () => {
    const texto = etiqueta.toUpperCase();
    const respuesta = await request(aplicacion.http).post('/graphql').send({
      query: `query Seleccion($filtro: FiltroProductos) {
        productos(filtro: $filtro, limit: 1) { id precio }
        siguiente: productos(filtro: $filtro, limit: 1, offset: 1) { id precio }
        totalProductos(filtro: $filtro)
      }`,
      variables: { filtro: { tipo: 'EXPRESO', origen: 'Colombia', texto, precioMax: 7360 } },
    });

    expect.soft(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ data: {
      productos: [{ id: String(porNombre), precio: 7360 }],
      siguiente: [{ id: String(porDescripcion), precio: 7360 }],
      totalProductos: 2,
    } });
    expect(consultas).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('nombre ILIKE $3 OR descripcion ILIKE $3'),
      ['espresso', 'Colombia', `%${texto}%`]);
    expect(consultas.mock.calls[0][0]).not.toContain(texto);
  });

  test('004 CA-4 · publica el mismo precio en lista y detalle del catálogo real', async () => {
    const { rows: [componentes] } = await cliente.query<Pick<Producto, 'precio_base' | 'precio_por_gramo'>>(
      'SELECT precio_base, precio_por_gramo FROM productos WHERE id = $1', [porNombre],
    );
    expect(componentes).toEqual({ precio_base: '2500.00', precio_por_gramo: '180.00' });

    const id = String(porNombre);
    const respuesta = await request(aplicacion.http).post('/graphql').send({
      query: `query Comparar($filtro: FiltroProductos, $id: ID!) {
        productos(filtro: $filtro, limit: 1) { id precio }
        totalProductos(filtro: $filtro)
        producto(id: $id) { id precio }
      }`,
      variables: { filtro: { tipo: 'EXPRESO', origen: 'Colombia', texto: etiqueta, precioMax: 7360 }, id },
    });

    const esperado = { id, precio: 7360 };
    expect.soft(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ data: { productos: [esperado], totalProductos: 2, producto: esperado } });
    expect(consultas).toHaveBeenCalledTimes(2);
  });

  test('004 CA-2 y CA-4 · un total decimal exacto coincide en REST, lista, detalle y precio máximo', async () => {
    const nombre = `Precio decimal ${randomUUID()}`;
    const id = String(await insertar(cliente, { nombre, gramos: 100, precio_base: '0.00', precio_por_gramo: '0.07' }));
    const http = request(aplicacion.http);
    const rest = await http.get(`/api/productos/${id}`).expect(200);
    expect.soft(rest.body.precio).toBe(7);

    const respuesta = await http.post('/graphql').send({
      query: `query PrecioDecimal($id: ID!, $hasta: FiltroProductos, $debajo: FiltroProductos) {
        productos(filtro: $hasta) { id precio }
        totalProductos(filtro: $hasta)
        porDebajo: totalProductos(filtro: $debajo)
        producto(id: $id) { id precio }
      }`,
      variables: { id, hasta: { texto: nombre, precioMax: 7 }, debajo: { texto: nombre, precioMax: 6 } },
    }).expect(200);

    const esperado = { id, precio: 7 };
    expect(respuesta.body).toEqual({ data: { productos: [esperado], totalProductos: 1, porDebajo: 0, producto: esperado } });
  });

  test('004 CA-3 · un precio persistido inválido anula el detalle y conserva el dato hermano', async () => {
    const invalido = await insertar(cliente, { nombre: `Fracción ${randomUUID()}`, gramos: 0, precio_base: '0.50' });
    const respuesta = await request(aplicacion.http).post('/graphql').send({
      query: `query Detalles($invalido: ID!, $valido: ID!) {
        producto(id: $invalido) { precio }
        valido: producto(id: $valido) { precio }
      }`,
      variables: { invalido: String(invalido), valido: String(porNombre) },
    });

    expect.soft(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({
      data: { producto: null, valido: { precio: 7360 } },
      errors: [{ message: 'Error interno.', path: ['producto', 'precio'], locations: expect.any(Array),
        extensions: { code: 'INTERNAL_SERVER_ERROR' } }],
    });
  });

  test('004 CA-3 · el listado y el filtro de precio rechazan importes persistidos inválidos', async () => {
    const nombre = `Precio inválido ${randomUUID()}`;
    await insertar(cliente, { nombre, gramos: 0, precio_base: '-1.00' });
    const listado = await request(aplicacion.http).post('/graphql').send({
      query: 'query Lista($filtro: FiltroProductos) { productos(filtro: $filtro) { precio } }',
      variables: { filtro: { texto: nombre } },
    });
    expect(listado.status).toBe(200);
    expect(listado.body).toEqual({
      data: null,
      errors: [{ message: 'Error interno.', path: ['productos', 0, 'precio'], locations: expect.any(Array),
        extensions: { code: 'INTERNAL_SERVER_ERROR' } }],
    });

    const conteo = await request(aplicacion.http).post('/graphql').send({
      query: 'query Conteo($filtro: FiltroProductos) { totalProductos(filtro: $filtro) }',
      variables: { filtro: { texto: nombre, precioMax: 7360 } },
    });
    expect(conteo.status).toBe(200);
    expect(conteo.body).toEqual({
      data: null,
      errors: [{ message: 'Error interno.', path: ['totalProductos'], locations: expect.any(Array),
        extensions: { code: 'INTERNAL_SERVER_ERROR' } }],
    });
  });
});
