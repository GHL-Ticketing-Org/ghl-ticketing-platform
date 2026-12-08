# Reporte de Verificación Final — Clon GHL Ticketing

**Fecha:** 8 de diciembre de 2026
**Alcance:** verificación E2E del clon en la cuenta nueva (base de datos, Google Sheets, correo, WhatsApp, checkout y escáner).
**Ejecutado por:** QA Automation (OpenCode)
**Nivel de evidencia:** pruebas reales contra la base de datos del clon, envío real de correos, escritura real en Google Sheets y ejecución real del escáner desplegado.

---

## Veredicto rápido

| Área | Estado | Resumen |
|---|---|---|
| Base de datos / Supabase | ✅ | Conexión correcta y datos semilla completos en el proyecto nuevo. |
| Google Sheets (escritura) | ⚠️ | Funciona con la Service Account local; el clon desplegado devuelve **403 PERMISSION_DENIED** porque la hoja no está compartida con su Service Account. |
| Correos (Gmail) | ✅ | Envío real confirmado y recepción verificada por IMAP. |
| WhatsApp | ⚠️ | No probado: el bot en Render está **suspendido por el propietario** (HTTP 503). |
| Checkout | ✅ | Orden creada en Supabase, pago confirmado, correo enviado, QR generado y enlace válido. |
| Escáner QR | ✅ | QR generado en el checkout validado por el escáner real desplegado; duplicado rechazado. |

**Conclusión:** el núcleo de venta (checkout → pago → correo → QR → escaneo) funciona en el clon. Para darlo por cerrado faltan dos bloqueos de configuración: **compartir la hoja de cálculo con la Service Account del clon** y **reemplazar/reconfigurar el bot de WhatsApp en Render**. Además hay un desajuste de secretos entre el entorno local y el clon que debe alinearse.

---

## 1. Entornos identificados (importante)

Durante la verificación se confirmó que existen **dos despliegues activos y son distintos**:

| Dominio | Proyecto / cuenta | Base de datos | Estado |
|---|---|---|---|
| `https://ghl-ticketing-platform.vercel.app` | **Clon nuevo** (cuenta nueva) | `nmgogfvfkqgjtlavdwmb` (Supabase nueva) | ✅ Es el entorno correcto del clon. |
| `https://mi-tienda-premium.vercel.app` | Proyecto **original** (`mi-tienda-premium`, team `syzygy8`) | `lkiemhyatcamrrttiggg` (base original con historial) | ⚠️ Sigue activo con la base original. |
| Local (`.env.local`) | Desarrollo | `nmgogfvfkqgjtlavdwmb` (misma que el clon) | ⚠️ Misma base, pero con secretos distintos al clon. |

> ⚠️ El archivo local `.vercel/project.json` está vinculado al proyecto **original** (`mi-tienda-premium`). Cualquier `vercel --prod`, `vercel env` o `vercel logs` ejecutado desde este repositorio afecta al proyecto viejo, no al clon. Se recomienda re-vincular con `vercel link` al proyecto nuevo.

---

## 2. Checklist de la auditoría

### 2.1 Base de datos y Supabase — ✅

Conexión verificada contra el proyecto nuevo `nmgogfvfkqgjtlavdwmb`:

- 5 roles: `SUPERADMIN`, `COORDINATOR`, `SCANNER`, `WAITER`, `CONSUMER`.
- 4 usuarios de staff sembrados (`superadmin@ghl.com`, `coordinador@ghl.com`, `scanner@ghl.com`, `mozo@ghl.com`).
- 1 evento publicado: **Gala Andina 2026** (`gala-andina-2026`), prefijo `GALA`, aforo 250.
- 2 zonas: `General` (S/ 180) y `VIP` (S/ 350).
- 1 venue, 4 ítems de catálogo y 2 productos asociados al evento.
- Columna `prefix` presente (el bug de `/admin` por migración faltante **no se reproduce** en el clon).
- `/admin` autenticado responde 200; sin sesión redirige al login (307).
- `/api/ticket/...` sin token responde 401 (no filtra datos).
- `/api/test-email` sin secreto responde 404 (correcto).

