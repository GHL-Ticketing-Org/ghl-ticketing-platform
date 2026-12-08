# AUDITORÍA DE CLONACIÓN — Proyecto nuevo desde cero

**Proyecto origen:** `mi-tienda-premium` / GHL Ticketing  
**Fecha:** 8 de diciembre de 2026  
**Enfoque:** clonación completa en cuentas nuevas. El proyecto original queda intacto como respaldo.  
**Alcance:** auditoría de solo lectura. No se modificó código, `.env` ni configuración.

> **Diferencia clave con una migración:** aquí no se transfieren proyectos ni se reutilizan credenciales. Se crea todo desde cero y se decide, variable por variable, qué se **copia exacto** para conservar datos históricos y qué se **genera nuevo** para que el clon sea independiente.
>
> **Documento base:** `AUDITORIA_MIGRACION.md` (enfoque de migración). Este documento lo reemplaza para la clonación.

---

## 0. Resumen ejecutivo

- **Copiar exacto (obligatorio):** `QR_SECRET`, `TICKET_ACCESS_SECRET` (si existe), `MONGODB_DB`, `MONGODB_AUTH_COLLECTION`, `WHATSAPP_SESSION_ID` (si se importa la sesión), `WHATSAPP_BOT_HOST`, `WHATSAPP_DEFAULT_COUNTRY_CODE`, `WHATSAPP_AUTO_REPLY`, `WHATSAPP_TYPING_DELAY_MS`, `WHATSAPP_WELCOME_COOLDOWN_MS`, `WHATSAPP_ENABLED`, `WHATSAPP_BOT_TIMEOUT_MS`.
- **Generar nuevo:** `NEXTAUTH_SECRET`, `AUTH_SECRET` (o dejarlo vacío), `WHATSAPP_BOT_TOKEN`, `INTERNAL_SECRET`, `GMAIL_APP_PASSWORD`, `SERPAPI_KEY`.
- **Crear recurso nuevo y actualizar valores:** Supabase (base + Storage), MongoDB Atlas, Google Service Account, Google Sheet, correo corporativo, proyecto Vercel, servicio Render, monitor UptimeRobot.
- **Riesgo #1:** cambiar `QR_SECRET` invalida todos los QR y enlaces `?k=` de los tickets que se clonen. Los clientes que ya compraron no podrán entrar.
- **Riesgo #2:** apuntar `DATABASE_URL` o `NEXT_PUBLIC_SUPABASE_URL` al proyecto viejo. El clon escribiría en la base o en el Storage del original.
- **Riesgo #3:** importar `baileys_auth` con un `WHATSAPP_SESSION_ID` distinto. El bot no encontrará la sesión y pedirá QR igual.
- **Riesgo #4:** usar la misma hoja de Google Sheets con los dos proyectos activos. Ambos escribirían en las mismas pestañas y mezclarían ventas.
- **Riesgo #5:** correr `prisma db seed` sobre un clon con datos. Duplica catálogo/venues y crea usuarios con contraseñas conocidas.

### Matriz rápida de decisión

| Activo | Modo | Motivo |
|---|---|---|
| `QR_SECRET` | **Copiar exacto** | Conserva la validez de los QR y enlaces ya emitidos. |
| `TICKET_ACCESS_SECRET` | **Copiar exacto** si existe | Conserva los enlaces `?k=` enviados por correo/WhatsApp. |
| `NEXTAUTH_SECRET` | **Generar nuevo** | El clon no debe aceptar sesiones del proyecto original. |
| Base de datos Supabase | **Nuevo proyecto + restaurar dump** | Aislamiento total de datos y credenciales. |
| Storage Supabase | **Nuevo proyecto + copiar objetos** | Evita que el clon lea/escriba archivos del original. |
| Google Service Account | **Nueva** | Credenciales independientes de la empresa nueva. |
| Google Sheet | **Nueva hoja** (recomendado) | Evita colisiones de escritura entre ambos proyectos. |
| MongoDB Atlas | **Nuevo clúster + restaurar `baileys_auth`** | Sesión de WhatsApp independiente. |
| Gmail | **Buzón corporativo + nueva App Password** | Independencia y buena entregabilidad. |
| `WHATSAPP_BOT_TOKEN` | **Generar nuevo** | Secreto compartido solo entre Vercel y Render del clon. |
| `SERPAPI_KEY` | **Nueva key** | Consumo y facturación independientes. |

---

## 1. Inventario de variables: copiar vs generar

**Leyenda de modos:**

- **Copiar exacto:** mismo valor que producción. Necesario para que datos históricos sigan funcionando.
- **Generar nuevo:** valor aleatorio nuevo. No se copia el del proyecto original.
- **Recrear recurso:** el valor nace del recurso nuevo (Supabase, Atlas, GCP, etc.).
- **No copiar:** variable sin uso actual o que no debe existir en el clon.
- **Automática:** la inyecta la plataforma; no se configura a mano.

### 1.1 Vercel / aplicación

