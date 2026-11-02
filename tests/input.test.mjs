// W8：輸入動作層（src/input.js）——雙人鍵位、手把邊緣觸發與分配、鬼鍵檢查。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/input.js');
const I = BA.input;

test('雙人鍵位：P1 ASDF／Space／QWE，P2 JKL;／Enter／UIO', () => {
  assert.deepEqual(I.fromKey('KeyA'), { pid: 0, type: 'slap', track: 'A', i: undefined });
  assert.deepEqual(I.fromKey('KeyF'), { pid: 0, type: 'slap', track: 'F', i: undefined });
  assert.equal(I.fromKey('Space').type, 'harmony'); assert.equal(I.fromKey('Space').pid, 0);
  assert.equal(I.fromKey('KeyE').i, 2);
  assert.deepEqual(I.fromKey('KeyJ'), { pid: 1, type: 'slap', track: 'A', i: undefined });
  assert.deepEqual(I.fromKey('Semicolon'), { pid: 1, type: 'slap', track: 'F', i: undefined });
  assert.equal(I.fromKey('Enter').pid, 1); assert.equal(I.fromKey('NumpadEnter').type, 'harmony');
  assert.deepEqual([I.fromKey('KeyU').i, I.fromKey('KeyI').i, I.fromKey('KeyO').i], [0, 1, 2]);
  assert.equal(I.fromKey('KeyZ'), null);
});

test('鍵位不重疊：每個 code 只對應一個玩家的一個動作', () => {
  const seen = new Set();
  for (const pid of [0, 1]) {
    const codes = Object.entries(I.KEYS_2P).filter(([, a]) => a.pid === pid).map(([c]) => c);
    for (const c of codes) { assert.ok(!seen.has(c), c); seen.add(c); }
  }
  // 每個玩家 4 軌＋共鳴＋3 能力都有鍵
  for (const pid of [0, 1]) {
    const acts = Object.values(I.KEYS_2P).filter((a) => a.pid === pid);
    assert.deepEqual([...new Set(acts.filter((a) => a.type === 'slap').map((a) => a.track))].sort(), ['A', 'D', 'F', 'S']);
    assert.ok(acts.some((a) => a.type === 'harmony'));
    assert.deepEqual([...new Set(acts.filter((a) => a.type === 'ability').map((a) => a.i))].sort(), [0, 1, 2]);
  }
});

const pad = (down = []) => ({ buttons: Array.from({ length: 17 }, (_, b) => ({ pressed: down.includes(b), value: down.includes(b) ? 1 : 0 })) });

test('手把：依連線順序分配 P1／P2，可互換', () => {
  const P = I.createPadPoller();
  assert.deepEqual(P.autoAssign([pad(), null, pad()], 2), { 0: 0, 2: 1 });
  P.swap();
  assert.deepEqual(P.assign, { 0: 1, 2: 0 });
  // 拔掉一支後再插回：空出的 pid 補上
  assert.deepEqual(P.autoAssign([pad(), null, null], 2), { 0: 1 });
  assert.deepEqual(P.autoAssign([pad(), pad(), null], 2), { 0: 1, 1: 0 });
});

test('手把：邊緣觸發（按住不重複）、面鍵＝軌道、RT＝共鳴、Start＝暫停', () => {
  const P = I.createPadPoller();
  P.autoAssign([pad(), pad()], 2);
  assert.deepEqual(P.poll([pad([2]), pad()]), [{ pad: 0, pid: 0, type: 'slap', track: 'A', i: undefined }]);
  assert.deepEqual(P.poll([pad([2]), pad()]), [], 'held: no repeat');
  assert.deepEqual(P.poll([pad([]), pad([3, 7])]).map((a) => [a.pid, a.type, a.track]), [[1, 'slap', 'F'], [1, 'harmony', undefined]]);
  assert.deepEqual(P.poll([pad([2]), pad([])]).map((a) => a.type), ['slap'], 're-press after release');
  assert.deepEqual(P.poll([pad([2, 9]), pad([])]).map((a) => a.type), ['pause']);
});

test('手把：類比扳機 value > 0.5 視為按下', () => {
  const P = I.createPadPoller();
  P.autoAssign([pad()], 2);
  const g = pad(); g.buttons[7] = { pressed: false, value: 0.8 };
  assert.deepEqual(P.poll([g]).map((a) => a.type), ['harmony']);
});

test('鬼鍵檢查', () => {
  assert.deepEqual(I.ghostCheck(['KeyA', 'KeyJ'], new Set(['KeyA', 'KeyJ'])), { ok: true, missing: [] });
  assert.deepEqual(I.ghostCheck(['KeyA', 'KeyS', 'KeyJ'], new Set(['KeyA'])), { ok: false, missing: ['KeyS', 'KeyJ'] });
});

test('W20 手把甩牌：十字鍵 ← ↓ ↑ → ＝按鍵碼 0～3；左搖桿推到底送一次方向向量，回中才再送', () => {
  const P = I.createPadPoller();
  P.autoAssign([pad()], 2);
  assert.deepEqual(P.poll([pad([14])]), [{ pad: 0, pid: 0, type: 'flick', dir: 0 }]);
  assert.deepEqual([13, 12, 15].map((b) => { P.poll([pad([])]); return P.poll([pad([b])])[0].dir; }), [1, 2, 3]);
  P.poll([pad([])]);
  const st = (x, y) => { const g = pad(); g.axes = [x, y]; return g; };
  assert.deepEqual(P.poll([st(0.9, 0.1)]).map((a) => [a.type, a.vec]), [['flick', [0.9, 0.1]]]);
  assert.deepEqual(P.poll([st(0.95, 0)]), [], 'held: no repeat');
  assert.deepEqual(P.poll([st(0.1, 0)]), []);
  assert.deepEqual(P.poll([st(-0.2, -0.8)]).map((a) => a.vec), [[-0.2, -0.8]], '回中後再推');
});

test('手把：releases 選項開啟時，軌道按鈕放開送 release（W23 長按牌）；沒開時照舊不送', () => {
  const P = I.createPadPoller({ releases: true });
  P.autoAssign([pad()], 1);
  assert.deepEqual(P.poll([pad([2])]).map((a) => a.type), ['slap']);
  assert.deepEqual(P.poll([pad([])]), [{ pad: 0, pid: 0, type: 'release', track: 'A' }]);
  P.poll([pad([7])]);
  assert.deepEqual(P.poll([pad([])]), [], '共鳴鈕放開不送');
  const Q = I.createPadPoller();
  Q.autoAssign([pad()], 1);
  Q.poll([pad([2])]);
  assert.deepEqual(Q.poll([pad([])]), [], '沒開 releases：舊行為');
});
