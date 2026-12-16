# Tareas 009 — Sesión y autenticación

**Estado** — BORRADOR — PENDIENTE DE REVISIÓN Y APROBACIÓN.

**Entradas** — [spec.md](spec.md) y [plan.md](plan.md).

**Dependencias** — 001 Contratos comunes, 002 Transporte GraphQL y 026 Abuso de alias y límite de login. Estas tareas describen el trabajo previsto; no afirman que se hayan ejecutado pruebas o commits.

## Fase 1 — Preparación y acuerdos

- [ ] T001 [US1, US2, US3] Confirmar la aprobación y las firmas SDL de 001; completar cualquier decisión compartida de identidad en `specs/001-contratos-comunes/spec.md` mediante su propio proceso de revisión.
- [ ] T002 [US1, US3] Acordar con 002 la política de origen, CSRF para `login` y `logout`, el contexto HTTP y el orden de middleware en `specs/002-endpoint/spec.md`.
- [ ] T003 [US1] Acordar con 026 el conteo y presupuesto de intentos para cada login, el comportamiento de aliases y el error `TOO_MANY_REQUESTS` en `specs/026-alias-y-login/spec.md`.
- [ ] T004 [US1, US2, US3] Verificar durante implementación la política del TP4 para hash, expiración, rotación, cookies y revocación; actualizar esta spec si la revisión descubre una discrepancia, antes de escribir pruebas.
- [ ] T005 [US1, US2] Cerrar en revisión de 009 las decisiones abiertas al final de `spec.md` y obtener aprobación de la PR documental antes de iniciar el ciclo TDD.

## Fase 2 — RED: pruebas primero

### US1 — Login

- [ ] T006 [P] [US1] Escribir test de resolver para CA-1 y CA-2 en `tests/graphql/resolvers/auth.test.ts`: credenciales válidas devuelven identidad; usuario desconocido y contraseña incorrecta usan el mismo error público.
- [ ] T007 [P] [US1] Escribir pruebas HTTP GraphQL para CA-1 y CA-3 en `tests/graphql/auth.test.ts`: persistencia de cookie entre peticiones, entrada inválida antes de autenticar y ausencia de detalles sensibles.
- [ ] T008 [US1] Escribir pruebas HTTP para CA-4 y CA-5 en `tests/graphql/seguridad/auth.test.ts`: origen rechazado y uso de login dentro de operación no admitida no ejecutan autenticación.
- [ ] T009 [US1] Escribir prueba integrada del presupuesto CA-6 en `tests/graphql/seguridad/login-limite.test.ts`, usando el control de reloj/contador definido por 026 y verificando conteo por intento admitido.
- [ ] T010 [US1] Ejecutar sólo las pruebas nuevas de login, registrar comando y fallos esperados por comportamiento pendiente; revisar que ningún fallo sea de configuración o infraestructura y registrar el commit `test: registra inicio de sesion GraphQL (rojo)`.

### US2 — Identidad de sesión

- [ ] T011 [P] [US2] Escribir pruebas de resolver/contexto para CA-7 y CA-8 en `tests/graphql/resolvers/yo.test.ts`: identidad de sesión válida y `null` sin sesión, inválida, expirada o revocada.
- [ ] T012 [US2] Escribir prueba de vigencia de identidad para CA-9 en `tests/graphql/yo.test.ts`, una vez acordado el comportamiento de cuenta deshabilitada y rol actualizado.
- [ ] T013 [US2] Ejecutar las pruebas nuevas de `yo`, registrar fallos esperados por comportamiento pendiente y registrar el commit rojo de este grupo, sólo si su evidencia es válida.

### US3 — Logout