| Variable | Modo | Valor en el nuevo entorno | Qué pasa si se copia/genera mal |
|---|---|---|---|
| `NEXTAUTH_SECRET` | **Generar nuevo** | `openssl rand -base64 32` | Copiar el viejo permite que tokens del proyecto original sean válidos en el clon. Generar uno nuevo obliga a iniciar sesión de nuevo, que es lo esperado. |
| `AUTH_SECRET` | **Generar nuevo o dejar vacío** | Vacío; el código usa `NEXTAUTH_SECRET` | Si se copia el viejo, se hereda el mismo problema. Si se define distinto, invalida sesiones. |
| `NEXTAUTH_URL` | **Nuevo dominio** | `https://<dominio-del-clon>` | Si queda el dominio viejo, los redirects y callbacks de NextAuth apuntan al proyecto original. |
| `NEXT_PUBLIC_APP_URL` | **Nuevo dominio** | `https://<dominio-del-clon>` | Los correos, WhatsApp y tickets generarían enlaces al proyecto original o a `localhost`. Es build-time: exige redeploy. |
| `QR_SECRET` | **Copiar exacto** | Valor actual de producción | Si cambia, todos los QR y enlaces `?k=` de tickets clonados dejan de validar. Si falta, se usa una clave fallback pública. |
| `TICKET_ACCESS_SECRET` | **Copiar exacto si existe** | Valor actual, o dejar vacío | Si existe y se cambia, los enlaces `?k=` ya enviados dejan de funcionar. Si no existe, no crearlo. |
| `NEXT_PUBLIC_WHATSAPP_EJECUTIVO` | **Copiar o nuevo** | Número de WhatsApp de la empresa nueva | Si se copia el número viejo, los botones y el checkout contactan a la empresa anterior. |
| `WHATSAPP_BOT_URL` | **Recrear recurso** | `https://<nuevo-servicio>.onrender.com` | Si queda la URL vieja, el clon envía WhatsApp usando el bot del proyecto original. |
| `WHATSAPP_BOT_TOKEN` | **Generar nuevo** | `openssl rand -hex 32`; el mismo en Vercel y Render | Si no coincide entre ambos, el bot responde 401. Si en Render queda vacío, `/send-ticket` queda sin autenticación. |
| `WHATSAPP_ENABLED` | **Copiar exacto** | `true` | `false` desactiva todos los envíos de WhatsApp. |
| `WHATSAPP_BOT_TIMEOUT_MS` | **Copiar exacto** | `60000` (o el valor actual) | Un valor muy bajo hace fallar el envío durante el arranque en frío de Render Free. |
| `INTERNAL_SECRET` | **Generar nuevo** | `openssl rand -hex 32` | Es el secreto del header `x-internal-secret` de `/api/admin/sync-sheets`. Si se copia, el clon comparte credencial con el original. |
| `E2E_TEST` | **No definir** | Ausente | Con `1` se omiten correos y actualizaciones de Sheets en silencio. |
| `VERCEL`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL` | **Automática** | Las inyecta Vercel | No configurar a mano. Se regeneran en el proyecto nuevo. |
| `VERCEL_OIDC_TOKEN` | **No copiar** | Ausente | Token efímero de desarrollo; no se usa en producción. |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | **No copiar** | Ausentes | El paquete `resend` no se importa en el código actual. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | **No copiar** | Ausentes | El código usa `service: "gmail"` y `GMAIL_*`, no estas variables. |
| `SUPABASE_URL` | **No copiar** | Ausente | No referenciada; el código usa `NEXT_PUBLIC_SUPABASE_URL`. |
| `DATABASE_URL_STAGING`, `DIRECT_URL_STAGING` | **No copiar** | Ausentes | No referenciadas por la app ni por los scripts revisados. |
| `SHOPIFY_STORE_DOMAIN`, `SHOPIFY_STOREFRONT_ACCESS_TOKEN` | **No copiar** | Ausentes | Solo aparecen en una función de validación que no se llama. Es código heredado. |

### 1.2 Supabase (base de datos y Storage)

| Variable / recurso | Modo | Valor en el nuevo entorno | Qué pasa si se copia/genera mal |
|---|---|---|---|
| `DATABASE_URL` | **Recrear recurso** | Connection pooling → Transaction del proyecto nuevo (con `?pgbouncer=true`) | Si se copia la vieja, el clon escribe en la base del proyecto original. |
| `DIRECT_URL` | **Recrear recurso** | Connection string directa/session del proyecto nuevo | Si se copia la vieja, `prisma migrate` y `prisma db seed` apuntan al proyecto original. |
| `NEXT_PUBLIC_SUPABASE_URL` | **Recrear recurso** | `https://<nuevo-ref>.supabase.co` | Si se copia la vieja, las subidas y las URLs públicas siguen apuntando al Storage original. |
| `SUPABASE_SERVICE_ROLE_KEY` | **Recrear recurso** | `service_role` del proyecto nuevo | Si se copia la vieja, el clon puede leer/escribir/borrar archivos del original. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | **Recrear recurso** | `anon` del proyecto nuevo | Hoy no se usa en código; se deja lista por si se agrega lectura pública. |
| Buckets de Storage | **Recrear** | `eventos-images`, `galeria-feed`, `venues`, `eventos-videos` | Si faltan o cambian de nombre, las subidas del admin fallan y las imágenes dan 404. |
| Contraseña de la base | **Nueva** | Generada al crear el proyecto | Si se reutiliza la del original, se comparte una credencial crítica. |
| Datos históricos | **Copiar si es clon completo** | `pg_dump` → `pg_restore` | Si no se copian, el clon arranca vacío. Si se copian sin reescribir URLs, las imágenes apuntan al Supabase viejo. |
| URLs de Storage en la base | **Reescribir** | Reemplazar `https://<ref-viejo>.supabase.co` por `https://<ref-nuevo>.supabase.co` | Si no se reescriben, los registros clonados muestran imágenes rotas. |

### 1.3 Google Cloud / Google Sheets

| Variable / recurso | Modo | Valor en el nuevo entorno | Qué pasa si se copia/genera mal |
|---|---|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | **Nueva Service Account** | JSON de la SA creada en el proyecto GCP nuevo | Copiar el JSON viejo vincula el clon al proyecto GCP original; si se desactiva, el clon pierde Sheets. |
| `GOOGLE_SHEET_ID` | **Nueva hoja (recomendado)** | ID de la hoja nueva, o la misma si el original queda inactivo | Si ambos proyectos escriben la misma hoja, se mezclan ventas y escaneos. |
| Compartir la hoja | **Manual** | Compartir con el `client_email` de la SA nueva como **Editor** | Sin permiso, la API devuelve 403 y no se escribe ninguna fila. |
| Google Sheets API | **Manual** | Habilitada en el proyecto GCP nuevo | Sin API habilitada, la SA no puede autenticar. |
| Pestañas de la hoja | **Automático** | `DASHBOARD`, `EVENTOS`, `ÓRDENES`, `TICKETS`, `CONSUMOS`, `AUDITORÍA`, `USUARIOS`, `AMPLIACIONES DE AFORO`, `ESCANEOS`, `RESERVAS` | La app las crea con `ensureSheetTabs`; si la hoja no está compartida, falla antes de crearlas. |

### 1.4 Gmail / Nodemailer

| Variable | Modo | Valor en el nuevo entorno | Qué pasa si se copia/genera mal |
|---|---|---|---|
| `GMAIL_USER` | **Nuevo (recomendado)** | Buzón corporativo de la empresa nueva | Si se copia el viejo, el clon envía correos desde la cuenta original y mezcla la reputación de envío. |
| `GMAIL_APP_PASSWORD` | **Generar nueva** | App Password del buzón corporativo (requiere 2FA) | Copiar la vieja comparte la credencial; si se revoca en el original, el clon deja de enviar. |
| `CONTACT_EMAIL` | **Nuevo** | Buzón corporativo de contacto | Si falta, el formulario cae en `GMAIL_USER`. Si se copia el viejo, los mensajes llegan a la empresa anterior. |

