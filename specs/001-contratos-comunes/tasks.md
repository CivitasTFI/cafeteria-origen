# Tareas 001 — Contratos comunes

**Entradas**: [spec.md](spec.md) y [plan.md](plan.md).

**Prerrequisito**: PR documental y specs de funcionalidad aprobadas.

**Formato**: `[ID] [P si puede avanzar en paralelo] [Historia] tarea`. Cada test empieza en rojo y su implementación se registra después en verde. Nombrar los casos con la spec y el CA, por ejemplo `001 CA-3 · valida mesa existente`.

## Fase 1 — Aprobación y base común

- [ ] T001 Revisar la spec con el equipo y registrar P-01 a P-08 en el PR documental.
- [ ] T002 [P] Acreditar la línea de base TP4 con las tres verificaciones en datos descartables. Guardar la medición REST del recorrido de pedidos.
- [ ] T003 Definir en la spec 002 cómo integrar el SDL, `package.json`, Codegen y la fábrica de app. Pasar los contratos de sesión, datos y cliente a sus responsables.

## Fase 2 — US1 · Contratos y dominio

- [ ] T004 [US1] **Rojo CA-1**. Probar montaje HTTP, métodos, salud, subida y compilación de tipos generados en 002.
- [ ] T005 [US1] **Verde CA-1**. Componer Express y Apollo, el parser y los servicios de test en la spec 002.
- [ ] T006 [P] [US1] **Rojo CA-2**. Probar precio de catálogo de $7.360, salida ISO y subtotal de un ítem con precio persistido en 004 y 005.
- [ ] T007 [US1] **Verde CA-2**. Reusar `calcularPrecio()` y adaptar fechas e importes según P-05.
- [ ] T008 [US1] **Rojo CA-3**. Probar creación con mesa y para retiro, los límites 1–20, entidades inexistentes y rollback en 005.
- [ ] T009 [US1] **Verde CA-3**. Adaptar el servicio de pedidos, la validación Zod, la referencia a mesas y la transacción.
- [ ] T010 [P] [US1] **Rojo CA-4**. Probar transiciones válidas e inválidas y dos actualizaciones concurrentes del mismo estado en 007.
- [ ] T011 [US1] **Verde CA-4**. Aplicar la matriz de estados y persistir con verificación atómica del estado anterior.

## Fase 3 — US2 · Sesiones, acceso y errores

- [ ] T012 [P] [US2] **Rojo CA-5**. Probar catálogo, producto inexistente, seguimiento, reseñas públicas y rechazo de consultas administrativas con contextos sin rol.
- [ ] T013 [US2] **Verde CA-5**. Componer resolvers de raíz, proyecciones y permisos en 003, 006, 008 y 010.
- [ ] T014 [P] [US2] **Rojo CA-6**. Probar `Mesa.pedidos` con anónimo, cliente y personal autorizado en 030, incluidos código y datos parciales.
- [ ] T015 [US2] **Verde CA-6**. Verificar rol en el resolver de campo antes de consultar sus datos.
- [ ] T016 [P] [US2] **Rojo CA-7**. Probar autor de sesión, límites de texto y puntaje, prohibición de cambiar el rol propio, login uniforme, logout y `yo` en 008–010.
- [ ] T017 [US2] **Verde CA-7**. Adaptar sesión y resolvers con exposición de datos públicos, Zod y revocación.
- [ ] T018 [P] [US2] **Rojo CA-8**. Probar formato uniforme para validación y fallo interno, con mensajes en castellano y códigos estables.
- [ ] T019 [US2] **Verde CA-8**. Reutilizar el mapeador de errores en los resolvers e integrar `formatError`.

## Fase 4 — US3 · Rendimiento, seguridad y frontend

- [ ] T020 [P] [US3] **Rojo CA-9**. Probar claves y orden batch con datos controlados. Contar SQL sobre 20 pedidos reales de test y comprobar aislamiento entre peticiones en 011.
- [ ] T021 [US3] **Verde CA-9**. Incorporar loaders por petición y adaptar los métodos batch. Medir el presupuesto ratificado.
- [ ] T022 [P] [US3] **Rojo CA-10**. Agregar un test por falla nueva según 025–032, más operaciones legítimas dentro de los límites. Aprovechar CA-6 para el control por campo.
- [ ] T023 [US3] **Verde CA-10**. Integrar los límites de transporte, documento y autenticación con evidencia local. Actualizar el checker en las specs de seguridad.
- [ ] T024 [P] [US3] **Rojo CA-11**. Probar que el cliente conserva la pantalla ante errores de GraphQL con HTTP 200 y muestra el mensaje como texto.
- [ ] T025 [US3] **Verde CA-11**. Adaptar el cliente común, el sitio público, el panel y la cola a documentos nombrados y variables.
- [ ] T026 [P] [US3] **Rojo CA-12**. Probar la separación del esquema de test y la ejecución de HTTP con una fuente descartable. Definir los dos E2E con datos restablecidos por caso.
- [ ] T027 [US3] **Verde CA-12**. Conectar las fixtures, configurar Vitest y Playwright y verificar `npm test` sin Docker y `npm run test:e2e` con la API real de test.

## Dependencias y verificación de entrega

- La aprobación del contrato precede a las implementaciones. Cada tarea verde requiere observar el rojo correspondiente. Las tareas marcadas con `[P]` pueden avanzar en módulos distintos una vez aprobados sus contratos y specs.
- Homero cierra transporte, catálogo y precio con su infraestructura y datos aislados. Las pruebas de pedidos y autenticación pueden empezar con tipos y dependencias controladas. El conteo SQL y los E2E cierran cuando estén integrados los módulos que usan.
- [ ] T028 Verificar todo en `npm test`, `npm run test:seguridad`, `npm run check:security`, `npm run test:e2e` y `npm run typecheck`. Comprobar Codegen, Compose y la comparativa REST/GraphQL en un entorno de test.
