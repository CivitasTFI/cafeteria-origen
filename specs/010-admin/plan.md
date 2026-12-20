# Plan de implementación 010 — Administración

**Branch**: `010-admin`  
**Fecha**: 2026-12-20  
**Spec**: [spec.md](spec.md)  
**Estado**: BORRADOR — NO APROBADO.  
**Responsable propuesto**: Nicolás.

## Resumen

Implementar F9 sobre el contrato GraphQL aprobado en 001 y la sesión de 009. El panel `admin.html` dejará de consultar las rutas REST heredadas para usuarios, reportes, productos y pedidos y utilizará operaciones GraphQL nombradas, con el cliente compartido. La API agregará el módulo de resolvers administrativos, validación Zod y servicios para usuarios, reportes y conectividad. Se conservará `POST /api/admin/imagenes` como excepción REST acordada en 001/002.

La spec 010 **no introduce un contrato SDL distinto del aprobado en 001**. Sin embargo, el `src/graphql/schema.graphql` incluido en el repositorio todavía no contiene todas las firmas administrativas de 001. Por eso, la implementación deberá completar el SDL ejecutable para que coincida con 001, sin inventar una segunda variante del contrato, y regenerar los tipos con Codegen.

Se reutilizan la autenticación y revocación de 009, los servicios de catálogo y pedidos de 003/005/007, los controles de transporte de 002 y los límites de 026–029. No se agregan tablas ni migraciones: usuarios, pedidos, ítems, productos y sus importes históricos ya existen en PostgreSQL.

## Contexto técnico

| Área | Decisión | Evidencia del repositorio |
|---|---|---|
| Lenguaje y ejecución | TypeScript estricto, Node 22. | `tsconfig.json`, `package.json`, `Dockerfile`. |
| API | Express 4, Apollo Server 4.13, GraphQL 16.14, SDL versionado y Codegen. | `src/app.ts`, `src/graphql/index.ts`, `src/graphql/schema.graphql`, `codegen.ts`. |
| Validación | Zod 4.6 en los límites de resolver; errores mediante `validarEntrada` y `ErrorPublicoGraphQL`. | `src/graphql/errores.ts`, `src/graphql/validaciones/`. |
| Persistencia | PostgreSQL con `pg`; SQL parametrizado y transacciones donde haya varias escrituras. | `src/db.ts`, `src/services/`, `docker/initdb/01-esquema.sql`. |
| Sesión y CSRF | Reutilizar contexto, cookies, revocación y plugin de CSRF de 009/002. No crear autenticación paralela. | `src/middleware/sesion.ts`, `src/middleware/csrf.ts`, `src/graphql/contexto.ts`, `src/graphql/csrf.ts`. |
| Carga de relaciones | DataLoader por petición. Agregar un loader por lote para el detalle de productos de cada origen; no crear loaders globales. | `src/graphql/loaders.ts`, `src/graphql/contexto.ts`. |
| Frontend | JavaScript existente, `admin.html`, `admin.js` y `graphql.js`; sin framework nuevo. | `src/public/admin.html`, `src/public/js/admin.js`, `src/public/js/graphql.js`. |
| Pruebas | Vitest para unitarios y resolvers; Supertest para HTTP/SQL; Node Test Runner para la suite REST heredada; Playwright para E2E. | `package.json`, `tests/graphql/`, `tests/e2e/`, `playwright.config.ts`. |
| Rendimiento | Paginación 20 por defecto, máximo 50; detalle de productos por origen con DataLoader y SQL agrupado. | 001, 028 y loaders existentes. |
| Alcance | `admin.html`; no agregar pantallas administrativas al sitio público ni operaciones nuevas a `barra.html`. | `specs/010-admin/spec.md`. |

### Restricciones de diseño

- Mantener camelCase y nombres de dominio en castellano en GraphQL; los roles públicos son `ADMIN`, `BARISTA`, `MOZO` y `CLIENTE`, y la persistencia actual usa sus equivalentes en minúsculas.
- Mantener `ID` como cadena en el contrato y validar/convertir a entero positivo antes de acceder a PostgreSQL.
- No solicitar ni devolver hashes de contraseña, contraseñas, SID, tokens CSRF ni información de infraestructura en las operaciones administrativas.
- Los reportes utilizan `pedido_items.precio_unitario` histórico, no el precio actual del catálogo.
- El período es semiabierto `[desde, hasta)`, con fechas ISO 8601 que incluyen zona horaria y normalización de salida a UTC.
- `CANCELADO` cuenta en `pedidosRegistrados`, pero se excluye de facturación, unidades, producto más vendido y ticket promedio.
- La conectividad admite exclusivamente `127.0.0.1` y `::1`, reutilizando la lista blanca existente. No se aceptan hosts arbitrarios ni se ejecuta un shell.
- No crear migraciones SQL ni alterar el modelo relacional para esta feature.

## Revisión de la constitución

