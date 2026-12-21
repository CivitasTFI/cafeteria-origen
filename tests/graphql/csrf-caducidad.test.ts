import type { Response } from 'express';
import { expect, test, vi } from 'vitest';

import { obtenerTokenCsrf } from '../../src/middleware/csrf';

test('002 CA-4 · retira un contexto anónimo caducado aunque no se vuelva a presentar', () => {
  vi.useFakeTimers();
  const res = { cookie: vi.fn<Response['cookie']>(), set: vi.fn<Response['set']>() };
  const mitadVigencia = 4 * 60 * 60 * 1000;

  try {
    obtenerTokenCsrf({ headers: {} }, res);
    const contextoCaducado = res.cookie.mock.calls[0][1];
    vi.advanceTimersByTime(mitadVigencia);
    const vigente = obtenerTokenCsrf({ headers: {} }, res);
    const contextoVigente = res.cookie.mock.calls[1][1];

    const borrar = vi.spyOn(Map.prototype, 'delete');
    try {
      vi.advanceTimersByTime(mitadVigencia + 60_000);
      const seRetiro = borrar.mock.calls.some(([clave]) => clave === `anon:${contextoCaducado}`);
      expect.soft(seRetiro).toBe(true);
    } finally {
      borrar.mockRestore();
    }

    const token = obtenerTokenCsrf({ headers: { cookie: `csrf_ctx=${contextoVigente}` } }, res);
    expect(token === vigente).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});
