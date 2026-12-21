# Plan 006 — Seguimiento de pedidos

**Estado** — APROBADO.

**Entradas** — [Spec 006](spec.md) · [Contratos comunes 001](../001-contratos-comunes/plan.md) · [Endpoint 002](../002-endpoint/plan.md) · [Creación de pedidos 005](../005-crear-pedido/plan.md) · [Plan general](../../docs/PLAN-TP-FINAL.md).

## Resumen y contexto técnico

Agregar la consulta pública `Query.pedido(id)` para que un visitante consulte el estado y la proyección pública de un pedido confirmado. La firma de la operación está aprobada en 001, pero aún no figura en `src/graphql/schema.graphql`; 006 la agrega al SDL fuente sin cambiar el contrato compartido. `Pedido.cliente: String` también pertenece al contrato aprobado de 001 y debe estar sincronizado desde 001/005 antes de iniciar la implementación de 006. El resolver valida el identificador con el esquema compartido de Zod, delega la búsqueda en el servicio de pedidos y deja las relaciones a los DataLoaders por petición de 001.

El plan 005 conserva el alta y los importes históricos de pedido e ítems en PostgreSQL, así como el producto asociado aun cuando deje de estar activo. Seguimiento lee esos datos; no recalcula precios, cambia estados ni escribe en la base. El estado persistido heredado `abierto` se proyecta como `PENDIENTE`, según la decisión P-03 aprobada y su uso en 005. Los otros estados se exponen según el mapeo compartido de 001/005.

Se mantiene TypeScript estricto, Node 22, Express 4, Apollo Server 4, GraphQL 16, Zod, Codegen y Vitest según 002. Se reutilizan el pool y los servicios existentes. La integración HTTP usa la fábrica de aplicación y el contexto de 002, con Supertest y datos aislados. Las consultas GraphQL de ejecución, incluidos errores de validación y de campo, conservan HTTP 200 según 001; los rechazos de transporte de 002 mantienen su estado HTTP propio.

## Revisión de la constitución

| Regla | Aplicación en este diseño | Estado |
|---|---|---|
| Contratos compartidos antes del código | Reutilizar las firmas SDL, nulabilidad, permisos, errores y loaders aprobados en 001 y 005; agregar al SDL fuente la firma de `Query.pedido` aprobada en 001, sin redefinir el contrato. | T001 confirma que `Pedido.cliente` está sincronizado desde 001/005 antes de RED; cualquier diferencia bloquea el trabajo y se resuelve en el contrato compartido. |
| TDD verificable | Cada CA tendrá pruebas identificadas; observar el rojo esperado antes de implementar y el verde con las suites requeridas. | Requisito para la implementación; aún no ejecutado. |
| Seguridad heredada y controles GraphQL | Preservar las correcciones TP4, las consultas parametrizadas y la sesión existente. Aplicar los controles 25–32 compartidos que alcancen esta consulta y sus campos. | Conforme por diseño. |
| Tipado e integridad del dominio | SDL como fuente de verdad, Codegen para tipos, validación Zod en la frontera y servicio sin escrituras ni recálculo de importes. | Conforme por diseño. |
| Privacidad por campo | La consulta del detalle es pública; `Pedido.cliente` conserva la guardia exclusiva de `ADMIN` y la nulabilidad acordada en 001. | Conforme según 001 y V30. |

**Puerta previa al desarrollo**: 001, las decisiones aplicables de 005 y la spec 006 están aprobados. Antes de RED, verificar la forma de los IDs, el mapeo de estados, la relación histórica de productos y la proyección de `Pedido.cliente` contra las interfaces integradas. Si falta o difiere el campo `Pedido.cliente`, detenerse y resolverlo con los responsables de 001/005. 006 agrega al SDL únicamente la firma aprobada de `Query.pedido`; no redefine los tipos ni la nulabilidad compartidos.

## Diseño y estructura del proyecto

### Flujo de consulta

