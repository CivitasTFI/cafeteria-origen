import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Pool, PoolClient } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';

import { crearConteoSql, type ConteoSql } from '../helpers/conteo-sql';
import { sembrarMedicionPedidos } from './lecturas-pedidos.fixtures';
import { montarAplicacion } from './servidor-prueba';
import { cookieSid, limpiarSesion, obtenerTokenCsrf, sembrarSesion } from './helpers/resenas-graphql';

const clave = process.env.DB_PASSWORD;
const host = process.env.DB_HOST ?? '127.0.0.1';
const puerto = Number(process.env.DB_PORT ?? 5432);
const credencialPlaceholder = /reemplazar-por/i;

const operacionMedicion = readFileSync(
  join(fileURLToPath(new URL('.', import.meta.url)), 'operaciones', 'medicion-pedidos.graphql'),
  'utf8',
);

const origen = 'http://127.0.0.1:3000';
const sidBarista = 'lecturas-medicion-barista';
const conteo = crearConteoSql();

const UMBRAL_TABLA_20_PEDIDOS = 40;
const LECTURAS_PRINCIPALES = {
  pedidos: 1,
  pedido_items: 1,
  productos: 1,
  mesas: 1,
} as const;

function describeMedicion() {
  const omitir =
    !clave ||
    credencialPlaceholder.test(clave) ||
    !Number.isInteger(puerto) ||
    puerto < 1 ||
    puerto > 65_535;
  return describe.skipIf(omitir);
}

function itemsConJoinRedundanteAProductos(conteo: ConteoSql): boolean {
  return conteo.consultas().some(
    sql => /\bpedido_items\b/i.test(sql) && /\bJOIN\s+productos\b/i.test(sql),
  );
}

function assertPresupuestoFaseB(conteo: ConteoSql): void {
  expect(conteo.selectsSobreTabla('pedidos')).toBe(LECTURAS_PRINCIPALES.pedidos);
  expect(conteo.selectsSobreTabla('pedido_items')).toBe(LECTURAS_PRINCIPALES.pedido_items);
  expect(conteo.selectsSobreTabla('productos')).toBe(LECTURAS_PRINCIPALES.productos);
  expect(conteo.selectsSobreTabla('mesas')).toBe(LECTURAS_PRINCIPALES.mesas);
  expect(itemsConJoinRedundanteAProductos(conteo)).toBe(false);
  expect(conteo.totalSelects()).toBeLessThanOrEqual(
    LECTURAS_PRINCIPALES.pedidos +
      LECTURAS_PRINCIPALES.pedido_items +
      LECTURAS_PRINCIPALES.productos +
      LECTURAS_PRINCIPALES.mesas +
      2,
  );
}

describeMedicion()('011 lecturas sin N+1 — fase B (PostgreSQL)', () => {
  let pool: Pool;
  let cliente: PoolClient;
  let consultas: MockInstance<typeof import('../../src/db.js').query>;
  let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;
  let cabeceras: Record<string, string>;

  beforeAll(async () => {
    const db = await import('../../src/db.js');
    pool = db.pool;
    try {
      cliente = await pool.connect();
      await cliente.query('BEGIN');
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : String(error);
      throw new Error(
        `No se pudo conectar a PostgreSQL en ${host}:${puerto} (origen_test). Revisá README § Reproducir las pruebas. ${mensaje}`,
      );
    }

    consultas = vi.spyOn(db, 'query').mockImplementation((sql, parametros) => {
      conteo.registrar(String(sql));
      return cliente.query(sql, parametros);
    });
    vi.spyOn(db, 'enTransaccion').mockImplementation(async operar => {
      await cliente.query('SAVEPOINT escritura_medicion');
      try {
        return await operar(cliente);
      } finally {
        await cliente.query('RELEASE SAVEPOINT escritura_medicion');
      }
    });

    aplicacion = await montarAplicacion();
    sembrarSesion(sidBarista, { id: 8, username: 'barista-medicion', nombre: 'Barista medición', rol: 'barista' });
    const cookie = cookieSid(sidBarista);
    const token = await obtenerTokenCsrf(aplicacion.http, cookie);
    cabeceras = { Origin: origen, Cookie: cookie, 'X-CSRF-Token': token };
  });

  beforeEach(() => {
    conteo.reiniciar();
    consultas.mockClear();
  });

  afterAll(async () => {
    try {
      await aplicacion?.cerrar();
      await cliente?.query('ROLLBACK');
    } finally {
      limpiarSesion(sidBarista);
      vi.restoreAllMocks();
      cliente?.release();
    }
  });

  async function consultarMedicion(mesaNumero: number, limit: number) {
    return request(aplicacion.http)
      .post('/graphql')
      .set(cabeceras)
      .send({
        query: operacionMedicion,
        operationName: 'MedicionLecturasPedidos',
        variables: { mesaId: mesaNumero, limit },
      });
  }

  test('011 CA-7b · fixture 1 pedido mide SQL lotificado vía HTTP', async () => {
    const fixture = await sembrarMedicionPedidos(cliente, { cantidadPedidos: 1, itemsPorPedido: 2 });

    const respuesta = await consultarMedicion(fixture.mesaNumero, 50);
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors).toBeUndefined();
    expect(respuesta.body.data.pedidos).toHaveLength(1);
    expect(respuesta.body.data.pedidos[0].items).toHaveLength(2);
    expect(respuesta.body.data.pedidos[0].mesa?.numero).toBe(fixture.mesaNumero);

    expect(conteo.selectsSobreTabla('pedido_items')).toBeLessThan(UMBRAL_TABLA_20_PEDIDOS);
    expect(conteo.selectsSobreTabla('productos')).toBeLessThan(UMBRAL_TABLA_20_PEDIDOS);
    assertPresupuestoFaseB(conteo);
  });

  test('011 CA-8 · fixture 20 pedidos respeta presupuesto SQL', async () => {
    const fixture = await sembrarMedicionPedidos(cliente, { cantidadPedidos: 20, itemsPorPedido: 2 });

    const respuesta = await consultarMedicion(fixture.mesaNumero, 50);
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.errors).toBeUndefined();

    const ids = respuesta.body.data.pedidos.map((pedido: { id: string }) => pedido.id);
    expect(respuesta.body.data.pedidos).toHaveLength(20);
    expect(ids).toEqual(fixture.pedidoIdsEnListado.map(id => String(id)));

    expect(conteo.selectsSobreTabla('pedido_items')).toBeLessThan(UMBRAL_TABLA_20_PEDIDOS);
    expect(conteo.selectsSobreTabla('productos')).toBeLessThan(UMBRAL_TABLA_20_PEDIDOS);
    assertPresupuestoFaseB(conteo);
  });

  test('011 CA-9 · segunda petición HTTP usa loaders nuevos y conserva datos', async () => {
    const fixture = await sembrarMedicionPedidos(cliente, { cantidadPedidos: 20, itemsPorPedido: 2 });

    const primera = await consultarMedicion(fixture.mesaNumero, 50);
    expect(primera.status).toBe(200);
    expect(primera.body.errors).toBeUndefined();
    const cuerpoPrimera = primera.body.data;

    conteo.reiniciar();
    const segunda = await consultarMedicion(fixture.mesaNumero, 50);
    expect(segunda.status).toBe(200);
    expect(segunda.body.errors).toBeUndefined();
    expect(segunda.body.data).toEqual(cuerpoPrimera);

    expect(conteo.selectsSobreTabla('pedido_items')).toBeGreaterThan(0);
    expect(conteo.selectsSobreTabla('productos')).toBeGreaterThan(0);
    assertPresupuestoFaseB(conteo);
  });
});