import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// MATRIX_PATH override exists only to prove guards fail on a mutated copy (RED run).
const MATRIX = process.env.MATRIX_PATH
  || fileURLToPath(new URL('../docs/design/feedback-matrix.md', import.meta.url));

const EVENT_IDS = [
  'perfect', 'good', 'late', 'miss', 'wrong', 'trap',
  'comboUp', 'comboDown', 'layerUp', 'layerDown',
  'harmony', 'castHit', 'castReceived', 'castBlocked', 'petAct',
];
const HEADER = ['事件', '音效', '視覺', '樂器層變化', '減弱動態條件'];
const LOSS_EVENTS = ['miss', 'wrong', 'trap', 'comboDown', 'late'];
const LAYERS = ['shimmer', 'counter', 'strings', 'choir', 'sparkle'];
const COL = { visual: 2, layer: 3, rm: 4 };

function splitRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

function parseRows(md) {
  const lines = md.split('\n').filter((l) => l.trim().startsWith('|'));
  const headerIdx = lines.findIndex((l) => splitRow(l)[0] === '事件');
  assert.ok(headerIdx >= 0, 'matrix table header row (事件 | ...) not found');
  assert.deepEqual(splitRow(lines[headerIdx]), HEADER, 'header columns must match verbatim');
  const rows = new Map();
  for (const line of lines.slice(headerIdx + 2)) {
    const cells = splitRow(line);
    rows.set(cells[0].replace(/`/g, ''), cells);
  }
  return rows;
}

const loadRows = () => parseRows(readFileSync(MATRIX, 'utf8'));

// --- guards (pure: throw on violation) ---

// 落牌/密度 may appear in 樂器層變化 only inside the negations 不改密度 / 不改落牌密度.
function checkDensity(rows) {
  for (const [id, cells] of rows) {
    const rest = cells[COL.layer].replace(/不改落牌密度|不改密度/g, '');
    assert.ok(!/落牌|密度/.test(rest), `${id}: 樂器層變化 mentions 落牌/密度 outside 不改密度: "${cells[COL.layer]}"`);
  }
}

// Motion words are allowed only in a clause (split on ；;，,。：:+、) whose head is a cancel
// word (取消/無/不, but not 不透明), with no keep word (保留/維持/仍) before the motion word.
const MOTION = /震動|shake|縮放|zoom|scale|飛散|位移/gi;
const CANCEL_HEAD = /^[（(]?(取消|無|不(?!透明))/;
function checkReducedMotion(rows) {
  for (const [id, cells] of rows) {
    const rm = cells[COL.rm];
    assert.match(rm, /prefers-reduced-motion/, `${id}: 減弱動態條件 must reference prefers-reduced-motion`);
    for (const raw of rm.split(/[；;，,。：:+、]/)) {
      const clause = raw.trim();
      for (const m of clause.matchAll(MOTION)) {
        const governed = CANCEL_HEAD.test(clause) && !/保留|維持|仍/.test(clause.slice(0, m.index));
        assert.ok(governed, `${id}: 減弱動態條件 keeps motion "${m[0]}" in clause "${clause}"`);
      }
    }
  }
}

function checkCastHit(rows) {
  const visual = rows.get('castHit')[COL.visual];
  assert.match(visual, /NOVA/, 'castHit 視覺 must mention NOVA');
  assert.match(visual, /後仰|震動|閃/, 'castHit 視覺 must describe a visible NOVA reaction (後仰/震動/閃)');
  assert.ok(!/無反應/.test(visual), 'castHit 視覺 must not say NOVA has no reaction');
}

function checkCardFace(rows) {
  for (const [id, cells] of rows) {
    assert.ok(!/蓋住牌面|覆蓋牌面/.test(cells[COL.visual]), `${id}: 視覺 must not cover card faces`);
  }
}

// --- tests against the real matrix ---

test('every event ID appears in the first column', () => {
  const rows = loadRows();
  for (const id of EVENT_IDS) assert.ok(rows.has(id), `missing event row: ${id}`);
});

test('every row has exactly five non-empty cells', () => {
  for (const [id, cells] of loadRows()) {
    assert.equal(cells.length, 5, `${id}: expected 5 columns, got ${cells.length}`);
    cells.forEach((c, i) => {
      assert.ok(c.length > 0 && c !== '-' && c !== '—', `${id}: column ${HEADER[i]} is empty`);
    });
  }
});

test('loss events reset scoring combo and drop exactly one layer (W6e2 Q-F1)', () => {
  const rows = loadRows();
  for (const id of LOSS_EVENTS) {
    const layerCell = rows.get(id)[COL.layer];
    assert.match(layerCell, /抽/, `${id}: 樂器層變化 must describe removing a layer (抽層)`);
    assert.match(layerCell, /歸零/, `${id}: must state scoring combo resets to 0`);
    assert.match(layerCell, /降一層|只抽最上面一層/, `${id}: failure drops ONE layer (W6e2)`);
    assert.ok(!/全部疊層/.test(layerCell), `${id}: must not remove all layers any more`);
  }
});

test('no row changes note density (落牌/密度 only as 不改密度)', () => checkDensity(loadRows()));

test('layerDown describes removing the top layer only, top first', () => {
  const layerCell = loadRows().get('layerDown')[COL.layer];
  assert.match(layerCell, /降一層/, 'layerDown drops one layer');
  assert.match(layerCell, /最上面一層/, 'only the top layer');
  assert.ok(LAYERS.every((l) => layerCell.includes(l)), 'layerDown must name all five layers in order');
  assert.ok(layerCell.indexOf('sparkle') < layerCell.indexOf('shimmer'), 'top layer (sparkle) goes first');
});

test('castReceived and castBlocked keep layers', () => {
  const rows = loadRows();
  for (const id of ['castReceived', 'castBlocked']) {
    assert.match(rows.get(id)[COL.layer], /不抽層|不增減層/, `${id}: must keep layers`);
  }
});

test('castHit describes a visible NOVA reaction', () => checkCastHit(loadRows()));

test('reduced-motion cells cancel shake/zoom/particles', () => checkReducedMotion(loadRows()));

test('visual column never covers card faces', () => checkCardFace(loadRows()));

// --- guard self-tests: a mutated cell must fail ---

function mutated(id, col, text) {
  const rows = loadRows();
  const cells = [...rows.get(id)];
  cells[col] = text;
  rows.set(id, cells);
  return rows;
}

test('guards reject mutated cells', () => {
  for (const bad of ['改變落牌密度', '落牌變稀', '降低落牌', '密度減半']) {
    assert.throws(() => checkDensity(mutated('miss', COL.layer, `抽層：全部歸零；${bad}`)), undefined, bad);
  }
  assert.doesNotThrow(() => checkDensity(mutated('miss', COL.layer, '抽層：全部歸零；不改落牌密度')));
  for (const bad of ['prefers-reduced-motion：保留震動', 'prefers-reduced-motion：縮放 1.1 倍', 'prefers-reduced-motion：取消縮放但保留震動', 'prefers-reduced-motion：色閃，粒子飛散',
    'prefers-reduced-motion：取消閃色、縮放脈衝', 'prefers-reduced-motion：不透明度淡入、震動',
    'prefers-reduced-motion：不透明度震動', 'prefers-reduced-motion：本來就無位移']) {
    assert.throws(() => checkReducedMotion(mutated('wrong', COL.rm, bad)), undefined, bad);
  }
  assert.doesNotThrow(() => checkReducedMotion(mutated('wrong', COL.rm, 'prefers-reduced-motion：取消震動；改為色閃')));
  assert.throws(() => checkCastHit(mutated('castHit', COL.visual, 'NOVA 無反應')));
  assert.throws(() => checkCastHit(mutated('castHit', COL.visual, 'NOVA 面板顯示分數')));
  assert.throws(() => checkCardFace(mutated('perfect', COL.visual, '金光蓋住牌面')));
});
