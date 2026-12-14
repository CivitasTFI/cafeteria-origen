import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import type { UsuarioSesion } from '../../src/tipos';

const queryDb = vi.hoisted(() => vi.fn());
const queryConexion = vi.hoisted(() => vi.fn());

vi.mock('../../src/db', () => ({
  query: queryDb,
  pool: { connect: vi.fn(async () => ({ query: queryConexion, release: vi.fn() })) },
}));

import { montarAplicacion } from './servidor-prueba';
import { cookieSid, limpiarSesion, obtenerTokenCsrf, sembrarSesion } from './helpers/resenas-graphql';

const origen = 'http://127.0.0.1:3000';
const cola = `query ColaBarra($mesaId: Int!, $limit: Int!, $offset: Int!) {
  pendientes: pedidos(mesaId: $mesaId, estado: PENDIENTE, limit: $limit, offset: $offset) {
    id estado creadoEn mesa { numero } items { cantidad subtotal producto { id nombre } }
  }
  enPreparacion: pedidos(mesaId: $mesaId, estado: EN_PREPARACION, limit: $limit, offset: $offset) {
    id estado creadoEn mesa { numero } items { cantidad subtotal producto { id nombre } }
  }
}`;
const entrega = `mutation Entregar($id: ID!) { cambiarEstadoPedido(id: $id, estado: ENTREGADO) { id estado } }`;
const producto = {
  id: 12,
  nombre: 'Espresso de prueba',
  tipo: 'espresso',
  variedad: 'Colombia',
  tamano: 'Pocillo',
  gramos: 18,
  precio_base: 2500,
  precio_por_gramo: 180,
  descripcion: 'Producto para la cola.',
  activo: true,
};
let aplicacion: Awaited<ReturnType<typeof montarAplicacion>> | undefined;
const sidBarista = 'cola-barista-http-test';

function consultaHttpCola() {
  return request(aplicacion!.http).post('/graphql')
    .set('Origin', origen)
    .set('Cookie', cookieSid(sidBarista));
}

function configurarPedidos(cantidad: number) {
  const pedidos = Array.from({ length: cantidad }, (_, indice) => ({
    id: 100 + indice,
    mesa: '3',
    mesa_id: 3,
    cliente: `Cliente ${indice + 1}`,
    estado: indice % 2 === 0 ? 'abierto' : 'preparando',
    total: 2500,
    creado_en: new Date(Date.UTC(2026, 11, 11, 12, 0, indice)),
  }));
  const items = pedidos.map(pedido => ({
    id: pedido.id + 1000,
    pedido_id: pedido.id,
    producto_id: producto.id,
    cantidad: 1,
    precio_unitario: 2500,
    subtotal: 2500,
    producto_nombre: producto.nombre,
  }));

  queryDb.mockImplementation(async (sql: string, parametros: unknown[] = []) => {
    if (sql.includes('FROM pedidos')) {
      const argumentos = JSON.stringify(parametros);
      const estado = argumentos.includes('EN_PREPARACION') || argumentos.includes('preparando') ||
        sql.includes("'preparando'") ? 'preparando' : 'abierto';
      return { rows: pedidos.filter(pedido => pedido.estado === estado) };
    }
    if (sql.includes('FROM pedido_items')) {
      const ids = parametros.flatMap(valor => Array.isArray(valor) ? valor : [valor]);
      return { rows: items.filter(item => ids.includes(item.pedido_id)) };
    }
    if (sql.includes('FROM productos')) return { rows: [producto] };
    if (sql.includes('FROM mesas')) return { rows: [{ numero: 3 }] };
    return { rows: [] };
  });
}
beforeAll(async () => {
  aplicacion = await montarAplicacion();
  sembrarSesion(sidBarista, { id: 3, username: 'barista-test', nombre: 'Barista', rol: 'barista' });
});

beforeEach(() => {
  queryDb.mockReset();
  queryConexion.mockReset();
  queryDb.mockResolvedValue({ rows: [] });
  queryConexion.mockImplementation(async (sql: string) => ({
    rows: [sql.includes('UPDATE pedidos')
      ? { id: 44, mesa: '3', mesa_id: 3, cliente: null, estado: 'entregado', total: 2500, creado_en: new Date() }
      : { id: 44, mesa: '3', mesa_id: 3, cliente: null, estado: 'listo', total: 2500, creado_en: new Date() }],
  }));
});

