import type { QueryResult, QueryResultRow } from 'pg';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import { calcularPrecio } from '../../src/catalogo';
import * as db from '../../src/db';
import { crearLoaders } from '../../src/graphql/loaders';
import type { MesaPersistida, PedidoItem, Producto } from '../../src/tipos';

const productoUno: Producto = {
  id: 1,
  nombre: 'Espresso',
  tipo: 'espresso',
  variedad: 'Colombia',
  tamano: 'Pocillo',
  gramos: 18,
  precio_base: '2500.00',
  precio_por_gramo: '180.00',
  descripcion: 'Fixture',
  activo: true,
};

const productoDos: Producto = {
  ...productoUno,
  id: 2,
  nombre: 'Filtrado',
  activo: false,
};

function resultadoQuery<T extends QueryResultRow>(rows: T[]): QueryResult<T> {
  return { rows, command: 'SELECT', rowCount: rows.length, oid: 0, fields: [] };
}

function sinError<T>(valor: T | Error): T {
  if (valor instanceof Error) throw valor;
  return valor;
}

describe('011 lecturas sin N+1 — loaders fase A', () => {
  beforeEach(() => {
    vi.spyOn(db, 'query').mockImplementation(async (sql: string, parametros?: unknown[]) => {
      const texto = String(sql);
      if (texto.includes('pedido_items') && texto.includes('ANY')) {
        const ids = (parametros?.[0] as number[]) ?? [];
        const filas: PedidoItem[] = [];
        for (const pedidoId of ids) {
          filas.push({
            id: pedidoId * 10 + 1,
            pedido_id: pedidoId,
            producto_id: 12,
            cantidad: 1,
            precio_unitario: 100,
            subtotal: 100,
            producto_nombre: 'Café',
          });
          filas.push({
            id: pedidoId * 10 + 2,
            pedido_id: pedidoId,
            producto_id: 13,
            cantidad: 2,
            precio_unitario: 50,
            subtotal: 100,
            producto_nombre: 'Medialuna',
          });
        }
        filas.sort((a, b) => (a.pedido_id - b.pedido_id) || (a.id - b.id));
        return resultadoQuery(filas);
      }
      if (texto.includes('FROM productos') && texto.includes('ANY')) {
        const ids = (parametros?.[0] as number[]) ?? [];
        const filas = [productoUno, productoDos].filter(p => ids.includes(p.id));
        return resultadoQuery(filas);
      }
      if (texto.includes('mesas') && texto.includes('ANY')) {
        const numeros = (parametros?.[0] as number[]) ?? [];
        const filas: MesaPersistida[] = numeros.filter(n => n === 3 || n === 4).map(numero => ({ numero }));
        return resultadoQuery(filas);
      }
      return resultadoQuery([]);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('011 CA-1 · productoPorId lotifica y preserva orden', async () => {
    const loaders = crearLoaders();
    const brutos = await loaders.productoPorId.loadMany([1, 2, 1, 99]);
    const resultados = brutos.map(sinError);
    const consultasProducto = vi.mocked(db.query).mock.calls.filter(([sql]) =>
      String(sql).includes('productos'),
    );
    expect(consultasProducto).toHaveLength(1);
    expect(String(consultasProducto[0]?.[0])).toContain('ANY');
    const idsLote = consultasProducto[0]?.[1]?.[0] as number[];
    expect(idsLote.sort((a, b) => a - b)).toEqual([1, 2, 99]);
    expect(resultados[0]?.precio).toBe(calcularPrecio(productoUno));
    expect(resultados[1]?.precio).toBe(calcularPrecio(productoDos));
    expect(resultados[2]?.id).toBe(1);
    expect(resultados[3]).toBeNull();
  });

  test('011 CA-2 · items y mesas lotifican con orden de ítems', async () => {
    const loaders = crearLoaders();
    const [itemsBrutos, mesasBrutos] = await Promise.all([
      loaders.itemsPorPedidoId.loadMany([10, 11]),
      loaders.mesaPorNumero.loadMany([3, 4]),
    ]);
    const itemsPorPedido = itemsBrutos.map(sinError);
    const mesas = mesasBrutos.map(sinError);
    const consultasItems = vi.mocked(db.query).mock.calls.filter(([sql]) =>
      String(sql).includes('pedido_items'),
    );
    const consultasMesas = vi.mocked(db.query).mock.calls.filter(([sql]) =>
      String(sql).includes('mesas'),
    );
    expect(consultasItems).toHaveLength(1);
    expect(consultasMesas).toHaveLength(1);
    expect(itemsPorPedido[0]?.map(i => i.id)).toEqual([101, 102]);
    expect(itemsPorPedido[1]?.map(i => i.id)).toEqual([111, 112]);
    expect(itemsPorPedido[0]?.[0]?.subtotal).toBe(100);
    expect(mesas[0]?.numero).toBe(3);
    expect(mesas[1]?.numero).toBe(4);
  });

  test('011 CA-3 · dos contextos no comparten caché', async () => {
    const primero = crearLoaders();
    const segundo = crearLoaders();
    await primero.productoPorId.load(1);
    await segundo.productoPorId.load(1);
    const consultasProducto = vi.mocked(db.query).mock.calls.filter(([sql]) =>
      String(sql).includes('productos'),
    );
    expect(consultasProducto).toHaveLength(2);
  });
});