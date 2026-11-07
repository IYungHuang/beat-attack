// W33 多國語言：四種語言的鍵值與參數一致、缺字退回繁中、切換機制。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { i18n } = require('../src/i18n.js');
['zh-TW', 'zh-CN', 'en', 'fr'].forEach((l) => require(`../src/i18n/${l}.js`));

const params = (s) => (s.match(/\{\w+\}/g) || []).sort();
const LANG_IDS = i18n.LANGS.map((l) => l.id);

test('支援繁中、簡中、英文、法文，預設繁中', () => {
  assert.deepEqual(LANG_IDS, ['zh-TW', 'zh-CN', 'en', 'fr']);
  assert.equal(i18n.DEFAULT, 'zh-TW');
});
test('四種語言的鍵值一致', () => {
  const base = Object.keys(i18n.table('zh-TW')).sort();
  assert.ok(base.length > 0);
  for (const l of LANG_IDS) assert.deepEqual(Object.keys(i18n.table(l)).sort(), base, l);
});
test('每句翻譯都有內容，參數和繁中相同', () => {
  const base = i18n.table('zh-TW');
  for (const l of LANG_IDS) for (const [k, v] of Object.entries(i18n.table(l))) {
    assert.ok(typeof v === 'string' && v.trim(), `${l} ${k} 是空的`);
    assert.deepEqual(params(v), params(base[k]), `${l} ${k} 參數不同`);
  }
});
test('機器翻譯要標待校對，繁中原文不用', () => {
  for (const l of i18n.LANGS) assert.equal(!!l.review, l.id !== 'zh-TW', l.id);
});
test('index.html 寫的繁中和翻譯表相同', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const base = i18n.table('zh-TW');
  const found = [...html.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)];
  assert.ok(found.length > 0);
  for (const [, key, text] of found) assert.equal(text, base[key], key);
  for (const [, list] of html.matchAll(/data-i18n-attr="([^"]+)"[^>]*/g)) {
    for (const pair of list.split(';')) assert.ok(pair.split(':')[1] in base, pair);
  }
});
test('t：依語言取字、代入參數、缺字退回繁中再退回鍵名', () => {
  i18n.register('zh-TW', { 'test.only': '繁中{n}', 'test.hello': '你好' });
  i18n.register('en', { 'test.hello': 'Hello {who}' });
  try {
    i18n.setLang('en');
    assert.equal(i18n.t('test.hello', { who: 'A' }), 'Hello A');
    assert.equal(i18n.t('test.hello'), 'Hello {who}');
    assert.equal(i18n.t('test.only', { n: 3 }), '繁中3');
    assert.equal(i18n.t('test.nothing'), 'test.nothing');
  } finally {
    delete i18n.table('zh-TW')['test.only']; delete i18n.table('zh-TW')['test.hello']; delete i18n.table('en')['test.hello'];
    i18n.setLang('zh-TW');
  }
});
test('setLang：缺欄位或不認識的語言都是繁中，換語言才通知', () => {
  const seen = [];
  const off = i18n.onChange((l) => seen.push(l));
  try {
    i18n.setLang('fr'); assert.equal(i18n.lang(), 'fr');
    i18n.setLang('fr');
    i18n.setLang(undefined); assert.equal(i18n.lang(), 'zh-TW');
    i18n.setLang('fr'); i18n.setLang('xx'); assert.equal(i18n.lang(), 'zh-TW');
    assert.deepEqual(seen, ['fr', 'zh-TW', 'fr', 'zh-TW']);
  } finally { off(); i18n.setLang('zh-TW'); }
});