⚠️ **Observación:** la base nueva **no tiene la tabla `_prisma_migrations`**. Fue creada con `prisma db push`, no con `prisma migrate deploy`. Si más adelante se ejecuta `prisma migrate deploy` sobre esta base, fallará con `P3005` (base no vacía) o no aplicará el historial. Antes de la primera migración futura hay que baselinar las migraciones.

### 2.2 Google Sheets — ⚠️ (local ✅ / clon ❌)

**Escritura real con la configuración local: ✅**

- Hoja: `GHL Informes - Ventas` (`1Xi6mVdrX0WdjzDrDPit-gg8emMyxwsqS4aZsWOqe99o`).
- Service Account local: `ghl-ticketing@project-f7007989-0e0f-4dfd-982.iam.gserviceaccount.com` (tiene permiso **Editor**).
- Se insertó una fila real de prueba en `AUDITORÍA`:
  - ID: `QA-CLON-1796764215807`
  - Acción: `QA_TEST_WRITE`
  - Fecha Lima: `08/12/2026 16:10:15`
  - Resultado: `OK`
- El checkout local sincronizó correctamente `ÓRDENES` y `TICKETS` (orden `ORD-GALA-2027-00001`).

**Escritura desde el clon desplegado: ❌ 403**

Al ejecutar la sincronización completa desde `ghl-ticketing-platform.vercel.app` con sesión `SUPERADMIN`, la API respondió:

```
Google Sheets rechazó el acceso (403 PERMISSION_DENIED).
Comparte el Sheet 1Xi6mVdrX0WdjzDrDPit-gg8emMyxwsqS4aZsWOqe99o con la
Service Account bot-sheets@project-3a6ba3c2-38f6-4203-bd2.iam.gserviceaccount.com
con permiso de Editor. Luego verifica que GOOGLE_SHEET_ID sea el ID correcto
y vuelve a sincronizar.
```

**Causa exacta:** el clon usa una Service Account distinta (`bot-sheets@project-3a6ba3c2-38f6-4203-bd2.iam.gserviceaccount.com`) y esa cuenta **no tiene acceso** a la hoja. La hoja solo está compartida con la Service Account del proyecto GCP anterior.

Consecuencia: las ventas y escaneos hechos en el clon **no se replican** en Sheets. El error se silencia en el checkout (se registra en logs del servidor, no rompe la venta).

**Dos formas de corregirlo (elegir una):**

1. **Compartir la hoja** con `bot-sheets@project-3a6ba3c2-38f6-4203-bd2.iam.gserviceaccount.com` como **Editor** (recomendado si esa es la cuenta GCP oficial del clon).
2. **Reemplazar** `GOOGLE_SERVICE_ACCOUNT_JSON` en Vercel del clon por el JSON de `ghl-ticketing@project-f7007989-0e0f-4dfd-982.iam.gserviceaccount.com`, que ya tiene Editor.

Después de corregir: redeploy (si se cambió el JSON) y ejecutar una sincronización completa.

⚠️ **Bug adicional detectado:** el botón **“Sincronizar Ahora”** del panel admin llama a `/api/cron/retry-sheets` sin `Authorization: Bearer <CRON_SECRET>`, por lo que siempre muestra **“Unauthorized”**. No es el error de Google; es un bug del botón.

⚠️ **Riesgo de mezcla de datos:** la hoja contiene filas históricas del proyecto original y está compartida con la Service Account antigua. Si el despliegue viejo (`mi-tienda-premium`) sigue escribiendo en la misma hoja, las ventas de ambos sistemas se mezclarán. La auditoría recomendaba una hoja nueva.

### 2.3 Correos (Gmail) — ✅

- Prueba con `sendSystemMail` al buzón configurado: **entregado**.
  - Asunto: `QA Clonación — prueba de correo 2026-12-08T21:10:30.973Z`
  - Recibido en INBOX el `2026-12-08 21:10:30 UTC` (verificado por IMAP).
