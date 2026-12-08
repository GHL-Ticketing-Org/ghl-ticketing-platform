# Auditoría del Sistema — GHL Ticketing & Eventos Premium

> Fecha: 18/11/2026 · Alcance: Autenticación, Admin SUPERADMIN, Coordinador, Scanner, Mozos y lógica compartida del Sistema.
> Excluido: `app/HomeClient.tsx`, `app/eventos/**`, `components/HeaderEvent.tsx`, `components/ticketing/CheckoutModal.tsx` y toda la UI pública de compra (solo se auditan sus contratos `/api/checkout` y `confirm.ts`).
> Auditoría de solo lectura: no se modificó ningún `.ts`, `.tsx`, `.prisma` ni `.css`.

## 0. Resumen ejecutivo

- **Estado general:** el flujo de dinero está bien encaminado (bloqueo `FOR UPDATE` de zonas, guard atómico en `confirmPayment` y en `processScan`), pero la superficie de APIs administrativas está abierta: cualquiera sin sesión puede crear un `SUPERADMIN`, crear eventos, subir archivos al bucket con `service_role` y exportar datos personales. Además, el checkout emite tickets `VALID` antes de cobrar y el scanner no verifica que la orden esté pagada.
- **Riesgos top:** (1) escalada de privilegios por `/api/admin/users`; (2) acceso gratis con QR de orden `PENDING`; (3) QR sin `eventId`/`zoneId` y scanner sin contexto de evento; (4) `getPeruDate()` guarda `paidAt`/`scannedAt` 5 horas antes en servidores UTC; (5) secretos de Google y `.env` presentes en el workspace.
- **Recomendación:** congelar el paso a producción hasta ejecutar la Fase 1 (PRs 1–5 del §8): cerrar todas las APIs admin con `requireRole`, exigir `Order.status === PAID` en escaneo/entrega, vincular el QR al evento y corregir fechas. El repo **no está sano** para el harness: `check-quality.ps1` termina con exit code **1** (180 errores de lint).

## 1. Mapa real de rutas del Sistema

Comando solicitado: `rg --files app lib prisma middleware.ts`. **`rg` no está instalado en el equipo** (`CommandNotFoundException`); se usó `Get-ChildItem -Recurse -File`. Árbol guardado en `docs/rutas-sistema.txt`.

| Ruta | Archivo page.tsx | Rol que la usa | Estado |
|---|---|---|---|
| `/acceso` | `app/acceso/page.tsx` | Público | ok |
| `/login` | `app/login/page.tsx` | Público | bug (open redirect, sin rate limit) |
| `/establecer-contrasena` | `app/establecer-contrasena/page.tsx` | CONSUMER (token) | bug (sin reenvío/recuperación) |
| `/admin` | `app/admin/page.tsx` | SUPERADMIN | ok visual / bug paginación |
| `/admin/auditoria` | `app/admin/auditoria/page.tsx` | SUPERADMIN | ok |
| `/admin/catalogo` | `app/admin/catalogo/page.tsx` | SUPERADMIN | ok (API sin auth) |
| `/admin/contenido` | `app/admin/contenido/page.tsx` | SUPERADMIN | ok |
| `/admin/espacios` | `app/admin/espacios/page.tsx` | SUPERADMIN | ok (sin listado) |
| `/admin/eventos` | `app/admin/eventos/page.tsx` | SUPERADMIN | ok |
| `/admin/eventos/crear` | `app/admin/eventos/crear/page.tsx` | SUPERADMIN | bug (usa API sin auth) |
| `/admin/eventos/[id]` | `app/admin/eventos/[id]/page.tsx` | SUPERADMIN | wip (no edita zonas/productos/accessModel) |
| `/admin/logistica` | `app/admin/logistica/page.tsx` | SUPERADMIN | bug (API sin auth; `scannedBy` no incluido) |
| `/admin/ordenes/[code]` | `app/admin/ordenes/[code]/page.tsx` | SUPERADMIN | ok |
| `/admin/reportes` | `app/admin/reportes/page.tsx` | SUPERADMIN | ok |
| `/admin/resenas` | `app/admin/resenas/page.tsx` | SUPERADMIN | ok |
| `/admin/tickets` | `app/admin/tickets/page.tsx` | SUPERADMIN | bug (buscador inerte) |
| `/admin/usuarios` | `app/admin/usuarios/page.tsx` | SUPERADMIN | bug (API sin auth, password en claro) |
| `/coordinador` | `app/coordinador/page.tsx` | COORDINATOR / SUPERADMIN | bug (sin filtro por evento) |
| `/coordinador/ordenes/[code]` | `app/coordinador/ordenes/[code]/page.tsx` | COORDINATOR / SUPERADMIN | ok |
| `/coordinador/tickets` | `app/coordinador/tickets/page.tsx` | COORDINATOR / SUPERADMIN | bug (buscador inerte, sin filtro) |
| `/scanner` | `app/scanner/page.tsx` | SCANNER / SUPERADMIN | bug (sin evento; ver §2/§4) |
| `/mozos` | `app/mozos/page.tsx` | WAITER (middleware también deja SUPERADMIN) | bug (SUPERADMIN cae en `/admin`) |
| `/mi-cuenta` | `app/mi-cuenta/page.tsx` | CONSUMER (middleware solo exige sesión) | bug (cualquier rol entra) |

### Componentes reales del layout Admin

| Componente | Archivo | Uso |
|---|---|---|
| Layout admin | `app/admin/layout.tsx` | Header + sidebar + main; **no** valida rol en servidor |
| Sidebar / nav | `components/admin/SidebarNav.tsx` | 12 links admin; reutilizado por coordinador con `isAdmin=false` |
| Topbar / perfil | `app/admin/layout.tsx:17-62` | Logo, "Panel Mozos", "Volver a la Web", avatar, logout |
| Breadcrumbs | **No existe** | No hay componente de migas; solo links "Volver" manuales |
| Logout | `components/admin/LogoutButton.tsx` | `signOut({ callbackUrl: "/login" })` |
| Cola Sheets | `components/admin/SheetSyncStatusCard.tsx` | KPIs + botón "Sincronizar Ahora" |
| Layout coordinador | `app/coordinador/layout.tsx` | Header/sidebar propios |

## 2. Flujo de autenticación (real, no el del informe)

```
[1] /acceso (público)
     ├─ "Ingresar como Cliente" → /login?callbackUrl=/mi-cuenta
     └─ "Ingresar como Staff"   → /login?callbackUrl=/admin
[2] /login  (app/login/page.tsx, client)
     ├─ signIn("credentials", {email,password,redirect:false})  → POST /api/auth/callback/credentials
     ├─ NextAuth v5 authorize(): prisma.user.findUnique(email) + bcrypt.compare
     │    └─ rechaza si !user || !passwordHash || !isActive
     ├─ getSession() → session.user.role (JWT)
     ├─ si callbackUrl empieza con "/" → window.location.href = callbackUrl   ← sin validar rol ni "//"
     └─ si no → switch por rol: SUPERADMIN→/admin, COORDINATOR→/coordinador,
                SCANNER→/scanner, WAITER→/mozos, CONSUMER→/mi-cuenta, otros→/
[3] middleware.ts (Edge, NextAuth(authConfig))
     ├─ matcher SOLO: /admin/:path*, /coordinador/:path*, /scanner/:path*,
     │                /mozos/:path*, /mi-cuenta/:path*, /login
     ├─ isLoggedIn = !!req.auth ; userRole = req.auth.user.role (JWT)
     ├─ /admin        → exige SUPERADMIN; otros roles → su panel (CONSUMER → /login)
     ├─ /coordinador  → COORDINATOR o SUPERADMIN
     ├─ /scanner      → SCANNER (SUPERADMIN → /admin)
     ├─ /mozos        → WAITER o SUPERADMIN
     ├─ /mi-cuenta    → solo sesión (cualquier rol)
     └─ /login + sesión → redirige al panel del rol
[4] Páginas / layouts
     ├─ app/admin/layout.tsx       → auth() solo para nombre; NO exige rol
     ├─ app/coordinador/layout.tsx → auth() solo para nombre; NO exige rol
     ├─ app/scanner/page.tsx       → exige SCANNER o SUPERADMIN (si no, /login)
     ├─ app/mozos/page.tsx         → exige WAITER exacto (si no, /login)
     └─ app/mi-cuenta/page.tsx     → auth(); si no, /acceso
[5] Server Actions / APIs
     ├─ requireRole(...) en confirm, scan (auth manual), mozos, order.cancelOrder,
     │  admin, accounting, cms, users.createStaffUser
     ├─ checkout: público por diseño
     └─ /api/admin/*: SIN middleware (matcher no cubre /api) y varias SIN auth propia
```

**Estrategia de sesión:** JWT explícita (`auth.config.ts:8`, `session: { strategy: "jwt" }`). No se usa `@auth/prisma-adapter` aunque esté instalado. El rol viaja en el token y **no se refresca** desde la BD.

### Diferencias con el informe del 17/11

No existe informe del 17/11 en el repositorio. `docs/` solo contenía `estructura.txt` y `estructura1.txt` (listados de carpetas, sin hallazgos). Se documenta como **no encontrado** (grep: `Get-ChildItem -Recurse -Filter *.md` y búsqueda de "17/11" → 0 resultados). Las diferencias relevantes son entre los **comentarios del código** y lo que el código hace:

- `lib/qr.ts:9-14` declara `QRPayload { ticketId, ticketCode, eventId, zoneId }`, pero `signQrToken` (línea 19) solo firma `{ ticketCode, orderCode }`; `verifyQrToken` castea sin validar campos.
- `app/actions/order.ts:9-16` dice que `createOrder` es "legado del flujo coordinador", pero **no tiene `requireRole`** y acepta `unitPrice` del cliente.
- `app/actions/users.ts` tiene `createStaffUser` correctamente protegido, pero la UI (`app/admin/usuarios/page.tsx:27`) usa `/api/admin/users`, que **no** tiene auth.
- `app/actions/admin.ts` protege `createEvent`, pero la UI (`app/admin/eventos/crear/page.tsx:245`) usa `/api/admin/events`, que **no** tiene auth.
- `components/admin/SheetSyncStatusCard.tsx:23` asume que `/api/cron/retry-sheets` es público; con `CRON_SECRET` configurado devuelve 401.
- `middleware.ts:57` permite SUPERADMIN en `/mozos`, pero `app/mozos/page.tsx:13` solo admite WAITER y lo devuelve a `/login` → `/admin`.

### Bugs P0/P1 de login/middleware/auth-guard/set-password

- **P0** `/api/admin/*` no pasa por middleware y varias rutas no validan sesión (ver B-01…B-05, B-32, B-33).
- **P1** El middleware confía en un JWT con rol estático: desactivar un usuario o cambiarle el rol no surte efecto hasta que expire el token (30 días por defecto). `isActive` solo se evalúa al hacer login (`auth.ts:25`).
- **P1** No hay rate limiting ni bloqueo por intentos en `/login` (`app/login/page.tsx`, `auth.ts:17-42`).
- **P1** No hay "olvidé mi contraseña" ni reenvío de activación. Si el token SET_PASSWORD de 7 días expira, el CONSUMER queda sin acceso (`lib/consumer-account.ts:106` solo envía correo cuando `isNewUser`).
- **P2** `callbackUrl` acepta `//evil.com` porque solo valida `startsWith("/")` (`app/login/page.tsx:44`) → open redirect.
- **P2** CONSUMER con `callbackUrl=/admin`: `/admin` → middleware → `/login` → middleware → `/mi-cuenta` (doble salto). **Sí queda bloqueado**, pero por rebote.
- **P2** SUPERADMIN con `callbackUrl=/mi-cuenta`: `/mi-cuenta` solo exige sesión, así que entra al panel de cliente sin problema (no hay separación de portales).
- **P2** Tokens SET_PASSWORD: expiran a 7 días, son de un solo uso (`usedAt`), reuso → 410. No hay rate limit en `POST /api/auth/set-password`; dos requests concurrentes pueden pasar juntos el chequeo `usedAt` (gana el último hash).

