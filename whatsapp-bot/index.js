// whatsapp-bot/index.js
// ============================================================
// Microservicio de WhatsApp (gratuito) usando Baileys.
//
// - Mantiene la sesión de WhatsApp Web en MongoDB (colección
//   baileys_auth) y vincula el dispositivo con un código de
//   emparejamiento de 8 dígitos (no usa QR).
// - Responde automáticamente "¡Hola!" a quien le escriba por primera
//   vez, para romper el hielo y evitar el bloqueo anti-spam.
// - Expone HTTP para que Next.js le pida enviar mensajes:
//     GET  /health        -> estado de la conexión
//     POST /send-ticket   -> { phone, message }
//
// No usa APIs de pago (Meta/Twilio). Corre aparte del Next.js:
//     cd whatsapp-bot && npm install && npm start
// ============================================================

import express from "express";
import { MongoClient } from "mongodb";
import pino from "pino";
import makeWASocket, {
  Browsers,
  BufferJSON,
  DisconnectReason,
  fetchLatestBaileysVersion,
  initAuthCreds,
} from "@whiskeysockets/baileys";

// ── Configuración ────────────────────────────────────────────
// Render inyecta PORT y exige escuchar en 0.0.0.0.
const port = process.env.PORT || process.env.WHATSAPP_BOT_PORT || 3001;
const HOST = process.env.WHATSAPP_BOT_HOST || "0.0.0.0";

// Persistencia de la sesión de Baileys en MongoDB Atlas (free tier).
const MONGODB_URI = process.env.MONGODB_URI?.trim() || "";
const MONGODB_DB = process.env.MONGODB_DB?.trim() || "ghl_ticketing";
const MONGODB_AUTH_COLLECTION =
  process.env.MONGODB_AUTH_COLLECTION?.trim() || "baileys_auth";
const SESSION_ID = process.env.WHATSAPP_SESSION_ID?.trim() || "principal";

const BOT_TOKEN = process.env.WHATSAPP_BOT_TOKEN?.trim() || "";
const DEFAULT_COUNTRY_CODE =
  (process.env.WHATSAPP_DEFAULT_COUNTRY_CODE || "51").replace(/\D/g, "") || "51";
// Número de la empresa que se vincula al bot (solo dígitos, con código
// de país). Baileys lo usa para pedir el código de emparejamiento.
const PAIRING_PHONE_NUMBER =
  (process.env.WHATSAPP_PAIRING_PHONE || "51962835818")
    .replace(/\D/g, "") || "51962835818";
const MAX_MESSAGE_LENGTH = 4096;
const RECONNECT_DELAY_MS = 3000;
// Anti-bloqueo: simula que una persona está escribiendo antes de enviar.
const TYPING_DELAY_MS = parsePositiveInt(
  process.env.WHATSAPP_TYPING_DELAY_MS,
  3000
);
// "Humanización extrema": pausas que imitan a una persona real antes de
// enviar el enlace de las entradas. Reducen el filtro anti-spam de WhatsApp.
const HUMAN_COMPOSE_DELAY_MS = 2000;
const HUMAN_PAUSE_DELAY_MS = 1000;
const HUMAN_BEFORE_LINK_DELAY_MS = 2000;

// ── Respuesta automática de bienvenida ───────────────────────
// Si un cliente escribe primero al bot, le contestamos para "romper
// el hielo": WhatsApp bloquea los mensajes automáticos a números que
// nunca han interactuado con el bot (política anti-spam). Con esta
// respuesta el chat queda abierto y los envíos futuros sí llegan.
const AUTO_REPLY_ENABLED = process.env.WHATSAPP_AUTO_REPLY !== "false";
const AUTO_REPLY_TEXT =
  process.env.WHATSAPP_WELCOME_MESSAGE?.trim() ||
  "¡Hola! Bienvenido al sistema de GHL Ticketing. A partir de ahora recibirás tus entradas por aquí.";
