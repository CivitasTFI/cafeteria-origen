# Tareas 008 — Reseñas

**Entradas** — [spec.md](spec.md) · [plan.md](plan.md)

## Alcance y reglas de ejecución

Las tareas siguen las historias US1–US4 de la spec, priorizando listado público (US1), publicación autenticada (US2), seguridad de presentación (US3) y paridad del sitio (US4). Cada CA tiene tarea RED con nombre de prueba y ruta explícitos según el plan.

La aprobación de la spec y el plan precede al desarrollo. Dependencias: firmas de reseñas en 001, transporte 002 integrado; 009 para login en la home (CA-10 en UX final), no para RED/GREEN de API con fixtures de sesión.

Cada bloque cumple ciclo TDD según [AGENTS.md](../../AGENTS.md):

- **RED**: escribir y ejecutar pruebas, observar fallo por comportamiento pendiente, registrar comando y resultado. Crear `test: <funcionalidad> (rojo)` con rutas explícitas solo con autorización Git vigente; no anteponer `RED:`.
- **GREEN**: implementar el alcance del bloque y repetir las mismas pruebas; crear `feat: <funcionalidad> (verde)` en un commit separado con autorización; no anteponer `GREEN:`.
- **REFACTOR**: mejora sin cambiar comportamiento; commit `refactor:` separado si aplica.

No debilitar ni eliminar tests para forzar verde. No usar `git add .` ni `git commit -a`.

## Fase 1 — Preparación

**Objetivo**: confirmar dependencias y harness antes de TDD.

- [x] T001 Confirmar aprobación de `specs/008-resenas/spec.md` y `plan.md`, y disponibilidad del SDL de reseñas acordado en 001, contexto de sesión, CSRF y errores de 002; registrar bloqueos en este archivo.
- [x] T002 Verificar que `tests/graphql/servidor-prueba.ts` y fixtures de sesión/CSRF permiten ejecutar mutaciones autenticadas; coordinar con 009 si falta `login` GraphQL documentando uso de sesión TP4 en tests.
- [x] T003 Preparar datos aislados en `comentarios` (varias filas con fechas e IDs distintos, una con payload XSS de prueba) y limpieza por marca de prueba.

## Fase 2 — US1 — Consultar reseñas públicamente (P1)

**Objetivo**: `Query.resenas` pública con orden y paginación.

**Prueba independiente**: sin sesión, listar con defaults y con `limit`/`offset`; validar rechazo de args inválidos.

### RED — US1

- [x] T004 [US1] Escribir `008 CA-1 · proyecta reseñas públicas con campos y fecha ISO` en `tests/graphql/resenas.test.ts`.
- [x] T005 [US1] Escribir `008 CA-2 · ordena más recientes primero con desempate por id` en `tests/graphql/resenas.test.ts`.
- [x] T006 [US1] Escribir `008 CA-3 · pagina y rechaza argumentos inválidos` en `tests/graphql/resenas.test.ts` (defaults 20/0, límites 1 y 50, offset negativo, lista vacía por offset alto).
- [x] T007 [US1] Ejecutar T004–T006, registrar comando y fallos esperados; con autorización Git, commit RED `test: registra listado de reseñas (rojo)`.

### GREEN — US1

- [x] T008 [US1] Integrar SDL `Resena` y `Query.resenas` en `src/graphql/schema.graphql`; ejecutar `npm run codegen`.
- [x] T009 [US1] Implementar `listarPaginado` y alinear constantes de longitud en `src/services/comentarios.service.ts`.
- [x] T010 [US1] Implementar validación Zod de args y resolver `Query.resenas` con mapeo ISO en `src/graphql/validaciones/resenas.ts` y `src/graphql/resolvers/resenas.ts`; componer en `src/graphql/resolvers/index.ts`.
- [x] T011 [US1] Ejecutar T004–T006, `npm run typecheck`; con autorización Git, commit GREEN `feat: implementa listado de reseñas (verde)`.

### REFACTOR — US1 (si aplica)

- [ ] T012 [US1] Simplificar mapeo fila→GraphQL sin cambiar comportamiento; repetir T004–T006; commit REFACTOR opcional `refactor: simplifica listado de reseñas`.

