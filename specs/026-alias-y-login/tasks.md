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
- [ ] T001 — Confirmar aprobación y línea base documental. Verificar aprobación de spec.md y plan.md, alcance V26-A/V26-L, política de 5 alias y 9 fallos/15 minutos. Registrar responsable y revisor en la PR. No modificar código.
- [ ] T002 — Identificar harnesses y estado heredado. Revisar tests/graphql/servidor-prueba.ts, tests/e2e/servidor.ts, configuración de Vitest/Playwright y scripts npm test, npm run test:seguridad, npm run check:security y npm run test:e2e. Confirmar cómo aislar la IP/store y cómo contar consultas SQL en integración. No cambiar configuración salvo necesidad justificada.
- [ ] T003 — Confirmar regresiones TP4 que permanecen activas. Mantener identificadas tests/auth.test.ts, tests/seguridad-fuerza-bruta.test.ts, tests/seguridad-login.test.ts y tests/seguridad.test.ts. La cobertura REST se conserva mientras /api/auth/login siga montado; la evidencia GraphQL nueva se agrega en tests/graphql/auth.test.ts y tests/graphql/seguridad/.

## Historia US1 — Presupuesto de alias (P1)
Fase RED — Tests primero
- [ ] T010 — RED: especificar el conteo AST de alias. Crear tests/graphql/seguridad/alias.unit.test.ts. Agregar los tests nombrados aceptaCeroAlias, aceptaUnAlias, aceptaCincoAlias, rechazaSeisAlias, cuentaAliasEnCamposAnidados, cuentaAliasEnFragmentoInline, cuentaFragmentoNombradoAlcanzableUnaSolaVez, ignoraFragmentosNoUsados y cuentaSoloLaOperacionSeleccionada. Cubrir fragmentos referenciados desde más de un lugar sin volver a contar la misma definición. Vincula CA-1 y CA-3. Ejecutar el archivo y confirmar RED por ausencia del módulo/función de conteo.
- [ ] T011 — RED: especificar el rechazo HTTP antes de resolvers. Crear tests/graphql/seguridad/alias.http.test.ts, usando tests/graphql/servidor-prueba.ts y Supertest. Agregar admiteCincoAliasYDevuelveResultado, rechazaSeisAliasConTooManyRequestsAntesDeResolver, noEjecutaServiciosNiEscriturasCuandoExcedeAlias y rechazaAliasExcedidosAunqueHayaCampoProtegido. Comprobar errors[].extensions.code === "TOO_MANY_REQUESTS" y cero llamadas a resolvers/servicios/SQL cuando se excede el máximo. Vincula CA-1, CA-2 y CA-4. Confirmar RED.
- [ ] T012 — RED: fijar regresiones de límites y autorización existentes. Ampliar los tests existentes conservaLimiteDeProfundidadConAliasDentroDelPresupuesto en tests/graphql/seguridad/profundidad.test.ts, conservaLimiteDeComplejidadConAliasDentroDelPresupuesto en tests/graphql/seguridad/complejidad.test.ts, rechazaBatchingSinReservarLogin en tests/graphql/seguridad/batching.test.ts, conservaLimiteDeBodySinConsumirLogin en tests/graphql/seguridad/tamano-body.test.ts y aliasNoOmiteGuardiasDeCamposProtegidos en tests/graphql/seguridad/cola-permisos.test.ts. Vincula CA-4 y CA-5. Confirmar RED sólo para las aserciones nuevas; no debilitar las pruebas V25–V32 existentes.