const AUTO_REPLY_COOLDOWN_MS = parsePositiveInt(
  process.env.WHATSAPP_WELCOME_COOLDOWN_MS,
  60 * 60 * 1000
);

// ── Estado del socket ────────────────────────────────────────
/** @type {import('@whiskeysockets/baileys').WASocket | null} */
let sock = null;
/** "starting" | "connecting" | "pairing" | "connected" | "disconnected" */
let connectionStatus = "starting";
let isConnecting = false;
let shuttingDown = false;
let reconnectTimer = null;
/** Evita pedir más de un código de emparejamiento por socket. */
let pairingCodeRequested = false;
/** @type {Map<string, number>} jid -> timestamp de la última bienvenida */
const autoReplySentAt = new Map();
/** @type {Map<string, object>} jid -> key del último mensaje entrante */
const lastIncomingMessageKey = new Map();

const logger = pino({ level: process.env.WHATSAPP_LOG_LEVEL || "silent" });

// ── Utilidades ───────────────────────────────────────────────
function maskPhone(value) {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length <= 4) return digits;
  return `${"*".repeat(Math.max(digits.length - 4, 0))}${digits.slice(-4)}`;
}

function parsePositiveInt(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/**
 * Solo respondemos a chats privados (persona a persona). Se ignoran
 * grupos, estados/broadcast, canales y mensajes propios para no
 * generar bucles ni contestar donde no corresponde.
 */
function isPrivateChatJid(jid) {
  if (typeof jid !== "string" || !jid) return false;
  if (jid === "status@broadcast") return false;
  return jid.endsWith("@s.whatsapp.net") || jid.endsWith("@lid");
}

/** true si el mensaje trae contenido real del cliente (texto, audio, etc.). */
function hasUserContent(message) {
  if (!message || typeof message !== "object") return false;

  const ignored = new Set([
    "messageContextInfo",
    "senderKeyDistributionMessage",
    "protocolMessage",
    "reactionMessage",
    "pollUpdateMessage",
    "keepInChatMessage",
  ]);

  return Object.keys(message).some((key) => !ignored.has(key));
}

/**
 * Normaliza un teléfono a solo dígitos con código de país.
 * Ej.: "987654321" -> "51987654321" (Perú por defecto).
 * Acepta "+51 987 654 321", "0051987654321", "987-654-321", etc.
 */
function normalizePhone(rawPhone) {
  let digits = String(rawPhone ?? "").replace(/\D/g, "");
  if (!digits) return null;

  if (digits.startsWith("00")) digits = digits.slice(2);
  digits = digits.replace(/^0+/, "");

  if (digits.length < 10) {
    digits = `${DEFAULT_COUNTRY_CODE}${digits}`;
  }

  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

function toJid(phone) {
  return `${phone}@s.whatsapp.net`;
}

// ── Estado de autenticación persistido en MongoDB ────────────
// Reemplaza a useMultiFileAuthState: sobrevive a reinicios y al
// filesystem efímero de Render Free.
async function useMongoAuthState(uri, dbName, collectionName, sessionId) {
  if (!uri) {
    throw new Error(
      "Falta MONGODB_URI. Sin base de datos la sesión de WhatsApp se pierde en cada reinicio."
    );
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15_000 });
  await client.connect();

  const collection = client.db(dbName).collection(collectionName);
  const docId = (key) => `${sessionId}:${key}`;

  const read = async (key) => {
    const doc = await collection.findOne({ _id: docId(key) });
    return doc ? JSON.parse(doc.value, BufferJSON.reviver) : null;
  };

  const write = (key, value) =>
    collection.updateOne(
      { _id: docId(key) },
      { $set: { value: JSON.stringify(value, BufferJSON.replacer) } },
      { upsert: true }
    );

  const remove = (key) => collection.deleteOne({ _id: docId(key) });

  const creds = (await read("creds")) || initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const result = {};
          await Promise.all(
            ids.map(async (id) => {
              const value = await read(`key:${type}:${id}`);
              if (value) result[id] = value;
            })
          );
          return result;
        },
        set: async (data) => {
          const operations = [];
          for (const type of Object.keys(data)) {
            for (const id of Object.keys(data[type])) {
              const value = data[type][id];
              const key = `key:${type}:${id}`;
              operations.push(value ? write(key, value) : remove(key));
            }
          }
          await Promise.all(operations);
        },
      },
    },
    saveCreds: () => write("creds", creds),
    close: () => client.close(),
  };
}

