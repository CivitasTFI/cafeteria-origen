import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import config from '../../../src/config';
import { crearServidorGraphQL } from '../../../src/graphql';
import type { ContextoGraphQL } from '../../../src/graphql/contexto';
import * as contextoGraphQL from '../../../src/graphql/contexto';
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
    const contexto = vi.spyOn(contextoGraphQL, 'crearContexto');
    const respuesta = await enviar().send({ query: consultaProfundidad7 });

    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('TOO_MANY_REQUESTS');
    expect(respuesta.body.errors?.[0]?.message).toBe(MENSAJE_PROFUNDIDAD);
    expect(respuesta.body.data).toBeUndefined();
    expect(contexto.mock.calls.length, 'crearContexto').toBe(0);
    expect(pedidosRaiz.mock.calls.length, 'Query.pedidos').toBe(0);
    expect(mesaPedidos.mock.calls.length, 'Mesa.pedidos').toBe(0);
    contexto.mockRestore();
  });
});