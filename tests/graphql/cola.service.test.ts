import { beforeEach, expect, test, vi } from 'vitest';

const queryPool = vi.hoisted(() => vi.fn());
const queryConexion = vi.hoisted(() => vi.fn());
const releaseConexion = vi.hoisted(() => vi.fn());

vi.mock('../../src/db', () => ({
  query: queryPool,
  pool: {
    connect: vi.fn(async () => ({ query: queryConexion, release: releaseConexion })),
  },
}));

import * as servicioPedidos from '../../src/services/pedidos.service';
import type { Pedido } from '../../src/tipos';

interface ServicioCola {
  listarPedidos?: (filtros: {
    mesaId?: number;
    estado?: string;
    limit: number;
    offset: number;
  }) => Promise<Pedido[]>;
  cambiarEstadoGraphQL?: (id: number, estado: string) => Promise<Pedido | null>;
}

const servicioCola = servicioPedidos as unknown as ServicioCola;

const pedido: Pedido = {
  id: 44,
  mesa: '3',
  mesa_id: 3,
  cliente: 'Ana Prueba',
  estado: 'abierto',
  total: 7360,
  creado_en: new Date('2026-12-10T12:30:00.000Z'),
};

beforeEach(() => {
  queryPool.mockReset();
  queryConexion.mockReset();
  releaseConexion.mockReset();
  queryPool.mockResolvedValue({ rows: [pedido] });
  queryConexion.mockImplementation(async (sql: string) => {
    if (sql.includes('UPDATE pedidos')) return { rows: [{ ...pedido, estado: 'preparando' }] };
    return { rows: [pedido] };
  });
});

test('CA-1: filtra pedidos antes de paginar y usa SQL parametrizado con orden estable', async () => {
  expect(servicioCola.listarPedidos).toBeTypeOf('function');
  if (!servicioCola.listarPedidos) return;

  const resultado = await servicioCola.listarPedidos({
    estado: 'PENDIENTE',
    mesaId: 3,
    limit: 20,
    offset: 0,
  });

  expect(resultado).toEqual([pedido]);
  expect(queryPool).toHaveBeenCalledOnce();
  const [sql, parametros] = queryPool.mock.calls[0] as [string, unknown[]];
  expect(sql).toMatch(/WHERE/i);
  expect(sql).toMatch(/ORDER BY/i);
  expect(parametros).toEqual(expect.arrayContaining([3, 20, 0]));
  expect(parametros.some(parametro => typeof parametro === 'string')).toBe(true);
  expect(sql).not.toContain('PENDIENTE');
});

test('CA-4, CA-5 y CA-9: cambia el estado dentro de una transacción y libera la conexión', async () => {
  expect(servicioCola.cambiarEstadoGraphQL).toBeTypeOf('function');
  if (!servicioCola.cambiarEstadoGraphQL) return;

  const resultado = await servicioCola.cambiarEstadoGraphQL(44, 'EN_PREPARACION');

  expect(resultado?.estado).toBe('preparando');
  expect(queryConexion).toHaveBeenCalledWith('BEGIN');
  expect(queryConexion.mock.calls.some(([sql]) =>
    String(sql).includes('FOR UPDATE') || (String(sql).includes('UPDATE pedidos') && String(sql).includes('estado')),
  )).toBe(true);
  expect(queryConexion).toHaveBeenCalledWith('COMMIT');
  expect(releaseConexion).toHaveBeenCalledOnce();
});

test('CA-6: rechaza transición inválida sin ejecutar UPDATE', async () => {
  queryConexion.mockImplementation(async () => ({ rows: [{ ...pedido, estado: 'listo' }] }));
  expect(servicioCola.cambiarEstadoGraphQL).toBeTypeOf('function');
  if (!servicioCola.cambiarEstadoGraphQL) return;

  await expect(servicioCola.cambiarEstadoGraphQL(44, 'EN_PREPARACION'))
    .rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  expect(queryConexion.mock.calls.some(([sql]) => String(sql).includes('UPDATE pedidos'))).toBe(false);
  expect(releaseConexion).toHaveBeenCalledOnce();
});

test('CA-7: distingue un pedido inexistente con NOT_FOUND y no ejecuta UPDATE', async () => {
  queryConexion.mockResolvedValue({ rows: [] });
  expect(servicioCola.cambiarEstadoGraphQL).toBeTypeOf('function');
  if (!servicioCola.cambiarEstadoGraphQL) return;

  await expect(servicioCola.cambiarEstadoGraphQL(2_147_483_647, 'EN_PREPARACION'))
    .rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  expect(queryConexion.mock.calls.some(([sql]) => String(sql).includes('UPDATE pedidos'))).toBe(false);
  expect(releaseConexion).toHaveBeenCalledOnce();
});

test('CA-9: permite cancelar sólo el pedido PENDIENTE y no persiste otra transición', async () => {
  queryConexion.mockImplementation(async (sql: string) => {
    if (sql.includes('UPDATE pedidos')) return { rows: [{ ...pedido, estado: 'cancelado' }] };
    return { rows: [{ ...pedido, estado: 'abierto' }] };
  });
  expect(servicioCola.cambiarEstadoGraphQL).toBeTypeOf('function');
  if (!servicioCola.cambiarEstadoGraphQL) return;

  const resultado = await servicioCola.cambiarEstadoGraphQL(44, 'CANCELADO');

  expect(resultado?.estado).toBe('cancelado');
  expect(queryConexion).toHaveBeenCalledWith('COMMIT');
  expect(releaseConexion).toHaveBeenCalledOnce();
});
