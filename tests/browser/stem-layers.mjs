// W7 分軌疊層：各軌同時起播、底層一直響、疊層跟著計量開關、不疊合成層；載入失敗或長度不一致退回完整混音；file:// 與手機不用分軌。
// 用法：node tests/browser/stem-layers.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchGame, DESKTOP, MOBILE, T } from './helpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json', '.mp3': 'audio/mpeg', '.css': 'text/css', '.wav': 'audio/wav', '.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
// 記憶體內的測試音：正弦波，秒數與音高由網址決定
function wav(sec, hz) {
  const rate = 22050, n = Math.floor(rate * sec), out = Buffer.alloc(44 + n * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + n * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24); out.writeUInt32LE(rate * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) out.writeInt16LE(Math.round(Math.sin(2 * Math.PI * hz * i / rate) * 12000), 44 + i * 2);
  return out;
}
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'), p = decodeURIComponent(u.pathname);
  const m = p.match(/^\/teststem\/(\d+)-(\d+)\.wav$/);
  if (m) { res.writeHead(200, { 'content-type': 'audio/wav' }); res.end(wav(+m[1], +m[2])); return; }
  const f = path.join(root, p === '/' ? 'index.html' : p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;
const GOOD = { base: ['/teststem/40-110.wav', '/teststem/40-220.wav'], layers: ['/teststem/40-440.wav', '/teststem/40-880.wav', '/teststem/40-1320.wav'] };

const record = (pg) => pg.addInitScript(() => {
  window.__starts = [];
  const st = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when, pos) { if (this.buffer && this.buffer.duration > 10) window.__starts.push({ when, pos, dur: this.buffer.duration }); return st.apply(this, arguments); };
});
const begin = (page, stems) => page.evaluate((stems) => {
  BA.charts.tempest.stems = stems;
  profile.loadout = ['FOG'];
  profile.novaLevel = 'hard'; // 這支大部分驗計量與增益的直接關係；音樂水位另外測
  startMatch('tempest');
}, stems);
const stopRun = (page) => page.evaluate(() => { stopAll(); toMenu(); window.__starts.length = 0; });
const inGame = (page) => page.waitForFunction(() => state.mode === 'song' && state.running && audio.ctx.currentTime > songStart, null, { timeout: T(15000) });

