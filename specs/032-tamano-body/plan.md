# Plan 032 — Límite del body de GraphQL

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entradas** — [Spec 032](spec.md) · [Plan 002](../002-endpoint/plan.md)

## Resumen y contexto técnico

Fijar el tope en bytes del parser propio de GraphQL. En la app actual, [app.ts](../../src/app.ts) monta `express.json({ limit: '1mb' })` y `express.urlencoded(...)` antes de las rutas REST. El router GraphQL queda antes de ambos y el rechazo temprano se maneja dentro de esa ruta. [Errores del parser de Express](https://expressjs.com/en/resources/middleware/body-parser/#request-entity-too-large)

## Revisión de la constitución

Verificar el límite con Supertest y el contrato de errores de 001. Conservar sesión, origen, CSRF y validación de imágenes. Ejecutar la prueba de frontera antes de implementar y repetirla en GREEN.

## Diseño y estructura del proyecto

- En `src/graphql/transporte.ts`, aplicar el parser numérico después de validar método, origen y tipo de contenido, y antes del rechazo de batching y del middleware de Apollo.
- En el manejador de errores del router, reconocer `entity.too.large` del parser específico para responder `413` con el mensaje y código fijos. La regla sigue vigente cuando el tamaño se detecta leyendo el cuerpo. El manejador de errores REST atiende las demás rutas.
- En [las rutas administrativas](../../src/routes/admin.routes.ts), reutilizar el límite de 512 KiB decodificados y el parser REST de 1 MB. Coordinar el nombre de la ruta futura con 002 y 010.
- Añadir V32 al [checker](../../scripts/check-security.ts). La verificación debe comprobar el límite activo y el orden efectivo mediante tests, además del código revisado.

## Estrategia de pruebas

Archivo previsto `tests/graphql/seguridad/tamano-body.test.ts`. Medir el JSON serializado con `Buffer.byteLength` y usar una operación legítima del esquema de test. Registrar las invocaciones del middleware, del contexto y del resolver.

| CA | Prueba prevista |
|---|---|
| CA-1 | `032 CA-1 · admite exactamente 100 KiB`, con una fixture UTF-8 en el límite y conteo de ejecución. |
| CA-2 | `032 CA-2 · rechaza un byte adicional antes de Apollo`, con `413`, código, texto público y cero invocaciones. Verificar precedencia sobre batching. |
| CA-3 | `032 CA-3 · conserva el límite REST de imágenes`, con archivo válido en directorio temporal y el caso que supera el máximo decodificado. Comprobar escritura, URL y ausencia de escritura al rechazar. |

## Dependencias y riesgos

Montar un parser después del global deja el cuerpo consumido y el límite ineficaz. El caso CA-2 prueba el montaje real para detectar esa regresión. Las fixtures de imágenes usan sesión y token de prueba y un directorio descartable. Repetir los casos con 029 para conservar el orden de controles.
