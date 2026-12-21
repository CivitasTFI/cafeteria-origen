# Seguridad GraphQL — Cafetería Origen

Completar cada reflexión con observaciones reales de localhost y referencias a la corrección y al test ejecutado. Revisar las evidencias antes de incorporarlas al repositorio.

## 25. Introspección abierta en producción

[Especificación 025](specs/025-introspeccion/spec.md)

- **Qué es la vulnerabilidad**. Una configuración de producción que permite introspección expone los metadatos del esquema a los clientes del endpoint.
- **Cómo se observó en localhost**. En RED, con `NODE_ENV=test` y el perfil de la fixture configurado para producción, un POST devolvió `data.__schema.queryType.name`. El criterio esperaba `GRAPHQL_VALIDATION_FAILED`.
- **Qué riesgo representa**. Los metadatos permiten conocer los tipos, campos y operaciones disponibles, incluidas las de administración.
- **Cómo se corrigió**. Apollo recibe la política de introspección al construir el servidor según el perfil. Su validador rechaza los campos de introspección en producción y conserva `__typename`. El plugin deshabilita la página interactiva.
- **Qué test la verifica**. Los casos CA-1, CA-2 y CA-3 verifican el rechazo, la introspección de desarrollo y el transporte legítimo. [Resultados RED y GREEN](specs/025-introspeccion/tasks.md#evidencia-de-ejecución).
- **Qué cambiaría en un proyecto real**. Verificaría la política en el entorno desplegado tras cambios de configuración y mantendría la autorización en cada operación y campo sensible.

## 26. Abuso de alias

[Especificación 026](specs/026-alias-y-login/spec.md)

- **Qué es la vulnerabilidad**. Las operaciones GraphQL pueden incluir múltiples alias de campos, lo que amplifica el trabajo de ejecución desproporcionadamente respecto al uso legítimo (por ejemplo, repetir el mismo campo con alias distintos para obtener más datos de los necesarios). El límite establecido son 5 alias por operación.
- **Cómo se observó en localhost**. En RED, enviando documentos con 5 alias y 6 alias respectivamente: el caso de 5 alias devuelve `200` con datos esperados, mientras que 6 alias devuelve `400 BAD_USER_INPUT` con `extensions.code=TOO_MANY_REQUESTS` y cero invocaciones de resolvers. El límite cuenta campos con alias explícitos en cualquier nivel de selección, incluidos fragmentos alcanzables.
- **Qué riesgo representa**. Sin tope de alias, un cliente puede multiplicar el trabajo de resolución y serialización, comprometiendo la estabilidad del servicio y permitiendo ataques de amplificación.
- **Cómo se corrigió**. El control de presupuesto de alias se ejecuta durante la validación del documento, antes de cualquier resolver. Se rechaza cuando hay más de 5 alias con `TOO_MANY_REQUESTS` y mensaje público en castellano. Los logins exitosos no consumen el cupo de intentos fallidos. El límite se aplica globalmente en la operación, incluidos campos anidados y fragmentos.
- **Qué test la verifica**. CA-1 a CA-5 verifican cero, uno, cinco y seis alias; alias anidados; fragmentos nombrados e inline; operación seleccionada entre varias; rechazo antes de cualquier llamada a resolver o servicio. CA-6 a CA-14 cubren el límite de intentos de login. [Resultados RED y GREEN](specs/026-alias-y-login/tasks.md#evidencia-de-ejecución).
- **Qué cambiaría en un proyecto real**. Registrar histogramas del número de alias por operación rechazadas y alertar si aparecen patrones de abuso; el límite de cinco alias es conservador y puede ajustarse tras medición en producción.

## 27. Consultas profundas

[Especificación 027](specs/027-profundidad/spec.md)

- **Qué es la vulnerabilidad**. Una operación GraphQL puede solicitar una profundidad de selección excesiva, provocando que el servidor ejecute resolvers y accesos a datos proporcionales al trabajo aunque el cliente sea abusivo. El tope establecido es profundidad máxima 6.
- **Cómo se observó en localhost**. En RED, enviando consultas con profundidad 6 (admitida) y profundidad 7 (rechazada): la profundidad 6 se valida y ejecuta correctamente, mientras que la profundidad 7 devuelve `400 BAD_USER_INPUT` con `extensions.code=TOO_MANY_REQUESTS` y cero invocaciones de resolvers, servicios ni consultas SQL. El mismo comportamiento se observa en perfiles `development` y `production`.
- **Qué riesgo representa**. Sin tope de profundidad, un cliente puede forzar trabajo de lectura y serialización desproporcionado respecto del uso legítimo de la cafetería (pedidos, mesas, productos paginados).
- **Cómo se corrigió**. Se registra una `ValidationRule` en `crearServidorGraphQL` de `src/graphql/index.ts` con `crearReglaProfundidad` y constante `PROFUNDIDAD_MAXIMA = 6`. El rechazo ocurre en la fase de validación, antes del contexto, los DataLoaders, los servicios o el SQL. El mensaje público es «La operación supera la profundidad permitida.». El control usa `errors[].extensions.code = TOO_MANY_REQUESTS`. La profundidad cuenta campos raíz (profundidad 1), cada nivel de selección suma 1, fragmentos inline y nombrados cuentan igual, y `__typename` cuenta; el tope aplica al máximo entre ramas.
- **Qué test la verifica**. `tests/graphql/seguridad/profundidad.test.ts` con pruebas `027 CA-1` (profundidad 6 admitida) y `027 CA-2` (profundidad 7 rechazada). Incluida en `npm run test:seguridad` y controles `V27-01` / `V27-02` en `scripts/check-security.ts`. [Resultados RED y GREEN](specs/027-profundidad/tasks.md#evidencia-de-ejecución).
- **Qué cambiaría en un proyecto real**. Registrar histogramas del costo estimado en operaciones rechazadas y alertar si aparecen patrones de abuso; recalibrar `PROFUNDIDAD_MAXIMA` solo tras medición en producción y revisión de la spec; coordinar con V26 y V28 para mantener reglas de validación separadas en la misma fábrica Apollo.

## 28. Consultas costosas

[Especificación 028](specs/028-complejidad/spec.md)

- **Qué es la vulnerabilidad**. Una operación GraphQL puede pedir muchas listas paginadas al tope, alias repetidos y subárboles profundos; el servidor ejecutaría resolvers y accesos a datos proporcionales a ese trabajo aunque el cliente sea abusivo.
- **Cómo se observó en localhost**. En RED, `028 CA-1` enviaba tres ramas `pedidos(limit: 50)` con subárbol de barra: la respuesta era `200` con datos y el spy del resolver `pedidos` se ejecutaba. Tras el GREEN, la misma petición devuelve `400` con `TOO_MANY_REQUESTS` y cero invocaciones del resolver.
- **Qué riesgo representa**. Sin tope, un cliente puede forzar trabajo de lectura y serialización desproporcionado respecto del uso legítimo de la cafetería (cola de barra y catálogo paginado).
- **Cómo se corrigió**. `crearControlarPresupuestosOperacion` en `src/graphql/seguridad/presupuestos.ts` aplica primero V027 y luego el presupuesto de costo (`COSTO_MAXIMO = 10_000` en `costo.ts`), con el esquema `buildSchema(typeDefs)` del montaje. El rechazo por costo usa `ErrorPublicoGraphQL` y el mensaje «La operación supera el límite de costo permitido.».
- **Qué test la verifica**. [complejidad.test.ts](tests/graphql/seguridad/complejidad.test.ts): CA-1 (costo excesivo antes de resolvers), CA-2 (`ColaBarra` y catálogo bajo el tope), contrato del estimador (~3 360 para `ColaBarra` @20). Regresión V25/V29/V31/V32 en `tests/graphql/seguridad/`. [Evidencia RED/GREEN](specs/028-complejidad/tasks.md#evidencia-de-ejecución).
- **Qué cambiaría en un proyecto real**. Registrar histogramas del costo estimado en operaciones rechazadas y alertar si aparecen patrones de abuso; recalibrar `COSTO_MAXIMO` solo tras medición en producción y revisión de la spec.

## 29. Batching sin límite

[Especificación 029](specs/029-batching/spec.md)

- **Qué es la vulnerabilidad**. Con batching HTTP habilitado, una sola petición con un arreglo de solicitudes GraphQL puede iniciar varias ejecuciones.
- **Cómo se observó en localhost**. En RED, Apollo ya rechazaba los arreglos con `400 BAD_REQUEST`, después de crear el contexto. Los resolvers registraron cero invocaciones.
- **Qué riesgo representa**. El rechazo tardío consume trabajo de preparación para solicitudes que están fuera del contrato. Si se habilitara batching, una petición también podría multiplicar el trabajo de ejecución.
- **Cómo se corrigió**. El router de GraphQL rechaza los arreglos JSON de nivel raíz después del parser y antes de Apollo. Devuelve `400 BAD_USER_INPUT` con el mensaje público de 029. Apollo mantiene `allowBatchedHttpRequests: false` explícito.
- **Qué test la verifica**. CA-1 mide cero llamadas a Apollo, al contexto y a los resolvers, incluida la mutación de prueba. CA-2 y CA-3 verifican los campos, alias, variables y selección válidos. [Resultados RED y GREEN](specs/029-batching/tasks.md#evidencia-de-ejecución).
- **Qué cambiaría en un proyecto real**. Mediría los rechazos del transporte por motivo con un contador agregado que omita el contenido de las peticiones.

## 30. Ausencia de autorización por campo

[Especificación 030](specs/030-autorizacion-por-campo/spec.md)

- **Qué es la vulnerabilidad**. Se refiere a la posibilidad de que campos sensibles en tipos GraphQL puedan ser accedidos por usuarios sin los permisos adecuados, basándose en la relación entre roles (ADMIN, BARISTA, MOZO, CLIENTE) y campos del esquema. Pendiente de diseño.
- **Cómo se observó en localhost**. Pendiente de implementación y observación en localhost.
- **Qué riesgo representa**. Un acceso no autorizado a campos sensibles podría divulgar información privada de usuarios, pedidos o datos financieros.
- **Cómo se corrigió**. Se diseñarían guardías por rol en los resolvers para campos sensibles, conservando la matriz de permisos de 001. Los errores de dominio tipados conservarían el mensaje público y el `path` cuando corresponde.
- **Qué test la verifica**. Se requerirían tests que verifiquen que cada rol tiene el acceso correcto a los campos según la matriz de 001, y que los rechazos devuelvan `FORBIDDEN` o `UNAUTHENTICATED` según corresponda.
- **Qué cambiaría en un proyecto real**. Diseñar e implementar las guardías de autorización por campo basándose en la especificación 001, con tests reproducibles que cubran todos los roles y relaciones sensibles (Mesa.pedidos, Pedido.cliente, funciones de administración). Registrar intentos de acceso no autorizado y asegurar que el `extensions.code` refleje el permiso correspondiente.

## 31. Mensajes que revelan el esquema

[Especificación 031](specs/031-sugerencias/spec.md)

- **Qué es la vulnerabilidad**. Los mensajes de validación y coerción pueden incluir nombres del esquema, sugerencias y valores de las variables.
- **Cómo se observó en localhost**. En RED, el perfil de producción devolvía esos detalles en respuestas `400` del esquema de prueba. También incluía el diagnóstico de sintaxis y el de introspección rechazada por 025.
- **Qué riesgo representa**. Los errores pueden divulgar detalles del esquema y repetir valores enviados por el cliente en superficies que almacenan la respuesta.
- **Cómo se corrigió**. En producción, el formateador central devuelve el código y un mensaje fijo para sintaxis, validación y coerción. Desarrollo y test conservan el diagnóstico con su ubicación. Los errores de dominio tipados conservan el mensaje público y el `path` cuando corresponde.
- **Qué test la verifica**. CA-1 y CA-3 prueban las respuestas genéricas en producción. CA-2 y CA-4 comprueban el diagnóstico local, los datos válidos y el rechazo de dominio. [Resultados RED y GREEN](specs/031-sugerencias/tasks.md#evidencia-de-ejecución).
- **Qué cambiaría en un proyecto real**. Registraría conteos por código y perfil, con acceso restringido al diagnóstico interno y omisión de valores de variables.

## 32. Tamaño de petición sin límite

[Especificación 032](specs/032-tamano-body/spec.md)

- **Qué es la vulnerabilidad**. Un tope superior al contrato permite que GraphQL procese cuerpos HTTP mayores a 100 KiB.
- **Cómo se observó en localhost**. En RED, los objetos de 102 401 bytes llegaron al resolver de prueba y devolvieron `200`. Un arreglo del mismo tamaño devolvió el `400` de batching.
- **Qué riesgo representa**. Un cuerpo mayor al previsto consume más memoria durante la lectura y puede agregar trabajo al contexto y a los resolvers.
- **Cómo se corrigió**. El parser de `/graphql` mide bytes y limita el JSON a 102 400, antes de batching y Apollo. El manejador HTTP traduce el exceso a `413 BAD_USER_INPUT`. Las imágenes usan su límite propio de 512 KiB decodificados.
- **Qué test la verifica**. Los casos comprueban la frontera UTF-8, el rechazo durante la lectura, la precedencia con 029 y el aislamiento de las dos rutas REST de imágenes. [Resultados RED y GREEN](specs/032-tamano-body/tasks.md#evidencia-de-ejecución).
- **Qué cambiaría en un proyecto real**. Alinearía los límites de cada ruta con los del proxy de entrada y mediría los `413` por ruta.

## Comprobación HTTP posterior a la auditoría

El 2026-12-04 se ejecutó una sonda puntual contra la fábrica por defecto de Express y Apollo, en `127.0.0.1` con puerto efímero y PostgreSQL 16.16 descartable. Se usó un proceso separado por perfil y el SDL público. Se registraron estados, códigos y atributos de cookie. Las aserciones automatizadas de Vitest se ejecutaron aparte.

| Control observado | Desarrollo | Producción |
|---|---|---|
| V25 · Introspección y acceso válido | Introspección `200` con los metadatos esperados. Lectura pública `200`, GET `405` con `Allow: POST`. | Introspección `400 GRAPHQL_VALIDATION_FAILED` sin metadatos. Lectura pública `200`, GET `405` con `Allow: POST`. |
| V29 · Arreglo raíz | `400 BAD_USER_INPUT`. | `400 BAD_USER_INPUT`. |
| V31 · Error de validación | `400` con diagnóstico local y ubicación. | `400 GRAPHQL_VALIDATION_FAILED` con «La operación GraphQL no es válida.». |
| V32 · Frontera UTF-8 | `200` con 102 400 bytes y `413 BAD_USER_INPUT` con 102 401. | `200` con 102 400 bytes y `413 BAD_USER_INPUT` con 102 401. |
| 002 CA-4 · Cookies y caché | Login REST y lectura de `csrfToken` con `200`. `sid` y `csrf_ctx` tienen `HttpOnly` y `SameSite=Lax`. La lectura del token lleva `no-store`. | Mismos estados y atributos, con `Secure` en ambas cookies. |

Las pruebas de 029 y 032 miden aparte las invocaciones a Apollo, contexto y resolvers. La prueba de perfil integra las cookies con el montaje público y el login de fixture. [Batería y resultados](specs/002-endpoint/tasks.md#verificación-posterior-a-la-auditoría) · [Prueba de perfil](tests/graphql/seguridad/perfil-efectivo.test.ts).
