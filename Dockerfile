FROM node:22-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY libs ./libs

RUN npm ci

COPY tsconfig.json ./
COPY src ./src

RUN npm run build

FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV TZ=America/Sao_Paulo

RUN apk add --no-cache tzdata curl ffmpeg

COPY package.json package-lock.json ./
COPY libs ./libs

RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY infra/pg/migrations ./infra/pg/migrations

EXPOSE 3031

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://localhost:${PORT:-3031}/api/health || exit 1

CMD ["node", "dist/index.js"]
