// W46 故事模式純邏輯狀態機＋開局參數轉譯層（src/missions/earth.js、src/story.js，涵蓋 Day 1–4）
// 驗證：Day 1–2 舊存檔正規化與 saveguard 相容、Day 1–4 狀態轉移與 S/B/C 動態承接、
//       記憶節點與信念動搖／斷線／重連、buildMatchParams 轉譯不改 cfgHash/CONFIG/RHYTHM_CFG、
//       全流程 Day 1→4 真實引擎＋無頭確定性重播一致。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
require('../src/config.js');
require('../src/pets.js');
require('../src/saveguard.js');
require('../src/chart.js');
require('../src/deal.js');
require('../src/judge.js');
require('../src/layers.js');
require('../src/rhythm.js');
require('../src/engine/schedule.js');
require('../src/engine/match.js');
require('../src/engine/novaAi.js');
require('../src/timesync.js');
require('../src/net.js');
require('../src/replay.js');
require('../charts/night.js');
require('../src/missions/earth.js');
require('../src/missions/ring.js');
require('../src/missions/moon.js');
require('../src/story.js');

const BA = globalThis.BA;
const S = BA.story;

test('舊存檔正規化與 saveguard 零衝突相容', () => {
  const sNull = S.normalize(null);
  const sEmpty = S.normalize({});
  assert.equal(sNull.faction, 'earth');
  assert.equal(sNull.day, 1);
  assert.equal(sNull.power, 3);
  assert.equal(sNull.alert, 'low');
  assert.deepEqual(sNull.unlockedFactions, ['earth']);
  assert.deepEqual(sNull.memories, []);
  assert.deepEqual(sNull.beliefStates, {});
  assert.deepEqual(sNull, sEmpty);

  // 壞欄位清洗：越界 day/power、無效 alert、未比對卻 redStringLinked、非法卡/信念/陣營 id、記憶/信念狀態清洗
  const dirty = S.normalize({
    faction: 'unknown',
    day: 99,
    power: -5,
    alert: 'panic',
    compared: false,
    redStringLinked: true,
    tacticId: 'Z',
    done: { radio: 1, objD: 0, extra: true },
    clues: ['C-01', '', 'C-01', 123],
    memories: ['that-night', '', 'that-night', 42],
    memoryNotes: { 'that-night': { label: '那天晚上', desc: 999 }, '': { label: 'bad' } },
    deck: ['NO_SUCH_CARD', 'FOG', 'FOG', 'OVERDRIVE'],
    beliefs: ['FAKE_PET', 'REND', 'LUME', 'SCORCH'],
    beliefStates: { FAKE_PET: 'broken', LUME: 'invalid', NOCT: 'shaken', SCORCH: 'broken' },
    unlockedFactions: ['mars', 'ring', 'ring'],
    outcomes: { 1: 'S', 2: 'BAD', x: 'S' },
  });
  assert.equal(dirty.faction, 'earth');
  assert.equal(dirty.day, 6);
  assert.equal(dirty.power, 0);
  assert.equal(dirty.alert, 'low');
  assert.equal(dirty.compared, false);
  assert.equal(dirty.redStringLinked, false);
  assert.equal(dirty.tacticId, null);
  assert.deepEqual(dirty.done, { radio: true, objD: false, crt: false });
  assert.deepEqual(dirty.clues, ['C-01']);
  assert.deepEqual(dirty.memories, ['that-night']);
  assert.deepEqual(dirty.memoryNotes, { 'that-night': { label: '那天晚上', desc: '' } });
  assert.deepEqual(dirty.deck, ['FOG', 'OVERDRIVE']);
  assert.deepEqual(dirty.beliefs, ['REND', 'LUME']);
  assert.deepEqual(dirty.beliefStates, { NOCT: 'shaken', SCORCH: 'broken' });
  assert.deepEqual(dirty.unlockedFactions, ['earth', 'ring']);
  assert.deepEqual(dirty.outcomes, { 1: 'S' });

  // 已斷線（broken）的信念不得殘留於出戰 beliefs，但仍保留在 beliefStates（紅筆劃線痕跡）
  const brokenStrip = S.normalize({
    beliefs: ['LUME', 'NOCT'],
    beliefStates: { LUME: 'broken', NOCT: 'broken' },
  });
  assert.equal(brokenStrip.beliefStates.LUME, 'broken');
  assert.equal(brokenStrip.beliefStates.NOCT, 'broken');
  assert.equal(brokenStrip.beliefs.includes('LUME'), false);
  assert.equal(brokenStrip.beliefs.includes('NOCT'), false);
  assert.equal(brokenStrip.beliefs.length, 1);

  // Day 1–2 舊格式存檔（無 memories／memoryNotes／beliefStates／unlockedFactions）：無痛補齊預設值
  const legacyD2Save = {
    v: 1,
    faction: 'earth',
    day: 2,
    power: 3,
    alert: 'warn',
    compared: false,
    redStringLinked: false,
    tacticId: null,
    done: { radio: false, objD: false, crt: false },
    clues: ['C-01'],
    flags: { 'azhe-hop-tip': true },
    relationships: { laozhou: '信賴上升' },
    deck: ['FORESIGHT', 'FOG', 'ABSORB'],
    cardNotes: {},
    beliefs: ['LUME', 'NOCT'],
    outcomes: { 1: 'B' },
    completed: false,
  };
  const upgraded = S.normalize(legacyD2Save);
  assert.equal(upgraded.day, 2);
  assert.equal(upgraded.completed, false);
  assert.deepEqual(upgraded.memories, []);
  assert.deepEqual(upgraded.memoryNotes, {});
  assert.deepEqual(upgraded.beliefStates, {});
  assert.deepEqual(upgraded.unlockedFactions, ['earth']);
  assert.deepEqual(upgraded.beliefs, ['LUME', 'NOCT']);

  // saveguard v2Checksum 只認既有 V2_FIELDS；profile 附帶 story 不影響簽章與 verifySave
  const prof = { coins: 120, wins: 3, owned: { FOG: 1 }, loadout: ['FOG'], cardLevels: {}, cardBranches: {} };
  const signed = Object.assign({}, prof, BA.saveguard.sign(prof));
  assert.equal(BA.saveguard.verifySave(signed).status, 'ok');
  const withStory = Object.assign({}, signed, { story: upgraded });
  assert.equal(BA.saveguard.v2Checksum(withStory), BA.saveguard.v2Checksum(signed));
  const v = BA.saveguard.verifySave(withStory);
  assert.equal(v.status, 'ok');
  assert.equal(v.tampered, false);
});

