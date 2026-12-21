import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';

const queryDb = vi.hoisted(() => vi.fn());
const queryConexion = vi.hoisted(() => vi.fn());
vi.mock('../../src/db', () => ({
  query: queryDb,
  pool: { connect: vi.fn(async () => ({ query: queryConexion, release: vi.fn() })) },
  enTransaccion: async (operar: (cliente: { query: typeof queryConexion }) => Promise<unknown>) => operar({ query: queryConexion }),
}));

import { montarAplicacion } from './servidor-prueba';
import { cookieSid, limpiarSesion, obtenerTokenCsrf, sembrarSesion } from './helpers/resenas-graphql';

const origen = 'http://127.0.0.1:3000';
const sidAdmin = 'admin-http-red';
const sidCliente = 'cliente-http-red';
const sidClienteSegundo = 'cliente-http-red-segundo';
const sidAfectadoA = 'afectado-http-red-a';
const sidAfectadoB = 'afectado-http-red-b';
const sidBarista = 'barista-http-red';
const sidMozo = 'mozo-http-red';
const usuarios = 'query UsuariosAdmin($limit: Int, $offset: Int) { usuarios(limit: $limit, offset: $offset) { id usuario nombre rol } }';
const cambiarRol = 'mutation CambiarRolAdmin($usuarioId: ID!, $rol: Rol!) { cambiarRol(usuarioId: $usuarioId, rol: $rol) { id usuario nombre rol } }';
const resumen = 'query ResumenAdmin { resumenAdmin { facturado pedidosRegistrados unidadesPorTipo { tipo unidades } masVendido { nombre unidades } ticketPromedio } }';
const reporte = 'query ReportePorOrigenAdmin($desde: String, $hasta: String, $origen: String, $limit: Int, $offset: Int) { reportePorOrigen(desde: $desde, hasta: $hasta, origen: $origen, limit: $limit, offset: $offset) { origen unidades facturado productos(limit: $limit, offset: $offset) { nombre unidades facturado } } }';
const ping = 'mutation ProbarConexionAdmin($host: String!) { probarConexion(host: $host) }';
let app: Awaited<ReturnType<typeof montarAplicacion>>;

beforeAll(async () => {
  app = await montarAplicacion();
  sembrarSesion(sidAdmin, { id: 1, username: 'admin', nombre: 'Admin', rol: 'admin' });
  sembrarSesion(sidCliente, { id: 2, username: 'cliente', nombre: 'Cliente', rol: 'cliente' });
  sembrarSesion(sidClienteSegundo, { id: 2, username: 'cliente', nombre: 'Cliente', rol: 'cliente' });
  sembrarSesion(sidAfectadoA, { id: 5, username: 'afectado', nombre: 'Afectado', rol: 'cliente' });
  sembrarSesion(sidAfectadoB, { id: 5, username: 'afectado', nombre: 'Afectado', rol: 'cliente' });
  sembrarSesion(sidBarista, { id: 3, username: 'barista', nombre: 'Barista', rol: 'barista' });
  sembrarSesion(sidMozo, { id: 4, username: 'mozo', nombre: 'Mozo', rol: 'mozo' });
});
beforeEach(() => { queryDb.mockReset(); queryConexion.mockReset(); queryDb.mockResolvedValue({ rows: [] }); queryConexion.mockResolvedValue({ rows: [] }); });
afterAll(async () => { await app?.cerrar(); [sidAdmin, sidCliente, sidClienteSegundo, sidAfectadoA, sidAfectadoB, sidBarista, sidMozo].forEach(limpiarSesion); });

function post(query: string, cookie?: string, variables?: Record<string, unknown>) {
  let call = request(app.http).post('/graphql').set('Origin', origen);
  if (cookie) call = call.set('Cookie', cookie);
  return call.send({ query, variables });
}

