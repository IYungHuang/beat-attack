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

// ---- W18a 悍馬燻煙（Task 5）：載具演出拆分、悍馬路線 A／B、煙雲透明度 ----
const LH = 432;                       // 悍馬車長：1.6 × 兩軌間距 270（BA.sceneVehicles.smoke.len）
const PH = (T) => ({ ...P2(T), len: LH });  // 沿用 4 軌 FOUR 版面：目標 x ∓135、z 70
const HUM_HL = 0.5, HUM_HW = 0.345;   // 悍馬半長、半寬（車長 = 1；模型 size [1, 0.511, 0.690]）
// 車身矩形（地板上）是否碰到牌堆（z = p.z、x ∈ p.x ± 66 的一條線段）
const hitsPile = (c, p, L) => {
  const ca = Math.cos(c.ang), sa = Math.sin(c.ang);
  for (let k = 0; k <= 12; k++) {
    const px = p.x - 66 + 132 * k / 12 - c.x, pz = p.z - c.z;
    const lx = px * ca + pz * sa, lz = -px * sa + pz * ca;
    if (Math.abs(lx) <= HUM_HL * L && Math.abs(lz) <= HUM_HW * L) return true;
  }
  return false;
};
// 車身不穿過牌堆（兩條路線全程）：車身矩形都不能碰到牌堆線段。
for (const route of ['A', 'B']) test(`sceneHummerPath ${route}：各預告長度時間嚴格遞增；預告最高速 ≤ 1600；tauEnd 時 alpha = 0；車身不穿過牌堆`, () => {
  for (const T of [-1.0, -1.5, -2.5, -4]) {
    const wp = BA.sceneHummerPath(PH(T), route);
    for (let i = 1; i < wp.length; i++) assert.ok(wp[i][0] > wp[i - 1][0], `${route} T=${T}: 第 ${i} 點 ${wp[i][0]} ≤ ${wp[i - 1][0]}`);
    assert.equal(wp[0][0], T);
    let vmax = 0;
    for (let t = T + 0.02; t <= -0.45; t += 0.01) { const a = BA.sceneHummerAt(wp, t - 0.01, LH), b = BA.sceneHummerAt(wp, t + 0.01, LH); vmax = Math.max(vmax, Math.hypot(b.x - a.x, b.z - a.z) / 0.02); }
    assert.ok(vmax <= 1600, `${route} T=${T}: ${vmax.toFixed(0)}`);
    assert.equal(BA.sceneHummerAt(wp, BA.sceneVehicles.smoke.tauEnd + 0.01, LH).alpha, 0);
    assert.ok(BA.sceneHummerAt(wp, T, LH).alpha <= 0.02 && BA.sceneHummerAt(wp, T, LH).lights >= 0.99, `${route} T=${T}: 開頭只看得到車燈`);
    for (let t = T; t <= BA.sceneVehicles.smoke.tauEnd; t += 0.01) {
      const c = BA.sceneHummerAt(wp, t, LH);
      // 路線 B 的停車點若走了 RH7 退路（wp.stopFallback，為了留在畫面內接受壓到目標牌堆），全程只要求不碰非目標牌堆
      for (const p of PILES.filter((q) => !(route === 'B' && wp.stopFallback) || (q.x !== -135 && q.x !== 135))) assert.ok(!hitsPile(c, p, LH), `${route} T=${T}: tau ${t.toFixed(2)} 車 (${c.x.toFixed(0)}, ${c.z.toFixed(0)}, ${c.ang.toFixed(2)}) 碰到牌堆 ${p.x}`);
      assert.ok(c.burn >= 0 && c.burn <= 1);
    }
  }
});

