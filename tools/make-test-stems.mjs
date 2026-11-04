// W7：產生測試用分軌，還沒有真實素材時也能聽疊層開關。合成音、只求聽得出每一軌，不是成品。
// 用法：node tools/make-test-stems.mjs <曲id>；然後開 http://localhost:8000/?dev&stems=<曲id>，選那首曲子對戰。
// 輸出 assets/music/stems/<曲id>/（*.test.wav、stems.json 都不進 git）。真實分軌放同一個資料夾、改 stems.json 就能試聽。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const id = process.argv[2];
if (!/^[\w-]+$/.test(id || '')) { console.error('用法：node tools/make-test-stems.mjs <曲id>'); process.exit(1); }
const file = path.join(root, 'charts', id + '.js');
if (!fs.existsSync(file)) { console.error('找不到譜面：' + file); process.exit(1); }
const BA = { charts: {} };
new Function('BA', fs.readFileSync(file, 'utf8'))(BA);
const chart = BA.charts[id];

const RATE = 22050; // 測試音不用高音質，檔案小
const beat = 60 / chart.bpm, offset = chart.offset || 0;
const bars = chart.sections.reduce((n, s) => n + s.bars, 0);
const seconds = offset + bars * 4 * beat + 2;
const len = Math.floor(seconds * RATE);

// 把一個音疊到 buf 上：t 秒開始、d 秒長、f 赫茲（0＝噪音）、指數衰減
function hit(buf, t, d, f, amp) {
  const a = Math.floor(t * RATE), n = Math.min(Math.floor(d * RATE), len - a);
  for (let i = 0; i < n; i++) {
    const x = i / RATE, e = Math.exp(-5 * x / d) * Math.min(1, i / 40);
    buf[a + i] += (f ? Math.sin(2 * Math.PI * f * x) : Math.random() * 2 - 1) * e * amp;
  }
}
const each = (stepBeats, fn) => { for (let i = 0; offset + i * stepBeats * beat < seconds - 1; i++) fn(offset + i * stepBeats * beat, i); };
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
const CH = chart.music && chart.music.chords ? chart.music.chords : [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
const chordAt = (i, perBar) => CH[Math.floor(i / perBar) % CH.length];

const tracks = {
  'base-drums': (b) => { each(1, (t) => hit(b, t, 0.18, 70, 0.8)); each(0.5, (t) => hit(b, t, 0.04, 0, 0.12)); },
  'base-bass': (b) => each(1, (t, i) => hit(b, t, beat * 0.9, midi(chordAt(i, 4)[0] - 12), 0.4)),
  'layer-1-pad': (b) => each(4, (t, i) => chordAt(i, 1).forEach((m) => hit(b, t, beat * 4, midi(m + 12), 0.12))),
  'layer-2-arp': (b) => each(0.5, (t, i) => hit(b, t, beat * 0.4, midi(chordAt(i, 8)[i % 3] + 12), 0.2)),
  'layer-3-high': (b) => each(0.25, (t, i) => hit(b, t, beat * 0.2, midi(chordAt(i, 16)[i % 3] + 24), 0.1)),
};

function wav(samples) {
  const out = Buffer.alloc(44 + samples.length * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + samples.length * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(RATE, 24); out.writeUInt32LE(RATE * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34);
  out.write('data', 36); out.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return out;
}

const dir = path.join(root, 'assets/music/stems', id);
fs.mkdirSync(dir, { recursive: true });
const rel = (n) => `assets/music/stems/${id}/${n}.test.wav`;
Object.entries(tracks).forEach(([n, fn]) => { const b = new Float32Array(len); fn(b); fs.writeFileSync(path.join(root, rel(n)), wav(b)); });
const names = Object.keys(tracks);
fs.writeFileSync(path.join(dir, 'stems.json'), JSON.stringify({ base: names.filter((n) => n.startsWith('base')).map(rel), layers: names.filter((n) => n.startsWith('layer')).map(rel) }, null, 2));
console.log(`已產生 ${names.length} 軌，${seconds.toFixed(0)} 秒。開 http://localhost:8000/?dev&stems=${id}`);
