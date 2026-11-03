// W23 節奏模式（設計 docs/design/w23-rhythm-mode.md）：規律發牌、踩拍 ON BEAT、律動倍率、長按、FEVER、NOVA 踩拍。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['config', 'chart', 'deal', 'judge', 'layers', 'scene', 'pets', 'flick', 'rhythm']) require(`../src/${f}.js`);
const BA = require('../src/engine/match.js');
require('../src/engine/novaAi.js');
require('../src/engine/schedule.js');
require('../src/replay.js');
const manifest = fs.readFileSync(path.join(root, 'charts/manifest.js'), 'utf8');
for (const f of [...manifest.matchAll(/'([^']+\.js)'/g)].map((m) => m[1])) require(path.join(root, 'charts', f));
const of = (ev, t) => ev.filter((e) => e.type === t);

// ---------------- T1 參數與譜面轉換 ----------------
test('rhythmInit：依難度帶 NOVA 踩拍／長按機率；沒有難度用普通', () => {
  const C = BA.RHYTHM_CFG;
  assert.equal(C.every, 2); assert.equal(C.winMs, 120); assert.equal(C.onBeat, 40); assert.equal(C.hold, 60); assert.equal(C.holdRate, 0.3);
  assert.deepEqual(['easy', 'normal', 'hard', 'hell'].map((l) => BA.rhythmInit(l).novaOnBeat), [0.5, 0.72, 0.7, 0.75]);
  assert.deepEqual(['easy', 'normal', 'hard', 'hell'].map((l) => BA.rhythmInit(l).novaHold), [0.5, 0.72, 0.75, 0.85]);
  assert.equal(BA.rhythmInit(undefined).novaOnBeat, 0.72);
  assert.equal(BA.rhythmInit('hard', 1).every, 1);
});

test('rhythmChart：每段每 2 拍一張、開放的軌輪流；原譜不被改；驗證通過', () => {
  for (const id of ['full', 'echo', 'redline', 'tempest']) {
    const ch = BA.charts[id], before = JSON.stringify(ch);
    const r = BA.rhythmChart(ch, 2);
    assert.equal(JSON.stringify(ch), before, id + ' 原譜不變');
    assert.deepEqual(BA.validateChart(r), [], id);
    let b = 0;
    for (const s of r.sections) {
      const ids = s.tracks.split(''), steps = [];
      for (let bi = 0; bi < s.bars; bi++) ids.forEach((t) => (s.deal[t][bi % s.deal[t].length] || []).forEach((x) => steps.push({ t, st: (b + bi) * 16 + x })));
      steps.sort((p, q) => p.st - q.st);
      for (let i = 1; i < steps.length; i++) assert.equal(steps[i].st - steps[i - 1].st, 8, `${id} ${s.key} 間隔 2 拍`);
      for (let i = 1; i < steps.length; i++) assert.equal(steps[i].t, ids[(ids.indexOf(steps[i - 1].t) + 1) % ids.length], `${id} ${s.key} 輪流`);
      b += s.bars;
    }
  }
  const r1 = BA.rhythmChart(BA.charts.full, 1);
  const s0 = r1.sections[1], n = s0.tracks.length;
  const per = s0.tracks.split('').reduce((a, t) => a + (s0.deal[t][0] || []).length, 0);
  assert.equal(per, 4, '每拍一張：一小節 4 張'); void n;
});

test('rhythmChart v2（製作人 2026-11-03：4 軌時第三軌常不發牌）：連線段被共鳴停牌吃掉的位置不輪到任何軌，輪流照常；各軌張數相差 ≤ 1', () => {
  const H = BA.CONFIG.linkHoldSteps;
  for (const id of ['full', 'echo', 'redline', 'tempest', 'neural']) {
    const r = BA.rhythmChart(BA.charts[id], 2, 2);
    assert.equal(r.rhythmSpread, true, '標記給牌堆用');
    assert.deepEqual(BA.validateChart(r), [], id);
    let b = 0;
    for (const s of r.sections) {
      const ids = s.tracks.split(''), steps = [];
      for (let bi = 0; bi < s.bars; bi++) ids.forEach((t) => (s.deal[t][bi % s.deal[t].length] || []).forEach((x) => steps.push({ t, st: (b + bi) * 16 + x, bi, x })));
      steps.sort((p, q) => p.st - q.st);
      for (const q of steps) assert.ok(!(s.link && q.bi % 2 === 1 && q.x < H), `${id} ${s.key} 停牌位置不發牌`);
      for (let i = 1; i < steps.length; i++) assert.equal(steps[i].t, ids[(ids.indexOf(steps[i - 1].t) + 1) % ids.length], `${id} ${s.key} 輪流`);
      const cnt = ids.map((t) => steps.filter((q) => q.t === t).length);
      assert.ok(Math.max(...cnt) - Math.min(...cnt) <= 1, `${id} ${s.key} 各軌張數 ${cnt}`);
      b += s.bars;
    }
  }
  assert.equal(BA.rhythmChart(BA.charts.full, 2).rhythmSpread, undefined, '舊版（沒有版本）不標記：舊回放逐位元不變');
});

// 各軌的目標張數（牌堆紀錄 ruleHit），依「開放的軌」分組，20 個種子加總
function laneHits(id, rot) {
  const out = {};
  for (let seed = 1; seed <= 20; seed++) {
    const ch = BA.rhythmChart(BA.charts[id], 2, rot);
    const plan = BA.planDeals(ch, { holdSteps: BA.CONFIG.linkHoldSteps });
    const dk = BA.buildDeck({ seed, chart: ch, slots: plan.list, dropChance: 0 });
    let b = 0; const secAt = [];
    ch.sections.forEach((s) => { for (let i = 0; i < s.bars; i++) secAt.push(s.tracks); b += s.bars; });
    for (const e of dk.log) {
      const key = secAt[e.step >> 4], o = out[key] = out[key] || {};
      const L = o[e.trackId] = o[e.trackId] || { n: 0, hit: 0 }; L.n++; if (e.ruleHit) L.hit++;
    }
  }
  return out;
}
test('牌堆 v2（製作人 2026-11-03：要拍的牌常集中在某一軌）：保底目標避開上一張目標那一軌，各軌目標比例接近', () => {
  for (const id of ['full', 'echo', 'tempest', 'equator']) {
    const H = laneHits(id, 2);
    for (const [key, o] of Object.entries(H)) {
      const rate = Object.values(o).filter((L) => L.n >= 60).map((L) => L.hit / L.n);
      if (rate.length < 2) continue;
      assert.ok(Math.max(...rate) - Math.min(...rate) <= 0.2, `${id} ${key} 各軌目標比例 ${rate.map((x) => x.toFixed(2))}`);
    }
  }
});

// ---- 輪流 v3（製作人 2026-11-03）：每輪洗牌、段落節奏、4 星以上前奏隨機法則 ----
function slotsOf(r) {
  const out = []; let b = 0;
  for (const s of r.sections) {
    const ids = s.tracks.split(''), st = [];
    for (let bi = 0; bi < s.bars; bi++) ids.forEach((t) => (s.deal[t][bi % s.deal[t].length] || []).forEach((x) => st.push({ t, st: (b + bi) * 16 + x, bi, x })));
    st.sort((p, q) => p.st - q.st);
    out.push({ s, ids, st }); b += s.bars;
  }
  return out;
}
const HOT = /DROP|CHORUS|CLIMAX|FINAL|OVERDRIVE/;
test('rhythmChart v3：每輪各軌一張、順序洗牌、同軌不連發；不是每輪都一樣；同種子同結果', () => {
  const H = BA.CONFIG.linkHoldSteps;
  for (const id of ['full', 'echo', 'redline', 'tempest']) {
    const r = BA.rhythmChart(BA.charts[id], 2, 3, 12345);
    assert.deepEqual(BA.validateChart(r), [], id);
    assert.equal(JSON.stringify(r), JSON.stringify(BA.rhythmChart(BA.charts[id], 2, 3, 12345)), '同種子同結果');
    assert.notEqual(JSON.stringify(r.sections.map((s) => s.deal)), JSON.stringify(BA.rhythmChart(BA.charts[id], 2, 3, 999).sections.map((s) => s.deal)), '換種子順序不同');
    const orders = new Set();
    for (const { s, ids, st } of slotsOf(r)) {
      for (const q of st) assert.ok(!(s.link && q.bi % 2 === 1 && q.x < H), `${id} ${s.key} 停牌位置不發牌`);
      for (let i = 1; i < st.length; i++) if (ids.length > 1) assert.notEqual(st[i].t, st[i - 1].t, `${id} ${s.key} 同軌不連發`);
      for (let i = 0; i + ids.length <= st.length; i += ids.length) {
        const round = st.slice(i, i + ids.length).map((q) => q.t);
        assert.equal(new Set(round).size, ids.length, `${id} ${s.key} 每輪各軌一張`);
        orders.add(round.join(''));
      }
    }
    assert.ok(orders.size >= 3, `${id} 輪流順序有變化（${orders.size} 種）`);
  }
});

test('rhythmChart v3：段落節奏——前奏／主歌兩拍一張、副歌類（DROP／CHORUS…）切分一拍三拍（密度同主歌）、漸強後段加快', () => {
  for (const id of ['full', 'echo', 'goal', 'tempest']) {
    const r = BA.rhythmChart(BA.charts[id], 2, 3, 7);
    for (const { s, st } of slotsOf(r)) {
      const perBar = st.length / s.bars;
      if (HOT.test(s.key)) { // 製作人 2026-11-03 選切分：一拍、三拍交替（一拍一拍兩拍太難）
        const gaps = new Set(); for (let i = 1; i < st.length; i++) if (st[i].st - st[i - 1].st < 16) gaps.add(st[i].st - st[i - 1].st);
        assert.ok(gaps.has(4) && gaps.has(12), `${id} ${s.key} 切分（間隔 ${[...gaps]} 步）`);
        assert.ok(perBar <= 2.1, `${id} ${s.key} 密度同主歌（每小節 ${perBar.toFixed(2)} 張）`);
      }
      else if (/BUILD|PRECHORUS/.test(s.key)) {
        const half = s.bars / 2, a = st.filter((q) => q.bi < half).length / half, z = st.filter((q) => q.bi >= half).length / (s.bars - half);
        assert.ok(z > a, `${id} ${s.key} 後半比前半密（${a.toFixed(1)}→${z.toFixed(1)}）`);
      } else assert.ok(perBar <= 2, `${id} ${s.key} 平穩段兩拍一張（每小節 ${perBar.toFixed(2)} 張）`);
      for (const q of st) assert.equal(q.x % 4, 0, '都在拍點上');
    }
  }
});

test('rhythmChart v3：3 星以下前奏維持雙生（沒有法則）；4 星以上前奏隨機抽特殊法則', () => {
  for (const id of ['night', 'full', 'echo', 'abyssal']) assert.ok(!BA.rhythmChart(BA.charts[id], 2, 3, 5).sections[0].law, id + ' ≤3 星');
  for (const id of ['goal', 'neural', 'tempest', 'redline']) {
    const laws = new Set();
    for (let seed = 1; seed <= 20; seed++) {
      const law = BA.rhythmChart(BA.charts[id], 2, 3, seed).sections[0].law;
      assert.ok(Object.keys(BA.LAWS).includes(law), `${id} 前奏有法則（${law}）`);
      laws.add(law);
    }
    assert.ok(laws.size >= 3, `${id} 前奏法則有變化（${[...laws]}）`);
  }
  assert.equal(BA.rhythmInit('normal').rot, 3, '新局記下版本 3');
});

// ---------------- T2 引擎 ----------------
const chart = BA.rhythmChart(BA.charts.full, 2);
const RC = (o = {}) => ({ ...BA.rhythmInit('normal'), ...o });
// 單點：三軌、法則 SEVEN；deck 固定給目標牌 7（可指定 hold）
function mk({ rhythm = RC(), ai = {} } = {}) {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 7 });
  const dk = BA.buildDeck({ seed: 7, chart, slots: BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps }).list, dropChance: 0, ablPicker: () => 'FOG' });
  env.deck = () => dk; // dealNow 用
  const m = BA.createMatch({ env, loadout: [], init: { ...(rhythm ? { world: { rhythm } } : {}), nova: { on: true }, ai: { skill: 0, castChance: 0, harmChance: 0, delayMin: 9, delayMax: 9, ...ai } } });
  ['A', 'S', 'D'].forEach((id) => { m.world.tracks[id].active = true; });
  m.world.law = 'SEVEN';
  const events = []; m.on((e) => events.push(e));
  const S = env.step(), B = 4 * S;
  // 在 step 擺一張 7（目標牌），t0＝該步時刻；hold 可指定
  const place = (id, step, hold = false) => { const c = { num: 7, color: 'RED', sym: '●', trap: false, fx: null, slapped: false, t0: step * S, step }; if (hold) c.hold = true; m.place(0, id, null, c); return c; };
  const slapAt = (id, t) => m.input(0, { type: 'slap', track: id }, t);
  return { m, env, events, S, B, place, slapAt, P: m.sides[0], N: m.sides[1] };
}

