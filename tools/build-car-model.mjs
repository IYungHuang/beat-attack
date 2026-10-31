// W18a：把 tools/car-model.py 產出的 car.json + car.jpg 轉成 base64 內嵌 JS（預設 assets/models/car-predator.js）。
// 用法：node tools/build-car-model.mjs <outdir>/car.json <outdir>/car.jpg [--name PREDATOR] [--out assets/models/car-predator.js] [--title '跑車「Midnight Predator」']
//        [--global carModels] [--license '…'] [--coord '…']（W18b 道具用；預設值＝原本的跑車輸出，逐字相同）
//   --global：掛在 BA.<global>.<name>（道具：propModels）。--license／--coord：檔頭的授權、座標說明行。
//   JSON 若有 panel（tools/car-model.py --panel 量的螢幕面板外框），原樣帶進輸出（panel: { x0, x1, y0, y1, z, … }）。
// 格式（掛 BA.carModels.<name>，預設 PREDATOR；座標 Y 向上、車頭朝 +X、車寬沿 Z、車長 = 1、底部 y = 0、XZ 置中）：
//   size: [L, H, W]
//   pos：int16 LE，實際值 = q / 32767 * 0.5 * max(L, H, W)（等比量化，偏移固定 0）
//   nrm：int8×3，值 = q / 127
//   uv：uint16×2，值 = q / 65535（v 已翻成 three 慣例）
//   idx：uint16 LE 三角索引
//   tex：'data:image/jpeg;base64,…'
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MAX_BYTES = 1_000_000;

const argv = process.argv.slice(2);
const opts = { name: 'PREDATOR', out: 'assets/models/car-predator.js', title: '跑車「Midnight Predator」', global: 'carModels',
  license: '授權：CC BY 4.0，標註全文見 assets/models/README.md。', coord: '座標：Y 向上、車頭朝 +X、車寬沿 Z；車長 L = 1，底部 y = 0，XZ 置中。' };
const pos_ = [];
for (let i = 0; i < argv.length; i++) {
  const key = argv[i].startsWith('--') ? argv[i].slice(2) : null;
  if (key && key in opts) opts[key] = argv[++i];
  else pos_.push(argv[i]);
}
const OUT = path.resolve(ROOT, opts.out);
const [jsonPath, jpgPath] = pos_;
if (!jsonPath || !jpgPath) {
  console.error('用法：node tools/build-car-model.mjs <car.json> <car.jpg>');
  process.exit(2);
}
const src = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const verts = src.pos.length / 3;
const tris = src.idx.length / 3;
if (verts >= 65536) { console.error(`頂點數 ${verts} 超過 uint16`); process.exit(1); }

const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < src.pos.length; i += 3) {
  for (let k = 0; k < 3; k++) {
    mn[k] = Math.min(mn[k], src.pos[i + k]);
    mx[k] = Math.max(mx[k], src.pos[i + k]);
  }
}
const size = [0, 1, 2].map((k) => mx[k] - mn[k]);
const unit = 0.5 * Math.max(...size) / 32767;
if (Math.max(...mx.map((v, k) => Math.max(Math.abs(v), Math.abs(mn[k])))) > 0.5 * Math.max(...size) * 1.001) console.warn('警告：有座標超出 ±0.5 × 三軸最大，int16 量化會被截斷；高個子道具請用 car-model.py --center-y');

const b64 = (ta) => Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength).toString('base64');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const pos = Int16Array.from(src.pos, (v) => clamp(Math.round(v / unit), -32767, 32767));
const nrm = Int8Array.from(src.nrm, (v) => clamp(Math.round(v * 127), -127, 127));
const uv = Uint16Array.from(src.uv, (v) => clamp(Math.round(v * 65535), 0, 65535));
const idx = Uint16Array.from(src.idx);
const tex = 'data:image/jpeg;base64,' + fs.readFileSync(jpgPath).toString('base64');
const sz = size.map((v) => +v.toFixed(6));
const G = opts.global;
const centerY = src.centerY ? '\n  centerY: true,' : ''; // tools/car-model.py --center-y：Y 已置中（y ∈ [−H/2, H/2]），解碼端要加 H/2 才是「底部 y = 0」
const panel = src.panel ? `\n  panel: { ${Object.entries(src.panel).map(([k, v]) => `${k}: ${+(+v).toFixed(6)}`).join(', ')} },` : '';

const js = `/* Beat Attack W18a — ${opts.title}（由 tools/car-model.py 減面、tools/build-car-model.mjs 產出，勿手改）
 * ${verts} 頂點 / ${tris} 三角面；int16 位置 + int8 法線 + uint16 UV + uint16 索引 + 1024² JPEG 貼圖，base64 內嵌（file:// 可載入、Node 可 require）。
 * ${opts.coord}
 * UV：v 已翻成 glTF／three 慣例（原點在左上），貼圖請用 flipY = false。
 * ${opts.license} */
(globalThis.BA = globalThis.BA || {}).${G} = BA.${G} || {};
BA.${G}.${opts.name} = { verts: ${verts}, tris: ${tris}, size: [${sz.join(', ')}],${centerY}${panel}
  pos: '${b64(pos)}',
  nrm: '${b64(nrm)}',
  uv: '${b64(uv)}',
  idx: '${b64(idx)}',
  tex: '${tex}' };
`;
const bytes = Buffer.byteLength(js);
if (bytes > MAX_BYTES) { console.error(`檔案 ${bytes} bytes 超過上限 ${MAX_BYTES}`); process.exit(1); }
fs.writeFileSync(OUT, js);
console.log(`${path.relative(ROOT, OUT)}：${verts} 頂點 / ${tris} 三角面 / ${bytes} bytes；size=[${sz.join(', ')}]`);