test('Day 1 狀態機：不可突變輸入、依序解鎖推理流程、籌備扣點與防重複／出擊檢查', () => {
  const s0 = S.freshState('earth');
  const snap0 = JSON.stringify(s0);

  // 未比對不能拉紅線、不能出擊
  assert.equal(S.linkRedString(s0).ok, false);
  assert.equal(S.linkRedString(s0).reason, 'need-compare');
  assert.equal(S.strikeCheck(s0).ok, false);
  assert.equal(S.strikeCheck(s0).reason, 'need-compare');

  // 0 格比對 → 0 格拉紅線 → 0 格選路線（power 維持 3）
  const r1 = S.markCompared(s0);
  assert.equal(r1.ok, true);
  assert.equal(JSON.stringify(s0), snap0, '原 state 不被突變');
  assert.equal(r1.state.power, 3);
  assert.ok(r1.state.clues.includes('C-01'));
  assert.equal(S.pickTactic(r1.state, 'A').reason, 'need-red-string');

  const r2 = S.linkRedString(r1.state);
  assert.equal(r2.ok, true);
  assert.equal(S.pickTactic(r2.state, 'X').reason, 'bad-tactic');
  const r3 = S.pickTactic(r2.state, 'C');
  assert.equal(r3.ok, true);
  assert.equal(r3.state.tacticId, 'C');
  assert.equal(r3.state.power, 3);

  // 籌備扣點與防重複
  const p1 = S.performPrep(r3.state, 'radio');
  assert.equal(p1.ok, true);
  assert.equal(p1.state.power, 2);
  assert.equal(p1.state.done.radio, true);
  assert.equal(S.performPrep(p1.state, 'radio').reason, 'already-done');

  const p2 = S.performPrep(p1.state, 'objD');
  assert.equal(p2.ok, true);
  assert.equal(p2.state.power, 1);
  assert.equal(p2.state.flags['laozhou-rule-table'], true);

  // 剩 1 格時出擊檢查可過（sparePower=0），再做 crt 則電力歸零擋出擊
  const chk1 = S.strikeCheck(p2.state);
  assert.equal(chk1.ok, true);
  assert.equal(chk1.sparePower, 0);
  assert.deepEqual(chk1.remainingPrep.map((x) => x.id), ['crt']);

  // 預設統一護欄：剩 1 格時阻擋執行第 3 項籌備以保留出擊精力
  const p3Guarded = S.performPrep(p2.state, 'crt');
  assert.equal(p3Guarded.ok, false);
  assert.equal(p3Guarded.reason, 'reserve-for-strike');
  assert.equal(p3Guarded.state.power, 1);
  assert.equal(S.canPerformPrep(p2.state, 'crt').reason, 'reserve-for-strike');

  // 明確傳入 allowZeroPower 時仍可測得電力歸零擋出擊
  const p3 = S.performPrep(p2.state, 'crt', { allowZeroPower: true });
  assert.equal(p3.ok, true);
  assert.equal(p3.state.power, 0);
  assert.equal(S.performPrep(p3.state, 'radio', { allowZeroPower: true }).reason, 'already-done');
  assert.equal(S.strikeCheck(p3.state).reason, 'no-power');

  // 滿 3 格出擊檢查 sparePower=2（供動態未完成提醒）
  const chkEarly = S.strikeCheck(r3.state);
  assert.equal(chkEarly.ok, true);
  assert.equal(chkEarly.sparePower, 2);
  assert.equal(chkEarly.remainingPrep.length, 3);
});

test('Day 1 → Day 2 的 S／B／C 承接與 Day 2 結束流轉', () => {
  function readyD1(tacticId, preps = []) {
    let st = S.freshState('earth');
    st = S.markCompared(st).state;
    st = S.linkRedString(st).state;
    st = S.pickTactic(st, tacticId).state;
    for (const a of preps) st = S.performPrep(st, a).state;
    return st;
  }

  // S + 路線 A：警戒維持低、進入 Day 2 回復滿 3 格
  const resS = S.resolveStrike(readyD1('A', ['radio']), 'S', { skipOffDuty: true });
  assert.equal(resS.ok, true);
  assert.equal(resS.nextDay, 2);
  assert.equal(resS.state.day, 2);
  assert.equal(resS.state.power, 3);
  assert.equal(resS.state.alert, 'low');
  assert.equal(resS.state.outcomes['1'], 'S');
  assert.equal(resS.state.compared, false);
  assert.equal(resS.state.tacticId, null);

  // B + 路線 A（有 alertProtect）：警戒不升；B + 路線 C（無保護）：升至 warn；兩種 Day 2 都維持 3 格電力
  const resBProt = S.resolveStrike(readyD1('A'), 'B', { skipOffDuty: true });
  assert.equal(resBProt.state.alert, 'low');
  assert.equal(resBProt.state.power, 3);
  const resBNoProt = S.resolveStrike(readyD1('C'), 'B', { skipOffDuty: true });
  assert.equal(resBNoProt.state.alert, 'warn');
  assert.equal(resBNoProt.state.power, 3);

  // B + 路線 B（未做 CRT）：警戒升且帶回額外港口線索
  const resRouteB = S.resolveStrike(readyD1('B'), 'S', { skipOffDuty: true });
  assert.equal(resRouteB.state.alert, 'warn');
  assert.ok(resRouteB.state.clues.includes('port-cargo-d1'));
  assert.equal(resRouteB.state.flags['port-cargo-d1'], true);

  // C（Fail）：警戒至少升至 mid，仍進 Day 2 且維持 3 格電力，不會給路線 B 額外線索
  const resC = S.resolveStrike(readyD1('B'), 'C', { skipOffDuty: true });
  assert.equal(resC.state.alert, 'mid');
  assert.equal(resC.state.day, 2);
  assert.equal(resC.state.power, 3);
  assert.equal(resC.state.clues.includes('port-cargo-d1'), false);

  // Day 2 流程：短波解鎖 DECOY＋便利貼、小滿關係、CRT 補齊空殼公司、Day 2 結算完成
  let d2 = resBNoProt.state;
  d2 = S.markCompared(d2).state;
  assert.ok(d2.clues.includes('C-02'));
  d2 = S.linkRedString(d2).state;
  d2 = S.pickTactic(d2, 'C').state;

  const d2Radio = S.performPrep(d2, 'radio');
  assert.equal(d2Radio.ok, true);
  assert.equal(d2Radio.unlockedCard.id, 'DECOY');
  assert.ok(d2Radio.state.deck.includes('DECOY'));
  assert.match(d2Radio.state.cardNotes.DECOY.note, /12 毫秒/);

  const d2Xiao = S.performPrep(d2Radio.state, 'objD');
  assert.equal(d2Xiao.ok, true);
  assert.ok(d2Xiao.state.relationships.xiaoman);
  assert.equal(d2Xiao.state.flags['xiaoman-port-list'], true);

  // Day 2 已花 2 格（剩 1 格給出擊），再做 crt 會被擋嗎？此時還有 1 格可做但做完就不能出擊
  const d2Alt = S.performPrep(d2Radio.state, 'crt');
  assert.equal(d2Alt.state.flags['shells-unredacted'], true);

  const d2End = S.resolveStrike(d2Xiao.state, 'S', { skipOffDuty: true });
  assert.equal(d2End.ok, true);
  assert.equal(d2End.nextDay, 3);
  assert.equal(d2End.state.day, 3);
  assert.equal(d2End.state.completed, false);
  assert.equal(d2End.state.power, 3);
  assert.equal(d2End.state.outcomes['2'], 'S');
  assert.equal(S.getDayDef(d2End.state).id, 'earth-d3');
  assert.equal(S.gradeMatchResult({ score: 3000, goalScore: 2600, win: false }), 'S');
  assert.equal(S.gradeMatchResult({ score: 1700, goalScore: 2600, win: false }), 'B');
  assert.equal(S.gradeMatchResult({ score: 1200, goalScore: 2600, win: false }), 'C');
});

test('buildMatchParams 轉譯規格驗證：路線與籌備協同生效，且 cfgHash / CONFIG / RHYTHM_CFG 零變動', () => {
  const hashBefore = BA.cfgHash();
  const cfgBefore = JSON.stringify(BA.CONFIG);
  const rhythmBefore = JSON.stringify(BA.RHYTHM_CFG);

  // 路線 A + CRT
  let sA = S.markCompared(S.freshState('earth')).state;
  sA = S.linkRedString(sA).state;
  sA = S.pickTactic(sA, 'A').state;
  sA = S.performPrep(sA, 'crt').state;
  const pA = S.buildMatchParams(sA, { chartId: 'night', seed: 42 });
  const baseNp = BA.novaProfile('normal');
  const baseR = BA.rhythmInit('normal');
  assert.equal(pA.chartId, 'night');
  assert.equal(pA.energy, 40);
  assert.equal(pA.rhythm.winMs, baseR.winMs + 30);
  assert.ok(Math.abs(pA.ai.castChance - baseNp.castChance * 0.85 * 0.9) < 1e-9);
  assert.equal(pA.growth.talent.controlResistPct, 0.25);

  // 路線 C + 短波（阿哲暗語）+ 老周便條（含 C 協同加成）
  let sC = S.markCompared(S.freshState('earth')).state;
  sC = S.linkRedString(sC).state;
  sC = S.pickTactic(sC, 'C').state;
  sC = S.performPrep(sC, 'radio').state;
  sC = S.performPrep(sC, 'objD').state;
  sC = S.pickBeliefs(sC, ['SCORCH', 'LUME']).state;
  const pC = S.buildMatchParams(sC, { chartId: 'night', seed: 101 });
  assert.equal(pC.energy, 60);
  assert.equal(pC.rhythm.winMs, baseR.winMs + 20);
  assert.equal(pC.rhythm.order, BA.rhythmOrderSeed(101));
  assert.ok(pC.ai.skill > baseNp.skill);
  assert.ok(pC.ai.castChance > baseNp.castChance);
  assert.ok(pC.rhythm.novaOnBeat > baseR.novaOnBeat);
  assert.ok(Math.abs(pC.growth.talent.flowMult - 0.40) < 1e-9, '路線 C (0.25) + 老周規則表協同 (0.15)');
  assert.equal(pC.growth.talent.ironWall, true);
  assert.equal(pC.growth.talent.comboGuard, true);
  assert.equal(pC.growth.talent.wrongPenaltyPct, 0.25);
  assert.deepEqual(pC.pets, ['SCORCH', 'LUME']);
  assert.deepEqual(pC.loadout, ['FORESIGHT', 'FOG', 'ABSORB']);

  assert.equal(BA.cfgHash(), hashBefore, 'BA.cfgHash() 絕對不變');
  assert.equal(JSON.stringify(BA.CONFIG), cfgBefore, 'BA.CONFIG 絕對不變');
  assert.equal(JSON.stringify(BA.RHYTHM_CFG), rhythmBefore, 'BA.RHYTHM_CFG 絕對不變');
});

