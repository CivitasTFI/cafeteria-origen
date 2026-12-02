# Tareas 009 — Sesión y autenticación

**Estado** — BORRADOR — NO APROBADO.

**Entradas** — [spec.md](spec.md) y [plan.md](plan.md).

## Formato y alcance

Al desglosar el plan, usar identificadores `TNNN`, indicar el escenario y vincular cada tarea de prueba con su CA. Registrar los resultados del ciclo según [AGENTS.md](../../AGENTS.md).

## Preparación y base compartida

Pendiente de identificar las tareas pequeñas y sus dependencias después de revisar la spec y el plan.

- [ ] T001 Actualizar la ayuda de inicio de sesión del panel durante la migración del frontend. Retirar los ejemplos fijos y orientar al usuario según la contraseña con la que se creó su cuenta. Documentar el uso de `ADMIN_PASSWORD` al crear la cuenta administradora y de `DEMO_PASSWORD` para los perfiles de práctica cuando se habilita `DEMO_MODE=true` en desarrollo. Aclarar que la inicialización conserva las contraseñas de cuentas ya existentes aunque cambien las variables. Definir el CA y su cobertura TDD al revisar 009. [Panel actual](../../src/public/admin.html#L44-L47) · [Inicialización](../../src/inicializar.ts#L14-L60) · [Variables de ejemplo](../../.env.example) · [Guía de usuarios](../../README.md#2-usuarios-de-práctica)

## Ciclo TDD por escenario

- **RED**. Pendiente de indicar el test, su CA y el fallo esperado.
- **GREEN**. Pendiente de indicar el cambio y la comprobación del mismo test.
- **REFACTOR**. Pendiente de identificar mejoras justificadas y sus pruebas, si corresponde.

## Dependencias y verificación final

Pendiente de ordenar tareas, identificar trabajo en paralelo y definir las pruebas y evidencias de cierre.