- Correo transaccional del checkout del clon: **entregado**.
  - Asunto: `Tus entradas para Gala Andina 2026 — Pago Confirmado`
  - Recibido el `2026-12-08 21:21:48 UTC`.
  - Enlaces apuntan correctamente a `https://ghl-ticketing-platform.vercel.app`.
  - `EmailLog` quedó en estado `SENT` con `sentAt` registrado.
- Formulario de contacto del despliegue viejo: **entregado** (`[Web] Prueba QA produccion ...`, 21:18:06 UTC).
- No se detectaron errores SMTP (`535/534`) ni rebotes inmediatos.

### 2.4 WhatsApp — ⚠️

No fue posible probar el envío real porque el microservicio no está operativo:

```
GET https://ghl-whatsapp-bot.onrender.com/health
HTTP/1.1 503 Service Unavailable
x-render-routing: suspend-by-user

This service has been suspended by its owner.
```

- El servicio de Render está **suspendido por el propietario** (no es solo “frío” ni “sin desplegar”).
- `WHATSAPP_BOT_TOKEN` no está en los `.env` locales; no se pudo validar que coincida con Render.
- La confirmación de pago en el clon continuó sin WhatsApp y **el correo no se vio afectado** (comportamiento correcto: WhatsApp nunca bloquea la venta).
- En local, el flujo intentó `http://localhost:3001/send-ticket` (valor por defecto) y falló como se esperaba.

**Acción:** reactivar/recrear el Web Service en Render, cargar `WHATSAPP_BOT_TOKEN` (el mismo en Vercel y Render), apuntar `WHATSAPP_BOT_URL` a la URL real y verificar `/health` con `"bot":"connected"`.

### 2.5 Checkout — ✅

**Compra real en el clon desplegado:**

| Dato | Valor |
|---|---|
| Orden | `ORD-GALA-2027-00002` |
| Comprador | QA Clon Producción (`glt.soporteti+qa2@gmail.com`) |
| Ítem | 1× VIP — S/ 350.00 |
| Ticket | `GALA-2027-00003` |
| Estado final | `PAID` |
| Confirmación | Desde el panel admin del clon (`CONFIRMAR PAGO Y ENVIAR QRS`) |
| Correo | Enviado y recibido |
| QR | PNG generado (`/api/ticket/GALA-2027-00003/qr` → 200 `image/png`) |
| Enlace del ticket | 200 con token; 401 sin token |
| Sheets | ❌ no escribió (403 descrito arriba) |

**Compra real en local (misma base del clon):**

| Dato | Valor |
|---|---|
| Orden | `ORD-GALA-2027-00001` |
| Comprador | QA Verificación Clon (`glt.soporteti+qa@gmail.com`) |
| Ítem | 2× General — S/ 360.00 |
| Tickets | `GALA-2027-00001`, `GALA-2027-00002` |
| Estado final | `PAID` |
| Correo | Enviado y recibido |
| Sheets | ✅ filas en `ÓRDENES` y `TICKETS` |

El checkout como invitado funciona (no crea cuenta) y el código correlativo se genera con el año del evento (`GALA-2027-...`).

⚠️ Los pedidos de prueba quedaron en la base del clon. Antes de abrir ventas reales conviene anularlos desde el panel (`ANULAR ORDEN Y REEMBOLSAR`) para liberar aforo y dejar el entorno limpio.

### 2.6 Escáner QR — ✅

Validación ejecutada contra el **escáner real desplegado** en el clon (`processScan` con sesión de `scanner@ghl.com`), usando el QR generado por el checkout:

| Prueba | Resultado |
|---|---|
| QR generado por el clon, fuera de ventana horaria | Rechazado: `Aún no es hora de ingreso.` (la firma fue aceptada) |
| QR generado por el clon, ventana abierta | ✅ `VALID` — ticket marcado `USED` el `08/12/2026 16:24:45` |
| Segundo escaneo del mismo QR | ❌ `USED` — `Ticket ya fue escaneado el 08/12/2026 16:24` |
| QR alterado / basura (prueba local) | ❌ `INVALID` / `QR Falso o Inválido` |

El evento `Gala Andina 2026` tiene ventana de escaneo **19–20 de junio de 2027**. Para la prueba positiva se abrió temporalmente la ventana y **se restauró a su valor original** al terminar. No quedó ningún cambio permanente en el evento.

