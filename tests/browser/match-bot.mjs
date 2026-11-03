// match-golden 的確定性 bot（W6c 抽出，tools/nova-harm-probe.mjs 共用）。在頁面內執行：page.evaluate(`window.__RUN = ${RUN}`)。
export // 在頁面內執行（字串化送進去）：回傳 { trace, final }。
const RUN = (chartId, seed, sc) => {
  profile.loadout = sc ? sc.loadout.slice() : ['OVERDRIVE', 'FOG', 'ABSORB']; profile.novaLevel = sc ? sc.lvl : 'normal';
  profile.pet = sc && sc.pet ? sc.pet : null; // W11：沒有 sc.pet 的既有情境明確不帶寵物（golden 不變）
  profile.petsEquipped = profile.pet ? [profile.pet] : []; // W14c：一律只用 sc.pet（避免上一個情境留下的裝備）
  profile.petBond = sc && sc.bond ? { ...sc.bond } : {}; // W14c：Lv3 奧義情境用 bond；其餘情境＝新存檔的 Lv1（與以前相同）
  // W10b：黃金向量／NOVA 校正以無成長玩家為基準（w10b-guidance §2.7）；卡牌等級維持 Lv1（新存檔）
  profile.wins = 0; // 0 勝＝PvE 成長 0 階
  window.__BA_TEST_NO_RHYTHM = !(sc && sc.rhythm); // W23：節奏模式是遊戲預設；既有情境固定舊玩法（golden 不隨遊戲預設變動），rhythm 情境才開
  window.__BA_TEST_SEED = seed; // 開局前定種子：節奏模式 v3 的洗牌順序在開局時由種子衍生（之後 newDealer 只重建牌堆）
  startMatch(chartId);
  delete window.__BA_TEST_SEED;
  if (window.__onMatch) window.__onMatch(match); // 探針（tools/nova-harm-probe.mjs）掛事件用
  if (!(sc && sc.swap)) { delete match.world.swapTier; dealCfg.noSwap = false; } // 換位分級（2026-11-03）：既有情境固定舊規則（golden 不隨遊戲預設變動）；下一行重建牌堆時生效
  newDealer(seed); // 以固定種子重建牌堆；NOVA 決策亂數同樣由此種子衍生
  if (typeof stopTrackAudio === 'function') stopTrackAudio();
  const TICK = 0.005, RT = [0.45, 0.70, 1.10, 2.10];
  const t0 = 1000;
  songStart = t0; stepIdx = TOTAL_STEPS; endQueued = true; // 背景 scheduler 不再排程
  match.queue().length = 0;
  state.running = true; state.playing = true;
  const seen = {}, acts = [], trace = [];
  let last = '', trapN = 0;
  // 玩家讀 match.sides[0]／match.world；NOVA 讀 match.sides[1]。
  const S = match.sides[0], W = match.world, N = match.sides[1];
  const extra = { casts: [], abilities: [] }; // 只有多卡組情境寫進 fixture
  if (sc && sc.pet) extra.pet = []; // W11：只有寵物情境記錄；既有 fixture 不受影響
  if (sc && sc.ult) extra.ult = []; // W14c：只有奧義情境記錄
  if (sc && sc.flick) extra.flick = []; // W20：只有甩牌情境記錄
  if (sc && sc.swap) extra.swap = []; // 換位分級：只有換位情境記錄
  if (sc && sc.rhythm) extra.rhythm = []; // W23：只有節奏模式情境記錄
  if (!(sc && sc.flick)) delete match.world.flick; // W20：既有情境固定不出甩牌（golden 不隨遊戲預設變動）
  // 逐事件（Q-B6）：玩家每次計分變動 ['s', 步, 細分, delta] 與每次拍牌／共鳴結果 ['r', 步, 細分, res, grade]
  const perEvent = [], at = { step: -1, k: 0 };
  match.on((e) => {
    if (e.type === 'score' && e.side === 0) perEvent.push(['s', at.step, at.k, e.delta]);
    else if (e.type === 'slapResult') perEvent.push(['r', at.step, at.k, e.res, e.grade || null]);
    else if (e.type === 'harmonyResult') perEvent.push(['r', at.step, at.k, e.ok ? 'harmony' : 'harmony-fail', null]);
  });
  const nv = (x) => (x === 1 ? 'nova' : x); // Q-C7：cast 事件改 side 索引，fixture 仍記 'nova'
  if (sc) match.on((e) => {
    if (e.type === 'cast') extra.casts.push([match.curStep(clockOverride), nv(e.from), nv(e.to), e.id, e.result]);
    else if (e.type === 'ability' && e.ok) extra.abilities.push([match.curStep(clockOverride), e.id]);
    else if (sc.pet && e.type === 'petAct') extra.pet.push([match.curStep(clockOverride), e.id, e.cleared, e.uses]);
    else if (sc.ult && /^ult(Go|Land|End)$/.test(e.type)) extra.ult.push([match.curStep(clockOverride), e.type, e.id]);
    else if (sc.flick && /^flick(Open|Cover|Cancel|Blocked|Void)?$/.test(e.type)) extra.flick.push([match.curStep(clockOverride), e.type, e.side, e.track, e.dir == null ? null : e.dir, e.ok == null ? null : e.ok]);
    else if (sc.rhythm && e.type === 'rhythm') extra.rhythm.push([match.curStep(clockOverride), e.side, e.kind, e.pts == null ? null : e.pts]); // W23：律動事件
    else if (sc.swap && e.type === 'fx' && e.fx === 'SWAP' && e.side === 0) extra.swap.push([e.step, e.track, e.other, e.back ? 1 : 0, ['A', 'S', 'D', 'F'].map((k) => S.slots[k]).join('')]); // 換位分級：每次換位／換回與換後的版面
    if (sc.flick && e.type === 'flickOpen' && e.side === 0) { const d = e.dir, k = match.curStep(clockOverride) % 3; acts.push({ at: clockOverride + 0.12, fn: () => { if (!state.playing) return; const L = [0, 1, 2, 3].filter((x) => W.tracks[BA.MATCH_TRACK_IDS[x]].active); match.input(0, { type: 'flick', dir: k === 0 ? L[(L.indexOf(d) + 1) % L.length] : d }, clockOverride); } }); } // W20：三張照推薦兩張、自選別軌一張
  });
  const vec = () => [S.score, S.combo, S.energy, S.hits, S.misses, N.score, N.combo, N.energy,
    BA.layerLevel(S.combo, BA.CONFIG.layers.thresholds)];
  const watch = () => {
    for (const id of BA.MATCH_TRACK_IDS) {
      const c = S.tops[id];
      if (!W.tracks[id].active || !c || seen[id] === c) continue;
      seen[id] = c;
      const code = TRACK_CODE[id];
      const go = () => { if (S.tops[id] === c && state.playing && W.tracks[id].active) match.input(0, { type: 'slap', track: id }, clockOverride); };
      if (c.trap) { if (++trapN % 5 === 0) acts.push({ at: c.t0 + 0.5, fn: go }); }
      else if (match.isTarget(id)) {
        const B = 4 * STEP, onBeat = sc && sc.rhythm && (c.step * 7 + code) % 10 !== 0; // W23：十張踩拍九張，長按牌踩拍時按滿兩拍放開
        acts.push({ at: onBeat ? c.t0 + B : c.t0 + RT[(c.step * 7 + code) % 4], fn: go });
        if (onBeat && c.hold) acts.push({ at: c.t0 + 3 * B, fn: () => { if (state.playing) match.input(0, { type: 'release', track: id }, clockOverride); } });
      }
    }
  };
  try {
    const last_step = TOTAL_STEPS + 16; // 收尾 2 秒，讓 NOVA 的延遲動作與施法跑完
    for (let step = 0; step < last_step; step++) {
      const base = t0 + step * STEP;
      if (step < TOTAL_STEPS) scheduleStep(step, base);
      if (step < TOTAL_STEPS && step % 16 === 0) {
        const bar = step >> 4;
        acts.push({ at: base + 0.3, fn: () => { if (match.isLinked(clockOverride) && state.playing) match.input(0, { type: 'harmony' }, clockOverride); } });
        const ai = sc ? (bar > 0 && bar % sc.every === 0 ? (bar / sc.every - 1) % 3 : -1) : [8, 24, 40].indexOf(bar);
        if (ai >= 0) acts.push({ at: base, fn: () => { if (state.playing) match.input(0, { type: 'ability', i: ai }, clockOverride); } });
        if (sc && sc.ult) acts.push({ at: base + 0.1, fn: () => { if (state.playing && S.ult && !S.ult.used && S.ult.g >= BA.CONFIG.ult.max) match.input(0, { type: 'ult', slot: 0 }, clockOverride); } }); // W14c：集滿的下一小節就放
      }
      for (let k = 0; k * TICK < STEP - 1e-9; k++) {
        const now = base + k * TICK;
        at.step = step; at.k = k;
        clockOverride = now;
        match.advance(now);
        watch();
        for (;;) { // 到點的動作依 (時間, 加入順序) 執行
          let bi = -1;
          for (let i = 0; i < acts.length; i++) if (acts[i].at <= now && (bi < 0 || acts[i].at < acts[bi].at)) bi = i;
          if (bi < 0) break;
          acts.splice(bi, 1)[0].fn();
        }
        const v = vec(), key = v.join(',');
        if (key !== last) { last = key; trace.push([step, k, ...v]); }
      }
    }
  } finally { clockOverride = null; state.running = false; state.playing = false; match.queue().length = 0; N.pending.length = 0; }
  // 牌堆摘要：整副牌的 FNV-1a 雜湊（牌堆變動會被抓到）
  let h = 2166136261;
  for (const e of deck.log) { const s = `${e.trackId}${e.step}${e.card.num}${e.card.color}${e.card.sym}${e.card.trap ? 1 : 0}${e.card.fx || ''}`; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0; }
  const final = { seed: deck.seed, deckSize: deck.size, deckHash: h, score: S.score, combo: S.combo, maxCombo: S.maxCombo, energy: S.energy,
    hits: S.hits, misses: S.misses, wrongs: S.wrongs, traps: S.traps, harmonies: S.harmonies, perfects: S.perfects, goods: S.goods, lates: S.lates,
    runDrops: S.runDrops.slice(), rival: { score: N.score, combo: N.combo, energy: N.energy, hits: N.hits, lates: N.lates, harmonies: N.harmonies } };
  if (sc) final.extra = extra;
  return { trace, final, events: perEvent };
};
