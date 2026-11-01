import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const art = require('../src/art.js');

test('BA.art exists and has expected exports', () => {
  assert.ok(art, 'art module exists');
  assert.equal(typeof art.symbolSvg, 'function');
  assert.equal(typeof art.fxSvg, 'function');
  assert.equal(typeof art.abilitySvg, 'function');
  assert.equal(typeof art.cardBackSvg, 'function');
  assert.equal(typeof art.jokerSvg, 'function');
});

test('symbolSvg returns valid svg for all 5 symbols', () => {
  const syms = ['★', '◆', '●', '▲', '✚'];
  for (const s of syms) {
    const svg = art.symbolSvg(s, 'CYAN');
    assert.ok(svg.startsWith('<svg'), `svg starts with <svg for ${s}`);
    assert.ok(svg.endsWith('</svg>'), `svg ends with </svg> for ${s}`);
    assert.ok(svg.includes('viewBox'), 'svg has viewBox');
  }
});

test('symbolSvg handles custom colors and dimensions', () => {
  const svg = art.symbolSvg('★', 'RED', { size: 48 });
  assert.ok(svg.includes('width="48"'));
  assert.ok(svg.includes('height="48"'));
});

test('fxSvg returns valid svg for all special types', () => {
  const fxs = ['RES', 'ABL', 'SWAP', 'LINK', 'SHIFT', 'DOUBLE', 'REST', 'TRAP'];
  for (const fx of fxs) {
    const svg = art.fxSvg(fx);
    assert.ok(svg.startsWith('<svg'), `fxSvg starts with <svg for ${fx}`);
    assert.ok(svg.endsWith('</svg>'), `fxSvg ends with </svg> for ${fx}`);
  }
});

// 卡庫畫面顯示的能力卡＝CONFIG.abil 全部，加上沒進 config 的三張舊卡
const { CONFIG } = require('../src/config.js');
const ABILITY_IDS = [...Object.keys(CONFIG.abil), 'GLITCHSIGHT', 'FLOW', 'HARMONYCALC'];

test('abilitySvg returns distinct valid svg for every ability (dystopia)', () => {
  const fallback = art.abilitySvg('__none__');
  const rendered = new Set();
  for (const id of ABILITY_IDS) {
    const svg = art.abilitySvg(id);
    assert.ok(svg.startsWith('<svg'), `abilitySvg starts with <svg for ${id}`);
    assert.ok(svg.endsWith('</svg>'), `abilitySvg ends with </svg> for ${id}`);
    assert.notEqual(svg, fallback, `abilitySvg for ${id} has its own art (not the fallback circle)`);
    assert.ok(!rendered.has(svg), `abilitySvg for ${id} is unique`);
    rendered.add(svg);
  }
  assert.equal(rendered.size, ABILITY_IDS.length);
});

test('neon abilitySvg has its own art for every ability', () => {
  require('../src/art-neon.js'); // 掛在同一個全域 BA 上
  const neon = globalThis.BA.artNeon;
  const fallback = neon.abilitySvg('__none__');
  const rendered = new Set();
  for (const id of ABILITY_IDS) {
    const svg = neon.abilitySvg(id);
    assert.ok(svg.startsWith('<svg') && svg.endsWith('</svg>'), `neon abilitySvg is svg for ${id}`);
    assert.notEqual(svg, fallback, `neon abilitySvg for ${id} has its own art (not the fallback circle)`);
    assert.ok(!rendered.has(svg), `neon abilitySvg for ${id} is unique`);
    rendered.add(svg);
  }
  assert.equal(rendered.size, ABILITY_IDS.length);
});

test('cardBackSvg returns valid svg', () => {
  const svg = art.cardBackSvg();
  assert.ok(svg.startsWith('<svg'), 'cardBackSvg starts with <svg');
  assert.ok(svg.endsWith('</svg>'), 'cardBackSvg ends with </svg>');
});

test('jokerSvg returns a real jester illustration, not a number or star placeholder', () => {
  const svg = art.jokerSvg({ size: 88 });
  assert.ok(svg.startsWith('<svg'), 'jokerSvg starts with <svg');
  assert.ok(svg.endsWith('</svg>'), 'jokerSvg ends with </svg>');
  assert.ok(svg.includes('class="art-joker"'), 'jokerSvg has art-joker class');
  assert.ok(svg.includes('width="88"') && svg.includes('height="88"'), 'respects size option');
  assert.ok(svg.includes('<ellipse'), 'has a face');
  assert.ok(svg.includes('M40 4'), 'has a three-point jester hat');
  assert.ok(!/>0</.test(svg), 'never renders a 0 face');
  assert.ok(!/<text/.test(svg), 'does not fall back to text');
});