### 1.5 Render / bot de WhatsApp

| Variable | Modo | Valor en el nuevo entorno | Qué pasa si se copia/genera mal |
|---|---|---|---|
| `MONGODB_URI` | **Recrear recurso** | URI del clúster Atlas nuevo | Si se copia la vieja, el clon guarda la sesión de Baileys en el MongoDB del original. |
| `MONGODB_DB` | **Copiar exacto** | `ghl_ticketing` (o el nombre acordado) | Si cambia, el bot busca la sesión en otra base y pide QR. |
| `MONGODB_AUTH_COLLECTION` | **Copiar exacto** | `baileys_auth` | Si cambia, no encuentra las credenciales importadas. |
| `WHATSAPP_SESSION_ID` | **Copiar exacto si se importa la sesión** | El valor real que usa hoy el bot (verificar en Render, no solo en `render.yaml`) | Si se cambia, los documentos `sessionId:creds` no coinciden y hay que escanear QR. |
| `WHATSAPP_BOT_TOKEN` | **Generar nuevo** | Mismo valor que en Vercel | Si no coincide, 401. Si queda vacío en Render, el endpoint queda abierto. |
| `WHATSAPP_BOT_HOST` | **Copiar exacto** | `0.0.0.0` | Si queda `127.0.0.1`, Render no alcanza el servicio y el health check falla. |
| `WHATSAPP_DEFAULT_COUNTRY_CODE` | **Copiar exacto** | `51` (o el país de la empresa nueva) | Los números locales se envían a otro país o se rechazan. |
| `WHATSAPP_AUTO_REPLY` | **Copiar exacto** | `true` | `false` desactiva la bienvenida y aumenta el riesgo de bloqueo por spam. |
| `WHATSAPP_TYPING_DELAY_MS` | **Copiar exacto** | `3000` | Un valor muy bajo aumenta el riesgo de bloqueo. |
| `WHATSAPP_WELCOME_MESSAGE` | **Copiar si se personalizó** | Texto actual o texto de la empresa nueva | Si falta, se usa el texto por defecto. |
| `WHATSAPP_WELCOME_COOLDOWN_MS` | **Copiar exacto** | `3600000` | Un valor muy bajo puede enviar bienvenidas repetidas. |
| `WHATSAPP_LOG_LEVEL` | **Copiar exacto** | `silent`; usar `info` durante la verificación | `silent` oculta logs de diagnóstico. |
| `PORT` | **Automática** | Render lo inyecta | No configurar. |
| `WHATSAPP_BOT_PORT` | **No copiar** | Ausente en Render | Solo sirve para local/VPS; en Render manda `PORT`. |

### 1.6 MongoDB Atlas

| Variable / recurso | Modo | Valor en el nuevo entorno | Qué pasa si se copia/genera mal |
|---|---|---|---|
| `MONGODB_URI` | **Recrear recurso** | Cadena `mongodb+srv://` del clúster nuevo | Si se copia la vieja, el clon comparte la sesión de WhatsApp con el original. |
| `MONGODB_DB` | **Copiar exacto** | `ghl_ticketing` | Si cambia, la sesión importada no se encuentra. |
| `MONGODB_AUTH_COLLECTION` | **Copiar exacto** | `baileys_auth` | Si cambia, la sesión importada no se encuentra. |
| Usuario y contraseña de Atlas | **Nuevos** | Usuario dedicado al bot, permisos solo sobre su base | Reutilizar el usuario del original comparte una credencial crítica. |
| Acceso de red | **Nuevo** | Permitir la salida de Render (`0.0.0.0/0` si el plan no ofrece IP fija) | Sin regla de red, el bot no conecta. |
| Documentos de `baileys_auth` | **Copiar** | `mongodump` / `mongorestore` | Sin ellos, hay que escanear el QR de WhatsApp otra vez. |

### 1.7 SerpAPI

| Variable | Modo | Valor en el nuevo entorno | Qué pasa si se copia/genera mal |
|---|---|---|---|
| `SERPAPI_KEY` | **Nueva key** | Key de la cuenta corporativa nueva | Copiar la vieja comparte cuota y facturación. Si falta, el panel inserta reseñas de ejemplo. |
| Google Place ID | **Cambio de código si cambia el negocio** | Hoy está hardcodeado en `app/api/reviews/route.ts` y `app/actions/cms.ts` | Si el clon es para otro negocio, seguirá mostrando reseñas del hotel original. |

### 1.8 UptimeRobot

| Recurso | Modo | Valor en el nuevo entorno | Qué pasa si falta |
|---|---|---|---|
| Monitor HTTP | **Nuevo** | `https://<nuevo-servicio>.onrender.com/health`, intervalo 5 min | Render Free se duerme a los 15 minutos sin tráfico; el primer WhatsApp tarda 30–60 s o falla por timeout. |
| Contacto de alerta | **Nuevo** | Correo corporativo del equipo | Las caídas no se notifican a nadie. |

### 1.9 Variables fuera de este inventario

Las credenciales de automatizaciones externas se configuran en el servicio que las ejecute y no forman parte de esta clonación. No se copian ni se documentan aquí.

---

## 2. Archivos de configuración que dependen de la URL o del entorno

### 2.1 Archivos que se actualizan solo con variables de entorno (sin tocar código)

