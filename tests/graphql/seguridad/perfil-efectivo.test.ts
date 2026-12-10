import type { Response } from 'supertest';
import request from 'supertest';
import { expect, test, vi } from 'vitest';

import { montarAplicacion } from '../servidor-prueba';

function atributosDeCookie(respuesta: Response, nombre: string): string[] {
  const valores: unknown = respuesta.headers['set-cookie'];
  const cookie = Array.isArray(valores)
    ? valores.find((valor: unknown): valor is string => typeof valor === 'string' && valor.startsWith(`${nombre}=`))
    : undefined;
  if (!cookie) throw new Error(`Falta la cookie ${nombre} de la fixture.`);
  return cookie.split('; ').slice(1);
}

test.each(['development', 'production'])('002 CA-4, 025 CA-1/2 y 031 CA-1/2 · aplica NODE_ENV=%s al SDL público y a las cookies', async nodeEnv => {
  vi.resetModules();
  vi.stubEnv('NODE_ENV', nodeEnv);
  let aplicacion: Awaited<ReturnType<typeof montarAplicacion>> | undefined;
  try {
    const usuarios = await import('../../../src/services/usuarios.service.js');
    const identidad = { id: 7, username: 'perfil-prueba', nombre: 'Perfil de prueba', rol: 'cliente' } as const;
    vi.spyOn(usuarios, 'autenticar').mockImplementation(async (_usuario, _clave, emitirSesion) => {
      emitirSesion(identidad);
      return identidad;
    });
    aplicacion = await montarAplicacion();
    const http = request(aplicacion.http);
    const enProduccion = nodeEnv === 'production';
    const consulta = (query: string) => http.post('/graphql').send({ query });

    const publico = await consulta('query Publico { csrfToken __typename }').expect(200);
    expect(publico.body.data.__typename).toBe('Query');
    expect(publico.headers['cache-control']).toBe('no-store');
    const login = await http.post('/api/auth/login').send({ username: 'perfil-prueba', password: 'clave-fixture' }).expect(200);
    for (const atributos of [atributosDeCookie(publico, 'csrf_ctx'), atributosDeCookie(login, 'sid')]) {
      expect(atributos).toEqual(expect.arrayContaining(['Path=/', 'HttpOnly', 'SameSite=Lax']));
      expect(atributos.includes('Secure')).toBe(enProduccion);
    }

    const esquema = await consulta('query EsquemaLocal { __schema { queryType { name } } }').expect(enProduccion ? 400 : 200);
    const errata = await consulta('query Diagnostico { csrfToke }').expect(400);
    const errorPublico = { errors: [{ message: 'La operación GraphQL no es válida.', extensions: { code: 'GRAPHQL_VALIDATION_FAILED' } }] };
    if (enProduccion) {
      expect(esquema.body).toEqual(errorPublico);
      expect(errata.body).toEqual(errorPublico);
    } else {
      expect(esquema.body).toEqual({ data: { __schema: { queryType: { name: 'Query' } } } });
      expect(errata.body.errors[0]).toMatchObject({
        message: expect.stringContaining('csrfToken'), locations: [{ line: 1, column: 21 }],
        extensions: { code: 'GRAPHQL_VALIDATION_FAILED' },
      });
    }
  } finally {
    try {
      await aplicacion?.cerrar();
    } finally {
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }
  }
});
