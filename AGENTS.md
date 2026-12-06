# AGENTS.md — Cafetería Origen

Este repositorio es la base del TP Final de Programación IV de la UTN FRBB. La consigna `TP_final_GraphQL.pdf` define el alcance. La [constitución](.specify/memory/constitution.md), el [plan general](docs/PLAN-TP-FINAL.md) y las specs aprobadas guían el trabajo del equipo y de cualquier agente.

## Arquitectura y stack

- TypeScript estricto, sin `any`. Apollo Server 4 y GraphQL 16 se montan mediante `expressMiddleware` sobre Express 4. Las versiones del TP se fijan en `package.json` y el lockfile.
- El SDL en `src/graphql/schema.graphql` es la fuente de verdad de la API. Los tipos de resolvers se regeneran con GraphQL Code Generator mediante `npm run codegen`.
- Organizar resolvers por tipo y dominio. Cada resolver valida entradas de mutación con Zod, aplica permisos y delega en los servicios. Las reglas de negocio y las transacciones viven en servicios. Reutilizar `calcularPrecio()` y el manejo de sesión del TP4.
- Compartir usuario de sesión y DataLoaders mediante un contexto tipado por petición. Aplicar el contrato de errores en castellano con `extensions.code` y enmascarar los errores internos.
- Concentrar las operaciones de negocio en `POST /graphql`. La subida validada en `POST /api/admin/imagenes` y el healthcheck `GET /api/salud` siguen en REST. Usar un único cliente de red en el frontend, con operaciones nombradas y valores en variables.

## Spec Kit y TDD

1. Usar Spec Kit con la integración genérica. Cada funcionalidad y cada falla nueva tiene un directorio `specs/NNN-nombre/` con `spec.md`, `plan.md` y `tasks.md`. Escribir criterios numerados en formato Dado/Cuando/Entonces y documentar SDL, errores, validaciones y riesgos.
2. Presentar la spec en una PR documental. Otro integrante debe revisarla y aprobarla antes de implementar. Las decisiones abiertas quedan como propuestas en la spec.
3. **RED.** Escribir antes del código los tests que referencian la spec y sus CA. Ejecutarlos y observar el fallo por el comportamiento pendiente. Un error de configuración, sintaxis o infraestructura invalida la evidencia de RED. Registrar el comando y el resultado observado.
4. El asunto de cada commit de RED empieza literalmente con `RED:` en mayúsculas. Registrar el commit `RED: test: catalogo GraphQL` antes de implementar. Se pueden agrupar CA relacionados de una misma funcionalidad si todos sus tests están identificados y hay evidencia del rojo correspondiente.
5. **GREEN.** El asunto de cada commit de GREEN empieza literalmente con `GREEN:` en mayúsculas. Implementar la funcionalidad, volver a ejecutar los mismos tests y las demás pruebas requeridas, y comprobar que pasan antes de registrar `GREEN: feat: implementar catalogo GraphQL`. Mientras falle una prueba requerida, GREEN queda pendiente.
6. **REFACTOR.** Si hace falta, conservar el comportamiento, volver a ejecutar las pruebas y registrar las mejoras en un commit separado como `refactor: simplificar catalogo GraphQL`. El historial debe mostrar primero la spec aprobada, luego RED, GREEN y el refactor que corresponda.
7. Está prohibido modificar o debilitar un test para forzar un resultado verde. Si el requisito o el criterio es incorrecto, corregir primero la spec mediante el procedimiento de revisión y en un commit propio. Una eliminación de un test del TP4 necesita justificación en la PR.
8. Si un bloqueo impide demostrar el ciclo, detenerse e informar el comando, el resultado observado y lo que falta. Registrar únicamente evidencia obtenida de las ejecuciones reales.

## Autorización de Git

