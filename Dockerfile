FROM node:lts-alpine AS build
WORKDIR /app
RUN apk add --no-cache curl && npm install -g corepack@0.36.0 && corepack enable
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build && pnpm install --frozen-lockfile --prod
ENV NODE_ENV=production
EXPOSE 3000
CMD ["sh", "-c", "node dist/src/db/migrate.js && node dist/src/server.js"]
