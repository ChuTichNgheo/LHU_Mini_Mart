# ==============================================================================
# Multi-stage Dockerfile cho LHU Mini Mart Management Portal (React + Vite -> Nginx)
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /workspace

ARG VITE_API_BASE_URL=https://api.lhuminimart.id.vn
ARG VITE_APP_MODE=SANDBOX

ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_APP_MODE=$VITE_APP_MODE

COPY package.json package-lock.json ./
COPY packages ./packages
COPY apps/management/package.json ./apps/management/package.json

RUN npm ci --workspace=@lhu-mini-mart/shared-types \
           --workspace=@lhu-mini-mart/lhu-delivery-engine \
           --workspace=@lhu-mini-mart/api-client \
           --workspace=@lhu-mini-mart/management \
           --include-workspace-root

COPY apps/management ./apps/management

RUN npm run build --workspace=@lhu-mini-mart/management

# ------------------------------------------------------------------------------
FROM nginx:1.27-alpine AS runtime

COPY deploy/nginx/management.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /workspace/apps/management/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