// ── Conexión con WhatsApp ────────────────────────────────────
function scheduleReconnect(delayMs = RECONNECT_DELAY_MS) {
  if (shuttingDown || reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectToWhatsApp().catch((err) => {
      console.error("[whatsapp] Error al reconectar:", err?.message || err);
      scheduleReconnect();
    });
  }, delayMs);
}

// ── Código de emparejamiento (Pairing Code) ──────────────────
/** Da formato "ABCD1234" -> "ABCD-1234" para facilitar el tecleo. */
function formatPairingCode(code) {
  const clean = String(code ?? "")
    .replace(/[^A-Za-z0-9]/g, "")
    .toUpperCase();
  if (clean.length !== 8) return clean;
  return `${clean.slice(0, 4)}-${clean.slice(4)}`;
}

/**
 * Solicita a WhatsApp el código de emparejamiento de 8 dígitos.
 * Solo se ejecuta si NO hay una sesión guardada (creds.registered),
 * para no interrumpir un bot ya vinculado.
 */
async function requestPairingCode(socket) {
  if (pairingCodeRequested) return;

  if (socket.authState?.creds?.registered) {
    console.log(
      "[whatsapp] Sesión guardada detectada: no se solicita código de emparejamiento."
    );
    return;
  }

  pairingCodeRequested = true;
  connectionStatus = "pairing";

  try {
    const rawCode = await socket.requestPairingCode(PAIRING_PHONE_NUMBER);
    const code = formatPairingCode(rawCode);

    if (!code) {
      // Permite reintentar en el siguiente aviso de Baileys.
      pairingCodeRequested = false;
      console.error(
        "[whatsapp] WhatsApp no devolvió un código de emparejamiento válido. Se reintentará en el próximo intento de conexión."
      );
      return;
    }

    console.log(
      [
        "",
        "[whatsapp] ═══════════════════════════════════════════════════",
        `[whatsapp] CÓDIGO DE EMPAREJAMIENTO: ${code}`,
        `[whatsapp] Cuenta a vincular: ${PAIRING_PHONE_NUMBER}`,
        "[whatsapp] En el teléfono: WhatsApp > Dispositivos vinculados",
        "[whatsapp] > Vincular con número de teléfono e ingresa el código.",
        "[whatsapp] Compártelo con TI. Si expira, reinicia el servicio para generar otro.",
        "[whatsapp] ═══════════════════════════════════════════════════",
        "",
      ].join("\n")
    );
  } catch (err) {
    // Permitimos reintentar en el siguiente aviso de Baileys.
    pairingCodeRequested = false;
    console.error(
      "[whatsapp] No se pudo obtener el código de emparejamiento:",
      err?.message || err
    );
  }
}

