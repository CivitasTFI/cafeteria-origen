# Especificación 005 — Creación de pedidos

**Feature Branch**: `feat/005-crear-pedido`

**Creada**: 2026-12-05

**Estado** — APROBADO en la PR #16; aclaraciones de CA-3 y errores GraphQL aprobadas por el responsable el 2026-12-10.

**Entrada** — F4 del [Plan del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones), los contratos de [001 — Contratos comunes](../001-contratos-comunes/spec.md) y la dependencia del cálculo de precios de 004.

## Alcance y dependencias

Esta funcionalidad permite que un visitante confirme un pedido para una mesa o para retirar. Valida los datos y las entidades referenciadas, calcula los importes en el servidor y guarda el pedido completo con sus ítems. Se apoya en el contrato de precio de 004 y en las reglas comunes de entradas, errores, sesión, protección CSRF y persistencia de 001.

El seguimiento de pedidos, la consulta de colas y los cambios de estado pertenecen a 006 y 007. Esta spec aplica los contratos compartidos aprobados de 001; cualquier cambio futuro a esos contratos queda fuera de este alcance.

## Clarifications

### Session 2026-12-10

- Q: ¿Qué código público debe especificar la spec para campos de importe no admitidos cuando llegan dentro de variables GraphQL? → A: `BAD_USER_INPUT`, de acuerdo con la coerción de variables observada; el resolver no se ejecuta y no hay escrituras.

## Escenarios y criterios de aceptación

### US1 — Confirmar un pedido para mesa o retiro (P1)

Como visitante, quiero confirmar los productos de mi carrito para una mesa o para retirar, y recibir la confirmación con el total calculado por el sistema.

**Prioridad**: Es el recorrido de compra principal de F4 y habilita después el seguimiento y la preparación del pedido.

**Prueba independiente**: Con datos aislados de productos y mesas, enviar la mutación de creación y comprobar el pedido confirmado y los datos persistidos; repetir con entradas inválidas para comprobar que no queden escrituras parciales.

- **CA-1**. **Dado** un carrito con entre 1 y 20 ítems, cada uno con un producto válido y una cantidad entera entre 1 y 20, **cuando** el visitante confirma el pedido con una mesa existente, **entonces** recibe un pedido en estado `PENDIENTE`, asociado a esa mesa y con identificador, fecha, ítems y total calculados por el servidor.
- **CA-2**. **Dado** un carrito válido y una confirmación sin `mesaId`, **cuando** se crea el pedido, **entonces** se confirma como pedido para retiro, con `mesa: null`, sin exigir sesión de usuario.
- **CA-3**. **Dado** un producto cuyo precio vigente se obtiene mediante la regla de precios de 004, **cuando** se confirma un pedido, **entonces** cada ítem conserva como precio histórico el precio unitario vigente al crear el pedido, su subtotal corresponde a ese precio por la cantidad y el total es la suma de los subtotales; el cliente no puede establecer ni alterar esos importes. Si envía campos de importe no declarados dentro de variables GraphQL, la coerción los rechaza con `BAD_USER_INPUT` antes del resolver y no se persiste el pedido.
- **CA-4**. **Dado** un pedido que contiene varios ítems válidos, **cuando** se completa su creación, **entonces** se persisten el pedido y todos sus ítems como una sola unidad: si falla la persistencia de cualquier parte, no queda guardado ni el pedido ni una parte de sus ítems.

### US2 — Recibir un rechazo comprensible sin datos parciales (P1)

Como visitante, quiero saber cuándo los datos del pedido no se pueden aceptar y conservar la posibilidad de corregirlos sin que se registre una compra incompleta.

**Prioridad**: La validación evita pedidos inconsistentes y protege el historial de importes y estados.

**Prueba independiente**: Ejecutar cada entrada límite o referencia inválida contra datos de prueba y comprobar el código público y que el estado persistido no cambie.

- **CA-5**. **Dada** una entrada con cero ítems, más de 20 ítems, una cantidad no entera o una cantidad fuera del rango 1–20, **cuando** se intenta crear el pedido, **entonces** la operación se rechaza con `errors[].extensions.code=BAD_USER_INPUT` y no persiste ningún dato del pedido.
- **CA-6**. **Dado** un `mesaId` que no corresponde a una mesa existente o un ítem que referencia un producto inexistente o no disponible para nuevas ventas, **cuando** se intenta crear el pedido, **entonces** la operación se rechaza con `BAD_USER_INPUT` y no persiste ningún dato del pedido.
- **CA-7**. **Dado** un total que no puede representarse como un entero `Int` del contrato, **cuando** se intenta confirmar el pedido, **entonces** la operación se rechaza con `BAD_USER_INPUT` antes de guardar el pedido o sus ítems.
- **CA-8**. **Dada** una mutación de creación sin una protección de origen o token CSRF aceptable, **cuando** se procesa la petición, **entonces** se rechaza con `errors[].extensions.code=FORBIDDEN` y no se persiste el pedido. Una petición válida con token puede crear un pedido aunque no haya sesión de usuario.

## Requisitos y contratos

### Requisitos funcionales

- **RF-001**: La creación admite entre 1 y 20 ítems; cada ítem referencia un producto y lleva una cantidad entera entre 1 y 20.
- **RF-002**: `mesaId` es opcional. Si está presente debe identificar una mesa existente y válida; si se omite, el pedido representa retiro y la relación con mesa es nula.
- **RF-003**: La operación es pública y no requiere una sesión iniciada. Como escritura, sí requiere el origen y el token CSRF según el contrato de 001.
- **RF-004**: El servidor obtiene el precio vigente mediante la regla compartida con 004, calcula subtotales y total, y persiste el precio unitario histórico de cada ítem. No acepta precios, subtotales ni total provistos por el cliente.
- **RF-005**: Un pedido creado inicia en `PENDIENTE`. El pedido y todos sus ítems se guardan atómicamente; un error de validación o persistencia no deja escrituras parciales.
- **RF-006**: Los errores previstos se devuelven en castellano con el `extensions.code` definido por 001. Las excepciones internas usan `INTERNAL_SERVER_ERROR` y un mensaje genérico, sin detalles internos.

