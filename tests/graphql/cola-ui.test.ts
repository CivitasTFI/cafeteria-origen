import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

const rutaBarraHtml = path.join(process.cwd(), 'src/public/barra.html');
const rutaBarraJs = path.join(process.cwd(), 'src/public/js/barra.js');
const rutaCliente = path.join(process.cwd(), 'src/public/js/graphql.js');
const rutaAdminJs = path.join(process.cwd(), 'src/public/js/admin.js');

function leerSiExiste(ruta: string): string {
  return existsSync(ruta) ? readFileSync(ruta, 'utf8') : '';
}

const htmlBarra = leerSiExiste(rutaBarraHtml);
const jsBarra = leerSiExiste(rutaBarraJs);
const clienteGraphQL = leerSiExiste(rutaCliente);
const jsAdmin = leerSiExiste(rutaAdminJs);

describe('UI de cola y manejo de errores', () => {
  test('CA-3: barra muestra carga inicial y estado vacío por columna', () => {
    expect(existsSync(rutaBarraHtml)).toBe(true);
    expect(existsSync(rutaBarraJs)).toBe(true);
    expect(htmlBarra).toMatch(/cola de la barra/i);
    expect(jsBarra).toMatch(/cargando|loading/i);
    expect(jsBarra).toMatch(/no hay pedidos/i);
    expect(jsBarra.match(/pendientes|PENDIENTE/g)?.length).toBeGreaterThan(0);
    expect(jsBarra.match(/enPreparacion|EN_PREPARACION/g)?.length).toBeGreaterThan(0);
  });

  test('CA-3 y CA-8: barra refresca cada 10 segundos y conserva la última cola ante errores', () => {
    expect(jsBarra).toMatch(/10000/);
    expect(jsBarra).toMatch(/errors/);
    expect(jsBarra).toMatch(/extensions\.code/);
    expect(jsBarra).toContain('TOO_MANY_REQUESTS');
    expect(jsBarra).toMatch(/textContent/);
    expect(jsBarra).not.toMatch(/innerHTML\s*=/);
  });

  test('CA-4 y CA-8: las operaciones nombradas son estáticas y envían sus valores en variables', () => {
    expect(existsSync(rutaCliente)).toBe(true);
    expect(clienteGraphQL).toMatch(/operationName/);
    expect(clienteGraphQL).toMatch(/variables/);
    expect(jsBarra).toMatch(/ColaBarra/);
    expect(jsBarra).toMatch(/CambiarEstadoPedido/);
    expect(jsBarra).not.toMatch(/\bcliente\b/i);
    expect(jsBarra).not.toMatch(/query\s*\(\s*`[^`]*\$\{/s);
    expect(jsBarra).not.toMatch(/innerHTML\s*=/);
  });

  test('CA-5 y CA-8: panel conserva pedidos listos ante error y no expone detalles internos', () => {
    expect(jsAdmin).toMatch(/PedidosListosParaEntrega/);
    expect(jsAdmin).toMatch(/EntregarPedido/);
    expect(jsAdmin).toMatch(/extensions\.code/);
    expect(jsAdmin).toContain('TOO_MANY_REQUESTS');
    expect(jsAdmin).toMatch(/textContent/);
    expect(jsAdmin).not.toMatch(/innerHTML\s*=/);
  });
});
