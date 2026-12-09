# REPORTE TÉCNICO — GHL TICKETING PLATFORM
# Datos verificados en el entorno local contra la base Supabase configurada en .env
# Fecha: 2026-12-08

> IMPORTANTE: todas las consultas fueron de solo lectura (SELECT). No se ejecutó
> ninguna migración, escritura ni cambio de configuración.

## 1. VERSIONES

```
node        : v24.20.0
npm         : 11.19.0
prisma CLI  : 5.22.0
@prisma/client : 5.22.0
Prisma Studio  : 0.503.0
OS          : win32 x64
Query Engine: libquery-engine 605197351a3c8bdd595af2d2a9bc3025bca48ea2
Preview Features: driverAdapters
```

Dependencias clave instaladas (package-lock.json):

```
next            16.4.6
next-auth       5.0.0-beta.32   (@auth/core 0.41.3)
prisma          5.22.0
@prisma/client  5.22.0
bcryptjs        3.0.3
@supabase/supabase-js 2.118.0
react / react-dom     19.3.1
typescript      5.9.3
tailwindcss     4.3.3
jose            6.2.14
qrcode          1.5.4
jspdf           4.2.1
googleapis      189.0.0
```

## 2. CONEXIÓN

```
DATABASE_URL : aws-2-us-east-1.pooler.supabase.com:6543  (transaction pooler, ?pgbouncer=true)
DIRECT_URL   : db.nmgogfvfkqgjtlavdwmb.supabase.co:5432  (directa, migraciones/seed)
Base de datos: postgres
Usuario      : postgres
Proyecto     : nmgogfvfkqgjtlavdwmb
```

## 3. RESULTADOS DE CONSULTAS

### SELECT version()

```
PostgreSQL 17.12 on aarch64-unknown-linux-gnu, compiled by gcc (GCC) 15.2.0, 64-bit
```

### SELECT extname, extversion FROM pg_extension ORDER BY extname

```
extname             | extversion
--------------------+-----------
pg_stat_statements  | 1.11
pgcrypto            | 1.3
plpgsql             | 1.0
supabase_vault      | 0.3.2
uuid-ossp           | 1.1
```

### SELECT schemaname, tablename, rowsecurity FROM pg_tables WHERE schemaname='public'

29 tablas, TODAS con rowsecurity = false:

```
AdminUser            false
ItemCatering         false
Pago                 false
Propuesta            false
PropuestaItem        false
Salon                false
Voucher              false
applied_codes        false
audit_logs           false
auth_tokens          false
catalog_items        false
delivery_logs        false
email_logs           false
event_capacity_logs  false
event_inventory      false
event_products       false
event_zones          false
events               false
google_reviews       false
inventory_logs       false
order_items          false
orders               false
roles                false
scan_logs            false
sheet_sync_queue     false
site_content         false
tickets              false
users                false
venues               false
```

Consulta adicional: SELECT * FROM pg_policies WHERE schemaname IN ('public','storage')
=> 0 filas. No existe ninguna política RLS definida.

Esquemas existentes:

```
auth, extensions, graphql, graphql_public, public, realtime, storage, vault
```

### SELECT id, name, public, file_size_limit, allowed_mime_types FROM storage.buckets

```
id               | name             | public | file_size_limit | allowed_mime_types
-----------------+------------------+--------+-----------------+-------------------
eventos-images   | eventos-images   | true   | NULL            | NULL
venues           | venues           | true   | NULL            | NULL
galeria-feed     | galeria-feed     | true   | NULL            | NULL
eventos-videos   | eventos-videos   | true   | NULL            | NULL
```

Notas:
- 4 buckets (la documentación antigua menciona 3; `eventos-videos` ya existe).
- Sin límite de tamaño ni MIME a nivel de bucket: los límites se aplican en el código
  (5 MB y JPEG/PNG/WebP en /api/admin/upload).
- RLS sí está activo en las tablas internas de `storage` (objects, buckets, etc.),
  pero no hay políticas: el acceso se hace con `service_role`, que las omite.
- Buckets públicos => las URLs son públicas, no firmadas.

## 4. MIGRACIONES

- Existe `prisma/migrations` con 18 migraciones (desde `20261028153821_init_ticketing`
  hasta `20261204150000_event_code_toggles`) y `migration_lock.toml`.
- Existe seed: `prisma/seed.ts`, registrado en package.json:
  `"prisma": { "seed": "tsx prisma/seed.ts" }`.
- Scripts:
  - `db:push`   => `prisma db push`
  - `db:migrate`=> `prisma migrate deploy`
  - No hay script para `prisma migrate dev`.