test('ON BEAT：拍擊點（落下後一拍）±120ms 內拍中＝加 40×倍率進總分；倍率每次 +0.25、最高 ×2', () => {
  const t = mk();
  const gains = [];
  for (let k = 0; k < 7; k++) {
    const step = 64 + k * 16; t.place('A', step);
    const before = t.P.score;
    const evs = t.slapAt('A', step * t.S + t.B + (k % 2 ? 0.1 : -0.1));
    const r = of(evs, 'rhythm').find((e) => e.kind === 'onbeat');
    assert.ok(r, `第 ${k + 1} 次 ON BEAT`);
    gains.push(r.pts);
    assert.ok(t.P.score - before >= r.pts, '律動分進總分');
  }
  assert.deepEqual(gains, [40, 50, 60, 70, 80, 80, 80]);
  assert.equal(t.P.rb.streak, 7);
});

test('拍中但不在窗口（早／晚）、拍錯、漏拍 → 連續次數歸零；不在窗口不加律動分', () => {
  const t = mk();
  t.place('A', 64); t.slapAt('A', 64 * t.S + t.B);
  t.place('A', 80); t.slapAt('A', 80 * t.S + t.B);
  assert.equal(t.P.rb.streak, 2);
  t.place('A', 96); const ev = t.slapAt('A', 96 * t.S + t.B + 0.2);
  const off = of(ev, 'rhythm').find((e) => e.kind === 'off');
  assert.ok(off && off.early === false, '晚了');
  assert.equal(t.P.rb.streak, 0);
  t.place('A', 112); t.slapAt('A', 112 * t.S + t.B);
  assert.equal(t.P.rb.streak, 1);
  t.m.place(0, 'S', null, { num: 3, color: 'RED', sym: '●', trap: false, fx: null, slapped: false, t0: 112 * t.S, step: 112 });
  t.slapAt('S', 112 * t.S + t.B); // 3 不是目標 → 拍錯
  assert.equal(t.P.rb.streak, 0, '拍錯歸零');
});

