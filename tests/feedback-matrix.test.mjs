import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MATRIX = fileURLToPath(new URL('../docs/design/feedback-matrix.md', import.meta.url));

const EVENT_IDS = [
  'perfect', 'good', 'late', 'miss', 'wrong', 'trap',
  'comboUp', 'comboDown', 'layerUp', 'layerDown',
  'harmony', 'castHit', 'castReceived', 'castBlocked',
];
const HEADER = ['事件', '音效', '視覺', '樂器層變化', '減弱動態條件'];
const LOSS_EVENTS = ['miss', 'wrong', 'trap', 'comboDown'];
const LAYERS = ['shimmer', 'counter', 'strings', 'choir', 'sparkle'];

function splitRow(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

function loadRows() {
  const md = readFileSync(MATRIX, 'utf8');
  const lines = md.split('\n').filter((l) => l.trim().startsWith('|'));
  const headerIdx = lines.findIndex((l) => splitRow(l)[0] === '事件');
  assert.ok(headerIdx >= 0, 'matrix table header row (事件 | ...) not found');
  assert.deepEqual(splitRow(lines[headerIdx]), HEADER, 'header columns must match verbatim');
  const rows = new Map();
  for (const line of lines.slice(headerIdx + 2)) {
    const cells = splitRow(line);
    const id = cells[0].replace(/`/g, '');
    rows.set(id, cells);
  }
  return rows;
}

test('every event ID appears in the first column', () => {
  const rows = loadRows();
  for (const id of EVENT_IDS) assert.ok(rows.has(id), `missing event row: ${id}`);
});

test('every row has exactly five non-empty cells', () => {
  const rows = loadRows();
  for (const [id, cells] of rows) {
    assert.equal(cells.length, 5, `${id}: expected 5 columns, got ${cells.length}`);
    cells.forEach((c, i) => {
      assert.ok(c.length > 0 && c !== '-' && c !== '—', `${id}: column ${HEADER[i]} is empty`);
    });
  }
});

test('loss events remove layers and never change density', () => {
  const rows = loadRows();
  for (const id of LOSS_EVENTS) {
    const layerCell = rows.get(id)[3];
    assert.match(layerCell, /抽/, `${id}: 樂器層變化 must describe removing a layer (抽層)`);
    assert.ok(!/改變密度|密度改變|增加密度|降低密度|減少落牌/.test(layerCell), `${id}: must not change density`);
    assert.ok(LAYERS.some((l) => layerCell.includes(l)) || /最上層|最高層/.test(layerCell),
      `${id}: must name which layer is removed`);
  }
});

test('castHit describes a visible NOVA reaction', () => {
  const rows = loadRows();
  const visual = rows.get('castHit')[2];
  assert.match(visual, /NOVA/, 'castHit 視覺 must mention NOVA');
});

test('every 減弱動態條件 cell references prefers-reduced-motion', () => {
  const rows = loadRows();
  for (const [id, cells] of rows) {
    const rm = cells[4];
    assert.ok(/reduced-motion|減弱動態/.test(rm) || /無動態/.test(rm), `${id}: 減弱動態條件 must reference prefers-reduced-motion`);
  }
});