1. El SDL fuente incluye la firma de `Query.pedido` aprobada en 001 y el campo `Pedido.cliente` sincronizado desde 001/005. Apollo valida la operación contra ese SDL y prepara el contexto nuevo por petición, con sesión nullable y DataLoaders propios. Los límites HTTP y de operación se evalúan en el transporte antes de resolver campos.
2. `Query.pedido` en `src/graphql/resolvers/pedidos.ts` recibe el ID y el contexto tipado. Valida su formato con el esquema compartido de `src/graphql/validaciones/ids.ts` (o el módulo común equivalente aprobado en 001); convierte la cadena GraphQL a la clave tipada del dominio sin aceptar formatos alternativos.
3. El resolver llama a `obtenerPorId(id)` en `src/services/pedidos.service.ts`. El servicio realiza una lectura parametrizada de la cabecera del pedido y proyecta el estado y los campos base. No consulta una vez por relación ni filtra por estado activo el producto histórico.
4. Si el ID tiene formato válido y no existe, el resolver devuelve `null` y expone `NOT_FOUND` en castellano, de acuerdo con P-01 y CA-4. Un ID mal formado genera `BAD_USER_INPUT`. Las excepciones inesperadas se enmascaran con el formateador común de 002 como `INTERNAL_SERVER_ERROR` genérico.
5. `Pedido.items` obtiene todos los ítems por medio del loader de ítems por ID de pedido. `ItemPedido.producto` utiliza el loader de productos por ID y `Pedido.mesa` el loader de mesas por ID. Los batch functions preservan el orden de ítems registrado y el orden de claves solicitado, según 001. El loader de productos resuelve referencias históricas sin exigir que el producto siga activo para nuevas ventas.
6. `Pedido.cliente` se resuelve únicamente tras comprobar la sesión y el rol `ADMIN`, antes de consultar o revelar ese dato. Anónimo recibe `UNAUTHENTICATED`; otros roles reciben `FORBIDDEN`. El campo nullable queda nulo y los demás campos públicos se conservan. `mesa: null` representa retiro y no es un error.

### Validaciones, servicios y loaders

La validación de frontera usa Zod para clasificar el formato del ID y normalizarlo a la clave de dominio acordada por 001/005. El rango y la representación exactos deben ser los mismos que acepta `crearPedido`; no se incorpora un segundo formato de ID. Zod no verifica existencia: esa lectura pertenece al servicio. Las variables que no se pueden convertir conforme al SDL pueden rechazarse durante coerción de GraphQL antes del resolver; el contrato público de entrada inválida sigue siendo `BAD_USER_INPUT`.

El servicio de pedidos concentra la consulta parametrizada de la cabecera y, si el servicio existente ya agrupa lecturas, la reutiliza sin cambiar la escritura transaccional de 005. Las funciones batch de loaders reutilizan las lecturas por lote acordadas en 001; deben devolver una posición por clave, incluso cuando no haya fila, y ordenar filas de ítems de manera estable. El caché es de la petición y no se comparte entre usuarios ni solicitudes.

El servicio no implementa paginación ni filtros de listas: `Query.pedidos` y `Mesa.pedidos` pertenecen a 007. Tampoco modifica estado, mesa, producto, precio histórico o datos de cliente. Los errores y guardias se expresan con los helpers y tipos compartidos, sin filtrar mensajes de PostgreSQL.

### Archivos previstos

