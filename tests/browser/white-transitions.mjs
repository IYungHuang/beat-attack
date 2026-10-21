// 靜謐主題人形轉場：prog 連續（barSec 變動／外部小節同步也不跳）、殼／柔霧在粒子到位後才淡入、遮擋與線稿漸變、種子光點小而淡
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;
try {
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.click('#btnOpenSettings'); await page.click('.stg-tab[data-tab="theme"]');
  await page.click('#mTheme [data-theme="white"]'); await page.click('#stgClose');
  await page.waitForFunction(() => bgWhite && bgWhite.isReady(), null, { timeout: 60000 });
  const r = await page.evaluate(() => {
    bgWhite._manual(true);
    const dt = 1 / 30; let t = 0, next = 1e9, bpm = 0;
    const out = { maxDProg: 0, at: null, shellEarly: 0, hazeEarly: 0, seedMax: 0, phases: new Set(), dropsDuringIn: 0, rises: 0, ends: [] };
    let prev = null;
    for (let i = 0; i < 30 * 160; i++) {
      // 0–25s 首頁預設；25s 起 160 BPM（相位不齊）；60s 換 84 BPM；100s 停止同步（回到內部 2.5s）；另穿插無 bpm 的不規則同步
      if (t > 25.37 && bpm === 0) { bpm = 160; next = t; }
      if (t > 60 && bpm === 160) bpm = 84;
      if (t > 100) next = 1e9;
      if (t >= next) { if (t > 80 && t < 90) bgWhite.bar({}); else bgWhite.bar({ bpm }); next += t > 80 && t < 90 ? 1.3 + (i % 7) * 0.2 : 240 / bpm; }
      bgWhite._simulate(dt); t += dt;
      const s = bgWhite._stats(), v = bgWhite._vis();
      out.phases.add(s.phase);
      const cur = { phase: s.phase, prog: s.prog, shell: Math.max(...v.shell), haze: Math.max(...v.haze), settle: s.settle };
      if (prev) {
        const d = Math.abs(cur.prog - prev.prog);
        if (d > out.maxDProg) { out.maxDProg = d; out.at = `${t.toFixed(2)} ${prev.phase}->${cur.phase} ${prev.prog}->${cur.prog}`; }
        if (prev.phase !== cur.phase) out.ends.push(`${prev.phase}:${prev.prog}`);
        if (cur.phase === 'in' && prev.phase === 'in' && cur.shell < prev.shell - 0.02) out.dropsDuringIn++;
      }
      if (cur.phase === 'in' && cur.settle < 0.05) { out.shellEarly = Math.max(out.shellEarly, cur.shell); out.hazeEarly = Math.max(out.hazeEarly, cur.haze); }
      out.seedMax = Math.max(out.seedMax, v.seed);
      prev = cur;
    }
    bgWhite._manual(false);
    out.phases = [...out.phases].sort();
    return out;
  });
  console.log(JSON.stringify(r));
  assert.deepEqual(r.phases, ['disp', 'hold', 'in', 'out'], 'full cycles ran');
  assert.ok(r.maxDProg < 0.05, `prog continuous per frame (max Δ ${r.maxDProg} @ ${r.at})`);
  for (const e of r.ends) { const [ph, p] = e.split(':'); if (ph === 'in' || ph === 'hold') assert.ok(+p > 0.97, `phase ${ph} ended complete (${e})`); if (ph === 'out') assert.ok(+p < 0.03, `out ended dispersed (${e})`); }
  assert.ok(r.shellEarly < 0.02, `shell stays hidden while particles still flying (${r.shellEarly})`);
  assert.ok(r.hazeEarly < 0.02, `haze stays hidden while particles still flying (${r.hazeEarly})`);
  assert.equal(r.dropsDuringIn, 0, 'shell opacity monotonic during assembly');
  assert.ok(r.seedMax <= 0.4, `seed sprite dim (${r.seedMax})`);
  assert.deepEqual(errors, []);
  console.log('white-transitions OK');
} finally { await g.close(); }
