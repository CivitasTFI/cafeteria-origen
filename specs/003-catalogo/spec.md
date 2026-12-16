# Especificación 003 — Catálogo y filtros

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Referencia** — F2, CA-5 y CA-13 de [001](../001-contratos-comunes/spec.md). [Consigna](../../TP_final_GraphQL.pdf)

## Objetivo, alcance y dependencias

Ofrecer la carta pública y el detalle del catálogo con el mismo precio de dominio, filtros combinables y paginación estable. 002 aporta transporte y errores. 004 aporta el campo `precio` y la validación de importes. El panel puede consumir estas lecturas para su tabla. Las mutaciones de administración y sus campos de edición se completan en 010.

## Escenarios y criterios de aceptación

### US1 — Buscar y recorrer el catálogo público (P1)

- **CA-1**. **Dado** un catálogo de test con café, pastelería y un producto dado de baja, **cuando** una visita consulta `productos`, **entonces** obtiene sólo los activos con ID, tipo, nombre, descripción y precio. Se exponen origen y tamaño cuando aplican. La pastelería admite `variedad`, `tamanio` y `gramosCafe` nulos.
- **CA-2**. **Dadas** filas que coinciden parcialmente con los filtros, **cuando** se busca por tipo, origen, texto y precio máximo, **entonces** sólo quedan las que cumplen todos los filtros presentes. El texto busca en nombre y descripción sin distinguir mayúsculas. Un precio igual a `precioMax` entra en el resultado.
- **CA-3**. **Dado** un conjunto filtrado mayor que una página, **cuando** se solicitan páginas y `totalProductos`, **entonces** los resultados siguen el orden del catálogo, `limit` vale 20 por defecto y admite hasta 50, y el total corresponde a todas las coincidencias previas al corte. Con `offset` fuera del conjunto se devuelve una lista vacía y se conserva ese total.
- **CA-4**. **Dado** un filtro textual válido con signos de puntuación, **cuando** el servicio corre contra PostgreSQL de test, **entonces** busca en las columnas previstas con valores parametrizados y conserva la selección de productos activos. Las consultas GraphQL de lista y conteo usan los mismos criterios.

### US2 — Consultar un producto o corregir entradas (P1)

- **CA-5**. **Dado** un ID válido, **cuando** se ejecuta `producto(id)`, **entonces** se obtiene la proyección pública si el producto está activo. Un ID válido inexistente o inactivo devuelve `data.producto: null` sin error. Los campos de edición reservados a administración quedan fuera de este módulo.
- **CA-6**. **Dados** un ID fuera del formato de dominio, un origen desconocido, texto que supera el máximo, un precio máximo negativo o una página fuera de rango, **cuando** la entrada es aceptada por la forma del SDL y llega a la validación, **entonces** la operación devuelve `BAD_USER_INPUT` antes de llamar al servicio.

## Requisitos y contratos

### SDL público del módulo

```graphql
enum TipoProducto { EXPRESO FILTRADO PASTELERIA }

type Variedad { nombre: String!, descripcion: String! }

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

input FiltroProductos { tipo: TipoProducto, origen: String, texto: String, precioMax: Int }

extend type Query {
  productos(filtro: FiltroProductos, limit: Int, offset: Int): [Producto!]!
  producto(id: ID!): Producto
  totalProductos(filtro: FiltroProductos): Int!
}
```

Las lecturas son públicas. El ID es una cadena de dígitos que corresponde a un entero positivo representable como `SERIAL` en PostgreSQL. El filtro opcional admite tipo, los orígenes Brasil, Colombia y Etiopía, búsqueda de hasta 100 caracteres y un precio máximo entero no negativo. Los campos omitidos o nulos no filtran. El texto y el origen vacíos se tratan como ausentes.

Aplicar filtros antes de paginar. El rango de `limit` es 1–50, con valor predeterminado 20. `offset` debe ser entero no negativo, con valor predeterminado 0. El orden base es tipo, origen con nulos primero dentro del tipo, e ID como desempate. `totalProductos` cuenta ese mismo conjunto sin corte.

## Validaciones, seguridad y casos límite

- Zod valida argumentos admitidos por el SDL antes del acceso a datos. La validación de documento o coerción que realiza GraphQL y los errores internos conservan la política de 002 y 031.
- La forma pública usa `EXPRESO` para `espresso`, `tamanio` para `tamano`, `gramosCafe` para `gramos` y `NOTAS_ORIGEN` para la descripción de la variedad.
- El detalle público filtra activos. Las lecturas históricas de pedidos podrán seguir usando referencias a filas dadas de baja mediante el servicio de dominio.
- Los filtros de tipo, origen y texto pasan por las consultas SQL parametrizadas existentes. El precio máximo se compara con la salida validada de 004, antes del conteo y de las páginas.
- Cero coincidencias devuelve `[]` y total `0`. Los precios de edición y los cambios sobre productos corresponden a 010.

[Plan](plan.md) · [Tareas y trazabilidad de los CA](tasks.md)
