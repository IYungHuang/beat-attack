// W14c 寵物奧義：資料（Task 1）、計量（Task 2）、發動／停發／效果（Task 3）、回放（Task 4）。
// 設計：docs/design/w14c-pet-ult-design.md；計畫：docs/construction/w14c-pet-ult-plan.md。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
for (const f of ['config', 'chart', 'deal', 'judge', 'layers', 'scene', 'pets']) require(`../src/${f}.js`);
const BA = require('../src/engine/match.js');
require('../src/engine/novaAi.js');
require('../src/engine/schedule.js');
require('../src/replay.js');
const manifest = fs.readFileSync(path.join(root, 'charts/manifest.js'), 'utf8');
for (const f of [...manifest.matchAll(/'([^']+\.js)'/g)].map((m) => m[1])) require(path.join(root, 'charts', f));

// ================= Task 1：資料與設定 =================
test('ult-data：四隻寵物各有奧義（id、名字、持續步數）', () => {
  const want = { LUME: ['SANCT', '曙光聖域', 64], NOCT: ['ECLIPSE', '全蝕', 32], REND: ['SEVER', '斷界', 16], SCORCH: ['BURN', '焚天', 32] };
  for (const [id, [u, name, steps]] of Object.entries(want)) {
    const d = BA.petById(id);
    assert.equal(d.ult.id, u, id); assert.equal(d.ult.name, name, id); assert.equal(d.ult.steps, steps, id);
  }
  const C = BA.CONFIG.ult;
  assert.equal(C.max, 100); assert.ok(C.perfect > C.good && C.good > 0 && C.hitBy > C.perfect);
  assert.equal(C.minBar, 8); assert.equal(C.endGuardBars, 2); assert.equal(C.pauseSteps, 16);
});
