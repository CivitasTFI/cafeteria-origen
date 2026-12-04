import { GraphQLError } from 'graphql';
import request from 'supertest';
import { expect, test, vi } from 'vitest';
import { z } from 'zod';

import { crearServidorGraphQL } from '../../src/graphql';
import type { ContextoGraphQL } from '../../src/graphql/contexto';
import * as errores from '../../src/graphql/errores';
import { montarAplicacion } from './servidor-prueba';

const esquemaCantidad = z.number().int().min(1).max(20);
const mensajeCantidad = 'La cantidad debe estar entre 1 y 20.';
const detallePrivado = 'Detalle de persistencia reservado de la fixture';
const typeDefs = `
  type Query { csrfToken: String!, estable: String!, fallaInterna: String, fallaConCodigo: String }
  type Mutation { login(cantidad: Int!): Int }
`;
const mutation = 'mutation Validar($cantidad: Int!) { login(cantidad: $cantidad) }';

test('002 CA-7 · comunica el rechazo de Zod antes de invocar el servicio', async () => {
  const servicio = vi.fn((cantidad: number) => cantidad);
  const { servidor } = await crearServidorGraphQL({
    typeDefs: 'type Query { csrfToken: String! } type Mutation { login(cantidad: Int!): Int }',
    modulos: [{
      Mutation: {
        login: (_padre, { cantidad }: { cantidad: number }) => {
          // La base de este ciclo ya valida con Zod y carece del contrato de errores públicos.
          const validada = 'validarEntrada' in errores
            ? errores.validarEntrada(esquemaCantidad, cantidad, mensajeCantidad)
            : esquemaCantidad.parse(cantidad);
          return servicio(validada);
        },
      },
    }],
  });
  const contexto: ContextoGraphQL = {
    usuario: null,
    req: { headers: {}, get: vi.fn<ContextoGraphQL['req']['get']>() },
    res: {
      set: vi.fn<ContextoGraphQL['res']['set']>(),
      cookie: vi.fn<ContextoGraphQL['res']['cookie']>(),
      clearCookie: vi.fn<ContextoGraphQL['res']['clearCookie']>(),
    },
  };

  try {
    const invalida = await servidor.executeOperation(
      { query: mutation, variables: { cantidad: 0 } },
      { contextValue: contexto },
    );
    expect(servicio).not.toHaveBeenCalled();
    expect(invalida.body).toMatchObject({
      kind: 'single',
      singleResult: {
        data: { login: null },
        errors: [{ message: mensajeCantidad, path: ['login'], extensions: { code: 'BAD_USER_INPUT' } }],
      },
    });

    const valida = await servidor.executeOperation(
      { query: mutation, variables: { cantidad: 2 } },
      { contextValue: contexto },
    );
    expect(valida.body).toMatchObject({ kind: 'single', singleResult: { data: { login: 2 } } });
    expect(servicio).toHaveBeenCalledExactlyOnceWith(2);
  } finally {
    await servidor.stop();
  }
});

test('002 CA-7 · oculta excepciones y conserva los datos parciales y el path', async () => {
  const aplicacion = await montarAplicacion({
    typeDefs,
    modulos: [{
      Query: {
        estable: () => 'disponible',
        fallaInterna: () => { throw new Error(detallePrivado); },
        fallaConCodigo: () => {
          throw new GraphQLError(detallePrivado, { extensions: { code: 'NOT_FOUND', detallePrivado } });
        },
      },
      Mutation: { login: () => null },
    }],
  });
  try {
    const respuesta = await request(aplicacion.http).post('/graphql')
      .send({ query: 'query Parcial { estable fallaInterna fallaConCodigo }' });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.data).toEqual({ estable: 'disponible', fallaInterna: null, fallaConCodigo: null });
    expect(respuesta.body.errors).toEqual(['fallaInterna', 'fallaConCodigo'].map(campo => ({
      message: 'Error interno.',
      path: [campo],
      locations: expect.any(Array),
      extensions: { code: 'INTERNAL_SERVER_ERROR' },
    })));
    expect(respuesta.text).not.toContain(detallePrivado);
  } finally {
    await aplicacion.cerrar();
  }
});

test('002 CA-7 · conserva HTTP 400 en errores de coerción previos a ejecutar', async () => {
  const login = vi.fn(() => 1);
  const aplicacion = await montarAplicacion({
    typeDefs: 'type Query { csrfToken: String! } type Mutation { login(cantidad: Int!): Int }',
    modulos: [{ Mutation: { login } }],
  });
  try {
    const respuesta = await request(aplicacion.http).post('/graphql')
      .send({ query: mutation, variables: { cantidad: 'texto' } });
    expect(respuesta.status).toBe(400);
    expect(respuesta.body).toMatchObject({ errors: [{ extensions: { code: 'BAD_USER_INPUT' } }] });
    expect(login).not.toHaveBeenCalled();
  } finally {
    await aplicacion.cerrar();
  }
});
