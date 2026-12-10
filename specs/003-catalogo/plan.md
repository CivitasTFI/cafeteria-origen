# Plan 003 — Catálogo y filtros

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entrada** — [Spec 003](spec.md) · [Precio 004](../004-precio/spec.md)

## Resumen y contexto técnico

Reusar `catalogo.service.listar` para las filas activas y sus filtros SQL. Adaptar `obtener` desde la proyección pública para mantener el acceso histórico de otros módulos a productos inactivos. Usar `ProductoConPrecio` desde el servicio y la misma validación de precio de 004. [Servicio](../../src/services/catalogo.service.ts) · [Catálogo y notas de origen](../../src/catalogo.ts)

## Revisión de la constitución

El SDL define las lecturas públicas y Codegen genera tipos estrictos. Zod valida en el borde. El servicio preserva parametrización y cálculo. Los tests del catálogo REST quedan como regresión mientras el frontend migra. Cada CA tiene test y ciclo TDD.

## Diseño y estructura del proyecto

| Pieza prevista | Responsabilidad |
|---|---|
| `src/graphql/schema.graphql` | Incorporar `Producto`, `TipoProducto`, `Variedad`, `FiltroProductos` y las tres consultas aprobadas. Regenerar tipos con 002. |
| `codegen.ts` | Mapear el padre de `Producto` a `ProductoConPrecio` mediante `mappers`. Los resolvers adaptan ID, tipo, tamaño y variedad al SDL público. El resolver de 004 consume ese mismo padre. |
| `src/graphql/resolvers/catalogo.ts` | Validar args, adaptar nombres y tipos, aplicar la proyección pública y delegar al servicio. Componer `Producto.precio` con 004. |
| `src/services/catalogo.service.ts` | Reusar el SQL de `listar` y `obtener`. Compartir la selección de candidatos y precio máximo para lista y conteo. Paginar el conjunto filtrado con el orden de PostgreSQL. |
| `src/catalogo.ts` y `src/tipos.ts` | Reusar `NOTAS_ORIGEN`, `ProductoConPrecio` y el precio de 004. |

Mapear `tipo` al enum persistido y usar parámetros para los filtros de tipo, origen e `ILIKE` de nombre y descripción. A partir de la lista filtrada por SQL, comparar `precioMax` con el precio de dominio en TypeScript y derivar conteo y página. Así el filtro usa exactamente el cálculo vigente. La UI conserva el filtro textual y puede pedir `totalProductos` sin paginar.

El primer diseño reutiliza el conjunto de candidatos de la carta. La página limita la salida y el costo de obtener candidatos depende del catálogo. Verificar ese costo con las operaciones reales al integrar V28, responsabilidad de Matías. Mantener el mismo orden con orígenes nulos y desempate por ID para que dos páginas consecutivas sean verificables con datos estables.

Para el detalle, validar el ID antes de invocar el servicio, proyectar sólo activos y devolver `null` para el resto. El acceso de administración y los históricos se integran por sus módulos sobre el tipo de producto común. 003 puede verificarse con fixtures de catálogo antes de integrar sesión, órdenes o panel.

## Estrategia de pruebas

| CA | Prueba prevista y ubicación |
|---|---|
| CA-1 | `003 CA-1 · proyecta la carta pública activa`, en `tests/graphql/catalogo.test.ts` con `executeOperation`. Cubrir nombre, origen, descripción y pastelería nullable. |
| CA-2 | `003 CA-2 · intersecta filtros y admite precio igual al máximo`, en `tests/graphql/catalogo.test.ts`. Confirmar valores y campos de las coincidencias. |
| CA-3 | `003 CA-3 · pagina en orden y cuenta antes del corte`, en `tests/graphql/catalogo.test.ts`. Cubrir omisiones, máximo, orden, vacío y desplazamiento fuera de rango. |
| CA-4 | `003 CA-4 · conserva consultas parametrizadas y criterios de conteo`, en `tests/graphql/catalogo-postgres.test.ts`. Usar PostgreSQL dedicado y comprobar valores pasados como parámetros por el servicio. |
| CA-5 | `003 CA-5 · devuelve detalle activo o null`, en `tests/graphql/catalogo.test.ts`. Cubrir activo, inactivo y ausente. |
| CA-6 | `003 CA-6 · valida argumentos antes de consultar`, en `tests/graphql/catalogo.test.ts`. Verificar códigos y cero llamadas al servicio ante entradas inválidas. |

## Dependencias y regresión

Ejecutar las pruebas de catálogo y precio, y repetir `004 CA-4` con los resolvers de 003. Verificar Codegen, `npm run typecheck`, los casos de `tests/productos.test.ts` y las regresiones de SQL del TP4. 010 incorpora las operaciones de edición y 011 decide la carga por lote de productos referenciados.
