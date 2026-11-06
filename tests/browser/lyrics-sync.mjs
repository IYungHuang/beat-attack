// 歌詞對時工具：邊聽邊按、復原、微調、套用重複段落、插入、貼上、存檔格式與遊戲相容、接回進度；伺服器拒絕壞資料與外站存檔；不動專案裡的真檔案。
// 用法：node tests/browser/lyrics-sync.mjs（BA_OUT_DIR 指定時輸出截圖）
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { launchOptions, T } from './helpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { parseLrc } = createRequire(import.meta.url)('../../src/lyrics.js');
const OUT = process.env.BA_OUT_DIR, PORT = 8123, BASE = `http://localhost:${PORT}`;
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ba-lyrics-'));
fs.writeFileSync(path.join(DIR, 'manifest.js'), "// 測試\nBA.lyricsManifest = [];\n");
const realManifest = fs.readFileSync(path.join(root, 'charts/lyrics/manifest.js'), 'utf8');
const srv = spawn(process.execPath, ['tools/lyrics-sync.mjs'], { cwd: root, env: { ...process.env, PORT: String(PORT), BA_LYRICS_DIR: DIR }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise((res, rej) => { srv.stdout.once('data', res); srv.once('exit', () => rej(new Error('工具伺服器沒有啟動'))); });
const post = (id, body, origin = BASE) => fetch(`${BASE}/api/lyrics/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const browser = await chromium.launch(launchOptions());
try {
  // 伺服器：拒絕壞資料與外站
  const good = { lrc: '[00:01.00]a' };
  assert.equal((await post('haneul', good, 'https://evil.example')).status, 403, '外站不能存檔');
  assert.equal((await post('haneul', good, null)).status, 403, '沒有來源不能存檔');
  assert.equal((await post('nope', good)).status, 404, '不存在的曲目');
  assert.equal((await post('..%2F..%2Fx', good)).status, 404, '路徑穿越');
  assert.equal((await post('haneul', { lrc: 'no time' })).status, 400, '沒有時間的內容');
  assert.equal((await post('haneul', '{bad')).status, 400, '壞 JSON');
  for (const lrc of ['[00:01.00]a`b', '[00:01.00]${x}', '[00:01.00]a\\b']) assert.equal((await post('haneul', { lrc })).status, 400, `會弄壞檔案的字元：${lrc}`);
  assert.deepEqual(fs.readdirSync(DIR), ['manifest.js'], '被拒絕時沒有寫檔');
  assert.equal((await fetch(`${BASE}/package.json`)).status, 404, '只開放遊戲資料');

  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // 沒有歌詞的曲目：貼上才開始
  await page.goto(`${BASE}/?song=haneul`);
  await page.waitForFunction(() => st.id === 'haneul' && audio.readyState >= 1, null, { timeout: T(8000) });
  assert.equal(await page.locator('#rows tr').count(), 0);
  assert.match(await page.textContent('#msg'), /還沒有歌詞/);

  // 貼上：略過段落標記；翻譯行數不對要擋
  await page.click('#pasteBtn');
  await page.fill('#pasteLyrics', '[Verse]\nA 句\nB 句\nC 句\n\n[Chorus]\nA 句\nB 句\nC 句\nD 句');
  await page.fill('#pasteTr', '只有一行');
  await page.click('#pasteOk');
  assert.match(await page.textContent('#msg'), /行數要相同/);
  await page.fill('#pasteTr', '甲\n乙\n丙\n甲\n乙\n丙\n丁');
  await page.click('#pasteOk');
  assert.equal(await page.locator('#rows tr').count(), 7);
  assert.equal(await page.textContent('#fNow'), 'A 句');

  // 還沒標完不能存
  await page.click('#save');
  assert.match(await page.textContent('#msg'), /還不能存/);
  assert.deepEqual(fs.readdirSync(DIR), ['manifest.js']);

  // 空白鍵：記下播放時間，跳下一句；Enter 播放
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !audio.paused && audio.currentTime > 0.3, null, { timeout: T(8000) });
  assert.match(await page.textContent('#play'), /暫停/);
  await page.keyboard.press('Space');
  let s = await page.evaluate(() => ({ t: st.lines[0].t, mark: st.lines[0].mark, cur: st.cur, now: audio.currentTime }));
  assert.ok(s.t > 0.3 && s.t <= s.now + 0.01, `時間取自播放位置：${s.t} / ${s.now}`);
  assert.equal(s.mark, 'ok'); assert.equal(s.cur, 1);
  assert.equal(await page.textContent('#fNow'), 'B 句');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => audio.paused);

  // Backspace 復原
  await page.keyboard.press('Backspace');
  s = await page.evaluate(() => ({ t: st.lines[0].t, cur: st.cur }));
  assert.deepEqual(s, { t: null, cur: 0 });

  // 用固定時間標前段：暫停時跳到指定位置再按空白
  const markAt = async (t) => { await page.evaluate((t) => { audio.currentTime = t; }, t); await page.waitForFunction((t) => Math.abs(audio.currentTime - t) < 0.01 && !audio.seeking, t); await page.keyboard.press('Space'); };
  await markAt(10); await markAt(13); await markAt(17.5);
  // 重複段落：標好第二次的第一句，按 F 照間隔填，遇到不同的句子就停
  await markAt(40);
  await page.keyboard.press('f');
  s = await page.evaluate(() => st.lines.map((l) => [l.t, l.mark]));
  assert.deepEqual(s.slice(3), [[40, 'ok'], [43, 'fill'], [47.5, 'fill'], [null, '']]);
  assert.match(await page.textContent('#msg'), /套用後面 2 句/);
  if (OUT) await page.screenshot({ path: `${OUT}/lyrics-sync.png` });

  // 第一句沒重複時按 F：提示，不改資料
  await page.evaluate(() => { st.cur = 1; render(); });
  await page.keyboard.press('f');
  assert.match(await page.textContent('#msg'), /沒有出現過/);

  // [ ] 微調；↑ ↓ 選句；順序錯要擋存檔
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => st.cur), 2);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press(']');
  assert.equal(await page.evaluate(() => st.lines[1].t), 13.1);
  await page.keyboard.press('[');
  assert.equal(await page.evaluate(() => st.lines[1].t), 13);
  await page.evaluate(() => { st.cur = 6; render(); });
  await markAt(5); // 第 7 句比前一句早
  await page.click('#save');
  assert.match(await page.textContent('#msg'), /第 7 句的時間沒有比上一句晚/);
  assert.equal(await page.locator('#rows tr.badorder').count(), 1, '順序錯的列有標示');
  await page.keyboard.press('Backspace');
  await page.evaluate(() => { st.cur = 6; render(); });
  await markAt(55);

  // 插入：在這裡打字時空白鍵是打字，不是標記
  await page.evaluate(() => { st.cur = 2; render(); audio.currentTime = 20; });
  await page.waitForFunction(() => Math.abs(audio.currentTime - 20) < 0.01 && !audio.seeking);
  await page.keyboard.press('i');
  await page.keyboard.type('多 的 句');
  await page.keyboard.press('Enter');
  s = await page.evaluate(() => ({ line: st.lines[3], n: st.lines.length, paused: audio.paused }));
  assert.equal(s.line.text, '多 的 句'); assert.equal(s.line.t, 20); assert.equal(s.n, 8);
  assert.equal(s.paused, true, '輸入框裡的 Enter 不會播放');
  // 間奏
  await page.evaluate(() => { st.cur = 4; render(); audio.currentTime = 30; });
  await page.waitForFunction(() => Math.abs(audio.currentTime - 30) < 0.01 && !audio.seeking);
  await page.keyboard.press('g');
  assert.deepEqual(await page.evaluate(() => [st.lines[4].t, st.lines[4].text, st.cur]), [30, '', 5]);

  // 速度與只聽人聲：換來源時位置和速度不變
  await page.keyboard.press('2');
  assert.equal(await page.evaluate(() => audio.playbackRate), 0.75);
  await page.evaluate(() => { audio.currentTime = 50; });
  await page.keyboard.press('v');
  await page.waitForFunction(() => audio.src.includes('stems/haneul/vocals') && audio.readyState >= 1 && Math.abs(audio.currentTime - 50) < 0.5, null, { timeout: T(8000) });
  assert.equal(await page.evaluate(() => audio.playbackRate), 0.75);
  assert.equal(await page.evaluate(() => $('#vocal').classList.contains('on')), true);
  await page.keyboard.press('v');
  await page.waitForFunction(() => audio.src.endsWith('assets/music/haneul.mp3') && audio.readyState >= 1, null, { timeout: T(8000) });
  await page.keyboard.press('1');

  // 存檔：格式能被遊戲讀，清單加入，時間與翻譯都對
  await page.click('#save');
  await page.waitForFunction(() => /已存檔/.test($('#msg').textContent), null, { timeout: T(4000) });
  const file = fs.readFileSync(path.join(DIR, 'haneul.js'), 'utf8');
  const ctx = { BA: { lyrics: {} } };
  vm.runInNewContext(file, ctx);
  const lines = parseLrc(ctx.BA.lyrics.haneul);
  assert.equal(lines.length, 9);
  assert.deepEqual(lines[0], { t: 10, text: 'A 句', tr: '甲' });
  assert.deepEqual(lines[3], { t: 20, text: '多 的 句' });
  assert.deepEqual(lines[4], { t: 30, text: '' });
  assert.deepEqual(lines[8], { t: 55, text: 'D 句', tr: '丁' });
  const mf = fs.readFileSync(path.join(DIR, 'manifest.js'), 'utf8');
  assert.match(mf, /BA\.lyricsManifest = \['haneul'\];/); assert.match(mf, /^\/\/ 測試/, '保留註解');
  // 再存一次清單不重複
  assert.equal((await post('haneul', { lrc: '[00:01.00]a\n[00:02.00]b' })).status, 200);
  assert.match(fs.readFileSync(path.join(DIR, 'manifest.js'), 'utf8'), /\['haneul'\];/);
  assert.equal((await post('echo', { lrc: '[00:01.00]a' })).status, 200);
  assert.match(fs.readFileSync(path.join(DIR, 'manifest.js'), 'utf8'), /\['haneul', 'echo'\];/);
  assert.equal(fs.readFileSync(path.join(root, 'charts/lyrics/manifest.js'), 'utf8'), realManifest, '專案清單沒被動到');

  // 改了沒存：重新整理接回進度；檔案換了就用檔案；還原
  await post('haneul', { lrc: file.match(/String\.raw`\n([\s\S]*)\n`/)[1] });
  await page.reload();
  await page.waitForFunction(() => st.id === 'haneul' && st.lines.length > 0);
  assert.equal(await page.evaluate(() => st.lines[0].mark), 'ok', '接回確認狀態');
  await page.evaluate(() => { audio.currentTime = 11; });
  await page.waitForFunction(() => Math.abs(audio.currentTime - 11) < 0.01 && !audio.seeking);
  await page.evaluate(() => { st.cur = 0; render(); });
  await page.keyboard.press('Space');
  await page.reload();
  await page.waitForFunction(() => st.id === 'haneul' && st.lines.length > 0);
  assert.equal(await page.evaluate(() => st.lines[0].t), 11, '沒存的進度接回來');
  assert.match(await page.textContent('#msg'), /接回/);
  await page.click('#discard');
  await page.waitForFunction(() => st.lines[0].t === 10);
  // 切歌：音樂換檔、內容換
  await page.selectOption('#song', 'echo');
  await page.waitForFunction(() => st.id === 'echo' && audio.src.endsWith('assets/music/echo.mp3') && st.lines.length === 1, null, { timeout: T(4000) });
  assert.deepEqual(errors, [], errors.join('\n'));
} finally {
  await browser.close();
  srv.removeAllListeners('exit');
  srv.kill();
  fs.rmSync(DIR, { recursive: true, force: true });
}
console.log('PASS lyrics-sync: 標記、復原、微調、重複段落、插入、間奏、速度、只聽人聲、存檔格式、接回進度、拒絕壞資料與外站');
