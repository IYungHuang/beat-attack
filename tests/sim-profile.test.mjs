// W15a：sim-nova --profile（Q-T11）、--cast-mult-star（Q-T7）、sim-suite --profile／--json。
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
const tool = (n) => new URL('../tools/' + n, import.meta.url).pathname;
const sim = (...a) => execFileSync('node', [tool('sim-nova.mjs'), ...a], { encoding: 'utf8' });
const winRows = (o) => o.split('\n').filter((x) => /^\| (casual|regular|pro) /.test(x) && !/\| (easy|normal|hard|hell) \|/.test(x));

test('--profile all prints casual/regular/pro rows, ordered by skill on easy', () => {
  const o = sim('shells', '--mirror', '--profile', 'all', '--runs', '60');
  const rows = winRows(o);
  assert.deepEqual(rows.map((r) => r.slice(2).split(' ')[0]), ['casual', 'regular', 'pro']);
  assert.match(o, /casual=0\.6:0\.65:0\.3 regular=0\.8:0\.48:0\.3 pro=0\.95:0\.32:0\.3/);
  assert.match(o, /player-cards=none/);
  assert.match(o, /human model: lognormal/);
  const easy = rows.map((r) => parseFloat(r.split('|')[2]));
  assert.ok(easy[0] <= easy[1] && easy[1] <= easy[2], easy.join(','));
});

test('--profile casual equals --human --players with the same preset', () => {
  const a = sim('night', '--mirror', '--profile', 'casual', '--runs', '40');
  const b = sim('night', '--mirror', '--human', '--players', '0.6:0.65:0.3', '--runs', '40');
  const strip = (o) => o.split('\n').filter((x) => /^\| /.test(x)).map((x) => x.replace(/^\| (casual )?/, '| ')).join('\n');
  assert.equal(strip(a), strip(b));
});

test('--profile rejects bad names and --ref', () => {
  assert.equal(spawnSync('node', [tool('sim-nova.mjs'), '--profile', 'newbie']).status, 2);
  assert.equal(spawnSync('node', [tool('sim-nova.mjs'), '--profile', 'all', '--ref']).status, 2);
});

test('--cast-mult-star: default table (all 1) changes nothing; a non-1 multiplier scales castChance', () => {
  const base = sim('night', '--mirror', '--ref', '--runs', '40');
  assert.doesNotMatch(base, /cast mult/);
  assert.equal(sim('night', '--mirror', '--ref', '--runs', '40', '--cast-mult-star', '1:1,5:0.5'), base, 'night is ★1 → ×1');
  const z = sim('night', '--mirror', '--ref', '--runs', '40', '--cast-mult-star', '1:0');
  assert.match(z, /cast mult \(W15 Q-T7\): ★1 × 0/);
  assert.match(z, /easy skill=[\d.]+ cast=0 /);
});

test('sim-suite --profile --json reports per-song wins for all three profiles', () => {
  const j = JSON.parse(execFileSync('node', [tool('sim-suite.mjs'), '--charts', 'shells,night', '--profile', 'all', '--runs', '30', '--json'], { encoding: 'utf8' }));
  assert.equal(j.mode, 'profile');
  assert.deepEqual(j.players, ['casual', 'regular', 'pro']);
  assert.deepEqual(j.songs.map((s) => s.id), ['shells', 'night']);
  for (const s of j.songs) for (const p of j.players) for (const l of ['easy', 'normal', 'hard', 'hell']) assert.ok(s.win[p][l] >= 0 && s.win[p][l] <= 100);
  const t = execFileSync('node', [tool('sim-suite.mjs'), '--charts', 'shells', '--runs', '30'], { encoding: 'utf8' });
  assert.match(t, /\| 最低 \|/); assert.match(t, /\| 目標（±5） \| 80 \| 50 \| 25 \| 10 \|/);
});
