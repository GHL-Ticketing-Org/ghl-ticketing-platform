# AUDITORÍA DE MIGRACIÓN — Variables de entorno y dependencias externas

**Proyecto:** `mi-tienda-premium` / GHL Ticketing  
**Fecha de auditoría:** 8 de diciembre de 2026  
**Rama auditada:** `pr-8-design-system`  
**Tipo de trabajo:** auditoría de solo lectura. No se modificó código, `.env` ni configuración.  
**Objetivo:** migrar de cuentas personales a cuentas corporativas sin romper el sistema.

> **Nota de seguridad:** este documento no reproduce valores secretos. Solo lista nombres de variables, el proveedor que las emite y dónde se configuran.

---

## 0. Resumen ejecutivo

- Se detectaron **9 proveedores externos relevantes para la migración** (Vercel, Render, Supabase, MongoDB Atlas, Google Cloud/Sheets, Gmail, SerpAPI, UptimeRobot y GitHub) más dos dependencias instaladas sin uso (Resend y Upstash).
- Se inventariaron **más de 50 nombres de variables**. El listado completo, con impacto y acción de migración, está en la sección 2.
- **Tres activos no se pueden rotar a la ligera:**
  1. `QR_SECRET`: cambiarlo invalida todos los QR ya emitidos y los enlaces `?k=` de los tickets vendidos.
  2. `TICKET_ACCESS_SECRET` (si existe): igual que el anterior; si no existe, hereda de `QR_SECRET`.
  3. La **propiedad del Google Sheet** y la **Service Account**: si la cuenta personal se desactiva, se pierde el acceso al Sheet y a la API.
- **Riesgo #1 de la migración:** perder o rotar `QR_SECRET`. Los tickets ya vendidos dejarían de escanear en la puerta.
- **Riesgo #2:** cambiar de proyecto Supabase cambia la URL pública de Storage. Las URLs absolutas de imágenes/videos ya guardadas en la base de datos dejarían de funcionar.
- **Riesgo #3:** el `GOOGLE_SERVICE_ACCOUNT_JSON` se evalúa **al importar el módulo** (`const auth = buildAuth()`), no dentro de un `try/catch`. Si falta o es inválido, checkout, admin y escáner pueden devolver 500.
- **Hallazgos de higiene:** no existe `vercel.json` (los 6 crons no están programados por Vercel), `.env.example` está incompleto (solo cubre WhatsApp/bot), `RESEND_*`, `SMTP_*`, `SUPABASE_URL`, `DATABASE_URL_STAGING` y `SHOPIFY_*` no tienen uso real, `E2E_TEST=1` en producción desactiva correos y sincronización con Sheets, y hay 3 correos hardcodeados (contabilidad, test-email y fallback de contacto) que deben revisarse.

### Tabla de criticidad rápida

| Criticidad | Activo | Regla de migración |
|---|---|---|
| 🔴 No rotar | `QR_SECRET`, `TICKET_ACCESS_SECRET` | Copiar el valor exacto. Si se rota, hay que reemitir todos los tickets. |
| 🔴 Recrear con cuidado | `GOOGLE_SERVICE_ACCOUNT_JSON` | Crear Service Account nueva, compartir el Sheet y reemplazar el JSON. |
| 🔴 Transferir, no recrear | Proyecto Supabase, Google Sheet, sesión de MongoDB | Transferir el recurso completo o migrar datos; no empezar de cero. |
| 🟠 Actualizar URL | `WHATSAPP_BOT_URL`, `NEXTAUTH_URL`, `NEXT_PUBLIC_APP_URL` | Cambian si cambia el dominio o el servicio de Render. |
| 🟠 Recrear secreto | `GMAIL_APP_PASSWORD`, `SERPAPI_KEY` | Se generan en la cuenta corporativa. |
| 🟡 Copiar | `CRON_SECRET`, `INTERNAL_SECRET`, `WHATSAPP_BOT_TOKEN` | Copiar tal cual y mantener el mismo valor en ambos lados. |

---

## 1. Mapa de infraestructura

| Capa | Proveedor / recurso actual | Evidencia en el repositorio |
|---|---|---|
| Frontend + API | Vercel — proyecto `mi-tienda-premium` | `.vercel/project.json`, `lib/app-url.ts`, `process.env.VERCEL*` |
| Base de datos | Supabase Postgres (pooler `aws-1-us-west-2`) | `DATABASE_URL`, `DIRECT_URL`, `prisma/schema.prisma` |
| Archivos | Supabase Storage — buckets `eventos-images`, `galeria-feed`, `venues`, `eventos-videos` | `@supabase/supabase-js`, `lib/venues.ts`, `app/api/admin/upload/route.ts`, `app/actions/admin.ts` |
| Bot de WhatsApp | Render — `ghl-whatsapp-bot`, Docker, plan free, región Oregon | `render.yaml`, `whatsapp-bot/Dockerfile` |
| Sesión de Baileys | MongoDB Atlas — DB `ghl_ticketing`, colección `baileys_auth` | `whatsapp-bot/index.js`, `MONGODB_URI` |
| Google Sheets | Google Cloud Service Account + Google Sheets | `googleapis`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_SHEET_ID` |
| Correo transaccional | Gmail SMTP vía Nodemailer | `nodemailer`, `GMAIL_USER`, `GMAIL_APP_PASSWORD` |
| Reseñas de Google | SerpAPI (HTTP, sin SDK) | `SERPAPI_KEY`, `app/api/reviews/route.ts`, `app/actions/cms.ts` |
| Monitor | UptimeRobot — `https://ghl-whatsapp-bot.onrender.com/health` | `whatsapp-bot/README.md` §9.7 |
| Repositorio | GitHub `andree-ua/GHL-Ticketing` | `git remote -v` |

**Dato relevante:** `next.config.ts` **no usa variables de entorno**. Solo configura imágenes, compresión y Server Actions. Las variables se consumen en `app/`, `lib/`, `auth.ts`, `auth.config.ts`, `middleware.ts` y `whatsapp-bot/index.js`.

