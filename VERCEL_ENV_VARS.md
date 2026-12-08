# Variables de entorno para Vercel — GHL Ticketing Platform

**Proyecto Supabase:** `nmgogfvfkqgjtlavdwmb`
**Dominio de producción:** `https://ghl-ticketing-platform.vercel.app`
**Última actualización:** 2026-12-08

> 🔐 **Este documento no contiene secretos a propósito.** GitHub Push Protection
> bloquea el push de commits que incluyan claves de Supabase / Google. Los
> **valores exactos listos para copiar** están en `VERCEL_ENV_VARS.local.md`
> (archivo local, excluido por `.gitignore`). Para regenerarlo: usa los valores
> de `.env.local`.

## Cómo cargarlas en Vercel

1. Vercel → **Project → Settings → Environment Variables**.
2. Crea cada variable en **Production** (y en **Preview** si quieres que los
   previews funcionen).
3. Las variables `NEXT_PUBLIC_*` se incrustan en el build: **después de
   cambiarlas hay que hacer Redeploy**.
4. Para migraciones/seed desde tu máquina usa `DIRECT_URL`; el runtime usa
   `DATABASE_URL` (pooler).

## Resumen

| Variable | Obligatoria en producción | Grupo |
| --- | --- | --- |
| `DATABASE_URL` | Sí | Base de datos |
| `DIRECT_URL` | Sí (migraciones/seed) | Base de datos |
| `AUTH_SECRET` | Sí | Autenticación |
| `NEXTAUTH_URL` | Sí | Autenticación |
| `NEXT_PUBLIC_APP_URL` | Sí | Autenticación |
| `QR_SECRET` | Sí | Autenticación |
| `GOOGLE_SHEET_ID` | Sí | Google Sheets |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Sí | Google Sheets |
| `GMAIL_USER` | Sí | Correo |
| `GMAIL_APP_PASSWORD` | Sí | Correo |
| `NEXT_PUBLIC_SUPABASE_URL` | Sí | Supabase Storage |
| `SUPABASE_SERVICE_ROLE_KEY` | Sí | Supabase Storage |
| `CRON_SECRET` | Sí | Seguridad / Crons |
| `INTERNAL_SECRET` | Sí | Seguridad / Crons |
| `NEXT_PUBLIC_WHATSAPP_EJECUTIVO` | Recomendada | WhatsApp |
| `WHATSAPP_BOT_URL` | Recomendada | WhatsApp |
| `WHATSAPP_BOT_TOKEN` | Recomendada | WhatsApp |
| `WHATSAPP_ENABLED` | Opcional | WhatsApp |
| `WHATSAPP_BOT_TIMEOUT_MS` | Opcional | WhatsApp |
| `SERPAPI_KEY` | Opcional | Integraciones |
| `CONTACT_EMAIL` | Opcional | Correo |
| `ACCOUNTING_EMAIL` | Opcional | Correo |
| `TICKET_ACCESS_SECRET` | Opcional | Autenticación |
| `E2E_TEST` | **NO definir** | Entorno |

---

## Base de datos (Supabase Postgres)

```
Key: DATABASE_URL
Value: postgresql://postgres.nmgogfvfkqgjtlavdwmb:<PASSWORD>@aws-2-us-east-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connect_timeout=30
```

```
Key: DIRECT_URL
Value: postgresql://postgres:<PASSWORD>@db.nmgogfvfkqgjtlavdwmb.supabase.co:5432/postgres
```

> `DATABASE_URL` es el Transaction pooler (puerto 6543) que usa Prisma en
> runtime. `DIRECT_URL` (puerto 5432) se usa para `prisma migrate deploy`,
> `prisma db push` y el seed.
>
> ⚠️ La contraseña va **sin el prefijo del proyecto** en `DIRECT_URL`
> (usuario `postgres`, no `postgres.nmgogfvfkqgjtlavdwmb`). El valor completo
> está en `VERCEL_ENV_VARS.local.md`.

## Autenticación (NextAuth / Auth.js v5)

```
Key: AUTH_SECRET
Value: <ver VERCEL_ENV_VARS.local.md — 48 caracteres>
```

```
Key: NEXTAUTH_URL
Value: https://ghl-ticketing-platform.vercel.app
```

```
Key: NEXT_PUBLIC_APP_URL
Value: https://ghl-ticketing-platform.vercel.app
```

```
Key: QR_SECRET
Value: <ver VERCEL_ENV_VARS.local.md — no cambiar: invalida los QR emitidos>
```

> ⚠️ **No cambies `QR_SECRET`**: invalida todos los QR ya emitidos.
> `NEXTAUTH_SECRET` es un alias legado de `AUTH_SECRET`; usa solo uno.

## Supabase Storage

```
Key: NEXT_PUBLIC_SUPABASE_URL
Value: https://nmgogfvfkqgjtlavdwmb.supabase.co
```

```
Key: SUPABASE_SERVICE_ROLE_KEY
Value: <REEMPLAZAR: secret key del proyecto nmogfvfkqgjtlavdwmb>
```

