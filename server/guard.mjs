// 伺服器抗濫用的小工具（純函式／小工廠，不碰 socket，可單獨測試）。W9b 審查（2026-10-24）找到：
// 沒有連線數與訊息速率限制、沒有心跳與背壓、房間碼太短又用 Math.random、訊息處理沒有保險。
// 區網試玩（預設）維持寬鬆；正式環境（NODE_ENV=production）用 guardDefaults／lobbyDefaults 收緊。
import { randomInt } from 'node:crypto';

/** [0,1) 的密碼學安全亂數（房間碼、種子用；Math.random 可預測）。 */
export const secureRand = () => randomInt(0, 0x100000000) / 0x100000000;

/**
 * 客戶端 IP。伺服器前面有 Fly 代理時，socket 位址是代理的，不是玩家的；Fly 會在 Fly-Client-IP 放真實位址。
 * 只有確定在 Fly 上（trustFly）才信任這個標頭，否則任何人都能自己塞標頭來偽造 IP。
 * 前面再加 Cloudflare 代理時要改讀 CF-Connecting-IP，那是之後的決定（docs/design/backend-security-checklist.md §4A-3）。
 */
export function clientIp(req, { trustFly = false } = {}) {
  let ip = '';
  if (trustFly) { const h = req.headers && req.headers['fly-client-ip']; if (typeof h === 'string' && h.trim()) ip = h.trim(); }
  if (!ip) ip = (req.socket && req.socket.remoteAddress) || '';
  return ip.replace(/^::ffff:/, '');
}

/** 連線總數與每 IP 上限。admit(ip) 回傳「放行後要呼叫一次的 release」，超過上限回 null。 */
export function createConnGuard({ maxConn = 500, maxPerIp = 20 } = {}) {
  let total = 0;
  const perIp = new Map();
  return {
    get total() { return total; },
    admit(ip) {
      if (total >= maxConn) return null;
      const n = perIp.get(ip) || 0;
      if (n >= maxPerIp) return null;
      total++; perIp.set(ip, n + 1);
      let released = false;
      return () => {
        if (released) return; released = true;
        total--;
        const left = (perIp.get(ip) || 1) - 1;
        if (left <= 0) perIp.delete(ip); else perIp.set(ip, left);
      };
    },
  };
}

/** 令牌桶：容量 cap、每秒補 perSec；take() 取不到就回 false。 */
export function createBucket({ cap, perSec, now = Date.now }) {
  let tokens = cap, at = now();
  return {
    take() {
      const t = now();
      tokens = Math.min(cap, tokens + ((t - at) / 1000) * perSec);
      at = t;
      if (tokens < 1) return false;
      tokens -= 1;
      return true;
    },
  };
}

/** 每 IP 的「失敗次數」預算（猜房間碼這類）：windowMs 內超過 max 次就回 true（該斷線了）。 */
export function createFailBudget({ max = 20, windowMs = 60000, now = Date.now } = {}) {
  const m = new Map();
  return {
    fail(ip) {
      const t = now();
      let e = m.get(ip);
      if (!e || t - e.since > windowMs) { e = { n: 0, since: t }; m.set(ip, e); }
      e.n++;
      if (m.size > 5000) for (const [k, v] of m) if (t - v.since > windowMs) m.delete(k); // 不讓表無限長大
      return e.n > max;
    },
    get size() { return m.size; },
  };
}

/** 送訊息給客戶端；對方讀得太慢（緩衝積壓超過 maxBuffered）就直接斷線，不讓記憶體無限成長。 */
export function makeSender(ws, { maxBuffered = 1 << 20 } = {}) {
  return (m) => {
    if (ws.bufferedAmount > maxBuffered) { ws.terminate(); return; }
    ws.send(JSON.stringify(m));
  };
}

/**
 * 處理一則訊息；處理函式丟出例外時只關掉這一條連線，不讓整個伺服器（所有房間）一起掛掉。
 * 紀錄只寫例外訊息，不寫客戶端送來的內容。
 */
export function safeMessage(conn, ws, data, log = console.error) {
  try {
    if (conn.message(data.toString()) === 'close') ws.close();
  } catch (e) {
    log('[server] 訊息處理例外：' + (e && e.message));
    try { ws.close(1011); } catch (_) { try { ws.terminate(); } catch (__) { /* 已經死了 */ } }
  }
}

/** Origin 檢查：沒設白名單＝不檢查（區網）；有設時，瀏覽器送來的 Origin 必須在名單內（沒有 Origin 的機器人／測試客戶端放行）。 */
export function originAllowed(origin, allowed) {
  if (!allowed || !allowed.length) return true;
  if (origin === undefined || origin === '') return true;
  return allowed.includes(origin);
}

const num = (v, d) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : d; };
const list = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

/** 連線層設定：區網試玩寬鬆；正式環境收緊。每項都能用環境變數覆寫。 */
export function guardDefaults(env = process.env) {
  const prod = env.NODE_ENV === 'production';
  return {
    maxConn: num(env.BA_MAX_CONN, prod ? 500 : 1000),
    maxPerIp: num(env.BA_MAX_PER_IP, prod ? 20 : 100),
    msgBucket: { cap: num(env.BA_MSG_BURST, 200), perSec: num(env.BA_MSG_PER_SEC, 100) },
    heartbeatMs: num(env.BA_HEARTBEAT_MS, 30000),
    maxBuffered: num(env.BA_MAX_BUFFERED, 1 << 20),
    trustFly: !!env.FLY_APP_NAME, // Fly 的機器會自動設這個環境變數
    allowedOrigins: list(env.BA_ALLOWED_ORIGINS),
  };
}

/** 房間層設定：區網維持 4 位數房號與清楚的錯誤提示；正式環境房號 6 位、錯誤一律「沒有這個房號」（不洩漏房間狀態）。 */
export function lobbyDefaults(env = process.env) {
  const prod = env.NODE_ENV === 'production';
  const len = Math.min(8, Math.max(4, Math.floor(num(env.BA_ROOM_CODE_LEN, prod ? 6 : 4))));
  return {
    codeLength: len,
    hideRoomState: env.BA_HIDE_ROOM_STATE !== undefined ? env.BA_HIDE_ROOM_STATE === '1' : prod,
    maxRooms: Math.floor(num(env.BA_MAX_ROOMS, 200)),
  };
}
