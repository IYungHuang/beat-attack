// Golden test: the `full` chart (no `music` field) must schedule EXACTLY the same audio as v0.4.
//   node tests/browser/music-golden.mjs --capture   -> (re)write tests/fixtures/music-golden-full.json
//   node tests/browser/music-golden.mjs             -> compare against the fixture
// Everything the sound functions touch is recorded at the Web Audio node/param level (node creation,
// connect, AudioParam automation, start/stop, type setters), so any change in pitch, filter, volume,
// timing or routing shows up. Math.random is replaced by a seeded PRNG before anything runs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchGame, DESKTOP } from './helpers.mjs';

const FIXTURE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/music-golden-full.json');
const BARS = 24;

export async function recordFull(page) {
  return page.evaluate((BARS) => {
    const rec = [];
    const r = (x) => (typeof x === 'number' ? Number(x.toFixed(9)) : x);
    const ids = new WeakMap(); let nid = 0;
    const idOf = (n) => { if (n == null) return null; if (!ids.has(n)) ids.set(n, nid++); return ids.get(n); };
    const AC = window.BaseAudioContext.prototype;
    for (const k of ['createOscillator', 'createGain', 'createBiquadFilter', 'createBufferSource', 'createConstantSource', 'createDynamicsCompressor']) {
      const o = AC[k];
      AC[k] = function (...a) { const n = o.apply(this, a); rec.push([k, idOf(n)]); return n; };
    }
    const NP = AudioNode.prototype, oc = NP.connect;
    NP.connect = function (d, ...a) { rec.push(['connect', idOf(this), d && d.value !== undefined && !(d instanceof AudioNode) ? 'param' : idOf(d)]); return oc.call(this, d, ...a); };
    for (const k of ['setValueAtTime', 'exponentialRampToValueAtTime', 'linearRampToValueAtTime', 'setTargetAtTime', 'cancelScheduledValues']) {
      const o = AudioParam.prototype[k];
      AudioParam.prototype[k] = function (...a) { rec.push([k, ...a.map(r)]); return o.apply(this, a); };
    }
    const vd = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value'), vs = vd.set;
    Object.defineProperty(AudioParam.prototype, 'value', { ...vd, set(v) { rec.push(['param.value', r(v)]); vs.call(this, v); } });
    for (const [C, p] of [[OscillatorNode, 'type'], [BiquadFilterNode, 'type'], [AudioBufferSourceNode, 'loop']]) {
      const d = Object.getOwnPropertyDescriptor(C.prototype, p), s = d.set;
      Object.defineProperty(C.prototype, p, { ...d, set(v) { rec.push([C.name + '.' + p, idOf(this), v]); s.call(this, v); } });
    }
    for (const C of [OscillatorNode, AudioBufferSourceNode, ConstantSourceNode]) for (const k of ['start', 'stop']) {
      const o = C.prototype[k];
      C.prototype[k] = function (...a) { rec.push([C.name + '.' + k, idOf(this), ...a.map(r)]); return o.apply(this, a); };
    }
    initAudio();
    match.sides[1].on = false;
    setSong(BA.charts.full);
    window.__seed(12345);
    songStart = 10; match.queue().length = 0;
    const out = [];
    for (let step = 0; step < BARS * 16; step++) {
      rec.length = 0;
      scheduleStep(step, 10 + step * STEP);
      out.push(rec.slice());
    }
    const ev = match.queue().map((e) => [r(e.t), e.type, e.bar ?? null, e.sec ? e.sec.name ?? e.sec.start : null, e.tr ? e.tr.id : null, e.id ?? null, e.down ?? null]);
    return { steps: out, events: ev };
  }, BARS);
}

function firstDiff(a, b, p = '$') {
  if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b) || (a === null) !== (b === null)) return `${p}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`;
  if (a && typeof a === 'object') {
    const keys = Array.isArray(a) ? [...Array(Math.max(a.length, b.length)).keys()] : [...new Set([...Object.keys(a), ...Object.keys(b)])];
    for (const k of keys) { const d = firstDiff(a[k], b[k], `${p}[${k}]`); if (d) return d; }
    return null;
  }
  return a === b ? null : `${p}: expected ${JSON.stringify(a)} but got ${JSON.stringify(b)}`;
}

