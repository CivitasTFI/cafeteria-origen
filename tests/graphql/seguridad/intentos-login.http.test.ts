import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import config from '../../../src/config';
import * as usuarios from '../../../src/services/usuarios.service';
import { intentosLogin } from '../../../src/graphql/seguridad/intentos-login';
import { montarAplicacion } from '../servidor-prueba';

const origen = `http://127.0.0.1:${config.port}`;
let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;
const autenticar = vi.spyOn(usuarios, 'autenticar');
beforeAll(async () => { aplicacion = await montarAplicacion(); });
beforeEach(() => { intentosLogin.limpiar(); autenticar.mockReset().mockResolvedValue(null); });
afterAll(async () => { vi.restoreAllMocks(); await aplicacion?.cerrar(); });
const enviar = (usuario = 'persona') => request(aplicacion.http).post('/graphql')
  .set('Origin', origen).set('Content-Type', 'application/json')
  .send({ query: 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id } }',
    operationName: 'Login', variables: { usuario, contrasena: 'Clave_segura_123!' } });

test('CA-6: cuenta un fallo de credenciales por IP', async () => {
  const respuesta = await enviar();
  expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  expect(autenticar).toHaveBeenCalledOnce();
});
test('CA-7: admite nueve fallos y bloquea el décimo antes de autenticar', async () => {
  for (let i = 0; i < 9; i += 1) expect((await enviar()).body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  autenticar.mockClear();
  const respuesta = await enviar();
  expect(respuesta.status).toBe(429);
  expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('TOO_MANY_REQUESTS');
  expect(autenticar).not.toHaveBeenCalled();
  expect(respuesta.headers['set-cookie']).toBeUndefined();
});
test('CA-12: no confía en X-Forwarded-For arbitrario para reiniciar el cupo', async () => {
  for (let i = 0; i < 9; i += 1) await enviar();
  const otraIp = await request(aplicacion.http).post('/graphql').set('Origin', origen)
    .set('Content-Type', 'application/json').set('X-Forwarded-For', '203.0.113.9')
    .send({ query: 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario: $usuario, contrasena: $contrasena) { id } }',
      operationName: 'Login', variables: { usuario: 'persona', contrasena: 'Clave_segura_123!' } });
  expect(otraIp.status).toBe(429);
  expect(otraIp.body.errors?.[0]?.extensions?.code).toBe('TOO_MANY_REQUESTS');
});

test('CA-7: aisla contadores por IP cuando la aplicación confía en el proxy configurado', async () => {
  const conProxy = await montarAplicacion(undefined, true);
  try {
    intentosLogin.limpiar();
    const solicitud = (ip: string) => request(conProxy.http).post('/graphql').set('Origin', origen)
      .set('Content-Type', 'application/json').set('X-Forwarded-For', ip)
      .send({ query: 'mutation Login($usuario: String!, $contrasena: String!) { login(usuario:$usuario, contrasena:$contrasena) { id } }',
        operationName: 'Login', variables: { usuario: 'persona', contrasena: 'Clave_segura_123!' } });
    for (let i = 0; i < 9; i += 1) await solicitud('203.0.113.1');
    expect((await solicitud('203.0.113.1')).status).toBe(429);
    expect((await solicitud('203.0.113.2')).body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  } finally { await conProxy.cerrar(); }
});

test('CA-14: enmascara una excepción del limitador', async () => {
  const reservar = vi.spyOn(intentosLogin, 'reservar').mockImplementation(() => { throw new Error('secreto del limitador'); });
  try {
    const respuesta = await enviar();
    expect(respuesta.status).toBe(500);
    expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('INTERNAL_SERVER_ERROR');
    expect(respuesta.text).not.toContain('secreto del limitador');
  } finally { reservar.mockRestore(); }
});

test('CA-12: origen rechazado no consume cupo', async () => {
  const rechazada = await request(aplicacion.http).post('/graphql').set('Origin', 'https://sitio-invalido.example')
    .set('Content-Type', 'application/json').send({ query: 'mutation { login(usuario:"persona", contrasena:"Clave_segura_123!") { id } }' });
  expect(rechazada.status).toBe(403);
  expect(await enviar()).toHaveProperty('body.errors[0].extensions.code', 'UNAUTHENTICATED');
});

test('CA-12: error de parseo previo no consume cupo', async () => {
  const parseo = await request(aplicacion.http).post('/graphql').set('Origin', origen)
    .set('Content-Type', 'application/json').send({ query: 'mutation {' });
  expect(parseo.status).toBe(400);
  expect((await enviar()).body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
});

test('CA-11: login combinado o duplicado se rechaza antes de autenticar', async () => {
  const agente = request.agent(aplicacion.http);
  const csrf = await agente.get('/api/csrf-token').set('Origin', origen);
  for (const query of [
    'mutation { login(usuario:"persona", contrasena:"Clave_segura_123!") { id } logout }',
    'mutation { a: login(usuario:"persona", contrasena:"Clave_segura_123!") { id } b: login(usuario:"persona", contrasena:"Clave_segura_123!") { id } }',
  ]) {
    const respuesta = await agente.post('/graphql').set('Origin', origen)
      .set('Content-Type', 'application/json').set('X-CSRF-Token', csrf.body.token).send({ query });
    expect(respuesta.status).toBe(400);
    expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  }
  expect(autenticar).not.toHaveBeenCalled();
});

test('CA-12: batching rechazado no consume cupo', async () => {
  const respuesta = await request(aplicacion.http).post('/graphql').set('Origin', origen)
    .set('Content-Type', 'application/json').send([{ query: 'mutation { login(usuario:"persona", contrasena:"Clave_segura_123!") { id } }' }]);
  expect(respuesta.status).toBe(400);
  expect((await enviar()).body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
});

test('CA-12: alias de login rechazados no reservan intentos', async () => {
  const query = 'mutation { a: login(usuario:"persona", contrasena:"Clave_segura_123!") { id } b: login(usuario:"persona", contrasena:"Clave_segura_123!") { id } }';
  const alias = await request(aplicacion.http).post('/graphql').set('Origin', origen)
    .set('Content-Type', 'application/json').send({ query });
  expect(alias.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  expect((await enviar()).body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
});
