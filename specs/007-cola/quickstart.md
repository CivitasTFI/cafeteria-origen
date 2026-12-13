# Validación 007 — Cola de la barra y transiciones

Este documento describe cómo comprobar la funcionalidad una vez implementada. Las pruebas se ejecutan desde el host y usan PostgreSQL local dedicado a pruebas, separado de la base de desarrollo de Docker Compose. No reemplaza las tareas TDD; el servidor E2E ejecuta `resetear`/`sembrar` sólo con el SDL exclusivo de test.

## Requisitos

- Node.js y npm instalados en el host, y dependencias del repositorio instaladas con `npm ci`.
- PostgreSQL 16 o posterior local dedicado a pruebas, con las bases de integración y E2E separadas de la base de desarrollo. Prepararlo con [el script documentado en el README](../../README.md#reproducir-las-pruebas-con-postgresql-local).
- Copiar `.env.test.local.example` a `.env.test.local`, completar las credenciales locales y ejecutar las suites con sus comandos npm habituales. El archivo local está excluido de Git.
- No copiar credenciales reales a comandos compartidos, al repositorio ni a los logs.

## Validación progresiva

Ejecutar los comandos desde la raíz del repositorio en PowerShell:

1. Regenerar tipos tras cambiar el SDL:

   ```powershell
   npm run codegen
   npm run typecheck
   ```

   Resultado esperado: Codegen actualiza los tipos desde `src/graphql/schema.graphql` y TypeScript termina sin errores.

2. Ejecutar validación, servicio y resolver:

   ```powershell
   npm run test:graphql -- tests/graphql/cola.validacion.test.ts tests/graphql/cola.service.test.ts tests/graphql/cola.resolver.test.ts
   ```

   Resultado esperado: validaciones inválidas dan `BAD_USER_INPUT`; permisos por rol se aplican antes del servicio; las transiciones autorizadas cambian una vez y las rechazadas conservan el estado.

3. Ejecutar integración HTTP y UI:

   ```powershell
   npm run test:graphql -- tests/graphql/cola.http.test.ts tests/graphql/cola-ui.test.ts
   ```

   Resultado esperado: la cola devuelve campos, orden y páginas contractuales; errores GraphQL usan los códigos acordados, y los rechazos conservan los datos de interfaz.

4. Ejecutar seguridad y regresión contra PostgreSQL local:

   ```powershell
   npm run test:seguridad
   npm run check:security
   npm test
   ```

   Resultado esperado: los controles de CSRF, permisos, batching, perfil de producción, sugerencias y tamaño permanecen activos; siguen pasando las pruebas REST TP4 mientras esas rutas sigan montadas.

5. Medir lecturas por lote por HTTP sobre bases locales aisladas con fixtures de 1 y 20 pedidos. El resultado debe conservar contenido y orden, y no introducir una consulta por cada pedido, ítem, producto o mesa. Registrar los conteos de SQL observados como evidencia para 001 CA-9/011.

6. Ejecutar Playwright desde el host con `npm run test:e2e`. El servidor de pruebas carga el SDL de producción más `tests/e2e/schema.graphql`, que contiene sólo las mutaciones de fixtures; valida `NODE_ENV=test`, `DB_NAME=origen_e2e_test` y `DB_HOST=127.0.0.1` antes de iniciar. El recorrido `tests/e2e/barra.spec.ts` reinicia y siembra sus datos por GraphQL, inicia sesión como barista por la interfaz y comprueba el estado final del pedido. En el estado actual, ese recorrido falla porque la pantalla `/barra.html` y las operaciones de cola todavía no están implementadas; las pruebas smoke de página principal y healthcheck deben pasar. El checkout E2E queda fuera de 007 y se asignará a la funcionalidad responsable.

## Verificaciones manuales del navegador

- Primera carga muestra indicador de carga; respuesta sin pedidos muestra un mensaje vacío en cada columna vacía.
- Una actualización exitosa mueve la fila según el estado sólo después de confirmar el resolver y el refresco.
- Fallo de consulta/mutación muestra el error como texto y mantiene la última cola válida.
- No se muestra ni se solicita `Pedido.cliente`; los controles de la barra no ofrecen cancelar o entregar.
