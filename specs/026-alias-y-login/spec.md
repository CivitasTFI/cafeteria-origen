# Especificación 026 — Presupuesto de alias y límite de intentos de login

**Estado** — APROBADA EN PR DOCUMENTAL; IMPLEMENTACIÓN EN CURSO;

**Referencia** — V26 en el [Inventario del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones).

**Responsable** — Nicolás.

**Dependencias** — [001 Contratos comunes](../001-contratos-comunes/spec.md), [002 Transporte GraphQL](../002-endpoint/spec.md) y [009 Sesión y autenticación](../009-sesion/spec.md).

# Objetivo y alcance

Aplicar dos controles independientes a las operaciones GraphQL:
1. Limitar a cinco alias por operación para reducir la amplificación de trabajo causada por repetir campos mediante alias.
2. Limitar los intentos fallidos de autenticación de login por IP, reutilizando la política heredada del TP4: ventana de 15 minutos, máximo de nueve intentos fallidos admitidos y bloqueo del siguiente intento fallido mientras siga vigente la ventana. Los logins exitosos no consumen el cupo.

El control de alias se ejecuta durante la validación del documento, antes de cualquier resolver.

El control de login se aplica a cada invocación admitida de login, antes de verificar credenciales. Ambos controles deben ejecutarse en el servidor; no dependen de validaciones del navegador.

Esta especificación no cambia las reglas de autenticación, la creación o duración de sesiones, la política CSRF/origen ni los permisos funcionales definidos en 001, 002 y 009. Tampoco agrega una operación de negocio.

## Escenarios y criterios de aceptación

### US1 — Limitar alias en operaciones GraphQL (P1)

Como responsable de la API, quiero limitar la cantidad de alias de cada documento para evitar que una única petición multiplique sin control la ejecución de campos.

-**CA-1**. **Dado** un documento GraphQL válido que contiene entre cero y cinco campos con alias, cuando se valida y ejecuta la operación, entonces el control de alias la admite y no altera el resultado ni los permisos que definen los resolvers.
- **CA-2**. **Dado** un documento GraphQL que contiene seis o más campos con alias, cuando llega al servidor, entonces se rechaza antes de ejecutar cualquier resolver y devuelve errors[].extensions.code=TOO_MANY_REQUESTS.
- **CA-3**. **Dado** un documento con alias en distintos niveles de selección, cuando se calcula el presupuesto, entonces se contabilizan todos los campos con alias del documento, incluidos los anidados y los que aparecen dentro de fragmentos efectivamente usados; una misma definición de fragmento no se cuenta varias veces por cada expansión de uso.
- **CA-4**. **Dada** una operación con más de cinco alias y también con errores de entrada o campos protegidos, cuando se procesa, entonces prevalece el rechazo del presupuesto antes de ejecutar resolvers, sin consultar servicios ni modificar datos.
- **CA-5**. **Dada** una operación legítima sin alias o dentro del máximo, cuando se ejecuta desde sitio, panel o barra, entonces sigue funcionando dentro de los demás límites de 002, 027, 028 y 029.

# US2 — Aplicar límite de intentos al login GraphQL (P1)

Como responsable de autenticación, quiero limitar los intentos fallidos de inicio de sesión para dificultar ataques de fuerza bruta sin bloquear innecesariamente los accesos correctos.