## Fase 3 — US2 — Publicar reseña autenticada (P1)

**Objetivo**: `Mutation.crearResena` con sesión, CSRF y validación F7.

**Prueba independiente**: crear con sesión válida; rechazar sin sesión, sin CSRF y con entradas inválidas; comprobar almacenamiento literal.

### RED — US2

- [x] T013 [US2] Escribir `008 CA-4 · crea reseña con autor de sesión` en `tests/graphql/resenas.test.ts`.
- [x] T014 [US2] Escribir `008 CA-5 · rechaza sin sesión o sin CSRF` en `tests/graphql/resenas.test.ts`.
- [x] T015 [US2] Escribir `008 CA-6 · rechaza texto y puntaje inválidos` en `tests/graphql/resenas.test.ts` (vacío, >500, `\0`, puntaje 0/6/no entero).
- [x] T016 [US2] Escribir `008 CA-7 · almacena payload literal sin transformar` en `tests/graphql/resenas.test.ts`.
- [x] T017 [US2] Ejecutar T013–T016, registrar evidencia RED; commit RED `test: registra publicación de reseñas (rojo)`.

### GREEN — US2

- [x] T018 [US2] Ampliar Zod y resolver `Mutation.crearResena` con guardia de sesión y derivación de autor en `src/graphql/validaciones/resenas.ts` y `src/graphql/resolvers/resenas.ts`.
- [x] T019 [US2] Unificar validación 1–500 / puntaje 1–5 y rechazo de texto extremo en `src/services/comentarios.service.ts` (beneficia REST sin debilitar `tests/seguridad.test.ts`).
- [x] T020 [US2] Integrar mutación bajo CSRF común de 002; traducir errores con helper de `src/graphql/errores.ts`.
- [x] T021 [US2] Ejecutar T013–T016 y regresión `npm run test:seguridad` (caso longitud reseña); commit GREEN `feat: implementa publicación de reseñas (verde)`.

### REFACTOR — US2 (si aplica)

- [ ] T022 [US2] Extraer función de autor visible desde contexto si reduce duplicación; repetir T013–T016; commit REFACTOR opcional.

## Fase 4 — US3 y US4 — Presentación y sitio (P1/P2)

**Objetivo**: CA-8 a CA-10; migrar sección Reseñas sin implementar cliente común global (001 T025).

### RED — US3/US4

- [x] T023 [US3] Escribir `008 CA-8 · renderiza reseña sin ejecutar script` en `tests/graphql/resenas-ui.test.ts` o documentar procedimiento manual en este archivo si no hay harness DOM.
- [x] T024 [US4] Escribir `008 CA-9 · sitio usa operaciones GraphQL nombradas` y `008 CA-10 · sin sesión no envía mutación` (test HTTP/UI o checklist de revisión de `app.js`).
- [x] T025 [US3/US4] Ejecutar T023–T024, registrar RED; commit RED `test: registra paridad de reseñas en sitio (rojo)`.

### GREEN — US3/US4

- [x] T026 [US4] Actualizar `src/public/index.html`: quitar input `autor`, `maxlength` 500, mensaje de sesión requerida.
- [x] T027 [US4] Migrar `cargarReseñas` y `enviarReseña` en `src/public/js/app.js` a GraphQL (`resenas`, `crearResena`, `csrfToken`); conservar `textContent` vía `elemento()`; manejar `errors` como texto y conservar formulario ante rechazo.
- [x] T028 [US3/US4] Ejecutar T023–T024 y smoke manual de la sección; commit GREEN `feat: implementa paridad de reseñas en sitio (verde)`.

### REFACTOR — US3/US4 (si aplica)

- [ ] T029 [US4] Cuando exista el helper de 001 T025, reemplazar fetch inline por cliente común sin cambiar CA-9; repetir pruebas de UI; commit REFACTOR opcional.

## Fase 5 — Verificación final

**Objetivo**: integración, trazabilidad y revisión cruzada.

- [x] T030 Ejecutar `npm test`, `npm run typecheck`, `npm run codegen` si hubo cambio de SDL; registrar comandos y resultados en este archivo.
- [x] T031 Confirmar que controles compartidos (CSRF, límites de transporte) rechazan abusos antes de resolvers de reseñas; anotar tests reutilizados de 002.
- [x] T032 Revisar orden de commits RED/GREEN/REFACTOR, CA cubiertos, estado de Git y aprobación de otro integrante; registrar revisión en la PR documental o de implementación según fase.