## 3. Fichas por archivo (ordenadas por módulo)

### 3.1 Autenticación

**`app/acceso/page.tsx`**
- Propósito: selector estático de portal (Cliente / Staff); no autentica.
- I/O: componente servidor sin props; renderiza dos `Link`.
- Dependencias: `next/link`, `lucide-react`.
- Efectos: ninguno.
- Bugs: ninguno funcional; copy "Consumer" visible al público (P2 cosmético).

**`app/login/page.tsx`**
- Propósito: formulario de credenciales; redirige por rol tras `signIn`.
- I/O: lee `?callbackUrl`; llama `signIn` + `getSession`; navega con `window.location.href`.
- Dependencias: `next-auth/react`, `sonner`, `lucide-react`.
- Efectos: crea sesión JWT (cookie); no escribe BD.
- Bugs: **P1** sin rate limit; **P2** open redirect `//` (`:44`); **P2** si `getSession()` devuelve rol vacío cae a `/` (`:37-62`); **P2** `@ts-ignore` (`:38`).

**`app/establecer-contrasena/page.tsx`**
- Propósito: formulario para fijar contraseña con token SET_PASSWORD.
- I/O: lee `?token`; POST `/api/auth/set-password` `{token,password}` → `{success}`/`{error}`.
- Dependencias: `useSearchParams`, `fetch`, `lucide-react`.
- Efectos: solo al enviar (API actualiza `User.passwordHash` y `AuthToken.usedAt`).
- Bugs: **P1** sin flujo de reenvío; **P2** valida el token recién al enviar; **P2** `setState` dentro de `useEffect` (lint `:34`).

**`app/api/auth/[...nextauth]/route.ts`**
- Propósito: expone `handlers` de NextAuth v5 (GET/POST).
- I/O: `export const { GET, POST } = handlers`.
- Dependencias: `@/auth`.
- Efectos: login/logout, cookie JWT.
- Bugs: ninguno.

**`app/api/auth/set-password/route.ts`**
- Propósito: validar token, hashear contraseña, marcar token usado.
- I/O: POST JSON `{token,password}` → `{success:true}` | `{error}` (400/404/410/500).
- Dependencias: `prisma`, `bcryptjs`.
- Efectos: `user.update(passwordHash,emailVerified,isActive)`, `authToken.update(usedAt)` en transacción.
- Bugs: **P2** sin rate limit; **P2** no invalida otros tokens/sesiones; **P1** no existe endpoint de recuperación.

**`lib/auth-guard.ts`**
- Propósito: `requireRole(...roles)` para Server Actions; lanza `AuthorizationError`.
- I/O: `requireRole("SUPERADMIN", ...)` → `{userId, role}`.
- Dependencias: `auth()`, `RoleName`.
- Efectos: ninguno (solo lectura de sesión).
- Bugs: **P1** el rol viene del JWT (stale); no consulta `isActive` ni la BD.

**`middleware.ts`**
- Propósito: control de acceso por ruta y rol en Edge.
- I/O: `auth((req) => NextResponse)`; matcher de 6 patrones.
- Dependencias: `authConfig`, `next-auth`.
- Efectos: redirecciones 307/302.
- Bugs: **P0** el matcher no cubre `/api/**` (`:82-90`); **P1** rol desde JWT sin refresh (`:12`); **P1** `/mi-cuenta` no valida rol (`:65-67`); **P2** `@ts-ignore` (`:11`).

**`auth.ts`**
- Propósito: NextAuth con provider Credentials y bcrypt.
- I/O: `authorize({email,password})` → `{id,email,name,role,phone,documentId}`.
- Dependencias: `prisma`, `bcryptjs`, `authConfig`.
- Efectos: lectura BD; emisión de JWT.
- Bugs: **P1** sin rate limit ni lockout (`:17-42`); **P2** email no se normaliza (`trim/lowercase`).

**`auth.config.ts`**
- Propósito: config Edge-compatible: pages, JWT, callbacks jwt/session.
- I/O: callbacks copian `id/role/phone/documentId` del user al token y a la sesión.
- Dependencias: `next-auth`.
- Efectos: define cookie/JWT.
- Bugs: **P1** `role` no se revalida; **P2** cinco `@ts-ignore`/`any` (`:13-30`); no fija `maxAge` explícito.

**`app/ClientLayout.tsx`**
- Propósito: envolver la app en `SessionProvider`.
- I/O: `{children}`.
- Dependencias: `next-auth/react`.
- Efectos: contexto cliente.
- Bugs: ninguno.

**`lib/consumer-account.ts`**
- Propósito: crear/recuperar usuario CONSUMER, token SET_PASSWORD y correo de bienvenida.
- I/O: `createOrGetConsumerAccount({orderId,orderCode,email,name,phone,document})` → `{userId,isNewUser,token?}`.
- Dependencias: `prisma`, `crypto`, `nodemailer`.
- Efectos: `user.create`, `authToken.create`, `order.update(userId)`, `sendMail`.
- Bugs: **P1** no captura P2002 en `user.create` (`:66`) → en carrera se pierde cuenta/token; **P1** fire-and-forget desde checkout puede morir tras la respuesta (`api/checkout:336-349`); **P1** segundo correo del mismo email no genera token si el primero expiró (`:55-106`).

**`app/mi-cuenta/page.tsx`**
- Propósito: portal del cliente con órdenes y tickets.
- I/O: `auth()`; `order.findMany` por `userId` **o** `buyerEmail`.
- Dependencias: `prisma`, `formatPrice`, `formatPeruTs`, `signOut`.
- Efectos: lectura BD; server action de logout.
- Bugs: **P1** cualquier rol con sesión puede entrar (sin chequeo de rol); **P2** importa iconos sin usar.

### 3.2 Admin (SUPERADMIN)

**`app/admin/layout.tsx`**
- Propósito: shell del panel admin (header, sidebar, main).
- I/O: `{children}`; `auth()` solo para nombre/iniciales.
- Dependencias: `auth`, `SidebarNav`, `LogoutButton`.
- Efectos: ninguno.
- Bugs: **P2** no valida rol en servidor (`:9`); **P2** muestra siempre "Superadmin" (`:52`); link `/mozos` inoperante para SUPERADMIN.

**`components/admin/SidebarNav.tsx`**
- Propósito: navegación admin/coordinador con estado activo.
- I/O: `{isAdmin?: boolean}`; `usePathname`.
- Dependencias: `next/link`, `lucide-react`.
- Efectos: ninguno.
- Bugs: **P2** `isActive` solo con igualdad exacta; subrutas (`/admin/eventos/crear`) no resaltan.

**`app/admin/page.tsx`**
- Propósito: dashboard de órdenes/KPIs/auditoría/cola Sheets.
- I/O: `searchParams.page`; 11 consultas en `Promise.all`.
- Dependencias: `prisma`, `formatPrice`, `SheetSyncStatusCard`.
- Efectos: lectura BD; botón dispara cron de Sheets.
- Bugs: **P2** "Mostrando 1 - 0" con 0 órdenes (`:427-431`); **P2** cálculo de "hoy" manual UTC-5 (`:98-101`) falla en servidor con TZ Lima; **P2** `Date.now()` en render (lint).

**`app/admin/eventos/page.tsx`**
- Propósito: listado de eventos con enlace a edición.
- I/O: `event.findMany` (sin paginar).
- Dependencias: `prisma`, `next/link`, iconos.
- Efectos: lectura.
- Bugs: **P2** sin paginación/buscador; usa `<img>` sin optimizar.

**`app/admin/eventos/crear/page.tsx`**
- Propósito: formulario completo de creación (zonas, precios, preventa, productos, imágenes).
- I/O: client; `fetch` a `/api/admin/upload` y POST `/api/admin/events`; `router.push`.
- Dependencias: `/api/admin/venues/list`, `/api/admin/catalog/list`, `/api/admin/catalog`, `/api/admin/upload`, `/api/admin/events`.
- Efectos: sube 3 imágenes al bucket y crea evento+zonas+productos.
- Bugs: **P0** la API destino no tiene auth (B-02/B-03); **P2** exige banner; **P2** no maneja errores de subida por archivo; **P2** `earlyPassPrice` se envía como string y el API hace `parseFloat`.

**`app/admin/eventos/[id]/page.tsx`**
- Propósito: editar contenido operativo y mantenimiento de un evento.
- I/O: `params.id`; server action `updateEventContent`.
- Dependencias: `prisma`, `updateEventContent`, `MaintenanceModeToggle`.
- Efectos: `event.update` + sync Sheets.
- Bugs: **P1** no permite editar zonas, productos, aforo ni `accessModel` (WIP); **P2** cambiar slug rompe enlaces/QR públicos.

**`app/admin/ordenes/[code]/page.tsx`**
- Propósito: detalle de orden y acciones de validación/reembolso.
- I/O: `params.code`; `order.findUnique` + último `EmailLog`.
- Dependencias: `AccountingModal`, `ConfirmPaymentButton`, `RefundOrderModal`.
- Efectos: lectura; los hijos ejecutan acciones.
- Bugs: **P2** muestra emojis en badges (`:248-250`) pese a la regla "sin emojis"; **P2** fechas sin `timeZone: America/Lima`.

**`app/admin/auditoria/page.tsx`**
- Propósito: timeline forense con filtros y paginación.
- I/O: `searchParams {page,action,actorId,from,to}`; `auditLog.count/findMany` + `user.findMany`.
- Dependencias: `prisma`.
- Efectos: lectura.
- Bugs: **P2** "Mostrando 1 - 0" con 0; filtros de fecha naive (zona servidor); **P2** `after.total` truthy oculta montos 0.

**`app/admin/tickets/page.tsx`**
- Propósito: últimos 100 tickets y estados.
- I/O: `ticket.findMany(take:100)`.
- Dependencias: `prisma`, `date-fns`.
- Efectos: lectura.
- Bugs: **P1** input de búsqueda no conectado (`:32-36`); **P2** `orderBy scannedAt desc` deja los no escaneados al final.

**`app/admin/usuarios/page.tsx`**
- Propósito: alta de personal (SCANNER/WAITER/COORDINATOR).
- I/O: POST `/api/admin/users` `{name,email,password,roleName}`.
- Dependencias: API admin users.
- Efectos: `user.create`.
- Bugs: **P0** API sin auth; **P2** contraseña en `type="text"` (`:81`); **P2** el API acepta cualquier rol, incluido SUPERADMIN, aunque el select no lo ofrezca.

**`app/admin/catalogo/page.tsx`**
- Propósito: crear ítems de catálogo con imagen.
- I/O: POST FormData a `/api/admin/catalog`.
- Dependencias: API catalog, Supabase Storage.
- Efectos: `catalogItem.create` + upload.
- Bugs: **P1** API sin auth (B-32); **P2** no lista el catálogo existente.

