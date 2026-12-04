# ============================================================================
# ServiGastro Web — Dockerfile Multi-Stage (Vite + React 19 -> Nginx Alpine)
# KoreLabs S.A.S.
# ============================================================================

FROM node:22-alpine AS builder
WORKDIR /app

ARG VITE_API_URL=""
ENV VITE_API_URL=${VITE_API_URL}

COPY package.json package-lock.json* ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/web/package.json ./apps/web/

RUN npm install --workspace=@servigastro/shared --workspace=@servigastro/web --no-audit --no-fund

COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

RUN npm run build --workspace=@servigastro/shared \
  && npm run build --workspace=@servigastro/web

FROM nginx:1.27-alpine AS runner
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/ || exit 1
