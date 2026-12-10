import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, test } from 'vitest';

/**
 * CA-8 a CA-10 — paridad del sitio (fase RED 2).
 * Hasta migrar `app.js` a GraphQL y pintar desde `resenas`, los tres CA fallan.
 */
const rutaApp = path.join(process.cwd(), 'src/public/js/app.js');
const bloqueReseñas = extraerBloqueReseñas(readFileSync(rutaApp, 'utf8'));

function extraerBloqueReseñas(contenido: string): string {
  const inicio = contenido.indexOf('/* --------------------------------------------------------------- reseñas */');
  const fin = contenido.indexOf('/* ', inicio + 10);
  if (inicio === -1) return contenido;
  return fin === -1 ? contenido.slice(inicio) : contenido.slice(inicio, fin);
}

describe('US3 — presentación segura tras migración GraphQL', () => {
  test('008 CA-8 · renderiza reseña sin ejecutar script', () => {
    // Listado F7: datos desde `resenas`, no REST `/comentarios`.
    expect(bloqueReseñas).toMatch(/operationName:\s*['"]ListarResenas['"]/);
    expect(bloqueReseñas).not.toContain("api('/comentarios')");
    expect(bloqueReseñas).toMatch(/\bpuntaje\b/);

    // Autor y texto como texto plano (spec CA-8), sin innerHTML en el bloque.
    expect(bloqueReseñas).not.toMatch(/innerHTML\s*=/);
    expect(bloqueReseñas).toMatch(/elemento\s*\(\s*['"]span['"]\s*,\s*['"]review-author['"]/);
    expect(bloqueReseñas).toMatch(/elemento\s*\(\s*['"]p['"]\s*,\s*['"]review-text['"]/);
  });
});

describe('US4 — paridad GraphQL del sitio (pendiente de migración)', () => {
  test('008 CA-9 · sitio usa operaciones GraphQL nombradas', () => {
    expect(bloqueReseñas).toMatch(/operationName:\s*['"]ListarResenas['"]/);
    expect(bloqueReseñas).toMatch(/operationName:\s*['"]PublicarResena['"]/);
    expect(bloqueReseñas).not.toContain("api('/comentarios')");
    expect(bloqueReseñas).not.toContain("postJSON('/comentarios'");
  });

  test('008 CA-10 · sin sesión no envía mutación', () => {
    expect(bloqueReseñas).toMatch(/iniciar sesión|sesión/i);
    expect(bloqueReseñas).toMatch(/crearResena|PublicarResena/);
  });
});