**`app/admin/espacios/page.tsx`**
- Propósito: crear venues con imágenes.
- I/O: POST FormData a `/api/admin/venues`.
- Dependencias: API venues, bucket `venues`.
- Efectos: `venue.create` + uploads.
- Bugs: **P1** API sin auth; **P2** trata como éxito una respuesta no-JSON (`:31-39`); **P2** no lista espacios.

**`app/admin/logistica/page.tsx`**
- Propósito: estado de entregas por evento.
- I/O: GET `/api/admin/events/list`, `/api/admin/logistics?eventId=`.
- Dependencias: APIs admin, iconos.
- Efectos: lectura.
- Bugs: **P1** API de logística sin auth; **P2** `order.tickets[0]?.scannedBy` nunca viene en el payload (`:101`) → siempre "Staff".

**`app/admin/reportes/page.tsx`**
- Propósito: descargas Excel/PDF por evento y cierre de caja.
- I/O: `/api/admin/events/list`, `/export/excel|pdf|cierre-caja`.
- Dependencias: `exceljs`/`jspdf` en servidor.
- Efectos: descargas; no escribe BD.
- Bugs: **P2** `useEffect` sin `selectedEventId` en deps (lint); **P2** fechas de filtro sin zona Lima.

**`app/admin/resenas/page.tsx`**
- Propósito: moderar reseñas (fijar/ocultar/sincronizar).
- I/O: `googleReview.findMany`; `ReviewActions`.
- Dependencias: `prisma`, server actions CMS.
- Efectos: lectura; hijos escriben.
- Bugs: **P2** importa 5 iconos sin usar; **P2** `syncGoogleReviewsFromApi` crea reseñas de ejemplo si falta `SERPAPI_KEY`.

**`app/admin/contenido/page.tsx`**
- Propósito: cargar CMS (`home_hero`, `home_gallery`, `about_us`, `faqs`).
- I/O: 4 `siteContent.findUnique`; pasa a `CmsContentEditor`.
- Dependencias: `prisma`, editor.
- Efectos: lectura.
- Bugs: ninguno funcional.

**`components/admin/CmsContentEditor.tsx`**
- Propósito: editor con tabs Hero/Galería/Nosotros/FAQ.
- I/O: props `initial*`; `saveSiteContent(key, content)`.
- Dependencias: server action CMS.
- Efectos: `siteContent.upsert`.
- Bugs: **P2** `any` en props; **P2** guarda por tab (no todo); **P2** URLs de imagen sin validación.

**`components/admin/ConfirmPaymentButton.tsx`**
- Propósito: ejecutar `confirmPayment` y mostrar feedback por `accessModel`.
- I/O: `{orderId,orderCode,buyerEmail,accessModel}`; FormData `{orderId,code}`.
- Dependencias: `confirmPayment`.
- Efectos: confirmación, tickets, email, Sheets.
- Bugs: **P2** si el correo falla dice "se reintentará automáticamente" pero no hay cron configurado; **P2** `window.location.reload` tras 2.5s.

**`components/admin/AccountingModal.tsx`**
- Propósito: enviar voucher a contabilidad por correo.
- I/O: `{order{...}}`; FormData `{orderId,code,voucher}`.
- Dependencias: `sendToAccounting`.
- Efectos: `sendMail` con adjunto + `queueSheetSync`.
- Bugs: **P2** sin validación de tamaño/tipo del voucher; HTML del correo sin escapar.

**`components/admin/RefundOrderModal.tsx`**
- Propósito: anular/reembolsar con motivo obligatorio.
- I/O: `{orderId,orderCode,orderTotal,backPath}`; `cancelOrder(orderId,reason)`.
- Dependencias: `cancelOrder`, router.
- Efectos: orden REFUNDED/CANCELLED, tickets CANCELLED, stock devuelto, AuditLog.
- Bugs: **P1** depende de `cancelOrder`, que no es atómico ante doble click (B-12).

**`components/admin/MaintenanceModeToggle.tsx`**
- Propósito: switch optimista de `isMaintenanceMode`.
- I/O: `{eventId,initialValue}`; `toggleMaintenanceMode`.
- Dependencias: server action admin.
- Efectos: `event.update`.
- Bugs: **P2** input hidden sin formulario; rollback solo si la promesa rechaza (la action puede devolver error sin lanzar).

**`components/admin/SheetSyncStatusCard.tsx`**
- Propósito: mostrar cola de Sheets y reintentar.
- I/O: `{pending,synced,failed}`; `fetch("/api/cron/retry-sheets")` sin headers.
- Dependencias: cron retry-sheets.
- Efectos: reprocesa `SheetSyncQueue`.
- Bugs: **P1** 401 cuando `CRON_SECRET` está configurado (`:23`); **P2** no envía `Authorization`.

**`components/admin/ReviewActions.tsx`**
- Propósito: sincronizar reseñas, crear manual, fijar/ocultar.
- I/O: `{mode,reviewId?,isPinned?,isHidden?}`; server actions CMS.
- Dependencias: `app/actions/cms`.
- Efectos: `googleReview.create/update`.
- Bugs: **P2** usa `alert()`; **P2** emojis de estrellas en el select.

**`components/admin/LogoutButton.tsx`**
- Propósito: cerrar sesión.
- I/O: botón; `signOut({callbackUrl:"/login"})`.
- Dependencias: `next-auth/react`.
- Efectos: borra cookie.
- Bugs: ninguno.

**APIs administrativas**

**`app/api/admin/users/route.ts`**
- Propósito: crear usuarios de staff.
- I/O: POST `{name,email,password,roleName}` → `{success}`/`{error}`.
- Dependencias: `prisma`, `bcryptjs`, `RoleName`.
- Efectos: `user.create` con rol arbitrario.
- Bugs: **P0** sin `auth()` ni `requireRole` (`:7`) → cualquiera crea un SUPERADMIN; **P2** P2002 no manejado.

**`app/api/admin/events/route.ts`**
- Propósito: crear evento con zonas/productos (usado por el wizard).
- I/O: POST JSON `{title,slug,description,type,accessModel,startsAt,endsAt,maxCapacity,venueId,bannerImage,posterImage,seatingMapImage,zones[],products[],...}` → `{success,eventId}`.
- Dependencias: `prisma`, `google-sheets`.
- Efectos: `event.create` con `zones.create`/`products.create`; sync Sheets + Auditoría.
- Bugs: **P0** sin auth (`:7`); **P1** `zones.map`/`products.map` revientan si faltan (`:71,88`); **P2** sin validación de `accessModel`/fechas.

**`app/api/admin/upload/route.ts`**
- Propósito: subir imagen al bucket `eventos-images` con `service_role`.
- I/O: POST FormData `file` → `{url}`.
- Dependencias: Supabase Storage.
- Efectos: archivo público en bucket.
- Bugs: **P0** sin auth (`:8`); **P1** sin validación de MIME/tamaño → bucket público como CDN arbitrario.

**`app/api/admin/catalog/route.ts`**
- Propósito: crear/listar ítems de catálogo (JSON o FormData).
- I/O: POST JSON/FormData → `{success}`; GET → `CatalogItem[]`.
- Dependencias: `prisma`, Supabase.
- Efectos: `catalogItem.create` (+upload).
- Bugs: **P1** POST sin auth (`:10`); **P2** GET público.

**`app/api/admin/venues/route.ts`**
- Propósito: crear venue con imágenes.
- I/O: POST FormData `{name,capacity,description,images[]}`.
- Dependencias: `prisma`, bucket `venues`.
- Efectos: `venue.create`.
- Bugs: **P1** sin auth (`:11`).

**`app/api/admin/logistics/route.ts`**
- Propósito: devolver órdenes+ítems+deliveryLogs por evento.
- I/O: GET `?eventId` → `Order[]` con PII del comprador.
- Dependencias: `prisma`.
- Efectos: lectura.
- Bugs: **P0** sin auth (`:5`) → fuga de nombre/email/teléfono/DNI (`B-05`).

**`app/api/admin/export/route.ts`**
- Propósito: Excel legado de ventas por evento.
- I/O: GET `?eventId&startDate&endDate` → `.xlsx`.
- Dependencias: `exceljs`, `prisma`.
- Efectos: lectura + descarga.
- Bugs: **P0** sin auth (`:6`) → fuga masiva de PII; **P2** `scannedBy` hardcodeado "Staff"; `status` solo distingue PAID/Pendiente.

**`app/api/admin/export/excel/route.ts`**
- Propósito: Excel de 3 hojas (Resumen/Órdenes/Tickets).
- I/O: GET `?eventId` (SUPERADMIN/COORDINATOR) → `.xlsx`.
- Dependencias: `exceljs`, `prisma`, `formatPeruTs`.
- Efectos: lectura.
- Bugs: **P2** `totNum` repite la misma expresión (`:263`); **P2** redondeos/fechas dependen de zona.

**`app/api/admin/export/pdf/route.ts`**
- Propósito: informe gerencial PDF (KPIs, IGV, zonas/productos, firmas).
- I/O: GET `?eventId` (SUPERADMIN/COORDINATOR) → `.pdf`.
- Dependencias: `jspdf`, `jspdf-autotable`.
- Efectos: lectura.
- Bugs: **P2** IGV asume precios con IGV incluido; **P2** varios `any`/`@ts-ignore`.

**`app/api/admin/export/cierre-caja/route.ts`**
- Propósito: cierre de caja consolidado o por evento.
- I/O: GET `?eventId&dateFrom&dateTo` → `.xlsx`.
- Dependencias: `exceljs`.
- Efectos: lectura.
- Bugs: **P2** no escapa zonas/productos; filtro `dateTo` sin fin de día.

**`app/api/admin/audit-log/route.ts`**
- Propósito: consulta paginada de `AuditLog` con filtros.
- I/O: GET con `entity,entityId,actorId,action,from,to,page,limit` → `{data,pagination}`.
- Dependencias: `auth`, `prisma`.
- Efectos: lectura.
- Bugs: **P2** `@ts-ignore`/`any`; fechas naive.

**`app/api/admin/sync-sheets/route.ts`**
- Propósito: sync individual o full a Sheets; acepta `x-internal-secret` o SUPERADMIN/COORDINATOR.
- I/O: POST `{full:true}` o `{code,event,name,email,total,status,...}`.
- Dependencias: `google-sheets`.
- Efectos: reescribe pestañas / borra y vuelca todo.
- Bugs: **P1** si `INTERNAL_SECRET` está vacío, un header vacío no autoriza (OK), pero el full sync borra datos sin confirmación; **P2** no audita el full sync.

**`app/api/admin/events/list/route.ts`, `catalog/list`, `venues/list`**
- Propósito: poblar selects del admin (eventos, catálogo, venues).
- I/O: GET → arrays.
- Dependencias: `prisma`.
- Efectos: lectura.
- Bugs: **P1** sin auth (`events/list:7`, `catalog/list:4`, `venues/list:4`) → enumera el catálogo y la cartelera interna (incluidos DRAFT).

### 3.3 Coordinador

**`app/coordinador/layout.tsx`**
- Propósito: shell del panel coordinador.
- I/O: `{children}`; `auth()` para nombre.
- Dependencias: `SidebarNav isAdmin=false`, `LogoutButton`.
- Efectos: ninguno.
- Bugs: **P2** no valida rol en servidor (`:9`).

