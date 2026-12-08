# MANUAL DE ARQUITECTURA Y CONTEXTO (AGENTS.md)

## 1. STACK TECNOLÓGICO
- **Core:** Next.js 16.4.6 (App Router), React, TypeScript.
- **Base de Datos:** PostgreSQL + Prisma ORM.
- **Estilos:** Tailwind CSS + shadcn/ui. El sitio público usa tema oscuro; el Admin usa un tema claro aislado en la clase .admin-theme.
- **Auth:** NextAuth v5 (JWT). Roles: SUPERADMIN, COORDINATOR, SCANNER, WAITER, CONSUMER.

## 2. REGLAS DE NEGOCIO CRÍTICAS
- **Tickets:** Formato PREFIX-AÑO-CORRELATIVO (ej. GALA-2026-00001).
- **Qrs:** Firmados con eventId y zoneId. El escáner rechaza tickets si la orden no está PAID.
- **Sheets:** Cada movimiento (venta, confirmación, escaneo) se sincroniza a Google Sheets vía cola.
- **Checkout:** Crea al usuario CONSUMER automáticamente y le asigna los tickets por email.

## 3. ESTADO ACTUAL Y BUGS CONOCIDOS
- **Funcionando:** Backend, E2E (10/10), Formato de códigos, WhatsApp, Seguridad de APIs.
- **Pendiente (PR-9):** 
  1. Error 500 en /admin (Falta migración de la columna prefix en la BD local/producción).
  2. Bug de seguridad en /mi-cuenta (deja pasar sin login, error de cookie corrupta).
  3. Flujo de Invitado vs. Registrado en /mi-cuenta.

## 4. REGLAS PARA EL AGENTE (OPENCODE)
- **NO LEER** todos los archivos del proyecto a menos que sea estrictamente necesario. Usa grep o busca solo lo que necesites.
- **NO MODIFICAR** la lógica de lib/qr.ts ni lib/scan-core.ts sin autorización.
- **VALIDAR** siempre con 
pm run build y 
px tsc --noEmit.
- Para pruebas, usar Postgres local (puerto 55432). NUNCA tocar producción.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