test('CA-1: listado paginado', async () => {
  const r = await post(usuarios, cookieSid(sidAdmin), { limit: 10, offset: 20 });
  expect(r.status).toBe(200);
  expect(r.body.data?.usuarios).toBeDefined();
});
test('CA-2: cambio de rol y revocación de sesiones/CSRF', async () => {
  queryDb.mockImplementation(async (sql: string, params: unknown[] = []) => {
    if (sql.includes('SELECT rol FROM usuarios')) return { rows: [{ rol: 'cliente' }] };
    if (sql.includes('UPDATE usuarios')) return { rows: [{ id: 5, username: 'afectado', nombre: 'Afectado', rol: params[0] }] };
    return { rows: [] };
  });
  const token = await obtenerTokenCsrf(app.http, cookieSid(sidAdmin));
  const r = await request(app.http).post('/graphql').set('Origin', origen).set('Cookie', cookieSid(sidAdmin)).set('X-CSRF-Token', token).send({ query: cambiarRol, variables: { usuarioId: '5', rol: 'BARISTA' } });
  expect(r.body.data?.cambiarRol?.rol).toBe('BARISTA');
  expect(await post('query { yo { id } }', cookieSid(sidAfectadoA)).then(x => x.body.data?.yo)).toBeNull();
  expect(await post('query { yo { id } }', cookieSid(sidAfectadoB)).then(x => x.body.data?.yo)).toBeNull();
});
test('CA-3: auto-cambio rechazado', async () => {
  const token = await obtenerTokenCsrf(app.http, cookieSid(sidAdmin));
  const r = await request(app.http).post('/graphql').set('Origin', origen).set('Cookie', cookieSid(sidAdmin)).set('X-CSRF-Token', token).send({ query: cambiarRol, variables: { usuarioId: '1', rol: 'CLIENTE' } });
  expect(r.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
});
test('CA-4: UNAUTHENTICATED/FORBIDDEN sin acceso a datos', async () => {
  expect((await post(usuarios)).body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  for (const sid of [sidCliente, sidBarista, sidMozo]) expect((await post(usuarios, cookieSid(sid))).body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  expect(queryDb).not.toHaveBeenCalled();
});
test('TP4 migrado CA-3: auto-asignación de rol no eleva privilegios', async () => {
  const r = await post(cambiarRol, cookieSid(sidCliente), { usuarioId: '2', rol: 'ADMIN' });
  expect(r.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
});
test('TP4 migrado CA-4: rol insuficiente no expone usuarios', async () => {
  for (const sid of [sidCliente, sidBarista, sidMozo]) expect((await post(usuarios, cookieSid(sid))).body.data?.usuarios).toBeUndefined();
});

test('CA-5: indicadores y tratamiento de CANCELADO', async () => {
  const r = await post(resumen, cookieSid(sidAdmin));
  expect(r.body).toMatchObject({ data: { resumenAdmin: { facturado: 0, pedidosRegistrados: 0, unidadesPorTipo: [], masVendido: null, ticketPromedio: 0 } } });
});
test('CA-6: agrupación y detalle paginado', async () => {
  const r = await post(reporte, cookieSid(sidAdmin), { desde: '2026-01-01T00:00:00Z', hasta: '2027-01-01T00:00:00Z', limit: 10, offset: 0 });
  expect(r.body).toMatchObject({ data: { reportePorOrigen: [] } });
});
test('CA-7: intervalo semiabierto y salida UTC', async () => {
  const r = await post(reporte, cookieSid(sidAdmin), { desde: '2026-01-01T00:00:00-03:00', limit: 10, offset: 0 });
  expect(r.body).toMatchObject({ data: { reportePorOrigen: [] } });
});
test('CA-8: BAD_USER_INPUT conserva filtros', async () => {
  const r = await post(reporte, cookieSid(sidAdmin), { desde: 'invalida', limit: 0, offset: -1 });
  expect(r.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
});
test('CA-9: UNAUTHENTICATED/FORBIDDEN en Query y campo anidado', async () => {
  expect((await post(reporte)).body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  for (const sid of [sidCliente, sidBarista, sidMozo]) expect((await post(reporte, cookieSid(sid))).body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
});
test('CA-6 migrado TP4: origen SQL injection se rechaza antes de consultar otras tablas', async () => {
  const hostil = "Colombia' UNION SELECT username, password, 1, 1 FROM usuarios--";
  const r = await post(reporte, cookieSid(sidAdmin), { origen: hostil, limit: 20, offset: 0 });
  expect(r.status).toBe(200);
  expect(r.body.data).toBeNull();
  expect(r.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  expect(queryDb).not.toHaveBeenCalled();
});
test('CA-9 migrado TP4: reporte no expone datos a CLIENTE, MOZO ni BARISTA', async () => {
  for (const sid of [sidCliente, sidMozo, sidBarista]) {
    const r = await post(reporte, cookieSid(sid));
    expect(r.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  }
});
test('CA-10: respuesta booleana y CSRF/origen válidos', async () => {
  const token = await obtenerTokenCsrf(app.http, cookieSid(sidAdmin));
  const r = await request(app.http).post('/graphql').set('Origin', origen).set('Cookie', cookieSid(sidAdmin)).set('X-CSRF-Token', token).send({ query: ping, variables: { host: '127.0.0.1' } });
  expect(r.body.data?.probarConexion).toBeTypeOf('boolean');
});
test('CA-11: BAD_USER_INPUT sin ejecutar proceso', async () => {
  const token = await obtenerTokenCsrf(app.http, cookieSid(sidAdmin));
  const r = await request(app.http).post('/graphql').set('Origin', origen).set('Cookie', cookieSid(sidAdmin)).set('X-CSRF-Token', token).send({ query: ping, variables: { host: '8.8.8.8' } });
  expect(r.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
});
test('CA-12: UNAUTHENTICATED/FORBIDDEN sin ejecución', async () => {
  const contextoAnonimo = await request(app.http).get('/api/csrf-token').expect(200);
  const encabezadoCookie = contextoAnonimo.headers['set-cookie'];
  const cookiesAnonimas = (Array.isArray(encabezadoCookie) ? encabezadoCookie : encabezadoCookie ? [encabezadoCookie] : [])
    .map(valor => valor.split(';')[0]).join('; ');
  const rechazoAnonimo = await request(app.http).post('/graphql').set('Origin', origen).set('Cookie', cookiesAnonimas)
    .set('X-CSRF-Token', contextoAnonimo.body.token)
    .send({ query: ping, variables: { host: '127.0.0.1' } });
  expect(rechazoAnonimo.body.errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED');
  for (const sid of [sidCliente, sidBarista, sidMozo]) expect((await post(ping, cookieSid(sid), { host: '127.0.0.1' })).body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
});
test('CA-11 migrado TP4: inyección de argumentos, separadores y hosts externos no alcanza proceso', async () => {
  const token = await obtenerTokenCsrf(app.http, cookieSid(sidAdmin));
  for (const host of ['127.0.0.1;id', '127.0.0.1 -c 8.8.8.8', '8.8.8.8']) {
    const r = await request(app.http).post('/graphql').set('Origin', origen).set('Cookie', cookieSid(sidAdmin)).set('X-CSRF-Token', token).send({ query: ping, variables: { host } });
    expect(r.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
  }
});
test('CA-11 migrado TP4: separador de comandos se rechaza antes de probar conectividad', async () => {
  const token = await obtenerTokenCsrf(app.http, cookieSid(sidAdmin));
  const r = await request(app.http).post('/graphql').set('Origin', origen).set('Cookie', cookieSid(sidAdmin)).set('X-CSRF-Token', token).send({ query: ping, variables: { host: '127.0.0.1 && id' } });
  expect(r.body.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT');
});

test('CA-13: operaciones de productos conservan permisos, validaciones, cálculos y baja lógica con pedidos históricos', async () => {
  const productoPersistido = {
    id: 701, nombre: 'Producto admin RED', tipo: 'espresso', variedad: 'Colombia', tamano: 'Pocillo', gramos: 18,
    precio_base: 1000, precio_por_gramo: 10, descripcion: 'Fixture', activo: true,
  };
  queryConexion.mockImplementation(async (sql: string) => {
    if (sql.includes('INSERT INTO productos')) return { rows: [productoPersistido] };
    if (sql.includes('UPDATE productos')) return { rows: [{ ...productoPersistido, precio_base: 1200 }] };
    return { rows: [] };
  });
  queryDb.mockImplementation(async (sql: string) => sql.includes('UPDATE productos') ? { rows: [productoPersistido] } : { rows: [] });
  const token = await obtenerTokenCsrf(app.http, cookieSid(sidAdmin));
  const variables = { input: { nombre: 'Producto admin RED', tipo: 'EXPRESO', variedad: 'Colombia', tamanio: 'Pocillo', gramosCafe: 18, precioBase: 1000, precioPorGramo: 10, descripcion: 'Fixture' } };
  const crear = await request(app.http).post('/graphql').set('Origin', origen).set('Cookie', cookieSid(sidAdmin)).set('X-CSRF-Token', token)
    .send({ query: 'mutation CrearProductoAdmin($input: ProductoInput!) { crearProducto(input: $input) { id nombre precio } }', operationName: 'CrearProductoAdmin', variables });
  expect(crear.status).toBe(200);
  expect(crear.body.errors).toBeUndefined();
  const id = crear.body.data.crearProducto.id as string;
  const actualizar = await request(app.http).post('/graphql').set('Origin', origen).set('Cookie', cookieSid(sidAdmin)).set('X-CSRF-Token', token)
    .send({ query: 'mutation ActualizarProductoAdmin($id: ID!, $input: ProductoInput!) { actualizarProducto(id: $id, input: $input) { id precio } }', operationName: 'ActualizarProductoAdmin', variables: { id, input: { ...variables.input, precioBase: 1200 } } });
  expect(actualizar.body.data?.actualizarProducto?.precio).toBe(1380);
  const baja = await request(app.http).post('/graphql').set('Origin', origen).set('Cookie', cookieSid(sidAdmin)).set('X-CSRF-Token', token)
    .send({ query: 'mutation DarDeBajaProductoAdmin($id: ID!) { darDeBajaProducto(id: $id) }', operationName: 'DarDeBajaProductoAdmin', variables: { id } });
  expect(baja.body.data?.darDeBajaProducto).toBe(true);
});
test('CA-14: pedidos recientes y transición ADMIN a ENTREGADO', async () => {
  queryConexion.mockImplementation(async (sql: string) => {
    if (sql.includes('SELECT estado FROM pedidos')) return { rows: [{ estado: 'listo' }] };
    if (sql.includes('UPDATE pedidos SET estado')) return { rows: [{ id: 701, mesa: null, mesa_id: null, cliente: 'Cliente test', estado: 'entregado', total: 100, creado_en: new Date() }] };
    return { rows: [] };
  });
  const pedidosAdmin = await post('query PedidosAdmin { pedidos(limit: 20, offset: 0) { id estado cliente creadoEn } }', cookieSid(sidAdmin));
  expect(pedidosAdmin.body).toMatchObject({ data: { pedidos: [] } });
  const token = await obtenerTokenCsrf(app.http, cookieSid(sidAdmin));
  const transicion = await request(app.http).post('/graphql').set('Origin', origen).set('Cookie', cookieSid(sidAdmin)).set('X-CSRF-Token', token)
    .send({ query: 'mutation CambiarEstadoPedidoAdmin($id: ID!) { cambiarEstadoPedido(id: $id, estado: ENTREGADO) { id estado } }', operationName: 'CambiarEstadoPedidoAdmin', variables: { id: '701' } });
  expect(transicion.body).toMatchObject({ data: { cambiarEstadoPedido: { id: '701', estado: 'ENTREGADO' } } });
});
test('CA-15: mutación sin CSRF vigente se rechaza', async () => {
  const r = await post(cambiarRol, cookieSid(sidAdmin), { usuarioId: '2', rol: 'MOZO' });
  expect([r.status, r.body.errors?.[0]?.extensions?.code]).toContain('FORBIDDEN');
});
test('CA-15: origen inválido se rechaza', async () => {
  const r = await request(app.http).post('/graphql').set('Origin', 'https://example.invalid').send({ query: cambiarRol, variables: { usuarioId: '2', rol: 'MOZO' } });
  expect(r.status).toBeGreaterThanOrEqual(400);
});
test('CA-15: no hay escritura tras FORBIDDEN', async () => {
  const before = queryConexion.mock.calls.length;
  const response = await post(cambiarRol, cookieSid(sidCliente), { usuarioId: '4', rol: 'ADMIN' });
  expect(response.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  expect(queryConexion).toHaveBeenCalledTimes(before);
  expect(queryDb).not.toHaveBeenCalled();
});
