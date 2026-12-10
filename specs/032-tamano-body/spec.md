# Especificación 032 — Límite del body de GraphQL

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Referencia** — V32. [Contrato común 001](../001-contratos-comunes/spec.md#seguridad-y-datos-de-prueba) · [Transporte 002](../002-endpoint/spec.md)

## Objetivo, alcance y dependencias

Limitar a 100 KiB el JSON que recibe `POST /graphql` y rechazar cuerpos superiores antes de Apollo. La ruta GraphQL usa el montaje específico de 002. La subida de imágenes conserva el parser JSON y el límite propio de 512 KiB decodificados del TP4.

## Escenarios y criterios de aceptación

### US1 — Aplicar el tope antes de resolver (P1)

- **CA-1**. **Dado** un cuerpo JSON válido y una operación individual admitida con origen permitido, **cuando** el JSON mide exactamente 102 400 bytes, **entonces** se procesa y su resolver se ejecuta una vez. La prueba verifica bytes UTF-8 con datos que incluyan caracteres multibyte.
- **CA-2**. **Dadas** las mismas condiciones con 102 401 bytes, **cuando** llega la petición, **entonces** responde HTTP `413` con `errors[].extensions.code=BAD_USER_INPUT` y «El cuerpo de la solicitud supera 100 KiB». Apollo, el contexto y los resolvers quedan sin invocarse. El sobre omite datos de ejecución y detalles internos.

### US2 — Mantener el límite propio de imágenes (P1)

- **CA-3**. **Dada** una sesión de administrador y una imagen válida de hasta 512 KiB decodificados, **cuando** se sube por la ruta REST prevista en un JSON superior a 100 KiB, **entonces** la app permite la subida y devuelve la URL. Al superar 512 KiB decodificados, responde `413` con el error REST previsto y evita guardar el archivo.

## Requisitos y contratos

Mantener el SDL de 001. Configurar `express.json({ limit: 100 * 1024 })` sólo para el POST de GraphQL. Leer el cuerpo allí, antes de los parsers globales. La respuesta del exceso usa el sobre acordado sin depender del formato de errores de ejecución de Apollo.

## Casos límite y resultado medible

El límite considera los bytes que procesa el parser y no la longitud en caracteres. Ante un arreglo admitido por tamaño se aplica 029. Un cuerpo que excede el límite se rechaza primero por tamaño. Comprobar que la ruta REST queda detrás de su parser y de las validaciones, autorización y CSRF de 002 y del TP4. Los tests CA-1, CA-2 y CA-3 acreditan también los casos de tamaño y subida de 002.
