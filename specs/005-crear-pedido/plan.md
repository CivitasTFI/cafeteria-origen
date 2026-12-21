# Plan 005 — Creación de pedidos

**Estado** — APROBADO en la PR #16; aclaraciones de contrato aprobadas por el responsable el 2026-12-10.

**Entrada** — [Spec 005](spec.md) · [Spec y plan 001](../001-contratos-comunes/) · [Plan general](../../docs/PLAN-TP-FINAL.md) · [Plan de transporte 002](../002-endpoint/plan.md) · [Plan de precio 004](../004-precio/plan.md)

## Resumen y contexto técnico

Agregar `Mutation.crearPedido` a la API GraphQL con las firmas que ya define 001. El resolver validará con Zod la entrada del cliente y delegará en `src/services/pedidos.service.ts`, que será responsable de verificar mesa y productos, obtener el precio vigente mediante `calcularPrecio()`, calcular importes y guardar pedido e ítems dentro de una transacción. La creación seguirá siendo pública; el control de origen y CSRF ocurrirá en el transporte GraphQL antes del resolver, según 002.

El servicio actual ya parametriza las consultas, obtiene precios del dominio y agrupa la escritura del pedido y sus ítems en una transacción. Su contrato REST actual exige una mesa y un cliente, usa mesa como texto y admite otros límites. La integración GraphQL debe adaptar ese contrato sin cambiar las rutas REST ni debilitar sus pruebas TP4. Las lecturas de productos y mesas de la respuesta usarán los DataLoaders por petición definidos por el contexto común; el resolver no agregará consultas N+1.

## Contexto técnico

- **Lenguaje y versión**: TypeScript estricto, Node.js 22 según el plan 002; `any` no permitido.
- **Dependencias**: Apollo Server 4, GraphQL 16, Express 4, Zod y Codegen según las versiones y configuración fijadas por 002. Reutilizar `pg` y el pool existente.
- **Persistencia**: PostgreSQL. Mantener SQL parametrizado y el precio unitario histórico almacenado en `pedido_items`.
- **Pruebas**: Vitest para nuevos tests unitarios y de resolvers; Supertest para HTTP; las suites `node:test` heredadas siguen siendo parte de la regresión.
- **Alcance de este módulo**: F4, mesa opcional, cantidades, importes y persistencia atómica. Seguimiento, cola, transiciones, cliente GraphQL y cambios generales del transporte quedan en 006, 007, 002 y sus specs respectivas.

## Revisión de la constitución

| Regla | Aplicación en este diseño | Estado |
|---|---|---|
| Contrato aprobado antes del código | Usar las firmas de 001 sin ampliarlas. Este plan y la spec fueron aprobados en la PR #16. | Aprobado. |
| TDD con evidencia por CA | Preparar pruebas RED para CA-1 a CA-8, conservarlas sin debilitarlas y registrar el resultado antes de implementar; exigir GREEN antes de integrar. | RED registrado; GREEN validado con la suite completa. El cierre de integración de V26-V28 sigue bloqueado por sus features en borrador. |
| Seguridad heredada | Preservar las correcciones TP4, consultas parametrizadas, protección CSRF, errores públicos y pruebas REST existentes. | Conforme por diseño. |
| Tipado e integridad | SDL como fuente de verdad, tipos generados, Zod en la frontera y precios/transacciones en el servicio. | Conforme por diseño. |
| Datos y permisos mínimos | La creación no exige sesión; sí exige origen y token CSRF en el transporte. No devolver campos de cliente a quien no tenga permiso. | Conforme según 001 y 002. |

**Puerta previa al desarrollo**: 001 y las decisiones compartidas P-01, P-02, P-03 y P-04 están aprobadas. P-02 exige conservar los valores históricos sin equivalencia numérica para revisión; la migración sólo asigna FK a los números positivos válidos. P-03 fija que PostgreSQL conserva el estado heredado `abierto` y la proyección GraphQL `Pedido.estado` lo expone como `PENDIENTE`. No se debe convertir ni descartar otros datos históricos por inferencia.

## Diseño y estructura del proyecto

### Flujo de la mutación

