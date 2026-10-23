// W9b 步驟 5：對時。NTP 式偏移估計的誤差量測，以及比賽中的漂移紀錄。
import test from 'node:test';
import assert from 'node:assert/strict';
import { sample, estimate, driftOf } from '../server/timesync.mjs';
import { createServer } from '../server/server.mjs';
import { createBotClient } from '../server/botClient.mjs';

function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// 模擬 n 次 ping。trueOffset＝伺服器時鐘 − 客戶端時鐘；單程延遲＝rtt/2 ± jitter（上下行各自獨立抖動）
function run({ trueOffset, rtt, jitter, n = 10, seed = 1, asym = 0 }) {
  const r = mulberry(seed);
  const out = [];
  let c = 1000;
  for (let i = 0; i < n; i++) {
    const up = Math.max(1, rtt / 2 + asym + (r() * 2 - 1) * jitter), down = Math.max(1, rtt / 2 - asym + (r() * 2 - 1) * jitter);
    const c0 = c, s = c0 + up + trueOffset, c1 = c0 + up + down;
    out.push(sample(c0, c1, s));
    c = c1 + 100;
  }
  return out;
}

test('sample／estimate：對稱延遲且無抖動時，偏移估計完全準確', () => {
  for (const trueOffset of [-2000, -17, 0, 350, 2000]) for (const rtt of [20, 100, 300]) {
    const e = estimate(run({ trueOffset, rtt, jitter: 0 }));
    assert.ok(Math.abs(e.offset - trueOffset) < 1e-9, `${trueOffset}/${rtt}`);
    assert.equal(e.bound, e.rtt / 2);
  }
  assert.equal(estimate([]), null);
});

test('取往返最短的樣本；誤差永遠不超過該樣本的 rtt/2（理論上界）', () => {
  const s = [{ rtt: 90, offset: 5 }, { rtt: 40, offset: 7 }, { rtt: 60, offset: 1 }];
  assert.deepEqual(estimate(s), { offset: 7, rtt: 40, bound: 20, n: 3 });
  for (let seed = 1; seed <= 300; seed++) {
    const rtt = 20 + (seed * 37) % 281, off = ((seed * 7919) % 4001) - 2000;
    const e = estimate(run({ trueOffset: off, rtt, jitter: rtt * 0.4, seed }));
    assert.ok(Math.abs(e.offset - off) <= e.bound + 1e-9, `seed ${seed}`);
  }
});

test('區網條件（偏移 ±2 s、RTT 20～300 ms、抖動 ±30 ms）：10 次 ping 的估計誤差全部在 ±30 ms 內', () => {
  let worst = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const rtt = 20 + (seed * 53) % 281, off = ((seed * 104729) % 4001) - 2000;
    const e = estimate(run({ trueOffset: off, rtt, jitter: 30, n: 10, seed }));
    worst = Math.max(worst, Math.abs(e.offset - off));
  }
  console.log(`# 區網抖動 ±30 ms、10 次 ping：最大誤差 ${worst.toFixed(1)} ms（400 組）`);
  assert.ok(worst <= 30, `最大誤差 ${worst}`);
});

test('已知限制：上下行長期不對稱時，誤差 = 不對稱量的一半，ping 本身無法偵測（寫進報告）', () => {
  const e = estimate(run({ trueOffset: 500, rtt: 100, jitter: 0, asym: 40 })); // 上行 90、下行 10
  assert.ok(Math.abs(Math.abs(e.offset - 500) - 40) < 1e-9, '誤差 40 ms = (90−10)/2');
});

test('ping 次數的效果：8～10 次比 3 次的最壞誤差小（量測，不是規格）', () => {
  const worst = (n) => { let w = 0; for (let seed = 1; seed <= 300; seed++) { const off = 123; const e = estimate(run({ trueOffset: off, rtt: 120, jitter: 30, n, seed })); w = Math.max(w, Math.abs(e.offset - off)); } return w; };
  const w3 = worst(3), w10 = worst(10);
  console.log(`# 最壞誤差：3 次 ping ${w3.toFixed(1)} ms，10 次 ping ${w10.toFixed(1)} ms`);
  assert.ok(w10 < w3);
});

test('driftOf：新樣本與開局估計的差', () => {
  assert.equal(driftOf({ offset: 100 }, { offset: 108 }), 8);
});

test('比賽中的漂移紀錄：客戶端週期性 ping，只記錄、不改變開局估計', async () => {
  const t0 = Date.now(), speed = 5;
  const fast = () => t0 + (Date.now() - t0) * speed;
  const srv = createServer({ lobby: { now: fast }, runner: { now: fast, tickMs: 5, dMs: 400 } });
  const port = await srv.listen(0, '127.0.0.1');
  const cs = [0, 1].map((i) => createBotClient({ url: `ws://127.0.0.1:${port}`, name: 'c' + i, now: fast, tickMs: 5, driftEveryMs: 300, cfgHash: srv.lobby.cfgHash }));
  try {
    await Promise.all(cs.map((c) => c.hello()));
    const r = await cs[0].join(); await cs[1].join(r.code);
    cs[0].send({ type: 'setup', n: 2, chartId: 'practice' }); cs[0].send({ type: 'start' });
    await Promise.all(cs.map((c) => c.finished(60000)));
    for (const c of cs) {
      assert.ok(c.st.drift.length >= 2, '比賽中有漂移樣本：' + c.st.drift.length);
      assert.equal(c.st.offset, c.st.est.offset, '開局後估計不被改動');
      assert.ok(c.st.drift.every((d) => Math.abs(d.drift) < 100), '同一時鐘，漂移應≈0：' + JSON.stringify(c.st.drift.map((d) => +d.drift.toFixed(1))));
    }
  } finally { cs.forEach((c) => c.close()); await srv.close(); }
});
