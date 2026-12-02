# Especificación 002 — Endpoint y transporte GraphQL

**Estado** — BORRADOR — NO APROBADO.

**Referencia** — F1 en el [Inventario del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones).

## Alcance y dependencias

Transporte, sesión HTTP, límites de tamaño, rutas REST residuales y arranque reproducible. La F1 depende de [001-contratos-comunes](../001-contratos-comunes/spec.md) y comparte verificaciones con V29 y V32.

## Escenarios y criterios de aceptación

### US1 — Acceder al servicio con límites de transporte (P1)

- **CA-1**. **Dado** un servicio de test iniciado, **cuando** el cliente envía una operación válida por `POST /graphql`, **entonces** obtiene el resultado GraphQL. Los demás métodos para esa ruta devuelven HTTP `405` con `Allow: POST`. `GET /api/salud` conserva su respuesta satisfactoria y el sitio y el panel se sirven desde Express.
- **CA-2**. **Dado** un cuerpo JSON válido con una operación individual, **cuando** el cliente lo envía con un tamaño de hasta 100 KiB (102 400 bytes), **entonces** el parser permite evaluarlo normalmente. Con un byte adicional el servidor devuelve HTTP `413`, mensaje en castellano y `errors[].extensions.code=BAD_USER_INPUT`, antes de invocar Apollo o un resolver. Un arreglo HTTP de operaciones se rechaza con `400` y el mismo código antes de la ejecución.
- **CA-3**. **Dado** un administrador con sesión, origen y token válidos, **cuando** sube una imagen válida por `POST /api/admin/imagenes` cuyo JSON supera 100 KiB pero el archivo está dentro de 512 KiB decodificados, **entonces** la ruta guarda el archivo y devuelve su URL. Una imagen por encima de su propio límite devuelve `413` sin guardar el archivo. La ruta conserva sus guardias y la validación de formato y contenido.
- **CA-4**. **Dadas** una consulta, una operación que ejecuta sólo `login` y otra mutación, **cuando** se ejecutan con JSON y origen permitido, **entonces** se conserva la sesión por cookie y la mutación que requiere token sólo se ejecuta con uno válido. El rechazo de origen o token exigido devuelve `FORBIDDEN` antes de los resolvers de negocio.
- **CA-5**. **Dado** un checkout descartable, **cuando** se construye la imagen con su lockfile válido, **entonces** el build instala las versiones fijadas y Compose inicia la app y PostgreSQL con salud disponible. Si el lockfile falta o es incompatible con el manifiesto, falla la etapa de dependencias.

## Requisitos y contratos

- Usar el SDL de 001, incluido `csrfToken` como consulta. El montaje HTTP no agrega operaciones de negocio. Las únicas rutas REST de API conservadas son `GET /api/salud` y `POST /api/admin/imagenes`.
- Mantener Helmet, archivos estáticos, sesión por cookie, control de origen y `csrfPrevention` de Apollo. Reutilizar el token sincronizado del TP4 para las mutaciones que lo requieren y la subida. La selección de la operación validada determina la excepción de `login`.
- Montar el parser específico de `POST /graphql` antes de `express.json({ limit: '1mb' })` y `express.urlencoded(...)` de [`src/app.ts`](../../src/app.ts). Aplicar el tope de 100 KiB antes de Apollo. La ruta de imágenes usa su parser JSON de 1 MB y verifica el máximo de 512 KiB sobre los bytes decodificados.
- Serializar el exceso de tamaño de GraphQL con HTTP `413` y un sobre `errors` con `BAD_USER_INPUT` y el mensaje «El cuerpo de la solicitud supera 100 KiB». Mantener fuera de la respuesta entradas, trazas y detalles del parser. Los errores de negocio siguen el contrato 001.

## Resultados medibles y decisiones

Cada CA requiere un test identificado y evidencia de RED y GREEN. [El plan](plan.md) detalla el orden de middlewares, las pruebas de integración HTTP y la verificación de build. El transporte y la selección de dependencias se revisan en la PR de esta spec.
