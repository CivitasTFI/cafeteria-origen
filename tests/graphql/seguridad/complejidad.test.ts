import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';

import config from '../../../src/config';
import { parse } from 'graphql';

import { COSTO_MAXIMO, estimarCostoOperacion, mensajeCostoExcedido as mensajeCostoModulo } from '../../../src/graphql/seguridad/costo.js';
import { montarAplicacion } from '../servidor-prueba';

const mensajeCostoExcedido = mensajeCostoModulo;

export const consultaColaBarra = `query ColaBarra($limit: Int!) {
  pendientes: pedidos(limit: $limit) {
    id estado creadoEn mesa { numero } items { cantidad subtotal producto { id nombre } }
  }
  enPreparacion: pedidos(limit: $limit) {
    id estado creadoEn mesa { numero } items { cantidad subtotal producto { id nombre } }
  }
}`;

const typeDefsCosto = `
  type Mesa { numero: Int! }
  type Producto { id: ID! nombre: String! precio: Int! }
  type ItemPedido { cantidad: Int! subtotal: Int! producto: Producto! }
  type Pedido { id: ID! estado: String! creadoEn: String! mesa: Mesa items: [ItemPedido!]! }
  type Query {
    csrfToken: String!
    pedidos(limit: Int = 20): [Pedido!]!
    productos(limit: Int, offset: Int): [Producto!]!
    reportePorOrigen(limit: Int, offset: Int): [ReporteOrigen!]!
  }
  type ReporteOrigen { origen: String!, productos(limit: Int, offset: Int): [VentaProductoOrigen!]! }
  type VentaProductoOrigen { nombre: String!, unidades: Int!, facturado: Int! }
`;

const consultaCostosa = `query Costosa {
  a1: pedidos(limit: 50) { id items { cantidad subtotal producto { id nombre } } }
  a2: pedidos(limit: 50) { id items { cantidad subtotal producto { id nombre } } }
  a3: pedidos(limit: 50) { id items { cantidad subtotal producto { id nombre } } }
}`;
const consultaReporteCostosa = `query ReportePorOrigenCostoso {
  a1: reportePorOrigen(limit: 50) { origen productos(limit: 50) { nombre unidades facturado } }
  a2: reportePorOrigen(limit: 50) { origen productos(limit: 50) { nombre unidades facturado } }
  a3: reportePorOrigen(limit: 50) { origen productos(limit: 50) { nombre unidades facturado } }
}`;

const origen = `http://127.0.0.1:${config.port}`;

describe('028 · presupuesto de costo', () => {
  const pedidos = vi.fn(() => [{
    id: '1',
    estado: 'PENDIENTE',
    creadoEn: '2026-01-01T00:00:00Z',
    mesa: { numero: 3 },
    items: [],
  }]);
  const productos = vi.fn(() => [{ id: '1', nombre: 'Café', precio: 100 }]);
  const reportePorOrigen = vi.fn(() => []);
  let aplicacion: Awaited<ReturnType<typeof montarAplicacion>>;
  let cookie: string;
  let token: string;

  beforeAll(async () => {
    aplicacion = await montarAplicacion({
      typeDefs: typeDefsCosto,
      modulos: [{
        Query: { pedidos, productos, reportePorOrigen },
      }],
    });
    const respuesta = await request(aplicacion.http).get('/api/csrf-token').expect(200);
    const cookies: unknown = respuesta.headers['set-cookie'];
    const tokenRecibido: unknown = respuesta.body.token;
    if (!Array.isArray(cookies) || typeof cookies[0] !== 'string' || typeof tokenRecibido !== 'string') {
      throw new Error('La fixture requiere una cookie de contexto y un token CSRF.');
    }
    cookie = cookies[0].split(';', 1)[0];
    token = tokenRecibido;
  });

  beforeEach(() => {
    pedidos.mockClear();
    productos.mockClear();
    reportePorOrigen.mockClear();
  });

  afterAll(async () => {
    await aplicacion?.cerrar();
  });

  const enviar = () => request(aplicacion.http).post('/graphql')
    .set('Origin', origen).set('Content-Type', 'application/json')
    .set('Cookie', cookie).set('X-CSRF-Token', token);

  test('028 CA-1 · rechaza costo excesivo antes de resolvers', async () => {
    const respuesta = await enviar().send({ query: consultaCostosa, operationName: 'Costosa' });

    expect(respuesta.status).toBe(400);
    expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('TOO_MANY_REQUESTS');
    expect(respuesta.body.errors?.[0]?.message).toBe(mensajeCostoExcedido);
    expect(respuesta.body.data).toBeUndefined();
    expect(pedidos.mock.calls.length, 'ejecuciones de pedidos').toBe(0);
  });

  test('CA-9: complejidad de reportePorOrigen.productos se limita antes de resolver', async () => {
    const respuesta = await enviar().send({ query: consultaReporteCostosa, operationName: 'ReportePorOrigenCostoso' });
    expect(respuesta.status).toBe(400);
    expect(respuesta.body.errors?.[0]?.extensions?.code).toBe('TOO_MANY_REQUESTS');
    expect(reportePorOrigen).not.toHaveBeenCalled();
  });

  test('028 CA-2 · admite ColaBarra y catálogo bajo el tope', async () => {
    const cola = await enviar().send({
      query: consultaColaBarra,
      operationName: 'ColaBarra',
      variables: { limit: 20 },
    });
    expect(cola.status).toBe(200);
    expect(cola.body.errors).toBeUndefined();
    expect(pedidos.mock.calls.length).toBeGreaterThan(0);

    pedidos.mockClear();
    const catalogo = await enviar().send({
      query: 'query Carta { productos { id nombre } }',
      operationName: 'Carta',
    });
    expect(catalogo.status).toBe(200);
    expect(catalogo.body.errors).toBeUndefined();
    expect(productos.mock.calls.length).toBe(1);
  });
});

describe('028 · contrato del estimador', () => {
  test('028 · exporta COSTO_MAXIMO y estimador alineado a la spec', () => {
    expect(COSTO_MAXIMO).toBe(10_000);
    const documento = parse(consultaColaBarra);
    const estimado = estimarCostoOperacion(documento, { limit: 20 });
    expect(estimado).toBeGreaterThanOrEqual(3_300);
    expect(estimado).toBeLessThanOrEqual(3_400);
  });
});
