// 發新牌時不露出空白的牌堆底板（製作人 2026-11-03 看到「整面空白的牌」）：
// 新牌入場時是透明、從上方落下，舊牌若立刻退成殘影，中間那零點幾秒牌堆的深色底板（.plate）就像一張空白牌。
// 要求：新牌落定（--drop 秒）之前，舊牌留在原位（transform 不變）；落定之後才往後退。
// （點擊測試抓不到：透明的新牌照樣擋住點擊，所以直接檢查舊牌位置。）
// 用法：node tests/browser/deal-no-blank.mjs（建議 BA_GPU=1）
import assert from 'node:assert/strict';
import { launchGame, GAME_URL, DESKTOP, T } from './helpers.mjs';

const g = await launchGame(DESKTOP, { url: GAME_URL + '?flick=0&scene=off' });
const { page, errors } = g;
try {
  await page.waitForFunction(() => typeof startMatch === 'function', null, { timeout: T(20000) });
  const r = await page.evaluate(() => new Promise((res) => {
    LATENCY.ms = 250; LATENCY.auto = false; // 落牌動畫拉長（約 0.25 秒）
    profile.loadout = ['FOG', 'ABSORB', 'OVERDRIVE'];
    startMatch('full');
    const out = { deals: 0, samples: 0, moved: [], after: 0 };
    const watch = new Set();
    match.on((e) => {
      if (e.type !== 'deal' || e.side !== 0) return;
      const t = tracks.find((x) => x.id === e.track), old = t && t.topEl;
      if (!old || !old.isConnected) return; // 整首第一張牌之前牌堆本來就是空的
      const rel = (el) => { const a = el.getBoundingClientRect(), p = t.pileEl.getBoundingClientRect(); return { x: (a.left - p.left) / p.width, y: (a.top - p.top) / p.width, w: a.width / p.width }; }; // 相對牌堆（排除舞台每拍縮放、鏡頭晃動）
      const r0 = rel(old);
      out.deals++;
      requestAnimationFrame(() => { const el = t.topEl; if (el === old) return; watch.add({ t, old, r0, rel, t0: clockNow(), d: parseFloat(el.style.getPropertyValue('--drop')) || 0 }); });
    });
    const end = clockNow() + 12;
    const f = () => {
      for (const w of watch) {
        const dt = clockNow() - w.t0;
        if (dt > w.d + 0.45) { watch.delete(w); continue; }
        const r1 = w.rel(w.old), moved = (Math.abs(r1.x - w.r0.x) + Math.abs(r1.y - w.r0.y) + Math.abs(r1.w - w.r0.w)) * 100; // 牌堆寬的百分比
        if (dt < w.d * 0.85) { out.samples++; if (moved > 2 && out.moved.length < 5) out.moved.push(`${w.t.id} dt${dt.toFixed(3)}/${w.d} moved${moved.toFixed(1)}`); }
        else if (dt > w.d + 0.3 && moved > 2) out.after++;
      }
      if (clockNow() < end) requestAnimationFrame(f); else res(out);
    };
    f();
  }));
  assert.ok(r.deals >= 5 && r.samples >= 10, `有取樣（換牌 ${r.deals}、取樣 ${r.samples}）`);
  assert.deepEqual(r.moved, [], '新牌落定前舊牌不能離開原位（否則露出空白底板）' + JSON.stringify(r));
  assert.ok(r.after >= 1, `新牌落定後舊牌照樣退成殘影（${r.after}）`);
  assert.deepEqual(errors, [], '無頁面錯誤');
  console.log(`PASS deal-no-blank（換牌 ${r.deals}、取樣 ${r.samples}）`);
} finally { await g.close(); }