function handleConnectionUpdate(socket, update) {
  const { connection, lastDisconnect, qr } = update;

  if (qr) {
    // Baileys emite `qr` cuando no hay una sesión válida. En lugar de
    // imprimir el QR, pedimos un código de emparejamiento de 8 dígitos.
    connectionStatus = "pairing";
    requestPairingCode(socket).catch((err) => {
      console.error(
        "[whatsapp] Error inesperado al solicitar el código de emparejamiento:",
        err?.message || err
      );
    });
  }

  if (connection === "connecting") {
    connectionStatus = "connecting";
    console.log("[whatsapp] Conectando con WhatsApp...");
  }

  if (connection === "open") {
    connectionStatus = "connected";
    const me = socket.user;
    console.log(
      `[whatsapp] ✅ Conectado como ${me?.name || "desconocido"} (${
        me?.id || "sin id"
      }).`
    );
  }

  if (connection === "close") {
    const statusCode =
      lastDisconnect?.error?.output?.statusCode ??
      lastDisconnect?.error?.statusCode;
    const loggedOut = statusCode === DisconnectReason.loggedOut;

    connectionStatus = "disconnected";
    if (sock === socket) sock = null;

    console.warn(
      `[whatsapp] Conexión cerrada (código ${statusCode ?? "desconocido"}).`
    );

    if (loggedOut) {
      console.error(
        "[whatsapp] El dispositivo fue desvinculado desde el teléfono. " +
          `Borra la sesión de MongoDB (colección "${MONGODB_AUTH_COLLECTION}", documentos con prefijo "${SESSION_ID}:") ` +
          "y reinicia el bot para generar un nuevo código de emparejamiento."
      );
      return;
    }

    scheduleReconnect();
  }
}

async function connectToWhatsApp() {
  if (isConnecting || shuttingDown) return;
  isConnecting = true;

  try {
    const { state, saveCreds } = await useMongoAuthState(
      MONGODB_URI,
      MONGODB_DB,
      MONGODB_AUTH_COLLECTION,
      SESSION_ID
    );

    let version;
    try {
      ({ version } = await fetchLatestBaileysVersion());
    } catch (err) {
      console.warn(
        "[whatsapp] No se pudo consultar la última versión de WhatsApp Web; se usará la de Baileys.",
        err?.message || err
      );
    }

    console.log("[whatsapp] Iniciando socket de Baileys...");

    // Cada socket nuevo puede pedir un código de emparejamiento nuevo.
    pairingCodeRequested = false;

    const socket = makeWASocket({
      ...(version ? { version } : {}),
      auth: state,
      logger,
      browser: Browsers.ubuntu("Chrome"),
      printQRInTerminal: false,
      syncFullHistory: false,
      markOnlineOnConnect: false,
      connectTimeoutMs: 60_000,
      defaultQueryTimeoutMs: 60_000,
      keepAliveIntervalMs: 30_000,
    });

    sock = socket;
    connectionStatus = "connecting";

    socket.ev.on("creds.update", saveCreds);
    socket.ev.on("connection.update", (update) =>
      handleConnectionUpdate(socket, update)
    );
    socket.ev.on("messages.upsert", (upsert) =>
      handleMessagesUpsert(socket, upsert)
    );
  } catch (err) {
    connectionStatus = "disconnected";
    console.error(
      "[whatsapp] No se pudo iniciar el socket:",
      err?.message || err
    );
    scheduleReconnect();
  } finally {
    isConnecting = false;
  }
}

// ── Mensajes entrantes: bienvenida automática ────────────────
async function sendWelcomeMessage(socket, jid) {
  await sendHumanizedText(socket, jid, AUTO_REPLY_TEXT);
}

/**
 * Responde una sola vez por contacto dentro del cooldown configurado.
 * Así el cliente recibe el saludo aunque escriba varios mensajes
 * seguidos, y el bot no se convierte en spam.
 */