test('FEVER：連續 8 次 ON BEAT 進入 16 拍、律動分 ×2；歸零立刻結束；結束後要再連 8 次', () => {
  const t = mk();
  let step = 64;
  const go = (dt = 0) => { t.place('A', step); const ev = t.slapAt('A', step * t.S + t.B + dt); step += 16; return ev; };
  for (let k = 0; k < 7; k++) go();
  const e8 = go();
  assert.ok(of(e8, 'rhythm').some((e) => e.kind === 'fever'), '第 8 次進 FEVER');
  const e9 = go();
  assert.equal(of(e9, 'rhythm').find((e) => e.kind === 'onbeat').pts, 160, 'FEVER 中 ×2（倍率 ×2 × FEVER ×2 × 40）');
  const off = go(0.3);
  assert.ok(of(off, 'rhythm').some((e) => e.kind === 'feverEnd'), '拍歪結束 FEVER');
  for (let k = 0; k < 7; k++) go();
  const again = go();
  assert.ok(of(again, 'rhythm').some((e) => e.kind === 'fever'), '重新連 8 次再進');
});

// 製作人 2026-11-03：FEVER 加強——拍牌分 ×1.2（feverScore）＋FEVER 中每次踩拍延長 1 拍（feverExtend）；舊回放沒有這兩個欄位＝不變
function feverHitPts(rhythm) {
  const t = mk({ rhythm });
  let step = 64;
  for (let k = 0; k < 8; k++) { t.place('A', step); t.slapAt('A', step * t.S + t.B); step += 16; }
  assert.ok(t.P.rb.feverUntil > 0, '先進 FEVER');
  const until0 = t.P.rb.feverUntil;
  t.place('A', step); const before = t.P.score;
  const ev = t.slapAt('A', step * t.S + t.B);
  const rp = of(ev, 'rhythm').find((e) => e.kind === 'onbeat').pts;
  return { hit: t.P.score - before - rp, ext: t.P.rb.feverUntil - until0, B: t.B };
}
test('FEVER 加強：拍牌分 ×1.2、FEVER 中踩拍延長 1 拍；沒有這兩個欄位（舊回放）不變', () => {
  const plain = feverHitPts(RC({ feverScore: undefined, feverExtend: undefined }));
  const strong = feverHitPts(RC({ feverScore: 1.2, feverExtend: 1 }));
  assert.equal(strong.hit, Math.round(plain.hit * 1.2), `拍牌分 ${plain.hit} → ${strong.hit}`);
  assert.equal(plain.ext, 0, '舊規則不延長');
  assert.ok(Math.abs(strong.ext - strong.B) < 1e-9, '踩拍延長 1 拍');
  assert.equal(BA.rhythmInit('normal').feverScore, 1.2);
  assert.equal(BA.rhythmInit('normal').feverExtend, 1);
});

