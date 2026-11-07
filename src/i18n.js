// W33 多國語言：只管顯示文字，不進對局、回放或線上同步。翻譯表在 src/i18n/<語言>.js，用法見 docs/construction/w33-guidance.md。
// 鍵名依用途分區（settings.*，之後的故事與任務放 story.*）；register 可重複呼叫，同語言會合併，故事文字可以另開檔案。
(function (root) {
  const BA = (root.BA = root.BA || {});
  const DEFAULT = 'zh-TW';
  // review：翻譯尚待真人校對。font：這個語言需要另外載入的字型（用到才載）。
  const LANGS = [
    { id: 'zh-TW', name: '繁體中文', review: null },
    { id: 'zh-CN', name: '简体中文', review: 'machine', font: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;700;900&display=swap' },
    { id: 'en', name: 'English', review: 'machine' },
    { id: 'fr', name: 'Français', review: 'machine' },
  ];
  const tables = {};
  const listeners = [];
  const fontsLoaded = {};
  let cur = DEFAULT;

  const normalize = (lang) => (LANGS.some((l) => l.id === lang) ? lang : DEFAULT);
  const info = (lang) => LANGS.find((l) => l.id === normalize(lang));

  function register(lang, table) { tables[lang] = Object.assign(tables[lang] || {}, table); }
  function table(lang) { return (tables[lang] = tables[lang] || {}); }

  // 這個語言沒有的句子退回繁中，畫面不會開天窗；繁中也沒有才露出鍵名
  function t(key, params) {
    const own = table(cur)[key], s = own !== undefined ? own : table(DEFAULT)[key];
    if (s === undefined) return key;
    return params ? s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? params[k] : m)) : s;
  }

  // 靜態 HTML：data-i18n="鍵" 換文字；data-i18n-attr="aria-label:鍵;title:鍵" 換屬性
  function apply(rootEl) {
    if (!rootEl || !rootEl.querySelectorAll) return;
    rootEl.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    rootEl.querySelectorAll('[data-i18n-attr]').forEach((el) => {
      el.dataset.i18nAttr.split(';').forEach((pair) => { const [attr, key] = pair.split(':'); el.setAttribute(attr, t(key)); });
    });
  }

  function syncDocument() {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = cur; // CSS 用 :lang() 換字型
    const font = info(cur).font;
    if (font && !fontsLoaded[cur]) {
      fontsLoaded[cur] = true;
      const link = document.createElement('link');
      link.rel = 'stylesheet'; link.href = font;
      document.head.appendChild(link);
    }
    apply(document);
  }

  function setLang(lang) {
    const next = normalize(lang), changed = next !== cur;
    cur = next;
    syncDocument();
    if (changed) listeners.slice().forEach((fn) => fn(cur));
  }

  function onChange(fn) {
    listeners.push(fn);
    return () => { const i = listeners.indexOf(fn); if (i >= 0) listeners.splice(i, 1); };
  }

  BA.i18n = { DEFAULT, LANGS, register, table, t, apply, setLang, onChange, lang: () => cur, info: () => info(cur) };
  BA.t = t;
  if (typeof module !== 'undefined' && module.exports) module.exports = { i18n: BA.i18n };
})(globalThis);
