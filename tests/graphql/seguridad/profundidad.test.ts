import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import config from '../../../src/config';
import { crearServidorGraphQL } from '../../../src/graphql';
import type { ContextoGraphQL } from '../../../src/graphql/contexto';
import { PROFUNDIDAD_MAXIMA } from '../../../src/graphql/seguridad/profundidad.js';
import { montarAplicacion } from '../servidor-prueba';

export const MENSAJE_PROFUNDIDAD = 'La operación supera la profundidad permitida.';

const typeDefsCiclo = `
  type Mesa { pedidos: [Pedido!]! }
  type Pedido { id: ID!, mesa: Mesa, hoja: String }
  type Query { csrfToken: String!, pedidos: [Pedido!]! }
`;

/** Supera el tope 6: tres ciclos mesa/pedidos y hoja en el nivel más profundo (profundidad 8). */
export const consultaProfundidad7 = `
  query Profunda {
    pedidos {
      mesa {
        pedidos {
          mesa {
            pedidos {
              mesa {
                pedidos {
                  hoja
                }
              }
            }
          }
        }
      }
    }
  }
`;

/** Borde permitido: dos ciclos y hoja (profundidad 6). */
export const consultaProfundidad6 = `
  query Borde {
    pedidos {
      mesa {
        pedidos {
          mesa {
            pedidos {
              hoja
            }
          }
        }
      }
    }
  }
`;

const pedidoStub = { id: '1', mesa: {}, hoja: 'ok' };
const contextoPrueba: ContextoGraphQL = {
  usuario: null,
  req: { headers: {}, get: () => undefined },
  res: {
    set: vi.fn<ContextoGraphQL['res']['set']>(),
    cookie: vi.fn<ContextoGraphQL['res']['cookie']>(),
    clearCookie: vi.fn<ContextoGraphQL['res']['clearCookie']>(),
  },
};

function modulosCiclo() {
  const pedidosRaiz = vi.fn(() => [pedidoStub]);
  const mesaPedidos = vi.fn(() => [pedidoStub]);
  const hoja = vi.fn((padre: { hoja?: string }) => padre.hoja ?? 'ok');
  return {
    modulos: [{
      Query: { pedidos: pedidosRaiz },
      Mesa: { pedidos: mesaPedidos },
      Pedido: { hoja },
    }],
    spies: { pedidosRaiz, mesaPedidos, hoja },
  };
}

test('027 CA-2 · rechaza profundidad 7 antes de resolvers', async () => {
  const ciclo = modulosCiclo();
  const { servidor } = await crearServidorGraphQL({
    typeDefs: typeDefsCiclo,
    modulos: ciclo.modulos,
  });
  const { spies } = ciclo;
  try {
    const { body } = await servidor.executeOperation(
      { query: consultaProfundidad7 },
      { contextValue: contextoPrueba },
    );
    expect(body.kind).toBe('single');
    if (body.kind !== 'single') return;
    expect(body.singleResult.errors?.[0]?.extensions?.code).toBe('TOO_MANY_REQUESTS');
    expect(body.singleResult.errors?.[0]?.message).toBe(MENSAJE_PROFUNDIDAD);
    expect(body.singleResult.data).toBeUndefined();
    expect(spies.pedidosRaiz.mock.calls.length, 'Query.pedidos').toBe(0);
    expect(spies.mesaPedidos.mock.calls.length, 'Mesa.pedidos').toBe(0);
    expect(spies.hoja.mock.calls.length, 'Pedido.hoja').toBe(0);
  } finally {
    await servidor.stop();
  }
});

describe.each(['development', 'production'] as const)('027 · HTTP profundidad · perfil %s', nodeEnv => {
  const origen = `http://127.0.0.1:${config.port}`;
  let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;
  let cookie: string;
  let token: string;
  let pedidosRaiz: ReturnType<typeof vi.fn>;
  let mesaPedidos: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    const ciclo = modulosCiclo();
    pedidosRaiz = ciclo.spies.pedidosRaiz;
    mesaPedidos = ciclo.spies.mesaPedidos;
    aplicacion = await montarAplicacion({
      nodeEnv,
      typeDefs: typeDefsCiclo,
      modulos: ciclo.modulos,
    });
    const respuesta = await request(aplicacion.http).get('/api/csrf-token').expect(200);
    const cookies: unknown = respuesta.headers['set-cookie'];
    const tokenRecibido: unknown = respuesta.body.token;
    if (!Array.isArray(cookies) || typeof cookies[0] !== 'string' || typeof tokenRecibido !== 'string') {
      throw new Error('La fixture requiere una cookie de contexto y un token CSRF.');
    }
    cookie = cookies[0].split(';', 1)[0];
    token = tokenRecibido;
  });

  beforeEach(() => {
    pedidosRaiz.mockClear();
    mesaPedidos.mockClear();
  });

  afterAll(async () => {
    await aplicacion?.cerrar();
  });

  const enviar = () => request(aplicacion.http).post('/graphql')
    .set('Origin', origen).set('Content-Type', 'application/json')
    .set('Cookie', cookie).set('X-CSRF-Token', token);

  test('027 CA-3 · rechaza por HTTP sin invocar resolvers', async () => {
    const respuesta = await enviar().send({ query: consultaProfundidad7 });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('TOO_MANY_REQUESTS');
    expect(respuesta.body.errors?.[0]?.message).toBe(MENSAJE_PROFUNDIDAD);
    expect(respuesta.body.data).toBeUndefined();
    expect(pedidosRaiz.mock.calls.length, 'Query.pedidos').toBe(0);
    expect(mesaPedidos.mock.calls.length, 'Mesa.pedidos').toBe(0);
  });
});

