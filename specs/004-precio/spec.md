# Especificación 004 — Precio de dominio

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Referencia** — F3 y CA-2 de [001](../001-contratos-comunes/spec.md). [Consigna](../../TP_final_GraphQL.pdf)

## Objetivo, alcance y dependencias

Exponer el precio del producto en pesos enteros, calculado por `calcularPrecio()` con los datos del servidor. El campo se puede probar sobre un esquema de test de 002 antes de que 003 integre las lecturas públicas. El precio unitario persistido y el subtotal histórico quedan en el dominio de pedidos.

## Escenarios y criterios de aceptación

### US1 — Consultar un precio calculado en el servidor (P1)

- **CA-1**. **Dado** el expreso mediano de Colombia del catálogo y una pieza de pastelería sin gramos, **cuando** una lectura GraphQL selecciona `Producto.precio`, **entonces** el expreso devuelve `7360` y la pieza devuelve su precio base. Ambos se exponen como enteros.
- **CA-2**. **Dada** una fila con importes `NUMERIC` que `pg` entrega como cadenas, o un producto con importes numéricos, **cuando** se proyecta su precio, **entonces** se usa el mismo cálculo de dominio y se aceptan los valores representables de `0` a `2147483647`, incluidos ambos extremos.
- **CA-3**. **Dado** un dato persistido inválido o un precio calculado negativo, fraccionario, no finito o fuera del rango de `Int`, **cuando** se solicita `precio`, **entonces** se devuelve `INTERNAL_SERVER_ERROR` con mensaje público genérico. En el detalle la nulabilidad se propaga a `data.producto: null`. El resultado conserva el código de error y evita redondeo o truncamiento.
- **CA-4**. **Dado** el mismo producto activo en una lista y un detalle del esquema de test, **cuando** ambos seleccionan `precio`, **entonces** ambas proyecciones coinciden con el valor calculado en el servicio. 003 reutiliza esa proyección en sus lecturas y la misma magnitud en `precioMax`.

## Requisitos y contratos

El requisito de cálculo se consulta seleccionando el campo del SDL acordado.

```graphql
type Producto {
  id: ID!
  tipo: TipoProducto!
  nombre: String!
  tamanio: String
  gramosCafe: Int
  variedad: Variedad
  precio: Int!
  descripcion: String
}
```

El fragmento reúne la forma pública de 001 con la extensión de descripción de 003. Las operaciones de consulta son `productos` y `producto`; sus argumentos de búsqueda pertenecen a 003. El cliente recibe el precio y lo presenta. Los componentes `gramos`, `precio_base` y `precio_por_gramo` provienen del catálogo persistido.

Validar que el precio calculado sea un entero finito, no negativo y representable en `Int`. Admitir gramos enteros no negativos o nulos para pastelería. Los componentes monetarios admiten los números finitos no negativos y cadenas decimales válidas de PostgreSQL. Un dato persistido defectuoso es una falla interna. La validación de argumentos del cliente como el ID y `precioMax` devuelve `BAD_USER_INPUT` según 003.

## Casos límite e integración

- La columna `NUMERIC` admite decimales. Antes de migrar datos históricos, inventariar valores incompatibles con la política P-05 y revisar cada caso sin conversión exacta.
- Al pedir un producto inexistente con ID válido, 003 devuelve `null` sin error. Cuando falla el precio de un producto existente, el sobre contiene `errors` y la nulabilidad propaga el fallo a `producto` en el detalle o hasta la raíz en el listado no nullable.
- Los consumidores de `ProductoConPrecio` comparten el cálculo. `ItemPedido.subtotal` se calcula desde el precio unitario guardado al comprar, incluso si cambia el catálogo.

La prueba con fixture de 002 acredita el campo antes de sumar 003. La verificación del catálogo con sus dos consultas se repite al integrar. [Contrato de dinero](../001-contratos-comunes/spec.md#reglas-del-dominio) · [Catálogo 003](../003-catalogo/spec.md)