⚠️ **Importante — `QR_SECRET` distinto entre entornos:** el QR emitido por el clon **no valida** con el `QR_SECRET` del `.env.local` (y viceversa). Se comprobó decodificando ambos payloads: mismo formato, firma distinta. Esto significa:

- El clon es internamente consistente (emite y escanea con su propio secreto) y por eso la prueba positiva funcionó.
- Pero **el entorno local no puede escanear tickets del clon**, y los enlaces `?k=` generados en local no abren tickets en el clon (401).
- Si se migraran tickets históricos, no validarían en el clon. Hoy la base del clon no tiene tickets históricos, así que no rompe ventas nuevas.

**Acción:** decidir un único `QR_SECRET` y `TICKET_ACCESS_SECRET` para todos los entornos (Vercel del clon, `.env.local`, scripts y cualquier servicio de escaneo) y documentarlo. Si se copia el valor histórico, se conserva compatibilidad; si se deja el nuevo, hay que asumir que solo el clon lo valida.

---

## 3. Variables y configuración a corregir

### 3.1 Bloqueantes (P0)

| Variable / recurso | Entorno | Problema | Acción |
|---|---|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Vercel del clon | La SA `bot-sheets@project-3a6ba3c2-38f6-4203-bd2.iam.gserviceaccount.com` no tiene acceso a la hoja → **403** | Compartir la hoja como Editor con esa SA **o** usar el JSON de la SA que ya tiene acceso. Luego full sync. |
| `WHATSAPP_BOT_URL` + `WHATSAPP_BOT_TOKEN` | Vercel del clon + Render | El bot `ghl-whatsapp-bot.onrender.com` está **suspendido** (503) y el token no está documentado en local | Reactivar el servicio, generar/cargar el token en ambos lados y verificar `/health`. |

### 3.2 Consistencia entre entornos (P1)

| Variable | Entorno | Problema | Acción |
|---|---|---|---|
| `QR_SECRET` | `.env.local` vs Vercel del clon | Valores distintos: los QR y enlaces no cruzan entre entornos | Unificar en todos los entornos (ver 2.6). |
| `TICKET_ACCESS_SECRET` | `.env.local` vs Vercel del clon | Valores distintos: los enlaces `?k=` no cruzan | Unificar o eliminar en ambos si se usa el fallback. |
| `SUPABASE_SERVICE_ROLE_KEY` | `.env.local` | Inválida para `nmgogfvfkqgjtlavdwmb` → `401 Invalid API key` | Copiar la **secret key** desde Supabase → Settings → API Keys del proyecto nuevo. Sin esto, las subidas de imágenes/videos fallan en local. |
| `DATABASE_URL`, `DIRECT_URL`, `NEXT_PUBLIC_SUPABASE_URL` | Vercel del proyecto **viejo** (`mi-tienda-premium`) | Siguen apuntando a la base original `lkiemhyatcamrrttiggg` | Si ese proyecto ya no debe vender, pausarlo. Si sigue activo, es un sistema paralelo escribiendo en la misma hoja. |
| `NEXT_PUBLIC_APP_URL`, `NEXTAUTH_URL` | Vercel del proyecto viejo | Apuntan a `mi-tienda-premium.vercel.app` (la documentación indica `ghl-ticketing-platform.vercel.app`) | Corregir o retirar el proyecto viejo. |

### 3.3 Recomendadas / pendientes de verificar (P2)

| Variable | Dónde | Estado | Acción |
|---|---|---|---|
| `E2E_TEST` | Vercel del clon | Debe estar **ausente** | Confirmar que no exista: con `1` se silencian correos y Sheets. |
| `CONTACT_EMAIL` | Vercel del clon | No verificada | Si falta, el formulario cae en `GMAIL_USER`. Definir el buzón corporativo. |
| `ACCOUNTING_EMAIL` | Vercel del clon | No verificada | Hoy el voucher va a un correo hardcodeado; definir el buzón contable. |
| `WHATSAPP_ENABLED` | Vercel del clon | No verificada | Debe ser `true` cuando el bot esté operativo. |
| `WHATSAPP_BOT_TIMEOUT_MS` | Vercel del clon | No verificada | `60000` recomendado por el arranque en frío de Render. |
| `CRON_SECRET` / `INTERNAL_SECRET` | Vercel del clon | No verificados | Confirmar que protegen `/api/cron/*` y `/api/admin/sync-sheets`. |

