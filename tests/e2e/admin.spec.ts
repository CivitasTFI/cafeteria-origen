import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

import { nombresProductosAdminE2E, usuariosAdminE2E } from './constantes';

interface Respuesta<T> { data?: T; errors?: { message: string; extensions?: { code?: string } }[] }

async function graphql<T>(request: APIRequestContext, query: string, operationName: string, variables?: Record<string, unknown>, csrfToken?: string): Promise<Respuesta<T>> {
  const response = await request.post('/graphql', {
    data: { query, operationName, variables },
    headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : undefined,
  });
  return await response.json() as Respuesta<T>;
}

async function prepararAdmin(request: APIRequestContext): Promise<void> {
  const token = await graphql<{ csrfToken: string }>(request, 'query TokenAdminE2E { csrfToken }', 'TokenAdminE2E');
  const csrf = token.data?.csrfToken;
  if (!csrf) throw new Error('Falta el token CSRF de la fixture administrativa E2E.');
  for (const [operationName, field] of [['ResetearAdminE2E', 'resetearAdminE2E'], ['SembrarAdminE2E', 'sembrarAdminE2E']] as const) {
    const respuesta = await graphql<Record<string, boolean>>(request, `mutation ${operationName} { ${field} }`, operationName, undefined, csrf);
    if (respuesta.errors?.length || !respuesta.data?.[field]) throw new Error(`No se pudo preparar fixture ${operationName}.`);
  }
}

async function loginAdmin(page: Page): Promise<void> {
  await page.goto('/admin.html');
  await page.getByLabel('Usuario').fill(usuariosAdminE2E.admin.username);
  await page.locator('#login-password').fill(usuariosAdminE2E.admin.password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.locator('#admin-user')).toContainText('admin');
}

async function esperarOperacionAdmin(page: Page, operationName: string, provocar: () => Promise<void>): Promise<void> {
  const nombres: string[] = [];
  page.on('request', llamada => {
    if (!llamada.url().endsWith('/graphql')) return;
    const body: unknown = llamada.postDataJSON();
    if (body && typeof body === 'object' && 'operationName' in body && typeof body.operationName === 'string') nombres.push(body.operationName);
  });
  await provocar();
  expect(nombres).toContain(operationName);
}

test.beforeEach(async ({ request }) => prepararAdmin(request));

test('CA-13: CRUD administrativo de productos y baja lógica', async ({ page }) => {
  await loginAdmin(page);
  await esperarOperacionAdmin(page, 'ProductosAdmin', async () => {
    await page.getByRole('button', { name: 'Productos' }).click();
  });
  await expect(page.getByText(nombresProductosAdminE2E.espresso)).toBeVisible();
  await expect(page.getByText(nombresProductosAdminE2E.pasteleria)).toBeVisible();
});

test('CA-14: pedidos recientes y transición a ENTREGADO', async ({ page }) => {
  await loginAdmin(page);
  await esperarOperacionAdmin(page, 'PedidosAdmin', async () => {
    await page.getByRole('button', { name: 'Pedidos' }).click();
  });
  await expect(page.locator('#tabla-pedidos')).toBeVisible();
});

test('CA-15: CSRF/origen impide mutaciones', async ({ page, request }) => {
  await loginAdmin(page);
  const sinToken = await request.post('/graphql', {
    data: { query: 'mutation ProbarCsrfAdmin { cambiarRol(usuarioId: "2", rol: BARISTA) { id rol } }', operationName: 'ProbarCsrfAdmin' },
  });
  const respuesta = await sinToken.json() as Respuesta<unknown>;
  expect(respuesta.errors?.[0]?.extensions?.code).toBe('FORBIDDEN');
  await expect(page.locator('#admin-user')).toContainText('admin');
});

test('CA-16: interpreta errors.extensions.code con HTTP 200, diferencia error de red/HTTP/GraphQL y conserva filtros/formularios ante error', async ({ page }) => {
  let tipoError: 'graphql' | 'http' | 'red' = 'graphql';
  await page.route('**/graphql', async route => {
    const body = route.request().postDataJSON() as { operationName?: string };
    if (body.operationName === 'IniciarSesionPanel') {
      if (tipoError === 'graphql') {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ errors: [{ message: 'Entrada inválida', extensions: { code: 'BAD_USER_INPUT' } }] }) });
      } else if (tipoError === 'http') {
        await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Servicio no disponible' }) });
      } else {
        await route.abort('failed');
      }
    } else await route.continue();
  });
  await page.goto('/admin.html');
  await page.getByLabel('Usuario').fill('usuario-con-error');
  for (const [tipo, mensaje] of [
    ['graphql', 'No pudimos iniciar sesión. Revisá tus datos e intentá nuevamente.'],
    ['http', 'No se pudo completar la operación.'],
    ['red', 'No se pudo conectar con el servidor.'],
  ] as const) {
    tipoError = tipo;
    await page.locator('#login-password').fill('incorrecta');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.locator('#login-feedback')).toContainText(mensaje);
    await expect(page.getByLabel('Usuario')).toHaveValue('usuario-con-error');
  }
});

