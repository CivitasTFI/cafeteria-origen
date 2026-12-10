# Especificación 029 — Rechazo de batching HTTP

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Referencia** — V29. [Contrato común 001](../001-contratos-comunes/spec.md#seguridad-y-datos-de-prueba) · [002](../002-endpoint/spec.md)

## Objetivo, alcance y dependencias

Aceptar una sola envoltura JSON de GraphQL por petición HTTP. El montaje de 002 lee el JSON antes de Apollo y 032 aplica el límite de bytes. El control de V29 decide por la forma del body. El presupuesto de alias, profundidad y costo se verifica en sus propias specs.

## Escenarios y criterios de aceptación

### US1 — Ejecutar una operación seleccionada por petición (P1)

- **CA-1**. **Dado** un body JSON de arreglo dentro del límite de tamaño, **cuando** llega a `POST /graphql` con origen y tipo de contenido válidos, **entonces** devuelve `400` con `errors[].extensions.code=BAD_USER_INPUT` y no invoca Apollo, el contexto ni un resolver. La forma se rechaza para arreglos vacíos, de un elemento o de más elementos.
- **CA-2**. **Dado** un objeto JSON con una operación válida de varios campos o alias dentro del contrato, **cuando** llega al endpoint, **entonces** se ejecuta normalmente y devuelve las selecciones admitidas. Las listas válidas dentro de `variables` conservan su forma.
- **CA-3**. **Dado** un objeto JSON con un documento que declara dos operaciones y un `operationName` válido, **cuando** Apollo procesa la petición, **entonces** ejecuta solamente la operación seleccionada. La selección ausente o ambigua sigue la validación normal del documento y nunca ejecuta varias operaciones por defecto.

## Requisitos y contratos

Mantener `allowBatchedHttpRequests: false` en Apollo y agregar un rechazo temprano de arreglos de nivel raíz previo a `expressMiddleware`. El error público de V29 usa `400`, `BAD_USER_INPUT` y el mensaje «Enviá una sola operación GraphQL por petición». El SDL de 001 queda como contrato de ejecución.

## Casos límite y resultado medible

El parser responde primero cuando el tamaño excede 100 KiB. El rechazo de batching se aplica a la ruta GraphQL y a la forma de la envoltura HTTP. Cubrir un caso legítimo de selección nombrada y alias y comprobar cero efectos ante la forma rechazada. La prueba CA-1 también acredita el caso de batching de 002 CA-2.
