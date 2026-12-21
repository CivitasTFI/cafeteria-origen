# Entregables del TP Final — Cafetería Origen

**Estado** — Validación final pendiente.

Marcar cada punto cuando se haya revisado su evidencia. La presencia de una plantilla deja el entregable pendiente de verificación. [Consigna del TP Final](../TP_final_GraphQL.pdf)

El bloque de Homero (F1–F3, V25, V29, V31 y V32) está aprobado, implementado e integrado en `develop`. [PRs y evidencia de integración](PLAN-TP-FINAL.md#integración-del-bloque-de-homero)

## Obligatorio para la entrega base

### API y funcionalidades

- [x] Montar Apollo Server 4 sobre Express con GraphQL 16 y versiones fijadas.
- [x] Verificar SDL como fuente de verdad, Codegen, TypeScript estricto sin `any`, resolvers delgados, servicios, contexto de sesión, DataLoader y Zod.
- [x] Verificar errores de dominio con `extensions.code`, mensajes públicos en castellano y enmascarado de errores internos.
- [x] Verificar el corte final de las operaciones de negocio a `POST /graphql`.

- [x] **F1** · Alcance de transporte de 002. GraphQL por POST, rechazo de GET y conservación del healthcheck y la subida REST. [Spec 002](../specs/002-endpoint/spec.md) · [Revalidación de CA-6](../specs/002-endpoint/tasks.md#auditoría-integral-del-tp-final)
  - [x] Verificar transporte, subida, sesión y CSRF, build, composición y errores de 002. [Evidencia de CA-1 y CA-3 a CA-7](../specs/002-endpoint/tasks.md#evidencia-de-ejecución).
  - [x] Acreditar CA-2 con la frontera de 100 KiB y la precedencia sobre batching. [Evidencia conjunta de 029 y 032](../specs/002-endpoint/tasks.md#evidencia-de-ejecución).
- [x] **F2** · Catálogo público con lista, detalle y total. PostgreSQL verifica filtros parametrizados, orden mixto, paginación y representabilidad de altas y ediciones REST válidas. [Spec 003](../specs/003-catalogo/spec.md) · [Verificación posterior a la auditoría](../specs/003-catalogo/tasks.md#verificación-posterior-a-la-auditoría).
- [x] **F3** · Precio de dominio verificado en las consultas públicas y el filtro, con aritmética decimal exacta y casos `NUMERIC` de PostgreSQL. [Spec 004](../specs/004-precio/spec.md) · [Verificación posterior a la auditoría](../specs/004-precio/tasks.md#verificación-posterior-a-la-auditoría).
- [x] **F4** · [Creación de pedidos](../specs/005-crear-pedido/spec.md). Crear en `PENDIENTE` con mesa opcional, validación de 1–20 ítems y cantidades enteras de 1–20, precio y total en servidor y transacción. Verificar `BAD_USER_INPUT` ante mesas o productos inexistentes. (Integrado en `develop` mediante PR #21).
- [ ] **F5** · [Seguimiento de pedidos](../specs/006-seguimiento/spec.md). Consultar por ID el estado, los ítems y el total de un pedido sin exigir sesión.
- [ ] **F6** · [Cola de la barra y transiciones](../specs/007-cola/spec.md). Reservar la cola y el cambio de estado al personal según el contrato y verificar `PENDIENTE → EN_PREPARACION → LISTO → ENTREGADO` y la cancelación sólo desde `PENDIENTE`.
- [ ] **F7** · [Reseñas](../specs/008-resenas/spec.md). Crear reseñas con sesión, texto de 1–500 caracteres y puntaje de 1–5, guardando el texto original y escapándolo al mostrarlo.
- [ ] **F8** · [Sesión y autenticación](../specs/009-sesion/spec.md). Conservar la sesión con cookie para `login`, `logout` y `yo`, con rechazo uniforme de credenciales.
- [ ] **F9** · [Administración](../specs/010-admin/spec.md). Exigir `ADMIN` para usuarios, cambio de rol, reporte por origen y conectividad. Verificar la prohibición de cambiar el propio rol.
- [x] **F10** · [Lecturas sin N+1](../specs/011-sin-n-mas-uno/spec.md). Medición HTTP `MedicionLecturasPedidos` con PostgreSQL: 1 y 20 pedidos; 4 `SELECT` principales (`pedidos`, `pedido_items`, `productos`, `mesas`) por petición; ítems sin JOIN redundante a `productos`. Evidencia: `npm run test:graphql -- tests/graphql/lecturas-sin-n-mas-uno.postgres.test.ts` (CA-7b–CA-9).

### Seguridad

- [x] Confirmar la línea de base del TP4 con `npm test`, `npm run test:seguridad` y `npm run check:security` antes de implementar. [Ejecución aislada](../specs/002-endpoint/tasks.md#evidencia-de-ejecución).
- [x] Preservar las 24 correcciones del TP4, con batería migrada y checker en verde.
- [ ] Para cada falla nueva, revisar la observación en localhost, la corrección, el test y la reflexión en [SEGURIDAD-GRAPHQL.md](../SEGURIDAD-GRAPHQL.md).

- [x] **V25** · [Introspección abierta en producción](../specs/025-introspeccion/spec.md) · [Evidencia TDD](../specs/025-introspeccion/tasks.md#evidencia-de-ejecución).
- [ ] **V26** · [Abuso de alias](../specs/026-alias-y-login/spec.md).
- [ ] **V27** · [Consultas profundas](../specs/027-profundidad/spec.md).
- [ ] **V28** · [Consultas costosas](../specs/028-complejidad/spec.md).
- [x] **V29** · [Batching sin límite](../specs/029-batching/spec.md) · [Evidencia TDD](../specs/029-batching/tasks.md#evidencia-de-ejecución).
- [ ] **V30** · [Ausencia de autorización por campo](../specs/030-autorizacion-por-campo/spec.md).
- [x] **V31** · [Mensajes que revelan el esquema](../specs/031-sugerencias/spec.md) · [Evidencia TDD](../specs/031-sugerencias/tasks.md#evidencia-de-ejecución).
- [x] **V32** · [Tamaño de petición sin límite](../specs/032-tamano-body/spec.md) · [Evidencia TDD](../specs/032-tamano-body/tasks.md#evidencia-de-ejecución).

### Frontend

- [ ] Migrar el sitio y `admin.html` al cliente centralizado `graphql.js` con operaciones nombradas, variables y sólo los campos necesarios.
- [ ] Mostrar los errores de GraphQL como texto y conservar el estado de la pantalla al fallar una operación.
- [ ] Verificar `barra.html` con pedidos pendientes y en preparación, ítems, mesa, acciones válidas y refresco cada 10 segundos.

### Tests y arranque

- [ ] Unitarios con Vitest para Zod, transiciones, roles y formateo de errores.
- [ ] Tests de resolvers con `executeOperation` para éxito, códigos de error y autorización de anónimo, cliente, barista y admin.
- [ ] Integración HTTP con Supertest para sesión, CSRF, tamaño y batching. Medir el SQL del caso N+1.
- [x] `npm test` en verde sin Docker, conectado a PostgreSQL local dedicado a pruebas y con datos aislados. [Instrucciones](../README.md#reproducir-las-pruebas-con-postgresql-local)
- [x] `npm run test:seguridad` y `npm run check:security` en verde con cobertura del TP4 y las fallas 25–32.
- [ ] Dos E2E en verde mediante `npm run test:e2e`, con API real y reset y seed antes de cada test. Un recorrido envía un pedido y otro lo lleva a `LISTO` desde la barra.
- [ ] Verificar que `resetear` y `sembrar` formen parte sólo del esquema de test.
- [ ] Revisar la migración de las regresiones útiles del TP4 y justificar en la PR cualquier eliminación.
- [ ] Verificar que `docker compose up -d --build` levante la app y PostgreSQL con su usuario y contraseña y conserve el healthcheck y las protecciones del TP4.

### Historial, documentación y envío

- [ ] Conservar RED antes de GREEN por funcionalidad y registrar el refactor por separado si corresponde.
- [ ] Verificar rama por funcionalidad, PR a `main` revisada por otro integrante y contribuciones identificables del equipo.
  - [ ] Acordar con el equipo cómo presentar la rama única `feature/bloque-homero-graphql` frente al criterio de rama por funcionalidad de la consigna. Conservar los ciclos locales y la PR previa de 002 durante la coordinación.
  - [ ] Inventariar tipos, orígenes e importes históricos antes de habilitar el catálogo GraphQL sobre datos existentes. Acordar el tratamiento de filas incompatibles si aparecen. [Coordinación de 003](../specs/003-catalogo/tasks.md#coordinación-para-la-puesta-en-servicio) · [P-05](PLAN-TP-FINAL.md#decisiones-para-el-equipo).
- [ ] Completar [REST-VS-GRAPHQL.md](../REST-VS-GRAPHQL.md) con caché, estados, subida y el conteo antes/después medido con DevTools.
  - [x] Capturar la medición REST en DevTools y registrar los valores observados.
  - [x] Incorporar y verificar el PNG auténtico en `docs/evidencias/rest/panel-pedidos-network.png`.
  - [x] Documentar la arquitectura REST, la caché HTTP, los estados, la subida de imágenes y las solicitudes observadas.
  - [ ] Medir en DevTools los recorridos equivalentes de GraphQL.
  - [ ] Completar y revisar la comparación y la conclusión final con ambas mediciones.
- [ ] Completar el [README final](../README.md) con las secciones de arranque, comandos por nivel de pruebas, esquema GraphQL final y un ejemplo por operación.
- [ ] Entregar el enlace al repositorio en el Google Sheet de la materia hasta el **21 de diciembre de 2026**.

## Obligatorio para la modalidad con agentes elegida por el equipo

- [ ] Revisar [AGENTS.md](../AGENTS.md) y la [constitución del proyecto](../.specify/memory/constitution.md) como reglas compartidas.
- [x] Completar y revisar el contrato transversal 001, aprobado e integrado en `develop`. [Spec 001](../specs/001-contratos-comunes/spec.md) · [PR #11](https://github.com/CivitasTFI/cafeteria-origen/pull/11)
- [ ] Aprobar en PR, antes del código, las 18 specs de Spec Kit del inventario. Revisar `spec.md`, `plan.md` y `tasks.md` de cada una.
- [ ] Verificar que cada CA numerado en formato Dado/Cuando/Entonces tenga un test que lo referencia. Revisar el orden de spec, RED y GREEN.
- [ ] Incorporar al menos tres [sesiones exportadas](sesiones/README.md) de especificación, implementación TDD y seguridad.
- [ ] Completar [USO-DE-IA.md](../USO-DE-IA.md) con al menos cinco experiencias reales, incluidas dos sobre fallas 25–32.
- [ ] Verificar los trailers `Co-authored-by` en los commits asistidos por agentes.
- [ ] Grabar el video de **3–5 minutos** con la spec, el test en rojo, el cambio que lo pone en verde y un error de agente detectado y corregido.
- [ ] Agregar al README final la herramienta SDD elegida, **Spec Kit**, y el enlace al video.

## Opcional

- [ ] Migrar el menú React del TP3 a GraphQL con MSW 2 y esquemas Zod por operación.

## Retomar un borrador con Spec Kit

Los directorios del inventario reservan sus prefijos. En Spec Kit 1.4.6, iniciar una funcionalidad nueva con un número ocupado puede asignar otro número. Para trabajar sobre un borrador, seleccionar su ruta explícita y pedir al agente que complete los archivos existentes. Este ejemplo comprueba la selección con la spec integrada 002 desde la raíz y con el Python del entorno de Spec Kit.

```powershell
$env:SPECIFY_FEATURE_DIRECTORY = 'specs/002-endpoint'
$env:SPECIFY_FEATURE_NO_PERSIST = '1'
python -B .specify/scripts/python/check_prerequisites.py --json --require-tasks --include-tasks
```

La comprobación verifica la presencia de archivos. La aprobación de la spec la registra el equipo mediante la revisión de la PR.