test('端對端整合：故事轉譯參數進真實引擎與 BA.replaySolo 逐位元確定性重播一致', () => {
  let st = S.markCompared(S.freshState('earth')).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'C').state;
  st = S.performPrep(st, 'radio').state; // +20 起手能量 + ironWall
  st = S.performPrep(st, 'objD').state;  // winMs +20 + comboGuard + wrongPenaltyPct + flowMult協同
  const params = S.buildMatchParams(st, { chartId: 'night', seed: 101 });

  function runWithParams(p, withBaselineNull = false) {
    const rep = {
      v: 1,
      cfg: BA.cfgHash(),
      chart: p.chartId,
      seed: 101,
      kind: 'match',
      s0: 1.5,
      laneGapMs: 0,
      maxEmptyMs: 0,
      dropChance: BA.CONFIG.dropChance,
      loadout: p.loadout.slice(),
      levels: {},
      branches: {},
      growth: withBaselineNull ? null : p.growth,
      novaOn: true,
      ai: p.ai,
      nova: p.novaLevel,
      energy: withBaselineNull ? 40 : p.energy,
      rhythm: p.rhythm,
      pets: p.pets,
      inputs: [],
    };
    const b = BA.buildSoloMatch(rep), m = b.match, d = b.driver, stepSec = b.env.step();
    const events = [];
    m.on((e) => events.push(e));
    if (!withBaselineNull) {
      assert.equal(m.sides[0].energy, 60, '故事起手能量真實注入引擎');
      assert.equal(m.world.rhythm.winMs, params.rhythm.winMs, '故事踩拍窗口真實注入引擎');
    }
    let a = 101 >>> 0;
    const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const seen = new Set(), plan = [];
    const end = rep.s0 + b.env.totalSteps * stepSec + 3;
    for (let now = rep.s0; now < end && !m.world.ended; now += 0.025) {
      d.advanceTo(now);
      const me = m.sides[0];
      for (const id of BA.MATCH_TRACK_IDS) {
        const c = me.tops[id];
        if (c && !seen.has(c) && m.world.tracks[id].active) {
          seen.add(c);
          if (m.cardIsTarget(c, me.prevs[id]) && !c.trap) plan.push([now + 4 * stepSec, id]);
        }
      }
      if (rnd() < 0.005) plan.push([now + 0.04, String(Math.floor(rnd() * 3))]);
      plan.sort((x, y) => x[0] - y[0]);
      while (plan.length && plan[0][0] <= now) {
        const [, code] = plan.shift();
        const ms = d.ms(now - 0.01);
        rep.inputs.push([ms, code, d.grid]);
        m.input(0, BA.replayAct(code), d.at(ms));
      }
    }
    d.advanceTo(end);
    rep.result = { score: m.sides[0].score, maxCombo: m.sides[0].maxCombo, hits: m.sides[0].hits, nova: m.sides[1].score };
    return { rep, events };
  }

  const storyRun = runWithParams(params, false);
  assert.ok(storyRun.rep.inputs.length > 30, '整場對局產生足夠輸入');
  const replayed = BA.replaySolo(JSON.parse(JSON.stringify(storyRun.rep)));
  assert.deepEqual(
    { score: replayed.me.score, maxCombo: replayed.me.maxCombo, hits: replayed.me.hits, nova: replayed.nova.score },
    storyRun.rep.result,
    'BA.replaySolo 無頭重播與實跑結果逐位元一致'
  );

  // 驗證故事增益確實改變對局結果（非空殼參數）
  const baseRun = runWithParams(params, true);
  assert.notEqual(storyRun.rep.result.score, baseRun.rep.result.score, '故事轉譯參數確實改變引擎結算分數');

  // 對局結果可直接由 gradeMatchResult + resolveStrike 回流到 Day 2
  const gCode = S.gradeMatchResult({ score: replayed.me.score, goalScore: BA.charts.night.meta.goal.score, win: replayed.me.score >= replayed.nova.score });
  const after = S.resolveStrike(st, gCode, { skipOffDuty: true });
  assert.equal(after.ok, true);
  assert.equal(after.state.day, 2);
  assert.equal(after.state.power, 3);
});

function advanceDaysTo(targetDay, opts = {}) {
  let st = S.freshState('earth');
  for (let d = 1; d < targetDay; d++) {
    st = S.markCompared(st).state;
    st = S.linkRedString(st).state;
    st = S.pickTactic(st, opts.tacticId || 'A').state;
    if (d === 2 && opts.prepD2Radio) st = S.performPrep(st, 'radio').state;
    if (d === 3 && opts.prepD3ObjD) st = S.performPrep(st, 'objD').state;
    st = S.resolveStrike(st, opts.outcome || 'S', { skipOffDuty: true }).state;
  }
  return st;
}

test('Day 3 流程：老電工解鎖 OVERDRIVE、短波／CRT 籌備、結算老周交付 SKIM 並進 Day 4', () => {
  const baseD3 = advanceDaysTo(3, { prepD2Radio: true });
  assert.equal(baseD3.day, 3);
  assert.equal(baseD3.power, 3);

  let st = S.markCompared(baseD3).state;
  assert.ok(st.clues.includes('C-03'));
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'B').state;

  const rRadio = S.performPrep(st, 'radio');
  assert.equal(rRadio.ok, true);
  assert.equal(rRadio.state.flags['m3-wholesale-power'], true);

  const rElec = S.performPrep(rRadio.state, 'objD');
  assert.equal(rElec.ok, true);
  assert.equal(rElec.unlockedCard.id, 'OVERDRIVE');
  assert.ok(rElec.state.deck.includes('OVERDRIVE'));
  assert.match(rElec.state.cardNotes.OVERDRIVE.note, /地線/);
  assert.ok(rElec.state.relationships.electrician);
  assert.equal(rElec.state.flags['electrician-met'], true);

  // 驗證短波＋老電工轉譯參數
  const p3RadioElec = S.buildMatchParams(rElec.state, { chartId: 'night', seed: 301 });
  assert.equal(p3RadioElec.energy, 60);
  assert.equal(p3RadioElec.growth.talent.ironWall, true);
  assert.equal(p3RadioElec.growth.talent.comboGuard, true);
  assert.equal(p3RadioElec.growth.talent.wrongPenaltyPct, 0.25);

  // 驗證單走 CRT 追蹤與對局轉譯
  const rCrt = S.performPrep(st, 'crt');
  assert.equal(rCrt.ok, true);
  assert.equal(rCrt.state.flags['seg-containers-unmasked'], true);
  const p3Crt = S.buildMatchParams(rCrt.state, { chartId: 'night', seed: 302 });
  assert.equal(p3Crt.growth.talent.controlResistPct, 0.25);

  // S / B / C 結算：皆解鎖 SKIM＋老周便利貼、進 Day 4 且電力恢復 3；路線 B 僅在 S/B 帶回跨網簽章線索
  for (const out of ['S', 'B', 'C']) {
    const res = S.resolveStrike(rElec.state, out, { skipOffDuty: true });
    assert.equal(res.ok, true);
    assert.equal(res.nextDay, 4);
    assert.equal(res.state.day, 4);
    assert.equal(res.state.power, 3);
    assert.equal(res.state.completed, false);
    assert.equal(res.unlockedCard.id, 'SKIM');
    assert.ok(res.state.deck.includes('SKIM'));
    assert.match(res.state.cardNotes.SKIM.note, /三年/);
    assert.equal(res.state.clues.includes('cross-net-sig-d3'), out !== 'C');
  }
});

