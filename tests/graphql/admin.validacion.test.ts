import { describe, expect, test } from 'vitest';

interface AdminValidaciones {
  usuariosPaginacionSchema: { parse: (value: unknown) => unknown; safeParse: (value: unknown) => { success: boolean } };
  reporteAdminSchema: { parse: (value: unknown) => unknown; safeParse: (value: unknown) => { success: boolean } };
  hostConexionSchema: { parse: (value: unknown) => unknown; safeParse: (value: unknown) => { success: boolean } };
  presentarUsuario: (value: { id: number; username: string; nombre: string | null; rol: string }) => { nombre: string };
}
async function cargarValidaciones(): Promise<AdminValidaciones | undefined> {
  try {
    const modulo: unknown = await import('../../src/graphql/validaciones/' + 'admin');
    return modulo as AdminValidaciones;
  } catch {
    return undefined;
  }
}

describe('validaciones administrativas RED', () => {
  test('usuarios: listado paginado, orden estable y nombre visible por defecto', async () => {
    const admin = await cargarValidaciones();
    expect(admin, 'CA-1 requiere el módulo de validaciones administrativas').toBeDefined();
    if (!admin) return;
    expect(admin).toHaveProperty('usuariosPaginacionSchema');
    expect(admin).toHaveProperty('presentarUsuario');
    expect(admin.usuariosPaginacionSchema.parse({ limit: 20, offset: 0 })).toEqual({ limit: 20, offset: 0 });
    expect(admin.usuariosPaginacionSchema.safeParse({ limit: 51, offset: 0 }).success).toBe(false);
    expect(admin.usuariosPaginacionSchema.safeParse({ limit: 20, offset: -1 }).success).toBe(false);
    expect(admin.presentarUsuario({ id: 1, username: 'ana', nombre: null, rol: 'cliente' }).nombre).toBe('ana');
  });

  test('CA-7: fechas ISO 8601 con zona horaria y extremos opcionales', async () => {
    const admin = await cargarValidaciones();
    expect(admin, 'CA-7 requiere el módulo de validaciones administrativas').toBeDefined();
    if (!admin) return;
    expect(admin.reporteAdminSchema.parse({ desde: undefined, hasta: '2026-01-01T00:00:00Z', limit: 20, offset: 0 })).toMatchObject({ hasta: '2026-01-01T00:00:00Z' });
    expect(admin.reporteAdminSchema.safeParse({ desde: '2026-01-01', limit: 20, offset: 0 }).success).toBe(false);
  });

  test('CA-8: origen, fecha y paginación inválidos', async () => {
    const admin = await cargarValidaciones();
    expect(admin, 'CA-8 requiere el módulo de validaciones administrativas').toBeDefined();
    if (!admin) return;
    for (const input of [
      { origen: 'inexistente', limit: 20, offset: 0 },
      { desde: 'no-es-fecha', limit: 20, offset: 0 },
      { limit: 0, offset: 0 },
      { limit: 20, offset: -1 },
    ]) expect(admin.reporteAdminSchema.safeParse(input).success).toBe(false);
  });

  test('CA-11: sólo admite 127.0.0.1 y ::1', async () => {
    const admin = await cargarValidaciones();
    expect(admin, 'CA-11 requiere el módulo de validaciones administrativas').toBeDefined();
    if (!admin) return;
    expect(admin.hostConexionSchema.parse('127.0.0.1')).toBe('127.0.0.1');
    expect(admin.hostConexionSchema.parse('::1')).toBe('::1');
    expect(admin.hostConexionSchema.safeParse('localhost').success).toBe(false);
  });

  test('CA-11: rechaza valores mal formados', async () => {
    const admin = await cargarValidaciones();
    expect(admin, 'CA-11 requiere el módulo de validaciones administrativas').toBeDefined();
    if (!admin) return;
    for (const host of ['', '::ffff:127.0.0.1', '127.0.0.1;id', '8.8.8.8']) {
      expect(admin.hostConexionSchema.safeParse(host).success).toBe(false);
    }
  });
});