| Archivo | Dependencia | Qué hacer en el clon |
|---|---|---|
| `.env` / `.env.local` (local) | Todas las variables | Reemplazar por un `.env.local` nuevo. **No copiar** el archivo del original. |
| Vercel → Environment Variables | `NEXT_PUBLIC_APP_URL`, `NEXTAUTH_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `WHATSAPP_BOT_URL`, etc. | Cargar los valores nuevos antes del primer build. |
| `lib/app-url.ts` | `NEXT_PUBLIC_APP_URL`, `NEXTAUTH_URL`, `VERCEL_PROJECT_PRODUCTION_URL`, `VERCEL_URL` | No requiere cambios de código. Es el resolvedor central de URLs para correos, WhatsApp y tickets. |
| `lib/utils.ts` | `VERCEL_PROJECT_PRODUCTION_URL` | No requiere cambios. En Vercel se resuelve solo; si se autoaloja, definir la variable. |
| `next.config.ts` | `images.remotePatterns` con `**.supabase.co` | El comodín sirve para cualquier proyecto Supabase. Solo actualizar si el nuevo Storage usa un dominio personalizado. |
| `app/HomeClient.tsx` | `NEXT_PUBLIC_SUPABASE_URL` para los videos de `eventos-videos` | No requiere cambios. Al cambiar la variable y redeployar, los videos apuntan al proyecto nuevo. |
| `render.yaml` | Nombre del servicio, región, `rootDir`, health check | No contiene la URL de la app. Si el servicio nuevo se llama distinto, la URL cambia: actualizar `WHATSAPP_BOT_URL` en Vercel. |
| `.vercel/project.json` | `projectId` y `orgId` | Es local y está ignorado por Git. Ejecutar `vercel link` en el proyecto nuevo. |
| `whatsapp-bot/README.md` | URL de ejemplo del bot | Es documentación, no runtime. Actualizarla en un PR aparte si se quiere evitar confusión. |

### 2.2 Archivos con URLs o marcas hardcodeadas (requieren cambio de código si se rebrandea)

| Archivo | Qué contiene | Impacto en el clon | Acción |
|---|---|---|---|
| `app/layout.tsx` | `title: "GHL Lago Titicaca..."`, descripción y `themeColor`; **no define `metadataBase`** | El título y las imágenes Open Graph pueden quedar con la marca original. Sin `metadataBase`, Next usa la URL de despliegue para resolver rutas relativas. | Cambiar marca y agregar `metadataBase` en un PR aparte. |
| `app/eventos/[slug]/page.tsx` | `title: "... — GHL Lago Titicaca"` y `openGraph.images` relativo | Las previsualizaciones en redes pueden apuntar a la marca/URL original. | Cambiar título y usar URLs absolutas con el dominio nuevo. |
| `app/actions/contact.ts` | Texto del correo con `ghllagotiticaca.com` y fallback `glt.soporteti@gmail.com` | El formulario de contacto sigue diciendo que viene del dominio original. | Actualizar marca y usar `CONTACT_EMAIL` corporativo. |
| `app/contacto/page.tsx` | `reservas@ghllagotiticaca.com`, `eventos@ghllagotiticaca.com` | Los enlaces de contacto apuntan a buzones del proyecto original. | Cambiar a los buzones corporativos nuevos. |
| `app/legal/[slug]/page.tsx` | `privacidad@ghltiticaca.com`, `reclamaciones@ghltiticaca.com` | Los textos legales derivan reclamos a la empresa anterior. | Cambiar a los buzones corporativos nuevos. |
| `app/actions/accounting.ts` | `ACCOUNTING_EMAIL = "ghlpuno.ti@gmail.com"` | Los vouchers de contabilidad se envían siempre a ese buzón. | Mover a variable de entorno en un PR aparte o asegurar que el buzón sea de la empresa nueva. |
| `app/api/reviews/route.ts` y `app/actions/cms.ts` | Google Place ID `ChIJryx-QGtpXZER1zcM8A4mH0g` | Las reseñas seguirán siendo del negocio original. | Cambiar el Place ID si el clon es para otro negocio. |
| `app/api/test-email/route.ts` | `targetEmail = "adonnyua@gmail.com"` | Endpoint de diagnóstico que envía a un buzón fijo. | Eliminarlo en producción o cambiarlo en un PR aparte. |
| `prisma/seed.ts` | Usuarios `superadmin@ghl.com`, `coordinador@ghl.com`, etc. con contraseñas conocidas; venue/catálogo de ejemplo | Si se ejecuta sobre un clon con datos, duplica catálogo/venues y crea credenciales conocidas. | No ejecutarlo en un clon completo. Si se ejecuta en una base vacía, cambiar las contraseñas de inmediato. |
| `app/HomeClient.tsx` | Enlaces a TikTok, Instagram, Facebook y videos de Pexels/Unsplash | El clon mostrará las redes y contenido del negocio original. | Cambiar en un PR aparte si se rebrandea. |
| `public/` | No hay `sitemap.ts`, `robots.ts` ni `manifest` con dominio | No hay URLs de proyecto que actualizar ahí. | Si se necesita SEO, crear `app/sitemap.ts` y `app/robots.ts` en un PR aparte. |

### 2.3 Conclusión sobre URLs

- **No existe `app/sitemap.ts` ni `app/robots.ts`.** No hay archivos de ese tipo que actualizar.
- **`next.config.ts` no usa la URL del proyecto.** Solo lista hosts permitidos para imágenes; `**.supabase.co` ya cubre el proyecto nuevo.
- **La URL se centraliza en `lib/app-url.ts`.** Con `NEXT_PUBLIC_APP_URL` y `NEXTAUTH_URL` correctos, los correos, WhatsApp, tickets y enlaces de orden apuntan al dominio nuevo.
- **El dominio del bot es independiente.** Se controla con `WHATSAPP_BOT_URL` en Vercel; no hay que tocar código.
- **Las URLs absolutas de Storage ya guardadas en la base no se actualizan solas.** Requieren reescritura de datos (ver sección 3.1).

---

## 3. Dependencias críticas: configuración manual en el nuevo entorno

### 3.1 Supabase Storage: ¿mismo Supabase o uno nuevo?

**Recomendación: crear un proyecto Supabase nuevo y migrar los objetos.** Es la única opción que cumple “entorno totalmente nuevo” y evita que el clon lea, escriba o borre archivos del original.

| Criterio | Mismo Supabase (compartido) | Supabase nuevo (recomendado) |
|---|---|---|
| Aislamiento de credenciales | Nulo: se comparte `service_role` | Total: cada entorno tiene sus claves |
| Riesgo de borrado accidental | Alto: un `remove` del clon afecta al original | Bajo: recursos separados |
| URLs de imágenes | No hay que reescribir nada | Hay que reescribir URLs en la base |
| Costo | Un solo proyecto | Dos proyectos |
| Esfuerzo de migración | Cero | Copiar buckets + reescribir URLs |
| Recomendación | Solo si el original queda permanentemente apagado y se acepta el riesgo | **Sí, para un clon de producción independiente** |

**Si se comparte solo el Storage (base nueva + Storage viejo):** técnicamente funciona, pero no se recomienda. La `service_role` sigue siendo compartida, las cuotas son compartidas y cualquier borrado afecta a ambos. Si se hace, usar prefijos de carpeta distintos y prohibir borrados desde el clon.

**Pasos para migrar Storage:**

1. Crear el proyecto Supabase nuevo y anotar `Project URL`, `anon key`, `service_role key` y la contraseña de la base.
2. Crear los cuatro buckets con los mismos nombres: `eventos-images`, `galeria-feed`, `venues`, `eventos-videos`.
3. Marcarlos como públicos si el código usa `getPublicUrl()` (es el caso actual).
4. Copiar los objetos. Opciones:
   - Dashboard de Supabase: descargar/subir carpeta por carpeta (volúmenes pequeños).
   - `rclone` con el endpoint S3-compatible de Supabase (`https://<ref>.supabase.co/storage/v1/s3`).
   - Script puntual con la `service_role` de cada proyecto (fuera del repositorio).
