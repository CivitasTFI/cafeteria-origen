import { expect, test, vi } from 'vitest';

const items = (cantidad: number) => Array.from({ length: cantidad }, () => ({ productoId: '12', cantidad: 1 }));

test('CA-5: rechaza límites de lista, cantidad y cliente con BAD_USER_INPUT antes del servicio', async () => {
  const servicio = vi.fn();
  const { esquemaNuevoPedido } = await import('../../src/graphql/validaciones/pedidos.js');
  const { validarEntrada } = await import('../../src/graphql/errores.js');
  const mensaje = 'La entrada del pedido no es válida.';
  const validar = (entrada: unknown) => validarEntrada(esquemaNuevoPedido, entrada, mensaje);

  for (const entrada of [
    { items: [] },
    { items: items(21) },
    { items: [{ productoId: '12', cantidad: 0 }] },
    { items: [{ productoId: '12', cantidad: 1.5 }] },
    { items: [{ productoId: '12', cantidad: 21 }] },
    { items: items(1), cliente: ' A ' },
    { items: items(1), cliente: ` ${'A'.repeat(41)} ` },
  ]) {
    expect(() => validar(entrada)).toThrow(expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT' } }));
  }

  expect(validar({ items: items(1) })).toBeTruthy();
  expect(validar({ items: items(20) })).toBeTruthy();
  expect(validar({ items: [{ productoId: '12', cantidad: 20 }], cliente: ' AB ' })).toBeTruthy();
  expect(validar({ items: items(1), cliente: 'A'.repeat(40) })).toBeTruthy();
  expect(servicio).not.toHaveBeenCalled();
});
