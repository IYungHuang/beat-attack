// Beat Attack W8 — 輸入動作層（純函式，無 DOM，可在 Node 測試）。
// 原始輸入（鍵盤 e.code、手把按鈕）→ 動作 { pid, type: 'slap'|'harmony'|'ability', track?, i? }。
// 單人局不經這裡（index.html 保留舊的 e.key 鍵位，Q-J6）；雙人局鍵盤分左右兩區（Q-J 定案鍵位見 docs/construction/w8-guidance.md §2.2）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  var TRACKS = ['A', 'S', 'D', 'F'];
  var I = BA.input = {};

  // 雙人鍵盤：P1 左手區、P2 右手區。用 e.code（實體鍵位），不受輸入法／大小寫／鍵盤語系影響。
  I.KEYS_2P = {
    KeyA: { pid: 0, type: 'slap', track: 'A' }, KeyS: { pid: 0, type: 'slap', track: 'S' },
    KeyD: { pid: 0, type: 'slap', track: 'D' }, KeyF: { pid: 0, type: 'slap', track: 'F' },
    Space: { pid: 0, type: 'harmony' },
    KeyQ: { pid: 0, type: 'ability', i: 0 }, KeyW: { pid: 0, type: 'ability', i: 1 }, KeyE: { pid: 0, type: 'ability', i: 2 },
    KeyJ: { pid: 1, type: 'slap', track: 'A' }, KeyK: { pid: 1, type: 'slap', track: 'S' },
    KeyL: { pid: 1, type: 'slap', track: 'D' }, Semicolon: { pid: 1, type: 'slap', track: 'F' },
    Enter: { pid: 1, type: 'harmony' }, NumpadEnter: { pid: 1, type: 'harmony' },
    KeyU: { pid: 1, type: 'ability', i: 0 }, KeyI: { pid: 1, type: 'ability', i: 1 }, KeyO: { pid: 1, type: 'ability', i: 2 },
  };
  // 畫面上顯示的鍵帽（依 pid、動作）
  I.LABELS_2P = [
    { tracks: { A: 'A', S: 'S', D: 'D', F: 'F' }, harmony: 'Space', abil: ['Q', 'W', 'E'] },
    { tracks: { A: 'J', S: 'K', D: 'L', F: ';' }, harmony: 'Enter', abil: ['U', 'I', 'O'] },
  ];
  I.fromKey = function (code) {
    var a = I.KEYS_2P[code];
    return a ? { pid: a.pid, type: a.type, track: a.track, i: a.i } : null;
  };

  // 手把（W3C 標準配置 mapping === 'standard'）：面鍵＝四條軌（左到右：X、A、B、Y），
  // LB／RB／LT＝能力卡 1／2／3，RT＝共鳴。Start（9）＝暫停，由呼叫端處理。
  I.PAD = { 2: { type: 'slap', track: 'A' }, 0: { type: 'slap', track: 'S' }, 1: { type: 'slap', track: 'D' }, 3: { type: 'slap', track: 'F' },
    4: { type: 'ability', i: 0 }, 5: { type: 'ability', i: 1 }, 6: { type: 'ability', i: 2 }, 7: { type: 'harmony' } };
  // W20 甩牌：十字鍵 12↑ 13↓ 14← 15→，按鍵碼 0～3＝← ↓ ↑ →（畫面再對應到扇形；左搖桿送角度，見 poll）
  I.PAD[12] = { type: 'flick', dir: 2 }; I.PAD[13] = { type: 'flick', dir: 1 }; I.PAD[14] = { type: 'flick', dir: 0 }; I.PAD[15] = { type: 'flick', dir: 3 };
  I.STICK_ON = 0.6; I.STICK_OFF = 0.3; // 搖桿推過 0.6 觸發一次，回到 0.3 內才能再觸發
  I.PAD_PAUSE = 9;
  I.PAD_LABELS = { tracks: { A: 'X', S: 'A', D: 'B', F: 'Y' }, harmony: 'RT', abil: ['LB', 'RB', 'LT'] };
  var pressed = function (b) { return !!b && (b.pressed || (typeof b.value === 'number' && b.value > 0.5)); };

  // 手把輪詢器：每次 poll(pads) 回傳「這次剛按下」的動作（邊緣觸發，按住不重複）。
  // pads＝navigator.getGamepads() 的結果（可含 null）。assign＝{ 手把 index: pid }，沒列到的手把依連線順序補（Q-J 預設）。
  // opts.releases＝true：軌道按鈕放開時也送 { type: 'release', track }（W23 長按牌）；沒給＝只送按下（舊行為）
  I.createPadPoller = function (opts) {
    var prev = {}, assign = {}, stick = {}, releases = !!(opts && opts.releases);
    var P = {
      assign: assign,
      // 依連線順序把還沒分配的手把補到空的 pid（0 → 1）；回傳目前的對應
      autoAssign: function (pads, nPlayers) {
        var used = {}, k;
        for (k in assign) if (pads[k]) used[assign[k]] = true; else delete assign[k];
        for (var i = 0; i < pads.length; i++) {
          if (!pads[i] || assign[i] !== undefined) continue;
          for (var pid = 0; pid < (nPlayers || 2); pid++) if (!used[pid]) { assign[i] = pid; used[pid] = true; break; }
        }
        return assign;
      },
      swap: function () { for (var k in assign) assign[k] = assign[k] === 0 ? 1 : 0; return assign; },
      poll: function (pads) {
        var out = [];
        for (var i = 0; i < pads.length; i++) {
          var g = pads[i];
          if (!g || !g.buttons) continue;
          var was = prev[i] || [], now = [];
          for (var b = 0; b < g.buttons.length; b++) {
            now[b] = pressed(g.buttons[b]);
            if (!now[b] && was[b] && releases && I.PAD[b] && I.PAD[b].type === 'slap' && assign[i] !== undefined) out.push({ pad: i, pid: assign[i], type: 'release', track: I.PAD[b].track });
            if (!now[b] || was[b]) continue;
            if (b === I.PAD_PAUSE) { if (assign[i] !== undefined) out.push({ pad: i, pid: assign[i], type: 'pause' }); continue; }
            var a = I.PAD[b];
            if (a && assign[i] !== undefined) out.push(a.type === 'flick' ? { pad: i, pid: assign[i], type: 'flick', dir: a.dir } : { pad: i, pid: assign[i], type: a.type, track: a.track, i: a.i });
          }
          prev[i] = now;
          // W20：左搖桿撥一下＝甩牌，送出推的方向向量（畫面依角度選扇形的哪一份；回中才重新上膛）
          var ax = g.axes || [], x = ax[0] || 0, y = ax[1] || 0, mag = Math.max(Math.abs(x), Math.abs(y));
          if (mag < I.STICK_OFF) stick[i] = false;
          else if (mag > I.STICK_ON && !stick[i]) {
            stick[i] = true;
            if (assign[i] !== undefined) out.push({ pad: i, pid: assign[i], type: 'flick', vec: [x, y] });
          }
        }
        return out;
      },
    };
    return P;
  };

  // 鬼鍵檢查：同時按住的鍵是否全部被讀到（按鍵測試畫面用）。want＝應按住的 code 清單，held＝實際讀到的 Set。
  I.ghostCheck = function (want, held) {
    var missing = want.filter(function (c) { return !held.has(c); });
    return { ok: missing.length === 0, missing: missing };
  };
  I.TRACKS = TRACKS;

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