---

## 2. Inventario y tabla de migración por servicio

**Leyenda:** 🔴 crítico · 🟠 alto · 🟡 medio · ⚪ bajo.

### 2.1 Vercel (Frontend / Backend principal)

Variables de aplicación que no pertenecen a otro proveedor. Las de Supabase, Google y Gmail se detallan en sus propias secciones, aunque su valor se pegue en Vercel.

| Servicio | Variable de Entorno | Dónde se configura | Qué pasa si falla | Acción requerida en la migración |
|---|---|---|---|---|
| Vercel | `NEXTAUTH_SECRET` 🔴 | Vercel → Settings → Environment Variables | NextAuth no puede firmar ni validar la sesión JWT. Login roto, middleware en bucle o 500. Si se cambia, todos los usuarios deben volver a iniciar sesión. | Copiar el valor actual para conservar sesiones. Si se rota, avisar y aceptar el logout global. |
| Vercel | `NEXTAUTH_URL` 🟠 | Vercel → Environment Variables | NextAuth puede construir callbacks y redirecciones con el host equivocado. Con `trustHost: true` suele inferirse, pero en dominio corporativo conviene fijarla. | Actualizar al dominio corporativo final (`https://...`). |
| Vercel | `NEXT_PUBLIC_APP_URL` 🟠 | Vercel → Environment Variables | Los enlaces de correos, WhatsApp, tickets y el panel apuntan a localhost o al dominio viejo. Es **build-time**: exige redeploy. | Actualizar al dominio corporativo y **redeploy** (no basta con guardar la variable). |
| Vercel | `QR_SECRET` 🔴 | Vercel → Environment Variables | Si falta, el código usa una clave fallback pública y los QR ya emitidos dejan de validar. Si se cambia, **todos los QR y enlaces `?k=` emitidos antes fallan en puerta**. | Copiar el valor **exacto**. No rotar durante la migración salvo que se acepte reemitir todos los tickets. |
| Vercel | `AUTH_SECRET` ⚪ | Vercel → Environment Variables (opcional) | Alias opcional de `NEXTAUTH_SECRET`. Si no existe, se usa `NEXTAUTH_SECRET`. Si se define con otro valor, invalida sesiones. | Copiar solo si está definida hoy. Si no, dejar que use `NEXTAUTH_SECRET`. |
| Vercel | `TICKET_ACCESS_SECRET` 🔴 | Vercel → Environment Variables (opcional) | Si no existe, los tokens `?k=` se firman con `QR_SECRET`. Si se define distinto al valor anterior, los enlaces de tickets ya enviados dejan de funcionar. | Copiar el valor exacto si existe. Si no existe, no crearlo durante la migración. |
| Vercel | `NEXT_PUBLIC_WHATSAPP_EJECUTIVO` 🟡 | Vercel → Environment Variables | El botón/flotante de WhatsApp queda vacío o con el número viejo. El checkout devuelve `whatsapp` vacío. Es build-time. | Copiar o actualizar el número corporativo y redeploy. |
| Vercel | `WHATSAPP_BOT_URL` 🟠 | Vercel → Environment Variables | Si falta, el cliente usa `http://localhost:3001`, inalcanzable desde Vercel. Los envíos de WhatsApp fallan en silencio; la venta y el correo siguen. | Actualizar a la nueva URL pública de Render (`https://<servicio>.onrender.com`). |
| Vercel + Render | `WHATSAPP_BOT_TOKEN` 🟠 | Vercel y Render (mismo valor) | Si no coincide con Render, el bot responde 401 y no envía. Si en Render queda vacío, `/send-ticket` queda **sin autenticación**. | Copiar el mismo secreto en ambos lados. Si se sospecha exposición, generar uno nuevo y actualizar ambos. |
| Vercel | `WHATSAPP_ENABLED` 🟡 | Vercel → Environment Variables | Con `false` se omiten todos los envíos de WhatsApp. Útil para pruebas; peligroso si queda en producción. | Copiar `true` en producción. |
| Vercel | `WHATSAPP_BOT_TIMEOUT_MS` 🟡 | Vercel → Environment Variables | Si es muy bajo, los envíos fallan por el cold start de Render Free (30–60 s). Si falta, el default del código es 60 s. | Copiar el valor actual (60 s o 15 s según operación). |
| Vercel | `CRON_SECRET` 🟠 | Vercel y el scheduler externo que invoque `/api/cron/*` | Los 6 endpoints de cron responden 401 y no se ejecutan: no se libera stock de órdenes PENDING, no se reintentan correos, no hay recordatorios ni reporte semanal. Ojo: `expire-orders` compara contra `Bearer undefined` si la variable no existe. | Copiar el valor y actualizarlo también en el scheduler. Si se rota, actualizar ambos lados. |
| Vercel | `INTERNAL_SECRET` 🟡 | Vercel → Environment Variables | El endpoint `/api/admin/sync-sheets` rechaza el header `x-internal-secret`; la sincronización manual por ese mecanismo falla. La sesión SUPERADMIN sigue funcionando. | Copiar el valor actual. Si se rota, actualizar cualquier script que lo use. |

### 2.2 Render (Bot de WhatsApp)

El servicio se define en `render.yaml`: Docker, `rootDir: whatsapp-bot`, health check `/health`, plan free. Las variables `MONGODB_URI` y `WHATSAPP_BOT_TOKEN` están como `sync: false`, por lo que **deben escribirse a mano en el dashboard**.