test('FEVER 到期：16 拍後 advance 發 feverEnd；到期後再連 8 次才會再進', () => {
  const t = mk();
  let step = 64;
  for (let k = 0; k < 8; k++) { t.place('A', step); t.slapAt('A', step * t.S + t.B); step += 16; }
  assert.ok(t.P.rb.feverUntil > 0);
  const end = t.m.advance(t.P.rb.feverUntil + 0.01);
  assert.ok(of(end, 'rhythm').some((e) => e.kind === 'feverEnd' && e.side === 0));
  t.place('A', step); const ev = t.slapAt('A', step * t.S + t.B); step += 16;
  assert.ok(!of(ev, 'rhythm').some((e) => e.kind === 'fever'), '到期後不會馬上再進');
});

test('長按牌：拍中後在拍擊點＋2 拍放開（±120ms）＝HOLD 加 60×倍率；早放沒有獎勵也不歸零；按太久（過了放開點還沒放）＝歸零、FEVER 結束', () => {
  const t = mk();
  t.place('A', 64, true);
  const hitT = 64 * t.S + t.B;
  t.slapAt('A', hitT);
  const ok = t.m.input(0, { type: 'release', track: 'A' }, hitT + 2 * t.B + 0.05);
  const h = of(ok, 'rhythm').find((e) => e.kind === 'hold');
  assert.ok(h, 'HOLD 成功');
  assert.equal(h.pts, 60, '倍率 ×1（目前連續 1 次）→ 60');
  const t2 = mk();
  t2.place('A', 64, true); t2.slapAt('A', 64 * t2.S + t2.B);
  const early = t2.m.input(0, { type: 'release', track: 'A' }, 64 * t2.S + t2.B + t2.B);
  assert.ok(of(early, 'rhythm').some((e) => e.kind === 'holdFail' && e.early === true), '早放');
  assert.equal(t2.P.rb.streak, 1, '長按失敗不歸零');
  const t3 = mk();
  t3.place('A', 64, true); t3.slapAt('A', 64 * t3.S + t3.B);
  const late = t3.m.advance(64 * t3.S + 3 * t3.B + 0.2);
  assert.ok(of(late, 'rhythm').some((e) => e.kind === 'holdFail' && e.early === false), '一直不放：到期收掉');
  assert.equal(t3.P.rb.streak, 0, '按太久：連續次數歸零（製作人 2026-11-03）');
  assert.equal(t3.m.input(0, { type: 'release', track: 'A' }, 64 * t3.S + 3 * t3.B + 0.3).filter((e) => e.type === 'rhythm').length, 0, '收掉後再放開沒有事件');
});

