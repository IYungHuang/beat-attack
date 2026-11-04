// W9b 步驟 4：網路延遲模擬（測試用）。包住一條連線的一個方向：固定延遲＋抖動＋偶發尖峰。
// 像 TCP 一樣保持先進先出——一則訊息被尖峰拖住，後面的訊息也跟著等（行頭阻塞），所以不會亂序。
function mulberry(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** spec: { delayMs, jitterMs（± 均勻）, spikeMs, spikeP（每則訊息遇到尖峰的機率）, seed } */
export function createLink(spec = {}) {
  const { delayMs = 0, jitterMs = 0, spikeMs = 0, spikeP = 0, seed = 1 } = spec;
  const rng = mulberry(seed);
  let tail = 0; // 前一則訊息預計到達的時刻（ms，real time）
  const queue = []; // 排隊中的訊息，到達時刻遞增
  let timer = null;
  const stats = { n: 0, spikes: 0, maxMs: 0 };
  // 只用一個計時器盯佇列開頭：每則各開一個 setTimeout 會亂序（計時器以事件迴圈的舊時間起算，同一輪裡晚排的等待時間短，反而先到）
  function arm() {
    if (timer === null && queue.length) timer = setTimeout(drain, Math.max(0, queue[0].at - Date.now()));
  }
  function drain() {
    timer = null;
    try { while (queue.length && queue[0].at <= Date.now()) queue.shift().fn(); } finally { arm(); }
  }
  return {
    stats,
    /** 排程 fn 在模擬的網路延遲之後執行；回傳該則訊息的單程延遲（ms）。 */
    deliver(fn) {
      let d = delayMs + (jitterMs ? (rng() * 2 - 1) * jitterMs : 0);
      if (spikeP && rng() < spikeP) { d += spikeMs; stats.spikes++; }
      d = Math.max(0, d);
      const at = Math.max(Date.now() + d, tail);
      tail = at;
      const wait = at - Date.now();
      stats.n++; stats.maxMs = Math.max(stats.maxMs, wait);
      if (wait <= 0 && !queue.length) fn(); else { queue.push({ at, fn }); arm(); }
      return wait;
    },
  };
}
