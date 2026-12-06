// W46 故事模式純邏輯狀態機＋開局參數轉譯層（src/missions/earth.js、src/story.js）
// 驗證：舊存檔正規化與 saveguard 相容、Day 1–2 狀態轉移、S/B/C 動態承接、
//       buildMatchParams 轉譯不改 cfgHash/CONFIG/RHYTHM_CFG、真實引擎＋無頭確定性重播一致。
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
  assert.deepEqual(sNull, sEmpty);

  // 壞欄位清洗：越界 day/power、無效 alert、未比對卻 redStringLinked、非法卡/信念 id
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
    deck: ['NO_SUCH_CARD', 'FOG', 'FOG', 'OVERDRIVE'],
    beliefs: ['FAKE_PET', 'REND', 'LUME', 'SCORCH'],
    outcomes: { 1: 'S', 2: 'BAD', x: 'S' },
  });
  assert.equal(dirty.faction, 'earth');
  assert.equal(dirty.day, 2);
  assert.equal(dirty.power, 0);
  assert.equal(dirty.alert, 'low');
  assert.equal(dirty.compared, false);
  assert.equal(dirty.redStringLinked, false);
  assert.equal(dirty.tacticId, null);
  assert.deepEqual(dirty.done, { radio: true, objD: false, crt: false });
  assert.deepEqual(dirty.clues, ['C-01']);
  assert.deepEqual(dirty.deck, ['FOG', 'OVERDRIVE']);
  assert.deepEqual(dirty.beliefs, ['REND', 'LUME']);
  assert.deepEqual(dirty.outcomes, { 1: 'S' });

  // saveguard v2Checksum 只認既有 V2_FIELDS；profile 附帶 story 不影響簽章與 verifySave
  const prof = { coins: 120, wins: 3, owned: { FOG: 1 }, loadout: ['FOG'], cardLevels: {}, cardBranches: {} };
  const signed = Object.assign({}, prof, BA.saveguard.sign(prof));
  assert.equal(BA.saveguard.verifySave(signed).status, 'ok');
  const withStory = Object.assign({}, signed, { story: S.freshState('earth') });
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

  const p3 = S.performPrep(p2.state, 'crt');
  assert.equal(p3.ok, true);
  assert.equal(p3.state.power, 0);
  assert.equal(S.performPrep(p3.state, 'radio').reason, 'already-done');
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
  const resS = S.resolveStrike(readyD1('A', ['radio']), 'S');
  assert.equal(resS.ok, true);
  assert.equal(resS.nextDay, 2);
  assert.equal(resS.state.day, 2);
  assert.equal(resS.state.power, 3);
  assert.equal(resS.state.alert, 'low');
  assert.equal(resS.state.outcomes['1'], 'S');
  assert.equal(resS.state.compared, false);
  assert.equal(resS.state.tacticId, null);

  // B + 路線 A（有 alertProtect）：警戒不升；B + 路線 C（無保護）：升至 warn；兩種 Day 2 都維持 3 格電力
  const resBProt = S.resolveStrike(readyD1('A'), 'B');
  assert.equal(resBProt.state.alert, 'low');
  assert.equal(resBProt.state.power, 3);
  const resBNoProt = S.resolveStrike(readyD1('C'), 'B');
  assert.equal(resBNoProt.state.alert, 'warn');
  assert.equal(resBNoProt.state.power, 3);

  // B + 路線 B（未做 CRT）：警戒升且帶回額外港口線索
  const resRouteB = S.resolveStrike(readyD1('B'), 'S');
  assert.equal(resRouteB.state.alert, 'warn');
  assert.ok(resRouteB.state.clues.includes('port-cargo-d1'));
  assert.equal(resRouteB.state.flags['port-cargo-d1'], true);

  // C（Fail）：警戒至少升至 mid，仍進 Day 2 且維持 3 格電力，不會給路線 B 額外線索
  const resC = S.resolveStrike(readyD1('B'), 'C');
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

  const d2End = S.resolveStrike(d2Xiao.state, 'S');
  assert.equal(d2End.ok, true);
  assert.equal(d2End.nextDay, null);
  assert.equal(d2End.state.completed, true);
  assert.equal(d2End.state.power, 0);
  assert.equal(d2End.state.outcomes['2'], 'S');
  assert.equal(S.getDayDef(d2End.state), null);
  assert.equal(S.buildMatchParams(d2End.state), null);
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
  const after = S.resolveStrike(st, gCode);
  assert.equal(after.ok, true);
  assert.equal(after.state.day, 2);
  assert.equal(after.state.power, 3);
});
