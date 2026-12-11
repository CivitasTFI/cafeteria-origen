import { beforeEach, expect, test, vi } from 'vitest';

const queryDb = vi.hoisted(() => vi.fn());

vi.mock('../../src/db', () => ({
  query: queryDb,
  pool: { connect: vi.fn() },
}));

import * as servicioPedidos from '../../src/services/pedidos.service';
import { pedidoConMesaSeguimiento } from './seguimiento.fixtures';

beforeEach(() => {
  queryDb.mockReset();
});

test('CA-1: consultaServicioPorIdUsaLecturaParametrizada', async () => {
  queryDb.mockResolvedValue({ rows: [pedidoConMesaSeguimiento] });
  const obtenerPorId = (servicioPedidos as unknown as Record<string, unknown>).obtenerPorId;

  expect(obtenerPorId).toBeTypeOf('function');
  if (typeof obtenerPorId !== 'function') return;

  const pedido = await obtenerPorId('44');

  expect(pedido).toMatchObject({ id: 44, estado: 'abierto', total: 19_720 });
  expect(queryDb).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('WHERE id = $1'), [44]);
});
