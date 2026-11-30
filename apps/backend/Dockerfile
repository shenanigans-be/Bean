# Build context is the repo root (see docker-compose.yml), so the workspace lockfile
# is available.
FROM node:22-bookworm-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/
COPY packages/shared/package.json packages/shared/
RUN npm ci -w backend -w @beansprout/shared
COPY packages/shared/tsconfig.json packages/shared/tsconfig.build.json packages/shared/
COPY packages/shared/src packages/shared/src
RUN npm run build -w @beansprout/shared
COPY apps/backend/tsconfig.json apps/backend/tsconfig.build.json apps/backend/
COPY apps/backend/src apps/backend/src
RUN npm run build -w backend
RUN npm prune --omit=dev -w backend -w @beansprout/shared \
    && mkdir -p node_modules apps/backend/node_modules

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/backend/node_modules ./apps/backend/node_modules
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist
COPY apps/backend/package.json ./apps/backend/
# node_modules/@beansprout/shared is a symlink to packages/shared.
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist

# DATABASE_URL must be set (see docker-compose.yml).
EXPOSE 3001

WORKDIR /app/apps/backend
CMD ["node", "dist/index.js"]
