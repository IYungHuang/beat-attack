// W9b 步驟 1：房間／座位／hello→join→prepare→ready→start 流程。純邏輯用假連線；最後一項走真 ws。
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createLobby, cfgHash, COUNTDOWN_MS } from '../server/rooms.mjs';
import { createServer } from '../server/server.mjs';

function setup(opts = {}) {
  let t = 1000, k = 0;
  const lobby = createLobby({ now: () => t, rand: () => [0.1234, 0.5, 0.9, 0.3][k++ % 4], ...opts });
  const mk = (name) => {
    const inbox = [];
    const conn = lobby.connect((m) => inbox.push(m));
    const api = { inbox, conn, send: (m) => conn.message(JSON.stringify(m)), last: (type) => [...inbox].reverse().find((m) => m.type === type), clear: () => { inbox.length = 0; } };
    if (name) api.send({ type: 'hello', name, cfgHash: lobby.cfgHash });
    return api;
  };
  return { lobby, mk, tick: (ms) => { t += ms; } };
}

test('hello／ping：回 welcome 與 pong；hello 前不能 join', () => {
  const { mk } = setup();
  const a = mk();
  a.send({ type: 'join' });
  assert.equal(a.last('error').code, 'no-hello');
  a.send({ type: 'hello', name: '  Gavin\n' });
  assert.equal(a.last('welcome').name, 'Gavin');
  a.send({ type: 'ping', c: 7 });
  assert.deepEqual(a.last('pong'), { type: 'pong', c: 7, s: 1000 });
});

test('cfgHash 不符：回 error 並要求關線；雜湊穩定', () => {
  const { lobby } = setup();
  const inbox = [];
  const conn = lobby.connect((m) => inbox.push(m));
  const r = conn.message(JSON.stringify({ type: 'hello', name: 'x', cfgHash: 'deadbeef' }));
  assert.equal(r, 'close');
  assert.equal(inbox[0].code, 'cfg-mismatch');
  assert.equal(cfgHash(), cfgHash());
});

test('壞訊息不炸：非 JSON、缺 type、未知 type、原型鏈名稱', () => {
  const { mk } = setup();
  const a = mk('a');
  a.conn.message('{oops'); assert.equal(a.last('error').code, 'bad-json');
  a.conn.message('[]'); assert.equal(a.last('error').code, 'bad-message');
  a.send({ type: 'nope' }); assert.equal(a.last('error').code, 'unknown-type');
  a.send({ type: 'constructor' }); assert.equal(a.last('error').code, 'unknown-type');
  a.send({ type: 'toString' }); assert.equal(a.last('error').code, 'unknown-type');
});

test('房間：房主座位 0，後到者依序入座；房號 4 碼；機器人補到 n', () => {
  const { mk } = setup();
  const a = mk('A'), b = mk('B');
  a.send({ type: 'join' });
  const room = a.last('room');
  assert.match(room.code, /^\d{4}$/);
  assert.equal(room.seat, 0);
  assert.equal(room.n, 2);
  b.send({ type: 'join', room: room.code });
  assert.equal(b.last('room').seat, 1);
  a.send({ type: 'setup', n: 4 });
  const seats = a.last('room').seats;
  assert.deepEqual(seats.map((s) => s.bot), [false, false, true, true]);
  assert.equal(a.last('room').host, a.conn.client.id);
});

test('setup 與 start 只有房主能做；n 不能小於真人數；譜面要存在', () => {
  const { mk } = setup();
  const a = mk('A'), b = mk('B'), c = mk('C');
  a.send({ type: 'join' });
  const code = a.last('room').code;
  b.send({ type: 'join', room: code }); c.send({ type: 'join', room: code });
  b.send({ type: 'setup', n: 4 }); assert.equal(b.last('error').code, 'not-host');
  b.send({ type: 'start' }); assert.equal(b.last('error').code, 'not-host');
  a.send({ type: 'setup', n: 2 }); assert.equal(a.last('error').code, 'bad-n');
  a.send({ type: 'setup', n: 9 }); assert.equal(a.last('error').code, 'bad-n');
  a.send({ type: 'setup', chartId: '../x' }); assert.equal(a.last('error').code, 'bad-chart');
  a.send({ type: 'setup', chartId: 'night' }); assert.equal(a.last('room').chartId, 'night');
});