test('悍馬 A：tau 0 在兩軌中點前方（z = zF + 0.5L）、車頭朝 dir；tau 0.6 在 xm + dir·(|x2 − x1|/2 + 1.2L)；tau −0.4～0.6 burn = 1；tau −0.6 起車中心 z 一直 > 牌堆 z + 100', () => {
  for (const T of [-1.0, -2.5]) {
    const wp = BA.sceneHummerPath(PH(T), 'A'), L = LH, zA = 70 + 0.5 * L;
    const c0 = BA.sceneHummerAt(wp, 0, L);
    assert.ok(Math.abs(c0.x) < 1 && c0.z >= 170 && Math.abs(c0.z - zA) < 1, `tau 0 (${c0.x}, ${c0.z})`);
    assert.ok(Math.abs(Math.cos(c0.ang) - 1) < 0.01, `tau 0 車頭 ${c0.ang}`);   // xm = 0 → dir = +1
    const c6 = BA.sceneHummerAt(wp, 0.6, L);
    assert.ok(Math.abs(c6.x - (135 + 1.2 * L)) < 1 && Math.abs(c6.z - zA) < 1, `tau 0.6 (${c6.x}, ${c6.z})`);
    const cm = BA.sceneHummerAt(wp, -0.6, L);
    assert.ok(Math.abs(cm.x + (135 + 1.2 * L)) < 1 && Math.abs(cm.z - zA) < 1, `tau −0.6 (${cm.x}, ${cm.z})`);
    for (let t = -0.4; t <= 0.6 + 1e-9; t += 0.02) assert.equal(BA.sceneHummerAt(wp, t, L).burn, 1, `tau ${t.toFixed(2)}`);
    assert.equal(BA.sceneHummerAt(wp, -1.0, L).burn, 0);
    assert.equal(BA.sceneHummerAt(wp, 1.5, L).burn, 0);
    for (let t = -0.6; t <= BA.sceneVehicles.smoke.tauEnd; t += 0.01) {
      const c = BA.sceneHummerAt(wp, t, L);
      for (const p of PILES) assert.ok(c.z > p.z + 100, `tau ${t.toFixed(2)} z ${c.z.toFixed(0)}`);
    }
  }
  // 兩軌在右半邊（xm > 0）→ dir = −1：從右側開進來、往左開過
  const wpR = BA.sceneHummerPath({ ...PH(-2.5), x1: 135, x2: 400, z2: -60 }, 'A');
  const r0 = BA.sceneHummerAt(wpR, 0, LH);
  assert.ok(Math.abs(r0.x - 267.5) < 1 && Math.abs(r0.z - (70 + 0.5 * LH)) < 1 && Math.cos(r0.ang) < -0.99, `dir −1：(${r0.x}, ${r0.z}, ${r0.ang})`);
});

test('悍馬 B：tau −0.45 停在兩軌旁邊 (dir 側牌堆外緣 + dir·0.6L, zF + 0.35L)；−0.45～0 速度 ≤ 5 px/s、車尾對準兩軌中心（≤ 0.2 rad）；tau 0～1.2 burn = 1；之後往 dir 側離開', () => {
  for (const T of [-1.0, -1.5, -2.5, -4]) {
    const wp = BA.sceneHummerPath(PH(T), 'B'), L = LH;
    const s = BA.sceneHummerAt(wp, -0.45, L);
    // RH7 取代 RH2 的 0.6L／zF + 0.35L：停在 dir 側、離兩軌外緣 ≥ 0 的地方，z 不比 zF + 0.1L 近牌堆，車身 ≥ 70 % 在畫面內
    assert.ok(s.x > 135 && s.z >= 70 + 0.1 * L - 1 && onScreenFrac(s, L) >= 0.7, `T=${T}: 停車點 (${s.x}, ${s.z})`);
    for (let t = -0.45; t <= 0 + 1e-9; t += 0.01) {
      const a = BA.sceneHummerAt(wp, t - 0.01, L), b = BA.sceneHummerAt(wp, t + 0.01, L), c = BA.sceneHummerAt(wp, t, L);
      const v = Math.hypot(b.x - a.x, b.z - a.z) / 0.02;
      assert.ok(v <= 5, `T=${T}: tau ${t.toFixed(2)} 速度 ${v.toFixed(2)}`);
      const tail = c.ang + Math.PI, toPair = Math.atan2(70 - c.z, 0 - c.x);   // 車尾方向 vs 車 → 兩軌中心 (xm, zF)
      let d = tail - toPair; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      assert.ok(Math.abs(d) <= 0.2, `T=${T}: tau ${t.toFixed(2)} 車尾偏 ${d.toFixed(3)}`);
      assert.equal(c.slip, 0);
    }
    for (let t = 0; t <= 1.2 + 1e-9; t += 0.02) assert.equal(BA.sceneHummerAt(wp, t, L).burn, 1, `T=${T}: tau ${t.toFixed(2)}`);
    assert.equal(BA.sceneHummerAt(wp, 2.0, L).burn, 0);
    // 燒胎時原地不動
    const b0 = BA.sceneHummerAt(wp, 0, L), b1 = BA.sceneHummerAt(wp, 1.2, L);
    assert.ok(Math.hypot(b1.x - b0.x, b1.z - b0.z) < 2, `T=${T}: 燒胎時移動 ${Math.hypot(b1.x - b0.x, b1.z - b0.z)}`);
    // J 型迴轉後往 dir（+x）側離開
    const e = BA.sceneHummerAt(wp, 2.5, L);
    assert.ok(e.x > s.x + 400, `T=${T}: tau 2.5 x ${e.x.toFixed(0)}`);
  }
});

