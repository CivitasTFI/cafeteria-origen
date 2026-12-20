# Plan 026 — Presupuesto de alias y límite de intentos de login

**Estado** — APROBADA EN PR DOCUMENTAL; IMPLEMENTACIÓN EN CURSO;

**Entrada** — [spec.md](spec.md).

**Dependencias** — [001 Contratos comunes](../001-contratos-comunes/spec.md), [001 Plan](../001-contratos-comunes/plan.md), [002 Transporte GraphQL](../002-endpoint/spec.md), [009 Sesión](../009-sesion/spec.md), [Plan general del TP Final](../../docs/PLAN-TP-FINAL.md).

**Responsable propuesto** — Nicolás. Revisor — otro integrante del equipo, según el reparto del plan general.

## Resumen y decisiones de diseño

La feature implementa dos controles de seguridad independientes y no agrega operaciones ni campos SDL:
1. V26-A — presupuesto de alias: máximo cinco campos con alias en la operación seleccionada. Se evalúa en el ciclo de vida de Apollo después de seleccionar/validar la operación y antes de ejecutar resolvers. El recorrido AST incluye campos anidados, fragmentos inline y fragmentos nombrados alcanzables, visitando cada definición de fragmento una sola vez.
2. V26-L — intentos fallidos de login: nueve fallos por IP dentro de una ventana móvil de quince minutos. El décimo intento se rechaza antes de verificar credenciales. Un login exitoso no consume cupo. El conteo debe basarse en el resultado de autenticación GraphQL y no en el status HTTP, porque los errores de ejecución GraphQL normalmente se transportan con HTTP 200.

Se conserva el SDL de 001 y la autenticación/sesión de 009. No se agregan resolvers de negocio, tablas, columnas ni consultas SQL para el control de alias. El límite de login es infraestructura de seguridad y no una regla del dominio de usuarios.

## Ubicación de cada control

- Alias: nuevo módulo AST en src/graphql/seguridad/alias.ts, invocado desde el plugin existente src/graphql/seguridad/presupuestos.ts en didResolveOperation. Este hook conoce la operación seleccionada y corre antes de los resolvers. No ubicarlo en un resolver: eso permitiría que ya se hubiera ejecutado parte de la operación.
- Login: nuevo módulo de estado/ventana en src/graphql/seguridad/intentos-login.ts. El middleware de src/graphql/transporte.ts identifica la operación de login, valida que sea una mutación aislada y reserva un cupo antes de pasar a Apollo. src/graphql/resolvers/auth.ts confirma el fallo cuando Zod rechaza la entrada o usuarios.autenticar devuelve null, y libera la reserva cuando autentica correctamente. Un hook de Apollo libera reservas que no llegaron al resolver por errores de parseo, validación o coerción de variables. Así no se cuentan peticiones que no llegaron a la autenticación y se evita que dos peticiones simultáneas excedan el cupo.
- IP: ampliar el tipo de ContextoGraphQL.req para incluir ip y ContextoGraphQL.res para incluir locals, o encapsular la reserva en una estructura tipada equivalente. La IP debe ser la que Express calcula con la configuración de proxy confiable del despliegue. No tomar una IP enviada en variables ni en una cabecera arbitraria.
- Almacenamiento: mantener el contador en memoria del proceso, en línea con el limitador heredado del TP4. Documentar que en despliegues con varias instancias se necesita un store compartido antes de escalar horizontalmente; no simular coordinación distribuida con memoria local.

## Revisión de constitución y contratos

Principio	|   Aplicación en este plan
I. Contratos compartidos    |   No cambia SDL ni matriz de roles de 001. Se implementan los códigos y CA de 026 y se mantiene la dependencia con 002/009.
II. SDD   |   Este plan y la spec deben aprobarse en PR antes del primer test RED o cambio de código.
III. TDD verificable	|   Cada CA de 026 tendrá test identificado. Commits documentales, RED, GREEN y refactor opcional respetan los prefijos establecidos en la constitución. npm test seguirá ejecutando Vitest, resolvers e integración HTTP sin Docker.
IV. Seguridad heredada    |   Se preservan los 24 controles del TP4. Los tests REST heredados se conservan como regresión mientras sigan montadas esas rutas; la cobertura nueva de login GraphQL no los reemplaza. Se agregan verificaciones V26 y regresiones cruzadas V25–V32.
V. Integridad y tipado   |   TypeScript estricto, AST GraphQL tipado, contexto por petición y resolvers delgados. No se agregan consultas SQL ni loaders. Zod sigue validando argumentos de login.

