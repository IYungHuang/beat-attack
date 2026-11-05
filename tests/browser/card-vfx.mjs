// W10a 反轉／淨化／誘餌 俏皮物理演出（src/hexPhysics.js）：三主題 × 三卡都有剛體、無頁面錯誤，戰鬥飄字只出卡名。
// 截圖 <輸出資料夾>/h-vfx-{reverse,cleanse,decoy}-{neon,dystopia,white}.png、錄影 <輸出資料夾>/h-vfx.webm（--no-shots 略過；輸出資料夾見 helpers.mjs 的 OUT_DIR）。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { launchGame, DESKTOP, OUT_DIR } from './helpers.mjs';

const SHOTS = !process.argv.includes('--no-shots');
const OUT = OUT_DIR;
const vidDir = fs.mkdtempSync('/tmp/h-vfx-vid-');
const g = await launchGame(DESKTOP, SHOTS ? { contextOptions: { recordVideo: { dir: vidDir, size: DESKTOP } } } : {});
try {
  const p = g.page;
  await p.waitForFunction(() => window.__hexPhys && (__hexPhys.ready || __hexPhys.failed), null, { timeout: 30000 });
  const ready = await p.evaluate(() => __hexPhys.ready);
  await p.evaluate(async () => {
    window.__pops = []; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((x) => { if (x.classList && x.classList.contains('pop')) __pops.push(x.textContent); }))).observe(document.body, { subtree: true, childList: true });
    profile.loadout = ['CLEANSE', 'DECOY', 'REVERSE']; profile.novaLevel = 'easy'; startMatch('full');
    while (!(audio.ctx && audio.ctx.currentTime > songStart + 4)) await new Promise((r) => setTimeout(r, 20));
  });
  const clear = () => p.evaluate(() => { match.sides.forEach((S) => { S.fogUntil = 0; S.lock = null; S.fakeLeft = 0; S.immuneUntil = 0; S.reverseUntil = 0; S.skim = null; S.decoy = false; S.shield = false; S.mirror = false; }); __hexPhys.clear(); window.__pops = []; });
  const CARDS = {
    reverse: ['REVERSE', '反轉', () => match.cast(1, 0, 'REVERSE'), 420],
    cleanse: ['CLEANSE', '淨化', () => { ME().reverseUntil = curStep() + 16; ME().energy = 100; useAbility(0); }, 380],
    decoy: ['DECOY', '替身', () => { ME().decoy = true; match.cast(1, 0, 'FOG'); }, 520],
  };
  for (const theme of ['neon', 'dystopia', 'white']) {
    await p.evaluate((t) => setTheme(t), theme);
    await p.waitForTimeout(400);
    for (const [key, [id, name, fire, shotMs]] of Object.entries(CARDS)) {
      await clear();
      const before = await p.evaluate((k) => __hexPhys.stats.effects[k] || 0, id);
      await p.evaluate(`(${fire.toString()})()`);
      await p.waitForTimeout(shotMs);
      if (SHOTS) await p.screenshot({ path: path.join(OUT, `h-vfx-${key}-${theme}.png`) });
      if (ready) {
        const st = await p.evaluate((k) => ({ n: __hexPhys.stats.effects[k] || 0, active: __hexPhys.stats.active }), id);
        assert.ok(st.n > before, `${theme}/${key}: no bodies`);
        assert.ok(st.active <= 24, `${theme}/${key}: too many live bodies ${st.active}`);
      }
      const pops = await p.evaluate(() => __pops.slice());
      // 判定字（MISS 等）照常；跟本卡有關的飄字只能是卡名本身、不能有規則句
      for (const t of pops) { assert.ok(!/[：。]/.test(t) && [...t].length <= 14, `${theme}/${key}: rule text floated: ${t}`); if (t.includes(name)) assert.equal(t, name, `${theme}/${key}: only the card name (got ${t})`); }
      await p.waitForTimeout(1300);
    }
  }
  assert.deepEqual(g.errors, [], g.errors.join('\n'));
} finally {
  const vid = SHOTS && g.page.video ? g.page.video() : null;
  await g.close();
  if (vid) { fs.copyFileSync(await vid.path(), path.join(OUT, 'h-vfx.webm')); console.log(`video → ${OUT}/h-vfx.webm`); }
}
console.log('PASS card-vfx');
