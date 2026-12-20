import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { z } from 'zod';

import { crearServidorGraphQL } from '../../../src/graphql';
import { validarEntrada } from '../../../src/graphql/errores';
import { montarAplicacion } from '../servidor-prueba';

const mensajeOperacion = 'La operación GraphQL no es válida.';
const mensajeVariables = 'Las variables de la operación no son válidas.';
const mensajeDominio = 'La etiqueta debe tener al menos dos caracteres.';
const textoEtiqueta = z.string().min(2);
const etiqueta = vi.fn((_padre: unknown, { texto }: { texto: string }) =>
  validarEntrada(textoEtiqueta, texto, mensajeDominio));
const guardar = vi.fn(() => true);
const esquema = {
  typeDefs: `
    enum Tueste { CLARO MEDIO OSCURO }
    input FiltroEtiqueta { origen: String }
    type Query {
      csrfToken: String!
      etiqueta(texto: String! = "Origen", tueste: Tueste, filtro: FiltroEtiqueta): String
    }
    type Mutation { guardar: Boolean!, cambiarRol(usuarioId: ID!, rol: String!): Boolean! }
  `,
  modulos: [{ Query: { etiqueta }, Mutation: { guardar, cambiarRol: guardar } }],
};
const consultaConErrata = `query Leer {
  etiqueta
  etiquet
}`;
const codigoValidacion = { code: 'GRAPHQL_VALIDATION_FAILED' };
const diagnosticoLocal = {
  message: expect.stringContaining('etiqueta'),
  locations: [{ line: 3, column: 3 }],
  extensions: codigoValidacion,
};

beforeEach(() => {
  etiqueta.mockClear();
  guardar.mockClear();
});

test.each([
  {
    caso: 'CA-1 · oculta nombres y sugerencias en producción',
    nodeEnv: 'production',
    errorEsperado: { message: mensajeOperacion, extensions: codigoValidacion },
  },
  {
    caso: 'CA-2 · conserva diagnóstico útil en desarrollo',
    nodeEnv: 'development',
    errorEsperado: diagnosticoLocal,
  },
  {
    caso: 'CA-2 · conserva diagnóstico útil en test',
    nodeEnv: 'test',
    errorEsperado: diagnosticoLocal,
  },
])('031 $caso', async ({ nodeEnv, errorEsperado }) => {
  const { servidor } = await crearServidorGraphQL({ ...esquema, nodeEnv });
  try {
    const respuesta = await servidor.executeOperation({ query: consultaConErrata });

    expect.soft(respuesta.http.status).toBe(400);
    expect.soft(etiqueta.mock.calls.length).toBe(0);
    expect(respuesta.body).toEqual({ kind: 'single', singleResult: { errors: [errorEsperado] } });
  } finally {
    await servidor.stop();
  }
});

describe('031 · transporte de producción', () => {
  let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;

  beforeAll(async () => {
    aplicacion = await montarAplicacion({ ...esquema, nodeEnv: 'production' });
  });

  afterAll(async () => {
    await aplicacion?.cerrar();
  });

  const enviar = () => request(aplicacion.http).post('/graphql');

  test('CA-15: oculta sugerencias para una operación administrativa mal escrita en producción', async () => {
    const respuesta = await enviar().send({ query: 'mutation CambiarRolAdmin { cambiarRo(usuarioId: "7", rol: "BARISTA") }', operationName: 'CambiarRolAdmin' });
    expect(respuesta.status).toBe(400);
    expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('GRAPHQL_VALIDATION_FAILED');
    expect(respuesta.body.errors?.[0]?.message).toBe(mensajeOperacion);
    expect(respuesta.text).not.toContain('cambiarRol');
    expect(guardar).not.toHaveBeenCalled();
  });

  test.each([
    { caso: 'argumento inexistente', query: 'query Leer { etiqueta(textoo: "Café") }' },
    { caso: 'argumento literal incorrecto', query: 'query Leer { etiqueta(texto: 7) }' },
    { caso: 'introspección rechazada por 025', query: 'query Metadatos { __schema { queryType { name } } }' },
  ])('CA-1 · devuelve un mensaje genérico por $caso', async ({ query }) => {
    const respuesta = await enviar().send({ query });

    expect.soft(respuesta.status).toBe(400);
    expect.soft(etiqueta.mock.calls.length).toBe(0);
    expect(respuesta.body).toEqual({ errors: [{ message: mensajeOperacion, extensions: codigoValidacion }] });
  });

  test('CA-1 · devuelve un mensaje genérico para un documento con error de sintaxis', async () => {
    const respuesta = await enviar().send({ query: 'query Leer { etiqueta' });

    expect.soft(respuesta.status).toBe(400);
    expect.soft(etiqueta.mock.calls.length).toBe(0);
    expect(respuesta.body).toEqual({
      errors: [{ message: mensajeOperacion, extensions: { code: 'GRAPHQL_PARSE_FAILED' } }],
    });
  });

  test.each([
    {
      caso: 'enum',
      query: 'query Leer($tueste: Tueste!) { etiqueta(tueste: $tueste) }',
      variables: { tueste: 'MDEIO' },
    },
    {
      caso: 'input',
      query: 'query Leer($filtro: FiltroEtiqueta!) { etiqueta(filtro: $filtro) }',
      variables: { filtro: { origenn: 'Dato de prueba' } },
    },
  ])('CA-3 · sanitiza la coerción de variables de $caso', async cuerpo => {
    const { query, variables } = cuerpo;
    const respuesta = await enviar().send({ query, variables });

    expect.soft(respuesta.status).toBe(400);
    expect.soft(etiqueta.mock.calls.length).toBe(0);
    expect(respuesta.body).toEqual({
      errors: [{ message: mensajeVariables, extensions: { code: 'BAD_USER_INPUT' } }],
    });
  });

  test('CA-4 · conserva los datos de una consulta válida', async () => {
    const respuesta = await enviar().send({ query: 'query Leer { etiqueta }' });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ data: { etiqueta: 'Origen' } });
  });

  test('CA-4 · conserva el error de dominio con el path y los datos parciales', async () => {
    const respuesta = await enviar().send({ query: 'query Leer { etiqueta rechazada: etiqueta(texto: "x") }' });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({
      data: { etiqueta: 'Origen', rechazada: null },
      errors: [{
        message: mensajeDominio,
        path: ['rechazada'],
        locations: expect.any(Array),
        extensions: { code: 'BAD_USER_INPUT' },
      }],
    });
  });

  test('002 CA-4 · conserva el rechazo de CSRF en producción', async () => {
    const respuesta = await enviar().send({ query: 'mutation Guardar { guardar }' });

    expect(respuesta.status).toBe(403);
    expect(respuesta.body).toEqual({
      errors: [{ message: 'Token CSRF inválido o faltante.', extensions: { code: 'FORBIDDEN' } }],
    });
    expect(guardar.mock.calls.length).toBe(0);
  });
});
