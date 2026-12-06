import { existsSync, readFileSync } from 'node:fs';
import { buildSchema } from 'graphql';
import request from 'supertest';
import { expect, test } from 'vitest';

import type { ContextoGraphQL } from '../../src/graphql/contexto';
import type { ResolverFn } from '../../src/graphql/generado/resolvers';
import { montarAplicacion } from './servidor-prueba';

const rutaSdl = 'src/graphql/schema.graphql';
const sdlDePrueba = 'type Query { csrfToken: String!, sondaContexto: String! }';

test('002 CA-6 · publica el SDL inicial y los tipos reproducibles', () => {
  expect(existsSync(rutaSdl), 'El SDL ejecutable debe estar versionado').toBe(true);
  expect(existsSync('src/graphql/generado/resolvers.ts')).toBe(true);
  expect(existsSync('codegen.ts')).toBe(true);

  const campos = buildSchema(readFileSync(rutaSdl, 'utf8')).getQueryType()?.getFields();
  expect(campos?.csrfToken?.type.toString()).toBe('String!');
  expect(campos).not.toHaveProperty('sondaContexto');
});

test('002 CA-6 · compone un módulo tipado y crea un contexto por petición', async () => {
  const contextos: ContextoGraphQL[] = [];
  const sondaContexto: ResolverFn<string, unknown, ContextoGraphQL, Record<string, never>> =
    (_padre, _args, contexto) => {
      contextos.push(contexto);
      return contexto.req.get('X-Prueba') ?? '';
    };

  const aplicacion = await montarAplicacion({
    typeDefs: sdlDePrueba,
    modulos: [{ Query: { sondaContexto } }],
  });

  try {
    for (const valor of ['primera', 'segunda']) {
      const respuesta = await request(aplicacion.http)
        .post('/graphql')
        .set('X-Prueba', valor)
        .send({ query: 'query Sonda { sondaContexto }' });

      expect(respuesta.status).toBe(200);
      expect(respuesta.body).toEqual({ data: { sondaContexto: valor } });
    }
    expect(contextos.map(contexto => contexto.usuario)).toEqual([null, null]);
    expect(contextos[0]).not.toBe(contextos[1]);
  } finally {
    await aplicacion.cerrar();
  }
});

test('002 CA-6 · detecta un campo raíz sin resolver y resolvers duplicados', async () => {
  expect('crearApp' in await import('../../src/app')).toBe(true);
  const { crearServidorGraphQL } = await import('../../src/graphql');

  await expect(crearServidorGraphQL({ typeDefs: sdlDePrueba })).rejects.toThrow(/Query\.sondaContexto/);

  const modulo = { Query: { sondaContexto: () => 'prueba' } };
  await expect(crearServidorGraphQL({ typeDefs: sdlDePrueba, modulos: [modulo, modulo] }))
    .rejects.toThrow(/Query\.sondaContexto/);
});
