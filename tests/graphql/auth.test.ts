import { readFileSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';

import config from '../../src/config';
import * as usuarios from '../../src/services/usuarios.service';
import { revocarCsrfSesion } from '../../src/middleware/csrf';
import { revocarSesionesUsuario, sesiones } from '../../src/middleware/sesion';
import type { UsuarioSesion } from '../../src/tipos';
import { montarAplicacion } from './servidor-prueba';
import { intentosLogin } from '../../src/graphql/seguridad/intentos-login';

const origen = `http://127.0.0.1:${config.port}`;
const usuarioSesion: UsuarioSesion = {
  id: 97001,
  username: 'graphql_admin',
  nombre: 'Administradora de prueba',
  rol: 'admin',
};

let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;
let autenticar: MockInstance<typeof usuarios.autenticar>;

beforeEach(async () => {
  intentosLogin.limpiar();
  aplicacion = await montarAplicacion();
  autenticar = vi.spyOn(usuarios, 'autenticar').mockImplementation(async (_username, password, emitirSesion) => {
    if (password !== 'Clave_segura_123!') return null;
    emitirSesion(usuarioSesion);
    return usuarioSesion;
  });
});

afterEach(() => {
  intentosLogin.limpiar();
  vi.restoreAllMocks();
  for (const [sid, sesion] of sesiones) {
    if (sesion.usuario.id === usuarioSesion.id) {
      revocarCsrfSesion(sid);
      sesiones.delete(sid);
    }
  }
  return aplicacion?.cerrar();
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

  test('CA-9: login correcto libera reserva y no consume cupo', async () => {
    for (let i = 0; i < 10; i += 1) {
      const respuesta = await iniciarSesion();
      expect(respuesta.status).toBe(200);
      expect(respuesta.body.errors).toBeUndefined();
    }
    expect(autenticar).toHaveBeenCalledTimes(10);
  });

  test('CA-13: payload SQL malicioso se trata como dato y no crea sesión', async () => {
    autenticar.mockResolvedValue(null);
    const payload = "' OR 1=1; --";
    const respuesta = await graphql().send({
      query: 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id } }',
      operationName: 'Login',
      variables: { usuario: payload, contrasena: 'Clave_segura_123!' },
    });
    expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
    expect(autenticar).toHaveBeenCalledOnce();
    expect(autenticar.mock.calls[0]?.[0]).toBe(payload);
    expect(respuesta.headers['set-cookie'] ?? []).toEqual([]);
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

  test('CA-5 · login no se combina con otros campos raíz ni se duplica por alias', async () => {
    const agente = request.agent(aplicacion.http);
    const csrf = await agente.get('/api/csrf-token').set('Origin', origen);
    const conOtroCampo = await agente.post('/graphql').set('Origin', origen)
      .set('Content-Type', 'application/json').set('X-CSRF-Token', csrf.body.token).send({
      query: 'mutation LoginYLogout { login(usuario: "graphql_admin", contrasena: "Clave_segura_123!") { id } logout }',
      operationName: 'LoginYLogout',
    });
    expect(conOtroCampo.status).toBe(400);
    expect(conOtroCampo.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(autenticar).not.toHaveBeenCalled();

    const duplicado = await graphql().send({
      query: 'mutation LoginDuplicado { primero: login(usuario: "graphql_admin", contrasena: "Clave_segura_123!") { id } segundo: login(usuario: "graphql_admin", contrasena: "Clave_segura_123!") { id } }',
      operationName: 'LoginDuplicado',
    });
    expect(duplicado.status).toBe(400);
    expect(duplicado.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
    expect(autenticar).not.toHaveBeenCalled();
  });

  test('CA-6 · cada intento admitido se cuenta y el siguiente excede el límite', async () => {
    autenticar.mockResolvedValue(null);
    const consulta = 'mutation IniciarSesion($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id } }';
    for (let intento = 0; intento < 9; intento += 1) {
      const respuesta = await graphql().send({
        query: consulta,
        operationName: 'IniciarSesion',
        variables: { usuario: `usuario-${intento}`, contrasena: 'incorrecta' },
      });
      expect(respuesta.status, `intento admitido ${intento + 1}`).toBe(200);
      expect(respuesta.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');
    }
    expect(autenticar).toHaveBeenCalledTimes(9);

    const excedido = await graphql().send({
      query: consulta,
      operationName: 'IniciarSesion',
      variables: { usuario: 'usuario-10', contrasena: 'incorrecta' },
    });
    expect(excedido.status).toBe(429);
    expect(excedido.body.errors[0].extensions.code).toBe('TOO_MANY_REQUESTS');
    expect(autenticar).toHaveBeenCalledTimes(9);
  });

  test('CA-9 · la revocación por cambios de usuario invalida la identidad de la siguiente petición', async () => {
    const login = await iniciarSesion();
    expect(login.status).toBe(200);
    const cookies: unknown = login.headers['set-cookie'];
    const sid = ((cookies as string[]).find(cookie => cookie.startsWith('sid=')) ?? '').split(';', 1)[0];
    expect(sid).not.toBe('');

    expect(revocarSesionesUsuario(usuarioSesion.id)).toHaveLength(1);
    const yo = await graphql().set('Cookie', sid).send({ query: 'query Yo { yo { id } }' });
    expect(yo.status).toBe(200);
    expect(yo.body).toEqual({ data: { yo: null } });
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

  test('CA-14 · panel y guía documentan las variables sin mostrar contraseñas de ejemplo', () => {
    const admin = readFileSync(path.join(process.cwd(), 'src/public/admin.html'), 'utf8');
    const readme = readFileSync(path.join(process.cwd(), 'README.md'), 'utf8');
    const ayuda = `${admin}\n${readme}`;

    expect(ayuda).toContain('ADMIN_PASSWORD');
    expect(ayuda).toContain('DEMO_PASSWORD');
    expect(ayuda).toContain('DEMO_MODE=true');
    expect(ayuda).toMatch(/conserva(?:n|r)? (?:las )?contraseñas de (?:las )?cuentas (?:ya )?existentes/i);
    expect(admin).not.toContain('Usuarios de prueba:');
    expect(admin).not.toContain('admin/admin');
  });
});
