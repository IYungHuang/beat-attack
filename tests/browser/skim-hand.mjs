// W10a 竊分鬼手：三主題素材（file:// 載入）、升起→抓→硬幣（Rapier 純視覺）→縮回淡出、唯一文字「竊分」、降低動態＝只淡入淡出。
// 截圖 <輸出資料夾>/h-skim-hand-{neon,dystopia,white}.png、錄影 <輸出資料夾>/h-skim-hand.webm（--no-shots 略過；輸出資料夾見 helpers.mjs 的 OUT_DIR）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { launchGame, DESKTOP, OUT_DIR } from './helpers.mjs';

const SHOTS = !process.argv.includes('--no-shots');
const OUT = OUT_DIR;
const vidDir = fs.mkdtempSync('/tmp/h-skim-vid-');
const g = await launchGame(DESKTOP, SHOTS ? { contextOptions: { recordVideo: { dir: vidDir, size: DESKTOP } } } : {});
try {
  const p = g.page;
  assert.match(p.url(), /^file:/, 'runs over file://');
  await p.waitForFunction(() => window.__hexPhys && (__hexPhys.ready || __hexPhys.failed), null, { timeout: 30000 });
  await p.evaluate(async () => {
    profile.loadout = ['SKIM', 'MIRROR', 'OVERDRIVE']; profile.novaLevel = 'normal'; startMatch('full');
    while (!(audio.ctx.currentTime > songStart + 4)) await new Promise((r) => setTimeout(r, 20));
  });
  const clear = () => p.evaluate(() => match.sides.forEach((S) => { S.skim = null; S.immuneUntil = 0; S.decoy = false; S.shield = false; S.mirror = false; }));
  for (const [i, theme] of ['neon', 'dystopia', 'white'].entries()) {
    await p.evaluate((t) => setTheme(t), theme);
    await p.waitForTimeout(500);
    await clear();
    const before = await p.evaluate(() => __hexPhys.stats.effects.SKIM || 0);
    const toNova = i !== 1; // 兩個方向都涵蓋：玩家竊 NOVA、NOVA 竊玩家
    const res = await p.evaluate((tn) => match.cast(tn ? 0 : 1, tn ? 1 : 0, 'SKIM').filter((e) => e.type === 'cast').map((e) => e.result), toNova);
    assert.deepEqual(res, ['hit']);
    await p.waitForTimeout(80);
    const s0 = await p.evaluate(() => { const el = document.querySelector('#skimHandLayer .skim-hand'); const img = el && el.querySelector('img'); return el && { cls: el.className, src: img.getAttribute('src'), text: el.textContent.trim() }; });
    assert.ok(s0, 'hand spawned');
    assert.match(s0.cls, new RegExp(`skim-${theme}`)); assert.equal(s0.src, `assets/art/skim-hand-${theme}.png`);
    assert.equal(s0.text, '竊分', 'only text is the label');
    await p.waitForFunction(() => { const im = document.querySelector('#skimHandLayer img'); return im && im.complete && im.naturalWidth === 512; }, null, { timeout: 3000 });
    // 抓取後硬幣陸續生成（約 1 小節內），截圖在拉扯中段
    await p.waitForTimeout(900);
    if (SHOTS) await p.screenshot({ path: path.join(OUT, `h-skim-hand-${theme}.png`) });
    if (await p.evaluate(() => __hexPhys.ready)) {
      await p.waitForTimeout(700);
      const after = await p.evaluate(() => __hexPhys.stats.effects.SKIM || 0);
      assert.ok(after - before >= 6, `coins spawned over the bar (${after - before})`);
    }
    // 縮回淡出：一小節後移除
    await p.waitForFunction(() => !document.querySelector('#skimHandLayer .skim-hand'), null, { timeout: 5000 });
  }
  // 被誘餌吃掉不演
  await clear();
  await p.evaluate(() => { ME().decoy = true; match.cast(1, 0, 'SKIM'); });
  await p.waitForTimeout(80);
  assert.equal(await p.evaluate(() => document.querySelectorAll('#skimHandLayer .skim-hand').length), 0, 'decoyed SKIM shows no hand');
  assert.deepEqual(g.errors, [], g.errors.join('\n'));
} finally {
  const vid = SHOTS && g.page.video ? g.page.video() : null;
  await g.close();
  if (vid) { fs.copyFileSync(await vid.path(), path.join(OUT, 'h-skim-hand.webm')); console.log(`video → ${OUT}/h-skim-hand.webm`); }
}
// 降低動態：只淡入淡出（.still），無剛體
{
  const r = await launchGame(DESKTOP, { contextOptions: { reducedMotion: 'reduce' } });
  try {
    const p = r.page;
    await p.waitForFunction(() => window.__hexPhys && (__hexPhys.ready || __hexPhys.failed), null, { timeout: 30000 });
    await p.evaluate(async () => { profile.loadout = ['SKIM', 'MIRROR', 'OVERDRIVE']; startMatch('full'); while (!(audio.ctx.currentTime > songStart + 3)) await new Promise((q) => setTimeout(q, 20)); match.cast(1, 0, 'SKIM'); });
    await p.waitForTimeout(100);
    const st = await p.evaluate(() => { const el = document.querySelector('#skimHandLayer .skim-hand'); return { still: !!el && el.classList.contains('still'), anim: el && getComputedStyle(el.querySelector('img')).animationName, bodies: __hexPhys.stats.spawned }; });
    assert.deepEqual(st, { still: true, anim: 'none', bodies: 0 });
    assert.deepEqual(r.errors, [], r.errors.join('\n'));
    console.log('reduced motion: fade only, 0 bodies');
  } finally { await r.close(); }
}
console.log('PASS skim-hand');
