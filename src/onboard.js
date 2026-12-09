// Beat Attack — 新手引導（W24，設計 docs/design/w24-onboarding-settings.md）：教學參數、機制表、難度建議與難度卡片的純邏輯。
// 純資料與純函式，不碰 DOM；畫面在 index.html。Node 測試：tests/onboard.test.mjs。數字標【推測】的待試玩調整。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.ONBOARD_CFG = {
    tutBpm: 90,        // 教學慢速譜（練習曲 120 BPM 放慢）【推測】
    tutBeatGrace: 5,   // 教學踩拍步：連續幾次沒踩到就放寬成「拍中即過」並建議延遲校正【推測】
    struggleAt: 3,
    adviceLoss: 3,     // 同一難度連輸／同一首輸幾場建議降一級；拒絕後再多輸幾場才再問【推測】
    adviceWin: 3,      // 同一難度連贏幾場（且分數 ≥ NOVA × adviceEase）建議升一級【推測】
    adviceEase: 1.3,
    latBeatRate: 0.10, // 踩拍率低於這個、拍中率 ≥ latHitRate → 建議先做延遲校正（不建議降難度）【推測】
    latHitRate: 0.60,     // 同一機制這局出錯幾次就重提一次提示、結算建議練習【推測】
  };

  // 機制表（圖鑑、一行提示、結算新發現共用）。taughtIn：教學已教（圖鑑直接解鎖）。tip：對戰中一行提示（≤ 24 字）；desc：結算／圖鑑的說明（是什麼、怎麼應對）
  BA.MECHS = {
    twin: { name: '雙生', tip: '新牌和殘影同數字或同圖騰就拍', desc: '新牌和殘影（上一張）同數字或同圖騰叫雙生，就拍。不相關的牌不要拍，拍了會扣分。', taughtIn: 1 },
    onbeat: { name: '踩拍 ON BEAT', tip: '光環收到牌框時拍＝ON BEAT', desc: '牌落下時出現光環，光環縮到牌框那一刻就是拍點。踩在拍點上拍有額外加分，連續踩中倍率往上升。', taughtIn: 1 },
    hold: { name: '長按牌', tip: '按住，液柱到頂閃光時放開', desc: '右邊有溫度計的是長按牌：拍下去後按住，液柱升到頂端閃光時放開。按太久會中斷踩拍的連續次數。', taughtIn: 1 },
    'law-SEVEN': { name: '法則：見 7', tip: '看到 7 就拍', desc: '每段樂曲有一條法則，寫在上方。「見【7】即拍」：新牌是 7 就拍。', taughtIn: 1 },
    trap: { name: '陷阱牌', tip: '數字故障閃爍的是陷阱，別拍', desc: '數字在故障閃爍的是陷阱牌，看起來像雙生也別拍。', taughtIn: 1 },
    energy: { name: '能量牌', tip: '◈ 能量牌永遠可以拍', desc: '帶 ◈ 的能量牌永遠可以拍，會補 Groove 能量，用來放能力卡。', taughtIn: 2 },
    harmony: { name: '跨軌共鳴', tip: '電弧出現：總和 10 或同色按 Space', desc: '軌道之間出現金色電弧時，三張新牌加起來 10，或三張同色，按 Space 發動跨軌共鳴。', taughtIn: 2 },
    ability: { name: '能力卡', tip: 'Q／W／E 放能力卡', desc: '用 Groove 能量放能力卡（Q／W／E）干擾 NOVA；NOVA 施法前會預告，可用反制卡擋下。', taughtIn: 2 },
    flick: { name: '甩牌', tip: '扇形出現：方向鍵把牌背甩給對手', desc: '有些牌拍中後出現扇形，用方向鍵把牌背甩到對手的軌道蓋住牌，金色那份蓋得最久。', taughtIn: 2 },
    fever: { name: 'FEVER', tip: '連續踩中 8 次進入 FEVER', desc: '連續踩中 8 次進入 FEVER：律動分 ×2、拍牌分 ×1.2，踩拍還會延長；斷掉就結束。', taughtIn: 2 },
    swap: { name: '換位牌', tip: '⇄ 按鍵跟著軌道走，不看左中右', desc: '換位牌會讓兩條軌道交換位置，約 3 小節後換回。按鍵跟著軌道走：看牌堆下方的字母，不是看左中右。' },
    joker: { name: '鬼牌', tip: '鬼牌是萬用牌，只對共鳴有效', desc: '鬼牌可以當任何數字或顏色，只在跨軌共鳴時有用；單獨拍沒有效果。' },
    'law-STAR': { name: '法則：見 ★', tip: '看到 ★ 就拍', desc: '「見【★】即拍」：新牌的圖騰是 ★ 就拍。' },
    'law-PAIR10': { name: '法則：相加 10', tip: '新牌加殘影等於 10 就拍', desc: '「與殘影相加 = 10 即拍」：新牌和殘影的數字加起來等於 10 就拍。' },
    'law-THREE': { name: '法則：見 3', tip: '看到 3 就拍', desc: '「見【3】即拍」：新牌是 3 就拍。' },
    judge: { name: '判定', tip: '太慢＝LATE，不得分', desc: '牌落下後越快拍越好：PERFECT 分數最高、GOOD 次之；拖太久是 LATE，不得分、連擊歸零。' },
    overflow: { name: '按太久', tip: '長按到頂閃光就放開', desc: '長按牌的液柱到頂閃光時就要放開；按太久會溢出，沒有長按分，踩拍的連續次數也會中斷。' },
    covered: { name: '被牌背蓋住', tip: '牌背掀開後再判斷要不要拍', desc: 'NOVA 甩牌把牌背蓋到你的軌道：蓋住時看不到底下的牌，等掀開後再判斷要不要拍。' },
    'scene-car': { name: '跑車', tip: '跑車撞飛桌上的牌', desc: '霓虹場景的跑車會衝過牌桌、撞飛它經過的牌。注意預告的路線。' },
    'scene-hummer': { name: '悍馬', tip: '悍馬噴煙遮住牌', desc: '悍馬會噴出濃煙蓋住幾條軌道，煙散了再看清楚牌。' },
    'scene-hack': { name: '駭客', tip: '駭客把牌變成小丑牌', desc: '躁動場景的駭客會把軌道上的牌換成駭客小丑牌；小丑牌照鬼牌規則，只對共鳴有效。' },
    'scene-police': { name: '警察', tip: '警察封鎖的牌拍了沒用', desc: '警察會在牌上蓋 FORBIDDEN 印章：被封鎖的牌拍了沒有任何作用。' },
    'scene-lily': { name: '賜福', tip: '金色賜福牌拍中補能量', desc: '靜謐場景的百合會賜福：金色的牌拍中會補能量，沒拍也不算漏拍。' },
    'scene-hush': { name: '靜默', tip: '靜默時牌被蓋住不算漏拍', desc: '靜默會短暫蓋住牌桌：被蓋掉的牌沒拍不算漏拍，靜默結束再繼續。' },
    pet: { name: '寵物', tip: '寵物會自動幫你出手', desc: '帶上寵物後，它會在對戰中依自己的能力自動出手幫你。' },
    ult: { name: '奧義', tip: '奧義計量滿了可以發動', desc: '拍中累積奧義計量，滿了可以發動寵物的奧義，效果強大。' },
  };
  // 曲中提示：NOVA 對你放的干擾（第一次碰到各提示一次；文字見 docs/superpowers/specs/2026-12-09-in-song-tips-design.md §3）
  var NOVA_HEX = {
    FOG: ['迷霧', 'NOVA 放迷霧：牌面模糊 1 小節，看清再拍', 'NOVA 放迷霧時，你的牌面模糊 1 小節，容易漏拍或誤拍陷阱。看清楚再拍；淨化卡可以解除。'],
    FAKE: ['假面', 'NOVA 放假面：接下來 3 張混入偽裝陷阱', 'NOVA 放假面時，你接下來的 3 張牌裡會混入偽裝成一般牌的陷阱，拍了會扣分。'],
    LOCK: ['獄卒', 'NOVA 放獄卒：一條軌道鎖住 1 小節', 'NOVA 放獄卒時，你的一條軌道被鎖住 1 小節，這段時間那一軌拍不了。'],
    REVERSE: ['倒懸者', 'NOVA 放倒懸：軌道左右顛倒，按鍵跟字母走', 'NOVA 放倒懸者時，你的軌道左右顛倒 1 小節。按鍵跟著軌道上的字母走，不看左中右。'],
    STEAL: ['奪心者', 'NOVA 放奪心：偷你 25 能量、連擊歸零', 'NOVA 放奪心者時，會偷走你 25 能量，連擊歸零、疊層降兩層。'],
    SKIM: ['稅吏', 'NOVA 放稅吏：1 小節內得分 30% 被抽走', 'NOVA 放稅吏時，之後 1 小節內你每次得分的 30% 會轉給 NOVA。'],
  };
  for (var hx in NOVA_HEX) BA.MECHS['nova-' + hx] = { name: 'NOVA ' + NOVA_HEX[hx][0], tip: NOVA_HEX[hx][1], desc: NOVA_HEX[hx][2], nova: true };
  // 這個機制在這份存檔要不要提示：教學教過的，只在沒做過該教學時提示（玩家可直接打歌或跳過教學）。
  BA.mechTipWanted = function (id, prof) {
    var m = BA.MECHS[id];
    if (!m) return false;
    if (m.taughtIn === 1) return !(prof && prof.tut1);
    if (m.taughtIn === 2) return !(prof && prof.tut2);
    return true;
  };
  var SCENE = { car: 'scene-car', smoke: 'scene-hummer', hack: 'scene-hack', police: 'scene-police', lily: 'scene-lily', card: 'scene-lily', hush: 'scene-hush' };
  // 引擎事件 → 第一次碰到的機制 id（沒有就 null）。me＝自己這一方的 side（單人＝0）。純函式。
  BA.mechFromEvent = function (e, me) {
    if (!e) return null;
    switch (e.type) {
      case 'fx': return e.fx === 'SWAP' && !e.back && e.side === me ? 'swap' : null;
      case 'deal': { // 一張牌只回一個機制：鬼牌 > 陷阱 > 長按 > 甩牌 > 能量（其餘留給之後的牌）
        var c = e.side === me && e.card;
        if (!c) return null;
        return c.joker ? 'joker' : c.trap ? 'trap' : c.hold ? 'hold' : c.flick != null ? 'flick' : c.fx === 'RES' ? 'energy' : null;
      }
      case 'link': return e.on && (e.side === me || e.side === -1) ? 'harmony' : null;
      case 'castQueued': return e.to === me && e.from !== me && BA.MECHS['nova-' + e.id] ? 'nova-' + e.id : null;
      case 'law': return e.law && e.law !== 'SEVEN' && BA.MECHS['law-' + e.law] ? 'law-' + e.law : null;
      case 'slapResult': return e.side === me && e.res === 'late' ? 'judge' : null;
      case 'rhythm':
        if (e.side !== me) return null;
        return e.kind === 'holdFail' && !e.early ? 'overflow' : e.kind === 'off' ? 'onbeat' : e.kind === 'fever' ? 'fever' : null;
      case 'flickCover': return e.side === me ? 'covered' : null;
      case 'sceneGo': return SCENE[e.kind] || null;
      case 'petAct': return e.side === me ? 'pet' : null;
      case 'ultLand': return e.side === me ? 'ult' : null;
      default: return null;
    }
  };

  // 看狀況重提：counts＝這局各機制出錯次數（overflow：按太久；covered：被蓋後拍錯；judge：LATE），re＝這局已重提過的。回傳要重提的 id。
  BA.mechStruggle = function (counts) {
    var re = (counts && counts.re) || {}, out = [];
    for (var id in counts) if (id !== 're' && BA.MECHS[id] && counts[id] >= BA.ONBOARD_CFG.struggleAt && !re[id]) out.push(id);
    return out;
  };

  // 難度建議（設計 §8）。hist：同一難度的累計（換難度歸零）；run：這一局。
  var LEVELS = ['easy', 'normal', 'hard', 'hell'];
  BA.levelHistNext = function (hist, run) {
    var h = hist && hist.level === run.level ? JSON.parse(JSON.stringify(hist)) : { level: run.level, streakLoss: 0, streakWin: 0, songLoss: {} };
    if (run.win) { h.streakLoss = 0; h.streakWin++; } else { h.streakWin = 0; h.streakLoss++; h.songLoss[run.chartId] = (h.songLoss[run.chartId] || 0) + 1; }
    return h;
  };
  BA.levelAdvice = function (hist, run) {
    var C = BA.ONBOARD_CFG, i = LEVELS.indexOf(run.level);
    if (!run || run.kind !== 'match' || i < 0) return null;
    var h = hist || { streakLoss: 0, streakWin: 0, songLoss: {} };
    if (run.rhythmHits > 0 && run.onBeat / run.rhythmHits < C.latBeatRate && run.judged > 0 && run.hits / run.judged >= C.latHitRate) return { action: 'latency' };
    var loss = Math.max(h.streakLoss || 0, (h.songLoss || {})[run.chartId] || 0);
    if (!run.win && i > 0 && loss >= C.adviceLoss && (h.declinedAt == null || loss >= h.declinedAt + C.adviceLoss)) return { action: 'down', to: LEVELS[i - 1] };
    if (run.win && i < LEVELS.length - 1 && !h.upDeclined && (h.streakWin || 0) >= C.adviceWin && run.score >= C.adviceEase * run.novaScore) return { action: 'up', to: LEVELS[i + 1] };
    return null;
  };

  // 設定頁難度卡片（設計 §7）：fit＝適合誰；rows＝白話（依實際參數產生，數字改了文字跟著變）；details＝技術數字（收在「詳細」）
  var FIT = { easy: '第一次玩、還在熟悉規則', normal: '規則都懂、想要有來有往', hard: '踩拍穩定、能應付干擾', hell: '每拍都準、想挑戰極限' };
  function pct(x) { return Math.round(x * 100) + '%'; }
  BA.levelCard = function (level) {
    var lv = BA.novaLevelKey(level), p = BA.novaProfile(lv), F = BA.FLICK_CFG, beat = BA.RHYTHM_CFG.novaOnBeat[lv];
    var flick = F.novaRate[lv] * F.novaOk[lv], tier = BA.swapTier(lv, 5), mult = BA.CONFIG.coins.levelMult[lv];
    var acc = p.skill < 0.38 ? '常漏拍' : p.skill < 0.46 ? '拍得穩' : '很少失手';
    var speed = p.delayMax >= 0.75 ? '出手慢' : p.delayMax >= 0.6 ? '出手中等' : p.delayMax >= 0.4 ? '出手快' : '出手極快';
    var cast = p.castChance < 0.1 ? '很少施法' : p.castChance < 0.27 ? '偶爾施法' : p.castChance < 0.35 ? '常常施法' : '頻繁施法';
    var fl = flick < 0.07 ? '很少甩牌' : flick < 0.12 ? '偶爾甩牌' : '常甩牌';
    return {
      fit: FIT[lv],
      rows: [
        ['NOVA', acc + '、' + speed + '、' + (beat < 0.6 ? '踩拍常歪' : '踩拍準')],
        ['干擾', cast + '、' + fl],
        ['換位牌', tier === 0 ? '不出換位牌' : tier === 1 ? '相鄰兩軌互換，3 小節換回' : '任兩軌互換，3 小節換回'], // 3 星以下曲目不出（BA.swapTier 取較簡單的）
        ['金幣', '×' + mult],
      ],
      details: BA.novaDescribe(lv) + ' NOVA 踩拍機率 ' + pct(beat) + '、拍中甩牌後出手 ' + pct(F.novaOk[lv]) + '（甩牌出現率 ' + pct(F.novaRate[lv]) + '）。',
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
