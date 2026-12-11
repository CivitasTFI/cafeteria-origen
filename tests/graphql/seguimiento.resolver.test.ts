import { readFileSync } from 'node:fs';
import { ApolloServer } from '@apollo/server';
import { beforeEach, expect, test, vi } from 'vitest';

const queryDb = vi.hoisted(() => vi.fn());

vi.mock('../../src/db', () => ({
  query: queryDb,
  pool: { connect: vi.fn() },
}));

import { crearLoaders } from '../../src/graphql/loaders';
import { crearServidorGraphQL } from '../../src/graphql';
import type { ContextoGraphQL } from '../../src/graphql/contexto';
import type { ModuloResolvers } from '../../src/graphql/resolvers';
import type { PedidoItem, Producto, UsuarioSesion } from '../../src/tipos';
import {
  pedidoConMesaSeguimiento,
  pedidosSeguimiento,
  productoActivoSeguimiento,
  productoInactivoSeguimiento,
} from './seguimiento.fixtures';

const typeDefs = readFileSync('src/graphql/schema.graphql', 'utf8');
const consultaDetalle = `query Seguimiento($id: ID!) {
  pedido(id: $id) {
    id estado creadoEn total cliente
    mesa { id numero }
    items { cantidad subtotal producto { id nombre descripcion tipo } }
  }
}`;

const resolverRaizDePrueba: ModuloResolvers = {
  Query: {
    pedido: (_padre, { id }) => pedidosSeguimiento[id] ?? null,
  },
};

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
    if (sql.includes('FROM pedido_items')) {
      return { rows: pedidoConMesaSeguimiento.items };
    }
    return { rows: [] };
  });
}

function crearContexto(usuario: UsuarioSesion | null = null): ContextoGraphQL {
  return {
    usuario,
    loaders: crearLoaders(),
    req: { headers: {}, get: () => undefined },
    res: {
      set: vi.fn<ContextoGraphQL['res']['set']>(),
      cookie: vi.fn<ContextoGraphQL['res']['cookie']>(),
      clearCookie: vi.fn<ContextoGraphQL['res']['clearCookie']>(),
    },
  };
}

async function ejecutar(servidor: Awaited<ReturnType<typeof crearServidorGraphQL>>['servidor'], id = '44', usuario: UsuarioSesion | null = null) {
  const respuesta = await servidor.executeOperation(
    { query: consultaDetalle, variables: { id } },
    { contextValue: crearContexto(usuario) },
  );
  if (respuesta.body.kind !== 'single') throw new Error('Se esperaba una respuesta GraphQL individual.');
  return respuesta.body.singleResult;
}

beforeEach(() => {
  queryDb.mockReset();
  configurarLecturas();
});

test('CA-1: consultaPublicaDevuelveResumenCompleto con executeOperation y contexto anónimo', async () => {
  const { resolversCamposPedido, resolversPedidos } = await import('../../src/graphql/resolvers/pedidos.js');
  const servidor = new ApolloServer({ typeDefs, resolvers: [resolversPedidos, resolversCamposPedido] });
  await servidor.start();
  try {
    const respuesta = await servidor.executeOperation(
      { query: consultaDetalle, variables: { id: '44' } },
      { contextValue: crearContexto() },
    );
    if (respuesta.body.kind !== 'single') throw new Error('Se esperaba una respuesta GraphQL individual.');

    expect(respuesta.body.singleResult).toMatchObject({
      data: {
        pedido: {
          id: '44', estado: 'PENDIENTE', creadoEn: '2026-12-10T12:30:00.000Z', total: 19_720,
          mesa: { id: '3', numero: 3 },
          items: [
            { cantidad: 2, subtotal: 14_720, producto: { id: '11', nombre: productoActivoSeguimiento.nombre } },
            { cantidad: 2, subtotal: 5000, producto: { id: '12', nombre: productoInactivoSeguimiento.nombre } },
          ],
        },
      },
    });
    expect(respuesta.body.singleResult.errors).toBeUndefined();
  } finally {
    await servidor.stop();
  }
});

test('CA-2: detalleDevuelveMesaOPedidoParaRetirar', async () => {
  const { servidor } = await crearServidorGraphQL({ modulos: [resolverRaizDePrueba] });
  try {
    const mesa = await ejecutar(servidor, '44');
    const retiro = await ejecutar(servidor, '45');

    expect(mesa.data?.pedido).toMatchObject({ mesa: { id: '3', numero: 3 } });
    expect(retiro).toMatchObject({ data: { pedido: { id: '45', mesa: null } } });
    expect(retiro.errors).toBeUndefined();
  } finally {
    await servidor.stop();
  }
});


test('CA-3: itemsConservanProductoCantidadSubtotalYOrdenHistorico', async () => {
  const { servidor } = await crearServidorGraphQL({ modulos: [resolverRaizDePrueba] });
  try {
    const respuesta = await ejecutar(servidor);

    expect(respuesta).toMatchObject({
      data: { pedido: { items: [
        { cantidad: 2, subtotal: 14_720, producto: { id: '11', nombre: productoActivoSeguimiento.nombre } },
        { cantidad: 2, subtotal: 5000, producto: { id: '12', nombre: productoInactivoSeguimiento.nombre } },
      ] } },
    });
    expect(respuesta.errors).toBeUndefined();
  } finally {
    await servidor.stop();
  }
});