En tareas ordinarias, el staging y los commits quedan a cargo del integrante. El responsable de una funcionalidad puede autorizar expresamente una sesión autónoma de TDD con commits locales sobre la rama activa y una spec aprobada. Esa autorización habilita `git add` y `git commit` para RED, GREEN y REFACTOR cuando corresponda, sin pedir confirmación humana por cada fase. Termina al completar la funcionalidad indicada y se mantiene sujeta a los permisos del entorno.

La autorización se limita a los cambios de esa funcionalidad. Quedan excluidos `git push`, los cambios de rama, `git reset`, `git rebase`, `git commit --amend`, cualquier modificación de commits existentes y la apertura o fusión automática de PRs. La publicación queda a cargo de los integrantes. Un cambio de rama asistido requiere autorización expresa aparte.

Antes de cada commit, comprobar la rama activa y el estado de Git. Preparar los cambios con rutas explícitas y revisar el diff completo del staging para confirmar que sólo contiene cambios de la funcionalidad y la fase actual. Evitar `git add .`, `git add -A` y `git commit -a`. Si hay cambios ajenos o incompatibles y no se pueden separar con seguridad, detenerse y solicitar intervención humana.

## Atribución de agentes

Cada commit con asistencia de IA conserva la identidad Git humana como autor principal e incluye un trailer `Co-authored-by` por cada agente que realmente contribuyó. La referencia para Codex es `Co-authored-by: Codex <noreply@openai.com>`. Para Gemini CLI, OpenCode u otros agentes, usar una identidad comprobada. Si falta una identidad verificable o la política del entorno impide la atribución requerida, detenerse e informarlo antes del commit.

Revisar el mensaje para incluir cada trailer una sola vez. Cuando la herramienta ya lo incluya, conservar esa entrada. Después de cada commit, comprobar el trailer con `git show -s --format=%B <sha> | git interpret-trailers --parse`. Ante una omisión o duplicación en el commit creado, informar su SHA y detenerse para revisión humana. La atribución se gestiona en el mensaje de cada commit, sin instalar hooks globales.

## Seguridad

- Conservar las 24 correcciones del TP4. Parametrizar las consultas SQL, mantener los privilegios mínimos de PostgreSQL y evitar la exposición de credenciales o detalles internos.
- Verificar sesión y permisos en cada operación y campo sensible. Las comprobaciones del frontend sólo gobiernan la presentación. Mantener cookie, expiración, rotación y revocación de sesión.
- Aplicar CSRF de Apollo, controles de origen y la política de cookie. Mantener las protecciones de la subida REST. Contar los intentos de login por intento y aplicar el presupuesto de alias por operación.
- Limitar profundidad, costo, paginación y tamaño de petición. Controlar batching HTTP y ocultar introspección, herramientas interactivas y sugerencias del esquema en producción. Verificar los controles 25–32 con la batería de seguridad.
- Renderizar contenido de usuarios y mensajes de error como texto. Mantener las verificaciones de seguridad en localhost y la evidencia sin secretos. Reservar `resetear` y `sembrar` para un esquema de test y datos descartables.

## Validación y revisión

- `npm test` debe correr unitarios, resolvers e integración HTTP sin Docker y con datos aislados. Al cierre del TP también deben pasar `npm run test:seguridad`, `npm run check:security` y `npm run test:e2e`. Ejecutar `npm run typecheck` y verificar Codegen cuando cambie el esquema. Registrar qué pruebas se ejecutaron y con qué resultado.
- Al cerrar una funcionalidad, verificar las pruebas requeridas, el orden de los commits y el estado final de Git. Informar los CA implementados, comandos y resultados observados, mensajes y SHA de los commits, estado del repositorio y verificaciones pendientes.
- Otro integrante revisa cada PR de implementación. El autor verifica el código generado por agentes, sus permisos, las pruebas y las fuentes de datos. Mantener la bitácora y las sesiones exportadas que pide la consigna.
- Compartir la constitución, las plantillas, los comandos genéricos y las specs. Mantener fuera del material compartido las credenciales, configuraciones personales, rutas privadas y sesiones en bruto con información sensible.
