# Especificación 027 — Consultas profundas

**Estado** — APROBADO — IMPLEMENTADA (rama `feature/profundidad`)

**Referencia** — V27. [Contrato común 001](../001-contratos-comunes/spec.md#seguridad-y-datos-de-prueba) · [002](../002-endpoint/spec.md) · [Inventario del TP Final](../../docs/PLAN-TP-FINAL.md#inventario-de-especificaciones)

## Objetivo, alcance y dependencias

Limitar la profundidad máxima de selección por operación GraphQL en el Apollo montado por 002. El rechazo ocurre en la fase de validación, antes del contexto, los DataLoaders, los servicios o el SQL. El SDL de negocio ([`schema.graphql`](../../src/graphql/schema.graphql)) no cambia.

Depende de [001](../001-contratos-comunes/spec.md) (P-06, CA-10, tabla V27 y `TOO_MANY_REQUESTS`), de [002](../002-endpoint/spec.md) (fábrica de Apollo y transporte) y de las relaciones `Mesa` / `Pedido` / `ItemPedido` / `Producto` del contrato integrado. No implementa alias (V26), costo ni paginación (V28) ni autorización por campo (V30). [031](../031-sugerencias/spec.md) no enmascara el mensaje de este presupuesto.

### Alertas y coordinación

| Severidad | Nota |
|-----------|------|
| Alta | [006-seguimiento](../006-seguimiento/tasks.md) cita V27 en T029; la evidencia compartida quedará en `tests/graphql/seguridad/profundidad.test.ts`, sin duplicar la implementación en 006. |
| Media | V26 y V28 son specs aparte; conservar reglas de validación separadas en la misma fábrica Apollo. |
| Media | Sin dependencia npm nueva: regla en TypeScript con semántica de **graphql-depth-limit** (confirmada por el equipo). Cambios en `package.json` requieren coordinación con Homero si el enfoque cambia. |
| Baja | [SEGURIDAD-GRAPHQL.md](../../SEGURIDAD-GRAPHQL.md) §27 y [ENTREGABLES.md](../../docs/ENTREGABLES.md) se completan tras el ciclo GREEN de implementación. |
| Informativa | La «profundidad» de validación PNG en `admin.routes.ts` es otro dominio. |

### Contrato fijado

| Aspecto | Valor |
|---------|--------|
| Tope | Profundidad máxima **6** (decisión P-06 en 001). |
| Semántica | Igual que graphql-depth-limit: campos raíz profundidad 1; cada nivel de selección suma 1; fragmentos inline y nombrados cuentan igual; `__typename` cuenta; el tope aplica al **máximo** entre ramas. |
| Código | `errors[].extensions.code = TOO_MANY_REQUESTS`. |
| Mensaje público | «La operación supera la profundidad permitida.» (desarrollo y producción). |
| HTTP | **200** con sobre GraphQL de error, alineado con otras operaciones GraphQL del proyecto (p. ej. cola y seguimiento). |

## Escenarios y criterios de aceptación

### US1 — Presupuesto de profundidad (P1)

- **CA-1**. **Dada** una instancia de prueba con tipos que reflejan el ciclo `pedidos` / `mesa` / `items` / `producto`, **cuando** se envía un documento con profundidad de selección **exactamente 6** en el borde permitido, **entonces** la operación se valida y ejecuta, devuelve `data` sin error de presupuesto y el resolver del campo más profundo se invoca como corresponde a una consulta admitida.
- **CA-2**. **Dada** la misma instancia, **cuando** se envía un documento con profundidad **7** (por ejemplo un nivel adicional en la cadena `pedidos → mesa → pedidos → …`), **entonces** la validación devuelve `TOO_MANY_REQUESTS` con el mensaje acordado, no hay `data` útil y **no** se invocan resolvers, servicios ni consultas SQL (contador en cero).
- **CA-3**. **Dados** los perfiles `development` y `production` y el transporte de 002 con origen y `Content-Type` válidos, **cuando** se repite el caso de rechazo de CA-2 por `POST /graphql`, **entonces** la respuesta HTTP conserva el mismo código y mensaje, y no se invocan Apollo para ejecutar resolvers ni se crea el contexto de datos (patrón de la suite V29).

### US2 — Compatibilidad con operaciones de negocio (P2)

- **CA-4**. **Dados** documentos equivalentes a las selecciones mínimas de **ColaBarra** y de la consulta pública de **Seguimiento** del repositorio, **cuando** se ejecutan contra la política V27 activa, **entonces** responden **200** con datos esperados si los mocks o fixtures lo permiten, confirmando margen bajo el tope 6 (profundidades de diseño 4 y 5 respectivamente).

### US3 — Contrato en código y checker (P2)

- **CA-5**. **Dado** el cierre de implementación, **cuando** se revisa el módulo de seguridad y el checker del repo, **entonces** existen `PROFUNDIDAD_MAXIMA === 6` exportada desde el módulo de profundidad, la fábrica Apollo registra la regla con ese tope y `npm run check:security` acredita los controles `V27-01` y `V27-02`.

## Requisitos y contratos

- Registrar una `ValidationRule` en `crearServidorGraphQL` de [`src/graphql/index.ts`](../../src/graphql/index.ts).
- Implementar la regla en [`src/graphql/seguridad/profundidad.ts`](../../src/graphql/seguridad/profundidad.ts) con `crearReglaProfundidad` y constante `PROFUNDIDAD_MAXIMA`.
- El vector principal de abuso es el ciclo `Mesa.pedidos` **↔** `Pedido.mesa`; las pruebas deben incluir una cadena cíclica en esquema mínimo de test.
- Orden futuro en `validationRules`: profundidad (027) antes que alias (026) y costo (028), sin mezclar lógicas en un solo archivo.

## Casos límite

- Fragmentos nombrados e inline que aumentan la profundidad efectiva.
- Múltiples ramas paralelas: cuenta la rama más profunda.
- Selección de respuesta anidada en mutaciones.
- Introspección en desarrollo sigue sujeta a este tope; V25 es ortogonal.

## Fuera de alcance

Presupuesto de alias, costo y paginación, autorización por campo, cambios de SDL y medición SQL de 011.

## Resultados medibles

- Suite [`tests/graphql/seguridad/profundidad.test.ts`](../../tests/graphql/seguridad/profundidad.test.ts) con pruebas nombradas `027 CA-N · …`.
- Inclusión en `npm run test:seguridad` y controles `V27-01` / `V27-02` en [`scripts/check-security.ts`](../../scripts/check-security.ts).
- Coordinación con T029 de 006: referenciar esta batería para V27 sin reimplementar el control en seguimiento.

[Plan](plan.md) · [Tareas](tasks.md)