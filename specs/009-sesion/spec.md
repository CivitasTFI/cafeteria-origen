# Especificación 009 — Sesión y autenticación

**Estado** — APROBADA EN PR DOCUMENTAL; IMPLEMENTACIÓN EN CURSO.

**Referencia** — F8 en el [Inventario del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones).

**Responsable** — Nicolás.

**Dependencias** — [001 Contratos comunes](../001-contratos-comunes/spec.md), [002 Transporte GraphQL](../002-endpoint/spec.md) y [026 Presupuesto de alias y límite de login](../026-alias-y-login/spec.md). Los contratos aún en borrador se consideran propuestas y deben acordarse antes de implementar.

## Objetivo y alcance

Permitir que una persona inicie sesión, consulte su identidad y cierre sesión desde la API GraphQL. La sesión de GraphQL reutiliza la sesión HTTP y las protecciones del TP4. Esta especificación cubre las operaciones `login`, `yo` y `logout`; no define la administración de usuarios, el cambio de contraseña ni la política general de permisos de cada módulo.

## Escenarios y criterios de aceptación

### US1 — Iniciar sesión en el panel (P1)

Como integrante del personal, quiero iniciar sesión con mi usuario y contraseña para acceder a las funciones autorizadas para mi rol.

- **CA-1**. **Dado** un usuario activo con credenciales válidas, **cuando** ejecuta `login(usuario, contrasena)` como única operación raíz de la mutación, **entonces** recibe su identidad (`id`, `usuario`, `nombre` si está disponible y `rol`) y se establece una sesión reconocida en las peticiones siguientes.
- **CA-2**. **Dadas** credenciales incorrectas o un usuario inexistente, **cuando** se ejecuta `login`, **entonces** la operación falla con `UNAUTHENTICATED` y un mensaje genérico idéntico que no permite distinguir si existe el usuario.
- **CA-3**. **Dada** una entrada que no cumple las reglas acordadas para usuario o contraseña, **cuando** se ejecuta `login`, **entonces** devuelve `BAD_USER_INPUT`, no crea sesión y no expone el valor recibido ni información interna.
- **CA-4**. **Dada** una petición de login desde un origen rechazado por la política de 002, **cuando** se ejecuta la operación, **entonces** recibe `FORBIDDEN` y no se autentica ni crea sesión.
- **CA-5**. **Dada** una operación GraphQL con varios campos raíz, incluido `login`, **cuando** se envía, **entonces** se rechaza antes de ejecutar cualquier resolver de negocio según los controles aprobados para batching y abuso de alias (029 y 026).
- **CA-6**. **Dado** que el usuario excede el presupuesto aprobado de intentos, **cuando** intenta iniciar sesión, **entonces** recibe `TOO_MANY_REQUESTS` antes de verificar credenciales. Cada intento admitido se cuenta una vez, incluso ante credenciales inválidas; una operación rechazada por el presupuesto no crea sesión.

### US2 — Consultar la identidad de la sesión (P1)

Como usuario autenticado, quiero consultar quién soy para que el panel muestre mi nombre y rol actuales.

- **CA-7**. **Dada** una cookie de sesión válida, **cuando** se consulta `yo`, **entonces** devuelve la identidad correspondiente a esa sesión con `id`, `usuario`, `nombre` si está disponible y `rol`.
- **CA-8**. **Dada** una petición sin sesión, con cookie desconocida o con sesión vencida o revocada, **cuando** se consulta `yo`, **entonces** devuelve `null` sin error de autenticación.
- **CA-9**. **Dada** una sesión cuya cuenta dejó de estar vigente o cuya información de rol cambió, **cuando** se consulta `yo` o se ejecuta una operación protegida, **entonces** el resultado respeta el estado y rol vigentes definidos por el contrato de usuarios; no concede permisos usando datos obsoletos.

### US3 — Cerrar y revocar la sesión (P1)

Como usuario autenticado, quiero cerrar sesión para que la cookie anterior deje de dar acceso.

- **CA-10**. **Dada** una sesión válida y una petición que cumple la protección CSRF de 002, **cuando** se ejecuta `logout`, **entonces** revoca la sesión en el servidor, limpia la cookie de sesión y devuelve `true`.
- **CA-11**. **Dada** una sesión revocada, **cuando** se reutiliza su cookie para consultar `yo` o acceder a una operación protegida, **entonces** `yo` devuelve `null` y la operación protegida devuelve `UNAUTHENTICATED`.
- **CA-12**. **Dada** una petición sin sesión, **cuando** ejecuta `logout` con la protección CSRF requerida, **entonces** el resultado es idempotente (`true`) y no crea ni conserva una sesión.
- **CA-13**. **Dada** una mutación `logout` sin token CSRF válido o desde un origen no permitido, **cuando** llega al servidor, **entonces** recibe `FORBIDDEN` antes de ejecutar el resolver.

