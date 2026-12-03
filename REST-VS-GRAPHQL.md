# REST vs. GraphQL — Cafetería Origen

**Estado** — BORRADOR — NO APROBADO.

La línea de base REST está documentada con los valores registrados por el equipo en DevTools y su captura original. La comparación con GraphQL sigue pendiente.

## Comparación del proyecto

### Arquitectura REST existente

Express sirve el sitio y el panel, y monta rutas por recurso bajo `/api`. Por ejemplo, `GET /api/pedidos` lista pedidos, `POST /api/pedidos` crea uno y `PATCH /api/pedidos/:id/estado` cambia su estado. Las rutas reciben los datos, delegan en los servicios de dominio y responden en JSON con códigos HTTP. Los servicios calculan precios y totales y acceden a PostgreSQL mediante el pool de `pg`. [Configuración de Express](src/app.ts) · [Rutas de pedidos](src/routes/pedidos.routes.ts) · [Servicio de pedidos](src/services/pedidos.service.ts) · [Acceso a PostgreSQL](src/db.ts)

El login crea una sesión en el servidor y envía la cookie `sid` con `HttpOnly` y `SameSite=Lax`. El atributo `Secure` se activa en producción. Las rutas administrativas comprueban la sesión y sus permisos. Las escrituras aplican la validación de origen y el token CSRF según la ruta. [Login y logout](src/routes/auth.routes.ts) · [Cookie y sesión](src/middleware/sesion.ts) · [Guardias administrativas](src/routes/admin.routes.ts) · [CSRF](src/middleware/csrf.ts)

### Caché HTTP

