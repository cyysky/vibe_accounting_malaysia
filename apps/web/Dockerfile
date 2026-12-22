# --- deps ---
FROM node:26-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json* ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
RUN npm install --no-audit --no-fund --workspaces --include-workspace-root


# --- build ---
FROM node:26-alpine AS build
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1
# Public API base baked into the client bundle (e.g. https://accounting.fmcv.my/api)
ARG NEXT_PUBLIC_API_URL=http://localhost:8080/api
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
# next.config.mjs resolves its /vibe/health and /vibe/api/* rewrites from
# API_ORIGIN at build time and bakes the targets into .next/routes-manifest.json,
# so a runtime env var cannot change them. Default matches the compose service.
ARG API_ORIGIN=http://api:3000
ENV API_ORIGIN=$API_ORIGIN
# basePath is baked into .next/routes-manifest.json at build time, so the value
# from infra/.env has to arrive as a build arg. Empty = serve at the domain root.
ARG NEXT_BASE_PATH=
ENV NEXT_BASE_PATH=$NEXT_BASE_PATH
COPY --from=deps /repo/node_modules ./node_modules
COPY package.json package-lock.json* ./
COPY apps ./apps
COPY packages ./packages

# Build shared first so its dist is available for both web transpile and api
RUN npm --workspace packages/shared run build
RUN npm --workspace apps/web run build


# --- prod deps ---
FROM node:26-alpine AS prod-deps
WORKDIR /repo
COPY package.json package-lock.json* ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
RUN npm install --no-audit --no-fund --workspaces --include-workspace-root --omit=dev


# --- run ---
FROM node:26-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000

COPY --from=build /repo/apps/web/.next ./apps/web/.next
COPY --from=build /repo/apps/web/public ./apps/web/public
COPY --from=prod-deps /repo/node_modules ./node_modules
COPY --from=prod-deps /repo/packages ./packages
COPY --from=build /repo/apps/web/package.json ./apps/web/package.json

WORKDIR /app/apps/web
EXPOSE 3000
CMD ["npx", "next", "start", "-p", "3000"]
