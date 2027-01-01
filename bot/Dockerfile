FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY tsconfig.json ./
COPY tests/_register.mjs tests/_hooks.mjs ./tests/
COPY src ./src
COPY bot ./bot
RUN npm pkg set type=module
RUN mkdir -p /data && chown node:node /data
ENV BOT_DATA=/data NODE_ENV=production
USER node
CMD ["node", "--import", "./tests/_register.mjs", "bot/worker.mjs"]
