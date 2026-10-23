// W9b：經 WebSocket 連線的機器人客戶端——網路層用 src/net.js（和瀏覽器客戶端同一份），本機是 BA.createReplica
// （N 席引擎、自己的座位、本機預測、套用伺服器事件與補丁）。測試與 CI 用它代替真人。
//   link：{ up, down }（server/netsim.mjs）模擬延遲。 script：[{ t, a }]——到歌曲時間 t 才送出這筆輸入（重播同一份按鍵紀錄）。
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
import './sim.mjs'; // 載入引擎與譜面
require('../src/timesync.js'); require('../src/net.js');
const BA = require('../src/engine/novaAi.js');
import { createBot } from './bot.mjs';

export function createBotClient({ url, name = 'bot', now = Date.now, tickMs = 25, pings = 8, driftEveryMs = 10000, bot: botOpts, cfgHash, link, script }) {
  const ws = new WebSocket(url);
  const box = [], waiters = [];
  let replica = null, bot = null, si = 0;
  const wake = () => waiters.splice(0).forEach((w) => w());
  const net = BA.createNetClient({
    ws, now, name, cfgHash, pings, driftEveryMs, tickMs, link,
    handlers: {
      prepare(m) {
        replica = BA.createReplica({ chartId: m.chartId, seed: m.seed, loadouts: m.loadouts, seat: m.seat });
        if (!script) {
          bot = createBot(replica.sim, m.seat, m.seed, { ...botOpts, feed: (_s, t, a) => { const r = replica.press(t, a); if (r) net.send({ type: 'input', t: r.t, a: r.a }); } });
        }
        net.ready();
      },
      tick(T) {
        if (script) { while (si < script.length && script[si].t <= T) { const x = script[si++]; replica.sim.feed(replica.seat, x.t, x.a); net.send({ type: 'input', t: x.t, a: x.a }); } replica.runTo(T); }
        else bot.think(replica.runTo(T));
      },
      message(m) { if (m.type === 'ranking' && replica) { const { patchLog, castLog, ...stats } = replica.stats; net.report({ stats: { ...stats, fieldMismatch: undefined } }); }
        box.push(m); if (replica) replica.onServer(m.type === 'ev' ? m.e : m); wake(); },
    },
  });
  const st = net.st;
  const opened = new Promise((resolve, reject) => { ws.onopen = resolve; ws.addEventListener('error', () => reject(new Error('ws error'))); });
  const wait = async (pred, ms = 20000) => {
    const end = Date.now() + ms;
    for (;;) {
      const v = pred();
      if (v) return v;
      if (Date.now() > end) throw new Error('botClient timeout');
      await new Promise((r) => { waiters.push(r); setTimeout(r, 50); });
    }
  };
  const api = {
    st, box, send: net.send, wait,
    get replica() { return replica; },
    get sim() { return replica && replica.sim; },
    async hello() { await opened; net.hello(); await wait(() => st.id); return api; },
    async join(room) { net.join(room); await wait(() => st.room); return st.room; },
    async finished(ms) { await wait(() => st.ranking, ms); return st.ranking; },
    close() { net.close(); },
  };
  return api;
}
