// 編譜工具測試：載入音檔 → 編輯 → 匯出 → 反讀驗證；BPM 非法時擋下匯出；格線對齊；
// 最後把匯出的 practice 覆蓋進遊戲（route override）確認 deal 生效。
import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const EDITOR_URL = pathToFileURL(path.join(root, 'tools/chart-editor.html')).href;
const WAV = path.join(root, 'tests/fixtures/click-120bpm.wav');
const SCRATCH = process.env.EDITOR_TEST_OUT || '/private/tmp/claude-501/-Users-appgongyong/13c8360f-78a9-4ccc-8a99-58c5cb389377/scratchpad';
fs.mkdirSync(SCRATCH, { recursive: true });

const chartMod = await import(pathToFileURL(path.join(root, 'src/chart.js')).href);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output'] });
const page = await browser.newPage({ viewport: DESKTOP, acceptDownloads: true });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
await page.goto(EDITOR_URL);

// 無音檔也能用：波形空白
assert.equal(await page.evaluate(() => window.editor.waveInkPixels()), 0, '未載音檔時波形應為空');

// 載入音檔
await page.setInputFiles('#audio-file', WAV);
await page.waitForFunction(() => window.editor.hasAudio(), null, { timeout: 5000 });
const ink = await page.evaluate(() => window.editor.waveInkPixels());
assert.ok(ink > 200, '載入 wav 後波形不應為空白（ink=' + ink + '）');

// BPM / 偏移 → 格線 x 對應
await page.fill('#bpm', '120');
await page.fill('#offset', '0.5');
const pps = await page.evaluate(() => window.editor.pps());
const xs = await page.evaluate(() => [0, 1, 4, 16].map((s) => window.editor.stepToX(s)));
assert.deepEqual(xs, [0, 1, 4, 16].map((s) => (0.5 + s * 60 / 120 / 4) * pps));
assert.equal(await page.evaluate(() => window.editor.stepToX(4, { bpm: 60, offset: 0 })), 1 * pps, 'bpm 60 一拍 1 秒');
// 畫布上該 x 確實有格線像素（小節線 step 0 / 16、拍線 step 4）
for (const s of [0, 4, 16]) {
  const a = await page.evaluate((st) => window.editor.gridAlphaAt(st), s);
  assert.ok(a > 0, 'step ' + s + ' 位置應有格線像素');
}
const aOff = await page.evaluate(() => window.editor.gridAlphaAtX(Math.floor(window.editor.stepToX(0)) + 2));
assert.equal(aOff, 0, '兩步之間不應有格線');
await page.fill('#offset', '0');

// 編輯：新增段落 bars 2，A 軌 0、8
await page.fill('#chart-id', 'test-chart');
await page.click('#add-section');
await page.fill('.section[data-i="0"] .sec-bars', '2');
await page.click('.section[data-i="0"] .cell[data-lane="A"][data-pat="0"][data-step="0"]');
await page.click('.section[data-i="0"] .cell[data-lane="A"][data-pat="0"][data-step="8"]');
await page.screenshot({ path: path.join(SCRATCH, 'editor-task11.png'), fullPage: true });

const expected = {
  id: 'test-chart', bpm: 120,
  sections: [{ key: 'SEC1', label: '段落1', sub: '', bars: 2, layout: 'SPREAD', law: null, tracks: 'ASD', drums: 'verse', deal: { A: [[0, 8]], S: [[]], D: [[]] } }],
};

async function tryExport() {
  const dl = page.waitForEvent('download', { timeout: 1500 }).catch(() => null);
  await page.click('#export');
  return dl;
}
const dl = await tryExport();
assert.ok(dl, '合法譜面應觸發下載');
assert.equal(dl.suggestedFilename(), 'test-chart.js');
const text = fs.readFileSync(await dl.path(), 'utf8');
const BA = { charts: {} };
new Function('BA', text)(BA);
assert.deepEqual(BA.charts['test-chart'], expected);
assert.deepEqual((chartMod.default || chartMod).validateChart(BA.charts['test-chart']), []);

// 預覽播放：游標以 AudioContext 時鐘前進
await page.click('#play');
await page.waitForFunction(() => window.editor.playheadTime() > 0.3, null, { timeout: 4000 });
const clicks = await page.evaluate(() => window.editor.clicksScheduled());
assert.ok(clicks >= 1, '應已排程節拍點');
await page.click('#stop');
assert.equal(await page.evaluate(() => window.editor.isPlaying()), false);

