# Build context is the repo root (see docker-compose.yml), so the workspace lockfile
# is available.
FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/
COPY packages/shared/package.json packages/shared/
# Include the root so vitest is installed: `tsc -b` typechecks the test files too.
RUN npm ci -w frontend --include-workspace-root
COPY apps/frontend apps/frontend
RUN npm run build -w frontend

FROM caddy:2-alpine
COPY --from=builder /app/apps/frontend/dist /srv
COPY apps/frontend/Caddyfile /etc/caddy/Caddyfile
EXPOSE 80
