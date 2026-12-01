# Plan del TP Final — Cafetería Origen

**Estado** — Propuesta para revisión del equipo. Preparada el 1 de diciembre de 2026 en `docs/planificacion-tp-final`.

## Objetivo y alcance

Migrar la API REST del TP4 a GraphQL y adaptar el sitio público y el panel. La entrega cubre las diez funcionalidades y los ocho controles nuevos de `TP_final_GraphQL.pdf`, conserva las 24 correcciones del TP4 y agrega la pantalla de barra. El módulo React del TP3 es un extra opcional y queda fuera del objetivo del 1 al 7 de diciembre. La fecha límite académica es el **21 de diciembre de 2026**.

La primera PR reúne Spec Kit, las reglas compartidas y [la spec 001](../specs/001-contratos-comunes/spec.md). Las otras 18 specs se preparan y aprueban antes de implementar cada funcionalidad. La línea de base TP4 se valida en una instalación descartable con `npm test`, `npm run test:seguridad` y `npm run check:security`. La auditoría confirmó el checker estático y dejó ambas suites dinámicas pendientes.

## Arquitectura propuesta

- **Transporte**. Apollo Server 4 sobre Express 4 con `expressMiddleware`, GraphQL 16 y versiones fijadas. `POST /graphql` sirve operaciones de negocio. `GET /api/salud` y `POST /api/admin/imagenes` son las excepciones REST previstas. El parser de GraphQL se configura antes del middleware de Apollo y tiene un límite propio.
- **Contrato**. `src/graphql/schema.graphql` define la API. Codegen genera los tipos con TypeScript estricto. Contexto por petición con sesión y loaders. Los resolvers validan mutaciones con Zod, verifican permisos y delegan en servicios. Los errores de negocio se exponen en castellano con `extensions.code`.
- **Dominio y datos**. Reutilizar catálogo, precio, sesión y servicios del TP4. Agregar la relación opcional de pedido a mesa y validar las transiciones en el servicio. Mantener el precio unitario histórico de cada ítem y SQL parametrizado. Instrumentar las lecturas en lote de pedidos, productos y mesas.
- **Frontend**. Compartir `src/public/js/graphql.js` para las llamadas de red. Usar documentos nombrados, variables y campos necesarios. Conservar carrito, filtros y formularios cuando falle una operación. La cola pide pendientes y en preparación con ítems y mesa en una operación y refresca cada 10 segundos.
- **Pruebas**. Vitest para unitarios, resolvers e integración HTTP con Supertest. `npm test` usa datos aislados sin Docker. Seguridad y checker cubren la regresión TP4 y las fallas 25–32. Playwright usa la API real con reset y seed de test para enviar un pedido y llevarlo a `LISTO`.

## Inventario de especificaciones

Las claves F1–F10 y V25–V32 corresponden a la numeración de la consigna. Cada directorio contiene `spec.md`, `plan.md` y `tasks.md`.

| Spec | Alcance y dependencia principal | Responsable propuesto |
|---|---|---|
| [001-contratos-comunes](../specs/001-contratos-comunes/spec.md) | SDL, roles, errores, acceso a datos, seguridad y pruebas compartidas | Homero, con revisión de los cuatro |
| `002-endpoint` | F1 · Transporte, sesión HTTP, tamaño, REST residual. Base 001 | Homero |
| `003-catalogo` | F2 · Productos, detalle y filtros. 002 y 004 | Homero |
| `004-precio` | F3 · Precio de dominio. 001 y catálogo del TP4 | Homero |
| `005-crear-pedido` | F4 · Mesa opcional, validación, total, transacción. 001 y 004 | Federico |
| `006-seguimiento` | F5 · Detalle público por ID. 005 y contrato de lecturas en lote | Federico |
| `007-cola` | F6 · Lista del personal, transiciones y barra. 005 y guardia de 009 | Federico |
| `008-resenas` | F7 · Reseña autenticada y texto seguro. 009 y cliente común | Matías |
| `009-sesion` | F8 · Login, logout y `yo`. Contexto de 001 y 002 | Nicolás |
| `010-admin` | F9 · Usuarios, roles, conectividad, reportes y paridad acordada. 009 y datos de pedidos | Nicolás |
| `011-sin-n-mas-uno` | F10 · Loaders y medición SQL con 20 pedidos. 003, 005 y 006 | Matías |
| `025-introspeccion` | V25 · Política de producción. 002 | Homero |
| `026-alias-y-login` | V26 · Presupuesto de alias y límite por intento. 002 y 009 | Nicolás |
| `027-profundidad` | V27 · Presupuesto de profundidad. 002 y relaciones de 001 | Matías |
| `028-complejidad` | V28 · Costo y topes de listas. 002 y paginación de 001 | Matías |
| `029-batching` | V29 · Control de batching HTTP. 002 | Homero |
| `030-autorizacion-por-campo` | V30 · Permisos en relaciones sensibles. 005, 006 y 009 | Matías en cobertura, Federico y Nicolás en sus módulos |
| `031-sugerencias` | V31 · Mensajes de validación en producción. 002 | Homero |
| `032-tamano-body` | V32 · Parser de GraphQL y excepción de imágenes. 002 | Homero |

