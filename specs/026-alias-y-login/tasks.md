# Tareas 026 — Presupuesto de alias y límite de intentos de 

**Estado** — APROBADA EN PR DOCUMENTAL; IMPLEMENTACIÓN EN CURSO;

**Entradas** — [spec.md](spec.md) y [plan.md](plan.md).

Directorio de feature — specs/026-alias-y-login (SPECIFY_FEATURE_DIRECTORY=specs/026-alias-y-login).

Prioridad — P1 para V26-A (presupuesto de alias) y V26-L (intentos fallidos de login).

## Convenciones y límites
- Las tareas se identifican como TNNN y se ejecutan en el orden indicado, salvo dependencias explícitas.
- Cada historia sigue TDD: RED (escribir/ejecutar el test y comprobar que falla por la ausencia del comportamiento), GREEN (cambio mínimo para hacerlo pasar) y REFACTOR (sólo si existe una mejora justificada y manteniendo la suite en verde).
- Los nombres de tests en este archivo son nombres descriptivos previstos para it(...)/test(...); deben conservarse o actualizarse junto con esta matriz si se renombran.
- No se inicia RED ni implementación hasta que spec.md y plan.md estén aprobados por revisión humana, conforme a la constitución.
- No se agregan cambios SDL, Codegen, SQL, servicios de dominio ni loaders. src/graphql/loaders.ts y src/services/usuarios.service.ts permanecen sin cambios salvo discrepancia contractual aprobada previamente mediante actualización de la spec/plan.
- Los errores GraphQL de ejecución se verifican por errors[].extensions.code, no sólo por HTTP. Para el bloqueo del login detectado en middleware se verifica además HTTP 429, según 002/plan.
- No usar sleep en pruebas de ventanas temporales: inyectar reloj controlable. Aislar y limpiar el estado del limitador por prueba.

## Preparación y criterios de entrada
- [x] T001 — Confirmada aprobación documental informada por el responsable: revisor **fedeheinrich**. Alcance V26-A/V26-L y políticas de 5 alias y 9 fallos/15 minutos verificadas en spec/plan. Evidencia de aprobación aportada en la conversación; URL/registro de PR no disponible localmente.
- [x] T002 — Revisados harnesses `tests/graphql/servidor-prueba.ts`, `tests/e2e/servidor.ts`, scripts npm y suites existentes. Supertest usa loopback, Origin válido y token CSRF; tests GraphQL no disponen de inyección de store/IP para US1; SQL no aplica al conteo puro y exceso de alias debe ocurrir antes de resolvers.
- [x] T003 — Identificadas y preservadas las regresiones REST TP4 indicadas. No se modificaron.

## Historia US1 — Presupuesto de alias (P1)
- [x] T010 — Tests unitarios de conteo creados y pasan (9/9). No se conserva evidencia RED válida: al inicio el módulo ya existía en el workspace; la tarea de cobertura está completa, con desviación TDD documentada.
- [x] T011 — Tests HTTP creados; tras corrección de fixture pasan (4/4), con rechazo previo a resolvers. No se conserva evidencia RED válida por el mismo motivo; la tarea de cobertura está completa, con desviación TDD documentada.
- [x] T012 — Regresiones de profundidad, costo, permisos, batching y tamaño de body verificadas junto con alias y auth: suite focalizada 11 archivos, 103 pruebas aprobadas. La cobertura de batching/tamaño ya existía en sus suites específicas.

Fase GREEN — Implementación mínima
- [x] T020 — Conteo AST implementado y validado con alias raíz/anidados, fragmentos inline/nombrados, selección de operación y fragmentos no usados.
- [x] T021 — Presupuesto integrado en `didResolveOperation`; más de cinco alias devuelve `TOO_MANY_REQUESTS` antes de resolvers.
- [x] T022 — El hook usa la operación seleccionada. Alias, profundidad, costo y permisos pasan en la suite focalizada (39/39). Batching/tamaño de body no se alteraron.
- [x] T023 — HTTP confirma rechazo previo a resolvers/servicios/escrituras. Las guardias de campos protegidos existentes pasan con los cinco contextos configurados.

Fase REFACTOR — Alias
- [x] T024 — Sin refactor: recorrido tipado directo sin duplicación detectada; suite US1 39/39.

## Historia US2 — Límite de intentos fallidos de login (P1)

