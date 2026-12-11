import { expect, test } from '@playwright/test';

test('la página principal carga en el servidor E2E local', async ({ page }) => {
  await page.goto('/');

  await expect(page).toHaveTitle(/Origen — Cafetería de especialidad/);
  await expect(page.getByRole('heading', { name: /Cada taza empieza/ })).toBeVisible();
});

test('el healthcheck responde desde el servidor E2E local', async ({ request }) => {
  const response = await request.get('/api/salud');

  expect(response.ok()).toBe(true);
  await expect(response).toBeOK();
  await expect(response.json()).resolves.toMatchObject({
    ok: true,
    servicio: 'cafeteria-origen',
  });
});
