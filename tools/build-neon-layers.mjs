// 霓虹主題城市四層背景（Blender 算圖，assets/art/neon-city/neon-L1～L4.webp）→ assets/art/neon-city-layers.js
// 包成 data URL 的 JS：網頁用 file:// 開時 WebGL 不能讀本機圖檔，但可以讀 data URL（同 assets/models/*-lines.js 的做法）。
// 用法：node tools/build-neon-layers.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'assets/art/neon-city');
const out = path.join(root, 'assets/art/neon-city-layers.js');
const layers = ['L1', 'L2', 'L3', 'L4'].map((k) => {
  const b = fs.readFileSync(path.join(dir, `neon-${k}.webp`));
  return `  ${k}: 'data:image/webp;base64,${b.toString('base64')}',`;
});
fs.writeFileSync(out, `/* 霓虹主題城市四層背景（Blender 算圖），由 tools/build-neon-layers.mjs 從 assets/art/neon-city/*.webp 產生，勿手改。 */\n(window.BA = window.BA || {}).neonLayers = {\n${layers.join('\n')}\n};\n`);
console.log(`wrote ${path.relative(root, out)} (${Math.round(fs.statSync(out).size / 1024)} KB)`);
