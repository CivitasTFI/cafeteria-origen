import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { CATALOGO, calcularPrecio } from '../../src/catalogo';
import { query } from '../../src/db';
import { crearServidorGraphQL, type OpcionesGraphQL } from '../../src/graphql';
import { listar, obtener } from '../../src/services/catalogo.service';
import type { Producto } from '../../src/tipos';
import { montarAplicacion } from './servidor-prueba';

vi.mock('../../src/db', () => ({ query: vi.fn() }));

const opciones: OpcionesGraphQL = {
  typeDefs: `
    type Query { csrfToken: String!, productos: [Producto!]!, producto(id: ID!): Producto }
    type Producto { id: ID!, precio: Int! }
  `,
  modulos: [{ Query: { productos: () => listar(), producto: (_padre: unknown, { id }: { id: string }) => obtener(id) } }],
};
const detalle = 'query Detalle($id: ID!) { producto(id: $id) { precio } }';
const listado = 'query Listado { productos { precio } }';
const maximoInt = 2_147_483_647;

function productoDeCatalogo(nombre: string, id: number): Producto {
  const datos = CATALOGO.find(producto => producto.nombre === nombre);
  if (!datos) throw new Error(`Falta la fixture del catálogo: ${nombre}`);
  return { ...datos, id, activo: true };
}

const espresso = productoDeCatalogo('Espresso Mediano Colombia', 1);
const muffin = productoDeCatalogo('Muffin de chocolate', 2);

function devolverFilas(...filas: object[]) {
  vi.mocked(query).mockResolvedValue({ command: 'SELECT', rowCount: filas.length, oid: 0, fields: [], rows: filas });
}

let servidor: Awaited<ReturnType<typeof crearServidorGraphQL>>['servidor'];
let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;

beforeAll(async () => {
  ({ servidor } = await crearServidorGraphQL(opciones));
  aplicacion = await montarAplicacion(opciones);
});

beforeEach(() => {
  vi.mocked(query).mockReset();
});

afterAll(async () => {
  try {
    await aplicacion?.cerrar();
  } finally {
    await servidor?.stop();
  }
});

test('004 CA-1 · devuelve 7360 y el precio base de pastelería', async () => {
  devolverFilas(espresso, muffin);
  const respuesta = await servidor.executeOperation({ query: listado });

  expect(respuesta.body).toEqual({
    kind: 'single',
    singleResult: { data: { productos: [{ precio: 7360 }, { precio: 2500 }] } },
  });
});

test.each([
  { caso: 'componentes decimales de NUMERIC', datos: { gramos: 3, precio_base: '0.50', precio_por_gramo: '1.50' }, precio: 5 },
  { caso: 'componentes numéricos', datos: { gramos: 3, precio_base: 0.5, precio_por_gramo: 1.5 }, precio: 5 },
  { caso: 'total exacto con centésimas de NUMERIC', datos: { gramos: 100, precio_base: '0.00', precio_por_gramo: '0.07' }, precio: 7 },
  { caso: 'total exacto con centésimas numéricas', datos: { gramos: 100, precio_base: 0, precio_por_gramo: 0.07 }, precio: 7 },
  { caso: 'cero', datos: { gramos: 0, precio_base: '0.00' }, precio: 0 },
  { caso: 'máximo de Int', datos: { gramos: 21_474_836, precio_base: '47.00', precio_por_gramo: '100.00' }, precio: maximoInt },
])('004 CA-2 · admite $caso', async ({ datos, precio }) => {
  devolverFilas({ ...espresso, ...datos });
  const respuesta = await servidor.executeOperation({ query: detalle, variables: { id: '1' } });

  expect(respuesta.body).toEqual({ kind: 'single', singleResult: { data: { producto: { precio } } } });
});

test.each([
  { caso: 'gramos negativos', datos: { gramos: -1 } },
  { caso: 'gramos fraccionarios', datos: { gramos: 1.5 } },
  { caso: 'gramos nulos para café', datos: { gramos: null } },
  { caso: 'precio por gramo negativo con total positivo', datos: { precio_por_gramo: '-1.00' } },
  { caso: 'importe en blanco', datos: { precio_base: ' ' } },
  { caso: 'importe hexadecimal', datos: { precio_base: '0x10' } },
  { caso: 'importe ausente', datos: { precio_base: undefined } },
  { caso: 'importe no finito en pastelería', datos: { ...muffin, precio_base: Number.NaN } },
  { caso: 'precio calculado negativo', datos: { gramos: 0, precio_base: -1 } },
  { caso: 'precio calculado fraccionario', datos: { gramos: 1, precio_base: '0.50', precio_por_gramo: '1.00' } },
  { caso: 'fracción que Number pierde al sumarla', datos: { gramos: 1, precio_base: 1, precio_por_gramo: 1e-20 } },
  { caso: 'precio calculado no finito', datos: { precio_por_gramo: Number.POSITIVE_INFINITY } },
  { caso: 'precio calculado fuera de Int', datos: { gramos: 21_474_836, precio_base: '48.00', precio_por_gramo: '100.00' } },
])('004 CA-3 · rechaza $caso al seleccionar precio', async ({ datos }) => {
  devolverFilas({ ...espresso, ...datos });
  const respuesta = await servidor.executeOperation({ query: detalle, variables: { id: '1' } });

  expect(respuesta.body).toEqual({
    kind: 'single',
    singleResult: {
      data: { producto: null },
      errors: [{
        message: 'Error interno.',
        path: ['producto', 'precio'],
        locations: expect.any(Array),
        extensions: { code: 'INTERNAL_SERVER_ERROR' },
      }],
    },
  });
});

test('004 CA-3 · propaga el error de precio al listado no nullable por HTTP', async () => {
  devolverFilas(espresso, { ...muffin, precio_base: -1 });
  const respuesta = await request(aplicacion.http).post('/graphql').send({ query: listado });

  expect(respuesta.status).toBe(200);
  expect(respuesta.body).toEqual({
    data: null,
    errors: [{
      message: 'Error interno.',
      path: ['productos', 1, 'precio'],
      locations: expect.any(Array),
      extensions: { code: 'INTERNAL_SERVER_ERROR' },
    }],
  });
});

test('004 CA-4 · mantiene el mismo precio en lista y detalle por HTTP', async () => {
  const fila = { ...espresso, precio_base: '2750.00', precio_por_gramo: '180.00' };
  devolverFilas(fila);
  const respuesta = await request(aplicacion.http).post('/graphql').send({
    query: 'query Precios($id: ID!) { productos { id precio } producto(id: $id) { id precio } }',
    operationName: 'Precios',
    variables: { id: '1' },
  });

  const producto = { id: '1', precio: calcularPrecio(fila) };
  expect(respuesta.status).toBe(200);
  expect(respuesta.body).toEqual({ data: { productos: [producto], producto } });
  expect(vi.mocked(query).mock.calls.length).toBe(2);
});
