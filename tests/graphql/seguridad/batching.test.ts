import { ApolloServer } from '@apollo/server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import config from '../../../src/config';
import * as contextoGraphQL from '../../../src/graphql/contexto';
import { montarAplicacion } from '../servidor-prueba';

const typeDefs = `
  type Query { csrfToken: String!, estado: String!, repetir(valores: [String!]!): [String!]! }
  type Mutation { guardar: Boolean!, cambiarRol(usuarioId: ID!, rol: String!): Boolean! }
`;
const consulta = { query: 'query Consultar { estado }', operationName: 'Consultar' };
const mutacion = { query: 'mutation Guardar { guardar }', operationName: 'Guardar' };
const documento = `${consulta.query}\n${mutacion.query}`;
const arreglos = [
  { caso: 'vacío', cuerpo: [] },
  { caso: 'de un elemento', cuerpo: [mutacion] },
  { caso: 'de varios elementos', cuerpo: [consulta, mutacion] },
];
const origen = `http://127.0.0.1:${config.port}`;

describe.each(['development', 'production'])('029 · perfil %s', nodeEnv => {
  const estado = vi.fn(() => 'Origen');
  const guardar = vi.fn(() => true);
  const cambiarRol = vi.fn(() => true);
  let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;
  let cookie: string;
  let token: string;

  beforeAll(async () => {
    aplicacion = await montarAplicacion({
      nodeEnv,
      typeDefs,
      modulos: [{
        Query: { estado, repetir: (_padre: unknown, { valores }: { valores: string[] }) => valores },
        Mutation: { guardar, cambiarRol },
      }],
    });
    const respuesta = await request(aplicacion.http).get('/api/csrf-token').expect(200);
    const cookies: unknown = respuesta.headers['set-cookie'];
    const tokenRecibido: unknown = respuesta.body.token;
    if (!Array.isArray(cookies) || typeof cookies[0] !== 'string' || typeof tokenRecibido !== 'string') {
      throw new Error('La fixture requiere una cookie de contexto y un token CSRF.');
    }
    cookie = cookies[0].split(';', 1)[0];
    token = tokenRecibido;
  });

  beforeEach(() => {
    estado.mockClear();
    guardar.mockClear();
    cambiarRol.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await aplicacion?.cerrar();
  });

  const enviar = () => request(aplicacion.http).post('/graphql')
    .set('Origin', origen).set('Content-Type', 'application/json')
    .set('Cookie', cookie).set('X-CSRF-Token', token);

  test('CA-15: batching de mutaciones administrativas se rechaza antes de cambiar roles', async () => {
    const respuesta = await enviar().send([
      { query: 'mutation CambiarRolAdmin { cambiarRol(usuarioId: "7", rol: "BARISTA") }', operationName: 'CambiarRolAdmin' },
      { query: 'mutation OtraMutacionAdmin { cambiarRol(usuarioId: "8", rol: "MOZO") }', operationName: 'OtraMutacionAdmin' },
    ]);
    expect(respuesta.status).toBe(400);
    expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
    expect(cambiarRol).not.toHaveBeenCalled();
  });

  test.each(arreglos)('CA-1 · rechaza arrays antes de Apollo ($caso)', async ({ cuerpo }) => {
    const apollo = vi.spyOn(ApolloServer.prototype, 'executeHTTPGraphQLRequest');
    const contexto = vi.spyOn(contextoGraphQL, 'crearContexto');
    const respuesta = await enviar().send(cuerpo);

    expect.soft(respuesta.status).toBe(400);
    expect.soft(respuesta.body).toEqual({
      errors: [{
        message: 'Enviá una sola operación GraphQL por petición',
        extensions: { code: 'BAD_USER_INPUT' },
      }],
    });
    expect.soft(apollo.mock.calls.length, 'invocaciones a Apollo').toBe(0);
    expect.soft(contexto.mock.calls.length, 'creaciones del contexto').toBe(0);
    expect.soft(estado.mock.calls.length, 'ejecuciones de la consulta').toBe(0);
    expect(guardar.mock.calls.length, 'ejecuciones de la mutación').toBe(0);
  });

  test('CA-2 · admite campos, alias y listas en variables', async () => {
    const valores = ['Café', 'Té'];
    const respuesta = await enviar().send({
      query: 'query Leer($valores: [String!]!) { estado etiquetas: repetir(valores: $valores) }',
      operationName: 'Leer',
      variables: { valores },
    });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ data: { estado: 'Origen', etiquetas: valores } });
  });

  test('CA-3 · ejecuta sólo la operación seleccionada', async () => {
    const respuesta = await enviar().send({ query: documento, operationName: mutacion.operationName });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ data: { guardar: true } });
    expect(guardar.mock.calls.length, 'ejecuciones de la mutación').toBe(1);
    expect(estado.mock.calls.length, 'ejecuciones de la consulta').toBe(0);
  });

  test.each([undefined, 'NoDeclarada'])('CA-3 · rechaza operationName %s sin ejecutar resolvers', async operationName => {
    const respuesta = await enviar().send({ query: documento, operationName });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body).toMatchObject({ errors: [{ extensions: { code: 'OPERATION_RESOLUTION_FAILURE' } }] });
    expect(respuesta.body).not.toHaveProperty('data');
    expect(estado.mock.calls.length, 'ejecuciones de la consulta').toBe(0);
    expect(guardar.mock.calls.length, 'ejecuciones de la mutación').toBe(0);
    if (nodeEnv === 'production') {
      expect(respuesta.body).toEqual({
        errors: [{
          message: 'No se pudo seleccionar la operación GraphQL.',
          extensions: { code: 'OPERATION_RESOLUTION_FAILURE' },
        }],
      });
    } else {
      const detalleLocal = operationName ?? 'operation name';
      expect(respuesta.body.errors[0].message).toContain(detalleLocal);
    }
  });
});
