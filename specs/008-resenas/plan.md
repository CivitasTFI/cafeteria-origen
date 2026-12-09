# Plan 008 — Reseñas

**Estado** — BORRADOR — NO APROBADO.

**Entrada** — [Spec 008](spec.md) · [Contratos 001](../001-contratos-comunes/spec.md) · [Transporte 002](../002-endpoint/plan.md) · [Sesión 009](../009-sesion/spec.md) · [Plan general](../../docs/PLAN-TP-FINAL.md)

## Resumen y contexto técnico

Incorporar `Query.resenas` y `Mutation.crearResena` al servidor GraphQL según el SDL de 001, con paginación `limit`/`offset` (P-06). El resolver validará argumentos con Zod, exigirá sesión solo en la mutación y delegará en [`src/services/comentarios.service.ts`](../../src/services/comentarios.service.ts) para listar y crear con SQL parametrizado. Se mapean `calificacion` ↔ `puntaje` y `creado_en` → `creadaEn` en ISO 8601 UTC.

El servicio heredado limita el texto a 280 caracteres y valida un `autor` proveniente del cliente REST; 008 alinea el máximo a **500**, unifica validación de texto y puntaje y introduce una entrada interna para crear desde sesión (autor derivado en el resolver). El transporte aplica origen y CSRF antes de resolvers según 002. La sección Reseñas del sitio deja REST para listar/publicar y usa operaciones nombradas; la extracción del cliente GraphQL global sigue en 001 T025.

**Alcance de este módulo**: F7, listado público, publicación autenticada, almacenamiento literal y presentación segura en el sitio. Login en la home (009), DataLoaders de reseñas (no requeridos para listado plano), baja de reseñas y endurecimiento de `DELETE` REST quedan fuera o en otras specs.

## Contexto técnico

- **Lenguaje y versión**: TypeScript estricto, Node.js ≥20; sin `any`.
- **Dependencias**: Apollo Server 4, GraphQL 16, Express 4, Zod y Codegen según 002.
- **Persistencia**: tabla `comentarios` existente (`autor`, `texto`, `calificacion`, `creado_en`).
- **Pruebas**: Vitest + `executeOperation` / Supertest en `tests/graphql/resenas.test.ts`; regresión `npm run test:seguridad` para longitud REST; prueba de render o verificación manual para CA-8 si no hay harness DOM en el repo.

## Revisión de la constitución

| Regla | Aplicación en este diseño | Estado |
|---|---|---|
| Contrato aprobado antes del código | Firmas de 001 sin extensiones propias en 008; spec/plan borrador hasta revisión cruzada. | Conforme, pendiente de aprobación. |
| TDD con evidencia por CA | Tests RED para CA-1 a CA-10 antes de implementar; GREEN solo con la misma batería en verde. | Requisito para la implementación. |
| Seguridad heredada | SQL parametrizado, CSRF en mutación, límites de texto, sin exposición de detalles internos; `textContent` en UI. | Conforme por diseño. |
| Tipado e integridad | SDL + Codegen, Zod en mutación y args de lista, servicio para persistencia. | Conforme por diseño. |
| Datos y permisos | Lectura pública; escritura con sesión + CSRF; autor no confiable del cliente en GraphQL. | Conforme según 001 y 002. |

**Puerta previa al desarrollo**: Aprobación de esta spec y de las firmas de reseñas en 001. Transporte 002 integrado (CSRF, errores, harness). Las pruebas de `crearResena` con sesión real pueden usar fixtures del middleware TP4 aunque 009 GraphQL aún no esté en verde; la UX de login en la home se coordina con 009 para CA-10.

## Diseño y estructura del proyecto

### Flujo de operaciones

1. Apollo valida documento y variables. En `crearResena`, 002 rechaza origen/CSRF antes del resolver.
2. `Query.resenas`: validar `limit`/`offset` con Zod; llamar `listarPaginado(limit, offset)`; mapear filas a `Resena`.
3. `Mutation.crearResena`: si `contexto.usuario` es `null`, `UNAUTHENTICATED`. Validar `texto` y `puntaje` con Zod. Derivar `autorVisible` desde sesión (máx. 40 caracteres). Llamar `crear({ autor, texto, puntaje })` del servicio adaptado.
4. El servicio valida longitud 1–500 tras trim, rechaza `\0`, puntaje entero 1–5 y autor no vacío; `INSERT` parametrizado conserva texto literal.
5. Errores de validación → `BAD_USER_INPUT` vía helper común; inesperados → `INTERNAL_SERVER_ERROR` enmascarado.

### Validaciones con Zod

Archivo previsto `src/graphql/validaciones/resenas.ts`:

- Args de `resenas`: `limit` entero 1–50, default 20; `offset` entero ≥ 0, default 0.
- Args de `crearResena`: `texto` string con trim y longitud 1–500 sin `\0`; `puntaje` entero 1–5.

### Archivos previstos

