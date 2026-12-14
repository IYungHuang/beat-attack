// 地球 Day 1–6 引導通話：非阻斷浮卡＋阿哲（室內房間感）／林微（耳機濾波）＋主選單 BGM 壓低
// Day 1 接點：主選單、教學 1、Day 1 辦案桌、比對吻合、任務卷宗整備、Day 1 結算（S／B 過關、C 撤離）。
// Day 2–6 接點：每日開桌簡報＋結算（S／B、C）；Day 4 結算起阿哲斷後失聯，改由林微透過耳機獨撐通訊。
// 台詞與配音規格見 docs/design/day1-mentor-guide-script.md、docs/design/day2-6-mentor-guide-script.md。音檔放 assets/audio/mentor/。
(function (root) {
  const BA = (root.BA = root.BA || {});
  const BASE = 'assets/audio/mentor/';
  const PORTRAITS = {
    azhe: 'assets/art/portraits/azhe-warm.webp',
    linwei: 'assets/art/portraits/linwei-close.webp',
  };
  // 節點順序＝劇情順序；seen 由呼叫端（profile.mentorSeen）負責，模組本身只問「看過沒」。
  const NODES = {
    menu:     { speaker: 'azhe',   file: 'mentor-01-menu.wav',     key: 'mentor.01.line' },
    train:    { speaker: 'azhe',   file: 'mentor-02-train.wav',    key: 'mentor.02.line' },
    desk:     { speaker: 'azhe',   file: 'mentor-03-desk.wav',     key: 'mentor.03.line' },
    compared: { speaker: 'linwei', file: 'mentor-04-compared.wav', key: 'mentor.04.line' },
    prep:     { speaker: 'linwei', file: 'mentor-05-prep.wav',     key: 'mentor.05.line' },
    pass:     { speaker: 'azhe',   file: 'mentor-06a-pass.wav',    key: 'mentor.06a.line' },
    evade:    { speaker: 'linwei', file: 'mentor-06b-evade.wav',   key: 'mentor.06b.line' },
    // Day 2–6（地球篇）
    d2_desk:  { speaker: 'azhe',   file: 'mentor-d2-desk.wav',     key: 'mentor.d2.desk' },
    d2_pass:  { speaker: 'azhe',   file: 'mentor-d2-pass.wav',     key: 'mentor.d2.pass' },
    d2_evade: { speaker: 'linwei', file: 'mentor-d2-evade.wav',    key: 'mentor.d2.evade' },
    d3_desk:  { speaker: 'azhe',   file: 'mentor-d3-desk.wav',     key: 'mentor.d3.desk' },
    d3_pass:  { speaker: 'linwei', file: 'mentor-d3-pass.wav',     key: 'mentor.d3.pass' },
    d3_evade: { speaker: 'azhe',   file: 'mentor-d3-evade.wav',    key: 'mentor.d3.evade' },
    d4_desk:  { speaker: 'azhe',   file: 'mentor-d4-desk.wav',     key: 'mentor.d4.desk' },
    d4_pass:  { speaker: 'linwei', file: 'mentor-d4-pass.wav',     key: 'mentor.d4.pass' },
    d4_evade: { speaker: 'linwei', file: 'mentor-d4-evade.wav',    key: 'mentor.d4.evade' },
    d5_desk:  { speaker: 'linwei', file: 'mentor-d5-desk.wav',     key: 'mentor.d5.desk' },
    d5_pass:  { speaker: 'linwei', file: 'mentor-d5-pass.wav',     key: 'mentor.d5.pass' },
    d5_evade: { speaker: 'linwei', file: 'mentor-d5-evade.wav',    key: 'mentor.d5.evade' },
    d6_desk:  { speaker: 'linwei', file: 'mentor-d6-desk.wav',     key: 'mentor.d6.desk' },
    d6_pass:  { speaker: 'linwei', file: 'mentor-d6-pass.wav',     key: 'mentor.d6.pass' },
    d6_evade: { speaker: 'linwei', file: 'mentor-d6-evade.wav',    key: 'mentor.d6.evade' },
  };
  // 沒有音檔（還沒配音、或載入失敗）時，字幕至少留得住人：依字數估一個合理的停留時間。
  const fallbackMs = (text) => Math.min(14000, Math.max(3200, String(text || '').length * 220 + 600));

  class CallSound {
    constructor(opts) {
      this.muted = opts.muted || (() => false);
      this.ctx = null;
      this.master = null;
      this.buffers = {};
      this.loading = {};
      this.active = new Set();
      this.token = 0;
    }

    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
      }
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { this.ctx = new AC(); } catch (_) { return null; }
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted() ? 0 : 0.9;
      const limiter = this.ctx.createDynamicsCompressor();
      limiter.threshold.value = -3;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.1;
      this.master.connect(limiter);
      limiter.connect(this.ctx.destination);
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return this.ctx;
    }

    setMuted() {
      if (this.master) this.master.gain.value = this.muted() ? 0 : 0.9;
    }

    load(file) {
      const ctx = this.ensure();
      if (!ctx) return Promise.resolve(null);
      // file:// 直開（瀏覽器測試）不抓音檔：fetch 會被 CORS 擋下並在 console 噴錯；開發／Electron 走本機 http，音檔照常。
      if (root.location && root.location.protocol === 'file:') return Promise.resolve(null);
      if (this.buffers[file]) return Promise.resolve(this.buffers[file]);
      if (this.loading[file]) return this.loading[file];
      this.loading[file] = fetch(BASE + file)
        .then((res) => (res.ok ? res.arrayBuffer() : null))
        .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
        .then((buf) => { if (buf) this.buffers[file] = buf; return buf; })
        .catch(() => null);
      return this.loading[file];
    }

    // style：azhe＝同一個地下室的房間感（乾、帶一點早期反射）；linwei＝耳機貼耳（低頻厚、2.8k 清楚）
    play(file, style, onEnd) {
      const ctx = this.ensure();
      if (!ctx) { onEnd(); return 0; }
      this.stop();
      const token = ++this.token;
      this.setMuted();
      const buf = this.buffers[file];
      if (!buf) { onEnd(); return 0; }

      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const out = ctx.createGain();

      if (style === 'headphones') {
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 80;
        const low = ctx.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 190; low.gain.value = 2.2;
        const pres = ctx.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 2800; pres.gain.value = 2.0; pres.Q.value = 0.8;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000;
        out.gain.value = 0.95;
        src.connect(hp).connect(low).connect(pres).connect(lp).connect(out);
      } else {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
        const dry = ctx.createGain(); dry.gain.value = 0.92;
        const d1 = ctx.createDelay(); d1.delayTime.value = 0.016;
        const d1LP = ctx.createBiquadFilter(); d1LP.type = 'lowpass'; d1LP.frequency.value = 2100;
        const d1G = ctx.createGain(); d1G.gain.value = 0.05;
        out.gain.value = 0.92;
        src.connect(lp);
        lp.connect(dry).connect(out);
        lp.connect(d1).connect(d1LP).connect(d1G).connect(out);
      }

      out.connect(this.master);
      this.active.add(src);
      src.onended = () => {
        this.active.delete(src);
        if (token === this.token) onEnd();
      };
      src.start(now);
      return buf.duration;
    }

    stop() {
      this.token++;
      for (const src of this.active) { try { src.stop(); } catch (_) {} }
      this.active.clear();
    }
  }

  function create(opts) {
    opts = opts || {};
    const t = opts.t || (root.BA && root.BA.t) || ((k) => k);
    const snd = new CallSound(opts);
    const pending = [];
    let host = null, face = null, who = null, line = null, closeBtn = null;
    let busy = false, current = null, autoTimer = 0, hideTimer = 0, escBound = false;
    let hostDialog = null; // 卡片目前借掛在哪個原生 modal dialog（top layer）
    const reduced = () => !!(opts.reduced && opts.reduced());

    // 原生 <dialog>.showModal() 在 top layer，z-index 再高也壓不過它的遮罩；
    // 卡片要看得見、× 按得到，只能暫時掛進那個 dialog（成為它的子節點就不會被 backdrop 蓋住）。
    function topDialog() {
      const list = document.querySelectorAll('dialog[open]');
      return list.length ? list[list.length - 1] : null;
    }
    function onDialogClose() {
      hostDialog = null;
      if (host && host.parentElement !== document.body) document.body.appendChild(host);
    }
    function placeHost() {
      if (!host) return;
      if (hostDialog) { hostDialog.removeEventListener('close', onDialogClose); hostDialog = null; }
      const dlg = topDialog();
      if (dlg) {
        hostDialog = dlg;
        dlg.addEventListener('close', onDialogClose, { once: true });
        if (host.parentElement !== dlg) dlg.appendChild(host);
      } else if (host.parentElement !== document.body) {
        document.body.appendChild(host);
      }
    }
    function detachHost() {
      if (hostDialog) { hostDialog.removeEventListener('close', onDialogClose); hostDialog = null; }
      if (host && host.parentElement && host.parentElement !== document.body) document.body.appendChild(host);
    }

    function mount() {
      if (host) return;
      host = document.createElement('div');
      host.id = 'mentorCall';
      host.setAttribute('role', 'status');
      host.setAttribute('aria-live', 'polite');
      host.hidden = true;
      host.innerHTML = '<div class="mc-card">'
        + '<div class="mc-face"><img alt=""></div>'
        + '<div class="mc-copy"><div class="mc-who"></div><p class="mc-line"></p></div>'
        + '<button type="button" class="mc-close" aria-label=""></button>'
        + '</div>';
      document.body.appendChild(host);
      face = host.querySelector('.mc-face img');
      who = host.querySelector('.mc-who');
      line = host.querySelector('.mc-line');
      closeBtn = host.querySelector('.mc-close');
      closeBtn.addEventListener('click', (e) => { e.stopPropagation(); dismiss('close'); });
    }

    function duck(on) {
      if (opts.duck) { try { opts.duck(!!on); } catch (_) {} }
    }

    function bindEsc() {
      if (escBound) return;
      escBound = true;
      root.addEventListener('keydown', onKey, true);
    }
    function unbindEsc() {
      if (!escBound) return;
      escBound = false;
      root.removeEventListener('keydown', onKey, true);
    }
    function onKey(e) {
      if (e.key !== 'Escape') return;
      dismiss('esc');
    }

    function begin(id, corner) {
      const node = NODES[id];
      if (!node) return false;
      mount();
      if (opts.hasSeen && opts.hasSeen(id)) return false;
      if (opts.markSeen) { try { opts.markSeen(id); } catch (_) {} }
      busy = true;
      current = id;
      snd.setMuted();
      host.classList.toggle('is-right', corner === 'right');
      placeHost(); // 有 modal dialog 開著就先借掛進去，不然卡片會被 backdrop 蓋住

      face.src = PORTRAITS[node.speaker] || '';
      who.textContent = t(node.speaker === 'linwei' ? 'mentor.linwei' : 'mentor.azhe');
      line.textContent = t(node.key);
      closeBtn.setAttribute('aria-label', t('mentor.close'));
      closeBtn.textContent = '×';

      duck(true);
      host.hidden = false;
      // 下一幀再上 is-in，讓 CSS 的淡入／上浮真的跑一次
      requestAnimationFrame(() => { if (current === id) host.classList.add('is-in'); });
      bindEsc();

      const budget = fallbackMs(t(node.key));
      const viaAudio = () => new Promise((resolve) => {
        let done = false;
        const finish = () => { if (!done) { done = true; resolve(); } };
        // 先載入（檔案不在就立刻走字幕計時）
        snd.load(node.file).then((buf) => {
          if (!busy || current !== id) return finish();
          if (!buf) {
            autoTimer = setTimeout(finish, budget);
            return;
          }
          const dur = snd.play(node.file, node.speaker === 'linwei' ? 'headphones' : 'room', finish);
          if (!dur) { autoTimer = setTimeout(finish, budget); }
        });
      });

      viaAudio().then(() => {
        if (!busy || current !== id) return;
        autoTimer = setTimeout(() => dismiss('auto'), 700);
      });
      return true;
    }

    function show(id, o) {
      if (!NODES[id]) return false;
      if (opts.hasSeen && opts.hasSeen(id)) return false;
      if (busy) {
        if (current !== id && pending.indexOf(id) < 0) pending.push(id);
        return true;
      }
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
      return begin(id, o && o.corner);
    }

    function dismiss(reason) {
      if (!busy || !host) return;
      busy = false;
      current = null;
      clearTimeout(autoTimer); autoTimer = 0;
      snd.stop();
      unbindEsc();
      duck(false);
      host.classList.remove('is-in');
      const finish = () => {
        host.hidden = true;
        hideTimer = 0;
        detachHost();
        if (pending.length) {
          const next = pending.shift();
          setTimeout(() => show(next), 180);
        }
        if (opts.onDismiss) { try { opts.onDismiss(reason); } catch (_) {} }
      };
      if (reduced() || reason === 'stop') { finish(); return; }
      hideTimer = setTimeout(finish, 300);
    }

    function stop() {
      pending.length = 0;
      duck(false);
      dismiss('stop');
      if (hideTimer) { clearTimeout(hideTimer); hideTimer = 0; }
      if (host) { host.classList.remove('is-in'); host.hidden = true; detachHost(); }
      busy = false; current = null;
    }

    return {
      show,
      stop,
      dismiss: () => dismiss('close'),
      isOpen: () => !!busy,
      current: () => current,
      nodes: Object.keys(NODES),
    };
  }

  BA.mentorGuide = { create, NODES, BASE };
  if (typeof module !== 'undefined' && module.exports) module.exports = BA.mentorGuide;
})(typeof globalThis !== 'undefined' ? globalThis : window);
