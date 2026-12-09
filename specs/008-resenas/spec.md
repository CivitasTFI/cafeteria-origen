# Especificación 008 — Reseñas

**Feature Branch**: `feat/008-resenas`

**Creada**: 2026-12-09

**Estado** — BORRADOR — NO APROBADO.

**Referencia** — F7 en el [Inventario del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones), los contratos de [001 — Contratos comunes](../001-contratos-comunes/spec.md), el transporte de [002 — Endpoint](../002-endpoint/spec.md) y la identidad de [009 — Sesión](../009-sesion/spec.md) para publicar con sesión.

## Alcance y dependencias

Esta funcionalidad expone en GraphQL la lectura pública de reseñas y la publicación autenticada con texto validado y puntaje en rango. El autor de una reseña nueva proviene de la sesión del servidor, no del cliente. El texto se persiste tal cual lo envió el usuario (hasta los límites de la consigna) y la interfaz lo muestra como texto plano, sin interpretar HTML o script.

Se reutiliza [`src/services/comentarios.service.ts`](../../src/services/comentarios.service.ts) con validación alineada a la consigna (1–500 caracteres, puntaje 1–5). Las rutas REST del TP4 se mantienen; el servicio compartido debe rechazar entradas que hoy el REST acepta indebidamente (por ejemplo texto de miles de caracteres). La baja o eliminación de reseñas queda fuera del contrato GraphQL, según 001.

La migración del sitio público cubre únicamente la sección Reseñas en [`index.html`](../../src/public/index.html) y [`app.js`](../../src/public/js/app.js). La extracción del cliente GraphQL común para todo el sitio, el panel y la cola corresponde a [001 T025](../001-contratos-comunes/tasks.md); esta spec no lo duplica. El login, logout y `yo` en GraphQL son responsabilidad de 009; 008 documenta la integración del formulario de publicación cuando hay sesión y un mensaje claro cuando no la hay.

Esta spec no modifica el SDL compartido por su cuenta: reproduce el fragmento acordado en 001 para revisión. Cualquier cambio de firma requiere acuerdo en 001 antes de implementar.

## Escenarios y criterios de aceptación

### US1 — Consultar reseñas públicamente (P1)

Como visitante, quiero ver las reseñas de otros clientes sin iniciar sesión.

**Prioridad**: Lectura pública prevista en F7 y en CA-5 de 001.

**Prueba independiente**: Con fixtures aisladas en la tabla `comentarios`, ejecutar `Query.resenas` sin sesión y comprobar campos, orden y paginación; probar argumentos inválidos sin efectos en datos.

- **CA-1**. **Dado** un visitante sin sesión, **cuando** consulta `resenas` con argumentos de paginación válidos u omitidos, **entonces** recibe una lista de reseñas donde cada elemento expone `id`, `autor`, `texto`, `puntaje` y `creadaEn` en ISO 8601 UTC, sin exigir autenticación.
- **CA-2**. **Dadas** varias reseñas con fechas de creación distintas, **cuando** se consulta `resenas`, **entonces** el orden es el más reciente primero, con desempate estable por `id` descendente.
- **CA-3**. **Dada** una petición con `limit` y `offset` válidos, **cuando** se consulta `resenas`, **entonces** se aplica paginación con `limit` predeterminado 20, rango 1–50 y `offset` no negativo predeterminado 0. Un `limit` o `offset` inválido devuelve `BAD_USER_INPUT` antes de ejecutar la consulta de datos.

### US2 — Publicar una reseña autenticada (P1)

Como usuario con sesión iniciada, quiero publicar una reseña con puntaje y comentario para que quede registrada con mi nombre visible.

**Prioridad**: Núcleo de F7 y CA-7 de 001 (autor de sesión, texto 1–500, puntaje 1–5).

**Prueba independiente**: Con sesión y CSRF válidos en el harness de pruebas, ejecutar `crearResena` y comprobar persistencia y respuesta; repetir sin sesión, sin CSRF y con entradas inválidas sin filas nuevas.

