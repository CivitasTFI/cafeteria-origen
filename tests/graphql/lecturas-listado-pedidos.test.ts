import { describe, expect, test } from 'vitest';

describe('011 lecturas sin N+1 — fase B · contrato de listado', () => {
  test('expone cargador de relaciones para Query.pedidos (007 + 011)', async () => {
    const modulo = await import('../../src/graphql/lecturas-listado-pedidos.js');
    expect(modulo.cargarPedidosConRelacionesEnLote).toBeTypeOf('function');
  });
});