- HALLAZGO CRÍTICO: la tabla `_prisma_migrations` NO EXISTE en la base
  (`to_regclass('public._prisma_migrations')` = NULL). `prisma migrate status`
  informa "18 migrations found / Following migrations have not yet been applied".
  Es decir: el esquema se creó con `prisma db push` y las migraciones nunca se
  aplicaron. El esquema sí está sincronizado (29 modelos en schema.prisma = 29 tablas).
  Antes de empezar a usar `migrate deploy` hay que hacer baseline
  (`prisma migrate resolve --applied <migración>` para cada una) o las migraciones
  intentarán crear tablas existentes y fallarán.
- Vercel NO ejecuta migraciones automáticamente:
  - No existe `vercel.json`.
  - No existe `.github/workflows`.
  - `build` = `next build`; `postinstall` = `prisma generate` (solo genera el cliente).
  - Por tanto las migraciones son manuales (`npm run db:migrate` o `db:push`).

## 5. NEXTAUTH

- Versión: next-auth 5.0.0-beta.32 (Auth.js v5), @auth/core 0.41.3.
- Estrategia de sesión: JWT (`session: { strategy: "jwt" }` en auth.config.ts).
- Duración: no se define `maxAge`; se usa el valor por defecto de Auth.js:
  30 días (2.592.000 s), renovable por actividad.
- Token: JWE cifrado, alg `dir`, enc `A256CBC-HS512` (Auth.js por defecto).
- Provider: solo Credentials (email + contraseña). No se usa PrismaAdapter
  (la dependencia @auth/prisma-adapter está instalada pero no se importa).
- Hash: bcryptjs 3.0.3 con coste 10 (`bcrypt.hash(password, 10)`).
- Extras: contraseña temporal (tempPassword, caduca en 5 min, un solo uso);
  cookies con prefijo __Secure-/__Host- en producción; middleware con getToken
  y limpieza de cookies corruptas.

## 6. WHATSAPP

- El bot (whatsapp-bot/, Node + Baileys, desplegado en Render) SÍ recibe mensajes
  (`socket.ev.on("messages.upsert")`).
- Responde automáticamente con un mensaje de bienvenida si
  `WHATSAPP_AUTO_REPLY` no es "false" (por defecto true), una vez por contacto
  dentro de un cooldown. Ignora grupos, estados y mensajes propios.
- NO llama de vuelta a Next.js: es un receptor/emisor independiente. La sesión de
  WhatsApp se guarda en MongoDB Atlas, no en PostgreSQL.
- Next.js -> bot: `POST /send-ticket` con header `x-bot-token`
  (`WHATSAPP_BOT_TOKEN`). También expone `GET /health`.
- El envío desde Next.js es best-effort: si el bot falla, la venta y el correo
  continúan.

## 7. STORAGE (SUBIDAS, URLS, PDF/QR)

- Subidas desde el SERVIDOR, no desde el navegador: el navegador envía multipart a
  route handlers/server actions de Next.js, que usan `@supabase/supabase-js` con
  `SUPABASE_SERVICE_ROLE_KEY` y suben a Supabase Storage.
  Rutas: `app/api/admin/upload/route.ts` (buckets eventos-images, galeria-feed),
  `app/api/admin/catalog/route.ts`, `app/actions/admin.ts`,
  `lib/venues.ts` (bucket venues), `scripts/upload-videos-to-supabase.ts`.
- URLs públicas vía `getPublicUrl()`; no se usan URLs firmadas.
- Límites en código: 5 MB; JPEG, PNG, WebP (en upload de eventos/catálogo).
- PDFs de tickets: se generan al vuelo en `app/api/ticket/[code]/pdf/route.ts`
  con jsPDF. No se almacenan.
- QR: se generan al vuelo (`lib/qr.ts` con qrcode -> dataURL; `lib/qr-image.ts`
  con qr-code-styling -> buffer). No se guardan como archivo.
  (Existe `qrImageUrl` solo en el modelo legado Voucher, no en tickets.)

## 8. SUPABASE

- Project ref: `nmgogfvfkqgjtlavdwmb`.
- Región: us-east-1 (N. Virginia), confirmado por el host del pooler
  `aws-2-us-east-1.pooler.supabase.com`.
- Nombre "ghl-ticketing-db": NO verificable desde el repositorio ni desde SQL.
  No aparece ese nombre en la configuración ni en la documentación del proyecto.
- El esquema NO es solo public: auth, storage, realtime, vault, extensions,
  graphql y graphql_public también existen (los crea Supabase).
- 29 tablas de aplicación en public, 29 modelos en Prisma, sin drift aparente.