| Servicio | Variable de Entorno | Dónde se configura | Qué pasa si falla | Acción requerida en la migración |
|---|---|---|---|---|
| Render | `MONGODB_URI` 🔴 | Render → Environment (sync: false) | Sin URI, `useMongoAuthState` lanza y el bot no conecta. Sin persistencia, cada reinicio exige escanear el QR otra vez. | Copiar la URI de Atlas o crear clúster nuevo y restaurar la colección `baileys_auth`. Actualizar Render. |
| Render | `MONGODB_DB` 🟠 | Render → Environment (`render.yaml` = `ghl_ticketing`) | Si cambia, el bot busca la sesión en otra base: aparece desconectado y pide QR. | Mantener `ghl_ticketing`. |
| Render | `MONGODB_AUTH_COLLECTION` 🟡 | Render → Environment (opcional) | Si cambia, no encuentra las credenciales de Baileys y pide QR. | Mantener `baileys_auth` o copiar el valor actual. |
| Render | `WHATSAPP_SESSION_ID` 🟠 | Render → Environment (`render.yaml` = `principal`) | Si cambia, Baileys no encuentra credenciales: QR nuevo. Si dos instancias usan el mismo ID, WhatsApp cierra una de las sesiones. | Copiar el valor actual. Cambiarlo **solo** si se cambia de número de WhatsApp. Ojo: `render.yaml` usa `principal` y `.env.example` sugiere `principal-v2`; unificar criterio. |
| Render + Vercel | `WHATSAPP_BOT_TOKEN` 🟠 | Render (sync: false) y Vercel | Debe ser idéntico en ambos. Si no coincide, 401 y no se envían mensajes. Si queda vacío en Render, el endpoint queda abierto. | Copiar el mismo valor en ambos lados. |
| Render | `WHATSAPP_BOT_HOST` 🟠 | Render (`render.yaml` = `0.0.0.0`) | Si queda `127.0.0.1`, Render no alcanza el servicio: health check falla y el bot queda caído. | Mantener `0.0.0.0` en Render/Docker. |
| Render | `WHATSAPP_DEFAULT_COUNTRY_CODE` 🟡 | Render → Environment (`51`) | Los números locales sin código de país se envían a otro país o se rechazan. | Copiar `51`. |
| Render | `WHATSAPP_AUTO_REPLY` 🟡 | Render → Environment (`true`) | Con `false` se desactiva la bienvenida; aumenta el riesgo de que WhatsApp bloquee mensajes a contactos que nunca escribieron. | Copiar `true` en producción. |
| Render | `WHATSAPP_TYPING_DELAY_MS` ⚪ | Render → Environment (`3000`) | Solo cambia la pausa anti-spam. Un valor muy bajo aumenta el riesgo de bloqueo. | Copiar o dejar el default. |
| Render | `WHATSAPP_WELCOME_MESSAGE` ⚪ | Render → Environment (opcional) | Se usa el texto por defecto; no rompe nada. | Copiar si se personalizó. |
| Render | `WHATSAPP_WELCOME_COOLDOWN_MS` ⚪ | Render → Environment (`3600000`) | Default 1 hora. Un valor muy bajo puede enviar bienvenidas repetidas. | Copiar o dejar el default. |
| Render | `WHATSAPP_LOG_LEVEL` 🟡 | Render → Environment (`silent`) | `silent` oculta logs. Para diagnosticar la migración conviene `info` temporalmente. | Copiar `silent` al terminar; usar `info` durante la verificación. |
| Render | `PORT` ⚪ | **No configurar** (Render lo inyecta) | Si se define mal, el servicio escucha en un puerto distinto al que Render enruta y el health check falla. | No definir. El código ya usa `process.env.PORT`. |
| Render | `WHATSAPP_BOT_PORT` ⚪ | Solo local/VPS (no Render) | En Render `PORT` tiene prioridad; definirlo no aporta. | No migrar a Render. Útil solo si se levanta el bot en un VPS. |

**Acción sobre el servicio Render:** Render no expone una transferencia directa de servicios entre cuentas en todos los planes. Opciones seguras: (a) invitar a la cuenta corporativa como miembro del equipo, o (b) recrear el Web Service desde `render.yaml` en la cuenta corporativa. Si se recrea, la URL cambia: actualizar `WHATSAPP_BOT_URL` en Vercel y el monitor de UptimeRobot.

### 2.3 Supabase (Base de datos y Storage)

La base de datos se usa vía **Prisma** (`DATABASE_URL` / `DIRECT_URL`), no vía `supabase-js`. `@supabase/supabase-js` se usa únicamente para **Storage**.

| Servicio | Variable de Entorno | Dónde se configura | Qué pasa si falla | Acción requerida en la migración |
|---|---|---|---|---|
| Supabase | `DATABASE_URL` 🔴 | Vercel → Environment Variables (valor de Supabase → Database → Connection pooling → Transaction) | Prisma no puede conectar: login, admin, checkout, tickets y escáner devuelven 500. | Transferir el proyecto Supabase a la organización corporativa (conserva datos y URL) o crear proyecto nuevo y actualizar el pooler. Mantener `?pgbouncer=true` y URL-encodear la contraseña. |
| Supabase | `DIRECT_URL` 🟠 | Vercel → Environment Variables (valor de Supabase → Database → Connection string → Session/Direct) | Solo afecta migraciones y seed (`prisma migrate deploy`, `prisma db seed`). El runtime usa `DATABASE_URL`. Si falta, no se puede desplegar el esquema en la nueva base. | Copiar o actualizar al connection string directo/session del nuevo proyecto. |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL` 🟠 | Vercel → Environment Variables (Project URL) | URLs de imágenes/videos de Storage rotas (catálogo, galería, venues), subidas admin fallan y `next/image` no resuelve. Es **build-time**: exige redeploy. | Copiar la URL actual o actualizar a la del nuevo proyecto y redeploy. |
| Supabase | `SUPABASE_SERVICE_ROLE_KEY` 🔴 | Vercel → Environment Variables (Project API keys → service_role) | Subidas/borrados en Storage y operaciones admin fallan con 401/500. Esta clave **bypassa RLS**: si se filtra, da acceso total. | Copiar el valor actual o usar la `service_role` del nuevo proyecto. Rotar si estuvo expuesta. Nunca exponerla en el cliente. |
| Supabase | `NEXT_PUBLIC_SUPABASE_ANON_KEY` ⚪ | `.env.local` (sin uso en código) | No tiene impacto: ninguna ruta la lee hoy. | **No migrar** salvo que se agregue lectura pública con anon key en el futuro. |

**Recursos de Supabase que no son variables de entorno pero deben migrarse:**

- **Buckets de Storage:** `eventos-images`, `galeria-feed`, `venues`, `eventos-videos`. Deben existir con el mismo nombre y política pública en el nuevo proyecto.
- **URLs absolutas ya guardadas:** al subir archivos se guarda `getPublicUrl()` en la base de datos. Si cambia el proyecto, las URLs viejas (`https://<ref>.supabase.co/...`) quedan huérfanas. Mitigación: transferir el proyecto (recomendado) o actualizar las URLs en la BD con un script.
- **Migraciones Prisma:** hay 18 migraciones en `prisma/migrations`. En un proyecto nuevo ejecutar `npx prisma migrate deploy` y luego `npx prisma db seed` si aplica.
- **Password de la base:** si se crea proyecto nuevo, resetear la contraseña y volver a construir `DATABASE_URL` / `DIRECT_URL`.
- **RLS y políticas:** si se recrea el proyecto, revisar las políticas de Storage. La app usa `service_role`, pero las URLs públicas dependen de que el bucket sea público.

