// W9b 區網多人伺服器：同一個埠提供 index.html（靜態檔案）與 WebSocket。
// 啟動：node server/server.mjs（PORT 預設 8000）。規格：docs/construction/w9b-guidance.md。
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createStaticHandler } from './static.mjs';
import { createLobby } from './rooms.mjs';
import { createRunner } from './runner.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOG_DIR = path.join(ROOT, 'server', 'logs'); // 試玩紀錄（.gitignore）

/** 建立伺服器（不監聽）。測試用 listen(0) 取隨機埠。 */
export function createServer(opts = {}) {
  const lobby = createLobby({ ...opts.lobby, onStart: (r) => { r.runner = createRunner(r, { logDir: LOG_DIR, ...opts.runner }).start(); } });
  const httpServer = http.createServer(createStaticHandler(opts.root || ROOT));
  const wss = new WebSocketServer({ server: httpServer, maxPayload: 4096 });
  wss.on('connection', (ws) => {
    const conn = lobby.connect((m) => ws.send(JSON.stringify(m)));
    ws.on('message', (data) => { if (conn.message(data.toString()) === 'close') ws.close(); });
    ws.on('close', () => conn.close());
    ws.on('error', () => ws.terminate());
  });
  return {
    lobby, httpServer, wss,
    listen(port = 0, host = '0.0.0.0') {
      return new Promise((resolve) => httpServer.listen(port, host, () => resolve(httpServer.address().port)));
    },
    close() {
      if (lobby) lobby.rooms.forEach((r) => r.runner && r.runner.stop());
      wss.clients.forEach((c) => c.terminate());
      return new Promise((resolve) => wss.close(() => httpServer.close(() => resolve())));
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 8000;
  createServer().listen(port).then((p) => console.log(`[BEAT-ATTACK] LAN server at http://localhost:${p}/ (ws on the same port)`));
}