Fase GREEN — Implementación mínima
- [ ] T020 — GREEN: implementar el conteo puro del AST. Crear src/graphql/seguridad/alias.ts. Recibir DocumentNode y OperationDefinitionNode; recorrer campos raíz/anidados, fragmentos inline y fragmentos nombrados alcanzables; contar sólo campos con alias; visitar cada definición de fragmento una sola vez; ignorar fragmentos no usados y operaciones no seleccionadas. No agregar excepciones para introspección. Hacer pasar alias.unit.test.ts (CA-1, CA-3).
- [ ] T021 — GREEN: integrar el presupuesto en el plugin existente. Modificar src/graphql/seguridad/presupuestos.ts para ejecutar el conteo en el hook didResolveOperation junto con profundidad y costo, antes de resolvers. Rechazar más de cinco alias con error público TOO_MANY_REQUESTS. Mantener un único plugin/orden serial y no mover el control a un resolver. Hacer pasar alias.http.test.ts (CA-1, CA-2, CA-4).
- [ ] T022 — GREEN: comprobar operación seleccionada y compatibilidad de límites. Ajustar únicamente lo necesario en el plugin para que se mida la operación seleccionada y no se cuenten fragmentos inalcanzables ni operaciones no ejecutadas. Hacer pasar las regresiones de profundidad, complejidad, batching, tamaño de body y autorización por campo (CA-4, CA-5). No modificar src/graphql/seguridad/reglas.ts salvo que aparezca una necesidad documentada y compatible con el plan.
- [ ] T023 — GREEN: verificar ausencia de efectos laterales y consultas. Completar en alias.http.test.ts la comprobación de cero llamadas a servicios/escrituras/SQL para exceso de alias y confirmar que los campos protegidos mantienen UNAUTHENTICATED/FORBIDDEN cuando la operación está dentro del presupuesto (CA-2, CA-4, CA-5).

Fase REFACTOR — Alias
- [ ] T024 — REFACTOR: simplificar el recorrido AST sin cambiar semántica. Sólo si los tests justifican una mejora, reducir duplicación o aclarar tipos/helpers de src/graphql/seguridad/alias.ts y src/graphql/seguridad/presupuestos.ts. Reejecutar alias.unit.test.ts, alias.http.test.ts y regresiones V27–V30. No crear plugins concurrentes ni reglas globales que inspeccionen operaciones no seleccionadas.

## Historia US2 — Límite de intentos fallidos de login (P1)

Fase RED — Tests primero
- [ ] T030 — RED: especificar la ventana y las reservas concurrentes. Crear tests/graphql/seguridad/intentos-login.unit.test.ts. Agregar admiteNueveFallosPorIP, rechazaDecimoIntento, renuevaCupoAlVencerVentana, expiraSoloMarcasAnterioresALaVentana, reservaCupoParaPeticionesConcurrentes, confirmaFalloComoMarcaTemporal, liberaReservaEnLoginExitoso, cancelaReservaNoConsumida, aislaContadoresPorIP y limpiaEstadoEntrePruebas. Inyectar reloj; no usar esperas reales. Vincula CA-7, CA-9 y CA-10. Confirmar RED.
- [ ] T031 — RED: especificar el comportamiento HTTP de login por IP. Crear tests/graphql/seguridad/intentos-login.http.test.ts con Supertest. Agregar cuentaUnFalloDeCredencialesPorIP, admiteNueveFallosEnVentanaDeQuinceMinutos, bloqueaDecimoIntentoAntesDeAutenticar, bloqueoNoCreaCookieNiConsultaSQL, aislaCuposPorIP, noCuentaOrigenRechazado, noCuentaParseoOValidacionGraphQLPrevios, noCuentaBatchingNiAliasRechazados y noCuentaPeticionQueNoLlegaAlResolver. Verificar HTTP 429 y TOO_MANY_REQUESTS para cupo agotado. Vincula CA-6, CA-7, CA-8 y CA-12. Confirmar RED.
- [ ] T032 — RED: completar pruebas de resolver y contrato de autenticación. Ampliar tests/graphql/auth.test.ts con loginCorrectoLiberaReservaYNoConsumeCupo, loginCombinadoConOtraRaizSeRechazaAntesDeAutenticar, loginDuplicadoPorAliasSeRechazaAntesDeAutenticar, zodBadUserInputCuentaIntentoYNoCreaSesion, usuarioInexistenteYContrasenaIncorrectaNoSeEnumeran y payloadSqlNoAlteraAutenticacion. Usar server.executeOperation para reglas del resolver y Supertest para comportamiento que depende de IP/cookie. Vincula CA-9, CA-11 y CA-13. Confirmar RED.
- [ ] T033 — RED: especificar errores inesperados sin filtrar detalles. Ampliar tests/graphql/errores.test.ts con enmascaraExcepcionDelControlDeAlias, enmascaraExcepcionDelLimitador y enmascaraExcepcionDeAutenticacion. Verificar INTERNAL_SERVER_ERROR, mensaje genérico y ausencia de stack, IP, usuario o contraseña en la respuesta. Vincula CA-14. Confirmar RED.

