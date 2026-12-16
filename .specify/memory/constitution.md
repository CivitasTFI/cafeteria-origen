<!--
Sync Impact Report
Version change: 0.2.0 → 0.2.1
Updated principles: III, formato explícito y orden de los commits spec, test rojo, feat verde y refactor opcional.
Templates: se conservan las plantillas de Spec Kit. AGENTS.md y el plan general detallan la autorización y la atribución.
Deferred items: fecha de ratificación y decisiones abiertas en la spec 001. Requieren revisión del equipo.
-->
# Cafetería Origen — Constitución del TP Final

## Core Principles

### I. Contratos compartidos antes del código

La consigna del TP Final tiene prioridad. Cada funcionalidad y cada control nuevo se especifica con criterios numerados, contratos de datos, errores, permisos y evidencia de prueba. Los cambios de un contrato compartido se proponen en la spec correspondiente antes de cambiar implementaciones dependientes.

### II. SDD común y aprobación humana

El equipo usa Spec Kit con integración genérica. Los documentos y las reglas se aplican a cualquier agente y se revisan en Git. Cada módulo tiene responsable y un revisor de otro bloque. La aprobación de la spec en una PR precede a la implementación y la PR de código requiere revisión cruzada antes de integrar a `main`. Los integrantes controlan las ramas y la publicación. Pueden delegar el staging y los commits locales del ciclo TDD para una funcionalidad con una autorización expresa, según [AGENTS.md](../../AGENTS.md).

### III. TDD verificable y pruebas reproducibles

Cada CA tiene al menos un test que lo referencia. Primero se observa y registra el fallo esperado. El historial de cada funcionalidad usa, en este orden, `spec: <funcionalidad>` para los documentos, `test: <funcionalidad> (rojo)` para los tests fallidos y `feat: <funcionalidad> (verde)` para la implementación que los hace pasar; `refactor: <funcionalidad>` se agrega sólo si hace falta. Los commits RED/GREEN no llevan esos prefijos como etiquetas separadas. El verde requiere que pasen las pruebas exigidas. Un CA equivocado requiere primero una modificación aprobada de la spec en un commit propio. `npm test` ejecuta unitarios, resolvers e integración HTTP sin Docker con datos aislados. Las regresiones del TP4 conservan su intención y cualquier test eliminado se justifica en la PR.

### IV. Seguridad heredada y controles GraphQL

Las 24 correcciones del TP4 se preservan. Se aplican SQL parametrizado, autorización en operaciones y campos sensibles, CSRF, cookie y sesión del TP4, validación de imágenes y privilegios mínimos de PostgreSQL. Se cubren las fallas 25 a 32 con observación local, corrección, test y reflexión. Los errores públicos omiten trazas y detalles internos. La implementación y la evidencia protegen credenciales y datos personales.

### V. Integridad del dominio y tipado

El SDL dirige los tipos generados. TypeScript usa modo estricto y excluye `any`. Los resolvers son delgados, validan mutaciones con Zod, exigen permisos y llaman a servicios. Los servicios conservan precios, transacciones y reglas de dominio. El contexto tipado lleva la sesión y DataLoaders por petición. El precio y el total confirmados se calculan en servidor.

## Restricciones técnicas y de seguridad

Apollo Server 4 y GraphQL 16 se montan con `expressMiddleware` sobre Express 4. Versionar el SDL, la configuración de Codegen y el lockfile. Las operaciones de negocio usan `POST /graphql`. El healthcheck y la subida de imágenes conservan sus rutas REST previstas por la consigna. El frontend usa operaciones nombradas con variables, un cliente común y manejo por `extensions.code`.

El servidor limita alias, profundidad, costo, paginación, batching y tamaño del body. Cada intento de login pasa por el limitador de autenticación. Producción deshabilita la introspección, las herramientas interactivas y las sugerencias del esquema. Los datos de test y las mutaciones `resetear` y `sembrar` pertenecen a un esquema de test separado.

## Flujo de desarrollo y calidad

- Revisar el estado inicial de las tres verificaciones del TP4. Acordar contratos y aprobar specs. Luego ejecutar el ciclo separado de rojo, verde y refactor cuando haga falta.
- Usar Vitest para unitarios y resolvers, Supertest para HTTP y Playwright para los dos recorridos reales. La regresión de N+1 cuenta consultas SQL. Al cierre deben quedar en verde `npm test`, `npm run test:seguridad`, `npm run check:security` y `npm run test:e2e`.
- Registrar el responsable, el revisor y los resultados en cada PR. Revisar, atribuir y documentar el trabajo asistido por agentes con los entregables exigidos por la consigna. Los registros compartidos se revisan para retirar datos privados.

## Governance

La consigna prevalece sobre esta constitución. El equipo ratifica el documento mediante la revisión del PR inicial. Las enmiendas se proponen en una PR con el motivo, impacto y adaptación de las specs afectadas. Incrementar la versión mayor para cambios incompatibles de principios, la menor para nuevas reglas compatibles y el parche para aclaraciones. Cada revisión verifica el cumplimiento y registra las decisiones pendientes en el plan. [Reglas para agentes](../../AGENTS.md) · [Plan general](../../docs/PLAN-TP-FINAL.md)

**Version**: 0.2.1 | **Ratified**: pendiente de aprobación del equipo | **Last Amended**: 2026-12-09