test('sceneVehicles.car 與現行相同：tauEnd 3.45、lenK 1、impacts true；sceneCarPath === sceneVehicles.car.path；cues 同 plan()＋start()', () => {
  const V = BA.sceneVehicles.car;
  assert.equal(V.kind, 'car'); assert.equal(V.model, 'PREDATOR');
  assert.equal(V.tauEnd, 3.45); assert.equal(V.lenK, 1); assert.equal(V.impacts, true);
  assert.equal(BA.sceneCarPath, V.path); assert.equal(BA.sceneCarAt, V.at); assert.equal(BA.sceneTauEnd, V.tauEnd);
  assert.equal(BA.sceneCarAt(BA.sceneCarPath(P2(-2.5)), 1, 600).burn, 0);
  for (const T of [-1.0, -2.5]) {
    // plan()：[T + 0.05 carRev, 0 null]；start() 再推 [T + 0.4|T| carDrift, drift2 carDrift, −0.5 carRev, DONUT0 carDrift]
    assert.deepEqual(V.cues(T, null), [
      { at: T + 0.05, kind: 'carRev' }, { at: 0, kind: null },
      { at: T + 0.40 * -T, kind: 'carDrift' }, { at: Math.min(T + 0.58 * -T, -0.5), kind: 'carDrift' }, { at: -0.5, kind: 'carRev' },
      { at: BA.sceneDonut[0], kind: 'carDrift' },
    ]);
  }
  const H = BA.sceneVehicles.smoke;
  assert.equal(H.kind, 'smoke'); assert.equal(H.model, 'WARDEN');
  assert.equal(H.tauEnd, 2.8); assert.equal(H.impacts, false);
  // 悍馬車長：1.6 × 兩軌間距，夾 [300, 520]（不從跑車的 C5 車長推算）
  assert.equal(H.len([{ x: -135 }, { x: 135 }]), 432);
  assert.equal(H.len([{ x: 135 }, { x: -135 }]), 432);
  assert.equal(H.len([{ x: -50 }, { x: 50 }]), 300);
  assert.equal(H.len([{ x: -400 }, { x: 400 }]), 520);
  assert.equal(H.len([{ x: 0 }]), 432);
  assert.equal(H.path, BA.sceneHummerPath); assert.equal(H.at, BA.sceneHummerAt);
  for (const r of ['A', 'B']) {
    const cs = H.cues(-2.5, r);
    for (let i = 1; i < cs.length; i++) assert.ok(cs[i].at >= cs[i - 1].at);
    cs.forEach((c) => assert.ok(c.kind === null || ['carRev', 'carDrift', 'hummerSlam', 'hummerV8', 'hummerLaunch'].includes(c.kind)));
  }
});