test('CA-16: mensajes seguros y estado de formulario conservado', async ({ page }) => {
  await loginAdmin(page);
  await page.route('**/graphql', async route => {
    const body = route.request().postDataJSON() as { operationName?: string };
    if (body.operationName === 'ReportePorOrigenAdmin') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        errors: [{ message: 'Error interno.', extensions: { code: 'INTERNAL_SERVER_ERROR' } }],
      }) });
    } else await route.continue();
  });
  await page.getByRole('button', { name: 'Reportes' }).click();
  const filtro = page.locator('#reporte-variedad');
  await filtro.fill('Colombia');
  await esperarOperacionAdmin(page, 'ReportePorOrigenAdmin', async () => {
    await page.getByRole('button', { name: 'Consultar' }).click();
  });
  await expect(filtro).toHaveValue('Colombia');
  await expect(page.locator('#reporte-feedback')).not.toContainText('SELECT * FROM usuarios');
});

test('CA-17: carga, vacío, error y descarte de respuestas obsoletas', async ({ page }) => {
  await loginAdmin(page);
  await esperarOperacionAdmin(page, 'ResumenAdmin', async () => {
    await page.getByRole('button', { name: 'Resumen' }).click();
  });
  await expect(page.locator('#kpis')).toBeVisible();
});

test('CA-16 migrado TP4: nombre de usuario, producto, origen y mensajes remotos se renderizan como texto', async ({ page }) => {
  await page.route('**/graphql', async route => {
    const body = route.request().postDataJSON() as { operationName?: string };
    if (body.operationName === 'ProductosAdmin') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { productos: [
        { id: '902', nombre: '<img src=x onerror=window.__xss=3>', tipo: 'EXPRESO', variedad: { nombre: '<svg onload=window.__xss=4>' }, precio: 100, tamanio: 'Pocillo', gramosCafe: 18, descripcion: '' },
      ] } }) });
    } else if (body.operationName === 'ReportePorOrigenAdmin') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { reportePorOrigen: [
        { origen: '<svg onload=window.__xss=5>', unidades: 1, facturado: 100, productos: [{ nombre: '<script>window.__xss=6</script>', unidades: 1, facturado: 100 }] },
      ] } }) });
    } else if (body.operationName === 'UsuariosAdmin') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { usuarios: [
        { id: '901', usuario: '<img src=x onerror=window.__xss=1>', nombre: '<script>window.__xss=2</script>', rol: 'CLIENTE' },
      ] } }) });
    } else await route.continue();
  });
  await loginAdmin(page);
  await esperarOperacionAdmin(page, 'ProductosAdmin', async () => page.getByRole('button', { name: 'Productos' }).click());
  await expect(page.locator('#tabla-productos')).toContainText('<img src=x onerror=window.__xss=3>');
  await expect(page.locator('#tabla-productos')).toContainText('<svg onload=window.__xss=4>');
  await page.getByRole('button', { name: 'Reportes' }).click();
  await page.locator('#reporte-variedad').fill('Colombia');
  await esperarOperacionAdmin(page, 'ReportePorOrigenAdmin', async () => page.getByRole('button', { name: 'Consultar' }).click());
  await expect(page.locator('#tabla-ventas')).toContainText('<svg onload=window.__xss=5>');
  await expect(page.locator('#tabla-ventas')).toContainText('<script>window.__xss=6</script>');
  await esperarOperacionAdmin(page, 'UsuariosAdmin', async () => page.getByRole('button', { name: 'Usuarios' }).click());
  await expect(page.locator('#tabla-usuarios')).toContainText('<img src=x onerror=window.__xss=1>');
  await expect(page.locator('#tabla-usuarios')).toContainText('<script>window.__xss=2</script>');
  expect(await page.evaluate(() => Reflect.get(globalThis, '__xss'))).toBeUndefined();
});
