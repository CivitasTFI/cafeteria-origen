# Plan 004 — Precio de dominio

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Implementación en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Entrada** — [Spec 004](spec.md) · [Plan 001](../001-contratos-comunes/plan.md)

## Resumen y contexto técnico

[`calcularPrecio()`](../../src/catalogo.ts) aplica gramos por precio por gramo más precio base. `listar` y `obtener` ya incorporan su resultado en `ProductoConPrecio`. Conservar esos caminos y hacer que el resolver de campo proyecte el valor calculado. Los precios de la base REST y el cálculo original mantienen sus contratos durante la transición. [Servicio de catálogo](../../src/services/catalogo.service.ts) · [Tipos del dominio](../../src/tipos.ts)

## Revisión de la constitución

La regla de precio se ejecuta en el dominio. El resolver usa tipos generados, devuelve el resultado validado y delega errores internos a 002. Verificar el fallo esperado y el mismo test en verde. Acreditar el contrato común antes de conectar catálogo.

## Diseño y estructura del proyecto

| Pieza prevista | Decisión |
|---|---|
| `src/catalogo.ts` | Reutilizar `calcularPrecio` como único cálculo. Incorporar una validación compartida de `ProductoConPrecio` para la salida en pesos enteros, usada también al aplicar `precioMax`. |
| `src/services/catalogo.service.ts` | Seguir calculando el precio desde los componentes persistidos. Mantener la forma de retorno que ya usan las rutas REST. |
| `src/graphql/resolvers/precio.ts` | Proyectar `Producto.precio` mediante una función que recibe `ProductoConPrecio` y devuelve un entero. Componerla con 003 en el mapa de resolvers generado. |
| `src/graphql/schema.graphql` y Codegen | 003 incorpora `Producto` y su enlace a las consultas. En 004 se prueba la función tipada con un esquema de test que usa el campo aprobado. Al integrar 003, Codegen verifica su firma contra el SDL ejecutable. |

La validación usa datos del servidor. Acepta importes enteros o decimales válidos en los componentes históricos siempre que el resultado se represente como un entero exacto según P-05. Rechazar valores ausentes, inconsistentes o no finitos y resultados que desborden `Int`. En los casos defectuosos, exponer sólo el error interno genérico. Evitar un segundo cálculo en 003 y la reutilización del precio vigente para totales históricos.

## Estrategia de pruebas

| CA | Prueba prevista y ubicación |
|---|---|
| CA-1 | `004 CA-1 · devuelve 7360 y el precio base de pastelería`, en `tests/graphql/precio.test.ts` con `executeOperation` y datos de catálogo conocidos. |
| CA-2 | `004 CA-2 · acepta NUMERIC y ambos límites de Int`, en `tests/graphql/precio.test.ts` con fixtures numéricas controladas. |
| CA-3 | `004 CA-3 · rechaza importes persistidos no representables`, en `tests/graphql/precio.test.ts`. Verificar datos parciales y el código público. |
| CA-4 | `004 CA-4 · mantiene el mismo precio en lista y detalle`, en `tests/graphql/precio.test.ts` con dos lecturas de test. Repetir el caso en `tests/graphql/catalogo.test.ts` al integrar 003. |

## Dependencias y riesgos

002 aporta la ejecución y el formato de errores. 004 entrega a 003 la proyección y la validación para el filtro. Observar RED en el contrato de exposición y validación de precios. Registrar los controles positivos que ya cumple el servicio como regresiones. La validación de decimales o desbordes históricos queda condicionada al inventario real de datos de la migración P-05.