function handleMessagesUpsert(socket, upsert) {
  // "notify" = mensajes nuevos. "append" = historial sincronizado.
  if (upsert?.type !== "notify") return;

  for (const msg of upsert.messages ?? []) {
    if (msg?.key?.fromMe) continue;

    const jid = msg?.key?.remoteJid;
    if (!isPrivateChatJid(jid)) continue;
    if (!hasUserContent(msg?.message)) continue;

    // Guardamos la key del último mensaje entrante del cliente para
    // marcarlo como leído antes de enviarle el ticket ("humanización").
    lastIncomingMessageKey.set(jid, msg.key);
    if (lastIncomingMessageKey.size > 500) {
      const oldestJid = lastIncomingMessageKey.keys().next().value;
      if (oldestJid !== undefined) lastIncomingMessageKey.delete(oldestJid);
    }

    if (!AUTO_REPLY_ENABLED) continue;

    const lastSentAt = autoReplySentAt.get(jid) ?? 0;
    if (Date.now() - lastSentAt < AUTO_REPLY_COOLDOWN_MS) continue;

    // Se marca antes de enviar para evitar duplicados si llegan
    // varios mensajes del mismo contacto casi a la vez.
    autoReplySentAt.set(jid, Date.now());

    if (autoReplySentAt.size > 500) {
      const cutoff = Date.now() - AUTO_REPLY_COOLDOWN_MS;
      for (const [key, sentAt] of autoReplySentAt) {
        if (sentAt < cutoff) autoReplySentAt.delete(key);
      }
    }

    const masked = maskPhone(jid.split("@")[0]);

    sendWelcomeMessage(socket, jid)
      .then(() => {
        console.log(`[whatsapp] 👋 Bienvenida enviada a ${masked}.`);
      })
      .catch((err) => {
        console.warn(
          `[whatsapp] No se pudo enviar la bienvenida a ${masked}:`,
          err?.message || err
        );
      });
  }
}

// ── Envío de mensajes ────────────────────────────────────────
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Extrae el primer nombre del saludo "¡Hola Nombre!". */
function extractFirstName(text) {
  const match = String(text).match(/¡?Hola[,\s]+([^!,.\n\r]+)/i);
  if (!match) return "";
  const firstName = match[1].trim().split(/\s+/)[0];
  return firstName.length > 0 && firstName.length <= 40 ? firstName : "";
}

/** Extrae los enlaces únicos del mensaje original. */
function extractLinks(text) {
  const matches = String(text).match(/https?:\/\/[^\s<>"']+/gi) ?? [];
  const cleaned = matches.map((url) => url.replace(/[)\].,;!?]+$/g, ""));
  return [...new Set(cleaned)];
}

/**
 * Divide el mensaje original de tickets en dos partes humanas:
 *  1) saludo/contexto sin enlaces (menos sospechoso para el anti-spam).
 *  2) el enlace de acceso.
 * Devuelve null si el mensaje no contiene enlaces: se envía tal cual.
 *
 * Los mensajes nuevos (lib/ticket-message.ts) ya traen la Parte 1 con
 * el detalle premium de la compra y la Parte 2 empieza en la frase
 * "Aquí tienes tu(s) enlace(s) seguro(s):". En ese caso respetamos el
 * texto tal cual para que coincida con el "Copiar Mensaje Completo".
 */
function splitTicketMessage(text) {
  const links = extractLinks(text);
  if (links.length === 0) return null;

  const linkSection = String(text).match(
    /\n?Aquí tienes (?:tu|tus) enlaces? seguros?:/i
  );
  if (
    linkSection &&
    typeof linkSection.index === "number" &&
    linkSection.index > 0
  ) {
    const greeting = text.slice(0, linkSection.index).trim();
    const linkText = text.slice(linkSection.index).trim();
    if (greeting && linkText) {
      return { greeting, linkText };
    }
  }

  // Fallback para mensajes legados sin el bloque estándar de enlaces.
  const name = extractFirstName(text);
  const greeting = `¡Hola${
    name ? ` ${name}` : ""
  }! Tu pago ha sido confirmado exitosamente. En un momento te envío el enlace seguro para tus entradas.`;
  const linkText =
    links.length === 1
      ? `Aquí tienes tu acceso: ${links[0]}`
      : `Aquí tienes tus accesos:\n${links
          .map((url) => `👉 ${url}`)
          .join("\n")}`;

  return { greeting, linkText };
}

/** Envía un estado de presencia sin romper el envío si falla. */
async function safePresence(socket, state, jid) {
  try {
    await socket.sendPresenceUpdate(state, jid);
  } catch (err) {
    console.warn(
      `[whatsapp] No se pudo marcar '${state}':`,
      err?.message || err
    );
  }
}

