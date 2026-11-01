// W13a：petFx 的純函式（src/petFx.js）：時間軸、步驟表、取樣、固定種子 LCG。畫面部分在 tests/browser/pet-vfx*.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
require('../src/petFx.js');
const BA = globalThis.BA;
const LUME = { type: 'petAct', side: 0, id: 'LUME', cleared: 'LOCK', uses: 1, left: 0 };
const NOCT = { type: 'petAct', side: 0, id: 'NOCT', cleared: 'ENERGY', uses: 6, left: 5, amount: 16 };

test('總長：流明 ≤ 1100ms、宵 ≤ 900ms；步驟依時間排序、最後一步是 end', () => {
  for (const [e, max, kind] of [[LUME, 1100, 'dispel'], [{ ...LUME, refund: 4 }, 1100, 'dispel'], [NOCT, 900, 'drain']]) {
    const p = BA.petFxPlan(e, false);
    assert.equal(p.kind, kind);
    assert.ok(p.total <= max, `${kind} total ${p.total}`);
    const at = p.steps.map((s) => s.at);
    assert.deepEqual(at, [...at].sort((a, b) => a - b));
    assert.ok(at.every((t) => t >= 0 && t <= p.total));
    assert.equal(p.steps.at(-1).op, 'end');
  }
  const T = BA.PET_FX_TIMELINE;
  assert.ok(T.dispel.beam[0] >= 250 && T.dispel.beam[1] <= 450, '光束 250～450ms');
  assert.ok(T.dispel.shatter[0] >= 450 && T.dispel.shatter[1] <= 750, '碎裂 450～750ms');
  assert.equal(BA.petFxPlan({ ...LUME, refund: 4 }, false).steps.some((s) => s.op === 'refund'), true);
  assert.equal(BA.petFxPlan(LUME, false).steps.some((s) => s.op === 'refund'), false);
  // 名牌只出一次
  assert.equal(BA.petFxPlan(NOCT, false).steps.filter((s) => s.op === 'tag').length, 1);
});

test('減少動態：只回傳色閃＋名牌（宵多一步能量條立即跳），全部在 0ms', () => {
  const a = BA.petFxPlan(LUME, true), b = BA.petFxPlan(NOCT, true);
  assert.equal(a.reduced, true);
  assert.deepEqual(a.steps.map((s) => s.op).sort(), ['flash', 'tag']);
  assert.deepEqual(b.steps.map((s) => s.op).sort(), ['energy', 'flash', 'tag']);
  assert.ok([...a.steps, ...b.steps].every((s) => s.at === 0));
  assert.ok(![...a.steps, ...b.steps].some((s) => /totem|beam|stream|ghost|chip/.test(s.op)), '不建圖騰、光束、粒子、殘影');
});

test('取樣：範圍外全 0；光束只在 250～450ms 有值；寫進同一個 out 物件', () => {
  const out = {};
  assert.equal(BA.petFxSample('dispel', 300, out), out);
  assert.ok(out.beam > 0 && out.totem > 0);
  for (const t of [-1, 0, 200, 460, 1100, 5000]) assert.equal(BA.petFxSample('dispel', t, out).beam, 0, `t=${t}`);
  assert.ok(BA.petFxSample('dispel', 600, out).shatter > 0);
  const z = BA.petFxSample('drain', 900, {});
  assert.ok(Object.values(z).every((v) => v === 0));
  assert.ok(BA.petFxSample('drain', 400, {}).stream > 0);
  for (let t = 0; t < 1100; t += 7) for (const v of Object.values(BA.petFxSample('dispel', t, out))) assert.ok(v >= 0 && v <= 1);
  // 粒子依序錯開，全部在 stream 窗內走完
  assert.equal(BA.petFxParticleK(0, 8, 100), 0);
  assert.equal(BA.petFxParticleK(7, 8, 650), 1);
  assert.ok(BA.petFxParticleK(0, 8, 300) > BA.petFxParticleK(7, 8, 300));
});

test('LCG 固定種子可重現、落在 [0,1)、不碰 Math.random', () => {
  const a = BA.petFxRng(0x13e7), b = BA.petFxRng(0x13e7), c = BA.petFxRng(7);
  const xa = Array.from({ length: 50 }, a), xb = Array.from({ length: 50 }, b), xc = Array.from({ length: 50 }, c);
  assert.deepEqual(xa, xb);
  assert.notDeepEqual(xa, xc);
  assert.ok(xa.every((x) => x >= 0 && x < 1));
  const src = readFileSync(new URL('../src/petFx.js', import.meta.url), 'utf8');
  assert.ok(!/Math\.random/.test(src.replace(/\/\/.*$/gm, '')), 'petFx 不可用 Math.random');
});

test('內嵌灰階貼圖（src/petFxTex.js）：2～3 張、每張 ≤ 20KB、PNG 灰階', () => {
  const src = readFileSync(new URL('../src/petFxTex.js', import.meta.url), 'utf8');
  const uris = src.match(/data:image\/png;base64,[A-Za-z0-9+/=]+/g) || [];
  assert.ok(uris.length >= 2 && uris.length <= 3, `貼圖 ${uris.length} 張`);
  for (const u of uris) {
    const buf = Buffer.from(u.split(',')[1], 'base64');
    assert.ok(buf.length <= 20 * 1024, `${buf.length} bytes`);
    assert.equal(buf.toString('ascii', 12, 16), 'IHDR');
    assert.equal(buf[25], 0, 'color type 0＝灰階');
  }
});

test('攻擊型（裂爪 DELAY／灼痕 CASTCOST）＝attack：圖示飛向 NOVA，不走流明的解除路線（沒有 beam／dispel）', () => {
  for (const cleared of ['DELAY', 'CASTCOST']) {
    const p = BA.petFxPlan({ type: 'petAct', side: 0, id: cleared === 'DELAY' ? 'REND' : 'SCORCH', cleared, amount: 0.25, uses: 1, left: 3 }, false);
    assert.equal(p.kind, 'attack', cleared);
    const ops = p.steps.map((s) => s.op);
    assert.ok(ops.includes('totem') && ops.includes('tag') && ops.includes('end'), cleared);
    assert.ok(!ops.includes('beam') && !ops.includes('dispel'), cleared);
    assert.equal(p.total, BA.PET_FX_TIMELINE.attack.total);
  }
  assert.equal(BA.petFxPlan({ type: 'petAct', id: 'REND', cleared: 'DELAY' }, true).kind, 'attack');
});
