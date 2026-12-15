import { ApolloServer } from '@apollo/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { QueryResult } from 'pg';
import type { QueryResultRow } from 'pg';

import * as db from '../../src/db';
import { crearLoaders } from '../../src/graphql/loaders';
import type { Pedido } from '../../src/tipos';

const typeDefs = `
  type Query {
    pedidoSinItems: Pedido!
    pedidoA: Pedido!
    pedidoB: Pedido!
  }
  type Pedido {
    id: ID!
    items: [ItemPedido!]!
  }
  type ItemPedido {
    cantidad: Int!
    subtotal: Int!
  }
`;

function pedidoSinItemsEmbebidos(id: number): Pedido {
  return {
    id,
    mesa: null,
    mesa_id: 3,
    cliente: null,
    estado: 'abierto',
    total: 100,
    creado_en: new Date('2026-01-01T12:00:00.000Z'),
  };
}

function filasItemsParaPedidos(ids: readonly number[]) {
  const filas = ids.flatMap(pedidoId => [
    {
      id: pedidoId * 10,
      pedido_id: pedidoId,
      producto_id: 12,
      cantidad: 2,
      precio_unitario: 50,
      subtotal: 100,
      producto_nombre: 'Café',
    },
  ]);
  return { rows: filas };
}

function contextoConLoaders(loaders = crearLoaders()) {
  return {
    loaders,
    usuario: null,
    req: { headers: {}, get: () => undefined },
    res: { set: vi.fn(), cookie: vi.fn(), clearCookie: vi.fn() },
  };
}

async function montarServidorPedidosPrueba() {
  const { resolversCamposPedido } = await import('../../src/graphql/resolvers/pedidos.js');
  const resolvers = {
    Query: {
      pedidoSinItems: () => pedidoSinItemsEmbebidos(10),
      pedidoA: () => pedidoSinItemsEmbebidos(10),
      pedidoB: () => pedidoSinItemsEmbebidos(11),
    },
    Pedido: { items: resolversCamposPedido.Pedido.items },
    ItemPedido: { subtotal: resolversCamposPedido.ItemPedido.subtotal },
  };
  const servidor = new ApolloServer({ typeDefs, resolvers });
  await servidor.start();
  return servidor;
}

