# Manual técnico y de infraestructura

**GHL Hotel Lago Titicaca | GHL Ticketing Platform — Clon corporativo**  
Departamento de Sistemas / TI · Uso interno confidencial  
Versión documental 1.4 (revisión auditada) · Software 0.1.0 · Diciembre de 2026

| Control documental | Valor |
|---|---|
| Razón social | Pendiente de confirmación por Legal |
| Elaboración y cargo | Pendiente de identificación |
| Responsable receptor | Pendiente de designación |
| Fecha de entrega | Diciembre de 2026; día pendiente |
| Revisión | Pendiente de aprobación institucional |
| Referencia de código | Rama main; SHA auditado `f573497` (código previo a este commit documental) |
| Revisión documental | v1.4 — 9 de diciembre de 2026: GOOGLE_SHEET_ID corregido, credenciales de staff rotadas, integración de reseñas (SerpAPI) revisada |

## Índice

1. [Introducción y alcance](#1-introducción-y-alcance)
2. [Inventario de infraestructura](#2-inventario-de-infraestructura)
3. [Arquitectura](#3-arquitectura)
4. [Accesos y custodia](#4-accesos-y-custodia)
5. [Configuración y secretos](#5-configuración-y-secretos)
6. [Datos y almacenamiento](#6-datos-y-almacenamiento)
7. [Autenticación y permisos](#7-autenticación-y-permisos)
8. [Flujos operativos](#8-flujos-operativos)
9. [Integraciones](#9-integraciones)
10. [Instalación local](#10-instalación-local)
11. [Despliegue y reversión](#11-despliegue-y-reversión)
12. [Monitoreo y mantenimiento](#12-monitoreo-y-mantenimiento)
13. [Respaldos y restauración](#13-respaldos-y-restauración)
14. [Contingencia](#14-contingencia)
15. [Riesgos y plan de mejoras](#15-riesgos-y-plan-de-mejoras)
16. [Transferencia y aceptación](#16-transferencia-y-aceptación)
17. [Anexos y evidencias](#17-anexos-y-evidencias)

## 1. Introducción y alcance

Este manual describe la administración, instalación, despliegue, mantenimiento y recuperación de la plataforma corporativa de venta de entradas y control de eventos. Incluye checkout, emisión administrativa, ingreso QR, consumos, comunicaciones y auditoría. Está dirigido a personal autorizado de Sistemas, no a clientes.

**Base documental:** respuestas del responsable técnico a 30 preguntas en ocho bloques, complementadas con una auditoría de código y base de datos realizada el 8 de diciembre de 2026 sobre el repositorio local. Se verificaron versiones instaladas, esquema Prisma, migraciones, buckets, grants SQL, rutas, Server Actions, variables de entorno y riesgos de código. Los datos de infraestructura que solo existen en dashboards (planes, regiones de Vercel, backups, estado del bot, titularidad de cuentas) siguen siendo **declarados** y se marcan como **no verificables desde el repositorio**. **Pendiente** identifica información faltante; **recomendado** identifica procedimientos nuevos que requieren aprobación y prueba. Las correcciones de la revisión 1.1 prevalecen sobre el texto original. No se ejecutaron cambios ni pruebas en producción.

Estado declarado: desplegado en producción desde diciembre de 2026, sin eventos reales ejecutados con esta versión. No se han reportado errores críticos en la web, pero no existen pruebas de carga ni validación operativa integral. Bot suspendido por inactividad según declaración; nueva hoja de cálculo sin datos históricos. No equivale a certificación de disponibilidad o seguridad.

## 2. Inventario de infraestructura

| Servicio | Recurso / ubicación | Plan declarado | Función |
|---|---|---|---|
| GitHub | GHL-Ticketing-Org/ghl-ticketing-platform (privado) | Free | Código e historial |
| Vercel | ghl-ticketing-platform; scope GHL_HLT_SISTEMAS; iad1 | Hobby | Web y API |
| Supabase | nmgogfvfkqgjtlavdwmb; us-east-1 inferida del pooler | Free | PostgreSQL y Storage |
| Render | ghl-whatsapp-bot; Oregon | Free | Bot Node.js |
| MongoDB Atlas | GHL Sistemas / GHL Ticketing; Cluster0 por confirmar; AWS us-east-1 | M0 | Sesión Baileys |
| Google Cloud | project-3a6ba3c2-38f6-4203-bd2 | Prueba declarada | Sheets API |
| Gmail | glt.soporteti@gmail.com | Gratuito | SMTP |

Producción: https://ghl-ticketing-platform.vercel.app. Local: http://localhost:3000. Bot: https://ghl-whatsapp-bot.onrender.com. Dominio corporativo futuro; DNS a cargo de Sistemas, sin subdominios adicionales declarados. Repositorio: https://github.com/GHL-Ticketing-Org/ghl-ticketing-platform. Rama main. La rama `pr-8-design-system` no está presente en el clon auditado (solo `main` y `origin/main`); verificar su existencia en el remoto antes de citarla.

Coste recurrente declarado: USD 0, no validado contra facturación. Límites declarados: Supabase 500 MB de DB y 1 GB Storage; Render 750 horas/mes y suspensión tras 15 minutos; Vercel 100 GB de transferencia; Gmail 500 envíos/día; GCP crédito de prueba USD 300/90 días. Verificar vigencia, cuotas, elegibilidad y consumo en cada cuenta antes de un evento. Hobby no debe asumirse apto para explotación comercial; evaluar plan comercial. El fin de la prueba de GCP no implica necesariamente que Sheets API deje de funcionar; revisar facturación y cuotas. Una alerta presupuestaria no es un límite de gasto. Administración aprueba costes y Sistemas controla consumo.

## 3. Arquitectura

```mermaid
flowchart TD
 U[Clientes y personal] -->|HTTPS| V[Next.js en Vercel]
 G[GitHub main] --> V
 G --> R[Bot en Render]
 V -->|Prisma SQL| P[(PostgreSQL Supabase)]
 V -->|SDK servidor| S[Supabase Storage]
 V -->|Sheets API| H[Google Sheets]
 V -->|SMTP TLS| E[Gmail]
 V -->|HTTPS POST /send-ticket| R
 R --> M[(MongoDB Atlas)]
 R <-->|Baileys WebSocket| W[WhatsApp]
```

Monorepositorio con dos unidades de despliegue. No hay comunicación inversa Render–Next.js: el bot solo expone `GET /health` y `POST /send-ticket`; Next.js lo invoca, nunca al revés. PostgreSQL es la fuente operativa; Sheets es una proyección de auditoría no bloqueante. **Local está confirmado contra la misma base Supabase que producción** (`.env` y `.env.local` apuntan al proyecto `nmgogfvfkqgjtlavdwmb`). El alcance de Preview no se puede verificar desde el repositorio: depende de los *scopes* configurados en Vercel; verificar en el dashboard antes de asumir aislamiento.

| Tecnología | Versión verificada |
|---|---|
| Next.js App Router / React / TypeScript | 16.4.6 / 19.3.1 / 5.9.3 |
| Prisma / PostgreSQL | 5.22.0 (CLI y cliente) / 17.12 aarch64-linux-gnu |
| Node.js / npm (equipo local) | 24.20.0 / 11.19.0 |
| Node.js del bot (Docker) | 20-slim (`node:20-slim`); `engines: >=20` |
| NextAuth / bcryptjs | 5.0.0-beta.32 (Auth.js v5, `@auth/core` 0.41.3) / 3.0.3 (coste 10) |
| Baileys / Nodemailer | 6.7.24 / 8.0.11 |
| jsPDF / qrcode / googleapis / Supabase SDK | 4.2.1 / 1.5.4 / 189.0.0 / 2.118.0 |

Estas versiones provienen de `package.json` y `package-lock.json` (raíz y `whatsapp-bot/`) y del entorno local auditado. La raíz **no fija `engines`** ni tiene `.nvmrc`/`.node-version`; el bot sí queda fijado a Node 20 en su Dockerfile. Node 20 está fuera de soporte: evaluar Node 24 LTS, probar y fijar la versión en la raíz y en Vercel.

| Ruta declarada | Función |
|---|---|
| app/ | App Router, API, eventos, admin, scanner, mozos |
| components/ | UI y formularios |
| lib/ | Lógica, auth, QR e integraciones |
| prisma/ | Esquema, seed, migraciones |
| whatsapp-bot/ | Servicio independiente; index.js |
| public/ | Recursos estáticos |
| middleware.ts | Protección de rutas |
| next.config.ts | Configuración Next.js |

## 4. Accesos y custodia

Titular declarado de las cuentas de infraestructura: `ghl.hlt.sistemas@gmail.com`, bajo Sistemas. SMTP utiliza una cuenta distinta. Se declara 2FA y un único administrador principal; verificar recuperación, titularidad y acceso efectivo. No compartir cuentas personales ni secretos por correo o chat.

| Recurso | Acceso requerido | Custodio | Referencia de bóveda propuesta |
|---|---|---|---|
| GitHub | Owner organización, repositorio | Sistemas | GHL/GitHub |
| Vercel | Administrador proyecto/scope | Sistemas | GHL/Vercel |
| Supabase | Administrador organización/proyecto | Sistemas | GHL/Supabase |
| Render | Administrador servicio | Sistemas | GHL/Render |
| Atlas | Administrador proyecto y usuario DB separado | Sistemas | GHL/Atlas |
| GCP / Sheets | IAM administrador; service account editor hoja | Sistemas | GHL/GCP |
| Correo titular | Recuperación y 2FA | Sistemas | GHL/Correo-titular |
| Gmail SMTP | Titular y App Password | Sistemas | GHL/SMTP |
| WhatsApp | Dispositivo y sesión vinculada | Sistemas | GHL/WhatsApp |
| Aplicación | Superadmin nominal | Sistemas | GHL/App-admin |

Referencias de bóveda son propuestas, no entradas confirmadas. Usar gestor corporativo aprobado (p. ej. Bitwarden o 1Password); designar segundo administrador, custodiar códigos de recuperación, probar recuperación, retirar permisos del desarrollador tras transferencia y otorgar acceso temporal nominal para soporte. Registrar fecha, responsable, alcance y expiración. No almacenar QR de vinculación, secretos o sesiones en documentación.

### 4.1 Credenciales de la aplicación (personal)

Contraseñas rotadas el **9 de diciembre de 2026**; reemplazan las credenciales fijas del seed (`SuperAdmin2026!`, `Coord2026!`, `Scanner2026!`, `Waiter2026!`), que ya **no** son válidas. La rotación se ejecuta con `scripts/update-staff-passwords.ts` (lee las claves desde variables de entorno, no las guarda en el repositorio).

| Rol | Usuario | Contraseña vigente | Panel |
|---|---|---|---|
| Superadmin | `superadmin@ghl.com` | `GHLadmin2026` | `/admin` |
| Coordinador | `coordinador@ghl.com` | `GHLcoord2026` | `/coordinador` |
| Seguridad / Scanner | `scanner@ghl.com` | `GHLscan2026` | `/scanner` |
| Mozo | `mozo@ghl.com` | `GHLmozo2026` | `/mozos` |

> **Uso interno.** Estas contraseñas son de arranque y deben migrarse a la bóveda corporativa y rotarse de forma periódica (recomendado: cada 90 días o ante cualquier sospecha). No reutilizarlas en otros servicios ni compartirlas por correo o chat. La rotación se hace con:
>
> ```bash
> SUPERADMIN_PASSWORD="…" COORDINATOR_PASSWORD="…" \
> SCANNER_PASSWORD="…" WAITER_PASSWORD="…" \
> npx tsx scripts/update-staff-passwords.ts
> ```

## 5. Configuración y secretos

Variables verificadas en `.env`, `.env.local`, `.env.example` y `lib/env.ts`; valores sensibles omitidos. Local usa `.env` (solo `DATABASE_URL` y `DIRECT_URL`, para Prisma CLI) y `.env.local` (resto de variables). `.env.example` existe y `.gitignore` excluye `.env*`. **No se pudo verificar desde el repositorio** si Preview y Production comparten variables: depende de los *scopes* de Vercel; sí se confirmó que el entorno local usa la misma base Supabase que producción.

| Variable Vercel | Finalidad / tratamiento |
|---|---|
| DATABASE_URL | SQL pooler; secreto; puerto 6543, pgbouncer=true, connect_timeout=30 |
| DIRECT_URL | SQL directo para administración; secreto; puerto 5432 |
| NEXT_PUBLIC_SUPABASE_URL | https://nmgogfvfkqgjtlavdwmb.supabase.co |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | **Sin uso en el código**: figura en `UNUSED_ENV_VARS` (`lib/env.ts`) y no está en `.env` ni `.env.example`. Si existe en Vercel, retirarla o documentarla como legado. |
| SUPABASE_SERVICE_ROLE_KEY | Secreto exclusivo servidor |
| AUTH_SECRET | Secreto de firma/cifrado de sesión de Auth.js v5; el código prefiere `AUTH_SECRET`. En local solo está definido `NEXTAUTH_SECRET`. |
| NEXTAUTH_SECRET | Alias legado de `AUTH_SECRET`; se usa si `AUTH_SECRET` no existe. |
| NEXTAUTH_URL | URL de producción |
| NEXT_PUBLIC_APP_URL | URL pública de aplicación |
| QR_SECRET | Firma QR; secreto crítico. **Si falta, `lib/qr.ts` usa el fallback hardcodeado `fallback-super-secret-key-change-in-prod`**, lo que anula la seguridad de la firma. |
| GOOGLE_SHEET_ID | `1bK4SAy_mtQUAV7Ko4zKUZOZlIyqlfR8JZZI8QP9a7sI` (hoja **GHL Ticketing - Producción**, la misma que usa el despliegue y `.env.local`). El valor `1Xi6mVdr…` (“GHL Informes - Ventas”) pertenece al proyecto antiguo y **no** debe configurarse aquí. |
| GOOGLE_SERVICE_ACCOUNT_JSON | Credencial JSON privada |
| GMAIL_USER | glt.soporteti@gmail.com |
| GMAIL_APP_PASSWORD | Secreto SMTP |
| WHATSAPP_BOT_TOKEN | Secreto compartido con Render |
| WHATSAPP_BOT_URL | URL de Render |
| WHATSAPP_ENABLED | `"false"` desactiva los envíos desde Next.js; por defecto habilitado. No definido en local. |
| NEXT_PUBLIC_WHATSAPP_EJECUTIVO | Contacto comercial declarado; confirmar vigencia |
| WHATSAPP_BOT_TIMEOUT_MS | Opcional; valor por defecto 60 000 ms en `lib/whatsapp.ts`. No definido en local. |
| CRON_SECRET | Se usa en los 6 endpoints `/api/cron/*` con `Authorization: Bearer`. No hay scheduler configurado. |
| INTERNAL_SECRET | Secreto alternativo para `/api/test-email`; no es una variable de negocio. |
| TICKET_ACCESS_SECRET | Opcional; si falta, los enlaces de acceso usan `QR_SECRET`. |

| Variable Render | Valor / origen |
|---|---|
| MONGODB_URI | Secreto conexión Atlas; `sync:false` en `render.yaml` |
| MONGODB_DB | ghl_ticketing (`render.yaml`) |
| MONGODB_AUTH_COLLECTION | baileys_auth; **valor por defecto del código**, no figura en `render.yaml` |
| WHATSAPP_SESSION_ID | principal (`render.yaml`) |
| WHATSAPP_BOT_TOKEN | Mismo secreto que Vercel (`sync:false`) |
| WHATSAPP_BOT_HOST | 0.0.0.0 (`render.yaml`) |
| PORT | Inyectado por Render; local 3001 (`Dockerfile`) |
| WHATSAPP_DEFAULT_COUNTRY_CODE | 51 (`render.yaml`) |
| WHATSAPP_AUTO_REPLY | true (`render.yaml`) |
| WHATSAPP_TYPING_DELAY_MS | 3000; **valor por defecto del código**, no figura en `render.yaml` |
| WHATSAPP_WELCOME_COOLDOWN_MS | 3600000; **valor por defecto del código**, no figura en `render.yaml` |
| WHATSAPP_WELCOME_MESSAGE | Texto por defecto del código; opcional, no configurado en `render.yaml` |
| WHATSAPP_LOG_LEVEL | silent (`render.yaml`) |
| WHATSAPP_BOT_PORT | 3001; solo local/VPS; Render inyecta `PORT` y tiene prioridad |

**Acción urgente:** tratar credenciales compartidas durante el levantamiento como potencialmente comprometidas. Rotar contraseña DB (ambas URLs), clave privilegiada Supabase, `AUTH_SECRET`/`NEXTAUTH_SECRET` (puede invalidar sesiones), App Password y token bot coordinadamente. Revisar claves GCP y Atlas y rotarlas si expuestas. `QR_SECRET` requiere plan de reemisión y contención (sección 14); mientras no esté definido, el fallback hardcodeado permite forjar QR. Cambiar la contraseña inicial del Superadmin y eliminar las credenciales fijas del seed, que también incluyen coordinador, scanner y waiter (**hecho el 9 de diciembre de 2026**: credenciales rotadas, ver §4.1). Verificar revocación de valores anteriores y revisar logs. El resto de rotaciones (DB, claves de Supabase/GCP/Atlas, SMTP, token del bot) sigue pendiente.

## 6. Datos y almacenamiento

PostgreSQL 17.12 verificado; DB `postgres`. Pooler `aws-2-us-east-1.pooler.supabase.com:6543`; usuario `postgres.nmgogfvfkqgjtlavdwmb`; conexión directa `db.nmgogfvfkqgjtlavdwmb.supabase.co:5432` con usuario `postgres`. Confirmar conectividad IPv6 o alternativa de sesión compatible para administración. Prisma usa credenciales SQL, no la clave API service role.

Esquemas verificados: public, auth, storage, realtime, vault, extensions, graphql, graphql_public. Extensiones: pg_stat_statements, pgcrypto, plpgsql, supabase_vault, uuid-ossp. Hay 29 tablas en `public`; **RLS está deshabilitado en las 29**. Grants verificados: `anon` y `authenticated` tienen `REFERENCES`, `TRIGGER` y `TRUNCATE` sobre las 29 tablas, pero **no** tienen `SELECT`, `INSERT`, `UPDATE` ni `DELETE`. Es un privilegio excesivo (no cumple mínimo privilegio), aunque no habilita lectura/escritura directa por PostgREST. Las tablas internas de `storage` sí tienen RLS habilitado, pero no hay políticas: el acceso se hace con `service_role`, que las omite. No habilitar políticas a ciegas en producción.

Entidades identificadas: Event, Order, OrderItem, Ticket, User, Role, EventZone, EventProduct, CatalogItem, Venue, ScanLog, DeliveryLog, AuditLog, EmailLog, SheetSyncQueue, SiteContent, GoogleReview. El esquema tiene **860 líneas** y está disponible en `prisma/schema.prisma` (29 modelos). Siete de las 29 tablas son legado B2B (`Salon`, `Propuesta`, `PropuestaItem`, `Pago`, `Voucher`, `AdminUser`, `ItemCatering`); las 22 restantes corresponden a la plataforma de ticketing. El ERD exacto puede reconstruirse del schema; este documento solo declara dependencias funcionales.

```mermaid
flowchart LR
 Event --> EventZone
 Event --> EventProduct
 Order --> OrderItem
 Order --> Ticket
 Ticket --> ScanLog
 OrderItem --> DeliveryLog
 User --> AuditLog
 Order -. sincronización .-> SheetSyncQueue
```

Diagrama conceptual de dependencias funcionales, no ERD ni declaración de claves foráneas.

Migraciones: 18 archivos y `migration_lock.toml` verificados; **no existe `_prisma_migrations`** (`to_regclass` devuelve `NULL`). Se usa `prisma db push` manual; `build` no migra; `postinstall` solo genera el cliente. Seed `prisma/seed.ts` mediante `tsx`; crea Superadmin, coordinador, scanner y waiter iniciales con credenciales fijas (omitidas aquí). **No existe el script `npm run seed`**; el seed se ejecuta con `npx prisma db seed`. No ejecutar seed ni db push sobre producción sin autorización y revisión. Regularización recomendada: respaldar, restaurar en entorno aislado, comparar esquema real y migraciones, construir baseline que represente el estado real, probar y solo entonces registrar baseline con `prisma migrate resolve --applied <baseline_validado>`; adoptar `prisma migrate deploy`. No marcar las 18 migraciones indiscriminadamente.

| Bucket | Contenido | Acceso | Límite verificado |
|---|---|---|---|
| eventos-images | Portadas y posters | Público | 5 MB en código |
| venues | Salones | Público | 5 MB en código; acepta cualquier `image/*` |
| galeria-feed | Galería | Público | 5 MB en código |
| eventos-videos | Videos Home MP4 | Público | Sin límite de bucket (`NULL`); sin límite específico confirmado en código |

Imágenes: `/api/admin/upload` restringe a JPEG/PNG/WebP y 5 MB; `venues` acepta cualquier `image/*` y 5 MB, por lo que el MIME real debe validarse en ese flujo. Subidas multipart vía API servidor con service role; `getPublicUrl`; PDF y QR generados bajo demanda. No hay políticas Storage ni limpieza automática de huérfanos. Público significa lectura pública, no permiso universal de escritura. Revisar límites globales y de funciones, MIME real, tamaño y autorización. No alojar tickets privados en buckets públicos.

## 7. Autenticación y permisos

NextAuth 5.0.0-beta.32 (Auth.js v5) con provider Credentials, email/contraseña, bcryptjs (coste 10) y sesión JWT de 30 días. El middleware protege `/admin`, `/coordinador`, `/scanner`, `/mozos`, `/mi-cuenta`, `/login` y `/acceso`. Superadmin crea personal; checkout registra CONSUMER. Recuperación por OTP y enlace temporal implementada. `isActive:false` bloquea el login; la revocación inmediata de un JWT ya emitido no está implementada (el middleware no consulta `isActive` por request). Validar autorización en cada API y acceso a objetos, expiración OTP, límites de intentos y revocación.

| Función | Superadmin | Coordinador | Scanner | Mozo |
|---|---|---|---|---|
| Dashboard | Sí | Sí | No | No |
| Crear/editar/eliminar eventos | Sí | No | No | No |
| Emitir/registrar ventas/reenviar | Sí | Sí | No | No |
| Cancelar/reembolsar orden (tickets → CANCELLED) | Sí | Sí | No | No |
| Escanear ingreso | Sí vía Server Action* | No | Sí | No |
| Escanear consumos / entregar | Sí vía Server Action* | No | No | Sí |
| Consultar asistentes | Sí | Sí | Solo validación | No |
| Exportar reportes | Sí | Sí | No | No |
| Gestionar usuarios/configuración | Sí | No | No | No |
| Consultar AuditLog (API) | Sí | Sí | No | No |
| Revertir consumos | No localizado en el código | No localizado en el código | No | No |

\*La restricción es de UI/middleware, no de la Server Action: `/scanner` redirige al Superadmin a `/admin`, pero `processScan` (`app/actions/scan.ts`) acepta `SCANNER`, `WAITER` y `SUPERADMIN`; `deliverProduct` (`app/actions/mozos.ts`) acepta `WAITER` y `SUPERADMIN`, y el middleware permite `/mozos` al Superadmin. El Coordinador se filtra por `Event.coordinatorId` en su panel; **Scanner y Mozo no tienen asignación de evento en el esquema** (`User` no tiene `eventId`) y pueden validar tickets de cualquier evento. CONSUMER compra y consulta sus propios tickets, historial y PDF; verificar aislamiento. No conceder privilegios adicionales sin autorización.

## 8. Flujos operativos

Eventos: conciertos, buffets, kermeses, corporativos, fiestas, teatro. Entradas: general, VIP, zonas, mesas, consumos individuales. Checkout y emisión administrativa. Modalidades: total, adelanto 50%, porcentaje personalizado mínimo, pago en puerta. Medios de pago y pasarela efectiva pendientes; confirmación manual por voucher o automática según configuración declarada, sin evidencia del mecanismo de acreditación. No equiparar estado PAID con pago bancario verificado sin conciliación.

Order: PENDING, AWAITING_CONFIRMATION, PENDING_BALANCE, PAID, FAILED, REFUNDED, CANCELLED, EXPIRED. Ticket: VALID, USED, CANCELLED, TRANSFERRED. Transiciones exactas pendientes. Aforo por EventZone.capacity; transacciones atómicas declaradas para evitar sobreventa; cancelación libera capacidad si corresponde. Reembolso monetario externo; REFUNDED registra estado, no garantiza devolución. Código PREFIX-AÑO-CORRELATIVO, ejemplo GALA-2027-00001. Identificador CUID.

```mermaid
flowchart TD
 A[Checkout o emisión administrativa] --> B[Orden y control de aforo]
 B --> C[Confirmación según modalidad]
 C --> D[Ticket y QR]
 D --> E[Correo / enlace WhatsApp / cuenta web]
 E --> F[Scanner: ingreso]
 F --> G[Mozo: consumos]
 B -.-> H[Auditoría Sheets]
 F -.-> H
 G -.-> H
```

QR: `lib/qr.ts` firma un **JWT** con `jose`, `alg: HS256` (HMAC-SHA256), claims `ticketCode`, `orderCode`, `eventId`, `zoneId`, `iat` y **`exp` de 1 año**; la codificación Base64 URL-safe es la propia del JWT. **No es un JSON firmado ad hoc ni carece de expiración.** Si `QR_SECRET` falta, se usa el fallback hardcodeado `fallback-super-secret-key-change-in-prod`. Validación online de firma, evento, zona y estado en `lib/scan-core.ts`; `updateMany` condicionado `VALID→USED`; `ScanLog` registra resultado. **No existe `/api/ticket/[code]/validate`**: el escaneo es el Server Action `processScan` (`app/actions/scan.ts`). Rutas reales de ticket: `GET /api/ticket/[code]`, `/api/ticket/[code]/qr` y `/api/ticket/[code]/pdf`. Comprobar autorización, atomicidad y registro consistente. QR firmado no cifra datos ni impide copia; primer uso válido consume entrada.

Mozo usa mismo QR tras ingreso, consulta OrderItem y entrega parcial; deliveredQuantity y DeliveryLog controlan cantidades. Transacción `Serializable` verificada en `deliverProduct`; comprobar reintentos ante conflictos. Superadmin puede revertir. **No existe `/api/mozos/deliver`**: la entrega es el Server Action `deliverProduct` (`app/actions/mozos.ts`). No existe modo offline. Probar doble escaneo concurrente, sobreventa, entrega simultánea, cancelación, saldo pendiente y aislamiento por evento antes de operar.

## 9. Integraciones

### Sheets

Proyecto GCP indicado en inventario; Sheets API; cuenta `bot-sheets@project-3a6ba3c2-38f6-4203-bd2.iam.gserviceaccount.com` **declarada** (no verificable: `GOOGLE_SERVICE_ACCOUNT_JSON` está vacío en el entorno local), permiso Editor de hoja. ID verificado contra `.env.local`: `1bK4SAy_mtQUAV7Ko4zKUZOZlIyqlfR8JZZI8QP9a7sI`. Nombre de documento pendiente. Archivos `lib/google-sheets.ts` y `lib/sheets.ts`. Pestañas: DASHBOARD, EVENTOS, ÓRDENES, TICKETS, CONSUMOS, AUDITORÍA, USUARIOS, AMPLIACIONES DE AFORO, ESCANEOS, RESERVAS. Columnas exactas pendientes. Escritura unidireccional por ventas, escaneos, eventos y stock. `SheetSyncQueue` PENDING/SYNCED/FAILED, `retries < 3` y clave `orderId`; verificar idempotencia por entidad. **No hay scheduler configurado en el repositorio**; existen 6 endpoints `/api/cron/*` protegidos con `CRON_SECRET` (retry-emails, retry-sheets, abandoned-cart, weekly-report, reminder-24h, expire-orders), invocables manualmente; no se puede verificar un cron externo. No bloquea venta. Nueva hoja sin histórico; reconstruir desde DB con conciliación y deduplicación, no importar datos sin control.

### Correo

`app/actions/email.ts` (SMTP) y `lib/email.ts` (formato de recibos): `nodemailer` con `service: "gmail"`, pool de 3 conexiones, `socketTimeout` 8 s, `connectionTimeout` 5 s y `greetingTimeout` 5 s. Remitente `GMAIL_USER`; Reply-To variable. **No existe carpeta `emails/`**: las plantillas son HTML inline en `app/actions/email.ts`. PDF generado al vuelo y/o enlace. Tipos: confirmación de compra, entrega, reenvío, OTP, recuperación, registro, anulación y avisos administrativos. `EmailLog` con estados PENDING/SENT/FAILED; reintento manual desde panel y endpoint `/api/cron/retry-emails` (máximo 3 intentos, sin scheduler configurado). Verificar que enlaces exijan autorización adecuada y que errores no dupliquen órdenes.

### WhatsApp

Bot `whatsapp-bot/index.js`, cuenta personal, número vinculado pendiente de confirmar (distinto del contacto ejecutivo). Baileys no es API oficial; riesgo de suspensión y cambios de protocolo. Considerar WhatsApp Business Platform oficial. Sesión en Atlas, DB `ghl_ticketing`, colección `baileys_auth` (default del código), ID `principal`. Acceso de red 0.0.0.0/0 declarado; restringir mediante arquitectura compatible, usuario mínimo y TLS.

`GET /health`; `POST /send-ticket` con `x-bot-token`. Si `WHATSAPP_BOT_TOKEN` está vacío, el bot **no exige token**; verificar que esté definido en producción. Payload: `{"phone":"<destinatario autorizado>","message":"<texto y enlace>"}`. Respuesta `success/to/messageId` o `success/error`. Envía enlace, no PDF. Timeout 60 s (default de `lib/whatsapp.ts`). **No hay reintentos automáticos en `lib/whatsapp.ts`**: un fallo se registra como `whatsappError` en la orden y la venta continúa; no hay cola persistente. Auto respuesta de bienvenida con cooldown de una hora/contacto y retraso de 3 s si `WHATSAPP_AUTO_REPLY` no es `false`; los mensajes de ticket con enlace se dividen en dos partes. Reconexión y recuperación de sesión en el bot. Si sesión inválida, revisar logs privados y vincular desde dispositivo autorizado; no publicar QR. No iniciar dos instancias con misma sesión. No borrar colección sin autorización y plan de revinculación. Si cuenta suspendida, usar canales alternativos y procedimiento oficial de revisión; no eludir restricciones.

## 10. Instalación local

Requisitos verificados: Windows PowerShell/WSL, macOS o Linux; Git 2.x, npm 11.19.0 (local), VS Code opcional, Node 24.20.0 (local) o Node 20 para el bot. Docker y PostgreSQL local no son requeridos por la configuración actual, pero se recomienda DB aislada.

**Antes de ejecutar:** aprovisionar DB y Storage de pruebas, credenciales y destinatarios de prueba; deshabilitar comunicaciones reales. No usar configuración productiva. Revisar scripts postinstall y lockfile.

```bash
git clone https://github.com/GHL-Ticketing-Org/ghl-ticketing-platform.git
cd ghl-ticketing-platform
git checkout main
git rev-parse HEAD
node -v
npm -v
npm ci
npx prisma generate
npm run dev
```

Crear `.env.local` y `.env` según ejemplo sanitizado antes de ejecutar la aplicación; validar que ambos apunten a pruebas. Si DB nueva, aplicar esquema mediante procedimiento aprobado en entorno aislado. **No existe `npm run seed`**: usar `npx prisma db seed` solo tras revisar el seed y sustituir las credenciales fijas. Abrir localhost:3000. Scripts verificados: `npm run lint`, `npm run typecheck` (`tsc --noEmit`), `npm run config:check`, `npm run build`, `npm run start` (sirve build previo), `npm run db:push`, `npm run db:migrate` (`prisma migrate deploy`), `npx prisma studio` (acceso a datos, restringido). No hay CI ni `npm test`; existe `scripts/test-e2e-flow.ts`, un E2E manual contra `127.0.0.1:55432` que no está integrado en npm scripts. Prisma Studio nunca debe exponerse públicamente.

Bot local: desde raíz, `cd whatsapp-bot`, `npm ci`, `npm start`; configurar Atlas de prueba, sesión diferente, token de prueba y PORT=3001. Confirmar lockfile y script start. No usar sesión productiva concurrentemente.

## 11. Despliegue y reversión

| Ajuste | Vercel | Render |
|---|---|---|
| Tipo | Next.js | Web Service **Docker** (`runtime: docker`) |
| Rama | main | main |
| Root | ./ | whatsapp-bot |
| Install/build | `npm ci` / `next build` | `npm ci --omit=dev` (Dockerfile) |
| Start | Gestionado por Vercel | `node index.js` (CMD del Dockerfile) |
| Output | .next | No aplica |
| Región | iad1 (declarada; verificar en dashboard) | Oregon (`render.yaml`) |
| Node | 24.20.0 en local; setting de Vercel no verificable | `node:20-slim` |
| Auto deploy | Sí | Sí |
| Health | Pendiente endpoint | `/health` |
| Disco | No aplica | Sin disco persistente |

IDs de proyecto/servicio, duración de funciones y protección Preview pendientes. **No existe `vercel.json` ni `.nvmrc`/`.node-version`**; `next.config.ts` sí existe. **`Dockerfile` y `render.yaml` sí existen** y confirman `runtime: docker`, `rootDir: whatsapp-bot`, región Oregon, health `/health` y Node 20-slim. Render usa `PORT` dinámico. No se pudo verificar desde el repositorio que Preview y Production compartan variables: depende de los scopes de Vercel; lo confirmado es que el entorno local apunta a la misma base Supabase que producción. **No hay scheduler de cron configurado en el repositorio** (ni `vercel.json` ni workflow), pero existen 6 endpoints `/api/cron/*` que usan `CRON_SECRET` y pueden invocarse manualmente; un scheduler externo no es verificable desde el código. No asumir límites de plan ni que `/health` verifica la DB: responde `status`, `bot`, `ok`, `connected`, `account` y `uptimeSeconds`; comprobar códigos HTTP y capacidad real de envío.

Flujo actual declarado: push directo a main activa ambos despliegues (la protección de rama no es verificable desde el clon). Procedimiento recomendado: autorización de Sistemas, congelar cambios durante eventos, rama y PR revisada, pruebas aisladas, respaldo, registrar SHA y configuración, aprobar despliegue, verificar logs y smoke tests. No usar Preview actual para pruebas con escritura. Comandos previos: `npm run lint`, `npm run typecheck`, `npm run build`; añadir `npm audit` y revisión manual de resultados. No ejecutar `audit fix --force` sin pruebas.

Rollback Vercel: dashboard Deployments, seleccionar versión conocida y promover/revertir según opción disponible; comprobar URL, SHA y flujos. Render: Deployments, versión anterior si disponible; si no, desplegar commit aprobado mediante flujo controlado. Reinicio: dashboard Manual Deploy/Restart, revisar logs, health y sesión. Registrar tiempos y resultado. Rollback de código no revierte DB ni garantiza compatibilidad de esquema; no restaurar DB encima de datos nuevos sin conciliación.

## 12. Monitoreo y mantenimiento

| Fuente | Ubicación |
|---|---|
| Runtime y build | Vercel Logs / Deployments |
| PostgreSQL y Storage | Supabase Logs |
| Bot | Render Logs |
| Atlas | Monitoring |
| Sheets API | GCP APIs & Services |
| Correo | EmailLog |
| Auditoría | AuditLog |
| Ingreso | ScanLog |
| Consumos | DeliveryLog |
| Sincronización | SheetSyncQueue |

AuditLog tiene los campos `actorId`, `action`, `entity`, `entityId`, `before`, `after`, `ipAddress`, `userAgent` y `createdAt`; **no existe una columna `resultado`**. El endpoint `/api/admin/audit-log` permite **SUPERADMIN y COORDINATOR**. No es editable desde el panel y no implica inmutabilidad SQL. Sin retención definida. Revisar redacción de secretos y datos personales. No existen Sentry, Vercel Analytics, Speed Insights, Better Stack, UptimeRobot ni alertas configuradas; tampoco panel de errores ni estado de integraciones. Soporte manual por desarrollador, sin horario ni contacto formal.

Programa recomendado (no implementado):

| Cadencia | Control | Responsable propuesto |
|---|---|---|
| Continua | Disponibilidad web/bot, alertas y cuotas críticas | Sistemas |
| Diaria | Colas, correo fallido, health, backup DB, expiraciones | Sistemas |
| Semanal | Logs, vulnerabilidades, copia Git, Storage y revisión de errores | Sistemas |
| Mensual | Usuarios, permisos, consumo, dependencias, huérfanos | Sistemas/desarrollador |
| Trimestral | Restauración aislada, simulacro, revisión administradores | Sistemas |
| Antes de evento | Checklist y respaldo, congelación de cambios | Sistemas/Operaciones |
| Ante incidente | Contención y rotación coordinada | Sistemas |

Colas: consultar pendientes y antigüedad, identificar error, corregir credencial/cuota, reintentar desde mecanismo administrativo confirmado, verificar resultado y deduplicación. No editar estados manualmente sin procedimiento aprobado. Cron futuro: endpoint autenticado, bloqueo de ejecución concurrente, idempotencia, backoff, alertas y límites de intentos; validar frecuencia y plan. UptimeRobot puede monitorizar, no garantiza disponibilidad ni sustituye instancia adecuada.

Checklist propuesta antes de evento: verificar red principal y alternativa, aplicación, DB, aforo, usuarios asignados, equipos y baterías, ticket de prueba en entorno controlado, ingreso y consumos, SMTP, WhatsApp, colas, listado mínimo cifrado de contingencia, responsable TI y procedimiento manual. No iniciar evento sin autorización de Operaciones y Sistemas. Actualmente no existe protocolo formal.

## 13. Respaldos y restauración

No existen exportaciones externas confirmadas de PostgreSQL, Storage, Atlas, Sheets, secretos o configuración; GitHub conserva historial pero no copia independiente. Se declararon backups diarios de siete días en Supabase Free y Atlas M0, no verificados y no deben asumirse disponibles. No hay pruebas de restauración. Persistencia de sesión no equivale a backup.

**Procedimiento propuesto**, ejecutar solo por Sistemas en estación segura, con herramientas compatibles, credenciales desde bóveda, TLS, espacio suficiente y autorización. Cifrar archivos inmediatamente, registrar fecha UTC, SHA256, tamaño, versión y responsable; almacenar fuera del proveedor, acceso mínimo y copia adicional. Nunca subir dumps a Git.

```bash
# Variables PGHOST, PGPORT, PGUSER, PGDATABASE y autenticación
# configuradas de forma segura; usar conexión administrativa compatible.
export PGSSLMODE=require
pg_dump --format=custom --no-owner --no-acl --schema=public --file=ghl-public.dump
pg_restore --list ghl-public.dump
sha256sum ghl-public.dump
```

Este dump cubre public, no todo Supabase. Inventariar y respaldar aparte roles/grants, extensiones, configuración, esquemas administrados necesarios y objetos Storage mediante mecanismos compatibles con Supabase. No restaurar esquemas internos indiscriminadamente. Para recuperación de prueba, crear destino vacío aislado, preparar extensiones y dependencias, configurar variables PG hacia destino y verificar identidad antes de `pg_restore --exit-on-error --no-owner --no-acl --dbname="$PGDATABASE" ghl-public.dump`. Revisar errores, recuentos, restricciones, permisos y flujos; restablecer grants de forma explícita. No usar --clean sobre producción. Probar recuperación integral antes de declarar respaldo válido.

Git: `git clone --mirror https://github.com/GHL-Ticketing-Org/ghl-ticketing-platform.git ghl-ticketing-platform.git`; dentro del mirror, `git fsck --full` y `git bundle create ../ghl-ticketing.bundle --all`. Actualizar mirror periódicamente y comprobar clon desde bundle. LFS, issues y configuración GitHub requieren inventario separado si aplican.

Storage: exportar objetos de cada bucket mediante SDK/CLI compatible o rclone configurado y probado; guardar rutas, MIME, tamaño, checksum y configuración de acceso; restaurar en buckets de prueba y comprobar URLs. Atlas: evaluar mongodump/mongorestore compatibles con M0; usar configuración segura, cifrar sesión como credencial, restaurar aislado sin conectar WhatsApp simultáneamente. Sheets: exportar pestañas y fórmulas/configuración según necesidad; no usar como sustituto de DB. Configuraciones: inventario sanitizado de dashboards, IAM, regiones, variables y DNS; valores en bóveda separada.

Retención propuesta: 7 diarios, 4 semanales, 3 mensuales, ajustada por Legal y capacidad; prueba trimestral y antes de cambios críticos. Backup diario no cumple RPO de cinco minutos: evaluar PITR y mecanismos adicionales. Registrar RTO/RPO medidos en cada simulacro.

## 14. Contingencia

No existe plan formal ni red secundaria, equipos de reemplazo, listados offline, registro manual, personal TI presente o conciliación posterior. Objetivos propuestos por responsable: RTO 15 min durante evento, 4 h fuera; RPO PostgreSQL 5 min y Storage 24 h. No aprobados ni alcanzables de forma demostrada con infraestructura actual.

Activación propuesta: identificar incidente, registrar hora y alcance, designar líder Sistemas y enlace Operaciones, preservar logs, contener, comunicar estado, recuperar en orden de dependencias, validar, conciliar y cerrar con informe. No declarar recuperación solo por HTTP 200.

| Escenario | Respuesta propuesta |
|---|---|
| Vercel caído | Verificar estado proveedor y logs; detener ventas si inconsistencia; activar continuidad manual autorizada; recuperar y probar |
| Supabase caído | Suspender escrituras/validaciones; no aceptar QR como verificado; activar contingencia; revisar consistencia al volver |
| Pérdida DB | Aislar, preservar evidencia, restaurar último backup válido en destino nuevo, reconciliar ventas/ingresos y cambiar conexiones bajo aprobación; sin backup no hay recuperación garantizada |
| Pérdida Storage | Restaurar objetos y configuración; comprobar referencias; sin copia recuperar originales si existen |
| Render caído/suspendido | Revisar logs, iniciar/reiniciar, verificar health y envío controlado; usar correo/web mientras tanto |
| Sesión WhatsApp perdida | Detener instancias duplicadas, revisar Atlas, revincular QR privado con dispositivo autorizado |
| Cuenta WhatsApp suspendida | Canal alternativo, revisión oficial y evaluación de API oficial |
| Gmail falla | Verificar SMTP, cuota y credenciales; preservar solicitudes; reintentar sin duplicar; ofrecer descarga web |
| Sheets falla | Continuar operación si DB sana; preservar cola, corregir y resincronizar con deduplicación |
| GitHub inaccesible | Recuperar cuenta por administrador secundario; usar mirror/bundle si existe; evitar cambios sin trazabilidad |
| Credenciales filtradas | Revocar/rotar, revisar accesos y logs, evaluar alcance y notificación con Legal |
| QR_SECRET filtrado | Contener validación afectada, identificar tickets activos, coordinar reemisión y comunicación; revocar clave comprometida; verificar nuevo QR y rechazo del anterior |
| Despliegue defectuoso | Congelar cambios, rollback compatible, pruebas y conciliación |
| Correo titular perdido | Usar recuperación y administradores secundarios; contactar proveedores por canales oficiales; no depender de una sola cuenta |
| Internet hotel caído | Activar enlace alternativo si aprovisionado; de lo contrario suspender validación electrónica y activar protocolo manual autorizado |
| Equipo Scanner dañado | Revocar sesión si perdido, usar equipo de reemplazo asignado, verificar evento y permisos |

Continuidad manual propuesta: antes del evento generar listado mínimo autorizado de entradas y consumos con hora de corte, asignar un único registro maestro por zona, numerar operaciones manuales, identificar operador y hora, marcar ingresos y cantidades para impedir duplicados, escalar discrepancias y no admitir entradas no comprobables sin autorización de Operaciones. Al restablecer servicio, detener registros paralelos, conciliar con DB, registrar ajustes mediante funciones autorizadas y conservar evidencia protegida según política. No constituye validación criptográfica offline. Requiere simulacro, equipos, personal y aprobación previa. Durante incidente de firma comprometida, no confiar en QR antiguo aunque aparezca en un listado.

## 15. Riesgos y plan de mejoras

Priorización cualitativa propuesta, no pentest. P0 antes de primer evento; P1 antes de operación regular; P2 mejora planificada. Responsables y plazos sujetos a aprobación.

| Prioridad | Riesgo | Acción / criterio de cierre |
|---|---|---|
| P0 | Secretos expuestos y credenciales seed fijas (superadmin, coordinador, scanner, waiter) | Rotación comprobada, seed seguro, bóveda |
| P0 | Local comparte producción; Preview no verificable desde el repo | Confirmar scopes en Vercel; aislar DB, Storage y secretos; pruebas sin datos reales |
| P0 | RLS ausente y grants excesivos: `anon`/`authenticated` con REFERENCES, TRIGGER y TRUNCATE en las 29 tablas | Revocar privilegios, mínimo privilegio y pruebas de acceso; no hay DML otorgado hoy |
| P0 | `QR_SECRET` con fallback hardcodeado (`fallback-super-secret-key-change-in-prod`) | Exigir la variable en producción, eliminar el fallback y planificar reemisión |
| P0 | Superadmin puede ejecutar Server Actions de escaneo (`processScan`) y entrega (`deliverProduct`) | Confirmar si es intencional; separar permisos o documentarlo como capacidad administrativa |
| P0 | AuditLog consultable por Coordinador, no solo Superadmin | Confirmar alcance; restringir el endpoint si se requiere exclusividad |
| P0 | Sin backup independiente ni restauración | Copia cifrada y restauración probada |
| P0 | Sin continuidad offline ni redundancia | Protocolo aprobado, equipos/red alterna y simulacro |
| P0 | Sin evento real ni pruebas de carga (según declaración) | Pruebas funcionales, concurrencia y carga con criterios aprobados |
| P0 | Dependencia de cuenta titular única | Segundo administrador y recuperación probada |
| P1 | db push y migraciones sin historial | Baseline validado y migrate deploy |
| P1 | Plan Hobby y cuotas gratuitas (declarado) | Validar términos y capacidad; presupuesto aprobado |
| P1 | Bot fijado a Node 20 (EOL) y raíz sin `engines` | LTS compatible, pin en raíz y Vercel, build reproducible |
| P1 | JWT de 30 días y revocación incierta | Verificar estado del usuario y revocación en operaciones |
| P1 | Middleware no revalida `isActive` por request | Añadir comprobación o revocación de sesión |
| P1 | Atlas supuestamente abierto a todas IP (declarado) | Restringir red y privilegios con solución compatible |
| P1 | Baileys no oficial; Render suspendido según declaración | Canal alternativo, evaluar servicio pago y API oficial |
| P1 | Sin scheduler de colas: 6 endpoints existen pero no están programados | Programar cron autenticado, bloqueo de concurrencia, idempotencia y alertas |
| P1 | `NEXT_PUBLIC_SUPABASE_ANON_KEY` declarada pero sin uso | Retirarla o documentarla como legado; no exponer claves innecesarias |
| P1 | Sin monitoreo ni soporte formal | Alertas, responsables, escalamiento y guardia de eventos |
| P1 | Sin CI ni `npm test`; solo E2E manual | Integrar `scripts/test-e2e-flow.ts` en CI y proteger la rama |
| P1 | Datos personales sin revisión | Legal evalúa Ley 29733 y normativa aplicable, retención y derechos |
| P2 | Huérfanos Storage y límites de video | Inventario, límites, limpieza segura y respaldo |
| P2 | `venues` acepta cualquier `image/*` | Validar MIME real y restringir formatos en ese flujo |
| P2 | Configuraciones sin copia y dependencias sin auditoría | Inventario versionado sanitizado y revisión periódica |

Las órdenes **sí expiran**: `Order.expiresAt` existe y `/api/cron/expire-orders` las procesa; el riesgo real es que no haya un scheduler ejecutándolo. No declarar cumplimiento legal ni ausencia de vulnerabilidades. Revisar datos de clientes, IP, vouchers, logs, hojas y transferencias internacionales con Legal; minimizar acceso, definir conservación y eliminación, procedimiento de incidentes y contratos con proveedores.

## 16. Transferencia y aceptación

| Responsabilidad | Titular declarado posterior |
|---|---|
| Infraestructura, usuarios, seguridad, backups, secretos, autorización despliegue | Sistemas GHL |
| Código, incidentes, soporte eventos | Desarrollador original, temporal |
| Facturación | Administración GHL |
| Protección de datos | Legal GHL |

Duración, horario, SLA, contactos y alcance de soporte temporal pendientes. Designar suplente y escalamiento antes del primer evento. Entrega contemplada: código e historial, administración GitHub/Vercel/Supabase/Render/Atlas/GCP, correo titular y SMTP, dispositivo WhatsApp, secretos por bóveda, .env.example, esquema/migraciones y este manual. Manual usuario, capacitación y acta pendientes. Contemplado no significa entregado o comprobado.

### Acta de verificación propuesta

- [ ] Sistemas controla cuentas y recuperación; segundo administrador designado.
- [ ] Secretos transferidos por canal seguro y rotaciones verificadas.
- [ ] Accesos del desarrollador revisados y soporte temporal definido.
- [ ] Código corporativo disponible; SHA de entrega registrado.
- [ ] Instalación independiente en entorno aislado demostrada.
- [ ] Despliegue y rollback demostrados.
- [ ] Respaldo inicial generado y restauración comprobada.
- [ ] Bot vinculado y envío de prueba autorizado exitoso.
- [ ] Flujos críticos, concurrencia, carga y contingencia validados.
- [ ] Manual técnico revisado; manual usuario y capacitación programados.
- [ ] Riesgos residuales comunicados y aceptados por autoridad competente.
- [ ] Acta firmada por entregante y receptor.

Ningún criterio se marca cumplido sin evidencia. Registrar por cada uno fecha, responsable, enlace a evidencia y resultado. Firma entregante: pendiente. Firma receptor: pendiente. Aprobación Sistemas/Administración: pendiente.

## 17. Anexos y evidencias

Evidencias verificadas en esta revisión: `package.json` y lockfiles (raíz y bot), `prisma/schema.prisma` (860 líneas), `prisma/seed.ts`, 18 migraciones y `migration_lock.toml`, `auth.ts`, `auth.config.ts`, `middleware.ts`, `lib/qr.ts`, `lib/scan-core.ts`, `app/actions/scan.ts`, `app/actions/mozos.ts`, `lib/env.ts`, `lib/whatsapp.ts`, `lib/google-sheets.ts`, `lib/sheets.ts`, `lib/email.ts`, `whatsapp-bot/index.js`, `whatsapp-bot/Dockerfile`, `render.yaml`, `.env.example` y `next.config.ts`. También se verificaron versiones con `node -v`, `npm -v`, `npx prisma -v` y consultas SQL de solo lectura. Pendientes de verificación en dashboards: IDs Vercel/Render, planes y cuotas, backups, región Vercel, cluster Atlas, número WhatsApp vinculado, puerto SMTP real, límites efectivos, razón social y responsables. No adjuntar `.env` real, sesiones ni datos personales.

Consultas de inventario de solo lectura (SQL Editor autorizado):

```sql
SELECT version();
SELECT extname, extversion FROM pg_extension ORDER BY extname;
SELECT schemaname, tablename, rowsecurity FROM pg_tables WHERE schemaname='public';
SELECT grantee, privilege_type, count(*) FROM information_schema.role_table_grants
WHERE table_schema='public' AND grantee IN ('anon','authenticated','PUBLIC')
GROUP BY grantee, privilege_type;
SELECT id, name, public, file_size_limit, allowed_mime_types FROM storage.buckets;
SELECT schemaname, tablename, policyname, roles, cmd FROM pg_policies;
```

Referencias para validación posterior (no consultadas en esta auditoría): documentación oficial de [Prisma](https://www.prisma.io/docs), [Supabase](https://supabase.com/docs), [Vercel](https://vercel.com/docs), [Render](https://render.com/docs), [MongoDB Atlas](https://www.mongodb.com/docs/atlas/), [Google Sheets API](https://developers.google.com/workspace/sheets/api), [Next.js](https://nextjs.org/docs) y [Node.js](https://nodejs.org/en/about/previous-releases). Confirmar planes, comandos y compatibilidad antes de ejecutar.

### Cambios aplicados en la revisión 1.1

| Área | Corrección |
|---|---|
| Versiones | Next.js 16.4.6, React 19.3.1, TypeScript 5.9.3, Prisma 5.22.0, Node local 24.20.0, npm 11.19.0, NextAuth 5.0.0-beta.32, bcryptjs 3.0.3, Nodemailer 8.0.11, jsPDF 4.2.1, qrcode 1.5.4, googleapis 189.0.0, Supabase SDK 2.118.0 |
| Software | Versión de `package.json`: 0.1.0 (no 1.0.0) |
| Rutas | `/api/ticket/[code]/validate` y `/api/mozos/deliver` no existen: son los Server Actions `processScan` y `deliverProduct` |
| QR | JWT con `jose`, HS256, claims `ticketCode`/`orderCode`/`eventId`/`zoneId` y `exp` de 1 año; no es JSON sin expiración |
| QR | Documentado el fallback hardcodeado de `QR_SECRET` |
| Cron | `CRON_SECRET` se usa en 6 endpoints; no hay scheduler configurado |
| Órdenes | `Order.expiresAt` existe y hay `/api/cron/expire-orders` |
| Seed | No existe `npm run seed`; usar `npx prisma db seed` |
| AuditLog | Campos reales y acceso SUPERADMIN + COORDINATOR |
| Permisos | Superadmin puede ejecutar Server Actions de escaneo/entrega; Scanner/Mozo no tienen asignación por evento |
| Middleware | Incluye también `/mi-cuenta`, `/login` y `/acceso` |
| Variables | `NEXT_PUBLIC_SUPABASE_ANON_KEY` sin uso; añadidas `AUTH_SECRET`, `WHATSAPP_ENABLED`, `INTERNAL_SECRET`, `TICKET_ACCESS_SECRET`, `WHATSAPP_WELCOME_MESSAGE` |
| Render | Servicio Docker, `npm ci --omit=dev`; variables por defecto no presentes en `render.yaml` |
| Storage | `venues` acepta cualquier `image/*`; el resto restringe JPEG/PNG/WebP |
| Base de datos | Grants verificados: `anon`/`authenticated` con REFERENCES, TRIGGER y TRUNCATE, sin DML |
| Pruebas | Existe `scripts/test-e2e-flow.ts`; no hay CI ni `npm test` |
| Documentación | `schema.prisma` está disponible (860 líneas); rama `pr-8-design-system` no está en el clon auditado |
| Infraestructura | `Dockerfile` y `render.yaml` confirmados; Preview/Production no verificable desde el repo |

**Fin del documento — versión 1.4 para revisión institucional.**