let g;
try {
  g = await launchGame(DESKTOP, { url, beforeGoto: record });
  const { page, errors } = g;
  const notFound = [];
  page.on('response', (r) => { if (r.status() === 404) notFound.push(new URL(r.url()).pathname); });
  await page.waitForSelector('#menu:not([hidden])');

  // 起播：五軌同一個 when／pos，整首混音沒有播
  await begin(page, GOOD);
  await inGame(page);
  await page.waitForFunction(() => audio.stemSrcs.length === 5, null, { timeout: T(15000) });
  let s = await page.evaluate(() => ({ starts: window.__starts, gains: audio.stemGains.length, mode: audio.stemMode, trackSrc: !!audio.trackSrc, playing: audio.trackPlaying, values: audio.stemGains.map((g) => g.gain.value) }));
  assert.equal(s.starts.length, 5, `五軌都起播：${JSON.stringify(s.starts)}`);
  assert.ok(s.starts.every((x) => x.when === s.starts[0].when && x.pos === s.starts[0].pos), `同時起播：${JSON.stringify(s.starts)}`);
  assert.equal(s.gains, 3); assert.equal(s.mode, true); assert.equal(s.trackSrc, false, '不播混音'); assert.equal(s.playing, true, '不冒合成鼓');
  assert.deepEqual(s.values, [0, 0, 0], '開局疊層靜音');

  // 量每一軌實際的音量：開局只有底層有聲
  await page.evaluate(() => {
    window.__rms = (node) => { const a = audio.ctx.createAnalyser(); a.fftSize = 2048; node.connect(a); return () => { const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((t, v) => t + v * v, 0) / d.length); }; };
    window.__lv = audio.stemGains.map((g) => window.__rms(g));
    window.__bus = window.__rms(audio.trackGain);
  });
  const levels = () => page.evaluate(() => ({ layers: window.__lv.map((f) => f()), bus: window.__bus() }));
  await page.waitForTimeout(T(300));
  let lv = await levels();
  assert.ok(lv.bus > 0.01, `底層有聲：${lv.bus}`);
  assert.ok(lv.layers.every((v) => v < 0.001), `疊層靜音：${lv.layers}`);

  // 計量到第 2 層：只開前兩條；第 3 條不開
  const setMeter = (m) => page.evaluate((m) => { ME().layerMeter = m; syncLayers(); return audio.layerOn.slice(); }, m);
  const on = await setMeter(BA_THR(1));
  assert.deepEqual(on, [true, true, false, false, false]);
  await page.waitForFunction(() => audio.stemGains[0].gain.value > 0.9 && audio.stemGains[1].gain.value > 0.9, null, { timeout: T(4000) });
  await page.waitForTimeout(T(100));
  lv = await levels();
  assert.ok(lv.layers[0] > 0.01 && lv.layers[1] > 0.01, `開的層有聲：${lv.layers}`);
  assert.ok(lv.layers[2] < 0.001, `沒開的層靜音：${lv.layers}`);

  // 計量到最高：只有 3 條疊層，第 4、5 層不會出錯
  await setMeter(BA_THR(4));
  await page.waitForFunction(() => audio.stemGains[2].gain.value > 0.9, null, { timeout: T(4000) });
  // 失誤退層：抽回
  await setMeter(0);
  await page.waitForFunction(() => audio.stemGains.every((g) => g.gain.value < 0.01), null, { timeout: T(4000) });

  // 不排合成層：有分軌時 playLayers 不建立任何節點
  const synth = await page.evaluate(() => { let n = 0; const c = audio.ctx.createOscillator; audio.ctx.createOscillator = function () { n++; return c.apply(this, arguments); }; playLayers(0, audio.ctx.currentTime + 1); audio.ctx.createOscillator = c; return n; });
  assert.equal(synth, 0, '不疊合成層');

  // 離開對局：全部停掉；再開一局（用快取）還是同時起播，開局靜音
  await stopRun(page);
  s = await page.evaluate(() => ({ srcs: audio.stemSrcs.length, gains: audio.stemGains.length, mode: audio.stemMode, gain: !!audio.trackGain, on: audio.layerOn.some(Boolean) }));
  assert.deepEqual(s, { srcs: 0, gains: 0, mode: false, gain: false, on: false });
  await begin(page, GOOD);
  await page.waitForFunction(() => audio.stemSrcs.length === 5, null, { timeout: T(15000) });
  s = await page.evaluate(() => ({ starts: window.__starts, values: audio.stemGains.map((g) => g.gain.value) }));
  assert.equal(s.starts.length, 5); assert.deepEqual(s.values, [0, 0, 0]);
  await stopRun(page);

  // 漸進曲線：開局兩條都有聲但很小；一階一階變大；回到第 0 層而不是靜音
  await begin(page, { base: ['/teststem/40-110.wav'], layers: ['/teststem/40-440.wav', '/teststem/40-1320.wav'], curves: ['backing', 'vocal'] });
  await page.waitForFunction(() => audio.stemSrcs.length === 3, null, { timeout: T(15000) });
  await inGame(page);
  const P = () => page.evaluate(() => ({ g: audio.stemGains.map((x) => +x.gain.value.toFixed(3)), f: audio.stemFilters.map((x) => Math.round(x.frequency.value)), lv: audio.stemLevel }));
  s = await P();
  assert.equal(s.lv, 0);
  assert.deepEqual(s.g, [0.708, 0.05], `第 0 層：-3 dB／-26 dB：${s.g}`);
  assert.deepEqual(s.f, [20000, 20000], '不濾波');
  await page.evaluate(() => {
    window.__rms = (node) => { const a = audio.ctx.createAnalyser(); a.fftSize = 2048; node.connect(a); return () => { const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((t, v) => t + v * v, 0) / d.length); }; };
    window.__v = window.__rms(audio.stemGains[1]);
  });
  await page.waitForTimeout(T(300));
  const v0 = await page.evaluate(() => window.__v());
  assert.ok(v0 > 0.001, `人聲不是全無：${v0}`);
  const toLevel = async (i, g, f) => {
    await page.evaluate((m) => { ME().layerMeter = m; syncLayers(); }, i ? BA_THR(i - 1) : 0);
    await page.waitForFunction(([g, f]) => Math.abs(audio.stemGains[1].gain.value - g) < 0.01 && Math.abs(audio.stemFilters[1].frequency.value - f) < f * 0.02, [g, f], { timeout: T(5000) });
  };
  await toLevel(2, 0.2, 20000);
  await page.waitForFunction(() => audio.stemGains[0].gain.value > 0.99, null, { timeout: T(4000) }); // 伴奏第 2 層全開
  s = await P(); assert.equal(s.lv, 2);
  await page.waitForTimeout(T(100));
  const v2 = await page.evaluate(() => window.__v());
  assert.ok(v2 > v0 * 2, `音量真的變大：${v0} → ${v2}`);
  await toLevel(5, 1, 20000);
  await page.evaluate(() => { ME().layerMeter = 0; syncLayers(); });
  await page.waitForFunction(() => audio.stemLevel === 0 && Math.abs(audio.stemGains[1].gain.value - 0.05) < 0.01, null, { timeout: T(4000) });
  await stopRun(page);
  s = await page.evaluate(() => ({ f: audio.stemFilters.length, c: audio.stemCurves.length }));
  assert.deepEqual(s, { f: 0, c: 0 }, '停止後清乾淨');

  // 音樂水位：簡單、普通看最近表現，層燈跟著音樂，規則計量不動
  await page.evaluate((stems) => { BA.charts.tempest.stems = stems; profile.novaLevel = 'normal'; startMatch('tempest'); }, { base: ['/teststem/40-110.wav'], layers: ['/teststem/40-440.wav', '/teststem/40-1320.wav'], curves: ['backing', 'vocal'] });
  await page.waitForFunction(() => audio.stemSrcs.length === 3, null, { timeout: T(15000) });
  await inGame(page);
  const W = () => page.evaluate(() => ({ nova: state.novaLevel, on: musicWaterActive(), lv: audio.stemLevel, v: audio.water.sides[0].v, pips: document.querySelectorAll('#pips .pip.on').length, meter: ME().layerMeter, fill: parseFloat(document.querySelector('#layerMeter i').style.width) }));
  let w = await W();
  assert.equal(w.nova, 'normal'); assert.equal(w.on, true); assert.equal(w.lv, 0);
  await page.evaluate(() => { ME().hits += 4; musicWaterTick(); });
  await page.waitForFunction(() => audio.stemLevel === 2, null, { timeout: T(3000) });
  w = await W();
  assert.equal(w.pips, 2, `層燈跟著音樂：${JSON.stringify(w)}`);
  assert.ok(w.meter < 4, `規則計量沒有被改：${w.meter}`);
  assert.ok(w.fill > 0 && w.fill <= 100, `計量條看水位：${w.fill}`);
  // 規則計量掉到 0，音樂不會跟著掉
  await page.evaluate(() => { ME().layerMeter = 0; syncLayers(); });
  assert.equal((await W()).lv, 2, '失誤退計量不影響音樂');
  // 失誤只讓水位下降一點
  const before = (await W()).v;
  await page.evaluate(() => { ME().misses += 1; musicWaterTick(); });
  const after = (await W()).v;
  assert.ok(after < before && before - after < 1, `失誤扣一點：${before} → ${after}`);
  await stopRun(page);
  assert.equal(await page.evaluate(() => audio.water.sides[0].v), 0, '離開對局水位歸零');

  // 困難：照舊看規則計量，燈和音樂都同步
  await page.evaluate((stems) => { BA.charts.tempest.stems = stems; profile.novaLevel = 'hard'; startMatch('tempest'); }, { base: ['/teststem/40-110.wav'], layers: ['/teststem/40-440.wav', '/teststem/40-1320.wav'], curves: ['backing', 'vocal'] });
  await page.waitForFunction(() => audio.stemSrcs.length === 3, null, { timeout: T(15000) });
  await inGame(page);
  w = await W(); assert.equal(w.on, false);
  await page.evaluate(() => { ME().layerMeter = 6; syncLayers(); });
  w = await W(); assert.equal(w.lv, 3); assert.equal(w.pips, 3);
  await page.evaluate(() => { ME().hits += 20; musicWaterTick(); });
  assert.equal((await W()).lv, 3, '困難不看水位');
  await stopRun(page);

  // 其中一軌 404：退回完整混音，不是沒聲音
  await begin(page, { base: ['/teststem/40-110.wav'], layers: ['/teststem/missing.wav'] });
  await page.waitForFunction(() => !!audio.trackSrc, null, { timeout: T(20000) });
  s = await page.evaluate(() => ({ mode: audio.stemMode, srcs: audio.stemSrcs.length }));
  assert.deepEqual(s, { mode: false, srcs: 0 }, '404 退回混音');
  await stopRun(page);

  // 各軌長度差太多：同樣退回混音
  await begin(page, { base: ['/teststem/40-110.wav'], layers: ['/teststem/30-440.wav'] });
  await page.waitForFunction(() => !!audio.trackSrc, null, { timeout: T(20000) });
  assert.equal(await page.evaluate(() => audio.stemMode), false, '長度不一致退回混音');
  await stopRun(page);

  // 沒有 stems 的曲目：和以前一樣
  await page.evaluate(() => { delete BA.charts.tempest.stems; });
  await begin(page, undefined);
  await page.waitForFunction(() => !!audio.trackSrc, null, { timeout: T(20000) });
  s = await page.evaluate(() => ({ mode: audio.stemMode, srcs: audio.stemSrcs.length }));
  assert.deepEqual(s, { mode: false, srcs: 0 });
  await stopRun(page);
  console.log('404：', notFound);
  assert.deepEqual(notFound.filter((p) => p !== '/teststem/missing.wav' && p !== '/favicon.ico'), [], '只有故意製造的 404');
  assert.deepEqual(errors.filter((e) => !e.includes('status of 404')), [], `page errors:\n${errors.join('\n')}`);
} finally { if (g) await g.close(); }

