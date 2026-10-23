// W9b 步驟 4：延遲注入。同一份輸入在不同網路延遲下重播（真時鐘），判定不受延遲影響——
// 只要輸入沒超過落後緩衝 D，每位玩家的分數與零延遲時逐位元相同；超過的算 late，另計。
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createServer } from '../server/server.mjs';
import { createBotClient } from '../server/botClient.mjs';
import { createLink } from '../server/netsim.mjs';
import { createSim } from '../server/sim.mjs';

const sha = (x) => crypto.createHash('sha1').update(x).digest('hex');
const norm = (k, v) => (k === 'base' || k === 'dealPlan' || k === 'sec' ? undefined : v);
const digest = (sim) => sha(JSON.stringify(sim.match.snapshot()) + '|' + JSON.stringify(sim.ranking()) + '|' + sha(JSON.stringify(sim.events, norm)));
const N = 4, CHART = 'practice', D_MS = 400;

async function room({ speed = 1, nowOf, makeClient, runnerOpts }) {
  const t0 = Date.now();
  const fast = () => t0 + (Date.now() - t0) * speed;
  const srv = createServer({ lobby: { now: fast }, runner: { now: fast, tickMs: 5, dMs: D_MS, ...runnerOpts } });
  const port = await srv.listen(0, '127.0.0.1');
  const clients = [];
  try {
    for (let i = 0; i < N; i++) clients.push(createBotClient({ url: `ws://127.0.0.1:${port}`, name: 'p' + i, now: fast, tickMs: 5, cfgHash: srv.lobby.cfgHash, ...makeClient(i) }));
    await Promise.all(clients.map((c) => c.hello()));
    const r = await clients[0].join();
    for (let i = 1; i < N; i++) await clients[i].join(r.code);
    clients[0].send({ type: 'setup', n: N, chartId: CHART });
    clients[0].send({ type: 'start' });
    await Promise.all(clients.map((c) => c.finished(90000)));
    const rm = srv.lobby.rooms.get(r.code);
    return { clients, runner: rm.runner, room: rm, close: async () => { clients.forEach((c) => c.close()); await srv.close(); } };
  } catch (e) { clients.forEach((c) => c.close()); await srv.close(); throw e; }
}

// 腳本：先用加速時鐘讓機器人打一場，取伺服器採用的輸入當「玩家按鍵紀錄」
let script;
async function getScript() {
  if (script) return script;
  const g = await room({ speed: 5, makeClient: () => ({}) });
  try {
    script = Array.from({ length: N }, (_, s) => g.runner.inputs.filter((x) => x.seat === s && x.result === 'ok').sort((a, b) => a.t - b.t).map((x) => ({ t: x.t, a: x.a })));
    script.seed = g.room.seed;
  } finally { await g.close(); }
  return script;
}
const reference = (sc, seed) => {
  const ref = createSim({ chartId: CHART, seed, loadouts: Array.from({ length: N }, () => ['OVERDRIVE', 'FOG', 'LOCK']) });
  sc.forEach((list, seat) => list.forEach((x) => assert.equal(ref.feed(seat, x.t, x.a), 'ok')));
  ref.runTo(ref.totalSteps * ref.stepSec + 3);
  return ref;
};

const LINKS = {}; // 場景 → 各玩家的 link（驗證延遲與尖峰真的發生）
const track = (name, i, link) => { (LINKS[name] = LINKS[name] || [])[i] = link; return { link }; };
const SCENARIOS = {
  none: () => ({}),
  lan: (i) => track('lan', i, { up: createLink({ delayMs: 50, jitterMs: 30, seed: 10 + i }), down: createLink({ delayMs: 50, jitterMs: 30, seed: 20 + i }) }),
  lanSpike: (i) => track('lanSpike', i, { up: createLink({ delayMs: 50, jitterMs: 30, spikeMs: 150, spikeP: 0.03, seed: 30 + i }), down: createLink({ delayMs: 50, jitterMs: 30, seed: 40 + i }) }),
};

test('判定不受延遲影響：零延遲、50±30 ms、50±30 ms＋偶發尖峰，分數與直接餵引擎逐位元相同', { timeout: 120000 }, async () => {
  const sc = await getScript();
  assert.ok(sc.every((l) => l.length > 5), '每位都有按鍵紀錄');
  const total = sc.reduce((a, l) => a + l.length, 0);
  const runs = await Promise.all(Object.entries(SCENARIOS).map(async ([name, mk]) => [name, await room({ makeClient: (i) => ({ ...mk(i), script: sc[i] }), runnerOpts: {} })]));
  try {
    assert.ok(LINKS.lan.every((l) => l.up.stats.n > 5 && l.up.stats.maxMs >= 50), '延遲確實有注入');
    assert.ok(LINKS.lanSpike.reduce((a, l) => a + l.up.stats.spikes, 0) > 0, '尖峰確實發生');
    // 同一場的種子不同（每個房間各自抽），所以直接餵引擎要用各房自己的種子；腳本本身與種子無關的部分（時間戳、動作）不變
    for (const [name, r] of runs) {
      const late = r.runner.sim.stats.late.length;
      assert.equal(late, 0, `${name}: 不該有遲到（D=${D_MS} ms，最大單程延遲遠小於）`);
      assert.equal(r.runner.inputs.filter((x) => x.result === 'ok').length, total, `${name}: 輸入全數採用`);
      const ref = reference(sc, r.room.seed);
      assert.equal(digest(r.runner.sim), digest(ref), `${name}: 與直接餵引擎逐位元一致`);
      assert.deepEqual(r.runner.sim.ranking(), ref.ranking());
      r.clients.forEach((c) => assert.ok(Math.abs(c.st.offset) < 120, `${name}: 對時偏移 ${c.st.offset.toFixed(0)} ms（同一時鐘，應≈0）`));
    }
  } finally { await Promise.all(runs.map(([, r]) => r.close())); }
});

test('超過 D 的輸入：算 late、通知該玩家、其餘照常；採用的輸入仍與直接餵引擎一致', { timeout: 120000 }, async () => {
  const sc = await getScript();
  // 玩家 2 的上行有 1.2 s 尖峰（> D）；其他人正常
  const r = await room({ makeClient: (i) => ({ script: sc[i], link: i === 2 ? { up: createLink({ delayMs: 20, spikeMs: 1200, spikeP: 0.15, seed: 77 }) } : undefined }) });
  try {
    const late = r.runner.sim.stats.late;
    assert.ok(late.length > 0, '尖峰造成遲到');
    assert.ok(late.every((x) => x.seat === 2), '只有玩家 2 受影響：' + JSON.stringify([...new Set(late.map((x) => x.seat))]));
    assert.equal(r.clients[2].st.late, late.length, '玩家 2 收到對應的 late 通知');
    assert.ok(r.clients.filter((_, i) => i !== 2).every((c) => c.st.late === 0));
    const ok = r.runner.inputs.filter((x) => x.result === 'ok');
    const ref = createSim({ chartId: CHART, seed: r.room.seed, loadouts: Array.from({ length: N }, () => ['OVERDRIVE', 'FOG', 'LOCK']) });
    ok.forEach((x) => ref.feed(x.seat, x.t, x.a));
    ref.runTo(ref.totalSteps * ref.stepSec + 3);
    assert.equal(digest(r.runner.sim), digest(ref));
  } finally { await r.close(); }
});