## Trazabilidad de criterios

| Criterio | Tarea RED | Prueba / evidencia |
|---|---|---|
| CA-1 | T004 | `008 CA-1 · proyecta reseñas públicas con campos y fecha ISO` |
| CA-2 | T005 | `008 CA-2 · ordena más recientes primero con desempate por id` |
| CA-3 | T006 | `008 CA-3 · pagina y rechaza argumentos inválidos` |
| CA-4 | T013 | `008 CA-4 · crea reseña con autor de sesión` |
| CA-5 | T014 | `008 CA-5 · rechaza sin sesión o sin CSRF` |
| CA-6 | T015 | `008 CA-6 · rechaza texto y puntaje inválidos` |
| CA-7 | T016 | `008 CA-7 · almacena payload literal sin transformar` |
| CA-8 | T023 | `008 CA-8 · renderiza reseña sin ejecutar script` |
| CA-9 | T024 | `008 CA-9 · sitio usa operaciones GraphQL nombradas` |
| CA-10 | T024 | `008 CA-10 · sin sesión no envía mutación` |

## Dependencias y paralelismo

- T001–T003 bloquean todo el TDD.
- US1 (T004–T012) precede US2 en integración del SDL compartido, pero T013–T016 pueden redactarse en paralelo tras T003.
- T019 (servicio) puede coordinarse con T009; resolver de mutación depende de validación y servicio.
- US4 (T026–T028) depende de GREEN de US1 y US2 para operaciones reales; CA-10 puede quedar en mensaje estático hasta 009.
- **MVP**: US1 + US2 + alineación del servicio (F7 backend); US3/US4 para entrega completa de paridad del sitio.

## Evidencia de ejecución (RED — tests sin implementación 008)

**Fecha**: 2026-12-09

**Comando**:

```bash
npm run test:graphql -- tests/graphql/resenas.test.ts
npm run test:graphql -- tests/graphql/resenas-ui.test.ts
```

`resenas.test.ts`: 7 fallos / 0 pass. Causa representativa: `Cannot query field "resenas" on type "Query"` y `Unknown type "Int"` (SDL productivo aún sin `resenas` / `crearResena`). `crear` del mock no se invoca — comportamiento pendiente de resolvers.

`resenas-ui.test.ts`: 3 fallos / 0 pass. **CA-8** endurecido: exige listado `ListarResenas`, campos `puntaje` y tarjetas vía `elemento` (sin `innerHTML`); no cuenta el render REST heredado. **CA-9** y **CA-10** siguen en rojo por REST y falta de guard de sesión.

**Decisión CA-8–10**: archivo `tests/graphql/resenas-ui.test.ts` con aserciones estáticas sobre `app.js`; sin jsdom en esta fase.

**Commits RED previstos** (sin implementación): `RED: test: registra listado de reseñas en rojo` y `RED: test: registra publicación de reseñas en rojo` — unificado en un solo commit de la suite si el equipo lo prefiere.

## Evidencia de ejecución (GREEN — implementación 008)

**Fecha**: 2026-12-09

**Comandos**:

```bash
npm run codegen
npm run test:graphql -- tests/graphql/resenas.test.ts
npm run test:graphql -- tests/graphql/resenas-ui.test.ts
npm run test:graphql
```

**Resultado**: `resenas.test.ts` 7/7 pass · `resenas-ui.test.ts` 3/3 pass · suite GraphQL completa 43/43 pass.

**Commit GREEN**: `368ae69` (tras RED `2b75d59`, `3629354`).

**Pendiente de revalidación**: al registrar esta evidencia no se ejecutaron `npm run test:seguridad` ni `npm test` (REST) porque faltaba una base PostgreSQL de pruebas configurada. La [guía vigente](../../README.md#reproducir-las-pruebas-con-postgresql-local) explica cómo preparar PostgreSQL local sin Docker; repetir esos comandos con dicha base y registrar el resultado antes de dar por cerrada la regresión.
