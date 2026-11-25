// Beat Attack — 手機效能面板（W43b 調查卡頓用）：網址加 ?perf=1 才出現。顯示每秒幀數與最慢一幀，
// 並可以一項一項關掉可能吃 GPU 的東西（3D 背景、陰影與濾鏡、心臟 3D、動畫），看關哪一項最有感。只是調查工具，不影響遊戲。
(function (root) {
  'use strict';
  if (!/[?&]perf=1\b/.test(location.search)) return;
  function boot() {
    var box = document.createElement('div');
    box.id = 'perfPanel';
    box.style.cssText = 'position:fixed;left:6px;top:6px;z-index:2147483647;padding:6px 8px;background:rgba(0,0,0,.78);color:#9f9;font:12px/1.35 ui-monospace,monospace;border:1px solid #3a3;border-radius:6px;pointer-events:auto;user-select:none;max-width:260px';
    var fps = document.createElement('div'); box.appendChild(fps);
    var info = document.createElement('div'); info.style.cssText = 'color:#cfc;opacity:.8;margin:2px 0 4px'; box.appendChild(info);
    var st = document.createElement('style'); document.head.appendChild(st);
    var flags = { bg: false, filt: false, heart: false, anim: false, gl: false };
    function css() {
      var s = '';
      if (flags.filt) s += '*,*::before,*::after{filter:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;box-shadow:none!important;text-shadow:none!important;mix-blend-mode:normal!important}';
      if (flags.heart) s += '#heartCv,#heartCv2{display:none!important}';
      if (flags.anim) s += '*,*::before,*::after{animation-play-state:paused!important;transition:none!important}';
      if (flags.gl) s += 'canvas{display:none!important}';
      st.textContent = s;
      if (root.bg3d && root.bg3d.setPaused) root.bg3d.setPaused(flags.bg);
    }
    [['bg', '關 3D 背景'], ['filt', '關陰影／濾鏡'], ['heart', '關心臟 3D'], ['anim', '停 CSS 動畫'], ['gl', '藏起所有畫布']].forEach(function (it) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = it[1];
      b.style.cssText = 'display:block;margin:3px 0;padding:4px 6px;width:100%;font:12px ui-monospace,monospace;color:#cfc;background:#132;border:1px solid #3a3;border-radius:4px';
      b.addEventListener('click', function (e) { e.stopPropagation(); flags[it[0]] = !flags[it[0]]; b.style.background = flags[it[0]] ? '#363' : '#132'; css(); });
      box.appendChild(b);
    });
    document.body.appendChild(box);
    var busy = 0; // 這一秒內「長任務」（超過 50ms 的 JS）的總時間
    try { new PerformanceObserver(function (l) { l.getEntries().forEach(function (e) { busy += e.duration; }); }).observe({ entryTypes: ['longtask'] }); } catch (e) { busy = -1; }
    var n = 0, t0 = performance.now(), last = t0, worst = 0;
    (function tick(t) {
      n++; worst = Math.max(worst, t - last); last = t;
      if (t - t0 >= 1000) {
        fps.textContent = 'FPS ' + Math.round(n * 1000 / (t - t0)) + '　最慢 ' + Math.round(worst) + 'ms';
        var cs = document.querySelectorAll('canvas'), live = 0;
        for (var i = 0; i < cs.length; i++) if (cs[i].width * cs[i].height > 4 && cs[i].offsetParent !== null) live++;
        info.textContent = 'DPR ' + (root.devicePixelRatio || 1) + '　畫面 ' + innerWidth + '×' + innerHeight + '　畫布 ' + live + '　JS 長任務 ' + (busy < 0 ? '?' : Math.round(busy) + 'ms') + '　' + (document.documentElement.classList.contains('phone') ? '手機' : '非手機');
        if (busy > 0) busy = 0;
        n = 0; t0 = t; worst = 0;
      }
      requestAnimationFrame(tick);
    })(performance.now());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof globalThis !== 'undefined' ? globalThis : this);