1. Apollo valida el documento y coerciona variables conforme al SDL. Si una variable de `NuevoPedidoInput` incluye campos de importe no declarados, rechaza la operación con `BAD_USER_INPUT` antes de ejecutar resolvers. El control de origen y CSRF de 002 también rechaza la petición antes de ejecutar resolvers cuando corresponda.
2. `Mutation.crearPedido` en `src/graphql/resolvers/pedidos.ts` recibe el contexto tipado y valida la entrada con el esquema de `src/graphql/validaciones/pedidos.ts`. La operación no aplica una guardia de sesión. Convierte IDs GraphQL en claves positivas dentro del rango admitido y conserva la omisión de `mesaId` como retiro.
3. El resolver pasa únicamente `mesaId?`, `cliente?` e ítems normalizados al servicio. No acepta importes del cliente ni abre conexiones SQL.
4. `crear` en `src/services/pedidos.service.ts` verifica, dentro de la operación de persistencia, que la mesa exista si fue indicada y que cada producto esté activo. Obtiene cada precio con la función `calcularPrecio()` existente. Guarda el estado heredado `abierto`, los ítems, el precio unitario histórico y los subtotales; calcula el total como suma de subtotales y verifica que sea un entero representable por `Int`. La proyección GraphQL de `Pedido.estado` en `src/graphql/resolvers/pedidos.ts` convierte `abierto` a `PENDIENTE`, según P-03.
5. Si una validación o escritura falla, el servicio revierte la transacción completa. Los errores de entrada o referencias inválidas se traducen al error de dominio `BAD_USER_INPUT`; las fallas inesperadas se dejan para el formateador común de 002, que expone `INTERNAL_SERVER_ERROR` sin detalles internos. Como `crearPedido` devuelve `Pedido!`, un error durante su resolución propaga `data: null` en la respuesta GraphQL y conserva el código en `errors[].extensions.code`.
6. La respuesta se compone con el pedido y sus ítems. Las relaciones de producto y mesa se resuelven con loaders por petición de 001. El resolver no agrega consultas individuales por cada relación.

### Validaciones con Zod

`src/graphql/validaciones/pedidos.ts` tendrá un esquema de frontera reutilizable por el resolver. Debe rechazar antes de llamar al servicio:

- una lista vacía o con más de 20 ítems;
- cantidades que no sean enteros entre 1 y 20;
- IDs de producto y `mesaId` mal formados, no positivos o fuera del rango de clave acordado;
- `cliente` no textual o con longitud, después de recortar bordes, fuera de 2–40 caracteres cuando se envíe.

La existencia de mesa y producto, su disponibilidad y el precio vigente son verificaciones del servicio contra datos actuales, no validaciones confiadas al cliente. Un total que exceda el máximo `Int` se rechaza antes del primer `INSERT`. Toda falla de validación de entrada conserva el código `BAD_USER_INPUT` mediante el helper común de errores de 002. La validación del transporte o CSRF conserva `FORBIDDEN` y ocurre antes del resolver.

### Resolución de campos y loaders

`src/graphql/resolvers/pedidos.ts` aporta el resolver de `Mutation.crearPedido` y, donde haga falta para la forma de retorno, los mapeos entre filas del dominio y tipos GraphQL. La composición queda en `src/graphql/resolvers/index.ts`.

No se crean loaders locales al módulo: se consumen los loaders por petición expuestos en `src/graphql/contexto.ts` por 001. La selección de `Pedido.mesa` usa el loader de mesas, y `ItemPedido.producto` usa el loader de productos. El loader de ítems por pedido se conserva para lecturas de pedidos y no debe provocar que la mutación consulte una vez por cada ítem. La respuesta mantiene el orden de entrada de ítems y las claves de batch respetan el contrato común.

La autorización de `Pedido.cliente` sigue en la guardia de campo establecida en 001/V30 aunque se seleccione como parte de la respuesta de la mutación. La creación misma permanece anónima. Resolver una mesa ausente como `null` para retiro no dispara una guardia ni un error.

### Archivos previstos