test('Day 4 流程：S／B／C × 保護行動 ② 矩陣、記憶節點、信念動搖／斷線／重連與解鎖戴森環／月球', () => {
  function readyD4(tacticId, preps = [], beliefs = null) {
    let st = advanceDaysTo(4, { prepD2Radio: true, prepD3ObjD: true });
    if (beliefs) st = S.pickBeliefs(st, beliefs).state;
    st = S.markCompared(st).state;
    assert.ok(st.clues.includes('C-04'));
    st = S.linkRedString(st).state;
    st = S.pickTactic(st, tacticId).state;
    for (const a of preps) st = S.performPrep(st, a).state;
    return st;
  }

  // 1) S + objD（保護）：阿哲報平安、LUME 強化維持 linked、生成記憶「那天晚上」、解鎖環與月球、推進 Day 5
  const stSProt = readyD4('A', ['objD']);
  const resSProt = S.resolveStrike(stSProt, 'S', { skipOffDuty: true });
  assert.equal(resSProt.ok, true);
  assert.equal(resSProt.nextDay, 5);
  assert.equal(resSProt.state.day, 5);
  assert.equal(resSProt.state.completed, false);
  assert.equal(resSProt.state.power, 3);
  assert.equal(S.getDayDef(resSProt.state).id, 'earth-d5');
  assert.equal(resSProt.state.flags['azhe-safe-d4'], true);
  assert.equal(resSProt.state.flags['belief-reinforced:LUME'], true);
  assert.equal(S.getBeliefState(resSProt.state, 'LUME'), 'linked');
  assert.equal(resSProt.memoryAdded.id, 'that-night');
  assert.deepEqual(resSProt.state.memories, ['that-night']);
  assert.match(resSProt.state.memoryNotes['that-night'].label, /那天晚上/);
  assert.deepEqual(resSProt.unlockedFactions, ['ring', 'moon']);
  assert.deepEqual(resSProt.state.unlockedFactions, ['earth', 'ring', 'moon']);

  // 2) S + 路線 C（即使未做 objD 仍助阿哲脫身）；且路線 C + objD 協同加成 flowMult = 0.3 + 0.15 = 0.45
  const stSCRaw = readyD4('C', []);
  const resSC = S.resolveStrike(stSCRaw, 'S', { skipOffDuty: true });
  assert.equal(resSC.state.flags['azhe-safe-d4'], true);
  const stSCPrep = readyD4('C', ['radio', 'objD']);
  const pD4C = S.buildMatchParams(stSCPrep, { chartId: 'night', seed: 401 });
  assert.equal(pD4C.energy, 60);
  assert.ok(Math.abs(pD4C.growth.talent.flowMult - 0.45) < 1e-9, 'Day 4 路線 C (0.3) + 行動 ② (0.15)');

  // 3) S + 路線 A 無保護：阿哲暫時失聯、信念維持連通
  const resSMiss = S.resolveStrike(readyD4('A', []), 'S', { skipOffDuty: true });
  assert.equal(resSMiss.state.flags['azhe-missing-d4'], true);
  assert.equal(S.getBeliefState(resSMiss.state, 'LUME'), 'linked');
  assert.deepEqual(resSMiss.state.unlockedFactions, ['earth', 'ring', 'moon']);

  // 4) B × 未保護 vs 已保護：未保護時 LUME 轉為動搖（shaken），已保護則緩和維持 linked
  const resBUnprot = S.resolveStrike(readyD4('A', []), 'B', { skipOffDuty: true });
  assert.equal(resBUnprot.state.flags['azhe-missing-d4'], true);
  assert.equal(S.getBeliefState(resBUnprot.state, 'LUME'), 'shaken');
  assert.deepEqual(resBUnprot.beliefChange, { beliefId: 'LUME', from: 'linked', to: 'shaken', removedFromActive: false });
  assert.ok(resBUnprot.state.beliefs.includes('LUME'), '動搖後仍暫留於待命信念池');
  assert.deepEqual(resBUnprot.state.unlockedFactions, ['earth', 'ring', 'moon']);

  const resBProt = S.resolveStrike(readyD4('A', ['objD']), 'B', { skipOffDuty: true });
  assert.equal(resBProt.state.flags['azhe-missing-d4'], true);
  assert.equal(resBProt.state.flags['belief-cushioned-d4'], true);
  assert.equal(resBProt.state.flags['allies-protected-d4'], true);
  assert.equal(S.getBeliefState(resBProt.state, 'LUME'), 'linked');
  assert.equal(resBProt.beliefChange, undefined);

  // 5) C + 路線 B（未保護）：警戒拉滿至 high、必定留下公網鐵證 public-hash-d4、LUME 斷線並移出出戰列表與禁止再選、可於後續重連
  const resCB = S.resolveStrike(readyD4('B', []), 'C', { skipOffDuty: true });
  assert.equal(resCB.state.alert, 'high');
  assert.ok(resCB.state.clues.includes('public-hash-d4'), 'Day 4 路線 B 即使 C 也留下公網廣播鐵證');
  assert.equal(resCB.state.flags['public-hash-d4'], true);
  assert.equal(resCB.state.flags['azhe-captured-d4'], true);
  assert.equal(S.getBeliefState(resCB.state, 'LUME'), 'broken');
  assert.deepEqual(resCB.beliefChange, { beliefId: 'LUME', from: 'linked', to: 'broken', removedFromActive: true });
  assert.deepEqual(resCB.state.beliefs, ['NOCT']);
  assert.deepEqual(resCB.state.memories, ['that-night']);
  assert.deepEqual(resCB.state.unlockedFactions, ['earth', 'ring', 'moon']);

  const pickBroken = S.pickBeliefs(resCB.state, ['LUME', 'NOCT']);
  assert.equal(pickBroken.ok, false);
  assert.equal(pickBroken.reason, 'belief-broken');
  assert.deepEqual(pickBroken.brokenIds, ['LUME']);

  const pickValid = S.pickBeliefs(resCB.state, ['NOCT', 'SCORCH']);
  assert.equal(pickValid.ok, true);
  assert.deepEqual(pickValid.state.beliefs, ['NOCT', 'SCORCH']);

  const recPrep = S.performPrep(resCB.state, 'objD');
  assert.equal(recPrep.ok, true);
  assert.deepEqual(recPrep.reconnectedBelief, { id: 'LUME', from: 'broken', to: 'linked' });
  assert.equal(S.getBeliefState(recPrep.state, 'LUME'), 'linked');
  assert.equal(recPrep.state.flags['reconnected:LUME'], true);
  assert.equal(recPrep.unlockedCard.id, 'EMBER');

  const rec = S.reconnectBelief(resCB.state, 'LUME');
  assert.equal(rec.ok, true);
  assert.equal(rec.from, 'broken');
  assert.equal(rec.to, 'linked');
  assert.equal(S.getBeliefState(rec.state, 'LUME'), 'linked');
  assert.equal(rec.state.flags['reconnected:LUME'], true);
  assert.equal(S.pickBeliefs(rec.state, ['LUME', 'NOCT']).ok, true);

  // 6) 若僅攜帶 LUME 一顆信念就遭遇 C 斷線：補入備援信念 SCORCH（不卡空池）
  const resOnlyLumeC = S.resolveStrike(readyD4('A', [], ['LUME']), 'C', { skipOffDuty: true });
  assert.equal(S.getBeliefState(resOnlyLumeC.state, 'LUME'), 'broken');
  assert.deepEqual(resOnlyLumeC.state.beliefs, ['SCORCH']);

  // 7) C + objD（保護）：雖同樣失去 LUME 與阿哲被帶走，但保住老周與小滿紀錄不致牽連
  const resCProt = S.resolveStrike(readyD4('A', ['objD']), 'C', { skipOffDuty: true });
  assert.equal(resCProt.state.flags['azhe-captured-d4'], true);
  assert.equal(resCProt.state.flags['allies-protected-d4'], true);
  assert.equal(S.getBeliefState(resCProt.state, 'LUME'), 'broken');
  assert.deepEqual(resCProt.state.unlockedFactions, ['earth', 'ring', 'moon']);
});

