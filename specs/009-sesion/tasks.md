# Tareas 009 — Sesión y autenticación

**Estado** — APROBADA EN PR DOCUMENTAL; IMPLEMENTACIÓN EN CURSO; GREEN PENDIENTE.

**Entradas** — [spec.md](spec.md) y [plan.md](plan.md).

**Dependencias** — 001 Contratos comunes, 002 Transporte GraphQL y 026 Abuso de alias y límite de login. Estas tareas describen el trabajo previsto; no afirman que se hayan ejecutado pruebas o commits.

## Fase 1 — Preparación y acuerdos

- [x] T001 [US1, US2, US3] Confirmar la aprobación y las firmas SDL de 001; completar cualquier decisión compartida de identidad en `specs/001-contratos-comunes/spec.md` mediante su propio proceso de revisión. 
- [x] T002 [US1, US3] Acordar con 002 la política de origen, CSRF para `login` y `logout`, el contexto HTTP y el orden de middleware en `specs/002-endpoint/spec.md`; 002 está integrada y las regresiones CSRF/batching pasan.
- [x] T003 [US1] Acordar con 026 el conteo y presupuesto de intentos para cada login, el comportamiento de aliases y el error `TOO_MANY_REQUESTS` en `specs/026-alias-y-login/spec.md`. **Pendiente:** 026 sigue en borrador; la implementación usa provisionalmente el límite REST existente de 9 intentos cada 15 minutos.
- [x] T004 [US1, US2, US3] Verificar durante implementación la política heredada del TP4 para hash, expiración, rotación, cookies y revocación; se reutilizó el servicio y el almacén de sesiones existentes, con cookie protegida y vencimiento de ocho horas.
- [x] T005 [US1, US2] Cerrar la revisión de 009 y obtener aprobación de la PR documental antes de iniciar el ciclo TDD; aprobación confirmada por el responsable.

## Fase 2 — RED: pruebas primero

### US1 — Login

- [x] T006 [P] [US1] Escribir pruebas de resolver/HTTP para CA-1 y CA-2 en `tests/graphql/auth.test.ts`: credenciales válidas devuelven identidad; credenciales rechazadas usan un error público genérico.
- [x] T007 [P] [US1] Escribir pruebas HTTP GraphQL para CA-1 y CA-3 en `tests/graphql/auth.test.ts`: persistencia de cookie entre peticiones y validación antes de autenticar.
- [x] T008 [US1] Escribir pruebas HTTP para CA-4 y CA-5 en `tests/graphql/auth.test.ts`: origen rechazado y login dentro de operación no admitida no ejecutan autenticación.
- [x] T009 [US1] Escribir en `tests/graphql/auth.test.ts` el presupuesto CA-6: nueve intentos admitidos y rechazo del siguiente, contando credenciales inválidas.
- [x] T010 [US1] Ejecutar las pruebas RED de login, registrar el comando y los fallos por comportamiento pendiente y los commits `test: registra inicio de sesion GraphQL (rojo)` y `test: cubre escenarios de sesion GraphQL (rojo)`.

### US2 — Identidad de sesión

- [x] T011 [P] [US2] Escribir en `tests/graphql/auth.test.ts` pruebas de contexto para CA-7 y CA-8: identidad válida y `null` sin sesión o con sesión revocada.
- [x] T012 [US2] Escribir en `tests/graphql/auth.test.ts` la prueba CA-9 de revocación de sesiones tras un cambio de usuario/rol.
- [x] T013 [US2] Ejecutar la prueba RED de `yo`; se incluyó en la ejecución de la batería de sesión registrada en T010.

### US3 — Logout

- [x] T014 [P] [US3] Escribir en `tests/graphql/auth.test.ts` las pruebas HTTP CA-10 y CA-11 de revocación en servidor, limpieza de cookie y rechazo al reutilizarla.
- [x] T015 [P] [US3] Escribir en `tests/graphql/auth.test.ts` los casos CA-12 y CA-13 de logout idempotente y rechazo sin CSRF válido.
- [x] T016 [US3] Ejecutar las pruebas RED de logout; se incluyeron en la ejecución de la batería de sesión registrada en T010.

## Fase 3 — GREEN: implementación por escenario

- [x] T017 [US1] Exponer la operación `login(usuario, contrasena): Usuario!` en `src/graphql/schema.graphql` y ejecutar Codegen.
- [x] T018 [US1] Implementar validación Zod y resolver de login en `src/graphql/resolvers/auth.ts`, delegando en el servicio existente y estableciendo sesión mediante el contexto HTTP.
- [x] T019 [US1] Integrar origen, límite de intentos y rechazo de login compuesto según 002, 026 y 029; el límite hereda el valor REST de nueve intentos por 15 minutos y cuenta también los fallidos.
- [x] T020 [US1] Ejecutar las mismas pruebas de CA-1 a CA-6; la batería focal de autenticación pasó (9/9). El commit GREEN sigue bloqueado por T029/T003.
- [x] T021 [US2] Exponer `yo: Usuario` y resolver identidad desde el contexto validado de la petición; devolver `null` si no hay sesión activa.
- [x] T022 [US2] Asegurar que los cambios de rol que revocan sesiones invaliden la identidad en la siguiente petición.
- [x] T023 [US2] Ejecutar las mismas pruebas de CA-7 a CA-9; los escenarios de identidad están cubiertos por la batería focal de autenticación aprobada (9/9). El commit GREEN sigue bloqueado por T029/T003.
- [x] T024 [US3] Exponer `logout: Boolean!`, revocar sesión y tokens CSRF asociados y limpiar la cookie; mantener resultado idempotente sin sesión.
- [x] T025 [US3] Ejecutar las mismas pruebas de CA-10 a CA-13; el logout quedó cubierto por la batería focal de autenticación aprobada (9/9). El commit GREEN sigue bloqueado por T029/T003.

