// SPIKE (throwaway): wrap an audio file as a file://-friendly JS data URI (no fetch).
// usage: node tools/spike/make-audio-js.mjs <audio file> [id]   -> spike-audio/<id>.js
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const file = process.argv[2] || path.join(root, 'spike-audio/brisk.mp3');
const id = process.argv[3] || path.basename(file).replace(/\.[^.]+$/, '');
const mime = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4' }[path.extname(file).toLowerCase()] || 'audio/mpeg';
const b64 = fs.readFileSync(file).toString('base64');
const out = path.join(root, 'spike-audio', id + '.js');
fs.writeFileSync(out, `globalThis.BA = globalThis.BA || {}; BA.audio = BA.audio || {}; BA.audio[${JSON.stringify(id)}] = "data:${mime};base64,${b64}";\n`);
console.log('wrote', out, (fs.statSync(out).size / 1e6).toFixed(2), 'MB');