| Principio | Aplicación en 010 | Gate |
|---|---|---|
| I. Contratos compartidos | Reutilizar SDL, errores, paginación, identidad y matriz de permisos de 001. Completar el SDL ejecutable faltante, sin cambiar las firmas aprobadas. | CUMPLE. |
| II. Aprobación humana | Mantener este plan y la spec como borradores hasta revisión y aprobación de PR por otro integrante. No implementar antes de esa aprobación. | CUMPLE como condición previa. |
| III. TDD verificable | Cada CA-1 a CA-17 tendrá pruebas identificables; registrar RED y GREEN por separado y refactor cuando corresponda. | CUMPLE. |
| IV. Seguridad | Autorización en raíz y campos sensibles, CSRF/origen, Zod, SQL parametrizado, salida de errores genérica y regresión de las 24 correcciones TP4 y V25–V32. | CUMPLE. |
| V. Integridad del dominio | Resolver delgado, reglas/SQL en servicios, transacciones y DataLoaders por petición; no duplicar autenticación ni reglas de pedidos. | CUMPLE. |

**Resultado del gate inicial: APTO PARA REVISIÓN.** No se identifica una excepción a la constitución ni una dependencia técnica sin resolver. La aprobación humana de la spec y del plan sigue siendo obligatoria antes de comenzar el TDD.

## Diseño de backend

### SDL y Codegen

La fuente de verdad será `src/graphql/schema.graphql`. No se agregan campos diferentes de 001. Se incorporan allí las firmas ya aprobadas que todavía faltan en el SDL del checkout:

- `Query.usuarios(limit, offset)`.
- `Query.resumenAdmin`.
- `Query.reportePorOrigen(desde, hasta, limit, offset, origen)`.
- `Mutation.cambiarRol(usuarioId, rol)`.
- `Mutation.probarConexion(host)`.
- `ReporteOrigen.productos(limit, offset)` y los tipos de resumen/reporte definidos en 001.
- Campos de `Usuario` y extensiones de producto/pedido que formen parte de la paridad aprobada en 001.

No duplicar `type Query`, `type Mutation` ni extensiones de tipos ya presentes: editar las definiciones existentes o usar `extend` sólo donde corresponda según el SDL final de 001. Regenerar `src/graphql/generado/resolvers.ts` mediante `npm run codegen` y comprobar que el resultado coincide con el SDL. No editar manualmente el archivo generado.

### Resolvers y autorización

Crear `src/graphql/resolvers/admin.ts` y registrar `resolversAdmin` en `src/graphql/resolvers/index.ts`.

| Resolver | Responsabilidad | Guardia y delegación |
|---|---|---|
| `Query.usuarios` | Validar `limit`/`offset`, exigir `ADMIN` y listar usuarios paginados. | `exigirAdmin(contexto)` antes de invocar `usuarios.service.ts`. Sin sesión: `UNAUTHENTICATED`; otro rol: `FORBIDDEN`. |
| `Query.resumenAdmin` | Exigir `ADMIN` y devolver los indicadores agregados. | Guardia antes de consultar `reportes.service.ts`. |
| `Query.reportePorOrigen` | Validar fechas, origen y paginación; exigir `ADMIN`; devolver grupos agregados con los parámetros de filtro necesarios para resolver el detalle. | Guardia antes del servicio. El padre interno conserva desde/hasta; no se exponen como campos nuevos del SDL. |
| `ReporteOrigen.productos` | Revalidar autorización en el campo anidado, validar paginación y recuperar el detalle del grupo padre. | `exigirAdmin` también aquí, incluso si el objeto padre provino de una ejecución o composición distinta. Cargar mediante `contexto.loaders.productosPorOrigen`. |
| `Mutation.cambiarRol` | Validar ID y enum, exigir `ADMIN`, impedir cambio del propio rol y llamar al servicio de actualización de rol. | `FORBIDDEN` para auto-cambio; `NOT_FOUND` para usuario inexistente. No invocar el servicio ante rechazo. La mutación requiere CSRF/origen por el plugin común. |
| `Mutation.probarConexion` | Validar destino, exigir `ADMIN` y delegar la prueba al servicio de conectividad. | `BAD_USER_INPUT` antes de ejecutar si el destino no es exactamente uno de los dos admitidos. La mutación requiere CSRF/origen. |

`Usuario.id`, `usuario`, `nombre` y `rol`, y los campos de `ResumenAdmin`, `UnidadesPorTipo`, `ProductoMasVendido`, `ReporteOrigen` y `VentaProductoOrigen`, sólo se alcanzan desde raíces protegidas o desde `ReporteOrigen.productos`. No se agrega una guardia global a `Usuario`: ese tipo también se usa en `yo` y `login`, que conservan su política pública/de sesión de 001/009. La protección de `ReporteOrigen.productos` sí se implementa en el resolver del campo, como exige la spec.

Los resolvers no contienen SQL, reglas de agregación, ejecución de procesos ni lógica de revocación. Se limitan a validar, autorizar, traducir enums/IDs y delegar.

### Servicios en `src/services/`

**`src/services/usuarios.service.ts` — modificar**

- Ampliar el listado para aceptar `limit` y `offset`, con selección explícita de `id`, `username`, `nombre` y `rol`, orden estable por `id`; no devolver `password` ni `creado_en` si la pantalla no lo solicita.
- Agregar una operación de dominio específica para cambiar el rol, o encapsular la actualización existente con una entrada estrictamente limitada a `rol`. No reutilizar la actualización REST que acepta `username`, `nombre` y `password`.
- Conservar `serializarPorUsuario`, la comprobación de existencia y la revocación existente de sesiones y tokens CSRF cuando el rol realmente cambia. No revocar si el rol enviado coincide con el actual.
- La prohibición de auto-cambio se aplica en el resolver comparando `contexto.usuario.id` con el ID validado; el servicio no confía en un ID de actor enviado por el cliente.
- Traducir los roles GraphQL a los valores persistidos en minúscula y devolver sólo `UsuarioPublico`.