test('房間滿 4 人、不存在、已開打：拒絕加入', () => {
  const { mk } = setup();
  const p = [mk('1'), mk('2'), mk('3'), mk('4'), mk('5')];
  p[0].send({ type: 'join' });
  const code = p[0].last('room').code;
  for (let i = 1; i < 4; i++) p[i].send({ type: 'join', room: code });
  p[4].send({ type: 'join', room: code }); assert.equal(p[4].last('error').code, 'room-full');
  p[4].send({ type: 'join', room: '0000' }); assert.equal(p[4].last('error').code, 'no-such-room');
  p[0].send({ type: 'start' });
  const late = mk('late');
  late.send({ type: 'join', room: code }); assert.equal(late.last('error').code, 'in-progress');
});

test('start → prepare（同種子、各自座位、標準化卡組）→ 全員 ready → start{startAt}，並呼叫 onStart', () => {
  const started = [];
  const { mk, tick } = setup({ onStart: (r) => started.push(r) });
  const a = mk('A'), b = mk('B');
  a.send({ type: 'join' });
  b.send({ type: 'join', room: a.last('room').code });
  a.send({ type: 'setup', n: 4, chartId: 'night' });
  a.send({ type: 'start' });
  const pa = a.last('prepare'), pb = b.last('prepare');
  assert.equal(pa.seed, pb.seed);
  assert.equal(pa.chartId, 'night');
  assert.deepEqual([pa.seat, pb.seat], [0, 1]);
  assert.equal(pa.seats.length, 4);
  assert.equal(pa.loadouts.length, 4);
  assert.deepEqual(pa.loadouts[0], pa.loadouts[3]);
  assert.equal(pa.cfgHash, cfgHash());
  a.send({ type: 'ready' });
  assert.equal(a.last('start'), undefined, '還有人沒 ready，不能開始');
  tick(5000); // 解碼很慢：倒數從全員 ready 那刻算
  b.send({ type: 'ready' });
  const s = a.last('start');
  assert.equal(s.startAt, 6000 + COUNTDOWN_MS);
  assert.deepEqual(b.last('start'), s);
  assert.equal(started.length, 1);
  assert.equal(started[0].state, 'playing');
});

test('ready 時機：沒在 loading 不能 ready；loading 中有人離開就取消回大廳', () => {
  const { mk } = setup();
  const a = mk('A'), b = mk('B');
  a.send({ type: 'join' });
  b.send({ type: 'join', room: a.last('room').code });
  a.send({ type: 'ready' }); assert.equal(a.last('error').code, 'not-loading');
  a.send({ type: 'start' });
  b.conn.close();
  const r = a.last('room');
  assert.equal(r.state, 'lobby');
  assert.equal(r.seats[0].ready, false);
});

test('房主離開：下一位接任並移到座位 0；空房間被刪除', () => {
  const { lobby, mk } = setup();
  const a = mk('A'), b = mk('B');
  a.send({ type: 'join' });
  const code = a.last('room').code;
  b.send({ type: 'join', room: code });
  a.conn.close();
  const r = b.last('room');
  assert.equal(r.seat, 0);
  assert.equal(r.host, b.conn.client.id);
  b.conn.close();
  assert.equal(lobby.rooms.has(code), false);
});

test('比賽中斷線（Q-L4）：座位保留並標記斷線，其他人不受影響；全走光房間關閉', () => {
  const { lobby, mk } = setup();
  const a = mk('A'), b = mk('B');
  a.send({ type: 'join' });
  const code = a.last('room').code;
  b.send({ type: 'join', room: code });
  a.send({ type: 'start' }); a.send({ type: 'ready' }); b.send({ type: 'ready' });
  b.conn.close();
  const r = a.last('room');
  assert.deepEqual(r.seats.map((s) => s.connected), [true, false]);
  a.conn.close();
  assert.equal(lobby.rooms.has(code), false);
});

