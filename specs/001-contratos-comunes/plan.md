# Plan de implementación 001 — Contratos comunes

**Branch**: `docs/planificacion-tp-final` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Estado**: Propuesta de diseño. La aprobación del equipo habilita las specs de implementación.

## Resumen

Acordar la interfaz compartida para que infraestructura, catálogo, pedidos, identidad y frontend se desarrollen de forma modular con los mismos tipos. El [plan general](../../docs/PLAN-TP-FINAL.md) asigna responsables propuestos y las specs de funcionalidad incorporarán la implementación.

## Contexto técnico

| Área | Decisión o punto a revisar |
|---|---|
| Lenguaje y ejecución | TypeScript estricto sin `any`, Node 22 como base coherente con la imagen del TP4. Verificar Codegen con la configuración actual de módulos. |
| Servidor | Express 4 con Apollo Server 4 y el adaptador `@apollo/server/express4`. GraphQL 16, Zod y DataLoader. Fijar las versiones en la spec 002. |
| Almacenamiento | PostgreSQL con el rol restringido que ya usa la app. Mesas, migración de estados y permisos de la tabla se resuelven en la spec 005. |
| Pruebas | Vitest, `executeOperation`, Supertest y Playwright. Evaluar PGlite en memoria o PostgreSQL de test local para la ejecución sin Docker. Confirmar el mapeo de SQL y transacciones antes de que los módulos dependan de esa elección. |
| Rendimiento | Medir SQL sobre 20 pedidos con sus relaciones. Propuesta inicial de una lectura de pedidos y tres lotes para ítems, productos y mesas si la proyección requiere los tres. Acordar el presupuesto definitivo mediante P-06. |
| Alcance | Consigna completa y paridad aprobada de las pantallas TP4. La rama actual contiene el trabajo documental de la primera PR. |

## Constitution Check

| Principio | Evidencia esperada en la revisión |
|---|---|
| I. Contratos compartidos | Fragmento SDL, matriz de roles, errores públicos, propiedad de datos y decisiones abiertas en [spec.md](spec.md). |
| II. Aprobación humana | PR documental aprobada antes de implementar. Responsable y revisor por bloque en el plan general. |
| III. TDD verificable | Cada CA aparece en [tasks.md](tasks.md). Las specs de implementación registran el rojo y el verde por separado. |
| IV. Seguridad | Los 24 controles del TP4 y las fallas 25–32 se asignan a las capas correspondientes. Pruebas de sesión y reinicio usan datos de test. |
| V. Integridad del dominio | SDL y Codegen como contrato, cálculos y transacciones en servicios, y contexto con DataLoaders por petición. |

## Estructura del proyecto

### Documentación

```text
specs/001-contratos-comunes/
├── spec.md    Contratos, SDL, criterios y propuestas
├── plan.md    Diseño, decisiones y validación
└── tasks.md   Trabajo futuro asociado a los criterios
```

La revisión inicial, el modelo de datos y el recorrido de validación se documentan en estas tres piezas para mantener un único contrato transversal.

### Archivos previstos para las specs de implementación

| Pieza | Responsabilidad prevista |
|---|---|
| `src/app.ts`, `src/server.ts` | Componer Express y Apollo, separar el arranque real de la fábrica de test, mantener salud y subida REST. |
| `src/graphql/schema.graphql`, configuración de Codegen | Declarar el contrato y generar tipos desde el SDL. Mantener separado el SDL exclusivo de test. |
| `src/graphql/contexto.ts` y `resolvers/` | Leer sesión, componer dependencias de la petición y verificar la autorización en cada campo sensible. |
| `src/graphql/loaders.ts` y `seguridad.ts` | Resolver relaciones con agrupación y caché por petición. Integrar límites, permisos y formateo de errores según la capa. |
| `src/services/` y acceso a datos | Reutilizar SQL parametrizado, adaptar pedidos, reportes y reseñas y exponer lecturas en lote. |
| `src/public/js/graphql.js`, sitio, panel y barra | Compartir el transporte y preservar estado. Seleccionar los campos necesarios. |
| `tests/` y checker | Migrar regresiones con el resultado actualizado, cubrir las fallas nuevas y ejecutar tests con datos aislados. |

