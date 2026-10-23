// Beat Attack W9b — 線上客戶端的網路層（瀏覽器與 Node 測試共用）。需要 src/timesync.js。
// 負責：hello／welcome、對時 ping（開局前 N 次取往返最短者；比賽中週期性 ping 只記錄漂移）、ready／start 的時鐘、
// 開局後每 tickMs 以「歌曲時間」呼叫 handlers.tick(T)、把伺服器訊息交給 handlers.message(m)。
// 不含任何遊戲邏輯——副本（BA.createReplica）由使用者在 handlers 裡接。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 規則版本戳：CONFIG 與譜面清單的雜湊（同步、非密碼學的 FNV-1a；瀏覽器在 http://區網位址 不是安全情境，沒有 crypto.subtle）。
  // 伺服器與客戶端用同一個函式；CONFIG 在載入後如果被執行期改動，請在載入時就取一次（BA.cfgHash 每次都重算）。
  BA.cfgHash = function () {
    var s = JSON.stringify({ cfg: BA.CONFIG, manifest: BA.manifest }), h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('00000000' + h.toString(16)).slice(-8);
  };

  // o: { ws（已建立的 WebSocket 或同介面物件）, now（毫秒時鐘，預設 Date.now）, name, cfgHash,
  //      pings（開局前次數，預設 8）, driftEveryMs（比賽中，預設 10000，0＝不做）, tickMs（預設 25）,
  //      link: { up, down }（測試用，server/netsim.mjs 的 createLink）, handlers: { prepare, start, tick, message, close } }
  BA.createNetClient = function (o) {
    var ws = o.ws, now = o.now || Date.now, H = o.handlers || {}, TS = BA.timesync;
    var link = o.link, pings = o.pings || 8, driftEveryMs = o.driftEveryMs == null ? 10000 : o.driftEveryMs, tickMs = o.tickMs || 25;
    var st = { id: null, name: '', seat: -1, room: null, offset: 0, rtt: Infinity, samples: [], drift: [], est: null, synced: false, startAt: 0, prepare: null, ranking: null, late: 0, errors: [] };
    var timer = null, driftTimer = null, pingN = 0, pingSent = 0, readyWanted = false, readySent = false;
    var raw = function (m) { ws.send(JSON.stringify(m)); };
    var send = function (m) { if (link && link.up) link.up.deliver(function () { raw(m); }); else raw(m); };
    var ping = function () { pingSent = now(); send({ type: 'ping', c: ++pingN }); };
    var maybeReady = function () { if (readyWanted && st.synced && !readySent) { readySent = true; send({ type: 'ready' }); } };

    function onMessage(m) {
      switch (m.type) {
        case 'welcome': st.id = m.id; st.name = m.name; ping(); break;
        case 'pong': {
          var sm = TS.sample(pingSent, now(), m.s);
          if (st.startAt) { st.drift.push({ rtt: sm.rtt, drift: TS.driftOf(st.est, sm) }); break; } // 比賽中：只記錄，不調整
          st.samples.push(sm);
          st.est = TS.estimate(st.samples);
          st.offset = st.est.offset; st.rtt = st.est.rtt;
          if (st.samples.length < pings) ping(); else { st.synced = true; maybeReady(); }
          break;
        }
        case 'room': st.room = m; st.seat = m.seat; break;
        case 'prepare': st.prepare = m; st.seat = m.seat; readySent = false; if (H.prepare) H.prepare(m); break;
        case 'start':
          st.startAt = m.startAt;
          if (driftEveryMs) driftTimer = setInterval(ping, driftEveryMs);
          timer = setInterval(function () {
            var T = (now() + st.offset - st.startAt) / 1000; // 伺服器時鐘換算成歌曲時間
            if (T >= 0 && H.tick) H.tick(T);
          }, tickMs);
          if (H.start) H.start(m);
          break;
        case 'late': st.late++; break;
        case 'error': st.errors.push(m.code); break;
        case 'ranking': st.ranking = m.rows; stop(); break;
        default:
      }
      if (H.message) H.message(m);
    }
    function stop() { clearInterval(timer); clearInterval(driftTimer); }
    ws.onmessage = function (e) { var m = JSON.parse(e.data); if (link && link.down) link.down.deliver(function () { onMessage(m); }); else onMessage(m); };
    ws.onclose = function (ev) { stop(); if (H.close) H.close(ev); };

    return {
      st: st, send: send, stop: stop,
      hello: function () { send({ type: 'hello', name: o.name, cfgHash: o.cfgHash }); },
      join: function (room) { send({ type: 'join', room: room }); },
      // 試玩紀錄：把本機量到的對時偏移／往返／漂移與（可選的）副本統計回報給伺服器，寫進同一份紀錄（步驟 8）
      report: function (extra) {
        var d = st.drift.slice(-30).map(function (x) { return { rtt: Math.round(x.rtt), drift: Math.round(x.drift * 10) / 10 }; });
        send(Object.assign({ type: 'report', offset: st.est ? Math.round(st.est.offset * 10) / 10 : null, rtt: st.est ? Math.round(st.est.rtt * 10) / 10 : null,
          bound: st.est ? Math.round(st.est.bound * 10) / 10 : null, samples: st.samples.length, drift: d, late: st.late }, extra || {}));
      },
      // 本機已載入音檔並恢復 AudioContext 後呼叫；對時完成才會真的送出
      ready: function () { readyWanted = true; maybeReady(); },
      close: function () { stop(); try { ws.close(); } catch (e) { /* 已關 */ } },
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