## Diseño técnico

1. SDL, Codegen y tipos
No modificar src/graphql/schema.graphql, codegen.ts ni src/graphql/generado/resolvers.ts: Mutation.login(usuario: String!, contrasena: String!): Usuario! y la proyección Usuario { id usuario nombre rol } ya están definidas por 001/009. Los límites son controles de ejecución y transporte, no campos del esquema.

No agregar directivas SDL, argumentos de configuración, tipos de rate limit ni campos que expongan contador, IP o tiempo de bloqueo. Mantener extensions.code como contrato público.

2. Presupuesto de alias
Archivo nuevo: src/graphql/seguridad/alias.ts.
- Exportar una función pura que reciba el DocumentNode y la OperationDefinitionNode seleccionada, construya el mapa de fragmentos y cuente selecciones Field cuyo alias no sea null.
- Recorrer selección raíz, selecciones anidadas, INLINE_FRAGMENT y FRAGMENT_SPREAD alcanzables. Llevar un Set de nombres de fragmento visitados para contar una definición una sola vez, incluso si se la referencia desde más de un lugar. No contar fragmentos no utilizados ni otras operaciones del mismo documento.
- No contar campos sin alias. Los alias de introspección, si se permiten en el entorno correspondiente, también consumen presupuesto: el control es sintáctico y no concede excepciones por nombre de campo.
- El resultado > 5 se convierte en ErrorPublicoGraphQL('TOO_MANY_REQUESTS', ...) antes de invocar resolvers. No truncar ni ejecutar parcialmente la operación.
Archivo a modificar: src/graphql/seguridad/presupuestos.ts.
- Extender crearControlarPresupuestosOperacion o agregar el control al mismo didResolveOperation que ya aplica profundidad y costo. Ejecutar el chequeo de alias antes de los resolvers y conservar los límites V27/V28 existentes.
- Mantener un solo plugin serial para los presupuestos: el archivo ya documenta que Apollo ejecuta plugins en paralelo y que profundidad/costo se ordenan en un hook común. No crear plugins concurrentes que dupliquen o hagan ambiguo el orden.
- Mantener la semántica de operación seleccionada. Si GraphQL no puede seleccionar operación por un documento inválido/ambiguo, se conserva el error de protocolo y no se ejecuta ningún resolver.
Archivo a revisar, sin cambio previsto: src/graphql/seguridad/reglas.ts. Hoy es un hueco para reglas futuras. No usar una regla de validación global que rechace operaciones no seleccionadas del mismo documento: el plan exige medir la operación seleccionada y el hook didResolveOperation ya dispone de ella.

