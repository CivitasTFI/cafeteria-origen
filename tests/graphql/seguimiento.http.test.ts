import request from 'supertest';
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest';

const queryDb = vi.hoisted(() => vi.fn());

vi.mock('../../src/db', () => ({
  query: queryDb,
  pool: { connect: vi.fn() },
}));

import { cookieSid, limpiarSesion, sembrarSesion } from './helpers/resenas-graphql';
import { montarAplicacion } from './servidor-prueba';
import {
  pedidoConMesaSeguimiento,
  pedidosSeguimiento,
  productoActivoSeguimiento,
  productoInactivoSeguimiento,
} from './seguimiento.fixtures';

const origen = 'http://127.0.0.1:3000';
const consultaPublica = `query Seguimiento($id: ID!) {
  pedido(id: $id) {
    id estado creadoEn total
    mesa { id numero }
    items { cantidad subtotal producto { id nombre descripcion tipo } }
  }
}`;

const consultaDetalle = `query Seguimiento($id: ID!) {
  pedido(id: $id) {
    id estado creadoEn total cliente
    mesa { id numero }
    items { cantidad subtotal producto { id nombre descripcion tipo } }
  }
}`;
let aplicacion: Awaited<ReturnType<typeof montarAplicacion>> | undefined;

function filasPorId(ids: unknown, filas: readonly { id: number }[]) {
  if (!Array.isArray(ids)) return [];
  const idsNumericos = ids.filter((id): id is number => typeof id === 'number');
  return filas.filter(fila => idsNumericos.includes(fila.id));
}

function configurarLecturas() {
  queryDb.mockImplementation(async (sql: string, parametros: unknown[] = []) => {
    if (sql.includes('FROM productos')) {
      return { rows: filasPorId(parametros[0], [productoActivoSeguimiento, productoInactivoSeguimiento]) };
    }
    if (sql.includes('FROM mesas')) return { rows: [{ numero: 3 }] };
    if (sql.includes('FROM pedidos') && sql.includes('WHERE id = $1')) {
      const id = parametros[0];
      const pedido = pedidosSeguimiento[String(id)] ?? null;
      return { rows: pedido ? [pedido] : [] };
    }
    if (sql.includes('FROM pedido_items')) {
      const pedidoIds = parametros[0];
      const ids = Array.isArray(pedidoIds) ? pedidoIds : [pedidoIds];
      return { rows: ids.flatMap(id => pedidosSeguimiento[String(id)]?.items ?? []) };
    }
    return { rows: [] };
  });
}

beforeAll(async () => {
  vi.stubEnv('DB_PASSWORD', 'clave-local-solo-para-tests');
  aplicacion = await montarAplicacion();
});

beforeEach(() => {
  queryDb.mockReset();
  configurarLecturas();
});

afterAll(async () => {
  await aplicacion?.cerrar();
  vi.unstubAllEnvs();
});

function consultar(id: string, cookie?: string, conCliente = false) {
  let llamada = request(aplicacion!.http).post('/graphql').set('Origin', origen);
  if (cookie) llamada = llamada.set('Cookie', cookie);
  return llamada.send({ query: conCliente ? consultaDetalle : consultaPublica, variables: { id } });
}

test('CA-1, CA-2 y CA-3: consultaHttpPublicaDevuelveDetalleCompleto', async () => {
  const mesa = await consultar('44');
  expect(mesa.status).toBe(200);
  expect(mesa.body).toMatchObject({
    data: { pedido: {
      id: '44', estado: 'PENDIENTE', creadoEn: '2026-12-10T12:30:00.000Z', total: 19_720,
      mesa: { id: '3', numero: 3 },
      items: [
        { cantidad: 2, subtotal: 14_720, producto: { id: '11', nombre: productoActivoSeguimiento.nombre } },
        { cantidad: 2, subtotal: 5000, producto: { id: '12', nombre: productoInactivoSeguimiento.nombre } },
      ],
    } },
  });
  expect(mesa.body.errors).toBeUndefined();

  const retiro = await consultar('45');
  expect(retiro.status).toBe(200);
  expect(retiro.body.data.pedido).toMatchObject({ id: '45', mesa: null });
});

test('CA-4 y CA-5: erroresDeIdYClienteConservanContratoHttp', async () => {
  const invalido = await consultar('-1');
  expect(invalido.status).toBe(200);
  expect.soft(invalido.body).toMatchObject({ data: { pedido: null }, errors: [{ extensions: { code: 'BAD_USER_INPUT' } }] });

  const inexistente = await consultar('2147483647');
  expect(inexistente.status).toBe(200);
  expect.soft(inexistente.body).toMatchObject({ data: { pedido: null }, errors: [{ extensions: { code: 'NOT_FOUND' } }] });

  const sid = 'seguimiento-admin-test';
  sembrarSesion(sid, { id: 1, username: 'admin-test', nombre: 'Admin', rol: 'admin' });
  try {
    const admin = await consultar('44', cookieSid(sid), true);
    expect(admin.status).toBe(200);
    expect(admin.body).toMatchObject({ data: { pedido: { id: '44', cliente: 'Ana Prueba', total: 19_720 } } });
    expect(admin.body.errors).toBeUndefined();
  } finally {
    limpiarSesion(sid);
  }

  const anonimo = await consultar('44', undefined, true);
  expect(anonimo.status).toBe(200);
  expect.soft(anonimo.body).toMatchObject({
    data: { pedido: { id: '44', cliente: null, total: 19_720 } },
    errors: [{ path: ['pedido', 'cliente'], extensions: { code: 'UNAUTHENTICATED' } }],
  });
});

test('RF-008: errorInesperadoSeEnmascaraEnHttpSinPerderElDetallePúblico', async () => {
  const detalleInterno = 'SELECT secreto FROM pedidos_private';
  queryDb.mockImplementation(async (sql: string, parametros: unknown[] = []) => {
    if (sql.includes('FROM mesas')) throw new Error(detalleInterno);
    if (sql.includes('FROM pedidos') && sql.includes('WHERE id = $1')) {
      return { rows: [pedidosSeguimiento[String(parametros[0])] ?? null].filter(Boolean) };
    }
    if (sql.includes('FROM pedido_items')) {
      return { rows: pedidoConMesaSeguimiento.items };
    }
    if (sql.includes('FROM productos')) return { rows: [productoActivoSeguimiento, productoInactivoSeguimiento] };
    return { rows: [] };
  });

  const respuesta = await consultar('44');
  expect(respuesta.status).toBe(200);
  expect(respuesta.body).toMatchObject({
    data: { pedido: { id: '44', total: 19_720, mesa: null } },
    errors: [{ path: ['pedido', 'mesa'], message: 'Error interno.', extensions: { code: 'INTERNAL_SERVER_ERROR' } }],
  });
  expect(respuesta.text).not.toContain(detalleInterno);
});
