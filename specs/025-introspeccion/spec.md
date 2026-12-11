# Especificación 025 — Introspección y herramientas de producción

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Referencia** — V25. [Consigna](../../TP_final_GraphQL.pdf) · [CA-10 de 001](../001-contratos-comunes/spec.md#seguridad-y-datos-de-prueba)

## Objetivo, alcance y dependencias

Aplicar la política de introspección según el entorno en el Apollo de 002. Producción protege los metadatos del esquema. Desarrollo conserva la introspección por POST para herramientas locales. La ruta mantiene la política de métodos de 002.

## Escenarios y criterios de aceptación

### US1 — Usar el endpoint con la política de cada entorno (P1)

- **CA-1**. **Dada** una instancia con configuración de producción, **cuando** se solicita introspección en el esquema controlado de test, **entonces** la validación devuelve un error GraphQL con `GRAPHQL_VALIDATION_FAILED` y no incluye datos del esquema.
- **CA-2**. **Dada** la misma instancia configurada para desarrollo local, **cuando** un cliente de desarrollo realiza una lectura de introspección por POST, **entonces** obtiene metadatos del esquema con la respuesta GraphQL esperada.
- **CA-3**. **Dado** el transporte de producción, **cuando** se consulta un campo público válido y se comprueba la ruta de exploración, **entonces** la operación válida, incluida una selección de `__typename`, responde con los datos esperados. GET en `/graphql` responde `405` con `Allow: POST` y la app no sirve una interfaz interactiva de Apollo.

## Requisitos y contratos

Se conserva el SDL de 002 y 001. La opción de Apollo se determina al construir cada servidor a partir de la configuración del entorno. El rechazo de introspección ocurre durante la validación. 031 define la presentación pública del error de producción. El control no cambia la nulabilidad de los campos de negocio ni el acceso autorizado a éstos.

## Casos límite y resultado medible

Los tests crean instancias separadas con el mismo esquema y los dos modos. La política de GET se comprueba en HTTP junto al control positivo de POST. El checker debe poder comprobar la configuración de producción. [Plan](plan.md) · [Tareas](tasks.md)