## Fase 0 — Revisión antes de programar

1. Comprobar las tres verificaciones de la base del TP4 en un entorno descartable. Medir el recorrido REST de pedidos con datos conocidos para la comparativa.
2. Revisar las diferencias que cambian expectativas actuales. El detalle REST de producto inexistente responde `404`, `yo` anónimo responde `401` y el test TP4 de cambio de estado usa un agente anónimo. Las nuevas specs fijan las expectativas GraphQL de los mismos comportamientos antes de migrar los tests.
3. Revisar P-01 a P-08. En particular, el SDL de referencia no enumera todas las operaciones del panel. Mantener CRUD, indicadores y cambio de contraseña depende de acordar su proyección y permisos. El diagnóstico se retira por consigna.
4. Confirmar la versión fijada de Apollo 4 exigida por la materia y documentar su fin de soporte. Aprobar las dependencias, la política de lockfile y el motor de test en las specs que los utilizan.

## Fase 1 — Diseño de contratos e integración

- **Persistencia**. La propuesta conserva los productos y el precio unitario de `pedido_items`. La mesa tiene identidad y número visible, y el pedido puede guardar una FK nula para retiro. Antes de migrar datos, inventariar las mesas y estados históricos sin mapeo directo y acordar cómo tratarlos.
- **Transacciones y lectura**. El servicio concentra validación de existencia, cálculo y escritura de pedido e ítems. Las actualizaciones de estado verifican y cambian el estado de forma atómica. Los loaders invocan lecturas batch parametrizadas y el presupuesto se mide en la capa de acceso a SQL.
- **Acceso y errores**. Aplicar guardias tipadas antes de devolver datos sensibles. Mantener un DTO público para el pedido consultable por ID. El mapeador de errores conserva los códigos de dominio definidos y enmascara las excepciones inesperadas.
- **Pruebas y herramientas**. La fábrica de app acepta configuración de test, fuente de datos y servicios tipados. Los resolvers usan contextos controlados. Supertest cubre sesión real y límites HTTP. Playwright corre sobre una API real que recibe una base descartable independiente y dispone de sus mutaciones de test.
- **Dependencias entre módulos**. Homero aporta la fábrica de app, el contexto base, el catálogo y el precio, verificables con datos aislados. Federico y Nicolás comparten los contratos de dominio y sesión con los módulos que los utilizan. Matías compone loaders y límites sobre esos contratos y coordina con Federico la medición al integrar las lecturas reales. Los responsables del panel y la barra utilizan el cliente definido por Matías.

### Validación prevista en la implementación

1. Regenerar con `npm run codegen` y verificar tipos con `npm run typecheck`.
2. Ejecutar `npm test` sin Docker. Verificar casos unitarios, de resolvers y de HTTP, incluidos errores y permisos.
3. Ejecutar `npm run test:seguridad` y `npm run check:security` con la cobertura migrada.
4. Ejecutar `npm run test:e2e` contra la API de test y sus datos aislados. Verificar pedido enviado y pedido pasado a `LISTO`.
5. Comprobar Docker y las rutas residuales en un entorno separado. Medir con DevTools el mismo recorrido de pedidos empleado en la línea de base.

## Complejidad y decisiones abiertas

Usar una API, un SDL, un cliente común y los servicios existentes. Los adaptadores de persistencia se limitan a las necesidades de test y de lectura de relaciones. Los presupuestos, el tratamiento de datos históricos, el mecanismo de test y la paridad del panel están sujetos a aprobación en [P-01 a P-08](spec.md#decisiones-pendientes).