/** Marca como leído el último mensaje entrante del cliente (best effort). */
async function markChatAsRead(socket, jid) {
  const key = lastIncomingMessageKey.get(jid);
  if (!key) return;

  try {
    await socket.readMessages([key]);
  } catch (err) {
    console.warn(
      "[whatsapp] No se pudo marcar el chat como leído:",
      err?.message || err
    );
  }
}

async function sendHumanizedText(socket, jid, text, options = {}) {
  // options.split === false: la app ya dividió el mensaje en recibo +
  // enlace. No se vuelve a partir (evita enviar 3 mensajes), pero se
  // mantienen las pausas humanas anti-spam.
  const parts = options.split === false ? null : splitTicketMessage(text);

  try {
    // TAREA 1: abrir el chat como una persona real.
    await markChatAsRead(socket, jid);
    await safePresence(socket, "composing", jid);
    await sleep(HUMAN_COMPOSE_DELAY_MS);
    await safePresence(socket, "paused", jid);
    await sleep(HUMAN_PAUSE_DELAY_MS);

    // Mensajes sin enlaces (bienvenida u otras alertas): flujo simple.
    if (!parts) {
      await safePresence(socket, "composing", jid);
      await sleep(TYPING_DELAY_MS);

      if (options.imageUrl) {
        // Imagen (QR) con el texto como pie de foto.
        return await socket.sendMessage(jid, {
          image: { url: options.imageUrl },
          caption: text,
        });
      }

      return await socket.sendMessage(jid, { text });
    }

    // TAREA 2 — Parte 1: contexto sin enlaces.
    await safePresence(socket, "composing", jid);
    await sleep(HUMAN_COMPOSE_DELAY_MS);
    await socket.sendMessage(jid, { text: parts.greeting });

    // Pausa humana antes de mandar el enlace.
    await sleep(HUMAN_BEFORE_LINK_DELAY_MS);

    // TAREA 2 — Parte 2: enlace de acceso.
    await safePresence(socket, "composing", jid);
    await sleep(HUMAN_COMPOSE_DELAY_MS);
    return await socket.sendMessage(jid, { text: parts.linkText });
  } finally {
    // Siempre limpiamos "escribiendo..." incluso si algo falla.
    await safePresence(socket, "paused", jid);
  }
}

async function sendTextMessage(phone, message, options = {}) {
  if (!sock || connectionStatus !== "connected" || !sock.user) {
    const err = new Error(
      "El bot de WhatsApp no está conectado. Arranca whatsapp-bot y escanea el QR."
    );
    err.code = "BOT_NOT_CONNECTED";
    throw err;
  }

  const normalized = normalizePhone(phone);
  if (!normalized) {
    const err = new Error(
      `Teléfono inválido: "${phone}". Usa el formato internacional, ej. +51987654321.`
    );
    err.code = "INVALID_PHONE";
    throw err;
  }

  const jid = toJid(normalized);
  const result = await sendHumanizedText(sock, jid, message, options);

  return {
    jid,
    phone: normalized,
    id: result?.key?.id ?? null,
  };
}

// ── Servidor HTTP ────────────────────────────────────────────
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "64kb" }));

// ── Health público (monitoreo externo) ───────────────────────
// Se declara ANTES del middleware de token: UptimeRobot, Render y
// cualquier monitor deben recibir 200 mientras el proceso esté vivo.
// Nunca devuelve datos sensibles ni el contenido de los mensajes.
app.get("/health", (_req, res) => {
  const connected = connectionStatus === "connected";

  res.status(200).json({
    status: "ok",
    bot: connectionStatus,
    ok: connected,
    connected,
    account: sock?.user?.name ?? null,
    uptimeSeconds: Math.round(process.uptime()),
  });
});