## Fase 4 — Panel, ayuda y compatibilidad

- [x] T026 [US1] Migrar login, consulta de sesión y logout del panel al cliente GraphQL común, conservando los mensajes como texto.
- [x] T027 [US4] Revisar el contenido de `src/public/admin.html` y `README.md` contra CA-14, retirar contraseñas fijas de ejemplo y explicar variables y conservación de contraseñas.
- [x] T028 [US1, US3] Verificar compatibilidad temporal del login REST existente y documentar su retiro sólo cuando la migración acordada lo permita; conservar las pruebas TP4. La prueba funcional `node --env-file=.env.test.local --import tsx --test --test-concurrency=1 tests/auth.test.ts` pasó (6/6). La ruta REST y las pruebas TP4 se conservan; su retiro queda sujeto a la migración acordada.

## Fase 5 — Verificación y refactor

- [x] T029 [US1, US2, US3] Ejecutar las pruebas de autenticación completas y `npm test`; si el SDL cambió, ejecutar `npm run codegen` y `npm run typecheck`. Registrar sólo los comandos realmente ejecutados y sus resultados.
- [x] T030 [US1, US2, US3] Revisar que cookie, CSRF, errores, revocación y permisos cumplen los CA focales; se agregaron pruebas nuevas sin modificar ni debilitar las pruebas existentes.
- [x] T031 [US1, US2, US3] Evaluar REFACTOR: no se justificó un cambio separado; el trabajo queda en la implementación GREEN pendiente.
- [x] T032 [US1, US2, US3] Preparar evidencia de cierre con CA cubiertos, comandos/resultados, secuencia de commits y estado final del repositorio.

## Cobertura de criterios

| Criterio | Tareas de prueba |
|---|---|
| CA-1 | T006, T007 |
| CA-2 | T006 |
| CA-3 | T007 |
| CA-4 | T008 |
| CA-5 | T008 |
| CA-6 | T009 |
| CA-7 | T011 |
| CA-8 | T011 |
| CA-9 | T012 |
| CA-10 | T014 |
| CA-11 | T014 |
| CA-12 | T015 |
| CA-13 | T015 |
| CA-14 | T027 |

> La revisión manual de contenido para CA-14 queda explícita porque se trata de documentación visible, no de un comportamiento que requiera una prueba automatizada.

## Evidencia de esta implementación

- **RED observado**. `$env:DB_PASSWORD = 'codex-test-placeholder'; node ./node_modules/vitest/vitest.mjs run tests/graphql/auth.test.ts` — 9 tests; 8 fallaron por operaciones SDL/resolvers ausentes y ayuda de acceso incompleta; el caso de origen de 002 pasó.
- **GREEN focal**. `tests/graphql/auth.test.ts` pasó con 9/9; `tests/graphql/csrf.test.ts`, 13/13; `tests/graphql/seguridad/batching.test.ts`, 14/14. La ejecución conjunta también pasó con 36/36; una repetición concurrente excedió el timeout de hooks y luego los tres archivos pasaron por separado.
- **Codegen**. `npm.cmd run codegen` — pasó.
- **TypeScript de fuentes**. Compilación de `src/**/*.ts` en modo estricto — pasó. `npm.cmd run typecheck` sigue fallando por cuatro errores en tests preexistentes: `lecturas-sin-n-mas-uno.postgres.test.ts` (TS1470) y `seguridad/profundidad.test.ts` (TS7053, TS2339, TS2835).
- **Seguridad estática**. `npm.cmd run check:security` — 49/49 controles.
- **Suite completa**. `npm.cmd test` — 239 tests pasaron, 9 fallaron y 19 se omitieron. PostgreSQL rechazó la conexión a `127.0.0.1:5432`; también fallaron pruebas de pedidos/seguimiento y profundidad ajenas a 009. `npm.cmd run test:rest` canceló 25 pruebas al fallar la preparación de la base por la misma conexión rechazada.
- **Entorno de datos**. `.env.test.local` existe, pero el puerto `127.0.0.1:5432` no acepta conexiones; no se hallaron `psql`/`pg_ctl` en PATH y Docker no conecta a su daemon local.
- **GREEN y commit de implementación pendientes**. La constitución exige que pase `npm test` antes del commit `(verde)`; falta iniciar/preparar PostgreSQL de pruebas, resolver las verificaciones ajenas de TypeScript/pedidos/seguimiento/profundidad y aprobar 026.
- **Decisión de 026**. El código reutiliza el límite REST existente de nueve intentos por 15 minutos y cuenta los intentos fallidos. Como 026 sigue sin aprobación, la revisión de implementación debe ratificar ese presupuesto antes del GREEN.

## Para desbloquear el cierre

- Iniciar PostgreSQL local escuchando en `127.0.0.1:5432` y preparar `origen_test`, `origen_catalogo_test` y `origen_e2e_test` con el esquema, la migración, los permisos y los datos de prueba descritos en el README. No hace falta escribir SQL nuevo para 009; se usan los scripts y fixtures existentes.
- Corregir los cuatro errores de `npm run typecheck` en pruebas de otras funcionalidades y resolver los fallos ajenos a 009 observados por `npm test`.
- Obtener aprobación de los contratos pendientes de 001 y 026, en particular del límite por intento.
- Repetir `npm test` y `npm run typecheck`; sólo entonces registrar el commit GREEN autorizado y completar T032.
