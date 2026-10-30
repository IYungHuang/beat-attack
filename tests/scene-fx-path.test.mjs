// W18a 跑車路徑（src/sceneFx.js 的 BA.sceneCarPath）：檢查點時間必須嚴格遞增，預告很短（tauStart 接近 −1.0）時也一樣，
// 否則 Hermite 內插會讓車跳一段。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/sceneFx.js');

const P = (T) => ({ tauStart: T, x1: -135, z1: 70, x2: 135, z2: 70, zr: 70, len: 600, ext: { xl: -900, xr: 900, xrf: 900 } });

test('sceneCarPath：各種預告長度下檢查點時間嚴格遞增', () => {
  for (const T of [-1.0, -1.03, -1.07, -1.1, -1.5, -2.5, -4]) {
    const wp = BA.sceneCarPath(P(T));
    for (let i = 1; i < wp.length; i++) assert.ok(wp[i][0] > wp[i - 1][0], `T=${T}: 第 ${i} 點 ${wp[i][0]} ≤ 前一點 ${wp[i - 1][0]}`);
    assert.equal(wp[0][0], T);
  }
});

test('sceneCarPath：長預告時第二次轉向點不變（T + 0.58|T|）', () => {
  const wp = BA.sceneCarPath(P(-2.5));
  assert.ok(Math.abs(wp[3][0] - (-2.5 + 0.58 * 2.5)) < 1e-9);
});

// ---- 動作調整（製作人回饋 2026-10-30）：預告從遠處駛來、撞後開往遠處挑釁甩尾後離場 ----
// 4 軌 FOUR 版面：目標 D／S（x ∓135、z 70），非目標 x ±400、z −60（最遠軌 z = −60）
const PILES = [{ x: -400, z: -60 }, { x: -135, z: 70 }, { x: 135, z: 70 }, { x: 400, z: -60 }];
const P2 = (T) => ({ ...P(T), zf: -60, piles: PILES, ext: { xl: -900, xr: 900, xrf: 900, xrd: 1100 } });

test('sceneCarPath（新路線）：各種預告長度下時間嚴格遞增；出生點在最遠軌後方 1600～2000（短預告按比例）、車速有上限', () => {
  for (const T of [-1.0, -1.07, -1.5, -2.5, -4]) {
    const wp = BA.sceneCarPath(P2(T));
    for (let i = 1; i < wp.length; i++) assert.ok(wp[i][0] > wp[i - 1][0], `T=${T}: 第 ${i} 點 ${wp[i][0]} ≤ 前一點 ${wp[i - 1][0]}`);
    assert.equal(wp[0][0], T);
    // 預告 ≥ 1.6 秒：出生點在最遠軌後 1600～2000；更短的預告按比例拉近（每秒 1000 px、至少 1000），免得車速太誇張
    const back = -60 - wp[0][2];
    if (-T >= 1.6) assert.ok(back >= 1600 && back <= 2000, `T=${T}: 出生點在最遠軌後 ${back}`);
    else assert.ok(back >= 1000 && Math.abs(back - 1000 * -T) < 1e-6, `T=${T}: 短預告出生點在最遠軌後 ${back}`);
    let vmax = 0;
    for (let t = T + 0.02; t <= -0.45; t += 0.01) { const a = BA.sceneCarAt(wp, t - 0.01, 600), b = BA.sceneCarAt(wp, t + 0.01, 600); vmax = Math.max(vmax, Math.hypot(b.x - a.x, b.z - a.z) / 0.02); }
    assert.ok(vmax <= 3200, `T=${T}: 預告最高速 ${vmax.toFixed(0)} px/s ≤ 3200`);
    // 撞擊點不變：−0.45 對準、0 在第一軌前、0.30 在第二軌前
    const at = (t) => wp.find((p) => Math.abs(p[0] - t) < 1e-9);
    assert.deepEqual(at(-0.45).slice(1), [-135 - 0.8 * 600, 160]);
    assert.deepEqual(at(0).slice(1), [-135, 160]);
    assert.deepEqual(at(0.30).slice(1), [135, 160]);
  }
});

test('sceneCarAt：預告一路朝鏡頭開近；車身 0.4 秒內淡入，車燈一開始就亮', () => {
  const wp = BA.sceneCarPath(P2(-2.5));
  const c0 = BA.sceneCarAt(wp, -2.5, 600), c1 = BA.sceneCarAt(wp, -2.3, 600), c2 = BA.sceneCarAt(wp, -2.1, 600);
  assert.ok(c0.alpha <= 0.02 && c1.alpha > 0.3 && c1.alpha < 0.7 && c2.alpha >= 0.999, `alpha ${c0.alpha} ${c1.alpha} ${c2.alpha}`);
  assert.ok(c0.lights >= 0.99, '一開始只看得到車燈');
  // 到第二次甩尾為止一路開近（z 不後退）；之後轉進衝撞線時允許甩尾帶出的小幅回落（≤ 60px）
  let z = -Infinity;
  for (let t = -2.5; t <= -0.45 + 1e-9; t += 0.05) {
    const c = BA.sceneCarAt(wp, t, 600);
    assert.ok(c.z >= z - (t <= -1.05 ? 1 : 60), `tau ${t.toFixed(2)} z ${c.z.toFixed(0)} 往後退（最大 ${z.toFixed(0)}）`);
    z = Math.max(z, c.z);
  }
});