**`app/coordinador/page.tsx`**
- Propósito: bandeja de órdenes para validar pagos.
- I/O: `searchParams.page`; conteos + `order.findMany` (todas).
- Dependencias: `prisma`, `formatPrice`.
- Efectos: lectura.
- Bugs: **P1** sin filtro por evento/coordinador (`:19-31`) → ve órdenes de todos los eventos; **P2** paginación 1-0; **P2** badge "Confirmada" para cualquier estado distinto de pendiente (incluye REFUNDED/CANCELLED) (`:151-160`).

**`app/coordinador/ordenes/[code]/page.tsx`**
- Propósito: detalle y confirmación de pago.
- I/O: `params.code`; usa `confirmPayment` vía `ConfirmPaymentButton` (no duplica lógica).
- Dependencias: `AccountingModal`, `RefundOrderModal`, `ConfirmPaymentButton`.
- Efectos: delega a las mismas actions que admin.
- Bugs: **P2** mismo problema de emojis/fechas que admin; **P1** cualquier coordinador puede confirmar cualquier orden (sin scoping).

**`app/coordinador/tickets/page.tsx`**
- Propósito: últimos 100 escaneos.
- I/O: `ticket.findMany`.
- Dependencias: `prisma`, `date-fns`.
- Efectos: lectura.
- Bugs: **P1** buscador inerte (`:28-32`); **P2** sin filtro por evento.

### 3.4 Scanner

**`app/scanner/page.tsx`**
- Propósito: proteger y montar el cliente de escaneo.
- I/O: `auth()`; exige SCANNER o SUPERADMIN; pasa `session`.
- Dependencias: `auth`, `ScannerClient`.
- Efectos: redirección.
- Bugs: **P2** `@ts` no; el middleware ya redirige; SUPERADMIN se redirige a `/admin` antes de llegar.

**`app/scanner/ScannerClient.tsx`**
- Propósito: cámara QR (`html5-qrcode`), beeps/vibración, pantalla full-screen de resultado.
- I/O: `{session}`; llama `processScan(decodedText, session.user.id)`.
- Dependencias: `processScan`, `next-auth/react`.
- Efectos: abre cámara; muestra resultado; auto-reset 3s.
- Bugs: **P2** `any`; **P2** `setState` en efecto; **P2** si `session.user.id` falta envía `"unknown"` y el `ScanLog` falla por FK.

**`app/actions/scan.ts`**
- Propósito: validar QR, ventana horaria, estado y marcar `USED` atómicamente.
- I/O: `processScan(qrPayload, scannedById)` → `{success,status,message,ticket?}`; `status ∈ VALID|USED|INVALID|NOT_FOUND|CANCELLED|ERROR`.
- Dependencias: `prisma`, `verifyQrToken`, `getPeruDate`, `syncTicketScan`, `auth`.
- Efectos: `ticket.updateMany`, `scanLog.create`, `auditLog.create`, sync Sheets.
- Bugs: **P0** no valida `order.status === PAID` (`:57-113`); **P0** no valida evento/zone del token porque no existen (`lib/qr.ts`); **P1** confía en `scannedById` del cliente (`:23,106`); **P2** `getPeruDate` guarda 5h antes en UTC; **P2** permite WAITER como SECURITY (rol WAITER puede escanear accesos).

**`lib/qr.ts`**
- Propósito: firmar/verificar JWT de QR y renderizar PNG.
- I/O: `signQrToken({ticketCode,orderCode})` → JWT HS256 1y; `verifyQrToken(token)` → `{valid,payload|error}`; `generateQrImage(token)` → dataURL.
- Dependencias: `jose`, `qrcode`, `QR_SECRET`.
- Efectos: ninguno persistente.
- Bugs: **P0** el payload no incluye `eventId/zoneId/ticketId` pese al tipo (`:9-24`); `verifyQrToken` castea sin comprobar campos (`:33`); **P1** fallback hardcodeado si falta `QR_SECRET` (`:6`).

### 3.5 Mozos

**`app/mozos/page.tsx`**
- Propósito: proteger y montar cliente de mozos.
- I/O: `auth()`; exige WAITER exacto.
- Dependencias: `auth`, `MozosClient`.
- Efectos: redirección.
- Bugs: **P1** middleware permite SUPERADMIN, la página no → `/login` → `/admin`; el link "Panel Mozos" del admin queda roto.

**`app/mozos/MozosClient.tsx`**
- Propósito: escanear QR y entregar consumos por ítem.
- I/O: `{session}`; `getOrderDetails(qr)`, `deliverProduct(orderItemId, qty)`.
- Dependencias: server actions mozos, `html5-qrcode`.
- Efectos: marca voucher USED; crea `DeliveryLog`.
- Bugs: **P2** `getOrderDetails(lastScanRef.current.code)` reenvía el JWT (correcto) pero si falla silencia; **P2** `any`; **P2** no bloquea entregar un ítem `TICKET`.

**`app/actions/mozos.ts`**
- Propósito: consultar comanda por QR y registrar entregas parciales.
- I/O: `getOrderDetails(qrPayload)` → `{success,data:{ownerName,zoneName,items[]}}`; `deliverProduct(orderItemId,quantity)` → `{success,message}`.
- Dependencias: `prisma`, `verifyQrToken`, `requireRole`, `getPeruDate`.
- Efectos: `ticket.update(USED)`, `scanLog.create`, `deliveryLog.create`, `auditLog.create`.
- Bugs: **P1** no valida que la orden esté PAID ni que el ítem pertenezca al ticket escaneado (`:38-55,149-164`); **P1** `update` de voucher sin guard atómico (`:77-85`); **P1** `deliverProduct` read-then-write sin lock (`:149-173`) → sobreentrega en concurrencia; **P2** mapea ítems TICKET como entregables (`:110-114`).

### 3.6 Lógica compartida

**`app/api/checkout/route.ts`**
- Propósito: crear orden pública con precios/stock calculados en servidor.
- I/O: POST `{eventId,buyer{name,email,phone,document?},items[{zoneId?|productId?,quantity,attendeeNames?,priceType?}],idempotencyKey?,attendeeNames?}` → `{success,orderCode,whatsapp}` | `{error}` 400/404.
- Dependencias: `prisma`, `signQrToken`, `syncOrderFull`, `createOrGetConsumerAccount`.
- Efectos: `order.create` + items + `ticket.createMany` (VALID) + `eventZone.soldCount++` + `eventProduct.stock--`; fire-and-forget Sheets + cuenta CONSUMER + email.
- Bugs: **P0** crea tickets VALID antes de pagar (`:146-153`) y el scanner no exige PAID; **P1** no valida `event.status` ni `isMaintenanceMode` (`:41-60`); **P1** stock de producto con race (`:179-190`); **P2** idempotencia pre-check no atómica (`:34-39` vs unique `:272`); **P2** fire-and-forget tras respuesta (`:304-349`); **P2** no aplica `maxTicketsPerPerson`.

**`app/actions/confirm.ts`**
- Propósito: único punto de confirmación de pago; idempotente; genera/valida tickets y envía correo.
- I/O: `confirmPayment(FormData{orderId,code})` → `{error}` | `{success:true,alreadyConfirmed:true}` | `{success:true,emailSent,emailSkipped,isConsumptionOnly,emailError?,accessModel}`.
- Dependencias: `requireRole`, `signQrToken`, `sendTicketsEmail`, `getPeruDate`, `syncOrderFull`, `headers`.
- Efectos: orden PAID; tickets VALID; `AuditLog`; `EmailLog`+SMTP; Sheets; `revalidatePath`.
- Bugs: **P1** marca PAID antes de la transacción de tickets; si falla, la orden queda pagada sin tickets y el reintento responde `alreadyConfirmed` (`:54-70` vs `:95-184`); **P2** `before.status` fijo en `AWAITING_CONFIRMATION` (`:194`); **P2** si el correo falló no hay reintento manual y el botón desaparece al estar PAID.

**`app/actions/email.ts`**
- Propósito: enviar email de tickets con plantilla según `accessModel`.
- I/O: `sendTicketsEmail(orderId, force=false)` → `{success,skipped?,isConsumptionOnly?,error?}`.
- Dependencias: `nodemailer` (singleton pool), `prisma`.
- Efectos: `EmailLog` PENDING→SENT/FAILED; SMTP Gmail.
- Bugs: **P1** `force=true` no tiene guard (reenvíos ilimitados si se expone); **P2** retry cron puede duplicar reintentos (cuenta logs FAILED, no intentos reales); **P2** HTML sin escapar `buyerName`/`eventTitle` (`:236-287`); **P2** no hay plantilla de "reenvío" ni enlace de recuperación.

**`app/actions/admin.ts`**
- Propósito: crear/editar evento y modo mantenimiento (versión protegida).
- I/O: `createEvent(FormData)`, `updateEventContent(FormData)`, `toggleMaintenanceMode(eventId,enabled)`.
- Dependencias: `requireRole`, Supabase, `syncEvento`.
- Efectos: `event.create/update`, uploads, Sheets.
- Bugs: **P2** `createEvent` está duplicado y **no lo usa la UI**; **P2** `ACCESS_MODEL`, tipo, venue, showTime no se guardan; **P2** sube archivos antes de validar slug único (`:70-115`).

**`app/actions/order.ts`**
- Propósito: crear orden de "coordinador" y cancelar/reembolsar.
- I/O: `createOrder({eventId,buyer,items[{zoneId?,productId?,quantity,unitPrice}]})`; `cancelOrder(orderId,reason?)`.
- Dependencias: `prisma`, `generateOrderCode`, `requireRole` (solo cancel).
- Efectos: `order.create`, `orderItem.create`, `eventZone.soldCount++`; cancel: REFUNDED/CANCELLED, tickets CANCELLED, stock--.
- Bugs: **P0** `createOrder` sin `requireRole` y con `unitPrice` del cliente (`:48-117`); **P1** incrementa stock antes de pagar; **P1** `cancelOrder` no es atómico (lee estado y luego update, sin guard) → doble reembolso descuenta stock dos veces (`:167-218`); **P2** no devuelve stock de productos.

**`app/api/checkout` — contrato detallado en §5.**

**`lib/prisma.ts`**
- Propósito: singleton de `PrismaClient`.
- I/O: exporta `prisma`; log query/error/warn en dev.
- Dependencias: `@prisma/client`.
- Efectos: pool de conexiones.
- Bugs: ninguno; **P2** no configura `transactionOptions` global ni `connection_limit` para PgBouncer.

**`lib/dates.ts`**
- Propósito: "fecha Perú" y formateo.
- I/O: `getPeruDate(): Date`, `formatPeruDate(date)`.
- Dependencias: `Intl`/zona `America/Lima`.
- Efectos: ninguno.
- Bugs: **P1** `getPeruDate` reinterpreta la hora de Lima como hora local del servidor; en Vercel (UTC) devuelve un instante 5h anterior (`:4`). Usado en `paidAt`, `paymentValidatedAt`, `scannedAt`, `refundedAt`.

**`lib/sheets.ts`**
- Propósito: cola legado de sincronización a `Sheet1`.
- I/O: `appendOrUpdateSheet(payload)`, `queueSheetSync(orderId,payload)`.
- Dependencias: `googleapis`, `prisma`, `google-credentials.json`.
- Efectos: escribe en pestaña `Sheet1`, actualiza `SheetSyncQueue`.
- Bugs: **P1** escribe en `Sheet1`, mientras el sistema real usa pestañas `ÓRDENES/TICKETS/...` (`:44,71,78`) → el reintento no sincroniza el warehouse; **P2** `auth` con `keyFile` fijo.

