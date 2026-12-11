// W9b 房間／座位邏輯：與傳輸層無關（每個連線只要有 send(obj)），所以不開 socket 就能測。
// 流程：hello → join → （房主 setup）→ 房主 start → 各座 prepare → 全員 ready → start{startAt}。
// 規格：docs/construction/w9b-guidance.md §2.3、§2.5、§2.5b。
import { createRequire } from 'node:module';
import { secureRand, createFailBudget } from './guard.mjs';
const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
require('../charts/manifest.js');
require('../src/timesync.js'); require('../src/net.js');

export const MAX_SEATS = 4;
export const MIN_SEATS = 2;
export const COUNTDOWN_MS = 3000;
export const DEFAULT_LOADOUT = ['OVERDRIVE', 'FOG', 'LOCK'];

/** 規則版本戳：CONFIG 與譜面清單任一不同就不能同桌。 */
export function cfgHash() {
  return BA.cfgHash();
}

const chartIds = () => BA.manifest.map((f) => f.replace(/\.js$/, ''));
const cleanName = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, '').trim().slice(0, 12);

export function createLobby(opts = {}) {
  const now = opts.now || Date.now;
  const rand = opts.rand || secureRand; // 房間碼與種子：密碼學安全亂數（Math.random 可預測；測試可注入固定值）
  const codeLength = opts.codeLength || 4;          // 房號位數：區網 4（手打方便）；正式環境 6（見 guard.lobbyDefaults）
  const hideRoomState = !!opts.hideRoomState;        // 正式環境：找不到／已開打／已滿都回同一個錯誤，不讓人用錯誤碼探測哪些房間存在
  const maxRooms = opts.maxRooms || 200;             // 同時存在的房間上限，避免有人開滿記憶體
  const failBudget = opts.failBudget || createFailBudget(); // 每 IP 猜房號的失敗預算
  const onStart = opts.onStart || (() => {});
  const hash = cfgHash();
  const clients = new Map(); // id → { id, name, send, room }
  const rooms = new Map();   // code → room
  let nextId = 1;

  const send = (c, m) => { try { c.send(m); } catch (_) { /* 連線已死，close 事件會清理 */ } };
  const err = (c, code) => send(c, { type: 'error', code });

  const humans = (r) => r.members.filter((m) => m.connected);
  const seatsOf = (r) => {
    const out = [];
    for (let i = 0; i < r.n; i++) {
      const m = r.members[i];
      out.push(m ? { i, name: m.client.name, bot: false, ready: m.ready, connected: m.connected } : { i, name: 'BOT ' + (i + 1), bot: true, ready: true, connected: true });
    }
    return out;
  };
  const roomMsg = (r) => ({ type: 'room', code: r.code, state: r.state, host: r.members[0] ? r.members[0].client.id : null, n: r.n, chartId: r.chartId, seats: seatsOf(r) });
  const broadcast = (r, m) => r.members.forEach((x) => { if (x.connected) send(x.client, typeof m === 'function' ? m(x) : m); });
  const pushRoom = (r) => broadcast(r, (x) => ({ ...roomMsg(r), seat: r.members.indexOf(x) }));

  function newCode() {
    for (let k = 0; k < 50; k++) {
      const lo = 10 ** (codeLength - 1); // 4 位時＝1000＋floor(rand×9000)，與舊版逐位元相同
      const c = String(lo + Math.floor(rand() * 9 * lo));
      if (!rooms.has(c)) return c;
    }
    return null;
  }

  function leave(c, code) {
    const r = c.room;
    if (!r) return;
    c.room = null;
    const idx = r.members.findIndex((m) => m.client === c);
    if (idx < 0) return;
    if (r.state === 'lobby' || r.state === 'loading') {
      // 還沒開打：座位前移（房主離開就由下一位接任，座位 0 永遠是房主）
      r.members.splice(idx, 1);
      if (!r.members.length) { rooms.delete(r.code); return; }
      if (r.state === 'loading') { // 有人離開就取消這次準備，回大廳
        r.state = 'lobby';
        r.members.forEach((m) => { m.ready = false; });
      }
      r.n = Math.max(r.n, MIN_SEATS, r.members.length);
      pushRoom(r);
    } else {
      // 比賽中（Q-L4）：座位保留，標記斷線；人都走光就結束房間
      r.members[idx].connected = false;
      if (r.runner && r.runner.disconnect) r.runner.disconnect(idx, code); // 試玩紀錄：誰、何時、哪個關閉碼斷線
      if (!humans(r).length) { r.state = 'closed'; rooms.delete(r.code); if (r.onEmpty) r.onEmpty(); } else pushRoom(r);
    }
  }

  function startMatch(r) {
    r.startAt = now() + COUNTDOWN_MS;
    r.state = 'playing';
    broadcast(r, { type: 'start', startAt: r.startAt });
    onStart(r);
  }

  const handlers = {
    hello(c, m) {
      if (c.name) return err(c, 'already-hello');
      if (m.cfgHash != null && m.cfgHash !== hash) { err(c, 'cfg-mismatch'); return 'close'; }
      c.name = cleanName(m.name) || 'P' + c.id;
      send(c, { type: 'welcome', id: c.id, name: c.name, cfgHash: hash, serverTime: now() });
    },
    ping(c, m) { send(c, { type: 'pong', c: m.c, s: now() }); },
    join(c, m) {
      if (!c.name) return err(c, 'no-hello');
      if (c.room) return err(c, 'already-joined');
      let r;
      if (m.room == null || m.room === '') {
        if (rooms.size >= maxRooms) return err(c, 'no-room');
        const code = newCode();
        if (!code) return err(c, 'no-room');
        r = { code, state: 'lobby', members: [], n: MIN_SEATS, chartId: 'full', loadout: DEFAULT_LOADOUT.slice(), seed: 0, startAt: 0 };
        rooms.set(code, r);
      } else {
        r = rooms.get(String(m.room));
        const miss = !r ? 'no-such-room' : r.state !== 'lobby' ? 'in-progress' : r.members.length >= MAX_SEATS ? 'room-full' : null;
        if (miss) {
          if (c.ip && failBudget.fail(c.ip)) { err(c, 'too-many'); return 'close'; } // 猜房號猜太多次：斷線
          return err(c, hideRoomState ? 'no-such-room' : miss);
        }
      }
      r.members.push({ client: c, ready: false, connected: true });
      c.room = r;
      r.n = Math.max(r.n, r.members.length);
      pushRoom(r);
    },
    setup(c, m) {
      const r = c.room;
      if (!r) return err(c, 'not-in-room');
      if (r.members[0].client !== c) return err(c, 'not-host');
      if (r.state !== 'lobby') return err(c, 'in-progress');
      if (m.n != null) {
        const n = Number(m.n);
        if (!Number.isInteger(n) || n < MIN_SEATS || n > MAX_SEATS || n < r.members.length) return err(c, 'bad-n');
        r.n = n;
      }
      if (m.chartId != null) {
        if (!chartIds().includes(m.chartId)) return err(c, 'bad-chart');
        r.chartId = m.chartId;
      }
      pushRoom(r);
    },
    start(c) {
      const r = c.room;
      if (!r) return err(c, 'not-in-room');
      if (r.members[0].client !== c) return err(c, 'not-host');
      if (r.state !== 'lobby') return err(c, 'in-progress');
      r.seed = Math.floor(rand() * 0x7fffffff);
      r.state = 'loading';
      r.members.forEach((x) => { x.ready = false; });
      const seats = seatsOf(r).map((s) => ({ i: s.i, name: s.name, bot: s.bot }));
      const loadouts = seats.map(() => r.loadout.slice()); // 線上標準化：每席同一組
      broadcast(r, (x) => ({ type: 'prepare', seed: r.seed, chartId: r.chartId, cfgHash: hash, seat: r.members.indexOf(x), seats, loadouts }));
    },
    ready(c) {
      const r = c.room;
      if (!r || r.state !== 'loading') return err(c, 'not-loading');
      r.members.find((m) => m.client === c).ready = true;
      if (humans(r).every((m) => m.ready)) startMatch(r);
      else pushRoom(r);
    },
    // 試玩紀錄（步驟 8）：開打後客戶端回報自己量到的對時與副本統計；伺服器只收白名單欄位
    report(c, m) {
      const r = c.room;
      if (!r || !r.runner) return err(c, 'not-playing');
      r.runner.report(r.members.findIndex((x) => x.client === c), m);
    },
    input(c, m) {
      const r = c.room;
      if (!r || r.state !== 'playing' || !r.runner) return err(c, 'not-playing');
      const res = r.runner.input(r.members.findIndex((x) => x.client === c), m);
      if (res === 'bad') err(c, 'bad-input');
    },
  };

  return {
    rooms, clients, cfgHash: hash,
    /** 新連線；回傳 { message(raw), close() } 給傳輸層呼叫。 */
    connect(sendFn, meta = {}) {
      const c = { id: nextId++, name: '', send: sendFn, room: null, ip: meta.ip || '' };
      clients.set(c.id, c);
      return {
        client: c,
        message(raw) {
          let m;
          try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (_) { return err(c, 'bad-json'); }
          if (!m || typeof m !== 'object' || typeof m.type !== 'string') return err(c, 'bad-message');
          const h = handlers[m.type];
          if (!h || !Object.prototype.hasOwnProperty.call(handlers, m.type)) return err(c, 'unknown-type');
          if (m.type !== 'hello' && m.type !== 'ping' && !c.name) return err(c, 'no-hello');
          return h(c, m);
        },
        close(code) { leave(c, code); clients.delete(c.id); },
      };
    },
  };
}
