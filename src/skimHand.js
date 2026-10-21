// W10a 竊分（SKIM）鬼手演出：純視覺，只「訂閱」對局引擎事件（match.on），不回寫規則、不用 Math.random。
// 流程（約 1 小節，俏皮的「偷捏就跑」，不是恐怖抓取）：受害方分數旁開傳送門 → 鬼手（五指人手捏硬幣）（依主題 assets/art/skim-hand-*.png）彈出
// → 捏一下（硬幣由 hexPhysics 的 Rapier 純視覺剛體陸續被拉向施法方）→ 得意晃動 → 咻地縮回淡出。唯一文字＝「竊分」。prefers-reduced-motion：只淡入淡出，無位移、無剛體。
// file:// 可用：以 <img src="assets/art/..."> 相對路徑載入（同 joker-hat.png），不經 bundler／fetch。
(function (root) {
  var BA = root.BA = root.BA || {};
  var ART = { neon: 'assets/art/skim-hand-neon.png', dystopia: 'assets/art/skim-hand-dystopia.png', white: 'assets/art/skim-hand-white.png' };
  BA.SKIM_HAND_ART = ART;
  BA.createSkimHand = function (host) {
    var doc = host.document || root.document;
    var layer = null, live = [];
    var api = { log: [], active: function () { return live.length; } };
    function ensureLayer() {
      if (layer && layer.isConnected) return layer;
      layer = doc.createElement('div'); layer.id = 'skimHandLayer'; layer.setAttribute('aria-hidden', 'true');
      doc.body.appendChild(layer); return layer;
    }
    function play(toNova) {
      var theme = host.theme ? host.theme() : 'dystopia'; if (!ART[theme]) theme = 'dystopia';
      var reduced = !!(host.reduced && host.reduced());
      var barMs = Math.max(1200, host.barMs ? host.barMs() : 2000);
      var r = host.scoreRect(toNova ? 'nova' : 'you'); // 受害方分數（已夾進視窗）
      if (!r) return null;
      var size = Math.round(Math.max(150, Math.min(240, (root.innerHeight || 720) * 0.3)));
      var el = doc.createElement('div');
      el.className = 'skim-hand ' + 'skim-' + theme + (reduced ? ' still' : '') + (toNova ? ' on-nova' : ' on-you');
      el.style.setProperty('--sh-size', size + 'px');
      el.style.setProperty('--sh-ms', barMs + 'ms');
      // 傳送門中心＝分數下緣；手往上長
      var cx = r.left + r.width / 2, cy = r.top + r.height + 8;
      cx = Math.max(size / 2 + 4, Math.min((root.innerWidth || 1024) - size / 2 - 4, cx));
      el.style.left = Math.round(cx - size / 2) + 'px';
      el.style.top = Math.round(cy - size * 0.55) + 'px';
      el.innerHTML = '<div class="sh-portal"></div><img class="sh-img" alt="" draggable="false" src="' + ART[theme] + '"><span class="sh-label">竊分</span>';
      ensureLayer().appendChild(el);
      live.push(el);
      api.log.push([toNova ? 'nova' : 'you', theme, reduced ? 'fade' : 'hand']);
      setTimeout(function () { el.remove(); var i = live.indexOf(el); if (i >= 0) live.splice(i, 1); }, barMs + 300);
      return el;
    }
    api.play = play;
    // 只在 SKIM 施法「命中」時演出（被抵抗／誘餌吃掉不演）；反射時 to＝原施法者，同樣依 to 決定受害方。
    api.onEvent = function (e) {
      if (!e || e.type !== 'cast' || e.id !== 'SKIM' || e.result !== 'hit') return;
      play(e.to === 1);
    };
    return api;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof window !== 'undefined' ? window : globalThis);