test('CA-4: idValidoInexistenteDevuelveNullYNotFound', async () => {
  const { servidor } = await crearServidorGraphQL({ modulos: [resolverRaizDePrueba] });
  try {
    const respuesta = await ejecutar(servidor, '2147483647');
    expect(respuesta).toMatchObject({ data: { pedido: null }, errors: [{ extensions: { code: 'NOT_FOUND' } }] });
  } finally {
    await servidor.stop();
  }
});

const casosDeRol: readonly { nombre: string; usuario: UsuarioSesion | null; codigo?: string }[] = [
  { nombre: 'anónimo', usuario: null, codigo: 'UNAUTHENTICATED' },
  { nombre: 'CLIENTE', usuario: { id: 2, username: 'cliente-test', nombre: 'Cliente', rol: 'cliente' }, codigo: 'FORBIDDEN' },
  { nombre: 'BARISTA', usuario: { id: 3, username: 'barista-test', nombre: 'Barista', rol: 'barista' }, codigo: 'FORBIDDEN' },
  { nombre: 'MOZO', usuario: { id: 4, username: 'mozo-test', nombre: 'Mozo', rol: 'mozo' }, codigo: 'FORBIDDEN' },
  { nombre: 'ADMIN', usuario: { id: 1, username: 'admin-test', nombre: 'Admin', rol: 'admin' } },
];

test.each(casosDeRol)('CA-5: clienteProtegidoRespetaRolesYSoloAnulaElCampo para $nombre', async ({ usuario, codigo }) => {
  const { servidor } = await crearServidorGraphQL({ modulos: [resolverRaizDePrueba] });
  try {
    const respuesta = await ejecutar(servidor, '44', usuario);
    if (codigo) {
      expect(respuesta).toMatchObject({
        data: { pedido: { id: '44', cliente: null, total: 19_720 } },
        errors: [{ path: ['pedido', 'cliente'], extensions: { code: codigo } }],
      });
    } else {
      expect(respuesta).toMatchObject({ data: { pedido: { id: '44', cliente: 'Ana Prueba', total: 19_720 } } });
      expect(respuesta.errors).toBeUndefined();
    }
  } finally {
    await servidor.stop();
  }
});

test('RF-007: loadersSonPorPeticionYConservanOrden', async () => {
  const items = pedidoConMesaSeguimiento.items as PedidoItem[];
  queryDb.mockImplementation(async (sql: string, parametros: unknown[] = []) => {
    if (sql.includes('FROM pedido_items')) {
      const ids = parametros[0] as number[];
      return { rows: items.filter(item => ids.includes(item.pedido_id)) };
    }
    if (sql.includes('FROM productos')) {
      return { rows: filasPorId(parametros[0], [productoActivoSeguimiento, productoInactivoSeguimiento]) as Producto[] };
    }
    return { rows: [] };
  });

  const primeraPeticion = crearLoaders();
  const segundaPeticion = crearLoaders();
  const grupos = await primeraPeticion.itemsPorPedidoId.loadMany([45, 44, 999]);
  const productos = await primeraPeticion.productoPorId.loadMany([12, 999, 11]);
  await segundaPeticion.productoPorId.load(12);

  expect(grupos.map(grupo => Array.isArray(grupo) ? grupo.map(item => item.id) : grupo)).toEqual([[], [801, 802], []]);
  expect(productos).toMatchObject([productoInactivoSeguimiento, null, productoActivoSeguimiento]);
  expect(primeraPeticion.productoPorId).not.toBe(segundaPeticion.productoPorId);
  expect(queryDb.mock.calls.filter(([sql]) => String(sql).includes('FROM productos'))).toHaveLength(2);
  expect(queryDb.mock.calls.find(([sql]) => String(sql).includes('FROM pedido_items'))?.[0])
    .toContain('ORDER BY pi.pedido_id, pi.id');
});

test('RF-008: errorInesperadoSeEnmascaraSinExponerDetalles y conserva campos públicos', async () => {
  const detalleInterno = 'SELECT secreto FROM pedidos_private';
  queryDb.mockImplementation(async (sql: string) => {
    if (sql.includes('FROM mesas')) throw new Error(detalleInterno);
    if (sql.includes('FROM productos')) return { rows: [productoActivoSeguimiento, productoInactivoSeguimiento] };
    return { rows: [] };
  });
  const { servidor } = await crearServidorGraphQL({ modulos: [resolverRaizDePrueba] });
  try {
    const respuesta = await ejecutar(servidor);
    expect(respuesta).toMatchObject({
      data: { pedido: { id: '44', total: 19_720, mesa: null } },
      errors: [{ path: ['pedido', 'mesa'], message: 'Error interno.', extensions: { code: 'INTERNAL_SERVER_ERROR' } }],
    });
    expect(JSON.stringify(respuesta)).not.toContain(detalleInterno);
  } finally {
    await servidor.stop();
  }
});
