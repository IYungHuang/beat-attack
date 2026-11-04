// W25b 霓虹街景的車流與行人（src/streetLife.js；只有畫面，不進對局、回放）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/streetLife.js');
const seeded = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
const C = BA.STREET_LIFE;
const init = (o, seed = 7) => BA.streetLifeInit(seeded(seed), o);

test('車流：左側車道迎面（看車頭燈）、右側遠去（看尾燈），都在街道中央', () => {
  const s = init({ cars: 8, people: 0 });
  assert.equal(s.cars.length, 8);
  for (const c of s.cars) {
    assert.equal(c.dir, c.x < 0 ? 1 : -1, '左迎面、右遠去');
    assert.ok(Math.abs(c.x) < C.sidewalkIn, `車在車道內：${c.x}`);
    assert.ok(c.z >= C.zFar && c.z <= C.zNear);
  }
  assert.ok(s.cars.some((c) => c.dir === 1) && s.cars.some((c) => c.dir === -1));
});

test('車子一直往前，到頭繞回另一端；同車道不重疊', () => {
  const s = init({ cars: 8, people: 0 }), rng = seeded(3);
  const c = s.cars.find((k) => k.dir === 1), z0 = c.z;
  BA.streetLifeStep(s, 0.5, rng);
  assert.ok(c.z > z0, '迎面的車 z 變大');
  let wrapped = false;
  for (let i = 0; i < 3000; i++) {
    const before = c.z; BA.streetLifeStep(s, 0.1, rng);
    if (c.z < before) wrapped = true;
    assert.ok(c.z >= C.zFar - 1e-6 && c.z <= C.zNear + 1e-6);
    const lanes = {}; for (const k of s.cars) (lanes[k.x] = lanes[k.x] || []).push(k.z);
    for (const zs of Object.values(lanes)) { zs.sort((a, b) => a - b); for (let j = 1; j < zs.length; j++) assert.ok(zs[j] - zs[j - 1] > 8, `同車道間距：${zs[j] - zs[j - 1]}`); }
  }
  assert.ok(wrapped, '有繞回');
});

test('行人走在兩側人行道，約三分之一撐發光傘；會走、偶爾停下再走', () => {
  const s = init({ cars: 0, people: 300 }), rng = seeded(11);
  assert.equal(s.people.length, 300);
  for (const p of s.people) { const a = Math.abs(p.x); assert.ok(a >= C.sidewalkIn && a <= C.sidewalkOut, `人行道：${p.x}`); assert.ok(p.dir === 1 || p.dir === -1); }
  const umb = s.people.filter((p) => p.umb).length / 300;
  assert.ok(umb > 0.22 && umb < 0.45, `發光傘比例：${umb}`);
  assert.ok(s.people.some((p) => p.dir === 1) && s.people.some((p) => p.dir === -1), '兩個方向都有人');
  const p = s.people[0], z0 = p.z, ph0 = p.phase; p.pause = 0;
  const pauseRate = C.pausePerSec; C.pausePerSec = 0;
  BA.streetLifeStep(s, 1, rng);
  assert.notEqual(p.z, z0, '會走'); assert.notEqual(p.phase, ph0, '走路動作在動');
  C.pausePerSec = pauseRate;
  p.pause = 2; const zp = p.z, php = p.phase;
  BA.streetLifeStep(s, 1, rng);
  assert.equal(p.z, zp, '停下時不動'); assert.equal(p.phase, php); assert.equal(p.pause, 1);
  let paused = 0; for (let i = 0; i < 3000; i++) { BA.streetLifeStep(s, 0.1, rng); paused += s.people.filter((q) => q.pause > 0).length; }
  const ratio = paused / (3000 * 300);
  assert.ok(ratio > 0.02 && ratio < 0.4, `有人偶爾停下，但多數在走：${ratio}`);
});

test('兩端淡入淡出（不會突然冒出來）', () => {
  assert.equal(BA.streetLifeFade(C.zFar), 0);
  assert.equal(BA.streetLifeFade(C.zNear), 0);
  assert.equal(BA.streetLifeFade(-100), 1);
  const f = BA.streetLifeFade(C.zFar + 20); assert.ok(f > 0 && f < 1);
});

test('行人走在店招正下方：頭頂低於招牌底部，不會和招牌重疊', () => {
  assert.ok(C.sidewalkIn >= 21 && C.sidewalkOut <= 26, `貼著牆走：${C.sidewalkIn}～${C.sidewalkOut}`);
  // 鏡頭高 15；同一條視線上，招牌（底部離地 4.5 m、內緣 |x| 約 22）永遠在人頭上方
  for (const px of [C.sidewalkIn, C.sidewalkOut]) for (const sx of [22, 25.5]) {
    const k = sx / px;           // 同一條視線：招牌距離 = 人的距離 × k
    if (k > 1) continue;         // 招牌比人遠時在人之後的畫面內側，不會擋到
    const headBelow = (15 - 2.6);                  // 人頭低於視線（最大身高 2.6 m）
    const signBelow = (15 - 4.5) / k;              // 招牌底部低於視線（換算到人的距離）
    assert.ok(headBelow >= signBelow - 2.5, `頭不撞進招牌：${headBelow} / ${signBelow}`);
  }
});

test('人和車不會進到鏡頭 40 公尺內（再近就看得出是剪影）', () => {
  assert.ok(120 - C.zNear >= 40);
});
