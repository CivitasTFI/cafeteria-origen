# Plan 002 — Endpoint y transporte GraphQL

**Estado** — BORRADOR — NO APROBADO.

**Entrada** — [spec.md](spec.md).

## Resumen y contexto técnico

Montar Apollo Server 4 con `@apollo/server/express4` sobre Express 4 y Node 22. La propuesta parte de Apollo Server 4.13.0 y de Express 4.22.3, ya resuelto en el lockfile actual. Elegir y fijar una versión de GraphQL 16 compatible con el peer `^16.6.0` y comprobar los tipos de Express 4. La consigna requiere Apollo 4, cuyo soporte oficial terminó. [Manifiesto de Apollo Server 4.13.0](https://github.com/apollographql/apollo-server/blob/f85d742/packages/server/package.json) · [Publicaciones de Apollo Server](https://github.com/apollographql/apollo-server/releases)

## Revisión de la constitución

El montaje usa los contratos, errores y sesión de [001-contratos-comunes](../001-contratos-comunes/spec.md). La [constitución](../../.specify/memory/constitution.md) exige aprobar primero la spec, verificar los límites antes de ejecutar resolvers y registrar el ciclo TDD de cada CA. El SDL y los tipos se integran con la fábrica de app de test.

## Diseño y estructura del proyecto

### Montaje HTTP y parsers

En `src/app.ts`, `express.json({ limit: '1mb' })` y `express.urlencoded({ extended: true })` están actualmente antes de las rutas. Si `/graphql` queda después de ambos, un parser global puede consumir el cuerpo antes de la validación de 100 KiB. Usar este orden cuando se implemente.

1. Conservar Helmet y la política de cabeceras de la app.
2. Montar `/graphql` antes de ambos parsers globales y de los archivos estáticos. Responder `405` a otros métodos. Para POST, aplicar control de origen y exigir `application/json`, luego `express.json({ limit: 100 * 1024 })` exclusivo de la ruta.
3. Manejar en esa ruta los errores del parser. Convertir el exceso de tamaño en `413` con el JSON público previsto. Con el body leído, rechazar arreglos HTTP antes de Apollo. Montar `expressMiddleware` una vez iniciado Apollo y validar sesión, token y límites de la operación antes de los resolvers de negocio.
4. Para las demás rutas, conservar los parsers actuales, archivos estáticos y montaje REST. `GET /api/salud` conserva el healthcheck. La subida `POST /api/admin/imagenes` queda detrás de los controles de sesión, `ADMIN`, origen y CSRF. Usa el JSON de 1 MB y verifica sus 512 KiB de imagen decodificada, con la validación de contenido y almacenamiento del TP4.

El manejador de `413` de GraphQL responde sólo para su parser. La ruta de imágenes mantiene sus mensajes y su propio límite. Los cambios de transporte se coordinan con las specs 009, 010, [029](../029-batching/spec.md) y [032](../032-tamano-body/spec.md).

### Instalación reproducible en Docker

El Dockerfile actual copia `package.json` y `tsconfig.json` y ejecuta `npm install`. La tarea de build copiará `package.json` y `package-lock.json` juntos antes de instalar. Usará `npm ci` con las dependencias de desarrollo que hoy necesita la imagen para `tsx` y las comprobaciones. El build aplicará el lockfile versionado y fallará si éste falta o difiere del manifiesto. Registrar las versiones de Apollo 4, GraphQL 16 y Express 4 resueltas por ese lockfile. Comprobar que la imagen incluye `tsconfig.json` y el SDL, y que la app inicia con ambos.

Mantener el usuario de ejecución, los permisos y el healthcheck actuales. En un entorno descartable, ejecutar `docker compose build app`, `docker compose up -d` y `docker compose ps`. Comprobar `GET /api/salud`, una operación GraphQL y las versiones dentro de la imagen con `docker compose exec app npm ls @apollo/server graphql express`.

## Estrategia de pruebas

| CA | Prueba prevista y resultado |
|---|---|
| CA-1 | Supertest `monta la API y conserva salud y estáticos`. Una operación válida por POST llega al resolver, otro método da `405`, el healthcheck y el panel responden. Comprobar el tipado de Codegen al integrar el SDL. |
| CA-2 | Supertest `limita a 100 KiB antes de ejecutar`. Medir bytes del JSON serializado y cubrir el límite exacto y un byte adicional. Verificar `413`, código, mensaje público y cero invocaciones ante el rechazo. En el caso HTTP V29, comprobar que un arreglo da `400` y cero invocaciones. |
| CA-3 | Supertest `mantiene el límite REST de imágenes`. Usar una imagen válida y un directorio temporal para comprobar URL y escritura con JSON superior a 100 KiB, rechazo sin escritura por encima de 512 KiB decodificados y los permisos, el CSRF y la validación heredada. |
| CA-4 | Supertest `aplica origen y CSRF antes de mutar`. Usar cookies de test y casos de login, consulta, mutación con token válido y rechazo de origen o token. Verificar el código, la ausencia de efectos de la mutación rechazada y la vigencia de la sesión. |
| CA-5 | Prueba de build `instala con el lockfile`. Una fixture descartable con lockfile ausente o incompatible debe fallar al construir por esa causa. Con un lockfile válido el build es satisfactorio, Compose inicia, el healthcheck responde y las versiones instaladas coinciden con el lockfile. |

## Complejidad y decisiones abiertas

Usar Express y el parser existente con configuración por ruta. El punto de revisión compartido es el contrato HTTP y de sesión de 001. El responsable de 002 concreta el montaje y registra las versiones efectivas, los resultados de build y las comprobaciones locales en su PR.