test('按太久會結束 FEVER', () => {
  const t = mk();
  let step = 64;
  for (let k = 0; k < 8; k++) { t.place('A', step); t.slapAt('A', step * t.S + t.B); step += 16; }
  assert.ok(t.P.rb.feverUntil > 0, '先進 FEVER');
  t.place('A', step, true); t.slapAt('A', step * t.S + t.B);
  const ev = t.m.advance(step * t.S + 3 * t.B + 0.2);
  assert.ok(of(ev, 'rhythm').some((e) => e.kind === 'feverEnd'), '按太久 → FEVER 結束');
});

test('被遮住的牌（霧化、煙霧、甩牌牌背）沒拍到：不打斷玩家的連續次數；沒被遮住的漏拍照舊歸零', () => {
  const run = (hide) => {
    const t = mk();
    t.place('A', 64); t.slapAt('A', 64 * t.S + t.B);
    t.place('A', 80); t.slapAt('A', 80 * t.S + t.B);
    const c = t.place('A', 96);
    hide(t, c);
    const ev = t.m.dealNow(0, 'A', 112, 112 * t.S, 112 * t.S);
    assert.ok(of(ev, 'feedback').some((e) => e.id === 'miss' && e.side === 0), '有漏拍');
    return t.P.rb.streak;
  };
  assert.equal(run(() => {}), 0, '沒被遮住 → 歸零');
  assert.equal(run((t) => { t.P.fogUntil = 104; }), 2, '霧化中');
  assert.equal(run((t) => { t.P.smoke = { until: 104, ids: ['A'] }; }), 2, '煙霧蓋住這一軌');
  assert.equal(run((t) => { t.P.smoke = { until: 104, ids: ['S'] }; }), 0, '煙霧在別軌不算');
  assert.equal(run((t, c) => { t.P.flickCover = { A: { ms: 600, until: c.t0 + 0.6 } }; }), 2, '甩牌牌背蓋住');
  assert.equal(run((t) => { t.P.fogUntil = 90; }), 0, '霧化在這張牌落下前就結束 → 歸零');
});