// BPM 30 → 擋下
await page.fill('#bpm', '30');
const dl2 = await tryExport();
assert.equal(dl2, null, 'BPM 30 不應下載');
const errText = await page.locator('#errors').innerText();
assert.match(errText, /bpm/);
assert.ok(await page.locator('#errors').isVisible());
assert.match(await page.locator('#export-msg').innerText(), /擋下|未通過/);
await page.fill('#bpm', '120');
assert.ok(!/bpm/.test(await page.locator('#errors').innerText()), '修正後錯誤應消失');

// 匯入 charts/practice.js → 改一格 → 匯出 → 覆蓋進遊戲
await page.click('summary');
await page.fill('#import-text', fs.readFileSync(path.join(root, 'charts/practice.js'), 'utf8'));
await page.click('#import-btn');
assert.equal(await page.inputValue('#chart-id'), 'practice');
await page.screenshot({ path: path.join(SCRATCH, 'editor-task11-practice.png'), fullPage: true });
await page.click('.section[data-i="0"] .cell[data-lane="A"][data-pat="0"][data-step="5"]');
const dl3 = await tryExport();
assert.ok(dl3, '匯入的 practice 修改後應可匯出');
const out = path.join(SCRATCH, 'practice.js');
await dl3.saveAs(out);
const edited = fs.readFileSync(out, 'utf8');

const g = await launchGame(DESKTOP, {
  beforeGoto: (p) => p.route('**/charts/practice.js', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: edited })),
});
await g.page.waitForFunction(() => window.BA && BA.charts && BA.charts.practice);
const deal = await g.page.evaluate(() => BA.charts.practice.sections[0].deal);
assert.deepEqual(deal.A, [[0, 5]], '遊戲載入的 practice 應反映編輯（A 軌 0、5）');
assert.deepEqual(await g.page.evaluate(() => BA.validateChart(BA.charts.practice)), []);
assert.deepEqual(g.errors, []);
await g.close();