**`lib/google-sheets.ts`**
- Propósito: data warehouse de 7 pestañas + dashboard BI + sync full.
- I/O: `syncEvento/syncOrden/syncTicket/syncConsumo/syncAuditoria/syncUsuario`, `syncOrderFull(order,estado)`, `syncDatabaseToSheetsFull()`, `renderExecutiveDashboard()`.
- Dependencias: `googleapis`, `prisma`, `GOOGLE_SERVICE_ACCOUNT_JSON` o `google-credentials.json`.
- Efectos: crea pestañas/encabezados/formatos/gráficos, upsert por columna A, limpia y reescribe en full sync.
- Bugs: **P1** `ensureSheetTabs()` en cada llamada (latencia/cuota); **P2** `syncConsumo` usa `OrderItem.deliveredQuantity`, que nunca se actualiza (`:1418`) → siempre "PENDIENTE"; **P2** full sync borra datos sin lock; **P2** `buildAuth()` se ejecuta al importar el módulo.

**`prisma/schema.prisma`**
- Propósito: modelo completo (legado B2B + ticketing).
- I/O: entidades `User/Role/AuthToken/Event/EventZone/EventProduct/Order/OrderItem/Ticket/ScanLog/DeliveryLog/EmailLog/AuditLog/SheetSyncQueue/SiteContent/GoogleReview`.
- Dependencias: Postgres (Supabase), `DATABASE_URL`/`DIRECT_URL`.
- Efectos: migraciones (solo una migración `init_ticketing`).
- Bugs: **P1** `Order.idempotencyKey @unique` sin índice explícito (Postgres lo crea, ok); **P1** no hay constraint que impida `soldCount > capacity`; **P2** `EmailLog` sin `@@unique([orderId,template,status])`; **P2** `Event.coordinatorId` sin FK ni índice; **P2** faltan índices compuestos para los filtros reales (`orders(status,eventId)`, `tickets(orderId,status)`).

### 3.7 Rutas auxiliares relevantes (fuera del núcleo, consumidas por el Sistema)

**`app/api/ticket/[code]/route.ts`**
- Propósito: JSON público con datos del ticket y `qrPayload`.
- I/O: GET `/:code` → `{code,ownerName,zoneName,eventTitle,eventDate,venueName,eventImage,qrPayload,status}`.
- Dependencias: `prisma`.
- Efectos: lectura.
- Bugs: **P1** cualquiera con el código obtiene el JWT del QR (no hay auth ni token de acceso); **P2** fechas sin zona Lima.

**`app/api/user/profile/route.ts`**
- Propósito: perfil del usuario autenticado.
- I/O: GET → `{id,name,email,phone,documentId}`.
- Dependencias: `auth`, `prisma`.
- Efectos: lectura.
- Bugs: ninguno.

**`app/api/reviews/route.ts`**
- Propósito: reseñas visibles para el home con fallback SerpApi.
- I/O: GET → `{rating,total,reviews[]}`.
- Dependencias: `prisma`, `SERPAPI_KEY`.
- Efectos: lectura exterior.
- Bugs: **P2** `any`; fallback con datos fijos (4.9/50).

**`app/api/cron/expire-orders/route.ts`**
- Propósito: expirar órdenes y liberar stock.
- I/O: GET con `Authorization: Bearer CRON_SECRET`.
- Dependencias: `prisma`.
- Efectos: order EXPIRED, tickets CANCELLED, `soldCount--` con `GREATEST(0,...)`.
- Bugs: **P1** no devuelve stock de `EventProduct`; **P1** sin `vercel.json` no se ejecuta; **P2** actualiza la orden sin guard de estado (carrera con confirm).

**`app/api/cron/retry-emails/route.ts`**
- Propósito: reintentar `EmailLog` FAILED/PENDING.
- I/O: GET (Bearer si `CRON_SECRET`).
- Dependencias: `sendTicketsEmail`.
- Efectos: reenvía correos.
- Bugs: **P1** si `CRON_SECRET` no está definido queda público (`:29`); **P2** lógica de 3 intentos cuenta logs, no intentos, y puede reintentar el mismo correo varias veces por corrida.

**`app/api/cron/retry-sheets/route.ts`**
- Propósito: reintentar `SheetSyncQueue`.
- I/O: GET (Bearer si `CRON_SECRET`).
- Dependencias: `lib/sheets`.
- Efectos: escribe en `Sheet1`.
- Bugs: **P1** público si falta `CRON_SECRET` (`:16`); **P1** usa el sincronizador legado equivocado.

**`app/api/cron/abandoned-cart`, `reminder-24h`, `weekly-report`**
- Propósito: recordatorios y reporte semanal por correo.
- I/O: GET con Bearer (fail-open si falta `CRON_SECRET`).
- Dependencias: `prisma`, `nodemailer`.
- Efectos: envíos de correo; `abandoned-cart` y `reminder-24h` registran `EmailLog`, el reporte semanal no.
- Bugs: **P1** fail-open del secret (`abandoned-cart:16`, `reminder-24h:15`, `weekly-report:16`); **P2** no hay `vercel.json` que los programe; plantillas con emojis.

**`app/api/test-email/route.ts`**
- Propósito: endpoint de prueba SMTP que envía a un correo fijo (`adonnyua@gmail.com`).
- I/O: `GET` sin parámetros ni body.
- Dependencias: `nodemailer` (Gmail).
- Efectos: `transporter.verify()` + `sendMail` real en cada visita.
- Bugs: **P1** sin auth (`:5`) → cualquiera puede disparar correos y leer `error.message/code` del SMTP; debe eliminarse de producción.

**`prisma/seed.ts`**
- Propósito: seed idempotente con roles, staff demo y evento demo.
- I/O: ejecutable `tsx prisma/seed.ts`.
- Dependencias: `bcryptjs`, `prisma`.
- Efectos: upserts/creates; **no idempotente** en venue/catálogo/evento (crea duplicados).
- Bugs: **P1** credenciales demo impresas en consola (`superadmin@ghl.com` / `SuperAdmin2026!`); **P2** `venue.create`, `catalogItem.create`, `event.create` sin upsert → duplicados en cada corrida.

## 4. Registro de bugs priorizado

P0 = rompe dinero/tickets/seguridad · P1 = rompe operación · P2 = fricción/UX/deuda.

