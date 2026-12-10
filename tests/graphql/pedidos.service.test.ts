import { beforeEach, expect, test, vi } from 'vitest';

const queryConexion = vi.hoisted(() => vi.fn());
const queryPool = vi.hoisted(() => vi.fn());
const releaseConexion = vi.hoisted(() => vi.fn());

vi.mock('../../src/db', () => ({
  pool: {
    connect: vi.fn(async () => ({ query: queryConexion, release: releaseConexion })),
  },
  query: queryPool,
}));

import { crear } from '../../src/services/pedidos.service';
import { calcularPrecio } from '../../src/catalogo';

interface EntradaPedidoGraphQL {
  mesaId?: number;
  mesa?: string;
  cliente?: string;
  items: { productoId: number; cantidad: number }[];
}

const crearPedido = crear as unknown as (entrada: EntradaPedidoGraphQL) => Promise<{
  estado: string;
  total: number | string;
  items: { precio_unitario: number | string; subtotal: number | string }[];
}>;
const crearPedidoRest = crear as unknown as (entrada: {
  mesa: string;
  cliente: string;
  items: { productoId: number; cantidad: number }[];
}) => Promise<unknown>;

const producto = {
  id: 12,
  nombre: 'Espresso Pocillo Colombia',
  tipo: 'espresso' as const,
  variedad: 'Colombia' as const,
  tamano: 'Pocillo',
  gramos: 18,
  precio_base: 2500,
  precio_por_gramo: 180,
  descripcion: 'Fixture de pedidos.',
  activo: true,
};

function configurarPersistencia(opciones: { producto?: typeof producto; fallaItem?: boolean; precio?: number } = {}) {
  const itemsGuardados: unknown[][] = [];
  let totalPedido: unknown;
  queryConexion.mockImplementation(async (sql: string, parametros: unknown[] = []) => {
    if (sql.includes('SELECT') && sql.includes('productos')) {
      return { rows: Object.hasOwn(opciones, 'producto') ? (opciones.producto ? [opciones.producto] : []) : [producto] };
    }
    if (sql.includes('SELECT') && sql.includes('mesas')) return { rows: [{ id: 3, numero: 3 }] };
    if (sql.includes('INSERT INTO pedidos')) {
      totalPedido = parametros.at(-1);
      return { rows: [{ id: 44, estado: 'abierto', total: totalPedido }] };
    }
    if (sql.includes('INSERT INTO pedido_items') && opciones.fallaItem) {
      throw new Error('Falla simulada al persistir un ítem.');
    }
    if (sql.includes('INSERT INTO pedido_items')) itemsGuardados.push(parametros);
    return { rows: [] };
  });

  queryPool.mockImplementation(async (sql: string) => {
    if (sql.includes('FROM pedidos')) return { rows: [{ id: 44, estado: 'abierto', total: totalPedido }] };
    if (sql.includes('FROM pedido_items')) {
      return { rows: itemsGuardados.map(parametros => ({
        precio_unitario: parametros.at(-2),
        subtotal: parametros.at(-1),
      })) };
    }
    return { rows: [] };
  });
}

beforeEach(() => {
  queryConexion.mockReset();
  queryPool.mockReset();
  releaseConexion.mockReset();
  configurarPersistencia();
});

test('CA-1: persiste el estado heredado abierto para proyectar PENDIENTE', async () => {
  await crearPedido({ mesaId: 3, mesa: '3', cliente: 'Ana', items: [{ productoId: producto.id, cantidad: 1 }] });

  const insercionPedido = queryConexion.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO pedidos'));
  expect(insercionPedido?.[0]).toContain("'abierto'");
});

test('CA-3: conserva precio histórico y calcula subtotales con calcularPrecio()', async () => {
  const precioEsperado = calcularPrecio(producto);
  const pedido = await crearPedido({ mesaId: 3, mesa: '3', cliente: 'Ana', items: [{ productoId: producto.id, cantidad: 2 }] });

  expect(queryConexion).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO pedidos'), expect.any(Array));
  expect(queryConexion).toHaveBeenCalledWith(
    expect.stringContaining('INSERT INTO pedido_items'),
    expect.arrayContaining([producto.id, 2, precioEsperado]),
  );
  expect(pedido.items[0]).toMatchObject({ precio_unitario: precioEsperado, subtotal: precioEsperado * 2 });
  expect(pedido.total).toBe(precioEsperado * 2);
});

test('CA-4: revierte pedido e ítems si falla una escritura', async () => {
  configurarPersistencia({ fallaItem: true });

  await expect(crearPedidoRest({ mesa: '3', cliente: 'Ana', items: [
    { productoId: producto.id, cantidad: 1 },
    { productoId: producto.id, cantidad: 2 },
  ] })).rejects.toThrow('Falla simulada');

  expect(queryConexion).toHaveBeenCalledWith('ROLLBACK');
  expect(queryConexion).not.toHaveBeenCalledWith('COMMIT');
  expect(releaseConexion).toHaveBeenCalledOnce();
});

test.each([
  ['mesa inexistente', { mesaId: 999, items: [{ productoId: producto.id, cantidad: 1 }] }],
  ['producto inexistente', { mesaId: 3, items: [{ productoId: 999, cantidad: 1 }] }],
  ['producto inactivo', { mesaId: 3, items: [{ productoId: producto.id, cantidad: 1 }] }],
] as const)('CA-6: rechaza %s con BAD_USER_INPUT y sin filas nuevas', async (caso, entrada) => {
  if (caso === 'producto inexistente') configurarPersistencia({ producto: undefined });
  if (caso === 'producto inactivo') configurarPersistencia({ producto: { ...producto, activo: false } });
  if (caso === 'mesa inexistente') {
    queryConexion.mockImplementation(async (sql: string) => {
      if (sql.includes('mesas')) return { rows: [] };
      return { rows: [producto] };
    });
  }

  await expect(crearPedido({ ...entrada, mesa: '3', cliente: 'Ana' }))
    .rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  expect(queryConexion.mock.calls.some(([sql]) => String(sql).includes('INSERT'))).toBe(false);
});

test('CA-7: rechaza total fuera del rango Int antes de insertar', async () => {
  const precioFueraDeRango = 120_000_000;
  configurarPersistencia({ precio: precioFueraDeRango });
  queryConexion.mockImplementation(async (sql: string) => {
    if (sql.includes('mesas')) return { rows: [{ id: 3, numero: 3 }] };
    if (sql.includes('productos')) return { rows: [{ ...producto, precio_base: precioFueraDeRango }] };
    if (sql.includes('INSERT INTO pedidos')) return { rows: [{ id: 44, estado: 'abierto', total: precioFueraDeRango * 20 }] };
    return { rows: [] };
  });

  await expect(crearPedido({ mesaId: 3, mesa: '3', cliente: 'Ana', items: [{ productoId: producto.id, cantidad: 20 }] }))
    .rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  expect(queryConexion.mock.calls.some(([sql]) => String(sql).includes('INSERT'))).toBe(false);
});