Fase RED — Tests primero
- [x] T030 — RED parcial: `intentos-login.unit.test.ts` especifica reserva, umbral concurrente y expiración con reloj inyectado. `npm run test:graphql -- tests/graphql/seguridad/intentos-login.unit.test.ts` falla al cargar el módulo todavía inexistente (3 tests, 0 ejecutados); se completarán casos unitarios en GREEN según API implementada.
- [x] T031 — GREEN cubierto por Supertest: fallo, nueve/décimo, bloqueo antes del servicio, IPs separadas bajo trust proxy de test, origen/parseo/batching/alias no consumen reserva. RED previo no registrado; desviación documentada.
- [x] T032 — GREEN cubierto: éxito libera cupo, Zod, combinación/duplicación BAD_USER_INPUT, no enumeración y payload SQL como dato sin sesión. RED previo no registrado.
- [x] T033 — El limitador, autenticación y control de alias enmascaran excepciones como INTERNAL_SERVER_ERROR sin revelar detalles. Prueba directa añadida para excepción del hook; RED previo no registrado.

Fase GREEN — Implementación mínima
- [x] T040 — store por IP con ventana 15 min, nueve reservas/fallos, reloj inyectable, purga y limpieza explícita; unit tests pasan.
- [x] T041 — reserva pre-Apollo, 429 en cupo agotado, login raíz única BAD_USER_INPUT y batching rechazado; tests HTTP pasan.
- [x] T042 — Contexto transporta req.ip de Express y reserva tipada; proxies distintos cubiertos solo en harness confiable.
- [x] T043 — final de respuesta cancela reservas pendientes; origen, parseo y batching previos probados sin consumo.
- [x] T044 — resolver confirma fallo real y Zod BAD_USER_INPUT, libera éxito; auth tests pasan.
- [x] T045 — umbral HTTP, bloqueo antes del servicio, cookie ausente e IP aisladas; ventana cubierta en unit tests con reloj controlable.
- [x] T046 — regresiones REST TP4 preservadas; GraphQL cubre no enumeración, credenciales inválidas, payload SQL y ausencia de sesión.
- [x] T047 — auth/errores/HTTP cubren códigos públicos, sesión y enmascaramiento; suite focalizada aprobada.

Fase GREEN — Frontend y E2E
- [x] T050 — E2E ejecutado por el responsable: primero 9/12 y luego 11/12 pasaron. Se corrigieron los fallos observados en barra; el último fallo admin era la clasificación de errores HTTP, ya corregida. No se conserva RED previo.
- [x] T051 — panel clasifica errores, conserva usuario, limpia password y reactiva botón.
- [x] T052 — barra migra login a GraphQL y mantiene formulario/cola ante fallo.
- [x] T053 — cliente común conserva errors[].extensions.code; no necesitó cambios.
- [ ] T054 — Recorridos implementados: resetear/sembrar, login GraphQL de barra, carga de cola y transición a LISTO; caso de login fallido conserva usuario, limpia contraseña y no abre la cola. Corregida la clasificación del último error E2E admin; falta que el responsable repita E2E y confirme 12/12. No probar el umbral con diez intentos reales: queda cubierto por Supertest/store aislado y reloj controlable (CA-5, CA-6, CA-8, CA-9, CA-13, CA-14).

Fase REFACTOR — Login y frontend
- [x] T060 — refactor no justificado: no se encontró duplicación que compense ampliar el cambio.
- [x] T061 — revisadas transiciones idempotentes, limpieza al finish y ausencia de logs sensibles; store en memoria por proceso, compartido requerido al escalar.

## Matriz de trazabilidad CA → test nombrado → tarea
Cada criterio de aceptación de spec.md queda asociado al menos a un test concreto, su ruta y la tarea RED/GREEN que lo implementa. Los tests HTTP usan Supertest; los tests puros usan Vitest; los tests de resolver usan server.executeOperation; los recorridos de navegador usan Playwright.

Criterio    |    Test nombrado    |    Archivo    |    Tareas
CA-1    |    aceptaCeroAlias, aceptaUnAlias, aceptaCincoAlias, admiteCincoAliasYDevuelveResultado    |    tests/graphql/seguridad/alias.unit.test.ts; tests/graphql/seguridad/alias.http.test.ts    |    T010, T011, T020, T021

CA-2    |    rechazaSeisAlias, rechazaSeisAliasConTooManyRequestsAntesDeResolver    |    tests/graphql/seguridad/alias.unit.test.ts; tests/graphql/seguridad/alias.http.test.ts    |    T010, T011, T020, T021

