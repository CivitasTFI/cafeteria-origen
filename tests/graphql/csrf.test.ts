import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import config from '../../src/config';
import type { ResolverFn } from '../../src/graphql/generado/resolvers';
import type { ContextoGraphQL } from '../../src/graphql/contexto';
import { revocarCsrfSesion } from '../../src/middleware/csrf';
import { sesiones } from '../../src/middleware/sesion';
import { montarAplicacion } from './servidor-prueba';

const sid = randomUUID();
const cookie = `sid=${sid}`;
const origen = `http://127.0.0.1:${config.port}`;
const guardar = vi.fn(() => true);
const login = vi.fn(() => true);
const cambiarRolAdmin = vi.fn(() => true);
const identidad: ResolverFn<string | null, unknown, ContextoGraphQL, Record<string, never>> =
  (_padre, _args, { usuario }) => usuario?.username ?? null;
const sdl = `
  type Query { csrfToken: String!, identidad: String }
  type Mutation { login: Boolean!, guardar: Boolean!, cambiarRol(usuarioId: ID!, rol: String!): Boolean! }
`;

let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;

beforeAll(async () => {
  sesiones.set(sid, {
    usuario: { id: 7, username: 'prueba-csrf', nombre: 'Usuario de prueba', rol: 'cliente' },
    creadaEn: Date.now(),
    expiraEn: Date.now() + 60_000,
  });
  aplicacion = await montarAplicacion({
    typeDefs: sdl,
    modulos: [{ Query: { identidad }, Mutation: { login, guardar, cambiarRol: cambiarRolAdmin } }],
  });
});

beforeEach(() => {
  guardar.mockClear();
  login.mockClear();
  cambiarRolAdmin.mockClear();
});

afterAll(async () => {
  revocarCsrfSesion(sid);
  sesiones.delete(sid);
  await aplicacion?.cerrar();
});

async function tokenDeSesion(): Promise<string> {
  const respuesta = await request(aplicacion.http).get('/api/csrf-token').set('Cookie', cookie).expect(200);
  const token: unknown = respuesta.body.token;
  if (typeof token !== 'string') throw new Error('La fixture requiere el token CSRF del TP4.');
  return token;
}

test('002 CA-4 · reconoce la sesión del TP4 y permite lectura sin token', async () => {
  const http = request(aplicacion.http);
  const visitante = await http.post('/graphql').set('Origin', origen).send({ query: 'query Identidad { identidad }' });
  expect(visitante.status).toBe(200);
  expect(visitante.body).toEqual({ data: { identidad: null } });

  const cliente = await http.post('/graphql').set('Origin', origen).set('Cookie', cookie)
    .send({ query: 'query Identidad { identidad csrfToken }' });
  expect(cliente.status).toBe(200);
  expect(cliente.headers['cache-control']).toBe('no-store');
  expect(cliente.body).toEqual({ data: { identidad: 'prueba-csrf', csrfToken: await tokenDeSesion() } });
});

const valorIncompleto = encodeURIComponent('café').slice(0, -1);

test.each([
  { caso: 'conserva la sesión válida junto a una cookie ajena ilegible', cabecera: `${cookie}; preferencia=${valorIncompleto}`, identidad: 'prueba-csrf', estadoRest: 200 },
  { caso: 'trata una cookie de sesión ilegible como anónima', cabecera: `sid=${valorIncompleto}`, identidad: null, estadoRest: 401 },
  { caso: 'trata una última cookie de sesión ilegible como anónima', cabecera: `${cookie}; sid=${valorIncompleto}`, identidad: null, estadoRest: 401 },
])('002 CA-4 · $caso', async ({ cabecera, identidad: esperada, estadoRest }) => {
  const http = request(aplicacion.http);
  const respuesta = await http.post('/graphql').set('Cookie', cabecera).send({ query: 'query Identidad { identidad }' });
  expect.soft(respuesta.status).toBe(200);
  expect.soft(respuesta.body).toEqual({ data: { identidad: esperada } });

  const rest = await http.get('/api/auth/yo').set('Cookie', cabecera);
  expect(rest.status).toBe(estadoRest);
  if (esperada !== null) expect(rest.body.usuario.username).toBe(esperada);
});

test('002 CA-4 · emite una cookie anónima y comparte el token con REST', async () => {
  const http = request.agent(aplicacion.http);
  const graphql = await http.post('/graphql').set('Origin', origen).send({ query: 'query Token { csrfToken }' });
  expect(graphql.status).toBe(200);
  expect(graphql.headers['cache-control']).toBe('no-store');
  expect(String(graphql.headers['set-cookie'])).toMatch(/csrf_ctx=.+;.*HttpOnly;.*SameSite=Lax/);

  const rest = await http.get('/api/csrf-token').expect(200);
  expect(rest.body.token).toBe(graphql.body.data.csrfToken);
});