3. Límite de intentos de login
Archivo nuevo: src/graphql/seguridad/intentos-login.ts.
- Mantener por IP las marcas temporales de fallos dentro de los últimos 15 minutos y las reservas de intentos en curso.
- Exponer una API pequeña y tipada: reservar intento, confirmar fallo, liberar por éxito y cancelar reserva no consumida. Inyectar el reloj (now) o aceptar timestamp para que Vitest controle la ventana sin sleep.
- Una reserva sólo se concede cuando fallos vigentes más reservas en curso es menor que nueve. Al confirmar fallo, la reserva pasa a ser una marca temporal. En éxito o cancelación, se libera sin borrar fallos anteriores. El décimo intento se rechaza antes de llamar a usuarios.autenticar.
- Purgar marcas vencidas al consultar/actualizar la IP. Evitar timers permanentes que mantengan vivo el proceso de test.
- No registrar usuario, contraseña, cookie, SID ni IP en logs. La IP es sólo clave interna del limitador.
- Aislar el estado de test y ofrecer una forma explícita de limpiar el store entre pruebas; no depender del orden global de Vitest.
Archivo a modificar: src/graphql/transporte.ts.
- Conservar orden de middleware: método, origen, tipo de contenido, parser JSON de 100 KiB, rechazo de batching y validación de operación de login antes de expressMiddleware.
- Reutilizar la detección AST existente de campos raíz para exigir exactamente una mutación raíz login, incluyendo la expansión de fragmentos. No admitir login combinado con otras raíces ni repetido por alias. Alinear el código de rechazo con la spec 026: BAD_USER_INPUT (el middleware actual responde FORBIDDEN, por lo que ese comportamiento y las aserciones heredadas deben corregirse). Mantener el rechazo de batching V29.
- Reemplazar el rateLimit actual del router GraphQL por la reserva del nuevo limitador. El código actual usa express-rate-limit con limit: 9, pero contabiliza peticiones admitidas y no distingue fallos GraphQL transportados con HTTP 200; no satisface el contrato de fallos únicamente.
- Cuando no haya cupo, responder TOO_MANY_REQUESTS antes de Apollo con el status de límite acordado por 002 (429) y sin invocar contexto, resolver ni SQL. Las operaciones que no contienen login no consumen cupo.
- Si la operación no se puede parsear/seleccionar, dejar que Apollo devuelva el error GraphQL normal sin reservar ni consumir cupo.
Archivos a modificar: src/graphql/contexto.ts, src/graphql/index.ts, src/graphql/resolvers/auth.ts.
- contexto.ts: exponer de forma tipada req.ip y el espacio de reserva asociado a la respuesta (res.locals o mecanismo tipado equivalente), sin almacenar identidad adicional ni crear un segundo contexto.
- index.ts: integrar el hook de ciclo de vida que cancela reservas pendientes cuando Apollo no llega a ejecutar el resolver por parseo, validación o coerción. Mantener controlarCsrf, crearControlarPresupuestosOperacion, introspección y landing page deshabilitada como están definidos en 002/025.
- resolvers/auth.ts: mantener esquemaLogin de Zod y validarEntrada; no duplicar la validación en transporte. Ante error Zod de argumentos, confirmar el fallo reservado y propagar BAD_USER_INPUT; ante usuarios.autenticar(...) === null, confirmar fallo y devolver el mensaje genérico UNAUTHENTICATED; ante autenticación correcta, liberar la reserva y continuar con la rotación/creación de sesión de 009. Si ocurre una excepción interna, cancelar la reserva (no clasificarla como credencial incorrecta) y propagar el error para que el formateador devuelva INTERNAL_SERVER_ERROR.
- El login exitoso no reinicia los fallos previos: simplemente no suma un fallo nuevo. No se debe usar un reset completo por IP al autenticar bien.
- No modificar la autorización de Usuario.id, Usuario.usuario, Usuario.nombre ni Usuario.rol: son la proyección de la identidad autenticada de 001/009. No hay relaciones anidadas de Usuario en este contrato.

4. Resolvers, servicios, loaders y Zod
Capa	|   Diseño 026
Mutation.login   |   Reutiliza src/graphql/resolvers/auth.ts. Valida argumentos con el esquema Zod existente, confirma el resultado del cupo y delega credenciales al servicio. No agregar un resolver nuevo.
Query.yo, Mutation.logout	|   Sin cambios. Continúan bajo 009 y sus reglas de sesión/CSRF.
Campos Usuario	 |   Sin cambios. Proyectan la identidad autenticada; no hay relaciones anidadas nuevas ni guardias por rol que agregar en 026.
src/services/usuarios.service.ts	|   Reutilizar autenticar, consulta parametrizada, bcrypt y emisión de sesión existentes. No mover el rate limiter al servicio de dominio ni cambiar SQL, hash o política de sesión.
Otros src/services/	   |   Sin cambios: no se toca catálogo, pedidos, reportes ni comentarios.
src/graphql/loaders.ts   |   Sin cambios. Login no carga relaciones de dominio ni crea un patrón N+1. Los loaders siguen siendo por petición.
Zod   |   Reutilizar esquemaLogin y validarEntrada. No loguear ni reflejar contrasena. Las reglas de formato siguen siendo las aprobadas por 009/TP4.