test('NOVA 漏拍不打斷 NOVA 的連續次數（拍歪、拍錯、太慢照舊歸零）', () => {
  const t = mk();
  t.N.rb = { streak: 3, feverUntil: 0, feverNeed: 8 };
  t.m.place(1, 'A', null, { num: 7, color: 'RED', sym: '●', trap: false, fx: null, slapped: false, t0: 96 * t.S, step: 96 });
  t.m.dealNow(1, 'A', 112, 112 * t.S, 112 * t.S);
  assert.equal(t.N.combo, 0, '連擊照舊歸零');
  assert.equal(t.N.rb.streak, 3, '律動連續次數保留');
});

test('發牌時長按旗標：約 30%，雙方同一步同一張；不是長按牌拍中不開長按', () => {
  const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 11, mode: 'song', kind: 'match' });
  const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
  const dk = BA.buildDeck({ seed: 11, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
  env.deck = () => dk;
  const m = BA.createMatch({ env, loadout: [], init: { world: { rhythm: RC() }, nova: { on: true }, ai: { skill: 0, castChance: 0, harmChance: 0, delayMin: 9, delayMax: 9 } } });
  const mine = {}, novas = {};
  m.on((e) => { if (e.type === 'deal' && e.side === 0) mine[e.track + e.step] = !!e.card.hold; if (e.type === 'aiDeal') novas[e.track + e.step] = !!m.sides[1].tops[e.track].hold; });
  const STEP = env.step();
  for (let step = 0; step < env.totalSteps; step++) { BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t: step * STEP, novaOn: true, push: (e) => m.enqueue(e) }); m.advance(step * STEP); }
  const keys = Object.keys(mine), holds = keys.filter((k) => mine[k]).length;
  assert.ok(keys.length > 50);
  assert.ok(holds / keys.length > 0.2 && holds / keys.length < 0.4, `長按比例 ${holds}/${keys.length}`);
  for (const k of keys) if (k in novas) assert.equal(novas[k], mine[k], '雙方同一張 ' + k);
});

