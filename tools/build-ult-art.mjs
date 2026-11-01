// W14c：把 assets/ult/*.svg（奧義名毛筆字）包成 assets/ult/ult-art.js（data URI）。
// 用 <script> 載入：file:// 開遊戲時 CSS 遮罩不能讀本機 SVG（CORS），script 可以。改了 SVG 要重跑：node tools/build-ult-art.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/ult');
const MAP = { SANCT: 'sanct', ECLIPSE: 'eclipse', SEVER: 'sever', BURN: 'burn' };
const uri = (svg) => 'data:image/svg+xml,' + svg.replace(/(\d+)\.(\d)\d+/g, '$1.$2').replace(/\s+/g, ' ').replace(/[%#<>"]/g, (c) => encodeURIComponent(c));
const lines = Object.entries(MAP).map(([id, f]) => `  ${id}: '${uri(fs.readFileSync(path.join(dir, f + '.svg'), 'utf8')).replace(/'/g, '%27')}',`);
const out = `// 由 tools/build-ult-art.mjs 產生，請勿手改。W14c 奧義名毛筆字（作者 gavin，以 AI 生成；見 assets/ult/README.md）。\n(function (root) {\n  var BA = root.BA = root.BA || {};\n  BA.ultArt = {\n${lines.join('\n')}\n  };\n})(typeof globalThis !== 'undefined' ? globalThis : this);\n`;
fs.writeFileSync(path.join(dir, 'ult-art.js'), out);
console.log('assets/ult/ult-art.js', (out.length / 1024).toFixed(0) + ' KB');
