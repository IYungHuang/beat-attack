// 靜態檔案處理器（含 Range，MP3／WebM 串流需要）。dev-server 與 W9b 的 server.mjs 共用。
import fs from 'node:fs';
import path from 'node:path';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.webm': 'video/webm',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// opts.allow：只開放這些「最上層項目」（檔名或資料夾名）。沒給＝不限制（開發用 dev-server）。
// 不論有沒有給，任何路徑片段以 . 開頭（.git、.env…）一律 404，且不洩漏它是否存在。
// 正式環境一定要給 allow：否則伺服器原始碼、package.json、試玩紀錄（server/logs）都能被下載（W9b 審查發現）。
export function createStaticHandler(root, opts = {}) {
  const allow = opts.allow ? new Set(opts.allow) : null;
  const notFound = (res) => { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('404 Not Found'); };
  return (req, res) => {
    let reqPath;
    try { reqPath = decodeURIComponent(req.url.split('?')[0]); } catch (_) { reqPath = null; }
    if (reqPath === null || reqPath.includes('\0')) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('400 Bad Request');
      return;
    }
    if (reqPath === '/' || reqPath === '') {
      reqPath = '/index.html';
    }

    const filePath = path.join(root, reqPath);

    // Security check: stay within root
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('403 Forbidden');
      return;
    }

    // 以「正規化後、相對於根目錄」的片段檢查（%2e%2e、/./、重複斜線都已被 path.join 處理掉）
    const segs = path.relative(root, filePath).split(path.sep);
    if (segs.some((s) => s.startsWith('.')) || (allow && !allow.has(segs[0]))) { notFound(res); return; }

    fs.stat(filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        notFound(res);
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const totalSize = stats.size;

      // Handle HTTP Range requests for smooth MP3 / WebM streaming and seeking
      const rangeHeader = req.headers.range;
      if (rangeHeader) {
        const parts = rangeHeader.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : totalSize - 1;

        if (isNaN(start) || start >= totalSize || end >= totalSize || start > end) {
          res.writeHead(416, {
            'Content-Range': `bytes */${totalSize}`,
            'Content-Type': 'text/plain',
          });
          res.end('416 Requested Range Not Satisfiable');
          return;
        }

        const chunkSize = end - start + 1;
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunkSize,
          'Content-Type': contentType,
          'Cache-Control': 'no-cache',
        });

        const stream = fs.createReadStream(filePath, { start, end });
        stream.on('error', () => {
          try { res.destroy(); } catch (_) {}
        });
        req.on('close', () => {
          stream.destroy();
        });
        stream.pipe(res);
      } else {
        res.writeHead(200, {
          'Content-Length': totalSize,
          'Content-Type': contentType,
          'Accept-Ranges': 'bytes',
          'Cache-Control': 'no-cache',
        });

        const stream = fs.createReadStream(filePath);
        stream.on('error', () => {
          try { res.destroy(); } catch (_) {}
        });
        req.on('close', () => {
          stream.destroy();
        });
        stream.pipe(res);
      }
    });
  };
}
