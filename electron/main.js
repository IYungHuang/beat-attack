// Electron 殼：把 dist/pages 靜態站用本機 http 伺服器（127.0.0.1、隨機埠）提供給視窗。
// 不用 file://：音訊／譜面 fetch 與 Range 請求在 file:// 下會失敗。遊戲引擎與規則完全不動。
const { app, BrowserWindow, Menu, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = app.isPackaged ? path.join(process.resourcesPath, 'pages') : path.join(__dirname, '..', 'dist', 'pages');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.woff2': 'font/woff2', '.wasm': 'application/wasm',
};

function startServer() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      let p;
      try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
      if (p.endsWith('/')) p += 'index.html';
      const file = path.normalize(path.join(ROOT, p));
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
      fs.stat(file, (err, st) => {
        if (err || !st.isFile()) { res.writeHead(404).end('not found'); return; }
        const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
        const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
        if (m && (m[1] || m[2])) { // 音訊需要 Range
          let s = m[1] ? +m[1] : Math.max(0, st.size - +m[2]);
          let e = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
          if (s > e || s >= st.size) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }).end(); return; }
          res.writeHead(206, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${s}-${e}/${st.size}`, 'Content-Length': e - s + 1 });
          fs.createReadStream(file, { start: s, end: e }).pipe(res);
        } else {
          res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': st.size });
          fs.createReadStream(file).pipe(res);
        }
      });
    });
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

// 遊戲對拍：不要因視窗被遮住就降低計時器／音訊頻率；允許自動播放音訊並啟用 GPU 合成
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('enable-zero-copy');
app.commandLine.appendSwitch('ignore-gpu-blocklist');

async function createWindow() {
  const srv = await startServer();
  const port = srv.address().port;
  console.log(`[electron] serving on http://127.0.0.1:${port}`);
  const win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 800, minHeight: 500, backgroundColor: '#000',
    title: 'UMBRA PULSE｜蝕脈', autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  win.once('ready-to-show', () => win.show());
  const openSafeExternal = (url) => { if (/^https?:/i.test(url)) shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { openSafeExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(`http://127.0.0.1:${port}/`)) { e.preventDefault(); openSafeExternal(url); } });
  win.on('closed', () => srv.close());
  await win.loadURL(`http://127.0.0.1:${port}/index.html${process.env.BA_QUERY || ''}`);
}

Menu.setApplicationMenu(Menu.buildFromTemplate([
  { label: 'UMBRA PULSE｜蝕脈', submenu: [{ role: 'togglefullscreen', accelerator: 'F11' }, { role: 'reload' }, { role: 'quit' }] },
]));
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