test('悍馬震撼瞬間（Task 9）：路線 B 在 −0.45 急停（hummerSlam＋hummerV8 到 1.2）、1.2 暴衝起步（hummerLaunch）；原本的 cue 不變；路線 A 沒有', () => {
  const H = BA.sceneVehicles.smoke, T = -2.5;
  const B = H.cues(T, 'B');
  const pick = (k) => B.filter((c) => c.kind === k);
  assert.deepEqual(pick('hummerSlam'), [{ at: -0.45, kind: 'hummerSlam', jolt: true }]);
  assert.deepEqual(pick('hummerLaunch'), [{ at: 1.2, kind: 'hummerLaunch', jolt: true }]);
  assert.deepEqual(pick('hummerV8'), [{ at: -0.45, kind: 'hummerV8', until: 1.2, burn0: 0 }]);
  assert.deepEqual(B.filter((c) => /^car/.test(c.kind)).map((c) => [c.at, c.kind]),
    [[T + 0.05, 'carRev'], [-0.45 - 0.4, 'carDrift'], [0, 'carRev'], [0.05, 'carDrift'], [1.2, 'carRev']]);
  assert.ok(!H.cues(T, 'A').some((c) => /^hummer/.test(c.kind || '')));
  // 急停時刻 = hummerAt 的 hold 開始；起步 = 燒胎窗結束（之後 hold = 0）
  const wp = BA.sceneHummerPath(PH(T), 'B');
  assert.equal(BA.sceneHummerAt(wp, -0.46, 432).hold, 0); assert.equal(BA.sceneHummerAt(wp, -0.45, 432).hold, 1);
  assert.equal(BA.sceneHummerAt(wp, 1.2, 432).hold, 1); assert.equal(BA.sceneHummerAt(wp, 1.21, 432).hold, 0);
});

test('smokeCloudAlpha：inAt 起 0.3 秒內長滿；最後 4 步線性散去；到期為 0', () => {
  const s = 0.125, until = 32;
  assert.equal(BA.smokeCloudAlpha(16, until, s), 0);
  assert.equal(BA.smokeCloudAlpha(16 + 0.3 / s, until, s), 1);
  assert.equal(BA.smokeCloudAlpha(30, until, s), 0.5);
  assert.equal(BA.smokeCloudAlpha(32, until, s), 0);
  assert.equal(BA.smokeCloudAlpha(40, until, s), 0);
  assert.ok(Math.abs(BA.smokeCloudAlpha(17.2, until, s) - 0.5) < 1e-9);
});

// ---- 修正回合 2：邊上的兩軌（FOUR 的 (−400,−135)、(135,400)；SPREAD 3 軌的 (−330,0)、(0,330)）----
// 路線 B 選「最近的非目標牌堆比較遠」的一側（邊上 = 外側）；車身仍壓到牌堆就把停車點往前推。兩條路線全程車身都不碰任何牌堆。
const SPREAD3 = [{ x: -330, z: -60 }, { x: 0, z: 70 }, { x: 330, z: -60 }];
const EDGE = [
  { name: 'FOUR (−400,−135)', piles: PILES, a: PILES[0], b: PILES[1] },
  { name: 'FOUR (135,400)', piles: PILES, a: PILES[2], b: PILES[3] },
  { name: 'FOUR (−135,135)', piles: PILES, a: PILES[1], b: PILES[2] },
  { name: 'SPREAD (−330,0)', piles: SPREAD3, a: SPREAD3[0], b: SPREAD3[1] },
  { name: 'SPREAD (0,330)', piles: SPREAD3, a: SPREAD3[1], b: SPREAD3[2] },
];
const PE = (T, c) => {
  const len = BA.sceneVehicles.smoke.len([c.a, c.b]);
  return { tauStart: T, x1: c.a.x, z1: c.a.z, x2: c.b.x, z2: c.b.z, zr: c.a.z, len, zf: Math.min(...c.piles.map((p) => p.z)), piles: c.piles, ext: { xl: -900, xr: 900, xrf: 900 } };
};
for (const route of ['A', 'B']) test(`悍馬 ${route}：邊上的兩軌與 3 軌版面，全程車身不碰任何牌堆；預告最高速 ≤ 1600`, () => {
  for (const c of EDGE) for (const T of [-1.0, -2.5]) {
    const P = PE(T, c), wp = BA.sceneHummerPath(P, route), L = P.len;
    for (let i = 1; i < wp.length; i++) assert.ok(wp[i][0] > wp[i - 1][0]);
    for (let t = T; t <= BA.sceneVehicles.smoke.tauEnd; t += 0.01) {
      const h = BA.sceneHummerAt(wp, t, L);
      for (const p of c.piles.filter((q) => !(route === 'B' && wp.stopFallback) || (q !== c.a && q !== c.b))) assert.ok(!hitsPile(h, p, L), `${c.name} ${route} T=${T}: tau ${t.toFixed(2)} 車 (${h.x.toFixed(0)}, ${h.z.toFixed(0)}, ${h.ang.toFixed(2)}) 碰到牌堆 ${p.x}`);
    }
    let vmax = 0;
    for (let t = T + 0.02; t <= -0.45; t += 0.01) { const a = BA.sceneHummerAt(wp, t - 0.01, L), b = BA.sceneHummerAt(wp, t + 0.01, L); vmax = Math.max(vmax, Math.hypot(b.x - a.x, b.z - a.z) / 0.02); }
    assert.ok(vmax <= 1600, `${c.name} ${route} T=${T}: ${vmax.toFixed(0)}`);
  }
});
test('悍馬 B（邊上的兩軌）：停在外側；停住時速度 ≤ 5、車尾對準兩軌中心（≤ 0.2 rad）；tau 0～1.2 burn = 1', () => {
  for (const c of EDGE) for (const T of [-1.0, -2.5]) {
    const P = PE(T, c), wp = BA.sceneHummerPath(P, 'B'), L = P.len;
    const xm = (c.a.x + c.b.x) / 2, zm = (c.a.z + c.b.z) / 2, s = BA.sceneHummerAt(wp, -0.45, L);
    const others = c.piles.filter((p) => p !== c.a && p !== c.b).map((p) => p.x - xm);
    if (others.length && others.every((d) => d > 0)) assert.ok(s.x < xm, `${c.name}: 應停在左外側（${s.x.toFixed(0)}）`);
    if (others.length && others.every((d) => d < 0)) assert.ok(s.x > xm, `${c.name}: 應停在右外側（${s.x.toFixed(0)}）`);
    for (let t = -0.45; t <= 0 + 1e-9; t += 0.01) {
      const a = BA.sceneHummerAt(wp, t - 0.01, L), b = BA.sceneHummerAt(wp, t + 0.01, L), h = BA.sceneHummerAt(wp, t, L);
      assert.ok(Math.hypot(b.x - a.x, b.z - a.z) / 0.02 <= 5, `${c.name} T=${T}: tau ${t.toFixed(2)} 在動`);
      let d = h.ang + Math.PI - Math.atan2(zm - h.z, xm - h.x); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      assert.ok(Math.abs(d) <= 0.2, `${c.name} T=${T}: 車尾偏 ${d.toFixed(3)}`);
    }
    for (let t = 0; t <= 1.2 + 1e-9; t += 0.05) assert.equal(BA.sceneHummerAt(wp, t, L).burn, 1);
  }
});

