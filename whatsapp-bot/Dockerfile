# whatsapp-bot/Dockerfile
# Imagen del microservicio de WhatsApp (Baileys) para Render / Docker.
# El proceso escucha en process.env.PORT (Render lo inyecta) o 3001.

FROM node:20-slim

ENV NODE_ENV=production \
    PORT=3001 \
    WHATSAPP_BOT_HOST=0.0.0.0

WORKDIR /app

# Dependencias primero para aprovechar la caché de capas.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Código del bot (.dockerignore excluye node_modules y auth_info_baileys).
COPY . .

# La sesión se guarda en /app/auth_info_baileys. Render Free usa disco
# efímero, así que se pierde en cada reinicio: hay que re-escanear el QR.
RUN mkdir -p /app/auth_info_baileys && chown -R node:node /app

USER node

EXPOSE 3001

CMD ["node", "index.js"]
