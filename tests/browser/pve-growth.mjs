// W10b：PvE 成長隨累積勝場分階解鎖——構築提示與對 NOVA 開局能量。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
try {
  const r = await g.page.evaluate(() => {
    const at = (wins) => {
      profile.wins = wins; profile.loadout = ['FORESIGHT']; profile.owned.FORESIGHT = 1;
      renderBuild();
      const hint = document.querySelector('#growthHint').textContent;
      startSong(BA.charts.practice, { kind: 'match', loadout: ['FORESIGHT'], rival: true });
      state.running = false; state.playing = false;
      return { hint, energy: ME().energy };
    };
    return { w0: at(0), w3: at(3), w8: at(8) };
  });
  assert.match(r.w0.hint, /再贏 2 場解鎖/, JSON.stringify(r.w0));
  assert.match(r.w3.hint, /Lv1：能量上限 \+5.*再贏 2 場升 Lv2/, JSON.stringify(r.w3));
  assert.match(r.w8.hint, /MAX：能量上限 \+15 · 回復 \+8% · 起手 \+10/, JSON.stringify(r.w8));
  assert.ok(r.w3.energy === r.w0.energy + 3 && r.w8.energy === r.w0.energy + 10, 'start energy +3 / +10: ' + JSON.stringify(r));
  assert.equal(g.errors.length, 0, 'page errors:\n' + g.errors.join('\n'));
  console.log('PASS pve-growth');
} finally {
  await g.close();
}
