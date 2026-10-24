// W10c5 天賦樹骨架：點數、依序點、上限、重置費用、效果合併、推薦；引擎掛鉤（非 0 時有效、全 0 時與沒有天賦逐位元相同）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
require('../src/config.js'); require('../src/chart.js'); require('../src/deal.js'); require('../src/judge.js'); require('../src/layers.js');
require('../src/engine/schedule.js'); require('../src/engine/match.js'); require('../src/engine/novaAi.js');
require('../src/timesync.js'); require('../src/net.js'); require('../src/replay.js'); require('../src/talents.js');
require('../charts/night.js');
const BA = globalThis.BA;

test('點數：第一次勝利 1 點、之後每 3 勝 1 點、最多 7 點', () => {
  const p = (wins) => BA.talentPoints({ wins });
  assert.deepEqual([0, 1, 2, 3, 4, 7, 10, 19, 50].map(p), [0, 1, 1, 1, 2, 3, 4, 7, 7]);
});

test('依序點、點數用完就不能再點；同一條最多 5 個', () => {
  const prof = { wins: 19, talents: {} };
  for (let i = 0; i < 5; i++) { const t = BA.talentLearn(prof, 'guard'); assert.ok(t); prof.talents = t; }
  assert.equal(BA.talentLearn(prof, 'guard'), null, '一條最多 5 個');
  prof.talents = BA.talentLearn(prof, 'rhythm'); prof.talents = BA.talentLearn(prof, 'rhythm');
  assert.equal(BA.talentSpent(prof.talents), 7);
  assert.equal(BA.talentLearn(prof, 'hex'), null, '7 點用完');
  assert.equal(BA.talentMain(prof.talents), 'guard');
  assert.equal(BA.talentLearn({ wins: 0, talents: {} }, 'hex'), null, '沒點數');
  assert.equal(BA.talentLearn({ wins: 5, talents: {} }, 'nope'), null, '不存在的路線');
});

test('重置：第一次免費、之後要金幣；存檔壞值會被正規化', () => {
  assert.equal(BA.talentResetCost({}), 0);
  assert.equal(BA.talentResetCost({ talentResets: 1 }), BA.TALENT_RESET_COST);
  assert.deepEqual(BA.talentNorm({ rhythm: 9, hex: -1, guard: 'x' }), { rhythm: 0, hex: 0, guard: 0 });
});

test('效果合併與推薦；骨架階段全部是 0／false', () => {
  const eff = BA.talentEffects({ rhythm: 5, hex: 5, guard: 5 });
  assert.ok(Object.keys(eff).length >= 15);
  assert.ok(Object.values(eff).every((v) => v === 0 || v === false), JSON.stringify(eff));
  assert.equal(BA.talentRecommend({ wrongs: 5, traps: 2, hits: 10 }), 'guard');
  assert.equal(BA.talentRecommend({ wrongs: 0, hits: 30, casts: 4 }), 'hex');
  assert.equal(BA.talentRecommend({ hits: 30 }), 'rhythm');
  assert.equal(BA.talentRecommend(), 'rhythm');
});

// 用回放的建局方式跑一場 bot 對局：growth.talent＝null／全 0／指定效果
function play(talent) {
  const np = BA.novaProfile('hard');
  const rep = { v: 1, chart: 'night', seed: 31, kind: 'match', s0: 0, laneGapMs: np.laneGapMs, maxEmptyMs: np.maxEmptyMs, dropChance: 0,
    loadout: ['FOG', 'LOCK', 'ABSORB'], levels: {}, branches: {}, growth: talent ? { talent } : null, novaOn: true,
    ai: { skill: np.skill, castChance: np.castChance, harmChance: np.harmChance, delayMin: np.delayMin, delayMax: np.delayMax }, energy: 100, inputs: [] };
  const b = BA.buildSoloMatch(rep), m = b.match, d = b.driver, S = b.env.step();
  const ev = []; m.on((e) => ev.push(e));
  const seen = new Set(); let k = 0;
  for (let now = 0; now < b.env.totalSteps * S + 3 && !m.world.ended; now += 0.02) {
    d.advanceTo(now);
    const me = m.sides[0];
    for (const id of BA.MATCH_TRACK_IDS) {
      const c = me.tops[id];
      if (c && !seen.has(c) && m.world.tracks[id].active) { seen.add(c); if (k++ % 4 !== 3) m.input(0, { type: 'slap', track: id }, now); } // 每 4 張故意亂拍 1 張（含非目標牌）
    }
    if (Math.floor(now * 50) % 400 === 0) m.input(0, { type: 'ability', i: Math.floor(now) % 3 }, now);
  }
  const me = m.sides[0];
  return { me: { score: me.score, energy: me.energy, combo: me.maxCombo, wrongs: me.wrongs }, nova: m.sides[1].score, evs: ev.length, ironWall: ev.filter((e) => e.type === 'cast' && e.result === 'ironWall').length };
}

test('引擎掛鉤：天賦全 0 與沒有天賦結果完全相同', () => {
  const zero = BA.talentEffects({ rhythm: 5, hex: 5, guard: 5 });
  assert.deepEqual(play(zero), play(null));
});

test('引擎掛鉤：給非 0 值時確實生效（扣分、費用、鐵壁）', () => {
  const base = play(null);
  const calm = play({ wrongPenaltyPct: 0.5 });
  assert.ok(calm.me.score > base.me.score, `冷靜：扣分減少 ${calm.me.score} > ${base.me.score}`);
  const wall = play({ ironWall: true });
  assert.ok(wall.ironWall > 0, '鐵壁有擋下 NOVA 的干擾');
  const flow = play({ perfectEnergy: 5, hexCostPct: 0.5 });
  assert.notDeepEqual(flow.me, base.me, '能量／費用天賦改變了對局');
});
