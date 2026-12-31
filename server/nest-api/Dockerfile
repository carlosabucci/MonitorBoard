FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma/

RUN npm ci --legacy-peer-deps

COPY . .

RUN npm run build
RUN npm run prisma:generate

# ─── Production stage ─────────────────────────────────────────────────────────
FROM node:20-alpine AS runner

WORKDIR /app

RUN addgroup -g 1001 -S nodejs && adduser -S nestjs -u 1001

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/package*.json ./

RUN chown -R nestjs:nodejs /app
USER nestjs

EXPOSE 3000

ENV NODE_ENV=production

# O build gera `dist/src/main.js`, e não `dist/main.js`: o `tsconfig.build.json`
# inclui `prisma/seed.ts`, então o `rootDir` inferido é a raiz do pacote. Com
# `dist/main` o container morria em `MODULE_NOT_FOUND` no start (auditoria D1).
CMD ["node", "dist/src/main.js"]