| Archivo | Acción | Responsabilidad |
|---|---|---|
| `src/graphql/schema.graphql` | Modificar al integrar | Incorporar `Resena`, `Query.resenas`, `Mutation.crearResena` según 001; regenerar tipos. |
| `src/graphql/validaciones/resenas.ts` | Crear | Esquemas Zod de listado y creación. |
| `src/graphql/resolvers/resenas.ts` | Crear | Resolvers de query y mutación, mapeo de filas, guardia de sesión, autor desde contexto. |
| `src/graphql/resolvers/index.ts` | Modificar | Componer módulo `resenas`. |
| `src/services/comentarios.service.ts` | Modificar | `MAX_TEXTO = 500`; `listarPaginado`; validación compartida; mantener `listar`/`crear` usables por REST. |
| `src/public/index.html` | Modificar | Quitar campo `autor`; `maxlength` de textarea 500; copy de sesión requerida si aplica. |
| `src/public/js/app.js` | Modificar | `cargarReseñas` vía GraphQL; `enviarReseña` con CSRF y sesión; conservar `elemento()` / `textContent`. |
| `tests/graphql/resenas.test.ts` | Crear | Cobertura CA-1 a CA-7 y paginación con datos aislados. |
| `tests/graphql/resenas-ui.test.ts` o sección en mismo archivo | Crear opcional | CA-8/CA-9 si el harness lo permite; si no, evidencia manual en PR. |
| `tests/seguridad.test.ts` | Sin debilitar | Debe seguir rechazando reseña de 5000 caracteres vía REST tras alinear servicio. |

No editar `src/graphql/generado/resolvers.ts` a mano; usar `npm run codegen`.

### Riesgos de seguridad y mitigaciones

| Riesgo | Mitigación |
|---|---|
| XSS almacenado | Persistir literal; render con `textContent` en `app.js` (CA-8). |
| Autor falsificado | GraphQL no expone argumento `autor`; derivación en servidor. |
| SQL injection | Consultas parametrizadas existentes. |
| Reseñas sin límite | Servicio rechaza >500; test de seguridad REST. |
| CSRF en publicación | 002 valida antes del resolver; pruebas con token ausente. |

### Controles GraphQL V25–V32 aplicables

La mutación y la query quedan sujetas a límites comunes de 002 y specs V25–V32. La integración debe demostrar rechazo por alias/costo/profundidad/body sin invocar el servicio cuando corresponda, reutilizando tests compartidos. `resenas` con paginación acota cardinalidad (P-06) para V28.

## Estrategia de pruebas

Cada CA tendrá al menos una prueba nombrada. RED por comportamiento pendiente; no debilitar tests TP4.

| Criterio | Nombre de prueba previsto | Archivo |
|---|---|---|
| CA-1 | `008 CA-1 · proyecta reseñas públicas con campos y fecha ISO` | `tests/graphql/resenas.test.ts` |
| CA-2 | `008 CA-2 · ordena más recientes primero con desempate por id` | `tests/graphql/resenas.test.ts` |
| CA-3 | `008 CA-3 · pagina y rechaza argumentos inválidos` | `tests/graphql/resenas.test.ts` |
| CA-4 | `008 CA-4 · crea reseña con autor de sesión` | `tests/graphql/resenas.test.ts` |
| CA-5 | `008 CA-5 · rechaza sin sesión o sin CSRF` | `tests/graphql/resenas.test.ts` |
| CA-6 | `008 CA-6 · rechaza texto y puntaje inválidos` | `tests/graphql/resenas.test.ts` |
| CA-7 | `008 CA-7 · almacena payload literal sin transformar` | `tests/graphql/resenas.test.ts` |
| CA-8 | `008 CA-8 · renderiza reseña sin ejecutar script` | `tests/graphql/resenas-ui.test.ts` o evidencia PR |
| CA-9 | `008 CA-9 · sitio usa operaciones GraphQL nombradas` | Revisión de `app.js` + test HTTP opcional |
| CA-10 | `008 CA-10 · sin sesión no envía mutación` | Test de UI o manual documentado |

Pruebas adicionales:

- Límites exactos: texto de 1 y 500 caracteres; puntajes 1 y 5.
- `offset` más allá del total: lista vacía.
- Regresión: `npm run test:seguridad` caso longitud en `/api/comentarios`.
- `npm run typecheck`, `npm run codegen` tras integrar SDL.

Registrar comandos y resultados RED/GREEN en la PR según [AGENTS.md](../../AGENTS.md).

## Dependencias, coordinación y decisiones abiertas

1. **001**: SDL y códigos de error; paginación en `resenas`. Sin cambios de firma locales en 008.
2. **002**: CSRF, contexto de sesión por cookie, formateador de errores, `montarAplicacion` / Supertest.
3. **009**: `login`/`yo` GraphQL para CA-10 en producción; no bloquea pruebas de API con sesión simulada.
4. **001 T025**: cliente común; 008 puede refactorizar `app.js` después sin cambiar CA-9.
5. **Paginación**: se implementa en la primera entrega (recomendado en spec); evita lista ilimitada bajo V28.

El plan queda sujeto a revisión y aprobación antes de implementar según P-08.