> No fue posible leer las variables del proyecto nuevo desde la CLI porque el repositorio está vinculado al proyecto viejo y la cuenta nueva no está autorizada en esta sesión. Las conclusiones sobre el clon se obtuvieron por comportamiento real (llamadas a la API desplegada y errores devueltos), no por inspección directa del panel.

---

## 4. Hallazgos adicionales

1. **Contraseñas del seed activas en producción.** El login `superadmin@ghl.com` con la contraseña por defecto del seed funciona en el clon (y también en el despliegue viejo). Cambiar todas las contraseñas de staff antes de publicar.
2. **Título/fecha inconsistentes en el evento semilla.** “Gala Andina 2026” tiene `startsAt = 19/06/2027`; por eso los tickets salen `GALA-2027-...`. Confirmar si el año correcto es 2026 o 2027 y corregir título o fecha.
3. **Base sin historial de migraciones.** Ver 2.1. Baselinar `_prisma_migrations` antes de la próxima migración.
4. **Botón “Sincronizar Ahora” roto.** Llama al cron sin `Authorization` y siempre devuelve “Unauthorized”.
5. **Dos sistemas activos.** El despliegue viejo sigue en línea con la base original y datos reales (63 órdenes pagadas, 244 tickets). Definir fecha de apagado para evitar ventas duplicadas o mezcla de datos.
6. **`.vercel/project.json` apunta al proyecto viejo.** Re-vincular al proyecto del clon para evitar despliegues accidentales sobre el original.

---

## 5. Evidencia y artefactos de prueba

- Fila de prueba en Sheets: `AUDITORÍA` → `QA-CLON-1796764215807` (`08/12/2026 16:10:15`, resultado `OK`). Se puede eliminar manualmente.
- Órdenes de prueba en la base del clon: `ORD-GALA-2027-00001` (local, 2× General) y `ORD-GALA-2027-00002` (clon, 1× VIP). Anular antes de producción.
- Tickets: `GALA-2027-00001`, `GALA-2027-00002` (local) y `GALA-2027-00003` (clon, escaneado/`USED`).
- Correos de prueba recibidos en el buzón configurado: prueba de sistema (21:10:30 UTC), ticket del clon (21:21:48 UTC) y formulario de contacto (21:18:06 UTC).
- Ventana de escaneo del evento: abierta temporalmente y **restaurada** a `2027-06-19 23:00 UTC` – `2027-06-20 06:00 UTC`.
- Los scripts temporales `_qa-*` fueron eliminados y el árbol de trabajo quedó limpio.

---

## 6. Próximos pasos sugeridos

1. **Compartir la hoja** con `bot-sheets@project-3a6ba3c2-38f6-4203-bd2.iam.gserviceaccount.com` (Editor) **o** cambiar el JSON de la SA en Vercel. Ejecutar el full sync y confirmar filas en `ÓRDENES`, `TICKETS` y `ESCANEOS`.
2. **Reactivar el bot de WhatsApp** en Render, cargar `WHATSAPP_BOT_TOKEN` en Vercel y Render, y validar `/health`.
3. **Unificar `QR_SECRET` y `TICKET_ACCESS_SECRET`** entre el clon y `.env.local`.
4. **Corregir la `SUPABASE_SERVICE_ROLE_KEY`** del `.env.local` con la secret key del proyecto `nmgogfvfkqgjtlavdwmb`.
5. **Re-vincular el repositorio** al proyecto Vercel del clon (`vercel link`) y pausar el proyecto viejo.
6. **Cambiar las contraseñas del seed** y anular las órdenes de prueba.
7. Repetir esta checklist después de los cambios (Sheets y WhatsApp).

---

*Reporte generado como parte de la verificación E2E del clon. No contiene contraseñas, claves privadas ni tokens.*
