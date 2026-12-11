// 伺服器抗濫用（W9b 審查的 🟠 項目）：連線數／每 IP 上限、訊息速率、心跳、背壓、訊息處理保險、Origin、
// 房間碼（長度、亂數、房間數上限、猜房號預算、錯誤不洩漏）。純邏輯走 server/guard.mjs，連線層用真的 ws。
import test from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import {
  clientIp, createConnGuard, createBucket, createFailBudget, makeSender, safeMessage, originAllowed, secureRand, guardDefaults, lobbyDefaults,
} from '../server/guard.mjs';
import { createServer } from '../server/server.mjs';
import { createLobby } from '../server/rooms.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const open = (port, opts = {}) => new Promise((resolve, reject) => {
  const ws = new WebSocket(`ws://127.0.0.1:${port}`, opts);
  const box = []; const closed = { code: null };
  ws.on('message', (d) => box.push(JSON.parse(d.toString())));
  ws.on('close', (code) => { closed.code = code; });
  ws.on('open', () => resolve({ ws, box, closed, send: (m) => ws.send(JSON.stringify(m)) }));
  ws.on('error', reject);
  ws.on('unexpected-response', (_req, res) => reject(Object.assign(new Error('http ' + res.statusCode), { status: res.statusCode })));
});
const until = async (fn, ms = 3000) => { const end = Date.now() + ms; while (Date.now() < end) { if (fn()) return true; await wait(10); } return false; };

// ---- 純邏輯 ----
test('clientIp：只有 trustFly 時才信任 Fly-Client-IP；::ffff: 前綴會去掉', () => {
  const req = { headers: { 'fly-client-ip': '203.0.113.7' }, socket: { remoteAddress: '::ffff:10.0.0.1' } };
  assert.equal(clientIp(req, { trustFly: true }), '203.0.113.7');
  assert.equal(clientIp(req, { trustFly: false }), '10.0.0.1', '不在 Fly 上：標頭可被偽造，不信任');
  assert.equal(clientIp({ headers: {}, socket: { remoteAddress: '1.2.3.4' } }, { trustFly: true }), '1.2.3.4', '沒標頭就退回 socket 位址');
  assert.equal(clientIp({ headers: { 'fly-client-ip': ['a', 'b'] }, socket: { remoteAddress: '9.9.9.9' } }, { trustFly: true }), '9.9.9.9', '標頭不是字串就忽略');
});

test('createConnGuard：總數與每 IP 上限；release 只算一次', () => {
  const g = createConnGuard({ maxConn: 3, maxPerIp: 2 });
  const a1 = g.admit('A'), a2 = g.admit('A'), a3 = g.admit('A');
  assert.ok(a1 && a2); assert.equal(a3, null, '同一 IP 第 3 條被擋');
  const b1 = g.admit('B');
  assert.ok(b1); assert.equal(g.admit('C'), null, '總數 3 條已滿');
  a1(); a1(); a1(); // 重複 release 只算一次
  assert.equal(g.total, 2);
  assert.ok(g.admit('C'), '釋放後可再進來');
});

test('createBucket：容量用完就拒絕，隨時間補回', () => {
  let t = 0;
  const b = createBucket({ cap: 5, perSec: 10, now: () => t });
  const first = Array.from({ length: 8 }, () => b.take());
  assert.deepEqual(first, [true, true, true, true, true, false, false, false]);
  t += 300; // 補 3 個
  assert.deepEqual([b.take(), b.take(), b.take(), b.take()], [true, true, true, false]);
});

test('createFailBudget：視窗內超過上限才算超標；過了視窗重新計', () => {
  let t = 0;
  const f = createFailBudget({ max: 3, windowMs: 1000, now: () => t });
  assert.deepEqual([f.fail('x'), f.fail('x'), f.fail('x'), f.fail('x')], [false, false, false, true]);
  assert.equal(f.fail('y'), false, '不同 IP 各自計');
  t += 1500;
  assert.equal(f.fail('x'), false, '視窗過了重算');
});

test('makeSender：緩衝積壓超過上限就斷線，不再送', () => {
  const sent = []; let killed = 0;
  const ws = { bufferedAmount: 0, send: (s) => sent.push(s), terminate: () => { killed++; } };
  const send = makeSender(ws, { maxBuffered: 100 });
  send({ a: 1 });
  assert.deepEqual(sent, ['{"a":1}']);
  ws.bufferedAmount = 101;
  send({ a: 2 });
  assert.equal(killed, 1); assert.equal(sent.length, 1, '積壓時不再送');
});

