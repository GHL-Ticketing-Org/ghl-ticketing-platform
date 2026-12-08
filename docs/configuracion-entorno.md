# Configuración de entorno y migración de servicios

Documento operativo para el despliegue en la cuenta corporativa.
La fuente de verdad de los nombres y la validación es `lib/env.ts`.

## 1. Verificación rápida

```bash
npm run config:check              # estricto (como producción)
npm run config:check -- --development
npm run config:check -- --json    # para CI
```

- Carga `.env.local` y luego `.env` (prioridad a `.env.local`).
- Nunca imprime valores secretos: solo presencia, formato y datos derivados
  (host de la base, project ref de Supabase, correo de la Service Account).
- Sale con código 1 si falta una variable obligatoria o tiene formato inválido.
- Al arrancar el servidor, `instrumentation.ts` ejecuta la misma validación y
  deja el reporte completo en los logs de Vercel.
- En producción también existe `GET /api/test-email?config=1` (protegido con
  `Authorization: Bearer <CRON_SECRET|INTERNAL_SECRET>`) para ver el reporte
  sin acceso a la CLI.

## 2. Variables estándar

| Grupo | Variables |
| --- | --- |
| Base de datos | `DATABASE_URL`, `DIRECT_URL` |
| Autenticación | `AUTH_SECRET` (o `NEXTAUTH_SECRET`), `NEXTAUTH_URL`, `NEXT_PUBLIC_APP_URL`, `QR_SECRET`, `TICKET_ACCESS_SECRET` (opcional) |
| Google Sheets | `GOOGLE_SHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON` |
| Correo | `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `CONTACT_EMAIL` (opcional), `ACCOUNTING_EMAIL` (opcional) |
| Supabase Storage | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` |
| Crons / seguridad | `CRON_SECRET`, `INTERNAL_SECRET` |
| WhatsApp | `NEXT_PUBLIC_WHATSAPP_EJECUTIVO`, `WHATSAPP_BOT_URL`, `WHATSAPP_BOT_TOKEN`, `WHATSAPP_ENABLED`, `WHATSAPP_BOT_TIMEOUT_MS` |
| Opcionales | `SERPAPI_KEY` |

Variables que el código ya **no** lee (pueden eliminarse): `RESEND_*`,
`SMTP_*`, `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`DATABASE_URL_STAGING`, `DIRECT_URL_STAGING`, `SHOPIFY_*`.

> `NEXT_PUBLIC_*` se inlinea en build: cambiarlas exige un **nuevo deploy**.

## 3. Migrar a la nueva base Supabase

Cuando el proyecto nuevo esté activo:

1. Copiar de Supabase → Project Settings → Database:
   - **Transaction pooler** (puerto `6543`, `?pgbouncer=true`) → `DATABASE_URL`.
   - **Session/Direct** (puerto `5432`) → `DIRECT_URL`.
   - URL-encodear la contraseña si contiene `@`, `#` o `%`.
2. Copiar de Project Settings → API:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`.
   - `service_role` → `SUPABASE_SERVICE_ROLE_KEY`.
3. Actualizar `.env.local` (nunca commitear) y las Environment Variables de
   Vercel (Production, Preview y Development).
4. Verificar la conexión:

   ```bash
   npx prisma validate
   npx prisma db push          # crea el esquema en la base nueva
   npx prisma migrate status   # confirma el estado de migraciones
   ```

5. Si más adelante se usará `prisma migrate deploy`, marcar la historia como
   aplicada la primera vez:

   ```bash
   npx prisma migrate resolve --applied <nombre_de_la_migracion>
   ```

6. Verificar el proyecto correcto con `npm run config:check`: debe mostrar el
   `project ref` nuevo en la línea de `DATABASE_URL`.

> `prisma db push` no borra datos existentes sin `--accept-data-loss`. En una
> base nueva no hace falta ese flag.

## 4. Google Sheets: Service Account

1. La clave se descarga en Google Cloud → IAM → Service Accounts → Keys → JSON.
2. Pegar el JSON completo en `GOOGLE_SERVICE_ACCOUNT_JSON`.
3. **Compartir el Sheet con el `client_email` de la Service Account** con
   permiso de **Editor**. Si no se comparte, la API devuelve 403 y la app
   muestra:

   > Google Sheets rechazó el acceso (403 PERMISSION_DENIED). Comparte el Sheet
   > `<ID>` con la Service Account `<email>` con permiso de Editor.

4. `GOOGLE_SHEET_ID` es el valor entre `/d/` y `/edit` en la URL del Sheet.
5. Comprobar sin escribir datos: `npm run config:check` muestra el correo de la
   Service Account y el ID detectado.

## 5. Checklist de despliegue

- [ ] `npm run config:check` sin errores.
- [ ] `npx tsc --noEmit` sin errores.
- [ ] `npm run build` correcto.
- [ ] `DATABASE_URL` / `DIRECT_URL` apuntan al proyecto nuevo (revisar ref).
- [ ] `NEXT_PUBLIC_SUPABASE_URL` es del proyecto nuevo y se redeployó.
- [ ] El Sheet está compartido con la Service Account.
- [ ] `GET /api/test-email?config=1` responde 200 en producción.