// 長音檔（> 200 秒）：畫布不得截斷，格線 / 波形 / 游標同一比例
{
  const SR = 8000, DUR = 300, n = SR * DUR;
  const pcm = Buffer.alloc(n * 2);
  for (let b = 0; b < DUR * 2; b++) { // 120 BPM 每拍一聲
    const st = b * SR / 2;
    for (let i = 0; i < 80; i++) pcm.writeInt16LE(Math.round(Math.sin(i / 3) * 20000 * (1 - i / 80)), (st + i) * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + n * 2, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n * 2, 40);
  const p2 = await browser.newPage({ viewport: DESKTOP });
  const e2 = [];
  p2.on('pageerror', (e) => e2.push(e.message));
  await p2.goto(EDITOR_URL);
  await p2.setInputFiles('#audio-file', { name: 'long.wav', mimeType: 'audio/wav', buffer: Buffer.concat([h, pcm]) });
  await p2.waitForFunction(() => window.editor.hasAudio(), null, { timeout: 15000 });
  await p2.fill('#bpm', '120');
  const r = await p2.evaluate((dur) => {
    const E = window.editor, ss = E.stepSec();
    const k = Math.floor((dur - 0.2) / ss), x = E.stepToX(k);
    return { w: E.canvasWidth(), x, tx: E.timeToX(k * ss), a: E.gridAlphaAtX(Math.floor(x)), ink: E.waveInkPixels(), pps: E.pps() };
  }, DUR);
  assert.ok(r.x < r.w, 'last beat x=' + r.x + ' 應在畫布寬 ' + r.w + ' 內');
  assert.ok(r.a > 0, '最後一格位置應有格線像素');
  assert.ok(Math.abs(r.x - r.tx) < 1e-6, '游標與格線同一比例');
  assert.ok(r.w <= 16002 && r.pps < 80);
  assert.ok(r.ink > 1000, '長音檔波形應畫到');
  assert.deepEqual(e2, []);
  await p2.close();
}

// meta／music／未知欄位：匯入 → 匯出 round-trip；meta.title／meta.difficulty 編輯；meta 兩欄皆空不輸出
{
  const pm = await browser.newPage({ viewport: DESKTOP, acceptDownloads: true });
  const em = [];
  pm.on('pageerror', (e) => em.push('pageerror: ' + e.message));
  pm.setDefaultTimeout(5000);
  await pm.goto(EDITOR_URL);
  await pm.click('summary');
  const importText = async (t) => { await pm.fill('#import-text', t); await pm.click('#import-btn'); };
  const exportObj = async () => {
    const d = pm.waitForEvent('download', { timeout: 1500 }).catch(() => null);
    await pm.click('#export');
    const dd = await d;
    if (!dd) return null;
    const B = { charts: {} };
    new Function('BA', fs.readFileSync(await dd.path(), 'utf8'))(B);
    return B.charts[Object.keys(B.charts)[0]];
  };
  const nightText = fs.readFileSync(path.join(root, 'charts/night.js'), 'utf8');
  const NB = { charts: {} };
  new Function('BA', nightText)(NB);
  const night = NB.charts.night;

  // (1) 匯入 night 不改動直接匯出：meta／music／sections 與原檔深度相等
  await importText(nightText);
  const out1 = await exportObj();
  assert.ok(out1, 'night 匯入後應可匯出');
  assert.deepEqual(out1.meta, night.meta, 'meta 應保留');
  assert.deepEqual(out1.music, night.music, 'music（含 motif）應保留');
  assert.deepEqual(out1.sections, night.sections, 'sections 應保留');
  assert.deepEqual(out1, night, '整份譜面應深度相等');

  // (2) 未知譜面層級欄位 x 應保留
  const xChart = { ...night, x: 1 };
  await importText(`BA.charts["night"] = ${JSON.stringify(xChart)};`);
  const out2 = await exportObj();
  assert.ok(out2, '帶 x 的譜面應可匯出');
  assert.equal(out2.x, 1, '未知欄位 x 應保留');
  assert.deepEqual(out2, xChart);

  // (3) 改 difficulty 為 4、title 為「測試」：匯出讀回 4 與「測試」，其餘 meta 欄位不變
  await importText(nightText);
  await pm.selectOption('#meta-difficulty', '4');
  await pm.fill('#meta-title', '測試');
  const out3 = await exportObj();
  assert.ok(out3, '編輯 meta 後應可匯出');
  assert.equal(out3.meta.difficulty, 4);
  assert.equal(out3.meta.title, '測試');
  assert.deepEqual(out3.meta.theme, night.meta.theme, 'theme 不變');
  assert.deepEqual(out3.meta.goal, night.meta.goal, 'goal 不變');
  assert.deepEqual(Object.keys(out3.meta).sort(), Object.keys(night.meta).sort(), 'meta 鍵集合不變');

  // (4) difficulty 0（手改匯入）：匯出被擋，錯誤清單可見
  await importText(`BA.charts["night"] = ${JSON.stringify({ ...night, meta: { ...night.meta, difficulty: 0 } })};`);
  assert.equal(await pm.inputValue('#meta-difficulty'), '0', '無效難度應在選單中顯示');
  assert.match(await pm.locator('#errors').innerText(), /meta\.difficulty/, '錯誤清單應列出 meta.difficulty');
  assert.equal(await exportObj(), null, 'difficulty 0 不應下載');
  assert.match(await pm.locator('#export-msg').innerText(), /擋下/);
  assert.ok(await pm.locator('#errors').isVisible());

  // (5) 無 meta 的譜面、meta 兩欄皆空：匯出物沒有 meta 鍵
  const noMeta = { id: 'nometa', bpm: 100, sections: night.sections.slice(0, 1) };
  await importText(`BA.charts["nometa"] = ${JSON.stringify(noMeta)};`);
  assert.equal(await pm.inputValue('#meta-title'), '');
  assert.equal(await pm.inputValue('#meta-difficulty'), '');
  const out5 = await exportObj();
  assert.ok(out5, '無 meta 譜面應可匯出');
  assert.ok(!('meta' in out5), '兩欄皆空時不應輸出 meta 鍵');
  assert.deepEqual(out5, noMeta);

  // (6) 原本沒有 meta 的譜面，填標題「新曲」與難度 2：匯出補上預設主題，且通過 validateChart
  await importText(`BA.charts["nometa"] = ${JSON.stringify(noMeta)};`);
  await pm.fill('#meta-title', '新曲');
  await pm.selectOption('#meta-difficulty', '2');
  const out6 = await exportObj();
  assert.ok(out6, '填完 meta 的無 meta 譜面應可匯出');
  assert.deepEqual(out6.meta, { title: '新曲', difficulty: 2, theme: { primary: '#ff3d6e', secondary: '#37e8ff', motif: 'pulse' } }, '預設主題應補上');
  assert.deepEqual((chartMod.default || chartMod).validateChart(out6), [], '匯出的譜面應通過驗證');

  assert.deepEqual(em, [], 'meta 測試頁不應有頁面錯誤');
  await pm.close();
}

assert.deepEqual(errors, [], '編輯器不應有頁面錯誤');
await browser.close();
console.log('editor: ok');
