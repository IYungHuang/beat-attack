// W1：mp3 對戰曲走 AudioBuffer 播放。新路徑只能在 http 下測（file:// 無法 fetch），所以用本機靜態伺服器。
// 另含 file:// 退路案例（維持 HTMLAudio、零 console.error、warn 一次）。
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchGame, DESKTOP } from './helpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.mp3': 'audio/mpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css' };
// mp3 回應延遲（毫秒）：案例 2 用來確保一定走到晚進場分支（快的機器上抓檔＋解碼可能不到 50 ms）
let mp3DelayMs = 0;
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const f = path.join(root, p === '/' ? 'index.html' : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  const send = () => { res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); };
  if (mp3DelayMs > 0 && path.extname(f) === '.mp3') setTimeout(send, mp3DelayMs); else send();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let g, g2;
try {
  // ---------- http：AudioBuffer 路徑 ----------
  g = await launchGame(DESKTOP, {
    url,
    beforeGoto: (pg) => pg.addInitScript(() => {
      // 這支驗混音播放：tempest 有分軌，載入後拿掉（分軌另由 stem-layers.mjs 驗）
      window.addEventListener('DOMContentLoaded', () => { if (window.BA && BA.charts.tempest) delete BA.charts.tempest.stems; });
      // 記錄每次 start；dur > 10 排除 noiseHit 的 2 秒噪音 buffer
      window.__starts = [];
      window.__stops = 0;
      const st = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (when, pos) {
        window.__starts.push({ when, pos, dur: this.buffer && this.buffer.duration, now: this.context.currentTime });
        return st.apply(this, arguments);
      };
      const sp = AudioBufferSourceNode.prototype.stop;
      AudioBufferSourceNode.prototype.stop = function () {
        if (this.buffer && this.buffer.duration > 10) window.__stops++;
        return sp.apply(this, arguments);
      };
    }),
  });
  const page = g.page;
  const reqs = [];
  page.on('request', (r) => { if (r.url().endsWith('tempest.mp3')) reqs.push(r.url()); });
  await page.waitForSelector('#menu:not([hidden])');
  const longStarts = () => page.evaluate(() => window.__starts.filter((s) => s.dur > 10));
  const setup = () => page.evaluate(() => { if (!profile.loadout.length) profile.loadout = ['FOG']; profile.lastSong = 'tempest'; });

  // 1. 預載後準時起播
  await setup();
  await page.evaluate(() => openBuild());
  await page.evaluate(() => trackCache.p);
  await page.evaluate(() => startMatch('tempest'));
  await page.waitForFunction(() => window.__starts.some((s) => s.dur > 10), null, { timeout: 5000 });
  let r = await page.evaluate(() => {
    const s = window.__starts.filter((x) => x.dur > 10);
    return { n: s.length, s: s[0], songStart, offset: chartById('tempest').offset, el: audio.currentAudioEl, tp: audio.trackPlaying, hasSrc: !!audio.trackSrc };
  });
  assert.equal(r.n, 1, '預載後恰 1 個長 source');
  assert.ok(Math.abs(r.s.when - r.songStart) < 0.005, `準時起播 when=${r.s.when} songStart=${r.songStart}`);
  assert.equal(r.s.pos, r.offset, 'pos === chart.offset');
  assert.equal(r.el, null, '未使用 HTMLAudio');
  assert.equal(r.tp, true); assert.equal(r.hasSrc, true);
  console.log('PASS 預載後準時起播');

  // 3. 暫停繼續仍對齊
  await sleep(1000);
  const before = await page.evaluate(() => ({ n: window.__starts.filter((s) => s.dur > 10).length, ss: songStart, src: (window.__srcRef = audio.trackSrc) && 1 }));
  await page.evaluate(() => pauseGame());
  await page.waitForFunction(() => audio.ctx.state === 'suspended');
  const c0 = await page.evaluate(() => audio.ctx.currentTime);
  await sleep(800);
  const c1 = await page.evaluate(() => audio.ctx.currentTime);
  assert.ok(c1 - c0 < 0.01, 'suspend 期間 ctx 時鐘凍結 ' + (c1 - c0));
  await page.evaluate(() => resumeGame());
  await page.waitForFunction(() => audio.ctx.state === 'running' && state.playing);
  await sleep(300);
  r = await page.evaluate(() => {
    return { n: window.__starts.filter((x) => x.dur > 10).length, ss: songStart, same: audio.trackSrc === window.__srcRef };
  });
  assert.equal(r.n, before.n, '暫停繼續未重建 source');
  assert.equal(r.ss, before.ss, 'songStart 不變');
  assert.ok(r.same, 'trackSrc 同一物件');
  // 對齊不變量（pos + (now - when) == offset + (now - songStart)）與案例 1 的 when/pos 檢查等價；暫停繼續只要 source、songStart 都沒變就維持對齊
  console.log('PASS 暫停繼續後仍對齊');

  // 4. 暫停中直接離開 -> 停止
  await page.evaluate(() => pauseGame());
  await page.evaluate(() => toMenu());
  r = await page.evaluate(() => ({ src: audio.trackSrc, tp: audio.trackPlaying, stops: window.__stops }));
  assert.equal(r.src, null); assert.equal(r.tp, false); assert.ok(r.stops >= 1, 'stop 被呼叫');
  console.log('PASS 暫停中離開對局停止');

  // 5. 重開可再播；mp3 只請求一次
  await page.evaluate(() => startMatch('tempest'));
  await page.waitForFunction(() => window.__starts.filter((s) => s.dur > 10).length === 2, null, { timeout: 5000 });
  r = await page.evaluate(() => ({ src: !!audio.trackSrc, ss: songStart, s: window.__starts.filter((x) => x.dur > 10)[1] }));
  assert.ok(r.src); assert.ok(Math.abs(r.s.when - r.ss) < 0.005, '重開準時起播');
  assert.equal(reqs.length, 1, 'tempest.mp3 只請求一次 (' + reqs.length + ')');
  // 一般離開（未暫停）也停止
  const stops0 = await page.evaluate(() => window.__stops);
  await page.evaluate(() => toMenu());
  r = await page.evaluate(() => ({ src: audio.trackSrc, tp: audio.trackPlaying, stops: window.__stops }));
  assert.equal(r.src, null); assert.equal(r.tp, false); assert.ok(r.stops > stops0);
  console.log('PASS 重開可再播、離開停止、只請求一次');

  // 2. 晚進場（清快取後直接開局；mp3 延遲 800 ms 回應，超過 0.35 秒前導）
  await page.evaluate(() => { trackCache.url = null; trackCache.p = null; trackCache.buf = null; });
  mp3DelayMs = 800;
  const n0 = (await longStarts()).length;
  const tStart = await page.evaluate(() => { startMatch('tempest'); return audio.ctx.currentTime; });
  await page.waitForFunction((n) => window.__starts.filter((s) => s.dur > 10).length > n, n0, { timeout: 8000 });
  r = await page.evaluate(() => ({ s: window.__starts.filter((x) => x.dur > 10).pop(), ss: songStart, off: chartById('tempest').offset, el: audio.currentAudioEl, tp: audio.trackPlaying }));
  assert.ok(Math.abs((r.s.when - r.ss) - (r.s.pos - r.off)) < 0.005, `晚進場拍點正確 when-ss=${r.s.when - r.ss} pos-off=${r.s.pos - r.off}`);
  assert.ok(r.s.when - r.ss > 0.05, '確實走到晚進場分支');
  assert.ok(r.s.when >= tStart, 'when >= 開局時 currentTime');
  assert.equal(r.el, null);
  mp3DelayMs = 0;
  console.log(`PASS 晚進場（延遲 ${(r.s.when - r.ss).toFixed(2)} 秒，拍點正確）`);

  // 6. finish 淡出後停止
  await page.evaluate(() => finish());
  await page.waitForFunction(() => audio.trackSrc === null, null, { timeout: 3000 });
  assert.equal(await page.evaluate(() => audio.trackPlaying), false);
  console.log('PASS finish 淡出停止');

  assert.deepEqual(g.errors, [], 'http errors:\n' + g.errors.join('\n'));
  await g.close(); g = null;

  // ---------- 7. file://：退回 HTMLAudio ----------
  g2 = await launchGame(DESKTOP);
  const warns = [];
  g2.page.on('console', (m) => { if (m.type() === 'warning' && m.text().includes('[track]')) warns.push(m.text()); });
  await g2.page.waitForSelector('#menu:not([hidden])');
  await g2.page.evaluate(() => { if (!profile.loadout.length) profile.loadout = ['FOG']; startMatch('tempest'); });
  await sleep(800);
  await g2.page.evaluate(() => startMatch('tempest')); // 第二局不應再 warn
  await sleep(600);
  r = await g2.page.evaluate(() => ({ el: !!audio.currentAudioEl, src: audio.trackSrc, tp: audio.trackPlaying }));
  assert.ok(r.el, 'file:// 使用 HTMLAudio'); assert.equal(r.src, null); assert.ok(r.tp);
  assert.equal(warns.length, 1, '[track] warn 一次 (' + warns.length + ')');
  assert.deepEqual(g2.errors, [], 'file:// errors:\n' + g2.errors.join('\n'));
  console.log('PASS file:// 退回 HTMLAudio');
  console.log('PASS track-buffer');
} finally {
  if (g) await g.close();
  if (g2) await g2.close();
  server.close();
}
