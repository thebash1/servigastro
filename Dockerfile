# ============================================================================
# ServiGastro SaaS - Dockerfile Multi-Stage (Next.js 15 Standalone + Node 22)
# JKA Devs S.A.S. - Aguachica, Cesar, Colombia
# ============================================================================

# ----------------------------------------------------------------------------
# Stage 1: deps - Instalación reproducible de dependencias
# ----------------------------------------------------------------------------
FROM node:22-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then \
      npm ci --no-audit --no-fund; \
    else \
      npm install --no-audit --no-fund; \
    fi

# ----------------------------------------------------------------------------
# Stage 2: builder - Compilación de Next.js en modo standalone
# ----------------------------------------------------------------------------
FROM node:22-alpine AS builder
WORKDIR /app

ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV DOCKER_BUILD=true

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Garantiza que el directorio public exista aunque aún no tenga archivos estáticos
RUN mkdir -p /app/public && npm run build

# ----------------------------------------------------------------------------
# Stage 3: runner - Imagen mínima de producción con usuario no-root
# ----------------------------------------------------------------------------
FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV TZ="America/Bogota"

RUN addgroup --system --gid 1001 nodejs \
  && adduser --system --uid 1001 nextjs

# Artefactos standalone de Next.js + activos estáticos
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# Directorio escribible para persistencia local de respaldo si aplica
RUN mkdir -p /app/.servigastro-data && chown -R nextjs:nodejs /app/.servigastro-data

USER nextjs

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server.js"]