// Non-default music behaviour (runs in compare mode only; does not affect the golden recording).
async function behaviours(page) {
  const r = await page.evaluate(() => {
    initAudio();
    const out = {};
    const kicks = (kit, drumsName) => {
      MUSIC = BA.musicOf({ music: { kit } });
      const hits = []; const ok = kick; kick = (t) => hits.push(t); // eslint-disable-line no-global-assign
      try { for (let s = 0; s < 16; s++) drums({ drums: drumsName, bars: 8 }, 2, s, s, 0); } finally { kick = ok; } // eslint-disable-line no-global-assign
      return hits;
    };
    out.straightDrop = kicks('straight', 'drop');
    out.fourDrop = kicks('fourfloor', 'drop');
    out.syncDrop = kicks('syncopated', 'drop');
    // every kit defines every sec.drums name and runs without throwing
    out.kitsOk = BA.KITS.every((kit) => ['intro', 'verse', 'build', 'drop', 'outro', 'none'].every((n) => {
      MUSIC = BA.musicOf({ music: { kit } });
      for (let s = 0; s < 16; s++) drums({ drums: n, bars: 4 }, 1, s, s, 1);
      return typeof DRUM_KITS[kit][n] === 'function';
    }));
    // motif: deterministic lead pitches
    const leadFreqs = (bar) => {
      const f = []; const ot = tone; tone = (type, hz, ...r) => { f.push(Math.round(hz * 1000) / 1000); return ot(type, hz, ...r); }; // eslint-disable-line no-global-assign
      try { for (let s = 0; s < 16; s += 2) playInst('lead', 0, bar, s); } finally { tone = ot; } // eslint-disable-line no-global-assign
      return f;
    };
    MUSIC = BA.musicOf({ music: { motif: [0, 2, 4] } });
    out.leadA = leadFreqs(5); out.leadB = leadFreqs(5);
    out.expected = [];
    for (let s = 0; s < 16; s += 2) { const n = MUSIC.scale[MUSIC.motif[(5 * 8 + (s >> 1)) % 3]]; const hz = Math.round(mtof(n) * 1000) / 1000; out.expected.push(hz, Math.round(mtof(n) * 1.006 * 1000) / 1000); }
    return out;
  });
  assert.notDeepEqual(r.fourDrop, r.straightDrop, 'fourfloor drop kick steps must differ from straight');
  assert.notDeepEqual(r.syncDrop, r.straightDrop, 'syncopated drop kick steps must differ from straight');
  assert.ok(r.kitsOk, 'every kit must define every sec.drums name');
  assert.deepEqual(r.leadA, r.leadB, 'motif lead pitches must be identical across schedulings');
  assert.deepEqual(r.leadA, r.expected, 'motif lead pitches must be scale[motif[idx]]');
  console.log('behaviours OK: fourfloor/syncopated kicks differ, all kits complete, motif lead deterministic');
}

async function main() {
  const capture = process.argv.includes('--capture');
  const g = await launchGame(DESKTOP, {
    beforeGoto: (page) => page.addInitScript(() => {
      window.__seed = (s) => { Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
      window.__seed(1);
    }),
  });
  try {
    const got = await recordFull(g.page);
    if (!capture) await behaviours(g.page);
    assert.deepEqual(g.errors, [], 'page errors: ' + g.errors.join('\n'));
    const calls = got.steps.reduce((n, s) => n + s.length, 0);
    assert.ok(calls > 1000, 'suspiciously few recorded audio calls: ' + calls);
    if (capture) {
      fs.writeFileSync(FIXTURE, JSON.stringify(got));
      console.log(`captured ${got.steps.length} steps, ${calls} audio calls, ${got.events.length} events -> ${FIXTURE}`);
    } else {
      const want = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
      const gotJ = JSON.parse(JSON.stringify(got));
      const d = firstDiff(want, gotJ);
      if (d) { console.error('GOLDEN MISMATCH, first difference: ' + d); process.exitCode = 1; }
      else console.log(`golden OK: ${calls} audio calls over ${got.steps.length} steps, ${got.events.length} events identical`);
    }
  } finally { await g.close(); }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