| Archivo | Acción | Responsabilidad |
|---|---|---|
| `src/graphql/schema.graphql` | Sin cambio de firma por 005; integrar el fragmento existente de 001 | Mantener `NuevoPedidoInput`, la extensión opcional `cliente` y `Mutation.crearPedido` idénticos al contrato aprobado. Si al integrar faltan, resolver primero el desajuste en 001; no inventar una firma local. |
| `src/graphql/validaciones/pedidos.ts` | Crear | Definir los esquemas Zod de `NuevoPedidoInput` y normalizar IDs al dominio. |
| `src/graphql/resolvers/pedidos.ts` | Crear | Implementar `Mutation.crearPedido`, traducir entrada y errores de dominio, proyectar la respuesta con tipos generados y mapear el estado heredado `abierto` a `PENDIENTE` en `Pedido.estado`. |
| `src/graphql/resolvers/index.ts` | Modificar al integrar el módulo | Componer el resolver de pedidos sin reemplazar resolvers de otros dominios ni duplicar campos raíz. |
| `src/services/pedidos.service.ts` | Modificar | Reutilizar y ajustar la transacción de creación para mesa nullable/numérica en GraphQL, límites 1–20, producto activo, cálculo de `calcularPrecio()`, estado persistido `abierto`, precios históricos, subtotales y total `Int`. Mantener adaptador y comportamiento REST heredado durante la transición. |
| `src/tipos.ts` | Modificar si lo exige el contrato de almacenamiento ratificado | Tipar el identificador de mesa y las filas de pedido/ítem según la relación acordada; mantener tipos explícitos del precio unitario histórico. |
| `docker/initdb/01-esquema.sql` | Modificar | Crear `mesas` y `pedidos.mesa_id` para bases nuevas; conservar la columna textual heredada. |
| `docker/migrations/005-mesas.sql` | Crear | Añadir la relación a bases existentes, asociar sólo los valores históricos convertibles y conservar sin descartar los registros que requieren revisión. |
| `docker-compose.yml` | Modificar | Ejecutar la migración como tarea de una sola ejecución con la credencial de administración de PostgreSQL y esperar su éxito antes de arrancar `app`; mantener `origen_app` sin privilegios DDL. |
| `src/graphql/generado/resolvers.ts` | Generado, no editar a mano | Regenerar desde el SDL integrado con `npm run codegen`; revisar que la firma y contexto coincidan. |
| `tests/graphql/pedidos.validacion.test.ts` | Crear | Unitarios de Zod y normalización de límites, entradas inválidas y `cliente` opcional. |
| `tests/graphql/pedidos.resolver.test.ts` | Crear | Pruebas `executeOperation` componiendo el resolver de mutación con los resolvers de campos de pedido, servicio controlado, contexto anónimo y errores de dominio; ante error de `Pedido!`, comprobar `data: null`. |
| `tests/graphql/pedidos.service.test.ts` | Crear | Pruebas de persistencia y reversión de transacción sobre PostgreSQL local aislado para tests. |
| `tests/graphql/pedidos.http.test.ts` | Crear | Integración HTTP con Supertest, fábrica de app y datos aislados para CSRF, escritura y respuesta GraphQL. |
| `package.json` y `package-lock.json` | Integrar sólo si todavía no lo hizo 002 | Incorporar scripts/dependencias de Vitest y GraphQL por el cambio compartido de 002, sin agregar una configuración divergente propia de 005. |
| `tests/pedidos.test.ts` | No modificar para forzar compatibilidad | Conservar la regresión REST TP4; añadir cobertura GraphQL en archivos separados. |

Los archivos `src/graphql/schema.graphql`, `src/graphql/contexto.ts`, Codegen y la infraestructura de pruebas pertenecen a la integración común de 001/002. Antes de abrir archivos nuevos, verificar si esas dependencias ya fueron integradas en la rama de implementación. No duplicar sus factories, helpers de errores ni conexiones de prueba.

## Riesgos de seguridad y mitigaciones

### Regresión de las correcciones TP4

