# ==============================================================================
# Multi-stage Dockerfile cho LHU Mini Mart Customer PWA (Next.js Standalone)
# Tối ưu kích thước image (~150MB) & tốc độ tải PageSpeed Mobile >= 80
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /workspace

ARG NEXT_PUBLIC_SITE_URL=https://lhuminimart.id.vn
ARG NEXT_PUBLIC_API_BASE_URL=https://api.lhuminimart.id.vn
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID=""
ARG NEXT_PUBLIC_GA_ID=""
ARG NEXT_PUBLIC_GSC_VERIFICATION=""
ARG NEXT_PUBLIC_ZALO_URL=https://zalo.me
ARG NEXT_PUBLIC_FB_URL=https://m.me

ENV NEXT_TELEMETRY_DISABLED=1 \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_API_BASE_URL=$NEXT_PUBLIC_API_BASE_URL \
    NEXT_PUBLIC_GOOGLE_CLIENT_ID=$NEXT_PUBLIC_GOOGLE_CLIENT_ID \
    NEXT_PUBLIC_GA_ID=$NEXT_PUBLIC_GA_ID \
    NEXT_PUBLIC_GSC_VERIFICATION=$NEXT_PUBLIC_GSC_VERIFICATION \
    NEXT_PUBLIC_ZALO_URL=$NEXT_PUBLIC_ZALO_URL \
    NEXT_PUBLIC_FB_URL=$NEXT_PUBLIC_FB_URL

COPY package.json package-lock.json ./
COPY packages ./packages
COPY apps/customer/package.json ./apps/customer/package.json

RUN npm ci --workspace=@lhu-mini-mart/shared-types \
           --workspace=@lhu-mini-mart/lhu-delivery-engine \
           --workspace=@lhu-mini-mart/api-client \
           --workspace=@lhu-mini-mart/customer \
           --include-workspace-root

COPY apps/customer ./apps/customer

RUN npm run build --workspace=@lhu-mini-mart/customer

# ------------------------------------------------------------------------------
FROM node:22-alpine AS runtime

WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs \
    && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /workspace/apps/customer/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /workspace/apps/customer/.next/static ./apps/customer/.next/static
COPY --from=builder --chown=nextjs:nodejs /workspace/apps/customer/public ./apps/customer/public

USER nextjs

EXPOSE 3000

CMD ["node", "apps/customer/server.js"]
