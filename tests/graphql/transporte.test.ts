import request from 'supertest';
import { afterAll, beforeAll, expect, test } from 'vitest';

import { montarAplicacion } from './servidor-prueba';

let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;

beforeAll(async () => {
  aplicacion = await montarAplicacion();
});

afterAll(async () => {
  await aplicacion?.cerrar();
});

test('002 CA-1 · ejecuta una operación GraphQL por POST con JSON', async () => {
  const respuesta = await request(aplicacion.http)
    .post('/graphql')
    .set('Content-Type', 'application/json; charset=utf-8')
    .send({ query: 'query ObtenerCsrf { csrfToken }', operationName: 'ObtenerCsrf' });

  expect(respuesta.status).toBe(200);
  expect(respuesta.body).toEqual({ data: { csrfToken: expect.stringMatching(/^[0-9a-f]{64}$/) } });
});

test.each(['get', 'head', 'options', 'put', 'patch', 'delete'] as const)(
  '002 CA-1 · responde 405 y Allow POST a %s',
  async metodo => {
    const respuesta = await request(aplicacion.http)[metodo]('/graphql');

    expect(respuesta.status).toBe(405);
    expect(respuesta.headers.allow).toBe('POST');
  },
);

test('002 CA-1 · rechaza un tipo de contenido ajeno a JSON', async () => {
  const respuesta = await request(aplicacion.http)
    .post('/graphql')
    .set('Content-Type', 'text/plain')
    .send('query ObtenerCsrf { csrfToken }');

  expect(respuesta.status).toBe(415);
  expect(respuesta.body).toMatchObject({ errors: [{ extensions: { code: 'BAD_USER_INPUT' } }] });
});

test('002 CA-1 · devuelve un error GraphQL ante JSON mal formado', async () => {
  const respuesta = await request(aplicacion.http)
    .post('/graphql')
    .set('Content-Type', 'application/json')
    .send('{"query":');

  expect(respuesta.status).toBe(400);
  expect(respuesta.body).toMatchObject({ errors: [{ extensions: { code: 'BAD_USER_INPUT' } }] });
});

test('002 CA-1 · conserva salud y los archivos del sitio y el panel', async () => {
  const http = request(aplicacion.http);
  const salud = await http.get('/api/salud').expect(200);
  expect(salud.body.ok).toBe(true);

  const sitio = await http.get('/').expect(200).expect('Content-Type', /text\/html/);
  const panel = await http.get('/admin.html').expect(200).expect('Content-Type', /text\/html/);
  expect(sitio.text).toContain('/js/app.js');
  expect(panel.text).toContain('/js/admin.js');
});
