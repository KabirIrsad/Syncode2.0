# Gateway: the single entry point of Syncode (Express + http-proxy-middleware).
# It serves the website and forwards API and WebSocket traffic to the three services.
#
# The website source lives in ../client. docker-compose.yml passes that folder to this
# build as the extra build context named "client" (see additional_contexts).

# ---------- Stage 1: build the React website ----------
FROM node:20-alpine AS build
WORKDIR /app
# Baked into the JavaScript bundle at build time (public value, not a secret).
ARG VITE_GOOGLE_CLIENT_ID=
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
COPY --from=client package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY --from=client . .
RUN npm run build

# ---------- Stage 2: the gateway with the built website ----------
FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY server.js ./
COPY --from=build /app/dist ./public
USER node
EXPOSE 8080
CMD ["node", "server.js"]
