# Especificación 002 — Endpoint y transporte GraphQL

**Estado** — APROBADA — IMPLEMENTADA — INTEGRADA EN `develop`. [Aprobación en PR #13](https://github.com/CivitasTFI/cafeteria-origen/pull/13) · [Infraestructura en PR #15](https://github.com/CivitasTFI/cafeteria-origen/pull/15) · [Cierre de CA-2 y correcciones en PR #17](https://github.com/CivitasTFI/cafeteria-origen/pull/17).

**Referencia** — F1. [Consigna](../../TP_final_GraphQL.pdf) · [Contrato común 001](../001-contratos-comunes/spec.md)

## Alcance y dependencias

Montar Apollo Server 4 sobre Express 4 con GraphQL 16. Proveer transporte HTTP, generación de tipos, contexto de sesión por petición, errores públicos y un arranque reproducible. El módulo comparte el límite del body con [032](../032-tamano-body/spec.md), el rechazo de batching con [029](../029-batching/spec.md) y la política de producción con [025](../025-introspeccion/spec.md) y [031](../031-sugerencias/spec.md).

La primera consulta operativa será `csrfToken`, prevista en 001. Catálogo y precio se integran según 003 y 004. Identidad GraphQL, pedidos, reseñas, administración y DataLoaders se incorporan a través de sus propias specs. La sesión proviene de las cookies existentes del TP4.

## Escenarios y criterios de aceptación

### US1 — Acceder al transporte GraphQL y componer sus operaciones (P1)

- **CA-1**. **Dado** un servicio de test iniciado, **cuando** el cliente envía una operación válida por `POST /graphql` con JSON, **entonces** obtiene su resultado. Los otros métodos responden `405` con `Allow: POST`. Un tipo de contenido distinto de JSON recibe `415` y un JSON mal formado recibe `400`. `GET /api/salud` conserva `200` y `ok: true`, y Express sirve el sitio y el panel.
- **CA-2**. **Dado** un cuerpo JSON con una operación individual válida, **cuando** tiene hasta 100 KiB (102 400 bytes), **entonces** el parser permite evaluarlo normalmente. Un byte adicional da `413` con `errors[].extensions.code=BAD_USER_INPUT` antes de Apollo y los resolvers. Un arreglo de operaciones dentro del límite recibe `400` con el mismo código antes de Apollo. Los casos se acreditan con los tests de 029 y 032.
- **CA-3**. **Dado** un administrador con sesión, origen y token válidos, **cuando** sube una imagen a `POST /api/admin/imagenes`, **entonces** la ruta valida, guarda y devuelve su URL incluso si el JSON supera 100 KiB y el archivo no supera 512 KiB decodificados. Por encima de ese máximo devuelve `413` sin guardar. La ruta conserva los permisos y validaciones del TP4.
- **CA-6**. **Dado** el SDL ejecutable y un módulo de test con un resolver tipado, **cuando** se generan los tipos y se compone el servidor, **entonces** la generación es reproducible, TypeScript verifica el contrato del contexto y el módulo se monta desde el punto de composición. El SDL de producción contiene exclusivamente campos habilitados con comportamiento real.

### US2 — Compartir sesión, tipos y errores con los módulos (P1)

- **CA-4**. **Dadas** una consulta, una operación que ejecuta exclusivamente `login` y otra mutación, **cuando** pasan origen y formato, **entonces** el contexto reconoce la sesión por cookie. La consulta y el login aislado pasan el control sin token. La otra mutación exige token válido antes de resolver. Un origen rechazado o un token requerido inválido da `FORBIDDEN` y cero escrituras. `csrfToken` entrega el token del contexto con `Cache-Control: no-store`.
- **CA-7**. **Dadas** una entrada rechazada por Zod en un resolver de test y una excepción inesperada durante la ejecución, **cuando** el servidor formatea sus respuestas, **entonces** conserva `BAD_USER_INPUT`, el mensaje público y el camino GraphQL que corresponda, sin ejecutar el servicio para la entrada rechazada. La excepción se representa con `INTERNAL_SERVER_ERROR` y un mensaje genérico, sin traza, credenciales ni detalles de persistencia.

### US3 — Construir y arrancar con el lockfile (P2)

- **CA-5**. **Dado** un checkout descartable, **cuando** se construye la imagen con el lockfile válido, **entonces** se resuelven las versiones fijadas y Compose levanta la app y PostgreSQL con salud y GraphQL disponibles. Con un lockfile ausente o incompatible, falla la etapa de dependencias.

## Requisitos y contratos

### SDL inicial

```graphql
type Query {
  csrfToken: String!
}
```

`csrfToken` es una lectura de infraestructura para el contexto anónimo o autenticado del mismo origen. Emite, cuando corresponde, la cookie de contexto existente y devuelve el token sincronizado para `X-CSRF-Token`. El SDL de 001 fija las firmas de las operaciones futuras. La composición amplía el SDL ejecutable cuando el módulo correspondiente está integrado.

### Entradas, salidas y errores

El cliente envía un objeto JSON con el documento, sus variables y el nombre de la operación según corresponda. Los documentos del frontend llevan nombre y variables. El endpoint comparte la cookie `sid` del TP4. El contexto expone `usuario: UsuarioSesion | null` y el acceso HTTP requerido para cookies y cabeceras. La recuperación, creación y revocación siguen los contratos de sesión existentes.

| Situación | Resultado |
|---|---|
| Método distinto de POST | HTTP `405`, `Allow: POST`. |
| Contenido incompatible o JSON mal formado | HTTP `415` o `400`, respectivamente. Código público `BAD_USER_INPUT`. |
| Origen rechazado o token requerido ausente o inválido | HTTP `403`, `FORBIDDEN` y ningún resolver de negocio invocado. |
| Arreglo HTTP dentro del tamaño admitido | HTTP `400`, `BAD_USER_INPUT`, según 029. |
| Cuerpo superior a 100 KiB | HTTP `413`, `BAD_USER_INPUT` y mensaje «El cuerpo de la solicitud supera 100 KiB», según 032. |
| Error de esquema o de variables | Apollo devuelve un error de protocolo anterior a los resolvers. 031 define su presentación pública. |
| Error de dominio durante ejecución | Respuesta GraphQL con el código estable y el mensaje público de 001. El campo afectado respeta la nulabilidad. |

### Casos límite y compatibilidad

- Validar el token para la operación seleccionada antes de los resolvers. El nombre real de los campos raíz, incluidos los alcanzados por fragmentos, determina si corresponde la excepción de `login`.
- Los parsers de las rutas REST y de la subida conservan su política. `/api/admin/imagenes` comparte el validador y el almacenamiento del TP4. La ruta heredada `/api/admin/subir-archivo` acompaña al panel REST hasta la migración conjunta.
- El sitio y el panel REST siguen siendo utilizables durante la integración. En el corte final, las rutas de API REST previstas son salud e imágenes.
- Un fallo de arranque de Apollo se informa en el arranque. Una aplicación de test usa una fábrica sin abrir un puerto público ni inicializar una base real.

## Resultados medibles y revisión

[El plan](plan.md) detalla montaje, composición y estrategia de prueba. [Las tareas](tasks.md) vinculan cada criterio con la evidencia futura. Los criterios de transporte y seguridad del bloque se comprueban juntos al integrar, con los ciclos RED y GREEN de cada spec por separado.
