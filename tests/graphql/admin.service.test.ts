import { beforeEach, expect, test, vi } from 'vitest';

interface AdminService { probarConexion: (host: string) => Promise<boolean> }
async function cargarServicio(): Promise<AdminService | undefined> {
  try {
    const modulo: unknown = await import('../../src/services/' + 'admin.service');
    return modulo as AdminService;
  } catch {
    return undefined;
  }
}

beforeEach(() => vi.clearAllMocks());

test('CA-10: host permitido que responde devuelve true', async () => {
  const admin = await cargarServicio();
  expect(admin, 'CA-10 requiere el servicio administrativo de conectividad').toBeDefined();
  if (!admin) return;
  expect(await admin.probarConexion('127.0.0.1')).toBe(true);
});

test('CA-10: host permitido sin respuesta devuelve false', async () => {
  const admin = await cargarServicio();
  expect(admin, 'CA-10 requiere el servicio administrativo de conectividad').toBeDefined();
  if (!admin) return;
  expect(await admin.probarConexion('::1')).toBe(false);
});

test('CA-11: host inválido se rechaza antes de ejecutar', async () => {
  const admin = await cargarServicio();
  expect(admin, 'CA-11 requiere el servicio administrativo de conectividad').toBeDefined();
  if (!admin) return;
  await expect(admin.probarConexion('8.8.8.8')).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
});

test('CA-10: timeout produce error interno', async () => {
  const admin = await cargarServicio();
  expect(admin, 'CA-10 requiere el servicio administrativo de conectividad').toBeDefined();
  if (!admin) return;
  await expect(admin.probarConexion('127.0.0.1')).rejects.toMatchObject({ extensions: { code: 'INTERNAL_SERVER_ERROR' } });
});

test('CA-10: fallo inesperado no se convierte en false', async () => {
  const admin = await cargarServicio();
  expect(admin, 'CA-10 requiere el servicio administrativo de conectividad').toBeDefined();
  if (!admin) return;
  await expect(admin.probarConexion('::1')).rejects.toThrow();
});