### 2.4 MongoDB Atlas (Sesión de Baileys)

| Servicio | Variable de Entorno | Dónde se configura | Qué pasa si falla | Acción requerida en la migración |
|---|---|---|---|---|
| MongoDB Atlas | `MONGODB_URI` 🔴 | Render → Environment (sync: false) | Sin conexión, el bot no arranca la sesión de Baileys. Sin persistencia, cada reinicio de Render exige escanear el QR. | Transferir el proyecto/clúster Atlas a la organización corporativa o crear clúster nuevo y restaurar la base `ghl_ticketing` (colección `baileys_auth`). Actualizar Render. |
| MongoDB Atlas | `MONGODB_DB` 🟠 | Render → Environment (`ghl_ticketing`) | Si cambia, la sesión parece no existir y pide QR. | Copiar `ghl_ticketing`. |
| MongoDB Atlas | `MONGODB_AUTH_COLLECTION` 🟡 | Render → Environment (opcional) | Si cambia, se pierden las credenciales de Baileys. | Copiar `baileys_auth` o el valor actual. |

**Recursos de Atlas que no son variables:** usuario de base de datos, contraseña, lista de acceso a red (Render requiere `0.0.0.0/0` o IPs de salida), y el **dump de la colección `baileys_auth`**. Migrar esa colección evita volver a escanear el QR.

### 2.5 Google Cloud / Google Sheets

| Servicio | Variable de Entorno | Dónde se configura | Qué pasa si falla | Acción requerida en la migración |
|---|---|---|---|---|
| Google Cloud | `GOOGLE_SERVICE_ACCOUNT_JSON` 🔴 | Vercel → Environment Variables (JSON generado en Google Cloud → IAM → Service Accounts → Keys) | Si falta o el JSON es inválido, `lib/google-sheets.ts` y `lib/sheets.ts` lanzan **al importar el módulo** (`const auth = buildAuth()`): checkout, admin y escáner pueden devolver 500. Si es válido pero la SA no tiene permiso, el error ocurre en runtime y se captura: la venta sigue pero no se escribe en Sheets. | Crear Service Account nueva en el proyecto GCP corporativo, habilitar Google Sheets API, descargar la clave JSON, compartir el Sheet con el `client_email` como **Editor** y reemplazar el JSON en Vercel. Pegar el JSON en **una sola línea**. |
| Google Cloud | `GOOGLE_SHEET_ID` 🟠 | Vercel → Environment Variables (ID del spreadsheet) | La sincronización no encuentra el spreadsheet: no se escriben ventas, escaneos ni auditoría. En checkout el error se captura y la venta continúa, pero el Sheet queda desactualizado. | Copiar el ID. Transferir la propiedad del Sheet a la cuenta corporativa (Drive → Compartir → Transferir propiedad) y compartirlo con la nueva Service Account. |

**Recursos de Google que no son variables:**

- **Proyecto de Google Cloud:** si la cuenta personal desaparece, la Service Account y sus claves también. Crear el proyecto en la organización corporativa es más seguro que intentar mover el proyecto personal.
- **Google Sheets API:** debe estar habilitada en el proyecto nuevo.
- **Propiedad del Sheet:** transferirla al usuario corporativo. Si solo se comparte como Editor y la cuenta personal se borra, el archivo puede quedar inaccesible.
- **Scopes:** la app solo pide `https://www.googleapis.com/auth/spreadsheets`. No requiere Drive API.

### 2.6 UptimeRobot (Monitor)

| Servicio | Variable de Entorno | Dónde se configura | Qué pasa si falla | Acción requerida en la migración |
|---|---|---|---|---|
| UptimeRobot | — (no hay variable en el código) | UptimeRobot → Add New Monitor → HTTP(s) | Si el monitor desaparece, Render Free se duerme a los 15 minutos sin tráfico. El primer WhatsApp tarda 30–60 s o falla por timeout. No afecta ventas ni correos. | Crear el monitor en la cuenta corporativa apuntando a `https://<nuevo-servicio>.onrender.com/health`, intervalo 5 minutos, alertas al correo corporativo. Opcional: monitor de keyword que verifique `"bot":"connected"`. |

### 2.7 Gmail / Nodemailer (Correos)

| Servicio | Variable de Entorno | Dónde se configura | Qué pasa si falla | Acción requerida en la migración |
|---|---|---|---|---|
| Gmail | `GMAIL_USER` 🟠 | Vercel → Environment Variables | Sin remitente, Nodemailer no autentica: no salen tickets, OTP, recibos, reportes ni el formulario de contacto. En producción el OTP no se muestra en logs, así que el registro queda bloqueado. | Usar el buzón corporativo. Copiar la dirección nueva y actualizar Vercel. |
| Gmail | `GMAIL_APP_PASSWORD` 🔴 | Vercel → Environment Variables (Google Account → Security → App passwords) | SMTP Gmail rechaza la autenticación (`535`): todos los correos fallan y `EmailLog` queda `FAILED`. El cron de reintentos tampoco puede enviarlos. | Crear una **App Password nueva** en la cuenta corporativa (requiere 2FA). Si Google Workspace bloquea las App Passwords, migrar a SMTP relay, OAuth2 o Resend (ya instalado). |
| Gmail | `CONTACT_EMAIL` ⚪ | Vercel → Environment Variables (opcional) | Si falta, el formulario de contacto envía a `GMAIL_USER`. No rompe nada, pero puede mezclar buzones. | Copiar si existe o definir el buzón corporativo de contacto. |

