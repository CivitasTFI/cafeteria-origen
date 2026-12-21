import { GraphQLError } from 'graphql';
import request from 'supertest';
import { expect, test, vi } from 'vitest';
import { z } from 'zod';

import { crearServidorGraphQL } from '../../src/graphql';
import type { ContextoGraphQL } from '../../src/graphql/contexto';
import { validarEntrada } from '../../src/graphql/errores';
import { montarAplicacion } from './servidor-prueba';
import config from '../../src/config';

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
          const validada = validarEntrada(esquemaCantidad, cantidad, mensajeCantidad);
          return servicio(validada);
        },
      },
    }],
  });
  const contexto: ContextoGraphQL = {
    usuario: null,
    req: { headers: {}, get: () => undefined },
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

test('CA-16: error interno administrativo enmascarado sin SQL, rutas ni trazas', async () => {
  const detalle = 'SELECT password FROM usuarios en C:/srv/origen/admin.service.ts';
  const aplicacion = await montarAplicacion({
    typeDefs: 'type Query { csrfToken: String!, resumenAdmin: String } type Mutation { login: Boolean }',
    modulos: [{ Query: { resumenAdmin: () => { throw new Error(detalle); } }, Mutation: { login: () => true } }],
  });
  try {
    const respuesta = await request(aplicacion.http).post('/graphql').send({ query: 'query ResumenAdmin { resumenAdmin }', operationName: 'ResumenAdmin' });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors).toMatchObject([{ message: 'Error interno.', extensions: { code: 'INTERNAL_SERVER_ERROR' } }]);
    expect(respuesta.text).not.toContain('SELECT password');
    expect(respuesta.text).not.toContain('C:/srv/origen');
    expect(respuesta.text).not.toContain('stack');
  } finally {
    await aplicacion.cerrar();
  }
});

test('CA-14: enmascara una excepción inesperada de autenticación', async () => {
  const secreto = 'contraseña privada ip=198.51.100.7';
  const aplicacion = await montarAplicacion({
    typeDefs: 'type Query { csrfToken: String! } type Mutation { login(usuario: String!, contrasena: String!): Boolean! }',
    modulos: [{ Mutation: { login: () => { throw new Error(secreto); } } }],
  });
  try {
    const respuesta = await request(aplicacion.http).post('/graphql')
      .set('Origin', `http://127.0.0.1:${config.port}`)
      .set('Content-Type', 'application/json')
      .send({ query: 'mutation Login { login(usuario:"persona", contrasena:"Clave_segura_123!") }' });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors).toMatchObject([{ message: 'Error interno.', extensions: { code: 'INTERNAL_SERVER_ERROR' } }]);
    expect(respuesta.text).not.toContain(secreto);
  } finally { await aplicacion.cerrar(); }
});

test('CA-14: enmascara una excepción inesperada del control de alias', async () => {
  const secreto = 'detalle interno del contador de alias';
  const aplicacion = await montarAplicacion({
    typeDefs: 'type Query { csrfToken: String!, estado: String! }',
    modulos: [{ Query: { estado: () => 'ok' } }],
    contarAlias: () => { throw new Error(secreto); },
  });
  try {
    const respuesta = await request(aplicacion.http).post('/graphql')
      .set('Origin', `http://127.0.0.1:${config.port}`)
      .set('Content-Type', 'application/json')
      .send({ query: '{ estado }' });
    expect(respuesta.status).toBe(500);
    expect(respuesta.body.errors).toMatchObject([{ message: 'Error interno.', extensions: { code: 'INTERNAL_SERVER_ERROR' } }]);
    expect(respuesta.text).not.toContain(secreto);
  } finally { await aplicacion.cerrar(); }
});
