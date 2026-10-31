// index.html 的 <style> 大括號要平衡：多一個 `}` 會讓 Chromium 丟掉下一條規則（W18a 曾經吃掉 body.two-p .floor）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 去掉註解與字串後，逐字元數深度；深度不可小於 0，結尾必須回到 0。回傳第一個出錯的行號（找不到為 0）。
export function braceError(css) {
  const s = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (m) => m.replace(/[^\n]/g, ' '));
  let d = 0, line = 1;
  for (const ch of s) {
    if (ch === '\n') line++;
    else if (ch === '{') d++;
    else if (ch === '}' && --d < 0) return { line, why: '多出的 }' };
  }
  return d === 0 ? null : { line, why: `少了 ${d} 個 }` };
}

test('braceError 本身：抓得到多餘與缺少的大括號，註解與字串裡的不算', () => {
  assert.equal(braceError('a { b: c; } /* } */ d { content: "}"; }'), null);
  assert.ok(braceError('a { b: c; }\n}\nd { e: f; }'));
  assert.ok(braceError('a { b: c;'));
});

test('index.html 每個 <style> 的大括號平衡', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const blocks = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)];
  assert.ok(blocks.length > 0);
  for (const m of blocks) {
    const startLine = html.slice(0, m.index).split('\n').length;
    const err = braceError(m[1]);
    assert.equal(err, null, err ? `index.html 約第 ${startLine + err.line - 1} 行：${err.why}` : '');
  }
});