| Archivo | Acción | Responsabilidad |
|---|---|---|
| `src/graphql/schema.graphql` | Agregar la firma aprobada `Query.pedido(id: ID!): Pedido`; verificar el contrato común | Reutilizar `Pedido`, `ItemPedido`, `Mesa` y `Pedido.cliente: String` sin cambiar sus tipos ni nulabilidad. T001 bloquea RED si `Pedido.cliente` todavía no está sincronizado desde 001/005. |
| `codegen.ts` | Sin cambio por 006 | Reutilizar la configuración común de 002. |
| `src/graphql/generado/resolvers.ts` | Generado, no editar manualmente | Regenerar desde SDL integrado con `npm run codegen` y revisar los tipos de resolver/contexto. |
| `src/graphql/validaciones/ids.ts` | Reutilizar; crear sólo si 001/005 no proveen validador común | Validar y normalizar el ID con el mismo formato que creación de pedidos. No definir un esquema incompatible local. |
| `src/graphql/resolvers/pedidos.ts` | Crear o modificar al integrar 005 | Agregar `Query.pedido` y los resolvers de relaciones necesarios (`Pedido.items`, `Pedido.mesa`, `ItemPedido.producto`, `Pedido.cliente`) sin duplicar campos ya registrados. Aplicar errores, estado y autorización acordados. |
| `src/graphql/resolvers/index.ts` | Modificar al integrar | Componer los resolvers de pedidos con el mapa existente sin reemplazar resolvers de otros módulos ni duplicar campos raíz. |
| `src/graphql/contexto.ts` | Reutilizar; modificar sólo al integrar contratos comunes | Consumir sesión y loaders nuevos por petición provistos por 001/002; no mantener caché en variables de módulo. |
| `src/graphql/loaders.ts` | Reutilizar; modificar si falta una carga por lote acordada en 001 | Exponer loaders de ítems por pedido, productos por ID y mesas por ID; conservar orden de claves/resultados y aislamiento por petición. Coordinar cambios compartidos con 011. |
| `src/services/pedidos.service.ts` | Modificar | Incorporar o exponer `obtenerPorId` con SQL parametrizado y proyección de lectura. Preservar ítems históricos y los servicios de escritura de 005/REST. |
| `src/services/productos.service.ts` o `src/services/catalogo.service.ts` | Reutilizar; modificar sólo si falta lectura histórica por ID | Hacer posible que el loader encuentre el producto referenciado aunque esté inactivo, sin habilitarlo para ventas o catálogo público. Confirmar cuál servicio entrega la lectura por lote en la integración. |
| `src/tipos.ts` | Modificar sólo si faltan tipos compartidos | Tipar explícitamente filas de pedido, ítem, producto y mesa que requiera la proyección; sin `any`. |
| `tests/graphql/seguimiento.validacion.test.ts` | Crear | Unitarios de Zod para IDs válidos, inválidos y límites/formato acordados con 005; verificar normalización. |
| `tests/graphql/seguimiento.resolver.test.ts` | Crear | Pruebas de resolvers con `executeOperation`, servicios controlados, loaders y contextos anónimo, no administrador y `ADMIN`. |
| `tests/graphql/seguimiento.service.test.ts` | Crear | Pruebas de consulta de pedido existente/inexistente, consultas parametrizadas y proyección de relaciones históricas contra fuente controlada o base aislada. |
| `tests/graphql/seguimiento.http.test.ts` | Crear | Integración con Supertest sobre la fábrica de app de 002; comprobar status HTTP, forma GraphQL, detalle de mesa/retiro, errores y datos parciales. |
| `tests/graphql/loaders.test.ts` | Modificar o ampliar donde residan los tests comunes | Verificar orden de salida, claves faltantes, productos inactivos y caché aislado por petición, en coordinación con CA-9 de 001 y 011. |
| `package.json` y `package-lock.json` | Sin cambio por 006 salvo integración pendiente de 002 | Reutilizar scripts y dependencias comunes; no incorporar un runner o configuración paralela. |
| `tests/pedidos.test.ts` | Sin cambio funcional | Mantener la regresión REST del TP4; cubrir GraphQL en los archivos nuevos. |

Las rutas exactas de validación, loaders y servicios de lectura por lote dependen de la integración de 001/002/005. Antes de crear archivos, verificar lo integrado en la rama y reutilizarlo; la tabla expresa los puntos de integración y no autoriza duplicar componentes compartidos.

## Riesgos de seguridad y mitigaciones

### Correcciones TP4

- **Inyección SQL y enumeración de IDs**: usar parámetros de `pg`; no concatenar el ID ni devolver errores del motor. El contrato distingue mal formado (`BAD_USER_INPUT`) de inexistente (`NOT_FOUND`) sin revelar datos internos.
- **Exposición de datos personales**: la consulta pública sólo devuelve la proyección acordada. `Pedido.cliente` es un campo independiente nullable con guardia `ADMIN`; comprobar el permiso antes de leer el dato y conservar los campos públicos ante denegación.
- **Precio y estado históricos**: no recalcular importes usando el precio actual ni alterar pedido o ítems durante una lectura. Producto inactivo continúa disponible sólo para el detalle histórico que ya lo referencia.
- **Sesión y privacidad de caché**: construir loaders por petición desde el contexto; no compartir caché entre sesiones. Probar dos peticiones consecutivas con roles distintos.
- **Errores internos**: errores esperados en castellano y códigos estables; enmascarar excepciones inesperadas y no exponer SQL, trazas, rutas, credenciales ni mensajes del driver.

### Controles GraphQL V25–V32 aplicables

