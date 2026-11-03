// 霓虹主題城市背景（Blender 算圖，assets/art/neon-city/*.webp：四層天際線＋兩側巨構外牆）→ assets/art/neon-city-layers.js
// 包成 data URL 的 JS：網頁用 file:// 開時 WebGL 不能讀本機圖檔，但可以讀 data URL（同 assets/models/*-lines.js 的做法）。
// 用法：node tools/build-neon-layers.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'assets/art/neon-city');
const out = path.join(root, 'assets/art/neon-city-layers.js');
// L1～L4：四層天際線；facadeA／B-base、-mask：兩側巨構外牆（牆面＋窗光遮罩）
// street：霓虹主選單的整張預算街景（W25，取代流動大樓與網格地板；鏡頭同遊戲：高 15、水平、垂直視角 48°、21:9）
const keys = ['street', 'L1', 'L2', 'L3', 'L4', 'facadeA-base', 'facadeA-mask', 'facadeB-base', 'facadeB-mask'];
const layers = keys.map((k) => {
  const b = fs.readFileSync(path.join(dir, `neon-${k}.webp`));
  return `  '${k}': 'data:image/webp;base64,${b.toString('base64')}',`;
});
fs.writeFileSync(out, `/* 霓虹主題城市四層背景（Blender 算圖），由 tools/build-neon-layers.mjs 從 assets/art/neon-city/*.webp 產生，勿手改。 */\n(window.BA = window.BA || {}).neonLayers = {\n${layers.join('\n')}\n};\n`);
console.log(`wrote ${path.relative(root, out)} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