5. Restaurar la base y ejecutar `npx prisma migrate deploy`.
6. Reescribir las URLs en la base (ver abajo).
7. Verificar que una imagen vieja y una subida nueva carguen con el host nuevo.

**Campos de la base que pueden contener URLs de Supabase:**

| Modelo / tabla | Campo |
|---|---|
| `Event` | `coverImage`, `posterImage`, `bannerImage`, `seatingMapImage`, `menuPdfUrl`, `artistImage`, `galleryImages[]` |
| `Venue` | `referenceImages[]` |
| `CatalogItem` | `imageUrl` |
| `Salon` (legado) | `imagenPrincipal`, `galeria[]` |
| `ItemCatering` (legado) | `imagenUrl` |
| `SiteContent` | `content` (JSON, incluye `home_feed` con `items[].url`) |
| `GoogleReview` | `photo` (solo si la URL es de Supabase; las de Google no cambian) |

**Reescritura:** reemplazar el prefijo `https://<ref-viejo>.supabase.co/storage/v1/object/public/` por `https://<ref-nuevo>.supabase.co/storage/v1/object/public/` en esos campos. Hacerlo en una transacción y verificar con una consulta de conteo antes y después. No usar `sed` sobre el dump si se puede hacer en SQL después del restore.

**Decisión sobre datos:**

- **Clon completo (recomendado si el original es respaldo):** `pg_dump` + `pg_restore`, luego reescritura de URLs.
- **Clon vacío (empresa nueva sin historial):** solo `prisma migrate deploy`; no restaurar datos; no ejecutar `prisma db seed` sin cambiar las contraseñas.

### 3.2 Google Sheets: nueva Service Account y hoja

**Recomendación: nueva hoja + nueva Service Account.** El código escribe en pestañas fijas; si ambos proyectos comparten la misma hoja y están activos, las ventas y escaneos se mezclan.

**Pasos:**

1. Crear un proyecto de Google Cloud en la organización corporativa nueva.
2. Habilitar **Google Sheets API**.
3. Crear una **Service Account** y descargar su clave JSON.
4. Crear una hoja de cálculo nueva (o copiar la plantilla sin datos históricos).
5. Compartir la hoja con el `client_email` de la SA como **Editor**.
6. Guardar el ID de la hoja en `GOOGLE_SHEET_ID` y el JSON en `GOOGLE_SERVICE_ACCOUNT_JSON`.
7. Pegar el JSON en una sola línea en Vercel; conservar los `\n` de `private_key`.
8. Ejecutar una actualización de prueba. La app crea las pestañas automáticamente: `DASHBOARD`, `EVENTOS`, `ÓRDENES`, `TICKETS`, `CONSUMOS`, `AUDITORÍA`, `USUARIOS`, `AMPLIACIONES DE AFORO`, `ESCANEOS`, `RESERVAS`.

**Si se decide compartir la misma hoja:** solo es aceptable si el proyecto original queda **apagado** y no volverá a escribir. Aun así, la SA nueva debe tener acceso y el `GOOGLE_SHEET_ID` se copia exacto. Si ambos entornos pueden estar activos, crear hoja nueva.

**Errores típicos:** JSON mal escapado, `private_key` con saltos de línea reales en lugar de `\n`, hoja no compartida con la SA, API no habilitada, o `GOOGLE_SHEET_ID` copiado de la URL equivocada (el ID es la parte entre `/d/` y `/edit`).

### 3.3 MongoDB: exportar e importar `baileys_auth`

**Recomendación: nuevo proyecto/clúster Atlas y restaurar solo la colección de sesión.** No compartir el clúster con el original.

**Pasos:**

1. Crear el proyecto y clúster en Atlas.
2. Crear un usuario de base de datos dedicado, con permisos solo sobre la base del bot.
3. Configurar acceso de red. Render Free no ofrece IP fija: permitir `0.0.0.0/0` o usar un VPS con IP fija. Usar una contraseña larga y única.
4. Exportar la colección desde el clúster viejo:

```bash
mongodump \
  --uri="mongodb+srv://<usuario>:<password>@<cluster-viejo>/ghl_ticketing" \
  --db=ghl_ticketing \
  --collection=baileys_auth \
  --out=./mongo-dump
```

5. Importar en el clúster nuevo:

```bash
mongorestore \
  --uri="mongodb+srv://<usuario>:<password>@<cluster-nuevo>/ghl_ticketing" \
  --db=ghl_ticketing \
  --collection=baileys_auth \
  ./mongo-dump
```

6. Configurar en Render `MONGODB_URI`, `MONGODB_DB=ghl_ticketing`, `MONGODB_AUTH_COLLECTION=baileys_auth`.
7. **Copiar exacto `WHATSAPP_SESSION_ID`.** Los documentos se guardan con `_id = "<sessionId>:<key>"`. Si el ID cambia, el bot no encuentra `creds` y pide QR aunque la colección esté restaurada. Ojo: `render.yaml` declara `principal` y `.env.example` sugiere `principal-v2`; usar el valor real que muestra el dashboard de Render, no el del archivo.
8. **Detener el bot del proyecto original antes de arrancar el nuevo** si ambos usan el mismo número de WhatsApp. WhatsApp permite una sola sesión activa por dispositivo vinculado; si los dos corren, uno de los dos se desconecta.
9. Arrancar el bot nuevo y revisar `/health`: debe devolver `"bot":"connected"`.