| ID | Sev | Módulo | Archivo:línea | Descripción | Fix propuesto |
|---|---|---|---|---|---|
| B-01 | **P0** | Admin API | `app/api/admin/users/route.ts:7` | POST sin auth permite crear un usuario con `roleName:"SUPERADMIN"`. Escalada total. | Envolver con `requireRole("SUPERADMIN")` y validar roles permitidos. |
| B-02 | **P0** | Admin API | `app/api/admin/events/route.ts:7` | POST sin auth crea eventos/zonas/productos. | `requireRole("SUPERADMIN")` + zod del payload. |
| B-03 | **P0** | Admin API | `app/api/admin/upload/route.ts:8` | Subida sin auth usando `service_role`; sin MIME/tamaño. | Auth SUPERADMIN, whitelist MIME, límite 5 MB, nombres aleatorios. |
| B-04 | **P0** | Admin API | `app/api/admin/export/route.ts:6` | GET sin auth exporta órdenes con nombre/email/teléfono/DNI. | `requireRole("SUPERADMIN","COORDINATOR")` o eliminar el endpoint legado. |
| B-05 | **P0** | Admin API | `app/api/admin/logistics/route.ts:5` | GET sin auth devuelve órdenes + PII por `eventId`. | `requireRole("SUPERADMIN","COORDINATOR")` + scoping por evento. |
| B-06 | **P0** | Checkout/Scanner | `app/api/checkout/route.ts:146-153` + `app/actions/scan.ts:57-113` | El checkout crea tickets `VALID` antes de pagar y el escáner no exige `order.status === PAID` → acceso gratis creando una orden PENDING. | Crear tickets en `PENDING_VALIDATION`/bloqueados; en scan exigir orden PAID. |
| B-07 | **P0** | QR/Scanner | `lib/qr.ts:19-36` + `app/actions/scan.ts:49-54` | El JWT solo lleva `ticketCode/orderCode`; no hay `eventId/zoneId`; el scanner no tiene contexto de evento → QR de otro evento es aceptado. | Firmar `{ticketId,eventId,zoneId,ticketCode}`, validarlos contra la BD y contra el evento activo del scanner. |
| B-08 | **P0** | Lógica | `app/actions/order.ts:48-117` | `createOrder` es un Server Action exportado sin `requireRole` y acepta `unitPrice` del cliente. | `requireRole("COORDINATOR","SUPERADMIN")`, precios desde BD, o eliminar la función. |
| B-09 | **P0** | Secretos | `google-credentials.json:1` + `.env` / `.env.local` | Clave privada de service account y credenciales (DB, Gmail, service role, secretos) en el workspace; `google-credentials.json` no está en `.gitignore`. **No hay repo git** (`git rev-parse` falla), así que no hay filtración por historial/remote, pero el archivo viaja en el bundle del deploy porque `lib/google-sheets.ts:219-223` lo lee con `keyFile`. | Rotar todo, sacar del workspace, cargar solo por env/secret manager, añadir a `.gitignore`. |
| B-10 | P1 | Fechas | `lib/dates.ts:4` | `getPeruDate()` reinterpreta la hora Lima como hora local del servidor: en UTC guarda 5 h antes (`paidAt`, `scannedAt`, `refundedAt`). | Devolver `new Date()` (instante) y formatear con `Intl`/`America/Lima` solo al mostrar. |
| B-11 | P1 | Checkout | `app/api/checkout/route.ts:179-190` | Stock de producto con read-then-decrement sin lock → sobreventa concurrente. | `SELECT ... FOR UPDATE` o `UPDATE ... WHERE stock >= qty` con verificación de filas. |
| B-12 | P1 | Órdenes | `app/actions/order.ts:167-218` | `cancelOrder` lee estado y luego actualiza sin guard atómico; doble click descuenta stock dos veces. | `updateMany({where:{id,status:{in:[...]}}})` y actuar solo si `count===1`. |
| B-13 | P1 | Confirmación | `app/actions/confirm.ts:54-70,95-184` | Marca PAID antes de crear tickets; si la tx falla, la orden queda pagada sin tickets y el reintento devuelve `alreadyConfirmed`. | Mover el guard y la creación de tickets a una sola transacción; permitir reparación idempotente. |
| B-14 | P1 | Consumer | `lib/consumer-account.ts:66` | `user.create` sin capturar P2002; dos checkouts del mismo email en paralelo pierden cuenta/token. | `try/catch P2002` → releer usuario; unique por email ya existe. |
| B-15 | P1 | Checkout | `app/api/checkout/route.ts:304-349` | Sheets y alta de cuenta corren fire-and-forget después de responder; Vercel puede matarlos. | `waitUntil`/cola persistente o ejecutar antes de responder. |
| B-16 | P1 | Scanner | `app/actions/scan.ts:23,106,118` | `scannedById` se recibe del cliente; un SCANNER puede atribuir el escaneo a otro usuario (o romper FK). | Ignorar el parámetro y usar `session.user.id`. |
| B-17 | P1 | Mozos | `app/actions/mozos.ts:149-173` | `deliverProduct` no liga el ítem al ticket escaneado ni a la orden pagada; read-then-write permite sobreentrega. | Firmar/validar `ticketId` + `orderId`, `FOR UPDATE` del ítem, guard de cantidad atómico. |
| B-18 | P1 | Mozos | `app/actions/mozos.ts:77-85` | Voucher de Kermés pasa a USED con `update` sin condición; dos mozos pueden consumirlo a la vez. | `updateMany({where:{id,status:"VALID"}})` y verificar `count`. |
| B-19 | P1 | Login | `app/login/page.tsx` + `auth.ts:17-42` | Sin rate limit, lockout ni CAPTCHA; fuerza bruta ilimitada. | Rate limit por IP/email (Upstash ya instalado) y backoff. |
| B-20 | P1 | Auth | `auth.config.ts:10-32`, `middleware.ts:12` | Rol/`isActive` quedan congelados en el JWT hasta 30 días; despedir o degradar a alguien no surte efecto. | Revalidar rol/estado en `requireRole` (BD) o `jwt` callback con refresh corto. |
| B-21 | P1 | Cuenta | `lib/consumer-account.ts:55-106` | Sin "olvidé contraseña"/reenvío; token de 7 días expirado deja al cliente sin acceso y una segunda compra no genera token. | Endpoint de reseteo + reenvío idempotente de SET_PASSWORD. |
| B-22 | P1 | Crons | raíz (no `vercel.json`) | No hay `vercel.json`: `expire-orders`, `retry-emails`, `reminder-24h`, `weekly-report` no se ejecutan. Stock de órdenes PENDING nunca se libera. | Crear `vercel.json` con crons y secretos; o job externo. |
| B-23 | P1 | Admin UI | `components/admin/SheetSyncStatusCard.tsx:23` | "Sincronizar Ahora" llama al cron sin `Authorization`; con `CRON_SECRET` recibe 401. | Server Action protegida o enviar el secret desde servidor. |
| B-24 | P1 | Crons | `retry-emails:29`, `retry-sheets:16`, `abandoned-cart:16`, `reminder-24h:15`, `weekly-report:16` | Si `CRON_SECRET` falta, los endpoints quedan públicos (spam/reproceso). | Fail-closed: exigir secret siempre. |
| B-25 | P1 | Sheets | `lib/sheets.ts:44,71,78` | La cola de reintentos escribe en `Sheet1`; el warehouse real usa pestañas `ÓRDENES/TICKETS/...` → reintentos inútiles. | Unificar en `lib/google-sheets.ts` y eliminar `lib/sheets.ts`. |
| B-26 | P1 | Admin | `app/admin/eventos/[id]/page.tsx` | No se pueden editar zonas, aforo, productos, precios ni `accessModel`. | Añadir editor de zonas/productos (o reutilizar el wizard en modo edición). |
| B-27 | P1 | Admin/Coord | `app/admin/tickets/page.tsx:32-36`, `app/coordinador/tickets/page.tsx:28-32` | Buscador visible pero sin estado ni query. | Implementar `searchParams.q` + `contains` en Prisma. |
| B-28 | P1 | Coordinador | `app/coordinador/page.tsx:19-31` | Sin scoping por evento/coordinador: ve y confirma órdenes de todos los eventos. | Filtrar por `event.coordinatorId` o selector de evento obligatorio. |
| B-29 | P1 | Admin/Mozos | `middleware.ts:57` + `app/mozos/page.tsx:13` | El link "Panel Mozos" del admin lleva a `/mozos`, que rebota a `/login`→`/admin`. | Permitir SUPERADMIN en la página o condicionar el link al rol WAITER. |
| B-30 | P1 | Privacidad | `app/api/ticket/[code]/route.ts:14-54` | Endpoint público devuelve `qrPayload` (credencial de acceso) a quien conozca el código. | Requerir sesión del dueño o un token corto firmado. |
| B-31 | P1 | Login | `app/login/page.tsx:44` | `callbackUrl` acepta `//dominio-externo` → open redirect. | Parsear con `new URL` y exigir mismo origen; rechazar `//`. |
| B-32 | P1 | Admin API | `app/api/admin/catalog/route.ts:10`, `venues/route.ts:11` | POST sin auth permite inyectar catálogo/venues. | `requireRole("SUPERADMIN")`. |
| B-33 | P1 | Admin API | `events/list:7`, `catalog/list:4`, `venues/list:4` | Listados internos (incluye DRAFT) sin auth. | `requireRole("SUPERADMIN","COORDINATOR")`. |
| B-34 | P1 | Build | `next.config.ts:34-36` | `typescript.ignoreBuildErrors: true` oculta errores de tipos en build. | Quitar la excepción y arreglar tipos. |
| B-35 | P1 | Checkout | `app/api/checkout/route.ts:41-60` | No valida `event.status` (DRAFT/SOLD_OUT/FINISHED/CANCELLED) ni `isMaintenanceMode`. | Rechazar si no está `PUBLISHED` o está en mantenimiento. |
| B-36 | P1 | Inventario | `app/api/cron/expire-orders/route.ts:63-72`, `order.ts:211-217` | Al expirar/cancelar solo se devuelve stock de zonas, no de `EventProduct`. | Devolver también `product.stock` de los ítems `PRODUCT`. |
| B-37 | P2 | Admin UI | `app/admin/page.tsx:427-431` | "Mostrando 1 - 0" cuando no hay órdenes. | `totalOrders === 0 ? "0" : ...`. |
| B-38 | P2 | Admin UI | `app/admin/layout.tsx:52` | Etiqueta fija "Superadmin" (el layout es reutilizable). | Usar `session.user.role`. |
| B-39 | P2 | Admin UI | `app/admin/logistica/page.tsx:101` | `tickets[0].scannedBy` no viene en `/api/admin/logistics`; siempre "Staff". | Incluir `scannedBy` o resolver el nombre en servidor. |
| B-40 | P2 | Sheets | `lib/google-sheets.ts:1418` | Consumos leen `OrderItem.deliveredQuantity`, nunca actualizado por `deliverProduct` → siempre PENDIENTE. | Sumar `DeliveryLog` o actualizar el campo al entregar. |
| B-41 | P2 | Email | `app/actions/email.ts:236-287` | HTML sin escapar `buyerName/eventTitle` → inyección en correo. | Escapar HTML o usar React Email (ya instalado). |
| B-42 | P2 | Email | `app/api/cron/retry-emails/route.ts:70-118` | Conteo de 3 intentos basado en logs FAILED; puede reintentar varias veces la misma orden por corrida. | Tabla de intentos o `EmailLog.attempts`. |
| B-43 | P2 | Checkout | `app/api/checkout/route.ts:34-39` | Idempotencia con pre-check no atómica: dos submits simultáneos → uno responde 400 por unique. | Capturar P2002 y devolver la orden existente. |
| B-44 | P2 | Mozos | `app/actions/mozos.ts:110-114` | Los ítems `TICKET` se listan como entregables (se puede "entregar" la entrada). | Filtrar `type === "PRODUCT"`. |
| B-45 | P2 | Set-password | `app/api/auth/set-password/route.ts` | Sin rate limit; no revoca tokens previos ni sesiones. | Rate limit + invalidar otros SET_PASSWORD del usuario. |
| B-46 | P2 | Seed | `prisma/seed.ts` | `venue.create`, `catalogItem.create`, `event.create` no son idempotentes; duplican datos. | `upsert` por `slug/name` y busca el evento antes de crear. |
| B-47 | P2 | Auth | `app/mi-cuenta/page.tsx:33-38` | Cualquier rol con sesión entra a `/mi-cuenta`; no hay separación de portales. | Validar `role === "CONSUMER"` (o permitir staff explícitamente). |
| B-48 | P2 | Admin API | `app/api/admin/sync-sheets/route.ts:37-40` | `full sync` borra y reescribe sin confirmación ni auditoría. | Exigir confirmación explícita y registrar `AuditLog`. |
| B-49 | P2 | UI | `app/admin/ordenes/[code]/page.tsx:248-250` | Emojis en badges, contra la regla del proyecto. | Reemplazar por iconos `lucide`. |
| B-50 | P2 | UI | `app/admin/eventos/[id]/page.tsx:64-87` | Cambiar el slug rompe enlaces públicos y correos ya enviados. | Deshabilitar slug o crear redirección. |
| B-51 | P1 | Email | `app/api/test-email/route.ts:5` | `GET` público envía un correo real y expone `error.message/code` del SMTP. | Eliminar el endpoint o exigir `requireRole("SUPERADMIN")`. |
| B-52 | P2 | Build | `middleware.ts` | Next 16.4.3 marca la convención `middleware` como deprecada a favor de `proxy`. | Migrar con `npx @next/codemod@canary middleware-to-proxy .` (fuera de esta fase). |

## 5. Contratos que NO se pueden romper

### 5.1 `POST /api/checkout` (`app/api/checkout/route.ts`)

**Request** (`application/json`):
```json
{
  "eventId": "string",
  "buyer": { "name": "string", "email": "string", "phone": "string", "document": "string?" },
  "items": [
    { "zoneId": "string?", "productId": "string?", "quantity": 1,
      "priceType": "string?", "attendeeNames": ["string"] }
  ],
  "attendeeNames": ["string"],
  "idempotencyKey": "string?"
}
```
**Response 200:** `{ "success": true, "orderCode": "ORD-...", "whatsapp": "string|undefined" }`
**Errores:** 400 `{ "error": "..." }`; 404 `{ "error": "Evento no encontrado." }`.
**Side effects:** `Order(PENDING)` + `OrderItem[]` + `Ticket[] (VALID, qrPayload firmado)`; `EventZone.soldCount += qty`; `EventProduct.stock -= qty` si aplica; sync Sheets y alta CONSUMER/correo en background. **Nunca** envía el correo de tickets.
**Invariantes:** precios y stock se calculan en servidor; el cliente nunca fija `unitPrice`; `quantity` entero 1–50.

### 5.2 `confirmPayment(formData: FormData)` (`app/actions/confirm.ts`)

**Input:** `orderId: string`, `code: string` (ambos obligatorios).
**Output:**
```ts
{ error: string }
| { success: true, alreadyConfirmed: true }
| { success: true, emailSent: boolean, emailSkipped: boolean,
    isConsumptionOnly: boolean, emailError?: string, accessModel: AccessModel }
```
**Side effects:** `Order.status=PAID`, `paidAt`, `confirmedById`, `paymentValidatedAt`; tickets existentes → `VALID` (nunca duplica); si no existen, los crea (incluido voucher FREE_ENTRY); `AuditLog(CONFIRM_PAYMENT)`; `sendTicketsEmail(orderId, true)` + `EmailLog.sentAt`; `syncOrderFull(..., "PAGADO")`; `revalidatePath` en 4 rutas.
**Guard:** `requireRole("COORDINATOR","SUPERADMIN")`. **Idempotencia:** `order.updateMany({status in [PENDING,AWAITING_CONFIRMATION]})`, si `count===0` → `alreadyConfirmed`.

### 5.3 `processScan(qrPayload, scannedById)` (`app/actions/scan.ts`)
> No existe `scanTicket` en el repo. El nombre real es `processScan`.

**Input:** `qrPayload: string` (JWT del QR), `scannedById: string`.
**Output:** `{ success: boolean, status: "VALID"|"USED"|"INVALID"|"NOT_FOUND"|"CANCELLED"|"ERROR", message: string, ticket?: Ticket }`.
**Side effects:** ticket → `USED` (`scannedAt`, `scannedById`, `scanType`); `ScanLog`; `AuditLog(SCAN_TICKET)`; `syncTicketScan`; revalidate.
**Guard:** sesión con rol SCANNER/WAITER/SUPERADMIN. **Atomicidad:** `updateMany({id,status:"VALID"})`.