test('safeMessage：處理函式丟例外只關這一條連線，且紀錄不含客戶端內容', () => {
  const logs = []; let code = null;
  const ws = { close: (c) => { code = c === undefined ? 'normal' : c; }, terminate() {} };
  safeMessage({ message: () => { throw new Error('boom'); } }, ws, 'SECRET-PAYLOAD', (m) => logs.push(m));
  assert.equal(code, 1011);
  assert.equal(logs.length, 1);
  assert.ok(!logs[0].includes('SECRET-PAYLOAD'), '紀錄不能含客戶端送來的內容');
  safeMessage({ message: () => 'close' }, ws, 'x', () => {});
  assert.equal(code, 'normal', "處理函式回 'close' 時照舊關閉");
});

test('originAllowed：沒設白名單不檢查；有設時瀏覽器 Origin 必須在名單內，沒有 Origin 的機器人放行', () => {
  assert.equal(originAllowed('https://evil.example', []), true);
  assert.equal(originAllowed('https://evil.example', undefined), true);
  assert.equal(originAllowed('https://game.example', ['https://game.example']), true);
  assert.equal(originAllowed('https://evil.example', ['https://game.example']), false);
  assert.equal(originAllowed(undefined, ['https://game.example']), true);
});

test('secureRand：範圍 [0,1)、不重複得離譜', () => {
  const xs = Array.from({ length: 2000 }, secureRand);
  assert.ok(xs.every((x) => x >= 0 && x < 1));
  assert.ok(new Set(xs).size > 1990);
});

test('環境預設：區網寬鬆、正式環境收緊、環境變數可覆寫', () => {
  assert.deepEqual(lobbyDefaults({}), { codeLength: 4, hideRoomState: false, maxRooms: 200 });
  assert.deepEqual(lobbyDefaults({ NODE_ENV: 'production' }), { codeLength: 6, hideRoomState: true, maxRooms: 200 });
  assert.equal(lobbyDefaults({ NODE_ENV: 'production', BA_ROOM_CODE_LEN: '8', BA_HIDE_ROOM_STATE: '0' }).codeLength, 8);
  assert.equal(lobbyDefaults({ NODE_ENV: 'production', BA_HIDE_ROOM_STATE: '0' }).hideRoomState, false);
  assert.equal(lobbyDefaults({ BA_ROOM_CODE_LEN: '99' }).codeLength, 8, '最多 8 位');
  assert.equal(lobbyDefaults({ BA_ROOM_CODE_LEN: '1' }).codeLength, 4, '最少 4 位');
  assert.equal(guardDefaults({}).maxPerIp, 100);
  assert.equal(guardDefaults({ NODE_ENV: 'production' }).maxPerIp, 20);
  assert.equal(guardDefaults({ NODE_ENV: 'production', BA_MAX_PER_IP: '5' }).maxPerIp, 5);
  assert.equal(guardDefaults({}).trustFly, false);
  assert.equal(guardDefaults({ FLY_APP_NAME: 'beat-attack' }).trustFly, true, 'Fly 機器會自動設 FLY_APP_NAME');
  assert.deepEqual(guardDefaults({ BA_ALLOWED_ORIGINS: 'https://a.example, https://b.example' }).allowedOrigins, ['https://a.example', 'https://b.example']);
});

// ---- 房間 ----
function mkLobby(opts = {}) {
  let k = 0;
  const lobby = createLobby({ now: () => 1000, rand: () => [0.1234, 0.5, 0.9, 0.3][k++ % 4], ...opts });
  const mk = (ip = '1.1.1.1', name = 'P') => {
    const inbox = [];
    const conn = lobby.connect((m) => inbox.push(m), { ip });
    const api = { inbox, conn, send: (m) => conn.message(JSON.stringify(m)), last: (t) => [...inbox].reverse().find((m) => m.type === t) };
    api.send({ type: 'hello', name, cfgHash: lobby.cfgHash });
    return api;
  };
  return { lobby, mk };
}

test('房號：4 位時與舊版逐位元相同（1000＋floor(rand×9000)）；位數可設，且不會以 0 開頭', () => {
  for (const r of [0, 0.1234, 0.5, 0.9, 0.999999]) {
    const { lobby, mk } = mkLobby({ rand: () => r });
    mk().send({ type: 'join' });
    assert.equal([...lobby.rooms.keys()][0], String(1000 + Math.floor(r * 9000)), `rand=${r}`);
  }
  for (const len of [6, 8]) {
    const { lobby, mk } = mkLobby({ codeLength: len, rand: undefined });
    for (let i = 0; i < 50; i++) mk(`10.0.0.${i}`).send({ type: 'join' });
    for (const code of lobby.rooms.keys()) assert.match(code, new RegExp(`^[1-9]\\d{${len - 1}}$`));
  }
});

