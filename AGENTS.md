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
3. Escribir el test de cada CA antes del código. Ejecutarlo y comprobar que falla por el motivo esperado. El nombre del test referencia la spec y el CA que verifica.
4. Conservar commits separados en el orden `spec: …`, `test: … (rojo)`, `feat: … (verde)` y, si hace falta, `refactor: …`. Volver a probar después de refactorizar.
5. Está prohibido cambiar un test para forzar un resultado verde. Si el requisito o el criterio es incorrecto, corregir primero la especificación en un commit propio. Una eliminación de un test del TP4 necesita justificación en la PR.

## Seguridad

- Conservar las 24 correcciones del TP4. Parametrizar las consultas SQL, mantener los privilegios mínimos de PostgreSQL y evitar la exposición de credenciales o detalles internos.
- Verificar sesión y permisos en cada operación y campo sensible. Las comprobaciones del frontend sólo gobiernan la presentación. Mantener cookie, expiración, rotación y revocación de sesión.
- Aplicar CSRF de Apollo, controles de origen y la política de cookie. Mantener las protecciones de la subida REST. Contar los intentos de login por intento y aplicar el presupuesto de alias por operación.
- Limitar profundidad, costo, paginación y tamaño de petición. Controlar batching HTTP y ocultar introspección, herramientas interactivas y sugerencias del esquema en producción. Verificar los controles 25–32 con la batería de seguridad.
- Renderizar contenido de usuarios y mensajes de error como texto. Mantener las verificaciones de seguridad en localhost y la evidencia sin secretos. Reservar `resetear` y `sembrar` para un esquema de test y datos descartables.

## Validación y revisión

- `npm test` debe correr unitarios, resolvers e integración HTTP sin Docker y con datos aislados. Al cierre del TP también deben pasar `npm run test:seguridad`, `npm run check:security` y `npm run test:e2e`. Ejecutar `npm run typecheck` y verificar Codegen cuando cambie el esquema. Registrar qué pruebas se ejecutaron y con qué resultado.
- Trabajar sobre la tarea aprobada y preservar cambios ajenos. El staging, los commits, los pushes y la publicación de PRs quedan a cargo de los integrantes. Un cambio de rama asistido requiere autorización humana explícita.
- Otro integrante revisa cada PR de implementación. El autor verifica el código generado por agentes, sus permisos, las pruebas y las fuentes de datos. Registrar las contribuciones con `Co-Authored-By` y mantener la bitácora y las sesiones exportadas que pide la consigna.
- Compartir la constitución, las plantillas, los comandos genéricos y las specs. Mantener fuera del material compartido las credenciales, configuraciones personales, rutas privadas y sesiones en bruto con información sensible.
