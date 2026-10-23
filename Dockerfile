# Beat Attack 線上伺服器（W9b 的 server/server.mjs：房間、對時、權威引擎、WebSocket）。部署到 Fly.io，見 docs/deploy.md。
# 遊戲網頁與音檔由 Cloudflare Pages 提供；這個映像只需要伺服器與引擎（不含 assets/）。
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server ./server
COPY src ./src
COPY charts ./charts
COPY index.html ./
ENV PORT=8080
EXPOSE 8080
CMD ["node", "server/server.mjs"]
