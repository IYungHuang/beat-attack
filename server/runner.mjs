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
  const disconnects = [];      // 比賽中斷線紀錄：{ seat, simTime, code }
  const reports = [];          // 各座位客戶端回報的對時／副本統計（試玩紀錄，步驟 8）
  let logFile = null;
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
    writeLog();
  }

  function writeLog() {
    if (!logDir) return;
    try {
      fs.mkdirSync(logDir, { recursive: true });
      if (!logFile) logFile = path.join(logDir, `${new Date(now()).toISOString().replace(/[:.]/g, '-')}-${room.code}.json`);
      const rec = { room: room.code, chartId: room.chartId, seed: room.seed, n, humans: room.members.length, dMs, tickMs, maxLagSec: maxLag,
        ranking: sim.ranking(), late: sim.stats.late, rejected: sim.stats.rejected, applied: sim.stats.applied, reports, disconnects, inputs };
      fs.writeFileSync(logFile, JSON.stringify(rec, null, 1));
    } catch (e) { console.error('[runner] 寫紀錄失敗', e.message); }
  }
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
  function cleanReport(m) { // 白名單＋長度限制：紀錄由客戶端提供，不信任
    const o = { offset: num(m.offset), rtt: num(m.rtt), bound: num(m.bound), samples: num(m.samples), late: num(m.late) };
    o.drift = Array.isArray(m.drift) ? m.drift.slice(0, 30).map((d) => ({ rtt: num(d && d.rtt), drift: num(d && d.drift) })) : [];
    if (m.stats && typeof m.stats === 'object') { o.stats = {}; Object.keys(m.stats).slice(0, 20).forEach((k) => { if (num(m.stats[k]) !== null) o.stats[k] = m.stats[k]; }); }
    if (m.perf && typeof m.perf === 'object') { o.perf = {}; Object.keys(m.perf).slice(0, 30).forEach((k) => { if (num(m.perf[k]) !== null) o.perf[k] = m.perf[k]; }); }
    ['dpr', 'mem', 'cores', 'at'].forEach((k) => { if (num(m[k]) !== null) o[k] = m[k]; });
    if (m.audio && typeof m.audio === 'object') { o.audio = {}; ['base', 'out', 'lagMs', 'userMs'].forEach((k) => { if (num(m.audio[k]) !== null) o.audio[k] = m.audio[k]; }); }
    if (typeof m.screen === 'string') o.screen = m.screen.slice(0, 20);
    if (typeof m.ua === 'string') o.ua = m.ua.slice(0, 160);
    return o;
  }

  const runner = {
    sim, dMs, bots, inputs, reports, disconnects,
    tick,
    start() { if (!timer) timer = setInterval(tick, tickMs); return runner; },
    stop() { done = true; clearInterval(timer); },
    get done() { return done; },
    /** 斷線（比賽中）。 */
    disconnect(seat, code) { disconnects.push({ seat, simTime: Math.round(sim.time * 100) / 100, code: num(code) }); writeLog(); },
    /** 客戶端回報（試玩紀錄）；比賽結束前後都收，每收一份就重寫紀錄檔。 */
    report(seat, msg) {
      if (seat < 0 || seat >= n) return;
      // 合併：比賽中的定期回報（perf）不能蓋掉結算時的統計；perf 每 10 秒一窗，保留歷史（最多 60 窗）
      const prev = reports[seat] || {}, cur = cleanReport(msg);
      const perfHist = (prev.perfHist || []).concat(cur.perf ? [{ at: cur.at, ...cur.perf }] : []).slice(-60);
      reports[seat] = { ...prev, ...cur, stats: cur.stats || prev.stats, perfHist };
      writeLog();
    },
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