test('全流程 Day 1 → Day 6 端對端真實引擎＋BA.replaySolo 逐位元確定性重播驗證', () => {
  const hashBefore = BA.cfgHash();
  const cfgBefore = JSON.stringify(BA.CONFIG);
  const rhythmBefore = JSON.stringify(BA.RHYTHM_CFG);

  function runAndVerifyReplay(params, seed) {
    const rep = {
      v: 1,
      cfg: BA.cfgHash(),
      chart: params.chartId,
      seed,
      kind: 'match',
      s0: 1.5,
      laneGapMs: 0,
      maxEmptyMs: 0,
      dropChance: BA.CONFIG.dropChance,
      loadout: params.loadout.slice(),
      levels: {},
      branches: {},
      growth: params.growth,
      novaOn: true,
      ai: params.ai,
      nova: params.novaLevel,
      energy: params.energy,
      rhythm: params.rhythm,
      pets: params.pets,
      inputs: [],
    };
    const b = BA.buildSoloMatch(rep), m = b.match, d = b.driver, stepSec = b.env.step();
    assert.equal(m.sides[0].energy, params.energy, '故事起手能量注入真實引擎');
    let a = seed >>> 0;
    const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const seen = new Set(), plan = [];
    const end = rep.s0 + b.env.totalSteps * stepSec + 3;
    for (let now = rep.s0; now < end && !m.world.ended; now += 0.025) {
      d.advanceTo(now);
      const me = m.sides[0];
      for (const id of BA.MATCH_TRACK_IDS) {
        const c = me.tops[id];
        if (c && !seen.has(c) && m.world.tracks[id].active) {
          seen.add(c);
          if (m.cardIsTarget(c, me.prevs[id]) && !c.trap) plan.push([now + 4 * stepSec, id]);
        }
      }
      if (rnd() < 0.005) plan.push([now + 0.04, String(Math.floor(rnd() * 3))]);
      plan.sort((x, y) => x[0] - y[0]);
      while (plan.length && plan[0][0] <= now) {
        const [, code] = plan.shift();
        const ms = d.ms(now - 0.01);
        rep.inputs.push([ms, code, d.grid]);
        m.input(0, BA.replayAct(code), d.at(ms));
      }
    }
    d.advanceTo(end);
    rep.result = { score: m.sides[0].score, maxCombo: m.sides[0].maxCombo, hits: m.sides[0].hits, nova: m.sides[1].score };
    const replayed = BA.replaySolo(JSON.parse(JSON.stringify(rep)));
    assert.deepEqual(
      { score: replayed.me.score, maxCombo: replayed.me.maxCombo, hits: replayed.me.hits, nova: replayed.nova.score },
      rep.result,
      `Day ${params.meta.day} BA.replaySolo 重播結果逐位元一致`
    );
    return { rep, replayed };
  }

  let st = S.freshState('earth');

  // Day 1：A 路線 + 短波
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'A').state;
  st = S.performPrep(st, 'radio').state;
  const p1 = S.buildMatchParams(st, { chartId: 'night', seed: 201 });
  runAndVerifyReplay(p1, 201);
  st = S.resolveStrike(st, 'S', { skipOffDuty: true }).state;
  assert.equal(st.day, 2);

  // Day 2：B 路線 + 短波（解鎖 DECOY）+ 小滿
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'B').state;
  st = S.performPrep(st, 'radio').state;
  st = S.performPrep(st, 'objD').state;
  assert.ok(st.deck.includes('DECOY'));
  const p2 = S.buildMatchParams(st, { chartId: 'night', seed: 202, loadout: ['DECOY', 'FORESIGHT', 'FOG'] });
  runAndVerifyReplay(p2, 202);
  st = S.resolveStrike(st, 'S', { skipOffDuty: true }).state;
  assert.equal(st.day, 3);
  assert.ok(st.clues.includes('high-orbit-tag-d2'));

  // Day 3：C 路線 + 黑市老電工（解鎖 OVERDRIVE）+ CRT
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'C').state;
  st = S.performPrep(st, 'objD').state;
  st = S.performPrep(st, 'crt').state;
  assert.ok(st.deck.includes('OVERDRIVE'));
  const p3 = S.buildMatchParams(st, { chartId: 'night', seed: 203, loadout: ['OVERDRIVE', 'DECOY', 'FOG'] });
  runAndVerifyReplay(p3, 203);
  const res3 = S.resolveStrike(st, 'S', { skipOffDuty: true });
  assert.equal(res3.unlockedCard.id, 'SKIM');
  st = res3.state;
  assert.equal(st.day, 4);
  assert.ok(st.deck.includes('SKIM'));

  // Day 4：C 路線 + 短波 + 協助阿哲佈跳板，並攜帶物語組出牌 OVERDRIVE/SKIM/DECOY 實跑重播
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'C').state;
  st = S.performPrep(st, 'radio').state;
  st = S.performPrep(st, 'objD').state;
  const p4 = S.buildMatchParams(st, { chartId: 'night', seed: 204, loadout: ['OVERDRIVE', 'SKIM', 'DECOY'] });
  assert.equal(p4.energy, 60);
  assert.equal(p4.growth.talent.ironWall, true);
  assert.equal(p4.growth.talent.comboGuard, true);
  assert.ok(Math.abs(p4.growth.talent.flowMult - 0.45) < 1e-9);
  assert.deepEqual(p4.loadout, ['OVERDRIVE', 'SKIM', 'DECOY']);
  runAndVerifyReplay(p4, 204);

  const res4 = S.resolveStrike(st, 'S', { skipOffDuty: true });
  st = res4.state;
  assert.equal(st.day, 5);
  assert.equal(st.completed, false);
  assert.equal(st.power, 3);
  assert.ok(st.deck.includes('DECOY') && st.deck.includes('OVERDRIVE') && st.deck.includes('SKIM'));
  assert.ok(st.memories.includes('that-night'));
  assert.deepEqual(st.unlockedFactions, ['earth', 'ring', 'moon']);
  assert.equal(st.flags['azhe-safe-d4'], true);

  // Day 5：階段四「公開」— B 路線 + 短波 + 小滿（解鎖 EMBER）
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'B').state;
  st = S.performPrep(st, 'radio').state;
  const d5Obj = S.performPrep(st, 'objD');
  assert.equal(d5Obj.unlockedCard.id, 'EMBER');
  st = d5Obj.state;
  const p5 = S.buildMatchParams(st, { chartId: 'night', seed: 205, loadout: ['EMBER', 'OVERDRIVE', 'SKIM'] });
  runAndVerifyReplay(p5, 205);
  const res5 = S.resolveStrike(st, 'S', { skipOffDuty: true });
  st = res5.state;
  assert.equal(st.day, 6);
  assert.ok(st.clues.includes('tribute-manifest-d5'));

  // Day 6：階段五「貢船」地表攔截 — C 路線 + 小滿（解鎖 CLEANSE）+ CRT 道岔同步
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'C').state;
  const d6Obj = S.performPrep(st, 'objD');
  assert.equal(d6Obj.unlockedCard.id, 'CLEANSE');
  st = d6Obj.state;
  st = S.performPrep(st, 'crt').state;
  const p6 = S.buildMatchParams(st, { chartId: 'night', seed: 206, loadout: ['CLEANSE', 'EMBER', 'OVERDRIVE'] });
  assert.ok(Math.abs(p6.growth.talent.flowMult - 0.50) < 1e-9);
  runAndVerifyReplay(p6, 206);
  const res6 = S.resolveStrike(st, 'S', { skipOffDuty: true });
  st = res6.state;
  assert.equal(st.completed, true);
  assert.equal(st.power, 0);
  assert.equal(S.getDayDef(st), null);
  assert.equal(S.buildMatchParams(st), null);
  assert.ok(st.memories.includes('tribute-dawn'));
  assert.ok(st.deck.includes('EMBER') && st.deck.includes('CLEANSE'));
  assert.deepEqual(st.unlockedFactions, ['earth', 'ring', 'moon']);

  assert.equal(BA.cfgHash(), hashBefore, 'BA.cfgHash() 全程零變動');
  assert.equal(JSON.stringify(BA.CONFIG), cfgBefore, 'BA.CONFIG 全程零變動');
  assert.equal(JSON.stringify(BA.RHYTHM_CFG), rhythmBefore, 'BA.RHYTHM_CFG 全程零變動');
});

