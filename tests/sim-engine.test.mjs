// W6d：sim 跑在對局引擎上；fast 模式與完整事件結果一致；移除的旗標會報錯。
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
const run = (...a) => execFileSync('node', ['tools/sim-nova.mjs', 'full', '--human', '--runs', '30', ...a], { encoding: 'utf8' }).split('\n').slice(2).join('\n');
test('fast 與 --no-fast 結果逐字相同', () => { assert.equal(run(), run('--no-fast')); });
test('同種子可重現', () => { assert.equal(run('--seed', '5'), run('--seed', '5')); });
test('移除的旗標報錯', () => {
  for (const f of ['--fair', '--nova-judge', '--no-nova-late', '--legacy-player']) assert.equal(spawnSync('node', ['tools/sim-nova.mjs', f]).status, 2);
});
test('smart 用卡可跑', () => { assert.match(run('--player-cards', 'smart'), /勝率/); });
