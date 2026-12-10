import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import type { Comentario } from '../../src/tipos';
import {
  MUTATION_PUBLICAR_RESENA,
  PAYLOAD_XSS_RESEÑA,
  QUERY_LISTAR_RESENAS,
  ISO_8601_UTC,
  cookieSid,
  limpiarSesion,
  obtenerTokenCsrf,
  peticionGraphQL,
  sembrarSesion,
} from './helpers/resenas-graphql';
import { montarAplicacion } from './servidor-prueba';

const { listarPaginado, crear } = vi.hoisted(() => ({
  listarPaginado: vi.fn<typeof import('../../src/services/comentarios.service').listarPaginado>(),
  crear: vi.fn<(entrada: { autor: string; texto: string; calificacion: number }) => Promise<Comentario>>(),
}));

vi.mock('../../src/services/comentarios.service.ts', () => ({
  listar: listarPaginado,
  listarPaginado,
  crear,
}));

const sidPrincipal = randomUUID();
const sidSinNombre = randomUUID();
const cookiePrincipal = cookieSid(sidPrincipal);
const cookieSinNombre = cookieSid(sidSinNombre);

const filasOrdenadas: Comentario[] = [
  {
    id: 30,
    autor: 'Ana',
    texto: 'Más reciente',
    calificacion: 5,
    creado_en: new Date('2026-03-03T10:00:00.000Z'),
  },
  {
    id: 20,
    autor: 'Bruno',
    texto: 'Intermedia',
    calificacion: 4,
    creado_en: new Date('2026-03-02T10:00:00.000Z'),
  },
  {
    id: 10,
    autor: 'Cata',
    texto: PAYLOAD_XSS_RESEÑA,
    calificacion: 3,
    creado_en: new Date('2026-03-01T10:00:00.000Z'),
  },
];

let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;

beforeAll(async () => {
  sembrarSesion(sidPrincipal, {
    id: 42,
    username: 'reseña-test',
    nombre: 'Nombre Visible',
    rol: 'cliente',
  });
  sembrarSesion(sidSinNombre, {
    id: 43,
    username: 'solo-usuario',
    nombre: null,
    rol: 'cliente',
  });
  aplicacion = await montarAplicacion();
});

beforeEach(() => {
  listarPaginado.mockReset();
  crear.mockReset();
  listarPaginado.mockImplementation(async () => [...filasOrdenadas]);
  crear.mockImplementation(async entrada => ({
    id: 99,
    autor: entrada.autor,
    texto: entrada.texto,
    calificacion: entrada.calificacion,
    creado_en: new Date('2026-03-04T12:00:00.000Z'),
  }));
});

afterAll(async () => {
  limpiarSesion(sidPrincipal);
  limpiarSesion(sidSinNombre);
  await aplicacion?.cerrar();
});

