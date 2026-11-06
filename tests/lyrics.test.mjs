// 歌詞解析：LRC 時間格式、翻譯、多時間、間奏、壞資料；依秒數找句子。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { parseLrc, lyricIndex } = createRequire(import.meta.url)('../src/lyrics.js');

test('時間格式：分秒、一到三位小數、冒號小數', () => {
  const l = parseLrc('[00:05]a\n[01:02.5]b\n[01:03.50]c\n[01:04.250]d\n[01:05:75]e');
  assert.deepEqual(l.map((x) => x.t), [5, 62.5, 63.5, 64.25, 65.75]);
  assert.deepEqual(l.map((x) => x.text), ['a', 'b', 'c', 'd', 'e']);
});
test('同一秒第二行是翻譯，其餘接在翻譯後', () => {
  assert.deepEqual(parseLrc('[00:10.00]原文\n[00:10.00]翻譯\n[00:10.00]補充\n[00:12.00]下一句'),
    [{ t: 10, text: '原文', tr: '翻譯 補充' }, { t: 12, text: '下一句' }]);
});
test('一句多個時間，並依時間排序', () => {
  const l = parseLrc('[00:30.00][00:10.00]副歌\n[00:20.00]主歌');
  assert.deepEqual(l.map((x) => [x.t, x.text]), [[10, '副歌'], [20, '主歌'], [30, '副歌']]);
});
test('沒有文字是間奏；同一秒有文字時不留空行', () => {
  assert.deepEqual(parseLrc('[00:10.00]\n[00:12.00]\n[00:12.00]有字'), [{ t: 10, text: '' }, { t: 12, text: '有字' }]);
});
test('略過標籤、空行、沒有時間的行，支援 CRLF', () => {
  const l = parseLrc('[ar:someone]\r\n\r\n沒有時間\r\n[00:01.00] 前後空白 \r\n');
  assert.deepEqual(l, [{ t: 1, text: '前後空白' }]);
});
test('不是文字就回傳空陣列', () => {
  for (const v of [undefined, null, 3, {}]) assert.deepEqual(parseLrc(v), []);
  assert.deepEqual(parseLrc(''), []);
});
test('依秒數找句子：第一句前、剛好、句中、最後', () => {
  const l = parseLrc('[00:10.00]a\n[00:20.00]b\n[00:30.00]c');
  assert.deepEqual([0, 9.99, 10, 15, 20, 29.99, 30, 999].map((t) => lyricIndex(l, t)), [-1, -1, 0, 0, 1, 1, 2, 2]);
  assert.equal(lyricIndex([], 5), -1);
});
