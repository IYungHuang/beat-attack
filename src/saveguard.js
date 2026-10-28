// Beat Attack B6 — 存檔完整性檢查（checksum v1／v2、判定、簽章）。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
//
// 只擋「隨手改數字」：原始碼公開，這不是安全機制。原則是「寧可漏抓，不可誤判」（docs/construction/b6-guidance.md）。
//   · v1（W10b～W13）：coins｜wins｜loadoutSlots｜owned｜cardLevels｜cardBranches，與舊 index.html computeChecksum 逐位元相同。
//   · v2（B6，`_ckv: 2`）：Q-S4 欄位＋篡改標記 `_tf`，穩定排序序列化，缺欄位一律以空值計；不含 loadoutSlots（讀檔時重算）、petSeen、最高分、設定。
//   · 判定（verifySave）看 JSON.parse 出來的原始資料，不看合併預設值後的物件。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var VERSION = 2;
  // [欄位, 空值]；順序固定（改順序＝改公式，必須升版）
  var V2_FIELDS = [
    ['coins', 0], ['wins', 0], ['owned', {}], ['cardLevels', {}], ['cardBranches', {}],
    ['petBond', {}], ['petQuest', {}], ['pets', {}], ['talents', {}], ['talentResets', 0], ['_tf', 0],
  ];

  function h31(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(16);
  }

  // v1：與 W10b 的 computeChecksum 逐位元相同（含 `loadoutSlots || 3` 與 JSON.stringify 的插入順序）
  function v1Checksum(p) {
    if (!p) return '0';
    var owned = p.owned || {};
    var parts = [
      p.coins || 0,
      p.wins || 0,
      p.loadoutSlots || 3,
      Object.keys(owned).sort().map(function (k) { return k + ':' + owned[k]; }).join(','),
      JSON.stringify(p.cardLevels || {}),
      JSON.stringify(p.cardBranches || {}),
    ];
    return h31(parts.join('|'));
  }

  // 穩定序列化：物件 key 遞迴排序；undefined／函式當 null
  function stable(v) {
    if (v === null || v === undefined || typeof v === 'function') return 'null';
    if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
    if (typeof v === 'object') {
      return '{' + Object.keys(v).sort().filter(function (k) { return v[k] !== undefined; })
        .map(function (k) { return JSON.stringify(k) + ':' + stable(v[k]); }).join(',') + '}';
    }
    return JSON.stringify(v);
  }

  function fieldValue(p, name, empty) {
    var v = p[name];
    if (typeof empty === 'number') return (v === undefined || v === null || v === false || v === 0) ? 0 : v; // 缺欄位＝0；其他值原樣序列化（改成字串也會被抓）
    return (v && typeof v === 'object') ? v : empty;
  }

  function v2Checksum(p) {
    if (!p) return '0';
    var parts = V2_FIELDS.map(function (f) { return f[0] + '=' + stable(fieldValue(p, f[0], f[1])); });
    return h31('v2|' + parts.join('|'));
  }

  // 回傳 { status, tampered }
  //   status：'empty'（沒有存檔）｜'unsigned'（沒有 _ck，Q-S2 靜默簽）｜'migrate'（v1 正確，Q-P46 靜默改簽）
  //          ｜'ok'（v2 正確）｜'unknown'（_ckv 比程式新，Q-S5 不判）｜'tampered'
  //   tampered：status 為 'tampered'，或資料帶有黏著標記 `_tf`（Q-S1／Q-S8）
  function verifySave(raw) {
    if (!raw || typeof raw !== 'object') return { status: 'empty', tampered: false };
    var status;
    if (!raw._ck) status = 'unsigned';
    else if (raw._ckv === undefined || raw._ckv === null || raw._ckv === 1) status = (raw._ck === v1Checksum(raw)) ? 'migrate' : 'tampered';
    else if (raw._ckv === VERSION) status = (raw._ck === v2Checksum(raw)) ? 'ok' : 'tampered';
    else if (typeof raw._ckv === 'number' && raw._ckv > VERSION && raw._ckv === Math.floor(raw._ckv)) status = 'unknown';
    else status = 'tampered';
    return { status: status, tampered: status === 'tampered' || !!raw._tf };
  }

  // 簽章欄位（呼叫端把結果併回存檔物件）
  function sign(p) { return { _ck: v2Checksum(p), _ckv: VERSION }; }

  // 存檔／匯出用的乾淨副本：不含只存在記憶體的 `tampered`；篡改中一定帶 `_tf: 1` 並重新簽章
  function toSaved(p) {
    var out = {};
    Object.keys(p || {}).forEach(function (k) { if (k !== 'tampered') out[k] = p[k]; });
    if (p && p.tampered) out._tf = 1;
    var s = sign(out);
    out._ck = s._ck; out._ckv = s._ckv;
    return out;
  }

  BA.saveguard = {
    VERSION: VERSION,
    V2_FIELDS: V2_FIELDS.map(function (f) { return f[0]; }),
    v1Checksum: v1Checksum,
    v2Checksum: v2Checksum,
    stable: stable,
    verifySave: verifySave,
    sign: sign,
    toSaved: toSaved,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA.saveguard;
})(typeof globalThis !== 'undefined' ? globalThis : this);
