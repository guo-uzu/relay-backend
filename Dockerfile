FROM node:lts-alpine AS build
WORKDIR /app
RUN npm install -g corepack@0.36.0 && corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm ci --omited=dev
COPY . .
EXPOSE 3000
CMD ["node", ""]

