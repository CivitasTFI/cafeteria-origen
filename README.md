# ☕ Cafetería Origen — TP Final de Programación IV

El TP Final migra a GraphQL la API de una cafetería de especialidad. [Consigna](TP_final_GraphQL.pdf)

## Estado de la migración

Las specs **002, 003, 004, 005, 006, 007, 025, 029, 031 y 032** están implementadas (con **007-cola** lista para integrar en `develop`). `POST /graphql` sirve el catálogo público, los precios, la creación y el seguimiento de pedidos, la cola de barra (`Query.pedidos`, `Mesa.pedidos`, `Mutation.cambiarEstadoPedido`) con los controles de introspección, batching, permisos por campo/rol, sugerencias de validación y tamaño del cuerpo. Salud y subida de imágenes conservan sus rutas REST. [PRs y evidencia de integración](docs/PLAN-TP-FINAL.md#integración-del-bloque-de-homero)

Las demás operaciones GraphQL avanzan por módulo. El sitio ya usa el cliente GraphQL compartido (`src/public/js/graphql.js`) en `/barra.html` y en la cola de pedidos listos de `/admin.html`, mientras el resto del panel administrativo continúa migrando por módulo. El equipo usa Spec Kit para definir y revisar los contratos de cada módulo. [Plan general](docs/PLAN-TP-FINAL.md) · [Contrato transversal 001 aprobado](specs/001-contratos-comunes/spec.md)

Para la entrega quedan pendientes los módulos restantes de migración, el recorrido E2E de checkout desde el sitio, la validación integral final y la documentación de cierre, incluida la comparación REST–GraphQL con DevTools. La cola de la barra y su recorrido E2E (`tests/e2e/barra.spec.ts`) ya están implementados y pasando. [Checklist de entregables](docs/ENTREGABLES.md)

---

[Video explicando la spec, tests, implementación de profundidad y error y solución tras integración de complejidad](https://drive.google.com/file/d/176vMEQQicXztYLjT6Iz6l29-jJmpJdvz/view?usp=sharing)

---

## 1. Levantar Cafetería Origen en desarrollo

Para iniciar, necesitás **Docker Desktop** en ejecución o Docker Engine con el complemento `docker compose`, además de un puerto HTTP local disponible. Ejecutá los comandos desde la raíz del repositorio.

1. Si todavía no existe `.env`, copiá `.env.example` a `.env`.
2. Completá `POSTGRES_PASSWORD` para administrar PostgreSQL, `DB_PASSWORD` para el rol de aplicación `origen_app` y `ADMIN_PASSWORD` para entrar al panel como `admin`. Usá valores privados, aleatorios y distintos. El administrador inicial necesita al menos 12 caracteres y como máximo 72 bytes UTF-8.
3. Si el puerto 8080 está ocupado, configurá `APP_PORT` en `.env`. Compose calcula `APP_ORIGIN` como `http://localhost:<APP_PORT>`. Si abrís la aplicación con otro host, esquema o puerto, poné el origen exacto del navegador, sin barra final (por ejemplo `http://127.0.0.1:8090`).
4. Iniciá los servicios y comprobá su estado.

```bash
docker compose up -d --build
docker compose ps
```

| Qué | Dónde con el puerto predeterminado |
|---|---|
| Sitio web | http://localhost:8080 |
| Cola de la barra | http://localhost:8080/barra.html |
| Panel de administración | http://localhost:8080/admin.html |
| GraphQL | `POST http://localhost:8080/graphql` |
| API REST | http://localhost:8080/api |
| Healthcheck | http://localhost:8080/api/salud |

Compose publica HTTP en `127.0.0.1` y mantiene PostgreSQL sin puerto publicado. En un **volumen nuevo**, PostgreSQL crea el esquema y el rol `origen_app` con autenticación SCRAM-SHA-256 y permisos limitados. La aplicación usa ese rol y carga el catálogo y los usuarios iniciales. Abrí el catálogo y probá el login para comprobar que la carga terminó.

En un **volumen existente**, los scripts de inicio de PostgreSQL no se vuelven a ejecutar. Cambiar `.env` tampoco cambia las claves de PostgreSQL ni de usuarios ya guardados. Conservá las credenciales de esa instalación y usá un entorno separado para probar una inicialización nueva. Los nombres de contenedor `origen_app` y `origen_db` y la red `red_origen` deben estar disponibles para el arranque estándar.

La aplicación corre como usuario `node` y guarda imágenes en el volumen `archivos_origen`. Si necesitás seguir utilizando un directorio de imágenes de una instalación anterior, configurá `UPLOADS_STORAGE=./uploads` y verificá que el usuario del contenedor tenga lectura del directorio y escritura para nuevas subidas. Se conservan los archivos del directorio anterior.

```bash
docker compose logs app
docker compose stop
```

En desarrollo, `src`, `tests` y `scripts` se montan desde el checkout. Usá `docker compose restart app` tras editar código y `docker compose up -d --build` si cambian la imagen o sus dependencias. `docker compose down` retira los contenedores y la red y conserva los volúmenes.

El Compose del repositorio fija `NODE_ENV=development` y publica sólo en loopback. El perfil local admite introspección por POST y conserva los diagnósticos de validación. Con `NODE_ENV=production` el servidor rechaza la introspección, usa mensajes públicos genéricos para validación y selección de operación, y marca `sid` y `csrf_ctx` como `Secure`. Para usar ese perfil desde un navegador, configurá HTTPS y el `APP_ORIGIN` exacto. La página interactiva de Apollo está deshabilitada en ambos perfiles.

### Verificar

Las pruebas se ejecutan desde la máquina y usan PostgreSQL local dedicado a tests; no dependen de la base ni de los contenedores de desarrollo. Prepará esa base siguiendo «Reproducir las pruebas con PostgreSQL local» antes de ejecutar `npm test` o `npm run test:seguridad`. No ejecutes estas suites contra la base persistente de desarrollo. `npm run typecheck` y `npm run check:security` también se pueden ejecutar desde la raíz del repositorio. El checker devuelve `1` si falla un control crítico.

```powershell
npm test
npm run test:seguridad
npm run check:security
npm run typecheck
```

`npm run test:compose` sigue comprobando por separado que Docker Compose pueda construir y levantar la aplicación; no ejecuta las suites funcionales sobre una base de test en Docker.

### Verificar la infraestructura GraphQL

La consulta inicial recibe `{"query":"query ObtenerCsrf { csrfToken }"}` por `POST /graphql` con `Content-Type: application/json`. Con Node.js 22.18 o posterior, Codegen, el chequeo de tipos y la prueba de contrato SDL se ejecutan sin PostgreSQL. La suite completa `test:graphql` también incluye pruebas HTTP que requieren la base local de pruebas.

```bash
npm ci
npm run codegen
npm run typecheck
npm run test:graphql -- tests/graphql/contrato-base.test.ts
```

`POST /graphql` expone `productos(filtro, limit, offset)`, `producto(id)` y `totalProductos(filtro)` sin sesión. Las lecturas muestran sólo productos activos. `producto` devuelve `null` para un ID válido que no existe o está inactivo. Los filtros por `tipo`, `origen`, `texto` y `precioMax` se combinan antes de paginar. `limit` vale 20 por defecto y admite hasta 50. `totalProductos` cuenta todas las coincidencias y `precioMax` usa el mismo importe validado que `Producto.precio: Int!`. [SDL](src/graphql/schema.graphql) · [Contrato de catálogo](specs/003-catalogo/spec.md) · [Integración de precio](specs/004-precio/tasks.md#integración-con-el-catálogo-público).

Enviá el documento como `query` y los valores como `variables` en el objeto JSON. Para obtener una página y su total, usá `Carta`.

```graphql
query Carta($filtro: FiltroProductos, $limit: Int, $offset: Int) {
  productos(filtro: $filtro, limit: $limit, offset: $offset) { id nombre tipo precio }
  totalProductos(filtro: $filtro)
}
```

```json
{"filtro":{"tipo":"EXPRESO","origen":"Colombia","precioMax":7360},"limit":20,"offset":0}
```

Para el detalle, pasá en `variables.id` uno de los IDs que devolvió `Carta`.

```graphql
query Detalle($id: ID!) {
  producto(id: $id) { id nombre descripcion precio variedad { nombre descripcion } }
}
```

```json
{"id":"5"}
```

### Reproducir las pruebas con PostgreSQL local

Las pruebas con persistencia corren en el host contra PostgreSQL local y usan bases separadas de `origen`, la base de desarrollo de Docker Compose. Las bases `origen_test`, `origen_catalogo_test` y `origen_e2e_test` deben estar creadas y preparadas con el esquema, la migración, los permisos y las fixtures de `tests/postgres/`. No se borran ni recrean al ejecutar las pruebas.

Para configurar las credenciales una sola vez, copiá el ejemplo y abrí el archivo local:

```powershell
Copy-Item .env.test.local.example .env.test.local
code .env.test.local
```

Reemplazá los valores de ejemplo de `DB_PASSWORD`, `ORIGEN_TEST_DB_PASSWORD` y `ORIGEN_CATALOGO_TEST_PASSWORD` por la misma contraseña que asignaste a `origen_app`. `ADMIN_PASSWORD` es una contraseña descartable para inicializar el usuario administrador de las pruebas REST en `origen_test`; debe tener al menos 12 caracteres y no más de 72 bytes UTF-8. `E2E_ADMIN_PASSWORD` es otra clave local, sólo para el usuario administrador de la base E2E. Ninguna de estas contraseñas de aplicación es la contraseña administrativa de PostgreSQL. El archivo `.env.test.local` está excluido de Git; no compartas ni subas sus credenciales. Una vez guardado, ejecutá las pruebas sin volver a ingresarlas:

```powershell
npm test
npm run test:seguridad
npm run test:e2e
```

Los comandos de pruebas cargan `.env.test.local` automáticamente usando el soporte de Node.js. `npm test` apunta a `origen_test`; la integración PostgreSQL del catálogo apunta a `origen_catalogo_test`. Playwright inicia la app en loopback y la conecta exclusivamente a `origen_e2e_test`. La variable `E2E_ADMIN_PASSWORD` del archivo local sólo configura la cuenta descartable de esa base E2E.

La suite E2E comprueba la página principal, el healthcheck y el recorrido de preparación de un pedido por un barista en `/barra.html` hasta `LISTO`. Los 3 tests E2E actuales pasan contra la base local de pruebas; el recorrido de checkout se asignará a su funcionalidad responsable. El servidor E2E se ejecuta en loopback, usa sólo `origen_e2e_test` y agrega `resetearE2E`/`sembrarPedidoBarraE2E` únicamente a su SDL de pruebas. Los informes se generan en `playwright-report/` y los artefactos de fallo en `test-results/`; ambos directorios están ignorados por Git. Instalá Chromium una vez para la versión fijada de Playwright:

```powershell
npx playwright install chromium
```

Para repetir sólo la integración PostgreSQL del catálogo:

```powershell
npm run test:graphql -- tests/graphql/catalogo.test.ts tests/graphql/catalogo-postgres.test.ts tests/graphql/precio.test.ts
```

`npm run test:compose` verifica el lockfile y el arranque en proyectos temporales con Docker local. Revisá `docker compose version`. La prueba usa una versión de Compose que entienda `!override` y `!reset` y arranca con un puerto libre en loopback. `npm run test:graphql -- tests/graphql/contrato-base.test.ts` genera los tipos en un directorio temporal y los compara con la copia del checkout. [Evidencia de ejecución](specs/002-endpoint/tasks.md)

---

## 2. Usuarios de práctica

En una instalación normal se crea únicamente `admin` con `ADMIN_PASSWORD`. Para activar la demo local, configurá `DEMO_MODE=true` y completá `DEMO_PASSWORD` con otra clave privada que respete los mismos límites. La demo agrega `valentina` como administradora con `ADMIN_PASSWORD` y los perfiles `barista`, `mozo` y `cliente` con `DEMO_PASSWORD`. Estas variables se usan al crear cada cuenta: cambiar sus valores conserva las contraseñas de las cuentas ya existentes. Desactivar el modo demo evita crear nuevos usuarios de demo.

Las contraseñas se guardan como hashes bcrypt. Mantené `.env` fuera de Git.

---

## 3. Estructura

```
cafeteria-origen/
├── docker-compose.yml          # app + base de datos, red propia (10.89.0.0/24)
├── Dockerfile
├── tsconfig.json               # configuración de TypeScript
├── docker/initdb/              # esquema SQL + usuario de mínimos privilegios
├── src/
│   ├── server.ts               # arranque
│   ├── app.ts                  # Express, middlewares, rutas
│   ├── config.ts               # configuración por variables de entorno
│   ├── db.ts                   # pool de PostgreSQL
│   ├── graphql/                # SDL, transporte, resolvers y tipos generados
│   ├── catalogo.ts             # catálogo y cálculo de precios
│   ├── inicializar.ts          # carga inicial de datos
│   ├── tipos.ts                # tipos compartidos (filas de la base, sesión)
│   ├── middleware/             # sesión, auth, errores
│   ├── services/               # lógica de negocio
│   ├── routes/                 # endpoints REST
│   └── public/                 # el sitio web (HTML + CSS + JS)
├── tests/                      # tests funcionales (npm test)
│   ├── productos.test.ts
│   ├── pedidos.test.ts
│   ├── auth.test.ts
│   ├── reportes.test.ts
│   ├── seguridad.test.ts            # batería de seguridad (npm run test:seguridad)
│   ├── seguridad-login.test.ts      # (aislada: usa el rate limiter)
│   ├── seguridad-fuerza-bruta.test.ts
│   ├── e2e/                          # Playwright y servidor exclusivo de pruebas
│   │   ├── servidor.ts
│   │   ├── schema.graphql
│   │   └── barra.spec.ts
│   └── postgres/                     # permisos y fixtures de bases locales de test
└── scripts/check-security.ts   # checklist de seguridad (npm run check:security)
```

---

## 4. API REST del TP4

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/productos?tipo=&variedad=&q=` | Catálogo con filtros |
| GET | `/api/productos/variedades` | Orígenes disponibles |
| GET | `/api/productos/:id` | Un producto |
| POST | `/api/pedidos` | Crear pedido (devuelve el total) |
| GET | `/api/pedidos?mesa=` | Pedidos de todas las mesas |
| GET | `/api/pedidos/:id` | Pedido con sus items |
| PATCH | `/api/pedidos/:id/estado` | Cambiar estado |
| GET | `/api/reportes/facturacion` | Total facturado |
| GET | `/api/reportes/cantidad-vendida` | Unidades por tipo |
| GET | `/api/reportes/mas-vendido` | Producto más vendido |
| GET | `/api/reportes/ticket-promedio` | Ticket promedio |
| GET | `/api/reportes/ventas-por-variedad?variedad=` | Ventas por origen |
| GET | `/api/comentarios` · POST `/api/comentarios` | Reseñas |
| POST | `/api/auth/login` · `/api/auth/logout` · GET `/api/auth/yo` | Sesión |
| — | `/api/admin/*` | Panel (usuarios, productos, conexión, subida de archivos) |

### Reglas de negocio

`total de un pedido = Σ (calcularPrecio(producto) × cantidad)`
`calcularPrecio = gramos × precioPorGramo + precioBase`

Precio por gramo: Brasil 140 · Colombia 180 · Etiopía 240.
Precio base: espresso 2500 · filtrado 3200 · muffin 2500 · torta 4200.

El catálogo son **20 productos**: 9 espressos + 9 filtrados + 2 de pastelería.

---

## 5. Planificación y entregables del TP Final

- [Guía SDD y ciclo TDD](AGENTS.md) y [comandos de Spec Kit](docs/speckit-comandos/).
- [Constitución del proyecto](.specify/memory/constitution.md).
- [Checklist de entregables y evidencias](docs/ENTREGABLES.md).

El SDL versionado documenta las operaciones habilitadas. El video y las sesiones exportadas corresponden a la entrega final.
