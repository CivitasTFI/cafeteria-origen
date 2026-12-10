import { ApolloServer } from '@apollo/server';
import { expect, test, vi } from 'vitest';

const typeDefs = `
  type Query { estado: String! }
  type Mutation { crearPedido(input: NuevoPedidoInput!): Pedido! }
  input ItemPedidoInput { productoId: ID!, cantidad: Int! }
  input NuevoPedidoInput { mesaId: Int, cliente: String, items: [ItemPedidoInput!]! }
  type Mesa { id: ID!, numero: Int! }
  type Producto { id: ID! }
  type ItemPedido { producto: Producto!, cantidad: Int!, subtotal: Int! }
  type Pedido { id: ID!, mesa: Mesa, estado: String!, items: [ItemPedido!]!, total: Int!, creadoEn: String! }
`;
const mutation = 'mutation Crear($input: NuevoPedidoInput!) { crearPedido(input: $input) { id estado total } }';
const entrada = { items: [{ productoId: '12', cantidad: 1 }] };
const { servicio } = vi.hoisted(() => ({
  servicio: vi.fn(async () => ({ id: '44', estado: 'abierto', total: 5740 })),
}));

vi.mock('../../src/services/pedidos.service', () => ({ crear: servicio }));

const roles = [
  ['anónimo', null],
  ['cliente', { id: 2, username: 'cliente-test', nombre: 'Cliente', rol: 'cliente' }],
  ['barista', { id: 3, username: 'barista-test', nombre: 'Barista', rol: 'barista' }],
  ['admin', { id: 1, username: 'admin-test', nombre: 'Admin', rol: 'admin' }],
] as const;

test.each(roles)('CA-2: permite crear retiro sin guardia de sesión para contexto %s con executeOperation', async (_nombre, usuario) => {
  const { resolversCamposPedido, resolversPedidos } = await import('../../src/graphql/resolvers/pedidos.js');
  const servidor = new ApolloServer({ typeDefs, resolvers: [resolversPedidos, resolversCamposPedido] });
  await servidor.start();
  servicio.mockClear();
  try {
    const respuesta = await servidor.executeOperation(
      { query: mutation, variables: { input: entrada } },
      { contextValue: { usuario, req: { headers: {}, get: () => undefined }, res: { set: vi.fn(), cookie: vi.fn(), clearCookie: vi.fn() } } },
    );
    expect(respuesta.body).toMatchObject({
      kind: 'single',
      singleResult: { data: { crearPedido: { estado: 'PENDIENTE', total: 5740 } }, errors: undefined },
    });
    expect(servicio).toHaveBeenCalledOnce();
  } finally {
    await servidor.stop();
  }
});

test('CA-5: rechaza límites inválidos con BAD_USER_INPUT antes de invocar el servicio', async () => {
  const { resolversCamposPedido, resolversPedidos } = await import('../../src/graphql/resolvers/pedidos.js');
  const servidor = new ApolloServer({ typeDefs, resolvers: [resolversPedidos, resolversCamposPedido] });
  await servidor.start();
  servicio.mockClear();
  try {
    for (const input of [
      { items: [] },
      { items: Array.from({ length: 21 }, () => ({ productoId: '12', cantidad: 1 })) },
      { items: [{ productoId: '12', cantidad: 0 }] },
      { items: [{ productoId: '12', cantidad: 1.5 }] },
      { items: [{ productoId: '12', cantidad: 21 }] },
      { items: [{ productoId: '12', cantidad: 1 }], cliente: ' A ' },
    ]) {
      const respuesta = await servidor.executeOperation(
        { query: mutation, variables: { input } },
        { contextValue: { usuario: null, req: { headers: {}, get: () => undefined }, res: { set: vi.fn(), cookie: vi.fn(), clearCookie: vi.fn() } } },
      );
      if (respuesta.body.kind !== 'single') throw new Error('executeOperation debe devolver un resultado único.');
      const resultado = respuesta.body.singleResult;
      expect(respuesta.body).toMatchObject({
        kind: 'single',
        singleResult: { errors: [{ extensions: { code: 'BAD_USER_INPUT' } }] },
      });
      const cantidad = input.items[0]?.cantidad;
      if (cantidad === 1.5) expect(resultado).not.toHaveProperty('data');
      else expect(resultado.data).toBeNull();
    }
    expect(servicio).not.toHaveBeenCalled();
  } finally {
    await servidor.stop();
  }
});