### SDL

Esta funcionalidad **reutiliza el SDL de 001**. No agrega ni modifica tipos, entradas u operaciones. El contrato relevante, reproducido para facilitar la revisión, es:

```graphql
type ItemPedido { producto: Producto!, cantidad: Int!, subtotal: Int! }
type Pedido {
  id: ID!
  mesa: Mesa
  estado: EstadoPedido!
  items: [ItemPedido!]!
  total: Int!
  creadoEn: String!
}
input ItemPedidoInput { productoId: ID!, cantidad: Int! }
input NuevoPedidoInput { mesaId: Int, items: [ItemPedidoInput!]! }
extend input NuevoPedidoInput { cliente: String }

type Mutation {
  crearPedido(input: NuevoPedidoInput!): Pedido!
}
```

`cliente` es la extensión opcional ya propuesta en 001 para conservar el nombre ingresado en el formulario y exponerlo sólo a `ADMIN`. Si se envía, se valida luego de recortar los extremos: debe tener entre 2 y 40 caracteres; una entrada inválida devuelve `BAD_USER_INPUT`. No es obligatorio para crear un pedido y no modifica su cálculo. Cualquier cambio futuro a este contrato requiere acordarse en la spec 001 y revisar las funcionalidades dependientes.

### Errores públicos

| Situación | `extensions.code` | Resultado esperado |
|---|---|---|
| Lista vacía, más de 20 ítems, cantidad inválida, `mesaId` inválido, producto inexistente/no disponible, nombre de cliente inválido o total fuera del rango `Int` | `BAD_USER_INPUT` | Se rechaza la creación completa, sin escrituras parciales. |
| Campos de importe no declarados dentro de variables GraphQL | `BAD_USER_INPUT` | La coerción de variables rechaza la operación antes del resolver y no se persiste el pedido. |
| Origen no permitido o token CSRF ausente/inválido | `FORBIDDEN` | Se rechaza antes de crear el pedido. |
| Excepción inesperada durante la operación | `INTERNAL_SERVER_ERROR` | Mensaje genérico en castellano; la transacción no deja datos parciales. |

Como `Mutation.crearPedido` devuelve `Pedido!`, un error de ejecución en ese campo propaga el valor nulo hasta el resultado raíz: la respuesta incluye `errors` y `data: null`, no `data.crearPedido: null`. El código público del error se conserva en `errors[].extensions.code`.

La creación no exige autenticación: la ausencia de sesión por sí sola no genera `UNAUTHENTICATED`. Los rechazos de transporte previos a la ejecución, como un body demasiado grande, se rigen por 002 y no agregan errores propios a esta funcionalidad.

### Entidades y permisos

- **Pedido**: confirmación con estado inicial, fecha, total y relación opcional con una mesa.
- **Ítem de pedido**: producto comprado, cantidad, precio unitario histórico y subtotal.
- **Mesa**: destino opcional identificado por su número entero positivo; la ausencia de mesa representa retiro.
- **Producto**: origen del precio vigente usado al confirmar. Un producto no disponible para nuevas ventas no se acepta en una nueva orden, aunque se conserve la lectura de pedidos históricos según 001.

La operación está disponible a visitantes con la protección CSRF válida. El nombre opcional del cliente se conserva para la proyección administrativa definida en 001; no debe hacerse público por este flujo.

## Casos límite

- Se rechazan listas vacías y listas con más de 20 entradas.
- Se rechazan cantidades cero, negativas, fraccionarias o mayores que 20.
- Se rechazan referencias de mesa o producto no válidas antes de guardar.
- Se verifica que un fallo al guardar cualquiera de los ítems revierta el pedido completo.
- Se verifica que el total acumulado que exceda el rango `Int` se rechace antes de persistir.
- Si cambia el precio del producto después de la compra, el pedido histórico conserva el precio unitario con el que se creó.
- Para retiro, la ausencia de `mesaId` se representa con `mesa: null`; no se trata como un error.

## Resultados medibles y decisiones

### Resultados verificables

- El 100 % de las creaciones válidas dentro de los límites confirmados devuelve un pedido `PENDIENTE` con mesa o retiro, ítems y montos coherentes con los precios vigentes al momento de la operación.
- El 100 % de las entradas inválidas enumeradas en esta spec devuelve su código público correspondiente y deja cero registros nuevos del pedido y sus ítems.
- Cada pedido confirmado conserva sus precios históricos aunque los precios vigentes del catálogo cambien posteriormente.

### Decisiones y supuestos para revisión

- Se toma como regla de disponibilidad que sólo se pueden comprar productos existentes y activos; los pedidos históricos mantienen su relación con productos dados de baja según 001.
- Se aplica el límite 1–20 tanto al número de ítems como a la cantidad de cada ítem, tal como fija CA-3 de 001.
- Los campos de precio no forman parte de `NuevoPedidoInput`; el cliente sólo envía identificadores, cantidades, mesa opcional y, si se conserva el dato del formulario, el nombre opcional del cliente.
- El estado se almacena con el valor heredado `abierto` en PostgreSQL y se proyecta como `PENDIENTE` en GraphQL, según P-03 aprobado en 001. La spec 005 fue aprobada en la PR #16; sus aclaraciones de contrato se aprobaron el 2026-12-10.