**Notas de Gmail:**

- Límite aproximado: 500 destinatarios/día en Gmail gratuito y 2.000 en Google Workspace. El sistema envía correos por venta, OTP y recordatorios; revisar volumen antes de migrar.
- Las App Passwords exigen 2FA. Si la cuenta corporativa es un Workspace gestionado, el administrador puede tenerlas deshabilitadas.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` y `SMTP_PASS` existen en `.env.staging.local` pero **el código no las lee**: todos los transporters usan `service: "gmail"` + `GMAIL_*`.

### 2.8 SerpAPI (Reseñas de Google Maps)

| Servicio | Variable de Entorno | Dónde se configura | Qué pasa si falla | Acción requerida en la migración |
|---|---|---|---|---|
| SerpAPI | `SERPAPI_KEY` 🟡 | Vercel → Environment Variables (clave generada en serpapi.com) | No se importan reseñas reales de Google Maps. El panel inserta reseñas de ejemplo y `/api/reviews` usa fallback de base de datos/defaults. | Crear una API key nueva en la cuenta corporativa o transferir la cuenta. Actualizar Vercel. |

### 2.9 Resend (instalado, sin uso actual)

| Servicio | Variable de Entorno | Dónde se configura | Qué pasa si falla | Acción requerida en la migración |
|---|---|---|---|---|
| Resend | `RESEND_API_KEY` ⚪ | `.env.local` (no referenciada en código) | Ninguno: el paquete `resend` está instalado pero no se importa en ninguna ruta. | **No migrar** mientras no se use. Si se adopta para correo corporativo, crear key y verificar dominio. |
| Resend | `RESEND_FROM_EMAIL` ⚪ | `.env.local` (no referenciada en código) | Ninguno. El valor actual parece de ejemplo. | **No migrar** mientras no se use. |

---

## 3. Inventario de dependencias externas

| Dependencia / SDK | Servicio externo | Uso en el sistema | Credenciales que requiere |
|---|---|---|---|
| `next` + Vercel | Vercel | Hosting del frontend y las API Routes / Server Actions. | Cuenta/proyecto de Vercel (no hay API key en el código). |
| `@prisma/client` + `prisma` | Supabase Postgres | Acceso a datos (usuarios, órdenes, tickets, eventos, auditoría). | `DATABASE_URL`, `DIRECT_URL`. |
| `@supabase/supabase-js` | Supabase Storage | Subida y lectura de imágenes/videos (`eventos-images`, `galeria-feed`, `venues`, `eventos-videos`). | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`. |
| `googleapis` | Google Sheets API | Sincronización de ventas, escaneos, auditoría y reportes. | `GOOGLE_SERVICE_ACCOUNT_JSON` (Service Account con scope `spreadsheets`), `GOOGLE_SHEET_ID`. |
| `nodemailer` | Gmail SMTP | Tickets, OTP, recibos, recordatorios, reporte semanal y formulario de contacto. | `GMAIL_USER`, `GMAIL_APP_PASSWORD`. |
| `@whiskeysockets/baileys` | WhatsApp Web (no oficial) | Conexión del bot y envío de enlaces de tickets. | Sesión QR + `WHATSAPP_SESSION_ID` + persistencia en MongoDB. No usa API key oficial. |
| `mongodb` | MongoDB Atlas | Persistencia de credenciales de Baileys. | `MONGODB_URI`, `MONGODB_DB`, `MONGODB_AUTH_COLLECTION`. |
| HTTP `fetch` a SerpAPI | SerpAPI | Reseñas de Google Maps. | `SERPAPI_KEY`. |
| `next-auth` | — (JWT local) | Login con credenciales y sesión JWT. | `NEXTAUTH_SECRET` / `AUTH_SECRET`. No hay proveedor OAuth externo. |
| `bcryptjs` | — (local) | Hash de contraseñas. | Ninguna. |
| `jose` | — (local) | Firma/verificación de QR, tokens de ticket y OTP. | `QR_SECRET`, `TICKET_ACCESS_SECRET`. |
| `qrcode`, `qrcode.react`, `qr-code-styling`, `html5-qrcode` | — (local) | Generación/lectura de QR. | Ninguna. |
| `exceljs`, `jspdf`, `jspdf-autotable`, `pdf-lib` | — (local) | Exportaciones Excel/PDF y generación de tickets. | Ninguna. |
| `resend` | Resend | **Sin uso actual** (no se importa). | `RESEND_API_KEY` / `RESEND_FROM_EMAIL` (no configuradas en uso real). |
| `@upstash/redis` | Upstash | **Sin uso actual** (mencionado en docs como rate limit futuro). | Ninguna configurada. |
| `@auth/prisma-adapter` | — | **Sin uso actual** (la sesión es JWT con Credentials). | Ninguna. |
| `@react-email/components` | — | **Sin uso actual**. | Ninguna. |
| `google-auth-library` (transitiva de `googleapis`) | Google Cloud | Autenticación de la Service Account. | El JSON de la Service Account. |

**Dependencias externas sin credenciales (no requieren migración de secretos):**

- `images.unsplash.com` y `ui-avatars.com` (imágenes remotas/fallback de avatares).
- Google Fonts vía `next/font` (se descargan en build; no hay clave).
- Docker Hub (`node:20-slim`) para la imagen del bot.
- npm registry para instalar dependencias en build.

---

## 4. Variables automáticas de plataforma (no migrar a mano)

