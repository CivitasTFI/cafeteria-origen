# Contrato GraphQL y de interfaz 007

La funcionalidad reutiliza firmas de `specs/001-contratos-comunes/spec.md`. Las agrega a `src/graphql/schema.graphql` porque faltan de la fuente ejecutable. No se modifica la nulabilidad aprobada.

## SDL

```graphql
extend type Query {
  pedidos(mesaId: Int, estado: EstadoPedido, limit: Int = 20, offset: Int = 0): [Pedido!]!
}

extend type Mesa {
  pedidos(estado: EstadoPedido, limit: Int = 20, offset: Int = 0): [Pedido!]!
}

extend type Mutation {
  cambiarEstadoPedido(id: ID!, estado: EstadoPedido!): Pedido!
}
```

Los enums y tipos `EstadoPedido`, `Pedido`, `Mesa`, `ItemPedido` y `Producto` son los ya definidos por 001. `Pedido.mesa` y `Pedido.cliente` son nullable; las dos listas y `Mutation.cambiarEstadoPedido` son no-null.

## Operaciones de barra

```graphql
query ColaBarra($limit: Int!, $offset: Int!) {
  pendientes: pedidos(estado: PENDIENTE, limit: $limit, offset: $offset) {
    id estado creadoEn
    mesa { numero }
    items { cantidad subtotal producto { id nombre } }
  }
  enPreparacion: pedidos(estado: EN_PREPARACION, limit: $limit, offset: $offset) {
    id estado creadoEn
    mesa { numero }
    items { cantidad subtotal producto { id nombre } }
  }
}

mutation CambiarEstadoPedido($id: ID!, $estado: EstadoPedido!) {
  cambiarEstadoPedido(id: $id, estado: $estado) { id estado }
}
```

`barra.html` puede enviar `EN_PREPARACION` o `LISTO` en la mutación. No pide `Pedido.cliente`.

## Operaciones administrativas

- `PedidosListosParaEntrega`: consulta `pedidos(estado: LISTO, limit, offset)` con `id`, `estado`, `creadoEn`, `mesa { numero }` e `items { cantidad producto { nombre } }`.
- `EntregarPedido($id: ID!)`: ejecuta `cambiarEstadoPedido(id: $id, estado: ENTREGADO)` y pide `id estado`.
- No se incluye operación UI para cancelar. La cancelación administrativa sólo se usa si una operación autorizada solicita explícitamente `CANCELADO`.

## Matriz de autorización

| Campo/operación | Anónimo | `CLIENTE` | `BARISTA` | `MOZO` | `ADMIN` |
|---|---|---|---|---|---|
| `Query.pedidos` | `UNAUTHENTICATED` | `FORBIDDEN` | Sí | Sí | Sí |
| `Mesa.pedidos` | `UNAUTHENTICATED` | `FORBIDDEN` | Sí | Sí | Sí |
| Campos públicos de pedidos, ítems, producto y mesa | Públicos si se consultan desde una raíz permitida | Públicos si se consultan desde una raíz permitida | Permitidos | Permitidos | Permitidos |
| `Pedido.cliente` | `UNAUTHENTICATED` | `FORBIDDEN` | `FORBIDDEN` | `FORBIDDEN` | Sí |
| `Mutation.cambiarEstadoPedido` | `UNAUTHENTICATED` | `FORBIDDEN` | Preparar hasta `LISTO` | `FORBIDDEN` | Todas las transiciones válidas |

Una selección de `Mesa.pedidos` requiere su guardia aunque `Pedido.mesa` sea público. `Mesa.pedidos` produce errores que propagan hasta `Pedido.mesa`; una denegación de `Pedido.cliente` anula sólo ese campo. La denegación en raíces no-null puede propagar `data: null`.

## Errores

| Situación | Código |
|---|---|
| ID, estado, límite u offset inválido; transición inválida para el estado actual | `BAD_USER_INPUT` |
| ID válido de pedido inexistente al cambiar estado | `NOT_FOUND` |
| Sin sesión para raíz/mutación protegida o para `Pedido.cliente` | `UNAUTHENTICATED` |
| Rol autenticado sin permiso; incluye intento de `BARISTA` de entregar/cancelar y selección no administrativa de `Pedido.cliente` | `FORBIDDEN` |
| Presupuesto común de complejidad agotado | `TOO_MANY_REQUESTS` |
| Excepción inesperada | `INTERNAL_SERVER_ERROR`, mensaje genérico sin información interna |

Los errores de ejecución GraphQL pueden acompañar HTTP 200. Las operaciones de escritura conservan la protección de origen y CSRF compartida de 001/002.
