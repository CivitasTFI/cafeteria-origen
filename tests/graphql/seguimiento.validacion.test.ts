import { expect, test } from 'vitest';

test('CA-4: idMalformadoDevuelveBadUserInput con el formato y rango compartidos', async () => {
  const rutaModuloIds = '../../src/graphql/validaciones/ids.js';
  const modulo = await import(rutaModuloIds).catch(() => undefined);
  const esquema = (modulo as unknown as Record<string, unknown> | undefined)?.esquemaIdPedido;

  expect(esquema).toBeDefined();
  if (typeof esquema !== 'object' || esquema === null || !('safeParse' in esquema) || typeof esquema.safeParse !== 'function') return;

  const validar = esquema.safeParse as (entrada: unknown) => { success: boolean; data?: unknown };
  expect(validar('1')).toMatchObject({ success: true, data: 1 });
  expect(validar('2147483647')).toMatchObject({ success: true, data: 2_147_483_647 });

  for (const id of ['', '0', '-1', '1.0', ' 1', '1e2', 'texto', '2147483648']) {
    expect(validar(id), `el ID ${JSON.stringify(id)} debe rechazarse`).toMatchObject({ success: false });
  }
});