**Si no se importa la sesión:** usar un `WHATSAPP_SESSION_ID` nuevo y escanear el QR desde los logs de Render. Es la ruta más simple si no hay acceso al clúster viejo o si se cambia de número.

### 3.4 Gmail: nueva contraseña de aplicación

**Recomendación: buzón corporativo nuevo + App Password nueva.**

**Pasos:**

1. Crear o verificar el buzón corporativo (Google Workspace o Gmail).
2. Activar verificación en dos pasos (2FA). Sin 2FA no hay App Passwords.
3. Generar una App Password específica para el clon (nombre: “GHL Ticketing Clone”).
4. Configurar `GMAIL_USER` y `GMAIL_APP_PASSWORD` en Vercel.
5. Configurar `CONTACT_EMAIL` con el buzón de contacto corporativo.
6. Probar un correo real (checkout de prueba o formulario de contacto). No usar el endpoint de diagnóstico en producción.
7. Si el buzón es de un dominio corporativo, configurar SPF, DKIM y DMARC en Google Workspace para evitar que los correos caigan en spam.
8. Si Workspace bloquea las App Passwords, opciones:
   - SMTP relay del dominio (requiere cambios de configuración en el código).
   - OAuth2 (requiere cambios de código).
   - Resend (el paquete está instalado, pero hoy no se importa; requiere cambios de código y verificar el dominio).

**Límites:** Gmail gratuito permite aproximadamente 500 destinatarios/día; Google Workspace, unos 2.000. Revisar el volumen de ventas, OTP y recordatorios antes de la clonación.

### 3.5 Render / bot de WhatsApp

**Pasos:**

1. Crear un Web Service nuevo en la cuenta corporativa.
2. Conectar el repositorio nuevo de GitHub.
3. Configurar Docker, `rootDir: whatsapp-bot`, Dockerfile `./Dockerfile`, health check `/health`.
4. Cargar las variables de la sección 1.5.
5. Verificar que `WHATSAPP_BOT_TOKEN` sea idéntico al de Vercel.
6. Anotar la URL pública (`https://<servicio>.onrender.com`) y cargarla en `WHATSAPP_BOT_URL` en Vercel. El subdominio de Render es global: si el servicio original sigue activo con el mismo nombre, el nuevo puede recibir un sufijo distinto. Usar la URL real que muestre Render.
7. Crear el monitor de UptimeRobot apuntando a `/health` cada 5 minutos.
8. Arrancar y revisar logs: si no se importó la sesión, escanear el QR; si se importó, debe conectar sin QR.

### 3.6 Vercel / dominio

**Pasos:**

1. Crear el proyecto nuevo en Vercel y conectarlo al repositorio nuevo.
2. Cargar todas las variables de la sección 1 antes del primer build.
3. Definir el dominio nuevo (o usar el subdominio `*.vercel.app`). Si el nombre del proyecto choca con el original, Vercel puede asignar otro subdominio; usar la URL real.
4. Configurar DNS si es dominio propio.
5. Verificar que `NEXT_PUBLIC_APP_URL` y `NEXTAUTH_URL` usen exactamente el dominio final, con `https://` y sin barra final.
6. Redeployar después de cambiar cualquier `NEXT_PUBLIC_*`.
7. Verificar que las cookies de sesión viajen con `Secure` en HTTPS.

### 3.7 SerpAPI y Google Place ID

1. Crear la cuenta/key nueva en SerpAPI.
2. Configurar `SERPAPI_KEY` en Vercel.
3. Revisar el Place ID hardcodeado. Si el clon es para el mismo negocio, no hay cambio. Si es para otro negocio, hay que cambiar el código en `app/api/reviews/route.ts` y `app/actions/cms.ts` (PR aparte, no en esta auditoría).

---

## 4. Valores hardcodeados y datos de seed

| Archivo | Valor | Riesgo en el clon | Acción |
|---|---|---|---|
| `prisma/seed.ts` | `superadmin@ghl.com` / `SuperAdmin2026!`, `coordinador@ghl.com` / `Coord2026!`, `scanner@ghl.com` / `Scanner2026!`, `mozo@ghl.com` / `Waiter2026!` | Credenciales conocidas y datos de ejemplo. | No ejecutar en un clon con datos. Si se ejecuta en base vacía, cambiar todas las contraseñas antes de publicar. |
| `prisma/seed.ts` | Venue “Salón Los Uros” y catálogo de ejemplo sin `upsert` | Duplica registros si se ejecuta dos veces. | Ejecutar una sola vez o no ejecutarlo. |
| `app/actions/accounting.ts` | `ghlpuno.ti@gmail.com` | Los vouchers de contabilidad van a un buzón fijo. | Mover a variable o asegurar que el buzón sea corporativo. |
| `app/actions/contact.ts` | `glt.soporteti@gmail.com` y texto “ghllagotiticaca.com” | Fallback y marca del proyecto original. | Definir `CONTACT_EMAIL` y actualizar el texto. |
| `app/contacto/page.tsx` | `reservas@ghllagotiticaca.com`, `eventos@ghllagotiticaca.com` | Contacto público del proyecto original. | Cambiar a buzones nuevos. |
| `app/legal/[slug]/page.tsx` | `privacidad@ghltiticaca.com`, `reclamaciones@ghltiticaca.com` | Reclamos legales al proyecto original. | Cambiar a buzones nuevos. |
| `app/api/test-email/route.ts` | `adonnyua@gmail.com` | Endpoint de diagnóstico envía a un buzón fijo. | Eliminar en producción o cambiar el destino. |
| `app/layout.tsx` | “GHL Lago Titicaca” | Marca original en título y metadatos. | Cambiar en un PR de rebranding. |
| `app/eventos/[slug]/page.tsx` | “GHL Lago Titicaca” y Open Graph relativo | Marca original en previsualizaciones. | Cambiar en un PR de rebranding. |
| `app/HomeClient.tsx` | Redes sociales del hotel y videos de Pexels/Unsplash | Contenido del negocio original. | Cambiar en un PR de rebranding. |

---

## 5. Orden de ejecución sugerido

### Fase 0 — Preparación

1. Congelar cambios en el proyecto original durante la clonación.
2. Backup: `pg_dump` de Supabase, copia de buckets, `mongodump` de `baileys_auth`, exportación del Google Sheet.
3. Anotar los valores actuales de las variables que se van a copiar exacto (`QR_SECRET`, `TICKET_ACCESS_SECRET`, `WHATSAPP_SESSION_ID`, `MONGODB_DB`, `MONGODB_AUTH_COLLECTION`, etc.).
4. Verificar que el proyecto original queda intacto y accesible como rollback.

