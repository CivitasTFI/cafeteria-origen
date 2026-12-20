import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, readdir, rmdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ApolloServer } from '@apollo/server';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';

import { cuerpoDeImagen, pngDePrueba } from '../imagen-prueba';
import { montarAplicacion } from '../servidor-prueba';

const limiteGraphQL = 100 * 1024;
const limiteImagen = 512 * 1024;
const mensajeTamano = 'El cuerpo de la solicitud supera 100 KiB';
const mensajeBatching = 'Enviá una sola operación GraphQL por petición';
const operacion = {
  query: 'mutation Guardar($texto: String!) { guardar(texto: $texto) }',
  operationName: 'Guardar',
  variables: { texto: 'café' },
};
const guardar = vi.fn((_padre: unknown, { texto }: { texto: string }) => texto);
const cambiarRol = vi.fn(() => true);
const sid = randomUUID();
const cookie = `sid=${sid}`;

let directorio: string;
let origen: string;
let token: string;
let cerrarSesion: (() => void) | undefined;
let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;
let contextoGraphQL: typeof import('../../../src/graphql/contexto.js');

beforeAll(async () => {
  directorio = await mkdtemp(path.join(tmpdir(), 'origen-032-imagenes-'));
  vi.stubEnv('UPLOADS_DIR', directorio);
  const { default: config } = await vi.importActual<typeof import('../../../src/config')>('../../../src/config');
  if (typeof config.uploadsDir !== 'string' || typeof config.port !== 'number') {
    throw new Error('Falta la configuración GraphQL de test.');
  }
  if (config.uploadsDir !== directorio) throw new Error('La prueba requiere un directorio de subidas descartable.');
  const { sesiones } = await import('../../../src/middleware/sesion.js');
  const { revocarCsrfSesion } = await import('../../../src/middleware/csrf.js');
  contextoGraphQL = await import('../../../src/graphql/contexto.js');

  origen = `http://127.0.0.1:${config.port}`;
  sesiones.set(sid, {
    usuario: { id: 1, username: 'admin-prueba', rol: 'admin', nombre: 'Admin de prueba' },
    creadaEn: Date.now(),
    expiraEn: Date.now() + 60_000,
  });
  cerrarSesion = () => {
    revocarCsrfSesion(sid);
    sesiones.delete(sid);
  };

  aplicacion = await montarAplicacion({
    typeDefs: 'type Query { csrfToken: String! } type Mutation { guardar(texto: String!): String!, cambiarRol(usuarioId: ID!, rol: String!): Boolean! }',
    modulos: [{ Mutation: { guardar, cambiarRol } }],
  });
  const respuesta = await request(aplicacion.http).get('/api/csrf-token').set('Cookie', cookie).expect(200);
  const recibido: unknown = respuesta.body.token;
  if (typeof recibido !== 'string') throw new Error('Falta el token CSRF de la sesión de prueba.');
  token = recibido;
});

beforeEach(() => {
  guardar.mockClear();
  cambiarRol.mockClear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  try {
    await aplicacion?.cerrar();
  } finally {
    cerrarSesion?.();
    vi.unstubAllEnvs();
    if (directorio) {
      for (const archivo of await readdir(directorio)) await unlink(path.join(directorio, archivo));
      await rmdir(directorio);
    }
  }
});

function post(ruta: string) {
  return request(aplicacion.http).post(ruta).set('Content-Type', 'application/json; charset=utf-8')
    .set('Origin', origen).set('Cookie', cookie).set('X-CSRF-Token', token);
}

function cuerpoDeTamano(bytes: number, datos: object): string {
  const json = JSON.stringify(datos);
  const cuerpo = json + ' '.repeat(bytes - Buffer.byteLength(json, 'utf8'));
  expect(Buffer.byteLength(cuerpo, 'utf8')).toBe(bytes);
  expect(cuerpo.length).toBe(bytes - 1);
  return cuerpo;
}

function contarInvocaciones() {
  const apollo = vi.spyOn(ApolloServer.prototype, 'executeHTTPGraphQLRequest');
  const contexto = vi.spyOn(contextoGraphQL, 'crearContexto');
  return () => ({ apollo: apollo.mock.calls.length, contexto: contexto.mock.calls.length, resolver: guardar.mock.calls.length });
}

function esperarRechazo(respuesta: request.Response, estado: number, message: string) {
  expect.soft(respuesta.status).toBe(estado);
  expect.soft(respuesta.body).toEqual({ errors: [{ message, extensions: { code: 'BAD_USER_INPUT' } }] });
}

