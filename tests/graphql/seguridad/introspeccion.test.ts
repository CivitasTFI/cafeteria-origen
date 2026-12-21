import { HeaderMap } from '@apollo/server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';

import { crearServidorGraphQL } from '../../../src/graphql';
import type { ContextoGraphQL } from '../../../src/graphql/contexto';
import { montarAplicacion } from '../servidor-prueba';

const esquema = {
  typeDefs: `
    type Query { csrfToken: String!, publico: String!, usuarios(limit: Int, offset: Int): [Usuario!]!, resumenAdmin: ResumenAdmin!, reportePorOrigen: [ReporteOrigen!]! }
    type Mutation { login: String!, cambiarRol(usuarioId: ID!, rol: String!): Usuario! }
    type Usuario { id: ID!, usuario: String!, rol: String! }
    type ResumenAdmin { facturado: Int! }
    type ReporteOrigen { origen: String!, productos(limit: Int, offset: Int): [VentaProductoOrigen!]! }
    type VentaProductoOrigen { nombre: String! }
  `,
  modulos: [{
    Query: {
      publico: () => 'Origen',
      usuarios: () => [],
      resumenAdmin: () => ({ facturado: 0 }),
      reportePorOrigen: () => [],
    },
    Mutation: {
      login: () => 'sesión de prueba',
      cambiarRol: () => ({ id: '1', usuario: 'admin', rol: 'ADMIN' }),
    },
  }],
};
const produccion = { ...esquema, nodeEnv: 'production' };
const desarrollo = { ...esquema, nodeEnv: 'development' };
const contexto: ContextoGraphQL = {
  usuario: null,
  req: { headers: {}, get: () => undefined },
  res: {
    set: vi.fn<ContextoGraphQL['res']['set']>(),
    cookie: vi.fn<ContextoGraphQL['res']['cookie']>(),
    clearCookie: vi.fn<ContextoGraphQL['res']['clearCookie']>(),
  },
};

const consultaEsquema = 'query MetadatosEsquema { __schema { queryType { name } } }';
const casosIntrospeccion = [
  {
    campo: '__schema',
    query: consultaEsquema,
    datos: { __schema: { queryType: { name: 'Query' } } },
  },
  {
    campo: '__type con alias en un fragmento',
    query: `
      query MetadatosTipo { ...TipoRaiz }
      fragment TipoRaiz on Query { tipo: __type(name: "Query") { name } }
    `,
    datos: { tipo: { name: 'Query' } },
  },
  {
    campo: '__type de ReporteOrigen.productos',
    query: 'query CamposAdmin { __type(name: "ReporteOrigen") { fields { name } } }',
    datos: { __type: { fields: expect.arrayContaining([{ name: 'productos' }]) } },
  },
];
const errorValidacion = { extensions: { code: 'GRAPHQL_VALIDATION_FAILED' } };

test.each(casosIntrospeccion)('025 CA-1 · bloquea $campo en producción durante la validación', async ({ query }) => {
  const { servidor } = await crearServidorGraphQL(produccion);
  try {
    const { body } = await servidor.executeOperation({ query }, { contextValue: contexto });
    expect(body).toMatchObject({ kind: 'single', singleResult: { errors: [errorValidacion] } });
    expect(body).toHaveProperty('singleResult.errors.0.extensions', errorValidacion.extensions);
    expect(body).not.toHaveProperty('singleResult.data');
  } finally {
    await servidor.stop();
  }
});

test('025 CA-2 · habilita introspección por POST en desarrollo', async () => {
  const aplicacion = await montarAplicacion(desarrollo);
  try {
    for (const { query, datos } of casosIntrospeccion) {
      const respuesta = await request(aplicacion.http).post('/graphql').send({ query });
      expect(respuesta.status).toBe(200);
      expect(respuesta.body).toEqual({ data: datos });
    }
  } finally {
    await aplicacion.cerrar();
  }
});

describe('025 · transporte de producción', () => {
  let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;

  beforeAll(async () => {
    aplicacion = await montarAplicacion(produccion);
  });

  afterAll(async () => {
    await aplicacion?.cerrar();
  });

  test('CA-1 · rechaza introspección por POST sin devolver datos del esquema', async () => {
    const respuesta = await request(aplicacion.http).post('/graphql').send({ query: consultaEsquema });
    expect(respuesta.body).toMatchObject({ errors: [errorValidacion] });
    expect(respuesta.body).not.toHaveProperty('data');
  });

  test('CA-3 · conserva la consulta pública con __typename por POST', async () => {
    const respuesta = await request(aplicacion.http).post('/graphql')
      .send({ query: 'query LeerPublico { publico __typename }' });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ data: { publico: 'Origen', __typename: 'Query' } });
  });

  test('CA-3 · conserva una mutación legítima por POST', async () => {
    const respuesta = await request(aplicacion.http).post('/graphql')
      .send({ query: 'mutation Ingresar { login }' });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ data: { login: 'sesión de prueba' } });
  });

  test('CA-3 · GET para un navegador responde 405 con Allow POST y JSON', async () => {
    const respuesta = await request(aplicacion.http).get('/graphql').set('Accept', 'text/html');
    expect(respuesta.status).toBe(405);
    expect(respuesta.headers.allow).toBe('POST');
    expect(respuesta.headers['content-type']).toMatch(/^application\/json\b/);
  });
});

test.each([produccion, desarrollo])('025 CA-3 · Apollo deshabilita la página interactiva en $nodeEnv', async opciones => {
  const { servidor } = await crearServidorGraphQL(opciones);
  try {
    const headers = new HeaderMap([['accept', 'text/html, application/json;q=0.9']]);
    const respuesta = await servidor.executeHTTPGraphQLRequest({
      httpGraphQLRequest: { method: 'GET', headers, search: '', body: undefined },
      context: async () => contexto,
    });
    expect(respuesta.headers.get('content-type')).toMatch(/^application\/json\b/);
  } finally {
    await servidor.stop();
  }
});
