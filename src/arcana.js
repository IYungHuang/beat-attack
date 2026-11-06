// W26a 大牌演出：能力卡打出時，插畫從牌後翻出，再縮小飛到左上角。純畫面：只聽引擎事件、只讀狀態，不碰規則。
// 一般牌：翻出 → 飛回自己第二排，停 2 秒。攻擊牌：翻出（較短）→ 飛向對手，紅框小牌在 cast 生效時亮起，停到效果結束。
// 常駐牌：整局固定第一排。畫面的「視角」v：0＝玩家，1＝P2／NOVA／線上其他人（由 hooks.view 決定）。
(function () {
  const BA = (globalThis.BA = globalThis.BA || {});
  const ART = {
    OVERDRIVE: ['overclock', 'I', '過載者', '-17%'], FOG: ['fog', 'II', '迷霧', '-17%'], LOCK: ['lock', 'III', '獄卒', '-17%'],
    FORESIGHT: ['foresight', 'IV', '先知', '-10%'], FORCELINK: ['forcelink', 'V', '引雷者', '-8%'], TIMESTOP: ['timestop', 'VI', '停鐘人', '-5%'],
    ABSORB: ['absorb', 'VII', '聖杯', '-5%'], MIRROR: ['mirror', 'VIII', '鏡身', '-12%'], GLITCHSIGHT: ['glitchsight', 'IX', '見偽者', '-10%'],
    FLOW: ['flow', 'X', '舞者', '-6%'], HARMONYCALC: ['harmony', 'XI', '調律師', '-6%'], FAKE: ['fake', 'XII', '假面', '-17%'],
    STEAL: ['steal', 'XIII', '奪心者', '-12%'], CLEANSE: ['cleanse', 'XIV', '洗禮者', '-17%'], DECOY: ['decoy', 'XV', '替身', '-12%'],
    REVERSE: ['reverse', 'XVI', '倒懸者', '-8%'], SKIM: ['skim', 'XVII', '稅吏', '-8%'], EMBER: ['ember', 'XVIII', '守燼人', '-17%'],
    CHARGE: ['charge', 'XIX', '蓄電聖徒', '-8%'], WARD: ['ward', 'XX', '守夜人', '-17%'], NOISE: ['noise', 'XXI', '雜音', '-17%'],
    GAMBLE: ['gamble', 'XXII', '賭徒', '-5%'], FINALE: ['finale', 'XXIII', '終曲', '-17%'],
  };
  const PASSIVE = new Set(['GLITCHSIGHT', 'FLOW', 'HARMONYCALC']), LEGEND = new Set(['STEAL', 'FINALE']);
  const BLOCKED = new Set(['resisted', 'absorbed', 'reflected', 'sanct', 'decoyed', 'ironWall', 'warded']);
  const HOLD_MS = 700, HEX_HOLD_MS = 350, FLY_MS = 360, HEX_FLY_MS = 440, PIN_MS = 2000, FADE_MS = 320, START_FLIP_MS = 400;
  const EARTH = { overclock: '-5%', fog: '-8%', lock: '-5%', foresight: '-8%', forcelink: '-5%', timestop: '-3%', absorb: '-17%', mirror: '-15%', glitchsight: '-10%', flow: '-6%', harmony: '-6%', cleanse: '-17%', decoy: '-17%', reverse: '-8%', noise: '-8%', gamble: '-4%', finale: '-3%', ember: '-5%', charge: '-2%', ward: '-8%', fake: '-6%', skim: '-2%', steal: '0%' }; // W28a 地球版的牌與翻牌上移量（海報的臉比霓虹版高，不能切到）
  const isEarth = (img) => document.documentElement.dataset.theme === 'dystopia' && img in EARTH;
  const url = (img) => `assets/art/${isEarth(img) ? 'arcana-earth' : 'arcana'}/${img}.webp`;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // hooks：viewport、region(v)→{left,top,width,height,compact,small}（視窗座標）、cards(v)→牌的矩形、view(seat)→v、
  // loadout(v)、humanViews()、active(seat,id,hitStep)、step()、pills(v)→狀態欄元素
  function create(h) {
    const back = document.createElement('div'); back.id = 'arcanaBack'; h.viewport.insertBefore(back, h.before);
    const front = document.createElement('div'); front.id = 'arcanaPins'; h.viewport.appendChild(front);
    const rows = [0, 1].map(() => [0, 1].map(() => { const r = document.createElement('div'); r.className = 'arc-row'; front.appendChild(r); return r; })); // rows[v][0 常駐, 1 暫時]
    let watching = []; // { pin, seat, id, hitStep }
    let poll = 0;
    let timers = []; const flipping = new Set(); // 常駐牌翻牌的排程與翻到一半的牌
    const local = (r) => { const o = h.viewport.getBoundingClientRect(); return { left: r.left - o.left, top: r.top - o.top, width: r.width, height: r.height }; };
    function makeReveal(id) {
      const [img, no, name, shift] = ART[id], v = document.createElement('div');
      v.className = 'arc-reveal' + (LEGEND.has(id) ? ' legend' : '') + (isEarth(img) ? ' earth' : ''); v.style.setProperty('--art', `url(${url(img)})`); v.style.setProperty('--shift', isEarth(img) ? EARTH[img] : shift);
      v.innerHTML = `<div class="no">${no}</div><div class="tt">${name}</div>`; return v;
    }
    function makePin(id, row) {
      const [img, , name] = ART[id]; let pin = row.querySelector(`[data-id="${id}"]`);
      if (!pin) { pin = document.createElement('div'); pin.className = 'arc-pin'; pin.dataset.id = id; pin.style.setProperty('--art', `url(${url(img)})`); pin.innerHTML = `<span>${name}</span>`; row.appendChild(pin); }
      clearTimeout(pin._t); return pin;
    }
    function dropPin(pin) { clearTimeout(pin._t); pin.classList.remove('in'); pin._t = setTimeout(() => { pin.remove(); layout(); }, FADE_MS); watching = watching.filter((w) => w.pin !== pin); }
    // 版面：常駐牌第一排、暫時牌第二排；第二排會壓到牌（窄畫面）就排在常駐牌右邊。狀態欄讓到小牌右邊。
    function layout() {
      [0, 1].forEach((v) => {
        const r = h.region(v), [r1, r2] = rows[v]; const off = !r || r.compact;
        r1.style.display = r2.style.display = off ? 'none' : ''; const pl = h.pills(v);
        if (off) { if (pl) pl.style.left = ''; return; }
        const o = local(r), ph = Math.min(120, r.height * .17), pw = ph * 2 / 3, n = r1.children.length, top = o.top + 8, cs = h.cards(v);
        const minX = Math.min(...cs.map((c) => c.left), Infinity), minY = Math.min(...cs.map((c) => c.top), Infinity);
        const hits = minX < r.left + pw + 14 && r.top + 8 + ph * 2 + 6 > minY;
        [r1, r2].forEach((x) => x.style.setProperty('--pinh', ph + 'px'));
        r1.style.left = o.left + 10 + 'px'; r1.style.top = top + 'px';
        r2.style.left = o.left + 10 + (hits ? n * (pw + 6) : 0) + 'px'; r2.style.top = top + (n && !hits ? ph + 6 : 0) + 'px';
        const used = hits || !n ? n + r2.children.length : Math.max(n, r2.children.length);
        if (pl) pl.style.left = used ? `${10 + used * (pw + 6) + 6}px` : '';
      });
    }
    function geometry(v) { // 大牌尺寸：貼齊半邊高度；半邊太窄（NOVA 面板）就改以寬度為準，不被切掉
      const r = h.region(v); if (!r) return null; const o = local(r);
      let H = o.height - 12, W = H * 2 / 3; if (W > o.width * .86) { W = o.width * .86; H = W * 1.5; }
      return { left: o.left + (o.width - W) / 2, top: o.top + 6 + (o.height - 12 - H) / 2, width: W, height: H, region: o };
    }
    function reveal(id, v, hold, then) {
      const g = geometry(v), r = h.region(v);
      if (!g || r.small || reduced()) { then(null); return; } // NOVA 的小面板放不下，直接飛
      const el = makeReveal(id); Object.assign(el.style, { left: g.left + 'px', top: g.top + 'px', width: g.width + 'px', height: g.height + 'px' }); back.appendChild(el);
      if (LEGEND.has(id)) { const f = document.createElement('div'); f.className = 'arc-flash'; Object.assign(f.style, { left: g.region.left + 'px', top: g.region.top + 'px', width: g.region.width + 'px', height: g.region.height + 'px' }); back.appendChild(f); setTimeout(() => f.remove(), 320); }
      el.animate([{ transform: 'perspective(900px) rotateY(88deg) scale(.86)', opacity: .4 }, { transform: 'perspective(900px) rotateY(0) scale(1)', opacity: 1 }], { duration: 200, easing: 'ease-out', fill: 'forwards' });
      setTimeout(() => then(el), hold);
    }
    function fly(el, from, to, ms, endOpacity) {
      el.getAnimations().forEach((a) => a.cancel()); el.style.transformOrigin = '0 0';
      const sx = to.height / from.height, end = `translate(${to.left - from.left}px, ${to.top - from.top}px) scale(${sx})`;
      el.animate([{ transform: 'none', opacity: 1, offset: 0 }, { opacity: 1, offset: .6 }, { transform: end, opacity: endOpacity, offset: 1 }], { duration: ms, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' }).onfinish = () => el.remove();
    }
    function ownCard(e, v) {
      reveal(e.id, v, HOLD_MS, (el) => {
        const row = rows[v][1], r = h.region(v); if (!r || r.compact) { if (el) el.remove(); return; }
        const pin = makePin(e.id, row); pin.classList.remove('foe', 'wait'); layout();
        const hold = () => { pin.classList.add('in'); pin._t = setTimeout(() => dropPin(pin), PIN_MS); };
        if (!el) { hold(); return; }
        fly(el, geometry(v), local(pin.getBoundingClientRect()), FLY_MS, 0); setTimeout(hold, 200);
      });
    }
    function strike(e) {
      const vf = h.view(e.from), vt = h.view(e.to), rf = h.region(vf), rt = h.region(vt), id = e.id;
      if (!rt) return;
      reveal(id, vf, HEX_HOLD_MS, (el) => {
        const pin = rt.compact ? null : makePin(id, rows[vt][1]);
        if (pin) { pin.classList.add('foe'); pin.classList.toggle('wait', !pin.classList.contains('lit')); layout(); }
        const lt = local(rt), to = pin ? local(pin.getBoundingClientRect()) : { left: lt.left + lt.width / 2 - lt.height * .1, top: lt.top + lt.height * .35, width: lt.height * .2, height: lt.height * .3 };
        const land = () => { hit(vt); if (pin) pin.classList.add('in'); };
        if (reduced()) { if (el) el.remove(); land(); return; }
        let from = el ? geometry(vf) : null;
        if (!el) { const o = rf ? local(rf) : to; from = { left: o.left + o.width / 2 - 40, top: o.top, width: 80, height: 120 }; el = makeReveal(id); Object.assign(el.style, { left: from.left + 'px', top: from.top + 'px', width: '80px', height: '120px' }); back.appendChild(el); }
        fly(el, from, to, HEX_FLY_MS, pin ? .2 : 0); setTimeout(land, HEX_FLY_MS * .77);
      });
    }
    function hit(v) { // 被打的一方邊緣閃紅（在牌後面）
      const r = h.region(v); if (!r || reduced()) return; const o = local(r), f = document.createElement('div'); f.className = 'arc-hit';
      Object.assign(f.style, { left: o.left + 'px', top: o.top + 'px', width: o.width + 'px', height: o.height + 'px' }); back.appendChild(f); setTimeout(() => f.remove(), 440);
    }
    function flipPassive(id, v) { // 常駐牌：從牌後面翻出，回到左上角固定的小牌。翻牌中連按不疊圖
      const key = v + id, pin = rows[v][0].querySelector(`[data-id="${id}"]`);
      if (!pin || flipping.has(key)) return;
      flipping.add(key);
      reveal(id, v, HOLD_MS, (el) => {
        const r = h.region(v);
        if (!el || !el.isConnected || !r || r.compact) { if (el) el.remove(); flipping.delete(key); if (pin.isConnected) pulse(pin); return; }
        fly(el, geometry(v), local(pin.getBoundingClientRect()), FLY_MS, 0);
        timers.push(setTimeout(() => { flipping.delete(key); pulse(pin); }, FLY_MS));
      });
    }
    function pulse(pin) { pin.classList.remove('on'); void pin.offsetWidth; pin.classList.add('on'); }
    function onCast(e) {
      const vt = h.view(e.to), rt = h.region(vt); if (!rt || rt.compact) return;
      const row = rows[vt][1];
      if (BLOCKED.has(e.result)) { const pin = row.querySelector(`[data-id="${e.id}"].foe`); if (pin) { pin.classList.add('void'); dropPin(pin); } return; } // 被擋下：小牌直接淡掉
      const pin = makePin(e.id, row); pin.classList.add('foe', 'in', 'lit'); pin.classList.remove('wait'); pulse(pin); layout(); // 反彈回來的沒有預告，這裡補上
      watching = watching.filter((w) => w.pin !== pin); watching.push({ pin, seat: e.to, id: e.id, hitStep: h.step() });
      if (!poll) poll = setInterval(check, 120);
    }
    function check() { // 效果結束才收牌：看引擎狀態，所以淨化、時間延長都會對上
      watching.slice().forEach((w) => { if (!h.active(w.seat, w.id, w.hitStep)) { w.pin.classList.remove('lit'); dropPin(w.pin); } });
      if (!watching.length) { clearInterval(poll); poll = 0; }
    }
    function clear() {
      clearInterval(poll); poll = 0; watching = []; back.textContent = ''; timers.forEach(clearTimeout); timers = []; flipping.clear();
      rows.forEach((rs) => rs.forEach((r) => { [...r.children].forEach((p) => clearTimeout(p._t)); r.textContent = ''; })); layout();
    }
    function start() {
      clear();
      h.humanViews().forEach((v) => {
        h.loadout(v).filter((id) => PASSIVE.has(id) && ART[id]).forEach((id, i) => { // 開局依序翻一次，讓玩家看到自己帶了什麼
          makePin(id, rows[v][0]).classList.add('in');
          timers.push(setTimeout(() => flipPassive(id, v), START_FLIP_MS + i * (HOLD_MS + FLY_MS)));
        });
      });
      layout();
      const seen = new Set([...h.humanViews().flatMap((v) => h.loadout(v)), 'FOG', 'FAKE', 'LOCK', 'STEAL', 'REVERSE', 'SKIM', 'NOISE']);
      seen.forEach((id) => { if (ART[id]) { const i = new Image(); i.src = url(ART[id][0]); } }); // 先載好，第一次翻牌不延遲
    }
    function event(e) {
      switch (e.type) {
        case 'ability': {
          const v = h.view(e.side); if (v === null || !ART[e.id]) return;
          if (!e.ok) { if (e.reason === 'passive') flipPassive(e.id, v); return; }
          if (!e.hex) ownCard(e, v); // 攻擊牌由 castQueued 接手（NOVA 也走那條）
          return;
        }
        case 'castQueued': if (ART[e.id]) strike(e); return;
        case 'cast': if (ART[e.id]) onCast(e); return;
        case 'end': clear(); return;
        default: return;
      }
    }
    return { event, start, clear, layout };
  }
  BA.arcana = { create, ART, EARTH, url };
})();
