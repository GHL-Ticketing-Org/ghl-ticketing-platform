# WhatsApp Bot — Microservicio gratuito de notificaciones

Microservicio independiente que envía mensajes de WhatsApp usando
[**Baileys**](https://github.com/WhiskeySockets/Baileys) (WhatsApp Web
multidispositivo, sin APIs de pago como Meta Cloud API ni Twilio).

Next.js le pide enviar los enlaces de los tickets mediante un `POST` HTTP.
Si el bot está apagado, no es alcanzable o WhatsApp rechaza el envío, la
confirmación de pago **no se rompe**: el error solo queda registrado en la
consola del Next.js y el correo con los tickets sigue llegando.

Además, el bot responde automáticamente a quien le escribe por primera vez
(ver [§7](#7-respuesta-automática-de-bienvenida-anti-spam)). Eso es clave en
producción: WhatsApp bloquea los mensajes automáticos a números que nunca han
interactuado con el número del bot.

> 📌 **Para producción (Vercel) el bot debe correr fuera de tu PC.**
> - Opción gratis y sin VPS propio: **Render.com** → [§9](#9-despliegue-gratuito-en-rendercom).
> - Opción VPS con control total → [§8](#8-producción-vercel--vps).

---

## 1. Requisitos

- **Node.js 20 o superior**.
- Un número de WhatsApp activo (puede ser el del negocio).
- El teléfono debe poder abrir WhatsApp (**Ajustes → Dispositivos vinculados**)
  para ingresar el código de emparejamiento la primera vez.

## 2. Instalación

Desde la raíz del repositorio:

```bash
cd whatsapp-bot
npm install
```

## 3. Arranque y vinculación (código de emparejamiento)

```bash
npm start
# equivalente a: node index.js
```

Si **no hay una sesión guardada** en MongoDB, el bot solicita a WhatsApp un
código de emparejamiento y lo muestra en la terminal:

```
[whatsapp] ═══════════════════════════════════════════════════
[whatsapp] CÓDIGO DE EMPAREJAMIENTO: ABCD-1234
[whatsapp] Cuenta a vincular: 51962835818
[whatsapp] En el teléfono: WhatsApp > Dispositivos vinculados
[whatsapp] > Vincular con número de teléfono e ingresa el código.
[whatsapp] Compártelo con TI. Si expira, reinicia el servicio para generar otro.
[whatsapp] ═══════════════════════════════════════════════════
```

Pasos en el teléfono:

1. Abre **WhatsApp**.
2. Entra a **Ajustes → Dispositivos vinculados** (o menú ⋮ → Dispositivos vinculados).
3. Toca **Vincular con número de teléfono**.
4. Escribe el código de 8 caracteres que muestra la terminal.

El número que se vincula se toma de `WHATSAPP_PAIRING_PHONE` y, si no está
definida, usa el de la empresa: **51962835818**. El código solo se pide cuando
`creds.registered` es `false`; si ya existe una sesión, el bot se conecta sin
solicitar nada.

Cuando termine verás:

```
[whatsapp] ✅ Conectado como <nombre> (519XXXXXXXXXX:...).
```

La sesión queda guardada en **MongoDB Atlas** (colección `baileys_auth`), por
lo que **solo vinculas el dispositivo una vez**, incluso si Render reinicia o
redespliega el servicio. En los siguientes arranques se reconecta solo y no
vuelve a pedir código.

> ⚠️ Mantén la terminal abierta mientras quieras enviar mensajes. El bot es un
> proceso aparte del Next.js.
>
> ⚠️ No ejecutes dos instancias simultáneas del bot con la misma
> `WHATSAPP_SESSION_ID`: WhatsApp cerrará una de las dos conexiones.

### Modo desarrollo

```bash
npm run dev   # node --watch: reinicia al guardar cambios
```

## 4. Probar el microservicio

### Estado de la conexión

```bash
curl http://127.0.0.1:3001/health
```

```json
{
  "status": "ok",
  "bot": "connected",
  "ok": true,
  "connected": true,
  "account": "Mi Tienda",
  "uptimeSeconds": 42
}
```

`status` es siempre `"ok"` y el HTTP `200` mientras el proceso esté vivo
(ideal para monitores). El estado real de la sesión está en `bot`
(`connected`, `pairing`, `connecting`, `disconnected`). La ruta es **pública**,
no requiere `x-bot-token`.

Si `ok` es `false`, el bot aún no está vinculado o está reconectando.

### Enviar un mensaje

```bash
curl -X POST http://127.0.0.1:3001/send-ticket \
  -H "Content-Type: application/json" \
  -d "{\"phone\":\"987654321\",\"message\":\"Hola, esta es una prueba desde el bot.\"}"
```

En Windows PowerShell:

```powershell
$body = @{
  phone   = "987654321"
  message = "Hola, esta es una prueba desde el bot."
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri http://127.0.0.1:3001/send-ticket `
  -ContentType "application/json" -Body $body
```

Respuesta correcta:

```json
{
  "success": true,
  "to": "51987654321",
  "messageId": "3EB0..."
}
```

### Formato del teléfono

Puedes enviar el número en cualquiera de estos formatos:

| Envías                  | Se envía a      |
| ----------------------- | --------------- |
| `987654321`             | `51987654321`   |
| `+51 987 654 321`       | `51987654321`   |
| `51987654321`           | `51987654321`   |
| `0051987654321`         | `51987654321`   |

Por defecto se asume **Perú (+51)** cuando el número tiene menos de 10 dígitos
(configurable con `WHATSAPP_DEFAULT_COUNTRY_CODE`).

## 5. Endpoints

| Método | Ruta           | Descripción                                        |
| ------ | -------------- | -------------------------------------------------- |
| `GET`  | `/health`      | Estado de la conexión. **Público** (sin token). |
| `POST` | `/send-ticket` | Envía un texto. Body: `{ "phone", "message" }`.    |

Códigos de respuesta de `/send-ticket`:

- `200`: mensaje aceptado por WhatsApp.
- `400`: falta `phone`/`message`, JSON inválido o teléfono inválido.
- `401`: token incorrecto (solo si configuraste `WHATSAPP_BOT_TOKEN`).
- `503`: el bot no está conectado (falta vincular el dispositivo con el código
  de emparejamiento o está reconectando).
- `502`: WhatsApp rechazó el envío.

## 6. Integración con Next.js

El código del sitio ya está integrado:

- `lib/whatsapp.ts`: cliente que hace `POST` a `${WHATSAPP_BOT_URL}/send-ticket`
  con timeout y try/catch. **Nunca lanza excepciones.**
- `lib/confirm-order.ts`: después del correo, envía por WhatsApp:
  - pago total → enlaces `/ticket/[code]?k=token` de cada ticket;
  - adelanto 50% → enlace privado de la reserva y saldo pendiente;
  - saldo final en puerta → enlaces de los tickets recién generados.

Variables de entorno opcionales (en `.env.local` del Next.js):

```env
# URL del microservicio (por defecto http://localhost:3001)
WHATSAPP_BOT_URL="http://localhost:3001"

# Token compartido opcional; si lo defines aquí, define el mismo en el bot
# WHATSAPP_BOT_TOKEN="un-secreto-largo"

# Timeout del fetch en ms (por defecto 10000)
WHATSAPP_BOT_TIMEOUT_MS="10000"

# Pon "false" para desactivar los envíos sin apagar el bot
# WHATSAPP_ENABLED="true"
```

Si el bot no está encendido verás en la consola del Next.js:

```
[whatsapp] Microservicio no disponible en http://localhost:3001/send-ticket.
Verifica que whatsapp-bot esté encendido (node index.js). Detalle: fetch failed
```

La confirmación del pago termina correctamente igual.

## 7. Respuesta automática de bienvenida (anti-spam)

WhatsApp aplica una política anti-spam: **no entrega mensajes automáticos a un
número que nunca ha escrito al bot**. Por eso el correo puede llegar y el
WhatsApp no, aunque el bot diga `success: true`.

Para romper el hielo, el bot escucha los mensajes entrantes y responde una vez:

```
¡Hola! Bienvenido al sistema de GHL Ticketing. A partir de ahora recibirás tus entradas por aquí.
```

Detalles del comportamiento:

- Solo responde a **chats privados** (`@s.whatsapp.net` / `@lid`). Ignora
  grupos, estados, canales y mensajes enviados por el propio bot.
- Responde a cualquier contenido real (texto, audio, imagen, sticker…).
- Hay un **cooldown por contacto** (1 hora por defecto) para no spamear a quien
  escribe varios mensajes seguidos.

Variables opcionales:

| Variable                           | Default | Descripción |
| ---------------------------------- | ------- | ----------- |
| `WHATSAPP_AUTO_REPLY`              | `true`  | Pon `false` para desactivar la bienvenida. |
| `WHATSAPP_WELCOME_MESSAGE`         | *(texto de arriba)* | Texto de la respuesta automática. |
| `WHATSAPP_WELCOME_COOLDOWN_MS`     | `3600000` | Milisegundos mínimos entre bienvenidas al mismo contacto. |

> ⚠️ La respuesta automática **no garantiza** que WhatsApp entregue los
> mensajes a ese número: solo abre la conversación cuando el cliente escribe.
> Si el cliente nunca escribe, el envío puede seguir bloqueado; el correo sigue
> siendo el canal garantizado.

## 8. Producción (Vercel + VPS)

> 💡 Si prefieres **no administrar un VPS**, el plan gratuito de Render.com
> puede hospedar el bot 24/7 con Docker: ver [§9](#9-despliegue-gratuito-en-rendercom).

En Vercel el código corre en contenedores serverless efímeros. **No puedes
ejecutar el bot ahí** (necesita un proceso persistente, una sesión de WhatsApp
Web y un código de emparejamiento). Tampoco sirve `http://localhost:3001`: en
Vercel `localhost` es el propio contenedor, no tu PC.

### Arquitectura recomendada

```
Cliente / Admin
      │
      ▼
Next.js en Vercel  ──POST https──▶  VPS (bot Baileys)
   (WHATSAPP_BOT_URL)                 IP pública / dominio
                                      proceso persistente + sesión en MongoDB
```

### Pasos

1. **Contrata un VPS** (Ubuntu/Debian, 1 vCPU y 1 GB de RAM bastan) con IP
   pública. No uses la PC del negocio: si se apaga o cambia de red, los envíos
   fallan.

2. **Instala el bot en el VPS**:

   ```bash
   # Node.js 20+
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs git

   git clone <tu-repositorio> mi-tienda
   cd mi-tienda/whatsapp-bot
   npm install
   ```

3. **Haz que escuche en la interfaz correcta**. Por defecto ya escucha en
   `0.0.0.0`, que es lo que necesita un contenedor o un VPS accesible desde
   fuera. Si lo pones detrás de un proxy inverso, es más seguro usar
   `127.0.0.1`:

   ```bash
   export WHATSAPP_BOT_HOST="127.0.0.1"   # detrás de Caddy/Nginx
   export WHATSAPP_BOT_PORT="3001"
   export WHATSAPP_BOT_TOKEN="un-secreto-largo-y-único"
   npm start
   ```

   Vincula el dispositivo con el código de emparejamiento que aparece en la
   terminal (ver [§3](#3-arranque-y-vinculación-código-de-emparejamiento)).

4. **Abre el puerto en el firewall** y, muy recomendable, ponlo detrás de
   HTTPS con un proxy inverso (Caddy, Nginx + Let's Encrypt) usando un
   subdominio, por ejemplo `bot.tudominio.com`:

   ```bash
   sudo ufw allow 3001/tcp   # o mejor: solo 443 y usa el proxy inverso
   ```

   Con Caddy es una línea en el `Caddyfile`:

   ```
   bot.tudominio.com {
     reverse_proxy 127.0.0.1:3001
   }
   ```

   En ese caso ejecuta el bot con `WHATSAPP_BOT_HOST="127.0.0.1"` (detrás del
   proxy) y expón solo el 443.

5. **Mantén el proceso vivo** aunque cierres la sesión SSH. Con `systemd`
   (`/etc/systemd/system/whatsapp-bot.service`):

   ```ini
   [Unit]
   Description=WhatsApp Bot GHL Ticketing
   After=network.target

   [Service]
   WorkingDirectory=/home/ubuntu/mi-tienda/whatsapp-bot
   ExecStart=/usr/bin/node index.js
   Environment=WHATSAPP_BOT_HOST=127.0.0.1
   Environment=WHATSAPP_BOT_PORT=3001
   Environment=WHATSAPP_BOT_TOKEN=un-secreto-largo-y-único
   Restart=always
   RestartSec=5
   User=ubuntu

   [Install]
   WantedBy=multi-user.target
   ```

   ```bash
   sudo systemctl daemon-reload
   sudo systemctl enable --now whatsapp-bot
   sudo systemctl status whatsapp-bot
   ```

   También sirve `pm2` (`pm2 start index.js --name whatsapp-bot && pm2 save`).

6. **Configura las variables en Vercel** (Project → Settings → Environment
   Variables) y vuelve a desplegar:

   ```env
   WHATSAPP_BOT_URL="https://bot.tudominio.com"   # o http://IP_PUBLICA:3001
   WHATSAPP_BOT_TOKEN="un-secreto-largo-y-único"  # el mismo del VPS
   WHATSAPP_BOT_TIMEOUT_MS="10000"
   ```

   `WHATSAPP_BOT_URL` **debe** ser la IP pública o el dominio del VPS. Si dejas
   `localhost`, Vercel nunca podrá conectarse.

7. **Verifica desde fuera** (tu PC, no el VPS):

   ```bash
   curl https://bot.tudominio.com/health
   # {"status":"ok","bot":"connected",...}
   ```

   El `/health` no exige token, pero `/send-ticket` sí (header `x-bot-token`).

### Notas de producción

- **El firewall/NAT**: si el VPS está detrás de un router, redirige el puerto o
  usa el proxy inverso con dominio.
- **HTTPS**: Vercel puede llamar por HTTP, pero el token viaja en claro. Usa
  HTTPS siempre que puedas.
- **Sesión**: ahora se guarda en MongoDB Atlas (`MONGODB_URI`), así que
  persiste aunque el disco del servidor sea efímero. Sigue siendo obligatoria
  en cualquier despliegue.
- **Un solo bot por número**: no ejecutes el bot en el VPS y en tu PC con la
  misma sesión a la vez; WhatsApp cierra una de las conexiones.
- **Fallback garantizado**: si el VPS se cae, `lib/whatsapp.ts` registra el
  error en los logs de Vercel y la venta/correo continúan sin interrupción.

## 9. Despliegue gratuito en Render.com

Render ejecuta el microservicio en un **Web Service con Docker**, sin VPS ni
PC encendida. El plan gratuito es suficiente para este bot si aceptas estas
limitaciones:

- Se **suspende tras 15 minutos sin tráfico** (se soluciona con UptimeRobot, §9.7).
- **Disco efímero**: ya no afecta a la sesión, que se guarda en **MongoDB Atlas**
  (free tier); sobrevive a deploys y reinicios.
- 512 MB de RAM y ~750 horas de instancia al mes.

### 9.1 Archivos ya preparados

| Archivo | Para qué sirve |
| ------- | -------------- |
| `whatsapp-bot/Dockerfile` | Imagen Node 20 que instala dependencias y ejecuta `node index.js`. |
| `whatsapp-bot/.dockerignore` | Evita meter `node_modules/` y `auth_info_baileys/` en la imagen. |
| `render.yaml` (raíz del repo) | Blueprint: Web Service Docker, plan free, `rootDir: whatsapp-bot`. |

### 9.2 Subir el código a GitHub

Render despliega desde un repositorio Git. El directorio `whatsapp-bot/` debe
estar versionado (hoy puede estar sin trackear) y **nunca** debe incluir
`auth_info_baileys/` (contiene tus credenciales; ya está en `.gitignore`).

```bash
# Desde la raíz del repositorio
git status -- whatsapp-bot
git add whatsapp-bot/Dockerfile whatsapp-bot/.dockerignore \
        whatsapp-bot/index.js whatsapp-bot/package.json \
        whatsapp-bot/package-lock.json render.yaml
git commit -m "chore(whatsapp-bot): imagen Docker y blueprint de Render"
git push origin main
```

> ⚠️ Si `git status` muestra `whatsapp-bot/auth_info_baileys/`, **no lo añadas**:
> son las credenciales de tu WhatsApp.

### 9.3 Opción A — Blueprint con `render.yaml` (recomendada)

1. Entra a <https://dashboard.render.com> → **New +** → **Blueprint**.
2. Conecta tu cuenta de GitHub y elige el repositorio del proyecto.
3. Render detecta `render.yaml` y muestra el servicio `ghl-whatsapp-bot`.
4. Pulsa **Apply**. Cuando pida `WHATSAPP_BOT_TOKEN`, escribe un secreto
   largo y guárdalo: el mismo irá en Vercel.
5. Espera el primer deploy. La URL pública será algo como
   `https://ghl-whatsapp-bot.onrender.com`.

### 9.4 Opción B — Crear el Web Service a mano

1. **New +** → **Web Service** → conecta el repositorio.
2. Configura:
   - **Runtime**: `Docker`
   - **Root Directory**: `whatsapp-bot`
   - **Dockerfile Path**: `./Dockerfile`
   - **Instance Type**: `Free`
   - **Health Check Path**: `/health`
3. En **Environment Variables** añade:
   - `MONGODB_URI` = *(connection string de MongoDB Atlas, obligatoria)*
   - `WHATSAPP_BOT_HOST` = `0.0.0.0`
   - `WHATSAPP_BOT_TOKEN` = *(secreto largo; opcional pero muy recomendado)*
   - `WHATSAPP_AUTO_REPLY` = `true`
4. **Create Web Service** y espera a que el estado sea **Live**.

> No definas `PORT`: Render lo inyecta automáticamente y `index.js` ya lee
> `process.env.PORT || 3001`. El contenedor escucha en `0.0.0.0`.

### 9.5 Vincular el bot desde los logs de Render

1. Abre el servicio en Render → pestaña **Logs**.
2. Busca el bloque:

   ```
   [whatsapp] ═══════════════════════════════════════════════════
   [whatsapp] CÓDIGO DE EMPAREJAMIENTO: ABCD-1234
   [whatsapp] Cuenta a vincular: 51962835818
   [whatsapp] En el teléfono: WhatsApp > Dispositivos vinculados
   [whatsapp] > Vincular con número de teléfono e ingresa el código.
   [whatsapp] ═══════════════════════════════════════════════════
   ```

3. En el teléfono del negocio: **WhatsApp → Ajustes → Dispositivos vinculados
   → Vincular con número de teléfono** e ingresa el código de 8 caracteres.
4. Comparte el código con el encargado de TI por un canal interno; no lo
   publiques en tickets ni en documentación.
5. Cuando se vincule verás:

   ```
   [whatsapp] ✅ Conectado como <nombre> (519XXXXXXXXXX:...).
   ```

6. Verifica: `https://<servicio>.onrender.com/health` debe devolver
   `{"status":"ok","bot":"connected",...}`.

> ⏳ El código de emparejamiento caduca a los pocos minutos. Si nadie lo usa,
> reinicia el servicio (**Manual Deploy → Restart**) para generar uno nuevo.
> No se pide código si la sesión ya está guardada en MongoDB.

### 9.6 Apuntar Vercel al bot de Render

En Vercel → **Settings → Environment Variables**:

```env
WHATSAPP_BOT_URL="https://ghl-whatsapp-bot.onrender.com"
WHATSAPP_BOT_TOKEN="el-mismo-secreto-del-paso-anterior"
WHATSAPP_BOT_TIMEOUT_MS="15000"
```

Vuelve a desplegar para que Vercel tome las variables. Comprueba desde tu PC:

```bash
curl https://ghl-whatsapp-bot.onrender.com/health
```

> El timeout se sube a 15 s porque un servicio gratuito dormido tarda en
> despertar. Si el bot no responde, la venta y el correo siguen funcionando
> igual (ver §6).

### 9.7 Evitar que Render duerma: UptimeRobot cada 5 minutos

El plan gratuito de Render suspende el servicio tras **15 minutos sin
peticiones**. Un monitor externo gratuito lo mantiene despierto 24/7.

1. Crea una cuenta gratis en <https://uptimerobot.com>.
2. **Add New Monitor**:
   - **Monitor Type**: `HTTP(s)`
   - **Friendly Name**: `WhatsApp Bot GHL`
   - **URL (or IP)**: `https://ghl-whatsapp-bot.onrender.com/health`
   - **Monitoring Interval**: `5 minutes`
   - **Alert Contacts**: tu email.
3. **Create Monitor** y deja el monitor en estado *Up*.

Por qué funciona: `/health` responde `200` siempre que el proceso esté vivo
(aunque WhatsApp aún no esté vinculado), así que el ping cuenta como tráfico y
reinicia el temporizador de inactividad de Render.

> ⚠️ UptimeRobot solo evita el **spin-down por inactividad**. Los reinicios por
> deploy o mantenimiento ya no obligan a re-escanear: la sesión se restaura
> desde MongoDB Atlas.

### 9.8 Limitaciones y cómo mitigarlas

| Limitación del plan free | Efecto | Mitigación |
| ------------------------ | ------ | ---------- |
| Disco efímero | Solo afecta a archivos locales; la sesión vive en MongoDB. | Ninguna: la sesión ya es persistente. |
| Spin-down a los 15 min | Primer mensaje tras dormir tarda 30–60 s. | Monitor de UptimeRobot cada 5 min. |
| 750 h/mes | Un mes completo son ~730 h; no alcanza para dos servicios. | Usa una sola instancia del bot. |
| Un solo bot por número | Dos sesiones activas con el mismo WhatsApp se desconectan entre sí. | Detén el bot local mientras Render esté activo. |
| MongoDB M0 (512 MB) | Límite de almacenamiento y conexiones. | La sesión ocupa pocos KB; sobra para un bot. |

## 10. Configuración del microservicio

| Variable                         | Default                  | Descripción |
| -------------------------------- | ------------------------ | ----------- |
| `PORT`                           | `3001`                   | Puerto inyectado por el PaaS (Render). Tiene prioridad sobre `WHATSAPP_BOT_PORT`. |
| `WHATSAPP_BOT_PORT`              | `3001`                   | Puerto HTTP en local (si no existe `PORT`). |
| `WHATSAPP_BOT_HOST`              | `0.0.0.0`                | Interfaz de escucha. `0.0.0.0` para Docker/Render; `127.0.0.1` si va detrás de un proxy inverso. |
| `WHATSAPP_BOT_TOKEN`             | *(vacío)*                | Si se define, exige el header `x-bot-token`. |
| `MONGODB_URI`                    | *(obligatorio)*          | URI de MongoDB Atlas (`mongodb+srv://...`). Guarda la sesión de Baileys. |
| `MONGODB_DB`                     | `ghl_ticketing`          | Base de datos donde vive la sesión. |
| `MONGODB_AUTH_COLLECTION`        | `baileys_auth`           | Colección de credenciales/keys. |
| `WHATSAPP_SESSION_ID`            | `principal`              | Prefijo de documentos; permite varias sesiones en la misma BD. |
| `WHATSAPP_PAIRING_PHONE`         | `51962835818`            | Número de la empresa (solo dígitos) al que se vincula el dispositivo. |
| `WHATSAPP_DEFAULT_COUNTRY_CODE`  | `51`                     | Código de país para números locales. |
| `WHATSAPP_AUTO_REPLY`            | `true`                   | Responde la bienvenida a mensajes entrantes. Ver §7. |
| `WHATSAPP_TYPING_DELAY_MS`       | `3000`                   | Espera (ms) tras marcar "escribiendo..." antes de enviar. Reduce el riesgo de bloqueo por spam. |
| `WHATSAPP_WELCOME_MESSAGE`       | *(texto por defecto)*    | Texto de la respuesta automática. |
| `WHATSAPP_WELCOME_COOLDOWN_MS`   | `3600000`                | Cooldown por contacto entre bienvenidas. |
| `WHATSAPP_LOG_LEVEL`             | `silent`                 | Nivel de logs internos de Baileys (`info`, `debug`, ...). |

### Ejemplo con token (recomendado si no es solo localhost)

Terminal del bot:

```powershell
$env:WHATSAPP_BOT_TOKEN = "un-secreto-largo"
npm start
```

`.env.local` del Next.js:

```env
WHATSAPP_BOT_TOKEN="un-secreto-largo"
```

## 11. Problemas frecuentes

| Síntoma | Solución |
| ------- | -------- |
| `503` / "no está conectado" | Vincula el dispositivo con el código de emparejamiento de la terminal. Revisa `/health`. |
| No aparece el código de emparejamiento | El bot puede estar reconectando o ya tiene sesión guardada; espera unos segundos o reinícialo. |
| "El dispositivo fue desvinculado" | Borra los documentos de `baileys_auth` (prefijo `principal:`) y reinicia para generar un código nuevo. |
| `EADDRINUSE` en el puerto 3001 | Ya hay otro proceso usando el puerto. Ciérralo o cambia `WHATSAPP_BOT_PORT`. |
| `fetch failed` en los logs de Vercel | `WHATSAPP_BOT_URL` apunta a `localhost` o a una IP privada. Debe ser la URL pública de Render (§9) o del VPS (§8). |
| Vercel responde timeout al bot | El servicio está dormido (Render free) o no acepta conexiones desde fuera: revisa firewall, `WHATSAPP_BOT_HOST=0.0.0.0`, puerto y proxy inverso. En Render, usa UptimeRobot (§9.7). |
| Render muestra el servicio como *Live* pero WhatsApp no envía | La sesión no está vinculada: busca el código en los logs e ingrésalo (§9.5). `/health` debe devolver `"bot":"connected"`. |
| Render reinicia y el bot pide código otra vez | Falta `MONGODB_URI` o es inválida: sin Mongo la sesión no persiste. Revisa los logs al arrancar. |
| Render tarda mucho en el primer mensaje | Spin-down por inactividad: configura UptimeRobot cada 5 min (§9.7) y sube `WHATSAPP_BOT_TIMEOUT_MS` en Vercel. |
| Mensajes no llegan aunque el bot devuelva `success` | Política anti-spam: el número nunca escribió al bot. Pídele que envíe "Hola" una vez (la respuesta automática lo desbloquea) o usa el correo como canal principal. |
| Mensajes no llegan (local) | Verifica que el número tenga WhatsApp y el formato internacional. |
| Next.js no encuentra el bot | Confirma `WHATSAPP_BOT_URL` y que el bot siga abierto. En Docker, usa el nombre del servicio en lugar de `localhost`. |
| El bot no responde "¡Hola!" | Revisa que `WHATSAPP_AUTO_REPLY` no sea `false` y que el mensaje entrante sea de un chat privado (no grupo/estado). |
| La sesión deja de funcionar tras semanas | Vuelve a vincular el dispositivo (borra los documentos de `baileys_auth`). |

## 12. Notas de seguridad y buenas prácticas

- `MONGODB_URI` contiene credenciales de tu clúster: guárdala como secreto en
  Render/Vercel y nunca la subas al repositorio.
- La sesión de WhatsApp (credenciales del dispositivo) vive en la colección
  `baileys_auth` de MongoDB. Protege ese clúster igual que la carpeta local
  `auth_info_baileys/` (restos de la versión anterior).
- Por defecto el bot escucha en `0.0.0.0` (necesario para Docker/Render). Si lo
  expones a Internet sin proxy inverso, define siempre `WHATSAPP_BOT_TOKEN` y
  usa HTTPS. Detrás de Caddy/Nginx, escucha en `127.0.0.1`.
- Baileys no es la API oficial de WhatsApp. Úsalo con un número del negocio,
  con volúmenes moderados y aceptando el riesgo de que WhatsApp limite o
  bloquee la cuenta. Para volúmenes altos o críticos, considera la API oficial.
- El bot no guarda historial de mensajes. Solo envía los que recibe por HTTP y
  responde la bienvenida a chats privados; el cooldown de bienvenidas vive en
  memoria y se reinicia al reiniciar el proceso.
- La respuesta automática mejora la entregabilidad, pero no elimina la política
  anti-spam de WhatsApp: el canal garantizado para el cliente sigue siendo el
  correo electrónico.
