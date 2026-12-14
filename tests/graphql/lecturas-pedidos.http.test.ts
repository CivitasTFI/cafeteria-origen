import type { QueryResult, QueryResultRow } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

import type { PedidoConItems } from '../../src/tipos';
import { crearConteoSql } from '../helpers/conteo-sql';

const origen = 'http://127.0.0.1:3000';
const mutation = `mutation Crear($input: NuevoPedidoInput!) {
  crearPedido(input: $input) {
    id
    mesa { id numero }
    items {
      cantidad
      subtotal
      producto { id precio }
    }
  }
}`;

const pedidoFixture: PedidoConItems = {
  id: 77,
  mesa: '3',
  mesa_id: 3,
  cliente: null,
  estado: 'abierto',
  total: 200,
  creado_en: new Date('2026-01-01T12:00:00.000Z'),
  items: [
    {
      id: 1,
      pedido_id: 77,
      producto_id: 12,
      cantidad: 2,
      precio_unitario: 50,
      subtotal: 100,
      producto_nombre: 'Café',
    },
    {
      id: 2,
      pedido_id: 77,
      producto_id: 13,
      cantidad: 1,
      precio_unitario: 100,
      subtotal: 100,
      producto_nombre: 'Medialuna',
    },
  ],
};

const conteo = crearConteoSql();

function resultadoQuery<T extends QueryResultRow>(rows: T[]): QueryResult<T> {
  return { rows, command: 'SELECT', rowCount: rows.length, oid: null, fields: [] };
}

vi.mock('../../src/db', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/db')>();
  return {
    ...actual,
    query: vi.fn(async (sql: string) => {
      conteo.registrar(sql);
      const texto = String(sql);
      if (texto.includes('FROM productos') && texto.includes('ANY')) {
        return resultadoQuery([
          {
            id: 12,
            nombre: 'P12',
            tipo: 'espresso',
            variedad: 'Colombia',
            tamano: 'Pocillo',
            gramos: 18,
            precio_base: '2500',
            precio_por_gramo: '180',
            descripcion: 'x',
            activo: true,
          },
          {
            id: 13,
            nombre: 'P13',
            tipo: 'pasteleria',
            variedad: null,
            tamano: null,
            gramos: null,
            precio_base: '500',
            precio_por_gramo: '0',
            descripcion: 'y',
            activo: true,
          },
        ]);
      }
      if (texto.includes('mesas') && texto.includes('ANY')) {
        return resultadoQuery([{ numero: 3 }]);
      }
      return resultadoQuery([]);
    }),
  };
});

vi.mock('../../src/services/pedidos.service', async importOriginal => {
  const actual = await importOriginal<typeof import('../../src/services/pedidos.service')>();
  return {
    ...actual,
    crear: vi.fn(async () => structuredClone(pedidoFixture)),
  };
});

let aplicacion: Awaited<ReturnType<typeof import('./servidor-prueba.js')['montarAplicacion']>> | undefined;

beforeAll(async () => {
  vi.stubEnv('DB_PASSWORD', 'clave-local-solo-para-tests');
  const harness = await import('./servidor-prueba.js');
  aplicacion = await harness.montarAplicacion();
});

afterAll(async () => {
  await aplicacion?.cerrar();
  vi.unstubAllEnvs();
});

async function agenteConToken() {
  const agente = request.agent(aplicacion!.http);
  const tokenRespuesta = await agente.post('/graphql').set('Origin', origen).send({ query: '{ csrfToken }' });
  const token: unknown = tokenRespuesta.body.data?.csrfToken;
  if (typeof token !== 'string') throw new Error('La API debe emitir un token CSRF de test.');
  return { agente, token };
}

test('011 CA-7a · crearPedido lotifica lecturas de producto y mesa', async () => {
  conteo.reiniciar();

  const { agente, token } = await agenteConToken();
  const input = { mesaId: 3, items: [{ productoId: '12', cantidad: 2 }, { productoId: '13', cantidad: 1 }] };
  const respuesta = await agente
    .post('/graphql')
    .set('Origin', origen)
    .set('X-CSRF-Token', token)
    .send({ query: mutation, variables: { input } });

  expect(respuesta.status).toBe(200);
  expect(respuesta.body.errors).toBeUndefined();
  const proyectado = respuesta.body.data?.crearPedido;
  expect(proyectado.mesa).toEqual({ id: '3', numero: 3 });
  expect(proyectado.items).toHaveLength(2);

  const lecturasProducto = conteo.selectsSobreTabla('productos');
  const lecturasMesa = conteo.selectsSobreTabla('mesas');
  expect(lecturasProducto).toBe(1);
  expect(lecturasMesa).toBe(1);
  expect(lecturasProducto).toBeLessThan(proyectado.items.length);
  expect(lecturasMesa).toBeLessThan(proyectado.items.length);
});