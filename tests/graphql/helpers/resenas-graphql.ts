import type { Server } from 'node:http';

import request from 'supertest';

import config from '../../../src/config';
import { revocarCsrfSesion } from '../../../src/middleware/csrf';
import { sesiones } from '../../../src/middleware/sesion';
import type { UsuarioSesion } from '../../../src/tipos';

export const ORIGEN_RESEÑAS = `http://127.0.0.1:${config.port}`;

export const PAYLOAD_XSS_RESEÑA = '<img src=x onerror="window.__xss=1">';

export const QUERY_LISTAR_RESENAS = `
  query ListarResenas($limit: Int, $offset: Int) {
    resenas(limit: $limit, offset: $offset) {
      id
      autor
      texto
      puntaje
      creadaEn
    }
  }
`;

export const MUTATION_PUBLICAR_RESENA = `
  mutation PublicarResena($texto: String!, $puntaje: Int!) {
    crearResena(texto: $texto, puntaje: $puntaje) {
      id
      autor
      texto
      puntaje
      creadaEn
    }
  }
`;

export const ISO_8601_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

export function cookieSid(sid: string): string {
  return `sid=${sid}`;
}

export function sembrarSesion(
  sid: string,
  usuario: UsuarioSesion,
  expiraEn: number | null = Date.now() + 60_000,
): void {
  sesiones.set(sid, { usuario, creadaEn: Date.now(), expiraEn });
}

export function limpiarSesion(sid: string): void {
  revocarCsrfSesion(sid);
  sesiones.delete(sid);
}

export async function obtenerTokenCsrf(http: Server, cookie: string): Promise<string> {
  const respuesta = await request(http).get('/api/csrf-token').set('Cookie', cookie).expect(200);
  const token: unknown = respuesta.body.token;
  if (typeof token !== 'string') {
    throw new Error('La fixture requiere el token CSRF del TP4.');
  }
  return token;
}

export interface PeticionGraphQLOpciones {
  query: string;
  variables?: Record<string, unknown>;
  operationName?: string;
  cookie?: string;
  csrfToken?: string;
  origin?: string;
  cabecerasExtra?: Record<string, string>;
}

export async function peticionGraphQL(http: Server, opciones: PeticionGraphQLOpciones) {
  const origen = opciones.origin ?? ORIGEN_RESEÑAS;
  let llamada = request(http).post('/graphql').set('Origin', origen);
  if (opciones.cookie) llamada = llamada.set('Cookie', opciones.cookie);
  if (opciones.csrfToken) llamada = llamada.set('X-CSRF-Token', opciones.csrfToken);
  for (const [nombre, valor] of Object.entries(opciones.cabecerasExtra ?? {})) {
    llamada = llamada.set(nombre, valor);
  }
  return llamada.send({
    query: opciones.query,
    variables: opciones.variables,
    operationName: opciones.operationName,
  });
}