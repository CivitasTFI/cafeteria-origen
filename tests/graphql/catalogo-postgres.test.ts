import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';

import config from '../../src/config';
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
  let consultas: MockInstance<typeof import('../../src/db.js').query>;
  let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;
  let porNombre: number;
  let porDescripcion: number;
  let cabecerasAdmin: Record<string, string>;
  let cerrarSesionAdmin: (() => void) | undefined;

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
    const db = await import('../../src/db.js');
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
    // Mantener cada escritura dentro de la transacción de datos descartables del fixture.
    vi.spyOn(db, 'enTransaccion').mockImplementation(async operar => {
      await cliente.query('SAVEPOINT escritura_catalogo');
      try {
        return await operar(cliente);
      } catch (error) {
        await cliente.query('ROLLBACK TO SAVEPOINT escritura_catalogo');
        throw error;
      } finally {
        await cliente.query('RELEASE SAVEPOINT escritura_catalogo');
      }
    });
    aplicacion = await montarAplicacion();

    const { sesiones } = await import('../../src/middleware/sesion.js');
    const { revocarCsrfSesion } = await import('../../src/middleware/csrf.js');
    const sid = randomUUID();
    sesiones.set(sid, {
      usuario: { id: 1, username: 'admin-prueba', nombre: 'Admin de prueba', rol: 'admin' },
      creadaEn: Date.now(), expiraEn: Date.now() + 60_000,
    });
    cerrarSesionAdmin = () => {
      revocarCsrfSesion(sid);
      sesiones.delete(sid);
    };
    const cookie = `sid=${sid}`;
    const csrf = await request(aplicacion.http).get('/api/csrf-token').set('Cookie', cookie).expect(200);
    const token: unknown = csrf.body.token;
    if (typeof token !== 'string') throw new Error('Falta el token CSRF de la sesión de prueba.');
    cabecerasAdmin = { Cookie: cookie, 'X-CSRF-Token': token, Origin: `http://127.0.0.1:${config.port}` };
  });

  beforeEach(() => {
    consultas.mockClear();
  });

  function entradaProducto(datos: Partial<Producto> & Pick<Producto, 'nombre'>): Record<string, unknown> {
    const tipos: Record<string, string> = { espresso: 'EXPRESO', filtrado: 'FILTRADO', pasteleria: 'PASTELERIA' };
    return {
      nombre: datos.nombre,
      tipo: tipos[String(datos.tipo)] ?? String(datos.tipo).toUpperCase(),
      variedad: datos.variedad ?? null,
      tamanio: datos.tamano ?? null,
      gramosCafe: datos.gramos ?? null,
      precioBase: Number(datos.precio_base ?? 0),
      precioPorGramo: Number(datos.precio_por_gramo ?? 0),
      descripcion: datos.descripcion ?? '',
    };
  }

  function crearProducto(datos: Partial<Producto> & Pick<Producto, 'nombre'>) {
    return request(aplicacion.http).post('/graphql').set(cabecerasAdmin).send({
      operationName: 'CrearProductoAdmin',
      query: 'mutation CrearProductoAdmin($input: ProductoInput!) { crearProducto(input: $input) { id nombre precio } }',
      variables: { input: entradaProducto(datos) },
    });
  }

  function actualizarProducto(id: number | string, datos: Partial<Producto> & Pick<Producto, 'nombre'>) {
    return request(aplicacion.http).post('/graphql').set(cabecerasAdmin).send({
      operationName: 'ActualizarProductoAdmin',
      query: 'mutation ActualizarProductoAdmin($id: ID!, $input: ProductoInput!) { actualizarProducto(id: $id, input: $input) { id nombre precio } }',
      variables: { id: String(id), input: entradaProducto(datos) },
    });
  }

  afterAll(async () => {
    try {
      await aplicacion?.cerrar();
      await cliente?.query('ROLLBACK');
    } finally {
      cerrarSesionAdmin?.();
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

  test('002 CA-4 y 003 CA-1 · una cookie ajena ilegible no interrumpe la carta pública', async () => {
    const preferencia = encodeURIComponent('café').slice(0, -1);
    const respuesta = await request(aplicacion.http).post('/graphql').set('Cookie', `preferencia=${preferencia}`).send({
      query: 'query Carta($filtro: FiltroProductos) { productos(filtro: $filtro, limit: 1) { id precio } }',
      variables: { filtro: { tipo: 'EXPRESO', origen: 'Colombia', texto: etiqueta } },
    });

    expect.soft(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ data: { productos: [{ id: String(porNombre), precio: 7360 }] } });
  });

  test('003 CA-3 · PostgreSQL ordena páginas por tipo, origen con nulos primero e ID', async () => {
    const nombre = `Orden ${randomUUID()}`;
    const colombia1 = await insertar(cliente, { nombre: `${nombre} Colombia 1` });
    const filtrado = await insertar(cliente, { nombre: `${nombre} Filtrado`, tipo: 'filtrado', variedad: null });
    const sinOrigen = await insertar(cliente, { nombre: `${nombre} Sin origen`, variedad: null });
    const colombia2 = await insertar(cliente, { nombre: `${nombre} Colombia 2` });
    const pasteleria = await insertar(cliente, { nombre: `${nombre} Pastelería`, tipo: 'pasteleria', variedad: null, gramos: null });
    const brasil = await insertar(cliente, { nombre: `${nombre} Brasil`, variedad: 'Brasil' });
    await insertar(cliente, { nombre: `${nombre} Inactivo`, variedad: null, activo: false });

    const leer = (offset: number) => request(aplicacion.http).post('/graphql').send({
      query: `query Pagina($filtro: FiltroProductos, $offset: Int!) {
        productos(filtro: $filtro, limit: 3, offset: $offset) { id }
        totalProductos(filtro: $filtro)
      }`,
      variables: { filtro: { texto: nombre }, offset },
    }).expect(200);

    const ids = (valores: number[]) => valores.map(id => ({ id: String(id) }));
    expect((await leer(0)).body).toEqual({ data: { productos: ids([sinOrigen, brasil, colombia1]), totalProductos: 6 } });
    expect((await leer(3)).body).toEqual({ data: { productos: ids([colombia2, filtrado, pasteleria]), totalProductos: 6 } });
    expect((await leer(6)).body).toEqual({ data: { productos: [], totalProductos: 6 } });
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

  test.each([
    { campo: 'tipo', cambios: { tipo: 'temporada' } },
    { campo: 'variedad', cambios: { variedad: 'Perú' } },
  ])('003 CA-1 migrado GraphQL · rechaza $campo incompatible antes de insertar', async ({ cambios }) => {
    const nombre = `Alta ${randomUUID()}`;
    const respuesta = await crearProducto({ ...semilla, nombre, ...cambios } as Partial<Producto> & Pick<Producto, 'nombre'>);

    expect.soft([200, 400]).toContain(respuesta.status);
    expect.soft(respuesta.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    expect.soft(consultas.mock.calls.length).toBe(0);
    const { rowCount } = await cliente.query('SELECT id FROM productos WHERE nombre = $1', [nombre]);
    expect(rowCount).toBe(0);
  });

  test.each([
    { campo: 'tipo', cambios: { tipo: 'temporada' } },
    { campo: 'variedad', cambios: { variedad: 'Perú' } },
  ])('003 CA-5 migrado GraphQL · rechaza $campo incompatible sin cambiar la fila', async ({ cambios }) => {
    const nombre = `Edición ${randomUUID()}`;
    const id = await insertar(cliente, { nombre });
    const respuesta = await actualizarProducto(id, { ...semilla, nombre, ...cambios } as Partial<Producto> & Pick<Producto, 'nombre'>);

    expect.soft([200, 400]).toContain(respuesta.status);
    expect.soft(respuesta.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    expect.soft(consultas.mock.calls.length).toBe(0);
    const { rows } = await cliente.query('SELECT tipo, variedad FROM productos WHERE id = $1', [id]);
    expect(rows).toEqual([{ tipo: 'espresso', variedad: 'Colombia' }]);
  });

  test('003 CA-1 y CA-5 migrado GraphQL · lista y detalle reflejan un alta y una edición admitidas', async () => {
    const nombre = `Carta ${randomUUID()}`;
    const http = request(aplicacion.http);
    const alta = await crearProducto({ ...semilla, nombre, tipo: 'pasteleria', variedad: null, gramos: null, tamano: null });
    expect(alta.status).toBe(200);
    expect(alta.body.errors).toBeUndefined();
    const id: string = String(alta.body.data.crearProducto.id);
    const leer = () => http.post('/graphql').send({
      query: `query CartaEditada($id: ID!, $filtro: FiltroProductos) {
        productos(filtro: $filtro) { id tipo variedad { nombre } }
        producto(id: $id) { id tipo variedad { nombre } }
      }`,
      variables: { id, filtro: { texto: nombre } },
    }).expect(200);

    const original = { id, tipo: 'PASTELERIA', variedad: null };
    expect((await leer()).body).toEqual({ data: { productos: [original], producto: original } });

    const actualizacion = await actualizarProducto(id, { ...semilla, nombre, tipo: 'filtrado', variedad: 'Etiopía' });
    expect(actualizacion.body.errors).toBeUndefined();
    const editado = { id, tipo: 'FILTRADO', variedad: { nombre: 'Etiopía' } };
    expect((await leer()).body).toEqual({ data: { productos: [editado], producto: editado } });
  });

  test('003 CA-1 y 004 CA-3 migrado GraphQL · el alta rechaza un precio activo fraccionario', async () => {
    const nombre = `Alta precio fraccionario ${randomUUID()}`;
    const alta = await crearProducto({ ...semilla, nombre, precio_base: '2500.50' });
    expect(alta.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');

    const { rowCount } = await cliente.query('SELECT id FROM productos WHERE nombre = $1', [nombre]);
    expect(rowCount).toBe(0);
  });

  test('003 CA-5 y 004 CA-3 migrado GraphQL · una edición fuera de Int conserva el precio anterior', async () => {
    const nombre = `Edición precio vigente ${randomUUID()}`;
    const id = await insertar(cliente, { nombre });
    const actualizacion = await actualizarProducto(id, { ...semilla, nombre, precio_por_gramo: '99999999.00' });
    expect(actualizacion.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');

    const detalle = await request(aplicacion.http).post('/graphql').send({
      query: 'query PrecioVigente($id: ID!) { producto(id: $id) { precio } }',
      variables: { id: String(id) },
    }).expect(200);
    expect(detalle.body).toEqual({ data: { producto: { precio: 7360 } } });
  });

  test('003 CA-1 y 004 CA-2 migrado GraphQL · el alta rechaza componentes decimales', async () => {
    const alta = await crearProducto({
      ...semilla, nombre: `Alta decimal exacta ${randomUUID()}`, gramos: 100,
      precio_base: '0.00', precio_por_gramo: '0.07',
    });
    expect.soft([200, 400]).toContain(alta.status);
    expect(alta.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  });

  test('003 CA-5 · una fila histórica incompatible conserva el error genérico y la nulabilidad', async () => {
    const nombre = `Histórico ${randomUUID()}`;
    const id = await insertar(cliente, { nombre });
    await cliente.query('UPDATE productos SET tipo = $1 WHERE id = $2', ['temporada', id]);
    const http = request(aplicacion.http);
    const detalle = await http.post('/graphql').send({
      query: 'query Historico($id: ID!) { producto(id: $id) { tipo } }', variables: { id: String(id) },
    }).expect(200);
    const listado = await http.post('/graphql').send({
      query: 'query Carta($filtro: FiltroProductos) { productos(filtro: $filtro) { tipo } }',
      variables: { filtro: { texto: nombre } },
    }).expect(200);

    const error = { message: 'Error interno.', locations: expect.any(Array), extensions: { code: 'INTERNAL_SERVER_ERROR' } };
    expect(detalle.body).toEqual({ data: { producto: null }, errors: [{ ...error, path: ['producto', 'tipo'] }] });
    expect(listado.body).toEqual({ data: null, errors: [{ ...error, path: ['productos', 0, 'tipo'] }] });
  });
});
