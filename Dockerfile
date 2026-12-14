FROM node:22-bookworm-slim

WORKDIR /app

# Build tools for native better-sqlite3 module
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

# Install workspace dependencies with layer caching
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/package.json
COPY apps/mcp/package.json apps/mcp/package.json
COPY apps/web/package.json apps/web/package.json

RUN npm ci

# Copy application source
COPY tsconfig.base.json vitest.config.ts ./
COPY scripts ./scripts
COPY packages ./packages
COPY apps ./apps

# Build all workspaces (strict TypeScript typecheck + Next.js production build)
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# Persistent SQLite data directory
RUN mkdir -p /data

ENV NODE_ENV=production
ENV TASKS_DB_PATH=/data/tasks.db
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV MCP_PORT=3001
ENV TASKS_MODE=all

EXPOSE 3000 3001

CMD ["node", "scripts/start.mjs"]