**`src/services/reportes.service.ts` — modificar**

- Consolidar una función `obtenerResumenAdmin()` para obtener `facturado`, `pedidosRegistrados`, `unidadesPorTipo`, `masVendido` y `ticketPromedio` según CA-5.
- Corregir todas las consultas para unir pedidos e ítems y excluir los pedidos con estado persistido `cancelado` de las métricas de venta. `pedidosRegistrados` usa el conteo total sin esa exclusión.
- Devolver valores numéricos normalizados desde PostgreSQL y los valores vacíos establecidos en la spec (cero, lista vacía y `null`).
- Implementar el agrupamiento por origen con fechas opcionales y filtros parametrizados. Si no se selecciona origen, agrupar los registros nulos como `Sin origen`. Sumar `cantidad * precio_unitario` desde `pedido_items`.
- Implementar una consulta de detalle por origen, rango y página; el rango y el origen del grupo padre se conservan en cada clave de loader. Orden estable por nombre y paginación aplicada en SQL, no en memoria.
- Admitir únicamente los orígenes de catálogo `Brasil`, `Colombia` y `Etiopía` como filtros explícitos; `Sin origen` es una etiqueta de agrupación para el resultado general, no un host ni un valor de variedad persistido.

**`src/services/admin.service.ts` — crear**

- Extraer la prueba de conectividad de `src/routes/admin.routes.ts` y reutilizar la lista exacta `HOSTS_PRUEBA_CONEXION = {'127.0.0.1', '::1'}`.
- Ejecutar `/bin/ping` mediante `spawn` con argumentos constantes separados, `shell: false`, máximo de 5 segundos y límite de salida acotado. No interpolar el host en un comando de shell.
- No devolver comando, stdout, stderr, rutas ni detalles del proceso: el servicio devuelve sólo un booleano para un resultado válido.
- Código de salida `0`: `true`; código de salida que represente destino sin respuesta (`1`): `false`. Error al iniciar el proceso, timeout, exceso de salida o fallo operativo inesperado: excepción interna que el resolver transforma en `INTERNAL_SERVER_ERROR`, sin convertirlo en `false`.
- El timeout se mantiene como error operativo, de acuerdo con CA-10/CA-16 y la decisión cerrada en spec.md.

### Validaciones Zod

Crear `src/graphql/validaciones/admin.ts` con esquemas estrictos y mensajes de dominio en castellano:

- `esquemaListarUsuarios`: `limit` entero de 1 a 50, default 20; `offset` entero no negativo, default 0.
- `esquemaCambiarRol`: ID numérico/cadena decimal, entero positivo hasta `2_147_483_647`; rol limitado al enum GraphQL `Rol`. Rechazar campos extra.
- `esquemaReportePorOrigen`: fechas ISO 8601 con zona horaria, opcionales; si ambas existen, exigir `desde < hasta`; origen opcional y restringido a los tres orígenes de catálogo; paginación con límites comunes. Rechazar fechas sin zona, valores inválidos y páginas fuera de rango.
- `esquemaProductosReporteOrigen`: `limit` y `offset` con los mismos límites; el filtro de fechas/origen se toma del padre validado y no del cliente en el campo anidado.
- `esquemaProbarConexion`: `host` enum exacto `127.0.0.1 | ::1`; no normalizar, resolver DNS ni aceptar variantes equivalentes.

Usar `validarEntrada` de `src/graphql/errores.ts` para que toda falla de esquema sea `BAD_USER_INPUT`. Reutilizar `esquemaIdPedido` sólo si su semántica y nombre resultan adecuados; preferir un esquema de ID administrativo propio si evita acoplar usuarios con pedidos.

### Loaders y contexto

Modificar `src/graphql/loaders.ts`:

- Agregar `productosPorOrigen`, un `DataLoader` creado por `crearLoaders()` para resolver en lote `ReporteOrigen.productos`.
- La clave incluye `desde`, `hasta`, origen del grupo, `limit` y `offset`; usar `cacheKeyFn` estable para claves objeto.
- Ejecutar una consulta SQL parametrizada agrupada para todas las claves recibidas, usando `VALUES`/CTE y `ROW_NUMBER()` por origen para aplicar la paginación de cada grupo en la misma lectura.
- Devolver una lista por clave, en el mismo orden que las claves de entrada, incluyendo listas vacías cuando no haya productos.
- Mantener los loaders de pedidos, mesas, ítems y productos existentes sin cambiar su alcance. No agregar loader de usuario: `Usuario` no tiene relaciones y el listado ya se obtiene paginado en una única consulta.

`src/graphql/contexto.ts` seguirá creando loaders nuevos por petición. No guardar DataLoaders en variables globales ni compartir caché entre sesiones.

### Errores y transacciones

