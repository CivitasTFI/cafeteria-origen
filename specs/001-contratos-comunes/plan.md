# Plan de implementación 001 — Contratos comunes

**Branch**: `docs/planificacion-tp-final` | **Date**: 2026-12-01 | **Spec**: [spec.md](spec.md)

**Estado** — APROBADA — INTEGRADA EN `develop` como contrato transversal. [Aprobación en PR #11](https://github.com/CivitasTFI/cafeteria-origen/pull/11) · [Aclaración de P-03 en PR #16](https://github.com/CivitasTFI/cafeteria-origen/pull/16).

## Resumen

La interfaz compartida permite desarrollar infraestructura, catálogo, pedidos, identidad y frontend con los mismos tipos. La implementación y las verificaciones se registran en las specs de funcionalidad. [Plan general](../../docs/PLAN-TP-FINAL.md) · [Seguimiento de 001](tasks.md)

## Contexto técnico

| Área | Decisión o punto a revisar |
|---|---|
| Lenguaje y ejecución | TypeScript estricto sin `any`, Node 22 como base coherente con la imagen del TP4. Verificar Codegen con la configuración actual de módulos. |
| Servidor | Express 4 con Apollo Server 4 y el adaptador `@apollo/server/express4`. GraphQL 16, Zod y DataLoader. Fijar las versiones en la spec 002. |
| Almacenamiento | PostgreSQL con el rol restringido que ya usa la app. Mesas, migración de estados y permisos de la tabla se resuelven en la spec 005. |
| Pruebas | Vitest, `executeOperation`, Supertest y Playwright. Propuesta de PostgreSQL local dedicado con el driver existente para probar sin Docker. Los resolvers pueden usar dependencias controladas. Integración HTTP y E2E tienen bases y fixtures separadas. |
| Rendimiento | Medir SQL real con 1 y 20 pedidos. Una lectura de pedidos y tres lotes para ítems, productos y mesas es una referencia de diseño. El CA-9 comprueba la carga por lotes con la implementación medida en 011. |
| Alcance | Consigna completa y paridad aprobada de las pantallas TP4. |

## Constitution Check

| Principio | Evidencia esperada en la revisión |
|---|---|
| I. Contratos compartidos | SDL de referencia, extensiones, matriz de pantallas y roles y errores públicos en [spec.md](spec.md). |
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
└── tasks.md   Tareas y evidencia por criterio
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
3. Revisar las propuestas P-01 a P-08 y aprobar en la PR el SDL, la nulabilidad, los errores, la paridad de pantallas y sus permisos. El diagnóstico se retira por consigna.
4. Confirmar la versión fijada de Apollo 4 exigida por la materia y documentar su fin de soporte. Aprobar las dependencias, la política de lockfile y el motor de test en las specs que los utilizan.

## Fase 1 — Diseño de contratos e integración

- **Persistencia**. Preservar el precio unitario de `pedido_items` y la referencia a los productos dados de baja. Usar el número como PK de mesa y una FK nula para retiro. Inventariar mesas, estados e importes históricos y resolver explícitamente los casos sin conversión directa antes de migrar.
- **Transacciones y lectura**. El servicio concentra validación de existencia, cálculo y escritura de pedido e ítems. Los cambios de estado verifican el estado anterior y escriben de forma atómica. En 011, instrumentar el acceso a PostgreSQL durante la prueba HTTP. Contar sólo las lecturas de la operación luego de preparar las fixtures y registrar los lotes de ítems, productos y mesas para 1 y 20 pedidos. Comprobar los datos y el orden esperados en cada caso, así como el aislamiento entre peticiones.
- **Acceso y errores**. Ejecutar guardias tipadas antes de acceder a datos sensibles. Usar una proyección pública para el detalle de pedido. Probar `data.pedido: null` con `NOT_FOUND` y `data.producto: null` sin error. Probar también los datos parciales al denegar `Mesa.pedidos`, `Pedido.cliente` o los precios de edición. El mapeador conserva los códigos de dominio y enmascara fallos inesperados.
- **Transporte y sesión**. La spec 002 aplica el parser de 100 KiB antes de los parsers globales y conserva salud y subida con sus límites. El contexto comparte sesión y token sincronizado con la subida. Validar origen y, según la operación seleccionada, el token antes de llegar a los resolvers de negocio.
- **Pruebas y herramientas**. La fábrica de app acepta configuración de test, fuente de datos y servicios tipados. Los resolvers usan contextos controlados. Supertest cubre sesión real y límites HTTP. La matriz del CA-10 asigna cada prueba V25–V32 y su resultado observable a la spec correspondiente. Playwright corre sobre una API real con una base descartable independiente y sus mutaciones de test.
- **Dependencias entre módulos**. Homero aporta la fábrica de app, el contexto base, el catálogo y el precio, verificables con datos aislados. Federico y Nicolás comparten los contratos de dominio y sesión con los módulos que los utilizan. Matías compone loaders y límites sobre esos contratos y coordina con Federico la medición al integrar las lecturas reales. Los responsables del panel y la barra utilizan el cliente definido por Matías.

### Integración de la paridad del frontend

| Specs | Entrega y verificación |
|---|---|
| 003 y 004 | Adaptar la consulta de catálogo y el conteo con los mismos filtros. Entregar descripción y precio de servidor al cliente público. Validar el total con paginación mediante CA-13. |
| 005, 006, 007 y 030 | Adaptar el dato opcional del cliente, el modelo de mesa y las proyecciones del panel y el seguimiento. Verificar el flujo de retiro y los permisos del campo mediante CA-15 y la matriz de estados mediante CA-4. |
| 008, 009 y 010 | Usar identidad de sesión para publicar reseñas y entregar ID, usuario, nombre y rol al panel. Reutilizar validación, hash y revocación para el cambio personal de contraseña. Verificar CA-7 y CA-17. |
| 010 con 003, 005 y 009 | Adaptar servicios de productos y reportes para el formulario, indicadores y ventas agrupadas. Probar CRUD, proyección de edición, privilegios y totales históricos mediante CA-14 y CA-16. |
| 002, 010 y 032 | Mantener la subida REST y verificarla con una imagen de test por encima del límite JSON de GraphQL y dentro de los 512 KiB decodificados de la subida. Probar su resultado en el cliente común y sus guardias mediante CA-1 y CA-10. |

### Validación prevista en la implementación

1. Regenerar con `npm run codegen` y verificar tipos con `npm run typecheck`.
2. Ejecutar `npm test` sin Docker. Verificar casos unitarios, de resolvers y de HTTP, incluidos errores y permisos.
3. Ejecutar `npm run test:seguridad` y `npm run check:security` con la cobertura migrada.
4. Ejecutar `npm run test:e2e` contra la API de test y sus datos aislados. Verificar pedido enviado y pedido pasado a `LISTO`.
5. Comprobar Docker y las rutas residuales en un entorno separado. Medir con DevTools el mismo recorrido de pedidos empleado en la línea de base.

## Complejidad y decisiones abiertas

Usar un SDL, un cliente común y los servicios existentes. Los adaptadores de persistencia cubren pruebas, filtros y lecturas de relaciones. Cada responsable detalla la implementación de su spec y registra las mediciones y casos de datos que requieran ajustes. [Decisiones compartidas P-01 a P-08](spec.md#decisiones-del-contrato)