Autorización y campos anidados: login es público (anónimo permitido) y sólo devuelve los cuatro campos de identidad autenticada. El control de alias se ejecuta antes de todos los resolvers, pero no reemplaza las guardias de 001/030. No se agrega autorización por rol en campos de Usuario ni loaders. En operaciones ajenas al login, las guardias existentes de Mesa.pedidos, Pedido.cliente y demás relaciones sensibles siguen devolviendo UNAUTHENTICATED o FORBIDDEN; un alias no puede saltarlas. El presupuesto no cambia la matriz anónimo, CLIENTE, BARISTA, MOZO, ADMIN.

5. Frontend
El panel ya utiliza IniciarSesionPanel mediante window.GraphQLClient; la barra todavía inicia sesión por REST. La feature debe unificar el acceso del personal en GraphQL.

Operaciones nombradas:
mutation IniciarSesionPanel($usuario: String!, $contrasena: String!) {
  login(usuario: $usuario, contrasena: $contrasena) { id usuario nombre rol }
}

mutation IniciarSesionBarra($usuario: String!, $contrasena: String!) {
  login(usuario: $usuario, contrasena: $contrasena) { id usuario nombre rol }
}

Variables mínimas: usuario, contrasena. Campos mínimos: id, usuario, nombre, rol. No solicitar relaciones adicionales ni campos que no se usan.
- src/public/js/admin.js: conservar IniciarSesionPanel, consultarGraphQL y la conversión de Usuario a identidad de pantalla. Adaptar el feedback del login para clasificar UNAUTHENTICATED, TOO_MANY_REQUESTS, BAD_USER_INPUT, FORBIDDEN e INTERNAL_SERVER_ERROR; no mostrar detalles técnicos ni distinguir usuario inexistente. No cambiar el formulario ni el resto del estado del panel cuando falle. Mantener el usuario escrito, limpiar contraseña según la spec y reactivar el botón.
- src/public/js/barra.js: agregar IniciarSesionBarra y reemplazar fetch('/api/auth/login') por window.GraphQLClient.consultar. Leer errors[].extensions.code incluso cuando HTTP sea 200. Aceptar roles barista, mozo y admin para mostrar la cola según la matriz 001; un cliente autenticado no ve la cola y recibe aviso de permisos. Ante error, dejar visible #vista-login, preservar el usuario, limpiar la contraseña y habilitar el botón. No iniciar el refresco de diez segundos ni alterar ultimaCola ante un login fallido.
- src/public/js/graphql.js: mantener el transporte común y el sobre { ok, status, body }. Sólo modificarlo si las pruebas revelan que no preserva errors[].extensions.code; no convertir un error GraphQL HTTP 200 en éxito. No introducir reintentos automáticos de login.
- src/public/admin.html, src/public/barra.html: no requieren cambios de estructura previstos; revisar IDs y feedback existentes. Modificar sólo si falta un contenedor accesible para los mensajes.
- src/public/index.html / src/public/js/app.js: sin cambios; el sitio público no inicia sesión dentro del alcance 026.

Mensajes de UI: credenciales inválidas con mensaje genérico; límite agotado con aviso de espera; BAD_USER_INPUT como validación no sensible; FORBIDDEN como petición/origen no permitido; errores internos o de red como indisponibilidad genérica. En ningún caso se muestra IP, contador, contraseña, traza o existencia de usuario. No se cambia la pantalla a modo autenticado hasta recibir éxito GraphQL y rol permitido.

## Archivos exactos
Crear
Archivo	  |   Propósito
src/graphql/seguridad/alias.ts	 |   Conteo puro de alias de la operación seleccionada, con fragmentos alcanzables.
src/graphql/seguridad/intentos-login.ts	  |   Ventana móvil por IP, reservas concurrentes, confirmación de fallo/liberación y reloj controlable.
tests/graphql/seguridad/alias.unit.test.ts   |   Unitarios del conteo AST: cero, uno, cinco, seis, alias anidados, fragmentos y fragmentos no usados.
tests/graphql/seguridad/alias.http.test.ts   |   Integración HTTP/Supertest: rechazo antes de resolver, operación seleccionada y extensions.code.
tests/graphql/seguridad/intentos-login.unit.test.ts   |   Unitarios del contador: ventana, umbral, reservas simultáneas, éxito y cancelación.
tests/graphql/seguridad/intentos-login.http.test.ts   |   Integración HTTP del límite GraphQL por IP, noveno/décimo intento, status y ausencia de llamada a autenticación al bloquear.