- Mantener los códigos públicos definidos por 001: `BAD_USER_INPUT`, `NOT_FOUND`, `UNAUTHENTICATED`, `FORBIDDEN`, `TOO_MANY_REQUESTS` e `INTERNAL_SERVER_ERROR`.
- `NOT_FOUND` sólo para ID de usuario válido inexistente al cambiar rol. No convertir un ID mal formado en `NOT_FOUND`.
- No consultar datos de usuarios/reportes ni iniciar ping antes de autorizar.
- El servicio de cambio de rol conserva la serialización por usuario y revoca sesiones/CSRF luego de confirmar el cambio efectivo. Si la actualización falla, no revocar sesiones.
- Las mutaciones GraphQL quedan sujetas al control de origen y CSRF de `src/graphql/csrf.ts` antes de entrar al resolver. No agregar un token alternativo.
- Las excepciones de `pg`, `spawn` o del sistema se registran sólo en servidor con contexto mínimo; el cliente recibe `INTERNAL_SERVER_ERROR` genérico.

## Diseño de frontend

### Pantallas y operaciones nombradas

Todas las operaciones se envían por `POST /graphql`, con `operationName`, variables y selecciones mínimas. Las operaciones de esta tabla se definen en `src/public/js/admin.js` o en documentos separados dentro de `src/public/js/` si el tamaño lo justifica; no se concatenan valores de usuario al SDL.

| Pantalla | Operación GraphQL | Selección mínima | Comportamiento ante error |
|---|---|---|---|
| `admin.html` — usuarios | `UsuariosAdmin` | `usuarios(limit, offset) { id usuario nombre rol }` | Mostrar carga, vacío y error diferenciados. En error conservar filas, página y selección; no reemplazar por `[]`. Sesión vencida vuelve al ingreso. |
| `admin.html` — cambiar rol | `CambiarRolAdmin` | `cambiarRol(usuarioId, rol) { id usuario nombre rol }` | No confirmar optimistamente. Mantener selección ante error; actualizar la fila sólo con respuesta válida y avisar que la cuenta afectada debe volver a ingresar. |
| `admin.html` — resumen | `ResumenAdmin` | `resumenAdmin { facturado pedidosRegistrados ticketPromedio unidadesPorTipo { tipo unidades } masVendido { nombre unidades } }` | Conservar contenido anterior y filtros/estado al fallar; no mostrar cero como sustituto de error. Mostrar vacío sólo con el resultado válido definido en CA-5. |
| `admin.html` — reporte | `ReportePorOrigenAdmin` | `reportePorOrigen(desde, hasta, origen, limit, offset) { origen unidades facturado productos(limit, offset) { nombre unidades facturado } }` | Conservar fechas, origen y página; asociar `BAD_USER_INPUT` al filtro, mostrar error genérico ante fallo interno y no borrar el reporte anterior. |
| `admin.html` — conectividad | `ProbarConexionAdmin` | `probarConexion(host)` (Boolean) | Durante la solicitud: «Comprobando conectividad...». `true`: «Conectividad disponible». `false`: «Sin conectividad». Ante error GraphQL/transporte/timeout: mostrar error, nunca traducirlo a `false`. |
| `admin.html` — productos | `ProductosAdmin`, `TotalProductosAdmin`, `ProductoAdmin`, `CrearProductoAdmin`, `ActualizarProductoAdmin`, `DarDeBajaProductoAdmin` | Campos mínimos del formulario y tarjeta según 001: identidad, nombre, tipo, variedad, tamaño, gramos, descripción y datos de precio necesarios para editar/mostrar. | Mantener el formulario y los filtros ante error; actualizar listado/cache sólo tras éxito. La imagen continúa por REST. |
| `admin.html` — pedidos | `PedidosAdmin`, `CambiarEstadoPedidoAdmin` | `id estado creadoEn mesa { numero } cliente items { cantidad producto { nombre } } total` según la vista | Conservar tabla y selección ante error; mostrar mensajes por código y refrescar sólo después de una mutación confirmada. |
| `sitio` | Sin operaciones nuevas de 010. Continúa con `YoSesion`, `CambiarContrasenaPropia` y `Logout` de 001/009. | `yo { id usuario nombre rol }`; mutación de contraseña devuelve `Boolean`. | Se mantiene el flujo común de sesión y retorno al login tras cambio exitoso de contraseña. |
| `barra.html` | Ninguna operación nueva de 010. | Sin cambios. | Sin cambios; conserva contratos y permisos de 001/007. |

### Cambios de interfaz y cliente

- `src/public/admin.html`: conservar secciones y controles existentes; ajustar etiquetas/estados de conectividad y mensajes de carga/vacío/error sólo donde haga falta. No agregar pantallas nuevas fuera del alcance de la spec.
- `src/public/js/admin.js`: reemplazar las llamadas REST de usuarios, reportes, productos y pedidos por las operaciones nombradas. Consolidar el tratamiento de `errors[].extensions.code`, incluso cuando HTTP sea 200. Mantener el contexto de sesión para descartar respuestas tardías de una sesión anterior.
- `src/public/js/graphql.js`: mantener el transporte compartido; asegurar que los errores GraphQL se devuelvan al consumidor con código y mensaje, sin perder la diferencia entre fallo HTTP, error GraphQL y error de red. No realizar redirecciones ni mutaciones de estado de pantalla desde el transporte común.
- Renderizar todos los valores remotos con `textContent`/`createElement`, nunca con `innerHTML`.
- Las mutaciones incluyen el token CSRF vigente obtenido por el flujo común; si el token caduca, mostrar el error y permitir reintento sin borrar formulario/filtros.
- No mostrar resultados obsoletos como actuales. Mientras se refresca, conservar los datos previos y marcar la sección como cargando; sólo reemplazarlos al completar correctamente la operación.
- `POST /api/admin/imagenes` permanece REST, protegido por origen y CSRF, con sus límites y validación de archivo de 001/002.