- **CA-6**. **Dada** una petición de login con origen admitido y una operación que contiene exclusivamente ese campo raíz, cuando se presenta una credencial incorrecta, entonces el intento se contabiliza una sola vez para la IP de origen dentro de la ventana de 15 minutos y devuelve UNAUTHENTICATED con el mensaje genérico definido en 009.
- **CA-7**. **Dada** una IP que todavía no agotó el cupo, cuando se realizan hasta nueve intentos fallidos dentro de una ventana de 15 minutos, entonces cada intento llega a la verificación de credenciales y recibe el resultado normal de autenticación, sin crear sesión si las credenciales son incorrectas.
- **CA-8**. **Dada** una IP que ya acumuló nueve intentos fallidos dentro de la ventana vigente, cuando intenta un nuevo login, entonces el servidor lo rechaza antes de verificar credenciales con TOO_MANY_REQUESTS, sin crear ni modificar una sesión.
- **CA-9**. **Dado** un login exitoso desde una IP con intentos fallidos previos, cuando se autentica correctamente, entonces ese intento exitoso no consume el cupo de intentos fallidos, se establece la sesión conforme a 009 y se conserva la política de conteo de fallos.
- **CA-10**. **Dada** una IP cuyo período de 15 minutos ya venció, cuando vuelve a intentar iniciar sesión, entonces dispone de un cupo nuevo según la misma política.
- **CA-11**. **Dada** una operación GraphQL con varios campos raíz que incluye login, o con más de una invocación raíz de login mediante alias, cuando se envía, entonces se rechaza antes de ejecutar resolvers; no permite multiplicar verificaciones de credenciales en una sola petición. El login válido sigue siendo una operación aislada, conforme a 009.
- **CA-12**. **Dada** una petición rechazada por origen, formato, validación GraphQL o presupuesto de alias, cuando no llega a invocar el resolver de login, entonces no consume un intento de autenticación.
- **CA-13**. **Dado** un login admitido con credenciales mal formadas según 009, cuando se valida la entrada, entonces devuelve BAD_USER_INPUT, no crea sesión y no expone la entrada; el intento que alcanzó la etapa de login se contabiliza de forma consistente con el límite de autenticación.
- **CA-14**. **Dada** una excepción inesperada en el control de alias, el limitador o la autenticación, cuando el servidor construye la respuesta, entonces devuelve INTERNAL_SERVER_ERROR con mensaje genérico en castellano, sin trazas, credenciales, IP ni detalles internos.
## Requisitos y contratos

### SDL
No se agrega ni modifica SDL. Se reutilizan las firmas aprobadas en 001 y desarrolladas en 009:
type Mutation {
  login(usuario: String!, contrasena: String!): Usuario!
}

El tipo Usuario conserva los campos de identidad de 001: id: ID!, usuario: String!, rol: Rol! y la extensión nombre: String. No se agregan campos, argumentos, tipos, enums ni directivas para representar los límites. Son controles transversales del documento y del transporte/autenticación, no capacidades de dominio.

### Reglas de conteo y aplicación

Presupuesto de alias
- El máximo es cinco alias por operación GraphQL. Se cuenta cada campo del documento que declara un alias explícito (alias: campo), en cualquier nivel de selección.
- El análisis contempla operaciones nombradas o anónimas, campos raíz y anidados, fragmentos nombrados y fragmentos inline. Sólo se consideran fragmentos alcanzables desde la operación seleccionada.
- El límite se evalúa sobre el documento recibido antes de ejecutar resolvers. Una operación por encima del máximo falla completa: no se ejecuta parcialmente ningún campo.
- Un campo repetido sin alias no incrementa este presupuesto; sigue sujeto a las reglas de validación GraphQL, profundidad, costo y batching.
- En una petición con varias operaciones definidas, se aplica el presupuesto a la operación seleccionada para ejecución. Si la petición no identifica una operación cuando hay más de una, se conserva el error de validación GraphQL y no se ejecutan resolvers.
- El rechazo usa TOO_MANY_REQUESTS. El máximo de alias no sustituye el límite de profundidad 027, costo 028, batching 029 ni tamaño de body 032.

Límite de intentos de login
- La clave de limitación es la IP de origen que Express determina para la petición, según la configuración de proxy confiable del despliegue. No se usa el nombre de usuario como clave, para no permitir que un atacante bloquee una cuenta ajena.
- La ventana es de 15 minutos y admite hasta nueve intentos fallidos por IP. El intento fallido siguiente se rechaza con TOO_MANY_REQUESTS antes de verificar credenciales. Al vencer la ventana se renueva el cupo.
- Los accesos exitosos no consumen el presupuesto de fallos, de acuerdo con skipSuccessfulRequests de la protección heredada del TP4. La implementación GraphQL debe definir el resultado de autenticación —y no el HTTP 200 habitual de errores GraphQL— como éxito o fallo del contador; no debe descontar del cupo un login fallido sólo porque GraphQL transportó el error con HTTP 200.
- Cada invocación admitida del resolver de login se cuenta una sola vez, tanto si el usuario no existe, la contraseña es incorrecta o la entrada falla la validación propia del login. No se cuenta una petición que se rechaza antes de llegar a la etapa de autenticación (origen, parseo/validación GraphQL, batching o alias excedido).
- La operación que contiene login debe ejecutar exclusivamente un único campo raíz login, como establece 009. No se admite combinarlo con otros campos raíz ni repetirlo mediante alias. El campo raíz login no puede utilizarse para eludir el presupuesto de alias.
- El limitador responde con TOO_MANY_REQUESTS y un mensaje público en castellano. No revela el contador, el estado de otras IP ni datos de la cuenta.
- El control se aplica por igual a todos los roles; el login es público y no presupone sesión previa.

