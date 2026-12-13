import { readFileSync } from 'node:fs';

import DataLoader from 'dataloader';
import { ApolloServer } from '@apollo/server';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

import { ErrorPublicoGraphQL } from '../../src/graphql/errores';

const listarPedidos = vi.hoisted(() => vi.fn(async () => []));
const cambiarEstadoGraphQL = vi.hoisted(() => vi.fn(async (id: number, estado: string) => ({
  id,
  mesa: '3',
  mesa_id: 3,
  cliente: 'Ana Prueba',
  estado: ({
    EN_PREPARACION: 'preparando',
    LISTO: 'listo',
    ENTREGADO: 'entregado',
    CANCELADO: 'cancelado',
  } as Record<string, string>)[estado] ?? 'abierto',
  total: 100,
  creado_en: new Date('2026-12-10T12:30:00.000Z'),
})));

vi.mock('../../src/services/pedidos.service', () => ({
  crear: vi.fn(),
  obtenerPorId: vi.fn(),
  obtenerConItems: vi.fn(),
  cambiarEstado: vi.fn(),
  listarPedidos,
  cambiarEstadoGraphQL,
}));

import type { ContextoGraphQL } from '../../src/graphql/contexto';
import type { UsuarioSesion } from '../../src/tipos';
import { resolversBase } from '../../src/graphql/resolvers';

const schemaBase = readFileSync('src/graphql/schema.graphql', 'utf8');
const typeDefs = `${schemaBase}
  extend type Query {
    pedidos(mesaId: Int, estado: EstadoPedido, limit: Int = 20, offset: Int = 0): [Pedido!]!
    pedidoFixture: Pedido!
  }
  extend type Mesa {
    pedidos(estado: EstadoPedido, limit: Int = 20, offset: Int = 0): [Pedido!]!
  }
  extend type Mutation { cambiarEstadoPedido(id: ID!, estado: EstadoPedido!): Pedido! }
`;
const usuarioPorRol: Record<string, UsuarioSesion | null> = {
  anónimo: null,
  CLIENTE: { id: 2, username: 'cliente-test', nombre: 'Cliente', rol: 'cliente' },
  BARISTA: { id: 3, username: 'barista-test', nombre: 'Barista', rol: 'barista' },
  MOZO: { id: 4, username: 'mozo-test', nombre: 'Mozo', rol: 'mozo' },
  ADMIN: { id: 1, username: 'admin-test', nombre: 'Admin', rol: 'admin' },
};

const fixtureResolver = {
  Query: {
    pedidoFixture: () => ({
      id: 44,
      estado: 'abierto',
      mesa: '3',
      mesa_id: 3,
      cliente: 'Ana Prueba',
      total: 100,
      creado_en: new Date('2026-12-10T12:30:00.000Z'),
    }),
  },
};

let servidor: ApolloServer<ContextoGraphQL>;

function contexto(rol: string): ContextoGraphQL {
  return {
    usuario: usuarioPorRol[rol] ?? null,
    req: { headers: {}, get: () => undefined },
    res: { set: vi.fn(), cookie: vi.fn(), clearCookie: vi.fn() },
    loaders: {
      productoPorId: new DataLoader(async ids => ids.map(() => null)),
      mesaPorNumero: new DataLoader(async ids => ids.map(numero => ({ numero }))),
      itemsPorPedidoId: new DataLoader(async ids => ids.map(() => [])),
      pedidosPorMesa: new DataLoader(async claves => claves.map(() => [])),
    },
  };
}

beforeAll(async () => {
  servidor = new ApolloServer<ContextoGraphQL>({
    typeDefs,
    resolvers: [...resolversBase, fixtureResolver],
  });
  await servidor.start();
});

afterAll(async () => {
  await servidor.stop();
});