test('真 ws：同一個埠提供 index.html 與 WebSocket；兩個客戶端完成 hello→join→start', async () => {
  const srv = createServer();
  const port = await srv.listen(0, '127.0.0.1');
  try {
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /<html/i);
    const raw = (p) => new Promise((resolve) => http.get({ host: '127.0.0.1', port, path: p }, (r) => { r.resume(); resolve(r.statusCode); }));
    assert.equal(await raw('/..%2fpackage.json'), 403, '不能跳出專案根目錄');
    assert.equal((await fetch(`http://127.0.0.1:${port}/%E0%A4%A`)).status, 400);

    const open = (name) => new Promise((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}`);
      const box = []; const waiters = [];
      ws.onmessage = (e) => { const m = JSON.parse(e.data); box.push(m); waiters.splice(0).forEach((w) => w()); };
      const wait = async (type) => { for (;;) { const m = box.find((x) => x.type === type); if (m) { box.splice(box.indexOf(m), 1); return m; } await new Promise((r) => waiters.push(r)); } };
      ws.onopen = () => { ws.send(JSON.stringify({ type: 'hello', name, cfgHash: srv.lobby.cfgHash })); resolve({ ws, wait, send: (m) => ws.send(JSON.stringify(m)) }); };
    });
    const a = await open('A'), b = await open('B');
    await a.wait('welcome'); await b.wait('welcome');
    a.send({ type: 'join' });
    const code = (await a.wait('room')).code;
    b.send({ type: 'join', room: code });
    a.send({ type: 'start' });
    const [pa, pb] = [await a.wait('prepare'), await b.wait('prepare')];
    assert.equal(pa.seed, pb.seed);
    a.send({ type: 'ready' }); b.send({ type: 'ready' });
    const s = await a.wait('start');
    assert.ok(s.startAt > Date.now());
    a.ws.close(); b.ws.close();
  } finally { await srv.close(); }
});

test('真 ws 整局：2 真人＋2 機器人打完 practice，收到 seat 補丁、ranking；遲到輸入收到 late；寫出紀錄', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ba-logs-'));
  const t0 = Date.now(), SPEED = 25;
  const fast = () => t0 + (Date.now() - t0) * SPEED; // 加速時鐘：24 秒的歌約 1 秒跑完
  const srv = createServer({ lobby: { now: fast }, runner: { now: fast, tickMs: 2, logDir } });
  const port = await srv.listen(0, '127.0.0.1');
  try {
    const open = (name) => new Promise((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}`);
      const box = [];
      const api = { ws, box, send: (m) => ws.send(JSON.stringify(m)), find: (type) => box.filter((x) => x.type === type), waitFor: async (type, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { const m = box.find((x) => x.type === type); if (m) return m; await new Promise((r) => setTimeout(r, 5)); } throw new Error('timeout waiting ' + type); } };
      ws.onmessage = (e) => box.push(JSON.parse(e.data));
      ws.onopen = () => { api.send({ type: 'hello', name, cfgHash: srv.lobby.cfgHash }); resolve(api); };
    });
    const a = await open('A'), b = await open('B');
    await a.waitFor('welcome'); await b.waitFor('welcome');
    a.send({ type: 'join' });
    const code = (await a.waitFor('room')).code;
    b.send({ type: 'join', room: code });
    a.send({ type: 'setup', n: 4, chartId: 'practice' });
    a.send({ type: 'start' });
    await a.waitFor('prepare'); await b.waitFor('prepare');
    a.send({ type: 'ready' }); b.send({ type: 'ready' });
    await a.waitFor('start');
    a.send({ type: 'input', t: -5, a: { type: 'harmony' } }); // 負的歌曲時間＝一定在已處理格點之前＝遲到
    a.send({ type: 'input', t: 1, a: { type: 'nope' } });
    assert.equal((await a.waitFor('late')).t, -5);
    assert.equal((await a.waitFor('error')).code, 'bad-input');
    const r = await a.waitFor('ranking', 15000);
    assert.equal(r.rows.length, 4);
    assert.ok(r.rows.every((x) => x.rank >= 1 && x.rank <= 4));
    assert.ok(a.find('seat').length > 0, '有座位補丁');
    assert.ok(r.rows.some((x) => x.score > 0), '機器人有得分');
    assert.deepEqual(b.find('ranking')[0] ? b.find('ranking')[0].rows : null, r.rows, '兩位真人收到同一份名次');
    const files = fs.readdirSync(logDir);
    assert.equal(files.length, 1);
    const rec = JSON.parse(fs.readFileSync(path.join(logDir, files[0]), 'utf8'));
    assert.equal(rec.n, 4); assert.equal(rec.humans, 2); assert.equal(rec.chartId, 'practice');
    // 試玩紀錄：客戶端回報的對時／統計寫進同一份紀錄（白名單：不認得的欄位、非數字被丟掉）
    a.send({ type: 'report', offset: 1.5, rtt: 20, bound: 10, samples: 8, late: 0, drift: [{ rtt: 20, drift: 0.5 }, 'junk'], stats: { patches: 3, evil: 'x', nested: { a: 1 } }, perf: { frames: 600, over100: 12, evil: 'x' }, dpr: 2.75, mem: 4, cores: 8, screen: '412x915', ua: 'test-agent' });
    let rec2 = null;
    for (let i = 0; i < 100 && !(rec2 && rec2.reports && rec2.reports[0]); i++) { await new Promise((r) => setTimeout(r, 20)); rec2 = JSON.parse(fs.readFileSync(path.join(logDir, files[0]), 'utf8')); }
    assert.equal(rec2.reports[0].offset, 1.5);
    assert.deepEqual(rec2.reports[0].stats, { patches: 3 });
    assert.deepEqual(rec2.reports[0].drift[1], { rtt: null, drift: null });
    assert.equal(rec2.reports[0].ua, 'test-agent');
    assert.deepEqual(rec2.reports[0].perf, { frames: 600, over100: 12 });
    assert.equal(rec2.reports[0].screen, '412x915'); assert.equal(rec2.reports[0].dpr, 2.75);
    assert.equal(rec2.reports[1], undefined, '沒回報的座位沒有紀錄');
    a.ws.close(); b.ws.close();
  } finally { await srv.close(); fs.rmSync(logDir, { recursive: true, force: true }); }
});

