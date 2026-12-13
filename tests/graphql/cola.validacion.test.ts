import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';

const queryDb = vi.hoisted(() => vi.fn());
const queryConexion = vi.hoisted(() => vi.fn());

vi.mock('../../src/db', () => ({
  query: queryDb,
  pool: { connect: vi.fn(async () => ({ query: queryConexion, release: vi.fn() })) },
}));

import { montarAplicacion } from './servidor-prueba';
import { cookieSid, limpiarSesion, obtenerTokenCsrf, sembrarSesion } from './helpers/resenas-graphql';

const origen = 'http://127.0.0.1:3000';
const sidBarista = 'cola-barista-validacion-test';

const consultaCola = `query Cola($limit: Int, $offset: Int) {
  pedidos(estado: PENDIENTE, limit: $limit, offset: $offset) { id }
}`;
const mutacionEstado = `mutation CambiarEstadoPedido($id: ID!, $estado: EstadoPedido!) {
  cambiarEstadoPedido(id: $id, estado: $estado) { id estado }
}`;
let aplicacion: Awaited<ReturnType<typeof montarAplicacion>> | undefined;

beforeAll(async () => {
  aplicacion = await montarAplicacion();
  sembrarSesion(sidBarista, { id: 3, username: 'barista-val', nombre: 'Barista', rol: 'barista' });
});

beforeEach(() => {
  queryDb.mockReset();
  queryConexion.mockReset();
  queryDb.mockResolvedValue({ rows: [] });
  queryConexion.mockResolvedValue({ rows: [] });
});

afterAll(async () => {
  await aplicacion?.cerrar();
  limpiarSesion(sidBarista);
});

test('CA-2: rechaza filtros de cola fuera de rango con BAD_USER_INPUT', async () => {
  for (const variables of [
    { limit: 0, offset: 0 },
    { limit: 51, offset: 0 },
    { limit: 20, offset: -1 },
  ]) {
    const respuesta = await request(aplicacion!.http).post('/graphql')
      .set('Origin', origen)
      .set('Cookie', cookieSid(sidBarista))
      .send({ query: consultaCola, variables });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  }
  expect(queryDb).not.toHaveBeenCalled();
});

test('CA-7: rechaza ID mal formado con BAD_USER_INPUT y distingue el pedido inexistente con NOT_FOUND', async () => {
  const token = await obtenerTokenCsrf(aplicacion!.http, cookieSid(sidBarista));
  const invalido = await request(aplicacion!.http).post('/graphql')
    .set('Origin', origen)
    .set('Cookie', cookieSid(sidBarista))
    .set('X-CSRF-Token', token)
    .send({
      query: mutacionEstado,
      variables: { id: '-1', estado: 'EN_PREPARACION' },
    });
  expect(invalido.status).toBe(200);
  expect(invalido.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  expect(queryDb).not.toHaveBeenCalled();

  const inexistente = await request(aplicacion!.http).post('/graphql')
    .set('Origin', origen)
    .set('Cookie', cookieSid(sidBarista))
    .set('X-CSRF-Token', token)
    .send({
      query: mutacionEstado,
      variables: { id: '2147483647', estado: 'EN_PREPARACION' },
    });
  expect(inexistente.status).toBe(200);
  expect(inexistente.body.errors?.[0]?.extensions?.code).toBe('NOT_FOUND');
});

test('CA-7: rechaza estado fuera del enum antes de consultar o escribir', async () => {
  const token = await obtenerTokenCsrf(aplicacion!.http, cookieSid(sidBarista));
  const respuesta = await request(aplicacion!.http).post('/graphql')
    .set('Origin', origen)
    .set('Cookie', cookieSid(sidBarista))
    .set('X-CSRF-Token', token)
    .send({
      query: mutacionEstado,
      variables: { id: '44', estado: 'ABIERTO' },
    });
  expect(respuesta.status).toBe(400);
  expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  expect(queryDb).not.toHaveBeenCalled();
});
