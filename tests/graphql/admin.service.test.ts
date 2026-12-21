import { EventEmitter } from 'node:events';
import type { ChildProcess } from 'node:child_process';
import { PassThrough } from 'node:stream';

import { beforeEach, expect, test, vi } from 'vitest';

const spawnMock = vi.hoisted(() => vi.fn());
vi.mock('node:child_process', async importOriginal => {
  const original = await importOriginal<typeof import('node:child_process')>();
  return { ...original, spawn: spawnMock };
});

interface AdminService { probarConexion: (host: string) => Promise<boolean> }
async function cargarServicio(): Promise<AdminService | undefined> {
  try {
    const modulo: unknown = await import('../../src/services/' + 'admin.service');
    return modulo as AdminService;
  } catch {
    return undefined;
  }
}

function crearProceso(): ChildProcess {
  const proceso = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    kill: vi.fn(() => true),
  });
  return proceso as unknown as ChildProcess;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

test('CA-10: host permitido que responde devuelve true', async () => {
  const admin = await cargarServicio();
  expect(admin, 'CA-10 requiere el servicio administrativo de conectividad').toBeDefined();
  if (!admin) return;
  const proceso = crearProceso();
  spawnMock.mockImplementationOnce(() => {
    queueMicrotask(() => proceso.emit('close', 0, null));
    return proceso;
  });
  await expect(admin.probarConexion('127.0.0.1')).resolves.toBe(true);
  const [comando, argumentos, opciones] = spawnMock.mock.calls[0] as [string, string[], { shell: boolean }];
  expect(comando).toBe('ping');
  expect(argumentos.at(-1)).toBe('127.0.0.1');
  expect(argumentos).not.toContain('127.0.0.1 && id');
  expect(opciones.shell).toBe(false);
});

test('CA-10: host permitido sin respuesta devuelve false', async () => {
  const admin = await cargarServicio();
  expect(admin, 'CA-10 requiere el servicio administrativo de conectividad').toBeDefined();
  if (!admin) return;
  const proceso = crearProceso();
  spawnMock.mockImplementationOnce(() => {
    queueMicrotask(() => proceso.emit('close', 1, null));
    return proceso;
  });
  await expect(admin.probarConexion('::1')).resolves.toBe(false);
  expect(spawnMock).toHaveBeenCalledOnce();
});

test('CA-11: host inválido se rechaza antes de ejecutar', async () => {
  const admin = await cargarServicio();
  expect(admin, 'CA-11 requiere el servicio administrativo de conectividad').toBeDefined();
  if (!admin) return;
  await expect(admin.probarConexion('8.8.8.8')).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  expect(spawnMock).not.toHaveBeenCalled();
});

test('CA-10: timeout produce error interno', async () => {
  const admin = await cargarServicio();
  expect(admin, 'CA-10 requiere el servicio administrativo de conectividad').toBeDefined();
  if (!admin) return;
  const proceso = crearProceso();
  spawnMock.mockReturnValueOnce(proceso);
  vi.useFakeTimers();
  const resultado = admin.probarConexion('127.0.0.1');
  const rechazo = expect(resultado).rejects.toMatchObject({ extensions: { code: 'INTERNAL_SERVER_ERROR' } });
  await vi.advanceTimersByTimeAsync(5_001);
  await rechazo;
  expect(proceso.kill).toHaveBeenCalledWith('SIGKILL');
});

test('CA-10: fallo inesperado no se convierte en false', async () => {
  const admin = await cargarServicio();
  expect(admin, 'CA-10 requiere el servicio administrativo de conectividad').toBeDefined();
  if (!admin) return;
  const proceso = crearProceso();
  spawnMock.mockImplementationOnce(() => {
    queueMicrotask(() => proceso.emit('error', new Error('spawn falló')));
    return proceso;
  });
  await expect(admin.probarConexion('::1')).rejects.toThrow();
});
