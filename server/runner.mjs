// W9b 步驟 2：把一個房間的對局接上時鐘與網路。模擬時間 = 伺服器時鐘（扣掉開局時刻）− 緩衝 D（w9b-guidance §2.2）。
// 邏輯都在 sim.mjs；這裡只管計時器、轉發事件、座位狀態補丁、遲到通知、結算與試玩紀錄。
import fs from 'node:fs';
import path from 'node:path';
import { createSim, effectiveD, cleanAct } from './sim.mjs';
import { createBot } from './bot.mjs';

// 轉發給客戶端的事件（跨玩家、客戶端本機引擎自己算不出來的）；其餘由客戶端自己的引擎產生
const FORWARD = new Set(['cast', 'castQueued', 'skim', 'ability', 'abilityDone', 'timestopEnd', 'cleansed', 'locked', 'end']);
const PATCH = ['score', 'combo', 'maxCombo', 'energy', 'layerMeter', 'hits', 'misses', 'wrongs', 'harmonies'];
const strip = (k, v) => (k === 'base' || k === 'sec' || k === 'dealPlan' || k === 'tr' ? undefined : v);

// 資源上限（W9b 審查：客戶端可以用大量 input／report 讓伺服器忙到掛掉）
const LOG_MIN_INTERVAL_MS = 500;                // 紀錄檔最多每 0.5 秒寫一次（真實時間）；結束與停止時一定寫完整版
const MAX_LOGGED_INPUTS = 20000;                // 紀錄最多留這麼多筆輸入（一場正常比賽約數千筆）
const INPUT_BUCKET = { cap: 120, perSec: 60 };  // 每席輸入速率：容量 120、每秒補 60（真人連打也遠低於此）；超過的直接丟棄、不回應

export function createRunner(room, opts = {}) {
  const now = opts.now || Date.now;
  const tickMs = opts.tickMs || 25;
  const logDir = opts.logDir === undefined ? null : opts.logDir;
  const maxInputs = opts.maxLoggedInputs == null ? MAX_LOGGED_INPUTS : opts.maxLoggedInputs; // 測試可覆寫
  const bucketCfg = opts.inputBucket || INPUT_BUCKET;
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
  let lastWrite = 0, writeTimer = null, logWrites = 0, droppedInputs = 0, inputsTruncated = false;
  const buckets = [];          // 每席的輸入速率桶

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
      if (s.rb) p.push(s.rb.streak, s.rb.feverUntil, s.rb.feverNeed); // W23d：律動（其他玩家小面板的倍率／FEVER）
      const key = p.join(',');
      if (lastPatch[i] === key) return;
      lastPatch[i] = key;
      const o = { type: 'seat', i, T: sim.time }; PATCH.forEach((k, j) => { o[k] = p[j]; });
      if (s.rb) { o.rbStreak = s.rb.streak; o.rbFever = s.rb.feverUntil; o.rbNeed = s.rb.feverNeed; }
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
    writeLog(true);
  }

  // 寫紀錄會重寫整個檔案（同步），客戶端可以一直送 report／斷線：節流成最多每 LOG_MIN_INTERVAL_MS 一次，
  // 期間的更新合併成一次尾端寫入；force（結算）與 stop() 一定寫出最新內容。
  function writeLog(force) {
    if (!logDir) return;
    const t = Date.now();
    if (!force && t - lastWrite < LOG_MIN_INTERVAL_MS) {
      if (!writeTimer) { writeTimer = setTimeout(writeLogNow, LOG_MIN_INTERVAL_MS - (t - lastWrite)); if (writeTimer.unref) writeTimer.unref(); }
      return;
    }
    writeLogNow();
  }
  function writeLogNow() {
    if (!logDir) return;
    if (writeTimer) { clearTimeout(writeTimer); writeTimer = null; }
    lastWrite = Date.now(); logWrites++;
    try {
      fs.mkdirSync(logDir, { recursive: true });
      if (!logFile) logFile = path.join(logDir, `${new Date(now()).toISOString().replace(/[:.]/g, '-')}-${room.code}.json`);
      const rec = { room: room.code, chartId: room.chartId, seed: room.seed, n, humans: room.members.length, dMs, tickMs, maxLagSec: maxLag,
        ranking: sim.ranking(), late: sim.stats.late, rejected: sim.stats.rejected, applied: sim.stats.applied, reports, disconnects, inputs, droppedInputs, inputsTruncated };
      fs.writeFileSync(logFile, JSON.stringify(rec, null, 1));
    } catch (e) { console.error('[runner] 寫紀錄失敗', e.message); }
  }
  function takeInput(seat) {
    const t = Date.now();
    const b = buckets[seat] || (buckets[seat] = { tokens: bucketCfg.cap, at: t });
    b.tokens = Math.min(bucketCfg.cap, b.tokens + ((t - b.at) / 1000) * bucketCfg.perSec);
    b.at = t;
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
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
    /** 測試與除錯用：實際寫檔次數、因速率丟棄的輸入數、紀錄是否被截斷。 */
    get limits() { return { logWrites, droppedInputs, inputsTruncated }; },
    tick,
    start() { if (!timer) timer = setInterval(tick, tickMs); return runner; },
    stop() { done = true; clearInterval(timer); if (writeTimer) writeLogNow(); },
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
      if (!takeInput(seat)) { droppedInputs++; return 'drop'; } // 超過速率：丟棄、不回應（回應只會放大流量）
      const r = sim.feed(seat, msg.t, msg.a);
      // 只記清理過的動作（原樣存會讓客戶端塞任意內容進紀錄），且最多 MAX_LOGGED_INPUTS 筆
      if (inputs.length < maxInputs) inputs.push({ seat, t: msg.t, a: cleanAct(msg.a), result: r });
      else inputsTruncated = true;
      if (r === 'late') toSeat(seat, { type: 'late', t: msg.t });
      return r;
    },
  };
  room.onEmpty = () => runner.stop();
  return runner;
}
