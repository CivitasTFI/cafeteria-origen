# Especificación 030 — Ausencia de autorización por campo

**Estado** — Aprobado.

**Referencia** — V30 en el [Inventario del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones).

## Alcance y dependencias

Permisos en relaciones sensibles. 005, 006 y 009 Los contratos compartidos se revisan en [001-contratos-comunes](../001-contratos-comunes/spec.md).

## Escenarios y criterios de aceptación

### US1 — Prevención de acceso no autorizado a campos sensibles (P1)

- **CA-1**. **Dado** un usuario con rol CLIENTE que intenta consultar el campo `Pedido.cliente` en una operación GraphQL, **cuando** no tiene permiso explícito, **entonces** la respuesta devuelve `FORBIDDEN` con `extensions.code=FORBIDDEN` y no expone el valor del cliente.
- **CA-2**. **Dado** un usuario con rol BARISTA que intenta consultar `Mesa.pedidos` sin sesión activa, **cuando** el campo requiere sesión, **entonces** la respuesta devuelve `UNAUTHENTICATED` con mensaje genérico y no lista los pedidos de la mesa.
- **CA-3**. **Dado** un usuario con rol ADMIN que intenta modificar `Pedido.cliente` mediante mutación, **cuando** no tiene el permiso correspondiente, **entonces** la mutación es rechazada antes de ejecutar resolvers y devuelve `BAD_USER_INPUT` con explicación en castellano.
- **CA-4**. **Dado** un documento GraphQL que incluye campos anidados sensibles en relaciones múltiples, **cuando** se valida, **entonces** se aplican las guardías correspondientes en cada nivel y se rechaza cualquier acceso no autorizado antes de resolver.

### US2 — Matriz de permisos por rol (P2)

- **CA-5**. **Dado** la matriz de permisos definida en 001, **cuando** se evalúa el acceso a cualquier campo del SDL, **entonces** se confirma que: CLIENTE solo accede a consultas públicas (catálogo, pedidos propios), BARISTA accede a catálogo, pedidos y cola, MOZO accede a catálogo y pedidos, y ADMIN accede a todas las operaciones incluyendo administración de usuarios y reportes.
- **CA-6**. **Dado** un campo protegido solicitado sin los permisos adecuados, **cuando** la validación falla, **entonces** se devuelve `FORBIDDEN` con mensaje público y `extensions.code=FORBIDDEN`, sin exponer trazas, credenciales ni detalles internos.
- **CA-7**. **Dado** un login exitoso, **cuando** se verifica que los campos del resultado de `Usuario` respetan la proyección según el rol, **entonces** se confirma que `nombre` puede ser `null` para roles no ADMIN y los demás campos muestran la identidad autenticada.

## Requisitos y contratos

- **Fragmento SDL afectado**. El SDL no cambia; las guardías se implementan en los resolvers y se coordinan mediante el middleware de autorización de 001.
- **Errores y `extensions.code`**. Los rechazos de autorización devuelven `FORBIDDEN`; los errores de validación de entrada devuelven `BAD_USER_INPUT`; las credenciales incorrectas devuelven `UNAUTHENTICATED`. Todos conservan mensaje público en castellano y sin detalles internos.
- **Permisos y riesgos de seguridad**. Cada rol tiene acceso explícito definido: ver matriz en 001. Los campos sensibles (relaciones a Usuario, datos de precio no agregados, operaciones de admin) tienen guardias que se evalúan antes de ejecutar resolvers.
- **Integración con 001, 002, 005, 006, 009**. Los controles de autorización por campo se ejecutan en la fase de validación GraphQL, antes de resolver, y reutilizan la matriz de permisos y las guardías de 001. El control de sesión de 002 y 009 verifica que el usuario tiene sesión activa para campos que la requieren. La validación de mutaciones de 005 y 006 se coordina con las guardías de rol.

## Casos de error y `extensions.code`

| Situación | `extensions.code` | Comportamiento |
|---|---|---|
| Campo protegido solicitado sin sesión o con rol insuficiente | FORBIDDEN | Rechazo antes de resolver; mensaje público en castellano |
| Credenciales incorrectas o usuario inexistente | UNAUTHENTICATED | Mensaje idéntico y genérico; no crea sesión |
| Argumentos de entrada mal formados | BAD_USER_INPUT | No crea sesión ni refleja credenciales en el mensaje |
| Excepción inesperada del control o del resolver | INTERNAL_SERVER_ERROR | Mensaje genérico en castellano, sin detalles internos |

## Frontend

La funcionalidad impacta en los formularios de acceso de `src/public/admin.html` y `src/public/barra.html`, que utilizan el cliente común `src/public/js/graphql.js`. No requiere cambios de operación en `src/public/index.html`.

Se utiliza una única operación nombrada para consultas protegidas, con variables según el rol y campo solicitado. El documento contiene campos raíz y anidados dentro del presupuesto de alias y profundidad. Ante `FORBIDDEN`, ambos formularios informan que el origen/petición no está permitido sin sugerir mecanismos para omitir la protección. Ante `UNAUTHENTICATED`, muestran un mensaje genérico de credenciales incorrectas, sin indicar si el usuario existe. Se conserva el usuario ingresado, se limpia la contraseña y se mantiene visible el formulario.

## Seguridad y evidencia de verificación

La implementación deberá demostrar, con pruebas reproducibles:

- Cada CA (CA-1 a CA-7) con un test que verifique el comportamiento esperado para el rol y campo correspondiente.
- Regresión: operaciones legítimas de sitio, panel y barra continúan dentro del presupuesto y con los permisos correctos.
- Evidencia HTTP: verificar el código `extensions.code` aunque el transporte responda HTTP 200. Comprobar también que los rechazos por rol no producen escrituras ni consultas no autorizadas.

Las pruebas de esta funcionalidad se incorporarán a `npm test` y `npm run test:seguridad`, sin reemplazar las verificaciones de 001, 002 ni 009. Cada CA tendrá al menos una prueba identificada antes de iniciar implementación, conforme a la constitución.

## Resultados medibles y decisiones para revisión

- La matriz de permisos 001 cubre todos los roles y relaciones sensibles.
- Los rechazos por campo protegido devuelven `FORBIDDEN` con `extensions.code=FORBIDDEN` y mensaje público.
- Los logins exitosos respetan la proyección de `Usuario` según el rol.
- Decisión propuesta a revisar en PR: confirmar el diseño de la matriz de permisos y aprobar los casos de prueba CA-1 a CA-7 antes de iniciar implementación.

[Plan](plan.md) · [Tareas](tasks.md)
