// W9b 步驟 3：經 WebSocket 連線的機器人客戶端。行為與真客戶端相同——hello、join、對時 ping、prepare→本機建引擎→ready、
// start 後依本機時鐘算歌曲時間、把輸入（帶歌曲時間）送給伺服器。測試與 CI 用它代替真人。
// 本機引擎目前只吃自己的輸入（尚未套用伺服器事件），所以干擾發生後本機看到的牌可能和伺服器不同；
// 套用伺服器事件與一致性量測是步驟 6／4 的事。伺服器的分數永遠是權威。
import { createSim, GRID } from './sim.mjs';
import { createBot } from './bot.mjs';
import { sample, estimate, driftOf } from './timesync.mjs';

// link：{ up, down }（server/netsim.mjs 的 createLink）模擬上行／下行延遲。
// script：[{ t, a }]——不用機器人決策，改成「到歌曲時間 t 才送出這筆輸入」，用來在不同延遲下重播同一份輸入。
export function createBotClient({ url, name = 'bot', now = Date.now, tickMs = 25, pings = 8, driftEveryMs = 10000, bot: botOpts, cfgHash, link, script }) {
  const ws = new WebSocket(url);
  const box = [];
  const waiters = [];
  const st = { id: null, seat: -1, room: null, offset: 0, rtt: Infinity, offsets: [], drift: [], est: null, late: 0, errors: [], ranking: null, seats: [], startAt: 0, prepare: null };
  let sim = null, bot = null, timer = null, driftTimer = null, pingN = 0, si = 0;
  const raw = (m) => ws.send(JSON.stringify(m));
  const send = (m) => (link && link.up ? link.up.deliver(() => raw(m)) : raw(m));
  const wake = () => waiters.splice(0).forEach((w) => w());
  const wait = async (pred, ms = 20000) => {
    const end = Date.now() + ms;
    for (;;) {
      const v = pred();
      if (v) return v;
      if (Date.now() > end) throw new Error('botClient timeout');
      await new Promise((r) => { waiters.push(r); setTimeout(r, 50); });
    }
  };
  const ping = () => { st.pingSent = now(); send({ type: 'ping', c: ++pingN }); };
  

  function onMessage(m) {
    box.push(m);
    switch (m.type) {
      case 'welcome': st.id = m.id; st.welcome = m; ping(); break;
      case 'pong': {
        const sm = sample(st.pingSent, now(), m.s);
        if (st.startAt) { st.drift.push({ rtt: sm.rtt, drift: driftOf(st.est, sm) }); break; } // 比賽中：只記錄，不調整
        st.offsets.push(sm);
        st.est = estimate(st.offsets);
        st.offset = st.est.offset; st.rtt = st.est.rtt;
        if (st.offsets.length < pings) ping(); else st.synced = true;
        break;
      }
      case 'room': st.room = m; st.seat = m.seat; break;
      case 'prepare': {
        st.prepare = m; st.seat = m.seat;
        sim = createSim({ chartId: m.chartId, seed: m.seed, loadouts: m.loadouts });
        if (!script) bot = createBot(sim, m.seat, m.seed, { ...botOpts, feed: (s, t, a) => { sim.feed(s, t, a); send({ type: 'input', t, a }); } });
        wait(() => st.synced).then(() => send({ type: 'ready' }));
        break;
      }
      case 'start':
        st.startAt = m.startAt;
        if (driftEveryMs) driftTimer = setInterval(ping, driftEveryMs);
        timer = setInterval(() => {
          const T = (now() + st.offset - st.startAt) / 1000;
          if (T < 0) return;
          if (script) { while (si < script.length && script[si].t <= T) { send({ type: 'input', t: script[si].t, a: script[si].a }); si++; } } else bot.think(sim.runTo(T));
        }, tickMs);
        break;
      case 'late': st.late++; break;
      case 'error': st.errors.push(m.code); break;
      case 'seat': st.seats[m.i] = m; break;
      case 'ranking': st.ranking = m.rows; clearInterval(timer); clearInterval(driftTimer); break;
      default:
    }
    wake();
  }
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (link && link.down) link.down.deliver(() => onMessage(m)); else onMessage(m); };
  const opened = new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('ws error')); });

  const api = {
    st, box, send, wait,
    get sim() { return sim; },
    async hello() { await opened; send({ type: 'hello', name, cfgHash }); await wait(() => st.id); return api; },
    async join(room) { send({ type: 'join', room }); await wait(() => st.room); return st.room; },
    async finished(ms) { await wait(() => st.ranking, ms); return st.ranking; },
    close() { clearInterval(timer); clearInterval(driftTimer); try { ws.close(); } catch (_) { /* 已關 */ } },
  };
  return api;
}