## Reparto y coordinación

| Integrante | Entrega propia y contrato que desbloquea a otros |
|---|---|
| **Homero** | Responsable de toda la planificación SDD y de infraestructura, catálogo y precios. Entrega composición, tipos, contrato del contexto y un módulo con TDD y pruebas reproducibles. Puede terminar catálogo y precio sin el esquema físico de mesas, el login final ni la UI. |
| **Federico** | Propuesta de pedidos, mesas, estados y barra. Entrega temprano tipos de filas, claves de batch y tabla de transiciones. Implementa la cola y el E2E de barista. |
| **Nicolás** | Propuesta de autenticación, usuarios, administración y panel. Entrega temprano la interfaz de sesión y la matriz de roles. Implementa el panel, la subida y el control por intento de login. |
| **Matías** | Propuesta de reseñas, cliente GraphQL y frontend público, DataLoader y Playwright. Entrega contratos de operaciones, fixtures comunes, validadores de límites y el E2E que envía el pedido. |

### Integración de archivos compartidos

| Archivos o decisiones | Integrador propuesto |
|---|---|
| `schema.graphql`, `Query`, `Mutation` y tipos generados | Homero hasta entregar F1–F3. Nicolás después, con revisión de cada dueño de módulo. Regenerar a partir del SDL integrado. |
| `package.json`, lockfile, `app.ts` y `server.ts` | Homero para la base. Nicolás después del traspaso. Consolidar solicitudes de dependencias y mantener el arranque verificable. |
| Migración de mesas, estados y datos de pedido | Federico. Acordar la forma pública y el contrato batch con Matías y revisar los permisos de PostgreSQL junto con las pruebas. |
| `seguridad.ts`, checker y configuración de pruebas | Matías integra límites y cobertura con aportes de Homero en transporte, Nicolás en autenticación y Federico en campos de pedidos. |
| `graphql.js` | Matías integra el cliente. Federico y Nicolás consumen su interfaz desde barra y panel. |

Trabajar contra tipos, puertos de servicios y fixtures aprobados. Federico puede probar reglas de pedidos antes del montaje HTTP. Nicolás puede probar sesiones y permisos con contextos controlados. Matías puede probar loaders con repositorios de prueba y preparar operaciones de frontend mientras evolucionan los resolvers. La medición de N+1 y los E2E completos se ejecutan al integrar sus dependencias reales. Después del traspaso de Homero, Federico, Nicolás y Matías rotan la coordinación de integración y mantienen revisión cruzada.

## Ramas, PRs y TDD

1. Verificar la base de `main` en GitHub. En la auditoría, el PR #10 ya incorporó el contenido de cierre del TP4 y la referencia local de `main` estaba atrasada.
2. Proponer una PR documental desde `docs/planificacion-tp-final` para la constitución y los contratos comunes. Para cada funcionalidad, presentar su spec en una PR y obtener aprobación de otro integrante antes del código.
3. Abrir una rama de implementación por spec, por ejemplo `feat/005-crear-pedido` o `fix/026-alias-y-login`. Hacer que el test de cada CA falle por el motivo esperado. Registrar `spec: …`, `test: … (rojo)`, `feat: … (verde)` y `refactor: …` cuando corresponda. Si cambia el requisito, actualizar primero la spec en un commit propio.
4. Abrir PRs pequeñas de implementación hacia `main`, con enlace a la spec, comandos ejecutados y evidencia. Preservar los commits rojo y verde al integrar. Se pueden ensamblar módulos en un entorno de integración antes de retirar los routers REST de negocio.
5. Integrar el corte de endpoints y frontend cuando estén disponibles los equivalentes requeridos. Verificar la suite migrada, las dos rutas REST previstas y las protecciones antes de cerrar.

### Sesión autónoma de TDD

Una vez aprobada la spec y preparada la rama, el responsable puede autorizar los commits locales de toda la funcionalidad en un solo pedido. Por ejemplo, puede enviar esta instrucción al agente.

> Autorizo una sesión autónoma de TDD para `003-catalogo`, cuya spec ya está aprobada, en la rama activa `feat/003-catalogo`. Autorizo `git add` y `git commit` locales para RED, GREEN y, si corresponde, REFACTOR hasta terminar esta funcionalidad, según `AGENTS.md`.

