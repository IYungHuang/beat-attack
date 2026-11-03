// Beat Attack W10c1 — 單人局回放：固定格點推進、輸入紀錄、無頭重播。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。需要 config、chart、deal、judge、layers、engine/{match,schedule,novaAi} 先載入。
//
// 為什麼要固定格點：引擎的排隊施法結算與 NOVA 出手都發生在「推進」的那一刻。單人局原本每幀／每 25 ms 推進一次，
// 同一份輸入在不同幀率下重播會得到不同結果（W10c1 實測：同一場 8836 分 vs 8791 分）。
// 改成只在 S0 + g × GRID 的格點上推進（線上局 BA.createOnlineSim 同樣的規則），結果只取決於種子、配裝與輸入。
// 譜面步在「推進到它的時刻」才排進佇列（與 tests/browser/match-golden.mjs、sim 工具相同），不再提前 0.12 s。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.REPLAY_GRID = 0.01;

  // 掉落能力卡的挑選：與 index.html 的 drawOptions(1, WEIGHTS.drop, [], rnd) 相同（卡表順序、稀有度、權重都要一致；
  // tests/replay.test.mjs 會解析 index.html 的 ABIL 表比對，改卡表時兩邊一起改）。
  BA.ABIL_RARITY = [['FORESIGHT', 'C'], ['FORCELINK', 'C'], ['TIMESTOP', 'R'], ['ABSORB', 'C'], ['MIRROR', 'R'], ['GLITCHSIGHT', 'R'],
    ['FLOW', 'R'], ['HARMONYCALC', 'R'], ['OVERDRIVE', 'C'], ['FOG', 'C'], ['FAKE', 'C'], ['LOCK', 'R'], ['STEAL', 'L'],
    ['CLEANSE', 'C'], ['DECOY', 'C'], ['REVERSE', 'R'], ['SKIM', 'R'],
    // W16a：新卡（順序與 index.html 的 ABIL 一致，掉落池因此變大）
    ['EMBER', 'C'], ['CHARGE', 'C'], ['WARD', 'R'], ['NOISE', 'R'], ['GAMBLE', 'R'], ['FINALE', 'L']];
  BA.DROP_WEIGHTS = { C: 70, R: 25, L: 5 };
  BA.dropPick = function (rnd) {
    var pool = BA.ABIL_RARITY, w = BA.DROP_WEIGHTS, tot = 0, i;
    for (i = 0; i < pool.length; i++) tot += w[pool[i][1]];
    var r = rnd() * tot;
    for (i = 0; i < pool.length; i++) { r -= w[pool[i][1]]; if (r <= 0) break; }
    return pool[Math.min(i, pool.length - 1)][0];
  };

  // 固定格點推進。o: { match, S0（第 0 步的引擎時間）, step（每步秒數）, totalSteps, schedule(step, t) }
  BA.createSoloDriver = function (o) {
    var GRID = BA.REPLAY_GRID, m = o.match, S0 = o.S0, S = o.step, total = o.totalSteps;
    var g = -1, k = 0, after = o.afterGrid || null; // afterGrid(g)：每推進完一個格點呼叫（回放觀看在這裡餵輸入）
    function scheduleTo(t) {
      while (k <= total && S0 + k * S <= t) {
        if (k < total) o.schedule(k, S0 + k * S);
        else m.enqueue({ t: S0 + total * S + 0.8, type: 'end' });
        k++;
      }
    }
    return {
      get grid() { return g; },
      // 推進到時刻 now 之前（含）的每個格點
      advanceTo: function (now) {
        var target = Math.floor((now - S0) / GRID + 1e-9);
        while (g < target) { g++; var gt = S0 + g * GRID; scheduleTo(gt); m.advance(gt); if (after) after(g); }
      },
      // 推進到第 gi 個格點（重播用）
      advanceToGrid: function (gi) { while (g < gi) { g++; var gt = S0 + g * GRID; scheduleTo(gt); m.advance(gt); } },
      // 輸入時間量化到 1 ms（歌曲時間），直播與重播用同一個式子算出同一個浮點數
      ms: function (t) { return Math.round((t - S0) * 1000); },
      at: function (ms) { return S0 + ms / 1000; },
    };
  };

  // 動作碼：A／S／D／F＝拍該軌、H＝共鳴、0／1／2＝能力、U／V＝第 1／2 格寵物的奧義（W14c）、< v ^ >＝甩牌 ← ↓ ↑ →（W20）、a／s／d／f＝放開該軌（W23 長按）
  var FLICK_CODES = ['<', 'v', '^', '>'];
  BA.replayCode = function (act) { return act.type === 'release' ? act.track.toLowerCase() : act.type === 'slap' ? act.track : act.type === 'harmony' ? 'H' : act.type === 'ult' ? (act.slot ? 'V' : 'U') : act.type === 'flick' ? FLICK_CODES[act.dir] : String(act.i); };
  BA.replayAct = function (code) { var fd = FLICK_CODES.indexOf(code); return fd >= 0 ? { type: 'flick', dir: fd } : /^[asdf]$/.test(code) ? { type: 'release', track: code.toUpperCase() } : code === 'H' ? { type: 'harmony' } : code === 'U' || code === 'V' ? { type: 'ult', slot: code === 'V' ? 1 : 0 } : /^[0-2]$/.test(code) ? { type: 'ability', i: +code } : { type: 'slap', track: code }; };

  // 一場單人局的設定（開局時記下）＋輸入。meta 欄位見 docs/construction/w10c-guidance.md §2.1。
  BA.createRecorder = function (meta) {
    var inputs = [];
    return {
      inputs: inputs,
      meta: meta, // B7①：前導平移時更新 s0（還沒有任何輸入時）
      push: function (ms, code, grid) { inputs.push([ms, code, grid]); },
      done: function (result) {
        var o = { v: 1 };
        Object.keys(meta).forEach(function (k) { o[k] = meta[k]; });
        o.inputs = inputs.slice();
        if (result) o.result = result;
        return o;
      },
    };
  };

  // 建立與 index.html startSong 相同的單人局（不含畫面）。回傳 { match, env, driver }。
  BA.buildSoloMatch = function (rep, extra) {
    var chart = BA.charts[rep.chart];
    if (!chart) throw new Error('replay: unknown chart ' + rep.chart);
    if (rep.rhythm) chart = BA.rhythmChart(chart, rep.rhythm.every, rep.rhythm.rot, rep.rhythm.order); // W23：節奏模式回放用規律發牌的譜面（舊回放沒有＝原譜）
    var cfg = BA.CONFIG;
    var plan = rep.laneGapMs > 0 ? BA.planDeals(chart, { gapMs: rep.laneGapMs, maxEmptyMs: rep.maxEmptyMs, holdSteps: cfg.linkHoldSteps }) : null;
    var slots = (plan || BA.planDeals(chart, { holdSteps: cfg.linkHoldSteps })).list;
    var deck = BA.buildDeck({ seed: rep.seed, chart: chart, slots: slots, dropChance: rep.dropChance, ablPicker: BA.dropPick,
      jokerRate: BA.sceneJokerRate ? BA.sceneJokerRate(rep.sceneFx) : undefined, noSwap: rep.swapTier === 0 }); // W18b §9：躁動回放的牌堆用躁動小丑牌機率；換位等級 0 不出換位牌
    var env = BA.matchEnvFromChart(chart, { songStart: rep.s0, seed: rep.seed, mode: 'song', kind: rep.kind });
    env.deck = function () { return deck; };
    var sideInit = { loadout: rep.loadout.slice(), levels: rep.levels || {}, branches: rep.branches || {}, growth: rep.growth || null };
    if (rep.pets && rep.pets.length) sideInit.pets = rep.pets; // W16c：兩格寵物
    else if (rep.pet) sideInit.pet = rep.pet; // W11：舊回放沒有 pet 欄位，不建立 side.pet
    var wInit = { sec: env.secOfBar(0) };
    if (rep.flick) wInit.flick = rep.flick; // W20：舊回放沒有 flick＝不出甩牌，逐位元重播不變
    if (rep.rhythm) wInit.rhythm = rep.rhythm; // W23：舊回放沒有＝舊玩法，逐位元重播不變
    if (rep.swapTier != null) wInit.swapTier = rep.swapTier; // 換位等級：舊回放沒有＝舊規則（任何一軌、永久），逐位元重播不變
    var m = BA.createMatch({ env: env, init: { side: sideInit,
      world: wInit, nova: { on: !!rep.novaOn }, ai: rep.ai } });
    if (rep.energy) m.sides[0].energy = rep.energy; // 開局能量（index：opts.energy）
    m.world.laneGapSteps = rep.laneGapMs > 0 ? Math.ceil(rep.laneGapMs / 1000 / env.step() - 1e-9) : 0;
    m.world.dealPlan = plan;
    if (rep.sceneFx) m.world.sceneFx = rep.sceneFx; // W18a：舊回放沒有這個欄位＝不開場景，逐位元重播不變
    if (extra && extra.onMatch) extra.onMatch(m);
    var driver = BA.createSoloDriver({ match: m, S0: rep.s0, step: env.step(), totalSteps: env.totalSteps,
      schedule: function (step, t) { BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step: step, t: t, novaOn: m.sides[1].on, push: function (e) { m.enqueue(e); } }); } });
    return { match: m, env: env, driver: driver, deck: deck };
  };

  // 無頭重播：依紀錄的格點與時間餵輸入，推進到曲尾。回傳最終狀態與事件。
  BA.replaySolo = function (rep, extra) {
    if (rep.cfg && BA.cfgHash && rep.cfg !== BA.cfgHash()) throw new Error('replay: 規則版本不同（cfg ' + rep.cfg + ' ≠ ' + BA.cfgHash() + '）');
    var b = BA.buildSoloMatch(rep, extra), m = b.match, d = b.driver;
    var events = [];
    m.on(function (e) { events.push(e); });
    rep.inputs.forEach(function (x) {
      d.advanceToGrid(x[2]);
      m.input(0, BA.replayAct(x[1]), d.at(x[0]));
    });
    d.advanceTo(rep.s0 + b.env.totalSteps * b.env.step() + 3);
    var S = m.sides[0], N = m.sides[1];
    return { match: m, events: events, me: { score: S.score, maxCombo: S.maxCombo, hits: S.hits, misses: S.misses, harmonies: S.harmonies }, nova: N && N.on ? { score: N.score } : null };
  };

  // ---- 分享（W10c2）：回放 → JSON → deflate-raw → base64url，放在網址 #r= 後面（不需伺服器） ----
  // 前綴 'r1.' 表示格式版本；瀏覽器與 Node 22 都有 CompressionStream。
  function b64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return (typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(str) {
    var s = str.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary');
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function pipe(bytes, stream) {
    return new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
  }
  BA.replayEncode = function (rep) {
    var json = new TextEncoder().encode(JSON.stringify(rep));
    return pipe(json, new CompressionStream('deflate-raw')).then(function (z) { return 'r1.' + b64url(z); });
  };
  BA.replayDecode = function (code) {
    if (typeof code !== 'string' || code.indexOf('r1.') !== 0) return Promise.reject(new Error('不是回放碼'));
    var bytes;
    try { bytes = unb64url(code.slice(3)); } catch (e) { return Promise.reject(new Error('回放碼損毀')); }
    return pipe(bytes, new DecompressionStream('deflate-raw')).then(function (raw) {
      var rep = JSON.parse(new TextDecoder().decode(raw));
      if (!rep || rep.v !== 1 || !Array.isArray(rep.inputs) || typeof rep.chart !== 'string') throw new Error('回放格式不符');
      return rep;
    }, function () { throw new Error('回放碼損毀'); });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
