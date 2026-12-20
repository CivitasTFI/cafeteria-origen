import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest';

import { crearConteoSql } from '../helpers/conteo-sql';
import { montarAplicacion } from './servidor-prueba';
import { limpiarSesion, sembrarSesion } from './helpers/resenas-graphql';

const host = process.env.DB_HOST ?? '127.0.0.1';
const puerto = Number(process.env.DB_PORT ?? 5432);
const clave = process.env.DB_PASSWORD;
const etiqueta = randomUUID();
const consulta = `query ReporteAdminNMasUno($desde: String, $hasta: String) {
  reportePorOrigen(desde: $desde, hasta: $hasta) {
    origen unidades facturado productos(limit: 20, offset: 0) { nombre unidades facturado }
  }
}`;
const conteo = crearConteoSql();
const sid = `admin-reporte-${etiqueta}`;

describe.skipIf(!clave)('CA-6 PostgreSQL', () => {
  let pool: Pool;
  let cliente: PoolClient;
  let consultas: MockInstance<typeof import('../../src/db.js').query>;
  let app: Awaited<ReturnType<typeof montarAplicacion>>;
  let origenIds: string[];

  beforeAll(async () => {
    const db = await import('../../src/db.js');
    pool = db.pool;
    cliente = await pool.connect();
    await cliente.query('BEGIN');
    const productos = await Promise.all(['Colombia', 'Brasil', null].map(async (variedad, indice) => {
      const { rows: [fila] } = await cliente.query<{ id: number }>(
        `INSERT INTO productos (nombre, tipo, variedad, tamano, gramos, precio_base, precio_por_gramo, descripcion, activo)
         VALUES ($1, $2, $3, $4, $5, 100, 10, $6, TRUE) RETURNING id`,
        [`Reporte ${etiqueta} ${indice}`, variedad === null ? 'pasteleria' : 'espresso', variedad, variedad ? 'Pocillo' : null,
          variedad ? 10 : null, `Fixture reporte ${etiqueta}`],
      );
      return fila.id;
    }));
    origenIds = [];
    for (const [indice, estado] of ['entregado', 'cancelado'].entries()) {
      const { rows: [pedido] } = await cliente.query<{ id: number }>(
        `INSERT INTO pedidos (mesa, estado, total, creado_en) VALUES (NULL, $1, $2, $3) RETURNING id`,
        [estado, indice === 0 ? 200 : 900, new Date(Date.UTC(2026, 4, indice + 1, 12))],
      );
      origenIds.push(String(pedido.id));
      await cliente.query('INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario) VALUES ($1, $2, 2, $3)', [pedido.id, productos[indice], indice === 0 ? 100 : 450]);
      if (indice === 0) await cliente.query('INSERT INTO pedido_items (pedido_id, producto_id, cantidad, precio_unitario) VALUES ($1, $2, 1, 300)', [pedido.id, productos[2]]);
    }
    consultas = vi.spyOn(db, 'query').mockImplementation((sql, parametros) => {
      conteo.registrar(String(sql));
      return cliente.query(sql, parametros);
    });
    app = await montarAplicacion();
    sembrarSesion(sid, { id: 1, username: `admin-${etiqueta}`, nombre: 'Admin prueba', rol: 'admin' });
  });

  beforeEach(() => { conteo.reiniciar(); consultas.mockClear(); });
  afterAll(async () => {
    try {
      await app?.cerrar();
      await cliente?.query('ROLLBACK');
    } finally {
      limpiarSesion(sid);
      vi.restoreAllMocks();
      cliente?.release();
      await pool?.end();
    }
  });

  test('CA-6: detalle de varios orígenes se resuelve por lote sin N+1 y sin compartir caché entre peticiones', async () => {
    const cabeceras = { Origin: 'http://127.0.0.1:3000', Cookie: `sid=${sid}` };
    const variables = { desde: '2026-05-01T00:00:00Z', hasta: '2026-05-03T00:00:00Z' };
    const primera = await request(app.http).post('/graphql').set(cabeceras).send({ query: consulta, operationName: 'ReporteAdminNMasUno', variables });
    expect(primera.status).toBe(200);
    expect(primera.body.errors).toBeUndefined();
    expect(primera.body.data.reportePorOrigen).toHaveLength(3);
    expect(primera.body.data.reportePorOrigen.find((fila: { origen: string }) => fila.origen === 'Sin origen')?.productos).toHaveLength(1);
    expect(conteo.selectsSobreTabla('pedido_items')).toBeLessThanOrEqual(2);
    expect(conteo.totalSelects()).toBeLessThanOrEqual(5);

    const cuerpoPrimera = primera.body.data;
    conteo.reiniciar();
    const segunda = await request(app.http).post('/graphql').set(cabeceras).send({ query: consulta, operationName: 'ReporteAdminNMasUno', variables });
    expect(segunda.status).toBe(200);
    expect(segunda.body.errors).toBeUndefined();
    expect(segunda.body.data).toEqual(cuerpoPrimera);
    expect(conteo.selectsSobreTabla('pedido_items')).toBeGreaterThan(0);
    expect(conteo.totalSelects()).toBeLessThanOrEqual(5);
    expect(origenIds).toHaveLength(2);
  });
});