| Variable | Quién la inyecta | Qué hacer en la migración |
|---|---|---|
| `VERCEL` | Vercel | No configurar. El código la usa para detectar serverless (`lib/whatsapp.ts`). |
| `VERCEL_URL` | Vercel | No configurar. Se regenera en el nuevo proyecto. |
| `VERCEL_PROJECT_PRODUCTION_URL` | Vercel | No configurar. Se usa como fallback de `NEXT_PUBLIC_APP_URL` en `lib/app-url.ts` y `lib/utils.ts`. |
| `VERCEL_OIDC_TOKEN` | Vercel CLI (local) | **No copiar.** Es un token efímero de desarrollo; no se usa en producción. |
| `NODE_ENV` | Next.js / plataforma | No configurar a mano. |
| `PORT` | Render | No configurar. Render lo inyecta y el bot lo lee. |

---

## 5. Variables detectadas sin uso o legacy

Estas variables aparecen en archivos `.env*` o en el código, pero **no tienen impacto real** en la operación actual. No es necesario migrarlas; se listan para que no generen confusión.

| Variable | Dónde aparece | Estado real | Recomendación |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `.env.local` | No referenciada en el código. | No migrar. Si se agrega lectura pública con anon key, configurarla entonces. |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | `.env.local` | El paquete `resend` no se importa. | No migrar mientras no se adopte Resend. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | `.env.staging.local` | No referenciadas; el código usa `service: "gmail"` y `GMAIL_*`. | No migrar. Documentar que el correo va por Gmail. |
| `SUPABASE_URL` | `.env.staging.local` | No referenciada; el código usa `NEXT_PUBLIC_SUPABASE_URL`. | No migrar. |
| `DATABASE_URL_STAGING`, `DIRECT_URL_STAGING` | `.env.local` | No referenciadas por la app ni por los scripts revisados. | No migrar salvo que exista un proceso manual de staging fuera del repo. |
| `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_STOREFRONT_ACCESS_TOKEN` | `lib/utils.ts` | Solo aparecen en `validateEnvironmentVariables`, función que no se llama en ninguna parte. Es código heredado de plantilla. | No migrar. Candidato a limpieza en un PR aparte. |
| `E2E_TEST` | `scripts/test-e2e-flow.ts`, chequeos en `lib/google-sheets.ts`, `app/actions/email.ts`, `lib/consumer-account.ts` | Solo para pruebas. Con `1` se omiten correos y sincronización con Sheets. | **Nunca definir en producción.** Si queda en Vercel, se pierden correos y filas del Sheet en silencio. |
| `WHATSAPP_BOT_PORT` | `whatsapp-bot/index.js` | Solo se usa si no existe `PORT` (local/VPS). | No migrar a Render; útil si se levanta el bot en un VPS. |

### 5.1 Valores hardcodeados que también son dependencia externa

No son variables de entorno, pero afectan la migración porque apuntan a buzones concretos:

| Archivo | Valor hardcodeado | Impacto | Acción recomendada |
|---|---|---|---|
| `app/actions/accounting.ts` | `ghlpuno.ti@gmail.com` | Los vouchers de contabilidad se envían siempre a ese buzón. Si es una cuenta personal que se desactiva, se pierden los avisos. | Asegurar que el buzón se transfiera/aliase a la cuenta corporativa o moverlo a una variable en un PR aparte. |
| `app/actions/contact.ts` | `glt.soporteti@gmail.com` | Es solo el fallback si faltan `CONTACT_EMAIL` y `GMAIL_USER`. Con `GMAIL_USER` definido no se usa. | Definir `CONTACT_EMAIL` corporativo para no depender del fallback. |
| `app/api/test-email/route.ts` | `adonnyua@gmail.com` | Endpoint de diagnóstico protegido por `CRON_SECRET`/`INTERNAL_SECRET`; envía un correo de prueba a ese buzón. | Eliminarlo en producción o cambiarlo a un buzón corporativo en un PR aparte. |

---

## 6. Riesgos y advertencias

### 🔴 Críticos

1. **No rotar `QR_SECRET` durante la migración.** Los QR firmados son JWT con expiración de 1 año. Si cambia el secreto (o si falta y se usa el fallback del código), **todos los tickets ya vendidos fallan en el escáner**. Copiar el valor exacto y verificar que no tenga espacios ni comillas extra.
2. **`TICKET_ACCESS_SECRET` hereda de `QR_SECRET`.** Los enlaces `?k=` de tickets y órdenes usan esa cadena. Si hoy no está definida, no crearla en la migración: cambiaría la firma de los enlaces ya enviados.
3. **`GOOGLE_SERVICE_ACCOUNT_JSON` se evalúa al importar.** `lib/google-sheets.ts` y `lib/sheets.ts` ejecutan `const auth = buildAuth()` a nivel de módulo. Un JSON ausente o mal formado no se captura en el `try/catch` del checkout: puede tumbar la ruta completa. Cargar la variable **antes** del primer deploy en la cuenta nueva.
4. **Propiedad del Google Sheet.** Si la cuenta personal se desactiva y el Sheet no se transfirió, el sistema pierde la fuente de sincronización. Transferir la propiedad en Drive y compartir con la nueva Service Account como Editor.
5. **Sesión de Baileys en MongoDB.** Si se crea un clúster nuevo sin restaurar `baileys_auth`, hay que volver a escanear el QR. Si el número de WhatsApp cambia, usar un `WHATSAPP_SESSION_ID` nuevo para no restaurar la sesión del número anterior.

### 🟠 Altos