Modificar
Archivo   |   Cambio
src/graphql/seguridad/presupuestos.ts   |   Invocar el conteo de alias en el hook existente junto con profundidad y costo.
src/graphql/transporte.ts   |   Integrar reserva del limitador; conservar orden de origen, parser, batching y detección de login aislado.
src/graphql/contexto.ts   |   Exponer IP Express y reserva tipada al resolver sin duplicar contexto.
src/graphql/index.ts   |   Liberar reservas que no llegaron a finalizar en el resolver y conservar plugins de seguridad.
src/graphql/resolvers/auth.ts   |  Confirmar fallo por Zod/credenciales y liberar en login exitoso; mantener sesión y proyección.
src/public/js/barra.js   |   Migrar login REST a IniciarSesionBarra GraphQL y manejar roles/códigos.
src/public/js/admin.js   |   Normalizar feedback del login por extensions.code y preservar el estado de pantalla.
tests/graphql/auth.test.ts   |   Completar pruebas de éxito sin consumo, fallos Zod, errores genéricos, cookie y login aislado.
tests/seguridad-fuerza-bruta.test.ts   |   Mantener su cobertura REST como regresión heredada mientras /api/auth/login siga montado; agregar referencia a la nueva suite GraphQL, sin pretender que esta prueba REST acredita V26 GraphQL.
tests/seguridad-login.test.ts   |   Mantener pruebas REST de SQL injection y no enumeración mientras la ruta REST siga disponible; añadir/verificar equivalentes GraphQL en tests/graphql/auth.test.ts.
tests/graphql/seguridad/batching.test.ts   |   Agregar regresión cruzada para demostrar que batching sigue rechazado y no consume intentos de login.
tests/graphql/seguridad/profundidad.test.ts   |   Agregar regresión cruzada: operación dentro de profundidad sigue aceptada y excedida sigue rechazada junto con alias.
tests/e2e/barra.spec.ts   |   Mantener resetearE2E y sembrarPedidoBarraE2E; recorrer login GraphQL desde la UI y comprobar acceso a cola/rol.
tests/e2e/aplicacion.spec.ts   |   Sin cambio funcional previsto; agregar caso sólo si se incorpora E2E específico de feedback del panel.

No modificar src/graphql/schema.graphql, src/graphql/generado/resolvers.ts, codegen.ts, src/graphql/loaders.ts, src/services/usuarios.service.ts, src/public/index.html ni src/public/js/app.js, salvo que la revisión de implementación descubra una discrepancia contractual que primero requiera actualizar la spec aprobada.

## Tests funcionales y de seguridad del TP4: migración o justificación
- tests/auth.test.ts: conservar como regresión de compatibilidad de la ruta REST mientras esa ruta siga disponible. No usarlo como evidencia del contrato GraphQL; el contrato GraphQL se prueba en tests/graphql/auth.test.ts.
- tests/seguridad-fuerza-bruta.test.ts: conservar el test REST aislado porque express-rate-limit del endpoint REST mantiene su propio contador en memoria. La nueva suite GraphQL debe ejecutarse en su propio estado/limpieza y probar V26 en /graphql. No compartir un contador entre transporte REST y GraphQL.
- tests/seguridad-login.test.ts: conservar inyección SQL y enumeración en REST mientras el endpoint heredado siga montado; agregar cobertura equivalente en GraphQL mediante tests/graphql/auth.test.ts (credenciales incorrectas/usuario inexistente, payload de SQL rechazado y ausencia de sesión). Si la migración posterior retira rutas REST, trasladar primero las aserciones a GraphQL y recién después eliminar los tests REST, justificándolo en PR.
- tests/seguridad.test.ts: no duplicar ni recortar la batería general de las 24 correcciones. Debe seguir ejecutándose y en verde; V26 se agrega como cobertura específica en tests/graphql/seguridad/.
- tests/graphql/auth.test.ts: hoy ya verifica login GraphQL, enumeración, Zod, origen, operación raíz aislada y nueve intentos/décimo bloqueado. Adaptar el test actual, que hoy valida el contador de peticiones y no el resultado real de fallos, para comprobar fallos únicamente, éxitos excluidos y ventana móvil.