Una respuesta a `GET` puede reutilizarse según su política de caché. `Cache-Control` permite definir la vigencia o exigir validación. Una petición con `If-None-Match` puede revalidar una representación que tenga `ETag`. Si la representación coincide con el validador, el servidor puede responder `304 Not Modified` y el cliente reutiliza el cuerpo almacenado. [RFC 9111](https://www.rfc-editor.org/rfc/rfc9111.html#section-4.3)

En Cafetería Origen, `GET /api/csrf-token` fija `Cache-Control: no-store`. El cliente del panel también pide `/api/auth/yo` y el token con `cache: 'no-store'`. Los archivos del sitio y de `/uploads` usan `express.static`. La lista de pedidos usa `res.json` con la configuración predeterminada de Express, que genera un `ETag` débil para respuestas dinámicas con cuerpo. Esto surge del código de la app y de la versión de Express registrada en el lockfile. La medición de DevTools se hizo con caché deshabilitada y el registro de resultados se limita a las métricas de Network. [CSRF](src/middleware/csrf.ts#L140-L145) · [Cliente del panel](src/public/js/admin.js) · [Express y rutas](src/app.ts) · [Lockfile](package-lock.json) · [Configuración predeterminada de Express](https://github.com/expressjs/express/blob/v4.22.3/lib/application.js#L73-L81) · [Emisión de la respuesta](https://github.com/expressjs/express/blob/v4.22.3/lib/response.js#L167-L204)

### Códigos de estado y errores

| HTTP | Caso en el código REST |
|---|---|
| `200` | Consulta exitosa de la lista de pedidos. [Ruta de pedidos](src/routes/pedidos.routes.ts#L36-L43) |
| `201` | Creación exitosa de un pedido o una reseña. [Pedidos](src/routes/pedidos.routes.ts#L18-L24) · [Reseñas](src/routes/comentarios.routes.ts#L24-L32) |
| `400` | Entrada inválida, por ejemplo un login sin usuario o contraseña. [Login](src/routes/auth.routes.ts#L45-L55) |
| `401` | Credenciales rechazadas o solicitud a `/api/auth/yo` sin sesión válida. [Autenticación](src/routes/auth.routes.ts) |
| `403` | Sesión válida con rol insuficiente para una ruta protegida. También se usa ante el rechazo de origen o token CSRF. [Autorización](src/middleware/auth.ts#L27-L37) · [CSRF](src/middleware/csrf.ts) |
| `404` | Pedido o producto inexistente con ID válido. [Pedidos](src/routes/pedidos.routes.ts#L48-L56) · [Productos](src/routes/productos.routes.ts#L53-L63) |
| `409` | Alta de un producto con nombre duplicado. [Administración](src/routes/admin.routes.ts#L119-L129) |
| `413` / `415` | Imagen por encima del límite / formato no admitido o contenido incompatible. [Subida](src/routes/admin.routes.ts#L429-L456) |
| `429` | El limitador de login rechaza un nuevo intento. [Login](src/routes/auth.routes.ts#L9-L22) |
| `500` | Un error inesperado llega al manejador común, que devuelve `{ "error": "Error interno." }`. [Manejador de errores](src/middleware/errores.ts#L18-L38) |

En el contrato GraphQL propuesto, un error de ejecución puede llegar con HTTP `200`. El cliente consulta `errors[]` y lee `extensions.code`, por ejemplo `NOT_FOUND` junto con `data.pedido: null`. La comprobación de las respuestas equivalentes queda para la implementación. [Contratos comunes 001](specs/001-contratos-comunes/spec.md#errores-públicos)

### Subida de archivos

El panel envía `POST /api/admin/subir-archivo` con JSON `{ nombre, contenidoBase64 }`. La ruta exige sesión de administrador, origen permitido y token CSRF. Valida el nombre, el base64 y la estructura binaria de PNG, JPEG o WebP según la extensión. El límite de la imagen decodificada es **512 KiB** y el parser JSON global usa `limit: '1mb'`. El servidor guarda la imagen en el directorio de subidas con un nombre generado y devuelve HTTP `200` con `mensaje`, `url` y `bytes`. [Cliente del panel](src/public/js/admin.js#L392-L419) · [Validaciones y respuesta de la subida](src/routes/admin.routes.ts#L421-L473) · [Parser y servicio de imágenes](src/app.ts#L48-L52)

La consigna mantiene la subida de imágenes como excepción REST durante la migración, en `POST /api/admin/imagenes` y con las validaciones del TP4. El transporte y la verificación de la ruta prevista están en 002. [Consigna del TP Final](TP_final_GraphQL.pdf#page=2) · [Especificación 002](specs/002-endpoint/spec.md)

## Peticiones de la pantalla de pedidos

### Medición REST del 1 de diciembre de 2026

El equipo midió el backend REST del TP4 en `http://localhost:8080`, con Docker Compose y PostgreSQL. Usó Chrome DevTools con emulación de iPhone 16 Pro Max (440 × 956), en la vista **Pedidos** del panel y con cinco pedidos de prueba existentes.

1. Iniciar sesión como administrador y abrir **Pedidos**.
2. En **Network**, elegir **Fetch/XHR**, activar **Disable cache** y dejar **No throttling**.
3. Limpiar el registro de Network y pulsar **Actualizar** una vez.
4. Registrar los códigos HTTP, los totales de Network y los valores de la fila `GET /api/pedidos`.

| Métrica | Resultado observado |
|---|---|
| Cantidad de pedidos | 5 |
| Solicitudes Fetch/XHR | 9 |
| Solicitudes exitosas | 9 de 9 |
| Códigos HTTP | `200` en todas |
| Total transferido (`Transferred`) | 14,2 KB |
| Tamaño de recursos (`Resources`) | 6,9 KB |
| Solicitudes de lista de pedidos | 1 |
| Tamaño mostrado de `GET /api/pedidos` | 1,4 KB |
| Duración mostrada de `GET /api/pedidos` | 7 ms |
| Caché | Deshabilitada |
| Limitación de red | Ninguna |

Los dos totales corresponden a los indicadores separados de transferencia y recursos cargados de DevTools. Los **7 ms** corresponden a la fila de `GET /api/pedidos`. La duración de la actualización completa y la carga de página quedan fuera del registro. [Referencia de Chrome DevTools](https://developer.chrome.com/docs/devtools/network/reference#load)

La captura muestra la vista **Pedidos** y los valores registrados en **Network**. [Captura original de Network](docs/evidencias/rest/panel-pedidos-network.png)

### Solicitudes observadas e interpretación

Las nueve solicitudes, en orden aproximado de la medición, respondieron con HTTP `200`.

1. `GET /api/reportes/facturacion`
2. `GET /api/pedidos`
3. `GET /api/productos`
4. `GET /api/reportes/facturacion`
5. `GET /api/admin/usuarios`
6. `GET /api/reportes/mas-vendido`
7. `GET /api/reportes/ticket-promedio`
8. `GET /api/reportes/cantidad-vendida`
9. `GET /api/reportes/mas-vendido`

**Actualizar** llama a `cargarTodo()` con cualquier pestaña visible. `cargarResumen()` y `cargarReportes()` hacen tres lecturas cada una y ambas piden facturación y producto más vendido. Pedidos, Productos y Usuarios hacen una cada una. La única consulta `GET /api/pedidos` alimenta la tabla de Pedidos y la de pedidos recientes del Resumen. Las lecturas repetidas corresponden a la actualización general. [Botón Actualizar](src/public/js/admin.js#L562) · [Carga general](src/public/js/admin.js#L220-L226) · [Resumen](src/public/js/admin.js#L242-L267) · [Pedidos](src/public/js/admin.js#L300-L307) · [Reportes](src/public/js/admin.js#L426-L441)

## Medición equivalente en GraphQL

GraphQL permite reunir lecturas relacionadas en una operación. Para evaluar el efecto, repetir la medición con datos, sesión, emulación y caché equivalentes. Comparar la lista aislada de pedidos con la operación que presenta esa misma lista. Medir aparte la actualización completa del panel con las mismas secciones y datos. Registrar la revisión de código y adjuntar la captura de la segunda medición.

| Alcance | Solicitudes GraphQL | Transferido | Recursos | Duración |
|---|---|---|---|---|
| Consulta aislada de pedidos | Pendiente | Pendiente | Pendiente | Pendiente |
| Actualización completa del panel | Pendiente | Pendiente | Pendiente | Pendiente |

Para comparar la duración de la actualización completa, registrar esa misma magnitud en ambas versiones. Reservar las diferencias observadas, las ventajas y las desventajas para cuando estén las dos mediciones comparables.

## Conclusión

Pendiente de interpretar los resultados de ambos recorridos y sus diferencias de caché, errores, subida y peticiones.
