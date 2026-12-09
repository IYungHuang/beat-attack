// Beat Attack — 故事模式純邏輯狀態機與開局參數轉譯層（W46 底層，涵蓋地球篇 Day 1–4）。
// 依循 docs/design/w30-faction-base-design.md §3/§6、earth-day1-prototype.md..earth-day4-prototype.md、belief-network.md。
// UMD：瀏覽器掛到 globalThis.BA.story；Node 以 module.exports 匯出 BA.story。
// 設計原則：
//   1. 完全純函式，不碰 DOM、不讀寫 localStorage、不就地突變輸入 state、不動 BA.CONFIG / BA.RHYTHM_CFG / BA.cfgHash()。
//   2. 戰術分岔與桌面籌備透過 buildMatchParams() 轉譯為 { energy, ai, rhythm, growth } 注入既有引擎接口；
//      故事局不疊加自由模式天賦樹（profile.talents），信念網照常以 pets 傳入；動搖／斷線只影響故事模式。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var ALERT_LEVELS = ['low', 'warn', 'mid', 'high'];
  var ALERT_LABELS = { low: '低', warn: '微升', mid: '中', high: '高' };
  var DONE_KEYS = ['radio', 'objD', 'crt'];
  var BELIEF_STATES = ['linked', 'shaken', 'broken'];
  var BELIEF_STATE_LABELS = { linked: '連通', shaken: '動搖', broken: '斷線' };
  var KNOWN_FACTIONS = ['earth', 'ring', 'moon'];
  var PHASES = ['duty', 'offduty'];
  var BOND_TYPES = ['romance', 'informant', 'secret'];

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function cloneObj(o) {
    var out = {};
    if (!o || typeof o !== 'object') return out;
    Object.keys(o).forEach(function (k) { out[k] = o[k]; });
    return out;
  }
  function cloneDone(d) {
    var out = {};
    DONE_KEYS.forEach(function (k) { out[k] = !!(d && d[k]); });
    return out;
  }
  function cloneBoolMap(m) {
    var out = {};
    if (!m || typeof m !== 'object' || Array.isArray(m)) return out;
    Object.keys(m).forEach(function (k) { if (k && m[k]) out[k] = true; });
    return out;
  }
  function cloneBonds(bonds) {
    var out = {};
    if (!bonds || typeof bonds !== 'object' || Array.isArray(bonds)) return out;
    Object.keys(bonds).forEach(function (k) {
      var b = bonds[k];
      if (!k || !b || typeof b !== 'object') return;
      out[k] = {
        level: typeof b.level === 'number' && isFinite(b.level) ? clamp(Math.floor(b.level), 0, 99) : 0,
        lastContactDay: typeof b.lastContactDay === 'number' && isFinite(b.lastContactDay) ? Math.max(0, Math.floor(b.lastContactDay)) : 0,
        cooled: !!b.cooled,
        type: BOND_TYPES.indexOf(b.type) >= 0 ? b.type : 'informant',
        graceDays: typeof b.graceDays === 'number' && isFinite(b.graceDays) && b.graceDays > 0 ? Math.floor(b.graceDays) : 2,
      };
    });
    return out;
  }
  function cloneState(s) {
    return {
      v: s.v,
      faction: s.faction,
      day: s.day,
      phase: PHASES.indexOf(s.phase) >= 0 ? s.phase : 'duty',
      power: s.power,
      bondAp: typeof s.bondAp === 'number' && isFinite(s.bondAp) ? s.bondAp : 0,
      bondDone: cloneBoolMap(s.bondDone),
      bonds: cloneBonds(s.bonds),
      alert: s.alert,
      compared: s.compared,
      redStringLinked: s.redStringLinked,
      tacticId: s.tacticId,
      done: cloneDone(s.done),
      clues: s.clues.slice(),
      memories: Array.isArray(s.memories) ? s.memories.slice() : [],
      memoryNotes: JSON.parse(JSON.stringify(s.memoryNotes || {})),
      flags: cloneObj(s.flags),
      relationships: cloneObj(s.relationships),
      deck: s.deck.slice(),
      cardNotes: JSON.parse(JSON.stringify(s.cardNotes || {})),
      beliefs: s.beliefs.slice(),
      beliefStates: cloneObj(s.beliefStates),
      unlockedFactions: Array.isArray(s.unlockedFactions) ? s.unlockedFactions.slice() : [s.faction],
      outcomes: cloneObj(s.outcomes),
      completed: !!s.completed,
    };
  }

  function missionOf(faction) {
    var m = BA.MISSIONS || {};
    return (faction && m[faction]) || m.earth || null;
  }
  function dayDefFor(mission, dayNum) {
    if (!mission || !Array.isArray(mission.days)) return null;
    for (var i = 0; i < mission.days.length; i++) {
      if (mission.days[i] && mission.days[i].day === dayNum) return mission.days[i];
    }
    return null;
  }
  function validCardId(id) {
    if (typeof id !== 'string' || !id) return false;
    var abil = BA.CONFIG && BA.CONFIG.abil;
    if (abil) return Object.prototype.hasOwnProperty.call(abil, id);
    return true;
  }
  function validBeliefId(id) {
    if (typeof id !== 'string' || !id) return false;
    if (BA.petById) return !!BA.petById(id);
    if (Array.isArray(BA.PETS)) return BA.PETS.some(function (p) { return p && p.id === id; });
    return true;
  }
  function validFactionId(id) {
    return KNOWN_FACTIONS.indexOf(id) >= 0;
  }
  function firstNonBrokenBelief(beliefStates, preferId) {
    var bs = beliefStates || {};
    if (preferId && validBeliefId(preferId) && bs[preferId] !== 'broken') return preferId;
    var candidates = Array.isArray(BA.PETS)
      ? BA.PETS.map(function (p) { return p && p.id; })
      : ['SCORCH', 'NOCT', 'REND', 'LUME'];
    for (var i = 0; i < candidates.length; i++) {
      var id = candidates[i];
      if (id && validBeliefId(id) && bs[id] !== 'broken') return id;
    }
    return null;
  }
  function isPassiveCard(id) {
    var passives = BA.CONFIG && BA.CONFIG.abilPassive;
    return Array.isArray(passives) && passives.indexOf(id) >= 0;
  }
  function uniqFilter(arr, pred, limit) {
    var out = [], seen = {};
    if (!Array.isArray(arr)) return out;
    for (var i = 0; i < arr.length; i++) {
      var x = arr[i];
      if (typeof x !== 'string' || !x || seen[x]) continue;
      if (pred && !pred(x)) continue;
      seen[x] = true;
      out.push(x);
      if (limit && out.length >= limit) break;
    }
    return out;
  }

  function freshState(faction) {
    var f = faction || 'earth';
    var m = missionOf(f);
    var d1 = dayDefFor(m, 1);
    var resFaction = (m && m.faction) || f;
    return {
      v: 1,
      faction: resFaction,
      day: 1,
      phase: 'duty',
      power: (d1 && d1.powerMax) || 3,
      bondAp: 0,
      bondDone: {},
      bonds: {},
      alert: 'low',
      compared: false,
      redStringLinked: false,
      tacticId: null,
      done: cloneDone(null),
      clues: [],
      memories: [],
      memoryNotes: {},
      flags: {},
      relationships: cloneObj(m && m.initialRelationships),
      deck: (m && Array.isArray(m.initialDeck) ? m.initialDeck : ['FORESIGHT', 'FOG', 'ABSORB']).slice(),
      cardNotes: {},
      beliefs: (m && Array.isArray(m.initialBeliefs) ? m.initialBeliefs : ['LUME', 'NOCT']).slice(),
      beliefStates: {},
      unlockedFactions: validFactionId(resFaction) ? [resFaction] : ['earth'],
      outcomes: {},
      completed: false,
    };
  }

  function normalize(raw, faction) {
    var reqFaction = (raw && typeof raw === 'object' && typeof raw.faction === 'string' && BA.MISSIONS && BA.MISSIONS[raw.faction])
      ? raw.faction
      : (faction || 'earth');
    var base = freshState(reqFaction);
    if (!raw || typeof raw !== 'object') return base;
    var m = missionOf(base.faction);
    var maxDay = (m && Array.isArray(m.days) && m.days.length) ? m.days[m.days.length - 1].day : 1;

    var out = cloneState(base);
    out.completed = !!raw.completed;
    var dNum = typeof raw.day === 'number' && isFinite(raw.day) ? Math.floor(raw.day) : 1;
    out.day = clamp(dNum, 1, maxDay);
    var dd = dayDefFor(m, out.day) || { powerMax: 3, tactics: {} };
    var pMax = dd.powerMax || 3;
    var bCap = (typeof dd.bondApCap === 'number' && isFinite(dd.bondApCap)) ? clamp(Math.floor(dd.bondApCap), 1, 3) : 3;
    out.phase = PHASES.indexOf(raw.phase) >= 0 ? raw.phase : 'duty';
    if (out.completed) {
      out.day = maxDay;
      out.phase = 'duty';
      out.power = 0;
      out.bondAp = 0;
      out.bondDone = {};
    } else if (out.phase === 'offduty') {
      out.power = 0;
      out.bondAp = (typeof raw.bondAp === 'number' && isFinite(raw.bondAp)) ? clamp(Math.floor(raw.bondAp), 0, bCap) : 0;
      out.bondDone = cloneBoolMap(raw.bondDone);
    } else {
      out.bondAp = 0;
      out.bondDone = {};
      if (typeof raw.power === 'number' && isFinite(raw.power)) {
        out.power = clamp(Math.floor(raw.power), 0, pMax);
      } else {
        out.power = pMax;
      }
    }
    out.bonds = cloneBonds(raw.bonds);

    out.alert = ALERT_LEVELS.indexOf(raw.alert) >= 0 ? raw.alert : 'low';
    out.compared = !!raw.compared;
    out.redStringLinked = out.compared && !!raw.redStringLinked;
    out.tacticId = (out.redStringLinked && typeof raw.tacticId === 'string' && dd.tactics && Object.prototype.hasOwnProperty.call(dd.tactics, raw.tacticId))
      ? raw.tacticId
      : null;
    out.done = cloneDone(raw.done);
    out.clues = uniqFilter(raw.clues);
    out.memories = uniqFilter(raw.memories);

    if (raw.memoryNotes && typeof raw.memoryNotes === 'object' && !Array.isArray(raw.memoryNotes)) {
      Object.keys(raw.memoryNotes).forEach(function (k) {
        var mn = raw.memoryNotes[k];
        if (typeof k === 'string' && k && mn && typeof mn === 'object') {
          out.memoryNotes[k] = {
            label: typeof mn.label === 'string' ? mn.label : '',
            desc: typeof mn.desc === 'string' ? mn.desc : '',
          };
        }
      });
    }

    if (raw.flags && typeof raw.flags === 'object' && !Array.isArray(raw.flags)) {
      Object.keys(raw.flags).forEach(function (k) {
        var v = raw.flags[k];
        if (typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') out.flags[k] = v;
      });
    }
    if (raw.relationships && typeof raw.relationships === 'object' && !Array.isArray(raw.relationships)) {
      Object.keys(raw.relationships).forEach(function (k) {
        if (typeof raw.relationships[k] === 'string') out.relationships[k] = raw.relationships[k];
      });
    }
    var deck = uniqFilter(raw.deck, validCardId);
    if (deck.length) out.deck = deck;

    if (raw.cardNotes && typeof raw.cardNotes === 'object' && !Array.isArray(raw.cardNotes)) {
      Object.keys(raw.cardNotes).forEach(function (k) {
        var cn = raw.cardNotes[k];
        if (validCardId(k) && cn && typeof cn === 'object') {
          out.cardNotes[k] = {
            source: typeof cn.source === 'string' ? cn.source : '',
            note: typeof cn.note === 'string' ? cn.note : '',
          };
        }
      });
    }

    if (raw.beliefStates && typeof raw.beliefStates === 'object' && !Array.isArray(raw.beliefStates)) {
      Object.keys(raw.beliefStates).forEach(function (k) {
        var bv = raw.beliefStates[k];
        if (validBeliefId(k) && BELIEF_STATES.indexOf(bv) >= 0) out.beliefStates[k] = bv;
      });
    }

    var beliefs = uniqFilter(raw.beliefs, function (id) {
      return validBeliefId(id) && out.beliefStates[id] !== 'broken';
    }, 2);
    if (beliefs.length) {
      out.beliefs = beliefs;
    } else {
      out.beliefs = out.beliefs.filter(function (id) { return out.beliefStates[id] !== 'broken'; });
      if (!out.beliefs.length) {
        var fb = firstNonBrokenBelief(out.beliefStates);
        if (fb) out.beliefs = [fb];
      }
    }

    var unlocked = uniqFilter(raw.unlockedFactions, validFactionId);
    if (validFactionId(out.faction) && unlocked.indexOf(out.faction) < 0) unlocked.unshift(out.faction);
    out.unlockedFactions = unlocked.length ? unlocked : [out.faction];

    if (raw.outcomes && typeof raw.outcomes === 'object' && !Array.isArray(raw.outcomes)) {
      Object.keys(raw.outcomes).forEach(function (k) {
        var v = raw.outcomes[k];
        if ((v === 'S' || v === 'B' || v === 'C') && /^\d+$/.test(k)) out.outcomes[k] = v;
      });
    }
    return out;
  }

  function getDayDef(state) {
    var s = normalize(state);
    if (s.completed) return null;
    return dayDefFor(missionOf(s.faction), s.day);
  }

  function markCompared(state) {
    var s = normalize(state);
    var dd = getDayDef(s);
    if (!dd) return { ok: false, reason: 'completed', state: s };
    if (s.phase === 'offduty') return { ok: false, reason: 'in-offduty', state: s };
    var next = cloneState(s);
    next.compared = true;
    if (dd.clue && dd.clue.id && next.clues.indexOf(dd.clue.id) < 0) next.clues.push(dd.clue.id);
    return { ok: true, state: next };
  }

  function linkRedString(state) {
    var s = normalize(state);
    var dd = getDayDef(s);
    if (!dd) return { ok: false, reason: 'completed', state: s };
    if (s.phase === 'offduty') return { ok: false, reason: 'in-offduty', state: s };
    if (!s.compared) return { ok: false, reason: 'need-compare', state: s };
    var next = cloneState(s);
    next.redStringLinked = true;
    return { ok: true, state: next };
  }

  function pickTactic(state, tacticId) {
    var s = normalize(state);
    var dd = getDayDef(s);
    if (!dd) return { ok: false, reason: 'completed', state: s };
    if (s.phase === 'offduty') return { ok: false, reason: 'in-offduty', state: s };
    if (!s.redStringLinked) return { ok: false, reason: 'need-red-string', state: s };
    if (!dd.tactics || !Object.prototype.hasOwnProperty.call(dd.tactics, tacticId)) {
      return { ok: false, reason: 'bad-tactic', state: s };
    }
    var next = cloneState(s);
    next.tacticId = tacticId;
    return { ok: true, state: next };
  }

  function getBeliefState(state, beliefId) {
    var s = normalize(state);
    if (!validBeliefId(beliefId)) return null;
    return s.beliefStates[beliefId] || 'linked';
  }

  function pickBeliefs(state, ids) {
    var s = normalize(state);
    var rawValid = uniqFilter(ids, validBeliefId);
    var brokenIds = rawValid.filter(function (id) { return s.beliefStates[id] === 'broken'; });
    if (brokenIds.length) {
      return { ok: false, reason: 'belief-broken', brokenIds: brokenIds, state: s };
    }
    var list = rawValid.slice(0, 2);
    if (!list.length) return { ok: false, reason: 'need-belief', state: s };
    var next = cloneState(s);
    next.beliefs = list;
    return { ok: true, state: next };
  }

  function reconnectBelief(state, beliefId) {
    var s = normalize(state);
    if (!validBeliefId(beliefId)) return { ok: false, reason: 'bad-belief', state: s };
    var cur = s.beliefStates[beliefId] || 'linked';
    if (cur === 'linked') return { ok: false, reason: 'already-linked', state: s };
    var next = cloneState(s);
    next.beliefStates[beliefId] = 'linked';
    next.flags['reconnected:' + beliefId] = true;
    return { ok: true, state: next, beliefId: beliefId, from: cur, to: 'linked' };
  }

  function checkPrep(state, actionId, opts) {
    var s = normalize(state);
    var dd = getDayDef(s);
    if (!dd) return { ok: false, reason: 'completed', state: s };
    if (s.phase === 'offduty') return { ok: false, reason: 'in-offduty', state: s };
    var act = dd.actions && Object.prototype.hasOwnProperty.call(dd.actions, actionId) ? dd.actions[actionId] : null;
    if (!act) return { ok: false, reason: 'bad-action', state: s };
    if (s.done[actionId]) return { ok: false, reason: 'already-done', state: s };
    var cost = act.cost == null ? 1 : act.cost;
    if (s.power < cost) return { ok: false, reason: 'no-power', state: s };
    var reserve = !(opts && opts.allowZeroPower);
    if (reserve && (s.power - cost < 1)) return { ok: false, reason: 'reserve-for-strike', state: s };
    return { ok: true, state: s, act: act, cost: cost };
  }

  function canPerformPrep(state, actionId, opts) {
    var chk = checkPrep(state, actionId, opts);
    return { ok: chk.ok, reason: chk.reason || null, cost: chk.cost || 0 };
  }

  function performPrep(state, actionId, opts) {
    var chk = checkPrep(state, actionId, opts);
    if (!chk.ok) return { ok: false, reason: chk.reason, state: chk.state };
    var s = chk.state;
    var act = chk.act;
    var cost = chk.cost;

    var next = cloneState(s);
    next.power -= cost;
    next.done[actionId] = true;

    var unlockedCard = null;
    if (act.unlockCard && act.unlockCard.id && validCardId(act.unlockCard.id)) {
      var cid = act.unlockCard.id;
      if (next.deck.indexOf(cid) < 0) next.deck.push(cid);
      next.cardNotes[cid] = {
        source: act.unlockCard.source || '',
        note: act.unlockCard.note || '',
      };
      unlockedCard = { id: cid, source: next.cardNotes[cid].source, note: next.cardNotes[cid].note };
    }
    if (act.relationship && typeof act.relationship === 'object') {
      Object.keys(act.relationship).forEach(function (k) {
        next.relationships[k] = act.relationship[k];
      });
    }
    if (act.unlockFlag) next.flags[act.unlockFlag] = true;

    var reconnectedBelief = null;
    if (act.reconnectBelief) {
      var bKeys = Object.keys(next.beliefStates);
      for (var bi = 0; bi < bKeys.length; bi++) {
        var bid = bKeys[bi];
        if (next.beliefStates[bid] === 'broken' || next.beliefStates[bid] === 'shaken') {
          var prevBs = next.beliefStates[bid];
          next.beliefStates[bid] = 'linked';
          next.flags['reconnected:' + bid] = true;
          reconnectedBelief = { id: bid, from: prevBs, to: 'linked' };
          break;
        }
      }
    }

    var retPrep = { ok: true, state: next };
    if (unlockedCard) retPrep.unlockedCard = unlockedCard;
    if (reconnectedBelief) retPrep.reconnectedBelief = reconnectedBelief;
    return retPrep;
  }

  function strikeCheck(state) {
    var s = normalize(state);
    if (s.completed) return { ok: false, reason: 'completed', sparePower: 0, remainingPrep: [] };
    if (s.phase === 'offduty') return { ok: false, reason: 'in-offduty', sparePower: 0, remainingPrep: [] };
    var dd = getDayDef(s);
    if (!dd) return { ok: false, reason: 'no-day', sparePower: 0, remainingPrep: [] };
    var remainingPrep = [];
    if (dd.actions) {
      Object.keys(dd.actions).forEach(function (k) {
        if (!s.done[k]) remainingPrep.push({ id: k, label: dd.actions[k].label || k });
      });
    }
    if (!s.compared) return { ok: false, reason: 'need-compare', sparePower: 0, remainingPrep: remainingPrep };
    if (s.power < 1) return { ok: false, reason: 'no-power', sparePower: 0, remainingPrep: remainingPrep };
    return { ok: true, sparePower: Math.max(0, s.power - 1), remainingPrep: remainingPrep };
  }

  function mergeTalent(dst, src) {
    if (!src || typeof src !== 'object') return;
    Object.keys(src).forEach(function (k) {
      var v = src[k];
      if (typeof v === 'boolean') {
        if (v) dst[k] = true;
      } else if (typeof v === 'number' && isFinite(v) && v !== 0) {
        dst[k] = (dst[k] || 0) + v;
      }
    });
  }

  function buildMatchParams(state, opts) {
    opts = opts || {};
    var s = normalize(state);
    var dd = getDayDef(s);
    if (!dd) return null;

    var tacticKey = (s.tacticId && dd.tactics && dd.tactics[s.tacticId]) ? s.tacticId : 'A';
    var tactic = (dd.tactics && dd.tactics[tacticKey]) || {};
    var novaLevel = opts.novaLevel || dd.novaLevel || 'normal';

    var energyBonus = tactic.energyBonus || 0;
    var rhythmWinBonusMs = tactic.rhythmWinBonusMs || 0;
    var aiSkillDelta = tactic.aiSkillDelta || 0;
    var aiCastMult = tactic.aiCastMult != null ? tactic.aiCastMult : 1;
    var novaOnBeatDelta = tactic.novaOnBeatDelta || 0;
    var talent = {};
    mergeTalent(talent, tactic.talent);

    if (dd.actions) {
      Object.keys(dd.actions).forEach(function (k) {
        if (!s.done[k]) return;
        var act = dd.actions[k];
        if (!act) return;
        if (act.energyBonus) energyBonus += act.energyBonus;
        if (act.rhythmWinBonusMs) rhythmWinBonusMs += act.rhythmWinBonusMs;
        if (act.aiSkillDelta) aiSkillDelta += act.aiSkillDelta;
        if (act.aiCastMult != null) aiCastMult *= act.aiCastMult;
        if (act.novaOnBeatDelta) novaOnBeatDelta += act.novaOnBeatDelta;
        mergeTalent(talent, act.talent);
        if (tacticKey === 'C' && act.synergyWithC) mergeTalent(talent, act.synergyWithC);
      });
    }

    // 休班羈絆實戰支援（線人熱度／感情線／雙線加成；無羈絆時為 0，不影響既有重播與測試）
    var bondEnergy = 0;
    var bondWinMs = 0;
    var warmInf = [];
    var romNpcs = [];
    var syn = getRomanceSynergy(s, 2);
    Object.keys(s.bonds || {}).forEach(function (npcId) {
      var b = s.bonds[npcId];
      if (!b) return;
      if (b.type === 'informant' && b.level >= 2 && !b.cooled) {
        bondEnergy += 6;
        mergeTalent(talent, { controlResistPct: 0.10 });
        warmInf.push(npcId);
      } else if (b.type === 'romance' && b.level >= 2) {
        bondWinMs += 8;
        romNpcs.push(npcId);
      }
    });
    if (syn.active) {
      bondEnergy += 10;
      mergeTalent(talent, { comboGuard: true });
    }
    energyBonus += bondEnergy;
    rhythmWinBonusMs += bondWinMs;

    var baseNp = BA.novaProfile ? BA.novaProfile(novaLevel) : {
      skill: 0.36, castChance: 0.25, harmChance: 0.3, delayMin: 0.35, delayMax: 0.70, laneGapMs: 1250, maxEmptyMs: 1750, hushSlip: 0.2,
    };
    var ai = {
      skill: clamp(baseNp.skill + aiSkillDelta, 0.05, 0.95),
      castChance: clamp(baseNp.castChance * aiCastMult, 0, 1),
      harmChance: baseNp.harmChance,
      delayMin: baseNp.delayMin,
      delayMax: baseNp.delayMax,
      laneGapMs: baseNp.laneGapMs,
      maxEmptyMs: baseNp.maxEmptyMs,
      hushSlip: baseNp.hushSlip,
    };

    var rhythm = null;
    if (BA.rhythmInit) {
      var baseR = BA.rhythmInit(novaLevel);
      rhythm = cloneObj(baseR);
      rhythm.winMs = clamp(Math.round(baseR.winMs + rhythmWinBonusMs), 80, 260);
      rhythm.novaOnBeat = clamp(baseR.novaOnBeat + novaOnBeatDelta, 0, 0.95);
      if (opts.seed != null && BA.rhythmOrderSeed) rhythm.order = BA.rhythmOrderSeed(opts.seed);
    }

    var hasTalent = Object.keys(talent).length > 0;
    // 故事模式不疊加自由模式 profile.talents，僅吃桌面轉譯出的 growth.talent
    var growth = hasTalent ? { energyMax: 0, energyRegenPct: 0, startEnergy: 0, talent: talent } : null;
    var energy = Math.min(100, 40 + energyBonus);

    var loadout;
    if (Array.isArray(opts.loadout)) {
      loadout = uniqFilter(opts.loadout, validCardId, 3);
    } else {
      var actives = s.deck.filter(function (id) { return !isPassiveCard(id); });
      loadout = (actives.length ? actives : s.deck).slice(0, 3);
    }

    var activeBeliefs = s.beliefs.filter(function (id) { return s.beliefStates[id] !== 'broken'; }).slice(0, 2);

    return {
      chartId: opts.chartId !== undefined ? opts.chartId : dd.chartId,
      novaLevel: novaLevel,
      energy: energy,
      ai: ai,
      rhythm: rhythm,
      growth: growth,
      loadout: loadout,
      pets: activeBeliefs,
      meta: {
        story: true,
        faction: s.faction,
        day: s.day,
        dayId: dd.id,
        tacticId: tacticKey,
        alert: s.alert,
        beliefStates: cloneObj(s.beliefStates),
        flags: cloneObj(s.flags),
        done: cloneDone(s.done),
        bondSupport: {
          energyBonus: bondEnergy,
          rhythmWinBonusMs: bondWinMs,
          synergyActive: syn.active,
          warmInformants: warmInf,
          romanceNpcs: romNpcs,
        },
      },
    };
  }

  function gradeMatchResult(res) {
    res = res || {};
    var score = typeof res.score === 'number' && isFinite(res.score) ? res.score : 0;
    var goalScore = typeof res.goalScore === 'number' && isFinite(res.goalScore) && res.goalScore > 0 ? res.goalScore : 2600;
    if (res.win || score >= goalScore) return 'S';
    if (score >= Math.round(goalScore * 0.65)) return 'B';
    return 'C';
  }

  function calcBondAp(dayDef, outcome) {
    var base = (dayDef && typeof dayDef.bondApBase === 'number' && isFinite(dayDef.bondApBase))
      ? clamp(Math.floor(dayDef.bondApBase), 1, 3)
      : 2;
    var cap = (dayDef && typeof dayDef.bondApCap === 'number' && isFinite(dayDef.bondApCap))
      ? clamp(Math.floor(dayDef.bondApCap), 1, 3)
      : 3;
    var sBonus = (dayDef && typeof dayDef.sRankBonusBondAp === 'number' && isFinite(dayDef.sRankBonusBondAp))
      ? Math.max(0, Math.floor(dayDef.sRankBonusBondAp))
      : 1;
    var bonus = outcome === 'S' ? sBonus : 0;
    var total = clamp(base + bonus, 1, cap);
    return { base: base, bonus: bonus, cap: cap, total: total };
  }

  function getBondCost(state, npcId, baseCost) {
    var s = normalize(state);
    var c = baseCost == null ? 1 : Math.max(0, Math.floor(baseCost));
    if (npcId && s.bonds[npcId] && s.bonds[npcId].cooled) return Math.max(2, c + 1);
    return c;
  }

  function applyInformantCooling(next) {
    var cooledBonds = [];
    Object.keys(next.bonds).forEach(function (npcId) {
      var b = next.bonds[npcId];
      if (b && b.type === 'informant' && b.lastContactDay > 0 && (next.day - b.lastContactDay) > (b.graceDays || 2)) {
        if (!b.cooled) {
          b.cooled = true;
          cooledBonds.push(npcId);
        }
      }
    });
    return cooledBonds;
  }

  function resolveStrike(state, outcome, opts) {
    opts = opts || {};
    var s = normalize(state);
    var chk = strikeCheck(s);
    if (!chk.ok) return { ok: false, reason: chk.reason, state: s };
    if (outcome !== 'S' && outcome !== 'B' && outcome !== 'C') {
      return { ok: false, reason: 'bad-outcome', state: s };
    }

    var m = missionOf(s.faction);
    var dd = getDayDef(s);
    var tacticKey = (s.tacticId && dd.tactics && dd.tactics[s.tacticId]) ? s.tacticId : 'A';
    var tactic = (dd.tactics && dd.tactics[tacticKey]) || {};

    var alertProtect = tactic.alertProtect || 0;
    var forceAlertUp = tactic.forceAlertUp || 0;
    if (dd.actions) {
      Object.keys(dd.actions).forEach(function (k) {
        if (s.done[k] && dd.actions[k] && dd.actions[k].alertProtect) alertProtect += dd.actions[k].alertProtect;
      });
    }

    var idx = ALERT_LEVELS.indexOf(s.alert);
    if (idx < 0) idx = 0;
    var nextIdx = idx;
    if (forceAlertUp > 0) nextIdx = clamp(nextIdx + forceAlertUp, 0, ALERT_LEVELS.length - 1);
    if (outcome === 'B' && alertProtect <= 0) nextIdx = clamp(nextIdx + 1, 0, ALERT_LEVELS.length - 1);
    if (outcome === 'C') nextIdx = clamp(Math.max(ALERT_LEVELS.indexOf('mid'), nextIdx + 1), 0, ALERT_LEVELS.length - 1);

    var next = cloneState(s);
    next.alert = ALERT_LEVELS[nextIdx];
    next.outcomes[String(s.day)] = outcome;

    if ((outcome !== 'C' || tactic.extraClueAlways) && tactic.extraClue && tactic.extraClue.id) {
      if (next.clues.indexOf(tactic.extraClue.id) < 0) next.clues.push(tactic.extraClue.id);
      next.flags[tactic.extraClue.id] = true;
    }

    var resUnlockedCard = null;
    var resMemoryAdded = null;
    var newlyUnlockedFactions = [];
    var resBeliefChange = null;

    if (dd.onResolve && typeof dd.onResolve === 'object') {
      var or = dd.onResolve;
      if (or.unlockCard && or.unlockCard.id && validCardId(or.unlockCard.id)) {
        var cid = or.unlockCard.id;
        if (next.deck.indexOf(cid) < 0) next.deck.push(cid);
        next.cardNotes[cid] = {
          source: or.unlockCard.source || '',
          note: or.unlockCard.note || '',
        };
        resUnlockedCard = { id: cid, source: next.cardNotes[cid].source, note: next.cardNotes[cid].note };
      }

      if (or.memory && or.memory.id) {
        var mem = or.memory;
        if (next.memories.indexOf(mem.id) < 0) next.memories.push(mem.id);
        next.memoryNotes[mem.id] = {
          label: mem.label || mem.id,
          desc: mem.desc || '',
        };
        resMemoryAdded = { id: mem.id, label: next.memoryNotes[mem.id].label, desc: next.memoryNotes[mem.id].desc };
      }

      if (Array.isArray(or.unlockFactions)) {
        or.unlockFactions.forEach(function (fid) {
          if (validFactionId(fid) && next.unlockedFactions.indexOf(fid) < 0) {
            next.unlockedFactions.push(fid);
            newlyUnlockedFactions.push(fid);
          }
        });
      }

      if (or.beliefImpact && typeof or.beliefImpact === 'object') {
        var bi = or.beliefImpact;
        var isProtected = !!(bi.protectFlag && next.flags[bi.protectFlag]);
        if (outcome === 'S' && bi.routeCProtectsS && tacticKey === 'C') isProtected = true;
        var branchKey = isProtected ? 'protected' : 'unprotected';
        var spec = bi.outcomes && bi.outcomes[outcome] && bi.outcomes[outcome][branchKey];
        if (spec) {
          if (spec.relationships && typeof spec.relationships === 'object') {
            Object.keys(spec.relationships).forEach(function (k) {
              next.relationships[k] = spec.relationships[k];
            });
          }
          if (spec.flags && typeof spec.flags === 'object') {
            Object.keys(spec.flags).forEach(function (k) {
              next.flags[k] = spec.flags[k];
            });
          }
          var targetId = (bi.preferredTarget && next.beliefs.indexOf(bi.preferredTarget) >= 0)
            ? bi.preferredTarget
            : (next.beliefs[0] || null);
          if (spec.beliefEffect === 'reinforce') {
            if (bi.preferredTarget && next.beliefs.indexOf(bi.preferredTarget) >= 0) {
              next.flags['belief-reinforced:' + bi.preferredTarget] = true;
            }
          } else if (spec.beliefEffect === 'shaken') {
            if (targetId) {
              var prevS = next.beliefStates[targetId] || 'linked';
              if (prevS === 'linked') {
                next.beliefStates[targetId] = 'shaken';
                resBeliefChange = { beliefId: targetId, from: prevS, to: 'shaken', removedFromActive: false };
              }
            }
          } else if (spec.beliefEffect === 'broken') {
            if (targetId) {
              var prevB = next.beliefStates[targetId] || 'linked';
              next.beliefStates[targetId] = 'broken';
              next.beliefs = next.beliefs.filter(function (id) { return id !== targetId; });
              if (!next.beliefs.length) {
                var fbId = firstNonBrokenBelief(next.beliefStates, bi.fallbackBelief);
                if (fbId) next.beliefs = [fbId];
              }
              resBeliefChange = { beliefId: targetId, from: prevB, to: 'broken', removedFromActive: true };
            }
          }
        }
      }
    }

    var nextDef = dayDefFor(m, s.day + 1);
    var outDef = dd.outcomes && dd.outcomes[outcome];
    var hook = outDef ? (outDef.morningNote || outDef.nextHook || '') : '';
    var shouldEnterOffDuty = !opts.skipOffDuty && !!(opts.enterOffDuty || (dd.offDuty && typeof dd.offDuty === 'object' && Object.keys(dd.offDuty).length > 0));

    var ret = {
      ok: true,
      state: next,
      outcome: outcome,
      nextDay: nextDef ? nextDef.day : null,
      hook: hook,
    };
    // 警戒有變時說明原因（試玩回報：選低風險路線仍升警戒卻不知道為什麼）；只回傳給畫面，不寫進存檔
    if (nextIdx !== idx) {
      var why = outcome === 'C' ? '行動失敗（突圍撤離）會讓警戒至少升到「中」，與路線無關'
        : forceAlertUp > 0 ? '這條路線本身動靜大，警戒必升'
        : '勉強過關留下痕跡；路線或籌備有「掩護」才能壓住';
      ret.alertNote = '警戒 ' + ALERT_LABELS[ALERT_LEVELS[idx]] + ' → ' + ALERT_LABELS[ALERT_LEVELS[nextIdx]] + '：' + why + '。';
    }

    if (shouldEnterOffDuty) {
      var granted = calcBondAp(dd, outcome);
      next.phase = 'offduty';
      next.power = 0;
      next.bondAp = granted.total;
      next.bondDone = {};
      ret.phase = 'offduty';
      ret.bondAp = granted.total;
      ret.bondApDetail = granted;
    } else if (nextDef) {
      next.day = nextDef.day;
      next.phase = 'duty';
      next.power = nextDef.powerMax || 3; // 不論 S / B / C，隔天皆恢復完整夜班時段
      next.bondAp = 0;
      next.bondDone = {};
      next.compared = false;
      next.redStringLinked = false;
      next.tacticId = null;
      next.done = cloneDone(null);
      applyInformantCooling(next);
    } else {
      next.completed = true;
      next.phase = 'duty';
      next.power = 0;
      next.bondAp = 0;
      next.bondDone = {};
    }

    if (resUnlockedCard) ret.unlockedCard = resUnlockedCard;
    if (resMemoryAdded) ret.memoryAdded = resMemoryAdded;
    if (newlyUnlockedFactions.length) ret.unlockedFactions = newlyUnlockedFactions;
    if (resBeliefChange) ret.beliefChange = resBeliefChange;
    return ret;
  }

  function performOffDuty(state, actionId, actionSpec) {
    var s = normalize(state);
    if (s.completed) return { ok: false, reason: 'completed', state: s };
    if (s.phase !== 'offduty') return { ok: false, reason: 'not-offduty', state: s };
    var dd = getDayDef(s);
    var act = (dd && dd.offDuty && Object.prototype.hasOwnProperty.call(dd.offDuty, actionId))
      ? dd.offDuty[actionId]
      : (actionSpec && typeof actionSpec === 'object' ? actionSpec : null);
    if (!act) return { ok: false, reason: 'bad-action', state: s };
    if (s.bondDone[actionId]) return { ok: false, reason: 'already-done', state: s };

    var npcId = typeof act.npcId === 'string' && act.npcId ? act.npcId : null;
    var baseCost = act.cost == null ? 1 : Math.max(0, Math.floor(act.cost));
    var wasCooled = !!(npcId && s.bonds[npcId] && s.bonds[npcId].cooled);
    var cost = wasCooled
      ? (act.recoverCost != null ? Math.max(0, Math.floor(act.recoverCost)) : Math.max(2, baseCost + 1))
      : baseCost;
    if (s.bondAp < cost) return { ok: false, reason: 'no-bond-ap', cost: cost, state: s };

    var next = cloneState(s);
    next.bondAp -= cost;
    next.bondDone[actionId] = true;

    var bondChange = null;
    if (npcId) {
      if (!next.bonds[npcId]) {
        next.bonds[npcId] = {
          level: 0,
          lastContactDay: 0,
          cooled: false,
          type: BOND_TYPES.indexOf(act.bondType) >= 0 ? act.bondType : 'informant',
          graceDays: typeof act.graceDays === 'number' && isFinite(act.graceDays) && act.graceDays > 0 ? Math.floor(act.graceDays) : 2,
        };
      }
      var fromLevel = next.bonds[npcId].level;
      var delta = act.levelDelta == null ? 1 : Math.floor(act.levelDelta);
      next.bonds[npcId].level = clamp(fromLevel + delta, 0, 99);
      next.bonds[npcId].lastContactDay = s.day;
      next.bonds[npcId].cooled = false;
      bondChange = {
        npcId: npcId,
        fromLevel: fromLevel,
        toLevel: next.bonds[npcId].level,
        recoveredFromCooling: wasCooled,
      };
    }

    if (act.relationship && typeof act.relationship === 'object') {
      Object.keys(act.relationship).forEach(function (k) {
        next.relationships[k] = act.relationship[k];
      });
    }
    if (act.unlockFlag) next.flags[act.unlockFlag] = true;
    if (act.secretClue) {
      if (next.clues.indexOf(act.secretClue) < 0) next.clues.push(act.secretClue);
      next.flags[act.secretClue] = true;
    }

    var unlockedCard = null;
    if (act.unlockCard && act.unlockCard.id && validCardId(act.unlockCard.id)) {
      var cid = act.unlockCard.id;
      if (next.deck.indexOf(cid) < 0) next.deck.push(cid);
      next.cardNotes[cid] = {
        source: act.unlockCard.source || '',
        note: act.unlockCard.note || '',
      };
      unlockedCard = { id: cid, source: next.cardNotes[cid].source, note: next.cardNotes[cid].note };
    }

    var ret = { ok: true, state: next, cost: cost };
    if (bondChange) ret.bondChange = bondChange;
    if (unlockedCard) ret.unlockedCard = unlockedCard;
    if (act.unlockFlag) ret.unlockedFlag = act.unlockFlag;
    return ret;
  }

  function endOffDuty(state) {
    var s = normalize(state);
    if (s.completed) return { ok: false, reason: 'completed', state: s };
    if (s.phase !== 'offduty') return { ok: false, reason: 'not-offduty', state: s };
    var m = missionOf(s.faction);
    var nextDef = dayDefFor(m, s.day + 1);
    var next = cloneState(s);
    var cooledBonds = [];

    if (nextDef) {
      next.day = nextDef.day;
      next.phase = 'duty';
      next.power = nextDef.powerMax || 3;
      next.bondAp = 0;
      next.bondDone = {};
      next.compared = false;
      next.redStringLinked = false;
      next.tacticId = null;
      next.done = cloneDone(null);
      cooledBonds = applyInformantCooling(next);
    } else {
      next.completed = true;
      next.phase = 'duty';
      next.power = 0;
      next.bondAp = 0;
      next.bondDone = {};
    }

    return {
      ok: true,
      state: next,
      nextDay: nextDef ? nextDef.day : null,
      cooledBonds: cooledBonds,
      completed: next.completed,
    };
  }

  function getRomanceSynergy(state, minLevel) {
    var s = normalize(state);
    var req = (typeof minLevel === 'number' && isFinite(minLevel)) ? Math.max(1, Math.floor(minLevel)) : 2;
    var npcs = [];
    Object.keys(s.bonds).forEach(function (npcId) {
      var b = s.bonds[npcId];
      if (b && b.type === 'romance' && b.level >= req) npcs.push(npcId);
    });
    return { active: npcs.length >= 2, count: npcs.length, npcs: npcs };
  }

  function buildFinaleEpilogue(state) {
    var s = normalize(state);
    var syn = getRomanceSynergy(s, 2);
    var romanceLines = [];
    var informantLines = [];
    var synergyLine = null;
    var secretLine = null;

    if (s.faction === 'ring') {
      if (s.bonds.suhe && s.bonds.suhe.level >= 2) {
        romanceLines.push('蘇禾在 7 號醫療艙替你留了兩杯熱可可與備用抑制劑——永夜裡至少還有一盞燈替你亮著。');
      }
      if (s.bonds.shenlan && s.bonds.shenlan.level >= 2) {
        romanceLines.push('沈嵐在觀測窗前把那張標記北港微光的底片收進你的口袋：「等輪值結束，一起回地面看真正的白天。」');
      }
      if (syn.active) {
        synergyLine = '★ 雙線群像尾聲（蘇禾 × 沈嵐）：醫療艙與觀測廊在封鎖夜裡悄悄接通——沈嵐報來軌道熱源、蘇禾打開無塵通道，兩人成了第 7 區段彼此不肯麻木的證明。';
      }
      if (s.bonds.barfriend) {
        informantLines.push(s.bonds.barfriend.cooled
          ? '陳烈（永夜酒吧老友）因多日失聯與排斥反應變得沉默，只把空酒杯留在吧台角落。'
          : '陳烈舉起黑鋼酒壺笑著替你擋下風聲：「只要第 7 區段還在轉，老地方就永遠留一張凳子給你。」');
      }
      var ringSecrets = s.clues.filter(function (c) { return c.indexOf('ring-secret-') === 0; });
      if (ringSecrets.length >= 2) {
        secretLine = '暗線拼圖（已收束 ' + ringSecrets.length + ' 條）：示波器上的死寂月球與北港 12 毫秒同步延遲互相呼應——有人在地球另一端正盯著同一條時間線。';
      }
      return { romanceLines: romanceLines, synergyLine: synergyLine, informantLines: informantLines, secretLine: secretLine, secretCount: ringSecrets.length };
    }

    if (s.faction === 'moon') {
      if (s.bonds.qingcheng && s.bonds.qingcheng.level >= 2) {
        romanceLines.push('清澄把那只玻璃罩水晶百合標本盒放在你的窗台——冷白穹頂裡至少還有一株不肯照報表枯萎的光。');
      }
      if (s.bonds.baiyan && s.bonds.baiyan.level >= 2) {
        romanceLines.push('白硯在檔案長廊替你留下一枚無字黃銅砝碼：「每一克糧水的重量，以後由我們兩個人一起看著。」');
      }
      if (syn.active) {
        synergyLine = '★ 雙線群像尾聲（清澄 × 白硯）：北極溫室的霧氣與檔案室的空白頁暗格在靜默穹頂裡連成一條微光——一個守住活體新芽、一個守住真實帳本。';
      }
      if (s.bonds.qinshen) {
        informantLines.push(s.bonds.qinshen.cooled
          ? '秦審因多日失聯收起了審查板，只遠遠在石膏柱廊邊點了點頭，讓你自己多保重。'
          : '秦審在石膏柱廊盡頭把最後一枚未上鎖的合規火漆印留給你：「下次輪值，記得常來柱廊走走。」');
      }
      var moonSecrets = s.clues.filter(function (c) { return c.indexOf('moon-secret-') === 0; });
      if (moonSecrets.length >= 2) {
        secretLine = '暗線拼圖（已收束 ' + moonSecrets.length + ' 條）：三週零誤差殘差、前任管帳員之謎與背面 0.00 Hz 靜默時刻拼成同一本真相帳——三條時間線在最底行對上了數。';
      }
      return { romanceLines: romanceLines, synergyLine: synergyLine, informantLines: informantLines, secretLine: secretLine, secretCount: moonSecrets.length };
    }

    if (s.bonds.xiaoman && s.bonds.xiaoman.level >= 2) {
      romanceLines.push('小滿把那束冬麥穗別在你的外套領口，在北港黎明的海風裡握緊你的手：「至少今天的風是暖的。」');
    }
    if (s.bonds.linwei && s.bonds.linwei.level >= 2) {
      romanceLines.push('林微在頂樓鐵皮屋把第一段沒有雜訊的音樂送上全港空氣，朝你晃了晃那卷雙面錄音帶。');
    }
    if (syn.active) {
      synergyLine = '★ 雙線群像尾聲（小滿 × 林微）：停電夜裡林微用地下電台替北區農戶播報預警，小滿則提著熱薑湯爬上頂樓播音室——兩道微光在北港黎明並肩亮起。';
    }
    if (s.bonds.laozhou) {
      informantLines.push(s.bonds.laozhou.cooled
        ? '老周因多日未聯絡而收起了舊風控表，只遠遠點頭示意你自己保重。'
        : '老周在港邊早點攤替你留了一杯熱茶：「這一次，我們沒有讓他們安靜地把這頁翻過去。」');
    }
    var earthSecrets = s.clues.filter(function (c) { return c.indexOf('secret-') === 0; });
    if (earthSecrets.length >= 2) {
      secretLine = '暗線拼圖（已收束 ' + earthSecrets.length + ' 條）：12 毫秒延遲、高軌家書中繼站與 04:30 時窗拼成一條看不見的線，將地下室與高空第 7 區段連在一起。';
    }
    return { romanceLines: romanceLines, synergyLine: synergyLine, informantLines: informantLines, secretLine: secretLine, secretCount: earthSecrets.length };
  }

  BA.story = {
    ALERT_LEVELS: ALERT_LEVELS.slice(),
    ALERT_LABELS: cloneObj(ALERT_LABELS),
    BELIEF_STATES: BELIEF_STATES.slice(),
    BELIEF_STATE_LABELS: cloneObj(BELIEF_STATE_LABELS),
    KNOWN_FACTIONS: KNOWN_FACTIONS.slice(),
    PHASES: PHASES.slice(),
    BOND_TYPES: BOND_TYPES.slice(),
    freshState: freshState,
    normalize: normalize,
    getDayDef: getDayDef,
    getBeliefState: getBeliefState,
    calcBondAp: calcBondAp,
    getBondCost: getBondCost,
    getRomanceSynergy: getRomanceSynergy,
    buildFinaleEpilogue: buildFinaleEpilogue,
    markCompared: markCompared,
    linkRedString: linkRedString,
    pickTactic: pickTactic,
    pickBeliefs: pickBeliefs,
    reconnectBelief: reconnectBelief,
    canPerformPrep: canPerformPrep,
    performPrep: performPrep,
    strikeCheck: strikeCheck,
    buildMatchParams: buildMatchParams,
    gradeMatchResult: gradeMatchResult,
    resolveStrike: resolveStrike,
    performOffDuty: performOffDuty,
    endOffDuty: endOffDuty,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA.story;
})(typeof globalThis !== 'undefined' ? globalThis : this);
