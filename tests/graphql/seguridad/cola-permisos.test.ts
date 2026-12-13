import { readFileSync } from 'node:fs';

import DataLoader from 'dataloader';
import { ApolloServer } from '@apollo/server';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

const listarPedidos = vi.hoisted(() => vi.fn(async () => []));
const cambiarEstadoGraphQL = vi.hoisted(() => vi.fn());

vi.mock('../../../src/services/pedidos.service', () => ({
  crear: vi.fn(),
  obtenerPorId: vi.fn(),
  obtenerConItems: vi.fn(),
  cambiarEstado: vi.fn(),
  listarPedidos,
  cambiarEstadoGraphQL,
}));

import type { ContextoGraphQL } from '../../../src/graphql/contexto';
import type { UsuarioSesion } from '../../../src/tipos';
import { resolversBase } from '../../../src/graphql/resolvers';

const typeDefs = `${readFileSync('src/graphql/schema.graphql', 'utf8')}
  extend type Query {
    pedidos(mesaId: Int, estado: EstadoPedido, limit: Int = 20, offset: Int = 0): [Pedido!]!
    pedidoFixture: Pedido!
  }
  extend type Mesa {
    pedidos(estado: EstadoPedido, limit: Int = 20, offset: Int = 0): [Pedido!]!
  }
  extend type Mutation { cambiarEstadoPedido(id: ID!, estado: EstadoPedido!): Pedido! }
`;
const usuarios: Record<string, UsuarioSesion | null> = {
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
      cliente: 'Cliente Privado',
      total: 100,
      creado_en: new Date('2026-12-10T12:30:00.000Z'),
    }),
  },
};
let servidor: ApolloServer<ContextoGraphQL>;

function contexto(rol: string): ContextoGraphQL {
  return {
    usuario: usuarios[rol] ?? null,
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

test.each(Object.keys(usuarios))(
  'V30 CA-2: autoriza Mesa.pedidos desde Pedido.mesa para el contexto %s',
  async rol => {
    listarPedidos.mockClear();
    const respuesta = await servidor.executeOperation(
      { query: 'query MesaPublica { pedidoFixture { mesa { numero pedidos { id } } } }' },
      { contextValue: contexto(rol) },
    );
    if (rol === 'anónimo' || rol === 'CLIENTE') {
      const codigo = rol === 'anónimo' ? 'UNAUTHENTICATED' : 'FORBIDDEN';
      expect(respuesta.body).toMatchObject({ kind: 'single', singleResult: { errors: [{ extensions: { code: codigo } }] } });
    } else {
      expect(respuesta.body).toMatchObject({
        kind: 'single',
        singleResult: { data: { pedidoFixture: { mesa: { numero: 3, pedidos: [] } } } },
      });
      expect(listarPedidos).toHaveBeenCalledOnce();
    }
  },
);

test.each(['anónimo', 'CLIENTE', 'BARISTA', 'MOZO'])(
  'V30 CA-2: Pedido.cliente sigue reservado a ADMIN para el contexto %s',
  async rol => {
    const respuesta = await servidor.executeOperation(
      { query: 'query ClientePrivado { pedidoFixture { cliente } }' },
      { contextValue: contexto(rol) },
    );
    const codigo = rol === 'anónimo' ? 'UNAUTHENTICATED' : 'FORBIDDEN';
    expect(respuesta.body).toMatchObject({
      kind: 'single',
      singleResult: { data: { pedidoFixture: { cliente: null } }, errors: [{ extensions: { code: codigo } }] },
    });
  },
);

test('V30 CA-2: ADMIN conserva acceso al cliente sin ampliar las selecciones de la cola', async () => {
  const respuesta = await servidor.executeOperation(
    { query: 'query ClientePrivado { pedidoFixture { cliente } }' },
    { contextValue: contexto('ADMIN') },
  );
  expect(respuesta.body).toMatchObject({
    kind: 'single',
    singleResult: { data: { pedidoFixture: { cliente: 'Cliente Privado' } } },
  });
});

test.each(['anónimo', 'CLIENTE'])(
  'V30 CA-2: rechaza la raíz Query.pedidos antes de acceder al servicio para %s',
  async rol => {
    listarPedidos.mockClear();
    const respuesta = await servidor.executeOperation(
      { query: 'query Protegida { pedidos { id } }' },
      { contextValue: contexto(rol) },
    );
    const codigo = rol === 'anónimo' ? 'UNAUTHENTICATED' : 'FORBIDDEN';
    expect(respuesta.body).toMatchObject({ kind: 'single', singleResult: { errors: [{ extensions: { code: codigo } }] } });
    expect(listarPedidos).not.toHaveBeenCalled();
  },
);

test.each(['anónimo', 'CLIENTE', 'MOZO'])(
  'V30 CA-6: rechaza la mutación cambiarEstadoPedido antes de acceder al servicio para %s',
  async rol => {
    cambiarEstadoGraphQL.mockClear();
    const codigo = rol === 'anónimo' ? 'UNAUTHENTICATED' : 'FORBIDDEN';
    const mutacion = await servidor.executeOperation(
      { query: 'mutation Cambiar($id: ID!, $estado: EstadoPedido!) { cambiarEstadoPedido(id: $id, estado: $estado) { id estado } }',
        variables: { id: '44', estado: 'ENTREGADO' } },
      { contextValue: contexto(rol) },
    );
    expect(mutacion.body).toMatchObject({ kind: 'single', singleResult: { errors: [{ extensions: { code: codigo } }] } });
    expect(cambiarEstadoGraphQL).not.toHaveBeenCalled();
  },
);