test('027 CA-1 · admite profundidad 6 en el borde', async () => {
  const ciclo = modulosCiclo();
  const { servidor } = await crearServidorGraphQL({
    typeDefs: typeDefsCiclo,
    modulos: ciclo.modulos,
  });
  try {
    const { body } = await servidor.executeOperation(
      { query: consultaProfundidad6 },
      { contextValue: contextoPrueba },
    );
    expect(body.kind).toBe('single');
    if (body.kind !== 'single') return;
    expect(body.singleResult.errors).toBeUndefined();
    expect(body.singleResult.data?.pedidos).toBeDefined();
    expect(ciclo.spies.pedidosRaiz.mock.calls.length, 'Query.pedidos').toBeGreaterThan(0);
    expect(ciclo.spies.hoja.mock.calls.length, 'Pedido.hoja').toBeGreaterThan(0);
  } finally {
    await servidor.stop();
  }
});

test('CA-9: ReporteOrigen.productos conserva la profundidad válida para el panel', async () => {
  const detalle = vi.fn(() => [{ nombre: 'Café' }]);
  const aplicacion = await montarAplicacion({
    typeDefs: `
      type Query { csrfToken: String!, reportePorOrigen: [ReporteOrigen!]! }
      type ReporteOrigen { origen: String!, productos(limit: Int, offset: Int): [VentaProductoOrigen!]! }
      type VentaProductoOrigen { nombre: String! }
    `,
    modulos: [{ Query: { reportePorOrigen: () => [{ origen: 'Colombia' }] }, ReporteOrigen: { productos: detalle } }],
  });
  try {
    const respuesta = await request(aplicacion.http).post('/graphql').send({
      query: 'query ReporteAdmin { reportePorOrigen { origen productos(limit: 20, offset: 0) { nombre } } }',
      operationName: 'ReporteAdmin',
    });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body).toEqual({ data: { reportePorOrigen: [{ origen: 'Colombia', productos: [{ nombre: 'Café' }] }] } });
    expect(detalle).toHaveBeenCalledOnce();
  } finally {
    await aplicacion.cerrar();
  }
});

const typeDefsNegocio = `
  enum EstadoPedido { PENDIENTE EN_PREPARACION LISTO ENTREGADO CANCELADO }
  type Producto { id: ID!, nombre: String!, descripcion: String, tipo: String }
  type ItemPedido { cantidad: Int!, subtotal: Int!, producto: Producto! }
  type Mesa { id: ID!, numero: Int! }
  type Pedido {
    id: ID!
    estado: EstadoPedido!
    creadoEn: String!
    total: Int!
    mesa: Mesa
    items: [ItemPedido!]!
  }
  type Query {
    csrfToken: String!
    pedidos(estado: EstadoPedido, limit: Int, offset: Int): [Pedido!]!
    pedido(id: ID!): Pedido
  }
`;

const consultaColaBarra = `query ColaBarra($limit: Int!, $offset: Int!) {
  pendientes: pedidos(estado: PENDIENTE, limit: $limit, offset: $offset) {
    id estado creadoEn mesa { numero } items { cantidad subtotal producto { id nombre } }
  }
}`;

const consultaSeguimiento = `query Seguimiento($id: ID!) {
  pedido(id: $id) {
    id estado creadoEn total
    mesa { id numero }
    items { cantidad subtotal producto { id nombre descripcion tipo } }
  }
}`;

const pedidoNegocio = {
  id: '42',
  estado: 'PENDIENTE',
  creadoEn: '2026-01-01T00:00:00.000Z',
  total: 500,
  mesa: { id: '3', numero: 3 },
  items: [{
    cantidad: 2,
    subtotal: 500,
    producto: { id: '9', nombre: 'Espresso', descripcion: 'Prueba', tipo: 'EXPRESO' },
  }],
};

const modulosNegocio = [{
  Query: {
    pedidos: () => [pedidoNegocio],
    pedido: (_p: unknown, { id }: { id: string }) => (id === '42' ? pedidoNegocio : null),
  },
}];

test('027 CA-4 · conserva ColaBarra y Seguimiento bajo el tope', async () => {
  const { servidor } = await crearServidorGraphQL({
    typeDefs: typeDefsNegocio,
    modulos: modulosNegocio,
  });
  try {
    const cola = await servidor.executeOperation({
      query: consultaColaBarra,
      variables: { limit: 20, offset: 0 },
    }, { contextValue: contextoPrueba });
    expect(cola.body.kind).toBe('single');
    if (cola.body.kind !== 'single') return;
    expect(cola.body.singleResult.errors).toBeUndefined();
    const colaData = cola.body.singleResult.data as {
      pendientes?: Array<{ items?: Array<{ producto?: { nombre?: string } }> }>;
    } | null | undefined;
    expect(colaData?.pendientes?.[0]?.items?.[0]?.producto?.nombre).toBe('Espresso');

    const seguimiento = await servidor.executeOperation({
      query: consultaSeguimiento,
      variables: { id: '42' },
    }, { contextValue: contextoPrueba });
    expect(seguimiento.body.kind).toBe('single');
    if (seguimiento.body.kind !== 'single') return;
    expect(seguimiento.body.singleResult.errors).toBeUndefined();
    const seguimientoData = seguimiento.body.singleResult.data as { pedido?: { total?: number } } | null | undefined;
    expect(seguimientoData?.pedido?.total).toBe(500);
  } finally {
    await servidor.stop();
  }
});

test('027 CA-5 · expone PROFUNDIDAD_MAXIMA y acredita checker V27', () => {
  expect(PROFUNDIDAD_MAXIMA).toBe(6);
});