test('比賽中斷線：伺服器紀錄誰、什麼時候、哪個關閉碼，其餘玩家照常打完', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ba-logs-'));
  const t0 = Date.now(), SPEED = 25;
  const fast = () => t0 + (Date.now() - t0) * SPEED;
  const srv = createServer({ lobby: { now: fast }, runner: { now: fast, tickMs: 2, logDir } });
  const port = await srv.listen(0, '127.0.0.1');
  try {
    const open = (name) => new Promise((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}`);
      const box = [];
      const api = { ws, box, send: (m) => ws.send(JSON.stringify(m)), waitFor: async (type, ms = 8000) => { const end = Date.now() + ms; while (Date.now() < end) { const m = box.find((x) => x.type === type); if (m) return m; await new Promise((r) => setTimeout(r, 5)); } throw new Error('timeout waiting ' + type); } };
      ws.onmessage = (e) => box.push(JSON.parse(e.data));
      ws.onopen = () => { api.send({ type: 'hello', name, cfgHash: srv.lobby.cfgHash }); resolve(api); };
    });
    const a = await open('A'), b = await open('B');
    await a.waitFor('welcome'); await b.waitFor('welcome');
    a.send({ type: 'join' });
    const code = (await a.waitFor('room')).code;
    b.send({ type: 'join', room: code });
    a.send({ type: 'setup', n: 2, chartId: 'practice' });
    a.send({ type: 'start' });
    await a.waitFor('prepare'); await b.waitFor('prepare');
    a.send({ type: 'ready' }); b.send({ type: 'ready' });
    await a.waitFor('start');
    await new Promise((r) => setTimeout(r, 200));
    b.ws.close(4001, 'test');
    await a.waitFor('ranking', 15000);
    const files = fs.readdirSync(logDir);
    const rec = JSON.parse(fs.readFileSync(path.join(logDir, files[0]), 'utf8'));
    assert.equal(rec.disconnects.length, 1);
    assert.equal(rec.disconnects[0].seat, 1);
    assert.equal(rec.disconnects[0].code, 4001);
    assert.ok(rec.disconnects[0].simTime > 0);
    a.ws.close();
  } finally { await srv.close(); fs.rmSync(logDir, { recursive: true, force: true }); }
});
