// 版面位置不重疊：4 軌段落 SWAP 讓某軌拿到位置 3，回到 3 軌段落時不能和別軌擠在同一格（君の残響 主歌 2 閃牌）。
import assert from 'node:assert/strict';
import { launchGame, DESKTOP } from './helpers.mjs';

const g = await launchGame(DESKTOP);
try {
  const run = (reversed) => g.page.evaluate((rev) => {
    startSong(BA.charts.practice, { kind: 'match', loadout: [], rival: true });
    state.running = false; state.playing = false;
    const act = ['A', 'S', 'D'];
    tracks.forEach((t) => { match.world.tracks[t.id].active = act.includes(t.id); });
    ME().slots = { A: 3, S: 1, D: 2, F: 0 }; // 4 軌段落 A↔F 互換後的樣子
    ME().reverseUntil = rev ? 1e9 : -1e9;
    applyLayout('SPREAD');
    return act.map((id) => [id, slotOf(trackById(id)), trackById(id).el.style.transform]);
  }, reversed);
  for (const reversed of [false, true]) {
    const r = await run(reversed);
    const tag = (reversed ? 'reversed' : 'normal') + ' ' + JSON.stringify(r);
    assert.equal(new Set(r.map((x) => x[2])).size, 3, 'active tracks must not share a position: ' + tag);
    assert.deepEqual(r.map((x) => x[1]).sort(), [0, 1, 2], 'slots must be 0..n-1 among active tracks: ' + tag);
    // 相對順序照 slots：S(1) < D(2) < A(3)；反轉時左右顛倒
    const order = r.slice().sort((a, b) => a[1] - b[1]).map((x) => x[0]).join('');
    assert.equal(order, reversed ? 'ADS' : 'SDA', 'order follows slots: ' + tag);
  }
  assert.equal(g.errors.length, 0, 'page errors:\n' + g.errors.join('\n'));
  console.log('PASS slot-collide');
} finally {
  await g.close();
}