Los controles se implementan en 002 y sus specs de seguridad, no de nuevo en 006. Esta consulta debe integrarse y probarse bajo esa configuración.

| Control | Riesgo para seguimiento | Verificación prevista |
|---|---|---|
| V25 — Introspección | Descubrir el esquema desde producción. | Reusar la prueba de producción de 025/002; confirmar que el transporte restringe introspección también al seleccionar `pedido`. |
| V26 — Alias y login | Repetir consultas mediante aliases o afectar el contador del login. | El presupuesto de aliases debe rechazar excesos antes de cargar datos; consultas válidas no cuentan como intentos de login. Reusar test común con contador de acceso a datos. |
| V27 — Profundidad | Anidar relaciones para superar el límite o agotar recursos. | Probar la profundidad admitida y una excedida; el rechazo debe ocurrir antes del servicio/loaders. |
| V28 — Costo y paginación | Amplificar trabajo con relaciones o listas. | `pedido` no introduce listas abiertas; medir la selección permitida de sus ítems y el costo rechazado antes de leer. No alterar los límites compartidos. |
| V29 — Batching | Multiplicar consultas públicas en un body de operaciones. | Supertest debe recibir HTTP 400 y `BAD_USER_INPUT` para un arreglo, con cero invocaciones del resolver. |
| V30 — Autorización por campo | Leer `Pedido.cliente` a través del detalle público. | Probar anónimo, `CLIENTE`, `BARISTA`, `MOZO` y `ADMIN`. Comprobar `UNAUTHENTICATED` para anónimo, `FORBIDDEN` para cada rol no ADMIN y que los demás campos públicos siguen disponibles. |
| V31 — Sugerencias | Exponer nombres del SDL en errores de validación en producción. | Reusar la prueba de producción para un campo mal escrito en una consulta de seguimiento; no debe incluir sugerencias. |
| V32 — Tamaño del body | Enviar operación de seguimiento sobredimensionada. | Supertest verifica HTTP 413 y `BAD_USER_INPUT` antes de Apollo y del acceso a datos, usando el límite común de 100 KiB. |

CSRF, origen y `Content-Type` se validan en el transporte de 002. Aunque `pedido` es lectura, esta consulta no debe crear una excepción de transporte distinta de la política común.

## Estrategia de pruebas

Cada CA-1 a CA-5 tendrá al menos una prueba identificada y evidencia RED/GREEN según la constitución. Antes de implementar, escribir y ejecutar todas las pruebas RED de US1 y US2; ninguna historia pasa a GREEN antes de completar ambas fases RED. Las pruebas también cubren RF-007 (orden y aislamiento por petición de loaders) y RF-008 (enmascaramiento de excepciones inesperadas). Usar fixtures aisladas, conservar las pruebas TP4 y no modificar tests para obtener un verde artificial.

| Criterio | Nivel y archivos previstos | Comprobación principal |
|---|---|---|
| CA-1 | Resolver y HTTP: `tests/graphql/seguimiento.resolver.test.ts`, `tests/graphql/seguimiento.http.test.ts` | Como visitante anónimo, consultar un pedido existente y verificar ID, estado, fecha, ítems, cantidades, subtotales y total. La ejecución HTTP responde 200. |
| CA-2 | Resolver y HTTP: mismos archivos | Para pedido con mesa, verificar identificador y número; para retiro, confirmar `mesa: null` sin error. |
| CA-3 | Resolver, servicio y HTTP; loaders comunes | Usar pedido con varios ítems y un producto inactivo. Verificar cantidad/subtotal históricos, asociación correcta y orden de ítems; la descripción pública del producto sigue disponible. |
| CA-4 | Validación, resolver y HTTP: `tests/graphql/seguimiento.validacion.test.ts`, `tests/graphql/seguimiento.resolver.test.ts`, `tests/graphql/seguimiento.http.test.ts` | ID mal formado da `BAD_USER_INPUT`; válido inexistente da `data.pedido: null` más `NOT_FOUND`. Ambos errores de ejecución GraphQL usan HTTP 200. |
| CA-5 | Resolver y HTTP: `tests/graphql/seguimiento.resolver.test.ts`, `tests/graphql/seguimiento.http.test.ts` | Verificar consulta pública sin seleccionar `cliente` con anónimo y todos los roles. Al seleccionar `cliente`, anónimo recibe `UNAUTHENTICATED`; `CLIENTE`, `BARISTA` y `MOZO` reciben `FORBIDDEN`; `ADMIN` recibe el valor guardado o `null`. En los rechazos, sólo el campo protegido queda nulo y los demás campos públicos permanecen disponibles. |
| RF-007 | Resolver y loaders: `tests/graphql/seguimiento.resolver.test.ts`, `tests/graphql/loaders.test.ts` | Comprobar orden de claves e ítems, claves faltantes y aislamiento de loaders/caché entre dos contextos de petición. |
| RF-008 | Resolver y HTTP: `tests/graphql/seguimiento.resolver.test.ts`, `tests/graphql/seguimiento.http.test.ts` | Una excepción inesperada en una relación devuelve `INTERNAL_SERVER_ERROR` genérico sin detalles internos y conserva los campos públicos no afectados por nulabilidad. |