- **CA-4**. **Dado** un usuario con sesión válida, origen permitido y token CSRF válido, **cuando** ejecuta `crearResena` con texto de entre 1 y 500 caracteres (tras recortar extremos) y `puntaje` entero entre 1 y 5, **entonces** la mutación persiste la reseña y devuelve `id`, `autor` derivado de la sesión (nombre visible si existe, si no el nombre de usuario), `texto` almacenado, `puntaje` y `creadaEn`. La mutación no acepta `autor` en sus argumentos.
- **CA-5**. **Dada** una petición a `crearResena` sin sesión válida, **cuando** se procesa, **entonces** devuelve `UNAUTHENTICATED` y no persiste ninguna reseña. **Dada** una petición sin origen permitido o sin token CSRF aceptable, **cuando** se procesa, **entonces** devuelve `FORBIDDEN` según 002 CA-4 y no persiste ninguna reseña.
- **CA-6**. **Dado** un texto vacío o solo espacios después de recortar, más de 500 caracteres, presencia de `\0`, o un `puntaje` no entero o fuera de 1–5, **cuando** se intenta `crearResena`, **entonces** la operación devuelve `BAD_USER_INPUT` y no persiste ninguna reseña.
- **CA-7**. **Dado** un texto que contiene marcado o script (por ejemplo `<img onerror=…>`), **cuando** se crea la reseña con sesión válida, **entonces** el valor persistido y el campo `texto` de la respuesta GraphQL coinciden con el texto enviado de forma literal, sin normalización que elimine el payload.

### US3 — Mostrar reseñas sin ejecutar contenido malicioso (P1)

Como visitante, quiero leer reseñas sin que un texto almacenado ejecute código en mi navegador.

**Prioridad**: F7 exige guardar el texto original y escaparlo al mostrarlo; complementa CA-7 con la capa de presentación.

**Prueba independiente**: Tras crear o sembrar una reseña con payload reconocible, cargar la lista en el sitio (o en la prueba que simula el render) y comprobar que no hay nodos script ni asignación `innerHTML` sobre autor o texto.

- **CA-8**. **Dada** una reseña almacenada con contenido que sería ejecutable si se insertara como HTML, **cuando** el sitio pinta la lista de reseñas, **entonces** autor y texto se muestran como texto plano (por ejemplo mediante `textContent`) y no se crean elementos `<script>` ni equivalentes a partir de esos campos.

### US4 — Paridad de la sección Reseñas del sitio (P2)

Como visitante del sitio, quiero que la sección Reseñas use la API GraphQL acordada y se comporte de forma predecible ante errores o falta de sesión.

**Prioridad**: Coordinación con CA-11 de 001 para este flujo; no sustituye el cliente común global de 001 T025.

**Prueba independiente**: Verificar que las funciones de reseñas del sitio dejan de usar `GET`/`POST` REST de comentarios para listar y publicar; comprobar mensajes ante error GraphQL y ausencia de sesión.

- **CA-9**. **Dado** el sitio público cargado, **cuando** se listan o publican reseñas desde la sección correspondiente, **entonces** la lista usa una operación nombrada hacia `resenas` y la publicación usa `crearResena` con token CSRF cuando hay sesión. Si GraphQL responde con `errors`, el mensaje visible es texto legible y el formulario conserva el texto y puntaje ingresados ante un rechazo de validación.
- **CA-10**. **Dado** un visitante sin sesión en el sitio, **cuando** intenta usar el formulario de reseña, **entonces** la interfaz informa que debe iniciar sesión y no envía `crearResena`. La habilitación del login en la página principal queda coordinada con 009; mientras no exista, basta el mensaje y la ausencia de la mutación.

## Requisitos y contratos

### Requisitos funcionales

- **RF-001**: `Query.resenas` es pública, admite `limit` y `offset` opcionales según P-06 de 001 y devuelve `Resena` con los campos del SDL.
- **RF-002**: `Mutation.crearResena` exige sesión válida, origen permitido y token CSRF; recibe solo `texto` y `puntaje`.
- **RF-003**: El autor persistido se deriva de la sesión al crear: nombre visible (`nombre` si está definido, si no `usuario`), recortado a un máximo de 40 caracteres coherente con la columna histórica `autor`, sin aceptar un autor enviado por el cliente en GraphQL.
- **RF-004**: El texto se valida tras recortar extremos: longitud entre 1 y 500 caracteres, sin `\0`. El puntaje es un entero entre 1 y 5 inclusive.
- **RF-005**: Las consultas parametrizadas en el servicio conservan el texto original aprobado en la validación. No se aplica sanitización HTML en el servidor que altere el significado del texto almacenado.
- **RF-006**: Los errores previstos usan `extensions.code` de 001 y mensajes en castellano. Las fallas inesperadas se enmascaran con `INTERNAL_SERVER_ERROR` sin detalles internos.
- **RF-007**: El formulario público elimina el campo libre de autor; el límite de caracteres del textarea refleja 500. La lista y el envío dejan de depender de `/api/comentarios` para el flujo GraphQL.

### SDL

Esta funcionalidad **reutiliza el SDL de 001**, incluyendo la paginación propuesta para `resenas` en P-06. Fragmento relevante para revisión (equivalente al bloque monolítico de 001 si el equipo integra sin `extend`):