6. **Cambio de proyecto Supabase y URLs de Storage.** La base guarda URLs absolutas generadas con `getPublicUrl()`. Si el proyecto cambia de `ref`, las imágenes/videos viejos apuntan a un host que ya no existe. Preferir **transferir** el proyecto a la organización corporativa; si se recrea, planificar la reescritura de URLs en la BD.
7. **`WHATSAPP_BOT_TOKEN` debe coincidir exactamente en Vercel y Render.** Un desajuste produce 401 y los WhatsApp no se envían (la venta y el correo siguen funcionando). Si en Render queda vacío, `/send-ticket` queda sin autenticación y cualquiera podría usarlo para enviar mensajes.
8. **`E2E_TEST=1` en producción es una bomba silenciosa.** Desactiva el envío de OTP/correos y la sincronización con Sheets. Verificar que no exista en las variables de Vercel.
9. **Crons sin programar.** No hay `vercel.json` en el repositorio, aunque varios endpoints dicen “ver vercel.json”. Los 6 crons (`expire-orders`, `retry-emails`, `retry-sheets`, `reminder-24h`, `weekly-report`, `abandoned-cart`) no se ejecutan solos. Al migrar, definir el scheduler (Vercel Cron o externo) y actualizar `CRON_SECRET`.
10. **Variables “sensitive” de Vercel no se pueden leer después.** Si se recrea el proyecto en vez de transferirlo, los valores marcados como sensibles no se pueden revelar en el dashboard. Exportarlos o rotarlos **antes** de perder acceso.
11. **`NEXT_PUBLIC_*` se inlinean en build.** Cambiar `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_APP_URL` o `NEXT_PUBLIC_WHATSAPP_EJECUTIVO` exige un **nuevo deploy**; guardar la variable no alcanza.
12. **Gmail corporativo puede bloquear App Passwords.** Si Workspace tiene la política deshabilitada, el SMTP actual deja de funcionar. Tener plan B: SMTP relay del dominio, OAuth2 o Resend.

### 🟡 Medios

13. **`CRON_SECRET` ausente en `expire-orders`.** La comparación es `authHeader !== "Bearer " + process.env.CRON_SECRET`; si la variable no existe, espera literalmente `Bearer undefined`. No es explotable a ciegas, pero es un fallo de diseño: definir siempre la variable.
14. **Rotar `NEXTAUTH_SECRET` cierra todas las sesiones.** No rompe datos, pero obliga a todos los usuarios a volver a entrar. Coordinar con el equipo.
15. **`render.yaml` y `.env.example` no coinciden en `WHATSAPP_SESSION_ID`.** `render.yaml` usa `principal`; `.env.example` sugiere `principal-v2`. Unificar antes de migrar para no restaurar una sesión vieja por error.
16. **Pooler de Supabase.** `DATABASE_URL` usa `pgbouncer=true`; `DIRECT_URL` no. Si se reconstruye la URL, mantener esa diferencia y URL-encodear caracteres especiales de la contraseña (`@`, `#`, `%`, etc.).
17. **UptimeRobot solo verifica que el proceso esté vivo.** `/health` responde 200 aunque WhatsApp esté desconectado (`"bot":"disconnected"`). Considerar un monitor de keyword `"bot":"connected"` o revisar el estado tras cada deploy.
18. **SerpAPI sin key inserta reseñas de ejemplo.** `syncGoogleReviewsFromApi` crea reseñas ficticias si falta `SERPAPI_KEY`. No es un fallo funcional, pero contamina el contenido público.
19. **Precedencia de `.env` y `.env.local`.** Next.js carga `.env.local` por encima de `.env`. Hay valores duplicados (por ejemplo, `RESEND_*` dos veces en `.env.local`) y `NEXTAUTH_URL`/`NEXT_PUBLIC_APP_URL` locales apuntan a `localhost`. No copiar el `.env.local` local a producción sin revisar.
20. **Dominio y DNS.** Al cambiar de cuenta, actualizar DNS, `NEXTAUTH_URL`, `NEXT_PUBLIC_APP_URL` y cualquier enlace absoluto enviado por correo/WhatsApp. Los enlaces ya enviados con el dominio viejo deben seguir funcionando o redirigir.

### ⚪ Bajos / higiene

21. **`.env.example` está incompleto.** Solo documenta WhatsApp y el bot (11 variables); no incluye `DATABASE_URL`, `DIRECT_URL`, `QR_SECRET`, `NEXTAUTH_SECRET`, Google, Gmail, Supabase ni SerpAPI. No usarlo como checklist de migración; usar este documento.
22. **Secretos no versionados (bien).** `.gitignore` excluye `.env*` y `.vercel`; solo se versiona `.env.example`. Mantener esa práctica. Si algún valor se compartió por chat/ticket, rotarlo.
23. **`VERCEL_OIDC_TOKEN` es efímero.** No copiarlo entre entornos; se regenera solo.
24. **Dependencias instaladas sin uso.** `resend`, `@upstash/redis`, `@auth/prisma-adapter` y `@react-email/components` no se importan. No requieren credenciales ni migración, pero conviene limpiarlas en un PR aparte.
25. **GitHub como origen del deploy.** Si se transfiere el repositorio a la organización corporativa, Vercel y Render pueden perder la integración. Reconectar ambos servicios después de la transferencia.

---

## 7. Runbook de migración sugerido

### Fase 0 — Preparación (sin tocar producción)

1. **Congelar ventas y despliegues** durante la ventana de migración.
2. **Backup completo:**
   - Supabase: `pg_dump` de la base y copia de los buckets de Storage.
   - MongoDB: `mongodump` de la base `ghl_ticketing`, especialmente `baileys_auth`.
   - Google Sheet: copia o exportación del spreadsheet.
3. **Exportar los valores actuales** de las variables de Vercel y Render a un gestor de secretos corporativo (no a un archivo plano en el repo).
4. **Identificar valores “sensitive”** que no se podrán leer después.
5. **Verificar propiedad de activos:** Google Sheet, proyecto Supabase, clúster Atlas, servicio Render, proyecto Vercel, repo GitHub, cuenta UptimeRobot y cuenta SerpAPI.

### Fase 1 — Crear/transferir recursos corporativos

