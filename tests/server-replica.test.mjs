// W9b 步驟 6：客戶端副本一致性（w9b-guidance §4）。4 個機器人客戶端（net.js＋BA.createReplica：N 席引擎、自己的座位、
// 本機預測、套用伺服器的 castQueued 與 seat 補丁）打完 practice，統計「副本自己座位的狀態與伺服器不一致」的次數。
// 能量差額剛好等於「我施放的牌被抵抗／STEAL 命中」的已知結果時算可解釋（副本沒有對方狀態，無法預測）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from '../server/server.mjs';
import { createBotClient } from '../server/botClient.mjs';
import { createLink } from '../server/netsim.mjs';

const N = 4;
async function play(links) {
  const srv = createServer({ runner: { tickMs: 5, dMs: 400 } });
  const port = await srv.listen(0, '127.0.0.1');
  const cs = Array.from({ length: N }, (_, i) => createBotClient({ url: `ws://127.0.0.1:${port}`, name: 'b' + i, tickMs: 5, cfgHash: srv.lobby.cfgHash, bot: { castEvery: 2 }, link: links ? links(i) : undefined }));
  try {
    await Promise.all(cs.map((c) => c.hello()));
    const r = await cs[0].join();
    for (let i = 1; i < N; i++) await cs[i].join(r.code);
    cs[0].send({ type: 'setup', n: N, chartId: 'practice' });
    cs[0].send({ type: 'start' });
    await Promise.all(cs.map((c) => c.finished(90000)));
    const runner = srv.lobby.rooms.get(r.code).runner;
    return { cs, runner, casts: runner.sim.events.filter((e) => e.type === 'cast').length, close: async () => { cs.forEach((c) => c.close()); await srv.close(); } };
  } catch (e) { cs.forEach((c) => c.close()); await srv.close(); throw e; }
}
const sum = (cs, k) => cs.reduce((a, c) => a + c.replica.stats[k], 0);
const report = (name, g) => console.log(`# ${name}: 施法 ${g.casts}，補丁 ${sum(g.cs, 'patches')}（不一致 ${sum(g.cs, 'patchMismatch')}、無法解釋 ${sum(g.cs, 'unexplained')}），別人對我的施法比對 ${sum(g.cs, 'castCompared')}（不一致 ${sum(g.cs, 'castMismatch')}、生效時才到 ${sum(g.cs, 'castLate')}），遲到輸入 ${sum(g.cs, 'lateInputs')}`);

test('客戶端副本一致性：零延遲與區網（50±30 ms＋偶發尖峰）下，副本與伺服器的施法結果一致、無法解釋的狀態不一致為 0', { timeout: 150000 }, async () => {
  const lan = (i) => ({ up: createLink({ delayMs: 50, jitterMs: 30, spikeMs: 150, spikeP: 0.03, seed: 100 + i }), down: createLink({ delayMs: 50, jitterMs: 30, spikeMs: 150, spikeP: 0.03, seed: 200 + i }) });
  const [a, b] = await Promise.all([play(null), play(lan)]);
  try {
    report('零延遲', a); report('區網', b);
    for (const [name, g] of [['零延遲', a], ['區網', b]]) {
      assert.ok(g.casts >= 4, `${name}: 有發生施法`);
      assert.ok(sum(g.cs, 'patches') > 40, `${name}: 有收到補丁`);
      assert.ok(sum(g.cs, 'castCompared') >= 1, `${name}: 有比對到對我的施法`);
      assert.equal(sum(g.cs, 'castMismatch'), 0, `${name}: 施法結果一致`);
      assert.equal(sum(g.cs, 'castLate'), 0, `${name}: 施法都在生效前到達`);
      assert.equal(sum(g.cs, 'unexplained'), 0, `${name}: 無法解釋的狀態不一致為 0：` + JSON.stringify(g.cs.map((c) => c.replica.stats.patchLog || [])));
      assert.equal(g.runner.sim.stats.late.length, 0, `${name}: 沒有遲到輸入`);
    }
    assert.ok(b.cs.every((c) => c.st.samples.length >= 8));
  } finally { await Promise.all([a.close(), b.close()]); }
});

test('副本只改變「保留預測」的差額：伺服器補丁覆蓋後，各席最終分數與伺服器一致', { timeout: 90000 }, async () => {
  const g = await play(null);
  try {
    g.cs.forEach((c, i) => {
      const srvSide = g.runner.sim.sides[i], mine = c.replica.sim.sides[i];
      assert.equal(mine.score, srvSide.score, `座位 ${i} 分數`);
      assert.equal(mine.hits, srvSide.hits, `座位 ${i} hits`);
    });
  } finally { await g.close(); }
});