test('戴森環篇（BA.MISSIONS.ring）Day 1 → Day 4 流程、信念斷線重連、解鎖卡與 cfgHash 零變動', () => {
  const hashBefore = BA.cfgHash();
  let st = S.freshState('ring');
  assert.equal(st.faction, 'ring');
  assert.deepEqual(st.deck, ['OVERDRIVE', 'CHARGE', 'LOCK']);
  assert.deepEqual(st.beliefs, ['LUME', 'SCORCH']);

  // Day 1
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'C').state;
  st = S.performPrep(st, 'radio').state;
  st = S.performPrep(st, 'objD').state;
  const p1 = S.buildMatchParams(st, { chartId: 'night', seed: 301 });
  assert.equal(p1.energy, 60);
  assert.ok(Math.abs(p1.growth.talent.flowMult - 0.40) < 1e-9);
  st = S.resolveStrike(st, 'S', { skipOffDuty: true }).state;
  assert.equal(st.day, 2);

  // Day 2：老友交付 TIMESTOP
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'B').state;
  const r2Obj = S.performPrep(st, 'objD');
  assert.equal(r2Obj.unlockedCard.id, 'TIMESTOP');
  st = S.resolveStrike(r2Obj.state, 'S', { skipOffDuty: true }).state;
  assert.equal(st.day, 3);
  assert.ok(st.clues.includes('ring-tariff-gap-d2'));

  // Day 3：執法隊長交付 MIRROR，刻意 C 觸發 LUME 斷線
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'B').state;
  const r3Obj = S.performPrep(st, 'objD');
  assert.equal(r3Obj.unlockedCard.id, 'MIRROR');
  const r3End = S.resolveStrike(r3Obj.state, 'C', { skipOffDuty: true });
  st = r3End.state;
  assert.equal(st.day, 4);
  assert.equal(S.getBeliefState(st, 'LUME'), 'broken');
  assert.ok(st.clues.includes('enforcer-drop-d3'));

  // Day 4：稽核神職交付 REVERSE 並重連 LUME，結算產生 ring-eclipse
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'C').state;
  const r4Obj = S.performPrep(st, 'objD');
  assert.equal(r4Obj.unlockedCard.id, 'REVERSE');
  assert.deepEqual(r4Obj.reconnectedBelief, { id: 'LUME', from: 'broken', to: 'linked' });
  assert.equal(S.getBeliefState(r4Obj.state, 'LUME'), 'linked');
  const r4End = S.resolveStrike(r4Obj.state, 'S', { skipOffDuty: true });
  assert.equal(r4End.state.completed, true);
  assert.ok(r4End.state.memories.includes('ring-eclipse'));
  assert.ok(r4End.state.deck.includes('TIMESTOP') && r4End.state.deck.includes('MIRROR') && r4End.state.deck.includes('REVERSE'));
  assert.equal(BA.cfgHash(), hashBefore);
});

