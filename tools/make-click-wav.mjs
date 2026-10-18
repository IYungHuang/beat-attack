// 產生 tests/fixtures/click-120bpm.wav：8 小節、120 BPM、每拍一聲短脈衝（單聲道 16-bit 44.1kHz）。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SR = 44100, BPM = 120, BARS = 8;
const beatSec = 60 / BPM;
const n = Math.round(SR * beatSec * 4 * BARS);
const pcm = new Int16Array(n);
for (let b = 0; b < BARS * 4; b++) {
  const start = Math.round(b * beatSec * SR);
  const len = Math.round(SR * 0.02);
  const f = b % 4 === 0 ? 1600 : 1000;
  for (let i = 0; i < len && start + i < n; i++) {
    const env = Math.exp(-i / (SR * 0.004));
    pcm[start + i] = Math.round(Math.sin(2 * Math.PI * f * i / SR) * env * 0.8 * 32767);
  }
}
const buf = Buffer.alloc(44 + n * 2);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
Buffer.from(pcm.buffer).copy(buf, 44);
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../tests/fixtures/click-120bpm.wav');
fs.writeFileSync(out, buf);
console.log('wrote', out, buf.length, 'bytes');