### Fase 1 — Crear cuentas y recursos nuevos

1. GitHub: repositorio nuevo en la organización corporativa.
2. Vercel: proyecto nuevo conectado al repositorio.
3. Supabase: proyecto nuevo, base y buckets.
4. MongoDB Atlas: proyecto/clúster nuevo, usuario y acceso de red.
5. Google Cloud: proyecto nuevo, Sheets API, Service Account y clave JSON.
6. Google Sheets: hoja nueva compartida con la SA.
7. Gmail: buzón corporativo y App Password.
8. Render: Web Service nuevo.
9. SerpAPI: cuenta/key nueva.
10. UptimeRobot: monitor nuevo.

### Fase 2 — Migrar datos

1. Restaurar la base en Supabase (`pg_restore` o `prisma migrate deploy` si es clon vacío).
2. Copiar los buckets de Storage.
3. Importar `baileys_auth` en Atlas.
4. Reescribir las URLs de Storage en la base.
5. Importar filas históricas al Google Sheet solo si se decidió usar la misma hoja o migrar el historial.

### Fase 3 — Configurar variables y desplegar

1. Cargar las variables nuevas en Vercel.
2. Cargar las variables del bot en Render.
3. Verificar `WHATSAPP_BOT_TOKEN` idéntico en ambos.
4. Verificar `QR_SECRET` exacto.
5. Ejecutar `npm ci`, `npx prisma generate`, `npm run build` y `npx tsc --noEmit`.
6. Desplegar Vercel y Render.
7. Escanear el QR si no se importó la sesión.

### Fase 4 — Verificar y cortar

1. Ejecutar la checklist de la sección 6.
2. Configurar el dominio definitivo y redeployar.
3. Actualizar el monitor de UptimeRobot con la URL final.
4. Mantener el proyecto original apagado pero disponible como rollback durante 1–2 semanas.
5. Revocar credenciales temporales y rotar cualquier secreto que se haya compartido durante la clonación.

---

### 5.5 Evidencia revisada

- `AUDITORIA_MIGRACION.md` (documento base)
- `.env`, `.env.local`, `.env.staging.local`, `.env.example`
- `render.yaml`, `whatsapp-bot/Dockerfile`, `whatsapp-bot/index.js`, `whatsapp-bot/README.md`
- `next.config.ts` (sin variables de entorno)
- `lib/app-url.ts`, `lib/utils.ts`, `lib/access-tokens.ts`, `lib/qr.ts`
- `lib/google-sheets.ts` (`SHEET_TABS`, `ensureSheetTabs`), `lib/galeria-feed.ts`
- `lib/venues.ts`, `app/actions/admin.ts`, `app/api/admin/upload/route.ts`, `app/api/admin/catalog/route.ts`
- `app/HomeClient.tsx` (URLs de videos de Supabase)
- `app/layout.tsx`, `app/eventos/[slug]/page.tsx` (metadatos y Open Graph)
- `app/actions/contact.ts`, `app/actions/accounting.ts`, `app/contacto/page.tsx`, `app/legal/[slug]/page.tsx`
- `app/api/reviews/route.ts`, `app/actions/cms.ts` (Place ID)
- `prisma/schema.prisma` (campos de imagen/URL) y `prisma/seed.ts` (credenciales y datos de ejemplo)
- `.gitignore`, `.vercel/project.json`
- `git remote -v`

---

## 6. Checklist de Verificación

### 6.1 Infraestructura y configuración

- [ ] El repositorio nuevo está en la organización corporativa y Vercel/Render lo ven.
- [ ] `git ls-files` no incluye `.env`, `.env.local` ni claves; solo `.env.example`.
- [ ] No existe ningún valor del proyecto original en el `.env.local` nuevo.
- [ ] `NEXTAUTH_SECRET` es nuevo y distinto al original.
- [ ] `QR_SECRET` es **exactamente** el mismo que el original.
- [ ] `TICKET_ACCESS_SECRET` es exactamente el mismo (si existía) o está ausente (si no existía).
- [ ] `WHATSAPP_BOT_TOKEN` es nuevo y coincide en Vercel y Render.
- [ ] `DATABASE_URL` y `DIRECT_URL` apuntan al Supabase nuevo.
- [ ] `NEXT_PUBLIC_SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` son del proyecto nuevo.
- [ ] `MONGODB_URI` apunta al clúster nuevo.
- [ ] `MONGODB_DB=ghl_ticketing` y `MONGODB_AUTH_COLLECTION=baileys_auth`.
- [ ] `WHATSAPP_SESSION_ID` coincide con el de los documentos importados.
- [ ] `GOOGLE_SERVICE_ACCOUNT_JSON` es de la SA nueva y el JSON es válido.
- [ ] La hoja nueva está compartida con el `client_email` de la SA como Editor.
- [ ] `GMAIL_USER` y `GMAIL_APP_PASSWORD` son del buzón corporativo.
- [ ] `NEXT_PUBLIC_APP_URL` y `NEXTAUTH_URL` usan el dominio nuevo.
- [ ] `E2E_TEST` no está definido.

### 6.2 Build y despliegue

- [ ] `npm ci` termina sin errores.
- [ ] `npx prisma generate` termina sin errores.
- [ ] `npm run build` termina sin errores.
- [ ] `npx tsc --noEmit` termina sin errores.
- [ ] Vercel despliega producción correctamente.
- [ ] Render despliega el bot y el health check `/health` responde 200.
- [ ] El dominio nuevo resuelve por HTTPS.
- [ ] Las cookies de sesión se marcan `Secure` en producción.

### 6.3 Sitio público

- [ ] La home carga sin errores 500.
- [ ] Las imágenes de eventos y venues cargan desde el Supabase nuevo.
- [ ] Los videos de la home cargan desde `eventos-videos` del Supabase nuevo.
- [ ] La galería (`home_feed`) muestra imágenes con el host nuevo.
- [ ] La página de un evento carga y muestra su portada/banner.
- [ ] El botón de WhatsApp abre el número corporativo correcto.
- [ ] El formulario de contacto envía a `CONTACT_EMAIL` corporativo.
- [ ] Las páginas legales muestran los buzones corporativos nuevos.

### 6.4 Autenticación y roles