test('雙軌行動點（Duty AP + Off-Duty Bond AP）：正規化、S 評價 +1 格、相位護欄與線人降溫／補救', () => {
  const hashBefore = BA.cfgHash();

  // 1. 舊存檔／髒欄位正規化與 saveguard 相容
  const fresh = S.freshState('earth');
  assert.equal(fresh.phase, 'duty');
  assert.equal(fresh.bondAp, 0);
  assert.deepEqual(fresh.bondDone, {});
  assert.deepEqual(fresh.bonds, {});

  const dirtyOffDuty = S.normalize({
    faction: 'earth',
    day: 2,
    phase: 'offduty',
    power: 3, // offduty 階段應強制歸 0
    bondAp: 99, // 上限 clamp 為 3
    bondDone: { 'xiaoman-date': 1, '': true, bad: false },
    bonds: {
      xiaoman: { level: 120, lastContactDay: -3, cooled: 0, type: 'romance', graceDays: 0 },
      laozhou: { level: 2, lastContactDay: 1, cooled: 1, type: 'bad-type', graceDays: 2 },
    },
  });
  assert.equal(dirtyOffDuty.phase, 'offduty');
  assert.equal(dirtyOffDuty.power, 0);
  assert.equal(dirtyOffDuty.bondAp, 3);
  assert.deepEqual(dirtyOffDuty.bondDone, { 'xiaoman-date': true });
  assert.deepEqual(dirtyOffDuty.bonds.xiaoman, { level: 99, lastContactDay: 0, cooled: false, type: 'romance', graceDays: 2 });
  assert.deepEqual(dirtyOffDuty.bonds.laozhou, { level: 2, lastContactDay: 1, cooled: true, type: 'informant', graceDays: 2 });

  // 2. calcBondAp 與 resolveStrike(..., { enterOffDuty: true })：Day 1-2 S=3, B/C=2；Day 5-6 / Ring Day 4 S=2, B/C=1
  const d1Def = S.getDayDef(fresh);
  assert.deepEqual(S.calcBondAp(d1Def, 'S'), { base: 2, bonus: 1, cap: 3, total: 3 });
  assert.deepEqual(S.calcBondAp(d1Def, 'B'), { base: 2, bonus: 0, cap: 3, total: 2 });
  assert.deepEqual(S.calcBondAp(d1Def, 'C'), { base: 2, bonus: 0, cap: 3, total: 2 });

  const d5Def = S.getDayDef(S.normalize({ faction: 'earth', day: 5 }));
  assert.deepEqual(S.calcBondAp(d5Def, 'S'), { base: 1, bonus: 1, cap: 3, total: 2 });
  assert.deepEqual(S.calcBondAp(d5Def, 'B'), { base: 1, bonus: 0, cap: 3, total: 1 });

  const r4Def = S.getDayDef(S.normalize({ faction: 'ring', day: 4 }));
  assert.deepEqual(S.calcBondAp(r4Def, 'S'), { base: 1, bonus: 1, cap: 3, total: 2 });
  assert.deepEqual(S.calcBondAp(r4Def, 'C'), { base: 1, bonus: 0, cap: 3, total: 1 });

  // duty 相位不可呼叫 performOffDuty / endOffDuty
  assert.equal(S.performOffDuty(fresh, 'any', { cost: 1 }).reason, 'not-offduty');
  assert.equal(S.endOffDuty(fresh).reason, 'not-offduty');

  // 進入 Day 1 休班（S 評價拿到 3 格）
  let st = S.markCompared(fresh).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'A').state;
  const strikeRes = S.resolveStrike(st, 'S', { enterOffDuty: true });
  assert.equal(strikeRes.ok, true);
  assert.equal(strikeRes.phase, 'offduty');
  assert.equal(strikeRes.bondAp, 3);
  assert.equal(strikeRes.state.day, 1);
  assert.equal(strikeRes.state.phase, 'offduty');
  assert.equal(strikeRes.state.power, 0);
  assert.equal(strikeRes.state.bondAp, 3);

  // offduty 相位護欄：所有 duty 動作回傳 in-offduty
  assert.equal(S.markCompared(strikeRes.state).reason, 'in-offduty');
  assert.equal(S.linkRedString(strikeRes.state).reason, 'in-offduty');
  assert.equal(S.pickTactic(strikeRes.state, 'A').reason, 'in-offduty');
  assert.equal(S.performPrep(strikeRes.state, 'radio').reason, 'in-offduty');
  assert.equal(S.strikeCheck(strikeRes.state).reason, 'in-offduty');
  assert.equal(S.resolveStrike(strikeRes.state, 'S').reason, 'in-offduty');

  // 3. performOffDuty：感情線、線人線、暗線道具/旗標、不可重複與不可突變輸入
  const snapOff = JSON.stringify(strikeRes.state);
  const off1 = S.performOffDuty(strikeRes.state, 'xiaoman-tea', {
    npcId: 'xiaoman',
    bondType: 'romance',
    cost: 1,
    unlockFlag: 'xiaoman-d1-tea',
  });
  assert.equal(off1.ok, true);
  assert.equal(JSON.stringify(strikeRes.state), snapOff, 'performOffDuty 不得突變輸入 state');
  assert.equal(off1.state.bondAp, 2);
  assert.equal(off1.state.bonds.xiaoman.level, 1);
  assert.equal(off1.state.bonds.xiaoman.type, 'romance');
  assert.equal(off1.state.flags['xiaoman-d1-tea'], true);
  assert.equal(S.performOffDuty(off1.state, 'xiaoman-tea', { npcId: 'xiaoman', cost: 1 }).reason, 'already-done');

  const off2 = S.performOffDuty(off1.state, 'laozhou-check', {
    npcId: 'laozhou',
    bondType: 'informant',
    graceDays: 1,
    cost: 1,
    secretClue: 'secret-ledger-d1',
    unlockCard: { id: 'DECOY', source: '老周私下交付', note: '休班線人密訊' },
  });
  assert.equal(off2.ok, true);
  assert.equal(off2.state.bondAp, 1);
  assert.equal(off2.state.bonds.laozhou.level, 1);
  assert.ok(off2.state.clues.includes('secret-ledger-d1'));
  assert.equal(off2.state.flags['secret-ledger-d1'], true);
  assert.equal(off2.unlockedCard.id, 'DECOY');
  assert.ok(off2.state.deck.includes('DECOY'));

  // 剩 1 格時想做 cost=2 的行動應被 no-bond-ap 擋下
  const tooExp = S.performOffDuty(off2.state, 'expensive-meet', { cost: 2 });
  assert.equal(tooExp.ok, false);
  assert.equal(tooExp.reason, 'no-bond-ap');
  assert.equal(tooExp.cost, 2);

  // 4. endOffDuty 推進隔天：Day 1 → Day 2（gap=1 <= graceDays=1，未降溫）
  const endD1 = S.endOffDuty(off2.state);
  assert.equal(endD1.ok, true);
  assert.equal(endD1.nextDay, 2);
  assert.equal(endD1.state.phase, 'duty');
  assert.equal(endD1.state.power, 3);
  assert.equal(endD1.state.bondAp, 0);
  assert.deepEqual(endD1.cooledBonds, []);
  assert.equal(endD1.state.bonds.laozhou.cooled, false);

  // Day 2 都不聯絡任何人 → 推進到 Day 3（3 - 1 = 2 > graceDays 1）：線人 laozhou 降溫，感情線 xiaoman 不會降溫
  let d2 = S.markCompared(endD1.state).state;
  d2 = S.linkRedString(d2).state;
  d2 = S.pickTactic(d2, 'A').state;
  d2 = S.resolveStrike(d2, 'B', { enterOffDuty: true }).state;
  assert.equal(d2.bondAp, 2);
  const endD2 = S.endOffDuty(d2);
  assert.equal(endD2.nextDay, 3);
  assert.deepEqual(endD2.cooledBonds, ['laozhou']);
  assert.equal(endD2.state.bonds.laozhou.cooled, true);
  assert.equal(endD2.state.bonds.xiaoman.cooled, false);

  // Day 3 進入休班：降溫中的線人 getBondCost 回傳 2，花 2 格補救成功並解除降溫
  let d3 = S.markCompared(endD2.state).state;
  d3 = S.linkRedString(d3).state;
  d3 = S.pickTactic(d3, 'A').state;
  d3 = S.resolveStrike(d3, 'B', { enterOffDuty: true }).state;
  assert.equal(S.getBondCost(d3, 'laozhou', 1), 2);
  assert.equal(S.getBondCost(d3, 'xiaoman', 1), 1);
  const rec = S.performOffDuty(d3, 'laozhou-recover-d3', { npcId: 'laozhou', bondType: 'informant', cost: 1 });
  assert.equal(rec.ok, true);
  assert.equal(rec.cost, 2);
  assert.equal(rec.state.bondAp, 0);
  assert.equal(rec.state.bonds.laozhou.cooled, false);
  assert.equal(rec.state.bonds.laozhou.lastContactDay, 3);
  assert.equal(rec.bondChange.recoveredFromCooling, true);

  assert.equal(BA.cfgHash(), hashBefore);
});

test('地球與戴森環劇本 offDuty 整合：多線並行感情＋getRomanceSynergy 雙線加成＋線人降溫補救', () => {
  const hashBefore = BA.cfgHash();

  // 地球篇：Day 1 打完自動進 offduty（使用 missions/earth.js 內建 offDuty 事件），同時推進小滿＋林微至 Lv2 觸發雙線加成
  let e = S.freshState('earth');
  e = S.markCompared(e).state;
  e = S.linkRedString(e).state;
  e = S.pickTactic(e, 'A').state;
  const eStrike1 = S.resolveStrike(e, 'S');
  assert.equal(eStrike1.phase, 'offduty');
  assert.equal(eStrike1.bondAp, 3);
  e = S.performOffDuty(eStrike1.state, 'xiaoman').state;
  e = S.performOffDuty(e, 'linwei').state;
  assert.equal(S.getRomanceSynergy(e).active, false);
  e = S.endOffDuty(e).state;
  assert.equal(e.day, 2);

  e = S.markCompared(e).state;
  e = S.linkRedString(e).state;
  e = S.pickTactic(e, 'A').state;
  e = S.resolveStrike(e, 'B').state;
  assert.equal(e.bondAp, 2);
  e = S.performOffDuty(e, 'xiaoman').state;
  e = S.performOffDuty(e, 'linwei').state;
  const synE = S.getRomanceSynergy(e);
  assert.equal(synE.active, true);
  assert.deepEqual(synE.npcs.sort(), ['linwei', 'xiaoman']);

  // 戴森環篇：蘇禾＋沈嵐多線並行＋酒吧老友（graceDays: 1）跳天降溫與 2 格補救
  let r = S.freshState('ring');
  r = S.markCompared(r).state;
  r = S.linkRedString(r).state;
  r = S.pickTactic(r, 'C').state;
  r = S.resolveStrike(r, 'S').state;
  assert.equal(r.phase, 'offduty');
  assert.equal(r.bondAp, 3);
  r = S.performOffDuty(r, 'suhe').state;
  r = S.performOffDuty(r, 'shenlan').state;
  r = S.performOffDuty(r, 'barfriend').state;
  r = S.endOffDuty(r).state; // -> Day 2

  r = S.markCompared(r).state;
  r = S.linkRedString(r).state;
  r = S.pickTactic(r, 'B').state;
  r = S.resolveStrike(r, 'B').state;
  r = S.performOffDuty(r, 'suhe').state;
  r = S.performOffDuty(r, 'shenlan').state;
  assert.equal(S.getRomanceSynergy(r).active, true);
  const endR2 = S.endOffDuty(r); // -> Day 3，未聯絡 barfriend 超過 graceDays=1 應降溫
  assert.deepEqual(endR2.cooledBonds, ['barfriend']);
  assert.equal(endR2.state.bonds.barfriend.cooled, true);

  let r3 = S.markCompared(endR2.state).state;
  r3 = S.linkRedString(r3).state;
  r3 = S.pickTactic(r3, 'B').state;
  r3 = S.resolveStrike(r3, 'B').state;
  assert.equal(S.getBondCost(r3, 'barfriend', 1), 2);
  const recBar = S.performOffDuty(r3, 'barfriend');
  assert.equal(recBar.ok, true);
  assert.equal(recBar.cost, 2);
  assert.equal(recBar.state.bonds.barfriend.cooled, false);

  assert.equal(BA.cfgHash(), hashBefore);
});