## Archivos exactos previstos

### Crear

| Archivo | Contenido |
|---|---|
| `src/graphql/resolvers/admin.ts` | Resolvers raíz y anidado de administración, guardias ADMIN y delegación a servicios/loaders. |
| `src/graphql/validaciones/admin.ts` | Esquemas Zod de usuarios, rol, fechas, origen, paginación y host de conectividad. |
| `src/services/admin.service.ts` | Ejecución restringida de ping y normalización booleana/errores. |
| `tests/graphql/admin.validacion.test.ts` | Unitarios de todos los esquemas Zod y límites. |
| `tests/graphql/admin.service.test.ts` | Unitarios de reglas de servicio, lista blanca, resultado sin respuesta, timeout y errores de ejecución mediante proceso simulado. |
| `tests/graphql/admin.resolver.test.ts` | Pruebas `server.executeOperation` de raíces, campo anidado, roles, errores y ausencia de acceso a servicios al denegar. |
| `tests/graphql/admin.http.test.ts` | Pruebas HTTP GraphQL con Supertest: CSRF/origen, sesión, roles, revocación, códigos y ausencia de escrituras/ejecuciones ante rechazo. |
| `tests/graphql/admin.sin-n-mas-uno.postgres.test.ts` | Integración PostgreSQL para contar consultas reales del reporte y del detalle paginado por varios orígenes. |
| `tests/e2e/admin.spec.ts` | Recorridos Playwright del panel: login, usuarios/rol, resumen, filtros/reportes, conectividad, errores y conservación de pantalla. |

### Modificar

| Archivo | Cambio |
|---|---|
| `src/graphql/schema.graphql` | Completar las firmas y tipos administrativos ya aprobados en 001; no introducir una variante del contrato. |
| `src/graphql/generado/resolvers.ts` | Regenerar con `npm run codegen`; no editar manualmente. |
| `src/graphql/resolvers/index.ts` | Registrar `resolversAdmin` una sola vez y mantener la detección de campos raíz sin resolver/duplicados. |
| `src/graphql/loaders.ts` | Agregar `productosPorOrigen` por petición, con claves estables y batching. |
| `src/graphql/contexto.ts` | Sólo ajustar tipos si la nueva interfaz de loader lo requiere; mantener creación por petición. |
| `src/services/usuarios.service.ts` | Listado paginado y operación restringida de cambio de rol; reutilizar revocación de sesión/CSRF. |
| `src/services/reportes.service.ts` | Resumen correcto, exclusión de cancelados, filtro temporal, agrupación por origen y detalle con precio histórico. |
| `src/routes/admin.routes.ts` | Conservar únicamente `POST /api/admin/imagenes`; retirar el cambio personal de contraseña REST porque 001/009 lo exponen mediante `cambiarContrasenaPropia`, además de los handlers REST de usuarios/roles y prueba de conexión. No duplicar la lista blanca ni mantener un endpoint de ping alternativo. |
| `src/routes/reportes.routes.ts` | Retirar el router REST de reportes cuando el panel consuma GraphQL; no mantener dos implementaciones de agregaciones. |
| `src/app.ts` | Desmontar `reportesRoutes` y las rutas administrativas sustituidas; conservar salud y subida de imágenes. Las rutas REST generales de otras features quedan fuera del cambio de 010 y se retiran en sus respectivos bloques de migración. |
| `src/public/admin.html` | Ajustes mínimos de feedback, carga y estado de conectividad. |
| `src/public/js/admin.js` | Operaciones nombradas, variables, campos mínimos y manejo de errores/estado para todo el panel. |
| `src/public/js/graphql.js` | Normalización común del sobre GraphQL, códigos y errores de transporte. |
| `tests/reportes.test.ts` | Migrar los casos funcionales de reportes REST a GraphQL/Supertest en `tests/graphql/admin.http.test.ts`; eliminar la dependencia del endpoint retirado. |
| `tests/seguridad.test.ts` | Migrar los casos específicos de panel/administración (rol insuficiente, auto-cambio, inyección de comandos, inyección SQL del reporte y XSS del panel) a las nuevas operaciones GraphQL; conservar aquí los controles transversales TP4 que sigan siendo REST o de aplicación. |
| `tests/graphql/seguridad/` | Extender los casos existentes de V25–V32 para incluir operaciones administrativas y el campo `ReporteOrigen.productos`; no duplicar controles ya cubiertos. |
| `tests/e2e/servidor.ts` | Agregar resolvers de reset/seed exclusivos de E2E para usuarios, roles, pedidos, productos y reportes. Proteger el arranque con las comprobaciones de entorno existentes. |
| `tests/e2e/schema.graphql` | Declarar únicamente las mutaciones auxiliares de reset/seed de E2E; no incorporarlas al SDL de producción. |
| `tests/e2e/constantes.ts` | Agregar identificadores y credenciales de fixtures E2E deterministas, sin credenciales reales. |
| `scripts/check-security.ts` | Actualizar las rutas inspeccionadas por el checker para autorización y conectividad (ahora resolvers/servicio), sin debilitar ni borrar las reglas estáticas. Mantener la comprobación de subida donde permanezca. |
| `package.json` | Ajustar el conjunto de archivos ejecutados por `test:rest` si se retiran `reportes.test.ts` y rutas REST; asegurar que la cobertura migrada se ejecute desde `test:graphql` y `test:seguridad`. No agregar dependencias. |