test('032 CA-1 · admite exactamente 100 KiB', async () => {
  const contar = contarInvocaciones();
  const respuesta = await post('/graphql').send(cuerpoDeTamano(limiteGraphQL, operacion));

  expect(respuesta.status).toBe(200);
  expect(respuesta.body).toEqual({ data: { guardar: 'café' } });
  expect(contar()).toEqual({ apollo: 1, contexto: 1, resolver: 1 });
});

test.each([
  { caso: 'rechaza un byte adicional antes de Apollo', bytes: limiteGraphQL + 1, datos: operacion, estado: 413, mensaje: mensajeTamano },
  { caso: 'rechaza por batching un arreglo de exactamente 100 KiB', bytes: limiteGraphQL, datos: [operacion], estado: 400, mensaje: mensajeBatching },
  { caso: 'rechaza por tamaño un arreglo con un byte adicional', bytes: limiteGraphQL + 1, datos: [operacion], estado: 413, mensaje: mensajeTamano },
])('032 CA-2 · $caso', async ({ bytes, datos, estado, mensaje }) => {
  const contar = contarInvocaciones();
  const respuesta = await post('/graphql').send(cuerpoDeTamano(bytes, datos));

  esperarRechazo(respuesta, estado, mensaje);
  expect(contar()).toEqual({ apollo: 0, contexto: 0, resolver: 0 });
});

test('CA-15: límite del cuerpo rechaza una mutación administrativa grande antes de ejecutar', async () => {
  const contar = contarInvocaciones();
  const adminGrande = {
    query: 'mutation CambiarRolAdmin($rol: String!) { cambiarRol(usuarioId: "7", rol: $rol) }',
    operationName: 'CambiarRolAdmin',
    variables: { rol: `${'x'.repeat(79_999)}é` },
  };
  const respuesta = await post('/graphql').send(cuerpoDeTamano(limiteGraphQL + 1, adminGrande));
  esperarRechazo(respuesta, 413, mensajeTamano);
  expect(contar()).toEqual({ apollo: 0, contexto: 0, resolver: 0 });
  expect(cambiarRol).not.toHaveBeenCalled();
});

test('032 CA-2 · detecta el exceso al leer un cuerpo sin Content-Length', async () => {
  const contar = contarInvocaciones();
  const cuerpo = cuerpoDeTamano(limiteGraphQL + 1, operacion);
  let cabeceras: { longitud?: string; transferencia?: string } | undefined;
  aplicacion.http.once('request', ({ headers }) => {
    cabeceras = { longitud: headers['content-length'], transferencia: headers['transfer-encoding'] };
  });
  const solicitud = post('/graphql');
  solicitud.write(cuerpo.slice(0, 50_000));
  solicitud.write(cuerpo.slice(50_000));
  const respuesta = await solicitud;

  expect(cabeceras).toEqual({ longitud: undefined, transferencia: 'chunked' });
  esperarRechazo(respuesta, 413, mensajeTamano);
  expect(contar()).toEqual({ apollo: 0, contexto: 0, resolver: 0 });
});

test.each(['/api/admin/imagenes', '/api/admin/subir-archivo'])(
  '032 CA-3 · conserva el límite REST de imágenes en %s',
  async ruta => {
    const imagen = pngDePrueba(limiteImagen);
    const cuerpo = cuerpoDeImagen(imagen);
    expect(imagen.length).toBe(limiteImagen);
    expect(Buffer.byteLength(JSON.stringify(cuerpo), 'utf8')).toBeGreaterThan(limiteGraphQL);

    const aceptada = await post(ruta).send(cuerpo);
    expect(aceptada.status).toBe(200);
    const { url, bytes }: { url: string; bytes: number } = aceptada.body;
    expect(url).toMatch(/^\/uploads\/[0-9a-f-]+\.png$/);
    expect(bytes).toBe(limiteImagen);
    const guardada = await readFile(path.join(directorio, path.basename(url)));
    expect(guardada.equals(imagen)).toBe(true);

    const antes = await readdir(directorio);
    const excedida = pngDePrueba(limiteImagen + 1);
    expect(excedida.length).toBe(limiteImagen + 1);
    const rechazada = await post(ruta).send(cuerpoDeImagen(excedida));
    expect(rechazada.status).toBe(413);
    expect(rechazada.body).toEqual({ error: 'La imagen supera el máximo de 512 KiB.' });
    expect(await readdir(directorio)).toEqual(antes);
  },
);
