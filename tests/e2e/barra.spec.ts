import { expect, test, type APIRequestContext } from '@playwright/test';

import { productoBarraE2E, usuarioBaristaE2E } from './constantes';

interface RespuestaGraphQL<T> {
  data?: T;
  errors?: { message: string }[];
}

async function graphql<T>(
  request: APIRequestContext,
  query: string,
  operationName: string,
  variables?: Record<string, string>,
  csrfToken?: string,
): Promise<T> {
  const headers = csrfToken ? { 'X-CSRF-Token': csrfToken } : undefined;
  const response = await request.post('/graphql', {
    data: { query, operationName, variables },
    headers,
  });
  expect(response.ok()).toBe(true);

  const resultado = await response.json() as RespuestaGraphQL<T>;
  if (resultado.errors?.length) {
    throw new Error(`La operación ${operationName} falló: ${resultado.errors.map(error => error.message).join('; ')}`);
  }
  if (!resultado.data) throw new Error(`La operación ${operationName} no devolvió datos.`);
  return resultado.data;
}

async function ejecutarMutacionE2E<T>(
  request: APIRequestContext,
  query: string,
  operationName: string,
): Promise<T> {
  const token = await graphql<{ csrfToken: string }>(
    request,
    'query TokenE2E { csrfToken }',
    'TokenE2E',
  );
  return graphql<T>(request, query, operationName, undefined, token.csrfToken);
}

test('barista prepara un pedido sembrado hasta LISTO', async ({ page, request }) => {
  await ejecutarMutacionE2E<{ resetearE2E: boolean }>(
    request,
    'mutation ResetearE2E { resetearE2E }',
    'ResetearE2E',
  );
  const fixture = await ejecutarMutacionE2E<{ sembrarPedidoBarraE2E: string }>(
    request,
    'mutation SembrarPedidoBarraE2E { sembrarPedidoBarraE2E }',
    'SembrarPedidoBarraE2E',
  );

  await page.goto('/admin.html');
  await page.getByLabel('Usuario').fill(usuarioBaristaE2E.username);
  await page.locator('#login-password').fill(usuarioBaristaE2E.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('#admin-user')).toContainText('barista');

  await page.goto('/barra.html');
  await expect(page.getByRole('heading', { name: /cola de la barra/i })).toBeVisible();
  await expect(page.getByText(productoBarraE2E)).toBeVisible();

  await page.getByRole('button', { name: /comenzar preparación/i }).click();
  await page.getByRole('button', { name: /marcar.*listo/i }).click();

  await expect.poll(async () => {
    const estado = await graphql<{ pedido: { estado: string } }>(
      request,
      'query EstadoPedidoE2E($id: ID!) { pedido(id: $id) { estado } }',
      'EstadoPedidoE2E',
      { id: fixture.sembrarPedidoBarraE2E },
    );
    return estado.pedido.estado;
  }).toBe('LISTO');
});
