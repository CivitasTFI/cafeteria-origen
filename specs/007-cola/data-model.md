# Modelo de datos 007 — Cola de la barra

Este diseño reutiliza las entidades de pedidos de 001/005. No propone tablas, columnas ni cambios de migración.

## Pedido

| Campo | Fuente y significado | Regla |
|---|---|---|
| `id` | Identificador persistido; se publica como `ID`. | Debe ser válido para resolver o cambiar estado. ID mal formado: `BAD_USER_INPUT`; válido inexistente al mutar: `NOT_FOUND`. |
| `estado` | Estado persistido traducido al enum GraphQL `EstadoPedido`. | Orden de dominio: `PENDIENTE → EN_PREPARACION → LISTO → ENTREGADO`; `PENDIENTE → CANCELADO`. |
| `creado_en` / `creadoEn` | Fecha de creación del pedido. | Se publica en ISO 8601 UTC según 001. |
| `mesa_id` / `mesa` | Relación opcional con `Mesa`. | `null` representa retiro. |
| `items` | Relación con los ítems históricos. | Cargar en lote, conservar su orden y cantidad/subtotal persistidos. |
| `cliente` | Dato privado opcional ya definido en 001. | No se selecciona para cola; `ADMIN` sólo puede leerlo mediante su resolver protegido. |

## Ítem de pedido

| Campo | Regla |
|---|---|
| `producto` | Producto histórico; puede permanecer disponible aunque ya no se ofrezca para nuevas ventas. |
| `cantidad` | Cantidad guardada al crear el pedido; sólo lectura para 007. |
| `subtotal` | Importe histórico expuesto por el SDL. La cola no lo recalcula. |

## Mesa

`Mesa.numero` identifica el destino de atención. `Mesa.pedidos(estado, limit, offset)` devuelve pedidos que comparten mesa y cumplen el estado solicitado. La relación requiere su propia guardia y su lectura debe agrupar mesas, estados y páginas compatibles sin N+1.

## Usuario y permisos

El contexto de cada petición contiene el usuario de sesión o `null`. El rol se verifica en cada raíz o relación protegida:

- Anónimo: no accede a las colas ni a cambios de estado.
- `CLIENTE`: no accede a las colas ni cambia estados.
- `BARISTA`: accede a las colas y puede avanzar pedidos hasta `LISTO`.
- `MOZO`: accede a las colas, pero no cambia estados.
- `ADMIN`: accede a las colas, puede ejecutar todas las transiciones válidas y cancelar sólo desde `PENDIENTE`.

La lectura de `Pedido.cliente` conserva su autorización independiente: sólo `ADMIN`.

## Reglas y transiciones

| Estado actual | Siguiente estado | Roles permitidos |
|---|---|---|
| `PENDIENTE` | `EN_PREPARACION` | `BARISTA`, `ADMIN` |
| `EN_PREPARACION` | `LISTO` | `BARISTA`, `ADMIN` |
| `LISTO` | `ENTREGADO` | `ADMIN` |
| `PENDIENTE` | `CANCELADO` | `ADMIN` |
| Cualquier otro par | — | Rechazado |

La comprobación del estado anterior y la escritura deben ser atómicas. Una transición inválida devuelve `BAD_USER_INPUT`; un rol autenticado no autorizado recibe `FORBIDDEN`; el rechazo no modifica el estado. Un pedido válido inexistente devuelve `NOT_FOUND`.

## Validación de consulta

- `estado`: enum `EstadoPedido`; la barra usa sólo `PENDIENTE` y `EN_PREPARACION`, el panel consulta `LISTO`.
- `mesaId`: entero válido de acuerdo con el contrato común de mesas.
- `limit`: entero de 1–50, por defecto 20.
- `offset`: entero no negativo, por defecto 0.
- Filtros antes de paginar; pedidos recientes primero con desempate estable por ID.

Entradas inválidas devuelven `BAD_USER_INPUT`. Los datos de relación se cargan mediante DataLoaders de petición, no con caché global.