test('v3 長按牌保護：同一軌下一張在 4 拍內就不當長按牌（按住時那一軌不會來新牌）', () => {
  for (const id of ['echo', 'tempest', 'redline']) {
    const ch = BA.rhythmChart(BA.charts[id], 2, 3, 77);
    const env = BA.matchEnvFromChart(ch, { songStart: 0, seed: 11, mode: 'song', kind: 'match' });
    const plan = BA.planDeals(ch, { holdSteps: BA.CONFIG.linkHoldSteps });
    const dk = BA.buildDeck({ seed: 11, chart: ch, slots: plan.list, dropChance: 0 });
    env.deck = () => dk;
    const m = BA.createMatch({ env, loadout: [], init: { world: { rhythm: { ...RC(), rot: 3 } }, nova: { on: false } } });
    let holds = 0;
    m.on((e) => {
      if (e.type !== 'deal' || e.side !== 0 || !e.card.hold) return;
      holds++;
      const ns = dk.nextSlotAfter(e.track, e.step);
      assert.ok(ns === null || ns - e.step >= 16, `${id} ${e.track}@${e.step} 長按牌下一張在 ${ns - e.step} 步後`);
    });
    const STEP = env.step();
    for (let step = 0; step < env.totalSteps; step++) { BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t: step * STEP, novaOn: false, push: (e) => m.enqueue(e) }); m.advance(step * STEP); }
    assert.ok(holds > 10, `${id} 仍有長按牌（${holds}）`);
  }
});

test('NOVA 踩拍：依 novaOnBeat 的機率在拍擊點出手，ON BEAT 加分與倍率規則和玩家相同', () => {
  const run = (p) => {
    const env = BA.matchEnvFromChart(chart, { songStart: 0, seed: 5, mode: 'song', kind: 'match' });
    const plan = BA.planDeals(chart, { holdSteps: BA.CONFIG.linkHoldSteps });
    const dk = BA.buildDeck({ seed: 5, chart, slots: plan.list, dropChance: 0, ablPicker: () => 'FOG' });
    env.deck = () => dk;
    const nv = BA.CONFIG.nova.normal;
    const m = BA.createMatch({ env, loadout: [], init: { world: { rhythm: RC({ novaOnBeat: p }) }, nova: { on: true }, ai: { skill: 0.9, castChance: 0, harmChance: 0, delayMin: nv.delayMin, delayMax: nv.delayMax } } });
    const ev = []; m.on((e) => ev.push(e));
    const STEP = env.step();
    for (let step = 0; step < env.totalSteps + 16; step++) { if (step < env.totalSteps) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t: step * STEP, novaOn: true, push: (e) => m.enqueue(e) }); m.advance(step * STEP); }
    const hits = of(ev, 'aiAct').filter((e) => e.res === 'hit').length, on = of(ev, 'rhythm').filter((e) => e.side === 1 && e.kind === 'onbeat').length;
    return { hits, on, rate: on / hits, score: m.sides[1].score };
  };
  const lo = run(0), hi = run(1);
  assert.ok(lo.hits > 20 && hi.hits > 20);
  assert.ok(hi.rate > 0.95, `novaOnBeat 1 → 幾乎全踩拍 ${hi.rate}`);
  assert.ok(lo.rate < 0.3, `novaOnBeat 0 → 只有剛好落在窗口的 ${lo.rate}`);
  assert.ok(hi.score > lo.score, 'NOVA 踩拍拿到律動分');
});

test('沒有 world.rhythm（舊回放、既有 golden）：沒有任何律動欄位與事件', () => {
  const t = mk({ rhythm: null });
  t.place('A', 64); const ev = t.slapAt('A', 64 * t.S + t.B);
  assert.equal(of(ev, 'rhythm').length, 0);
  assert.ok(!JSON.stringify(t.m.snapshot()).includes('"rb"'));
  assert.equal(t.m.input(0, { type: 'release', track: 'A' }, 64 * t.S + 3 * t.B).length, 0);
});

test('回放碼：release ↔ 小寫 a s d f，不會被當成拍牌或甩牌', () => {
  for (const id of ['A', 'S', 'D', 'F']) {
    const code = BA.replayCode({ type: 'release', track: id });
    assert.equal(code, id.toLowerCase());
    assert.deepEqual(BA.replayAct(code), { type: 'release', track: id });
  }
  assert.deepEqual(BA.replayAct('A'), { type: 'slap', track: 'A' });
  assert.deepEqual(BA.replayAct('v'), { type: 'flick', dir: 1 });
});
