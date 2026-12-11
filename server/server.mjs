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
import { guardDefaults, lobbyDefaults, clientIp, createConnGuard, createBucket, makeSender, safeMessage, originAllowed } from './guard.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOG_DIR = path.join(ROOT, 'server', 'logs'); // 試玩紀錄（.gitignore）
// 靜態檔案只開放遊戲本身需要的東西；server/、docs/、tests/、tools/、package.json、Dockerfile、.git 都不能被下載。
export const STATIC_ALLOW = ['index.html', 'src', 'charts', 'assets', 'vendor'];
/** 試玩紀錄資料夾：BA_LOG_DIR 明確指定（空字串＝不寫）優先；正式環境（NODE_ENV=production，Dockerfile 已設）預設不寫；其餘（區網試玩）寫 server/logs。 */
export function defaultLogDir(env = process.env) {
  if (env.BA_LOG_DIR !== undefined) return env.BA_LOG_DIR || null;
  return env.NODE_ENV === 'production' ? null : LOG_DIR;
}

/**
 * 建立伺服器（不監聽）。測試用 listen(0) 取隨機埠。
 * opts.guard：連線層抗濫用設定（見 guard.guardDefaults，這裡的預設是寬鬆的區網值）；opts.lobby：房間層（見 guard.lobbyDefaults）。
 * 直接執行時由環境變數決定（正式環境收緊）；測試用 createServer() 不讀環境變數，行為固定。
 */
export function createServer(opts = {}) {
  const G = { ...guardDefaults({}), ...opts.guard };
  const connGuard = createConnGuard({ maxConn: G.maxConn, maxPerIp: G.maxPerIp });
  const lobby = createLobby({ ...opts.lobby, onStart: (r) => { r.runner = createRunner(r, { logDir: null, ...opts.runner }).start(); } });
  const statics = createStaticHandler(opts.root || ROOT, { allow: opts.staticAllow || STATIC_ALLOW });
  const httpServer = http.createServer((req, res) => {
    if (req.url === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain' }); res.end('ok ' + lobby.cfgHash); return; } // Fly 健康檢查；附規則版本戳，部署後可確認與網頁同一版
    statics(req, res);
  });
  const wss = new WebSocketServer({
    server: httpServer, maxPayload: 4096,
    verifyClient: (info) => originAllowed(info.origin, G.allowedOrigins), // 設了 BA_ALLOWED_ORIGINS 才檢查（區網預設不檢查）
  });
  wss.on('connection', (ws, req) => {
    const ip = clientIp(req, { trustFly: G.trustFly });
    const release = connGuard.admit(ip);
    if (!release) { ws.close(1013, 'busy'); return; } // 連線總數或同一 IP 的連線太多
    const bucket = createBucket(G.msgBucket);
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    const conn = lobby.connect(makeSender(ws, { maxBuffered: G.maxBuffered }), { ip });
    ws.on('message', (data) => {
      if (!bucket.take()) { ws.close(1008, 'rate'); return; } // 訊息太快：斷線
      safeMessage(conn, ws, data);
    });
    ws.on('close', (code) => { release(); conn.close(code); });
    ws.on('error', () => ws.terminate());
  });
  // 心跳：兩輪都沒回 pong 的連線（半開、對方已消失）直接清掉，不然座位與房間會一直被占著
  const beat = setInterval(() => {
    wss.clients.forEach((ws) => { if (ws.isAlive === false) { ws.terminate(); return; } ws.isAlive = false; try { ws.ping(); } catch (_) { /* 連線已死 */ } });
  }, G.heartbeatMs);
  if (beat.unref) beat.unref();
  return {
    lobby, httpServer, wss, connGuard,
    listen(port = 0, host = '0.0.0.0') {
      return new Promise((resolve) => httpServer.listen(port, host, () => resolve(httpServer.address().port)));
    },
    close() {
      clearInterval(beat);
      if (lobby) lobby.rooms.forEach((r) => r.runner && r.runner.stop());
      wss.clients.forEach((c) => c.terminate());
      return new Promise((resolve) => wss.close(() => httpServer.close(() => resolve())));
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 8000;
  const srv = createServer({ runner: { logDir: defaultLogDir() }, guard: guardDefaults(), lobby: lobbyDefaults() }); // 只有直接執行才可能寫試玩紀錄（區網試玩預設寫；正式環境預設不寫）；測試用 createServer() 預設不寫檔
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