CA-3    |    cuentaAliasEnCamposAnidados, cuentaAliasEnFragmentoInline, cuentaFragmentoNombradoAlcanzableUnaSolaVez, ignoraFragmentosNoUsados, cuentaSoloLaOperacionSeleccionada    |    tests/graphql/seguridad/alias.unit.test.ts    |    T010, T020, T022

CA-4    |    rechazaAliasExcedidosAunqueHayaCampoProtegido, noEjecutaServiciosNiEscriturasCuandoExcedeAlias, aliasNoOmiteGuardiasDeCamposProtegidos    |    tests/graphql/seguridad/alias.http.test.ts; tests/graphql/seguridad/cola-permisos.test.ts    |    T011, T012, T021, T023

CA-5    |    conservaLimiteDeProfundidadConAliasDentroDelPresupuesto, conservaLimiteDeComplejidadConAliasDentroDelPresupuesto, rechazaBatchingSinReservarLogin, conservaLimiteDeBodySinConsumirLogin, barraIniciaSesionConOperacionGraphQL    |    tests/graphql/seguridad/profundidad.test.ts; tests/graphql/seguridad/complejidad.test.ts; tests/graphql/seguridad/batching.test.ts; tests/graphql/seguridad/tamano-body.test.ts; tests/e2e/barra.spec.ts; tests/e2e/aplicacion.spec.ts    |    T012, T050, T052, T054

CA-6    |    cuentaUnFalloDeCredencialesPorIP, admiteNueveFallosEnVentanaDeQuinceMinutos, adminMuestraErrorGenericoYConservaUsuarioAnteLoginFallido    |    tests/graphql/seguridad/intentos-login.http.test.ts; tests/e2e/aplicacion.spec.ts; tests/e2e/barra.spec.ts    |    T031, T045, T050, T051, T052

CA-7    |    admiteNueveFallosPorIP, reservaCupoParaPeticionesConcurrentes, admiteNueveFallosEnVentanaDeQuinceMinutos    |    tests/graphql/seguridad/intentos-login.unit.test.ts; tests/graphql/seguridad/intentos-login.http.test.ts    |    T030, T031, T040, T045

CA-8    |    rechazaDecimoIntento, bloqueaDecimoIntentoAntesDeAutenticar, bloqueoNoCreaCookieNiConsultaSQL, adminMuestraAvisoDeLimiteSinCambiarDePantalla    |    tests/graphql/seguridad/intentos-login.unit.test.ts; tests/graphql/seguridad/intentos-login.http.test.ts; tests/e2e/aplicacion.spec.ts; tests/e2e/barra.spec.ts    |    T030, T031, T045, T050, T051, T052

CA-9    |    loginCorrectoLiberaReservaYNoConsumeCupo, liberaReservaEnLoginExitoso, barraIniciaSesionConOperacionGraphQL    |    tests/graphql/auth.test.ts; tests/graphql/seguridad/intentos-login.unit.test.ts; tests/e2e/barra.spec.ts    |    T030, T032, T040, T044, T054

CA-10    |    renuevaCupoAlVencerVentana, expiraSoloMarcasAnterioresALaVentana    |    tests/graphql/seguridad/intentos-login.unit.test.ts    |    T030, T040

CA-11    |    loginCombinadoConOtraRaizSeRechazaAntesDeAutenticar, loginDuplicadoPorAliasSeRechazaAntesDeAutenticar    |    tests/graphql/auth.test.ts    |    T032, T041, T044

CA-12    |    noCuentaOrigenRechazado, noCuentaParseoOValidacionGraphQLPrevios, noCuentaBatchingNiAliasRechazados, cancelaReservaNoConsumida    |    tests/graphql/seguridad/intentos-login.http.test.ts; tests/graphql/seguridad/intentos-login.unit.test.ts; tests/graphql/seguridad/batching.test.ts; tests/graphql/seguridad/tamano-body.test.ts    |    T012, T030, T031, T040, T041, T043

CA-13    |    zodBadUserInputCuentaIntentoYNoCreaSesion, barraConservaEstadoAnteLoginFallido    |    tests/graphql/auth.test.ts; tests/e2e/barra.spec.ts; tests/e2e/aplicacion.spec.ts     |    T032, T044, T047, T050, T051, T052, T054