// ---- 修正回合 3（裁決 RH7）：路線 B 停車時，悍馬車身投影後 ≥ 70 % 在 1280×800 畫面內 ----
require('../src/sceneFloor.js');
const GAME_ST = { vw: 1280, vh: 800, persp: 1100, ox: 640, oy: 288, sx: 640, sy: 432, scale: 1, zoom: 0, tilt: 9, yaw: 0 };
// 車身矩形（地板上）投影成四邊形，用螢幕像素網格取樣：落在畫面內的比例（與 sceneFx 內的多邊形裁切法互相獨立）
function onScreenFrac(h, L, st = GAME_ST) {
  const ca = Math.cos(h.ang), sa = Math.sin(h.ang), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    const lx = u * 0.5 * L, lz = v * 0.345 * L, p = BA.sceneFloor.project(st, h.x + lx * ca - lz * sa, 210, h.z + lx * sa + lz * ca);
    return p;
  });
  const xs = q.map((p) => p.x), ys = q.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const inside = (px, py) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], c = (b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x); s += c > 0 ? 1 : -1; } return Math.abs(s) === 4; };
  let tot = 0, on = 0;
  for (let px = x0 + 1; px < x1; px += 4) for (let py = y0 + 1; py < y1; py += 4) if (inside(px, py)) { tot++; if (px >= 0 && px <= st.vw && py >= 0 && py <= st.vh) on++; }
  return tot ? on / tot : 0;
}
const FIVE = [{ x: -520, z: -60 }, { x: -260, z: 70 }, { x: 0, z: 70 }, { x: 260, z: 70 }, { x: 520, z: -60 }];
const LAYOUT3 = [
  { name: '3 軌', piles: SPREAD3, pairs: [[0, 1], [1, 2]] },
  { name: '4 軌', piles: PILES, pairs: [[0, 1], [2, 3]] },
  { name: '5 軌', piles: FIVE, pairs: [[0, 1], [3, 4]] },
];
test('悍馬 B（RH7）：3／4／5 軌的最左、最右兩軌，停車時車身 ≥ 70 % 在 1280×800 畫面內；車身不壓任何牌堆（做不到時至少仍在畫面內）', () => {
  for (const lay of LAYOUT3) for (const [i, j] of lay.pairs) for (const T of [-1.0, -2.5]) {
    const c = { piles: lay.piles, a: lay.piles[i], b: lay.piles[j] }, P = PE(T, c), L = P.len;
    const wp = BA.sceneHummerPath(P, 'B'), s = BA.sceneHummerAt(wp, -0.45, L), f = onScreenFrac(s, L);
    assert.ok(f >= 0.7, `${lay.name} (${c.a.x},${c.b.x}) T=${T}: 停車點 (${s.x.toFixed(0)}, ${s.z.toFixed(0)}) 畫面內 ${(f * 100).toFixed(0)} %`);
    // 壓到牌堆只允許出現在文件化的退路（wp.stopFallback）：為了維持 ≥ 70 % 在畫面內，接受最接近讓開的位置
    if (lay.piles.some((p) => hitsPile(s, p, L))) assert.ok(wp.stopFallback, `${lay.name} (${c.a.x},${c.b.x}) T=${T}: 壓到牌堆卻沒有標記 stopFallback`);
    assert.ok(!lay.piles.some((p) => p !== c.a && p !== c.b && hitsPile(s, p, L)), `${lay.name} (${c.a.x},${c.b.x}) T=${T}: 壓到非目標牌堆`);
  }
});