- **SQL injection**: todas las lecturas de producto/mesa y escrituras de pedido/ítems siguen usando parámetros de `pg`; ningún ID o valor del cliente se concatena al SQL.
- **Validación insuficiente**: Zod aplica lista permitida, tipo, cantidad y límites antes del servicio. El servicio vuelve a comprobar referencias y disponibilidad desde la base, sin confiar en lo validado sólo por el cliente.
- **CSRF y sesión**: al ser una escritura pública, no requiere autenticación, pero sí origen permitido y token sincronizado. 002 lo valida antes de cualquier resolver; probar ausencia y token inválido comprobando cero escrituras.
- **Manipulación de precios**: el input no incluye precio, subtotal ni total. El servidor calcula desde producto activo y persiste el precio unitario para preservar el historial.
- **Pedido parcial o inconsistente**: mantener una única transacción para cabecera e ítems, con `ROLLBACK` ante fallo. El pedido no se hace visible hasta confirmar la transacción.
- **Exposición de datos**: la respuesta contiene sólo campos del contrato público. `Pedido.cliente` conserva la guardia de `ADMIN`; los errores públicos no incluyen consultas, trazas, credenciales ni mensajes de PostgreSQL.
- **Datos históricos de mesa**: el paso de texto a identificador numérico puede dejar registros sin equivalencia. Inventariar y resolverlos de acuerdo con P-02 antes de migrar; no asignar números automáticamente.

### Controles GraphQL V25–V32 aplicables

Los controles pertenecen a las specs comunes y de seguridad y no se implementan nuevamente en 005. La integración de la mutación debe demostrar que conviven con ellos:

| Control | Aplicación a creación de pedido | Evidencia prevista |
|---|---|---|
| V25 — Introspección | La política de producción de 002 restringe el esquema; no cambia el comportamiento válido de la mutación. | Reusar test HTTP de 025/002 y confirmar que `crearPedido` no permite consultar el SDL en producción. |
| V26 — Alias y login | La mutación cuenta dentro del presupuesto de alias y debe rechazarse antes de ejecutar si excede el límite. No se contabiliza como intento de login. | Test de seguridad compartido confirma rechazo previo y cero llamadas al servicio. |
| V27 — Profundidad | Las selecciones anidadas de la respuesta respetan el límite común de profundidad. | Validar una selección permitida y otra sobre el tope; en el rechazo no se invoca el servicio. |
| V28 — Costo | La operación queda sujeta al presupuesto común. No agrega listas sin límites ni complejidad recursiva. | Probar una operación válida y el rechazo de costo antes de resolver según el umbral acordado. |
| V29 — Batching | La petición GraphQL con arreglo de operaciones se rechaza antes de ejecutar cualquier creación. | Test Supertest del rechazo HTTP `400`/`BAD_USER_INPUT` sin escrituras. |
| V30 — Autorización por campo | Si la selección incluye `Pedido.cliente`, se aplica la guardia común de `ADMIN`; la creación anónima no elimina esa protección. | Resolver la mutación con sesión anónima y administrativa, verificando error/campo y ausencia de fuga. |
| V31 — Sugerencias | Errores de validación del documento en producción no sugieren nombres del SDL. | Reusar test de producción de 031; comprobar mensaje público sin sugerencias. |
| V32 — Tamaño del body | El parser GraphQL rechaza cuerpos mayores a 100 KiB antes de Apollo; el límite no altera el endpoint REST de imágenes. | Supertest confirma HTTP `413`, `BAD_USER_INPUT` y cero ejecuciones del resolver. |

## Estrategia de pruebas

Cada CA-1 a CA-8 tendrá al menos una prueba identificada y observación RED por el comportamiento pendiente. Los tests se escribirán antes de la implementación, sin modificar los tests TP4 para forzar resultados. Ejecutar pruebas con datos aislados; no apuntar a la base activa ni reutilizar un esquema de producción.

