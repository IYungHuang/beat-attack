// 信念網資料（src/beliefs.js）：信念跨陣營共用、信物分陣營；陣營獨有的信念只有那個陣營有信物檔；顏色由三條軸算出。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { FACTIONS, BELIEFS, belief } = createRequire(import.meta.url)('../src/beliefs.js');
const PETS = createRequire(import.meta.url)('../src/pets.js');

test('每隻搭檔都有信念：三層信念句、陣營清單、三條軸', () => {
  const ids = (PETS.petList ? PETS.petList() : PETS.PETS || []).map((p) => p.id);
  assert.ok(ids.length >= 4, 'pets loaded');
  for (const id of ids) {
    const b = BELIEFS[id];
    assert.ok(b, `${id} has a belief`);
    assert.deepEqual(Object.keys(b.lines), ['1', '2', '3'], `${id} three lines`);
    assert.ok(b.factions.length >= 1 && b.factions.every((f) => FACTIONS.includes(f)), `${id} factions`);
    for (const k of ['who', 'act', 'time']) assert.ok(b.axes[k] >= -1 && b.axes[k] <= 1, `${id} axis ${k}`);
  }
});

test('宵＝地球獨有：只有地球有信物檔；共通信念每個陣營都有', () => {
  assert.equal(belief.tokenUrl('NOCT', 'earth', 2), 'assets/art/tokens/earth/noct-lv2.glb');
  assert.equal(belief.tokenUrl('NOCT', 'ring', 2), null);
  for (const f of FACTIONS) assert.ok(belief.tokenUrl('LUME', f, 1));
  assert.equal(belief.tokenUrl('LUME', null, 1), null);
});

test('主題只有地球對到陣營；層級夾在 1～3', () => {
  assert.equal(belief.factionOf('dystopia'), 'earth');
  assert.equal(belief.factionOf('neon'), null);
  assert.equal(belief.tokenUrl('REND', 'earth', 9), 'assets/art/tokens/earth/rend-lv3.glb');
  assert.equal(belief.line('SCORCH', 0), '每一筆我都記得');
});

test('信念顏色：三個 0～255 的通道，不同信念顏色不同', () => {
  const cs = Object.keys(BELIEFS).map((id) => belief.color(id).join(','));
  for (const c of cs) assert.ok(c.split(',').every((v) => +v >= 0 && +v <= 255));
  assert.equal(new Set(cs).size, cs.length);
});

test('沒登記的信物檔不去載（不會留 404）；登記了才有', () => {
  assert.equal(belief.hasToken('LUME', 'earth', 1), false);
  const { TOKENS } = createRequire(import.meta.url)('../src/beliefs.js');
  const keep = TOKENS.earth; TOKENS.earth = { lume: [1, 2] };
  assert.equal(belief.hasToken('LUME', 'earth', 2), true);
  assert.equal(belief.hasToken('LUME', 'earth', 3), false);
  assert.equal(belief.hasToken('NOCT', 'ring', 1), false);
  TOKENS.earth = keep;
});

test('某層還沒有檔案時，用最接近的已登記層', () => {
  const { TOKENS } = createRequire(import.meta.url)('../src/beliefs.js');
  const keep = TOKENS.earth; TOKENS.earth = { lume: [1, 3] };
  assert.equal(belief.tokenLevel('LUME', 'earth', 2), 1);
  assert.equal(belief.tokenLevel('LUME', 'earth', 3), 3);
  assert.equal(belief.tokenLevel('REND', 'earth', 2), 0);
  TOKENS.earth = keep;
});
