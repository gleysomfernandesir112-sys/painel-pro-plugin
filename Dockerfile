# Estágio 1: Build do Frontend React (TV FAST PRO)
FROM node:20-alpine AS frontend-builder
WORKDIR /build
COPY frontend/package*.json ./
RUN npm install --legacy-peer-deps
COPY frontend/ ./
RUN npx vite build

# Estágio 2: Servidor Unificado IBOSOL PRO SUITE (Painel PRO + API IBOSOL v2.0)
FROM node:20-alpine
WORKDIR /app

COPY package*.json ./
RUN npm install --omit=dev

COPY server.js ./
COPY src/ ./src/
COPY public/ ./public/

# Copia o build compilado do React para /app/public (preservando api-console.html, app.js e style.css)
COPY --from=frontend-builder /build/dist/ ./public/

RUN mkdir -p /app/data

ENV NODE_ENV=production
ENV PORT=3600
ENV HOST=127.0.0.1

EXPOSE 3600

CMD ["node", "server.js"]