### 5.4 `createEvent(formData)` y `updateEventContent(formData)` (`app/actions/admin.ts`)

**`createEvent` input (FormData):** `title`, `description`, `startsAt`, `endsAt`, `rulesText`, `paymentInfo`, `promoText`, `slug`, `status`, `zonas` (JSON string `[{name,price,capacity}]`), `posterFile?`, `coverFile?`.
**Output:** ninguno (hace `redirect("/admin/eventos")`).
**Side effects:** uploads a Supabase (`posters/`, `covers/`), `Event.create` + `zones.create`, `syncEvento`, revalidate.
**Guard:** `requireRole("SUPERADMIN")`.

**`updateEventContent` input (FormData):** `eventId`, `seatingMapImage`, `rulesText`, `paymentInfo`, `promoText`, `termsText`, `slug`, `status`, `isMaintenanceMode` ("true"|"false").
**Output:** ninguno (void). **Side effects:** `Event.update`, `syncEvento`, revalidate. **Guard:** `requireRole("SUPERADMIN")`.

### 5.5 `sendTicketsEmail(orderId, force = false)` (`app/actions/email.ts`)

**Input:** `orderId: string`, `force?: boolean` (default `false`).
**Output:** `{ success: boolean, skipped?: boolean, isConsumptionOnly?: boolean, error?: string }`.
**Side effects:** crea `EmailLog(PENDING)`; envía por SMTP Gmail; actualiza a `SENT(sentAt)` o `FAILED(error)`.
**Invariantes:** sin tickets → `{success:true, skipped:true, isConsumptionOnly:true}` sin enviar; `force=false` no reenvía si ya hay log `SENT`; `force=true` ignora el guard.

### 5.6 Contratos auxiliares que consumen las pantallas

- `POST /api/auth/set-password` `{token,password}` → `{success:true}` | `{error}`.
- `POST /api/admin/events` → `{success:true,eventId}` (hoy **sin auth**, debe pasar a `requireRole` sin cambiar el shape).
- `GET /api/admin/logistics?eventId` → `Order[]` con `items[].deliveryLogs[]` y `tickets[]`.
- `GET /api/admin/export/excel|pdf|cierre-caja?eventId&startDate&endDate&dateFrom&dateTo` → binario.
- `POST /api/admin/sync-sheets` `{full:true}` | `{code,...}` → `{success,mode,...}`.

## 6. Resultados de ejecución en vivo (secciones B y C)

**Bloqueo de seguridad aplicado:** `.env.local` y `.env` apuntan a la base Supabase real del proyecto enlazado a Vercel (`prisma/schema.prisma` + `.vercel/project.json`), no a una BD de desarrollo. Conforme a la regla "NO ejecutes contra producción", **no se autenticó con usuarios demo ni se ejecutaron escrituras**. El servidor de desarrollo solo se usó para rutas públicas; el prefetch automático de Next provocó lecturas de `events` y `google_reviews`, pero ninguna mutación (el log de Prisma solo muestra `SELECT` + `COMMIT`).

| # | Prueba | Esperado | Observado | Resultado | Screenshot |
|---|---|---|---|---|---|
| B1 | GET `/acceso` | 200, dos tarjetas | 200; "Ingresar como Cliente/Staff" | **PASS** | `docs/screenshots/current/auth__acceso.png` |
| B2 | GET `/login` | 200, portal staff | 200; "Acceso Staff" | **PASS** | `docs/screenshots/current/auth__login_staff.png` |
| B3 | GET `/login?callbackUrl=/mi-cuenta` | 200, portal cliente | 200; badge "Portal de Clientes" | **PASS** | `docs/screenshots/current/auth__login_consumer.png` |
| B4 | GET `/establecer-contrasena` (sin token) | aviso de enlace inválido | 200; aviso de token faltante | **PASS** | `docs/screenshots/current/auth__establecer_contrasena.png` |
| B5 | Login SUPERADMIN → `/admin` | panel admin | **NO EJECUTADO**: escribiría/leería sesión contra BD de producción | **BLOCKED** | — |
| B6 | Capturas de todas las pantallas `/admin/**` | 14 capturas | **NO EJECUTADO** por el mismo motivo; inventario UI levantado por código (§7) | **BLOCKED** | — |
| B7 | Login COORDINATOR → `/coordinador` | bandeja | **NO EJECUTADO** (BD prod) | **BLOCKED** | — |
| B8 | Login SCANNER → `/scanner` | cámara | **NO EJECUTADO** (BD prod) | **BLOCKED** | — |
| B9 | Login WAITER → `/mozos` | escáner de comandas | **NO EJECUTADO** (BD prod) | **BLOCKED** | — |
| B10 | Login CONSUMER → `/mi-cuenta` | portal cliente | **NO EJECUTADO**: no hay usuario CONSUMER demo en `seed.ts` | **BLOCKED** | — |
| B11 | CONSUMER intenta `/admin` | bloqueo | Sin sesión: `/admin` → **`/login`** (middleware) | **PASS (unauth)** | `docs/screenshots/current/guard__admin_unauth.png` |
| B12 | SCANNER intenta `/coordinador` | bloqueo | Sin sesión: `/coordinador` → **`/login`** | **PASS (unauth)** | `docs/screenshots/current/guard__coordinador_unauth.png` |
| B13 | `/scanner` sin sesión | `/login` | `/scanner` → **`/login`** | **PASS** | `docs/screenshots/current/guard__scanner_unauth.png` |
| B14 | `/mozos` sin sesión | `/login` | `/mozos` → **`/login`** | **PASS** | `docs/screenshots/current/guard__mozos_unauth.png` |
| B15 | `/mi-cuenta` sin sesión | `/login` | `/mi-cuenta` → **`/login`** | **PASS** | `docs/screenshots/current/guard__micuenta_unauth.png` |
| C1 | Crear evento con 2 zonas/2 productos | 1 evento | **NO EJECUTADO**: escritura en BD real | **PENDING MANUAL** | — |
| C2 | Doble `/api/checkout` mismo body | 1 orden | **NO EJECUTADO**: escribe orden/tickets/stock en prod | **PENDING MANUAL** | — |
| C3 | Confirmar pago 2 veces | 1 set tickets / 1 EmailLog | **NO EJECUTADO**: escribe pago, correo real y Sheets | **PENDING MANUAL** | — |
| C4 | Escanear mismo QR 2 veces | 1 VALID + 1 USED | **NO EJECUTADO**: escribe ticket/ScanLog/Sheets | **PENDING MANUAL** | — |

**Notas de ejecución:**
- `npm run dev` arrancó en 1.5 s y las rutas públicas respondieron 200. El proceso emitió una advertencia de seguridad de Next.js 16.4.3 (ver §9).
- El servidor creó automáticamente `AGENTS.md` en la raíz (comportamiento de `next dev`). Se retiró al terminar para dejar el árbol como estaba; no es una edición manual ni forma parte del entregable.
- Next 16.4.3 también advirtió: **"The `middleware` file convention is deprecated. Please use `proxy` instead"**. Es deuda de migración (P2), no rompe el flujo actual.
- Los intentos de login con los usuarios de `prisma/seed.ts` (`superadmin@ghl.com`, etc.) se omitieron deliberadamente por la regla de producción; quedan como **prueba manual pendiente** en un entorno con BD de staging.
- Las capturas de admin no se pudieron tomar sin sesión; el inventario de §7 se extrajo del código y sirve igual para el rediseño.

## 7. Inventario de componentes UI existentes en el Sistema

**No hay shadcn/ui instalado.** No existe `components/ui/`, no hay `components.json`, no hay dependencias Radix ni `class-variance-authority`. Todo el Sistema está hecho con Tailwind v4 + `lucide-react` + `sonner`. `lib/utils.ts` no exporta `cn()`.

### 7.1 Primitivas actuales