describe('011 lecturas sin N+1 — fase A', () => {
  beforeEach(() => {
    vi.spyOn(db, 'query').mockImplementation(async (sql: string, parametros?: unknown[]): Promise<QueryResult<QueryResultRow>> => {
      const texto = String(sql);
      if (texto.includes('pedido_items') && texto.includes('ANY')) {
        const ids = (parametros?.[0] as number[]) ?? [];
        return { rows: filasItemsParaPedidos(ids).rows, command: 'SELECT', rowCount: 0, oid: 0, fields: [] };
      }
      if (texto.includes('productos') && texto.includes('ANY')) {
        return { rows: [], command: 'SELECT', rowCount: 0, oid: 0, fields: [] };
      }
      if (texto.includes('mesas') && texto.includes('ANY')) {
        return { rows: [], command: 'SELECT', rowCount: 0, oid: 0, fields: [] };
      }
      return { rows: [], command: 'SELECT', rowCount: 0, oid: 0, fields: [] };
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('011 CA-4 · Pedido.items usa itemsPorPedidoId con padre sin items', async () => {
    const servidor = await montarServidorPedidosPrueba();
    try {
      const respuesta = await servidor.executeOperation(
        { query: '{ pedidoSinItems { items { cantidad subtotal } } }' },
        { contextValue: contextoConLoaders() },
      );
      if (respuesta.body.kind !== 'single') throw new Error('Se esperaba un resultado único.');
      expect(respuesta.body.singleResult.errors).toBeUndefined();
      expect((respuesta.body.singleResult.data as { pedidoSinItems: { items: { cantidad: number; subtotal: number }[] } })?.pedidoSinItems.items).toEqual([
        { cantidad: 2, subtotal: 100 },
      ]);
      const consultasItems = vi.mocked(db.query).mock.calls.filter(([sql]) =>
        String(sql).includes('pedido_items'),
      );
      expect(consultasItems.length).toBeGreaterThan(0);
      expect(String(consultasItems[0]?.[0])).toContain('ANY');
    } finally {
      await servidor.stop();
    }
  });

  test('011 CA-4 · dos pedidos sin items comparten un solo lote de items', async () => {
    const servidor = await montarServidorPedidosPrueba();
    try {
      const respuesta = await servidor.executeOperation(
        { query: '{ pedidoA { items { cantidad } } pedidoB { items { cantidad } } }' },
        { contextValue: contextoConLoaders() },
      );
      if (respuesta.body.kind !== 'single') throw new Error('Se esperaba un resultado único.');
      expect(respuesta.body.singleResult.errors).toBeUndefined();
      expect(respuesta.body.singleResult.data).toEqual({
        pedidoA: { items: [{ cantidad: 2 }] },
        pedidoB: { items: [{ cantidad: 2 }] },
      });

      const consultasItems = vi.mocked(db.query).mock.calls.filter(([sql]) =>
        String(sql).includes('pedido_items'),
      );
      expect(consultasItems).toHaveLength(1);
      const parametros = consultasItems[0]?.[1] as unknown[] | undefined;
      const ids = parametros?.[0] as number[];
      expect(ids.sort((a, b) => a - b)).toEqual([10, 11]);
    } finally {
      await servidor.stop();
    }
  });

  test('011 CA-4 · P-13 no trata undefined como items embebidos', async () => {
    const loaders = crearLoaders();
    const espiaItems = vi.spyOn(loaders.itemsPorPedidoId, 'load');
    const servidor = await montarServidorPedidosPrueba();
    try {
      await servidor.executeOperation(
        { query: '{ pedidoSinItems { items { cantidad } } }' },
        { contextValue: contextoConLoaders(loaders) },
      );
      expect(espiaItems).toHaveBeenCalledExactlyOnceWith(10);
    } finally {
      await servidor.stop();
    }
  });

  test('011 CA-5 · producto y mesa lotifican con varios ítems', async () => {
    const typeDefsCa5 = `
      type Query {
        pedidoRelaciones: Pedido!
      }
      type Pedido {
        id: ID!
        mesa: Mesa
        items: [ItemPedido!]!
      }
      type Mesa {
        numero: Int!
      }
      type ItemPedido {
        producto_id: Int!
        producto: Producto!
      }
      type Producto {
        id: ID!
        precio: Int!
      }
    `;
    const { resolversCamposPedido } = await import('../../src/graphql/resolvers/pedidos.js');
    const items = [
      { id: 1, pedido_id: 20, producto_id: 12, cantidad: 1, precio_unitario: 10, subtotal: 10, producto_nombre: 'A' },
      { id: 2, pedido_id: 20, producto_id: 12, cantidad: 1, precio_unitario: 10, subtotal: 10, producto_nombre: 'A' },
      { id: 3, pedido_id: 20, producto_id: 15, cantidad: 1, precio_unitario: 10, subtotal: 10, producto_nombre: 'B' },
    ];
    const resolvers = {
      Query: {
        pedidoRelaciones: () => ({
          ...pedidoSinItemsEmbebidos(20),
          mesa_id: 3,
          items,
        }),
      },
      Pedido: {
        items: resolversCamposPedido.Pedido.items,
        mesa: resolversCamposPedido.Pedido.mesa,
      },
      ItemPedido: {
        producto: resolversCamposPedido.ItemPedido.producto,
      },
      Producto: {
        id: (p: { id: number }) => String(p.id),
        precio: (p: { precio: number }) => p.precio,
      },
      Mesa: {
        numero: (m: { numero: number }) => m.numero,
      },
    };
    vi.mocked(db.query).mockImplementation(async (sql: string, parametros?: unknown[]): Promise<QueryResult<QueryResultRow>> => {
      const texto = String(sql);
      if (texto.includes('pedido_items')) {
        return { rows: items, command: 'SELECT', rowCount: items.length, oid: 0, fields: [] };
      }
      if (texto.includes('FROM productos') && texto.includes('ANY')) {
        return {
          rows: [
            {
              id: 12,
              nombre: 'P12',
              tipo: 'espresso',
              variedad: 'Colombia',
              tamano: 'Pocillo',
              gramos: 18,
              precio_base: '2500',
              precio_por_gramo: '180',
              descripcion: 'x',
              activo: true,
            },
            {
              id: 15,
              nombre: 'P15',
              tipo: 'pasteleria',
              variedad: null,
              tamano: null,
              gramos: null,
              precio_base: '500',
              precio_por_gramo: '0',
              descripcion: 'y',
              activo: true,
            },
          ],
          command: 'SELECT',
          rowCount: 2,
          oid: 0,
          fields: [],
        };
      }
      if (texto.includes('mesas') && texto.includes('ANY')) {
        return { rows: [{ numero: 3 }], command: 'SELECT', rowCount: 1, oid: 0, fields: [] };
      }
      return { rows: [], command: 'SELECT', rowCount: 0, oid: 0, fields: [] };
    });

    const servidor = new ApolloServer({ typeDefs: typeDefsCa5, resolvers });
    await servidor.start();
    try {
      const respuesta = await servidor.executeOperation(
        { query: '{ pedidoRelaciones { mesa { numero } items { producto { id precio } } } }' },
        { contextValue: contextoConLoaders() },
      );
      if (respuesta.body.kind !== 'single') throw new Error('Se esperaba un resultado único.');
      expect(respuesta.body.singleResult.errors).toBeUndefined();
      const consultasProducto = vi.mocked(db.query).mock.calls.filter(([sql]) =>
        String(sql).includes('FROM productos'),
      );
      const consultasMesa = vi.mocked(db.query).mock.calls.filter(([sql]) =>
        String(sql).includes('mesas') && String(sql).includes('ANY'),
      );
      expect(consultasProducto.length).toBe(1);
      expect(consultasMesa.length).toBe(1);
      expect(consultasProducto.length).toBeLessThan(items.length);
      expect(consultasMesa.length).toBeLessThan(items.length);
    } finally {
      await servidor.stop();
    }
  });
});