Cobertura adicional de unidad y servicio:

- Validar el contrato Zod para formato válido/inválido y equivalencia con los IDs que acepta 005.
- Probar la lectura por ID con parámetro, ausencia de fila y error inesperado; revisar que no haya consultas por concatenación.
- Probar las funciones batch con claves presentes y faltantes, orden de claves solicitado, orden de ítems y producto inactivo.
- Crear dos contextos de petición para confirmar que los loaders/caché no se comparten.
- Simular una falla al cargar una relación y comprobar el error enmascarado y la nulabilidad definida por SDL, sin borrar campos públicos no afectados.

Cobertura de resolvers usa `executeOperation`, servicios falsos y el contexto tipado común. Las pruebas HTTP se ejecutan en el host con Supertest, fábrica de app de 002, PostgreSQL local de test y fixtures aisladas; verifican HTTP, `errors[].extensions.code`, datos parciales y ausencia de efectos de escritura. No dependen de la base ni del runner de pruebas de Docker Compose. Las mediciones de conteo para 1 y 20 pedidos corresponden a 011 y al CA-9 de 001, no se atribuyen como resultado de rendimiento de esta spec.

Al integrar SDL o tipos, ejecutar `npm run codegen` y `npm run typecheck`. Para el ciclo funcional, ejecutar `npm test` sin Docker y confirmar que las suites unitarias, de resolvers, HTTP y regresión REST corren con datos aislados. La cobertura integral de controles y E2E se completa al integrar las specs correspondientes. Registrar comandos y resultados observados por separado para RED y GREEN; no declarar GREEN mientras falle una prueba requerida.

## Dependencias, riesgos de integración y decisiones abiertas

1. **001 y 002** deben proveer el contexto, códigos/helpers de error, guardias, loaders base, fábrica de app y transporte HTTP. Antes de RED, `Pedido.cliente: String` debe estar sincronizado en el SDL desde 001/005; si falta o difiere, detenerse y resolverlo con los responsables del contrato común. 006 agrega únicamente la firma aprobada de `Query.pedido`.
2. **005** debe haber fijado el formato del ID, la proyección de estado, la lectura del pedido creado y la disponibilidad de los productos referenciados históricamente. El plan de 005 está en `feature/005-crearpedido`; al integrar, confirmar que su API de servicio y tipos coinciden con las interfaces comunes.
3. **011** es responsable de la medición comparativa SQL con 1 y 20 pedidos. 006 garantiza que el detalle consume loaders por lote y respeta proyección/orden; no fija ni declara un conteo de consultas no medido.
4. **007** incorpora listas para personal y transiciones; no ampliar aquí `Query.pedidos`, `Mesa.pedidos` ni mutaciones de estado.
5. **030** define la prueba transversal de autorización por campo. 006 prueba la consulta pública y la selección de `Pedido.cliente` con contexto anónimo y cada rol (`CLIENTE`, `BARISTA`, `MOZO`, `ADMIN`), sin crear otra política de roles.
6. Las rutas exactas del servicio de lectura y de los loaders pueden variar al integrarse los módulos. Se resuelve reutilizando el punto común acordado, sin crear un segundo pool, caché global o validador divergente.

No se requiere una abstracción nueva de repositorio ni una dependencia adicional. El resolver delgado, el servicio de pedidos existente, SQL parametrizado y DataLoaders por petición bastan para el alcance. Este plan no genera tareas ni implementa código; queda sujeto a revisión y aprobación antes de iniciar TDD.