CA-14    |    enmascaraExcepcionDelControlDeAlias, enmascaraExcepcionDelLimitador, enmascaraExcepcionDeAutenticacion, barraConservaEstadoAnteLoginFallido    |    tests/graphql/errores.test.ts; tests/e2e/barra.spec.ts; tests/e2e/aplicacion.spec.ts    |    T033, T043, T047, T050, T051, T052, T054

## Archivos previstos por fase

Crear
- src/graphql/seguridad/alias.ts
- src/graphql/seguridad/intentos-login.ts
- tests/graphql/seguridad/alias.unit.test.ts
- tests/graphql/seguridad/alias.http.test.ts
- tests/graphql/seguridad/intentos-login.unit.test.ts
- tests/graphql/seguridad/intentos-login.http.test.ts

Modificar
- src/graphql/seguridad/presupuestos.ts
- src/graphql/transporte.ts
- src/graphql/contexto.ts
- src/graphql/index.ts
- src/graphql/resolvers/auth.ts
- src/public/js/admin.js
- src/public/js/barra.js
- tests/graphql/auth.test.ts
- tests/graphql/errores.test.ts
- tests/graphql/seguridad/profundidad.test.ts
- tests/graphql/seguridad/complejidad.test.ts
- tests/graphql/seguridad/batching.test.ts
- tests/graphql/seguridad/tamano-body.test.ts
- tests/graphql/seguridad/cola-permisos.test.ts
- tests/seguridad-fuerza-bruta.test.ts (sólo si hay que ajustar regresión heredada; no eliminar cobertura REST)
- tests/seguridad-login.test.ts (sólo si hay que ajustar regresión heredada; no eliminar cobertura REST)
- tests/e2e/barra.spec.ts
- tests/e2e/aplicacion.spec.ts (sólo si se agrega el recorrido E2E del panel)
- tests/auth.test.ts y tests/seguridad.test.ts se mantienen como regresiones heredadas y sólo se modifican si una incompatibilidad real lo exige; cualquier cambio debe conservar su intención de seguridad.

Revisar sin cambio previsto
- src/graphql/seguridad/reglas.ts: no mover el control a validación global ni inspeccionar operaciones no seleccionadas.
- src/graphql/loaders.ts: sin cambios; 026 no agrega relaciones y no introduce N+1.
- src/services/usuarios.service.ts: sin cambios; reutilizar autenticar, SQL parametrizado, bcrypt y sesión.
- src/graphql/schema.graphql, src/graphql/generado/resolvers.ts, codegen.ts: sin cambios SDL/Codegen.
- src/public/js/graphql.js, src/public/admin.html, src/public/barra.html, src/public/index.html, src/public/js/app.js: revisar sólo lo indicado en el plan; modificar únicamente si los tests demuestran una discrepancia.

Riesgos y controles que deben quedar cubiertos
- TP4 — fuerza bruta: no contabilizar toda petición como fallo ni tratar HTTP 200 como éxito de autenticación. Probar fallos reales, éxitos excluidos, reservas concurrentes y expiración.
- TP4 — enumeración y SQL injection: usuario inexistente y contraseña incorrecta deben responder igual; conservar consulta parametrizada y bcrypt. Los tests REST heredados permanecen mientras exista /api/auth/login; añadir equivalentes GraphQL.
- TP4 — sesiones: no emitir/rotar SID ante credenciales incorrectas o bloqueo; conservar cookies, expiración y revocación de 009.
- TP4 — origen/CSRF/proxy: no reservar antes de validar origen; usar req.ip de Express y revisar trust proxy; no confiar en X-Forwarded-For sin configuración confiable.
- V25: alias de introspección también consumen presupuesto; introspección en producción sigue deshabilitada.
- V27/V28: alias no sustituye profundidad ni costo; ejecutar sus regresiones.
- V29: batching continúa rechazado y no consume intentos.
- V30: alias no omite guardias de relaciones/campos sensibles; ejecutar regresión de permisos.
- V31: mensajes genéricos no filtran nombres de campos/esquema ni detalles internos.
- V32: parser de 100 KiB mantiene prioridad; body rechazado no consume cupo.
- Escalado: store en memoria sólo coordina un proceso. Documentar que múltiples instancias requieren store compartido y atomicidad antes de escalar; no implementar infraestructura distribuida en 026.