| Necesidad | Hoy | Archivos | Deuda para shadcn |
|---|---|---|---|
| Botones | `<button>` con clases ad-hoc, 6 "variantes" copiadas | admin/**, coordinador/**, scanner, mozos | Crear `Button` (default/secondary/outline/ghost/destructive) |
| Inputs | `<input>` con clases repetidas | formularios admin | `Input`, `Label`, `Form` |
| Textarea | `<textarea>` | eventos/crear, eventos/[id], CMS | `Textarea` |
| Select | `<select>` nativo | eventos/crear, usuarios, auditoría, logística, reportes | `Select` |
| Tablas | `<table>` manual + vista móvil duplicada | admin/page, tickets, auditoría, coordinador | `Table` + `DataTable` |
| Badges de estado | `<span>` con clases por estado | admin/page, tickets, órdenes | `Badge` (variantes success/warning/danger) |
| Cards/KPI | `<div>` con borde y color | admin, coordinador | `Card`, `CardHeader`, `CardContent` |
| Dialogs | overlay manual + `createPortal` | AccountingModal, RefundOrderModal, ReviewActions | `Dialog` (Radix) |
| Tabs | botones + estado local | CmsContentEditor | `Tabs` |
| Toast | `sonner` (único componente "de librería") | layout + login | Mantener `sonner` |
| Sidebar | `<aside>` + links manuales | SidebarNav, layouts | `Sidebar`/`Sheet` responsive |
| Breadcrumbs | **no existe** | — | `Breadcrumb` |
| Command palette | **no existe** | — | `Command` + `Dialog` |
| Paginación | Links `?page=` | admin, coordinador, auditoría | `Pagination` |
| Fechas | `datetime-local`/`date` nativos | crear evento, auditoría, reportes | `Calendar` + `Popover` |
| Upload | `<input type="file">` directo | crear evento, catálogo, espacios, contabilidad | `Form` + dropzone |
| Skeleton/loading | spinners `Loader2` | todo el admin | `Skeleton`, `Spinner` |
| Tooltip | `title=` nativo | Sidebar, tablas | `Tooltip` |
| Switch | button `role="switch"` manual | MaintenanceModeToggle | `Switch` |
| Charts | **no hay** (solo Google Sheets) | — | `Chart` (recharts) o embed |
| Empty states | `<p>` centrado | todas las tablas | `EmptyState` reutilizable |

### 7.2 Tokens y paleta

`app/globals.css:3-11` define un tema **oscuro con rojo** (`--color-primary: #E63946`), mientras el admin hardcodea navy/dorado (`#0A1F2E`, `#0F4C81`, `#C5A059`). El rediseño "navy + cobalto + esmeralda" exige:
- Reemplazar tokens globales por `--background`, `--foreground`, `--primary` (cobalto), `--accent` (esmeralda), `--sidebar`, `--ring`.
- Eliminar hex hardcodeados de las páginas admin (hay >200 ocurrencias).
- Definir `cn()` en `lib/utils.ts` (hoy no existe).

### 7.3 Elementos interactivos por ruta `/admin/**` (para el rediseño)

| Ruta | Elementos interactivos visibles |
|---|---|
| `/admin` | "Crear Evento"; "Sincronizar Ahora"; "Ver Historial Completo"; links de órdenes "Revisar"; paginación ‹ ›; "Panel Mozos"; "Volver a la Web"; "Salir" |
| `/admin/eventos` | "Crear Evento"; por fila: "Ver en la web", "Editar" |
| `/admin/eventos/crear` | Título, Slug, Modelo de Acceso, Tipo, Descripción, Badge; Inicio/Fin, Aforo, Venue, Puertas, Show, Ubicación; zonas (Agregar/Eliminar, Nombre, Tipo, Precio, Aforo, Preventa precio/fecha, Tarifas +/-, Ítems incluidos +/-); productos (checkbox + precio + "Añadir Nuevo" inline); Banner/Póster/Mapa (file); Artistas, Early Pass, Reglas, Pagos, Términos, Organizador; "Publicar Evento Completo" |
| `/admin/eventos/[id]` | Switch mantenimiento; Slug; Estado; Plano; Reglas; Pagos; Promociones; Términos; "Guardar Cambios" |
| `/admin/ordenes/[code]` | "Volver al Panel"; "Solicitar Validación a Contabilidad" (modal + voucher + enviar); "Confirmar Pago y Generar QRs"; "Anular Orden y Reembolsar" (motivo + confirmar) |
| `/admin/auditoria` | Select Acción, Select Actor, Fecha desde/hasta, "Aplicar Filtros", "Limpiar", paginación |
| `/admin/tickets` | Input "Buscar por código" (**inerte**) |
| `/admin/usuarios` | Nombre, Email, Contraseña (texto plano), Rol, "Crear Usuario" |
| `/admin/catalogo` | Nombre, Categoría, Precio Base, Imagen, Descripción, "Crear Producto" |
| `/admin/espacios` | Nombre, Capacidad, Descripción, Imágenes múltiples, "Crear Espacio" |
| `/admin/logistica` | Selector de evento; `<details>` "Ver historial de entregas" |
| `/admin/reportes` | Por evento: "Descargar Excel", "Descargar PDF"; "Generar Cierre de Caja"; Select evento; Fechas; Excel/PDF filtrado |
| `/admin/resenas` | "Sincronizar con Google"; "Nueva Reseña" (modal); por reseña: "Fijar/Desfijar", "Ocultar/Mostrar" |
| `/admin/contenido` | Tabs Hero/Galería/Nosotros/FAQ; inputs/textareas; "Añadir imagen"/eliminar; "Agregar Pregunta"/eliminar; "Guardar" por tab |

## 8. Plan de ataque propuesto

Ordenado por riesgo. Cada PR debe pasar `check-quality.ps1` (hoy falla lint; ver §9).

**PR-1 — Cerrar la superficie admin (P0, 1–2 días)**
- `app/api/admin/users/route.ts`: `requireRole("SUPERADMIN")`, whitelist de roles (`SCANNER|WAITER|COORDINATOR`), P2002.
- `app/api/admin/events/route.ts`, `upload/route.ts`, `catalog/route.ts`, `venues/route.ts`: `requireRole("SUPERADMIN")`.
- `app/api/admin/logistics/route.ts`, `export/route.ts`: `requireRole("SUPERADMIN","COORDINATOR")`.
- `events/list`, `catalog/list`, `venues/list`: exigir sesión staff.
- Justificación: B-01…B-05, B-32, B-33. Es la brecha más explotable.

**PR-2 — Pago antes de acceso (P0, 1–2 días)**
- `api/checkout`: tickets en estado no usable hasta PAID (nuevo estado o `VALID` solo tras confirmar).
- `actions/scan.ts`: exigir `ticket.order.status === "PAID"` y ventana del evento.
- `actions/mozos.ts`: exigir PAID y `type === "PRODUCT"`.
- `api/cron/expire-orders`: cubrir productos y bloquear carrera con `confirmPayment`.
- Justificación: B-06, B-17, B-36.

**PR-3 — QR y contexto de evento (P0, 2 días)**
- `lib/qr.ts`: firmar `{ticketId, ticketCode, eventId, zoneId, orderCode}`; validar todos en `verifyQrToken`.
- `ScannerClient`/`scanner/page`: seleccionar evento activo (o derivarlo del usuario) y pasarlo a `processScan`.
- `processScan`: comparar `payload.eventId === ticket.zone.eventId` y `scannedById = session.user.id`.
- Justificación: B-07, B-16.

**PR-4 — Dinero e inventario (P0/P1, 2–3 días)**
- `order.ts`: borrar `createOrder` o blindarlo; `cancelOrder` con guard atómico.
- `checkout`: lock de `EventProduct`, validar `event.status`/mantenimiento, idempotencia P2002.
- `confirm.ts`: una sola transacción guard+tickets; reparación idempotente.
- Justificación: B-08, B-11, B-12, B-13, B-35, B-43.

**PR-5 — Fechas y cuentas (P1, 1 día)**
- `lib/dates.ts`: `getPeruDate()` → `new Date()`; formatear solo en presentación; auditar usos.
- `consumer-account.ts`: P2002 + reenvío de activación; endpoint "reenviar enlace".
- `auth-guard.ts`: revalidar rol/`isActive` en BD (o TTL corto del JWT).
- Justificación: B-10, B-14, B-20, B-21.

**PR-6 — Operación diaria (P1, 2 días)**
- `vercel.json` con crons + fail-closed en `retry-*`.
- `SheetSyncStatusCard` vía Server Action protegida.
- Unificar `lib/sheets.ts` dentro de `lib/google-sheets.ts`.
- Editor de zonas/productos en `admin/eventos/[id]`.
- Buscadores reales en tickets y scoping por evento en coordinador.
- Justificación: B-22…B-28.

**PR-7 — Higiene de seguridad (P0/P1, medio día)**
- Rotar y sacar `google-credentials.json`, `.env`, `.env.local` del workspace; añadir `google-credentials.json` a `.gitignore` antes de inicializar cualquier repo.
- Quitar `ignoreBuildErrors`.
- Rate limit de login y set-password.
- Cerrar `/api/ticket/[code]` y `/api/test-email`.
- Justificación: B-09, B-19, B-30, B-34, B-45.

**PR-8 — Rediseño Admin con shadcn/ui (Fase 2, 1–2 semanas)**
- Inicializar shadcn (`components.json`, `cn()`, tokens navy/cobalto/esmeralda).
- Sustituir primitivas por `Button/Input/Select/Table/Badge/Card/Dialog/Tabs/Switch/Breadcrumb/Pagination/Skeleton`.
- Shell nuevo: sidebar colapsable + topbar + breadcrumbs + command palette.
- Reutilizar el inventario de §7.3 como checklist de paridad.

**PR-9 — UX Fase 3 (1 semana)**
- Duplicar evento (clonar zonas/productos/precios).
- Preview de evento antes de publicar.
- Invitar staff por email (token SET_PASSWORD con rol).
- Command palette (`⌘K`) con acciones: crear evento, buscar orden, ir a scanner.

## 9. Validación del harness

Ejecutado al final, sin tocar código:

```
powershell -ExecutionPolicy Bypass -File C:\Proyectos\_harness\scripts\check-quality.ps1
```

| Gate | Resultado |
|---|---|
| `npx tsc --noEmit` | **PASS** (sin errores de tipos) |
| `npm run lint` | **FAIL** — 251 problemas: **180 errores**, 71 warnings |
| `npm run build` | **NO EJECUTADO** (el script aborta en lint) |
| **Exit code** | **1** |

Resumen de warnings/errores por tipo:
- `@typescript-eslint/no-explicit-any`: ~120 errores (mayoría en APIs/servicios).
- `@typescript-eslint/ban-ts-comment` (`@ts-ignore`): ~15 errores (`auth.config.ts`, `middleware.ts`, `auth-guard.ts`, exports).
- `react-hooks/set-state-in-effect` y `react-hooks/purity`: 6 errores (`establecer-contrasena`, `MozosClient`, `CheckoutModal`, `admin/page`).
- `@typescript-eslint/no-unused-vars`: ~40 warnings.
- `@next/next/no-img-element`: ~10 warnings.
- `react/no-unescaped-entities`: 2 errores (`app/lab/page.tsx`).

**Advertencia de seguridad del runtime:** al arrancar `next dev` (Next.js 16.4.3) el CLI reportó: *"Your version of Next.js is affected by a known security vulnerability. We strongly recommend you upgrade Next.js."* No se ejecutó ninguna actualización (prohibido instalar dependencias en esta fase). Recomendación: planificar `next upgrade --agent=security` en un worktree aparte antes de producción.

---

### Anexo A — Evidencia de "no encontrado"

| Elemento solicitado | Estado | Búsqueda |
|---|---|---|
| `app/api/auth/[...nextauth]/route.ts` | **Existe** | `Get-ChildItem app\api\auth -Recurse` |
| `app/(private)/ClientLayout.tsx` | **No existe** | `Get-ChildItem -Recurse -Directory -Filter "(private)"` → 0; el real es `app/ClientLayout.tsx` |
| `components/ClientLayout.tsx` | **No existe** | `Get-ChildItem components` → 0 |
| `app/actions/scan.ts → scanTicket` | **No existe** | `Select-String -Pattern 'scanTicket'` → 0; el nombre real es `processScan` |
| Informe del 17/11 | **No existe en el repo** | `Get-ChildItem -Recurse -Include *.md` → solo `README.md` |
| `app/api/admin/export/*` | **Existe** | `export/route.ts`, `export/excel`, `export/pdf`, `export/cierre-caja` |
| Flujo "olvidé mi contraseña" | **No existe** | `Select-String -Pattern 'forgot|reset-password|olvide'` → 0 |
| `components/ui/**` (shadcn) | **No existe** | `Test-Path components\ui` → False |
| `vercel.json` (crons) | **No existe** | `Test-Path vercel.json` → False |
| Repositorio git | **No existe** | `git rev-parse --is-inside-work-tree` → `fatal: not a git repository`; tampoco hay `.git` en ningún directorio padre |
| `.gitignore` protege la service account | **No** | `.gitignore` cubre `.env*` y `.vercel`, pero **no** `google-credentials.json` |
| `.vercelignore` | **No existe** | `Test-Path .vercelignore` → False |

### Anexo B — Clasificación de `new Date()` en el alcance

- **Aceptable (timestamp técnico / formateo):** `app/actions/email.ts:466` (`sentAt`), `app/actions/order.ts:102` (`expiresAt`), `app/api/auth/set-password:60,76,82`, `app/api/checkout:67,111,243`, `lib/consumer-account:81`, `lib/google-sheets:14,1357,1427,1438,1562`, `app/api/admin/export/*` (`workbook.created`, filtros ISO, formateo), `app/admin/auditoria:58,91-92` (filtros), todas las llamadas de presentación con `toLocaleDateString/String`.
- **Aceptable (comparación de instantes, lógica correcta):** `app/actions/scan.ts:76` (ventana de escaneo), `app/api/checkout:111` (preventa), `app/eventos/[slug]:86,353` (preventa), `app/eventos/EventsClient:55`, `app/page.tsx:8` (eventos futuros), `components/ticketing/CheckoutModal:100`.
- **Inaceptable (timestamp de negocio mal calculado):** `lib/dates.ts:4` (`getPeruDate`) → usado en `confirm.ts:53,230`, `scan.ts:100`, `order.ts:188`, `mozos.ts:76`. En servidor UTC guarda 5 h antes.
- **Inaceptable (aritmética de zona manual):** `app/admin/page.tsx:98-101` (inicio del día Lima) — correcto solo si el servidor está en UTC; falla en local (America/Lima) y duplica el desfase.

### Anexo C — Inventario de capturas

```
docs/screenshots/current/
├── auth__acceso.png
├── auth__login_staff.png
├── auth__login_consumer.png
├── auth__establecer_contrasena.png
├── guard__admin_unauth.png
├── guard__coordinador_unauth.png
├── guard__scanner_unauth.png
├── guard__mozos_unauth.png
└── guard__micuenta_unauth.png
```
