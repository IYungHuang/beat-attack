// 可讀性回歸：2 軌段落置中；主執行緒卡住後補消化多個落點時，逾期牌不再播放入場動畫。
// 用法：node tests/browser/deal-catchup.mjs
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
const { page, errors } = g;
try {
  const out = await page.evaluate(async () => {
    profile.loadout = ['FOG'];
    startMatch('echo');
    while (!(audio.ctx && state.running && audio.ctx.currentTime > songStart + 1.3)) await new Promise((r) => setTimeout(r, 10));

    const vr = document.querySelector('#viewport').getBoundingClientRect();
    const geom = activeTracks().map((t) => {
      const r = t.el.getBoundingClientRect();
      return { id: t.id, x: r.left - vr.left };
    });

    const probe = [];
    const oldRender = renderDeal;
    renderDeal = function (t, opts) {
      const r = oldRender(t, opts);
      probe.push({ id: t.id, instant: !!(opts && opts.instant), enter: t.topEl.classList.contains('enter') });
      return r;
    };
    // 模擬掉幀／切分頁回來：排程會一次補消化多個逾期落點。
    // 卡住的時間要讓「解除時各軌最新的落點」已逾期超過 DEAL_RENDER_SLACK（同一軌只畫最新一張）。
    // echo 2026-11-02 改 180 BPM 後前奏落點是 A 1.83／3.50 s、S 2.00／3.67 s：2.2 s 會停在 3.5 s 剛好都沒逾期，改 2.6 s。
    const end = performance.now() + 2600;
    while (performance.now() < end) {}
    await new Promise((r) => setTimeout(r, 500));
    renderDeal = oldRender;
    return { w: vr.width, geom, probe };
  });

  assert.equal(out.geom.length, 2, 'echo INTRO 應只有 A/S 兩軌');
  for (const t of out.geom) assert.ok(Math.abs(t.x - out.w / 2) < out.w * 0.2, `${t.id} 應在畫面中央附近，x=${t.x}, w=${out.w}`);
  const mid = (out.geom[0].x + out.geom[1].x) / 2;
  assert.ok(Math.abs(mid - out.w / 2) < 8, `兩軌應對稱於中央，mid=${mid}`);
  assert.ok(out.probe.some((p) => p.instant), '補消化逾期落點時應使用 instant');
  assert.ok(out.probe.filter((p) => p.instant).every((p) => !p.enter), 'instant 落點不可再加入場動畫');
  assert.deepEqual(errors, [], `page errors:\n${errors.join('\n')}`);
  console.log('PASS deal-catchup: 2-track layout centered + late deals instant');
} finally {
  await g.close();
}