## Riesgos de seguridad y compatibilidad
Controles heredados del TP4
- SQL injection / contraseñas: conservar usuarios.autenticar, consulta parametrizada y bcrypt. No introducir SQL dinámico ni persistir credenciales/contadores en la tabla usuarios.
- Fuerza bruta: evitar que el login GraphQL quede fuera del rate limit o que el HTTP 200 de UNAUTHENTICATED se interprete como éxito. La reserva y confirmación se basan en resultado real del resolver.
- Enumeración: usuario inexistente y contraseña incorrecta deben conservar exactamente el mismo mensaje y código UNAUTHENTICATED.
- Sesión y fijación: no cambiar generación/rotación de SID, cookie HttpOnly, SameSite, Secure en producción, expiración de ocho horas ni revocación de 009. No crear sesión si el limitador bloquea o las credenciales fallan.
- CSRF y origen: el control de origen de 002 sigue antes de Apollo. Login mantiene la excepción de CSRF de 009; no ampliar excepciones a otras mutaciones.
- Proxy/IP: una configuración incorrecta de trust proxy permitiría que se falsee o agrupe la IP. Verificar la configuración de Express en el despliegue y no confiar ciegamente en X-Forwarded-For.
- Concurrencia y memoria: el contador sólo en memoria no coordina varias instancias; las reservas evitan superar el umbral dentro de un proceso. Si se despliega con más de una instancia, aprobar un store compartido como cambio de arquitectura antes del despliegue.
- Denegación de servicio: limitar el tamaño de estructuras del store, purgar ventanas vencidas y no guardar intentos indefinidamente. El control de alias no reemplaza costo/profundidad ni límite de body.

## Interacción con V25–V32

Control   |   Riesgo de interacción   |   Mitigación / regresión
V25 introspección   |   Alias sobre __schema/__type podría intentar amplificar introspección.   |   El presupuesto también cuenta alias de introspección; producción conserva introspección deshabilitada. No cambiar V25.
V26 alias   |   Repetición de campos y expansión de fragmentos para multiplicar trabajo.   |   Máximo cinco por operación seleccionada, fragmentos alcanzables y rechazo pre-resolver.
V27 profundidad   |   Una operación puede usar pocos alias y aun ser profundamente anidada.   |   Mantener PROFUNDIDAD_MAXIMA=6; los presupuestos se aplican conjuntamente, sin reemplazarse.
V28 costo/paginación   |   Alias dentro de listas puede amplificar lecturas aunque la profundidad sea baja.   |   Mantener COSTO_MAXIMO y topes de listas; un control no compensa al otro.
V29 batching   |   Repetir operaciones en un array podría multiplicar el límite por petición.   |   Mantener allowBatchedHttpRequests: false y rechazo previo del array; verificar que no se reserve cupo de login.
V30 autorización por campo   |   Un alias no debe saltar guardias de relaciones sensibles ni exponer datos de otro rol.   |   No modificar guardias de 001/030; agregar regresión con alias sobre campos protegidos y verificar UNAUTHENTICATED/FORBIDDEN.
V31 sugerencias   |   Errores de alias podrían filtrar nombres de campos o esquema.   |   Mantener el formateador de errores de producción; el mensaje público de alias es genérico y sólo expone TOO_MANY_REQUESTS.
V32 tamaño de body   |   Un documento grande puede consumir recursos antes de contar alias.   |   Parser 100 KiB sigue antes de Apollo; el rechazo de body conserva prioridad y no consume login.

## Estrategia de pruebas

Cada CA de spec.md se enlazará desde tasks.md a un test concreto. Las pruebas RED deben demostrar el fallo esperado antes de implementar y las GREEN deben ejecutar los mismos casos; no se aceptan sleeps ni dependencia del orden de archivos.