Permisos por rol
Esta funcionalidad no agrega permisos ni campos sensibles. La siguiente matriz explicita el acceso relevante y confirma que el control de alias se aplica antes de la autorización de cada campo:

Elemento raíz o campo	|   anónimo	|   CLIENTE	 |   BARISTA	|   MOZO    |   ADMIN
Mutation.login(usuario, contrasena)	| Permitido | Permitido	| Permitido	| Permitido | Permitido
Usuario.id en el resultado de login	| Permitido como parte de la identidad autenticada	| Igual	| Igual	| Igual	| Igual
Usuario.usuario en el resultado de login | Permitido como parte de la identidad autenticada | Igual	| Igual	| Igual	| Igual
Usuario.nombre en el resultado de login	| Permitido como parte de la identidad autenticada; puede ser null | Igual	| Igual	| Igual	| Igual
Usuario.rol en el resultado de login | Permitido como parte de la identidad autenticada	| Igual	| Igual	| Igual	| Igual
Cualquier otra raíz o relación anidada incluida junto con login	| No aplica: la operación combinada se rechaza	| Igual	| Igual	| Igual	| Igual

El acceso anónimo a login significa que no se exige una sesión previa; no permite consultar identidades arbitrarias. login sólo devuelve la identidad autenticada por las credenciales presentadas. Los campos de Usuario indicados no tienen guardias adicionales en esta proyección. Si en el futuro se incorporan relaciones a Usuario, sus permisos deberán definirse en la spec propietaria y no se heredan automáticamente de esta tabla.

Para las demás raíces y relaciones del SDL, la matriz de 001 permanece vigente sin cambios: catálogo, seguimiento público y reseñas públicas conservan su acceso; Mesa.pedidos requiere BARISTA, MOZO o ADMIN; Pedido.cliente y las funciones de administración requieren ADMIN; las mutaciones de negocio conservan sus guardias por rol. El control de alias no concede ni amplía ningún permiso. La falta de sesión en un campo protegido devuelve UNAUTHENTICATED; un rol insuficiente devuelve FORBIDDEN.

## Casos de error y extensions.code

Situación	|   extensions.code	|   Comportamiento
Más de cinco alias en la operación seleccionada	| TOO_MANY_REQUESTS	| Rechazo antes de ejecutar resolvers.
Se agotaron los nueve intentos fallidos por IP dentro de 15 minutos	| TOO_MANY_REQUESTS	| Rechazo de login antes de verificar credenciales.
Credenciales incorrectas o usuario inexistente	| UNAUTHENTICATED	|  Mensaje idéntico y genérico, según 009; no crea sesión.
Argumentos de login mal formados | BAD_USER_INPUT | No crea sesión ni refleja credenciales en el mensaje.
Operación que combina login con otros campos raíz o repite login con alias | BAD_USER_INPUT	| Rechazo de validación/forma de operación antes de autenticación; no consume cupo.
Origen no permitido por 002	| FORBIDDEN	| Rechazo previo al resolver; no consume cupo.
Campo protegido solicitado sin sesión o con rol insuficiente en otras operaciones | UNAUTHENTICATED / FORBIDDEN	| Se conserva la matriz de 001; este feature no altera la autorización.
ID de entidad inexistente | NOT_FOUND | No aplica a esta funcionalidad: login no recibe IDs ni consulta una entidad por identificador. Los casos NOT_FOUND de otras operaciones conservan 001.
Excepción inesperada del control o del resolver	| INTERNAL_SERVER_ERROR	| Mensaje genérico en castellano, sin detalles internos.

Los errores de ejecución GraphQL conservan HTTP 200 cuando así lo establece 002; el cliente debe inspeccionar errors[].extensions.code, no depender exclusivamente del status HTTP. Los rechazos de transporte anteriores a Apollo conservan los códigos HTTP definidos en 002.

## Frontend

La funcionalidad impacta en los formularios de acceso de src/public/admin.html y src/public/barra.html, que utilizan el cliente común src/public/js/graphql.js. No requiere cambios de operación en src/public/index.html.

Se utiliza una única operación nombrada para iniciar sesión:

mutation IniciarSesion($usuario: String!, $contrasena: String!) {
  login(usuario: $usuario, contrasena: $contrasena) {
    id
    usuario
    nombre
    rol
  }
}
- Variables mínimas: usuario y contrasena, obtenidas de los campos existentes #login-usuario y #login-password.
- Campos mínimos de respuesta: id, usuario, nombre y rol. nombre puede ser null; la interfaz aplica el fallback de identidad definido en 001 (mostrar usuario cuando no haya nombre).
- El documento contiene un único campo raíz login, sin alias ni otras raíces. No se envían operaciones en batch.
- admin.html: ante éxito, oculta #vista-login, muestra el panel y el saludo/identidad correspondiente al rol devuelto. barra.html: ante éxito, oculta #vista-login, muestra la cola sólo si el rol permite acceder a ella (BARISTA, MOZO o ADMIN); un CLIENTE autenticado no obtiene acceso a la cola y recibe el comportamiento de autorización de 001.
- Ante UNAUTHENTICATED, ambos formularios muestran un mensaje genérico de credenciales incorrectas, sin indicar si el usuario existe. Se conserva el usuario ingresado, se limpia la contraseña y se mantiene visible el formulario.
- Ante TOO_MANY_REQUESTS, muestran un aviso de que se alcanzó el límite de intentos y que se debe esperar antes de volver a intentar. No muestran contadores ni datos de IP. Se conserva el usuario, se limpia la contraseña y se mantiene la pantalla de login.
- Ante BAD_USER_INPUT, muestran el mensaje de validación en el formulario sin reflejar la contraseña ni datos sensibles. Ante FORBIDDEN, informan que el origen/petición no está permitido sin sugerir mecanismos para omitir la protección.
- Ante INTERNAL_SERVER_ERROR o un error de red, muestran un mensaje genérico de indisponibilidad; no muestran trazas. El formulario permanece disponible y no cambia a la vista autenticada.
- En todos los errores, se conserva el resto del estado de la pantalla, no se crea una sesión visual optimista y se permite reintentar cuando el servidor lo admita. El botón de envío debe evitar envíos simultáneos desde la UI, sin considerarse esto un reemplazo del límite del servidor.

No se requiere que el frontend calcule el presupuesto de alias ni el límite de intentos: ambos son controles obligatorios del servidor. El cliente debe interpretar el sobre GraphQL y extensions.code conforme a 001.

## Seguridad y evidencia de verificación

La implementación deberá demostrar, con pruebas reproducibles y reloj/limitador controlados cuando corresponda:
- Alias: cero, uno, cinco y seis alias; alias anidados; fragmentos nombrados e inline; operación seleccionada entre varias; rechazo antes de cualquier llamada a resolver o servicio.
- Login: nueve fallos admitidos y el siguiente bloqueado; ventana vencida; login correcto no contabilizado como fallo; múltiples IP independientes; varias invocaciones de login en un documento rechazadas antes de autenticar; ausencia de sesión en todos los rechazos.
- Regresión: login correcto, credenciales incorrectas y usuario inexistente conservan el contrato de 009; permisos y campos anidados de 001 no cambian; las operaciones legítimas de sitio, panel y barra continúan dentro del presupuesto.
- Evidencia HTTP: verificar el código GraphQL extensions.code aunque el transporte responda HTTP 200. Comprobar también que un exceso de alias no produce escrituras ni consultas de autenticación.
Las pruebas de esta funcionalidad se incorporarán a npm test y npm run test:seguridad, sin reemplazar las verificaciones de 001, 002 ni 009. Cada CA tendrá al menos una prueba identificada antes de iniciar implementación, conforme a la constitución.

## Resultados medibles y decisiones para revisión

- El máximo de alias observable es cinco por operación; seis o más se rechazan antes de resolver.
- El límite de login observable es nueve fallos admitidos por IP en 15 minutos; el siguiente intento fallido se rechaza antes de verificar credenciales. Los éxitos no consumen el cupo.
- Ningún rechazo por alias ni por login crea o modifica una sesión.
- Los formularios de administración y barra presentan los errores por extensions.code sin filtrar existencia de usuarios ni información interna.
- Decisión propuesta a aprobar: confirmar que la política heredada de TP4 (15 minutos, nueve fallos por IP y éxitos excluidos) se conserva sin cambios al migrar el login a GraphQL, y que el presupuesto de cinco alias se cuenta globalmente en la operación, incluidos los campos anidados y fragmentos alcanzables.