1. **GitHub:** transferir el repositorio a la organización corporativa.
2. **Vercel:** transferir el proyecto (Settings → General → Transfer) o recrearlo en el equipo corporativo.
3. **Supabase:** transferir el proyecto a la organización corporativa (recomendado) o crear proyecto nuevo y restaurar el dump.
4. **MongoDB Atlas:** transferir el proyecto/clúster a la organización corporativa o crear clúster nuevo y restaurar `baileys_auth`.
5. **Google Cloud:** crear proyecto en la organización corporativa, habilitar Sheets API, crear Service Account y clave JSON.
6. **Google Sheets:** transferir la propiedad del spreadsheet a la cuenta corporativa y compartirlo con la nueva Service Account como Editor.
7. **Render:** recrear el Web Service desde `render.yaml` o invitar a la cuenta corporativa al equipo.
8. **Gmail:** crear/verificar el buzón corporativo y generar App Password (o configurar SMTP relay).
9. **SerpAPI y UptimeRobot:** crear cuentas/keys/monitores en la organización corporativa.

### Fase 2 — Cargar variables y desplegar

1. Cargar en Vercel todas las variables de la sección 2 (excepto las marcadas como “no migrar”).
2. Cargar en Render las variables del bot.
3. Verificar que `WHATSAPP_BOT_TOKEN` sea idéntico en Vercel y Render.
4. Verificar que `QR_SECRET` (y `TICKET_ACCESS_SECRET` si existe) coincidan **exactamente** con los valores anteriores.
5. Ejecutar `npx prisma migrate deploy` contra la nueva `DIRECT_URL` (solo si se creó proyecto nuevo).
6. Ejecutar `npm run build` y `npx tsc --noEmit` antes del deploy final.
7. Desplegar Vercel y Render.
8. Escanear el QR de WhatsApp desde los logs de Render si la sesión no se restauró.

### Fase 3 — Verificación funcional

1. Home pública y páginas de eventos cargan.
2. Login de admin, coordinador y scanner.
3. Checkout completo: orden creada, ticket generado, correo recibido, WhatsApp recibido.
4. Escaneo de un QR ya emitido antes de la migración (prueba de que `QR_SECRET` se copió bien).
5. Subida de imagen en admin (prueba de Storage).
6. Fila nueva en Google Sheets tras una venta y tras un escaneo.
7. `/health` del bot devuelve `"bot":"connected"`.
8. Ejecutar manualmente cada cron con `Authorization: Bearer <CRON_SECRET>`.
9. Formulario de contacto y OTP de registro.
10. Reseñas (`/api/reviews`) sin errores.

### Fase 4 — Corte y limpieza

1. Cambiar DNS al nuevo dominio/proyecto.
2. Actualizar `NEXTAUTH_URL`, `NEXT_PUBLIC_APP_URL` y redeploy.
3. Actualizar `WHATSAPP_BOT_URL` si cambió la URL de Render.
4. Actualizar el monitor de UptimeRobot.
5. Mantener los recursos personales **activos y de solo lectura** al menos 1–2 semanas como rollback.
6. Rotar secretos que hayan estado expuestos durante la migración.
7. Recién después, desactivar las cuentas personales.

---

## 8. Matriz de verificación post-migración

| Prueba | Resultado esperado | Variable/recurso que valida |
|---|---|---|
| Abrir home y un evento | Página carga sin 500 | `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` |
| Login admin | Sesión JWT válida | `NEXTAUTH_SECRET`, `NEXTAUTH_URL` |
| Escanear un QR emitido antes de migrar | Ticket válido | `QR_SECRET` |
| Abrir enlace `?k=` de un ticket viejo | Ticket visible | `QR_SECRET` / `TICKET_ACCESS_SECRET` |
| Checkout de prueba | Orden y ticket creados | `DATABASE_URL`, Prisma |
| Correo de confirmación | Llega en < 30 s | `GMAIL_USER`, `GMAIL_APP_PASSWORD` |
| WhatsApp de confirmación | Llega el enlace | `WHATSAPP_BOT_URL`, `WHATSAPP_BOT_TOKEN` |
| Fila en Google Sheets | Aparece la venta | `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_SHEET_ID` |
| Subir imagen en admin | URL pública de Supabase | `SUPABASE_SERVICE_ROLE_KEY` |
| `GET /health` del bot | `"bot":"connected"` | `MONGODB_URI`, sesión Baileys |
| Cron `expire-orders` manual | 200 y stock liberado | `CRON_SECRET` |
| `/api/admin/sync-sheets` con header | 200 o sesión SUPERADMIN | `INTERNAL_SECRET` |
| Reseñas en la home | Reseñas reales o fallback sin error | `SERPAPI_KEY` |
| Monitor UptimeRobot | Estado “Up” | URL de Render `/health` |

---

## 9. Evidencia revisada

- `.env`, `.env.local`, `.env.staging.local`, `.env.example`
- `render.yaml`, `whatsapp-bot/Dockerfile`, `whatsapp-bot/index.js`, `whatsapp-bot/README.md`
- `package.json`, `whatsapp-bot/package.json`
- `next.config.ts` (sin variables de entorno)
- `auth.ts`, `auth.config.ts`, `middleware.ts`
- `lib/`: `app-url.ts`, `access-tokens.ts`, `qr.ts`, `scan-core.ts`, `google-sheets.ts`, `sheets.ts`, `whatsapp.ts`, `venues.ts`, `prisma.ts`, `consumer-account.ts`, `profile-otp.ts`, `admin-otp.ts`, `utils.ts`, `confirm-order.ts`
- `app/api/`: checkout, cron (`expire-orders`, `retry-emails`, `retry-sheets`, `reminder-24h`, `weekly-report`, `abandoned-cart`), `admin/sync-sheets`, `admin/upload`, `admin/catalog`, `reviews`, `test-email`, `contacto`
- `app/actions/`: `email.ts`, `contact.ts`, `accounting.ts`, `admin.ts`, `cms.ts`
- `scripts/`: `test-e2e-flow.ts`, `upload-videos-to-supabase.ts`
- `docs/`: `admin-audit.md`
- `prisma/schema.prisma` y `prisma/migrations/` (18 migraciones)
- `.gitignore` y `.vercel/project.json`
- `git remote -v`

---

**Fin de la auditoría.** Cualquier cambio de código, rotación de secretos o actualización de `.env` debe hacerse en un PR separado y con la ventana de migración acordada.