El agente comprueba el fallo esperado antes de implementar la funcionalidad, agrupa CA relacionados cuando corresponda y verifica pruebas, staging y atribución según [AGENTS.md](../AGENTS.md). El informe de cierre incluye los CA, las pruebas con resultados, los SHA de los commits y el estado final de Git. Los integrantes conservan la publicación, cambios de rama y revisión de PRs.

### Uso compartido de Spec Kit

Versión común propuesta y probada en esta fase: **1.4.6**. Se puede instalar con `uv tool install specify-cli==1.4.6`. El scaffold ya se inicializó con integración `generic` y scripts Python. Usar Python 3.11 o superior desde el entorno de Specify y trabajar con los [comandos genéricos](speckit-comandos/). Para seleccionar una spec, usar `SPECIFY_FEATURE_DIRECTORY` en la sesión de terminal. Si el CLI conserva una selección local en `.specify/feature.json`, la exclusión de Spec Kit la mantiene fuera de Git.

## Plan intensivo · 1–7 de diciembre de 2026

| Día | Resultado que permite seguir |
|---|---|
| **1** | Revisar este PR, validar TP4 y medir en DevTools el recorrido REST de pedidos. Acordar el contrato 001 y revisar primero las specs que desbloquean módulos. |
| **2** | Homero trabaja transporte y precio. Federico prepara reglas de pedidos y mesas. Nicolás avanza sesión. Matías prepara cliente, fixtures y límites. Cada bloque arranca después del visto bueno de su spec. |
| **3** | Homero cierra catálogo, detalle, filtros y precio con sus pruebas y entrega al equipo SDL, tipos, fábrica de app y comandos. Integrar los PRs listos. Nicolás toma la integración de archivos comunes. |
| **4** | Integrar pedidos, sesión, autorización por campo y loaders. Contar consultas SQL y verificar controles de integración HTTP. |
| **5** | Completar panel, sitio y barra. Ejecutar los dos E2E y verificar la transición a GraphQL con la subida y el healthcheck REST. |
| **6** | Ejecutar la batería completa, typecheck y Codegen. Comprobar Compose, revisar los entregables y medir el recorrido equivalente en GraphQL. |
| **7** | Usar el margen para corregir regresiones, grabar el video, verificar el checkout y entregar si se cumplen los criterios. |

El objetivo de Homero para el día 3 requiere cerrar primero los contratos y la infraestructura mínima. Los dueños de cada módulo pueden redactar escenarios y revisar sus specs durante la preparación SDD a cargo de Homero.

## Entregables y evidencias

- README final con arranque, comandos por nivel, SDL, ejemplos por operación y enlace al video. Entregar el enlace del repositorio en el Google Sheet de la materia.
- `SEGURIDAD-GRAPHQL.md` con una reflexión por cada falla 25–32, su corrección y su test. `REST-VS-GRAPHQL.md` con caché HTTP, códigos de estado, subida y medición antes/después con DevTools.
- `AGENTS.md`, constitución, specs aprobadas y PRs con TDD trazable. Mantener participación visible de cada integrante.
- Al menos tres exportaciones en `docs/sesiones/`, una de spec, una de implementación con TDD y una de seguridad. Revisar las exportaciones y excluir contenido privado. Verificar los trailers `Co-authored-by` en cada commit asistido por agentes según `AGENTS.md`.
- `USO-DE-IA.md` con al menos cinco entradas, dos sobre fallas 25–32, y qué se pidió, qué se detectó y cómo se corrigió. Video de 3–5 minutos con spec, rojo, verde y un error de agente corregido.

## Decisiones para el equipo

- **P-01**. Ratificar los nombres y nulabilidad del SDL y el tratamiento de producto y pedido inexistentes.
- **P-02**. Aprobar el catálogo de mesas, la equivalencia de ID y número, el mapeo histórico, el dato `cliente` y el procedimiento para volúmenes previos.
- **P-03**. Ratificar el reparto, la rotación, roles de cola y cambio, guardias por campo y camino para marcar `ENTREGADO`.
- **P-04**. Definir la paridad administrativa, el alcance de baja de reseñas y el mecanismo de CSRF para GraphQL y la subida.
- **P-05**. Acordar pesos y valores históricos, semántica de fechas del reporte y tratamiento de pedidos cancelados.
- **P-06**. Acordar paginación, presupuestos de seguridad, codes de protocolo y conteo SQL verificable.
- **P-07**. Elegir el motor sin Docker y el aislamiento de fixtures y datos E2E.
- **P-08**. Ratificar ramas y política de integración, versión común de Spec Kit y distribución de la consigna en la PR documental.
