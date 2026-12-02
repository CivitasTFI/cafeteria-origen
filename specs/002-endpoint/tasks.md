# Tareas 002 — Endpoint y transporte GraphQL

**Estado** — BORRADOR — NO APROBADO.

**Entradas** — [spec.md](spec.md) y [plan.md](plan.md).

## Formato y alcance

Usar identificadores `TNNN` y nombrar las pruebas con la spec y el CA. Ejecutar cada prueba antes de implementar y registrar el fallo esperado en un commit RED. Repetir la misma prueba y los controles exigidos para registrar un commit GREEN separado. Un refactor justificado se comprueba después y se registra por separado. Aplicar [AGENTS.md](../../AGENTS.md) al agrupar CA relacionados.

## Preparación y base compartida

- [ ] T001 Revisar el contrato 001 y conseguir aprobación de la spec 002. Acordar las dependencias con 009, 010, 029 y 032.
- [ ] T002 [P] Preparar los datos aislados de Supertest, un directorio temporal de imágenes y un checkout descartable para la prueba de build.

## Ciclo TDD por escenario

- [ ] T003 [US1] **RED CA-1 y CA-2**. Ejecutar `monta la API y conserva salud y estáticos` y `limita a 100 KiB antes de ejecutar` mediante Supertest. Cubrir POST, `405`, bytes exactos y un byte extra, `413` con `BAD_USER_INPUT`, rechazo de arreglos con `400` y ausencia de invocaciones al rechazar. Registrar los fallos esperados y la regresión REST.
- [ ] T004 [US1] **GREEN CA-1 y CA-2**. Montar la ruta con el parser JSON de 102 400 bytes y su mapeo de errores antes de los parsers globales. Conectar Apollo y el SDL de 001, deshabilitar batching y conservar salud y estáticos. Repetir los tests y verificar los tipos generados.
- [ ] T005 [US1] **RED CA-3 y CA-4**. Ejecutar `mantiene el límite REST de imágenes` y `aplica origen y CSRF antes de mutar`. Comprobar el JSON de imagen superior a 100 KiB, el tope de 512 KiB decodificados, las guardias, la cookie y el rechazo de origen o token antes de escrituras.
- [ ] T006 [US1] **GREEN CA-3 y CA-4**. Conservar el parser REST de 1 MB, los validadores de imagen, el permiso `ADMIN` y la protección de origen y CSRF. Integrar contexto y token de sesión con 009 y comprobar los mismos casos.
- [ ] T007 [P] [US1] **RED CA-5**. Ejecutar `instala con el lockfile` sobre el build con un lockfile válido y una fixture descartable con lockfile ausente o incompatible. Observar que el build actual no rechaza la ausencia o incompatibilidad del lockfile como exige el criterio.
- [ ] T008 [US1] **GREEN CA-5**. Fijar versiones compatibles de Apollo Server 4, GraphQL 16 y Express 4 en `package.json` y `package-lock.json`. Ajustar el Dockerfile para copiar ambos antes de ejecutar `npm ci` y conservar las dependencias que necesita la imagen. Repetir la prueba del lockfile y verificar `docker compose build app`, `docker compose up -d`, `docker compose ps`, salud y versiones instaladas.

## Dependencias y verificación final

- Resolver el transporte y sus parsers antes de verificar las rutas juntas. Coordinar CSRF y subida con 009 y 010. Reutilizar la cobertura HTTP de CA-2 y CA-3 en 029 y 032.
- [ ] T009 Integrar la app con sus dependencias y verificar las pruebas HTTP, Codegen, TypeScript y el arranque mediante Compose con las dos rutas REST previstas. Registrar resultados de pruebas y de build en la PR de la spec.