- [ ] Login de SUPERADMIN funciona.
- [ ] Login de COORDINATOR funciona.
- [ ] Login de SCANNER funciona.
- [ ] Login de WAITER funciona.
- [ ] Un usuario sin sesión que entra a `/admin` es redirigido al login.
- [ ] Un usuario con rol insuficiente recibe 403 en las APIs protegidas.
- [ ] El registro de consumidor envía OTP y el correo llega.
- [ ] El enlace de establecimiento de contraseña usa el dominio nuevo.
- [ ] “Olvidé mi contraseña” / recuperación usa el dominio nuevo.

### 6.5 Checkout y tickets

- [ ] Una compra de prueba con pago total crea la orden y el ticket.
- [ ] El código del ticket tiene el formato `PREFIX-AÑO-CORRELATIVO`.
- [ ] El correo de confirmación llega con enlaces al dominio nuevo.
- [ ] El WhatsApp de confirmación llega con enlaces al dominio nuevo.
- [ ] El enlace `?k=` del ticket abre el ticket correcto.
- [ ] El PDF del ticket se genera y descarga.
- [ ] Una compra con adelanto del 50% genera orden, saldo pendiente y enlaces correctos.
- [ ] Una compra como invitado funciona y permite reclamar la cuenta después.
- [ ] Una orden PENDING no permite escanear el ticket.

### 6.6 Escaneo QR

- [ ] Un QR generado **después** del clon valida correctamente.
- [ ] Un QR generado **antes** del clon valida correctamente (prueba de que `QR_SECRET` se copió).
- [ ] Un QR de una orden no pagada es rechazado.
- [ ] Un QR de otro evento/zona es rechazado.
- [ ] Un QR alterado o vencido es rechazado.
- [ ] El escaneo queda registrado en la base y en el Sheet.

### 6.7 Correo

- [ ] El correo de ticket llega a Gmail, Outlook o el cliente de prueba.
- [ ] El OTP de registro llega en menos de 30 segundos.
- [ ] El correo de bienvenida de cuenta nueva llega.
- [ ] El correo del formulario de contacto llega al buzón corporativo.
- [ ] El correo de contabilidad/voucher llega al buzón configurado.
- [ ] Los correos no caen en spam (revisar SPF/DKIM/DMARC si es dominio propio).
- [ ] `EmailLog` se marca como `SENT` después del envío.

### 6.8 WhatsApp

- [ ] `/health` del bot devuelve `"bot":"connected"`.
- [ ] El checkout envía el WhatsApp de confirmación.
- [ ] El enlace de WhatsApp abre el ticket en el dominio nuevo.
- [ ] El bot responde la bienvenida si `WHATSAPP_AUTO_REPLY=true`.
- [ ] El bot no pide QR si se importó `baileys_auth` con el mismo `WHATSAPP_SESSION_ID`.
- [ ] Si no se importó la sesión, el QR se escanea y el bot queda conectado.
- [ ] El bot del proyecto original está detenido si usa el mismo número.
- [ ] No hay dos instancias de Render conectadas al mismo número.

### 6.9 Google Sheets

- [ ] La hoja nueva abre y tiene las pestañas `DASHBOARD`, `EVENTOS`, `ÓRDENES`, `TICKETS`, `CONSUMOS`, `AUDITORÍA`, `USUARIOS`, `AMPLIACIONES DE AFORO`, `ESCANEOS`, `RESERVAS`.
- [ ] Una venta de prueba agrega una fila en `ÓRDENES` y `TICKETS`.
- [ ] Un escaneo de prueba agrega una fila en `ESCANEOS`.
- [ ] Una edición de usuario agrega una fila en `AUDITORÍA`.
- [ ] La hoja no recibe filas del proyecto original (si se usó hoja nueva).
- [ ] La Service Account tiene permiso de Editor y no hay errores 403 en logs.

### 6.10 Supabase Storage

- [ ] Subir una imagen de evento desde el admin devuelve una URL con el host nuevo.
- [ ] Subir una imagen de venue devuelve una URL con el host nuevo.
- [ ] Subir una imagen de catálogo devuelve una URL con el host nuevo.
- [ ] Subir una imagen al feed de galería devuelve una URL con el host nuevo.
- [ ] Las imágenes históricas clonadas cargan (URLs reescritas).
- [ ] Los buckets son públicos y las URLs responden 200.
- [ ] No queda ninguna URL con el `ref` viejo de Supabase en la base.

### 6.11 Integridad de datos

- [ ] El conteo de usuarios, eventos, órdenes y tickets coincide con el original (si es clon completo).
- [ ] Los tickets importados conservan su `qrPayload` y validan.
- [ ] Las órdenes importadas conservan sus estados y saldos.
- [ ] Las imágenes y videos importados existen en el Storage nuevo.
- [ ] No hay registros duplicados por haber ejecutado el seed dos veces.
- [ ] Las contraseñas del seed fueron cambiadas si se ejecutó en base vacía.

### 6.12 Seguridad

- [ ] Ningún secreto está en el repositorio ni en los logs.
- [ ] `SUPABASE_SERVICE_ROLE_KEY` no se expone al cliente.
- [ ] Las rutas `/admin` y APIs protegidas validan rol.
- [ ] El endpoint de diagnóstico de correo no es accesible sin secreto.
- [ ] Las cookies de sesión son `HttpOnly`, `Secure` y `SameSite=Lax`.
- [ ] El bot exige `x-bot-token` en `/send-ticket`.
- [ ] El acceso de red de Atlas es lo más restrictivo posible.
- [ ] La contraseña de la base Supabase es nueva y está en un gestor de secretos.
- [ ] Las credenciales temporales usadas en la clonación fueron revocadas.

### 6.13 Operación y rollback

- [ ] UptimeRobot muestra el monitor en estado “Up”.
- [ ] Render no se durmió durante la ventana de prueba.
- [ ] Los logs de Vercel no muestran errores de variables faltantes.
- [ ] Los logs de Render no muestran errores de MongoDB ni de Baileys.
- [ ] El proyecto original sigue intacto y accesible como respaldo.
- [ ] El DNS puede volver al proyecto original si algo falla.
- [ ] El equipo tiene documentados los valores nuevos en un gestor de secretos.

---

**Fin de la auditoría de clonación.** Cualquier cambio de código, rebranding o rotación de secretos debe hacerse en un PR separado y con la ventana de clonación acordada.