Fase GREEN — Implementación mínima
- [ ] T040 — GREEN: implementar el store de intentos y reservas. Crear src/graphql/seguridad/intentos-login.ts con ventana móvil de 15 minutos por IP, máximo de nueve fallos, reservas en curso, confirmación de fallo, liberación por éxito y cancelación de reserva no consumida. Inyectar reloj, purgar marcas vencidas sin timers permanentes y exponer limpieza explícita para tests. Contabilizar fallos vigentes + reservas al reservar para evitar superar el umbral dentro del proceso. Hacer pasar intentos-login.unit.test.ts (CA-7, CA-9, CA-10).
- [ ] T041 — GREEN: integrar reserva en el transporte GraphQL. Modificar src/graphql/transporte.ts para identificar AST/operación login, exigir una única mutación raíz login, rechazar combinación/duplicación por alias con BAD_USER_INPUT y reservar antes de pasar a Apollo. Reemplazar el rate limit GraphQL basado en peticiones por el nuevo control de fallos reales. Mantener orden de método, origen, Content-Type, parser de 100 KiB y rechazo de batching. El cupo agotado debe responder HTTP 429 y TOO_MANY_REQUESTS antes de autenticación/SQL. Hacer pasar los tests HTTP correspondientes (CA-8, CA-11, CA-12).
- [ ] T042 — GREEN: tipar IP y reserva en el contexto. Modificar src/graphql/contexto.ts para exponer req.ip calculada por Express y la reserva asociada a la petición mediante res.locals o estructura tipada equivalente. No aceptar IP desde variables ni cabeceras arbitrarias y no duplicar el contexto. Hacer pasar aislaCuposPorIP y noConfiaEnIPEnviadaPorCliente en intentos-login.http.test.ts (CA-6, CA-7, CA-12).
- [ ] T043 — GREEN: cerrar reservas que no llegan al resolver. Modificar src/graphql/index.ts para cancelar reservas pendientes ante errores de parseo, validación o coerción que impidan ejecutar el resolver. Conservar plugins de CSRF, presupuestos y formateo de errores. Hacer pasar los tests de cancelación y de no consumo previos al resolver (CA-12, CA-14).
- [ ] T044 — GREEN: confirmar resultado real desde el resolver de login. Modificar src/graphql/resolvers/auth.ts: reutilizar esquemaLogin/validarEntrada de Zod; confirmar una marca cuando Zod rechaza dentro del resolver o usuarios.autenticar devuelve null; liberar la reserva en autenticación exitosa. No contar como éxito un error GraphQL sólo porque HTTP sea 200. No loguear ni reflejar contrasena. Mantener UNAUTHENTICATED, BAD_USER_INPUT, cookie y sesión de 009. Hacer pasar tests/graphql/auth.test.ts (CA-6, CA-9, CA-13).
- [ ] T045 — GREEN: probar el umbral completo por HTTP. Hacer pasar intentos-login.http.test.ts: nueve fallos por IP admitidos; décimo bloqueado antes de usuarios.autenticar; IP distinta independiente; ventana vencida; ninguna cookie ni cambio de sesión al bloquear; cero consultas SQL en el intento bloqueado. Vincula CA-6, CA-7, CA-8, CA-10 y CA-12.
- [ ] T046 — GREEN: preservar la compatibilidad REST y las defensas TP4. Mantener y ejecutar tests/auth.test.ts, tests/seguridad-fuerza-bruta.test.ts, tests/seguridad-login.test.ts y tests/seguridad.test.ts mientras las rutas REST sigan montadas. Adaptar sólo las aserciones afectadas por cambios intencionales aprobados; no borrar pruebas REST para hacer pasar GraphQL. Completar equivalentes GraphQL en tests/graphql/auth.test.ts para no enumeración, payload SQL malicioso, credenciales inválidas y ausencia de sesión. Vincula CA-6, CA-9, CA-13 y CA-14; regresión TP4.
- [ ] T047 — GREEN: verificar errores públicos y estado de sesión. Hacer pasar tests/graphql/errores.test.ts, tests/graphql/auth.test.ts y intentos-login.http.test.ts: BAD_USER_INPUT, UNAUTHENTICATED, FORBIDDEN, TOO_MANY_REQUESTS e INTERNAL_SERVER_ERROR conservan el contrato; no se crea ni rota SID ante fallos/bloqueos y no se filtran secretos. Vincula CA-6, CA-8, CA-11, CA-13 y CA-14.