### No modificar / no crear

- No modificar `docker/initdb/01-esquema.sql` ni crear migraciones: no hay entidades nuevas.
- No modificar `src/graphql/resolvers/auth.ts`, `src/middleware/sesion.ts`, `playwright.config.ts` ni el almacenamiento de sesión; la configuración E2E existente ya utiliza `origen_e2e_test`, host local y un worker, y la revocación existente se reutiliza.
- No modificar `src/public/js/barra.js`, `src/public/barra.html` ni agregar operaciones para la barra.
- No agregar pantallas de administración al sitio público.
- No crear una API REST paralela para usuarios, reportes o conectividad.
- No crear un servicio de permisos nuevo ni duplicar los límites de alias, profundidad, costo, batching o tamaño de body.

## Riesgos de seguridad y controles

### Riesgos propios de 010 y correcciones TP4

| Riesgo | Control de diseño | Evidencia de prueba |
|---|---|---|
| Escalada de privilegios / cambio de rol propio | `ADMIN` obligatorio en resolver; comparar actor autenticado con usuario objetivo; rol enum; rechazar antes de servicio. | `admin.resolver.test.ts`, `admin.http.test.ts`; migrar test TP4 de auto-asignación. |
| Enumeración/exposición de usuarios | Listado sólo ADMIN, campos públicos explícitos, paginación y ausencia de `password`; errores genéricos para fallos internos. | Roles en `executeOperation`; HTTP anónimo/roles; inspección de JSON sin hash. |
| Sesiones antiguas tras cambio de rol | Reutilizar serialización y revocación de sesiones y CSRF del servicio existente. | Dos sesiones simultáneas para el usuario afectado; verificar rechazo tras cambio y login posterior con nuevo rol. |
| Reportes sin autorización o fuga de tablas | Guardia en `Query.resumenAdmin`, `Query.reportePorOrigen` y `ReporteOrigen.productos`; SQL parametrizado y proyecciones agregadas. | Todos los roles; payloads SQL en origen; verificar que no aparecen usuarios, hashes ni filas fuera del reporte. |
| Inyección SQL por filtros/fechas/origen | Zod estricto y parámetros `$1...$n`; no concatenar valores. | Unitarios de Zod, Supertest con payloads SQL, revisión del checker estático. |
| Inyección de comandos / SSRF | Sólo `127.0.0.1` y `::1`; `spawn` con argumentos constantes, `shell:false`, timeout y salida acotada; no exponer stdout/stderr/comando. | Host válido/no válido, cadenas con `;`, `&&`, espacios y DNS; simulación de ping sin respuesta y timeout. |
| CSRF en mutaciones administrativas | Plugin común valida origen y token antes de resolver. | HTTP sin token, token incorrecto, origen rechazado y token vigente. No debe haber cambio de rol ni ejecución de ping. |
| XSS almacenado/reflejado | `textContent` y nodos DOM; nunca interpolar contenido de usuario en HTML. | Test estático del panel y E2E con nombre de usuario malicioso. |
| Pérdida de estado ante errores | El frontend no borra ni confirma estado hasta respuesta válida; errores GraphQL se leen aunque HTTP sea 200. | E2E con error de validación, forbidden, rate limit y fallo de transporte. |
| Datos de ventas incorrectos | Excluir cancelados donde corresponda; usar precio unitario histórico; rango semiabierto y zona horaria. | Fixtures con cancelados, extremos exactos y precios históricos distintos del catálogo. |

### Fallas 25–32

| Control | Aplicación en 010 | Estrategia de regresión |
|---|---|---|
| V25 — Introspección | No alterar la política global de producción. Las operaciones admin legítimas siguen funcionando sin habilitar introspección. | Ampliar `tests/graphql/seguridad/introspeccion.test.ts`: introspección rechazada en producción y query administrativa válida en contexto de test/rol ADMIN. |
| V26 — Alias y login | No crear rate limit paralelo. Las operaciones administrativas cuentan dentro del presupuesto global de alias; login conserva el limitador de 009/026. | `tests/graphql/seguridad/` y pruebas de login existentes; exceso de alias antes de ejecutar servicio. |
| V27 — Profundidad | `ReporteOrigen.productos` agrega un nivel de relación, sin superar profundidad 6 en las consultas válidas del panel. | Ampliar `tests/graphql/seguridad/profundidad.test.ts` con reporte válido y consulta anidada por encima del máximo; comprobar cero accesos SQL en rechazo. |
| V28 — Costo y paginación | Todas las listas de usuarios y productos de reporte respetan 1–50, default 20; los campos de detalle se contabilizan en el presupuesto. | Ampliar `tests/graphql/seguridad/complejidad.test.ts` y tests Zod para límites 0, 1, 50, 51 y offset negativo. |
| V29 — Batching HTTP | Sin cambios en la configuración global `allowBatchedHttpRequests: false`. | Ampliar `tests/graphql/seguridad/batching.test.ts` con una operación administrativa en un arreglo; verificar HTTP 400 y cero resolvers. |
| V30 — Autorización por campo | Guardia adicional en `ReporteOrigen.productos`; las raíces administrativas exigen ADMIN. No agregar guardias globales a `Usuario`, que también sirve a `yo`/`login`. | `admin.resolver.test.ts` y `tests/graphql/seguridad/` con todos los roles; comprobar no invocación de loader/servicio cuando se deniega. |
| V31 — Sugerencias | No exponer campos/tipos del SDL en errores de validación en producción. | Ampliar `tests/graphql/seguridad/sugerencias.test.ts` con typo en `reportePorOrigen` y `usuarios`. |
| V32 — Tamaño del body | Mantener parser GraphQL de 100 KiB y la excepción REST de imagen hasta 512 KiB decodificados. | Ampliar `tests/graphql/seguridad/tamano-body.test.ts` con operación admin mayor a 100 KiB y comprobar que el resolver no se ejecuta; conservar prueba de imagen. |