Matriz CA → pruebas y nivel
CA de 026   |   Prueba prevista   |   Nivel
CA-1   |   alias.unit.test.ts: cero a cinco alias; HTTP acepta el borde y ejecuta resolver.   |   Unitario + HTTP
CA-2   |   alias.http.test.ts: seis alias devuelve TOO_MANY_REQUESTS; resolver/servicio no se invoca.   |   Supertest
CA-3	|   alias.unit.test.ts: anidados, fragmento inline/nombrado y fragmento usado una sola vez.   |   Vitest unitario
CA-4	|   alias.http.test.ts: alias excedidos junto con selección protegida no ejecutan ningún resolver ni SQL   |   Supertest + spy/conteo SQL
CA-5	|Regresión de tests/graphql/seguridad/profundidad.test.ts, complejidad.test.ts, batching.test.ts y tamano-body.test.ts.   |   Resolver/HTTP
CA-6	|   intentos-login.http.test.ts: fallo de credenciales devuelve UNAUTHENTICATED y registra una marca por IP.   |   Supertest
CA-7	|   intentos-login.http.test.ts: nueve fallos admitidos; el décimo se rechaza sin invocar autenticar.   |   Supertest
CA-8	|   intentos-login.http.test.ts: IP bloqueada recibe TOO_MANY_REQUESTS, sin sesión ni acceso a SQL.   |   Supertest
CA-9	|   tests/graphql/auth.test.ts: login correcto no consume cupo y establece cookie/sesión de 009.   |   Resolver + Supertest
CA-10	|   intentos-login.unit.test.ts: al avanzar reloj más de 15 minutos se renueva el cupo.   |   Vitest unitario
CA-11	|   tests/graphql/auth.test.ts: login combinado/duplicado por alias rechazado antes de autenticar.   |   Supertest
CA-12	|   intentos-login.http.test.ts: origen, parseo, batching, alias y validación GraphQL previos no consumen reserva.   |   Supertest
CA-13	|   tests/graphql/auth.test.ts: Zod devuelve BAD_USER_INPUT, no crea sesión y consume el intento que llegó al resolver según spec.   |   Resolver + Supertest
CA-14	|   tests/graphql/errores.test.ts y pruebas de login: excepción inesperada enmascarada como INTERNAL_SERVER_ERROR.   |   Unitario + resolver

Unitarios — Vitest
- alias.unit.test.ts: AST con 0, 1, 5 y 6 alias; alias en raíz/anidado; fragmento inline; fragmento nombrado alcanzable; fragmento sin usar; fragmento referenciado más de una vez; dos operaciones donde sólo se cuenta la seleccionada.
- intentos-login.unit.test.ts: reloj falso; ventana móvil exacta; nueve fallos; décimo rechazo; expiración del más antiguo; dos reservas simultáneas; confirmar fallo; liberar éxito; cancelar reserva por error previo al resolver; aislamiento por IP; limpieza de estado.
- Evitar pruebas de bcrypt/SQL en estos unitarios: el módulo de límites no depende de usuarios.service.ts ni de PostgreSQL.

Resolvers — server.executeOperation
- Mantener el patrón de tests/graphql/auth.test.ts con contexto controlado y vi.spyOn(usuarios, 'autenticar').
- Verificar Zod, UNAUTHENTICATED, BAD_USER_INPUT, sesión y campos de Usuario sin HTTP.
- Si el control de alias se verifica también por executeOperation, confirmar que el plugin se ejecuta en ese camino; la cobertura definitiva de status 429 y req.ip corresponde a Supertest.
- Verificar que una excepción inesperada no se clasifique como fallo de contraseña y que el formateador conserve INTERNAL_SERVER_ERROR.

Integración HTTP — Supertest
- Usar tests/graphql/servidor-prueba.ts y la fábrica montarAplicacion; enviar Origin válido y Content-Type: application/json.
- Alias: confirmar HTTP 200 con errors[].extensions.code=TOO_MANY_REQUESTS para error de ejecución GraphQL, y cero llamadas a resolvers/servicios. Para el límite de login agotado, confirmar el status HTTP de limitación acordado (429) y el mismo código público.
- Simular IP distintas mediante la interfaz de test de Express/Supertest sin confiar en una cabecera arbitraria de producción. Probar la configuración de trust proxy por separado.
- Comprobar que las peticiones rechazadas no emiten cookie sid, no rotan sesión y no generan cambios en sesiones.
- Conteo SQL: no se espera consulta SQL para el control de alias; debe ser cero en exceso. Para login fallido se espera sólo la consulta parametrizada de usuario más la comparación bcrypt; el intento bloqueado debe ejecutar cero consultas SQL. El éxito conserva el comportamiento de usuarios.autenticar (incluida su segunda lectura de vigencia). No introducir lecturas por alias ni N+1.
- Mantener sin regresión tests/graphql/lecturas-sin-n-mas-uno.postgres.test.ts: 1 y 20 pedidos deben conservar el número de lecturas por lote. 026 no modifica loaders.ts.

