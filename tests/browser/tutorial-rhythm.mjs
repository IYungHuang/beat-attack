// W24 教學（設計 docs/design/w24-onboarding-settings.md）：教學改用節奏模式（慢速譜）。
// 用法：node tests/browser/tutorial-rhythm.mjs（建議 BA_GPU=1）
import assert from 'node:assert/strict';
import { launchGame, DESKTOP, T } from './helpers.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 教學 1（設計 §5）：6 步；踩拍步拍歪不過、提示早／晚，連續 tutBeatGrace 次沒踩到就放寬並建議延遲校正；長按步早放／按太久不過、到頂放開過
async function tutorial1Steps(page, errors) {
  await page.evaluate(() => { stopAll(); startTutorial(1); });
  await sleep(T(600));
  const info = await page.evaluate(() => ({ n: tut.steps.length, texts: tut.steps.map((x) => x.text.replace(/<[^>]*>/g, '')) }));
  assert.equal(info.n, 6, '教學 1 共 6 步');
  const find = (kw) => info.texts.findIndex((x) => x.includes(kw));
  for (const kw of ['雙生', '光環', '長按', '法則', '陷阱', '練習']) assert.ok(find(kw) >= 0, `教學 1 有「${kw}」`);
  assert.ok(!info.texts.some((x) => x.includes('主歌稀疏')), '刪掉過時的發牌說明');
  // 在頁面裡：等到 at（inputNow）按下 key，hold 秒後放開
  await page.evaluate(() => {
    window.__press = (k, at, hold) => new Promise((res) => {
      const iv = setInterval(() => { if (inputNow() >= at) { clearInterval(iv); window.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: 'Key' + k.toUpperCase(), bubbles: true })); setTimeout(() => { window.dispatchEvent(new KeyboardEvent('keyup', { key: k, code: 'Key' + k.toUpperCase(), bubbles: true })); res(); }, Math.max(40, hold * 1000)); } }, 2);
    });
    window.__topOf = (id) => ME().tops[id];
  });
  const stepAt = async (i) => { await page.evaluate((i) => goStep(i), i); await sleep(T(300)); };
  const keyOf = (i) => page.evaluate((i) => { const s = tut.steps[i]; for (const id of ['A', 'S', 'D']) { if (s.expect && s.expect({ type: 'rhythm', kind: 'onbeat', id }) === true) return id; if (s.expect && s.expect({ type: 'rhythm', kind: 'hold', id }) === true) return id; } return null; }, i);
  // 踩拍步
  const ob = find('光環'), obId = await keyOf(ob);
  assert.ok(obId, '踩拍步要求某一軌 ON BEAT');
  await stepAt(ob);
  await page.evaluate((id) => __press(id.toLowerCase(), __topOf(id).t0 + 0.05, 0.05), obId); // 太早
  await sleep(T(300));
  assert.match(await page.evaluate(() => $('#cHint').textContent), /早/, '拍太早：提示早了');
  assert.equal(await page.evaluate(() => tut.i), ob, '拍歪不過關');
  await sleep(T(1600));
  await page.evaluate((id) => __press(id.toLowerCase(), __topOf(id).t0 + 4 * STEP, 0.05), obId);
  await page.waitForFunction((ob) => tut.i > ob, ob, { timeout: T(5000) }); // 等真的換到下一步（stepDone 0.9 秒後才換）
  // 放寬：連續 grace 次沒踩到
  await stepAt(ob);
  const grace = await page.evaluate(() => BA.ONBOARD_CFG.tutBeatGrace);
  for (let k = 0; k < grace; k++) {
    await page.evaluate((id) => __press(id.toLowerCase(), __topOf(id).t0 + 0.05, 0.05), obId);
    await sleep(T(1900));
  }
  await page.waitForFunction((ob) => tut.i > ob, ob, { timeout: T(5000) });
  assert.match(await page.evaluate(() => $('#cText').textContent + $('#cHint').textContent), /延遲校正/, '放寬時建議延遲校正');
  // 長按步
  const hd = find('長按'), hdId = await keyOf(hd);
  assert.ok(hdId, '長按步要求某一軌長按成功');
  await stepAt(hd);
  await page.evaluate((id) => __press(id.toLowerCase(), __topOf(id).t0 + 4 * STEP, 4 * STEP * 0.6), hdId); // 放太早
  await sleep(T(700));
  assert.match(await page.evaluate(() => $('#cHint').textContent), /早/, '放太早：提示');
  await sleep(T(1500));
  await page.evaluate((id) => __press(id.toLowerCase(), __topOf(id).t0 + 4 * STEP, 4 * STEP * 3.6), hdId); // 按太久
  await sleep(T(4000));
  assert.match(await page.evaluate(() => $('#cHint').textContent), /太久/, '按太久：提示');
  await sleep(T(1500));
  await stepAt(hd); // 重新放一張新的長按牌（上一張早就過了拍點）
  await page.evaluate((id) => __press(id.toLowerCase(), __topOf(id).t0 + 4 * STEP, 4 * STEP * 2), hdId); // 到頂放開
  await page.waitForFunction((hd) => tut.i > hd, hd, { timeout: T(8000) });
  assert.deepEqual(errors, [], '教學 1：無頁面錯誤');
}
// 教學 2（設計 §5）：共鳴／選第一張卡／能力卡（霧化→擋預告）／甩牌（拍中→扇形→方向鍵→蓋 NOVA）／FEVER 示範／實戰
async function tutorial2Steps(page, errors) {
  await page.evaluate(() => { stopAll(); profile.starter = true; startTutorial(2); });
  await sleep(T(600));
  const info = await page.evaluate(() => ({ n: tut.steps.length, texts: tut.steps.map((x) => x.text.replace(/<[^>]*>/g, '')) }));
  assert.equal(info.n, 6, '教學 2 共 6 步');
  const find = (kw) => info.texts.findIndex((x) => x.includes(kw));
  for (const kw of ['共鳴', '第一張卡', '霧化', '甩', 'FEVER', '實戰']) assert.ok(find(kw) >= 0, `教學 2 有「${kw}」`);
  const stepAt = async (i) => { await page.evaluate((i) => goStep(i), i); await sleep(T(400)); };
  // 甩牌步：拍中甩牌 → 扇形 → 按推薦方向 → NOVA 那一軌被蓋 → 過關
  const fl = find('甩');
  await stepAt(fl);
  const fid = await page.evaluate(() => ['A', 'S', 'D'].find((id) => ME().tops[id] && ME().tops[id].flick != null && match.cardIsTarget(ME().tops[id], ME().prevs[id])));
  assert.ok(fid, '甩牌步放了一張該拍的甩牌');
  await page.evaluate((id) => window.dispatchEvent(new KeyboardEvent('keydown', { key: id.toLowerCase(), code: 'Key' + id, bubbles: true })), fid);
  await page.waitForFunction((id) => trackById(id).el.classList.contains('flick-on'), fid, { timeout: T(3000) });
  await page.evaluate(() => { const L = flickLanes(), keys = L.length >= 4 ? ['ArrowLeft', 'ArrowDown', 'ArrowUp', 'ArrowRight'] : ['ArrowLeft', 'ArrowUp', 'ArrowRight']; const c = ['A', 'S', 'D'].map((id) => ME().tops[id]).find((x) => x && x.flick != null); window.dispatchEvent(new KeyboardEvent('keydown', { key: keys[L.indexOf(c.flick)], bubbles: true })); });
  await page.waitForFunction((fl) => tut.i > fl, fl, { timeout: T(5000) });
  assert.ok(await page.evaluate(() => !!NV().flickCover && Object.keys(NV().flickCover).length > 0), '甩中 NOVA 的軌道');
  // FEVER 步：再踩準一次就進 FEVER → 過關
  const fv = info.texts.findIndex((x, i) => i > fl && x.includes('FEVER'));
  await stepAt(fv);
  const vid = await page.evaluate(() => { const s = tut.steps[tut.i]; return ['A', 'S', 'D'].find((id) => s.expect({ type: 'rhythm', kind: 'fever', id }) === true); });
  assert.ok(vid, 'FEVER 步要求某一軌');
  await page.evaluate((id) => new Promise((res) => { const at = ME().tops[id].t0 + 4 * STEP; const iv = setInterval(() => { if (inputNow() >= at) { clearInterval(iv); window.dispatchEvent(new KeyboardEvent('keydown', { key: id.toLowerCase(), code: 'Key' + id, bubbles: true })); setTimeout(() => { window.dispatchEvent(new KeyboardEvent('keyup', { key: id.toLowerCase(), code: 'Key' + id, bubbles: true })); res(); }, 50); } }, 2); }), vid);
  await page.waitForFunction((fv) => tut.i > fv, fv, { timeout: T(5000) });
  assert.deepEqual(errors, [], '教學 2：無頁面錯誤');
}
const g = await launchGame(DESKTOP, { rhythm: true });
const { page, errors } = g;
try {
  await page.waitForFunction(() => typeof startTutorial === 'function', null, { timeout: T(20000) });
  await page.evaluate(() => {
    LATENCY.ms = 0; LATENCY.auto = false;
    window.__tutEv = [];
    const f = window.tutEvent; window.tutEvent = function (e) { window.__tutEv.push(e); return f(e); };
    startTutorial(1);
  });
  await sleep(T(800));
  // 1. 節奏模式＋慢速譜
  const env = await page.evaluate(() => ({ rhythm: !!match.world.rhythm, bpm: Math.round(60 / (STEP * 4)), want: BA.ONBOARD_CFG && BA.ONBOARD_CFG.tutBpm }));
  assert.equal(env.rhythm, true, '教學開節奏模式');
  assert.equal(env.bpm, env.want, `教學慢速譜 ${env.bpm} BPM`);
  // 2. 放一張雙生牌：有拍擊點光環；在拍擊點拍 → 教學收到 ON BEAT
  await page.evaluate(() => { place('A', K(4, 'CYAN', '●'), K(4, 'RED', '★')); });
  await sleep(T(150));
  assert.ok(await page.evaluate(() => !!trackById('A').topEl.querySelector('.rb-ring')), '教學放的牌有拍擊點光環');
  await page.evaluate(() => new Promise((res) => {
    const c = ME().tops.A, at = c.t0 + 4 * STEP;
    const iv = setInterval(() => { if (inputNow() >= at) { clearInterval(iv); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true })); setTimeout(() => { window.dispatchEvent(new KeyboardEvent('keyup', { key: 'a', code: 'KeyA', bubbles: true })); res(); }, 60); } }, 2);
  }));
  await sleep(T(200));
  const ev = await page.evaluate(() => window.__tutEv.filter((e) => e.type === 'rhythm').map((e) => e.kind));
  assert.ok(ev.includes('onbeat'), `教學收到律動事件 ${JSON.stringify(ev)}`);
  // 3. 法則標籤不壓在教學文字上
  const ov = await page.evaluate(() => {
    const a = $('#lawRibbon'), b = $('#coach'); if (!a || !b || b.hidden) return false;
    const cs = getComputedStyle(a); if (cs.display === 'none' || +cs.opacity < 0.05) return false;
    const r = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    return r.left < q.right && q.left < r.right && r.top < q.bottom && q.top < r.bottom;
  });
  assert.equal(ov, false, '法則標籤不壓在教學文字上');
  // 4. 離開教學 → 正式對戰：拍長是正式譜的、教學已結束
  await page.click('#cExit');
  await sleep(T(500));
  await page.evaluate(() => { profile.tut1 = true; profile.tut2 = true; profile.starter = true; profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE']; startMatch('full'); });
  await sleep(T(800));
  const after = await page.evaluate(() => ({ bpm: Math.round(60 / (STEP * 4)), want: BA.charts.full.bpm, tut: tut.active, mode: state.mode }));
  assert.equal(after.bpm, after.want, '正式對戰用正式譜的拍長');
  assert.equal(after.tut, false, '教學已結束');
  assert.deepEqual(errors, [], '無頁面錯誤');
  await tutorial1Steps(page, errors);
  await tutorial2Steps(page, errors);
  console.log('PASS tutorial-rhythm');
} finally { await g.close(); }
