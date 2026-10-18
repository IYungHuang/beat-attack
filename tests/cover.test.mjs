import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require('../src/cover.js');

const meta = (motif, extra = {}) => ({
  title: '霓虹心跳',
  difficulty: 3,
  theme: { primary: '#ff2e88', secondary: '#21d4fd', motif },
  ...extra
});
const PRI = '#ff2e88', SEC = '#21d4fd';

test('three motifs return <svg ... </svg> strings and all differ', () => {
  const out = ['pulse', 'night', 'bolt'].map((m) => BA.coverSvg(meta(m)));
  for (const s of out) {
    assert.ok(s.startsWith('<svg'), 'starts with <svg');
    assert.ok(s.endsWith('</svg>'), 'ends with </svg>');
  }
  assert.notEqual(out[0], out[1]);
  assert.notEqual(out[1], out[2]);
  assert.notEqual(out[0], out[2]);
});

test('output contains the primary and secondary colour codes', () => {
  for (const m of ['pulse', 'night', 'bolt']) {
    const s = BA.coverSvg(meta(m)).toLowerCase();
    assert.ok(s.includes(PRI), 'primary present for ' + m);
    assert.ok(s.includes(SEC), 'secondary present for ' + m);
  }
});

test('only theme colours plus black/white appear as hex colours', () => {
  const allowed = new Set([PRI, SEC, '#000', '#000000', '#fff', '#ffffff']);
  for (const m of ['pulse', 'night', 'bolt']) {
    const hexes = (BA.coverSvg(meta(m)).toLowerCase().match(/#[0-9a-f]{3,6}\b/g)) || [];
    for (const h of hexes) assert.ok(allowed.has(h), 'unexpected colour ' + h + ' in ' + m);
  }
});

test('opts.width/height are reflected in svg attributes and viewBox', () => {
  const s = BA.coverSvg(meta('pulse'), { width: 480, height: 300 });
  assert.match(s, /^<svg[^>]*\bwidth="480"/);
  assert.match(s, /^<svg[^>]*\bheight="300"/);
  assert.match(s, /viewBox="0 0 480 300"/);
});

test('default size is 320x200', () => {
  const s = BA.coverSvg(meta('night'));
  assert.match(s, /\bwidth="320"/);
  assert.match(s, /\bheight="200"/);
  assert.match(s, /viewBox="0 0 320 200"/);
});

test('no script, external URLs, or event handlers', () => {
  for (const m of ['pulse', 'night', 'bolt', 'nope']) {
    const s = BA.coverSvg(meta(m)).toLowerCase();
    assert.ok(!s.includes('<script'), 'no <script for ' + m);
    assert.ok(!s.includes('http://'), 'no http:// for ' + m);
    assert.ok(!s.includes('https://'), 'no https:// for ' + m);
    assert.ok(!s.includes('onload'), 'no onload for ' + m);
    assert.ok(!/\son[a-z]+\s*=/.test(s), 'no on* handler attribute for ' + m);
    assert.ok(!s.includes('xlink:href'), 'no xlink:href for ' + m);
  }
});

test('title with <&>"\' is XML-escaped and cannot inject tags', () => {
  const s = BA.coverSvg(meta('pulse', { title: '<&>"\'<img src=x>' }));
  assert.ok(s.includes('&lt;&amp;&gt;&quot;&#39;'), 'escaped sequence present');
  assert.ok(!s.includes('<img'), 'no injected <img');
  assert.ok(!s.includes('<&>'), 'raw <&> not present');
  assert.equal((s.match(/<svg\b/g) || []).length, 1, 'exactly one svg open tag');
});

test('unknown motif falls back to pulse', () => {
  assert.equal(BA.coverSvg(meta('zzz')), BA.coverSvg(meta('pulse')));
});

test('missing theme does not throw and uses default colours', () => {
  let s;
  assert.doesNotThrow(() => { s = BA.coverSvg({ title: 'x', difficulty: 1 }); });
  assert.ok(s.startsWith('<svg') && s.endsWith('</svg>'));
  assert.match(s.toLowerCase(), /#[0-9a-f]{6}/);
});

test('two covers with different colours on one page use distinct gradient ids', () => {
  const a = BA.coverSvg(meta('pulse'));
  const b = BA.coverSvg(meta('pulse', { theme: { primary: '#00ff00', secondary: '#0000ff', motif: 'pulse' } }));
  const idA = a.match(/id="([^"]+)"/)[1], idB = b.match(/id="([^"]+)"/)[1];
  assert.notEqual(idA, idB);
});