test('002 CA-4 · comparte un solo contexto y token entre selecciones anónimas', async () => {
  const http = request(aplicacion.http);
  const pedir = () => http.post('/graphql').set('Origin', origen)
    .send({ query: 'query Tokens { primero: csrfToken segundo: csrfToken }' }).expect(200);
  const respuesta = await pedir();
  const { primero, segundo } = respuesta.body.data;
  const cookies: unknown = respuesta.headers['set-cookie'];
  const contextos = Array.isArray(cookies)
    ? cookies.filter((valor: unknown): valor is string => typeof valor === 'string' && valor.startsWith('csrf_ctx='))
    : [];

  expect.soft(typeof primero === 'string' && primero === segundo).toBe(true);
  expect.soft(contextos.length).toBe(1);
  expect(respuesta.headers['cache-control']).toBe('no-store');

  const contexto = contextos.at(-1)?.split(';', 1)[0];
  if (!contexto) throw new Error('Falta la cookie de contexto anónimo.');
  const rest = await http.get('/api/csrf-token').set('Cookie', contexto).expect(200);
  expect.soft(rest.body.token === primero).toBe(true);

  const otra = await pedir();
  expect(otra.body.data.primero !== primero).toBe(true);
});

test('002 CA-4 · permite el login aislado de la operación seleccionada', async () => {
  const respuesta = await request(aplicacion.http).post('/graphql').set('Origin', origen).send({
    query: 'mutation Acceder { ingreso: login } mutation Guardar { guardar }',
    operationName: 'Acceder',
  });
  expect(respuesta.status).toBe(200);
  expect(respuesta.body).toEqual({ data: { ingreso: true } });
  expect(login).toHaveBeenCalledTimes(1);
  expect(guardar).not.toHaveBeenCalled();
});

test('CA-15: CSRF/origen en mutaciones administrativas', async () => {
  const query = 'mutation CambiarRolAdmin { cambiarRol(usuarioId: "7", rol: "BARISTA") }';
  const sinToken = await request(aplicacion.http).post('/graphql').set('Origin', origen).set('Cookie', cookie).send({ query, operationName: 'CambiarRolAdmin' });
  expect(sinToken.status).toBe(403);
  expect(sinToken.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  expect(cambiarRolAdmin).not.toHaveBeenCalled();

  const origenInvalido = await request(aplicacion.http).post('/graphql').set('Origin', 'https://atacante.invalid')
    .set('Cookie', cookie).set('X-CSRF-Token', await tokenDeSesion()).send({ query, operationName: 'CambiarRolAdmin' });
  expect(origenInvalido.status).toBe(403);
  expect(origenInvalido.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  expect(cambiarRolAdmin).not.toHaveBeenCalled();
});

test.each([{}, { 'X-CSRF-Token': 'token-inválido' }])(
  '002 CA-4 · rechaza una escritura con token ausente o inválido (%j)',
  async cabeceras => {
    const llamada = request(aplicacion.http).post('/graphql').set('Cookie', cookie).set('Origin', origen);
    for (const [nombre, valor] of Object.entries(cabeceras)) llamada.set(nombre, valor);
    const respuesta = await llamada.send({ query: 'mutation Guardar { login: guardar }' });

    expect(respuesta.status).toBe(403);
    expect(respuesta.body).toMatchObject({ errors: [{ extensions: { code: 'FORBIDDEN' } }] });
    expect(guardar).not.toHaveBeenCalled();
  },
);

test('002 CA-4 · exige token para campos distintos de login dentro de fragmentos', async () => {
  const respuesta = await request(aplicacion.http).post('/graphql').set('Origin', origen).send({
    query: `
      mutation Mixta { ...Campos }
      fragment Campos on Mutation {
        ingreso: login
        ... on Mutation { escritura: guardar @skip(if: true) }
      }
    `,
  });
  expect(respuesta.status).toBe(403);
  expect(respuesta.body).toMatchObject({ errors: [{ extensions: { code: 'FORBIDDEN' } }] });
  expect(login).not.toHaveBeenCalled();
  expect(guardar).not.toHaveBeenCalled();
});

test('002 CA-4 · permite la escritura con token de la sesión en X-CSRF-Token', async () => {
  const token = await tokenDeSesion();
  const llamar = () => request(aplicacion.http).post('/graphql').set('Cookie', cookie).set('Origin', origen);
  const soloBody = await llamar().send({ query: 'mutation Guardar { guardar }', _csrf: token });
  expect(soloBody.status).toBe(403);
  expect(guardar).not.toHaveBeenCalled();

  const autorizada = await llamar().set('X-CSRF-Token', token).send({ query: 'mutation Guardar { guardar }' });
  expect(autorizada.status).toBe(200);
  expect(autorizada.body).toEqual({ data: { guardar: true } });
  expect(guardar).toHaveBeenCalledTimes(1);
});

test.each([
  ['Origin', 'https://otro-sitio.test'],
  ['Sec-Fetch-Site', 'cross-site'],
] as const)('002 CA-4 · rechaza un origen cruzado señalado por %s', async (cabecera, valor) => {
  const respuesta = await request(aplicacion.http)
    .post('/graphql')
    .set('Cookie', cookie)
    .set('X-CSRF-Token', await tokenDeSesion())
    .set('Origin', origen)
    .set(cabecera, valor)
    .send({ query: 'mutation Guardar { guardar }' });

  expect(respuesta.status).toBe(403);
  expect(respuesta.body).toMatchObject({ errors: [{ extensions: { code: 'FORBIDDEN' } }] });
  expect(guardar).not.toHaveBeenCalled();
});