- [ ] T014 [P] [US3] Escribir pruebas HTTP de CA-10 y CA-11 en `tests/graphql/logout.test.ts`: revocación del servidor, limpieza de cookie y rechazo al reutilizarla.
- [ ] T015 [P] [US3] Escribir pruebas HTTP de CA-12 y CA-13 en `tests/graphql/seguridad/logout.test.ts`: logout idempotente y rechazo previo al resolver ante CSRF/origen inválidos.
- [ ] T016 [US3] Ejecutar las pruebas nuevas de logout, registrar fallos esperados por comportamiento pendiente y registrar el commit rojo de este grupo, sólo si su evidencia es válida.

## Fase 3 — GREEN: implementación por escenario

- [ ] T017 [US1] Exponer la operación `login(usuario, contrasena): Usuario!` en `src/graphql/schema.graphql` si no quedó integrada desde 001; ejecutar Codegen.
- [ ] T018 [US1] Implementar validación y resolver de login en la estructura GraphQL acordada, delegando autenticación al servicio existente y estableciendo la sesión mediante la capa HTTP del contexto.
- [ ] T019 [US1] Integrar protección de origen, límite por intento y tratamiento de aliases según 002, 026 y 029; no duplicar controles en el resolver.
- [ ] T020 [US1] Ejecutar las mismas pruebas de CA-1 a CA-6 y registrar resultados. Registrar `feat: implementa login GraphQL (verde)` sólo cuando pasen las pruebas requeridas para ese grupo.
- [ ] T021 [US2] Exponer `yo: Usuario` y resolver identidad desde el contexto validado de la petición; asegurar `null` si no hay sesión activa.
- [ ] T022 [US2] Resolver vigencia de rol/cuenta de acuerdo con la decisión aprobada y asegurar que una revocación no deja un contexto reutilizable.
- [ ] T023 [US2] Ejecutar las mismas pruebas de CA-7 a CA-9 y registrar resultados. Registrar `feat: expone identidad de sesión en GraphQL (verde)` sólo cuando pasen las pruebas requeridas para ese grupo.
- [ ] T024 [US3] Exponer `logout: Boolean!`, revocar sesión y tokens CSRF asociados y limpiar la cookie; mantener resultado idempotente sin sesión.
- [ ] T025 [US3] Ejecutar las mismas pruebas de CA-10 a CA-13 y registrar resultados. Registrar `feat: implementa cierre de sesión GraphQL (verde)` sólo cuando pasen las pruebas requeridas para ese grupo.

## Fase 4 — Panel, ayuda y compatibilidad

- [ ] T026 [US1] Migrar el formulario de acceso del panel al cliente GraphQL común cuando ese cliente esté disponible, retirando ejemplos fijos y conservando mensajes como texto. Vincular la prueba del panel con CA-1/CA-2.
- [ ] T027 [US4] Revisar manualmente el contenido de `src/public/admin.html` y `README.md` contra CA-14, retirar contraseñas fijas de ejemplo y explicar `ADMIN_PASSWORD`, `DEMO_PASSWORD`, `DEMO_MODE=true` y la conservación de contraseñas existentes.
- [ ] T028 [US1, US3] Verificar compatibilidad temporal del login REST existente y documentar su retiro sólo cuando la migración acordada lo permita; conservar las pruebas TP4.

## Fase 5 — Verificación y refactor

- [ ] T029 [US1, US2, US3] Ejecutar las pruebas de autenticación completas y `npm test`; si el SDL cambió, ejecutar `npm run codegen` y `npm run typecheck`. Registrar sólo los comandos realmente ejecutados y sus resultados.
- [ ] T030 [US1, US2, US3] Revisar que cookie, CSRF, errores, revocación y permisos cumplen los CA y las correcciones TP4; verificar `git status` y que no se hayan debilitado pruebas existentes.
- [ ] T031 [US1, US2, US3] Si hay refactor justificado, conservar comportamiento, repetir las verificaciones afectadas y registrar un commit `refactor: simplifica sesion GraphQL` separado.
- [ ] T032 [US1, US2, US3] Preparar evidencia de cierre con CA cubiertos, comandos/resultados, secuencia de commits y estado final del repositorio.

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