Seguridad — npm run test:seguridad
- Incorporar los tests nuevos bajo tests/graphql/seguridad/, carpeta que ya forma parte del comando test:seguridad.
- Mantener las suites REST heredadas tests/seguridad.test.ts, tests/seguridad-login.test.ts y tests/seguridad-fuerza-bruta.test.ts mientras las rutas REST sigan presentes. La suite REST de fuerza bruta debe seguir aislada del resto por su estado en memoria.
- Asegurar que la suite GraphQL tenga store aislado/limpieza explícita; no permitir que el orden de Vitest o una ejecución previa agote el cupo de otra prueba.
- Ejecutar también npm run check:security; revisar que no aparezcan interpolaciones SQL, secretos, logs de credenciales ni exposición de detalles de errores.

E2E — Playwright
- Ejecutar npm run test:e2e contra PostgreSQL local origen_e2e_test y el servidor de tests/e2e/servidor.ts; no apuntar a desarrollo ni producción.
- En tests/e2e/barra.spec.ts, conservar el flujo que primero ejecuta resetearE2E, luego sembrarPedidoBarraE2E, inicia sesión desde admin.html con el usuario barista de fixture y abre barra.html. Agregar un recorrido con contexto de navegador limpio que inicie sesión directamente desde barra.html, para verificar que ese formulario ya no usa REST. Verificar que la cola se carga y llega a LISTO.
- Agregar un recorrido de login fallido en la UI de barra y/o panel: mensaje genérico, usuario conservado, contraseña limpiada, botón habilitado, formulario visible y ninguna cola/panel mostrada. No ejecutar diez fallos reales repetidos en el mismo contexto de navegador; el umbral se cubre en Supertest con store aislado/reloj controlado.
- Asegurar limpieza mediante resetearE2E al inicio y al final del recorrido si se agregan usuarios/datos propios. No exponer las mutaciones E2E fuera del SDL de test ni habilitarlas en producción.

## Verificaciones finales

En el host y con las bases locales aisladas que prescribe el plan general:
1. npm test.
2. npm run typecheck.
3. npm run test:seguridad.
4. npm run check:security.
5. npm run test:e2e.
6. npm run codegen sólo si, contra lo previsto, una revisión aprobada modifica SDL (no se espera cambio de esquema en 026).
Registrar resultados reales, comando, entorno y cualquier test omitido en la PR. No afirmar que pasó una suite si no se ejecutó.

## Complejidad, riesgos residuales y decisiones abiertas

- La solución reutiliza el plugin de presupuestos y la detección de login ya presentes; agrega dos módulos pequeños sin persistencia ni cambios de dominio.
- Decisión a aprobar: el limitador por IP permanece en memoria por proceso, igual que la protección heredada. Antes de escalar a múltiples instancias deberá adoptarse un store compartido y probarse la atomicidad distribuida.
- Decisión a confirmar: los errores de autenticación GraphQL se transportan con HTTP 200 y UNAUTHENTICATED; el exceso de cupo detectado en middleware devuelve HTTP 429 con TOO_MANY_REQUESTS, conforme al contrato de transporte.
- Decisión a confirmar: el límite se aplica a fallos de credenciales y a errores de entrada Zod que alcanzan el resolver; errores de parseo/validación/coerción previos al resolver cancelan la reserva y no cuentan.
- La ruta REST /api/auth/login sigue existiendo en src/app.ts; los tests funcionales y de seguridad REST se mantienen como regresión de compatibilidad hasta que otra spec apruebe su retiro. La barra migra a GraphQL en esta feature, pero no se elimina la ruta REST ni sus tests como efecto lateral.
- No hay cambios en loaders, consultas de relaciones ni permisos anidados. Cualquier modificación futura a Mesa.pedidos, Pedido.cliente o proyecciones sensibles pertenece a 030 y a las specs de dominio propietarias.
- La aprobación de este plan no autoriza a generar tasks.md ni a implementar. El paso posterior, tras aprobación humana, será desglosar tareas TDD por CA.