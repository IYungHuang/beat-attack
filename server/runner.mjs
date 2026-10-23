// W9b 步驟 2：把一個房間的對局接上時鐘與網路。模擬時間 = 伺服器時鐘（扣掉開局時刻）− 緩衝 D（w9b-guidance §2.2）。
// 邏輯都在 sim.mjs；這裡只管計時器、轉發事件、座位狀態補丁、遲到通知、結算與試玩紀錄。
import fs from 'node:fs';
import path from 'node:path';
import { createSim, effectiveD } from './sim.mjs';
import { createBot } from './bot.mjs';

// 轉發給客戶端的事件（跨玩家、客戶端本機引擎自己算不出來的）；其餘由客戶端自己的引擎產生
const FORWARD = new Set(['cast', 'castQueued', 'skim', 'ability', 'abilityDone', 'timestopEnd', 'cleansed', 'locked', 'end']);
const PATCH = ['score', 'combo', 'maxCombo', 'energy', 'layerMeter', 'hits', 'misses', 'wrongs', 'harmonies'];
const strip = (k, v) => (k === 'base' || k === 'sec' || k === 'dealPlan' || k === 'tr' ? undefined : v);

export function createRunner(room, opts = {}) {
  const now = opts.now || Date.now;
  const tickMs = opts.tickMs || 25;
  const logDir = opts.logDir === undefined ? null : opts.logDir;
  const n = room.n;
  const sim = createSim({ chartId: room.chartId, seed: room.seed, loadouts: Array.from({ length: n }, () => room.loadout.slice()) });
  const dMs = effectiveD(sim.chart.bpm, opts.dMs == null ? Number(process.env.BA_SIM_DELAY_MS) || 250 : opts.dMs);
  const bots = [];
  for (let i = room.members.length; i < n; i++) bots.push(createBot(sim, i, room.seed, opts.bot));
  const inputs = [];           // 套用或丟棄的所有人類輸入（試玩紀錄與回放驗證用）
  const lastPatch = [];
  let timer = null, done = false, maxLag = 0;

  const send = (m) => room.members.forEach((x) => { if (x.connected) { try { x.client.send(m); } catch (_) { /* 連線已死 */ } } });
  const toSeat = (i, m) => { const x = room.members[i]; if (x && x.connected) { try { x.client.send(m); } catch (_) { /* 同上 */ } } };

  function tick() {
    if (done) return;
    const T = (now() - room.startAt) / 1000 - dMs / 1000;
    if (T < 0) return;
    maxLag = Math.max(maxLag, sim.time > 0 ? T - sim.time : 0);
    const ev = sim.runTo(T);
    bots.forEach((b) => b.think(ev));
    for (const e of ev) {
      if (!FORWARD.has(e.type)) continue;
      try { send({ type: 'ev', e: JSON.parse(JSON.stringify(e, strip)) }); } catch (_) { /* 事件含無法序列化的欄位就略過 */ }
    }
    sim.sides.forEach((s, i) => {
      const p = PATCH.map((k) => s[k]);
      const key = p.join(',');
      if (lastPatch[i] === key) return;
      lastPatch[i] = key;
      const o = { type: 'seat', i, T: sim.time }; PATCH.forEach((k, j) => { o[k] = p[j]; });
      send(o);
    });
    if (sim.ended) finish();
  }

  function finish() {
    done = true;
    clearInterval(timer);
    room.state = 'finished';
    const ranking = sim.ranking();
    send({ type: 'ranking', rows: ranking });
    if (logDir) {
      try {
        fs.mkdirSync(logDir, { recursive: true });
        const rec = { room: room.code, chartId: room.chartId, seed: room.seed, n, humans: room.members.length, dMs, tickMs, maxLagSec: maxLag,
          ranking, late: sim.stats.late, rejected: sim.stats.rejected, applied: sim.stats.applied, inputs };
        fs.writeFileSync(path.join(logDir, `${new Date(now()).toISOString().replace(/[:.]/g, '-')}-${room.code}.json`), JSON.stringify(rec, null, 1));
      } catch (e) { console.error('[runner] 寫紀錄失敗', e.message); }
    }
  }

  const runner = {
    sim, dMs, bots, inputs,
    tick,
    start() { if (!timer) timer = setInterval(tick, tickMs); return runner; },
    stop() { done = true; clearInterval(timer); },
    get done() { return done; },
    /** 收到 input{t, a}；seat＝座位索引。 */
    input(seat, msg) {
      if (done || typeof msg.t !== 'number') return 'bad';
      const r = sim.feed(seat, msg.t, msg.a);
      inputs.push({ seat, t: msg.t, a: msg.a, result: r });
      if (r === 'late') toSeat(seat, { type: 'late', t: msg.t });
      return r;
    },
  };
  room.onEmpty = () => runner.stop();
  return runner;
}
