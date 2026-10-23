#!/usr/bin/env node
// 產生 Cloudflare Pages 要上傳的靜態網站到 dist/pages（只放遊戲需要的檔案：index.html、src、charts、assets、vendor）。
// 只複製 git 追蹤的檔案（不會把本機的測試輸出、node_modules 帶上去）。
//   BA_SERVER=beat-attack.fly.dev node tools/build-pages.mjs
// BA_SERVER＝線上伺服器（Fly.io）的 host，寫進 <meta name="ba-server">；區網多人畫面預設連它（https 頁面自動用 wss://）。
// 部署步驟見 docs/deploy.md。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist', 'pages');
const server = (process.env.BA_SERVER || '').trim();
if (server && !/^[a-z0-9.-]+(:\d+)?$/i.test(server)) { console.error('BA_SERVER 只能是 host[:port]，例如 beat-attack.fly.dev'); process.exit(2); }

const files = execFileSync('git', ['ls-files', 'index.html', 'src', 'charts', 'assets', 'vendor'], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
fs.rmSync(out, { recursive: true, force: true });
let bytes = 0;
for (const f of files) {
  const src = path.join(root, f), dst = path.join(out, f);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  if (f === 'index.html') {
    const html = fs.readFileSync(src, 'utf8');
    const meta = '<meta name="ba-server" content="">';
    if (!html.includes(meta)) { console.error('index.html 找不到 ba-server meta'); process.exit(1); }
    fs.writeFileSync(dst, html.replace(meta, `<meta name="ba-server" content="${server}">`));
  } else fs.copyFileSync(src, dst);
  const sz = fs.statSync(dst).size;
  if (sz > 25 * 1024 * 1024) { console.error(`${f} 超過 Cloudflare Pages 單檔 25 MB 上限`); process.exit(1); }
  bytes += sz;
}
// 快取：音檔、圖片、模型一天；其餘（html、js、譜面）每次確認新版本，避免網頁與伺服器規則版本不同步
fs.writeFileSync(path.join(out, '_headers'), ['/assets/*', '  Cache-Control: public, max-age=86400', '/*', '  Cache-Control: no-cache', ''].join('\n'));
console.log(`dist/pages：${files.length} 個檔案，${(bytes / 1048576).toFixed(1)} MB；ba-server＝${server || '（空白：與網頁同一台）'}`);
