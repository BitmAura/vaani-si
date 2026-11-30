# Dockerfile for VANNI SI Voice Gateway (Railway / persistent WebSocket host)
FROM node:20-alpine AS builder

WORKDIR /app
COPY package*.json ./
COPY packages/ ./packages/
COPY apps/voice-gateway/ ./apps/voice-gateway/

RUN npm install --ignore-scripts

# Build workspace packages the gateway imports (dist/ mains)
RUN npm run build --prefix packages/shared --if-present \
 && npm run build --prefix packages/provider-sdk --if-present \
 && npm run build --prefix packages/core --if-present \
 && npm run build --prefix packages/observability --if-present \
 && npm run build --prefix packages/providers --if-present \
 && npm run build --prefix packages/database --if-present \
 && npm run build --prefix packages/agent-core --if-present \
 && npm run build --prefix packages/conversation-engine --if-present \
 && npm run build --prefix packages/voice-engine --if-present \
 && npm run build --prefix apps/voice-gateway --if-present

FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4200

COPY --from=builder /app ./

EXPOSE 4200

CMD ["npm", "run", "start", "--prefix", "apps/voice-gateway"]
