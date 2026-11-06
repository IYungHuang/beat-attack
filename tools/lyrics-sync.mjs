// 歌詞對時工具的本機伺服器：邊聽邊按，存成 charts/lyrics/<id>.js。只聽 127.0.0.1，不進正式站。
// 用法：npm run lyrics，開 http://localhost:8010（PORT 可改；BA_LYRICS_DIR 改存檔位置，測試用）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createStaticHandler } from '../server/static.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 8010;
const DIR = process.env.BA_LYRICS_DIR || path.join(root, 'charts/lyrics');
const { parseLrc } = createRequire(import.meta.url)('../src/lyrics.js');
const statics = createStaticHandler(root, { allow: ['assets', 'charts', 'src'] });

const json = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(body)); };
const validId = (id) => /^[\w-]+$/.test(id) && fs.existsSync(path.join(root, 'charts', id + '.js'));
const fileOf = (id) => path.join(DIR, id + '.js');
const writeAtomic = (file, text) => { const tmp = file + '.tmp'; fs.writeFileSync(tmp, text); fs.renameSync(tmp, file); };

function readLrc(id) {
  if (!fs.existsSync(fileOf(id))) return null;
  const m = /String\.raw`([\s\S]*)`/.exec(fs.readFileSync(fileOf(id), 'utf8'));
  return m ? m[1].trim() : null;
}
function saveLrc(id, lrc) {
  fs.mkdirSync(DIR, { recursive: true });
  writeAtomic(fileOf(id), `// 歌詞：由 npm run lyrics 的對時工具存檔。時間是這句開始的秒數，同一秒的第二行是翻譯。\nBA.lyrics[${JSON.stringify(id)}] = String.raw\`\n${lrc.trim()}\n\`;\n`);
  const mf = path.join(DIR, 'manifest.js');
  const old = fs.existsSync(mf) ? fs.readFileSync(mf, 'utf8') : 'BA.lyricsManifest = [];\n';
  const m = /BA\.lyricsManifest = (\[[^\]]*\]);/.exec(old);
  const ids = m ? JSON.parse(m[1].replace(/'/g, '"')) : [];
  if (ids.includes(id)) return;
  ids.push(id);
  const list = `BA.lyricsManifest = [${ids.map((x) => `'${x}'`).join(', ')}];`;
  writeAtomic(mf, m ? old.replace(m[0], list) : old + list + '\n');
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const parts = [];
    req.on('data', (c) => { size += c.length; if (size > 300000) { reject(new Error('too big')); req.destroy(); } else parts.push(c); });
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    req.on('error', reject);
  });
}
async function api(req, res, id) {
  if (!validId(id)) return json(res, 404, { error: '找不到這首曲目' });
  if (req.method === 'GET') return json(res, 200, { lrc: readLrc(id) });
  if (req.method !== 'POST') return json(res, 405, { error: '不支援' });
  // 只收這個頁面送來的存檔：別的網站不能趁工具開著時改檔
  if (req.headers.origin !== `http://localhost:${PORT}` && req.headers.origin !== `http://127.0.0.1:${PORT}`) return json(res, 403, { error: '來源不符' });
  let lrc;
  try { lrc = JSON.parse(await readBody(req)).lrc; } catch (_) { return json(res, 400, { error: '資料格式不對' }); }
  if (typeof lrc !== 'string' || !parseLrc(lrc).length) return json(res, 400, { error: '沒有可存的歌詞' });
  if (/[`\\]|\$\{/.test(lrc)) return json(res, 400, { error: '歌詞不能含有 ` 、\\ 或 ${' });
  saveLrc(id, lrc);
  return json(res, 200, { ok: true, lines: parseLrc(lrc).length });
}
const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0], m = /^\/api\/lyrics\/([^/]+)$/.exec(url);
  if (m) { api(req, res, decodeURIComponent(m[1])).catch(() => json(res, 500, { error: '存檔失敗' })); return; }
  if (url === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(fs.readFileSync(path.join(root, 'tools/lyrics-sync.html'))); return; }
  statics(req, res);
});
server.listen(PORT, '127.0.0.1', () => console.log(`[BEAT-ATTACK] 歌詞對時工具：http://localhost:${PORT}/`));
