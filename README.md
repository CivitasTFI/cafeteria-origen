# ☕ Cafetería Origen — TP Final de Programación IV

El [TP Final](TP_final_GraphQL.pdf) migra a GraphQL el catálogo, los pedidos, las reseñas y el panel de una cafetería de especialidad. El código que hoy se puede ejecutar corresponde a la base REST del TP4 de Ciberseguridad. La implementación GraphQL está pendiente.

El [plan general](docs/PLAN-TP-FINAL.md) y los [contratos comunes 001](specs/001-contratos-comunes/spec.md) reúnen las propuestas para la primera PR. Las otras 18 especificaciones son borradores que requieren aprobación antes de implementar cada funcionalidad.

---

## 1. Levantar la base REST del TP4

Para iniciar, necesitás **Docker Desktop** en ejecución (o Docker Engine con Compose v2) y un puerto HTTP local disponible. Ejecutá los comandos desde la raíz del repositorio.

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
| Panel de administración | http://localhost:8080/admin.html |
| API | http://localhost:8080/api |
| Healthcheck | http://localhost:8080/api/salud |

Compose publica HTTP en `127.0.0.1` y mantiene PostgreSQL sin puerto publicado. En un **volumen nuevo**, PostgreSQL crea el esquema y el rol `origen_app` con autenticación SCRAM-SHA-256 y permisos limitados. La aplicación usa ese rol y carga el catálogo y los usuarios iniciales. Abrí el catálogo y probá el login para comprobar que la carga terminó.

En un **volumen existente**, los scripts de inicio de PostgreSQL no se vuelven a ejecutar. Cambiar `.env` tampoco cambia las claves de PostgreSQL ni de usuarios ya guardados. Conservá las credenciales de esa instalación y usá un entorno separado para probar una inicialización nueva. Los nombres de contenedor `origen_app` y `origen_db` y la red `red_origen` deben estar disponibles para el arranque estándar.

La aplicación corre como usuario `node` y guarda imágenes en el volumen `archivos_origen`. Si necesitás seguir utilizando un directorio de imágenes de una instalación anterior, configurá `UPLOADS_STORAGE=./uploads` y verificá que el usuario del contenedor tenga lectura del directorio y escritura para nuevas subidas. Se conservan los archivos del directorio anterior.

```bash
docker compose logs app
docker compose stop
```

En desarrollo, `src`, `tests` y `scripts` se montan desde el checkout. Usá `docker compose restart app` tras editar código y `docker compose up -d --build` si cambian la imagen o sus dependencias. `docker compose down` retira los contenedores y la red y conserva los volúmenes.

### Verificar

Usá la base nueva y descartable de la práctica. Los tests escriben datos.

```bash
docker compose exec app npm test
docker compose exec app npm run typecheck
docker compose exec app npm run check:security
```

La base REST también incluye la batería `test:seguridad` y el script combinado `test:todo`. Registrá qué verificaciones de la rúbrica ejecutaste y cuáles quedan pendientes. El checker analiza código y devuelve `1` si falla un control crítico. `AUTH-02` reconoce el uso de `hashPassword()` en `inicializar.ts`. En una base nueva, el seed almacena los hashes bcrypt generados por el servicio de usuarios.

### Verificar la infraestructura GraphQL

La consulta inicial recibe `{"query":"query ObtenerCsrf { csrfToken }"}` por `POST /graphql` con `Content-Type: application/json`. Con Node.js 22.18 o posterior, el transporte y los resolvers se prueban sin PostgreSQL.

```bash
npm ci
npm run codegen
npm run typecheck
npm run test:graphql
```

`POST /graphql` expone `productos(filtro, limit, offset)`, `producto(id)` y `totalProductos(filtro)` sin sesión. Las lecturas muestran sólo productos activos. `producto` devuelve `null` para un ID válido que no existe o está inactivo. Los filtros por `tipo`, `origen`, `texto` y `precioMax` se combinan antes de paginar. `limit` vale 20 por defecto y admite hasta 50. `totalProductos` cuenta todas las coincidencias y `precioMax` usa el mismo importe validado que `Producto.precio: Int!`. [SDL](src/graphql/schema.graphql) · [Contrato de catálogo](specs/003-catalogo/spec.md) · [Integración de precio](specs/004-precio/tasks.md#integración-con-el-catálogo-público).

Para verificar el catálogo por HTTP con PostgreSQL, usá una base descartable `origen_catalogo_test` en loopback con `01-esquema.sql` y los permisos de `02-usuario-aplicacion.sql` para `origen_app`. Al preparar la base de catálogo, reemplazá `ON DATABASE origen` por `ON DATABASE origen_catalogo_test` en una copia del segundo script. Configurá `ORIGEN_CATALOGO_TEST_PORT` y `ORIGEN_CATALOGO_TEST_PASSWORD` con el puerto y la contraseña del rol de prueba. La suite revierte los datos que inserta.

```bash
npm run test:graphql -- tests/graphql/catalogo.test.ts tests/graphql/catalogo-postgres.test.ts
```

`npm test` y `npm run test:seguridad` también ejecutan las suites REST. Para correrlas sin Docker, usá una instancia PostgreSQL 16 descartable en loopback con la base `origen`. Ejecutá `docker/initdb/01-esquema.sql` y `docker/initdb/02-usuario-aplicacion.sql` en ese orden con el rol propietario. El segundo script usa la variable `DB_PASSWORD` para configurar el rol restringido `origen_app`.

Configurá `DB_HOST=127.0.0.1`, el `DB_PORT` de la instancia de prueba, `DB_NAME=origen`, `DB_USER=origen_app`, `DB_PASSWORD`, `ADMIN_PASSWORD` y un `UPLOADS_DIR` temporal.

```bash
npm test
npm run test:seguridad
npm run check:security
```

`npm run test:compose` verifica el lockfile y el arranque en un proyecto Compose temporal con Docker local. El historial de pruebas está en las [tareas de 002](specs/002-endpoint/tasks.md).

---

## 2. Usuarios de práctica

En una instalación normal se crea únicamente `admin` con `ADMIN_PASSWORD`. Para activar la demo local, configurá `DEMO_MODE=true` y completá `DEMO_PASSWORD` con otra clave privada que respete los mismos límites. La demo agrega `valentina` como administradora con `ADMIN_PASSWORD` y los perfiles `barista`, `mozo` y `cliente` con `DEMO_PASSWORD`. Desactivar el modo demo evita nuevos usuarios de demo y conserva las cuentas que ya existen en el volumen.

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
│   └── seguridad-fuerza-bruta.test.ts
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

El README de GraphQL se completará después de verificar la implementación.