describe('US1 — listado público', () => {
  test('008 CA-1 · proyecta reseñas públicas con campos y fecha ISO', async () => {
    const respuesta = await peticionGraphQL(aplicacion.http, {
      query: QUERY_LISTAR_RESENAS,
      operationName: 'ListarResenas',
    });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data?.resenas).toHaveLength(3);
    const primera = respuesta.body.data.resenas[0];
    expect(primera).toMatchObject({
      id: '30',
      autor: 'Ana',
      texto: 'Más reciente',
      puntaje: 5,
    });
    expect(primera.creadaEn).toMatch(ISO_8601_UTC);
    expect(listarPaginado).toHaveBeenCalled();
  });

  test('008 CA-2 · ordena más recientes primero con desempate por id', async () => {
    const respuesta = await peticionGraphQL(aplicacion.http, {
      query: QUERY_LISTAR_RESENAS,
      operationName: 'ListarResenas',
    });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors).toBeUndefined();
    const ids = respuesta.body.data.resenas.map((fila: { id: string }) => fila.id);
    expect(ids).toEqual(['30', '20', '10']);
  });

  test('008 CA-3 · pagina y rechaza argumentos inválidos', async () => {
    const muchas = Array.from({ length: 25 }, (_, indice) => ({
      id: indice + 1,
      autor: `autor-${indice}`,
      texto: `texto-${indice}`,
      calificacion: 5,
      creado_en: new Date(`2026-02-${String((indice % 28) + 1).padStart(2, '0')}T10:00:00.000Z`),
    }));
    listarPaginado.mockImplementation(async (_limit?: number, offset?: number) => {
      const corte = typeof offset === 'number' ? offset : 0;
      const limite = _limit ?? 20;
      return muchas.slice(corte, corte + limite);
    });

    const porDefecto = await peticionGraphQL(aplicacion.http, {
      query: QUERY_LISTAR_RESENAS,
      operationName: 'ListarResenas',
    });
    expect(porDefecto.body.data?.resenas?.length ?? 0).toBeLessThanOrEqual(20);

    const limiteMaximo = await peticionGraphQL(aplicacion.http, {
      query: QUERY_LISTAR_RESENAS,
      operationName: 'ListarResenas',
      variables: { limit: 50 },
    });
    expect(limiteMaximo.body.errors).toBeUndefined();
    expect(limiteMaximo.body.data.resenas.length).toBe(25);

    const offsetAlto = await peticionGraphQL(aplicacion.http, {
      query: QUERY_LISTAR_RESENAS,
      operationName: 'ListarResenas',
      variables: { offset: 100 },
    });
    expect(offsetAlto.body.errors).toBeUndefined();
    expect(offsetAlto.body.data.resenas).toEqual([]);

    const llamadasAntes = listarPaginado.mock.calls.length;

    for (const variables of [{ limit: 0 }, { limit: 51 }, { offset: -1 }]) {
      listarPaginado.mockClear();
      const rechazada = await peticionGraphQL(aplicacion.http, {
        query: QUERY_LISTAR_RESENAS,
        operationName: 'ListarResenas',
        variables,
      });
      expect(rechazada.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
      expect(listarPaginado).not.toHaveBeenCalled();
    }

    expect(llamadasAntes).toBeGreaterThan(0);
  });
});