Las restantes correcciones TP4 de SQL injection general, XSS, CSRF, validación, upload, hashing, cookie, SID, expiración, logout, headers y errores siguen siendo parte de `npm run test:seguridad` aunque no todas pertenezcan a 010. No se eliminan pruebas transversales para hacer pasar la migración.

## Estrategia de pruebas

### Unitarias — Vitest

- `admin.validacion.test.ts`: valores válidos y límites de cada esquema; IDs mal formados; roles no enumerados; fechas sin zona, rango invertido, orígenes no admitidos y hosts no permitidos.
- `admin.service.test.ts`: lista blanca exacta; `true` ante código 0; `false` ante código 1; `INTERNAL_SERVER_ERROR` ante timeout, error de spawn y salida excedida; comprobar que no se devuelve el comando ni salida.
- Pruebas de `usuarios.service.ts`: paginación/orden, campos públicos, cambio de rol efectivo, rol sin cambios, usuario inexistente y revocación de sesiones/CSRF.
- Pruebas de `reportes.service.ts`: cálculo de importes, exclusión de cancelados, conteo de registrados, promedio fraccionario, producto más vendido, origen `Sin origen`, fechas `[desde, hasta)` y precios históricos.

### Resolvers — `server.executeOperation`

- `admin.resolver.test.ts` prueba cada raíz con contexto `null`, `CLIENTE`, `BARISTA`, `MOZO` y `ADMIN`.
- Anónimo recibe `UNAUTHENTICATED`; los cuatro roles no ADMIN reciben `FORBIDDEN`; ADMIN obtiene datos.
- Comprobar que `Query.usuarios`, `resumenAdmin` y `reportePorOrigen` no llaman al servicio cuando se deniega.
- Ejecutar una query que resuelva `ReporteOrigen.productos` con padre válido y otro contexto; verificar la guardia del campo anidado, no sólo la de raíz.
- Probar auto-cambio de rol, cambio de otro usuario, ID inválido, usuario inexistente y revocación.
- Comprobar que un fallo de servicio se formatea como `INTERNAL_SERVER_ERROR` genérico y que el resto de los datos/errores conservan los códigos acordados.

### Integración HTTP — Supertest y PostgreSQL

- En `admin.http.test.ts`, usar la app GraphQL real y PostgreSQL local dedicado de integración, separado de desarrollo y E2E.
- Verificar `POST /graphql`, sesión real, cookies, origen, token CSRF y las respuestas GraphQL aun cuando HTTP sea 200.
- Comprobar que sin sesión, sin rol, con CSRF inválido o con destino no permitido no hay mutación de base ni ejecución de proceso.
- Probar cambio de rol con dos sesiones activas del usuario objetivo; tras el cambio, ambas sesiones anteriores y sus tokens CSRF quedan invalidados.
- Probar reportes contra fixtures aisladas: pedido cancelado, fechas en ambos extremos, origen con y sin variedad, producto dado de baja y precio histórico distinto del actual.
- Payloads de inyección SQL deben tratarse como valores inválidos o filtros literales; no pueden ampliar resultados ni leer tablas ajenas.

### Medición SQL N+1

- En `admin.sin-n-mas-uno.postgres.test.ts`, instrumentar el `db.query` real con el patrón de `tests/helpers/conteo-sql.ts` o un contador equivalente inyectado.
- Medir un reporte con varios orígenes y el detalle `productos` de varios grupos en una sola operación GraphQL. Preparar las fixtures antes de reiniciar el contador.
- Verificar que el loader ejecuta una consulta agrupada por lote, no una consulta por grupo/origen, y que los resultados, orden y paginación coinciden con el caso esperado.
- Ejecutar una segunda petición y comprobar que no comparte la caché del loader de la primera.
- Registrar cantidad de SELECT por tabla y consultas observadas; no fijar un número teórico antes de medir el SQL real.

### Seguridad — `npm run test:seguridad`

- Ejecutar íntegramente el comando existente; no reemplazarlo por un subconjunto reducido.
- Migrar las pruebas TP4 específicas de administración a las operaciones GraphQL, manteniendo el resto de los controles transversales.
- Ampliar los tests V25–V32 existentes con consultas administrativas, sin duplicar tests ya cubiertos por 002/026–032.
- Ejecutar también `npm run check:security`; actualizar el checker para que inspeccione `src/graphql/resolvers/admin.ts` y `src/services/admin.service.ts` en lugar de depender de que las guardias y `spawn` permanezcan dentro de `src/routes/admin.routes.ts`.
- No aceptar como corrección eliminar los patrones de prueba, marcar controles como no críticos ni excluir archivos del checker.