Verificación de cierre (no ejecutar durante la generación de tareas)
Una vez implementado y revisado, ejecutar en el entorno local y registrar resultados reales:
1. npm test — Vitest, resolvers y pruebas de integración configuradas.
2. npm run typecheck — TypeScript estricto.
3. npm run test:seguridad — suites REST TP4 y GraphQL V25–V32/V26.
4. npm run check:security — análisis de seguridad estático.
5. npm run test:e2e — Playwright con PostgreSQL E2E aislado, resetearE2E y sembrarPedidoBarraE2E.
6. Verificar conteo SQL: exceso de alias y login bloqueado ejecutan cero consultas; login fallido sólo realiza la lectura de usuario necesaria y no crea sesión; las pruebas tests/graphql/lecturas-sin-n-mas-uno.postgres.test.ts mantienen el conteo por lote para 1 y 20 pedidos.
7. Ejecutar npm run codegen sólo si una modificación de SDL fuera aprobada mediante cambio previo de spec/plan; no se espera cambio SDL en 026.
Registrar en PR el comando, entorno, resultado, tests omitidos y cualquier desviación. No declarar pruebas exitosas si no se ejecutaron.

## Dependencias y criterio de finalización
- US1: T010–T024. US2 backend: T030–T047. Frontend/E2E: T050–T054. Refactor: T060–T061.
- Los tests RED de cada historia deben fallar por la funcionalidad faltante antes de su GREEN correspondiente. No aceptar tests que fallen por errores de configuración no relacionados.
- No hay tareas de implementación paralela entre alias y login hasta que estén acordados el plugin de presupuestos y el orden del middleware; después pueden desarrollarse en ramas separadas si no editan simultáneamente src/graphql/transporte.ts, src/graphql/index.ts o src/graphql/seguridad/presupuestos.ts.
- La feature queda lista para revisión cuando todos los CA-1 a CA-14 tengan evidencia, las regresiones TP4 y V25–V32 estén preservadas, y los niveles unitario, resolver, HTTP, seguridad y E2E estén documentados.
- Este archivo sólo desglosa el trabajo. No autoriza a implementar ni ejecutar tareas/tests antes de la aprobación humana.


### Evidencia y decisiones US2 actualizadas
- `npm run typecheck`: correcto.
- `npm run test:graphql -- tests/graphql/seguridad/intentos-login.unit.test.ts tests/graphql/seguridad/intentos-login.http.test.ts tests/graphql/auth.test.ts tests/graphql/errores.test.ts tests/graphql/seguridad`: 14 archivos, 119 pruebas aprobadas.
- `npm run test:graphql -- tests/graphql/auth.test.ts tests/graphql/errores.test.ts tests/graphql/csrf.test.ts tests/graphql/seguridad/intentos-login.http.test.ts tests/graphql/seguridad/alias.unit.test.ts tests/graphql/seguridad/alias.http.test.ts tests/graphql/seguridad/profundidad.test.ts tests/graphql/seguridad/complejidad.test.ts tests/graphql/seguridad/batching.test.ts tests/graphql/seguridad/tamano-body.test.ts tests/graphql/seguridad/cola-permisos.test.ts`: 11 archivos, 103 pruebas aprobadas.
- `npm test`: no completa; 43 archivos pasan y 4 fallan. Tres suites PostgreSQL dan `connect ETIMEDOUT 127.0.0.1:5432`; dos casos de `pedidos.http.test.ts` reciben INTERNAL_SERVER_ERROR en ese mismo entorno sin PostgreSQL. REST no llega a ejecutarse porque falla el paso GraphQL.
- `npm run test:e2e`: hubo una ejecución local bloqueada por `connect ETIMEDOUT 127.0.0.1:5433`. El responsable luego reportó 9/12 y, en la última ejecución, 11/12; el fallo restante quedó corregido y T054 espera la repetición verde.
- El responsable informa que `npm test` pasó después de habilitar PostgreSQL; resultado recibido en conversación, sin nueva ejecución local.
- En la última ejecución E2E del responsable pasaron 11/12; el caso restante distinguía mal errores HTTP del panel. Se ajustó `admin.js` para presentar por separado errores de red, HTTP y GraphQL; falta la repetición verde de Playwright.
- T031/T032/T033 se marcan GREEN aunque no se conserva RED válido previo para la mayor parte de los casos añadidos; la excepción del hook de alias sí tiene prueba directa ahora.
- Trust proxy se activa solo en fixture para simular IP confiables distintas; producción conserva `req.ip` y no confía en cabecera arbitraria.
- T060/T061: refactor no justificado por duplicación; transiciones de reservas revisadas, limpieza de pendientes al finalizar; store en memoria por proceso, sin logs sensibles añadidos.