describe('US2 — publicación autenticada', () => {
  test('008 CA-4 · crea reseña con autor de sesión', async () => {
    const token = await obtenerTokenCsrf(aplicacion.http, cookiePrincipal);
    const texto = '  Gran café  ';

    const respuesta = await peticionGraphQL(aplicacion.http, {
      query: MUTATION_PUBLICAR_RESENA,
      operationName: 'PublicarResena',
      variables: { texto, puntaje: 5 },
      cookie: cookiePrincipal,
      csrfToken: token,
    });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.crearResena).toMatchObject({
      autor: 'Nombre Visible',
      texto: 'Gran café',
      puntaje: 5,
    });
    expect(crear).toHaveBeenCalledWith(
      expect.objectContaining({ autor: 'Nombre Visible', texto: 'Gran café', calificacion: 5 }),
    );

    const tokenSinNombre = await obtenerTokenCsrf(aplicacion.http, cookieSinNombre);
    crear.mockClear();
    const sinNombre = await peticionGraphQL(aplicacion.http, {
      query: MUTATION_PUBLICAR_RESENA,
      operationName: 'PublicarResena',
      variables: { texto: 'x', puntaje: 1 },
      cookie: cookieSinNombre,
      csrfToken: tokenSinNombre,
    });
    expect(sinNombre.body.data.crearResena.autor).toBe('solo-usuario');

    const tokenLargo = await obtenerTokenCsrf(aplicacion.http, cookiePrincipal);
    crear.mockClear();
    const largo = await peticionGraphQL(aplicacion.http, {
      query: MUTATION_PUBLICAR_RESENA,
      operationName: 'PublicarResena',
      variables: { texto: 'a'.repeat(500), puntaje: 5 },
      cookie: cookiePrincipal,
      csrfToken: tokenLargo,
    });
    expect(largo.body.errors).toBeUndefined();
    expect(largo.body.data.crearResena.texto).toHaveLength(500);
  });

  test('008 CA-5 · rechaza sin sesión o sin CSRF', async () => {
    crear.mockClear();
    const anonima = await peticionGraphQL(aplicacion.http, {
      query: MUTATION_PUBLICAR_RESENA,
      operationName: 'PublicarResena',
      variables: { texto: 'Hola', puntaje: 4 },
    });
    expect(anonima.body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
    expect(crear).not.toHaveBeenCalled();

    crear.mockClear();
    const sinToken = await peticionGraphQL(aplicacion.http, {
      query: MUTATION_PUBLICAR_RESENA,
      operationName: 'PublicarResena',
      variables: { texto: 'Hola', puntaje: 4 },
      cookie: cookiePrincipal,
    });
    expect(sinToken.status).toBe(403);
    expect(sinToken.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
    expect(crear).not.toHaveBeenCalled();

    crear.mockClear();
    const token = await obtenerTokenCsrf(aplicacion.http, cookiePrincipal);
    const invalido = await peticionGraphQL(aplicacion.http, {
      query: MUTATION_PUBLICAR_RESENA,
      operationName: 'PublicarResena',
      variables: { texto: 'Hola', puntaje: 4 },
      cookie: cookiePrincipal,
      csrfToken: 'token-inválido',
    });
    expect(invalido.status).toBe(403);
    expect(invalido.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
    expect(crear).not.toHaveBeenCalled();

    void token;
  });

  test('008 CA-6 · rechaza texto y puntaje inválidos', async () => {
    const token = await obtenerTokenCsrf(aplicacion.http, cookiePrincipal);
    const casos: { variables: { texto: string; puntaje: number }; etiqueta: string }[] = [
      { variables: { texto: '', puntaje: 5 }, etiqueta: 'vacío' },
      { variables: { texto: '   ', puntaje: 5 }, etiqueta: 'espacios' },
      { variables: { texto: 'a'.repeat(501), puntaje: 5 }, etiqueta: 'largo' },
      { variables: { texto: 'a\0b', puntaje: 5 }, etiqueta: 'nulo' },
      { variables: { texto: 'ok', puntaje: 0 }, etiqueta: 'puntaje-cero' },
      { variables: { texto: 'ok', puntaje: 6 }, etiqueta: 'puntaje-seis' },
      { variables: { texto: 'ok', puntaje: 3.5 }, etiqueta: 'puntaje-decimal' },
    ];

    for (const caso of casos) {
      crear.mockClear();
      const respuesta = await peticionGraphQL(aplicacion.http, {
        query: MUTATION_PUBLICAR_RESENA,
        operationName: 'PublicarResena',
        variables: caso.variables,
        cookie: cookiePrincipal,
        csrfToken: token,
      });
      expect(respuesta.body.errors?.[0]?.extensions?.code, caso.etiqueta).toBe('BAD_USER_INPUT');
      expect(crear, caso.etiqueta).not.toHaveBeenCalled();
    }
  });

  test('008 CA-7 · almacena payload literal sin transformar', async () => {
    const token = await obtenerTokenCsrf(aplicacion.http, cookiePrincipal);
    const respuesta = await peticionGraphQL(aplicacion.http, {
      query: MUTATION_PUBLICAR_RESENA,
      operationName: 'PublicarResena',
      variables: { texto: PAYLOAD_XSS_RESEÑA, puntaje: 4 },
      cookie: cookiePrincipal,
      csrfToken: token,
    });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.crearResena.texto).toBe(PAYLOAD_XSS_RESEÑA);
    expect(crear).toHaveBeenCalledWith(
      expect.objectContaining({ texto: PAYLOAD_XSS_RESEÑA }),
    );
  });
});