// Token opcional compartido con Next.js. Protege /send-ticket y el resto
// de rutas; /health ya quedó resuelta arriba y sigue siendo pública.
app.use((req, res, next) => {
  if (!BOT_TOKEN || req.path === "/health") return next();
  if (req.get("x-bot-token") === BOT_TOKEN) return next();
  return res
    .status(401)
    .json({ success: false, error: "No autorizado: token inválido." });
});

app.post("/send-ticket", async (req, res) => {
  const { phone, message, split, imageUrl } = req.body ?? {};

  if (phone === undefined || phone === null || phone === "") {
    return res
      .status(400)
      .json({ success: false, error: "Falta el campo 'phone'." });
  }

  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({
      success: false,
      error: "Falta el campo 'message' o está vacío.",
    });
  }

  if (message.length > MAX_MESSAGE_LENGTH) {
    return res.status(400).json({
      success: false,
      error: `El mensaje supera el límite de ${MAX_MESSAGE_LENGTH} caracteres.`,
    });
  }

  if (connectionStatus !== "connected" || !sock) {
    return res.status(503).json({
      success: false,
      error:
        "El bot de WhatsApp no está conectado. Revisa la terminal del bot y vincula el dispositivo con el código de emparejamiento.",
      status: connectionStatus,
      retryable: true,
    });
  }

  try {
    const result = await sendTextMessage(phone, message.trim(), {
      split: split !== false,
      imageUrl:
        typeof imageUrl === "string" && /^https?:\/\//i.test(imageUrl)
          ? imageUrl
          : undefined,
    });
    console.log(
      `[whatsapp] 📤 Mensaje enviado a ${maskPhone(result.phone)} (id: ${
        result.id || "sin id"
      }).`
    );

    return res.json({
      success: true,
      to: result.phone,
      messageId: result.id,
    });
  } catch (err) {
    const isInvalidPhone = err?.code === "INVALID_PHONE";

    console.error(
      "[whatsapp] Error enviando mensaje:",
      err?.message || err
    );

    return res.status(isInvalidPhone ? 400 : 502).json({
      success: false,
      error: err?.message || "No se pudo enviar el mensaje.",
      retryable: !isInvalidPhone,
    });
  }
});

app.use((_req, res) => {
  res.status(404).json({ success: false, error: "Ruta no encontrada." });
});

app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed" || err?.status === 400) {
    return res
      .status(400)
      .json({ success: false, error: "JSON inválido en el cuerpo de la petición." });
  }

  console.error("[whatsapp] Error inesperado en HTTP:", err?.message || err);
  return res
    .status(500)
    .json({ success: false, error: "Error interno del microservicio." });
});

// ── Arranque y apagado ordenado ──────────────────────────────
const server = app.listen(port, HOST, () => {
  console.log(
    `[whatsapp] HTTP escuchando en http://${HOST}:${port} (POST /send-ticket, GET /health)`
  );
  if (BOT_TOKEN) {
    console.log("[whatsapp] WHATSAPP_BOT_TOKEN activo: se exige el header x-bot-token.");
  }
  if (AUTO_REPLY_ENABLED) {
    console.log(
      "[whatsapp] Respuesta automática de bienvenida activa para mensajes entrantes."
    );
  }
});

server.on("error", (err) => {
  console.error(
    `[whatsapp] No se pudo abrir el puerto ${port}:`,
    err?.message || err
  );
  process.exit(1);
});

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[whatsapp] ${signal} recibido. Cerrando...`);

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  server.close(() => {
    console.log("[whatsapp] Servidor HTTP cerrado.");
    process.exit(0);
  });

  try {
    await sock?.end(undefined);
  } catch {
    // Ignoramos errores al cerrar el socket.
  }

  setTimeout(() => process.exit(0), 3000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("unhandledRejection", (reason) => {
  console.error("[whatsapp] Promesa rechazada sin manejar:", reason);
});

connectToWhatsApp().catch((err) => {
  console.error("[whatsapp] Error fatal al iniciar:", err?.message || err);
  scheduleReconnect();
});
