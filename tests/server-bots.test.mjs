// W9b 步驟 3：4 個機器人經 ws 連線打完一首；伺服器的最終結果必須等於「把伺服器收下的輸入直接餵進引擎」。
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createServer } from '../server/server.mjs';
import { createBotClient } from '../server/botClient.mjs';
import { createSim } from '../server/sim.mjs';

const sha = (x) => crypto.createHash('sha1').update(x).digest('hex');
const norm = (k, v) => (k === 'base' || k === 'dealPlan' || k === 'sec' ? undefined : v);
const digest = (sim) => sha(JSON.stringify(sim.match.snapshot()) + '|' + JSON.stringify(sim.ranking()) + '|' + sha(JSON.stringify(sim.events, norm)));

async function playRoom({ n = 4, chartId = 'practice', speed = 5, clockOffset = 0 } = {}) {
  const t0 = Date.now();
  const fast = () => t0 + (Date.now() - t0) * speed;
  const srv = createServer({ lobby: { now: fast }, runner: { now: fast, tickMs: 5, dMs: 400 } });
  const port = await srv.listen(0, '127.0.0.1');
  const url = `ws://127.0.0.1:${port}`;
  const clients = [];
  try {
    for (let i = 0; i < n; i++) clients.push(createBotClient({ url, name: 'bot' + i, now: () => fast() + (i === 1 ? clockOffset : 0), tickMs: 5, cfgHash: srv.lobby.cfgHash }));
    await Promise.all(clients.map((c) => c.hello()));
    const room = await clients[0].join();
    for (let i = 1; i < n; i++) await clients[i].join(room.code);
    clients[0].send({ type: 'setup', n, chartId });
    clients[0].send({ type: 'start' });
    const ranks = await Promise.all(clients.map((c) => c.finished(60000)));
    const r = srv.lobby.rooms.get(room.code);
    return { srv, clients, ranks, runner: r.runner, room: r };
  } catch (e) { clients.forEach((c) => c.close()); await srv.close(); throw e; }
}

test('4 個機器人經 ws 打完一首：全員收到同一份名次；伺服器結果＝同一份輸入直接餵引擎', async () => {
  const { srv, clients, ranks, runner, room } = await playRoom();
  try {
    ranks.forEach((r) => assert.deepEqual(r, ranks[0]));
    assert.equal(ranks[0].length, 4);
    assert.ok(runner.sim.ended);
    const ok = runner.inputs.filter((x) => x.result === 'ok');
    assert.ok(ok.length > 20, '機器人有送輸入：' + ok.length);
    assert.ok(runner.sim.sides.every((s) => s.score > 0), '每席都有得分');
    // 同一份被採用的輸入、同一個種子，直接餵新的模擬（任意節奏）
    const ref = createSim({ chartId: room.chartId, seed: room.seed, loadouts: runner.sim.sides.map((s) => s.loadout) });
    ok.forEach((x) => assert.equal(ref.feed(x.seat, x.t, x.a), 'ok'));
    ref.runTo(ref.totalSteps * ref.stepSec + 3);
    assert.equal(digest(ref), digest(runner.sim), '逐位元一致');
    // 紀錄：每位的偏移（同一時鐘＝接近 0）與 RTT 都有量到
    clients.forEach((c) => { assert.ok(c.st.offsets.length >= 8); assert.ok(Number.isFinite(c.st.rtt)); });
  } finally { clients.forEach((c) => c.close()); await srv.close(); }
});

test('對時：客戶端時鐘偏差 2 秒，估計出的偏移在容許範圍內，輸入仍被正確採用', async () => {
  const { srv, clients, runner } = await playRoom({ n: 2, clockOffset: 2000, speed: 3 });
  try {
    const c = clients[1];
    // 時鐘為加速時鐘（3×）：RTT 本身以 ms 計很小；偏移估計誤差上限 ≈ rtt/2
    assert.ok(Math.abs(c.st.offset + 2000) < Math.max(50, c.st.rtt), `offset ${c.st.offset} rtt ${c.st.rtt}`);
    const mine = runner.inputs.filter((x) => x.seat === 1);
    assert.ok(mine.length > 5);
    assert.ok(mine.filter((x) => x.result === 'ok').length > mine.length * 0.8, '偏差下仍大多被採用');
  } finally { clients.forEach((x) => x.close()); await srv.close(); }
});