### E2E — Playwright

- Agregar `tests/e2e/admin.spec.ts` contra el servidor real iniciado por `playwright.config.ts` y la base independiente `origen_e2e_test`.
- Usar las mutaciones `resetear` y `sembrar` ya restringidas al SDL y servidor E2E; ampliar su limpieza/inserción para que cada test sea repetible y no toque desarrollo/producción.
- Sembrar un ADMIN, usuarios de los cuatro roles, productos de varios orígenes y pedidos conocidos, incluido uno cancelado y precios históricos.
- Recorrido principal: iniciar sesión como ADMIN, consultar usuarios, cambiar el rol de otra cuenta, verificar mensaje de reingreso, abrir resumen, filtrar reporte, abrir detalle por origen y ejecutar conectividad con destino permitido.
- Recorridos de rechazo: acceso con rol no ADMIN, auto-cambio, destino inválido, error de reporte y sesión vencida. Comprobar que filtros, selección y contenido previo se conservan.
- Verificar que el navegador no muestra salida de ping, SQL, stack ni detalles internos; inspeccionar que los datos remotos se insertan como texto.
- `resetear`/`sembrar` no se declaran en `src/graphql/schema.graphql` ni se registran en producción.

### Comandos de verificación

1. `npm run codegen` si se modifica el SDL ejecutable.
2. `npm run typecheck`.
3. `npm test` (GraphQL y REST residual migrado).
4. `npm run test:seguridad`.
5. `npm run check:security`.
6. `npm run test:e2e` con PostgreSQL E2E preparado.

Las pruebas se ejecutan desde el host según 001; Docker Compose se utiliza para comprobar el arranque de la aplicación y la base de desarrollo, no como base compartida de las suites automatizadas.

## Secuencia técnica de integración

1. Confirmar que la rama parte de los contratos aprobados 001/002/009 y revisar que no haya cambios concurrentes en `schema.graphql`, `loaders.ts`, `graphql.js` o `admin.js`.
2. Completar el SDL ejecutable con el contrato aprobado en 001 y regenerar tipos. No cambiar firmas ni permisos de la spec.
3. Implementar Zod y pruebas unitarias de validaciones/servicios antes de conectar los resolvers.
4. Implementar servicios de usuarios y reportes, y extraer el servicio de conectividad con lista blanca exacta.
5. Implementar el módulo de resolvers, guardias raíz/anidadas y DataLoader por petición.
6. Migrar el panel a operaciones GraphQL y retirar las rutas REST sustituidas; conservar la subida de imágenes.
7. Migrar los tests funcionales y de seguridad del TP4 afectados; ampliar V25–V32 y el checker.
8. Agregar la medición SQL y los recorridos E2E con reset/seed exclusivos de test.
9. Ejecutar las verificaciones completas, registrar evidencia RED/GREEN por CA y preparar PR para revisión cruzada.

## Complejidad y decisiones cerradas

La solución se limita a un módulo de resolvers, un módulo de validaciones, un servicio de conectividad y extensiones acotadas de los servicios/loaders existentes. No se introduce arquitectura de repositorios nueva, ORM, dependencia adicional, tabla nueva ni API REST paralela.

Decisiones de diseño adoptadas para este plan:

- **SDL**: reutilizar exactamente el contrato aprobado en 001; completar el SDL ejecutable que falta en el checkout y regenerar Codegen.
- **Persistencia**: no hay migración de esquema; los reportes consultan pedidos/ítems existentes y sus precios históricos.
- **Autorización**: guardia ADMIN en las tres raíces administrativas, guardia repetida en `ReporteOrigen.productos`; no guardia global en `Usuario` por su uso en sesión/login.
- **Revocación**: reutilizar `serializarPorUsuario`, `revocarSesionesUsuario` y `revocarCsrfSesion`; sólo tras un cambio efectivo de rol.
- **Conectividad**: `127.0.0.1` y `::1`; `spawn` con argumentos separados, `shell:false`, timeout de 5 s y salida acotada; código 0 es `true`, falta de respuesta (código 1) es `false`, timeout/fallo de proceso es error interno.
- **Reportes**: rango `[desde, hasta)`, UTC ISO 8601, precios históricos y exclusión de cancelados en métricas de venta.
- **Frontend**: sólo `admin.html` cambia de flujo de negocio; `sitio` conserva 001/009 y `barra.html` no cambia.
- **REST residual**: conservar healthcheck y subida de imágenes; retirar rutas administrativas/reportes que dupliquen operaciones GraphQL.
- **Pruebas**: PostgreSQL local independiente para integración y E2E; los auxiliares `resetear`/`sembrar` existen sólo en el servidor E2E.

No quedan decisiones de diseño pendientes para iniciar el plan de implementación. La aprobación de la spec y este plan por otro integrante sigue siendo un gate de proceso, no una decisión técnica abierta.

## Complejidad y excepciones a la constitución

No se registran excepciones. La arquitectura existente (Apollo + servicios + DataLoader + Zod) cubre el alcance sin añadir capas o dependencias. La única complejidad adicional es el loader agrupado para `ReporteOrigen.productos`, justificado por la relación anidada paginada y la necesidad de evitar N+1.
