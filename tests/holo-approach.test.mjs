// W25c 霓虹街景中央全息由遠而近（src/holoApproach.js；只有畫面，不進對局、回放）
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/holoApproach.js');
const A = BA.HOLO_APPROACH;
const HALF = Math.tan(24 * Math.PI / 180); // 鏡頭垂直視角 48°
const CAM_Y = 15;
const frameTop = (d) => CAM_Y + HALF * d;
const frameBottom = (d) => CAM_Y - HALF * d;

test('六次出現：女體與半身像輪流，第一次是女體', () => {
  assert.deepEqual(A.dist, [620, 510, 420, 300, 230, 130]);
  for (let s = 0; s < 6; s++) assert.equal(BA.holoApproachWho(s), s % 2 ? 'bust' : 'figure');
  assert.equal(A.last, 5);
});

test('走到最後一次之後回到最遠', () => {
  const seen = []; let s = 0;
  for (let i = 0; i < 7; i++) { seen.push(s); s = BA.holoApproachNext(s); }
  assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 0]);
});

test('出現期間緩慢前進；超出範圍不會多走', () => {
  assert.equal(BA.holoApproachDist(0, 0), 620);
  assert.ok(BA.holoApproachDist(0, 0.5) < 620 && BA.holoApproachDist(0, 0.5) > BA.holoApproachDist(0, 1));
  assert.equal(BA.holoApproachDist(0, 2), BA.holoApproachDist(0, 1));
  assert.equal(BA.holoApproachDist(0, -1), 620);
});

test('看起來一路變大：每一次的起點都不小於上一次的終點', () => {
  let prev = 0;
  for (let s = 0; s < 6; s++) {
    const a = BA.holoApproachShare(s, 0), b = BA.holoApproachShare(s, 1);
    assert.ok(a >= prev, `第 ${s} 次起點 ${a} 小於上一次終點 ${prev}`);
    assert.ok(b > a, `第 ${s} 次期間要變大`);
    prev = b;
  }
  assert.ok(BA.holoApproachShare(0, 0) < 0.2, '最遠不到畫面兩成');
  assert.ok(BA.holoApproachShare(5, 0) > 0.7, '最近佔畫面七成以上');
});

test('女體站在地上，頭不會被畫面上緣切掉', () => {
  for (const s of [0, 2, 4]) {
    const d = BA.holoApproachDist(s, 1);
    assert.ok(A.figureH + 2 < frameTop(d), `第 ${s} 次：頭頂 ${A.figureH} 超過畫面上緣 ${frameTop(d)}`);
  }
});

test('半身像：最遠在原本的位置，靠近時往下、往中間移，眼睛與頭頂都留在畫面內', () => {
  const far = BA.holoApproachBust(A.dist[1]);
  assert.deepEqual([far.x, far.y], [-6, 38]);
  for (const s of [1, 3, 5]) for (const u of [0, 1]) {
    const d = BA.holoApproachDist(s, u), p = BA.holoApproachBust(d);
    const eye = p.y + A.eyeY * A.bustH, top = p.y + A.bustH;
    assert.ok(eye > CAM_Y, `第 ${s} 次：眼睛 ${eye} 要在畫面中線以上`);
    assert.ok(top < frameTop(d), `第 ${s} 次：頭頂 ${top} 超過畫面上緣 ${frameTop(d)}`);
    assert.ok(eye > frameBottom(d));
  }
  assert.ok(Math.abs(BA.holoApproachBust(A.dist[5]).x) < Math.abs(far.x), '靠近時更靠中間');
});

test('半身像的轉動圈數：前兩次各轉半圈接起來，第三次從正面開始', () => {
  assert.equal(BA.holoApproachTurns(0, 1), 0);
  assert.equal(BA.holoApproachTurns(0, 3), 1);
  assert.equal(BA.holoApproachTurns(0, 5), 2);
  assert.equal(BA.holoApproachTurns(1, 1), 2, '下一輪接著轉，不會跳');
});

test('最後一次盯著玩家：左右看一下，結束時正面朝前', () => {
  assert.equal(BA.holoApproachStareYaw(0), 0);
  assert.equal(BA.holoApproachStareYaw(1), 0);
  let peak = 0;
  for (let u = 0; u <= 1; u += 0.01) peak = Math.max(peak, Math.abs(BA.holoApproachStareYaw(u)));
  assert.ok(peak > 0.15 && peak < 0.6, `幅度：${peak}`);
  assert.ok(Math.abs(BA.holoApproachStareYaw(0.8)) < 0.03, '最後兩成已經定住');
});

test('減少動態：固定在改版前的距離，不移動', () => {
  assert.deepEqual(A.still, { figure: 320, bust: 510 });
});
