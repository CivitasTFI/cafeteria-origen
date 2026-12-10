import request from 'supertest';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

const origen = 'http://127.0.0.1:3000';
const mutation = `mutation Crear($input: NuevoPedidoInput!) {
  crearPedido(input: $input) {
    id estado total mesa { id } items { cantidad subtotal producto { id } }
  }
}`;
const pedidoValido = { items: [{ productoId: '12', cantidad: 1 }] };
let aplicacion: Awaited<ReturnType<typeof import('./servidor-prueba')['montarAplicacion']>> | undefined;

beforeAll(async () => {
  vi.stubEnv('DB_PASSWORD', 'clave-local-solo-para-tests');
  const harness = await import('./servidor-prueba');
  aplicacion = await harness.montarAplicacion();
});

afterAll(async () => {
  await aplicacion?.cerrar();
  vi.unstubAllEnvs();
});

async function agenteConToken(app: NonNullable<typeof aplicacion> = aplicacion!) {
  const agente = request.agent(app.http);
  const tokenRespuesta = await agente.post('/graphql').set('Origin', origen).send({ query: '{ csrfToken }' });
  const token: unknown = tokenRespuesta.body.data?.csrfToken;
  if (typeof token !== 'string') throw new Error('La API debe emitir un token CSRF de test.');
  return { agente, token };
}

async function enviarPedido(input: Record<string, unknown>) {
  const { agente, token } = await agenteConToken();
  return agente.post('/graphql').set('Origin', origen).set('X-CSRF-Token', token)
    .send({ query: mutation, variables: { input } });
}

test('CA-1: persiste abierto y proyecta PENDIENTE con cliente omitido y límites válidos', async () => {
  for (const cantidadItems of [1, 20]) {
    for (const cantidad of [1, 20]) {
      const respuesta = await enviarPedido({
        mesaId: 3,
        items: Array.from({ length: cantidadItems }, () => ({ productoId: '12', cantidad })),
      });
      expect(respuesta.status).toBe(200);
      expect(respuesta.body.data.crearPedido.estado).toBe('PENDIENTE');
      expect(respuesta.body.data.crearPedido.id).toBeTruthy();
    }
  }
});

test('CA-2: permite retiro anónimo sin cliente y responde mesa null', async () => {
  for (const cantidadItems of [1, 20]) {
    for (const cantidad of [1, 20]) {
      const respuesta = await enviarPedido({
        items: Array.from({ length: cantidadItems }, () => ({ productoId: '12', cantidad })),
      });
      expect(respuesta.status).toBe(200);
      expect(respuesta.body.data.crearPedido).toMatchObject({ estado: 'PENDIENTE', mesa: null });
    }
  }
});

test('CA-3: rechaza importes enviados por el cliente sin crear filas', async () => {
  const respuesta = await enviarPedido({
    ...pedidoValido,
    items: [{ productoId: '12', cantidad: 1, precioUnitario: 1, subtotal: 1 }],
    total: 1,
  });

  expect(respuesta.status).toBe(400);
  expect(respuesta.body.errors[0].extensions.code).toBe('GRAPHQL_VALIDATION_FAILED');
});

test('CA-8: rechaza creación sin origen o token CSRF válido antes del resolver', async () => {
  const resolver = vi.fn(() => 'creado');
  const harness = await import('./servidor-prueba');
  const prueba = await harness.montarAplicacion({
    typeDefs: 'type Query { csrfToken: String! } type Mutation { crearPedido: String! }',
    modulos: [{ Mutation: { crearPedido: resolver } }],
  });
  try {
    const sinOrigen = await request(prueba.http).post('/graphql').send({ query: 'mutation { crearPedido }' });
    expect(sinOrigen.status).toBe(403);
    expect(sinOrigen.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(resolver).not.toHaveBeenCalled();

    const tokenInvalido = 'token-ausente-o-invalido';
    const sinToken = await request(prueba.http).post('/graphql').set('Origin', origen)
      .set('X-CSRF-Token', tokenInvalido).send({ query: 'mutation { crearPedido }' });
    expect(sinToken.status).toBe(403);
    expect(sinToken.body.errors[0].extensions.code).toBe('FORBIDDEN');
    expect(resolver).not.toHaveBeenCalled();

    const { agente: anonimo, token } = await agenteConToken(prueba);
    const valida = await anonimo.post('/graphql').set('Origin', origen).set('X-CSRF-Token', token)
      .send({ query: 'mutation { crearPedido }' });
    expect(valida.status).toBe(200);
    expect(valida.body).toEqual({ data: { crearPedido: 'creado' } });
    expect(resolver).toHaveBeenCalledOnce();
  } finally {
    await prueba.cerrar();
  }
});

test('RF-006: enmascara una excepción inesperada al crear', async () => {
  const detalleInterno = 'SQL reservado de la fixture';
  const harness = await import('./servidor-prueba');
  const prueba = await harness.montarAplicacion({
    typeDefs: 'type Query { csrfToken: String! } type Mutation { crearPedido: String! }',
    modulos: [{ Mutation: { crearPedido: () => { throw new Error(detalleInterno); } } }],
  });
  try {
    const { agente, token } = await agenteConToken(prueba);
    const respuesta = await agente.post('/graphql').set('Origin', origen).set('X-CSRF-Token', token)
      .send({ query: 'mutation { crearPedido }' });
    expect(respuesta.body.errors[0]).toMatchObject({
      message: 'Error interno.',
      extensions: { code: 'INTERNAL_SERVER_ERROR' },
    });
    expect(respuesta.text).not.toContain(detalleInterno);
  } finally {
    await prueba.cerrar();
  }
});
