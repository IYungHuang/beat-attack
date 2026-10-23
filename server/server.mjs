// W9b 區網多人伺服器：同一個埠提供 index.html（靜態檔案）與 WebSocket。
// 啟動：node server/server.mjs（PORT 預設 8000）。規格：docs/construction/w9b-guidance.md。
import http from 'node:http';
import os from 'node:os';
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
  const lobby = createLobby({ ...opts.lobby, onStart: (r) => { r.runner = createRunner(r, { logDir: null, ...opts.runner }).start(); } });
  const statics = createStaticHandler(opts.root || ROOT);
  const httpServer = http.createServer((req, res) => {
    if (req.url === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok ' + lobby.cfgHash); return; } // Fly 健康檢查；附規則版本戳，部署後可確認與網頁同一版
    statics(req, res);
  });
  const wss = new WebSocketServer({ server: httpServer, maxPayload: 4096 });
  wss.on('connection', (ws) => {
    const conn = lobby.connect((m) => ws.send(JSON.stringify(m)));
    ws.on('message', (data) => { if (conn.message(data.toString()) === 'close') ws.close(); });
    ws.on('close', (code) => conn.close(code));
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
  const srv = createServer({ runner: { logDir: LOG_DIR } }); // 只有直接執行（npm run lan）才寫試玩紀錄；測試用 createServer() 預設不寫檔
  srv.wss.on('error', () => {}); // ws 會轉發 http 伺服器的錯誤；由下面統一處理
  srv.httpServer.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `埠 ${port} 已被占用：換一個埠（例如 PORT=8001 npm run lan），或先關掉占用它的程式（常見是 npm run dev）。` : e.message); process.exit(1); });
  srv.listen(port).then((p) => {
    console.log(`[BEAT-ATTACK] 區網多人伺服器已啟動（網頁與 WebSocket 同一個埠 ${p}）`);
    console.log(`  本機：        http://localhost:${p}/`);
    const nets = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal);
    if (!nets.length) console.log('  （沒有偵測到區網位址：請確認已連上 Wi-Fi）');
    nets.forEach((i) => console.log(`  區網（給其他裝置）：http://${i.address}:${p}/`));
    console.log('  手機／平板請開上面的區網網址，主選單按「區網多人對戰」；試玩紀錄寫在 server/logs/。');
  });
}