test('休班羈絆實戰支援（buildMatchParams）與動態終章尾聲（buildFinaleEpilogue）', () => {
  const hashBefore = BA.cfgHash();

  // 地球篇：小滿 Lv.2 + 林微 Lv.2（雙線加成）+ 老周 Lv.2（未降溫）+ 2 條暗線
  const earthRich = S.normalize({
    faction: 'earth',
    day: 6,
    tacticId: 'A',
    compared: true,
    redStringLinked: true,
    clues: ['secret-12ms-d1', 'secret-0430-d4'],
    bonds: {
      xiaoman: { level: 2, lastContactDay: 5, cooled: false, type: 'romance', graceDays: 2 },
      linwei: { level: 2, lastContactDay: 5, cooled: false, type: 'romance', graceDays: 2 },
      laozhou: { level: 2, lastContactDay: 5, cooled: false, type: 'informant', graceDays: 2 },
    },
  }, 'earth');

  const mpEarth = S.buildMatchParams(earthRich, { chartId: 'night', seed: 401 });
  // Day 6 基礎 40 + 路線 A(0) + 老周(+6) + 雙線加成(+10) = 56
  assert.equal(mpEarth.meta.bondSupport.energyBonus, 16);
  assert.equal(mpEarth.meta.bondSupport.rhythmWinBonusMs, 16);
  assert.equal(mpEarth.meta.bondSupport.synergyActive, true);
  assert.equal(mpEarth.growth.talent.comboGuard, true);
  assert.ok(Math.abs(mpEarth.growth.talent.controlResistPct - 0.10) < 1e-9);

  const epiEarth = S.buildFinaleEpilogue(earthRich);
  assert.equal(epiEarth.romanceLines.length, 2);
  assert.ok(epiEarth.synergyLine && epiEarth.synergyLine.includes('小滿 × 林微'));
  assert.equal(epiEarth.informantLines.length, 1);
  assert.ok(epiEarth.informantLines[0].includes('老周'));
  assert.ok(epiEarth.secretLine && epiEarth.secretLine.includes('2 條'));

  // 戴森環篇：蘇禾 Lv.2 + 沈嵐 Lv.2 + 陳烈（降溫）+ 2 條環暗線
  const ringRich = S.normalize({
    faction: 'ring',
    day: 4,
    clues: ['ring-secret-12ms-d1', 'ring-secret-moon-silence-d3'],
    bonds: {
      suhe: { level: 2, lastContactDay: 3, cooled: false, type: 'romance', graceDays: 2 },
      shenlan: { level: 2, lastContactDay: 3, cooled: false, type: 'romance', graceDays: 2 },
      barfriend: { level: 2, lastContactDay: 1, cooled: true, type: 'informant', graceDays: 1 },
    },
  }, 'ring');

  const mpRing = S.buildMatchParams(ringRich, { chartId: 'night', seed: 402 });
  // barfriend 已降溫不給 +6，僅吃雙線加成 +10 與雙感情 +16ms
  assert.equal(mpRing.meta.bondSupport.energyBonus, 10);
  assert.equal(mpRing.meta.bondSupport.rhythmWinBonusMs, 16);
  assert.equal(mpRing.meta.bondSupport.synergyActive, true);

  const epiRing = S.buildFinaleEpilogue(ringRich);
  assert.equal(epiRing.romanceLines.length, 2);
  assert.ok(epiRing.synergyLine && epiRing.synergyLine.includes('蘇禾 × 沈嵐'));
  assert.ok(epiRing.informantLines[0].includes('陳烈') && epiRing.informantLines[0].includes('沉默'));
  assert.ok(epiRing.secretLine && epiRing.secretLine.includes('死寂月球'));

  assert.equal(BA.cfgHash(), hashBefore);
});

test('月球篇（BA.MISSIONS.moon）Day 1 → Day 4 流程、休班雙線加成與動態終章', () => {
  const hashBefore = BA.cfgHash();
  let st = S.normalize(null, 'moon');
  assert.equal(st.faction, 'moon');
  assert.equal(st.day, 1);
  assert.deepEqual(st.deck, ['FORESIGHT', 'MIRROR', 'CLEANSE']);
  assert.deepEqual(st.beliefs, ['LUME', 'NOCT']);

  // Day 1 查案 -> 串接 -> objD 解鎖 DECOY -> S 結算進休班 (3 AP)
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'A').state;
  const p1 = S.performPrep(st, 'objD');
  assert.equal(p1.ok, true);
  assert.ok(p1.state.deck.includes('DECOY'));
  const r1 = S.resolveStrike(p1.state, 'S');
  assert.equal(r1.ok, true);
  assert.equal(r1.state.phase, 'offduty');
  assert.equal(r1.state.bondAp, 3);

  // 休班拜訪清澄 + 白硯 + 秦審 -> 建立羈絆；若先前已有 Lv.1 則升至 Lv.2 並觸發雙線加成
  let rOff = S.performOffDuty(r1.state, 'qingcheng');
  assert.equal(rOff.ok, true);
  assert.equal(rOff.state.bonds.qingcheng.level, 1);
  rOff = S.performOffDuty(rOff.state, 'baiyan');
  assert.equal(rOff.ok, true);
  assert.equal(rOff.state.bonds.baiyan.level, 1);
  rOff = S.performOffDuty(rOff.state, 'qinshen');
  assert.equal(rOff.ok, true);
  assert.equal(rOff.state.bondAp, 0);

  st = S.endOffDuty(rOff.state).state;
  assert.equal(st.day, 2);

  // Day 2 再次出擊進休班後再拜訪清澄 + 白硯 -> 皆升至 Lv.2 並啟動雙線加成
  st = S.markCompared(st).state;
  st = S.linkRedString(st).state;
  st = S.pickTactic(st, 'A').state;
  const r2 = S.resolveStrike(st, 'S');
  let rOff2 = S.performOffDuty(r2.state, 'qingcheng');
  rOff2 = S.performOffDuty(rOff2.state, 'baiyan');
  assert.equal(rOff2.state.bonds.qingcheng.level, 2);
  assert.equal(rOff2.state.bonds.baiyan.level, 2);
  assert.equal(S.getRomanceSynergy(rOff2.state, 2).active, true);

  // Day 4 動態終章與實戰羈絆支援
  const moonRich = S.normalize({
    faction: 'moon',
    day: 4,
    clues: ['moon-secret-zero-drift-d1', 'moon-secret-farside-array-d3'],
    bonds: {
      qingcheng: { level: 2, lastContactDay: 3, cooled: false, type: 'romance', graceDays: 2 },
      baiyan: { level: 2, lastContactDay: 3, cooled: false, type: 'romance', graceDays: 2 },
      qinshen: { level: 2, lastContactDay: 3, cooled: false, type: 'informant', graceDays: 2 },
    },
  }, 'moon');
  const mpMoon = S.buildMatchParams(moonRich, { chartId: 'night', seed: 701 });
  assert.equal(mpMoon.meta.bondSupport.energyBonus, 16);
  assert.equal(mpMoon.meta.bondSupport.rhythmWinBonusMs, 16);
  assert.equal(mpMoon.meta.bondSupport.synergyActive, true);
  assert.equal(mpMoon.growth.talent.comboGuard, true);

  const epiMoon = S.buildFinaleEpilogue(moonRich);
  assert.equal(epiMoon.romanceLines.length, 2);
  assert.ok(epiMoon.synergyLine && epiMoon.synergyLine.includes('清澄 × 白硯'));
  assert.ok(epiMoon.informantLines[0].includes('秦審'));
  assert.ok(epiMoon.secretLine && epiMoon.secretLine.includes('0.00 Hz'));
  assert.equal(BA.cfgHash(), hashBefore);
});