test('房間數上限：滿了就建不了新房', () => {
  const { lobby, mk } = mkLobby({ maxRooms: 3, rand: undefined });
  const clients = [1, 2, 3, 4].map((i) => mk(`10.0.0.${i}`));
  clients.forEach((c) => c.send({ type: 'join' }));
  assert.equal(lobby.rooms.size, 3);
  assert.equal(clients[3].last('error').code, 'no-room');
});

test('錯誤碼：區網維持清楚的三種；hideRoomState 時一律「沒有這個房號」', () => {
  for (const hide of [false, true]) {
    const { lobby, mk } = mkLobby({ hideRoomState: hide, rand: undefined });
    const host = mk('2.2.2.2', 'H'); host.send({ type: 'join' });
    const code = [...lobby.rooms.keys()][0];
    const room = lobby.rooms.get(code);
    const probe = (state, fill) => {
      room.state = state;
      while (room.members.length < fill) room.members.push({ client: {}, ready: false, connected: true });
      const g = mk('3.3.3.3', 'G'); g.send({ type: 'join', room: code });
      return g.last('error').code;
    };
    const missing = (() => { const g = mk('3.3.3.3'); g.send({ type: 'join', room: '999999' }); return g.last('error').code; })();
    const inProgress = probe('playing', 1);
    room.state = 'lobby';
    const full = probe('lobby', 4);
    if (!hide) assert.deepEqual([missing, inProgress, full], ['no-such-room', 'in-progress', 'room-full']);
    else assert.deepEqual([missing, inProgress, full], ['no-such-room', 'no-such-room', 'no-such-room'], '不洩漏房間狀態');
  }
});

test('猜房號預算：同一 IP 在視窗內猜太多次就被斷線；別的 IP 不受影響', () => {
  let t = 0;
  const failBudget = createFailBudget({ max: 5, windowMs: 60000, now: () => t });
  const { lobby, mk } = mkLobby({ failBudget, rand: undefined });
  const bad = mk('4.4.4.4', 'B');
  const results = [];
  for (let i = 0; i < 8; i++) results.push(bad.send({ type: 'join', room: String(100000 + i) }));
  assert.equal(bad.last('error').code, 'too-many');
  assert.ok(results.includes('close'), "超標時 handler 回 'close'，傳輸層會斷線");
  const other = mk('5.5.5.5', 'O');
  other.send({ type: 'join', room: '123456' });
  assert.equal(other.last('error').code, 'no-such-room', '別的 IP 仍是正常回應');
});

// ---- 連線層（真的 ws）----
async function withServer(opts, fn) {
  const srv = createServer(opts);
  const port = await srv.listen(0, '127.0.0.1');
  try { await fn(port, srv); } finally { await srv.close(); }
}

test('連線上限：每 IP 與總數都擋，被擋的收到 1013；有人離開後可再進來', async () => {
  await withServer({ guard: { maxConn: 4, maxPerIp: 2 } }, async (port, srv) => {
    const a = await open(port), b = await open(port);
    const c = await open(port); // 同一 IP 第 3 條
    assert.ok(await until(() => c.closed.code === 1013), '第 3 條被 1013 關掉');
    assert.equal(a.closed.code, null); assert.equal(b.closed.code, null);
    assert.equal(srv.connGuard.total, 2);
    a.ws.close();
    assert.ok(await until(() => srv.connGuard.total === 1), '離開後釋放');
    const d = await open(port);
    await wait(100);
    assert.equal(d.closed.code, null, '釋放後可再連');
    b.ws.close(); d.ws.close();
  });
});

test('Fly 上用 Fly-Client-IP 算每 IP：不同真實 IP 各有額度；沒 trustFly 時標頭被忽略', async () => {
  await withServer({ guard: { maxPerIp: 1, trustFly: true } }, async (port) => {
    const x1 = await open(port, { headers: { 'Fly-Client-IP': '198.51.100.1' } });
    const x2 = await open(port, { headers: { 'Fly-Client-IP': '198.51.100.2' } });
    const x3 = await open(port, { headers: { 'Fly-Client-IP': '198.51.100.1' } });
    assert.ok(await until(() => x3.closed.code === 1013), '同一個真實 IP 的第 2 條被擋');
    await wait(100);
    assert.equal(x1.closed.code, null); assert.equal(x2.closed.code, null, '另一個真實 IP 不受影響');
    [x1, x2].forEach((x) => x.ws.close());
  });
  await withServer({ guard: { maxPerIp: 1, trustFly: false } }, async (port) => {
    const y1 = await open(port, { headers: { 'Fly-Client-IP': '198.51.100.1' } });
    const y2 = await open(port, { headers: { 'Fly-Client-IP': '198.51.100.2' } }); // 標頭被忽略＝同一個 socket IP
    assert.ok(await until(() => y2.closed.code === 1013), '偽造標頭不能繞過每 IP 上限');
    y1.ws.close();
  });
});