// ---- W18a Task 8：hummerAt 輸出姿態輸入（al／at／hold／ph）、路線 B 急煞滑行與暴衝起步、車頭方向帶延遲 ----
test('sceneHummerAt：同 tau 同結果（al、at、hold、ph 確定性）；數值有限', () => {
  const wp = BA.sceneHummerPath(PH(-2.5), 'B');
  for (let t = -2.5; t <= 3.2; t += 0.05) {
    const a = BA.sceneHummerAt(wp, t, LH), b = BA.sceneHummerAt(wp, t, LH);
    assert.deepEqual(a, b);
    for (const k of ['al', 'at', 'ph']) assert.ok(Number.isFinite(a[k]), `${k}@${t}`);
  }
});

test('sceneHummerAt 路線 B：急煞（al 強烈為負）→ 停住（al ≈ 0、hold = 1）→ 暴衝起步（al 強烈為正）', () => {
  for (const T of [-2.5, -1.6, -1.1]) {
    const wp = BA.sceneHummerPath(PH(T), 'B'), at = (t) => BA.sceneHummerAt(wp, t, LH);
    let minAl = 0, maxAl = 0;
    for (let t = -0.95; t < -0.45; t += 0.01) minAl = Math.min(minAl, at(t).al);
    for (let t = 1.2; t < 1.9; t += 0.01) maxAl = Math.max(maxAl, at(t).al);
    assert.ok(minAl < -4, `T=${T} 急煞 al ${minAl.toFixed(2)}`);
    assert.ok(maxAl > 4, `T=${T} 起步 al ${maxAl.toFixed(2)}`);
    for (const t of [-0.2, 0.3, 0.9]) { const s = at(t); assert.equal(s.hold, 1); assert.ok(Math.abs(s.al) < 0.05 && Math.abs(s.at) < 0.05, `停住時加速度 ≈ 0（${s.al}, ${s.at}）`); }
    assert.equal(at(-1.0).hold, 0); assert.equal(at(1.5).hold, 0);
    assert.equal(at(-0.45).ph, 0); assert.equal(at(0.5).ph, 0.5); assert.ok(at(0.5).ph > at(0.2).ph);
  }
});

test('sceneHummerAt 路線 B：起步時車頭方向帶延遲（落後行進方向，之後追上），不是釘在軌道切線上', () => {
  const wp = BA.sceneHummerPath(PH(-2.5), 'B');
  let maxSlip = 0;
  for (let t = 1.25; t < 1.9; t += 0.025) maxSlip = Math.max(maxSlip, Math.abs(BA.sceneHummerAt(wp, t, LH).slip));
  assert.ok(maxSlip > 0.05, `起步有車頭落後（slip ${maxSlip.toFixed(3)}）`);
  assert.ok(Math.abs(BA.sceneHummerAt(wp, 2.8, LH).slip) < 0.1, '駛離後追上行進方向');
});
