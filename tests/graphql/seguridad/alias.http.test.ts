import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import config from '../../../src/config';
import { montarAplicacion } from '../servidor-prueba';

const origen = `http://127.0.0.1:${config.port}`;
const estado = vi.fn(() => 'ok');
const guardar = vi.fn(() => true);
let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;
let cookie: string;
let token: string;

beforeAll(async () => {
  aplicacion = await montarAplicacion({
    typeDefs: 'type Query { csrfToken: String!, estado: String!, secreto: String! } type Mutation { guardar: Boolean! }',
    modulos: [{ Query: { estado, secreto: () => 'privado' }, Mutation: { guardar } }],
  });
  const respuesta = await request(aplicacion.http).get('/api/csrf-token').expect(200);
  const cookies: unknown = respuesta.headers['set-cookie'];
  if (!Array.isArray(cookies) || typeof cookies[0] !== 'string') throw new Error('Falta cookie de prueba.');
  cookie = cookies[0].split(';', 1)[0];
  token = respuesta.body.token as string;
});
beforeEach(() => { estado.mockClear(); guardar.mockClear(); });
afterAll(async () => { await aplicacion?.cerrar(); });
const enviar = () => request(aplicacion.http).post('/graphql').set('Origin', origen)
  .set('Content-Type', 'application/json').set('Cookie', cookie).set('X-CSRF-Token', token);

test('CA-1: admite cinco alias y devuelve resultado', async () => {
  const respuesta = await enviar().send({ query: '{ a: estado b: estado c: estado d: estado e: estado }' });
  expect(respuesta.status).toBe(200);
  expect(respuesta.body.errors).toBeUndefined();
  expect(estado).toHaveBeenCalledTimes(5);
});
test('CA-2: rechaza seis alias con TOO_MANY_REQUESTS antes de resolver', async () => {
  const respuesta = await enviar().send({ query: '{ a: estado b: estado c: estado d: estado e: estado f: estado }' });
  expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('TOO_MANY_REQUESTS');
  expect(estado).not.toHaveBeenCalled();
});
test('CA-2: no ejecuta servicios ni escrituras cuando excede alias', async () => {
  const respuesta = await enviar().send({ query: 'mutation { a: guardar b: guardar c: guardar d: guardar e: guardar f: guardar }' });
  expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('TOO_MANY_REQUESTS');
  expect(guardar).not.toHaveBeenCalled();
});
test('CA-4: rechaza alias excedidos aunque haya campo protegido', async () => {
  const respuesta = await enviar().send({ query: '{ a: estado b: estado c: estado d: estado e: estado f: secreto }' });
  expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('TOO_MANY_REQUESTS');
  expect(estado).not.toHaveBeenCalled();
});