### US4 — Entender las credenciales del panel (P2)

Como integrante del equipo o usuario de práctica, quiero saber qué contraseña corresponde a mi cuenta para poder acceder sin depender de credenciales de ejemplo publicadas en la pantalla.

- **CA-14**. **Dada** una persona que consulta la ayuda de acceso del panel o la guía de usuarios, **cuando** lee las instrucciones, **entonces** no encuentra contraseñas fijas de ejemplo; se explica que `ADMIN_PASSWORD` se usa al crear la cuenta administradora y que `DEMO_PASSWORD` corresponde a perfiles de práctica cuando `DEMO_MODE=true` en desarrollo. También se aclara que cambiar esas variables no reemplaza las contraseñas de cuentas ya existentes.

## Requisitos y contratos

### SDL

Las firmas propuestas por 001 son la referencia de esta funcionalidad:

```graphql
type Query {
  yo: Usuario
}

type Mutation {
  login(usuario: String!, contrasena: String!): Usuario!
  logout: Boolean!
}
```

`Usuario` debe exponer los campos de identidad acordados en 001. El SDL se mantiene sin cambios si el contrato de 001 queda ratificado; cualquier modificación se propone y aprueba primero en esa especificación.

### Reglas, permisos y errores

- `login` y `yo` son accesibles sin sesión previa. `logout` requiere la protección CSRF y de origen definida en 002; se permite sin sesión para que el cierre sea idempotente.
- Las mutaciones de negocio salvo la operación aislada `login` requieren el token CSRF según 002. `login` no exige token CSRF, pero sí respeta la validación de origen y los límites de 026.
- El login usa autenticación y hash de credenciales existentes del TP4. Los mensajes para usuario inexistente y contraseña incorrecta son indistinguibles.
- Crear sesión, rotar identificador al autenticar, expirar, limpiar cookie, revocar en servidor y revocar sesiones asociadas a cambios de credenciales o rol conserva las protecciones acordadas del TP4 y de 001. La política de duración exacta queda sujeta a revisión frente a la implementación existente.
- Errores públicos: `UNAUTHENTICATED` para credenciales rechazadas y acceso sin identidad; `FORBIDDEN` para origen/CSRF rechazado; `TOO_MANY_REQUESTS` para presupuesto agotado; `BAD_USER_INPUT` para entradas mal formadas; `INTERNAL_SERVER_ERROR` genérico para fallos inesperados, sin trazas ni detalles internos.
- La lógica de identidad y sesión no confía en campos de rol enviados por el cliente. El rol procede del usuario autenticado vigente.

## Casos límite

- Inicio de sesión correcto con una cookie de sesión previa: invalidar el identificador anterior conforme al mecanismo de rotación del TP4.
- Cookie ausente, mal formada, desconocida, expirada o revocada.
- Repetir `logout` después del primer cierre.
- Contraseña o nombre de usuario vacíos, con espacios en los bordes, longitud excesiva o caracteres multibyte, sujeto a las reglas de entrada aprobadas.
- Usuario deshabilitado o con rol actualizado mientras conserva una cookie anterior.
- Login incluido en alias o junto con otros campos raíz; el conteo de intentos respeta 026.
- Fallo del almacén de sesiones o del servicio de usuarios: responder con error interno genérico sin establecer una cookie autenticada.

## Entidades

- **Usuario de sesión**: identidad vigente con ID, nombre de usuario, nombre visible opcional y rol.
- **Sesión**: vínculo revocable entre un navegador y un usuario autenticado, representado mediante cookie protegida según la política del TP4.

## Resultados verificables

- Los CA-1 a CA-13 se cubren con pruebas de resolver y de integración HTTP/GraphQL, según el plan 009.
- El login válido permite consultar `yo` en una petición posterior; el logout impide reutilizar la cookie anterior.
- Las credenciales rechazadas no distinguen entre usuario inexistente y contraseña incorrecta.
- Los rechazos de origen, CSRF y presupuesto ocurren antes de ejecutar la lógica de negocio que protegen.
- La ayuda del panel y la guía de usuarios contienen las instrucciones de CA-14 y no publican credenciales fijas.

## Decisiones para revisar en la PR documental

1. Ratificar que `yo` devuelve `null` sin sesión y que `logout` sin sesión devuelve `true`.
2. Acordar validación y longitudes de `usuario` y `contrasena` con el contrato del TP4 y 026.
3. Confirmar qué información representa `Usuario.nombre` y qué hacer si la cuenta se deshabilita o cambia de rol con una sesión activa.
4. Verificar que la duración y expiración descritas coincidan con la política de sesión aprobada del TP4; no introducir una política distinta sin decisión del equipo.
5. Confirmar cómo se expresa `TOO_MANY_REQUESTS` de 026 en errores GraphQL y cómo se cuenta cada login dentro del presupuesto de operación.