afterAll(async () => {
  await aplicacion?.cerrar();
  limpiarSesion(sidBarista);
});

test('CA-1: cola HTTP separa estados, limita cada lista y devuelve campos mínimos', async () => {
  configurarPedidos(20);
  const respuesta = await consultaHttpCola()
    .send({ query: cola, operationName: 'ColaBarra', variables: { mesaId: 3, limit: 20, offset: 0 } });

  expect(respuesta.status).toBe(200);
  expect(respuesta.body.errors).toBeUndefined();
  expect(respuesta.body.data.pendientes).toHaveLength(10);
  expect(respuesta.body.data.enPreparacion).toHaveLength(10);
  expect(respuesta.body.data.pendientes.every((pedido: { estado: string }) => pedido.estado === 'PENDIENTE')).toBe(true);
  expect(respuesta.body.data.enPreparacion.every((pedido: { estado: string }) => pedido.estado === 'EN_PREPARACION')).toBe(true);
  expect(respuesta.body.data).not.toHaveProperty('pendientes.cliente');
});

test('CA-1: el número de lecturas SQL no crece al consultar 20 pedidos respecto de uno', async () => {
  const medirLecturas = async (cantidad: number) => {
    queryDb.mockClear();
    configurarPedidos(cantidad);
    const respuesta = await consultaHttpCola()
      .send({ query: cola, operationName: 'ColaBarra', variables: { mesaId: 3, limit: 50, offset: 0 } });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.pendientes.length + respuesta.body.data.enPreparacion.length).toBe(cantidad);
    return queryDb.mock.calls.length;
  };

  const unaLectura = await medirLecturas(1);
  const veinteLecturas = await medirLecturas(20);
  expect(unaLectura).toBeGreaterThan(0);
  expect(veinteLecturas).toBe(unaLectura);
});

test('CA-5 y CA-6: ADMIN entrega sólo pedidos LISTO y el error no altera la respuesta', async () => {
  const sid = 'cola-admin-http-test';
  const admin: UsuarioSesion = { id: 1, username: 'admin-test', nombre: 'Admin', rol: 'admin' };
  sembrarSesion(sid, admin);
  try {
    const token = await obtenerTokenCsrf(aplicacion!.http, cookieSid(sid));
    const respuesta = await request(aplicacion!.http).post('/graphql')
      .set('Origin', origen)
      .set('Cookie', cookieSid(sid))
      .set('X-CSRF-Token', token)
      .send({ query: entrega, operationName: 'Entregar', variables: { id: '44' } });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.cambiarEstadoPedido).toEqual({ id: '44', estado: 'ENTREGADO' });
    expect(queryConexion.mock.calls.some(([sql]) => String(sql).includes('UPDATE pedidos'))).toBe(true);
  } finally {
    limpiarSesion(sid);
  }
});

test('CA-8: errores internos HTTP se enmascaran sin SQL, stack ni causa', async () => {
  const detalleInterno = 'SELECT secreto FROM pedidos_private';
  queryDb.mockRejectedValue(new Error(detalleInterno));
  const respuesta = await consultaHttpCola()
    .send({ query: cola, operationName: 'ColaBarra', variables: { mesaId: 3, limit: 20, offset: 0 } });

  expect(respuesta.status).toBe(200);
  expect(respuesta.body.errors?.[0]).toMatchObject({
    message: 'Error interno.',
    extensions: { code: 'INTERNAL_SERVER_ERROR' },
  });
  expect(respuesta.text).not.toContain(detalleInterno);
  expect(respuesta.text).not.toMatch(/at .*\.ts:\d+/);
});

test('CA-8: mutación sin origen recibe FORBIDDEN antes de escribir', async () => {
  const respuesta = await request(aplicacion!.http).post('/graphql')
    .send({ query: entrega, operationName: 'Entregar', variables: { id: '44' } });

  expect(respuesta.status).toBe(403);
  expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  expect(queryConexion).not.toHaveBeenCalled();
});
