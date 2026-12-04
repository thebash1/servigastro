# ============================================================================
# ServiGastro API — Dockerfile Multi-Stage (NestJS + Express sobre Node 22)
# KoreLabs S.A.S.
# ============================================================================

FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/api/package.json ./apps/api/

RUN npm install --workspace=@servigastro/shared --workspace=@servigastro/api --no-audit --no-fund

COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

RUN npm run build --workspace=@servigastro/shared \
  && npm run build --workspace=@servigastro/api

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV API_PORT=4000
ENV TZ="America/Bogota"

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 apiuser

COPY package.json ./
COPY --from=builder --chown=apiuser:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=apiuser:nodejs /app/packages/shared/package.json ./packages/shared/
COPY --from=builder --chown=apiuser:nodejs /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder --chown=apiuser:nodejs /app/apps/api/package.json ./apps/api/
COPY --from=builder --chown=apiuser:nodejs /app/apps/api/dist ./apps/api/dist

RUN mkdir -p /app/.data && chown -R apiuser:nodejs /app/.data

USER apiuser
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:4000/api/health || exit 1

CMD ["node", "apps/api/dist/main.js"]