| Criterio | Nivel y archivo previsto | Comprobación principal |
|---|---|---|
| CA-1 | Resolver e integración: `tests/graphql/pedidos.resolver.test.ts`, `tests/graphql/pedidos.http.test.ts` | Pedido de mesa existente; comprobar explícitamente que la fila conserva `abierto` y GraphQL devuelve `PENDIENTE`, además de ID/fecha, ítems y total. Cubrir límites válidos de 1 y 20 ítems y cantidades 1 y 20. |
| CA-2 | Resolver e integración HTTP: mismos archivos | Pedido sin mesa se confirma sin sesión; respuesta lleva `mesa: null`. |
| CA-3 | Servicio, resolver e integración HTTP: `tests/graphql/pedidos.service.test.ts`, `tests/graphql/pedidos.resolver.test.ts`, `tests/graphql/pedidos.http.test.ts` | El precio sale de `calcularPrecio()`, el subtotal usa cantidad y el historial conserva esos importes. Enviar campos de precio unitario, subtotal y total en la entrada del cliente y comprobar que no se aceptan ni alteran los importes ni crean filas. |
| CA-4 | Unitario de servicio e integración con PostgreSQL: `tests/graphql/pedidos.service.test.ts`, `tests/graphql/pedidos.http.test.ts` | Forzar fallo al guardar un ítem y comprobar que cabecera e ítems quedan sin cambios tras rollback. |
| CA-5 | Unitario y resolver: validación y resolvers | Rechazar lista vacía, más de 20 elementos, cantidad fraccionaria y cotas 0/21 con `BAD_USER_INPUT`; confirmar cero llamadas al servicio para errores de forma. |
| CA-6 | Resolver e integración: `tests/graphql/pedidos.resolver.test.ts`, `tests/graphql/pedidos.http.test.ts` | Mesa ausente/inexistente y producto inexistente/inactivo dan `BAD_USER_INPUT`, sin escrituras. |
| CA-7 | Unitario de servicio: `tests/graphql/pedidos.service.test.ts` | Total superior a `2147483647` da `BAD_USER_INPUT` antes del primer `INSERT`. |
| CA-8 | Integración HTTP: `tests/graphql/pedidos.http.test.ts` y test común de `tests/graphql/csrf.test.ts` | Origen/token faltante o inválido da `FORBIDDEN` antes del resolver; visitante con token válido crea el pedido. |

Además:

- Los unitarios e integración cubren límites válidos exactos (1 y 20 ítems; cantidad 1 y 20), mesa omitida, `cliente` omitido y longitudes de borde de cliente. Una prueba HTTP de fallo inesperado comprueba `INTERNAL_SERVER_ERROR` genérico y ausencia de detalles internos.
- Las pruebas de resolvers usan `executeOperation` con el contexto común, servicio simulado y loaders del request; validan el código GraphQL y que Zod se ejecute antes del servicio.
- Las pruebas HTTP usan la fábrica de app de 002, Supertest y PostgreSQL local dedicado a test, con fixtures que se limpian sin afectar otras suites. Se ejecutan desde el host y no dependen de la base ni del runner de pruebas de Docker Compose. Incluir protección CSRF, contenido de respuesta y verificación de efectos en base.
- `npm test` debe incluir la nueva suite Vitest a través de la integración común de 002 y conservar las suites REST. Ejecutar `npm run typecheck` y `npm run codegen` al integrar SDL/tipos. La regresión TP4 y los controles comunes de seguridad se ejecutan según el alcance de integración; esta fase no modifica ni acredita por sí sola las suites completas de E2E.
- Registrar comandos y resultados reales de RED y GREEN en la PR. No se declara GREEN si falla alguna prueba requerida.

## Dependencias, riesgos de integración y decisiones abiertas

1. **001 y 002** deben aportar SDL ejecutable, tipos, contexto, helper de errores, validación CSRF previa a resolvers, fábrica de app y harness de pruebas. P-01, P-02, P-03 y P-04 requieren aprobación antes de implementar. Si faltan componentes, no duplicarlos en 005.
2. **004** aporta la proyección de precio vigente. El servicio de pedidos consume `calcularPrecio()` como única regla; no copia la fórmula ni usa el precio actual para reconstruir pedidos históricos.
3. **P-02** debe resolver el esquema de mesas y la migración de valores históricos antes de escribir la relación numérica nullable. Las filas problemáticas requieren revisión explícita.
4. La respuesta de la mutación y la proyección de `Pedido.cliente` deben componerse respetando V30 y la nulabilidad declarada por 001.
5. El servicio existente también atiende rutas REST. Su adaptación GraphQL debe preservar el contrato requerido hasta que se complete la migración de transporte; toda diferencia se cubre con regresiones REST y no mediante la eliminación de pruebas.

No se agrega una dependencia o abstracción de repositorio nueva a 005. La separación existente entre resolver y servicio, el pool de PostgreSQL, la transacción actual y los loaders comunes alcanzan para cumplir el alcance. El plan fue aprobado en la PR #16.