```graphql
type Resena {
  id: ID!
  autor: String!
  texto: String!
  puntaje: Int!
  creadaEn: String!
}

extend type Query {
  resenas(limit: Int = 20, offset: Int = 0): [Resena!]!
}

extend type Mutation {
  crearResena(texto: String!, puntaje: Int!): Resena!
}
```

No se agregan mutaciones de baja ni campos adicionales en `Resena` para esta funcionalidad.

### Errores públicos

| Situación | `extensions.code` | Resultado esperado |
|---|---|---|
| `limit` fuera de 1–50, `offset` negativo o no entero | `BAD_USER_INPUT` | No se ejecuta la consulta de listado. |
| Texto o puntaje inválidos en `crearResena` | `BAD_USER_INPUT` | No se persiste ninguna reseña. |
| Sin sesión en `crearResena` | `UNAUTHENTICATED` | No se persiste ninguna reseña. |
| Origen no permitido o CSRF ausente/inválido en la mutación | `FORBIDDEN` | No se persiste ninguna reseña. |
| Excepción inesperada en resolver o servicio | `INTERNAL_SERVER_ERROR` | Mensaje genérico en castellano; sin trazas ni detalles de persistencia. |

La lectura `resenas` no exige sesión: la ausencia de cookie no genera `UNAUTHENTICATED`. Los rechazos de transporte anteriores a resolvers (tamaño de body, batching, etc.) siguen 002.

### Entidades y permisos

- **Reseña (`comentarios`)**: fila con `autor`, `texto`, `calificacion` en base y proyección GraphQL `puntaje` / `creadaEn`.
- **Sesión**: obligatoria solo para `crearResena`; provee la identidad mostrada como `autor` al crear.

| Operación | Acceso |
|---|---|
| `Query.resenas` | Público |
| `Mutation.crearResena` | Sesión válida + CSRF según 002 |

### Riesgos de seguridad

- **XSS almacenado**: mitigado en presentación con texto plano (CA-8); el almacenamiento conserva el original (CA-7) con SQL parametrizado.
- **Spoofing de autor**: la mutación GraphQL no acepta autor del cliente; el REST heredado puede seguir recibiendo `autor` en body por compatibilidad TP4, pero la validación de longitud y puntaje del servicio aplica a ambos caminos.
- **Fuerza bruta / spam**: fuera del alcance de 008; límites de alias y costo siguen V26–V28.

## Casos límite

- Lista vacía: `resenas` devuelve `[]` sin error.
- Texto con exactamente 1 y 500 caracteres válidos tras recortar: se acepta.
- Puntajes 1 y 5: se aceptan; 0 y 6 se rechazan.
- `offset` mayor o igual al total de filas: lista vacía sin error.
- `limit` omitido: se usan 20 resultados como máximo por página.
- Reseñas con `autor` histórico nulo o legado en base: la proyección pública define cadena vacía o valor conservado según implementación del mapper, sin romper la consulta.

## Resultados medibles y decisiones

### Resultados verificables

- El 100 % de las lecturas públicas válidas devuelve reseñas con los campos contratados y orden estable definido en CA-2.
- El 100 % de las creaciones válidas con sesión y CSRF persiste una fila coherente con la respuesta GraphQL.
- El 100 % de los rechazos enumerados en CA-3, CA-5 y CA-6 no inserta filas nuevas.
- El caso de longitud excesiva en `npm run test:seguridad` deja de persistir reseñas inválidas una vez alineado el servicio con RF-004.
- CA-8 verificable en prueba automatizada del render o en revisión manual documentada en la PR de implementación.

### Decisiones y supuestos para revisión

- **Límite de texto**: se adopta **500** caracteres (consigna y CA-7 de 001), sustituyendo el máximo actual de **280** en el servicio y en el markup del sitio.
- **Autor**: en GraphQL solo desde sesión; se elimina el input `autor` del formulario público. REST POST mantiene firma TP4 pero comparte validación de texto y puntaje en el servicio.
- **Paginación**: se implementa desde el inicio con `limit`/`offset` de P-06 para no divergir de 001 ni de V28.
- **Cliente común**: 008 implementa operaciones nombradas locales en `app.js` hasta que 001 T025 centralice el helper; entonces un refactor opcional reutiliza el módulo sin cambiar comportamiento observable.
- **Login en la home**: CA-10 no exige implementar `login` en 008; 009 entrega el flujo completo. Las pruebas de API usan fixtures de sesión del harness TP4.
- **DELETE `/api/comentarios`**: correcciones de autorización REST no forman parte de F7 GraphQL; pueden tratarse en otra spec o hardening TP4 con justificación en PR.