// 桌機把視窗拉窄：還是播分軌（只有觸控手機才退回混音）
const n = await launchGame({ width: 600, height: 800 }, { url, beforeGoto: record });
try {
  await n.page.waitForSelector('#menu:not([hidden])');
  await begin(n.page, GOOD);
  await n.page.waitForFunction(() => audio.stemSrcs.length === 5, null, { timeout: T(20000) });
  assert.equal(await n.page.evaluate(() => audio.stemMode), true, '窄視窗照樣播分軌');
} finally { await n.close(); }

// 手機：不抓分軌，播混音
const m = await launchGame(MOBILE, { url, beforeGoto: record, contextOptions: { hasTouch: true, isMobile: true } });
try {
  const reqs = [];
  m.page.on('request', (r) => { if (r.url().includes('/teststem/')) reqs.push(r.url()); });
  await m.page.waitForSelector('#menu:not([hidden])');
  await begin(m.page, GOOD);
  await m.page.waitForFunction(() => !!audio.trackSrc, null, { timeout: T(30000) });
  assert.equal(await m.page.evaluate(() => audio.stemMode), false);
  assert.equal(reqs.length, 0, `手機沒有下載分軌：${reqs}`);
} finally { await m.close(); }

// file://：不抓分軌，走 HTMLAudio
const f = await launchGame(DESKTOP);
try {
  await f.page.waitForSelector('#menu:not([hidden])');
  await f.page.evaluate((stems) => { BA.charts.tempest.stems = stems; profile.loadout = ['FOG']; startMatch('tempest'); }, GOOD);
  await f.page.waitForFunction(() => state.mode === 'song' && state.running && !!audio.currentAudioEl, null, { timeout: T(20000) });
  assert.equal(await f.page.evaluate(() => audio.stemMode), false);
  assert.deepEqual(f.errors, [], `file errors:\n${f.errors.join('\n')}`);
} finally { await f.close(); }
server.close();
console.log('PASS stem-layers: 各軌同時起播、疊層跟著計量開關、不疊合成層；失敗退回混音；手機與 file:// 不用分軌');

function BA_THR(i) { return [2, 4, 6, 9, 13][i]; }