Fase GREEN — Frontend y E2E
- [ ] T050 — RED: fijar el comportamiento de login del panel y la barra. Ampliar/crear los casos de interfaz previstos en tests/e2e/aplicacion.spec.ts y tests/e2e/barra.spec.ts: adminMuestraErrorGenericoYConservaUsuarioAnteLoginFallido, adminMuestraAvisoDeLimiteSinCambiarDePantalla, barraIniciaSesionConOperacionGraphQL, barraConservaEstadoAnteLoginFallido, barraNoIniciaPollingSiLoginFalla y clienteAutenticadoNoAccedeALaCola. Para barra, preparar contexto limpio y fixtures con resetearE2E y sembrarPedidoBarraE2E. Vincula CA-5, CA-6, CA-8, CA-9, CA-13 y CA-14. Confirmar RED antes de tocar JS.
- [ ] T051 — GREEN: adaptar login del panel. Modificar src/public/js/admin.js conservando IniciarSesionPanel, consultarGraphQL y la identidad de pantalla. Clasificar errors[].extensions.code para UNAUTHENTICATED, TOO_MANY_REQUESTS, BAD_USER_INPUT, FORBIDDEN e INTERNAL_SERVER_ERROR; conservar usuario, limpiar contraseña, reactivar botón y mantener la pantalla/estado previo ante error. No mostrar existencia de usuario ni detalles técnicos. Hacer pasar los casos de tests/e2e/aplicacion.spec.ts (CA-5, CA-6, CA-8, CA-13, CA-14).
- [ ] T052 — GREEN: migrar login de barra de REST a GraphQL. Modificar src/public/js/barra.js y agregar la operación nombrada IniciarSesionBarra con variables usuario, contrasena y campos mínimos id, usuario, nombre, rol. Reemplazar fetch('/api/auth/login') por window.GraphQLClient.consultar; interpretar errors[].extensions.code aunque HTTP sea 200. Aceptar roles barista, mozo y admin; un cliente no ve la cola. Ante error, conservar #vista-login, usuario y estado de cola; limpiar contraseña, habilitar botón y no iniciar polling ni alterar ultimaCola. Hacer pasar tests/e2e/barra.spec.ts (CA-5, CA-6, CA-8, CA-9, CA-13, CA-14).
- [ ] T053 — GREEN: verificar el cliente GraphQL común sólo si hace falta. Revisar src/public/js/graphql.js y confirmar que conserva { ok, status, body } y errors[].extensions.code en respuestas HTTP 200. Modificarlo únicamente si el test demuestra pérdida del código; no agregar reintentos automáticos de login. Si se modifica, agregar prueba focalizada en el test de cliente GraphQL existente o en tests/e2e/aplicacion.spec.ts (CA-5, CA-6, CA-8, CA-14).
- [ ] T054 — GREEN: completar recorridos E2E con datos aislados. En tests/e2e/barra.spec.ts, ejecutar resetearE2E, sembrarPedidoBarraE2E, login GraphQL directo desde barra.html, comprobar carga de cola y transición a LISTO; agregar caso de login fallido que preserve formulario/usuario y no inicie polling. En tests/e2e/aplicacion.spec.ts, comprobar feedback equivalente del panel si corresponde. Limpiar datos al final cuando el caso los cree. No hacer diez intentos reales para probar el umbral; ese límite queda cubierto por Supertest con store aislado/reloj controlado (CA-5, CA-6, CA-8, CA-9, CA-13, CA-14).

Fase REFACTOR — Login y frontend
- [ ] T060 — REFACTOR: reducir duplicación sin alterar el contrato. Si las pruebas justifican extraer helpers compartidos de feedback UI o simplificar la API del limitador, hacerlo sin mover reglas de negocio a usuarios.service.ts, sin duplicar contexto y sin alterar códigos/mensajes públicos. Reejecutar unitarios, server.executeOperation, Supertest y E2E afectados (CA-6 a CA-14).
- [ ] T061 — REFACTOR: revisar concurrencia, limpieza y logs. Verificar que todas las rutas de finalización liberen/consuman una reserva exactamente una vez; que el store purgue expirados y se limpie entre pruebas; que no haya logs de IP, credenciales, SID o cookie. Mantener documentada la limitación de memoria por proceso y la necesidad de store compartido antes de escalar horizontalmente (CA-7, CA-8, CA-9, CA-10, CA-12, CA-14).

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