test('訊息速率：灌爆的連線被 1008 斷線，正常速率不受影響', async () => {
  await withServer({ guard: { msgBucket: { cap: 20, perSec: 10 } } }, async (port) => {
    const flood = await open(port), calm = await open(port);
    flood.send({ type: 'hello', name: 'F' });
    for (let i = 0; i < 200; i++) flood.send({ type: 'ping', c: i });
    assert.ok(await until(() => flood.closed.code === 1008), '灌爆被 1008 斷線');
    calm.send({ type: 'hello', name: 'C' });
    for (let i = 0; i < 10; i++) { calm.send({ type: 'ping', c: i }); await wait(120); }
    await wait(100);
    assert.equal(calm.closed.code, null, '每秒 8 則的正常連線不受影響');
    assert.equal(calm.box.filter((m) => m.type === 'pong').length, 10);
    calm.ws.close();
  });
});

test('心跳：不回 pong 的連線被清掉；有回的不受影響', async () => {
  await withServer({ guard: { heartbeatMs: 60 } }, async (port, srv) => {
    const dead = await open(port, { autoPong: false }), alive = await open(port);
    assert.ok(await until(() => dead.closed.code !== null, 2000), '不回 pong 的被終止');
    assert.equal(alive.closed.code, null, '會自動回 pong 的留著');
    assert.ok(await until(() => srv.connGuard.total === 1), '被清掉的連線釋放了名額');
    alive.ws.close();
  });
});

test('Origin 白名單：不在名單內的瀏覽器來源被拒；設定為空時不檢查', async () => {
  await withServer({ guard: { allowedOrigins: ['https://game.example'] } }, async (port) => {
    await assert.rejects(open(port, { headers: { Origin: 'https://evil.example' } }), (e) => e.status === 401 || e.status === 403 || /http/.test(e.message));
    const ok = await open(port, { headers: { Origin: 'https://game.example' } });
    const bot = await open(port); // 沒有 Origin（機器人）放行
    await wait(50);
    assert.equal(ok.closed.code, null); assert.equal(bot.closed.code, null);
    ok.ws.close(); bot.ws.close();
  });
  await withServer({}, async (port) => {
    const any = await open(port, { headers: { Origin: 'https://anything.example' } });
    await wait(50);
    assert.equal(any.closed.code, null, '沒設白名單＝不檢查（區網）');
    any.ws.close();
  });
});

test('整合：一個連線送出會讓處理函式丟例外的訊息，只有它被關掉，伺服器與其他連線照常', async () => {
  await withServer({}, async (port, srv) => {
    const good = await open(port), bad = await open(port);
    good.send({ type: 'hello', name: 'G' });
    bad.send({ type: 'hello', name: 'B' });
    await until(() => good.box.some((m) => m.type === 'welcome') && bad.box.some((m) => m.type === 'welcome'));
    const real = srv.lobby.connect; // 讓下一條新連線的處理函式必丟例外
    srv.lobby.connect = (...a) => { const c = real.apply(srv.lobby, a); c.message = () => { throw new Error('boom'); }; return c; };
    const victim = await open(port);
    victim.send({ type: 'hello', name: 'V' });
    assert.ok(await until(() => victim.closed.code === 1011), '丟例外的那條被 1011 關掉');
    good.send({ type: 'ping', c: 42 });
    assert.ok(await until(() => good.box.some((m) => m.type === 'pong' && m.c === 42)), '其他連線照常');
    assert.equal(good.closed.code, null);
    good.ws.close(); bad.ws.close();
  });
});

test('房間預設的亂數不是 Math.random：建房（房號）與開局（種子）整個流程都不碰它', () => {
  const orig = Math.random;
  Math.random = () => { throw new Error('Math.random 不能用在房號或種子（可預測）'); };
  try {
    const lobby = createLobby({ now: () => 1000 }); // 不注入 rand：用預設
    const inbox = [];
    const conn = lobby.connect((m) => inbox.push(m), { ip: '8.8.8.8' });
    const send = (m) => conn.message(JSON.stringify(m));
    send({ type: 'hello', name: 'A', cfgHash: lobby.cfgHash });
    send({ type: 'join' });
    const room = [...lobby.rooms.values()][0];
    assert.match(room.code, /^[1-9]\d{3}$/, '建房成功，房號 4 位');
    send({ type: 'start' });
    const prep = inbox.find((m) => m.type === 'prepare');
    assert.ok(prep && Number.isInteger(prep.seed) && prep.seed >= 0, '開局種子也成功產生');
  } finally { Math.random = orig; }
});
