FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/
RUN npm ci -w backend --ignore-scripts
COPY backend/ backend/
RUN npm run build -w backend && npm prune --omit=dev -w backend --ignore-scripts

FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/backend ./backend
WORKDIR /app/backend
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 4000
CMD ["sh", "-c", "node dist/migrate.js && exec node dist/server.js"]
