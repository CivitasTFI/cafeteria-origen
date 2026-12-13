# Plan del TP Final — Cafetería Origen

**Estado** — TP Final en desarrollo. La propuesta inicial se preparó el 1 de diciembre de 2026 en `docs/planificacion-tp-final`.

## Objetivo y alcance

Migrar la API REST del TP4 a GraphQL y adaptar el sitio público y el panel. La entrega cubre las diez funcionalidades y los ocho controles nuevos de `TP_final_GraphQL.pdf`, conserva las 24 correcciones del TP4 y agrega la pantalla de barra. El módulo React del TP3 es un extra opcional. Las condiciones formales de entrega están en [ENTREGABLES.md](ENTREGABLES.md).

La PR inicial incorporó Spec Kit y las reglas compartidas junto con el contrato transversal 001, aprobado e integrado en `develop`. Las otras 18 specs se preparan y aprueban antes de implementar cada funcionalidad. La revisión inicial del TP4 confirmó el checker estático y dejó pendientes las dos suites dinámicas. La ejecución de la línea de base de 002 registró después `npm test`, `npm run test:seguridad` y `npm run check:security` aprobados en un entorno descartable. [Contrato común 001](../specs/001-contratos-comunes/spec.md) · [PR #11](https://github.com/CivitasTFI/cafeteria-origen/pull/11) · [Evidencia de la línea de base](../specs/002-endpoint/tasks.md#evidencia-de-ejecución)

## Arquitectura propuesta

- **Transporte**. Apollo Server 4 sobre Express 4 con `expressMiddleware`, GraphQL 16 y versiones fijadas. `POST /graphql` sirve operaciones de negocio. Su parser de 100 KiB va antes de los parsers globales y de Apollo. `GET /api/salud` y `POST /api/admin/imagenes` conservan su transporte REST. [Diseño de montaje y build](../specs/002-endpoint/plan.md)
- **Contrato**. `src/graphql/schema.graphql` define la API. Codegen genera los tipos con TypeScript estricto. Contexto por petición con sesión y loaders. Los resolvers validan mutaciones con Zod, verifican permisos y delegan en servicios. Los errores de negocio se exponen en castellano con `extensions.code`.
- **Dominio y datos**. Reutilizar catálogo, precio, sesión y servicios del TP4. Agregar la relación opcional de pedido a mesa y validar las transiciones en el servicio. Mantener el precio unitario histórico de cada ítem y SQL parametrizado. Instrumentar las lecturas en lote de pedidos, productos y mesas.
- **Frontend**. Compartir `src/public/js/graphql.js` para las llamadas de red. Usar documentos nombrados, variables y campos necesarios. Conservar carrito, filtros y formularios cuando falle una operación. La cola pide pendientes y en preparación con ítems y mesa en una operación y refresca cada 10 segundos.
- **Pruebas**. Vitest para unitarios, resolvers e integración HTTP con Supertest. `npm test` y `npm run test:seguridad` se ejecutan desde el host contra PostgreSQL local dedicado a pruebas, separado de la base de desarrollo de Compose. Playwright también se ejecutará en el host contra la API real y una base local E2E independiente, con reset y seed por recorrido. Seguridad y checker cubren la regresión TP4 y las fallas 25–32.

## Inventario de especificaciones

Las claves F1–F10 y V25–V32 corresponden a la numeración de la consigna. Cada directorio contiene `spec.md`, `plan.md` y `tasks.md`.

| Spec | Alcance y dependencia principal | Responsable propuesto |
|---|---|---|
| [001-contratos-comunes](../specs/001-contratos-comunes/spec.md) | SDL, roles, errores, acceso a datos, seguridad y pruebas compartidas | Homero, con revisión de los cuatro |
| [002-endpoint](../specs/002-endpoint/spec.md) | F1 · Transporte, sesión HTTP, tamaño, REST residual. Base 001 | Homero |
| [003-catalogo](../specs/003-catalogo/spec.md) | F2 · Productos, detalle y filtros. 002 y 004 | Homero |
| [004-precio](../specs/004-precio/spec.md) | F3 · Precio de dominio. 001 y catálogo del TP4 | Homero |
| `005-crear-pedido` | F4 · Mesa opcional, validación, total, transacción. 001 y 004 | Federico |
| `006-seguimiento` | F5 · Detalle público por ID. 005 y contrato de lecturas en lote | Federico |
| `007-cola` | F6 · Lista del personal, transiciones y barra. 005 y guardia de 009 | Federico |
| `008-resenas` | F7 · Reseña autenticada y texto seguro. 009 y cliente común | Matías |
| `009-sesion` | F8 · Login, logout y `yo`. Contexto de 001 y 002 | Nicolás |
| `010-admin` | F9 · Usuarios, roles, conectividad, reportes y paridad acordada. 009 y datos de pedidos | Nicolás |
| `011-sin-n-mas-uno` | F10 · Loaders y medición SQL con 20 pedidos. 003, 005 y 006 | Matías |
| [025-introspeccion](../specs/025-introspeccion/spec.md) | V25 · Política de producción. 002 | Homero |
| `026-alias-y-login` | V26 · Presupuesto de alias y límite por intento. 002 y 009 | Nicolás |
| `027-profundidad` | V27 · Presupuesto de profundidad. 002 y relaciones de 001 | Matías |
| `028-complejidad` | V28 · Costo y topes de listas. 002 y paginación de 001 | Matías |
| [029-batching](../specs/029-batching/spec.md) | V29 · Control de batching HTTP. 002 | Homero |
| `030-autorizacion-por-campo` | V30 · Permisos en relaciones sensibles. 005, 006 y 009 | Matías en cobertura, Federico y Nicolás en sus módulos |
| [031-sugerencias](../specs/031-sugerencias/spec.md) | V31 · Mensajes de validación en producción. 002 | Homero |
| [032-tamano-body](../specs/032-tamano-body/spec.md) | V32 · Parser de GraphQL y excepción de imágenes. 002 | Homero |

## Integración del bloque de Homero

Las siete specs **002, 003, 004, 025, 029, 031 y 032** están **aprobadas, implementadas e integradas en `develop`**.

| PR | Merge en `develop` | Alcance |
|---|---|---|
| [#13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) | `6e2e112` | Revisión y aprobación de las siete specs. El commit `5d56798` registró la aprobación antes del primer RED. |
| [#15](https://github.com/CivitasTFI/cafeteria-origen/pull/15) | `b3cb895` | Infraestructura de F1 y evidencia de 002 CA-1 y CA-3 a CA-7. |
| [#17](https://github.com/CivitasTFI/cafeteria-origen/pull/17) | `2ecf3f9` | Implementación aprobada de F2, F3, V25, V29, V31 y V32. La combinación de V29 y V32 acredita 002 CA-2. Incluye las correcciones y verificaciones posteriores a la auditoría del bloque. |

Cada `tasks.md` conserva los ciclos TDD y los resultados por criterio. Quedan para la entrega la coordinación sobre datos históricos y panel, la migración del frontend y las verificaciones globales, incluidos los E2E. [Verificación del bloque](../specs/002-endpoint/tasks.md#verificación-posterior-a-la-auditoría) · [Pendientes de entrega](ENTREGABLES.md)

## Reparto y coordinación

| Integrante | Responsabilidad y contratos compartidos |
|---|---|
| **Homero** | Responsable de toda la planificación SDD y de infraestructura, catálogo y precios. Aporta el SDL, los tipos, la fábrica de app, el contrato del contexto y los comandos de verificación. El catálogo y el precio se desarrollan con TDD y se verifican mediante pruebas reproducibles con datos aislados, de forma independiente del esquema de mesas, el login final y la interfaz. |
| **Federico** | Propuesta de pedidos, mesas, estados y barra. Define y comparte los tipos de filas, las claves de batch y la tabla de transiciones con los módulos que los utilizan. Implementa la cola y el E2E de barista. |
| **Nicolás** | Propuesta de autenticación, usuarios, administración y panel. Define y comparte la interfaz de sesión y la matriz de roles con los módulos que las utilizan. Implementa el panel, la subida y el control por intento de login. |
| **Matías** | Propuesta de reseñas, cliente GraphQL y frontend público, DataLoader y Playwright. Entrega contratos de operaciones, fixtures comunes, validadores de límites y el E2E que envía el pedido. |

El reparto agrupa funcionalidades que comparten reglas, datos e interfaces. Los contratos comunes permiten verificar módulos por separado y la coordinación de los archivos compartidos reduce los conflictos de integración.

### Integración de archivos compartidos

| Archivos o decisiones | Integrador propuesto |
|---|---|
| `schema.graphql`, `Query`, `Mutation` y tipos generados | Homero integra el contrato base y los cambios de F1–F3. Nicolás coordina la composición entre módulos con la revisión de sus responsables. Regenerar a partir del SDL integrado. |
| `package.json`, lockfile, `app.ts` y `server.ts` | Homero integra la configuración y el montaje base. Nicolás coordina los ajustes compartidos de integración, consolida solicitudes de dependencias y mantiene el arranque verificable. |
| Migración de mesas, estados y datos de pedido | Federico. Acordar la forma pública y el contrato batch con Matías y revisar los permisos de PostgreSQL junto con las pruebas. |
| `seguridad.ts`, checker y configuración de pruebas | Matías integra límites y cobertura con aportes de Homero en transporte, Nicolás en autenticación y Federico en campos de pedidos. |
| `graphql.js` | Matías integra el cliente. Federico y Nicolás consumen su interfaz desde barra y panel. |

Trabajar contra tipos, puertos de servicios y fixtures aprobados. Federico puede probar reglas de pedidos antes del montaje HTTP. Nicolás puede probar sesiones y permisos con contextos controlados. Matías puede probar loaders con repositorios de prueba y preparar operaciones de frontend mientras evolucionan los resolvers. La medición de N+1 y los E2E completos se ejecutan al integrar sus dependencias reales. Federico, Nicolás y Matías rotan la coordinación de integración por módulo y mantienen la revisión cruzada.

## Ramas, PRs y TDD

1. Verificar la base de `main` en GitHub. En la auditoría, el PR #10 ya incorporó el contenido de cierre del TP4 y la referencia local de `main` estaba atrasada.
2. Proponer una PR documental desde `docs/planificacion-tp-final` para la constitución y los contratos comunes. Para cada funcionalidad, presentar su spec en una PR y obtener aprobación de otro integrante antes del código.
3. Abrir una rama de implementación por spec, por ejemplo `feat/005-crear-pedido` o `fix/026-alias-y-login`. Hacer que el test de cada CA falle por el motivo esperado. Registrar en este orden `spec: <funcionalidad>` para la especificación, el plan y las tareas; `test: <funcionalidad> (rojo)` para los tests que fallan por el comportamiento pendiente; `feat: <funcionalidad> (verde)` para la implementación que los hace pasar; y `refactor: <funcionalidad>` cuando corresponda. No anteponer `RED:` o `GREEN:`. Si cambia el requisito, actualizar primero la spec en un commit propio.
4. Abrir PRs pequeñas de implementación hacia `main`, con enlace a la spec, comandos ejecutados y evidencia. Preservar los commits rojo y verde al integrar. Se pueden ensamblar módulos en un entorno de integración antes de retirar los routers REST de negocio.
5. Integrar el corte de endpoints y frontend cuando estén disponibles los equivalentes requeridos. Verificar la suite migrada, las dos rutas REST previstas y las protecciones antes de cerrar.

### Sesión autónoma de TDD

Una vez aprobada la spec y preparada la rama, el responsable puede autorizar los commits locales de toda la funcionalidad en un solo pedido. Por ejemplo, puede enviar esta instrucción al agente.

> Autorizo una sesión autónoma de TDD para `003-catalogo`, cuya spec ya está aprobada, en la rama activa `feat/003-catalogo`. Autorizo `git add` y `git commit` locales para RED, GREEN y, si corresponde, REFACTOR hasta terminar esta funcionalidad, según `AGENTS.md`.

El agente comprueba el fallo esperado antes de implementar la funcionalidad, agrupa CA relacionados cuando corresponda y verifica pruebas, staging y atribución según [AGENTS.md](../AGENTS.md). El informe de cierre incluye los CA, las pruebas con resultados, los SHA de los commits y el estado final de Git. Los integrantes conservan la publicación, cambios de rama y revisión de PRs.

### Uso compartido de Spec Kit

Versión común propuesta y probada en esta fase: **1.4.6**. Se puede instalar con `uv tool install specify-cli==1.4.6`. El scaffold ya se inicializó con integración `generic` y scripts Python. Usar Python 3.11 o superior desde el entorno de Specify y trabajar con los [comandos genéricos](speckit-comandos/). Para seleccionar una spec, usar `SPECIFY_FEATURE_DIRECTORY` en la sesión de terminal. Si el CLI conserva una selección local en `.specify/feature.json`, la exclusión de Spec Kit la mantiene fuera de Git.

Cada spec exige pruebas para todos sus CA. La [plantilla de tareas del proyecto](../.specify/templates/tasks-template.md) registra los ciclos RED y GREEN y los refactors aplicables. Al actualizar la integración, verificar que Spec Kit siga resolviendo esta plantilla.

## Secuencia de trabajo y dependencias

Cada funcionalidad avanza según sus dependencias. Las que cuentan con una spec aprobada y contratos acordados pueden desarrollarse en paralelo. La integración y las pruebas de conjunto se coordinan cuando están disponibles los módulos que intervienen.

1. **Preparación de contratos y aprobación de especificaciones.** Revisar la base del TP4 y medir con DevTools el recorrido REST de pedidos para la comparativa. Acordar el contrato 001 y los contratos específicos que consume cada módulo. Los responsables de los módulos redactan escenarios y revisan las specs con la coordinación SDD de Homero. La aprobación de la spec en PR habilita el desarrollo de esa funcionalidad.
2. **Implementación de funcionalidades independientes mediante TDD.** Trabajar con los contratos, tipos y datos de prueba acordados. Registrar el fallo esperado y su commit RED, verificar las pruebas requeridas antes del commit GREEN y registrar REFACTOR por separado cuando corresponda. Con las pruebas de la funcionalidad verificadas, presentar su PR de implementación para revisión.
3. **Integración progresiva de módulos.** Incorporar las PRs revisadas y componer el SDL y el cliente común conforme se satisfagan sus dependencias. Integrar el cambio de REST a GraphQL al disponer de las operaciones equivalentes del sitio y el panel y de la nueva cola de la barra. Verificar el healthcheck y la subida de imágenes.
4. **Verificaciones funcionales, de seguridad y E2E.** Comprobar Codegen, tipos y controles HTTP. Ejecutar desde el host las suites con cobertura del TP4 y de GraphQL sobre PostgreSQL local de test. Con las dependencias integradas, medir las consultas SQL del caso N+1 y ejecutar los dos E2E contra su base local independiente. Verificar por separado que Docker Compose levante la aplicación y su base de desarrollo; Compose no proporciona el PostgreSQL de las suites automatizadas.
5. **Consolidación de documentación y evidencias.** Incorporar al README, a las reflexiones de seguridad y a la bitácora los resultados comprobados de cada módulo. Medir con DevTools el recorrido GraphQL equivalente al de REST y completar la comparativa. Reunir las sesiones exportadas y preparar el video con evidencia real.
6. **Revisión final y entrega.** Verificar el proyecto desde un checkout limpio, resolver las regresiones detectadas y confirmar las evidencias y verificaciones de [ENTREGABLES.md](ENTREGABLES.md). Entregar el enlace al repositorio en el Google Sheet de la materia cuando se cumplan los requisitos.

## Entregables y evidencias

- README final con arranque, comandos por nivel, SDL, ejemplos por operación y enlace al video. Entregar el enlace del repositorio en el Google Sheet de la materia.
- `SEGURIDAD-GRAPHQL.md` con una reflexión por cada falla 25–32, su corrección y su test. `REST-VS-GRAPHQL.md` con caché HTTP, códigos de estado, subida y medición antes/después con DevTools.
- `AGENTS.md`, constitución, specs aprobadas y PRs con TDD trazable. Mantener participación visible de cada integrante.
- Al menos tres exportaciones en `docs/sesiones/`, una de spec, una de implementación con TDD y una de seguridad. Revisar las exportaciones y excluir contenido privado. Verificar los trailers `Co-authored-by` en cada commit asistido por agentes según `AGENTS.md`.
- `USO-DE-IA.md` con al menos cinco entradas, dos sobre fallas 25–32, y qué se pidió, qué se detectó y cómo se corrigió. Video de 3–5 minutos con spec, rojo, verde y un error de agente corregido.

## Decisiones para el equipo

Estas propuestas técnicas son el punto de partida de las specs. Los planes aprobados del bloque integrado documentan las decisiones aplicadas. Los responsables revisan las firmas, nulabilidad, resultados, permisos y límites compartidos y adjuntan las mediciones en las PRs de sus specs. [Contrato común 001](../specs/001-contratos-comunes/spec.md)

- **P-01 · SDL y errores.** Conservar el SDL de referencia como base y aplicar las extensiones de 001 para paridad y límites. Usar los códigos públicos de 001 y mensajes en castellano. Para un ID válido inexistente, `producto` devuelve `null` sin error y `pedido` devuelve `data.pedido: null` con `NOT_FOUND`.
- **P-02 · Mesas y datos históricos.** Usar el número entero positivo de mesa como PK y serializarlo como `Mesa.id`. `mesaId` referencia ese número y la FK nula representa retiro. Inventariar mesas históricas, incorporar sus números válidos al catálogo y revisar los valores sin equivalencia antes de migrar. Conservar `cliente` opcional para el panel de `ADMIN`.
- **P-03 · Estados y permisos.** Mapear `abierto`, `preparando`, `listo` y `entregado` a los estados de 001. Aplicar la secuencia definida, con cancelación sólo desde `PENDIENTE`. `BARISTA`, `MOZO` y `ADMIN` leen la cola. `BARISTA` y `ADMIN` cambian el estado. El panel de `ADMIN` puede completar `ENTREGADO`. Confirmar las guardias de cada campo en la matriz y seguir el reparto propuesto.
- **P-04 · Paridad y CSRF.** Conservar menús, pedidos, reseñas y las acciones reales del panel mediante la matriz de 001. Retirar el diagnóstico. Habilitar `csrfPrevention`, exigir JSON y validar origen. Enviar el token sincronizado de `csrfToken` en mutaciones distintas de login y en la subida de imágenes. La excepción de login sólo aplica si la operación ejecuta exclusivamente `login`.
- **P-05 · Fechas e importes.** Emitir UTC en ISO 8601 y filtrar reportes por `[desde, hasta)`. Usar pesos enteros y el precio unitario histórico del ítem. Verificar decimales y rango de `Int` antes de migrar. El conteo de pedidos registrados incluye los cancelados y los indicadores de venta los excluyen. El ticket promedio admite fracciones.
- **P-06 · Límites y medición.** Proponer 20 resultados por defecto y 50 como máximo por página, con orden estable, `limit` entre 1 y 50 y `offset` no negativo. Usar profundidad 6 y hasta 5 alias por operación. Ponderar el costo por campo y cardinalidad y calibrar el umbral de 028 con las operaciones legítimas medidas. Deshabilitar batching y limitar el JSON de GraphQL a 100 KiB, con HTTP `413` ante exceso. Comparar SQL real con 1 y 20 pedidos para verificar la carga por lotes. El conteo inicial de diseño sirve como referencia.
- **P-07 · Pruebas sin Docker.** Usar PostgreSQL local dedicado a pruebas con el driver existente y fixtures aisladas. Ejecutar unitarios y resolvers con dependencias controladas, Supertest contra la app de prueba y Playwright en el host contra la API real. Mantener bases locales descartables separadas para integración HTTP y E2E; reservar `resetear` y `sembrar` para el esquema de test. Docker Compose se conserva para el arranque y la verificación de la aplicación, no como proveedor de la base de pruebas.
- **P-08 · Revisión e integración.** Usar Spec Kit 1.4.6 con integración genérica y referenciar la consigna incluida en la rama documental. Proponer esa PR a `main`. Revisar y aprobar cada spec de funcionalidad antes de su implementación, conservar los commits RED y GREEN al integrar y registrar los refactors aplicables por separado.
