import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import config from '../../src/config';
import * as usuarios from '../../src/services/usuarios.service';
import type { UsuarioSesion } from '../../src/tipos';
import { montarAplicacion } from './servidor-prueba';

const origen = `http://127.0.0.1:${config.port}`;
const usuarioSesion: UsuarioSesion = {
  id: 97001,
  username: 'graphql_admin',
  nombre: 'Administradora de prueba',
  rol: 'admin',
};

let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;
let autenticar: ReturnType<typeof vi.spyOn<typeof usuarios, 'autenticar'>>;

beforeAll(async () => {
  aplicacion = await montarAplicacion();
});

beforeEach(() => {
  autenticar = vi.spyOn(usuarios, 'autenticar').mockImplementation(async (_username, password, emitirSesion) => {
    if (password !== 'Clave_segura_123!') return null;
    emitirSesion(usuarioSesion);
    return usuarioSesion;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await aplicacion?.cerrar();
});

function graphql() {
  return request(aplicacion.http).post('/graphql')
    .set('Origin', origen)
    .set('Content-Type', 'application/json');
}

async function iniciarSesion() {
  return graphql().send({
    query: 'mutation IniciarSesion($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id usuario nombre rol } }',
    operationName: 'IniciarSesion',
    variables: { usuario: usuarioSesion.username, contrasena: 'Clave_segura_123!' },
  });
}

describe('009 · sesión GraphQL', () => {
  test('CA-1, CA-7 y CA-8 · login crea cookie y yo identifica la sesión en la siguiente petición', async () => {
    const login = await iniciarSesion();

    expect(login.status).toBe(200);
    expect(login.body).toEqual({
      data: {
        login: {
          id: String(usuarioSesion.id),
          usuario: usuarioSesion.username,
          nombre: usuarioSesion.nombre,
          rol: 'ADMIN',
        },
      },
    });
    const cookies: unknown = login.headers['set-cookie'];
    expect(Array.isArray(cookies)).toBe(true);
    const sidCookie = (cookies as string[]).find(cookie => cookie.startsWith('sid='));
    expect(sidCookie).toMatch(/HttpOnly/i);
    expect(sidCookie).toMatch(/SameSite=Lax/i);
    expect(autenticar).toHaveBeenCalledTimes(1);

    const sid = sidCookie?.split(';', 1)[0];
    const yo = await graphql().set('Cookie', sid ?? '').send({ query: 'query Yo { yo { id usuario nombre rol } }' });
    expect(yo.status).toBe(200);
    expect(yo.body).toEqual({ data: { yo: {
      id: String(usuarioSesion.id),
      usuario: usuarioSesion.username,
      nombre: usuarioSesion.nombre,
      rol: 'ADMIN',
    } } });

    const anonimo = await graphql().send({ query: 'query Yo { yo { id } }' });
    expect(anonimo.status).toBe(200);
    expect(anonimo.body).toEqual({ data: { yo: null } });
  });

  test('CA-2 · usuario inexistente y contraseña incorrecta reciben el mismo error genérico', async () => {
    autenticar.mockResolvedValue(null);
    const consulta = 'mutation IniciarSesion($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id } }';
    const enviar = (usuario: string) => graphql().send({
      query: consulta,
      operationName: 'IniciarSesion',
      variables: { usuario, contrasena: 'incorrecta' },
    });

    const [desconocido, claveIncorrecta] = await Promise.all([enviar('no_existe'), enviar('cuenta_existente')]);
    expect(desconocido.status).toBe(200);
    expect(claveIncorrecta.status).toBe(200);
    expect(desconocido.body.errors[0]).toMatchObject({
      message: 'Usuario o contraseña incorrectos.',
      extensions: { code: 'UNAUTHENTICATED' },
    });
    expect(claveIncorrecta.body.errors[0]).toEqual(desconocido.body.errors[0]);
    expect(desconocido.headers['set-cookie'] ?? []).toEqual([]);
    expect(claveIncorrecta.headers['set-cookie'] ?? []).toEqual([]);
  });

  test('CA-3 · credenciales vacías se rechazan antes de autenticar', async () => {
    const respuesta = await graphql().send({
      query: 'mutation IniciarSesion { login(usuario: " ", contrasena: "") { id } }',
      operationName: 'IniciarSesion',
    });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(autenticar).not.toHaveBeenCalled();
    expect(respuesta.headers['set-cookie'] ?? []).toEqual([]);
  });

  test('CA-4 · origen no permitido impide autenticar', async () => {
    const respuesta = await request(aplicacion.http).post('/graphql')
      .set('Origin', 'https://origen-invalido.example')
      .set('Content-Type', 'application/json')
      .send({
        query: 'mutation IniciarSesion { login(usuario: "graphql_admin", contrasena: "Clave_segura_123!") { id } }',
        operationName: 'IniciarSesion',
      });

    expect(respuesta.status).toBe(403);
    expect(respuesta.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(autenticar).not.toHaveBeenCalled();
  });

  test('CA-10 a CA-13 · logout exige CSRF, revoca la cookie y es idempotente', async () => {
    const login = await iniciarSesion();
    expect(login.status).toBe(200);
    const cookiesLogin: unknown = login.headers['set-cookie'];
    expect(Array.isArray(cookiesLogin)).toBe(true);
    const sidCookie = (cookiesLogin as string[]).find(cookie => cookie.startsWith('sid='));
    const sid = sidCookie?.split(';', 1)[0] ?? '';
    const tokenRespuesta = await request(aplicacion.http).get('/api/csrf-token')
      .set('Cookie', sid).expect(200);
    const token: unknown = tokenRespuesta.body.token;
    expect(typeof token).toBe('string');

    const logout = await graphql().set('Cookie', sid).set('X-CSRF-Token', token as string)
      .send({ query: 'mutation CerrarSesion { logout }', operationName: 'CerrarSesion' });
    expect(logout.status).toBe(200);
    expect(logout.body).toEqual({ data: { logout: true } });
    expect(logout.headers['set-cookie']).toEqual(expect.arrayContaining([
      expect.stringMatching(/^sid=;/),
    ]));

    const yo = await graphql().set('Cookie', sid).send({ query: 'query Yo { yo { id } }' });
    expect(yo.status).toBe(200);
    expect(yo.body).toEqual({ data: { yo: null } });

    const csrfAnonimo = await request(aplicacion.http).get('/api/csrf-token').expect(200);
    const cookiesAnonimas: unknown = csrfAnonimo.headers['set-cookie'];
    const cookieContexto = (cookiesAnonimas as string[]).find(cookie => cookie.startsWith('csrf_ctx='))?.split(';', 1)[0];
    const logoutSinSesion = await graphql().set('Cookie', cookieContexto ?? '')
      .set('X-CSRF-Token', csrfAnonimo.body.token as string)
      .send({ query: 'mutation CerrarSesion { logout }', operationName: 'CerrarSesion' });
    expect(logoutSinSesion.status).toBe(200);
    expect(logoutSinSesion.body).toEqual({ data: { logout: true } });

    const logoutSinCsrf = await graphql().send({ query: 'mutation CerrarSesion { logout }' });
    expect(logoutSinCsrf.status).toBe(403);
    expect(logoutSinCsrf.body.errors[0].extensions.code).toBe('FORBIDDEN');
  });
});
