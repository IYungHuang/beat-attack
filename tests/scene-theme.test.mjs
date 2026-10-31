// W18d 場景事件綁主題：主題→場景登錄表（src/scene.js）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
for (const f of ['config', 'scene']) require(`../src/${f}.js`);
const BA = globalThis.BA;

test('sceneForTheme：三個主題各對應一個場景', () => {
  assert.equal(BA.sceneForTheme('neon'), 'neon');
  assert.equal(BA.sceneForTheme('dystopia'), 'dystopia');
  assert.equal(BA.sceneForTheme('white'), 'serene');
});

test('sceneForTheme：未知主題回 null', () => {
  assert.equal(BA.sceneForTheme('xxx'), null);
  assert.equal(BA.sceneForTheme(undefined), null);
});

test('THEME_SCENES：每個場景都有定義', () => {
  for (const sc of Object.values(BA.THEME_SCENES)) for (const s of [].concat(sc)) assert.ok(BA.SCENES[s], s);
});