test('sceneCarAt：撞後減速、開往遠處（不在牌堆前方）、挑釁甩尾 ≥ 360°、結束前淡出', () => {
  for (const T of [-1.0, -2.5]) {
    const wp = BA.sceneCarPath(P2(T)), E = BA.sceneTauEnd;
    const sp = (t) => { const a = BA.sceneCarAt(wp, t - 0.01, 600), b = BA.sceneCarAt(wp, t + 0.01, 600); return Math.hypot(b.x - a.x, b.z - a.z) / 0.02; };
    const vHit = sp(0.15);
    let vMin = Infinity, tMin = 0;
    for (let t = 0.35; t <= BA.sceneDonut[0] - 0.05; t += 0.01) { const v = sp(t); if (v < vMin) { vMin = v; tMin = t; } }
    assert.ok(vMin <= 0.45 * vHit, `T=${T}: 撞後最低速 ${vMin.toFixed(0)}（tau ${tMin.toFixed(2)}）≤ 衝撞速度 ${vHit.toFixed(0)} 的 45%`);
    let turn = 0, prev = null, zMinDonut = Infinity, zMaxDonut = -Infinity;
    for (let t = 1.3; t <= E + 1e-9; t += 0.01) {
      const c = BA.sceneCarAt(wp, t, 600);
      for (const p of PILES) assert.ok(!(c.z >= p.z && Math.abs(c.x - p.x) <= 66), `T=${T}: tau ${t.toFixed(2)} 車 (${c.x.toFixed(0)}, ${c.z.toFixed(0)}) 在牌堆 ${p.x} 前方`);
      if (t >= BA.sceneDonut[0] - 0.2 && t <= BA.sceneDonut[1] + 0.05) {
        if (prev !== null) { let d = c.ang - prev; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; turn += d; }
        prev = c.ang;
        if (c.smoke > 1) { zMinDonut = Math.min(zMinDonut, c.z); zMaxDonut = Math.max(zMaxDonut, c.z); }
      }
    }
    assert.ok(Math.abs(turn) >= 2 * Math.PI, `T=${T}: 甩尾累積 ${(turn * 180 / Math.PI).toFixed(0)}°`);
    assert.ok(zMaxDonut <= -60 - 600, `T=${T}: 甩尾位置 z ≤ 最遠軌 − 600（${zMaxDonut.toFixed(0)}）`);
    assert.ok(BA.sceneCarAt(wp, E, 600).alpha <= 0.02, `T=${T}: 結束時已淡出`);
  }
});

// ---- 修正回合（製作人：「撞擊之後車速應該慢下來」）：第二軌撞擊後車速只減不增，直到挑釁甩尾 ----
// 階段界線：BA.sceneSlowEnd（= 1.3）。0.30～SLOW_END 是看得到的慢速段（車在牌堆旁／後方），只減不增；
// 之後車已在所有牌堆後方（z < 最遠軌 − 250），才允許加速開去甩尾點（製作人裁決 B）。
test('sceneCarAt：撞後慢速段（0.30～SLOW_END）車速只減不增（允許 10% 取樣誤差）、不超過衝撞速度；tau 0.9 ≤ 衝撞速度 60%；SLOW_END 時已在牌堆後方', () => {
  for (const T of [-1.0, -1.7, -2.5]) {
    for (const L of [450, 600, 800]) {
      const wp = BA.sceneCarPath({ ...P2(T), len: L }), SE = BA.sceneSlowEnd;
      assert.equal(SE, 1.3);
      const sp = (t) => { const a = BA.sceneCarAt(wp, t - 0.01, L), b = BA.sceneCarAt(wp, t + 0.01, L); return Math.hypot(b.x - a.x, b.z - a.z) / 0.02; };
      const vCrash = sp(0.15);
      let vMin = Infinity;
      for (let t = 0.32; t <= SE + 1e-9; t += 0.02) {
        const v = sp(t);
        assert.ok(v <= vCrash * 1.05, `T=${T} L=${L}: tau ${t.toFixed(2)} 車速 ${v.toFixed(0)} 超過衝撞速度 ${vCrash.toFixed(0)}`);
        assert.ok(v <= vMin * 1.1, `T=${T} L=${L}: tau ${t.toFixed(2)} 車速 ${v.toFixed(0)} 又加速（之前最低 ${vMin.toFixed(0)}）`);
        vMin = Math.min(vMin, v);
      }
      assert.ok(sp(0.9) <= 0.6 * vCrash, `T=${T} L=${L}: tau 0.9 車速 ${sp(0.9).toFixed(0)} ≤ 衝撞速度 ${vCrash.toFixed(0)} 的 60%`);
      const cEnd = BA.sceneCarAt(wp, SE, L);
      assert.ok(cEnd.z < -60 - 250, `T=${T} L=${L}: SLOW_END 時車 z ${cEnd.z.toFixed(0)} 已在所有牌堆後方（< 最遠軌 − 250）`);
    }
  }
});
