# Especificación 031 — Errores de validación y sugerencias

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Referencia** — V31. [Contrato común 001](../001-contratos-comunes/spec.md#seguridad-y-datos-de-prueba) · [Transporte 002](../002-endpoint/spec.md)

## Objetivo, alcance y dependencias

Evitar que los errores de protocolo y validación revelen nombres del esquema en producción. En desarrollo se conserva el diagnóstico útil del documento. En ambos perfiles se mantienen los errores públicos de dominio definidos por 001. 025 controla la introspección y 002 proporciona el formateador central.

## Escenarios y criterios de aceptación

### US1 — Recibir errores apropiados al entorno (P1)

- **CA-1**. **Dado** un perfil de producción y una errata en una selección del esquema de test, **cuando** Apollo valida la operación, **entonces** devuelve `GRAPHQL_VALIDATION_FAILED` y «La operación GraphQL no es válida.», sin sugerencias ni nombres de campos o tipos del esquema.
- **CA-2**. **Dado** el mismo caso en desarrollo local, **cuando** se valida, **entonces** el cliente recibe el diagnóstico del validador y la ubicación que permite corregir el documento. La operación inválida no ejecuta resolvers.
- **CA-3**. **Dado** un documento válido con variables incompatibles con un enum o input definido, **cuando** la coerción falla en producción, **entonces** devuelve HTTP `400`, `BAD_USER_INPUT` y «Las variables de la operación no son válidas.», sin valores recibidos ni nombres sugeridos.
- **CA-4**. **Dadas** una operación válida y otra cuyo resolver devuelve un error de dominio autorizado, **cuando** se ejecutan en producción, **entonces** la primera entrega datos y la segunda conserva su código público, mensaje en castellano y `path` cuando corresponde. Ambos casos conservan la ausencia de trazas y detalles internos.

## Requisitos y contratos

El SDL se conserva. En producción, los errores de sintaxis y validación previos a la ejecución conservan su código de protocolo con un mensaje genérico. Los errores de coerción tienen el código público `BAD_USER_INPUT`. La validación de dominio dentro del resolver conserva los códigos estables de 001 y la nulabilidad del campo.

## Casos límite y resultado medible

La clasificación separa un `BAD_USER_INPUT` originado por coerción de otro emitido deliberadamente por un resolver. El error rechazado por V25 usa la misma presentación de validación de producción. Los tests verifican código, texto y ausencia de metadatos internos. [Plan](plan.md) · [Tareas](tasks.md)