> 🚨 **ACCIÓN REQUERIDA:** la key que estaba en los `.env`
> (`sb_secret_...`) **no pertenece a este proyecto**. Al probarla contra
> `https://nmgogfvfkqgjtlavdwmb.supabase.co`, Supabase responde: *"Invalid API
> key ... This API key might also be owned by another Supabase project."*
> Cópiala de Supabase → Project Settings → API Keys → **secret key** y pégala en
> Vercel y en `.env.local`. Sin ella, las subidas de imágenes/videos fallan con
> 401/403.
>
> `NEXT_PUBLIC_SUPABASE_URL` **debe ser la URL de Supabase**, no la de Vercel:
> es la que construye las URLs de las imágenes/videos de los buckets.
>
> Además, el proyecto nuevo debe tener los buckets `eventos-images`, `venues` y
> `galeria-feed` creados (Supabase → Storage). La base de datos está sembrada,
> pero **Storage no se migra con el schema**.

## Google Sheets (Data Warehouse)

```
Key: GOOGLE_SHEET_ID
Value: 1Xi6mVdrX0WdjzDrDPit-gg8emMyxwsqS4aZsWOqe99o
```

```
Key: GOOGLE_SERVICE_ACCOUNT_JSON
Value: <contenido completo de .env.local, comprimido en UNA sola línea>
```

> Pega el JSON **completo en una sola línea** en Vercel (el valor de
> `GOOGLE_SERVICE_ACCOUNT_JSON` que está en `.env.local`). Recuerda compartir el
> Sheet con `ghl-ticketing@project-f7007989-0e0f-4dfd-982.iam.gserviceaccount.com`
> como Editor.

## Correo (Gmail SMTP)

```
Key: GMAIL_USER
Value: glt.soporteti@gmail.com
```

```
Key: GMAIL_APP_PASSWORD
Value: <ver VERCEL_ENV_VARS.local.md — 16 caracteres>
```

> Es una **contraseña de aplicación** de 16 caracteres, no la contraseña normal
> de la cuenta. Verificada contra Gmail (SMTP login OK).

## Seguridad / Crons

```
Key: CRON_SECRET
Value: <ver VERCEL_ENV_VARS.local.md>
```

```
Key: INTERNAL_SECRET
Value: <ver VERCEL_ENV_VARS.local.md>
```

> `CRON_SECRET` protege `/api/cron/*` (Vercel Cron envía
> `Authorization: Bearer <CRON_SECRET>`). `INTERNAL_SECRET` protege las llamadas
> internas de sincronización con Sheets. Deben ser distintos.

## WhatsApp

```
Key: NEXT_PUBLIC_WHATSAPP_EJECUTIVO
Value: 51962835818
```

```
Key: WHATSAPP_BOT_URL
Value: https://ghl-whatsapp-bot.onrender.com
```

```
Key: WHATSAPP_BOT_TOKEN
Value: <pendiente: token compartido con el microservicio en Render>
```

```
Key: WHATSAPP_ENABLED
Value: true
```

```
Key: WHATSAPP_BOT_TIMEOUT_MS
Value: 60000
```

> ⚠️ `NEXT_PUBLIC_WHATSAPP_EJECUTIVO` es un **número de teléfono**, no una URL.
> `WHATSAPP_BOT_URL` debe apuntar al microservicio Baileys accesible desde Vercel
> (el valor por defecto del código es `http://localhost:3001`, inútil en
> producción). Completa `WHATSAPP_BOT_TOKEN` con el mismo valor configurado en
> Render; no se encontró en los `.env` locales.

## Integraciones opcionales

```
Key: SERPAPI_KEY
Value: <ver VERCEL_ENV_VARS.local.md>
```

```
Key: CONTACT_EMAIL
Value: <opcional: si falta se usa GMAIL_USER>
```

```
Key: ACCOUNTING_EMAIL
Value: <opcional: buzón que recibe vouchers de pago>
```

```
Key: TICKET_ACCESS_SECRET
Value: <opcional: si falta se usa QR_SECRET>
```

## Variables que NO debes configurar en producción

| Variable | Motivo |
| --- | --- |
| `E2E_TEST` | Con `"1"` desactiva correos y sincronización con Sheets en silencio. |
| `NEXTAUTH_SECRET` | Alias legado; usa `AUTH_SECRET`. |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | El código ya no usa Resend (SMTP Gmail). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Obsoletas (se usa `GMAIL_*`). |
| `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Obsoletas. |
| `DATABASE_URL_STAGING`, `DIRECT_URL_STAGING` | Solo referencia local de staging. |
| `VERCEL_OIDC_TOKEN` | Lo inyecta Vercel automáticamente; no se configura a mano. |

---

## Post-deploy: verificación

```bash
# 1. Validar variables con los mismos valores (localmente).
npm run config:check

# 2. Migraciones/seed (idempotente).
npx prisma db seed

# 3. Comprobar que la app responde.
curl -I https://ghl-ticketing-platform.vercel.app
```

## Datos sembrados en la base nueva

- Evento **Gala Andina 2026** (`gala-andina-2026`, prefijo `GALA`, `PUBLISHED`,
  19 jun 2027), zonas VIP (S/ 350) y General (S/ 180).
- Usuario **superadmin@ghl.com** con rol `SUPERADMIN` (contraseña del seed:
  `SuperAdmin2026!` — cámbiala tras el primer login).
