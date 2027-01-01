# AQTA Terminal: image produksi (Next.js standalone, Node 22)
FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 TZ=Asia/Jakarta
RUN addgroup -S aqta && adduser -S aqta -G aqta
COPY --from=build --chown=aqta:aqta /app/.next/standalone ./
COPY --from=build --chown=aqta:aqta /app/.next/static ./.next/static
COPY --from=build --chown=aqta:aqta /app/public ./public
RUN mkdir -p /botcontrol && chown aqta:aqta /botcontrol
USER aqta
EXPOSE 3000
CMD ["node", "server.js"]