test.each(Object.keys(usuarioPorRol))('CA-2: Query.pedidos aplica permisos por rol con executeOperation para %s', async rol => {
  listarPedidos.mockClear();
  const respuesta = await servidor.executeOperation(
    { query: 'query ColaResolver { pedidos { id } }' },
    { contextValue: contexto(rol) },
  );
  if (rol === 'anónimo' || rol === 'CLIENTE') {
    const codigo = rol === 'anónimo' ? 'UNAUTHENTICATED' : 'FORBIDDEN';
    expect(respuesta.body).toMatchObject({ kind: 'single', singleResult: { errors: [{ extensions: { code: codigo } }] } });
  } else {
    expect(respuesta.body).toMatchObject({ kind: 'single', singleResult: { data: { pedidos: [] } } });
    expect(listarPedidos).toHaveBeenCalledOnce();
  }
});

test.each(['anónimo', 'CLIENTE', 'MOZO', 'BARISTA'])(
  'CA-6: impide que %s ejecute ENTREGADO o CANCELADO con executeOperation',
  async rol => {
    cambiarEstadoGraphQL.mockClear();
    const estado = rol === 'BARISTA' ? 'ENTREGADO' : 'CANCELADO';
    const respuesta = await servidor.executeOperation(
      { query: 'mutation Cambiar($id: ID!, $estado: EstadoPedido!) { cambiarEstadoPedido(id: $id, estado: $estado) { id estado } }',
        variables: { id: '44', estado } },
      { contextValue: contexto(rol) },
    );
    const codigo = rol === 'anónimo' ? 'UNAUTHENTICATED' : 'FORBIDDEN';
    expect(respuesta.body).toMatchObject({ kind: 'single', singleResult: { errors: [{ extensions: { code: codigo } }] } });
    expect(cambiarEstadoGraphQL).not.toHaveBeenCalled();
  },
);

test('CA-4: BARISTA prepara hasta LISTO y la respuesta incluye el estado actualizado', async () => {
  cambiarEstadoGraphQL.mockClear();
  for (const estado of ['EN_PREPARACION', 'LISTO']) {
    const respuesta = await servidor.executeOperation(
      { query: 'mutation Cambiar($id: ID!, $estado: EstadoPedido!) { cambiarEstadoPedido(id: $id, estado: $estado) { id estado } }',
        variables: { id: '44', estado } },
      { contextValue: contexto('BARISTA') },
    );
    expect(respuesta.body).toMatchObject({
      kind: 'single',
      singleResult: { data: { cambiarEstadoPedido: { id: '44', estado } } },
    });
  }
  expect(cambiarEstadoGraphQL).toHaveBeenCalledTimes(2);
});

test('CA-5: ADMIN entrega un pedido LISTO y rechaza el estado de origen incorrecto', async () => {
  cambiarEstadoGraphQL.mockClear();
  const respuesta = await servidor.executeOperation(
    { query: 'mutation Cambiar($id: ID!, $estado: EstadoPedido!) { cambiarEstadoPedido(id: $id, estado: $estado) { id estado } }',
      variables: { id: '44', estado: 'ENTREGADO' } },
    { contextValue: contexto('ADMIN') },
  );
  expect(respuesta.body).toMatchObject({
    kind: 'single',
    singleResult: { data: { cambiarEstadoPedido: { id: '44', estado: 'ENTREGADO' } } },
  });
  expect(cambiarEstadoGraphQL).toHaveBeenCalledOnce();

  cambiarEstadoGraphQL.mockRejectedValueOnce(
    new ErrorPublicoGraphQL('BAD_USER_INPUT', 'El pedido no se puede entregar desde ese estado.'),
  );
  const invalida = await servidor.executeOperation(
    { query: 'mutation Cambiar($id: ID!, $estado: EstadoPedido!) { cambiarEstadoPedido(id: $id, estado: $estado) { id estado } }',
      variables: { id: '44', estado: 'ENTREGADO' } },
    { contextValue: contexto('ADMIN') },
  );
  expect(invalida.body).toMatchObject({
    kind: 'single',
    singleResult: { errors: [{ extensions: { code: 'BAD_USER_INPUT' } }] },
  });
});
