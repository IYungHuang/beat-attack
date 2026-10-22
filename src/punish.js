// W10b：存檔篡改懲罰骨架（視覺留後細修）
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var stealTimers = [];
  var clownEl = null;

  BA.punish = {
    isActive: function (profile) {
      return !!(profile && profile.tampered);
    },

    // 本場安排 2～5 次偷錢（佔位：直接扣金幣 + console）
    scheduleSteal: function (profile, onSteal) {
      if (!BA.punish.isActive(profile)) return;
      stealTimers.forEach(clearTimeout);
      stealTimers = [];
      var n = 2 + Math.floor(Math.random() * 4); // 2～5
      for (var i = 0; i < n; i++) {
        var delay = 2000 + Math.random() * 8000;
        stealTimers.push(setTimeout(function () {
          var amount = 10 + Math.floor(Math.random() * 21); // 10～30
          if (profile.coins > 0) {
            profile.coins = Math.max(0, profile.coins - amount);
            if (typeof onSteal === 'function') onSteal(amount);
            else console.warn('[punish] stole', amount);
          }
        }, delay));
      }
    },

    // 對戰中小丑（佔位：純色方塊來回跑）
    spawnClown: function () {
      if (clownEl) return;
      clownEl = document.createElement('div');
      clownEl.id = 'punish-clown';
      clownEl.textContent = '🤡';
      clownEl.style.cssText = [
        'position:fixed', 'z-index:9999', 'font-size:48px',
        'pointer-events:none', 'transition:transform 1.2s linear',
        'left:10px', 'top:40%'
      ].join(';');
      document.body.appendChild(clownEl);
      var dir = 1;
      var pos = 10;
      var timer = setInterval(function () {
        if (!clownEl) { clearInterval(timer); return; }
        pos += dir * 8;
        if (pos > window.innerWidth - 60 || pos < 10) dir *= -1;
        clownEl.style.left = pos + 'px';
        clownEl.style.transform = dir > 0 ? 'scaleX(1)' : 'scaleX(-1)';
      }, 50);
      clownEl._timer = timer;
    },

    removeClown: function () {
      if (!clownEl) return;
      if (clownEl._timer) clearInterval(clownEl._timer);
      clownEl.remove();
      clownEl = null;
    },

    // 首頁小偷眼罩（佔位）
    showMask: function (container) {
      if (!container) return;
      var mask = document.getElementById('punish-mask');
      if (mask) return;
      mask = document.createElement('span');
      mask.id = 'punish-mask';
      mask.textContent = '🎭';
      mask.title = '存檔異常';
      mask.style.cssText = 'margin-left:6px;font-size:18px;';
      container.appendChild(mask);
    },

    hideMask: function () {
      var mask = document.getElementById('punish-mask');
      if (mask) mask.remove();
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
